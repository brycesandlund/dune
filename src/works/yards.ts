import { type Basin } from '../geography.ts'
import { tankDeck, towerDeck, platform } from './access.ts'
import { foundation } from './space.ts'
import { spill } from './cargo.ts'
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
  const { boxes, solid, section } = foundation(level)
  if (kind !== 'tower') {
    // The crew lockers remain in the open. Patrols can still cross the
    // central channel, and the aircraft can fly under the broken fan.
    section(null, 1)
    solid(16, -37, 16, 10, 6)
    section(null, 2)
    solid(47, -28, 11, 8, 4)
    for (const item of spill) if (item.cargo) boxes.push(item.cargo.at(level))
    if (kind === 'traps') {
      for (const [n, { x, z, scale: s }] of traps.entries()) {
        section(null, n + 3)
        solid(x, z, 24 * s, 24 * s, 19 * s).round = true
        solid(x, z, 6 * s, 6 * s, 111 * s, 18 * s).round = true
        solid(x, z, 34 * s, 34 * s, 95 * s, 24 * s)
      }
      section(null, 6)
      solid(-49, 62, 45, 14, 8)
    } else {
      // The duct is largely hollow. Step the rim around the opening
      // to allow movement between the remaining vanes.
      section(null, 3)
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
      section(null, 4)
      // The last four bays of the broken girder are open. Leave the
      // corridor between the ribs clear, with cover behind each brace.
      for (let i = -5; i <= 5; i++) {
        const x = 35 + 8.2 * i,
          y = 3.4 - 0.093 * (x - 35)
        if (i < 2) {
          solid(x, 58, 8.22, 21, y + 7.25, y - 7.4)
          continue
        }
        for (const side of [-1, 1]) {
          const z = 58 + side * 10.4
          solid(x - 4, z, 0.65, 2.61, y + 6.9, y - 6.2)
          solid(x, z, 8.35, 2.38, y + 7.6, y + 5.1)
          for (let j = -2; j <= 2; j++) {
            const h = y - j * 2.68
            if (h + 1.75 > 0) solid(x + 1.64 * j, z, 1.95, 1.1, h + 1.75, h - 1.75)
          }
        }
      }
      section(null, 5)
      solid(84, 19, 13, 46, 9)
    }
    return boxes
  }
  section(null, 1)
  function scrubber(id: number, x: number, y: number, z: number, r: number, h: number, side = -1) {
    section(null, id)
    const half = r + 0.22
    solid(x, z, 2 * half, 2 * half, y + h + 3, y).round = true
    boxes.push(platform(tankDeck(x, y, z, r, h, side), level, id))
  }
  solid(-28, 19, 35, 33, 73)
  solid(-28, 19, 30, 28, towerDeck.top, 73)
  boxes.push(platform(towerDeck, level, 1))
  solid(-28, 19, 38, 38, 52, 31)
  scrubber(1, -34, 70, 15, 6.35, 36, 1)
  scrubber(1, -22, 66, 25, 5.1, 25)
  solid(-43, 17, 8, 42, 32)
  for (const x of [27, 51, 75]) {
    scrubber(5 + (x - 27) / 24, x, -3, 44, 9.1, x === 27 ? 49 : x === 51 ? 37 : 29)
    solid(x + 4.6, 31, 2.8, 2.8, 24.6, 2.6).round = true
  }
  section(null, 8)
  solid(4, 39, 19, 17, 30)
  section(null, 2)
  solid(32, -7, 6, 6, 29)
  section(null, 3)
  solid(58, -7, 11, 15, 17)
  section(null, 2)
  solid(-10, -7, 6, 6, 29)
  solid(4, -7, 78, 6, 31, 24)
  section(null, 4)
  solid(14, 44, 86, 6, 31, 24).bearings = [1, 5, 6]
  section(null, 11)
  solid(-69, -18, 13, 60, 10)
  scrubber(9, -54, -4, 46, 8, 40)
  scrubber(10, -73, -4, 46, 8, 40)
  section(null, 13)
  solid(18, -42, 12, 18, 7)
  solid(23, -51, 6, 6, 5)
  solid(7, -33, 6, 8, 9)
  solid(43, -39, 9, 9, 7)
  section(null, 12)
  for (const x of [-4, 1, 7]) solid(x, -21, 4, 3, 2.8)
  return boxes
}
