import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch } from '../campaign/batches.ts'
import { Model, sides, tau, type V, type Paint } from '../works/model.ts'
import { pit } from './duel.ts'

const tone = (r: number, mat = 0): Paint => [r, r, r, mat]
const alabaster = tone(0.77),
  porcelain = tone(0.46),
  black = tone(0.043, 2),
  steel = tone(0.21, 2),
  voidPaint = tone(0.006),
  ivory = tone(0.83, 2)
const n = 240

// The ledges and every spectator follow the same rounded rectangle as the
// collision envelope. Tiers expand more slowly at their corners.
function edge(t: number, r: number, y: number): V {
  const x = Math.sin(t),
    z = Math.cos(t)
  const k = (x ** 4 + z ** 4) ** -0.25
  return [(pit.x + r) * x * k, y, (pit.z + r) * z * k]
}

function stands(m: Model) {
  function strip(c: Paint, r: number, y: number, s: number, h: number) {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n
      m.face(c, edge(a, r, y), edge(a, s, h), edge(b, s, h), edge(b, r, y))
    }
  }
  // White base with a black overhanging gallery. The small reveal runs
  // right around the arena so the eye can read the scale of the far wall.
  strip(porcelain, 0, -2, 0, 1.04)
  strip(steel, 0, 1.04, 0.15, 1.07)
  strip(black, 0.15, 1.07, 0.19, 1.15)
  strip(alabaster, 0.19, 1.15, 1.16, 4.32)
  strip(black, 1.16, 4.32, 1.16, 4.69)
  strip(steel, 1.16, 4.69, 0.06, 4.79)
  strip(black, 0.06, 4.79, 0.12, 5.4)
  strip(porcelain, 0.12, 5.4, 0.18, 5.49)
  strip(black, 0.18, 5.49, 1.79, 5.55)
  for (let i = 0; i < 3; i++) {
    const y = 5.55 + i * 7.6,
      r = 1.79 + i * 10.8
    strip(tone(0.095), r, y, r + 9.84, y + 6.17)
    strip(voidPaint, r + 9.84, y + 6.17, r + 10.34, y + 6.71)
    strip(steel, r + 10.34, y + 6.71, r + 9.22, y + 6.84)
    strip(black, r + 9.22, y + 6.84, r + 9.28, y + 7.48)
    strip(ivory, r + 9.28, y + 7.48, r + 9.32, y + 7.57)
    strip(black, r + 9.32, y + 7.57, r + 10.8, y + 7.6)
  }
  strip(alabaster, 34.19, 28.35, 38, 35.15)
  strip(steel, 38, 35.15, 38, 35.5)
  strip(ivory, 38, 35.5, 44, 35.8)
  strip(black, 44, 24, 46, 42)
  for (let i = 0; i < 68; i++) {
    const a = (tau * i) / 68,
      [x, , z] = edge(a, 39, 0)
    const facing = Math.atan2(
      (x / (pit.x + 39)) ** 3 / (pit.x + 39),
      (z / (pit.z + 39)) ** 3 / (pit.z + 39),
    )
    m.place([x, 35.4, z], [0, facing, 0], () => {
      m.post(black, 0, 0, 0, 0.067, 6.3, 6, 0.034)
      m.rail(black, [-0.69, 6.3, 0], [0.69, 6.3, 0], 0.037, 6)
      m.box(black, 0, 4.26, -0.095, 1.32, 4.12, 0.085)
      m.box(ivory, 0, 4.81, -0.15, 0.085, 2.38, 0.05)
      m.box(ivory, 0, 5.89, -0.15, 0.59, 0.082, 0.05)
    })
  }
  for (let i = 0; i < 4; i++) {
    m.place([0, 0, 0], [0, (i * tau) / 4, 0], () => {
      const d = i % 2 ? pit.x : pit.z
      m.hull(steel, [0, 0, d + 0.49, 9, 2.28, 0.54], [4.74, 0, d + 0.73, 7.8, 2, 0.54])
      m.box(voidPaint, 0, 1.99, d - 0.69, 6.56, 4.08, 0.09, 0.034)
      for (let k = -8; k < 9; k++) m.box(steel, k * 0.384, 1.99, d - 0.79, 0.087, 4.04, 0.18, 0.04)
      m.box(black, 0, 4.22, d - 0.31, 8.55, 0.3, 1.71, 0.13)
      for (const s of sides) {
        m.box(ivory, s * 3.68, 2.02, d - 0.65, 0.084, 4.05, 0.13)
        m.box(black, s * 9.7, 3.37, d + 0.32, 0.62, 1.96, 0.27, 0.06)
      }
    })
  }
}

