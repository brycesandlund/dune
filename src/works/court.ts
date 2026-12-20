import { Model, sides, brass, rubber, iron, steel, glass, shade, type Paint, type V } from './model.ts'
import { rand } from '../geography.ts'
import type { foundation } from './space.ts'

type Floor = ReturnType<typeof foundation>
const travertine: Paint = [0.682, 0.51, 0.345, 5]
const rose: Paint = [0.47, 0.317, 0.22, 5]
const stone: Paint = [0.271, 0.228, 0.201, 5]
const elm: Paint = [0.28, 0.169, 0.094, 4]
const enamel: Paint = [0.027, 0.116, 0.122]
const cream: Paint = [0.94, 0.75, 0.54, 4]
const tile: Paint = [0.566, 0.237, 0.093, 4]
const cool: Paint = [0.034, 0.197, 0.203, 4]
const bulb: Paint = [1.94, 1.2, 0.51, 3]
const copper: Paint = [0.711, 0.389, 0.179]
const flag: Paint = [0.024, 0.128, 0.134, 11]
const hem: Paint = [0.93, 0.567, 0.191, 11]

// Hanging linen follows catenary-like folds between the attachment
// points. The amber selvedges and main sheet share every edge vertex.
function sail(m: Model, c: Paint, a: V, w: number, d: number, drop: number) {
  function point(i: number, k: number): V {
    const u = i / 16,
      v = k / 6
    const sag = drop * (0.79 * Math.sin(u * Math.PI) + 0.41 * Math.sin(v * Math.PI))
    return [a[0] + u * w, a[1] - sag + 0.4 * v + 0.071 * Math.sin(i * 2.74 + v * 2.36), a[2] + d * v]
  }
  for (let i = 0; i < 16; i++)
    for (let k = 0; k < 6; k++) {
      const cloth = i === 0 || i === 15 ? cream : i === 2 || i === 13 ? shade(c, 0.57) : c
      m.face(cloth, point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1))
    }
}
function standard(m: Model, x: number, z: number, side: number) {
  // Long swallowtails behind the towers on the processional road.
  const v = (i: number, j: number): V => {
    const u = i / 8,
      w = j / 17
    return [
      x + 0.436 * Math.sin(u * 10 + 2 * w) * (1 + w),
      30.8 - w * (16 + 2.35 * Math.abs(2 * u - 1)),
      z + side * (0.052 + u * 5.4),
    ]
  }
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 17; j++) {
      const glyph =
        i === 0 ||
        i === 7 ||
        j === 15 ||
        j === 2 ||
        (j < 11 && j >= 6 && Math.min(i, 7 - i) === Math.max(1, 9 - j))
      m.face(glyph ? hem : flag, v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1))
    }
  m.rail(copper, [x, 31.17, z - side * 1.24], [x, 31.17, z + side * 6.26], 0.14)
  for (const k of [0, 2, 5, 8]) m.rail(brass, v(k, 0), [x, 31.3, v(k, 0)[2]], 0.066, 5)
}
function lamp(m: Model, x: number, z: number, side: number) {
  m.hull(rose, [-0.36, x, z, 1.17, 1.34, 0.21], [2.93, x, z, 0.66, 0.62, 0.11])
  m.box(stone, x, 2.77, z, 0.754, 0.54, 0.777)
  m.box(bulb, x, 2.79, z, 0.771, 0.14, 0.791)
  m.post(iron, x, 3, z, 0.151, 4.045, 6, 0.084)
  m.rail(iron, [x, 6.51, z], [x, 7.6, z - side * 1.57], 0.133, 6)
  m.box(enamel, x, 7.51, z - side * 1.648, 0.512, 0.45, 1.468, 0.124)
  m.box(bulb, x, 7.27, z - side * 1.648, 0.329, 0.068, 1.21, 0.079)
}
function jug(m: Model, x: number, y: number, z: number, r: number, c: Paint) {
  m.post(c, x, y, z, r * 0.7, r * 1.44, 9, r)
  m.post(c, x, y + r * 1.43, z, r, r * 0.79, 9, r * 0.38)
  m.post(brass, x, y + r * 2.21, z, r * 0.421, r * 0.14, 9)
  m.post(rubber, x, y + r * 2.34, z, r * 0.312, r * 0.062, 9)
}

