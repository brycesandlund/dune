import { type Basin } from '../geography.ts'
import { foundation } from './space.ts'
import { atBasin } from './operation.ts'

export const traps = [
  { x: -40, z: 14, scale: 1 },
  { x: 18, z: 63, scale: 0.76 },
  { x: 81, z: 0, scale: 0.6 },
]
export function rigging(site: Basin) {
  const kind = site.yard
  const [x, z, h, pitch] =
    kind === 'traps'
      ? [-40, 14, 26, 1.18]
      : kind === 'derelict'
        ? [-45, 12, 9, 0.79]
        : [-20, -1, 14, 0.96]
  return { ...atBasin(site, x, z), y: site.level + h, pitch }
}
export function industrialFloor(level: number, kind: Basin['yard']) {
  const { boxes, solid } = foundation(level)
  if (kind !== 'tower') {
    // The crew lockers remain in the open. Patrols can still cross the
    // central channel, and the aircraft can fly under the broken fan.
    solid(16, -37, 16, 10, 6)
    solid(47, -28, 11, 8, 4)
    if (kind === 'traps') {
      for (const { x, z, scale: s } of traps) {
        solid(x, z, 22 * s, 22 * s, 19 * s)
        solid(x, z, 6 * s, 6 * s, 111 * s, 18 * s)
        solid(x, z, 34 * s, 34 * s, 95 * s, 24 * s)
      }
      solid(-49, 62, 45, 14, 8)
    } else {
      // The duct is largely hollow. Step the rim around the opening
      // to allow movement between the remaining vanes.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 10; i++) {
          const a = ((i - 4) * Math.PI) / 20
          const r = 33 * Math.cos(a)
          const y = 7 + 33 * Math.sin(a)
          if (y >= -5) solid(-45 + side * r, 12 - y * 0.12, 9, 10, y + 6, y - 5)
        }
      }
      solid(-45, 11, 19, 14, 16)
      solid(-45, 6, 50, 11, 44, 31)
      solid(-45, 9, 6, 6, 34, 16)
      solid(-45, 10, 52, 6, 11, 5)
      for (let i = 0; i < 8; i++) {
        const y = 3 + i * 0.69
        solid(-39 + 5.2 * i, 13 + 5.23 * i, 17, 6, y + 3, y - 2.6)
      }
      solid(35, 58, 91, 24, 19)
      solid(84, 19, 13, 46, 9)
    }
    return boxes
  }
  solid(-28, 19, 33, 30, 76)
  solid(-28, 19, 38, 38, 52, 31)
  solid(-28, 19, 26, 27, 104, 50)
  solid(-43, 17, 8, 42, 32)
  for (const x of [27, 51, 75]) solid(x, 44, 18, 18, 43)
  solid(4, 39, 19, 17, 30)
  solid(32, -7, 6, 6, 29)
  solid(58, -7, 11, 15, 17)
  solid(-10, -7, 6, 6, 29)
  solid(4, -7, 78, 6, 31, 24)
  solid(14, 44, 86, 6, 31, 24)
  solid(-69, -18, 13, 60, 10)
  solid(-54, 46, 20, 19, 38)
  solid(-73, 46, 17, 17, 39)
  solid(18, -42, 12, 18, 7)
  solid(23, -51, 6, 6, 5)
  solid(7, -33, 6, 8, 9)
  solid(43, -39, 9, 9, 7)
  for (const x of [-4, 1, 7]) solid(x, -21, 4, 3, 2.8)
  return boxes
}
