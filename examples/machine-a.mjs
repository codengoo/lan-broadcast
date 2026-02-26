import { LanNode } from '../dist/index.js'

const UDP_PORT = Number(process.env.UDP_PORT ?? 41234)
const HTTP_PORT = Number(process.env.HTTP_PORT ?? 3000)
const DISCOVER_TIMEOUT_MS = Number(process.env.DISCOVER_TIMEOUT_MS ?? 2000)

const node = new LanNode({
    nodeId: 'machine-a',
    udpPort: UDP_PORT,
    httpPort: HTTP_PORT,
    metadata: { role: 'scanner' },
    onPullState: () => ({
        node: 'machine-a',
        updatedAt: Date.now(),
    }),
})

await node.start()
console.log(`[A] started, udp=${UDP_PORT}, http=${node.syncPort}, nodeId=${node.id}`)

const peers = await node.discoverPeers(DISCOVER_TIMEOUT_MS)
console.log('[A] peers found:', peers)

const peer = peers.find(item => item.nodeId === 'machine-b') ?? peers[0]
if (!peer) {
    console.log('[A] no peer found. Ensure machine-b is running and firewall allows UDP/HTTP ports.')
    await node.stop()
    process.exit(0)
}

console.log('[A] sync with peer:', peer)
await node.pushToPeer(peer, { message: `hello from A at ${new Date().toISOString()}` })
const pulled = await node.pullFromPeer(peer)
console.log('[A] pulled state:', pulled)

await node.stop()
console.log('[A] done')
