import { cover, distance, reticle, toward, type Sightline } from './combat.ts'
import type { Direction } from './cycle.ts'
import type { Loot } from './loot.ts'
import type { HandItem } from './journey.ts'

export type Drop = {
  id: string
  x: number
  z: number
  yaw: number
} & ({ item: HandItem; ammo?: import('./stores.ts').Ammo } | { item: 'pack'; contents: Loot[] })
type Carrier = Direction & { yaw: number }
type Ground = { floor(x: number, z: number): number }

// Re-sample the surface so the prompt and the case follow moving sand.
export function withinReach(p: Direction, at: Pick<Drop, 'x' | 'z'>, ground: Ground, world: Sightline) {
  const { x, z } = at
  const y = ground.floor(x, z)
  if (distance(p, { x, y, z }) > 2.65) return false
  const eye = { x: p.x, y: p.y + 1.23, z: p.z }
  const end = { x, y: y + 0.24, z }
  const d = distance(eye, end)
  return cover(world, eye, toward(eye, end), d) >= d - 0.035
}

export function placeDrop(
  p: Carrier,
  drops: Drop[],
  ground: Ground,
  world: Sightline,
  radii = [1.68, 0.86],
) {
  // Try the centre first, then fan out along an arc in front of the player.
  for (const radius of radii) {
    for (const step of [0, 1, -1, 2, -2, 3, -3]) {
      const yaw = p.yaw + step * (0.8 / radius)
      const x = p.x + radius * Math.sin(yaw)
      const z = p.z + radius * Math.cos(yaw)
      if (drops.some((d) => Math.hypot(d.x - x, d.z - z) < 0.75)) continue
      if (Math.abs(ground.floor(x, z) - p.y) > 1.12) continue
      if (withinReach(p, { x, z }, ground, world)) return { x, z, yaw: p.yaw }
    }
  }
}

// Keep the pack by the shoulder, clear of the body and other packs.
// If enclosed, leave it at the feet rather than losing the inventory.
export function leavePack(
  who: Carrier & { landing?: { x: number; z: number } },
  contents: Loot[],
  drops: Drop[],
  serial: () => number,
  ground: Ground & Pick<Sightline, 'trace'>,
) {
  if (!contents.length) return
  const { x, z } = who.landing ?? who
  const anchor = { x, z, y: ground.floor(x, z), yaw: who.yaw + Math.PI / 2 }
  const world: Sightline = {
    sample: (x, z) => ground.floor(x, z),
    trace: (p, v, d) => ground.trace(p, v, d),
  }
  const spot = placeDrop(anchor, drops, ground, world, [0.88, 1.55]) ?? { x, z, yaw: who.yaw }
  drops.push({ ...spot, id: 'drop/' + serial(), item: 'pack', contents })
}

type Look = Carrier & { eye?: number; pitch?: number }
// Reviving is the default. Deliberately looking down at the pack lets
// someone collect it without automatically reviving a fallen opponent.
export function lookingAtPack(p: Look, drop: Drop, ground: Ground) {
  if (drop.item !== 'pack' || p.pitch === undefined || p.eye === undefined) return false
  const x = drop.x - p.x,
    y = ground.floor(drop.x, drop.z) + 0.18 - p.y - p.eye,
    z = drop.z - p.z
  const aim = reticle(p.yaw, p.pitch)
  const along = x * aim.x + y * aim.y + z * aim.z
  return along > 0 && x * x + y * y + z * z - along * along < 0.39 ** 2
}

export function nearbyDrop(
  p: Look,
  drops: Drop[],
  ground: Ground,
  world: Sightline,
  accepts?: (drop: Drop) => boolean,
) {
  let best: Drop | undefined
  let score = Infinity
  for (const drop of drops) {
    const dx = drop.x - p.x,
      dz = drop.z - p.z
    const d = Math.hypot(dx, dz)
    if (d > 2.65 || (accepts && !accepts(drop))) continue
    // Let players look at a specific case in a group, even when another
    // case is a little closer behind their feet.
    const facing = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / (d || 1)
    const focus = lookingAtPack(p, drop, ground)
    if (!focus && facing < 0.22 && d > (drop.item === 'pack' ? 1.12 : 0.85)) continue
    const value = d - 2.4 * facing - (focus ? 9 : 0)
    if (value >= score || !withinReach(p, drop, ground, world)) continue
    score = value
    best = drop
  }
  return best
}
