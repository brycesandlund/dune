import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { drape } from '../people/cloth.ts'
import { audience, rows } from './audience.ts'
import type { Batch } from '../campaign/batches.ts'
import { Model, sides, tau, type V, type Paint, sub, unit, cross } from '../works/model.ts'
import { castFixedShadow } from '../works/sun.ts'
import { pit } from './duel.ts'

const tone = (r: number, mat = 24): Paint => [r, r, r, mat]
const alabaster = tone(0.81),
  porcelain = tone(0.48),
  black = tone(0.071),
  steel = tone(0.235, 2),
  voidPaint = tone(0.006),
  ivory = tone(0.95, 2),
  stripLight = tone(0.91, 25)
const bays = 96,
  segments = bays * 4,
  run = 38,
  decks = 6
const turn = tau / bays
export const blackSun = new Vector3(0.381, 0.602, 0.725).normalize()

// The terraces share the collision boundary's superellipse. The rise
// increases with each deck so the back rows can still see the ring.
function edge(t: number, r: number, y: number): V {
  const x = Math.sin(t),
    z = Math.cos(t)
  const k = (x ** 4 + z ** 4) ** -0.25
  return [(pit.x + r) * x * k, y, (pit.z + r) * z * k]
}
// A narrow gallery projects from the top tier. Keep the observer in the
// second rank, looking past the unscaled guests and railing to the ring.
const perch = edge(Math.PI + 0.83, 192, 217)
const toward = Math.atan2(-perch[0], -perch[2])
export function highGallery(time: number): V {
  const across = 0.51 * Math.sin(time * 0.162),
    push = 0.38 * Math.cos(time * 0.163)
  return [
    perch[0] + Math.cos(toward) * across + Math.sin(toward) * push,
    perch[1] + 3.71 + 0.083 * Math.sin(time * 0.157),
    perch[2] - Math.sin(toward) * across + Math.cos(toward) * push,
  ]
}

function loge(m: Model) {
  m.place(perch, [0, toward, 0], () => {
    m.hull(black, [-13, 0, -18, 12, 26, 4], [-2, 0, -12, 25, 30, 3], [0, 0, -12, 26, 31, 3])
    m.box(tone(0.28, 24), 0, 0.067, 3.08, 20, 0.26, 0.31)
    m.rail(tone(0.23, 24), [-10, 1.12, 3.08], [10, 1.12, 3.08], 0.037, 12)
    m.rail(tone(0.13, 24), [-10, 0.83, 3.08], [10, 0.83, 3.08], 0.014, 6)
    for (const sign of sides) {
      for (let j = 0; j < 9; j++) {
        m.post(tone(0.18, 24), sign * (0.93 + j), 0.1, 3.08, 0.027, 1.02, 8)
        const x = sign * (1.37 + 0.81 * j)
        const k = sign * 13 + j * 4.25
        m.place([x, 0.058 * Math.cos(k), 2.51 + 0.133 * Math.sin(k)], [0, 0.29 * Math.sin(k), 0], () => {
          const robe = tone(0.071 + 0.041 * Math.sin(k), 24)
          drape(
            m,
            robe,
            [
              [-0.13, 0.32, 0.21],
              [0.61, 0.28, 0.187],
              [1.19, 0.29, 0.185],
              [1.39, 0.309, 0.156],
              [1.462, 0.255, 0.126],
              [1.5, 0.118, 0.119],
            ],
            0.048,
            32,
          )
          drape(
            m,
            tone(0.118, 24),
            [
              [1.334, 0.342, 0.191],
              [1.472, 0.258, 0.154],
              [1.531, 0.127, 0.128],
              [1.581, 0.166, 0.158],
            ],
            0.022,
            28,
          )
          if (j % 3 === 1) {
            drape(
              m,
              robe,
              [
                [1.36, 0.18, 0.22, -0.047],
                [1.694, 0.122, 0.146, 0.02],
                [1.84, 0.099, 0.12, 0.043],
                [1.895, 0.049, 0.079, 0.055],
                [1.96, 0.012, 0.01, 0.104],
              ],
              0.037,
              26,
            )
          } else {
            const skin = tone(0.51 + 0.21 * Math.cos(k), 24)
            m.post(skin, 0, 1.48, 0.018, 0.078, 0.19, 14)
            drape(
              m,
              skin,
              [
                [1.554, 0.057, 0.069, 0.085],
                [1.64, 0.091, 0.112, 0.047],
                [1.732, 0.102, 0.115, 0.046],
                [1.789, 0.08, 0.094, 0.052],
                [1.816, 0.049, 0.063, 0.055],
                [1.823, 0.019, 0.03, 0.054],
              ],
              0.004,
              18,
            )
            for (const s of sides) m.oval(skin, s * 0.092, 1.665, 0.021, 0.012, 0.03, 0.019, 9)
          }
        })
      }
    }
  })
}

