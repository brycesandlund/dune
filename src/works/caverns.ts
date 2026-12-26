import {
  Model,
  basalt,
  steel,
  brass,
  iron,
  shade,
  rubber,
  lamp,
  sides,
  tau,
  type Paint,
  type V,
} from './model.ts'
import { clamp, rand, noiseSeed, smooth } from '../geography.ts'
import type { Terrain } from '../terrain.ts'
import { fountain, slopeFloor, under, type Burrow, vaultHeight, canyonWidth } from '../landmarks.ts'
import { foundation } from './space.ts'
import { provisions } from './cargo.ts'

const ochre: Paint = [0.456, 0.311, 0.192, 5]
const caliche: Paint = [0.605, 0.474, 0.328, 5]
const earth: Paint = [0.31, 0.217, 0.158, 5]
const linen: Paint = [0.586, 0.396, 0.249, 4]
const drape: Paint = [0.391, 0.123, 0.056, 4]
const cold: Paint = [0.289, 0.947, 1.25, 3]
const fire: Paint = [1.64, 0.562, 0.105, 3]
const water: Paint = [0.079, 0.612, 0.982, 9]

// Close the excavation from above. The void follows the actual footway
// downhill. The outside skin samples the original uncut mountain.
export function lid(b: Burrow, terrain: Terrain) {
  const m = new Model(),
    noise = noiseSeed(terrain.seed + Math.round(b.z))
  let previous: V[] = [],
    back: V[] = []
  for (let k = 0; k <= 108; k++) {
    const z = -137 + 1.82 * k
    const width = canyonWidth(z) + 12
    const ceil = vaultHeight(z)
    const low: V[] = [],
      high: V[] = []
    for (let i = 0; i <= 42; i++) {
      const t = i / 21 - 1,
        x = t * width
      const floor = slopeFloor(b, z) - b.level
      const grit = noise(x * 0.32, z * 0.21) * 0.43 + noise(x * 0.087, z * 0.06)
      const y = floor + ceil * (0.995 - 0.339 * t * t) + grit * (ceil * 0.116)
      const world = under(b, x, z)
      const cap = terrain.canopy(world.x, world.z) - b.level
      const shoulder =
        smooth(clamp((1 - Math.abs(t)) * 4)) *
        smooth(clamp((z + 137) / 24)) *
        smooth(clamp((57 - z) / 12))
      low.push([x, y, z])
      high.push([
        x,
        Math.max(y + 5 + grit, cap + 0.32) * shoulder + y * (1 - shoulder) + 3 * (1 - shoulder),
        z,
      ])
      if (i > 0) {
        const tint = shade(earth, 1 + 0.27 * grit)
        if (k === 0) m.face(ochre, low[i - 1], low[i], high[i], high[i - 1])
        else {
          m.face(tint, previous[i - 1], previous[i], low[i], low[i - 1])
          m.face([0.43, 0.21, 0.13, 10], back[i - 1], high[i - 1], high[i], back[i])
          if (k === 108) m.face(earth, low[i - 1], low[i], high[i], high[i - 1])
        }
      }
    }
    previous = low
    back = high
  }
  return m
}

