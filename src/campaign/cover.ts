import { burrows, city, cityLevel, under } from '../landmarks.ts'
import type { Structure } from '../works/space.ts'
import { trail } from './atlas.ts'
import { stationFall } from './battle.ts'
import { cityAge, stations, type War } from './state.ts'

// A defensive post, flanked by two parked skiffs. Both server hit tests
// and client prediction see exactly the equipment currently on duty.
// Motor pools in the palace courts and along the avenues. They follow
// the local battery's fall, allegiance and persistent damage state.
const motorPools = [
  [
    [465, 68],
    [465, 84],
    [465, 100],
  ],
  [
    [465, -68],
    [465, -84],
    [465, -100],
  ],
  [
    [262, -212],
    [284, -212],
    [308, -212],
  ],
  [
    [20, -114],
    [42, -114],
    [64, -114],
  ],
  [
    [20, 114],
    [42, 114],
    [64, 114],
  ],
]
export const emplacements = stations.map(({ x, z }, index) => [
  { x, z, y: cityLevel, a: 5.75, b: 7.6, h: 6.7 },
  ...[-1, 1].map((s) => ({
    x: x + s * 13.25,
    z: z + (z < city.z ? 3 : -3),
    y: cityLevel,
    a: 5.73,
    b: 3.42,
    h: 3.3,
  })),
  ...motorPools[index].map(([a, b]) => ({
    x: city.x + a,
    z: city.z + b,
    y: cityLevel,
    a: 5.73,
    b: 3.42,
    h: 3.3,
  })),
])
export const defenceId = (side: number, index: number, asset = 0) => 'f' + side + index + asset
export function fleetAt(w: War, time: number) {
  return w.victory !== undefined ? 2 : time >= w.occupied ? 1 : 0
}
export function overrun(w: War, t: number, index: number) {
  if (w.victory !== undefined) return false
  if (t >= w.occupied && w.rallyAt === undefined) return t < w.occupied + 42
  return cityAge(w, t) > stationFall(index)
}

// A cave-in remains solid even when its district is unloaded or every
// interior prop has been cleared. Keep the vault and other burrows open.
export const falls: Structure[] = burrows.map((b) => ({
  site: { ...under(b, 0, -142), cos: b.turn, sin: 0 },
  reach: 58,
  boxes: Array.from({ length: 9 }, (_, i) => {
    const k = Math.abs(i - 4)
    return {
      x: (i - 4) * 8,
      z: 0,
      a: 4.01,
      b: 16 - k * 0.92,
      low: b.level - 3,
      high: b.level + 28 - k * 5,
    }
  }),
}))
export const cache = { x: trail.x - 2.96, z: trail.z }
