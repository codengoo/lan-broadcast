import { randomUUID } from "node:crypto";
import dgram from "node:dgram";
import {
  LAN_DISCOVER_REQUEST,
  LAN_DISCOVER_RESPONSE,
  type DiscoveryRequestPacket,
  type DiscoveryResponsePacket,
  type PeerInfo,
  type ScanOptions,
  type UdpListenerOptions,
} from "./types";

function safeJsonParse(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

export function startUdpDiscoveryListener(
  options: UdpListenerOptions,
): Promise<{ close: () => Promise<void> }> {
  const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });

  return new Promise((resolve, reject) => {
    socket.once("error", reject);

    socket.on("message", (message, remote) => {
      const data = safeJsonParse(message.toString("utf8"));
      if (!data || typeof data !== "object") {
        return;
      }

      const packet = data as Partial<DiscoveryRequestPacket>;
      if (
        packet.type !== LAN_DISCOVER_REQUEST ||
        !packet.requestId ||
        !packet.nodeId
      ) {
        return;
      }

      if (packet.nodeId === options.nodeId) {
        return;
      }

      const response: DiscoveryResponsePacket = {
        type: LAN_DISCOVER_RESPONSE,
        requestId: packet.requestId,
        nodeId: options.nodeId,
        httpPort: options.httpPort,
        metadata: options.metadata,
        sentAt: Date.now(),
      };

      const raw = Buffer.from(JSON.stringify(response), "utf8");
      socket.send(raw, remote.port, remote.address);
    });

    socket.bind(options.udpPort, () => {
      socket.off("error", reject);
      socket.setBroadcast(true);

      resolve({
        close: () =>
          new Promise((closeResolve) => socket.close(() => closeResolve())),
      });
    });
  });
}

export function scanLan(options: ScanOptions): Promise<PeerInfo[]> {
  const timeoutMs = options.timeoutMs ?? 1500;
  const broadcastAddress = options.broadcastAddress ?? "255.255.255.255";
  const requestId = randomUUID();
  const peers = new Map<string, PeerInfo>();

  const socket = dgram.createSocket("udp4");

  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.close();
      resolve([...peers.values()]);
    };

    const fail = (error: Error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      socket.close();
      reject(error);
    };

    socket.on("message", (message, remote) => {
      const data = safeJsonParse(message.toString("utf8"));
      if (!data || typeof data !== "object") {
        return;
      }

      const packet = data as Partial<DiscoveryResponsePacket>;
      if (
        packet.type !== LAN_DISCOVER_RESPONSE ||
        packet.requestId !== requestId ||
        !packet.nodeId
      ) {
        return;
      }

      if (packet.nodeId === options.nodeId) {
        return;
      }

      const key = `${packet.nodeId}@${remote.address}`;
      peers.set(key, {
        nodeId: packet.nodeId,
        address: remote.address,
        udpPort: remote.port,
        httpPort: packet.httpPort ?? 0,
        metadata: packet.metadata,
        lastSeenAt: Date.now(),
      });
    });

    socket.on("error", fail);

    socket.bind(0, () => {
      socket.setBroadcast(true);

      const payload: DiscoveryRequestPacket = {
        type: LAN_DISCOVER_REQUEST,
        requestId,
        nodeId: options.nodeId,
        httpPort: options.httpPort,
        metadata: options.metadata,
        sentAt: Date.now(),
      };

      const buffer = Buffer.from(JSON.stringify(payload), "utf8");
      socket.send(buffer, options.udpPort, broadcastAddress, (error) => {
        if (error) {
          fail(error);
          return;
        }

        setTimeout(finish, timeoutMs);
      });
    });

    const timer = setTimeout(finish, timeoutMs + 100);
  });
}
