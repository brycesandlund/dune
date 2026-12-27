import { clamp, smooth } from './geography.ts'
import type { Terrain } from './terrain.ts'
import { bitePhase, type WormView } from './worm.ts'
import { sandShift } from './wake.ts'

// One slice for each active head. X runs across the shoulders, Z along
// the charge. Store the moving bed height, entrainment and outward speed
// in mouth units. The ray marcher can follow a crest over real dunes
// even when the viewer looks straight along the moving surface.
export const section = 44
const hill = (x: number) => Math.max(0, 1 - x * x) ** 2
// The wake cross section is fixed in mouth units. Reuse its terms across
// every head and frame, sampling the landscape only under active cells.
const profile = Array.from({ length: section * section }, (_, i) => {
  const f = (Math.floor(i / section) / (section - 1) - 0.72) * 6
  const stern = Math.max(0, -f)
  const across = ((i % section) / (section - 1) - 0.5) * 6
  const side = Math.abs(across)
  const edge = side - 1.14 - 0.36 * stern
  const arc = Math.hypot(0.63 * side, 0.89 * f) - 0.82
  const front = hill(arc * 2.14) * smooth(clamp((f + 0.58) * 1.03))
  const flank = hill(edge * 1.24) * hill((f + 0.96) * 0.37)
  const back = hill((side - 0.58 - 0.42 * stern) * 1.15) * hill((f + 1.67) * 0.44)
  const cross = hill(side * 0.65) * hill(f * 0.77)
  return {
    f,
    across,
    front,
    flank,
    depth: 0.64 * cross + 0.48 * back,
    radius: Math.hypot(f, side),
    feather: smooth(clamp((3 - side) * 2)),
  }
})

export function surgeSlice(buffer: Uint8Array, slot: number, w: WormView, ground: Terrain) {
  const base = slot * section * section * 4
  // Keep an ambush utterly clear until the rim actually crosses the bed.
  // Then throw a thin outward skirt, leaving the centre open to view.
  const stroke = w.radial ? bitePhase(w.elapsed, w.r) : 0
  const blast = w.radial
    ? smooth(clamp((stroke + 0.27) / 0.57)) * (1 - smooth(clamp((stroke - 1.1) / 3.4)))
    : 1
  if (!blast || w.fade <= 0 || w.range > 1400 + w.r * 5) {
    buffer.fill(0, base, base + section * section * 4)
    return
  }
  for (let i = 0; i < profile.length; i++) {
    const { f, across, front, flank, depth, radius, feather } = profile[i]
    const buried = (1 - w.lift) * depth
    const ring = w.radial ? hill((radius - 1.02 - 0.097 * stroke) * 2.51) : 0
    const energy = w.radial ? blast * ring : clamp(0.88 * front + 0.97 * flank + buried)
    const k = base + i * 4
    if (energy < 0.0001) {
      buffer[k] = 128
      buffer[k + 1] = 0
      buffer[k + 2] = buffer[k + 3] = 0
      continue
    }
    const x = w.x + w.r * (f * w.dx - across * w.dz)
    const z = w.z + w.r * (f * w.dz + across * w.dx)
    const h = ground.sample(x, z, false)
    const y = (h - w.height + sandShift(w, x, z)) / w.r
    buffer[k] = Math.round(255 * clamp(0.5 + 0.29 * y))
    buffer[k + 1] = Math.round(255 * energy * feather)
    buffer[k + 2] = Math.round(
      255 * (w.radial ? 0.51 * ring : clamp(0.45 * front + flank + 0.63 * buried)),
    )
    buffer[k + 3] = Math.round(255 * (w.radial ? ring : clamp(front + 0.19 * flank)))
  }
}
