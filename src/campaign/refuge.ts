import {
  Model,
  rubber,
  brass,
  iron,
  lamp,
  steel,
  beacon,
  sides,
  shade,
  tau,
  type Paint,
  type V,
} from '../works/model.ts'
import { foundation } from '../works/space.ts'
import { cityLevel, burrows, under } from '../landmarks.ts'
import { rand } from '../geography.ts'
import type { Fire } from './ordnance.ts'
import { hearths, south, trail } from './atlas.ts'
import type { Pool } from './batches.ts'
import type { War } from './state.ts'
import type { Terrain } from '../terrain.ts'

const indigo: Paint = [0.058, 0.102, 0.146, 4]
const clay: Paint = [0.487, 0.199, 0.106, 4]
const earth: Paint = [0.286, 0.203, 0.126, 5]
const sandstone: Paint = [0.065, 0.056, 0.046, 10]
const straw: Paint = [0.696, 0.541, 0.343, 4]
const flax: Paint = [0.794, 0.668, 0.45, 4]
const dark: Paint = [0.079, 0.048, 0.037, 4]
const copper: Paint = [0.52, 0.27, 0.17, 1]
const wraps = [indigo, clay, straw, dark, flax]
const cloth = (m: Model, p: Paint, a: V, b: V, c: V, d: V, depth: number, n = 6) => {
  const rows: V[][] = []
  for (let i = 0; i <= n; i++) {
    const u = i / n,
      r: V[] = []
    for (let j = 0; j <= n; j++) {
      const v = j / n
      const edge = (k: number) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v
      const droop = (4 * u * (1 - u) + 2.4 * v * (1 - v)) * (1 + 0.08 * Math.cos(j * 2.14 + u))
      r.push([edge(0), edge(1) - droop * depth, edge(2)])
    }
    rows.push(r)
  }
  for (let j = 0; j < n; j++)
    for (let k = 0; k < n; k++) m.face(p, rows[j][k], rows[j + 1][k], rows[j + 1][k + 1], rows[j][k + 1])
}

// A hanging cauldron on a tripod, surrounded by the stone ring,
// woven sleeping mats, jars, and a perch for drying cloth.
function kitchen(m: Model, i: number) {
  const fabric = wraps[i % wraps.length]
  m.post(rubber, 0, -0.13, 0, 0.812, 0.268, 18, 0.758)
  for (let j = 0; j < 15; j++) {
    const a = (j * tau) / 15
    m.place(
      [0.809 * Math.sin(a), 0.113, 0.803 * Math.cos(a)],
      [0.084 * Math.cos(j), a, 0.17 * Math.sin(j)],
      () => {
        m.box(
          shade(earth, 0.62 + 0.3 * Math.cos(j * 1.387)),
          0,
          0,
          0,
          0.306,
          0.282 + 0.107 * Math.sin(j),
          0.254,
          0.071,
        )
      },
    )
  }
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3
    m.rail(
      earth,
      [Math.sin(a), 0.0, Math.cos(a)],
      [-0.06 * Math.sin(a), 1.94, -0.06 * Math.cos(a)],
      0.042,
      7,
      0.033,
    )
    m.rail(rubber, [0.24 * Math.sin(a), 1.02, 0.24 * Math.cos(a)], [0, 1.636, 0], 0.011, 4)
  }
  m.rail(iron, [0, 1.6, 0], [0, 1.89, 0], 0.024, 6)
  m.post(iron, 0, 0.667, 0, 0.226, 0.339, 11, 0.356)
  m.post(copper, 0, 0.977, 0, 0.368, 0.043, 11)
  m.post(rubber, 0, 1.02, 0, 0.322, 0.01, 11)
  m.box(fabric, 0, 0.073, 2.42, 4.06, 0.024, 1.73)
  for (const s of sides)
    for (let n = 0; n < 3; n++)
      m.box(n === 1 ? dark : flax, 0, 0.091, 2.422 + (n * 0.049 + 0.679) * s, 4.02, 0.012, 0.031)
  for (let j = 0; j < 3; j++) {
    const h = 0.267 + 0.089 * j
    m.oval(j === 1 ? copper : earth, 2.4, h, 1.87 + j * 0.58, h * 0.68, h, h * 0.71, 10)
    m.post(brass, 2.4, h * 1.87, 1.87 + j * 0.58, h * 0.28, h * 0.32, 9, h * 0.354)
  }
  if (i % 2 === 1) {
    for (const s of sides)
      m.rail(earth, [2.75 * s, -0.14, 3.44], [2.66 * s, 2.69, 3.41], 0.062, 6, 0.042)
    m.rail(earth, [-2.81, 2.52, 3.43], [2.81, 2.52, 3.43], 0.037, 6)
    for (const s of sides)
      cloth(
        m,
        s < 0 ? fabric : straw,
        [s * 0.19, 2.56, 3.37],
        [s * 2.351, 2.56, 3.36],
        [s * 2.33, 0.49, 3.61],
        [s * 0.27, 0.65, 3.67],
        0.126,
        5,
      )
  }
}

