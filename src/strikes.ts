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
