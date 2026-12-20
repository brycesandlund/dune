import { rand } from '../geography.ts'
import {
  Model,
  iron,
  steel,
  shade,
  rubber,
  shell,
  rust,
  brass,
  glass,
  hazard,
  basalt,
  beacon,
  sides,
  tau,
  type Paint,
  type V,
} from './model.ts'
import { traps } from './yards.ts'

const oxide: Paint = [0.33, 0.191, 0.113, 1]
const chalk: Paint = [0.602, 0.49, 0.352, 1]
const clinker: Paint = [0.275, 0.231, 0.183, 5]

function line(m: Model, start: V, end: V, sag: number, r = 0.08) {
  let last = start
  for (let n = 1; n <= 14; n++) {
    const f = n / 14
    const v = start.map((x, i) => x + (end[i] - x) * f) as V
    v[1] -= 4 * f * (1 - f) * sag
    m.rail(rubber, last, v, r, 5)
    last = v
  }
}
function truss(m: Model, length: number) {
  const count = Math.ceil(length / 5)
  const span = length / count
  m.box(iron, length / 2, 0, 0, length, 0.56, 5.3)
  for (const s of sides) {
    const z = s * 2.64
    m.box(oxide, length / 2, 4.24, z, length, 0.48, 0.44)
    m.box(rust, length / 2, 0.04, z, length, 0.8, 0.71)
    for (let j = 0; j < count; j++) {
      const x = span * j
      m.box(steel, x, 2.2, z, 0.28, 4.4, 0.22)
      m.rail(oxide, [x, j % 2 ? 4 : 0, z], [x + span, j % 2 ? 0 : 4, z], 0.179, 4)
      m.box(oxide, x, 4.15, 0, 0.27, 0.16, 5.34)
    }
    m.rail(s === 1 ? oxide : iron, [0, 2.1, s], [length, 2.1, s], 1.01, 12)
  }
}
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
function scrubber(m: Model, x: number, y: number, z: number, r: number, h: number, cap: boolean) {
  const ring = (c: Paint, k: number, d: number, t = 1) => m.post(c, x, y + k, z, r * t, d, 22)
  ring(oxide, 0, h)
  m.post(chalk, x, y + h, z, r + 0.03, 2, 24, r * 0.6)
  m.post(rust, x, y + h + 2, z, r * 0.6, 1, 16, r * 0.14)
  const courses = Math.floor(h / 4)
  for (let i = 0; i < courses; i++) {
    ring(i % 4 ? iron : steel, (i * h) / courses, 0.36, 1.04)
    if (i === courses - 2) ring(cap ? chalk : brass, (i * h) / courses + 0.37, 2, 1.005)
  }
  for (let j = 0; j < 8; j++) {
    const a = (tau * j) / 8
    m.post(steel, x + r * Math.sin(a), y, z + r * Math.cos(a), 0.24, h - 0.12, 6)
  }
  if (cap) {
    ring(iron, h - 0.42, 0.63, 1.14)
    ring(iron, h + 1, 0.15, 1.12)
    for (let j = 0; j < 22; j++) {
      const a = (tau * j) / 22
      m.post(oxide, x + 1.11 * r * Math.sin(a), y, z + 1.11 * r * Math.cos(a), 0.08, h + 1, 6)
    }
  }
  for (const s of sides) {
    m.post(iron, x + s * 0.7, y, z - r - 0.48, 0.112, h, 6)
    for (let j = 0; j < h; j += 0.64)
      if (s === 1)
        m.rail(steel, [x - 0.7, y + j, z - r - 0.48], [x + 0.7, y + j, z - r - 0.48], 0.063, 5)
  }
}
// Windward wall of a dead fractionating tower. Surviving intakes,
// flare stacks, and freight conveyors give the yard a human scale.
export function refinery() {
  const m = new Model(),
    dice = rand(23905)
  m.section(1)
  m.place([-28, 0, 19], [0, 0, 0], () => {
    m.hull(clinker, [-4, 0, 0, 39, 34, 4], [17, 0, 0, 34, 28, 4], [35, 0, 0, 30, 25, 3])
    m.hull(
      oxide,
      [15, 0, 0, 25, 25, 4],
      [43, 0, 0, 43, 41, 9],
      [48, 0, 0, 43, 41, 9],
      [53, 0, 0, 33, 31, 4],
    )
    m.box(iron, 0, 51, 0, 35, 4, 33, 3)
    m.box(oxide, 0, 62, 0, 31, 22, 27, 5)
    for (const y of [19, 32, 39, 45, 48, 56, 71]) {
      const w = y < 32 ? 36 : y < 39 ? 41 : y < 51 ? 45 : 32
      m.box(y === 45 ? chalk : iron, 0, y, 0, w, y === 45 ? 2 : 0.7, w - 2, 7)
    }
    for (const s of sides) {
      for (let j = 0; j < 7; j++) {
        const x = 3.83 * (j - 3)
        m.hull(
          j % 3 === 0 ? basalt : clinker,
          [-3, x, s * 16.4, 2.8, 6.3],
          [19, x, s * 13.9, 2.8, 4.1],
          [36, x, s * 17.6, 2.2, 2.3],
        )
        m.box(iron, x, 61, 14 * s, 2.54, 18, 1.25, 0.44)
        for (let a = 0; a < 10; a++) m.box(oxide, x, 54.8 + 1.49 * a, 14.65 * s, 2.66, 0.64, 0.5)
      }
      m.box(iron, 0, 6.8, 16 * s, 11, 13, 1)
      for (let j = 0; j < 6; j++) m.box(oxide, 0, 2.06 * j + 1.33, 16.51 * s, 10.22, 1.96, 0.11)
      m.box(hazard, 0, 13.68, 16 * s, 10.6, 0.76, 1.5)
      for (let j = -3; j <= 3; j++)
        m.post(j % 2 ? rust : steel, 16 * s, -2, 3.7 * j, j % 3 === 0 ? 1.68 : 0.67, 75 + 4 * dice(), 12)
      m.box(oxide, 0, 74, 0, 30, 2.3, 28, 4)
      m.box(oxide, -20, 19, s * 8, 7.8, 43, 15, 1.5)
    }
    scrubber(m, -6, 70, -4, 6.35, 36, true)
    scrubber(m, 6, 66, 6, 5.1, 25, false)
    for (const s of sides) {
      const x = 12.5 * s
      m.post(iron, x, 58, -11, 1.06, 43, 10, 0.61)
      m.post(chalk, x, 94, -11, 0.81, 3, 10)
      m.post(iron, x, 99, -11, 0.22, s === 1 ? 21 : 11)
      m.post(beacon, x, s === 1 ? 120 : 110, -11, 0.32, 0.52)
      line(m, [x, 98, -11], [x * 1.29, 47, 13], 6, 0.067)
    }
    m.box(chalk, 4, 48, -19, 21, 5, 7, 1.3)
    for (let j = 0; j < 9; j++) m.box(glass, -4.4 + j * 2.09, 48.3, -22.56, 1.88, 2.44, 0.2)
    m.box(iron, 4, 51, -19, 22, 0.72, 8, 0.64)
    m.rail(iron, [-14, 50, -16], [-20, 89, -23], 1, 6, 0.4)
    m.place([-20, 87, -23], [0, 0.21, 0.08], () => truss(m, 38))
    for (let j = 0; j < 3; j++)
      line(m, [15 - j * 1.3, 90, -30], [13 - j * 2.8, 57 + j * 3, -32], 2, 0.11)
    line(m, [-16, 89, -23], [-10, 73, -14], 1.75, 0.17)
  })
  m.section(2)
  m.place([-31, 25, -7], [0, 0, 0], () => truss(m, 69))
  for (const x of [-10, 32]) {
    m.hull(clinker, [-4, x, -7, 9.7, 9.7, 1], [9, x, -7, 6, 6, 1], [25, x, -7, 4, 5, 1])
    m.box(oxide, x, 24.5, -7, 9, 2, 9, 1)
    m.box(rust, x, 9.1, -7, 7, 0.86, 7)
    for (const s of sides) m.rail(iron, [x + 1.8 * s, 12, -7], [x + s * 8.9, 25, -7], 0.46, 6)
    m.post(iron, x, 24, -7, 0.44, 17)
  }
  line(m, [-10, 41, -7], [32, 41, -7], 7.6, 0.108)
  line(m, [-10, 41, -7], [32, 40, -7], 6.2, 0.116)
  m.place([38, 25, -7], [0.15, 0.07, -0.9], () => truss(m, 36))
  m.section(3)
  m.box(oxide, 58, 5, -7, 14, 15, 16, 1.4)
  m.section(4)
  m.place([-25, 28, 44], [0, 0, 0], () => truss(m, 98))
  for (const x of [27, 51, 75]) {
    m.section(5 + (x - 27) / 24)
    scrubber(m, x, -3, 44, 9.1, x === 27 ? 49 : x === 51 ? 37 : 29, x === 27)
    m.rail(oxide, [x, 5, 35], [x, 5, 31], 1.2, 14)
    m.post(iron, x, 2.6, 31, 1.34, 22)
    for (let j = 0; j < 10; j++) m.post(rust, x, 2 + 2.2 * j, 31, 1.49, 0.37)
  }
  m.section(8)
  m.box(clinker, 4, 11, 39, 20, 34, 18, 1.1)
  m.box(steel, 4, 24, 39, 23, 3, 23, 2.1)
  m.box(oxide, 4, 30, 39, 20, 10, 18, 2)
  m.box(rubber, 4, 29, 29.7, 17, 2.8, 0.65)
  for (const x of [-54, -73]) {
    m.section(x === -54 ? 9 : 10)
    scrubber(m, x, -4, 46, 8, 40, x === -54)
  }
  m.section(11)
  m.place([-69, 3, -18], [0, 0.054, -0.17], () => {
    m.rail(oxide, [0, 0, -31], [0, 0, 31], 6.52, 24)
    for (let z = -30; z < 31; z += 5)
      m.rail(z % 15 ? iron : chalk, [0, 0, z], [0, 0, z + 0.59], 6.79, 24)
    m.rail(rubber, [0, 0, 31], [0, 0, 31.48], 5.6, 22)
    for (let n = 0; n < 23; n++) {
      const a = (tau * n) / 23
      m.rail(
        rust,
        [6.3 * Math.cos(a), 6.3 * Math.sin(a), 31],
        [6.42 * Math.cos(a), 6.42 * Math.sin(a), 31 + 9 * dice()],
        0.13,
        5,
      )
    }
  })
  m.section(12)
  for (const x of [-4, 1, 7]) crate(m, x, 0, -21, oxide, 2.8)
  for (let k = 0; k < 65; k++) {
    const x = dice() * 125 - 57,
      z = (dice() - 0.5) * 97
    if (Math.abs(x) < 11 || Math.abs(z + 33) < 4) continue
    m.place([x, 0.14, z], [dice() - 0.5, dice() * 6, 0.3 * dice()], () => {
      m.box(dice() > 0.5 ? oxide : iron, 0, 0, 0, dice() * 5 + 0.4, 0.16, 0.46 + dice() * 2)
      if (k % 3 === 0) m.rail(oxide, [-1, 0.1, 0], [1, 0.18, 0], 0.3, 7)
    })
  }
  return m
}

