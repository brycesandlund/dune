import type { Direction } from './cycle.ts'
import { clamp } from './geography.ts'
import { offset, reticle, type Battlefield } from './combat.ts'
import { obstruction } from './works/space.ts'

export const linkRadius = 160,
  cellSeconds = 40,
  stingRange = 16
export type Seeker = Direction & { yaw: number; pitch: number; until: number; dash: number }
export type PublicSeeker = Direction & { owner: string; yaw: number; pitch: number; strike?: boolean }

// The moving body is deliberately small. Keep its camera one near plane
// off the floor and solids, even when a sprint crosses an entire step.
export function drift(s: Seeker, keys: Set<string>, dt: number) {
  const axis = (key: string) => Number(keys.has(key))
  const f = axis('KeyW') - axis('KeyS'),
    r = axis('KeyD') - axis('KeyA'),
    u = axis('Space') - axis('KeyC')
  const aim = reticle(s.yaw, s.pitch)
  const x = f * aim.x + r * Math.cos(s.yaw),
    y = f * aim.y + u,
    z = f * aim.z - r * Math.sin(s.yaw)
  const length = Math.hypot(x, y, z)
  if (length < 0.001) return
  const speed = keys.has('ShiftLeft') ? 15 : 6.6
  return { v: { x: x / length, y: y / length, z: z / length }, range: speed * dt * Math.min(1, length) }
}

export function travel(world: Battlefield, p: Direction, v: Direction, range: number) {
  const radius = 0.18
  let gap = world.trace(p, v, range + radius)
  for (const h of world.hulls) gap = obstruction(p, v, gap, h)
  const distance = clamp(gap - radius, 0, range)
  // Check the same height field as a footstep. A steep dune in the middle
  // of a long diagonal should stop flight too.
  const steps = Math.ceil(distance / 0.13)
  for (let i = 1; i <= steps; i++) {
    const q = offset(p, v, (distance * i) / steps)
    if (q.y < world.sample(q.x, q.z) + radius) return offset(p, v, (distance * (i - 1)) / steps)
  }
  return offset(p, v, distance)
}
