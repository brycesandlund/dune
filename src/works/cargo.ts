import { rand } from '../geography.ts'
import { Model, iron, steel, rubber, hazard, sides, shade, rust, tau, type V } from './model.ts'
import type { Block } from './space.ts'

export function crate(m: Model, x: number, y: number, z: number, c = iron, scale = 1) {
  const k = scale
  m.box(c, x, y + 0.46 * k, z, 1.37 * k, 0.87 * k, 0.89 * k, 0.09 * k)
  m.box(shade(c, 1.44), x, y + 0.889 * k, z, 1.4 * k, 0.112 * k, 0.96 * k, 0.046 * k)
  for (const s of sides) {
    m.box(rubber, x + 0.478 * s * k, y + 0.49 * k, z, 0.093 * k, 1.025 * k, 0.95 * k, 0.04 * k)
    m.box(steel, x, y + 0.697 * k, z + s * 0.465 * k, 0.33 * k, 0.104 * k, 0.044 * k)
    m.box(hazard, x, y + 0.347 * k, z + s * 0.448 * k, 0.46 * k, 0.183 * k, 0.021 * k)
  }
}

// Fit the local hull around the lid, latches and straps after rotation.
// Only the seven tumbled cases need their own measurement, once at load.
function bounds(rotation: V) {
  const m = new Model()
  m.place([0, 0, 0], rotation, () => crate(m, 0, 0, 0))
  const axis = (n: number) => {
    const p = m.positions.filter((_, i) => i % 3 === n)
    return [Math.min(...p), Math.max(...p)]
  }
  const [left, right] = axis(0),
    [back, front] = axis(2),
    [low, high] = axis(1)
  return {
    x: (left + right) / 2,
    a: (right - left) / 2,
    z: (back + front) / 2,
    b: (front - back) / 2,
    low,
    high,
  }
}
const upright = bounds([0, 0, 0])
function packed(part: number, offset: V, tint = iron, k = 1, rotation?: V) {
  const [x, y, z] = offset
  const hull = rotation ? bounds(rotation) : upright
  return {
    draw(m: Model) {
      m.section(part)
      if (rotation) m.place(offset, rotation, () => crate(m, 0, 0, 0, tint, k))
      else crate(m, x, y, z, tint, k)
    },
    at(level: number): Block {
      return {
        part,
        x: x + hull.x * k,
        z: z + hull.z * k,
        a: hull.a * k,
        b: hull.b * k,
        low: level + y + hull.low * k,
        high: level + y + hull.high * k,
      }
    },
  }
}

// Keep the small offsets independent of the number of lanterns and dwellings.
export function provisions(seed: number, side: number) {
  const dice = rand(seed + side)
  return Array.from({ length: 12 }, (_, i) => {
    const z = [-16, -2, 15][Math.floor(i / 4)] + 1.24 * (i % 4)
    const part = (side < 0 ? 100 : 112) + i
    return packed(part, [27 * side + 0.45 * dice(), 0, z], iron, 1.1)
  })
}

function scatter() {
  const dice = rand(514)
  return Array.from({ length: 31 }, (_, i) => {
    const offset: V = [dice() * 49 + 2, -0.12, dice() * 9 - 32]
    const rotation: V = [dice() * 0.65, dice() * tau, dice() * 0.48]
    if (i % 5 === 0) return { cargo: packed(100 + i / 5, offset, i % 2 ? rust : steel, 1, rotation) }
    return { offset, rotation, width: dice() * 4 + 0.6 }
  })
}
export const spill = scatter()