function dais(m: Model) {
  // Cantilevered tribunal suspended over the north gate. A slit of
  // polished metal separates the shadow under the canopy from the walls.
  m.place([0, 0, pit.z], [0, 0, 0], () => {
    m.hull(black, [0.03, 0, 3, 13, 5, 1.16], [11, 0, 3, 17, 13, 1.73], [12, 0, 3, 22, 18, 1.6])
    m.hull(steel, [10.8, 0, 1.5, 14, 9, 1.81], [12.2, 0, 0.54, 25, 16, 2.08])
    m.box(black, 0, 12.87, 0.54, 25, 1.36, 16, 2.08)
    m.box(ivory, 0, 13.62, 0.54, 25.11, 0.12, 16.11, 2.12)
    m.box(black, 0, 13.95, 0.54, 25.03, 0.56, 16.04, 2.08)
    m.box(voidPaint, 0, 17.62, 2.4, 24, 7, 4)
    for (const s of sides) {
      m.hull(steel, [12, s * 11, 3.8, 2.6, 14, 1], [19, s * 11.52, 4.8, 3.14, 11.12, 0.8])
      m.hull(black, [16.1, s * 11, 4, 3.14, 7, 0.5], [22, s * 14.72, 3.03, 4.12, 13, 0.47])
      for (let k = 0; k < 17; k++) m.post(porcelain, s * (10.2 - 0.23 * k), 14.11, -5.48, 0.06, 1.42, 6)
      for (let k = 0; k < 5; k++) m.post(black, s * (8.84 - 1.92 * k), 14.1, -3.01, 0.22, 4.56, 8, 0.087)
    }
    m.join(black, [
      [
        [-16, 18.48, 11],
        [-13, 18.48, -7],
        [0, 18.48, -12.5],
        [13, 18.48, -7],
        [16, 18.48, 11],
      ],
      [
        [-16.5, 19.17, 11],
        [-13.94, 19.17, -7.49],
        [0, 19.17, -13],
        [13.94, 19.17, -7.49],
        [16.5, 19.17, 11],
      ],
      [
        [-11, 25, 17],
        [-7, 25, 13],
        [0, 25, 11],
        [7, 25, 13],
        [11, 25, 17],
      ],
    ])
    for (const s of sides) {
      m.rail(porcelain, [0, 19.18, -13], [s * 13.94, 19.18, -7.49], 0.046, 5)
      for (let i = 0; i < 9; i++)
        m.rail(steel, [s * i * 1.36, 19.21, -12.8 + i * 0.53], [s * i * 0.73, 25.04, 12.13], 0.081, 6)
    }
    // House insignia inset in the fascia
    m.box(black, 0, 11.96, -7.56, 2.45, 3.91, 0.14)
    for (const s of sides) {
      m.rail(ivory, [s * 0.67, 13.34, -7.67], [s * 0.67, 12.44, -7.67], 0.06, 5)
      m.rail(ivory, [s * 0.67, 12.45, -7.67], [0, 11.74, -7.67], 0.06, 5)
    }
    m.rail(ivory, [0, 13.35, -7.67], [0, 10.63, -7.67], 0.06, 5)
  })
}

