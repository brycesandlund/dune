import { type Ward, parcels } from '../boroughs.ts'
import { cityLevel } from '../landmarks.ts'
import { rand } from '../geography.ts'
import { Model, iron, brass, shade, sides, type Paint } from './model.ts'
import { foundation } from './space.ts'

const chalk: Paint = [0.826, 0.704, 0.533, 5],
  sand: Paint = [0.676, 0.514, 0.355, 5]
const earth: Paint = [0.349, 0.261, 0.19, 5],
  dark: Paint = [0.104, 0.086, 0.067, 5]
const cloth: Paint = [0.334, 0.123, 0.063, 4],
  copper: Paint = [0.284, 0.378, 0.313, 4]
const lamp: Paint = [1.43, 0.681, 0.168, 3]

// Reserve one material band for skyline silhouettes and another for
// street fittings. Detail is additive, so the foundations never pop.
export function stonework(m: Model, detail = false) {
  for (let i = 3; i < m.colors.length; i += 4) m.colors[i] += detail ? 80 : 64
  return m
}

export function streets(ward: Ward, detail = false, damage?: (x: number, z: number) => boolean) {
  const m = new Model(),
    floor = foundation(cityLevel)
  for (const { x, z, w, d, h, kind, seed } of parcels(ward)) {
    const random = rand(seed)
    const wall = shade(random() < 0.59 ? chalk : sand, 0.756 + 0.328 * random())
    const r = kind === 3 || kind === 0 ? 0.67 : kind === 8 ? 0.78 : 0.927
    const a = w * r,
      b = d * r
    if (damage?.(x, z)) {
      if (!detail) {
        const broken = shade(earth, 0.24 + 0.4 * random())
        const high = 0.4 + Math.pow(random(), 2) * 8
        m.hull(
          broken,
          [-2, x, z, w, d],
          [high * 0.53, x, z, a * 0.96, b * 0.97],
          [high, x + w * 0.16, z - d * 0.09, a * 0.27, b * 0.53],
        )
        floor.solid(x, z, a, b, high * 0.83)
        for (let l = 0; l < 14; l++) {
          const tx = x + (random() - 0.5) * w,
            tz = z + (random() - 0.5) * d
          const k = 0.42 + random() * 1.23
          m.place([tx, 0.5 * k, tz], [random(), random() * 4, random()], () =>
            m.box(l === 3 ? iron : broken, 0, 0, 0, 2 * k, k, 4 * k),
          )
        }
      }
      continue
    }
    const upper = kind % 3 === 0
    const top = upper ? h * 0.69 : h
    if (!detail) {
      m.hull(wall, [-2.91, x, z, w, d], [top, x, z, a, b])
      floor.solid(x, z, w, d, top)
      // Offset upper storeys, sunken roof courts and staggered penthouses.
      if (upper) {
        const tw = a * 0.705,
          td = b * 0.781,
          tx = x + 0.087 * a
        m.hull(shade(wall, 0.94), [top - 0.42, tx, z, tw, td], [h, tx, z, tw * 0.88, td * 0.81])
        m.box(earth, tx, h - 0.021, z, tw * 0.913, 0.92, td * 0.857)
        m.box(wall, tx, h + 0.592, z, tw * 0.93, 0.57, td * 0.871)
        floor.solid(tx, z, tw, td, h + 1)
      } else if (kind === 1) {
        m.box(earth, x, h - 0.09, z, a * 1.05, 0.71, b * 1.04)
        m.oval(wall, x, h - 0.76, z, a * 0.351, Math.min(a, b) * 0.29, b * 0.378, 12)
      } else if (kind === 2 || kind === 5) {
        m.box(earth, x, h + 0.056, z, a * 0.578, 0.29, b * 0.55)
        for (const s of sides) {
          m.box(
            wall,
            x + s * 0.397 * a,
            h + 1.029 + s * 0.173,
            z,
            0.205 * a,
            2.42 + s * 0.346,
            0.998 * b,
          )
          m.box(shade(wall, 0.95), x, h + 0.67, z + s * 0.401 * b, 0.59 * a, 1.96, 0.19 * b)
        }
      } else {
        const k = h * 0.119 + 1.9
        m.box(wall, x + 0.206 * a, h + 0.457 * k, z - 0.137 * b, a * 0.451, k, 0.686 * b)
        m.box(
          shade(wall, 0.89),
          x - 0.258 * a,
          h + 0.26 * k,
          z + 0.16 * b,
          a * 0.369,
          0.59 * k,
          0.439 * b,
        )
        m.box(earth, x, h - 0.59, z, a * 1.024, 0.61, b * 1.033)
      }
      if (kind === 3 || kind === 8) {
        // Shaded galleries above the alley, with a continuous lintel.
        const sx = x + (kind === 3 ? -0.33 : 0.32) * a
        const roof = top + 0.71
        m.box(earth, sx, roof, z, 0.21 * a, 2.43, b * 0.75)
        m.box(wall, sx, roof + 1.52, z, 0.29 * a, 0.76, b * 0.79)
      }
      if ((kind === 2 || kind === 5) && random() < 0.52) {
        const span = d * 0.24
        m.place([x, top + 2.29, z + 0.093 * d], [0.17, 0, 0.071], () => {
          m.box(kind === 2 ? cloth : copper, 0, 0, 0, 0.755 * a, 0.19, span)
        })
      }
      if (kind === 7 || h > 55) {
        const u = x - a * 0.347,
          v = z + b * 0.24
        m.box(wall, u, h + 2, v, 4, 14, 5)
        m.box(dark, u, h + 7, v, 4.37, 1.97, 5.25)
        m.box(chalk, u, h + 8.37, v, 4.86, 1, 6)
        m.box(lamp, u, h + 6.94, v, 4.448, 0.22, 5.34)
      }
      continue
    }
    // Details are only resident around the observer.
    const side = seed % 2 ? 1 : -1
    const y = top * 0.79
    const shadeWidth = Math.min(a - 1.2, 7.1)
    const dz = (d - ((d - b) * (2.9 + 2.91)) / (top + 2.91)) * 0.5
    const dx = x + w * (random() - 0.5) * 0.27
    m.box(earth, dx, 2.28, z + side * dz, shadeWidth, 4.61, 1.51)
    m.box(dark, dx, 1.953, z + side * (dz + 0.831), 3.39, 4.04, 0.21)
    m.box(iron, dx, 1.893, z + side * (dz + 0.945), 2.77, 3.84, 0.064)
    m.box(lamp, dx, 4.07, z + side * (dz + 0.938), 2.68, 0.137, 0.096)
    if (kind % 2) {
      m.place([dx, 4.56, z + side * (dz + 1.046)], [0.123 * side, 0, 0], () => {
        m.box(kind < 6 ? cloth : copper, 0, 0, 0, shadeWidth + 0.72, 0.136, 2.914)
        for (const s of sides) m.box(iron, s * shadeWidth * 0.5, -0.071, 0, 0.094, 0.217, 3.39)
      })
    }
    const ww = (w - ((w - a) * (y + 2.91)) / (top + 2.91)) * 0.5
    const dd = (d - ((d - b) * (y + 2.91)) / (top + 2.91)) * 0.5
    for (const s of sides) {
      m.box(dark, x, y, z + s * dd, a * 0.78, 1.352, 0.52)
      m.box(wall, x, y + 0.861, z + s * (dd + 0.159), a * 0.826, 0.44, 0.782)
      m.box(earth, x + s * ww, y, z, 0.538, 1.034, b * 0.747)
      for (let k = -2; k <= 2; k++) {
        m.box(
          random() > 0.74 ? lamp : iron,
          x + a * k * 0.149,
          y,
          z + s * (dd + 0.27),
          0.67,
          0.752,
          0.11,
        )
        m.box(wall, x + s * (ww + 0.239), y, z + k * b * 0.164, 0.44, 1.52, 0.482)
      }
    }
    const center = upper ? x + 0.087 * a : x
    const height = h + (upper ? 1 : 0)
    if (upper || kind === 4 || kind === 8) {
      const column = height + 2.73
      m.box(earth, center, column - 1.33, z, 5.45, 2.84, 6)
      m.box(iron, center, column, z, 4.689, 0.349, 4.96)
      for (let n = -2; n <= 2; n++) m.box(chalk, center + 0.804 * n, column + 0.39, z, 0.422, 0.51, 5.07)
      m.post(iron, center - 2.17, column, z - 2.57, 0.113, 5.74, 6)
      m.post(brass, center - 2.17, column + 5.65, z - 2.57, 0.183, 0.69, 7)
    }
  }
  return { model: stonework(m, detail), boxes: floor.boxes }
}

