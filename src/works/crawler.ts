import { crawlerDeck, firstRung, rungPitch, tread } from './access.ts'
import {
  Model,
  type Paint,
  type V,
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
} from './model.ts'
import { rand } from '../geography.ts'

// Units on every vehicle are metres. Broad plates are broken up with
// familiar, human-size fixtures even at the top of a forty-metre gantry.
export function guard(m: Model, x: number, y: number, z: number, width: number) {
  for (const h of [0.55, 1.09]) m.rail(steel, [x, y + h, z], [x + width, y + h, z], 0.044, 6)
  for (let i = 0; i <= Math.ceil(width / 2.8); i++)
    m.post(iron, x + (width * i) / Math.ceil(width / 2.8), y, z, 0.065, 1.1, 6)
}
function ladder(m: Model, x: number, y: number, z: number, h: number) {
  for (const s of sides) m.post(brass, x + s * 0.39, y, z, 0.046, h + 0.72, 6)
  for (let j = firstRung; j < h + 0.5; j += rungPitch)
    m.rail(steel, [x - 0.39, y + j, z], [x + 0.39, y + j, z], 0.032, 5)
}
export function catwalk(m: Model, d: ReturnType<typeof crawlerDeck>) {
  const { x, z, a, b, side, top, height } = d
  const lip = z + b * side
  m.box(iron, x, top - tread / 2, z, 2 * a, tread, 2 * b)
  m.box(hazard, x, top - 0.23, lip, 2 * a, 0.31, 0.1)
  for (let i = 1; i < (2 * b) / 0.33; i++)
    m.box(steel, x, top - 0.012, lip - side * i * 0.33, 2 * a, 0.038, 0.065)
  for (const s of sides) {
    const end = x + s * (a - 0.08)
    const post = x + s * 0.81
    for (const u of [end, post]) m.post(brass, u, top, lip, 0.055, 1.07, 6)
    for (const h of [0.47, 1.05]) m.rail(steel, [end, top + h, lip], [post, top + h, lip], 0.045, 6)
    m.rail(iron, [end, top - 0.26, lip], [end, top - 2.27, z - side * b], 0.12, 6)
  }
  ladder(m, x, top - height, lip + side * 0.08, height)
}
export function exhaust(m: Model, x: number, y: number, z: number, r: number, h: number) {
  m.post(iron, x, y, z, r * 1.22, h, 16, r)
  for (let i = 0; i < 5; i++)
    m.post(i === 4 ? steel : rubber, x, y + ((h - 0.24) * i) / 4, z, r * (1.29 - 0.052 * i), 0.25, 16)
  m.post(rubber, x, y + h, z, r * 0.83, 0.03, 16)
}
export function track(m: Model, x: number, y: number, z: number, s: number) {
  // Loop of shoes with a long ground contact and a raised leading idler.
  const d = 4.36
  m.box(rubber, x, y + 4.07, z, 25.9, 7.4, 7.7, 2.25)
  for (const a of sides) {
    m.box(iron, x, y + 4.8, z + a * 3.89, 22, 3.8, 0.27)
    for (let j = -2; j <= 2; j++) {
      const px = x + j * 5.28
      const py = y + (Math.abs(j) === 2 ? 4.38 : 3.8)
      const axle = (c: Paint, r: number, from: number, to: number, n = 14) =>
        m.rail(c, [px, py, z + a * from], [px, py, z + a * to], r, n)
      axle(rubber, 3.1, 3.71, 4.06)
      axle(steel, 2.43, 4.06, 4.22)
      axle(iron, 2.01, 4.22, 4.29)
      axle(j === 2 ? brass : rust, 1.22, 4.29, 4.41, 8)
      axle(iron, 0.74, 4.41, 4.48, 8)
      if (s === a)
        for (let i = 0; i < 8; i++) {
          const angle = (tau * i) / 8
          const p = px + 1.55 * Math.cos(angle),
            q = py + 1.55 * Math.sin(angle)
          m.rail(steel, [p, q, z + a * 4.29], [p, q, z + a * 4.4], 0.104, 6)
        }
    }
  }
  for (const j of sides)
    m.rail(rubber, [x + 11.2 * j, y + d, z - 3.78], [x + 11.2 * j, y + d, z + 3.78], 4.13, 24)
  m.box(iron, x, y + 9.33, z, 31.2, 1.25, 9.45, 1)
  m.box(shell, x, y + 10.26, z, 30, 0.73, 9.6, 0.54)
  for (let j = 0; j < 6; j++)
    m.box(j === 4 ? brass : steel, x - 12.5 + 5 * j, y + 10.7, z, 4.8, 0.32, 9.39)
  for (const p of [-10, 10]) {
    m.post(rubber, x + p, y + 10.85, z, 2.6, 2.95)
    m.post(rust, x + p, y + 11.46, z, 2.9, 0.88)
    m.rail(steel, [x + p, y + 10.14, z + s * 2.85], [x + p - 2, y + 14.7, z + s * 1.74], 0.67)
  }
}

