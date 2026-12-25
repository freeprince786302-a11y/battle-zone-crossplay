export interface DataConnection {
  peer: string;
  open: boolean;
  send(data: unknown): void;
  close(): void;
  on(event: 'open', cb: () => void): void;
  on(event: 'data', cb: (data: unknown) => void): void;
  on(event: 'close', cb: () => void): void;
  on(event: 'error', cb: (err: unknown) => void): void;
}

export interface PeerOptions {
  debug?: number;
  config?: {
    iceServers?: Array<{
      urls: string | string[];
      username?: string;
      credential?: string;
    }>;
  };
}

export interface PeerInstance {
  id: string;
  open: boolean;
  destroyed: boolean;
  disconnected: boolean;
  connect(peerId: string, options?: { reliable?: boolean; serialization?: string }): DataConnection;
  destroy(): void;
  reconnect(): void;
  on(event: 'open', cb: (id: string) => void): void;
  on(event: 'connection', cb: (conn: DataConnection) => void): void;
  on(event: 'disconnected', cb: () => void): void;
  on(event: 'close', cb: () => void): void;
  on(event: 'error', cb: (err: { type?: string; message?: string }) => void): void;
}

export interface PeerConstructor {
  new (id?: string, options?: PeerOptions): PeerInstance;
}

declare global {
  interface Window {
    Peer?: PeerConstructor;
  }
}
