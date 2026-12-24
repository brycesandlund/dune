import { brass, iron, shade, sides, tau, type Model, type Paint, type V } from '../works/model.ts'
import type { Speaker } from '../campaign/house.ts'
import { pipe, drape, ink, belt } from './cloth.ts'
import type { Person } from './patrol.ts'

const garnet: Paint = [0.57, 0.088, 0.05, 4]
const gold: Paint = [1.012, 0.69, 0.301]
const silver: Paint = [0.84, 0.82, 0.69]
const turquoise: Paint = [0.136, 0.586, 0.606]
const ivory: Paint = [0.9, 0.776, 0.559, 4]
const cord: Paint = [0.665, 0.465, 0.251, 4]
const councilRobe = { outfit: 8, woman: true }
export const riderWrap: Paint = [0.566, 0.384, 0.236, 4]

// Use the same weave and silhouette for the full rig and the distant
// walker. Keep accessories in the two existing rigid mesh batches.
export function robeFor(p: Person) {
  if (p.post.id === 'tribe/0') return councilRobe
  return p.traveller && !p.traveller.suited ? p.traveller : undefined
}

const band = (a: number, y: number, tilt: number, r = 0): V => [
  (0.119 + r) * Math.sin(a),
  y + tilt * Math.sin(a) + 0.002 * Math.cos(5 * a),
  0.003 + (0.151 + r) * Math.cos(a),
]
export function headdress(m: Model, who: Speaker) {
  if (who === 'prefect') return m
  const elder = who === 'elder',
    rider = who === 'rider'
  const high = who === 'adept' || who === 'marshal'
  const bright = who === 'guide' ? turquoise : high ? silver : rider ? cord : gold
  const tilt = high ? 0.015 : -0.014
  // Double selvedge follows the slant of the turban. Leave the eyes
  // unobstructed at the lower edge of the band.
  const path = (offset: number) =>
    Array.from({ length: 45 }, (_, k) => band((k * tau) / 44, 0.201 + offset, tilt))
  pipe(m, rider ? belt : ink, path(0), elder ? 0.012 : 0.007, 7)
  for (const s of sides) pipe(m, bright, path((elder ? 0.011 : 0.006) * s), elder ? 0.0033 : 0.0018, 6)
  const count = elder ? 11 : 3
  for (let k = 0; k < count; k++) {
    const a = elder ? (k - 5) * 0.193 : (high ? 0.61 : -0.7) + k * 0.103
    m.place(band(a, 0.201, tilt, elder ? 0.011 : 0.006), [0, a, -0.37], () => {
      m.box(bright, 0, 0, 0, elder ? 0.011 : 0.004, elder ? 0.018 : 0.01, 0.004, 0.001)
      if (elder) m.oval(k % 2 ? garnet : turquoise, 0, 0, 0.002, 0.004, 0.005, 0.003, 7)
    })
  }
  if (elder) {
    // Weighted temple chains and a high folded outer veil.
    drape(
      m,
      [0.319, 0.057, 0.046, 4],
      [
        [-0.038, 0.175, 0.048, -0.171],
        [0.089, 0.16, 0.074, -0.124],
        [0.188, 0.129, 0.096, -0.084],
        [0.232, 0.104, 0.114, -0.018],
        [0.269, 0.079, 0.081, -0.029],
        [0.279, 0.034, 0.048, -0.017],
      ],
      0.043,
      36,
    )
    for (const s of sides) {
      const start = band(1.13 * s, 0.201, tilt, 0.008)
      const point = (j: number): V => [
        start[0] + 0.002 * j * s,
        start[1] - 0.014 * j,
        start[2] + 0.003 * j,
      ]
      pipe(m, gold, [start, point(8)], 0.0017)
      for (let j = 1; j <= 8; j++) m.oval(j % 3 ? gold : turquoise, ...point(j), 0.005, 0.006, 0.005, 6)
      m.oval(gold, ...point(9), 0.009, 0.018, 0.006, 8)
    }
  }
  return m
}

export function insignia(m: Model, who: Speaker) {
  if (who === 'prefect') {
    // The magistrate wears a single red shoulder facing and a row of
    // narrow silver rank tabs over the ribbed breastplate.
    m.place([0.139, 0.411, 0.15], [0.075, 0.31, -0.127], () => {
      m.box(iron, 0, 0, 0, 0.108, 0.193, 0.024, 0.012)
      m.box(garnet, 0, 0, 0.013, 0.097, 0.182, 0.007)
      for (const s of sides) m.box(brass, s * 0.04, 0, 0.017, 0.004, 0.172, 0.004)
      for (let i = 0; i < 4; i++)
        m.box(silver, 0, 0.05 - 0.014 * i, 0.019, 0.061 - i * 0.007, 0.006, 0.004)
      m.oval(ink, 0, -0.041, 0.019, 0.027, 0.031, 0.007, 10)
      m.oval(brass, 0, -0.041, 0.023, 0.018, 0.021, 0.006, 10)
    })
  } else if (who === 'rider') {
    // Three loops of real maker line gathered through one leather keeper.
    for (let j = 0; j < 3; j++) {
      const path = Array.from({ length: 33 }, (_, i): V => {
        const a = (i * tau) / 32
        return [
          0.124 + (0.056 + j * 0.008) * Math.sin(a),
          0.332 + (0.127 + j * 0.013) * Math.cos(a),
          0.18 - 0.026 * Math.sin(a) + 0.008 * Math.cos(a) + 0.003 * Math.sin(3 * a + j),
        ]
      })
      pipe(m, shade(cord, 1.08 - 0.17 * j), path, 0.0065, 7)
    }
    m.place([0.124, 0.443, 0.189], [0, 0.242, 0.068], () => {
      m.box(belt, 0, 0, 0, 0.135, 0.044, 0.028, 0.005)
      for (const s of sides) m.oval(gold, 0.049 * s, 0, 0.014, 0.005, 0.005, 0.003, 8)
    })
  } else {
    const guide = who === 'guide',
      elder = who === 'elder',
      captain = who === 'marshal'
    const base = captain ? 0.248 : guide ? 0.348 : 0.302
    const line = elder || captain ? gold : guide ? turquoise : ivory
    const width = guide ? 0.019 : 0.031
    const n = elder ? 3 : 1
    for (let j = 0; j < n; j++) {
      const at = (x: number): V => [
        x * 0.177,
        base + 0.037 * j + (0.486 - base - 0.037 * j) * x * x,
        (captain || elder ? 0.169 : 0.177) + 0.014 * x * x - 0.034 * x ** 8 + 0.002 * j,
      ]
      pipe(
        m,
        line,
        Array.from({ length: 25 }, (_, i) => at(i / 12 - 1)),
        captain ? 0.005 : 0.003,
        6,
      )
      if (elder || guide)
        for (let k = -9; k <= 9; k++)
          m.oval(
            (k + j) % 3 === 0 ? line : elder ? turquoise : ivory,
            ...at(k / 10),
            0.006,
            0.008,
            0.006,
            7,
          )
    }
    m.oval(line, 0, base - 0.018, 0.183, width, width * 1.35, 0.009, 12)
    m.oval(
      elder ? turquoise : captain ? garnet : ink,
      0,
      base - 0.018,
      0.188,
      width * 0.69,
      width,
      0.009,
      12,
    )
    m.oval(line, 0, base - 0.012, 0.197, width * 0.25, width * 0.36, 0.003, 8)
  }
  return m
}