function lantern(m: Model, x: number, y: number, z: number, c: Paint = fire, k = 1) {
  m.post(iron, x, y, z, k * 0.26, 0.32 * k, 8, k * 0.16)
  m.post(c, x, y + 0.32 * k, z, 0.133 * k, 0.55 * k, 9)
  m.post(iron, x, y + 0.87 * k, z, 0.212 * k, 0.112 * k, 9)
  for (const s of sides) m.post(brass, x + s * 0.14 * k, y + 0.32 * k, z, 0.021 * k, 0.55 * k, 6)
}
function fabric(m: Model, a: V, b: V, c: V, d: V, j: number, palette: Paint = drape) {
  const cells: V[][] = []
  for (let i = 0; i <= 10; i++) {
    const u = i * 0.1
    const row: V[] = []
    for (let k = 0; k <= 10; k++) {
      const v = k * 0.1
      const p = a.map(
        (x, t) => (x * (1 - u) + b[t] * u) * (1 - v) + (c[t] * u + d[t] * (1 - u)) * v,
      ) as V
      p[1] -= Math.sin(Math.PI * u) * 1.16 + Math.sin(Math.PI * v) * 0.72 + 0.132 * Math.sin(u * 18 + v)
      row.push(p)
      if (i && k)
        m.face(j % 2 === 0 ? linen : palette, cells[i - 1][k - 1], cells[i - 1][k], p, row[k - 1])
    }
    cells.push(row)
  }
}
function dwelling(m: Model, w: number, v: number, dice: () => number) {
  const stone = shade(v % 2 ? ochre : caliche, 0.75 + 0.34 * dice())
  m.hull(
    stone,
    [-0.54, 0, 0, w, 7, 0.68],
    [4, 0, 0.11, w - 0.63, 6.2, 0.62],
    [4.4, 0, 0.19, w - 0.82, 6.1, 0.57],
  )
  m.box(earth, 0, 0.97, -3.44, 1.85, 2.59, 0.4, 0.22)
  m.box(rubber, 0, 1.09, -3.66, 1.469, 2.23, 0.11)
  for (const s of sides) {
    const x = w * 0.273 * s
    m.box(earth, x, 1.81, -3.42, 1.61, 1.18, 0.21)
    m.box(v % 3 !== 1 ? fire : rubber, x, 1.81, -3.54, 1.32, 0.95, 0.16)
    m.box(earth, x, 1.22, -3.48, 1.88, 0.13, 0.51)
    for (let i = -2; i < 3; i++) m.box(earth, x + 0.26 * i, 1.81, -3.68, 0.077, 1.13, 0.07)
    m.post(earth, s * w * 0.437, 0, -3.34, 0.28, 4, 7, 0.16)
  }
  m.box(stone, 0, 4.18, -0.51, w + 0.6, 0.39, 7, 0.57)
  for (let i = -3; i <= 3; i++) m.rail(iron, [i, 3.8, -3.23], [i, 3.8, -4.25], 0.081, 7)
  m.box(ochre, 0, 4.57, -3.4, w, 0.58, 0.31)
  if (v % 3 === 1)
    fabric(m, [-2.81, 3.72, -3.55], [2.81, 3.72, -3.55], [3.65, 3.32, -6.45], [-2.3, 3.41, -6.5], v)
}

const azure: Paint = [0.078, 0.267, 0.31, 4]
const slip: Paint = [0.389, 0.14, 0.061, 5]
function vessel(m: Model, x: number, y: number, z: number, r: number, c: Paint) {
  let base = y
  for (const [a, b, h] of [
    [0.51, 0.98, 0.83],
    [0.98, 1, 0.69],
    [1, 0.41, 0.42],
    [0.41, 0.4, 0.31],
    [0.45, 0.5, 0.105],
  ]) {
    m.post(c, x, base, z, a * r, h * r, 12, b * r)
    base += r * h
  }
  m.post(brass, x, y + r * 0.9, z, r * 1.03, r * 0.067, 12)
  m.post(inkpot, x, base, z, r * 0.399, r * 0.033, 12)
  for (const s of sides) {
    m.rail(c, [x + s * r * 0.42, y + r * 1.9, z], [x + s * 1.15 * r, y + 1.77 * r, z], 0.097 * r, 6)
    m.rail(c, [x + s * 1.15 * r, y + 1.77 * r, z], [x + s * 0.97 * r, y + r * 1.11, z], 0.09 * r, 6)
  }
}

