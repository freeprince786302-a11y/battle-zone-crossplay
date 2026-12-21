export {};

export interface PeerDataConnection {
  peer: string;
  open: boolean;
  send(data: unknown): void;
  close(): void;
  on(event: 'open', listener: () => void): void;
  on(event: 'data', listener: (data: unknown) => void): void;
  on(event: 'close', listener: () => void): void;
  on(event: 'error', listener: (err: Error & { type?: string }) => void): void;
}

export interface PeerInstance {
  id: string;
  open: boolean;
  destroyed: boolean;
  disconnected: boolean;
  connect(peerId: string, options?: { reliable?: boolean; serialization?: string }): PeerDataConnection;
  on(event: 'open', listener: (id: string) => void): void;
  on(event: 'connection', listener: (conn: PeerDataConnection) => void): void;
  on(event: 'error', listener: (err: Error & { type?: string }) => void): void;
  on(event: 'close', listener: () => void): void;
  on(event: 'disconnected', listener: () => void): void;
  reconnect(): void;
  destroy(): void;
}

export interface PeerOptions {
  debug?: number;
  config?: RTCConfiguration;
}

export interface PeerConstructor {
  new (id?: string, options?: PeerOptions): PeerInstance;
  new (options?: PeerOptions): PeerInstance;
}

declare global {
  interface Window {
    Peer?: PeerConstructor;
  }
}