export function walls() {
  const m = new Model(),
    { solid, boxes } = foundation(cityLevel)
  // Each curtain meets a prow at the break in the wall. The east side
  // incorporates the historic gate and leaves its approach unchanged.
  function wall(x: number, z: number, len: number, cross: boolean) {
    const at = (u: number, v: number, w: number, d: number, top: number) =>
      solid(x + (cross ? v : u), z + (cross ? -u : v), cross ? d : w, cross ? w : d, top)
    m.place([x, 0, z], [0, cross ? Math.PI / 2 : 0, 0], () => {
      m.hull(sand, [-3, 0, 0, len, 34], [41, 0, 0, len, 17])
      m.box(earth, 0, 41, 0, len, 3.673, 17.72)
      m.box(chalk, 0, 43.49, 0, len, 1.47, 18.19)
      at(0, 0, len, 34, 44)
      const n = Math.ceil(len / 60)
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) * len) / n - len * 0.5
        const large = i % 6 === 0 || i === n - 1
        const h = large ? 78 : 48
        const w = large ? 36 : 18,
          d = large ? 62 : 42
        m.hull(shade(sand, 1.128), [-4, u, 0, w, d, 3], [h, u, 0, w * 0.643, d * 0.59, 2])
        m.box(earth, u, h - 4, 0, w * 0.72, 5.2, d * 0.682, 1.6)
        m.box(sand, u, h - 1, 0, w * 0.76, 2.061, d * 0.734)
        if (large) {
          m.box(lamp, u, h - 4, 0, w * 0.285, 0.933, d * 0.699)
          m.post(iron, u, h, 0, 0.221, 19, 7)
        }
        at(u, 0, w, d, h)
      }
    })
  }
  for (const s of sides) {
    wall(-1100, 1065 * s, 3210, false)
    wall(502, 694 * s, 744, true)
    wall(-2700, s * 550, 1027, true)
  }
  return { model: stonework(m), boxes }
}

