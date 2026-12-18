import {
  Model,
  shade,
  sides,
  glass,
  iron,
  steel,
  brass,
  rubber,
  hazard,
  beacon,
  type Paint,
} from './model.ts'
import { blade, type Weapon } from '../arms.ts'

const alloy: Paint = [0.205, 0.213, 0.22]
const black: Paint = [0.065, 0.071, 0.072]
const ivory: Paint = [0.9, 0.823, 0.641]
// Action points forward along positive Z. The origin lies at the centre
// of the closed hand, for both first-person and patrol use.
export function weapon(w: Weapon) {
  const m = new Model()
  if (blade(w)) {
    const ivoryBlade = w === 'crysknife'
    m.post(black, 0, -0.093, 0, 0.019, 0.215)
    m.post(brass, 0, -0.093, 0, 0.024, 0.018)
    for (let n = 0; n < 10; n++) m.post(iron, 0, 0.016 * n - 0.076, 0, 0.021, 0.006)
    m.box(steel, 0, 0.099, 0, 0.052, 0.028, ivoryBlade ? 0.085 : 0.215, 0.014)
    const zones = ivoryBlade
      ? [
          [0.102, 0.028, 0.0],
          [0.21, 0.032, 0.004],
          [0.33, 0.024, 0.021],
          [0.416, 0.014, 0.041],
          [0.49, 0.001, 0.078],
        ]
      : [
          [0.109, 0.032, 0],
          [0.23, 0.027, 0],
          [0.757, 0.018, 0.009],
          [0.923, 0.011, 0.016],
          [0.974, 0.001, 0.033],
        ]
    const c = ivoryBlade ? ivory : steel
    m.join(
      c,
      zones.map(([y, r, z]) => [
        [0, y, z - r],
        [r * 0.31, y, z - r * 0.3],
        [r * 0.28, y, z + r * 0.33],
        [0, y, z + r],
        [-r * 0.28, y, z + r * 0.33],
        [-r * 0.31, y, z - r * 0.3],
      ]),
    )
    for (const s of sides)
      m.rail(
        shade(c, 0.6),
        [s * 0.008, 0.117, 0.003],
        [s * 0.005, ivoryBlade ? 0.314 : 0.709, 0.015],
        0.00175,
        4,
      )
    return m
  }
  const pistol = w === 'maula'
  const tube = w === 'launcher',
    big = w === 'cutter' || tube
  const r = big ? 0.122 : pistol ? 0.026 : 0.051
  const y = big ? 0.217 : 0.092
  const z = big ? 0.967 : pistol ? 0.242 : 0.869
  m.place([0, 0.003, 0.003], [-0.17, 0, 0], () => {
    m.box(black, 0, 0, 0, 0.045, 0.162, 0.067, 0.006)
    for (let j = 0; j < 8; j++) m.box(iron, 0, -0.066 + j * 0.014, 0, 0.048, 0.006, 0.069, 0.002)
  })
  m.box(iron, 0, y * 0.56, 0, 0.05, y, 0.074, 0.008)
  m.box(steel, 0, 0.002, 0.064, 0.018, 0.012, 0.087)
  m.box(steel, 0, 0.027, 0.105, 0.018, 0.061, 0.011)
  if (!pistol) {
    m.box(black, 0, y - 0.047, -0.271, 0.071, 0.126, 0.388, 0.018)
    m.box(rubber, 0, y - 0.056, -0.465, 0.076, 0.168, 0.046, 0.016)
    m.box(iron, 0, 0.036, 0.35, 0.066, 0.117, 0.285, 0.012)
  }
  const start = tube ? -0.507 : -0.105
  m.rail(black, [0, y, start], [0, y, z], r, 12)
  if (!tube) {
    m.box(alloy, 0, y, pistol ? 0.042 : 0.131, r * 2.38, r * 2.32, pistol ? 0.268 : 0.51, r * 0.33)
    m.box(iron, 0, y + r, 0.017, r * 1.59, r * 0.57, pistol ? 0.22 : 0.296, r * 0.16)
  }
  for (const s of sides) {
    if (pistol) {
      m.box(black, s * 0.031, y, 0.031, 0.006, 0.046, 0.186)
      m.box(brass, s * 0.034, y, 0.063, 0.004, 0.006, 0.08)
    } else {
      m.box(iron, r * s, y, 0.293, 0.038, 0.063, 0.476, 0.01)
      for (let i = 0; i < 14; i++)
        m.box(steel, (r + 0.019) * s, y, 0.087 + i * 0.031, 0.007, 0.056, 0.011)
      m.box(hazard, r * s, y - r * 0.49, 0.054, 0.011, 0.043, 0.113)
      m.box(beacon, (r + 0.01) * s, y + 0.026, -0.041, 0.013, 0.006, 0.044)
    }
  }
  const rings = big ? 14 : pistol ? 4 : 10
  for (let n = 0; n < rings; n++) {
    const tip = z - (big ? 0.042 : pistol ? 0.014 : 0.034) * n
    m.rail(
      n === 2 ? brass : n % 2 ? iron : alloy,
      [0, y, tip],
      [0, y, tip + (big ? 0.027 : 0.012)],
      r * 1.117,
      12,
    )
  }
  m.rail(rubber, [0, y, z], [0, y, z + 0.036], r * 0.74, 16)
  if (w === 'lasgun' || w === 'cutter') {
    const offset = y + r * 1.44 + 0.03
    m.box(black, 0, offset - 0.05, 0.13, 0.04, 0.087, 0.24)
    m.rail(iron, [0, offset, -0.114], [0, offset, 0.334], 0.041, 18)
    for (const a of [-0.114, 0.334]) {
      m.rail(alloy, [0, offset, a - 0.03], [0, offset, a + 0.03], 0.052, 18)
      m.rail(glass, [0, offset, a - 0.032], [0, offset, a + 0.033], 0.041, 18)
    }
    m.post(steel, 0, offset + 0.036, 0.174, 0.032, 0.024, 16)
  } else {
    m.box(iron, 0, y + r + 0.018, z - 0.032, 0.008, 0.034, 0.02)
    for (const s of sides) m.box(black, 0.013 * s, y + r + 0.022, -0.056, 0.009, 0.025, 0.036)
  }
  return m
}