function towers(m: Model) {
  // A heavy scalloped crown. Compound tapers catch a sliver of light at
  // the edge of each rib while the inner face stays in shadow.
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48,
      [x, , z] = edge(a, 52, 0)
    const [px, , pz] = edge(a + (0.5 * tau) / 48, 52, 0),
      [qx, , qz] = edge(a - (0.5 * tau) / 48, 52, 0)
    const w = Math.hypot(px - qx, pz - qz) * 1.065
    const high =
      50 + 5 * Math.cos(a * 4) + 2 * Math.cos(a * 8) + (i % 6 === 0 ? 11 : i % 3 === 0 ? 4 : 0)
    m.place([x, 0, z], [0, Math.atan2(qz - pz, px - qx), 0], () => {
      const curve = (y: number, width: number, dist: number, d: number): V[] =>
        Array.from({ length: 24 }, (_, k) => {
          const a = (k * tau) / 24
          return [w * width * 0.5 * Math.sin(a), y, dist - d * Math.cos(a)]
        })
      m.join(
        i % 3 === 0 ? porcelain : alabaster,
        [
          curve(24, 1.27, 3, 11),
          curve(41, 1.14, 1, 12),
          curve(high - 4, 1.04, 2, 12),
          curve(high - 1, 1, 3, 12),
          curve(high, 0.91, 3, 11),
          curve(high + 0.31, 0.71, 3, 8),
        ],
        true,
      )
      m.hull(
        black,
        [32, 0, -11, w * 0.54, 4, 1],
        [high - 6, 0, -8.8, w * 0.4, 4, 1],
        [high - 1.8, 0, -7.5, w * 0.29, 4, 1],
      )
      for (const s of sides)
        for (let j = 0; j < 3; j++) {
          const x = s * w * (0.068 + j * 0.05)
          m.rail(steel, [x, 37, -13.05], [0.59 * x, high - 3, -10.04], 0.088, 6, 0.04)
        }
    })
  }
}

function bystander() {
  const m = new Model()
  // Only the upper torso is above the step in front of it.
  m.post(tone(0.28), 0, 0, 0, 0.17, 0.72, 5, 0.237)
  m.post(tone(0.41), 0, 0.72, 0, 0.237, 0.106, 5, 0.104)
  m.post(tone(0.82), 0, 0.806, 0, 0.101, 0.243, 5, 0.11)
  for (const s of sides)
    m.face(
      tone(0.44, s > 0 ? 21 : 22),
      [s * 0.13, 0.74, 0],
      [s * 0.263, 0.63, 0.01],
      [s * 0.396, 0.17, 0.05],
      [s * 0.302, 0.16, 0.07],
    )
  return m
}

export function terraces(scene: Scene, material: ShaderMaterial) {
  const m = new Model()
  m.box(tone(1, 19), 0, 0, 0, 1200, 1200, 1200)
  m.face(tone(1, 18), [-46, 0, -54], [-46, 0, 54], [46, 0, 54], [46, 0, -54])
  stands(m)
  towers(m)
  dais(m)
  m.mesh(scene, material, 'the Crucible').freezeWorldMatrix()
  const people = new Batch(scene, material, 'galleries', bystander(), 19500)
  let seed = 19
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let tier = 0; tier < 3; tier++)
    for (let row = 0; row < 12; row++) {
      const r = 2.14 + tier * 10.8 + row * 0.826
      const y = 5.52 + tier * 7.6 + row * 0.518
      const count = Math.round(((pit.x + pit.z + 2 * r) * 3.5) / 0.743)
      for (let k = 0; k < count; k++) {
        const a = ((k + random() * 0.24 + (row % 2) * 0.5) * tau) / count
        if (Math.abs(Math.sin(a * 10)) < 0.062 || random() < 0.023) continue
        const [x, , z] = edge(a, r, y)
        if (tier === 0 && Math.abs(x) < 12 && z > 0) continue
        people.put(
          x,
          y + 0.046 * random(),
          z,
          Math.atan2(-x, -z) + 0.6 * random() - 0.3,
          0.92 + random() * 0.29,
          0,
          0,
          random() * 6.28,
          random(),
          random(),
          0.23 + random() ** 1.8 * 1.54,
        )
      }
    }
  for (let i = -8; i <= 8; i++)
    people.put(i * 1.02, 14.14, pit.z - 4.94, Math.PI, 1.57, 0, 0, i * 3, 0.9, 0.8, 1.3)
  people.flush()
}