// Windbreaks and portable reed-frame homes face inward. Gaps in each
// ring connect to the next and preserve a clear path to the water court.
export function councilPlan(render = true) {
  const m = new Model(),
    { solid, section, boxes } = foundation(cityLevel)
  const roll = rand(6557)
  const lanterns: { x: number; y: number; z: number; part: number }[] = []
  section(m)
  solid(0, 0, 6.1, 6.1, 1.14)
  if (render) {
    m.post(earth, 0, -0.13, 0, 3.48, 0.68, 36, 3.36)
    m.post(copper, 0, 0.55, 0, 2.98, 0.14, 36)
    m.post([0.054, 0.234, 0.284, 9], 0, 0.7, 0, 2.76, 0.11, 48)
    for (let k = 0; k < 26; k++) {
      const a = (k * tau) / 26
      m.place([3.116 * Math.sin(a), 0.849, 3.116 * Math.cos(a)], [0, a, 0], () => {
        m.box(k % 2 ? earth : shade(earth, 1.43), 0, 0, 0, 0.738, 0.517, 0.53, 0.076)
        m.box(brass, 0, 0.255, 0, 0.223, 0.047, 0.611)
        if (k % 5 === 3) m.post(lamp, 0, 0.257, 0, 0.069, 0.141, 8)
      })
    }
    for (let i = 0; i < 8; i++) {
      const a = (tau * (i + 0.5)) / 8,
        b = a + tau / 8
      const pos = (v: number, h: number, r: number): V => [Math.sin(v) * r, h, Math.cos(v) * r]
      const a0 = pos(a, 5.9, 9.3),
        b0 = pos(b, 5.9, 9.3),
        a1 = pos(a, 9.77, 3.23),
        b1 = pos(b, 9.77, 3.23)
      m.rail(copper, pos(a, -0.05, 9.3), pos(a, 6.49, 9.3), 0.117, 10, 0.069)
      m.rail(earth, a0, a1, 0.089, 6, 0.056)
      m.rail(earth, a0, b0, 0.058, 6)
      m.rail(brass, a1, b1, 0.106, 6)
      cloth(m, i % 2 ? indigo : straw, a0, b0, b1, a1, 0.386, 10)
      m.rail(iron, a0, pos(a, 4.67, 9.3), 0.015, 6)
      m.oval(lamp, ...pos(a, 4.61, 9.3), 0.12, 0.238, 0.12, 8)
      m.post(brass, ...pos(a, 5.66, 9.3), 0.17, 0.317, 8)
      for (let j = 0; j < 14; j++) {
        const u = j / 14
        const x = a0[0] * (1 - u) + b0[0] * u,
          z = a0[2] * (1 - u) + b0[2] * u
        m.rail(j % 2 ? clay : flax, [x, 5.88, z], [x, 5.24 - 0.18 * Math.cos(j), z], 0.026, 4)
      }
    }
    for (const s of sides) {
      m.box(indigo, 0, 0.093, 5.67 * s, 7.95, 0.055, 3.51)
      for (let k = -5; k <= 5; k++) {
        m.place([k * 0.653, 0.136, 5.72 * s], [0, 0.785, 0], () => {
          m.box(straw, 0, 0, 0, 0.395, 0.019, 0.395)
          m.box(clay, 0, 0.01, 0, 0.309, 0.023, 0.309)
        })
      }
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = (tau * (k + 0.5)) / 8
    solid(Math.sin(a) * 9.3, Math.cos(a) * 9.3, 0.267, 0.267, 6)
  }
  for (const [i, v] of hearths.entries()) {
    section(m)
    solid(v.x, v.z, 1.71, 1.71, 1.69)
    if (render) m.place([v.x, 0, v.z], [0, v.yaw, 0], () => kitchen(m, i))
  }
  for (let ring = 0; ring < 5; ring++) {
    const count = 16 + ring * 8,
      r = 51 + ring * 28
    for (let k = 0; k < count; k++) {
      if (k % (count / 4) === 0 || roll() < 0.111) continue
      const a = (tau * (k + 0.26 * (roll() - 0.5))) / count
      const u = r + 3.4 * (roll() - 0.5),
        yaw = a + Math.PI + 0.19 * (roll() - 0.5)
      const x = u * Math.sin(a),
        z = u * Math.cos(a)
      const w = 4.73 + roll() * 1.96,
        d = 3.711 + roll() * 1.781,
        h = 2.477 + roll() * 1.91
      const c = wraps[Math.floor(roll() * 5)],
        s = roll() > 0.54 ? 1 : -1
      const part = section(m)
      const lx = -w * 0.712,
        lz = d * 1.152
      lanterns.push({
        x: south.x + x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
        y: cityLevel + h * 0.78 + 0.1,
        z: south.z + z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
        part,
      })
      solid(x, z, w * 1.81, d * 1.87, h)
      if (!render) continue
      m.place([x, 0, z], [0, yaw, 0], () => {
        m.hull(shade(c, 0.68), [-0.67, 0, 0, 2 * w, 2 * d, 0.63], [h, 0, 0, w * 1.72, d * 1.809, 0.53])
        m.hull(
          shade(c, 0.81),
          [h - 0.194, 0, 0, w * 1.79, d * 1.88, 0.57],
          [h + 1.97, w * 0.231 * s, -0.24, w * 0.62, d * 0.34, 0.24],
        )
        m.box(dark, s * w * 0.23, 1.326, d * 0.938, 1.88, 2.722, 0.46)
        m.box(earth, s * w * 0.23, 0.16, d * 1.113, 1.795, 0.326, d * 0.461)
        m.box(straw, s * w * 0.23, h * 0.78, d * 0.976, 2.136, 0.183, 0.34)
        const top = h + 2.49
        for (const side of sides) {
          const peak: V = [w * 0.271 * s, top, d * 0.49 * side]
          m.rail(copper, [peak[0], 0, peak[2]], peak, 0.074, 6)
          m.rail(earth, peak, [side * w * 1.18, 0, d * 1.48], 0.045, 4)
          const corner: V = [side * w, h + 0.29, -d]
          const eave: V = [side * w * 1.13, h * 0.84, d * 1.53]
          cloth(
            m,
            c,
            corner,
            [w * 0.271 * s, top, -d * 0.49],
            [w * 0.271 * s, top, d * 0.49],
            eave,
            0.47,
            5,
          )
          m.rail(earth, [eave[0], 0, eave[2]], eave, 0.082, 5)
          m.rail(earth, corner, eave, 0.04, 5)
          m.rail(straw, eave, [side * w * 1.33, 0, d * 1.8], 0.031, 4)
        }
        cloth(
          m,
          shade(c, 1.19),
          [-w * 1.13, h * 0.84, d * 1.53],
          [w * 1.13, h * 0.84, d * 1.53],
          [w * 0.271 * s, top, d * 0.49],
          [w * 0.271 * s, top, d * 0.49 + 0.03],
          0.355,
          5,
        )
        m.oval(copper, w * 0.751, 0.731, d * 1.201, 0.529, 0.786, 0.532, 8)
        m.post(brass, w * 0.751, 1.304, d * 1.201, 0.309, 0.311, 8, 0.34)
        m.oval(earth, w * 0.577, 0.454, d * 1.338, 0.42, 0.497, 0.402, 8)
        m.post(lamp, lx, h * 0.78, lz, 0.091, 0.245, 6)
        m.box(wraps[(ring + k) % 3], 0, 0.081, d * 1.21, w * 0.86, 0.042, d * 0.644)
      })
    }
  }
  return { model: m, boxes, site: south, lanterns }
}
function rubble() {
  const m = new Model(),
    roll = rand(31965)
  for (let i = 0; i < 282; i++) {
    const a = (roll() - 0.5) * 69,
      b = (roll() - 0.5) * 29
    const h = Math.exp(-Math.abs(a / 23) - Math.abs(b / 12))
    const r = 1.29 + roll() * 6.37
    m.place(
      [a, Math.max(-2, 26 * h - r * 0.317), b],
      [roll() * 0.57, roll() * tau, roll() * 0.87],
      () => {
        m.hull(
          sandstone,
          [-r, 0, 0, r * 2.25, r * 2.11, r * 0.383],
          [r * 0.196, 0, 0, r * 2.046, r * 1.841, r * 0.39],
          [r * 0.631, 0.31, 0, r * 1.15, r * 1.311, r * 0.36],
        )
      },
    )
  }
  return m
}
function rest() {
  const m = new Model()
  for (const s of sides) {
    m.post(steel, 0, -0.68, s * 1.44, 0.062, 4.8, 6, 0.037)
    m.post(beacon, 0, 4.12, s * 1.44, 0.096, 0.121, 8)
    m.box(iron, -0.96, 0.48, 0.846 * s, 1.29, 0.92, 1.15, 0.084)
    m.box(brass, -0.96, 0.92, 0.846 * s, 1.31, 0.073, 1.163)
    m.rail(brass, [0.23, 0.09, 0.34 * s], [0, 2.24, 1.48 * s], 0.036)
    m.rail(iron, [0, 2.24, 1.48 * s], [0.31, 2.08, 1.39 * s], 0.036)
  }
  m.rail(iron, [0, 3.93, -1.53], [0, 3.93, 1.53], 0.06)
  cloth(m, clay, [0, 3.89, -1.46], [0, 3.89, 1.46], [-2.91, 1.36, 1.39], [-2.91, 1.36, -1.39], 0.269)
  m.post(lamp, 0, 3.22, 0, 0.154, 0.367, 8)
  return m
}
export function outposts(make: Pool, terrain: Terrain) {
  const { lanterns } = councilPlan(false)
  const closed = make('buried doors', rubble, 5)
  const station = make('crossing store', rest, 1)
  return (
    w: War,
    p: { x: number; z: number },
    store: boolean,
    fx: Fire,
    t: number,
    night: number,
    damage?: Record<string, number>,
  ) => {
    if (Math.hypot(south.x - p.x, south.z - p.z) < 510) {
      if (night > 0.001)
        for (const at of lanterns) {
          if ((damage?.['camp.' + at.part] ?? 0) >= 100 || at.part % 7 === 0) continue
          const k =
            night * (0.78 + 0.127 * Math.cos(at.part * 13.234) + 0.042 * Math.sin(t * 3.8 + at.z))
          fx.flare(at, 1.72, 1.44 * k, [1, 0.51, 0.164])
          fx.puff({ x: at.x, y: cityLevel, z: at.z }, 5.16, 5.16, 7, 0, 0, k, [0.383, 0.168, 0.044], 0)
          fx.illuminate(at, 2.96 * night)
        }
      for (const [i, q] of hearths.entries()) {
        if ((damage?.['camp.' + (2 + i)] ?? 0) >= 100) continue
        const pos = { x: south.x + q.x, y: cityLevel + 0.287, z: south.z + q.z }
        fx.blaze(pos, t * 2.67, i + 177, 0.286)
        if (night > 0.001) {
          fx.flare(pos, 3.37, 1.17 * night)
          fx.puff({ ...pos, y: cityLevel }, 6.8, 6.8, 7, 0, 0, night, [0.483, 0.148, 0.038], 0)
        }
        fx.illuminate(pos, 3.73 + 0.32 * Math.cos(i + t * 10.4))
        for (let k = 0; k < 4; k++) {
          const f = (t * 0.124 + 0.25 * k + 0.31 * i) % 1
          fx.dust(
            { x: pos.x + 3.8 * f * f, y: pos.y + 0.72 + f * 8, z: pos.z + 0.61 * Math.sin(f * 7.1 + i) },
            f * 3,
            i + k,
            0.474 + f * 2.4,
            0.271 * Math.sin(f * 3.14),
          )
        }
      }
    }
    if (store) station.put(trail.x - 2, terrain.sample(trail.x - 2, trail.z), trail.z)
    for (const i of w.lost) {
      const b = burrows[i]
      if (Math.hypot(p.x - b.x, p.z - b.z) > 1420) continue
      const q = under(b, 0, -142)
      closed.put(q.x, b.level, q.z, b.turn > 0 ? 0 : Math.PI)
    }
  }
}