// Street scale matters here. A stall is three metres tall. A window slit
// high in the keep is large enough to hold the entire stall.
function market(m: Model, { solid }: Floor, x: number, z: number, s: number, tint: Paint, seed: number) {
  const rng = rand(seed)
  for (const dx of [-5.6, 5.6]) {
    for (const k of [0, 6.5]) {
      const zz = z + s * k
      m.post(elm, x + dx, -0.26, zz, 0.137, 5, 7, 0.094)
      m.post(copper, x + dx, 3.71, zz, 0.157, 0.31, 7)
      m.post(iron, x + dx, -0.14, zz, 0.254, 0.98, 7)
      solid(x + dx, zz, 0.35, 0.35, 4.7)
    }
    m.rail(elm, [x + dx, 4.1, z], [x + dx, 4.5, z + s * 6.5], 0.083, 6)
  }
  sail(m, tint, [x - 5.6, 4.12, z], 11.2, s * 6.5, 0.825)
  m.rail(iron, [x - 5.7, 4.14, z], [x + 5.7, 4.14, z], 0.086)
  m.box(elm, x, 0.386, z + 2.2 * s, 8.2, 0.92, 1.6, 0.08)
  m.box(iron, x, 0.825, z + 2.2 * s, 8.44, 0.183, 1.76, 0.058)
  solid(x, z + 2.2 * s, 8.39, 1.73, 0.932)
  for (const dx of [-3.8, 0, 3.8]) {
    m.post(iron, x + dx, 3.14, z, 0.16, 0.661, 7)
    m.post(bulb, x + dx, 3.2, z, 0.18, 0.48, 7)
    m.post(brass, x + dx, 3.71, z, 0.099, 0.43, 7)
    m.box(tint, x + dx * 0.74, 0.449, z + s * 1.375, 1.53, 0.681, 0.116)
    for (const k of [0, 1])
      m.box(copper, x + dx * 0.74, 0.221 + 0.047 * k, z + s * 1.307, 1.5, 0.035, 0.058)
  }
  const cloths = [cream, tile, cool, elm]
  for (let i = 0; i < 11; i++) {
    const xx = x - 3.64 + 0.721 * i,
      c = cloths[Math.floor(rng() * 4)]
    if (i % 3 === 1) jug(m, xx, 0.915, z + 2.05 * s, 0.175 + rng() * 0.066, c)
    else
      for (let j = 0; j < 3; j++)
        m.box(
          shade(c, 0.8 + rng() * 0.4),
          xx + rng() * 0.04,
          0.964 + j * 0.099,
          z + (2.17 + rng() * 0.1) * s,
          0.617,
          0.114,
          0.837,
          0.09,
        )
  }
  for (const dx of [-4.72, 4.76]) {
    jug(m, x + dx, -0.06, z + s * 3, 0.51, copper)
    jug(m, x + dx + 0.31, -0.06, z + s * 1.88, 0.332, enamel)
  }
  m.box(rose, x, 1.3, z + 6.71 * s, 8.5, 2.8, 0.83, 0.17)
  m.box(iron, x, 2.72, z + 6.71 * s, 8.65, 0.26, 1.01)
  solid(x, z + 6.71 * s, 8.6, 0.91, 2.8)
}
function arcade(m: Model, floor: Floor, x: number, s: number, k: number) {
  const { solid } = floor
  const z = 44 * s
  const color = k % 2 ? travertine : rose
  for (const dx of [-14, 14]) {
    const at = x + dx
    m.hull(
      color,
      [-0.8, at, z, 3.63, 8.4, 0.62],
      [6.32, at, z, 2.53, 6, 0.49],
      [12.11, at, z, 2.74, 5.81, 0.48],
    )
    m.hull(color, [8, at, z, 2.82, 6, 0.47], [12.56, at, z, 10.4, 6, 0.47])
    solid(at, z, 3.65, 8.36, 12)
    m.box(stone, at, 5.325, z - s * 3.47, 1.18, 6.65, 1.21)
    m.box(bulb, at, 5.24, z - s * 4.13, 0.273, 5.21, 0.144)
  }
  m.box(travertine, x, 13.22, z, 34.9, 1.72, 10.1, 0.59)
  m.box(stone, x, 14.28, z, 35.27, 0.63, 10.42)
  m.box(rose, x, 15.1, z, 35.3, 1.1, 10.7)
  solid(x, z, 35, 10.7, 15.7, 12.2)
  for (const dx of [-9, -6, -3, 0, 3, 6, 9]) {
    m.box(iron, x + dx, 12.31, z, 1.06, 0.23, 6.1)
    m.box(bulb, x + dx, 12.16, z, 0.24, 0.074, 4.89)
  }
  market(m, floor, x, z - 6 * s, s, [cool, cream, tile][k % 3], k * 47 + s * 601)
}