// Broken courier. A split monocoque leaves the ribs, service access and
// severed conduits exposed to view from the dry channel by the nose.
export function wreck() {
  const m = new Model(),
    dice = rand(2463)
  m.section(13)
  m.place([18, 2, -42], [-0.29, -0.37, 0.21], () => {
    const rib = (z: number, w = 1) =>
      Array.from({ length: 18 }, (_, i): V => {
        const a = (tau * (i + 0.5)) / 18
        return [Math.cos(a) * 5.3 * w, Math.sin(a) * 4.72 * w, z]
      })
    m.join(rubber, [rib(-9, 0.72), rib(-4, 0.96), rib(1, 0.97), rib(8, 0.83)])
    m.join(glass, [rib(-14, 0.24), rib(-9, 0.73), rib(-6, 0.951)])
    for (let n = 0; n < 18; n++) {
      m.rail(steel, rib(-14, 0.27)[n], rib(-6, 0.95)[n], 0.14, 4)
      if (n % 4 === 0) m.rail(oxide, rib(-11, 0.55)[n], rib(-6, 0.95)[n], 0.22, 4)
    }
    for (let k = 0; k < 8; k++) {
      const z = -6 + 2 * k,
        w = 1 - (0.18 * Math.max(0, k - 4)) / 4
      const r = rib(z, w),
        q = rib(z + 1.91, w - 0.013)
      for (let n = 0; n < 18; n++) {
        if (dice() - 0.027 * k > 0.19) {
          const nxt = (n + 1) % 18
          m.face(shade(k === 2 ? chalk : oxide, 0.82 + dice() * 0.43), r[n], r[nxt], q[nxt], q[n])
        }
      }
      m.join(iron, [rib(z, w + 0.03), rib(z + 0.13, w + 0.03)], false, false)
    }
    for (let k = 0; k < 21; k++) {
      const a = (k * tau) / 21,
        c = Math.cos(a),
        s = Math.sin(a)
      const v: V = [c * 4.45, s * 3.97, 8]
      const end: V = [v[0] + dice() * 1.75 - 0.53, v[1] + dice() * 2 - 1, 8.5 + dice() * 5]
      m.rail(iron, v, end, 0.17, 5)
      if (k % 2 === 0)
        m.face(rust, [c * 4.66, s * 4.01, 7.5], end, [
          4.6 * Math.cos(a + 0.31),
          4.09 * Math.sin(a + 0.31),
          7.6,
        ])
      if (s > 0.4) line(m, v, [end[0], -0.6, 14 + dice()], 1.3, 0.053)
    }
    for (const s of sides) {
      m.rail(iron, [s * 4.73, 1.32, -2], [s * 4.73, 1.32, 6], 1.71, 16, 1.22)
      m.rail(rubber, [s * 4.73, 1.32, -2], [s * 4.73, 1.32, -2.1], 1.32, 16)
      m.rail(steel, [s * 4.73, 1.32, 6], [s * 4.95, 1.46, 7.75], 1.35, 14, 1.01)
      for (let n = 0; n < 4; n++) {
        const z = -1 + 1.7 * n,
          d = s < 0 || n === 3 ? 7 + dice() * 3 : 15 + dice() * 5
        m.place([s * 4, 2, z], [0.26, s * (0.05 - 0.2 * n), -0.39], () => {
          m.rail(rust, [0, 0, 0], [s * d, 0, 0], 0.43, 6, 0.25)
          for (let j = 0; j < d * 0.5; j++) {
            if (dice() < 0.15) continue
            m.box(steel, s * (2 * j + 0.48), 0, 0.75, 1.96, 0.22, 1.51)
            m.box(iron, s * (2 * j + 1), 0.14, 0.81, 0.108, 0.14, 1.73)
          }
        })
      }
    }
  })
  m.place([7, 4, -33], [0.35, -0.35, -0.56], () => {
    m.rail(oxide, [0, 0, -5], [0, 0, 8], 3.86, 15, 1.22)
    m.rail(iron, [0, 0, 5], [0, 0, 8], 1.87, 15, 1.47)
    for (const s of sides) {
      m.face(steel, [s, 0, 0], [s, 1, 8], [s * 4.13, 7, 10], [s * 3.3, 6, 7])
      m.rail(rust, [s, 0, 0], [s * 4, 7, 10], 0.31, 6, 0.14)
      m.rail(steel, [s, 0, 7], [s * 10, 1, 10], 0.88, 4, 0.27)
    }
  })
  m.place([43, 2, -39], [-0.2, 1.1, 0.19], () => {
    m.rail(iron, [0, 0, -4], [0, 0, 5], 4.51, 25, 3.34)
    m.rail(rubber, [0, 0, -4], [0, 0, -4.1], 4.25, 25)
    for (let n = 0; n < 26; n++) {
      const a = (tau * n) / 26
      const pt = (t: number, r: number, z: number): V => [r * Math.cos(a + t), r * Math.sin(a + t), z]
      m.face(steel, pt(0, 3.98, -4.2), pt(0.2, 3.98, -4.2), pt(0.57, 1.1, -4.9), pt(0.21, 1.11, -4.72))
      if (n % 2 === 0) m.rail(oxide, pt(0, 4.54, -4), pt(0, 3.3, 6), 0.15)
    }
    m.rail(oxide, [0, 0, -4], [0, 0, -5.33], 1.31, 14, 0.53)
  })
  for (let i = 0; i < 98; i++) {
    const z = dice() * 24 - 57,
      x = -7 + dice() * 64
    m.place([x, 0.04, z], [dice() - 0.5, dice() * 6, dice() - 0.5], () => {
      if (i % 7) m.box(i % 4 ? iron : rust, 0, 0, 0, dice() * 3, 0.24, dice() * 0.91 + 0.04)
      else m.rail(oxide, [0, -0.16, 0], [dice(), dice() * 0.42, 2 * dice()], 0.085, 6)
    })
  }
  return m
}

