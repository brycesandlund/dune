import {
  Model,
  type V,
  type Paint,
  iron,
  brass,
  steel,
  beacon,
  rubber,
  lamp,
  glass,
  shade,
  sides,
  tau,
  hazard,
} from './model.ts'
import { crawlerDeck } from './access.ts'
import { exhaust, guard, catwalk, track } from './crawler.ts'
import { rand } from '../geography.ts'

const shell: Paint = [0.337, 0.304, 0.25, 1]
const panel: Paint = [0.203, 0.179, 0.153, 1]
const orange: Paint = [0.679, 0.238, 0.069, 1]
const skirt: Paint = [0.117, 0.104, 0.094]

// Each longitudinal rib bridges two independently suspended track
// carriages. Preserve the original six running surfaces, cutter shaft
// and four hoist clearances so both classes can use the same carry-all.
export function beetle() {
  const m = new Model(),
    roll = rand(313)
  m.hull(skirt, [6, -5, 0, 78, 19, 4], [11, -5, 0, 95, 28, 4], [14, -4, 0, 93, 26, 4])
  m.hull(steel, [9, 43, 0, 31, 29, 3], [17, 38, 0, 30, 31, 5], [21, 32, 0, 23, 23, 4])
  m.hull(iron, [9, -3, 0, 72, 28, 5], [16, -5, 0, 82, 42, 9], [20, -6, 0, 77, 40, 11])
  m.oval(skirt, -5, 30, 0, 41, 29.4, 29.9, 32)
  const shellPoint = (lon: number, a: number, r: number): V => {
    const u = Math.sin(lon),
      v = Math.max(0.004, Math.cos(lon)) ** 0.743 * r
    return [-6 + u * 41.63, 29.88 + v * Math.cos(a) * 30.41 + u * 2.7, 30.12 * v * Math.sin(a)]
  }
  const plate = (a: number, b: number, lo: number, hi: number, r: number, c: Paint, steps = 12) => {
    const arcs: V[][] = []
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const row: V[] = []
      for (let k = 0; k <= 4; k++) {
        const v = k * 0.25
        row.push(shellPoint(lo * (1 - v) + hi * v, a + (b - a) * u, r + 0.018 * Math.sin(Math.PI * v)))
      }
      arcs.push(row)
    }
    // Open arc. The seams between plates are broken by reinforcing ribs.
    for (let i = 0; i < steps; i++)
      for (let k = 0; k < 4; k++)
        m.face(c, arcs[i][k], arcs[i][k + 1], arcs[i + 1][k + 1], arcs[i + 1][k])
  }
  for (let i = 0; i < 14; i++) {
    const lo = -1.37 + (2.73 * i) / 14,
      hi = lo + 2.73 / 14
    for (const s of sides) {
      plate(0.056 * s, 1.436 * s, lo + 0.009, hi - 0.009, 1.004, shade(shell, 0.77 + 0.29 * roll()))
      plate(1.48 * s, 2.14 * s, lo + 0.009, hi - 0.009, 1.018, shade(panel, 0.79 + 0.44 * roll()), 5)
      plate(0.012 * s, 2.07 * s, lo - 0.022, lo + 0.017, 1.02, iron, 16)
      if (i === 2 || i === 10 || i === 11)
        plate(0.19 * s, 1.37 * s, lo + 0.052, lo + 0.106, 1.041, i === 11 ? orange : steel)
      for (const a of [0.57, 0.61, 1.13, 1.17, 1.88]) {
        const start = shellPoint(lo + 0.015, s * a, 1.036),
          end = shellPoint(hi - 0.045, s * a, 1.038)
        m.rail(a > 1 ? iron : steel, start, end, 0.079, 6, 0.087)
      }
      if (i % 2)
        for (let j = 0; j < 5; j++) {
          const u = lo + 0.038 + j * 0.025
          m.rail(rubber, shellPoint(u, s * 0.73, 1.031), shellPoint(u, s * 0.962, 1.036), 0.153, 6)
        }
    }
  }
  for (const s of sides) {
    for (const x of [-38, -5, 28]) {
      track(m, x, 0, 15.5 * s, s)
      const off = x + 5
      const elbow: V = [x + 0.28 * off, 20.21, 30.53 * s]
      const base: V = [x, 6.43, 18 * s]
      const root: V = [x - 0.25 * off, 27, 14 * s]
      m.rail(iron, root, elbow, 2.46, 8, 3)
      m.rail(steel, elbow, base, 2.86, 8, 2.14)
      for (const side of sides) {
        const joint: V = [elbow[0] + 1.97 * side, 18.7, s * 31]
        m.rail(panel, joint, [x + side * 1.81, 7, 19.7 * s], 0.584, 8, 0.342)
        m.rail(brass, [joint[0], 15, 29.4 * s], [x + side * 1.84, 9, 21 * s], 0.211, 8)
        m.rail(rubber, [x - 0.25 * off + side * 2, 22, 17 * s], joint, 0.56, 8, 0.413)
      }
      m.rail(iron, [elbow[0] - 2.1, 20, 30.6 * s], [elbow[0] + 2.1, 20, 30.6 * s], 3.15, 14)
      m.box(hazard, elbow[0], 20, 33.74 * s, 3.64, 1.02, 0.18)
      for (let j = 0; j < 3; j++)
        m.box(j === 1 ? lamp : beacon, x - 5 + j * 5, 10.45, 20.1 * s, 0.84, 0.52, 0.32)
    }
    // Outriggers for breaking surface crust ahead of each bogie.
    for (const q of sides) {
      const arm: V = [-5 + 28 * q, 25, s * 19]
      const knee: V = [-5 + 43 * q, 15, s * 43]
      const pad: V = [-5 + 45 * q, 1.74, s * 45]
      m.rail(panel, arm, knee, 2.1, 8, 1.73)
      m.rail(steel, knee, pad, 1.74, 8, 1.36)
      m.rail(brass, [knee[0] + q, 14, s * 44], [pad[0] + q * 1.05, 3, s * 46], 0.266, 8)
      m.box(rubber, ...pad, 11.5, 3.475, 3.55, 0.83)
      m.box(iron, pad[0], 3.46, pad[2], 10.54, 0.52, 3.68)
      for (let j = 0; j < 7; j++) m.box(steel, pad[0] + j * 1.53 - 4.62, 0.26, pad[2], 1.29, 0.36, 3.62)
    }
    m.hull(panel, [21, 32, 11 * s, 17, 9, 3], [26, 34, 12 * s, 21, 8, 2], [31, 30, 11 * s, 18, 7, 2])
    m.box(iron, 35, 26, 16.2 * s, 14, 1.55, 0.46)
    for (let j = 0; j < 11; j++)
      m.box(j % 4 ? glass : lamp, 29 + 1.2 * j, 26.31, 16.5 * s, 0.992, 0.634, 0.26)
    m.box(brass, 33, 24, 16.5 * s, 18, 0.31, 0.35)
    m.box(steel, 32, 23.46, 17.1 * s, 17, 0.46, 2.26)
    guard(m, 24, 23.75, 18.1 * s, 16)
    catwalk(m, crawlerDeck(true, s))
    m.box(iron, -41, 21, 9 * s, 15, 7, 6, 0.84)
    for (let j = 0; j < 3; j++) exhaust(m, -46 + j * 3.38, 23, 9 * s, 1.24, 8 - j)
  }
  m.hull(iron, [19, 42, 0, 21, 23, 2], [26, 41, 0, 15, 21, 3], [33, 35, 0, 10, 17, 2])
  m.box(panel, 47.1, 22, 0, 9, 1.26, 23, 1)
  m.box(iron, 46.29, 25.31, 0, 4.73, 2.77, 19, 1)
  for (let i = 0; i < 17; i++) m.box(i % 4 ? glass : lamp, 48.68, 25.355, i - 8, 0.87, 1.084, 0.922)
  m.rail(steel, [-46, 21, 0], [-49.66, 21, 0], 7, 18)
  for (let i = 0; i < 18; i++) {
    const a = (tau * i) / 18
    m.rail(iron, [-50.1, 21, 0], [-50, 21 + 6.49 * Math.sin(a), 6.49 * Math.cos(a)], 0.27, 6)
  }
  m.box(iron, -6, 60.11, 0, 36, 1.22, 5, 1)
  m.box(panel, -6, 60.6, 0, 28, 1.11, 4.83)
  for (let i = 0; i < 29; i++) m.box(rubber, -17.9 + i * 0.892, 61.19, 0, 0.491, 0.23, 3.154)
  return m
}
