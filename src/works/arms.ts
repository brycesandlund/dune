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
import { barrel, blade, type Weapon } from '../arms.ts'

const alloy: Paint = [0.205, 0.213, 0.22]
const black: Paint = [0.065, 0.071, 0.072]
const ivory: Paint = [0.9, 0.823, 0.641]
// Long open rails and a ribbed ceramic heat jacket around a segmented
// emitter. Leave a channel along the top so the hot core is visible.
function siege(m: Model, y: number, z: number, muzzle: number) {
  const ceramic: Paint = [0.47, 0.408, 0.289, 1],
    copper: Paint = [0.51, 0.244, 0.111]
  const ember: Paint = [1.56, 0.202, 0.039, 3]
  m.box(black, 0, y - 0.016, 0.026, 0.254, 0.223, 0.577, 0.037)
  m.box(iron, 0, y, 0.193, 0.272, 0.249, 0.337, 0.022)
  m.box(steel, 0, y + 0.124, 0.142, 0.136, 0.028, 0.403, 0.011)
  m.box(rubber, 0, y + 0.137, 0.026, 0.11, 0.03, 0.236, 0.01)
  for (let i = 0; i < 6; i++)
    m.box(i < 5 ? ember : brass, 0, y + 0.154, -0.046 + 0.028 * i, 0.074, 0.004, 0.009)
  m.rail(iron, [0, y, 0.297], [0, y, z], 0.082, 16)
  m.rail(ember, [0, y, 0.404], [0, y, z - 0.22], 0.087, 16)
  for (let i = 0; i < 15; i++) {
    const p = 0.38 + i * 0.081
    m.rail(i % 5 === 0 ? copper : steel, [0, y, p], [0, y, p + 0.043], 0.112, 12)
    m.rail(iron, [0, y, p + 0.036], [0, y, p + 0.061], 0.109, 12)
  }
  for (const s of sides) {
    m.box(black, s * 0.114, y, 0.941, 0.048, 0.174, 1.449, 0.014)
    m.box(ceramic, s * 0.114, y + 0.056, 0.947, 0.06, 0.075, 1.086, 0.019)
    m.box(copper, s * 0.101, y + 0.106, 0.901, 0.021, 0.018, 1.249)
    m.box(iron, s * 0.103, y + 0.074, 0.304, 0.058, 0.105, 0.304, 0.017)
    for (let j = 0; j < 3; j++) {
      const p = 0.41 + j * 0.349
      m.box(black, s * 0.127, y + 0.086, p, 0.065, 0.053, 0.089, 0.012)
      m.box(brass, s * 0.124, y + 0.113, p, 0.036, 0.003, 0.037, 0.008)
    }
    m.box(ceramic, s * 0.143, y - 0.005, 0.071, 0.053, 0.19, 0.399, 0.025)
    m.rail(copper, [s * 0.104, y + 0.087, -0.181], [s * 0.103, y + 0.148, 0.254], 0.017, 12)
    for (let i = 0; i < 7; i++)
      m.box(iron, s * 0.159, y + 0.067, -0.063 + 0.034 * i, 0.037, 0.062, 0.016)
    m.box(black, s * 0.057, y + 0.162, 0.281, 0.02, 0.071, 0.072, 0.004)
    m.box(ember, s * 0.056, y + 0.187, 0.242, 0.009, 0.007, 0.007)
  }
  m.rail(iron, [0, y, z - 0.294], [0, y, z], 0.141, 12, 0.132)
  m.rail(ceramic, [0, y, z - 0.252], [0, y, z - 0.099], 0.146, 12)
  m.rail(copper, [0, y, z - 0.095], [0, y, z - 0.071], 0.143, 12)
  m.rail(rubber, [0, y, z], [0, y, muzzle - 0.013], 0.111, 18)
  m.rail(ember, [0, y, muzzle - 0.013], [0, y, muzzle], 0.092, 18)
  m.box(black, 0, y + 0.154, z - 0.19, 0.072, 0.037, 0.131, 0.01)
  m.box(ember, 0, y + 0.174, z - 0.24, 0.029, 0.005, 0.009)
}
function launcher(m: Model, y: number, z: number, muzzle: number) {
  const olive: Paint = [0.251, 0.246, 0.159, 1]
  m.rail(olive, [0, y, -0.479], [0, y, z], 0.123, 24)
  for (const i of [-0.39, -0.277, 0.12, 0.198, 0.673, 0.874])
    m.rail(iron, [0, y, i], [0, y, i + 0.057], 0.138, 16)
  m.rail(rubber, [0, y, z - 0.085], [0, y, muzzle], 0.155, 16, 0.142)
  m.rail(hazard, [0, y, z - 0.046], [0, y, z - 0.013], 0.156, 16, 0.153)
  // A folding ladder sight and its hinge are open through the middle.
  m.box(black, 0, y + 0.124, 0.288, 0.156, 0.025, 0.137, 0.011)
  for (const s of sides) {
    m.box(steel, s * 0.052, y + 0.191, 0.317, 0.016, 0.134, 0.027, 0.004)
    m.box(iron, s * 0.121, y, 0.41, 0.047, 0.086, 0.355, 0.016)
    m.box(hazard, s * 0.117, y + 0.087, 0.392, 0.041, 0.024, 0.187)
    m.box(black, s * 0.038, y + 0.148, 0.81, 0.016, 0.057, 0.046, 0.008)
  }
  for (let k = 0; k < 4; k++) m.box(iron, 0, y + 0.166 + 0.029 * k, 0.317, 0.103, 0.005, 0.013)
  m.box(beacon, 0, y + 0.179, 0.81, 0.008, 0.023, 0.01)
}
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
  const tube = w === 'launcher'
  const r = pistol ? 0.026 : 0.051
  const { height: y, tip: z, muzzle } = barrel(w)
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
  if (w === 'cutter') {
    siege(m, y, z, muzzle)
    return m
  }
  if (tube) {
    launcher(m, y, z, muzzle)
    return m
  }
  const start = -0.105
  m.rail(black, [0, y, start], [0, y, z], r, 12)
  {
    m.box(
      pistol ? [0.35, 0.32, 0.256] : alloy,
      0,
      y,
      pistol ? 0.042 : 0.131,
      r * 2.38,
      r * 2.32,
      pistol ? 0.268 : 0.51,
      r * 0.33,
    )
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
  const rings = pistol ? 4 : 10
  for (let n = 0; n < rings; n++) {
    const tip = z - (pistol ? 0.014 : 0.034) * n
    m.rail(n === 2 ? brass : n % 2 ? iron : alloy, [0, y, tip], [0, y, tip + 0.012], r * 1.117, 12)
  }
  m.rail(rubber, [0, y, z], [0, y, muzzle], r * 0.74, 16)
  if (w === 'lasgun') {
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
