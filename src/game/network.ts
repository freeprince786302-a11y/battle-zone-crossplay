import { PeerDataConnection, PeerInstance } from '../types/peerjs';
import { ICE_SERVERS, PEER_PREFIX, generateRoomCode } from './constants';
import { DeviceType, HeroId, KillEffectId, NetMessage, NetworkRole, SkinId, TrailId } from './types';

const VALID_NET_TYPES = new Set<string>([
  'hello',
  'welcome',
  'room_full',
  'lobby_update',
  'start_match',
  'rematch',
  'input',
  'set_ready',
  'emote',
  'select_perk',
  'snapshot',
  'event',
  'kick_to_lobby',
]);

function isValidNetMessage(raw: unknown): raw is NetMessage {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.type !== 'string' || !VALID_NET_TYPES.has(obj.type)) return false;
  if (obj.type === 'input') return Boolean(obj.payload && typeof obj.payload === 'object');
  if (obj.type === 'set_ready') return typeof obj.ready === 'boolean';
  if (obj.type === 'hello') return typeof obj.name === 'string' && typeof obj.heroId === 'string';
  if (obj.type === 'welcome' || obj.type === 'lobby_update') return Array.isArray(obj.lobby);
  if (obj.type === 'snapshot') return Boolean(obj.data && typeof obj.data === 'object');
  if (obj.type === 'event') return Boolean(obj.event && typeof obj.event === 'object');
  if (obj.type === 'emote') return typeof obj.emote === 'string';
  if (obj.type === 'select_perk') return typeof obj.perk === 'string';
  return true;
}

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
  private sessionId = 0;
  private openTimeout: number | null = null;
  private joinTimeout: number | null = null;
  private reconnectTimer: number | null = null;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
  }

  private clearTimers(): void {
    if (this.openTimeout !== null) {
      window.clearTimeout(this.openTimeout);
      this.openTimeout = null;
    }
    if (this.joinTimeout !== null) {
      window.clearTimeout(this.joinTimeout);
      this.joinTimeout = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async ensurePeerLibrary(session: number): Promise<boolean> {
    if (window.Peer) return true;
    // Wait up to 4 seconds for deferred CDN script
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => window.setTimeout(r, 100));
      if (this.destroyed || this.sessionId !== session) return false;
      if (window.Peer) return true;
    }
    return false;
  }

  public async createRoom(): Promise<boolean> {
    this.destroy();
    this.destroyed = false;
    const session = this.sessionId;

    const ok = await this.ensurePeerLibrary(session);
    if (this.destroyed || this.sessionId !== session) return false;
    if (!ok || !window.Peer) {
      this.callbacks.onStatus('error', 'Could not load multiplayer service. Check your connection.');
      return false;
    }

    const code = generateRoomCode();
    return this.tryCreateWithCode(code, 0, session);
  }

  private tryCreateWithCode(code: string, attempt: number, session: number): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.destroyed || this.sessionId !== session || !window.Peer) {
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

      const isStale = () => this.destroyed || this.sessionId !== session || this.peer !== peer;

      if (this.openTimeout !== null) {
        window.clearTimeout(this.openTimeout);
      }
      this.openTimeout = window.setTimeout(() => {
        this.openTimeout = null;
        if (!settled && !isStale()) {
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
        if (this.openTimeout !== null) {
          window.clearTimeout(this.openTimeout);
          this.openTimeout = null;
        }
        if (isStale() || openTimedOut) return;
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
        if (isStale() || openTimedOut || peer.destroyed) return;
        if (reconnectAttempts >= 3) {
          this.callbacks.onStatus('error', 'Lost connection to multiplayer server.');
          return;
        }
        reconnectAttempts += 1;
        this.callbacks.onStatus('Connection to lobby server lost. Reconnecting...');
        if (this.reconnectTimer !== null) {
          window.clearTimeout(this.reconnectTimer);
        }
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          if (isStale() || peer.destroyed || !peer.disconnected) return;
          try {
            peer.reconnect();
          } catch {
            this.callbacks.onStatus('error', 'Lost connection to multiplayer server.');
          }
        }, 2000);
      });

      peer.on('connection', (conn) => {
        if (isStale() || openTimedOut) {
          try {
            conn.close();
          } catch {
            // ignore
          }
          return;
        }
        this.handleIncomingGuest(conn, session);
      });

      peer.on('error', (err) => {
        if (this.openTimeout !== null) {
          window.clearTimeout(this.openTimeout);
          this.openTimeout = null;
        }
        if (isStale() || openTimedOut) return;
        if (!settled && err.type === 'unavailable-id' && attempt < 4) {
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          if (this.peer === peer) this.peer = null;
          this.tryCreateWithCode(generateRoomCode(), attempt + 1, session).then(resolve);
          return;
        }
        const message =
          err.type === 'network'
            ? 'Network connection failed. Check your internet and try again.'
            : err.type === 'server-error'
              ? 'Multiplayer server is temporarily unavailable.'
              : `Room error: ${err.message || err.type || 'Connection failed'}`;
        this.callbacks.onStatus('error', message);
        if (!settled) {
          settled = true;
          resolve(false);
        }
      });
    });
  }

  private handleIncomingGuest(conn: PeerDataConnection, session: number): void {
    const peerId = conn.peer;
    let leftNotified = false;

    const handleLeft = () => {
      if (leftNotified) return;
      leftNotified = true;
      if (this.destroyed || this.sessionId !== session) return;
      if (this.connections.get(peerId) === conn) {
        this.connections.delete(peerId);
        this.callbacks.onPeerLeft(peerId);
      }
    };

    conn.on('open', () => {
      if (this.destroyed || this.sessionId !== session) {
        try {
          conn.close();
        } catch {
          // ignore
        }
        return;
      }
      const prev = this.connections.get(peerId);
      if (prev && prev !== conn) {
        try {
          prev.close();
        } catch {
          // ignore
        }
      }
      this.connections.set(peerId, conn);
    });
    conn.on('data', (raw) => {
      if (this.destroyed || this.sessionId !== session) return;
      if (isValidNetMessage(raw)) {
        this.callbacks.onMessage(peerId, raw);
      }
    });
    conn.on('close', handleLeft);
    conn.on('error', handleLeft);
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
    const session = this.sessionId;

    const code = rawCode.trim().toUpperCase().slice(0, 4);
    if (code.length !== 4) {
      this.callbacks.onStatus('error', 'Enter a 4-letter room code.');
      return false;
    }

    const ok = await this.ensurePeerLibrary(session);
    if (this.destroyed || this.sessionId !== session) return false;
    if (!ok || !window.Peer) {
      this.callbacks.onStatus('error', 'Could not load multiplayer service. Check your connection.');
      return false;
    }

    return new Promise((resolve) => {
      if (this.destroyed || this.sessionId !== session || !window.Peer) {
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
      let guestReconnects = 0;
      let reconnecting = false;
      const isStale = () => this.destroyed || this.sessionId !== session || this.peer !== peer;

      const clearJoinTimer = () => {
        if (this.joinTimeout !== null) {
          window.clearTimeout(this.joinTimeout);
          this.joinTimeout = null;
        }
      };

      const attemptGuestReconnect = () => {
        if (isStale() || reconnecting) return;
        if (guestReconnects >= 2) {
          this.callbacks.onDisconnectedFromHost();
          return;
        }
        reconnecting = true;
        guestReconnects += 1;
        const delayMs = guestReconnects * 1400;
        this.callbacks.onStatus(`Reconnecting to host (${guestReconnects}/2)...`);
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          if (isStale() || peer.destroyed) return;
          try {
            if (peer.disconnected) peer.reconnect();
            const retryConn = peer.connect(`${PEER_PREFIX}${code}`, {
              reliable: true,
              serialization: 'json',
            });
            attachHostConn(retryConn, true);
          } catch {
            reconnecting = false;
            this.callbacks.onDisconnectedFromHost();
          }
        }, delayMs);
      };

      const attachHostConn = (conn: PeerDataConnection, isRetry: boolean) => {
        this.hostConn = conn;
        let closedHandled = false;

        conn.on('open', () => {
          if (isStale() || this.hostConn !== conn) return;
          clearJoinTimer();
          reconnecting = false;
          guestReconnects = 0;
          if (isRetry) {
            this.callbacks.onStatus('connected');
          } else {
            this.callbacks.onGuestConnected(code, peer.id);
          }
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
          if (isStale() || this.hostConn !== conn) return;
          if (isValidNetMessage(raw)) {
            this.callbacks.onMessage('host', raw);
          }
        });

        const handleConnLost = (errMsg: string) => {
          if (closedHandled) return;
          closedHandled = true;
          clearJoinTimer();
          if (isStale() || this.hostConn !== conn) return;
          if (!settled) {
            settled = true;
            this.callbacks.onStatus('error', errMsg);
            resolve(false);
            return;
          }
          attemptGuestReconnect();
        };

        conn.on('close', () => handleConnLost('Host closed the connection.'));
        conn.on('error', () => handleConnLost(`Could not connect to room ${code}.`));
      };

      this.joinTimeout = window.setTimeout(() => {
        this.joinTimeout = null;
        if (!settled && !isStale()) {
          settled = true;
          this.callbacks.onStatus('error', `Room ${code} did not respond. Verify the code and host.`);
          this.destroy();
          resolve(false);
        }
      }, 10000);

      peer.on('open', (id) => {
        if (isStale() || settled) return;
        this.localPeerId = id;
        const conn = peer.connect(`${PEER_PREFIX}${code}`, {
          reliable: true,
          serialization: 'json',
        });
        attachHostConn(conn, false);
      });

      peer.on('disconnected', () => {
        if (isStale() || peer.destroyed) return;
        if (!settled) {
          this.callbacks.onStatus('Connection to lobby server lost. Retrying...');
          try {
            peer.reconnect();
          } catch {
            clearJoinTimer();
            settled = true;
            this.callbacks.onStatus('error', 'Lost connection to multiplayer server.');
            resolve(false);
          }
        }
      });

      peer.on('error', (err) => {
        clearJoinTimer();
        if (isStale()) return;
        if (settled) {
          if (reconnecting && err.type === 'peer-unavailable') {
            this.callbacks.onDisconnectedFromHost();
          }
          return;
        }
        settled = true;
        const friendly =
          err.type === 'peer-unavailable'
            ? `Room ${code} not found. Check the 4-letter code.`
            : err.type === 'network'
              ? 'Network error. Check your internet connection.'
              : `Connection error: ${err.message || err.type || 'Unknown error'}`;
        this.callbacks.onStatus('error', friendly);
        resolve(false);
      });
    });
  }

  public sendToPeer(peerId: string, msg: NetMessage): void {
    const conn = this.connections.get(peerId);
    if (!conn || !conn.open) return;
    try {
      conn.send(msg);
    } catch {
      // Ignore transient WebRTC send failure on closing channel
    }
  }

  public broadcast(msg: NetMessage): void {
    if (this.connections.size === 0) return;
    this.connections.forEach((conn) => {
      if (!conn.open) return;
      try {
        conn.send(msg);
      } catch {
        // Ignore transient WebRTC send failure on closing channel
      }
    });
  }

  public sendToHost(msg: NetMessage): void {
    if (!this.hostConn || !this.hostConn.open) return;
    try {
      this.hostConn.send(msg);
    } catch {
      // Ignore transient WebRTC send failure on closing channel
    }
  }

  public getConnectedPeerIds(): string[] {
    return Array.from(this.connections.keys());
  }

  public hasConnectedPeers(): boolean {
    return this.connections.size > 0;
  }

  public destroy(): void {
    this.sessionId += 1;
    this.destroyed = true;
    this.clearTimers();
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
