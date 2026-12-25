import type { DataConnection, PeerConstructor, PeerInstance } from '../types/peerjs';

const PEER_PREFIX = 'jhootakaun-';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excludes ambiguous I and O
const OPEN_TIMEOUT_MS = 12000;
const FALLBACK_CDN = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';

export type NetworkStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

function getIceServers() {
  const servers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL as string | undefined;
  const turnUser = import.meta.env.VITE_TURN_USER as string | undefined;
  const turnPass = import.meta.env.VITE_TURN_PASS as string | undefined;
  if (turnUrl && turnUrl.trim().length > 0) {
    servers.push({
      urls: turnUrl.trim(),
      username: turnUser || undefined,
      credential: turnPass || undefined,
    });
  }
  return servers;
}

function loadPeerConstructor(): Promise<PeerConstructor> {
  if (typeof window !== 'undefined' && window.Peer) {
    return Promise.resolve(window.Peer);
  }

  return new Promise((resolve, reject) => {
    const start = Date.now();
    let injectedFallback = false;

    const timer = window.setInterval(() => {
      if (window.Peer) {
        window.clearInterval(timer);
        resolve(window.Peer);
        return;
      }
      const elapsed = Date.now() - start;
      if (elapsed > 2800 && !injectedFallback) {
        injectedFallback = true;
        const script = document.createElement('script');
        script.src = FALLBACK_CDN;
        script.async = true;
        script.onerror = () => {
          window.clearInterval(timer);
          reject(new Error('Multiplayer engine load nahi hua. Net check karo.'));
        };
        document.head.appendChild(script);
      }
      if (elapsed > 10000) {
        window.clearInterval(timer);
        reject(new Error('Multiplayer engine load nahi hua. Dobara koshish karo.'));
      }
    }, 120);
  });
}

export interface NetworkCallbacks {
  onStatus: (status: NetworkStatus, message?: string) => void;
  onData: (peerId: string, data: unknown) => void;
  onPeerOpen?: (peerId: string) => void;
  onPeerClose?: (peerId: string) => void;
}

export class PartyNetwork {
  private peer: PeerInstance | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private callbacks: NetworkCallbacks;
  private intentionallyDestroyed = false;
  public isHost = false;
  public roomCode = '';

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  async createRoom(attempt = 0): Promise<string | null> {
    this.destroy();
    this.intentionallyDestroyed = false;
    this.isHost = true;
    const code = generateRoomCode();
    this.roomCode = code;
    this.callbacks.onStatus('connecting', 'Room ban raha hai...');

    let PeerCtor: PeerConstructor;
    try {
      PeerCtor = await loadPeerConstructor();
    } catch (err) {
      this.callbacks.onStatus('error', err instanceof Error ? err.message : 'Net masla hai.');
      return null;
    }

    return new Promise<string | null>((resolve) => {
      let settled = false;
      const finish = (result: string | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(result);
      };

      const timeoutId = window.setTimeout(() => {
        this.callbacks.onStatus('error', 'Server se rabta nahi hua. Net check karke dobara try karo.');
        this.destroy();
        finish(null);
      }, OPEN_TIMEOUT_MS);

      try {
        const peer = new PeerCtor(`${PEER_PREFIX}${code}`, {
          debug: 0,
          config: { iceServers: getIceServers() },
        });
        this.peer = peer;

        peer.on('open', () => {
          this.callbacks.onStatus('connected', 'Room tayar hai!');
          finish(code);
        });

        peer.on('connection', (conn) => {
          this.setupGuestConnection(conn);
        });

        peer.on('disconnected', () => {
          if (!peer.destroyed) {
            this.callbacks.onStatus('reconnecting', 'Net dobara jor raha hai...');
            try {
              peer.reconnect();
            } catch {
              // Ignore reconnect race
            }
          }
        });

        peer.on('error', (err) => {
          if (err?.type === 'unavailable-id' && attempt < 3) {
            window.clearTimeout(timeoutId);
            settled = true;
            this.createRoom(attempt + 1).then(resolve);
            return;
          }
          if (!settled) {
            this.callbacks.onStatus('error', 'Room nahi ban saka. Net check karo.');
            finish(null);
          }
        });
      } catch {
        this.callbacks.onStatus('error', 'Room shuru karne mein masla aaya.');
        finish(null);
      }
    });
  }