function facing(a: number, r: number) {
  const [x, , z] = sub(edge(a + 0.001, r, 0), edge(a - 0.001, r, 0))
  return Math.atan2(-z, x)
}
function strip(m: Model, c: Paint, r: number, y: number, s: number, h: number) {
  for (let i = 0; i < segments; i++) {
    const a = (i * tau) / segments,
      b = ((i + 1) * tau) / segments
    m.face(c, edge(a, r, y), edge(a, s, h), edge(b, s, h), edge(b, r, y))
  }
}

function gates(m: Model) {
  // The lower wall is flush with the sand. Only the lintels and galleries
  // project into the playable space, well above the duellists.
  strip(m, black, 0, -2, 0, 1.15)
  strip(m, steel, 0, 1.15, 0.05, 1.28)
  strip(m, alabaster, 0.05, 1.28, 1.46, 11.74)
  strip(m, voidPaint, 1.46, 11.74, 1.46, 13.2)
  strip(m, steel, 1.46, 13.2, -1.6, 13.77)
  strip(m, black, -1.6, 13.77, -1.6, 15.6)
  strip(m, ivory, -1.6, 15.6, -1.5, 15.87)
  strip(m, black, -1.5, 15.87, 2, 16)
  for (let i = 0; i < bays; i++) {
    const t = i * turn
    if (i % (bays / 4) === 0) {
      m.place(edge(t, 0, 0), [0, t, 0], () => {
        m.hull(black, [0, 0, 0.64, 26, 1.47], [12.8, 0, 0.68, 30, 1.55])
        m.box(voidPaint, 0, 5.21, -0.155, 21, 10.44, 0.072)
        for (let k = -12; k <= 12; k++)
          m.box(tone(k % 6 ? 0.19 : 0.51), 0.824 * k, 5.17, -0.264, 0.157, 10.34, 0.109)
        m.box(steel, 0, 11.8, -1.85, 32, 1.36, 4.62, 0.38)
        for (const s of sides) {
          m.box(ivory, s * 10.58, 5.17, -0.215, 0.19, 10.34, 0.19)
          m.box(voidPaint, s * 11.53, 5.24, -0.135, 1.29, 10.54, 0.18)
        }
      })
    } else {
      m.place(edge(t, 0, 0), [0, facing(t, 0), 0], () => {
        m.hull(tone(0.32), [1.24, 0, 0.1, 0.48, 0.44], [11.9, 0, 0.66, 0.92, 1.75])
        m.box(black, 0, 11.46, -0.53, 3.98, 0.49, 1.58)
        if (i % 3 === 0) pennant(m, 0, 13.78, -1.62, 3.2, 8.5)
      })
    }
  }
}

// The crest is also used on the tribunal and the entry screen.
function pennant(m: Model, x: number, y: number, z: number, w: number, h: number) {
  const q = w / 10
  m.face(black, [x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y - h, z], [x - w / 2, y - h, z])
  const b = y - h * 0.19
  for (const s of sides) {
    const l = x + s * 3.13 * q
    m.rail(ivory, [l, b, z - 0.16], [l, b - 3.64 * q, z - 0.16], 0.235 * q, 4)
    m.rail(ivory, [l, b - 3.64 * q, z - 0.16], [x, b - 6.8 * q, z - 0.16], 0.234 * q, 4)
  }
  m.rail(ivory, [x, b, z - 0.16], [x, b - 10.5 * q, z - 0.16], 0.224 * q, 4)
}

