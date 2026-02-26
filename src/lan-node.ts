import { randomUUID } from "node:crypto";
import { createHttpSyncServer, pullSync, pushSync } from "./http-sync";
import type { LanNodeOptions, PeerInfo } from "./types";
import { scanLan, startUdpDiscoveryListener } from "./udp";

export class LanNode<TState = unknown, TPushPayload = unknown> {
  private readonly nodeId: string;
  private readonly udpPort: number;
  private readonly requestedHttpPort: number;
  private readonly metadata?: Record<string, unknown>;
  private readonly onPullState?: () => Promise<TState> | TState;
  private readonly onReceivePush?: (payload: {
    fromNodeId?: string;
    data: TPushPayload;
  }) => Promise<void> | void;

  private httpPort = 0;
  private udpListenerClose?: () => Promise<void>;
  private httpServerClose?: () => Promise<void>;

  constructor(options: LanNodeOptions<TState, TPushPayload>) {
    this.nodeId = options.nodeId ?? randomUUID();
    this.udpPort = options.udpPort ?? 41234;
    this.requestedHttpPort = options.httpPort;
    this.metadata = options.metadata;
    this.onPullState = options.onPullState;
    this.onReceivePush = options.onReceivePush;
  }

  get id(): string {
    return this.nodeId;
  }

  get syncPort(): number {
    return this.httpPort;
  }

  async start(): Promise<void> {
    const httpServer = await createHttpSyncServer<TState, TPushPayload>({
      port: this.requestedHttpPort,
      nodeId: this.nodeId,
      onPullState: this.onPullState,
      onReceivePush: this.onReceivePush,
    });

    this.httpPort = httpServer.port;
    this.httpServerClose = httpServer.close;

    const udp = await startUdpDiscoveryListener({
      udpPort: this.udpPort,
      nodeId: this.nodeId,
      httpPort: this.httpPort,
      metadata: this.metadata,
    });

    this.udpListenerClose = udp.close;
  }

  async stop(): Promise<void> {
    await this.udpListenerClose?.();
    await this.httpServerClose?.();
    this.udpListenerClose = undefined;
    this.httpServerClose = undefined;
  }

  async discoverPeers(timeoutMs = 1500): Promise<PeerInfo[]> {
    if (!this.httpPort) {
      throw new Error(
        "LanNode is not started. Call start() before discoverPeers().",
      );
    }

    return await scanLan({
      udpPort: this.udpPort,
      timeoutMs,
      nodeId: this.nodeId,
      httpPort: this.httpPort,
      metadata: this.metadata,
    });
  }

  async pushToPeer(
    peer: Pick<PeerInfo, "address" | "httpPort">,
    data: TPushPayload,
  ): Promise<void> {
    await pushSync<TPushPayload>({
      host: peer.address,
      port: peer.httpPort,
      fromNodeId: this.nodeId,
      data,
    });
  }

  async pullFromPeer(
    peer: Pick<PeerInfo, "address" | "httpPort">,
  ): Promise<TState> {
    const response = await pullSync<TState>({
      host: peer.address,
      port: peer.httpPort,
    });

    return response.data;
  }

  async syncWithPeer(
    peer: Pick<PeerInfo, "address" | "httpPort">,
    dataToPush: TPushPayload,
  ): Promise<TState> {
    await this.pushToPeer(peer, dataToPush);
    return await this.pullFromPeer(peer);
  }
}
