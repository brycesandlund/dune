import { muzzle } from './battle.ts'
import {
  Model,
  type Paint,
  type V,
  rubber,
  iron,
  shade,
  glass,
  steel,
  brass,
  lamp,
  beacon,
  sides,
  tau,
} from '../works/model.ts'
import type { Side } from './battle.ts'

const black: Paint = [0.054, 0.05, 0.046],
  gunmetal: Paint = [0.125, 0.123, 0.117]
const enamel: Paint = [0.228, 0.218, 0.197, 1],
  green: Paint = [0.083, 0.174, 0.131],
  dust: Paint = [0.519, 0.392, 0.281, 1]
const blue: Paint = [0.26, 0.779, 1.41, 3],
  scarlet: Paint = [1.39, 0.076, 0.017, 3]
const burn: Paint = [1.49, 0.43, 0.051, 3]

// Rounded lifting cells straddle a low, recessed troop bay. Even seen
// from directly below there's a seam between the freight and the armour.
export function transport() {
  const m = new Model()
  m.hull(
    gunmetal,
    [-5.14, 0, -1, 9.14, 12.93, 2.46],
    [-1.6, 0, 0, 19, 19, 4.46],
    [1.6, 0, 1, 15, 18, 4],
    [3.94, 0, -0.5, 8.1, 13, 3.1],
  )
  m.hull(black, [-5.25, 0, -1, 6.8, 10.9, 1.03], [-4.85, 0, -1, 8.9, 12, 1.6])
  m.box(rubber, 0, -5.32, -1, 6.16, 0.24, 9.68)
  m.hull(
    glass,
    [-1.22, 0, 6.1, 13, 7, 3],
    [0.65, 0, 6.6, 10.86, 7.21, 2.61],
    [2.31, 0, 5.2, 8.37, 6.46, 2.2],
  )
  for (const s of sides) {
    const x = 10.46 * s
    m.place([x, 0.6, -0.41], [0, 0.071 * s, -0.13 * s], () => {
      m.oval(black, 0, 0, 0, 7.9, 6.58, 11.14, 24)
      for (let i = 0; i < 8; i++) {
        // Staggered shell gores with dark relief cuts.
        const arc = (a: number, h: number, k: number): V[] =>
          Array.from({ length: 19 }, (_, n) => {
            const t = -1.37 + (n * 2.76) / 18
            const r = Math.cos(t) ** 0.74 * k
            const f = a + h * Math.sin(2 * t)
            return [7.91 * r * Math.sin(f), 6.73 * r * Math.cos(f), 11.58 * Math.sin(t)]
          })
        const a = (tau * (i + 0.492)) / 8
        m.join(
          shade(gunmetal, i % 3 === 0 ? 1.29 : 0.88),
          [arc(a - 0.364, 0.127, 1.017), arc(a, 0.127, 1.087), arc(a + 0.372, 0.127, 1.016)],
          true,
          false,
        )
      }
      for (const v of sides) {
        m.oval(iron, 0, 0.08, 10.76 * v, 2.91, 2.42, 1.08, 16)
        m.oval(black, 0, 0.08, 11.509 * v, 1.53, 1.38, 0.424, 14)
        m.box(v === 1 ? lamp : scarlet, 0, 0, 11.92 * v, 0.77, 0.093, 0.049)
      }
      m.post(black, 0, -6.91, 0.46, 3.19, 0.924, 20, 3.67)
      m.post(iron, 0, -7.06, 0.46, 2.614, 0.188, 20)
      m.post(rubber, 0, -7.13, 0.46, 2.197, 0.113, 20)
      m.post(burn, 0, -7.187, 0.46, 1.206, 0.078, 20)
      m.post(black, 0, -7.21, 0.46, 1.141, 0.092, 20)
      for (let k = 0; k < 12; k++) {
        const a = (k * tau) / 12
        m.place([2.83 * Math.sin(a), -6.913, 0.46 + 2.83 * Math.cos(a)], [0, a, 0], () => {
          m.box(steel, 0, 0, 0, 0.291, 0.3, 0.85, 0.057)
          if (k % 3 === 0) m.box(beacon, 0, -0.163, 0, 0.163, 0.052, 0.19)
        })
      }
    })
    m.rail(iron, [s * 4.96, -3.82, 6.12], [s * 4.68, -5.5, -6.6], 0.41, 8)
    for (let k = 0; k < 7; k++) {
      m.box(steel, s * 3.51, -5.36, 1.38 * k - 5.1, 0.617, 0.49, 0.166)
      m.box(k % 3 ? lamp : beacon, s * 3.14, -5.445, 1.38 * k - 5.69, 0.182, 0.067, 0.43)
    }
    for (let i = 0; i < 3; i++) m.box(black, s * (1 + i * 1.56), 0.16, 9.94, 0.156, 1.31, 0.23)
    m.rail(iron, [s * 5.477, -2.7, 6.13], [s * 6.17, -3.74, 13.84], 0.253, 10, 0.124)
  }
  return m
}

