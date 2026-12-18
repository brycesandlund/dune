import type { WormView } from '../worm.ts'
import { sandShift } from '../wake.ts'
import { atBasin } from './operation.ts'
import type { FieldSite } from './space.ts'
import type { Terrain } from '../terrain.ts'
import { clamp, smooth } from '../geography.ts'

type Ground = Pick<Terrain, 'sandWeight'>

// One common displaced bed for people, machinery and loose equipment.
export function groundRise(waves: WormView[], ground: Ground, x: number, z: number) {
  let y = 0
  for (const w of waves) {
    if (Math.abs(x - w.x) > w.r * 6 || Math.abs(z - w.z) > w.r * 6) continue
    y += sandShift(w, x, z)
  }
  return y === 0 ? 0 : y * ground.sandWeight(x, z)
}

// Fit the rigid chassis to the average of its six track contacts. The
// hoist takes its load progressively as the crawler clears the ground.
export function chassis(
  site: FieldSite,
  x: number,
  elevation: number,
  age: number,
  waves: WormView[],
  ground: Ground,
) {
  const contact = 1 - smooth(clamp(elevation / 12))
  const sink = smooth(clamp(age / 1.48))
  let height = 0,
    roll = 0,
    pitch = 0
  if (waves.length && contact > 0 && sink < 1) {
    for (const a of [-1, 0, 1])
      for (const b of [-1, 1]) {
        const p = atBasin(site, x + a * 34 - 5, b * 15.5)
        const shift = groundRise(waves, ground, p.x, p.z) * contact
        height += shift / 6
        roll += (shift * a) / 136
        pitch -= (shift * b) / 93
      }
  }
  return {
    height: height - 85 * sink,
    roll: Math.atan(roll) - sink * 0.61,
    pitch: Math.atan(pitch) + sink * 0.22,
    hidden: sink === 1,
  }
}

export function engulfing(w: WormView, x: number, z: number, radius = 0) {
  if (!w.bites) return false
  const dx = x - w.x,
    dz = z - w.z
  const reach = 0.94 * w.r + radius
  if (w.radial) return Math.hypot(dx, dz) < reach
  const forward = dx * w.dx + dz * w.dz
  return (
    forward >= -0.49 * w.r - radius &&
    forward <= 0.08 * w.r + radius &&
    Math.abs(dx * w.dz - dz * w.dx) < reach
  )
}

// Move across the track before the head arrives. For a buried strike
// run directly away from the fixed centre of the sinking bed.
export function escape(waves: WormView[], x: number, z: number) {
  let risk = 0
  let exit
  for (const w of waves) {
    const dx = x - w.x,
      dz = z - w.z
    if (w.fade < 0.22 || w.speed <= 0) continue
    const d = Math.hypot(dx, dz)
    if (d > w.r * 1.5 + w.speed * 6) continue
    const across = dx * w.dz - dz * w.dx
    const along = dx * w.dx + dz * w.dz
    if (
      w.radial
        ? w.elapsed > 1.65 || d > 1.3 * w.r + 8
        : along < -0.4 * w.r || Math.abs(across) > w.r * 1.33 + 12
    )
      continue
    const score = w.r / (d + 1)
    if (score <= risk) continue
    risk = score
    const sign = across < 0 ? -1 : 1
    exit = w.radial
      ? { x: x + (dx || 0.01) * 10, z: z + dz * 10 }
      : { x: x + 100 * sign * w.dz, z: z - 100 * sign * w.dx }
  }
  return exit
}
