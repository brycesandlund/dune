import {
  Model,
  shade,
  sides,
  tau,
  steel,
  iron,
  shell,
  rubber,
  rust,
  brass,
  glass,
  hazard,
  lamp,
  beacon,
  type V,
} from './model.ts'
import { guard } from './crawler.ts'

// A heavy lift barge. The empty space between the two keels frames
// the payload, and the engine stators are open all the way through.
export function carryall() {
  const m = new Model()
  for (const s of sides) {
    const z = 26 * s
    m.hull(
      steel,
      [-6.5, -8, z, 126, 7, 3],
      [-3, 0, z, 156, 16, 6],
      [4, 1, z, 155, 19, 7],
      [11, -7, z, 133, 14, 5],
    )
    m.box(rubber, -2, 2, s * 35.4, 138, 5, 0.49)
    for (let j = 0; j < 20; j++) {
      const x = -65.5 + j * 6.8
      m.box(
        shade(j % 11 === 3 ? brass : shell, 0.79 + 0.19 * Math.sin(j * 3)),
        x,
        1.7,
        35.8 * s,
        6.54,
        3.73,
        1.26,
      )
      m.box(iron, x, 2.2, 36.56 * s, 3, 0.62, 0.33)
      m.place([x, 7.55, s * 34.3], [-s * 0.39, 0, 0], () =>
        m.box(shade(steel, 1.27), 0, 0, 0, 6.48, 7.63, 0.68),
      )
      m.box(j % 8 === 0 ? lamp : iron, x, -3.65, s * 33, 4.26, 0.42, 2.5)
      m.box(rubber, x, -6.34, z, 4.7, 1.16, 5.3)
      m.box(steel, x, -6.96, z, 3.63, 0.33, 4.6)
    }
    for (const side of sides) {
      const x = 40 * side
      // Four outboard ring fans, each hung on a trussed pylon.
      m.hull(
        iron,
        [-4, x - 3, s * 43, 22, 28, 3],
        [1, x, s * 44, 39, 36, 9],
        [6, x - 4, s * 43, 28, 28, 3],
      )
      for (let j = -1; j <= 1; j++)
        m.rail(steel, [x + 10 * j, 8, s * 30], [x + 7 * j, 4, s * 59], 1.51, 8)
      const cx = x - 4,
        cz = 66 * s
      const circle = (r: number, y: number): V[] =>
        Array.from({ length: 48 }, (_, i) => [
          cx + r * Math.cos((i * tau) / 48),
          y,
          cz + r * Math.sin((i * tau) / 48),
        ])
      const a = circle(21, -4),
        b = circle(23, -1),
        c = circle(22, 5),
        d = circle(19, 7)
      m.join(steel, [a, b, c, d, circle(15, 7.3)], true, false)
      m.join(iron, [circle(15, 7.3), circle(14, -3), circle(15, -5), a], true, false)
      m.join(rubber, [circle(23.1, -1), circle(22.91, 0.65)], true, false)
      m.join(brass, [circle(18.11, -4.62), circle(18.18, -4.86)], true, false)
      m.post(iron, cx, -6, cz, 4.8, 12, 20, 4.2)
      m.post(rubber, cx, -7, cz, 3.52, 1.25, 20)
      m.post(steel, cx, 6, cz, 4.9, 2.7, 16, 2.5)
      for (let j = 0; j < 12; j++) {
        m.place([cx, 0, cz], [0, (j * tau) / 12, 0], () => {
          if (j % 3 === 0) m.rail(steel, [3, -2, 0], [15, -2, 0], 0.58, 6)
          m.box(j % 3 === 0 ? brass : iron, 18, 7.09, 0, 6.4, 0.74, 0.89)
          m.box(iron, 18.36, -4.39, 0, 6, 0.72, 1.8)
          if (j % 2 === 0) m.box(lamp, 18.35, -4.81, 0, 3.3, 0.14, 0.37)
        })
      }
      m.post(s === 1 ? beacon : lamp, cx, 5, cz + 20 * s, 0.64, 1.69)
      // Underslung winch and paired compression trusses.
      const u = 30 * side
      m.box(iron, u, -3, s * 17, 20, 9, 17, 3)
      m.box(steel, u, -8, s * 13, 13, 3, 10, 1.4)
      m.box(hazard, u, -9.5, s * 12, 11, 1.2, 8)
      m.rail(rubber, [u - 4, -10, s * 12], [u + 4, -10, s * 12], 2.48, 16)
      for (let k = -3; k <= 3; k++)
        m.rail(steel, [u + k - 0.22, -10, s * 12], [u + k + 0.22, -10, s * 12], 2.59, 12)
      m.rail(iron, [u - 10, 0, z], [u - 7, -6, s * 10], 1.2)
    }
    m.box(rubber, -69, 3, z, 22, 11, 11, 2)
    for (let i = 0; i < 5; i++) m.box(iron, -80, -1 + i * 2, z, 1.3, 1, 10)
    m.hull(steel, [7, -61, z, 29, 5, 2], [25, -70, z, 11, 3, 1.1])
    m.box(brass, -70, 24, z, 11, 2.4, 3.1)
    m.box(beacon, -75, 25.5, z, 1, 0.75, 1)
  }
  // Arched crossmembers give the bridge crew a view between the keels.
  for (const x of [-50, -12, 29, 58]) {
    m.hull(iron, [-0.5, x, 0, 11, 49, 2], [6, x - 1, 0, 21, 58, 4], [11, x - 3, 0, 13, 59, 2])
    for (const side of sides) {
      m.box(steel, x - 2, 10, side * 13.1, 13.4, 4.3, 22.2, 2)
      m.box(iron, x - 4, 12.23, side * 11.8, 6, 0.62, 15.1)
      for (let j = -4; j <= 4; j++) m.box(rubber, x - 4, 12.64, side * 11.8 + j * 1.49, 5, 0.29, 1)
      m.rail(steel, [x - 4, -0.5, 0], [x + 6, -0.5, side * 22], 0.95, 6)
    }
  }
  m.hull(shell, [1, 57, 0, 27, 23, 6], [9, 60, 0, 34, 22, 5], [14, 53, 0, 31, 21, 3])
  m.box(rubber, 70, 9.46, 0, 14.64, 3.1, 17, 1.4)
  for (let j = -4; j <= 4; j++) m.box(glass, 77.38, 9.62, 1.64 * j, 0.28, 2.21, 1.49)
  m.box(steel, 69, 11.41, 0, 17.87, 1.13, 19, 2)
  m.box(lamp, 75, 6.9, 0, 3, 1.29, 5.31)
  for (const s of sides) guard(m, 44, 14, s * 8.1, 19)
  return m
}
export function rotor() {
  const m = new Model()
  for (let j = 0; j < 22; j++)
    m.place([0, 0, 0], [0, (tau * j) / 22, 0], () => {
      m.place([8.8, 1.26, 0], [0.36, 0, 0], () => m.box(iron, 0, 0, 0, 10.42, 0.31, 2.13))
      m.box(steel, 13.56, 1.24, 0, 0.44, 0.4, 2.15)
    })
  return m
}
export function hoist() {
  const m = new Model()
  for (const s of sides)
    for (const j of sides)
      for (const a of sides) {
        const x = 30 * j + a * 1.32,
          z = s * 12
        m.post(rubber, x, 0, z, 0.19, 1, 7)
        m.post(steel, x + 0.1, 0, z, 0.145, 1, 7)
      }
  return m
}