export function monitor() {
  const m = new Model()
  // An overhanging armoured prow. Last ninety metres are a stack of
  // staggered launch galleries, with a spine and vents above the waterline.
  m.hull(
    black,
    [-33, 0, -2, 87, 167, 24],
    [-19, 0, 6, 152, 211, 31],
    [7, 0, 0, 166, 235, 42],
    [32, 0, -13, 118, 186, 32],
  )
  m.hull(
    enamel,
    [-4, 0, 0, 173, 239, 33],
    [7, 0, -4, 169, 228, 34],
    [27, 0, -13, 135, 201, 28],
    [37, 0, -29, 74, 151, 21],
  )
  m.hull(gunmetal, [-11, 0, -1, 165, 232, 32], [-7, 0, -2, 173, 241, 34])
  m.hull(iron, [32, 0, -42, 79, 131, 14], [42, 0, -53, 41, 91, 9])
  m.box(black, 0, -6.9, 117, 88, 5.23, 2.82)
  m.box(burn, 0, -6.7, 118.53, 77, 0.52, 0.51)
  for (const s of sides) {
    m.hull(
      gunmetal,
      [-41, 48 * s, -25, 18, 129, 7],
      [-21, 61 * s, -11, 31, 171, 6],
      [-11, 68 * s, 0, 33, 180, 9],
    )
    m.hull(steel, [-18, 79 * s, 7, 8, 142, 3], [1, 84 * s, 3, 7, 149, 2], [20, 71 * s, -17, 6, 134, 2])
    for (let k = 0; k < 18; k++) {
      const z = k * 8.86 - 76
      m.hull(
        shade(enamel, 0.92 + 0.084 * (k % 3)),
        [-30, 59 * s, z, 12, 7.78, 1],
        [-5, 83 * s, z, 10, 7.78, 1],
        [17, 74 * s, z - 3, 6, 7.2, 1],
      )
      m.box(black, 87 * s, -5, z, 2.04, 5.83, 6.33)
      if (k % 2 === 0) m.box(beacon, 88.23 * s, -4.91, z, 1, 1.23, 2.16)
      m.box(
        shade(iron, 0.58 + (k % 4) * 0.071),
        (8 + (k % 4) * 1.68) * s,
        36,
        -75 + k * 6,
        24,
        5.91,
        2.2,
      )
    }
    for (let j = 0; j < 4; j++) {
      const z = -79 + 46 * j
      m.post(iron, 42 * s, -36, z, 14, 9, 18, 17)
      m.post(rubber, 42 * s, -37, z, 12, 2, 18)
      m.post(burn, 42 * s, -37.31, z, 6.35, 0.55, 18)
      m.post(black, 42 * s, -37.6, z, 5.99, 0.64, 18)
      for (let i = 0; i < 6; i++) m.box(lamp, s * (38 + i * 1.3), -4.7, 115, 0.67, 0.525, 0.461)
    }
    m.box(black, s * 17, -24, 100, 34, 14, 10, 1)
    for (let n = 0; n < 7; n++) {
      const { x, y, z } = muzzle(s, n)
      m.rail(iron, [x, -24, 99], [x, -25, 108], 1.946, 9)
      m.rail(rubber, [x, -25, 107], [x, y, z], 1.46, 8)
      m.box(beacon, x, -27, 105.37, 1.13, 0.3, 1.54)
    }
    m.post(iron, s * 27, 29, -68, 0.6, 37, 6, 0.19)
    m.post(scarlet, s * 27, 65, -68, 0.73, 2, 6)
  }
  return m
}

export function skiff(team: Side) {
  const m = new Model()
  const armour =
    team === 'hawk' ? green : team === 'tribes' ? dust : team === 'legion' ? steel : gunmetal
  const navigation = team === 'hawk' ? blue : team === 'tribes' ? lamp : scarlet
  const bird = team === 'tribes' || team === 'hawk'
  m.hull(
    armour,
    [-1.62, 0, 1, 2.65, 9.5, 1.09],
    [-0.19, 0, 0.6, 4.36, 13.6, 1.67],
    [1.76, 0, 0.11, 2.45, 9.7, 1.11],
  )
  m.hull(glass, [0.09, 0, 4.57, 3.9, 6.48, 1.23], [1.52, 0, 3.26, 2.46, 4.21, 1.02])
  m.rail(black, [0, 0, -3], [0, 0.62, -10], 0.91, 5, 0.33)
  for (const s of sides) {
    if (bird) {
      for (let j = 0; j < 4; j++) {
        const z = 3.61 - j * 1.38
        const paint: Paint = [0.148, 0.135, 0.119, 128]
        m.face(
          paint,
          [1.41 * s, 0.4, z],
          [s * 10.91, 0.64, z - 2.26],
          [s * 11, 0.58, z - 2.836],
          [1.36 * s, 0.43, z - 1.21],
        )
      }
      m.face(armour, [0, 0.59, -6], [3.3 * s, 1.25, -8.43], [s * 3.4, 1.15, -9.59], [0, 0.23, -8.37])
    } else {
      m.hull(
        armour,
        [-1.62, s * 4, 0, 2.9, 6.18, 1],
        [-0.46, s * 4, 0, 5.11, 10.1, 1.9],
        [1.4, s * 3.49, -0.86, 4.12, 7.89, 1.64],
      )
      m.rail(steel, [s * 4.23, -0.87, 1.54], [s * 4.23, -1.34, 6.38], 0.313, 5, 0.153)
      m.box(navigation, 5.298 * s, -0.32, 2.23, 0.86, 0.293, 0.61)
    }
    m.box(burn, 0.623 * s, 0.27, -5.786, 0.588, 0.571, 0.74)
    m.box(navigation, s * 1.48, 0.24, 5.66, 0.253, 0.28, 1.27)
    m.face(
      iron,
      [s * 0.37, 0.14, -8.61],
      [s * 1.48, 2.59, -10.3],
      [s * 1.49, 2.59, -11.4],
      [s * 0.3, 0.33, -10.6],
    )
  }
  m.box(lamp, 0, -1.69, 3.81, 0.54, 0.21, 0.36)
  return m
}