// The same alloy equipment shelters were bolted to rail beds across the
// concession. Beyond the refinery there are two much older kinds of ruin.
function stores(m: Model) {
  for (const [x, z, h, w, d] of [
    [16, -37, 6, 16, 10],
    [47, -28, 4, 11, 8],
  ]) {
    m.section(x === 16 ? 1 : 2)
    m.box(iron, x, h / 2 - 1, z, w, h + 2, d, 0.53)
    for (const s of sides) {
      for (let k = -5; k <= 5; k++) {
        const a = x + (k * w) / 11
        m.box(
          k % 4 === 1 ? oxide : rust,
          a,
          h * 0.48 - 1,
          z + s * d * 0.5,
          w / 11 - 0.085,
          h + 1.6,
          0.36,
        )
        m.box(k % 3 ? chalk : hazard, a, h - 0.91, z + s * (d * 0.5 + 0.186), w / 11 - 0.08, 0.34, 0.046)
      }
      for (const y of [1.2, h - 0.24]) {
        m.box(steel, x, y, z + s * (d * 0.5 + 0.21), w + 0.49, 0.24, 0.39)
        m.box(steel, x + (s * w) / 2, y, z, 0.31, 0.24, d + 0.18)
      }
      m.box(rubber, x + (s * w) / 2, 1.8, z, 0.31, 3.68, 3.6)
      for (let j = 0; j < 4; j++)
        m.box(oxide, x + s * (w / 2 + 0.17), 1.7, z + (j - 1.5) * 0.82, 0.2, 3.43, 0.76)
    }
    m.box(steel, x, h - 0.16, z, w + 0.21, 0.26, d + 0.21)
    m.post(iron, x + w * 0.36, h - 0.3, z, 0.11, 8, 6, 0.065)
    m.post(hazard, x + w * 0.36, h + 5.7, z, 0.121, 0.67, 6)
  }
  line(m, [21.75, 12, -37], [51, 11, -28], 4)
  const dice = rand(514)
  for (let i = 0; i < 31; i++) {
    const x = dice() * 49 + 2
    const z = dice() * 9 - 32
    m.place([x, -0.12, z], [dice() * 0.65, dice() * tau, dice() * 0.48], () => {
      if (i % 5 === 0) crate(m, 0, 0, 0, i % 2 ? rust : steel)
      else m.box(i % 3 ? iron : oxide, 0, 0, 0, dice() * 4 + 0.6, 0.51, 1.42)
    })
  }
}