function gathering(m: Model) {
  // Low benches and inlaid nomadic rugs, lit from either end.
  for (const s of sides) {
    m.box(earth, 1, 0.24, 1.66 * s, 4.81, 0.59, 0.95, 0.17)
    m.box(ochre, 1, 0.56, 1.66 * s, 5.12, 0.19, 1.13, 0.15)
    for (let i = 0; i < 5; i++) {
      m.box(i % 2 ? drape : linen, i - 1, 0.692, s * 1.66, 0.847, 0.14, 0.91, 0.11)
    }
    m.box(earth, 3.16, 0.886, s * 1.6, 0.67, 0.47, 0.77, 0.09)
    lantern(m, 3.16, 1.12, 1.6 * s, fire, 0.94)
  }
  m.box(drape, -1.5, 0.056, 0, 8.49, 0.041, 5.17)
  for (const s of sides) {
    for (let i = 0; i < 3; i++) {
      m.box(i === 1 ? inkpot : linen, -1.5, 0.079, 2.19 * s + s * i * 0.138, 8.47, 0.008, 0.072)
      m.box(i === 1 ? inkpot : linen, -1.65 + s * (3.77 - 0.121 * i), 0.081, 0, 0.069, 0.01, 4.39)
    }
    for (let k = -6; k <= 5; k++)
      m.place([k * 0.583 - 1.34, 0.084, 1.01 * s], [0, 0.785, 0], () => {
        m.box(inkpot, 0, 0, 0, 0.367, 0.009, 0.367)
        m.box(k % 2 ? linen : ochre, 0, 0.006, 0, 0.247, 0.008, 0.247)
      })
  }
  m.post(earth, 0.012, 0.073, 0, 0.58, 0.38, 10, 0.36)
  m.post(brass, 0.012, 0.45, 0, 0.78, 0.071, 20, 0.85)
  vessel(m, 0.061, 0.52, 0.31, 0.21, slip)
  for (let i = 0; i < 3; i++) m.post(ochre, i * 0.328 - 0.29, 0.52, -0.229, 0.094, 0.125, 9, 0.128)
}
function still(m: Model) {
  // Wind catchers feed two suspended copper condensation towers. A rack of
  // glazed water jars is kept in the shade at the dispensing end.
  for (const s of sides) {
    const z = s * 1.53
    m.post(iron, 0.912, 0.15, z, 1.56, 1.23, 18, 1.34)
    m.post(brass, 0.912, 1.18, z, 1.334, 1.61, 18, 1.09)
    m.post(steel, 0.912, 2.79, z, 1.09, 6.4, 18, 1.17)
    m.post(iron, 0.912, 9.18, z, 1.29, 2.63, 18, 0.49)
    m.post(brass, 0.912, 11.8, z, 0.482, 21, 10, 0.445)
    for (let k = 0; k < 12; k++) {
      const d = (tau * k) / 12
      m.post(
        k % 4 ? iron : brass,
        0.912 + 1.16 * Math.sin(d),
        2.814,
        z + 1.16 * Math.cos(d),
        0.12,
        6.55,
        8,
      )
    }
    for (let k = 0; k < 11; k++) {
      m.post(
        k === 0 || k === 9 ? cold : brass,
        0.912,
        2.71 + k * 0.69,
        z,
        1.329,
        k % 2 ? 0.077 : 0.112,
        18,
      )
    }
    m.rail(iron, [-0.43, 2, z], [-1.68, 2, z], 0.161)
    m.rail(brass, [-1.68, 2, z], [-1.68, 1.61, z], 0.16, 9, 0.09)
    m.post(iron, -1.68, 0, z, 0.503, 0.53, 12, 0.457)
    m.post(brass, -1.68, 0.52, z, 0.43, 0.32, 12, 0.533)
    m.post(water, -1.68, 0.842, z, 0.5, 0.025, 12)
    m.rail(brass, [0.896, 11.32, z], [0.896, 11.32, 3.36 * s], 0.1)
    m.post(iron, 0.896, 1.25, 3.36 * s, 0.131, 10.05)
    for (let k = 0; k < 4; k++)
      vessel(m, 2.7, 0.015, (k * 0.696 + 0.38) * s, k % 2 ? 0.298 : 0.312, k === 2 ? slip : caliche)
  }
}

// The numbered sections are shared by contact volumes and the gallery.
// The rock lid belongs to the mountain.
export const dais = 90
const gatePier = (s: number) => (s < 0 ? 68 : 69)
const wing = (s: number) => (s < 0 ? 10 : 35)
const relicBay = (s: number, x: number, z: number) =>
  wing(s) + 10 + (x === 8 ? 0 : 3) + Math.round((z + 20) / 21)