export function gunBase() {
  const m = new Model()
  m.hull(
    green,
    [-0.34, 0, 0, 10.1, 15.3, 2.5],
    [2.09, 0, -1, 9.86, 14.12, 1.4],
    [3.41, 0, -1.13, 7, 11.21, 2],
  )
  m.post(gunmetal, 0, 3, -1.31, 4.64, 1.15, 14)
  m.post(steel, 0, 4.15, -1.31, 4.18, 0.46, 14)
  for (const s of sides) {
    for (let j = 0; j < 5; j++)
      m.rail(rubber, [s * 3, 0.95, j * 2.47 - 4.97], [s * 5.48, 0.95, j * 2.47 - 4.97], 1.19, 9)
    m.box(iron, 4.58 * s, 2.182, 0, 2.58, 1.77, 15.17, 0.59)
    m.box(black, 4.91 * s, 2.443, 0, 2.01, 0.37, 14.58)
    for (let i = 0; i < 4; i++) {
      m.box(shade(green, 1.41), s * 4.67, 2.86, 3.51 * i - 5.32, 2.41, 0.57, 3.176, 0.31)
      m.box(brass, s * 5.84, 2.25, 3.51 * i - 5.32, 0.31, 0.4, 0.97)
    }
  }
  return m
}
export function antiAir() {
  const m = new Model()
  m.box(green, 0, 0, -1.14, 7.18, 3.75, 6.91, 1.36)
  for (const s of sides) {
    m.box(iron, 3.202 * s, 0, 0.243, 2.52, 2.31, 4.74, 0.46)
    m.box(steel, 3.202 * s, 0, 1.104, 2.69, 2.51, 2.16, 0.406)
    m.rail(black, [s * 1.41, 0, 1], [s * 1.41, 0, 14.68], 0.502, 10, 0.313)
    for (let i = 0; i < 10; i++)
      m.rail(steel, [s * 1.41, 0, 0.62 * i + 3.11], [s * 1.41, 0, 0.62 * i + 3.42], 0.545, 8, 0.588)
    m.rail(gunmetal, [s * 1.41, 0, 12.7], [s * 1.41, 0, 15.1], 0.688, 10, 0.56)
    m.rail(beacon, [s * 1.41, 0, 15.091], [s * 1.41, 0, 15.13], 0.395, 9)
    m.box(lamp, s * 2.77, 0.65, 2.32, 0.73, 0.31, 0.11)
  }
  return m
}

// Heavy drop casing, local origin at the penetrating tip. Two amber
// collars and a recessed exhaust keep its dark silhouette legible at night.
export function penetrator() {
  const m = new Model()
  m.post(black, 0, 0, 0, 0.21, 3.6, 12, 1.66)
  m.post(gunmetal, 0, 3.6, 0, 1.66, 7.6, 12, 1.83)
  m.post(black, 0, 11.2, 0, 1.85, 2.2, 12, 1.52)
  m.post(steel, 0, 13.4, 0, 1.46, 1.2, 12, 1.72)
  m.post(burn, 0, 14.6, 0, 1.45, 0.19)
  for (const y of [3.67, 10.71]) {
    m.post(iron, 0, y - 0.37, 0, 1.91, 0.74)
    m.post(y > 5 ? burn : scarlet, 0, y - 0.11, 0, 1.94, 0.22)
  }
  for (let i = 0; i < 4; i++) {
    m.place([0, 0, 0], [0, (i * tau) / 4, 0], () => {
      m.hull(
        black,
        [8, 0, 1.6, 0.3, 0.53, 0.08],
        [13.8, 0, 2.1, 0.27, 2.71, 0.1],
        [15.6, 0, 2.45, 0.16, 1.84, 0.07],
      )
      m.rail(steel, [0, 4.1, 1.7], [0, 10.3, 1.86], 0.19)
      m.box(burn, 0, 14.8, 3.18, 0.22, 0.7, 0.25)
    })
  }
  return m
}