// One buried fan and the snapped longitudinal spine of an old freight
// lifter. The duct skin, curled vanes and exposed trusses are separate.
export function derelict() {
  const m = new Model(),
    dice = rand(9087)
  stores(m)
  m.section(3)
  m.place([-45, 7, 11.2], [-0.12, 0, 0], () => {
    const arc = (angle: number, r: number, z: number): V => [Math.cos(angle) * r, Math.sin(angle) * r, z]
    for (let k = -3; k < 35; k++) {
      const a = (k * tau) / 60,
        b = ((k + 1) * tau) / 60
      // As the skin tears away at the crown the front hoop continues.
      const bare = k >= 18 && k <= 22
      if (k >= 7 && k <= 10) {
        const t = k < 9 ? a : b
        // Twisted reinforcing bars survive the tear across the shroud.
        const d = k < 9 ? 1 : -1
        for (const z of [-3.1, -2, 1, 2.7, 3.6]) {
          const p = arc(t, 32 + dice() * 3, z)
          const q = arc(t + d * (0.11 + 0.063 * dice()), 32 + dice() * 4, z + dice() * 3)
          m.rail(steel, p, q, 0.18 + dice() * 0.22, 5, 0.055)
          if (k === 7 || k === 10)
            m.face(oxide, p, arc(t, 35, z + 1), [q[0], q[1] + 1.7, q[2] + dice() * 2], q)
        }
        if (k === 7) line(m, arc(a, 31, -2), arc(a + 0.436, 33, -3), 8, 0.2)
        continue
      }
      const end = bare ? 1 - dice() * 3 : 4.1
      const section = (angle: number): V[] =>
        [
          [30, -4],
          [34, -4.45],
          [36, -3.4],
          [36, end],
          [31, end + 0.5],
          [30, end - 0.2],
        ].map(([r, z]) => arc(angle, r, z))
      m.join(shade(k % 7 ? oxide : chalk, dice() * 0.28 + 0.88), [
        section(a + 0.0008),
        section(b - 0.0008),
      ])
      for (const s of sides) {
        const z = s * 4.23
        m.rail(iron, arc(a, 32.5, z), arc(b, 32.5, z), 1.01, 8)
        m.rail(steel, arc(a, 30, z * 0.85), arc(b, 30, z * 0.85), 0.45, 6)
        m.rail(brass, arc(a, 35, z * 0.92), arc(b, 35, z * 0.92), 0.22, 6)
        if (!bare && k % 3 === 0) m.rail(iron, arc(a, 31, z), arc(a, 35.7, z), 0.41, 6)
      }
      m.rail(steel, arc(a, 36, -3.7), arc(a, 36, end + 0.4), 0.4, 6)
      if (bare) {
        m.rail(rust, arc(a, 34, end - 0.1), arc(b, 31, 4.1), 0.39, 6)
        const p = arc(a, 33, -0.33)
        line(m, p, [p[0] + 1, p[1] - 2 - 11 * dice(), p[2] - 2 * dice()], 0.9)
      }
    }
    for (let k = 0; k < 12; k++) {
      m.place([0, 0, 0], [0, 0, (k * tau) / 12 + 0.055], () => {
        const tip = k % 3 === 0 ? 29.7 : 8 + 12 * dice()
        m.hull(
          k % 3 === 0 ? iron : steel,
          [6, 0, 0, 3.3, 2.3, 0.34],
          [tip * 0.78, 0.7, 0.42, 3.8, 1, 0.25],
          [tip, 1.69, 0.63, 2.1, 0.8, 0.19],
        )
        m.rail(oxide, [-0.85, 5, -1], [-0.38, tip, -0.09], 0.34, 6)
        if (k % 3 === 0) m.box(chalk, 1.4, 26.9, 0.49, 3.02, 1.65, 1.35)
        else
          for (let j = 0; j < 6; j++) {
            const x = 0.34 + j * 0.43
            m.rail(
              j % 2 === 0 ? steel : oxide,
              [x * 0.6, tip - 1, 0.26],
              [x + dice() * 2, tip + 0.35 + dice() * 3.9, dice() * 3 - 1],
              0.185,
              5,
              0.07,
            )
          }
      })
    }
    for (let k = 0; k < 6; k++) {
      const z = -7.9 + k * 2.4
      m.rail(
        k === 0 ? rubber : k % 2 ? iron : rust,
        [0, 0, z],
        [0, 0, z + 2.36],
        k === 0 ? 4.1 : 8.4,
        24,
        k === 0 ? 6.9 : 8,
      )
    }
    for (let k = 0; k < 36; k++) {
      const a = (tau * k) / 36,
        b = (tau * (k + 1)) / 36
      if (k % 7 !== 0)
        m.face(
          k % 4 === 0 ? oxide : steel,
          arc(a, 6.6, -5.89),
          arc(b, 6.4, -5.91),
          arc(b + 0.16, 3.9, -7.93),
          arc(a + 0.153, 4.2, -7.99),
        )
      if (k % 3 === 1) m.rail(iron, arc(a, 7.3, -5.06), arc(a, 8.65, 2.8), 0.55, 6)
    }
    m.rail(oxide, [0, 0, -7.22], [0, 0, -9.3], 3.95, 18, 2.82)
    m.rail(iron, [0, 0, -9], [0, 0, -10], 2.52, 18, 1.76)
    for (let k = 0; k < 28; k++)
      m.rail(steel, arc((k * tau) / 28, 5.5, -6.61), arc((k * tau) / 28, 5.5, -5.12), 0.24, 6)
  })
  // The broken keel and fan housing are still joined on one side.
  for (const s of sides) {
    const x = -39 + s * 6
    m.rail(iron, [x, 3, 11], [x + 41, 8, 53], 2.48, 8)
    m.rail(oxide, [x, 4, 13], [x + 41, 10, 54], 1.39, 8)
    line(m, [x, 5, 11], [x + 40, 8, 53], 10, 0.2)
  }
  for (let i = 0; i < 12; i++) {
    const y = 3 + i * 0.42,
      z = 13 + i * 3.38
    m.rail(i % 3 ? rust : iron, [-45 + 3.45 * i, y, z], [-32 + 3.45 * i, y, z], 0.56, 5)
  }
  for (let i = 0; i < 45; i++) {
    const x = -45 + (dice() - 0.5) * 79,
      z = -6 - 29 * dice()
    if (Math.abs(x + 13) < 4) continue
    m.place([x, -0.42, z], [dice() * 0.46, dice() * tau, dice() - 0.5], () => {
      m.box(dice() > 0.52 ? oxide : steel, 0, 0, 0, 4 * dice() + 0.8, 0.89, 1.7)
      if (i % 4 === 0) m.rail(iron, [-1, 0, 0], [3, 1.2, 1], 0.4, 5, 0.16)
    })
  }
  // A peeled-open box girder with a diagonal fracture at one end.
  m.section(4)
  m.place([35, 3.4, 58], [0, 0, -0.093], () => {
    for (let k = 0; k < 11; k++) {
      const x = (k - 5) * 8.2
      if (k < 7) m.box(k === 1 ? chalk : oxide, x, 0, 0, 8.16, 14, 21, 1.8)
      for (const s of sides) {
        for (const v of sides) {
          m.rail(iron, [x - 4.2, s * 6.35, v * 10.5], [x + 4.19, s * 6.35, v * 10.5], 1.26, 7)
          if (s === 1) m.rail(rust, [x - 4.1, 6.35, v * 10.5], [x + 4.1, -6.35, v * 10.5], 0.57, 6)
        }
        m.box(steel, x - 4, 0, s * 10.4, 0.56, 13, 2.61)
        m.rail(steel, [x - 4, 6.2, s * 10.4], [x + 4, 6.2, -s * 10.4], 0.52, 6)
        if (k > 6)
          m.rail(
            oxide,
            [x, 5, s * 10.1],
            [x + 1, 6.3 + 9 * dice(), s * (12 + dice() * 8)],
            0.48,
            5,
            0.17,
          )
      }
    }
  })
  m.section(5)
  m.rail(oxide, [84, -2, -5], [84, 3.8, 44], 5.6, 16)
  for (let i = 0; i < 8; i++)
    m.rail(
      i === 6 ? chalk : steel,
      [84, -2 + i * 0.72, -4 + 6 * i],
      [84, -1.9 + i * 0.72, -3.3 + 6 * i],
      5.89,
      16,
    )
  return m
}