// Half-buried spurs overlap the lintel in silhouette. Keep the low
// central cleft open through both the stone and its collapse volumes.
function outcrop(b: Burrow, side: number) {
  const rng = rand(b.z + (side < 0 ? 291 : 611))
  const toe = side === b.turn ? -155 : -148
  return [
    { x: side * 9.4, z: -135, w: 12.7, d: 17, h: 35 + rng() * 4 },
    { x: side * 6.2, z: -142, w: 8.3, d: 9.4, h: 30 + rng() * 3 },
    { x: side * 4.5, z: toe, w: 5.7, d: 9.8, h: 23.6 + rng() * 4 },
    { x: side * 9, z: toe - 3, w: 6.7, d: 6.2, h: 22.5 + rng() * 2 },
  ]
}
export function precinct(b: Burrow) {
  const { solid, boxes, section } = foundation(b.level)
  for (const s of sides) {
    section(null, wing(s))
    solid(38 * s, 3, 12, 61, 27)
    for (const box of provisions(b.z, s)) boxes.push(box.at(b.level))
    if (!b.vault)
      for (const z of [-2, 15]) {
        section(null, wing(s) + (z === -2 ? 1 : 2))
        if (b.turn === 1) solid(14.78 * s, z, 5.29, 4.32, 1.11)
        else solid(14 * s, z, 5.34, 6.22, 11.67)
      }
    section(null, wing(s) + 3)
    solid(29 * s, 37, 30, 12, 25)
    section(null, wing(s))
    solid(22 * s, -31, 20, 9, 19)
    for (const z of [-21, 0, 21]) {
      section(null, wing(s) + 5 + z / 21)
      solid(s * 21, z, 5.5, 6, 34)
    }
    section(null, gatePier(s))
    for (const { x, z, w, d, h } of outcrop(b, s)) solid(x, z, w, d, h, 14, slopeFloor(b, z) - b.level)
    if (b.vault) {
      for (const x of [8, 18])
        for (const z of [-20, 1, 21]) {
          section(null, relicBay(s, x, z))
          solid(x * s, z, 8.4, 8.4, 33)
        }
    }
  }
  section(null, 70)
  solid(0, -136, 19, 11, 33.2, 25.7, slopeFloor(b, -136) - b.level).bearings = sides.map(gatePier)
  for (let j = 0; j < 8; j++) {
    const z = -134 + j * 12
    const y = slopeFloor(b, z) - b.level
    section(null, 71 + j)
    for (const s of sides) solid(s * 5.2, z, 2.3, 1.85, y + 8, y - 0.8, y)
    solid(0, z, 9, 1.4, y + 8.4, y + 7, y)
  }
  if (!b.vault) {
    section(null, fountain.section)
    solid(fountain.x, fountain.z, 1.51, 1.65, 1.12)
  }
  section(null, dais)
  if (b.vault) solid(0, 11, 4.61, 1.48, 1.24)
  else {
    solid(0, 27, 3.55, 3.55, 1.28)
    solid(0, 24.48, 0.7, 0.62, 1.88)
  }
  return boxes
}
export function gallery(b: Burrow) {
  const m = new Model(),
    dice = rand(b.z)
  const metal = b.vault
  const workshop = b.turn === -1 && !metal
  const glow = metal || workshop ? cold : fire
  const banner = workshop ? azure : drape
  // The throat widens into a carved hall. Crossing braces and hanging
  // banners silhouette against the cool light from the water.
  for (const s of sides) {
    m.section(wing(s) + 3)
    for (let i = 0; i < 8; i++) {
      const x = s * (i * 2.83 + 1.09)
      m.hull(i % 2 ? earth : ochre, [-1, x, 41, 3, 9, 1], [16 + dice() * 10, x, 43, 3, 9, 0.73])
    }
    for (let j = 0; j < 4; j++) {
      const x = s * (5.55 + 2.95 * j),
        h = 15.94 + j * 2.28
      m.box(earth, x, h / 2, 38.36, 1.6, h + 1, 1.91, 0.37)
      m.post(metal ? cold : fire, x, h * 0.6, 37.4, 0.16, h * 0.32, 8)
      m.hull(metal ? iron : earth, [0.05, x, 36.9, 1.91, 5.41, 0.36], [8, x, 37.7, 1.6, 2.67, 0.37])
    }
    if (!metal) {
      m.place([s * 6, 15.52, 31.34], [0, 0, 0], () => {
        for (let i = 0; i < 24; i++) {
          const x = (i - 12) * 0.226
          const h = 8.8 - 0.83 * Math.abs(x) + 0.3 * Math.sin(i)
          m.box(
            i === 1 || i === 22 ? linen : banner,
            x,
            -h / 2,
            0.15 * Math.sin(i * 0.65),
            0.244,
            h,
            0.094,
          )
        }
      })
      for (let n = 0; n < 5; n++) {
        const x = s * (3.9 + 1.65 * n)
        const z = 31 + Math.cos(n) * 1.5
        lantern(m, x, 0.21, z, fire, 0.74 + dice())
        m.post(earth, x, -0.1, z, 0.46, 0.34)
      }
    }
  }
  for (let j = 0; j < 8; j++) {
    m.section(71 + j)
    const z = -134 + j * 12
    const y = slopeFloor(b, z) - b.level
    for (const s of sides) {
      const x = s * 5.2
      m.hull(
        metal ? iron : earth,
        [y - 1, x, z, 2.7, 1.85, 0.36],
        [y + 5, x, z, 1.77, 1.73, 0.32],
        [y + 9, x * 0.64, z, 2.81, 2.11, 0.45],
      )
      m.box(steel, x * 0.77, y + 3.85, z, 0.38, 1.89, 1.31, 0.1)
      if (j > 1) {
        m.box(glow, x * 0.74, y + 3.81, z, 0.16, 1.37, 0.31)
        lantern(m, s * 3.6, y + 0.21, z - 1.12, glow)
      }
    }
    m.box(metal ? iron : earth, 0, y + 7.9, z, 9, 1.3, 2.1, 0.3)
    m.box(metal ? brass : ochre, 0, y + 7.22, z, 7.3, 0.16, 2.24)
  }
  m.section(70)
  m.hull(
    basalt,
    [25.7, -0.9, -136, 16, 10, 1.6],
    [27, 0, -136, 19, 12, 1.8],
    [33.2, 1.2, -133, 17, 10, 2.2],
  )
  // Break the straight edge above the door into sloping bedding planes.
  const rockRoll = rand(b.x + 1247)
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.3,
      y = 25.4 + rockRoll() * 1.6
    m.hull(
      shade(basalt, 0.87 + 0.22 * rockRoll()),
      [y, x, -140, 3.2, 3.6, 0.7],
      [y + 3.3, x + 0.4, -140.3, 4.3, 4, 1],
      [31 + 3 * rockRoll(), x + 1.5, -139.3, 3, 3.7, 0.8],
    )
  }
  for (const s of sides) {
    m.section(gatePier(s))
    for (const { x, z, w, d, h } of outcrop(b, s)) {
      const lean = s * (0.5 + 0.1 * w)
      m.hull(
        shade(basalt, 0.8 + 0.27 * rockRoll()),
        [14, x, z, w, d, w * 0.19],
        [21, x, z, w, d, w * 0.14],
        [h - 1.1, x + lean * 0.6, z + 0.5, w * 0.88, d * 0.78, w * 0.21],
        [h, x + lean, z + 0.82, w * 0.49, d * 0.48, w * 0.12],
      )
      for (let i = 0; i < 4; i++) {
        const y = 21.15 + ((h - 21.2) * (i + rockRoll() * 0.61)) / 4
        const f = (y - 21) / (h - 21)
        m.hull(
          shade(basalt, 0.78 + 0.26 * rockRoll()),
          [y, x + lean * f, z, w * (1.04 - 0.26 * f), d * (1.02 - 0.3 * f), w * 0.2],
          [
            y + 0.14 + rockRoll() * 0.21,
            x + lean * f + 0.16 * s,
            z + 0.13,
            w * (0.99 - 0.35 * f),
            d * (0.98 - 0.28 * f),
            w * 0.17,
          ],
        )
      }
    }
    if (s === b.turn) {
      // A palm-sized trail mark is visible once you're inside the cleft.
      m.box(ochre, 2.035 * s, 22.2, -142, 0.16, 0.41, 0.12)
      m.box(caliche, 2.01 * s, 22.29, -142, 0.25, 0.056, 0.32)
    }
    for (let j = -1; j <= 1; j++) {
      m.section(wing(s) + 5 + j)
      const z = j * 21,
        x = s * 21
      m.post(earth, x, -2, z, 3.44, 5, 11, 2.63)
      m.post(metal ? iron : ochre, x, 3, z, 2.63, 27, 11, 1.84)
      m.post(earth, x, 30, z, 1.88, 12, 11, 6.66)
      for (const k of [2, 3.6, 10, 18, 29, 31])
        m.post(metal ? steel : earth, x, k, z, 3 - k * 0.026, 0.42, 11)
      for (const dx of [-1, 1]) lantern(m, x - 3 * s, 0.17, z + dx * 1.7, glow, 1.51)
      m.rail(iron, [s * 21, 19, z], [s * 14, 18, z], 0.141)
      m.rail(iron, [s * 14, 18, z], [s * 14, 12, z], 0.038)
      lantern(m, s * 14, 10.26, z, glow, 2)
    }
    if (!metal) {
      for (const z of [-2, 15])
        m.place([13.73 * s, 0, z], [0, s === 1 ? 0 : Math.PI, 0], () => {
          m.section(wing(s) + (z === -2 ? 1 : 2))
          if (workshop) still(m)
          else gathering(m)
        })
      m.section(wing(s))
      for (let tier = 0; tier < 4; tier++)
        for (let k = 0; k < 6; k++) {
          const x = s * (35.5 + tier * 1.35 + dice() * 1.41)
          m.place([x, tier * 4.98, k * 9.84 - 21], [0, s * 1.57, 0], () =>
            dwelling(m, 9.67, k + tier, dice),
          )
        }
      m.section(wing(s) + 3)
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 3; k++) {
          m.place([s * (16 + k * 9), i * 4.89, 36 + i], [0, -s * 0.147, 0], () =>
            dwelling(m, 9, i + k, dice),
          )
        }
      for (let k = 0; k < 3; k++) {
        m.section(wing(s) + 4 + k)
        const x = s * (8.27 + dice() * 1.61),
          z = -16 + 15 * k
        fabric(
          m,
          [s * 21, 15, z - 4],
          [x, 13, z - 6],
          [x - 1, 14, z + 10],
          [s * 21, 16, z + 6],
          workshop ? 1 : k,
          banner,
        )
        m.post(iron, x, 0, z - 6, 0.098, 13)
        m.post(iron, x - 1, 0, z + 10, 0.098, 14)
      }
      for (let k = 0; k < 9; k++) {
        const x = s * (22.7 + dice() * 4.6),
          z = dice() * 51 - 19
        m.post(earth, x, 0, z, 0.31, 0.85, 12, 0.55)
        m.post(caliche, x, 0.85, z, 0.56, 0.25, 12, 0.27)
        m.post(inkpot, x, 1.1, z, 0.23, 0.011, 12)
      }
    } else {
      for (const x of [8, 18])
        for (const z of [-20, 1, 21]) {
          m.section(relicBay(s, x, z))
          m.place([s * x, 0, z], [0, 0, 0], () => relic(m))
        }
    }
    for (const box of provisions(b.z, s)) box.draw(m)
  }
  if (!metal) {
    m.section(wing(-1) + 3)
    // Masks the seam between the vaulted roof and the far wall.
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 12
      m.rail(
        earth,
        [27 * Math.cos(a), 21 + 13 * Math.sin(a), 35],
        [27 * Math.cos(a + 0.263), 21 + 13 * Math.sin(a + 0.263), 35],
        1.74,
        7,
      )
    }
    m.post(earth, 0, -0.33, 27, 4.62, 0.523, 36, 4.5)
    for (let j = 0; j < 10; j++) {
      const z = -21 + 4.4 * j
      for (const s of sides) {
        const x = 5.84 * s
        lantern(m, x, 0.11, z, glow, 0.51)
        m.post(earth, x, -0.12, z, 0.348, 0.272)
      }
    }
  }
  for (const z of [-28, 0, 29]) {
    // The hanging lights stay with their supports when cargo breaks.
    m.section(wing(z))
    m.rail(iron, [-42, 25, z], [42, 25, z], 0.076)
    for (let j = -3; j <= 3; j++) {
      const x = j * 8,
        top = 15 + dice() * 7
      m.post(steel, x, top, z, 0.038, 25 - top)
      lantern(m, x, top - 1.56, z, glow, 1.65)
    }
  }
  if (!metal) {
    m.section(fountain.section)
    m.place([fountain.x, 0, fountain.z], [0, 0, 0], () => {
      m.post(earth, 0, -0.23, 0, 0.86, 0.57, 12, 0.65)
      m.post(brass, 0, 0.34, 0, 0.68, 0.46, 16, 0.81)
      m.post(inkpot, 0, 0.8, 0, 0.77, 0.047, 24)
      m.post(water, 0, 0.847, 0, 0.703, 0.018, 24)
      m.rail(brass, [-0.64, 0.1, 0], [-0.64, 1.58, 0], 0.14)
      m.rail(brass, [-0.64, 1.58, 0], [-0.05, 1.58, 0], 0.116)
      m.rail(cold, [-0.05, 1.57, 0], [-0.05, 0.86, 0], 0.024)
      m.post(iron, -0.64, 1.59, 0, 0.06, 1.62)
      lantern(m, -0.64, 2.69, 0, cold, 1.16)
      for (const s of sides) vessel(m, -0.99, 0, s * 0.59, 0.29, slip)
    })
  }
  m.section(dais)
  if (metal) {
    m.box(iron, 0, 0.54, 11, 4.6, 1.14, 1.46, 0.23)
    m.box(steel, 0, 1.17, 11, 4.81, 0.31, 1.32, 0.11)
    for (let j = -1; j <= 1; j++) {
      m.box(rubber, j * 1.38, 1.35, 11, 1.27, 0.08, 0.89, 0.05)
      m.box(j === 0 ? fire : cold, j * 1.38, 1.397, 11, 1.08, 0.019, 0.61, 0.066)
      for (let k = 0; k < 7; k++)
        m.box(iron, j * 1.38 - 0.43 + 0.133 * k, 1.39, 10.48, 0.084, 0.072, 0.106)
    }
  } else {
    m.post(earth, 0, -0.41, 27, 2.71, 0.73, 36, 2.34)
    m.post(ochre, 0, 0.32, 27, 2.12, 0.38, 36, 1.63)
    m.post(brass, 0, 0.7, 27, 1.39, 0.229, 36, 1.82)
    m.post(water, 0, 0.928, 27, 1.69, 0.029, 48)
    for (let j = 0; j < 18; j++) {
      const a = (tau * j) / 18
      if (Math.sin(a) < -0.96) continue
      lantern(m, 2.44 * Math.cos(a), 0.33, 27 + 2.44 * Math.sin(a), fire, 0.438)
    }
    for (const s of sides) {
      m.post(ochre, s * 6, -1, 32, 1.26, 23, 12, 0.47)
      m.post(cold, s * 6, 16, 32, 0.739, 2, 12)
      m.rail(iron, [s * 6, 17, 32], [0, 20, 32], 0.1)
    }
  }
  return m
}
const inkpot: Paint = [0.056, 0.044, 0.038, 5]
// Sealed fictional stockpile. There are no assembly or targeting controls
// beyond choosing one of the three places on the campaign map.
function relic(m: Model) {
  m.post(iron, 0, -2, 0, 4.5, 3.4, 18)
  m.post(steel, 0, 1.4, 0, 3.36, 17, 20)
  m.post(iron, 0, 18.4, 0, 3.36, 4.2, 20, 2)
  m.post(steel, 0, 22.6, 0, 2, 2, 20, 1.25)
  m.post(brass, 0, 24.6, 0, 1.25, 0.6, 20)
  m.post(lamp, 0, 23, 0, 1.88, 0.137, 20)
  for (let k = 0; k < 8; k++) {
    const a = (tau * k) / 8
    m.post(iron, 3.53 * Math.sin(a), 1, 3.53 * Math.cos(a), 0.32, 18.7, 6)
  }
  for (const y of [2, 7, 15, 18]) m.post(iron, 0, y, 0, 3.86, 0.52, 18)
  m.post(cold, 0, 14.4, 0, 3.42, 0.169, 18)
}
