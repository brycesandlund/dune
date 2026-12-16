import type { Direction } from './cycle.ts'
export type Light = { angle: number; shear: number; swap: boolean; reverse: boolean }

// Scan from the nearest major axis, shearing along the other axis. Two
// lateral samples per cell keep a shallow, oblique shadow edge continuous.
export function projection(dir: Direction): Light {
  const swap = Math.abs(dir.x) > Math.abs(dir.z)
  const major = swap ? dir.x : dir.z
  const minor = swap ? dir.z : dir.x
  return {
    angle: Math.asin(Math.max(0, Math.min(1, dir.y))),
    shear: major ? (-2 * minor) / major : 0,
    swap,
    reverse: major < 0,
  }
}
