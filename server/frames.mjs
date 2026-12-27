// Chromium's estimated byte position for a variable-rate MP3 can be a
// second off even when currentTime looks exact. Index complete MPEG-1
// Layer III frames once per recording. Keep byte offsets, never PCM.
const bitrates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const rates = [44100, 48000, 32000]

export function frameIndex(data) {
  let offset = 0
  if (data.toString('ascii', 0, 3) === 'ID3') {
    const size = data.subarray(6, 10).reduce((total, n) => total * 128 + (n & 127), 0)
    offset = 10 + size + (data[5] & 16 ? 10 : 0)
  }
  const frames = []
  const rate = rates[(data[offset + 2] >> 2) & 3]
  if (!rate) return
  let first = true
  while (offset + 4 <= data.length) {
    if (data[offset] !== 255 || (data[offset + 1] & 254) !== 250) break
    const h = data[offset + 2],
      kbps = bitrates[h >> 4]
    if (!kbps || rates[(h >> 2) & 3] !== rate) break
    const length = Math.floor((144000 * kbps) / rate) + ((h >> 1) & 1)
    if (offset + length > data.length) break
    const info = offset + 4 + (data[offset + 3] >> 6 === 3 ? 17 : 32)
    if (!first || !['Xing', 'Info'].includes(data.toString('ascii', info, info + 4))) frames.push(offset)
    first = false
    offset += length
  }
  if (!frames.length) return
  const offsets = Uint32Array.from(frames)
  const frame = (ms) => Math.round((ms * rate) / (1000 * 1152))
  const seek = (ms) => offsets[frame(ms)]

  // Short, equally spaced blocks for scheduling a common loop. Decode a
  // few extra frames on either side for the MP3 bit reservoir and fades.
  // Every range is relative to the same permitted suffix as the player.
  seek.loop = (ms) => {
    const first = frame(ms)
    const count = offsets.length - first
    if (count <= 0) return
    const seconds = 1152 / rate
    const duration = count * seconds
    const step = Math.ceil(count / Math.max(1, Math.round(duration / 9)))
    const parts = []
    for (let i = 0; i < count; i += step) {
      const lead = Math.min(i, 10)
      parts.push({
        from: offsets[first + i - lead] - offsets[first],
        to: (offsets[first + i + step + 4] ?? offset) - offsets[first] - 1,
        skip: lead * seconds,
      })
    }
    return { duration, stride: step * seconds, parts }
  }
  return seek
}