function stands(m: Model, { front, bank }: ReturnType<typeof audience>) {
  let y = 16,
    r = 2,
    seed = 19
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let deck = 0; deck < decks; deck++) {
    const rise = 23 + deck * 3.2
    for (let bay = 0; bay < bays; bay++) {
      const a = bay * turn
      const [dx, , dz] = sub(edge(a + turn, r + run / 2, 0), edge(a, r + run / 2, 0))
      const seats = 4 * Math.round(Math.hypot(dx, dz) / (4 * 0.69))
      // A seat address in the colour channels lets the shader animate
      // every distant row without a matrix or draw call per spectator.
      for (let j = 0; j < 4; j++) {
        const start = m.positions.length / 3,
          sector = deck * bays + bay
        const left = a + (turn * j) / 4,
          right = left + turn / 4
        const v = edge(left, r, y),
          w = edge(right, r, y),
          u = edge(left, r + run, y + rise)
        const upperRight = edge(right, r + run, y + rise)
        bank(v, w, u, upperRight, seats / 4, j === 0)
        const n = unit(cross(sub(u, v), sub(w, v)))
        const col = (j * seats) / 4,
          next = ((j + 1) * seats) / 4
        m.vertex(v, n, [col, 0, sector, 23], 0, 0)
        m.vertex(u, n, [col, rows, sector, 23], 0, 0)
        m.vertex(upperRight, n, [next, rows, sector, 23], 0, 0)
        m.vertex(w, n, [next, 0, sector, 23], 0, 0)
        m.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
      }
      const t = a + (turn / seats) * 1.33
      m.rail(porcelain, edge(t, r, y + 0.32), edge(t, r + run, y + rise + 0.32), 0.124, 4)
      // Dark entry tunnels and a small canopy cut into alternate aisles.
      if ((bay + deck) % 2 === 0) {
        m.place(edge(t, r + run * 0.47, y + rise * 0.47), [0, facing(t, r + run * 0.47), 0], () => {
          m.box(voidPaint, 0, 1.14, 1.13, 4.34, 3.43, 3)
          m.box(steel, 0, 2.93, 0.77, 5.1, 0.46, 4.68)
          m.box(stripLight, 0, 2.73, -1.462, 3.66, 0.23, 0.32)
        })
      }
      // Fully model the front rank where heads and hands break the
      // silhouette of the parapet, especially during a standing ovation.
      for (let k = 3; k < seats; k++) {
        const t = a + (turn * (k + 0.3 + random() * 0.3)) / seats
        const [x, , z] = edge(t, r - 1.14, y)
        if (random() < 0.025 || (z > 0 && Math.abs(x) < 38 && deck < 3)) continue
        front.put(
          x,
          y - 0.19,
          z,
          Math.atan2(-x, -z) + 0.6 * random() - 0.3,
          0.93 + 0.23 * random(),
          0,
          0,
          random() * tau,
          random(),
          random(),
          0.32 + random() ** 1.86 * 1.32,
        )
      }
    }
    r += run
    y += rise
    strip(m, voidPaint, r, y, r + 1.12, y + 4.32)
    strip(m, porcelain, r + 1.12, y + 4.32, r - 3.6, y + 5.58)
    strip(m, black, r - 3.6, y + 5.58, r - 3.6, y + 7.78)
    strip(m, porcelain, r - 3.6, y + 7.78, r - 3.5, y + 8.07)
    strip(m, black, r - 3.5, y + 8.07, r, y + 8.4)
    for (let i = 0; i < bays * 2; i++) {
      const t = (i * turn) / 2
      const a = t + 0.003,
        b = t + 0.014
      m.face(
        stripLight,
        edge(a, r - 3.68, y + 6.88),
        edge(b, r - 3.68, y + 6.88),
        edge(b, r - 3.68, y + 7.23),
        edge(a, r - 3.68, y + 7.23),
      )
      m.rail(tone(0.44), edge(t, r - 0.04, y), edge(t, r - 1.32, y + 5.3), 0.67, 5, 1.24)
    }
    y += 8.4
  }
  return { r, y }
}