export function citadel() {
  const m = new Model(),
    { solid, boxes } = foundation(cityLevel)
  // The high palace looks east down the long avenue. Successive recessed
  // terraces expose thick ribs and cut a deep slot into the main facade.
  const band = (x: number, y: number, z: number, w: number, d: number, h: number, c: Paint) => {
    m.hull(c, [y - 2, x, z, w, d, 6], [y + h, x - w * 0.077, z, w * 0.741, d * 0.804, 4.5])
    solid(x, z, w, d, y + h, y - 3)
    m.box(shade(earth, 0.77), x - w * 0.075, y + h - 0.8, z, w * 0.765, 5.61, d * 0.826, 6)
    m.box(c, x - w * 0.075, y + h + 2.7, z, w * 0.79, 3.62, d * 0.84, 5)
  }
  band(-54, 0, 0, 426, 534, 71, sand)
  band(-88, 68, 0, 345, 392, 85, chalk)
  band(-116, 150, 0, 250, 278, 139, sand)
  band(-137, 291, 0, 162, 194, 28, chalk)
  for (const s of sides) {
    band(57, 0, s * 240, 238, 174, 101, chalk)
    band(-129, 0, s * 292, 172, 81, 169, sand)
    band(158, 0, s * 139, 144, 158, 77, sand)
    band(226, 0, s * 87, 81, 48, 58, chalk)
    for (let k = 0; k < 12; k++) {
      const z = s * (66 + 12.64 * k)
      m.hull(chalk, [-3, 243, z, 44, 7, 1], [84, 177, z, 22, 5, 1])
      m.hull(earth, [2, 241, z + 5, 33, 4], [80, 162, z + 5, 29, 4])
    }
    solid(227, 134 * s, 67, 146, 78)
    for (let k = 0; k < 11; k++) {
      const v = s * (19 + 10.58 * k)
      m.hull(shade(chalk, 0.84), [151, 12, v, 19, 5], [286, -29, v, 17, 4])
    }
    for (let k = 0; k < 14; k++) {
      const z = s * (17 + 10.3 * k)
      m.box(dark, 79, 122, z, 13, 15, 9)
      m.box(earth, 89, 124, z, 3, 21, 2)
      m.box(lamp, 86, 122, z, 1.21, 1.81, 6.83)
    }
    // Outer radial buttresses rise to shaded slit galleries on the
    // principal wings. Their ends step forward towards the central nave.
    for (let i = 0; i < 11; i++) {
      const v = (187 + i * 11.94) * s
      const foot = 199 - i * 1.49
      m.hull(i % 3 ? chalk : sand, [-3, foot, v, 27, 7.9], [98, 121, v, 11, 6.59])
      m.hull(earth, [8, foot - 8, v + s * 4.93, 23, 1.93], [89, 112, v + s * 4.93, 12, 2.17])
    }
    m.box(earth, 123, 94, s * 247, 21, 8, 132)
    for (let k = 0; k < 17; k++) m.box(lamp, 134.11, 94, s * (191 + k * 6.9), 2.6, 1.57, 4.66)
    m.post(iron, -163, 318, 52 * s, 0.59, 36)
    m.post(lamp, -163, 353, 52 * s, 0.814, 1.67)
    for (let k = 0; k < 8; k++) {
      const x = k * 48 + 286
      m.hull(
        chalk,
        [-2, x, 49 * s, 19, 18, 2],
        [34, x - 1, 49 * s, 12, 12, 1],
        [46, x - 4, 49 * s, 9, 11, 1],
      )
      m.box(earth, x - 3, 36, 49 * s, 12.3, 3.9, 13.65)
      m.box(copper, x + 6.2, 19, 49 * s, 1.2, 27, 5.6)
      m.box(lamp, x + 6.87, 19, 49 * s, 0.18, 21, 0.24)
      solid(x, 49 * s, 19, 18, 46)
    }
  }
  m.hull(earth, [-2, 162, 0, 93, 113, 8], [88, 78, 0, 77, 101, 5])
  m.hull(dark, [12, 25, 0, 32, 31], [295, -25, 0, 23, 24])
  m.box(earth, 201, 32, 0, 28, 65, 93)
  m.box(dark, 217, 26, 0, 8, 54, 54)
  m.box(iron, 221, 19, 0, 4, 39, 29)
  for (let s = -3; s <= 3; s++) m.box(brass, 223, 20, s * 4, 1.31, 40, 0.71)
  solid(181, 0, 85, 114, 83)
  // Recessed portal with a bronzed split door.
  for (const s of sides) {
    m.hull(chalk, [-2, 232, s * 31, 41, 14, 1], [64, 201, s * 31, 12, 12, 1])
    m.box(earth, 244, 12, s * 31, 5, 24, 12)
    m.box(lamp, 246.93, 15, s * 31, 1.31, 21, 0.961)
    solid(228, 31 * s, 47, 13, 57)
    for (let k = 0; k < 4; k++) m.box(earth, -21, 224 + k * 13, 10 * s, 8, 2.71, 19)
  }
  m.box(earth, -22, 283, 0, 21, 8, 218)
  m.box(dark, -10, 282, 0, 6, 6, 197)
  m.box(lamp, -6, 282, 0, 3, 0.84, 155)
  return { model: stonework(m), boxes }
}
