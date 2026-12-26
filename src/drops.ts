import { cover, distance, toward, type Battlefield } from './combat.ts'
import type { Direction } from './cycle.ts'
import type { HandItem } from './journey.ts'

export type Drop = {
  id: string
  item: HandItem
  ammo?: import('./stores.ts').Ammo
  x: number
  z: number
  yaw: number
}
type Carrier = Direction & { yaw: number }
type Ground = { floor(x: number, z: number): number }

// Re-sample the surface so the prompt and the case follow moving sand.
export function withinReach(
  p: Direction,
  at: Pick<Drop, 'x' | 'z'>,
  ground: Ground,
  world: Battlefield,
) {
  const { x, z } = at
  const y = ground.floor(x, z)
  if (distance(p, { x, y, z }) > 2.65) return false
  const eye = { x: p.x, y: p.y + 1.23, z: p.z }
  const end = { x, y: y + 0.24, z }
  const d = distance(eye, end)
  return cover(world, eye, toward(eye, end), d) >= d - 0.035
}

export function placeDrop(p: Carrier, drops: Drop[], ground: Ground, world: Battlefield) {
  // Try the centre first, then fan out along an arc in front of the player.
  for (const radius of [1.68, 0.86]) {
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

export function nearbyDrop(
  p: Carrier,
  drops: Drop[],
  ground: Ground,
  world: Battlefield,
  accepts?: (id: HandItem) => boolean,
) {
  let best: Drop | undefined
  let score = Infinity
  for (const drop of drops) {
    const dx = drop.x - p.x,
      dz = drop.z - p.z
    const d = Math.hypot(dx, dz)
    if (d > 2.65 || (accepts && !accepts(drop.item))) continue
    // Let players look at a specific case in a group, even when another
    // case is a little closer behind their feet.
    const facing = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / (d || 1)
    if (facing < 0.22 && d > 0.85) continue
    const value = d - 2.4 * facing
    if (value >= score || !withinReach(p, drop, ground, world)) continue
    score = value
    best = drop
  }
  return best
}
