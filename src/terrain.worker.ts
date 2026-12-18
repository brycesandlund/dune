import { Generator, type Request, type Restore } from './stream.ts'

const generator = new Generator()
self.onmessage = ({
  data,
}: MessageEvent<Request | Restore | { light: Request['light']; shadows: Uint8Array }>) => {
  if ('restore' in data) return generator.restore(data)
  if ('shadows' in data) {
    const map = generator.relight(data.light, data.shadows)
    self.postMessage(map, { transfer: [map.shadows.buffer, map.ridge.buffer] })
    return
  }
  const batch = generator.build(data)
  const { height, light, shadows } = batch.field
  const transfer = [height.buffer, light.buffer, shadows.buffer, batch.bed.buffer, batch.ridge.buffer]
  for (const { base, dust } of batch.added) {
    for (const a of Object.values(base)) transfer.push(a.buffer)
    if (dust) for (const a of Object.values(dust)) transfer.push(a.buffer)
  }
  self.postMessage(batch, { transfer })
}
