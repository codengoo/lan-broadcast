import { LanNode } from '../dist/index.js'

const UDP_PORT = Number(process.env.UDP_PORT ?? 41234)
const HTTP_PORT = Number(process.env.HTTP_PORT ?? 3001)

const node = new LanNode({
    nodeId: 'machine-b',
    udpPort: UDP_PORT,
    httpPort: HTTP_PORT,
    metadata: { role: 'listener' },
    onPullState: () => ({
        node: 'machine-b',
        updatedAt: Date.now(),
    }),
    onReceivePush: ({ fromNodeId, data }) => {
        console.log('[B] received push from', fromNodeId, data)
    },
})

await node.start()
console.log(`[B] ready, udp=${UDP_PORT}, http=${node.syncPort}, nodeId=${node.id}`)
console.log('[B] waiting for discovery and sync... Press Ctrl+C to stop')

process.on('SIGINT', async () => {
    console.log('\n[B] stopping...')
    await node.stop()
    process.exit(0)
})
