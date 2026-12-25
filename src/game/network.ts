import { PeerDataConnection, PeerInstance } from '../types/peerjs';
import { ICE_SERVERS, PEER_PREFIX, generateRoomCode } from './constants';
import { DeviceType, HeroId, KillEffectId, NetMessage, NetworkRole, SkinId, TrailId } from './types';

export interface NetworkCallbacks {
  onStatus: (status: string, error?: string) => void;
  onMessage: (fromPeerId: string, msg: NetMessage) => void;
  onPeerLeft: (peerId: string) => void;
  onDisconnectedFromHost: () => void;
  onHostReady: (roomCode: string, peerId: string) => void;
  onGuestConnected: (roomCode: string, peerId: string) => void;
}

export class NetworkManager {
  private peer: PeerInstance | null = null;
  private connections = new Map<string, PeerDataConnection>();
  private hostConn: PeerDataConnection | null = null;
  public role: NetworkRole = 'none';
  public roomCode = '';
  public localPeerId = '';
  private callbacks: NetworkCallbacks;
  private destroyed = false;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  private async ensurePeerLibrary(): Promise<boolean> {
    if (window.Peer) return true;
    // Wait up to 4 seconds for deferred CDN script
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 100));
      if (window.Peer) return true;
    }
    return false;
  }

  public async createRoom(): Promise<boolean> {
    this.destroy();
    this.destroyed = false;

    const ok = await this.ensurePeerLibrary();
    if (!ok || !window.Peer) {
      this.callbacks.onStatus('error', 'Could not load multiplayer service. Check your connection.');
      return false;
    }

    const code = generateRoomCode();
    return this.tryCreateWithCode(code, 0);
  }

  private tryCreateWithCode(code: string, attempt: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.destroyed || !window.Peer) {
        resolve(false);
        return;
      }

      this.role = 'host';
      this.roomCode = code;
      const targetId = `${PEER_PREFIX}${code}`;
      this.callbacks.onStatus('Creating room...');

      const peer = new window.Peer(targetId, {
        debug: 0,
        config: {
          iceServers: ICE_SERVERS,
        },
      });
      this.peer = peer;

      let settled = false;
      let openTimedOut = false;
      let reconnectAttempts = 0;

      const openTimeout = window.setTimeout(() => {
        if (!settled && !this.destroyed) {
          settled = true;
          openTimedOut = true;
          this.callbacks.onStatus(
            'error',
            'Could not reach the multiplayer server. Check your connection.'
          );
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          if (this.peer === peer) this.peer = null;
          resolve(false);
        }
      }, 10000);

      peer.on('open', (id) => {
        window.clearTimeout(openTimeout);
        if (this.destroyed || openTimedOut) return;
        this.localPeerId = id;
        reconnectAttempts = 0;
        if (settled) {
          // Reconnected: keep the current lobby and match as they are
          this.callbacks.onStatus('ready');
          return;
        }
        this.callbacks.onHostReady(code, id);
        settled = true;
        resolve(true);
      });

      peer.on('disconnected', () => {
        if (this.destroyed || openTimedOut || peer.destroyed) return;
        if (reconnectAttempts >= 3) {
          this.callbacks.onStatus('error', 'Lost connection to multiplayer server.');
          return;
        }
        reconnectAttempts += 1;
        this.callbacks.onStatus('Connection to lobby server lost. Reconnecting...');
        window.setTimeout(() => {
          if (this.destroyed || peer.destroyed || !peer.disconnected) return;
          try {
            peer.reconnect();
          } catch {
            this.callbacks.onStatus('error', 'Lost connection to multiplayer server.');
          }
        }, 2000);
      });

      peer.on('connection', (conn) => {
        if (this.destroyed || openTimedOut) {
          conn.close();
          return;
        }
        this.handleIncomingGuest(conn);
      });

      peer.on('error', (err) => {
        window.clearTimeout(openTimeout);
        if (this.destroyed || openTimedOut) return;
        if (!settled && err.type === 'unavailable-id' && attempt < 4) {
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          this.tryCreateWithCode(generateRoomCode(), attempt + 1).then(resolve);
          return;
        }
        this.callbacks.onStatus('error', `Room error: ${err.message || err.type || 'Connection failed'}`);
        if (!settled) {
          settled = true;
          resolve(false);
        }
      });
    });
  }

  private handleIncomingGuest(conn: PeerDataConnection): void {
    const peerId = conn.peer;
    conn.on('open', () => {
      this.connections.set(peerId, conn);
    });
    conn.on('data', (raw) => {
      if (this.destroyed) return;
      if (raw && typeof raw === 'object' && 'type' in raw) {
        this.callbacks.onMessage(peerId, raw as NetMessage);
      }
    });
    conn.on('close', () => {
      this.connections.delete(peerId);
      this.callbacks.onPeerLeft(peerId);
    });
    conn.on('error', () => {
      this.connections.delete(peerId);
      this.callbacks.onPeerLeft(peerId);
    });
  }

  public async joinRoom(
    rawCode: string,
    playerName: string,
    heroId: HeroId,
    deviceType: DeviceType = 'pc',
    skinId: SkinId = 'default',
    trailId: TrailId = 'default',
    killEffectId: KillEffectId = 'default'
  ): Promise<boolean> {
    this.destroy();
    this.destroyed = false;

    const code = rawCode.trim().toUpperCase().slice(0, 4);
    if (code.length !== 4) {
      this.callbacks.onStatus('error', 'Enter a 4-letter room code.');
      return false;
    }

    const ok = await this.ensurePeerLibrary();
    if (!ok || !window.Peer) {
      this.callbacks.onStatus('error', 'Could not load multiplayer service. Check your connection.');
      return false;
    }

    return new Promise((resolve) => {
      if (this.destroyed || !window.Peer) {
        resolve(false);
        return;
      }

      this.role = 'guest';
      this.roomCode = code;
      this.callbacks.onStatus(`Connecting to ${code}...`);

      const peer = new window.Peer({
        debug: 0,
        config: {
          iceServers: ICE_SERVERS,
        },
      });
      this.peer = peer;

      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled && !this.destroyed) {
          settled = true;
          this.callbacks.onStatus('error', `Room ${code} did not respond. Verify the code and host.`);
          this.destroy();
          resolve(false);
        }
      }, 10000);

      peer.on('open', (id) => {
        if (this.destroyed) return;
        this.localPeerId = id;
        const conn = peer.connect(`${PEER_PREFIX}${code}`, {
          reliable: true,
          serialization: 'json',
        });
        this.hostConn = conn;

        conn.on('open', () => {
          if (this.destroyed) return;
          window.clearTimeout(timeout);
          this.callbacks.onGuestConnected(code, id);
          this.sendToHost({
            type: 'hello',
            name: playerName,
            heroId,
            deviceType,
            skinId,
            trailId,
            killEffectId,
          });
          if (!settled) {
            settled = true;
            resolve(true);
          }
        });

        conn.on('data', (raw) => {
          if (this.destroyed) return;
          if (raw && typeof raw === 'object' && 'type' in raw) {
            this.callbacks.onMessage('host', raw as NetMessage);
          }
        });

        conn.on('close', () => {
          window.clearTimeout(timeout);
          if (this.destroyed) return;
          if (!settled) {
            settled = true;
            this.callbacks.onStatus('error', 'Host closed the connection.');
            resolve(false);
            return;
          }
          this.callbacks.onDisconnectedFromHost();
        });

        conn.on('error', () => {
          window.clearTimeout(timeout);
          if (!settled && !this.destroyed) {
            settled = true;
            this.callbacks.onStatus('error', `Could not connect to room ${code}.`);
            resolve(false);
          }
        });
      });

      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        if (this.destroyed) return;
        if (settled) {
          return;
        }
        settled = true;
        const friendly =
          err.type === 'peer-unavailable'
            ? `Room ${code} not found. Check the 4-letter code.`
            : `Connection error: ${err.message || err.type || 'Unknown error'}`;
        this.callbacks.onStatus('error', friendly);
        resolve(false);
      });
    });
  }

  public sendToPeer(peerId: string, msg: NetMessage): void {
    const conn = this.connections.get(peerId);
    if (conn && conn.open) {
      conn.send(msg);
    }
  }

  public broadcast(msg: NetMessage): void {
    this.connections.forEach((conn) => {
      if (conn.open) {
        conn.send(msg);
      }
    });
  }

  public sendToHost(msg: NetMessage): void {
    if (this.hostConn && this.hostConn.open) {
      this.hostConn.send(msg);
    }
  }

  public getConnectedPeerIds(): string[] {
    return Array.from(this.connections.keys());
  }

  public destroy(): void {
    this.destroyed = true;
    this.connections.forEach((conn) => {
      try {
        conn.close();
      } catch {
        // ignore
      }
    });
    this.connections.clear();
    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.role = 'none';
    this.roomCode = '';
    this.localPeerId = '';
  }
}
