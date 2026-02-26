# lan-broadcast

Thư viện TypeScript để discover node trong LAN bằng UDP broadcast (`dgram`) và sync dữ liệu hai chiều bằng HTTP.

## Kiến trúc

```text
Machine A             Machine B

UDP Broadcast  --->  listen UDP
                <--- reply

HTTP Sync      <-->  HTTP Sync
```

## Cài đặt

```bash
npm install lan-broadcast
```

## API chính

- `LanNode`: class cấp cao để chạy cả UDP discover + HTTP sync.
- `scanLan(...)`: gọi broadcast và nhận danh sách peer đang online.
- `startUdpDiscoveryListener(...)`: chạy listener UDP độc lập.
- `createHttpSyncServer(...)`: chạy HTTP sync server độc lập.
- `pushSync(...)` / `pullSync(...)`: HTTP client sync.

## Ví dụ nhanh (2 máy)

### Machine B (listener + sync server)

```ts
import { LanNode } from "lan-broadcast";

const nodeB = new LanNode<{ version: number }, { patch: string }>({
  nodeId: "machine-b",
  httpPort: 3001,
  udpPort: 41234,
  onPullState: () => ({ version: 2 }),
  onReceivePush: ({ fromNodeId, data }) => {
    console.log("push from", fromNodeId, data);
  },
});

await nodeB.start();
console.log("B ready on HTTP port", nodeB.syncPort);
```

### Machine A (scan + sync)

```ts
import { LanNode } from "lan-broadcast";

const nodeA = new LanNode<{ version: number }, { patch: string }>({
  nodeId: "machine-a",
  httpPort: 3000,
  udpPort: 41234,
  onPullState: () => ({ version: 1 }),
});

await nodeA.start();

const peers = await nodeA.discoverPeers(2000);
console.log("found peers", peers);

const peerB = peers.find((p) => p.nodeId === "machine-b");
if (peerB) {
  const state = await nodeA.syncWithPeer(peerB, { patch: "hello-from-a" });
  console.log("pulled state from B", state);
}
```

## Lưu ý triển khai LAN

- Hai máy phải cùng subnet/LAN.
- Mở firewall cho `udpPort` (mặc định `41234`) và `httpPort` bạn dùng.
- Trong một số mạng corporate/Wi-Fi khách, broadcast có thể bị chặn.
- Nếu `httpPort` là `0`, server sẽ tự lấy port trống và expose qua `node.syncPort`.

## Scripts (repo)

```bash
npm run build
npm run typecheck
npm test
```

## Development

```bash
npm install
npm run build
npm run typecheck
npm test
```

- Source code: `src/`
- Demo scripts: `examples/`
- Unit tests: `test/`
- Build output: `dist/`

## API endpoints (HTTP Sync)

- `GET /sync/pull`: lấy state hiện tại từ peer.
- `POST /sync/push`: đẩy payload sang peer.

Request body `POST /sync/push`:

```json
{
  "fromNodeId": "machine-a",
  "data": { "message": "hello" }
}
```

## Release checklist

```bash
npm run test
npm run build
npm pack --dry-run
```

Sau đó tăng version trong `package.json` và publish bằng npm.

## Chạy demo thực tế trên 2 máy LAN

- Máy B (terminal trên máy B):

```bash
npm run example:b
```

- Máy A (terminal trên máy A):

```bash
npm run example:a
```

- Tuỳ chỉnh port nếu cần (cả 2 máy phải cùng `UDP_PORT`):

```bash
$env:UDP_PORT=41234; $env:HTTP_PORT=3101; npm run example:b
$env:UDP_PORT=41234; $env:HTTP_PORT=3100; npm run example:a
```