// The crown is a series of massive fluted bays. Slits, aerials and the
// little standards on the parapet keep a human unit of scale at the rim.
function crown(m: Model, r: number, y: number) {
  strip(m, voidPaint, r, y, r + 1, y + 8)
  strip(m, porcelain, r + 1, y + 8, r + 9, y + 19)
  strip(m, steel, r + 9, y + 19, r + 9, y + 20.24)
  strip(m, black, r + 9, y + 20.24, r + 14, y + 21)
  strip(m, black, r + 22, y, r + 24, y + 30)
  for (let i = 0; i < bays; i++) {
    const a = i * turn
    const [dx, , dz] = sub(edge(a + turn * 0.5, r + 35, 0), edge(a - turn * 0.5, r + 35, 0))
    const w = Math.hypot(dx, dz)
    const major = i % 12 === 0
    const h =
      41 +
      8 * Math.cos(8 * a) +
      6 * Math.cos(4 * a) +
      (major ? 90 : i % 6 === 0 ? 46 : i % 3 === 0 ? 21 : 0)
    m.place(edge(a, r + 35, y), [0, facing(a, r + 35), 0], () => {
      const section = (height: number, scale: number, back: number, depth: number): V[] =>
        Array.from({ length: 16 }, (_, i) => {
          const t = (tau * i) / 16
          return [w * scale * 0.5 * Math.sin(t), height, back - depth * Math.cos(t)]
        })
      m.join(
        major ? porcelain : alabaster,
        [
          section(-12, 1.34, 3, 31),
          section(h * 0.5, 1.16, 2, 25),
          section(h - 7, 1.016, 7, 22),
          section(h - 1, 0.94, 11, 19),
          section(h, 0.8, 14, 16),
        ],
        true,
      )
      m.hull(black, [12, 0, -24, 0.59 * w, 10, 3], [h - 5, 0, -11, 0.36 * w, 13, 2])
      for (const s of sides) {
        m.rail(steel, [s * w * 0.14, 13, -30], [s * w * 0.092, h - 6, -18], 0.66, 5, 0.36)
        if (major) {
          m.rail(black, [s * w * 0.22, h - 7, 7], [s * w * 0.22, h + 36, 12], 0.64, 5, 0.23)
          m.hull(
            alabaster,
            [6, s * w * 0.47, -14, w * 0.31, 51, 4],
            [0.72 * h, s * w * 0.42, -7, w * 0.2, 34, 3],
            [h - 12, s * w * 0.31, 2, w * 0.15, 21, 2],
          )
        }
      }
      if (major || i % 6 === 0) {
        m.hull(
          black,
          [5, 0, -23, 14, 17, 2],
          [34, 0, -32, 21, 51, 3],
          [41, 0, -39, 28, 56, 4],
          [45, 0, -35, 27, 55, 4],
        )
        m.box(stripLight, 0, 41, -67.2, 17, 0.71, 0.87)
        pennant(m, 0, 39, -66.47, major ? 16 : 11, major ? 76 : 51)
      }
    })
    m.place(edge(a, r + 8, y + 19), [0, facing(a, r + 8), 0], () => {
      m.post(black, 0, -2, 0, 0.53, 26, 6, 0.28)
      m.rail(black, [-2.8, 23, 0], [2.8, 23, 0], 0.13, 4)
      pennant(m, 0, 23, -0.23, 5.24, 16.5)
    })
  }
}

