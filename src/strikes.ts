import { clamp, smooth } from './geography.ts'
import { city } from './plateau.ts'

export const targets = {
  city: { x: city.x, z: city.z, label: 'Arrakeen' },
  harvester: { x: -173, z: 348, label: 'Spice field' },
  refinery: { x: 224, z: -193, label: 'Broken tower' },
}
export type Landmark = keyof typeof targets
export type Target = Landmark | `@${number},${number}`
export const worldLimit = 1_000_000
// The observer, chart and the streamed world all use this same front.
// The last part of the journey is drifting sand beyond the damage zone.
export const scarRadius = 4030
// Existing detonations predate the release timestamp. Never widen an
// old scar over a previously safe landing or an intact district.
export const scarOf = (j: { releasedAt?: number }) => (j.releasedAt === undefined ? 403 : scarRadius)
export const relayDuration = 28
export const relayImpact = 2.32
export const sweepSeconds = 11.6

// All scene passes follow one rising mass. Distances are in scar radii.
// Expansion initially outruns the rise. Once the column has formed, the
// wind carries the crown downrange while the foot stays over the impact.
export function cloudAt(seconds: number) {
  const age = Math.max(0, seconds)
  const t = Math.min(1, age / relayDuration)
  const late = 1 - Math.exp(-Math.max(0, age - relayDuration) / 57)
  const surge = Math.sqrt(1 - Math.exp(-age * 1.52))
  const swell = smooth(t)
  const release = smooth(clamp((age - 1.95) / 5.8))
  const height =
    0.013 +
    0.016 * surge +
    0.764 * t +
    0.825 * swell +
    0.052 * release +
    0.084 * smooth(clamp((age - 4.2) / 7.34)) +
    0.109 * late
  const radius = 0.018 + 0.095 * surge + 0.518 * t + 0.617 * swell + 0.112 * late
  const roll = smooth(clamp((age - 0.66) / 10.6))
  const drift = 0.032 * t + 0.053 * swell + 0.297 * late
  return { height, radius, roll, drift }
}
export function wavefront(age: number) {
  const t = Math.max(0, Math.min(2, age / sweepSeconds))
  return scarRadius * (t + 0.24 * t * (1 - t))
}
export function arrival(range: number) {
  if (range > scarRadius) return Infinity
  return (
    (sweepSeconds * ((2 * range) / scarRadius)) /
    (1.24 + Math.sqrt(1.24 ** 2 - (0.96 * range) / scarRadius))
  )
}

// Preserve named orders in existing runs. Custom locations use exactly
// one canonical integer pair, in the same metres as the terrain window.
export function targetAt(x: number, z: number): Target | undefined {
  if (
    !Number.isSafeInteger(x) ||
    !Number.isSafeInteger(z) ||
    Math.max(Math.abs(x), Math.abs(z)) > worldLimit
  )
    return
  return `@${x},${z}`
}
export function isTarget(key: string): key is Target {
  if (Object.hasOwn(targets, key)) return true
  const [x, z] = key.slice(1).split(',').map(Number)
  return targetAt(x, z) === key
}
export function targetPoint(key: Target) {
  if (!key.startsWith('@')) return targets[key as Landmark]
  const [x, z] = key.slice(1).split(',').map(Number)
  return { x, z, label: 'Grid ' + x + ' / ' + z }
}

export function struck(key: Target | undefined, x: number, z: number, radius = scarRadius) {
  if (!key) return false
  const q = targetPoint(key)
  return (x - q.x) ** 2 + (z - q.z) ** 2 <= radius ** 2
}