export function court(m: Model, floor: Floor) {
  const { solid } = floor
  for (const s of sides) {
    for (let i = 0; i < 21; i++) {
      const x = 12 + 24.5 * i,
        z = 20.75 * s
      floor.section(m)
      lamp(m, x, z, s)
      solid(x, z, 1.04, 1.18, 7.11)
    }
    for (let i = 0; i < 6; i++) {
      floor.section(m)
      standard(m, 67 + i * 49, s * 39.3, -s)
      solid(67 + i * 49, s * 39.3, 0.5, 0.5, 11)
    }
    for (let i = 0; i < 6; i++) {
      const x = 93.5 + i * 49
      floor.section(m)
      arcade(m, floor, x, s, i)
      if (i % 2 === 0) sail(m, i === 4 ? tile : cool, [x - 10, 10.22, 45 * s], 20, 12 * s, 1.43)
    }
    // Transport and dispatch bays in each of the gatehouses.
    for (const x of [486, 501, 516]) {
      floor.section(m)
      const z = 25 * s
      m.box(stone, x, 6.2, z, 12, 12.61, 3.2, 0.38)
      m.box(iron, x, 6, z - 1.62 * s, 10, 12.12, 1)
      m.box(glass, x, 7, z - 2.16 * s, 8.6, 3.7, 0.31)
      for (let i = -4; i < 5; i++) m.box(copper, x + i, 7, z - 2.35 * s, 0.071, 3.94, 0.163)
      m.box(bulb, x, 11.42, z - 2.26 * s, 7.55, 0.19, 0.326)
      m.box(enamel, x, 1.9, z - 2.29 * s, 2.47, 4.1, 0.327)
      solid(x, z - 1.2 * s, 12, 2.7, 12.85)
    }
    // A court of weapons alongside the north face of the palace.
    floor.section(m)
    const x = 12 * s
    m.hull(
      travertine,
      [-1, x, -85, 4, 4, 0.47],
      [12, x, -85, 2.61, 3, 0.42],
      [17.1, x, -85, 2.23, 2.47, 0.22],
    )
    solid(x, -85, 3.8, 4, 17.2)
    for (const z of [-72, -98]) {
      const dx = s * 9
      m.post(rose, dx, -0.4, z, 1.13, 9, 7, 0.714)
      m.post(steel, dx, 8.6, z, 0.77, 3.53, 7)
      m.post(bulb, dx, 10.56, z, 0.827, 1.44, 7)
      solid(dx, z, 1.99, 1.99, 11.94)
    }
    m.box(iron, x, 4.1, -83.19, 1.83, 7.18, 0.3)
    m.box(bulb, x, 4.18, -83, 0.29, 5.26, 0.28)
  }
  floor.section(m)
  sail(m, cool, [-9, 11.76, -98], 18, 26, 2.67)
  for (const s of sides) {
    const z = -85 + 5.1 * s
    m.box(elm, -2.7, 0.69, z, 1.42, 1.67, 4.4, 0.21)
    solid(-2.7, z, 1.56, 4.6, 1.67)
    for (let i = 0; i < 7; i++) {
      const at = z - 1.67 + i * 0.55
      m.rail(steel, [-2.14, 0.16, at], [-2.97, 2.35, at], 0.071, 4)
      m.rail(iron, [-2.97, 2.35, at], [-3.11, 2.78, at], 0.048, 7)
      m.rail(copper, [-2.5, 2.33, at], [-3.4, 2.33, at], 0.041, 5)
    }
  }
}