  private setupGuestConnection(conn: DataConnection): void {
    this.guestConns.set(conn.peer, conn);

    conn.on('open', () => {
      this.callbacks.onPeerOpen?.(conn.peer);
    });

    conn.on('data', (data) => {
      this.callbacks.onData(conn.peer, data);
    });

    conn.on('close', () => {
      this.guestConns.delete(conn.peer);
      this.callbacks.onPeerClose?.(conn.peer);
    });

    conn.on('error', () => {
      this.guestConns.delete(conn.peer);
      this.callbacks.onPeerClose?.(conn.peer);
    });
  }

  async joinRoom(rawCode: string): Promise<boolean> {
    this.destroy();
    this.intentionallyDestroyed = false;
    this.isHost = false;
    const code = sanitizeRoomCode(rawCode);
    if (code.length !== 4) {
      this.callbacks.onStatus('error', '4 huroof ka sahi code likho!');
      return false;
    }
    this.roomCode = code;
    this.callbacks.onStatus('connecting', `${code} se jur rahe hain...`);

    let PeerCtor: PeerConstructor;
    try {
      PeerCtor = await loadPeerConstructor();
    } catch (err) {
      this.callbacks.onStatus('error', err instanceof Error ? err.message : 'Net masla hai.');
      return false;
    }

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve(ok);
      };

      const timeoutId = window.setTimeout(() => {
        this.callbacks.onStatus('error', 'Room nahi mila ya net slow hai. Dobara try karo.');
        this.destroy();
        finish(false);
      }, OPEN_TIMEOUT_MS);

      try {
        const peer = new PeerCtor(undefined, {
          debug: 0,
          config: { iceServers: getIceServers() },
        });
        this.peer = peer;

        peer.on('open', () => {
          const conn = peer.connect(`${PEER_PREFIX}${code}`, {
            reliable: true,
            serialization: 'json',
          });
          this.hostConn = conn;

          conn.on('open', () => {
            this.callbacks.onStatus('connected', 'Jur gaye!');
            this.callbacks.onPeerOpen?.(conn.peer);
            finish(true);
          });

          conn.on('data', (data) => {
            this.callbacks.onData(conn.peer, data);
          });

          conn.on('close', () => {
            if (this.intentionallyDestroyed) return;
            if (!settled) {
              this.callbacks.onStatus('error', 'Host ne connection band kar diya.');
              finish(false);
            } else {
              this.callbacks.onPeerClose?.(conn.peer);
            }
          });

          conn.on('error', () => {
            if (!settled) {
              this.callbacks.onStatus('error', 'Host se connect nahi ho saka.');
              finish(false);
            }
          });
        });

        peer.on('disconnected', () => {
          if (!peer.destroyed) {
            this.callbacks.onStatus('reconnecting', 'Net dobara jor raha hai...');
            try {
              peer.reconnect();
            } catch {
              // Ignore
            }
          }
        });

        peer.on('error', (err) => {
          if (!settled) {
            const msg =
              err?.type === 'peer-unavailable'
                ? `Room "${code}" nahi mila! Code check karo.`
                : 'Connection fail ho gaya. Net check karo.';
            this.callbacks.onStatus('error', msg);
            finish(false);
          }
        });
      } catch {
        this.callbacks.onStatus('error', 'Connect karne mein masla aaya.');
        finish(false);
      }
    });
  }

  sendToHost(msg: unknown): boolean {
    if (!this.hostConn || !this.hostConn.open) return false;
    try {
      this.hostConn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  sendToGuest(peerId: string, msg: unknown): boolean {
    const conn = this.guestConns.get(peerId);
    if (!conn || !conn.open) return false;
    try {
      conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  broadcast(msg: unknown): void {
    this.guestConns.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore broken single peer
        }
      }
    });
  }

  destroy(): void {
    this.intentionallyDestroyed = true;
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // Ignore
      }
      this.hostConn = null;
    }
    this.guestConns.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    });
    this.guestConns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
  }
}
