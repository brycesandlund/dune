import { stationFall } from './battle.ts'
import { emplacements } from './cover.ts'
import { cellSeed, clamp, rand } from '../geography.ts'

// First-night orbital salvos. The host resolves each hit on the same
// time line the renderer samples, including for a late arrival.
export const bombardment = emplacements.flatMap((bay, battery) => {
  const dice = rand(cellSeed(0x0b17, battery, 107))
  // The last penetrator of each group is aimed at a battery. The rest
  // walk through the motor pools on either side of the avenue.
  return Array.from({ length: 3 }, (_, wave) => {
    const hit = stationFall(battery) - 9 * (2 - wave)
    return Array.from({ length: 4 }, (_, lane) => {
      const id = battery * 12 + wave * 4 + lane
      const primary = wave === 2 && lane === 0
      const place = primary
        ? bay[0]
        : lane === 0
          ? bay[1 + wave]
          : emplacements[(battery + lane + wave) % emplacements.length][3 + ((lane + wave) % 3)]
      const scale = primary ? 1.24 : 0.67 + 0.42 * dice()
      const impact = hit + (lane ? (lane - 1) * 0.95 + 0.39 + 0.78 * dice() : 0)
      const duration = 7.7 + 1.35 * dice()
      const angle = dice() * Math.PI * 2
      const lean = 0.074 + dice() * 0.158
      const offset = primary || !lane ? 0 : 15 * dice()
      return {
        id,
        battery,
        primary,
        impact,
        duration,
        scale,
        casing: 1.54 * scale,
        to: {
          x: place.x + Math.cos(angle) * offset,
          y: place.y + 1.4,
          z: place.z + Math.sin(angle) * offset,
        },
        height: 667 + dice() * 353,
        dx: lean * Math.sin(angle),
        dz: lean * Math.cos(angle),
        brake: 1.49 + 0.71 * dice(),
      }
    })
  }).flat()
})
export type Missile = (typeof bombardment)[number]

// Seconds relative to impact. A long accelerating fall, sharp braking on
// the shield, then a slow passage through it before the last few metres.
export function missilePosition(m: Missile, relative: number) {
  const u = clamp((relative + m.duration) / (m.duration - m.brake))
  const dt = clamp(1 + relative / m.brake)
  const arrest = 0.61
  const q = Math.max(0, u - arrest)
  const remaining = 1 - (u * u - (q * q) / (1 - arrest)) / arrest
  const shield = 31 * m.scale
  const height = (m.height - shield) * remaining + shield * (1 - 0.46 * dt - 0.54 * dt ** 5)
  return { x: m.to.x + height * m.dx, y: m.to.y + height, z: m.to.z + height * m.dz }
}