export function harvester() {
  const m = new Model(),
    random = rand(137)
  // The extraction train rides ten metres above six independent bogies.
  m.hull(iron, [6, -5, 0, 88, 20, 3], [10, -4, 0, 104, 24, 4], [15, 0, 0, 110, 29, 6])
  m.hull(
    shell,
    [12, -3, 0, 101, 30, 5],
    [14, 0, 0, 108, 36, 6],
    [19, -2, 0, 109, 36, 7],
    [22, -3, 0, 99, 32, 5],
  )
  m.box(rubber, -3, 22.2, 0, 94, 1, 29, 5)
  m.hull(shade(steel, 1.12), [22.65, -3, 0, 95, 29, 5], [25.4, -3, 0, 87, 25, 4])
  m.box(iron, -8, 25.4, 0, 70, 0.58, 17, 2)
  for (const s of sides) {
    for (const x of [-38, -5, 28]) track(m, x, 0, 15.5 * s, s)
    // Long bank of hinged access doors. A recessed band of fins sits below.
    m.box(rubber, -3, 16.3, 18.03 * s, 92, 4.7, 0.23)
    for (let i = 0; i < 28; i++) {
      const x = -46.3 + i * 3.25
      const c = shade(i === 5 || i === 6 || i === 25 ? brass : shell, 0.79 + 0.28 * random())
      m.box(c, x, 17.35, 18.26 * s, 3.01, 2.82, 0.63)
      m.box(iron, x - 0.93, 17.53, 18.61 * s, 0.49, 0.6, 0.23)
      m.box(steel, x, 14.94, 18.47 * s, 0.24, 1.84, 0.94)
      m.place([x, 20.35, s * 17.26], [-s * 0.58, 0, 0], () => m.box(c, 0, 0, 0, 3.13, 3.89, 0.27))
    }
    m.box(iron, -3, 19.05, s * 18.4, 92, 0.47, 1.15)
    for (let i = 0; i < 6; i++) {
      const x = -41 + i * 15.4
      // A wider watch platform clears the bank of sloping hatches.
      const lookout = i === 3 ? 1.45 : 0
      m.box(iron, x, 21.4, s * (16.7 + lookout / 2), 11.4, 0.45, 1.75 + lookout)
      guard(m, x - 5.3, 21.64, s * (17.25 + lookout), 10.6)
      for (let j = 0; j < 13; j++) m.box(steel, x - 4.8 + j * 0.8, 23.22, s * 14.3, 0.36, 1.26, 1.46)
      m.box(rubber, x, 17.5, s * 18.68, 2.19, 0.61, 0.24)
      m.box(i % 2 ? lamp : beacon, x, 17.5, s * 18.86, 1.75, 0.31, 0.15)
    }
    for (const j of [-1, 1]) {
      const x = 30 * j
      m.box(steel, x, 24.5, 12 * s, 6.6, 5, 5.9, 1)
      m.box(hazard, x, 26.5, 12 * s, 7.29, 1, 6.15)
      m.box(rubber, x, 27.08, 12 * s, 5.36, 0.56, 4.52, 0.66)
      m.post(steel, x, 27, 12 * s, 1.47, 1.7, 10)
      m.post(brass, x, 28.5, 12 * s, 1.99, 0.52, 10)
    }
    // Slurry transfer ducts. Run separate feed and return pipes up the spine.
    for (let j = 0; j < 3; j++) {
      const z = s * (7.8 + j * 1.55)
      m.rail(j === 1 ? rust : steel, [-44, 26.7, z], [19, 26.7, z], 0.65, 10)
      for (let k = 0; k < 9; k++) m.rail(iron, [-41 + k * 7, 26.7, z], [-40.6 + k * 7, 26.7, z], 0.76, 9)
    }
    m.box(iron, -54.6, 16, s * 7.5, 4.1, 7.45, 12, 1.4)
    for (let k = 0; k < 8; k++) m.box(steel, -56.8, 13 + k * 0.84, s * 7.5, 0.96, 0.54, 9.2)
    for (let k = 0; k < 3; k++) exhaust(m, -41 + k * 5, 24.5, s * 5.1, 1.64, 7.8 - k * 0.93)
    m.box(iron, -53.4, 11.3, s * 14.1, 3, 2, 4)
    m.box(beacon, -54.96, 11.2, s * 14.1, 0.26, 0.57, 2.99)
    catwalk(m, crawlerDeck(false, s))
    // Intake struts end at separately driven drums.
    for (const z of [4, 16.7]) m.rail(iron, [39, 15, s * z], [53, 3.4, s * z], 1.83, 8)
    m.rail(steel, [44, 17, s * 12], [57, 5.8, s * 12], 0.73, 10)
    m.rail(brass, [44, 17, s * 12], [51.4, 10.65, s * 12], 1.04, 10)
    m.box(hazard, 52.1, 7.21, s * 11, 9, 1.6, 16, 1.1)
    for (let i = 0; i < 6; i++) m.box(iron, 55.9, 6.6, s * (4.25 + 2.6 * i), 1.6, 3, 1.02)
  }
  // Intake grilles, floodlights and armoured doors on the leading face.
  m.box(rubber, 53.25, 16.5, 0, 1.1, 5.8, 24.4, 1.2)
  for (let i = 0; i < 25; i++) m.box(steel, 53.89, 16.52, i - 12, 0.46, 4.8, 0.27)
  for (const side of sides) {
    m.box(iron, 52.31, 20.27, side * 8.3, 1.79, 1.53, 6.4)
    for (let j = 0; j < 4; j++) m.box(lamp, 53.25, 20.25, side * (6.25 + j * 1.38), 0.14, 0.76, 0.91)
    m.box(iron, 41.1, 27, 4.91 * side, 0.46, 3.47, 3.43)
    for (let j = 0; j < 5; j++) m.box(steel, 41.36, 25.73 + j * 0.62, side * 4.91, 0.22, 0.31, 3.09)
  }
  // Sealed bridge on the starboard shoulder. Glazing sits under a deep visor.
  m.hull(shell, [24, 28, -3, 26, 18, 2], [29, 29, -3, 23, 17, 2], [32.3, 29, -3, 24, 18, 3])
  m.box(iron, 29, 30.47, -3, 24.7, 2.12, 18.68, 2)
  for (let j = 0; j < 7; j++) m.box(glass, 41.46, 30.5, -9 + j * 2, 0.35, 1.54, 1.86)
  for (const s of sides)
    for (let i = 0; i < 8; i++) m.box(glass, 21 + i * 2.48, 30.5, -3 + s * 9.37, 2.25, 1.44, 0.3)
  m.box(steel, 29, 32.02, -3, 26.1, 0.81, 19.8, 1.84)
  m.box(shell, 27, 32.89, -3, 16, 1.13, 12, 2)
  for (let i = 0; i < 5; i++) {
    m.post(iron, 21, 33.19, -7 + 2 * i, 0.13, 3 + i * 1.44, 8, 0.05)
    m.post(beacon, 21, 36.19 + i * 1.44, -7 + 2 * i, 0.18, 0.27, 6)
  }
  for (let i = 0; i < 6; i++) {
    const x = -27 + 7 * i
    m.post(iron, x, 25.6, 0, 3.18, 1.37, 18)
    m.post(rubber, x, 26.97, 0, 2.85, 0.1, 18)
    for (let j = 0; j < 8; j++)
      m.place([x, 27.09, 0], [0, (tau * j) / 8, 0], () => m.box(steel, 1.45, 0, 0, 2.6, 0.11, 0.14))
    m.post(brass, x, 27, 0, 0.62, 0.37)
  }
  return m
}
export function cutter() {
  const m = new Model()
  m.rail(iron, [0, 0, -19], [0, 0, 19], 2.94, 20)
  for (let j = 0; j < 26; j++) {
    const z = -18.6 + j * 1.48
    m.rail(rubber, [0, 0, z - 0.12], [0, 0, z + 0.12], 3.27, 14)
    for (let k = 0; k < 8; k++)
      m.place([0, 0, z], [0, 0, (tau * k) / 8 + j * 0.18], () => {
        m.box(j % 6 === 0 ? brass : steel, 3.11, 0, 0, 0.81, 0.61, 1.16)
      })
  }
  return m
}