function dais(m: Model, front: Batch) {
  // An enormous recessed tribunal above the north gate. The canopy floats
  // out beyond the gallery like the prow of a ship. Its lip and the rails
  // below frame the much smaller spectators looking down at the fighters.
  m.place([0, 0, pit.z], [0, 0, 0], () => {
    m.hull(black, [12, 0, 1, 39, 7, 2], [51, 0, 19, 64, 80, 7], [63, 0, 12, 104, 104, 12])
    m.hull(tone(0.24), [53, 0, 16, 69, 98, 6], [59, 0, 12, 118, 116, 11], [66, 0, 10, 124, 119, 10])
    m.box(black, 0, 66.8, 11, 125, 2.3, 123, 11)
    m.box(stripLight, 0, 68.13, 11, 125.3, 0.46, 123.34, 11)
    m.box(black, 0, 69.54, 11, 125, 2.37, 123, 11)
    m.box(voidPaint, 0, 84, 34, 130, 30, 121, 7)
    for (const s of sides) {
      m.hull(
        porcelain,
        [34, s * 31, 25, 17, 67, 5],
        [72, s * 54, 23, 27, 111, 7],
        [95, s * 64, 11, 28, 97, 5],
        [106, s * 75, 27, 19, 86, 5],
      )
      // Buttresses flare from the side of the gate to the projecting seats.
      for (let j = 0; j < 7; j++) {
        const offset = j * 1.94
        m.rail(
          tone(0.37),
          [s * (12 + offset), 14, -1],
          [s * (29 + 1.33 * offset), 60, -43],
          0.63,
          6,
          1.06,
        )
        m.rail(tone(0.39), [0, 92, -81 + 4 * j], [s * (80 - 4 * j), 92, -46 + 3 * j], 0.78, 6, 0.55)
      }
      m.box(stripLight, s * 28, 87, -27, 41, 0.47, 1)
      for (let j = 0; j < 15; j++) m.box(tone(0.3), s * (3 + 2.9 * j), 87.3, -27.56, 1.4, 8.4, 1.5)
      m.hull(black, [18, s * 37, 17, 9, 19, 4], [93, s * 79, 14, 22, 73, 5], [154, s * 89, 81, 8, 36, 2])
      m.hull(tone(0.32), [30, s * 33, 22, 5, 40], [92, s * 77, 4, 6, 61], [154, s * 89, 72, 3, 21])
      for (let i = 0; i < 11; i++) {
        const x = s * (18 + i * 2.79)
        m.rail(black, [x, 71, -43], [x * 1.13, 94, -39], 0.56, 6, 0.35)
      }
      m.rail(steel, [0, 71.82, -49.5], [s * 49, 71.82, -49.5], 0.093, 6)
      for (let j = 0; j < 32; j++) m.post(black, s * (1.5 * j + 0.4), 70.69, -49.51, 0.076, 1.13, 4)
      m.box(tone(0.09), s * 81, 96, -23, 21, 3, 9, 1.6)
      pennant(m, s * 81, 96, -28, 17, 67)
    }
    const shell = (y: number, width: number, tip: number, wing: number, back: number): V[] => [
      [-width, y, back],
      [-width * 0.93, y, wing],
      [0, y, tip],
      [width * 0.93, y, wing],
      [width, y, back],
    ]
    m.join(black, [
      shell(92, 87, -83, -48, 67),
      shell(95, 89, -84, -49, 67),
      shell(103, 78, -51, -26, 74),
      shell(138, 48, 44, 66, 88),
    ])
    for (const s of sides) {
      m.rail(alabaster, [0, 95, -84], [s * 82.77, 95, -49], 0.47, 5)
      for (let j = 1; j <= 7; j++) {
        const k = j / 8
        const rib = tone(0.227)
        m.rail(rib, [s * k * 82.77, 95, -84 + k * 35], [s * k * 72.54, 104, -51 + k * 25], 1.07, 6)
        m.rail(rib, [s * k * 72.54, 104, -51 + k * 25], [s * k * 44.64, 138, 44 + k * 22], 1.07, 6)
      }
    }
    pennant(m, 0, 70.73, -51.52, 16.5, 37)
    for (let j = 0; j < 8; j++) {
      m.box(black, 0, 70.5 + j * 0.48, -46.25 + j * 1.05, 95, 0.91, 1.32)
      for (let i = -54; i <= 54; i++) {
        if (j % 2 === 0 && i % 7 === 0) continue
        front.put(
          i * 0.86,
          70.94 + j * 0.48,
          pit.z - 46.25 + j * 1.05,
          Math.PI,
          1.16,
          0,
          0,
          i * 3.84 + j,
          0.45,
          0.81,
          1.12 + 0.77 * Math.cos(i * 3.66 + j),
        )
      }
    }
  })
}

export function terraces(scene: Scene, material: ShaderMaterial) {
  const grounds = new Model()
  grounds.box(tone(1, 19), 0, 0, 0, 2560, 2560, 2560)
  const x = pit.x + 3,
    z = pit.z + 3
  grounds.face(tone(1, 18), [-x, 0, -z], [-x, 0, z], [x, 0, z], [x, 0, -z])
  grounds.mesh(scene, material, 'the parade ground').freezeWorldMatrix()
  const m = new Model()
  const crowd = audience(scene, material)
  gates(m)
  const { r, y } = stands(m, crowd)
  crown(m, r, y)
  loge(m)
  dais(m, crowd.front)
  crowd.front.flush()
  const stadium = m.mesh(scene, material, 'the Crucible')
  stadium.freezeWorldMatrix()
  castFixedShadow(scene, material, stadium, new Vector3(0, 140, 0), blackSun, 1540)
  return crowd.refresh
}
