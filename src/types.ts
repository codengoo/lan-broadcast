export const LAN_DISCOVER_REQUEST = "LAN_DISCOVER_REQUEST" as const;
export const LAN_DISCOVER_RESPONSE = "LAN_DISCOVER_RESPONSE" as const;

export interface DiscoveryRequestPacket {
  type: typeof LAN_DISCOVER_REQUEST;
  requestId: string;
  nodeId: string;
  httpPort: number;
  metadata?: Record<string, unknown>;
  sentAt: number;
}

export interface DiscoveryResponsePacket {
  type: typeof LAN_DISCOVER_RESPONSE;
  requestId: string;
  nodeId: string;
  httpPort: number;
  metadata?: Record<string, unknown>;
  sentAt: number;
}

export interface PeerInfo {
  nodeId: string;
  address: string;
  udpPort: number;
  httpPort: number;
  metadata?: Record<string, unknown>;
  lastSeenAt: number;
}

export interface UdpListenerOptions {
  udpPort: number;
  nodeId: string;
  httpPort: number;
  metadata?: Record<string, unknown>;
}

export interface ScanOptions {
  udpPort: number;
  timeoutMs?: number;
  broadcastAddress?: string;
  nodeId: string;
  httpPort: number;
  metadata?: Record<string, unknown>;
}

export interface HttpSyncServerOptions<
  TState = unknown,
  TPushPayload = unknown,
> {
  port: number;
  host?: string;
  nodeId: string;
  onPullState?: () => Promise<TState> | TState;
  onReceivePush?: (payload: {
    fromNodeId?: string;
    data: TPushPayload;
  }) => Promise<void> | void;
}

export interface HttpSyncServerInstance<
  TState = unknown,
  TPushPayload = unknown,
> {
  port: number;
  host: string;
  close: () => Promise<void>;
  getState: () => Promise<TState>;
  pushFromPeer: (payload: {
    fromNodeId?: string;
    data: TPushPayload;
  }) => Promise<void>;
}

export interface SyncPushRequest<TPushPayload = unknown> {
  fromNodeId: string;
  data: TPushPayload;
}

export interface SyncPullResponse<TState = unknown> {
  nodeId: string;
  data: TState;
  ts: number;
}

export interface SyncPushResponse {
  ok: true;
  ts: number;
}

export interface SyncClientOptions {
  timeoutMs?: number;
}

export interface LanNodeOptions<TState = unknown, TPushPayload = unknown> {
  nodeId?: string;
  udpPort?: number;
  httpPort: number;
  metadata?: Record<string, unknown>;
  onPullState?: () => Promise<TState> | TState;
  onReceivePush?: (payload: {
    fromNodeId?: string;
    data: TPushPayload;
  }) => Promise<void> | void;
}
