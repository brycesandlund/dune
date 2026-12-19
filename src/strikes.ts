import { city } from './plateau.ts'

export const targets = {
  city: { x: city.x, z: city.z, label: 'Arrakeen' },
  harvester: { x: -173, z: 348, label: 'Spice field' },
  refinery: { x: 224, z: -193, label: 'Broken tower' },
}
export type Landmark = keyof typeof targets
export type Target = Landmark | `@${number},${number}`
export const worldLimit = 1_000_000
export const scarRadius = 403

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

export function struck(key: Target | undefined, x: number, z: number) {
  if (!key) return false
  const q = targetPoint(key)
  return (x - q.x) ** 2 + (z - q.z) ** 2 <= scarRadius ** 2
}
