import { clamp, smooth } from './geography.ts'
import { stormAt, stormExposure } from './storm.ts'
import type { Direction } from './cycle.ts'
import type { Structure } from './works/space.ts'

// Sample the same moving volume for every pilot. The short gusts carry a
// column sideways, while slower coherent downdrafts make altitude valuable.
export function turbulence(seed: number, time: number, p: Direction, preview?: number) {
  const front = stormAt(seed, time, p.z, preview, p.x)
  const { wind, force } = stormExposure(front, p.z, p.x)
  const strength = wind * smooth(clamp((front.height + 60 - p.y) / 160))
  const gust = strength * force
  if (strength <= 0) return
  const a = time * 1.13 + p.x * 0.009 + p.z * 0.005 + (seed % 71)
  const b = time * 2.87 - p.x * 0.016 + p.y * 0.01 + (seed % 41)
  return {
    strength,
    x: gust * (31 * Math.sin(a) + 13 * Math.sin(b)),
    z: gust * (-19 + 15 * Math.cos(0.81 * a) + 9 * Math.sin(b * 1.73)),
    y: gust * (-5 + 17 * Math.sin(0.73 * a + 2.1) + 11 * Math.sin(b * 0.76)),
    roll: gust * (0.43 * Math.sin(2.11 * a) + 0.21 * Math.cos(1.6 * b)),
  }
}

export type Gust = ReturnType<typeof turbulence>
export const fatalSpeed = 24
export const airEndurance = 360

// Intersect the intervals where the moving boxes overlap in height and
// on both sets of local axes. Positions are at the END of the step. Using
// relative motion catches fast passes without a player-order advantage.
// Return closing distance along the contact normal, so skimming the side
// of a carrier isn't as punishing as flying head-on into it.
export function sweptContact(
  a: Structure,
  da: Direction,
  b: Structure,
  db: Direction,
  ignoreOverlap = false,
) {
  const p = a.site,
    q = b.site
  const dx = da.x - db.x,
    dy = da.y - db.y,
    dz = da.z - db.z
  const max = a.reach + b.reach
  if (Math.abs(p.x - q.x) > max + Math.abs(dx) || Math.abs(p.z - q.z) > max + Math.abs(dz)) return 0
  let enter = 0,
    leave = 1,
    closing = 0
  function clip(end: number, shift: number, extent: number) {
    if (Math.abs(shift) < 1e-8) return Math.abs(end) <= extent
    const speed = Math.abs(shift)
    const near = 1 - end / shift - extent / speed
    if (near > enter) {
      enter = near
      closing = speed
    }
    leave = Math.min(leave, 1 - end / shift + extent / speed)
    return enter <= leave
  }
  const cos = Math.abs(p.cos * q.cos + p.sin * q.sin)
  const sin = Math.abs(p.cos * q.sin - p.sin * q.cos)
  let first = Infinity,
    speed = 0
  for (const u of a.boxes)
    for (const v of b.boxes) {
      enter = -Infinity
      leave = Math.min(first, 1)
      closing = 0
      const y = (u.low + u.high - v.low - v.high) * 0.5
      if (!clip(y, dy, (u.high - u.low + v.high - v.low) * 0.5)) continue
      const x = p.x - q.x + u.x * p.cos - u.z * p.sin - v.x * q.cos + v.z * q.sin
      const z = p.z - q.z + u.x * p.sin + u.z * p.cos - v.x * q.sin - v.z * q.cos
      if (
        !clip(x * p.cos + z * p.sin, dx * p.cos + dz * p.sin, u.a + cos * v.a + sin * v.b) ||
        !clip(z * p.cos - x * p.sin, dz * p.cos - dx * p.sin, u.b + sin * v.a + cos * v.b) ||
        !clip(x * q.cos + z * q.sin, dx * q.cos + dz * q.sin, v.a + cos * u.a + sin * u.b) ||
        !clip(z * q.cos - x * q.sin, dz * q.cos - dx * q.sin, v.b + sin * u.a + cos * u.b)
      )
        continue
      if (leave < 0 || enter > 1) continue
      // Objects already touching must be able to back out.
      if (enter < 0 && (ignoreOverlap || x * dx + y * dy + z * dz >= 0)) continue
      first = Math.max(0, enter)
      speed = closing
    }
  return speed
}