// Wind traps. A helical bank of catch vanes drives each condenser. Only
// the largest bearing still turns. Gaps in the other two expose the spar.
export function trapBlades(damage = 0) {
  const m = new Model()
  for (let j = 0; j < 3; j++) {
    const path = (k: number, r: number, phase = 0): V => {
      const f = k / 36
      const a = (j * tau) / 3 + f * 2.8 + phase
      return [r * Math.cos(a), 23 + 70 * f, r * Math.sin(a)]
    }
    for (let k = 0; k < 36; k++) {
      const gap =
        damage === 1 ? j === 1 && k > 14 : damage === 2 && (j === 0 || k > 23 || (k < 5 && j === 2))
      if (!gap) {
        const section = (n: number) => [
          path(n, 16, 0.42),
          path(n, 13.68, 0.05),
          path(n, 6.3, -0.31),
          path(n, 12.5, 0.12),
        ]
        m.join(k === 29 || k === 30 ? hazard : k % 9 === 0 ? iron : j === 1 ? oxide : chalk, [
          section(k),
          section(k + 1),
        ])
        m.rail(steel, path(k, 16, 0.42), path(k + 1, 16, 0.42), 0.21, 5)
      }
      if (k % 9 === 0) {
        m.rail(oxide, [0, 23 + (70 * k) / 36, 0], path(k, 13, 0.06), 0.67, 6)
        if (!gap) m.rail(iron, [0, 26 + (70 * k) / 36, 0], path(k, 15.8, 0.42), 0.44, 5)
      }
      if (damage < 2 || j === 2) m.rail(iron, path(k, 6.2, -0.31), path(k + 1, 6.2, -0.31), 0.53, 5)
    }
    if (!damage) m.rail(iron, [0, 96, 0], path(36, 15, 0.4), 0.7, 7)
  }
  return m
}
export function condenser() {
  const m = new Model()
  stores(m)
  for (const [n, { x, z, scale: s }] of traps.entries()) {
    m.section(n + 3)
    m.post(basalt, x, -4, z, 12.6 * s, s * 18 + 4, 12, 9 * s)
    m.post(iron, x, 17 * s, z, 8.1 * s, s * 6, 16, 5 * s)
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) * tau) / 12
      const p = (y: number, r: number): V => [x + Math.cos(a) * r * s, y * s, z + Math.sin(a) * r * s]
      m.rail(oxide, p(-3, 12.16), p(18, 8.31), s * 1.14, 6)
      if (i % 2 === 0) m.rail(steel, p(-3, 12.87), p(9, 11.33), 0.53 * s)
    }
    m.post(iron, x, 20 * s, z, 3.2 * s, 85 * s, 12, 1.14 * s)
    for (let i = 0; i < 9; i++)
      m.post(i === 0 ? brass : oxide, x, (21 + i * 9) * s, z, (i === 0 ? 7 : 3.62 - 0.18 * i) * s, s, 16)
    m.post(chalk, x, 95 * s, z, 6 * s, 3 * s, 12, 2 * s)
    m.post(oxide, x, 96 * s, z, 0.41 * s, 14 * s, 6)
    m.post(beacon, x, 110 * s, z, 0.48 * s, 0.61 * s)
  }
  m.section(6)
  for (const s of sides) {
    m.rail(rust, [-71, 2, 62 + 3 * s], [-27, 2, 62 + 3 * s], 3.91, 14)
    for (let k = 0; k < 9; k++) {
      const x = -70 + k * 5.1
      m.rail(k === 7 ? chalk : iron, [x, 2, 62 + 3 * s], [x + 0.52, 2, 62 + 3 * s], 4.4, 16)
    }
    line(m, [-40 + s, 17, 15], [-44 + s, 5.8, 62], 4, 0.36)
    line(m, [-39, 19, s + 15], [18, 14, 63 + s], 7, 0.27)
    line(m, [18, 14, 63 + s], [81, 11, s], 7, 0.31)
  }
  return m
}
