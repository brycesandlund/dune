import { court } from './court.ts'
import { cityLevel } from '../landmarks.ts'
import { rand } from '../geography.ts'
import { foundation } from './space.ts'
import { Model, steel, iron, rubber, shade, glass, brass, sides, type Paint } from './model.ts'

const ochre: Paint = [0.64, 0.483, 0.345, 5]
const marl: Paint = [0.776, 0.645, 0.465, 5]
const umber: Paint = [0.396, 0.298, 0.209, 5]
const ash: Paint = [0.296, 0.244, 0.209, 5]
const wood: Paint = [0.16, 0.103, 0.068, 4]
const banner: Paint = [0.057, 0.092, 0.087, 11]
const glow: Paint = [1.31, 0.599, 0.118, 3]
const beacon: Paint = [1.22, 0.158, 0.037, 3]
const dark: Paint = [0.076, 0.062, 0.053, 5]

type Design = ReturnType<typeof foundation>
function rampart(m: Model, { solid, section }: Design) {
  const gate = (angle: number, x: number, z: number, length: number) => {
    const flank = length / 2 - 29
    const bearings: number[] = []
    const cross = !!angle
    const wall = (u: number, w: number, d: number, h: number) =>
      solid(x + (cross ? 0 : u), z + (cross ? -u : 0), cross ? d : w, cross ? w : d, h)
    m.place([x, 0, z], [0, angle, 0], () => {
      for (const s of sides) {
        const a = s * (flank / 2 + 29)
        const n = Math.floor(flank / 35)
        const span = flank / n
        for (let j = 0; j < n; j++) {
          section(m)
          const u = a + flank * ((j + 0.5) / n - 0.5)
          m.hull(umber, [-3, u, 0, span, 36, 1], [51, u, 0, span, 19, 1])
          m.box(ochre, u, 51, 0, span, 3.1, 19.21)
          m.box(ash, u, 53, 0, span, 2.21, 19.78)
          m.box(umber, u, 54.4, 0, span, 0.88, 19.67)
          wall(u, span, 38, 54)
          wall(u, 13, 54, 57)
          m.hull(ochre, [-2, u, 0, 15, 57, 2], [46, u, 0, 10, 26, 1], [57, u, 0, 9, 26, 1])
          m.box(ash, u, 49, 0, 9.74, 3.8, 28.71, 1)
          m.box(iron, u, 49, 13, 8.47, 1.2, 4)
          m.box(iron, u, 49, -13, 8.47, 1.2, 4)
        }
        bearings.push(section(m))
        wall(42 * s, 39, 79, 84)
        m.hull(marl, [-2, s * 42, 0, 36, 80, 3], [47, s * 42, 0, 30, 44, 2], [83, s * 42, 0, 26, 39, 1])
        m.box(ash, s * 42, 71, 0, 27.73, 3.26, 44.8)
        m.box(umber, s * 42, 84, 0, 26, 2, 38)
        m.post(iron, s * 44, 84, 8, 0.461, 18, 6)
        m.post(beacon, s * 44, 101, 8, 0.52, 1)
        for (const side of sides) {
          m.box(ash, s * 35, 42, side * 25, 6, 32, 2.86)
          m.box(glow, s * 35, 42, side * 26.51, 1.1, 25, 0.32)
          m.box(iron, s * 41, 72, side * 22, 21, 1, 1.8)
        }
      }
      section(m)
      m.hull(ochre, [33, 0, 0, 78, 48, 2], [57, 0, 0, 71, 39, 1])
      m.box(ash, 0, 48, 0, 62, 7, 43.9)
      for (let k = -5; k <= 5; k++) m.box(marl, k * 4.1, 48, 0, 1.74, 13, 45.9)
      m.box(iron, 0, 33.8, 0, 50, 2, 39)
      for (let k = -4; k <= 4; k++) m.box(glow, k * 5, 32.7, 0, 0.236, 0.33, 21)
    })
    solid(x, z, 52, 52, 57, 32).bearings = bearings
  }
  for (const s of sides) {
    gate(0, 0, 315 * s, 1030)
    gate(Math.PI / 2, 502 * s, 0, 653)
  }
}
function mast(m: Model, x: number, z: number, h: number, w: number, stone: Paint) {
  m.hull(
    stone,
    [-3, x, z, w * 1.56, w * 1.41, w * 0.29],
    [h * 0.22, x, z, w * 1.21, w * 1.11, w * 0.25],
    [h * 0.91, x, z, w, w * 0.78, w * 0.15],
  )
  m.box(ash, x, h * 0.84, z, w * 1.01, h * 0.1, w * 0.797, w * 0.151)
  m.box(stone, x, h * 0.938, z, w * 1.07, h * 0.078, w * 0.871, w * 0.175)
  m.hull(umber, [h * 0.966, x, z, w * 0.84, w * 0.72, 1], [h, x - w * 0.23, z, w * 0.29, w * 0.48, 1])
  for (const s of sides) {
    m.box(ash, x + w * 0.51 * s, h * 0.66, z, w * 0.063, h * 0.51, w * 0.226)
    m.box(dark, x + w * 0.55 * s, h * 0.69, z, w * 0.055, h * 0.41, w * 0.087)
    m.box(iron, x, h * 0.875, z + s * w * 0.39, w * 0.624, 2, w * 0.054)
    m.box(glow, x, h * 0.875, z + s * w * 0.42, w * 0.521, 0.36, 0.16)
  }
  m.post(steel, x - w * 0.22, h, z, 0.18, 13)
  m.post(beacon, x - w * 0.22, h + 12.9, z, 0.39, 0.78, 9)
}

function keep(m: Model, { solid, section }: Design) {
  // The central keep is 316 m across. A deep vehicle court opens to the
  // east, on axis with a gate that can admit a full crawler.
  m.hull(ochre, [-4, -207, 0, 298, 327, 31], [78, -228, 0, 214, 286, 29], [134, -243, 0, 158, 224, 22])
  solid(-207, 0, 296, 326, 133)
  m.hull(umber, [124, -246, 0, 174, 241, 9], [142, -252, 0, 143, 214, 8])
  m.hull(marl, [141, -252, 0, 153, 234, 6], [171, -261, 0, 121, 178, 3])
  // A band of shadow below the crown and flared stone ribs bring
  // the stepped profile down to the scale of the smaller terraces.
  m.hull(marl, [177, -263, 0, 138, 179, 4], [201, -264, 0, 110, 153, 4])
  m.box(ash, -264, 203, 0, 112, 6, 154)
  m.hull(ochre, [205, -264, 0, 119, 161, 4], [211, -264, 0, 129, 171, 4])
  solid(-264, 0, 134, 176, 212, 176)
  for (const side of sides) {
    for (let k = 0; k < 9; k++) {
      const z = side * (7 + k * 8.24)
      m.hull(marl, [179, -193, z, 7.3, 3.1], [202, -207, z, 4.84, 2.52])
      m.box(ochre, -208, 203, z, 7, 5.73, 2.53)
    }
    for (let k = 0; k < 4; k++) {
      const top = 32 + 16.1 * k,
        x = -112 - 14.6 * k,
        z = side * (191 + k * 1.25)
      m.hull(shade(ochre, 1.07), [-3, x, z, 135, 56, 3], [top, x - 34, z, 72, 39, 2])
      m.box(ash, x - 34, top, z, 75, 2, 41)
      m.box(marl, x - 34, top + 2, z, 79, 2, 43)
      solid(x, z, 135, 56, top + 3)
    }
  }
  m.box(dark, -262, 173, 0, 126, 6, 182, 4)
  m.box(ochre, -264, 179, 0, 132, 9, 189, 6)
  for (let i = -5; i <= 5; i++) {
    m.box(ochre, -198, 173, i * 13, 6, 6, 6)
    m.box(glow, -195, 173, i * 13 + 5, 1, 1, 6)
  }
  m.box(marl, -161, 116, 0, 59, 24, 132, 5)
  m.box(ash, -133, 117, 0, 14, 8, 124)
  m.box(iron, -125, 117, 0, 3, 4, 121)
  for (let j = -16; j <= 16; j++) m.box(marl, -122, 118, j * 3.54, 6, 11, 0.95)
  for (const s of sides) {
    section(m, s === 1 ? 1 : 2)
    const z = s * 123
    m.hull(marl, [-3, -121, z, 178, 79, 12], [77, -157, z, 110, 68, 8], [99, -191, z, 88, 57, 5])
    solid(-120, z, 175, 78, 82)
    section(m, 0)
    solid(-249, s * 138, 42, 42, 217)
    solid(-302, s * 165, 33, 33, 263)
    mast(m, -249, s * 138, 217, 35, ochre)
    mast(m, -302, s * 165, 263, 28, umber)
    for (let j = 0; j < 6; j++) {
      const off = s * (136 + 6 * j)
      m.hull(umber, [-2, -146, off, 133, 4], [56, -148, off, 56, 4])
    }
    for (let j = 0; j < 6; j++) {
      section(m, j + 3 + (s === 1 ? 6 : 0))
      const x = j * 49 + 69
      m.hull(
        ochre,
        [-3, x, s * 43, 12, 11, 1],
        [34, x - 2, s * 43, 7, 8, 1],
        [44, x - 4, s * 43, 5, 5, 1],
      )
      solid(x, s * 43, 12, 11, 43)
      m.box(ash, x - 1, 31, s * 43, 8, 2, 9)
      m.box(banner, x + 3.97, 22, s * 43, 0.19, 15, 3.84)
      m.box(brass, x + 4.13, 21, s * 43, 0.11, 11, 0.13)
      m.post(steel, x, 43, s * 43, 0.26, 9)
      m.post(glow, x, 51, s * 43, 0.3, 0.86)
    }
    section(m, 0)
    for (let k = 0; k < 5; k++) {
      const side = s * (33 + k * 10)
      m.hull(marl, [-2, -69, side, 33, 6], [53, -92, side, 34, 6], [87, -122, side, 37, 5])
      m.hull(banner, [18, -61, side, 2, 4.4], [66, -95, side, 2, 4.4])
    }
  }
  m.box(ash, -58, 31, 0, 20, 64, 54)
  m.box(dark, -46, 25, 0, 11, 53, 42)
  m.box(wood, -39, 15, 0, 4, 30, 24)
  m.box(iron, -38, 30, 0, 8, 2, 27)
  m.box(marl, -36, 51, 0, 28, 8, 61, 2)
  for (let j = -4; j <= 4; j++) m.box(brass, -36.77, 14, j * 2.69, 1, 28, 0.21)
  solid(-47, 0, 22, 56, 64)
  for (const s of sides) {
    m.box(glow, -40.4, 23, s * 19, 0.4, 31, 0.61)
    m.box(ash, -28, 29, s * 26, 18, 52, 7)
    m.box(banner, -18.815, 33, s * 26, 0.39, 32, 6)
    m.box(brass, -18.56, 31, s * 26, 0.24, 23, 0.19)
    solid(-28, s * 26, 18, 7, 52)
  }
  for (const s of sides) m.rail(brass, [-39.91, 42, 0], [-39.91, 33, s * 7], 0.89, 6)
}

// The spice exchange grew along the conduit. Successive owners infilled
// courtyards and built up from the rock plinth, keeping an alley open on
// the other side. The same site seed drives collision and the silhouette.
function medina(
  m: Model,
  c: Paint,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  style: number,
  dice: () => number,
) {
  const s = dice() < 0.5 ? 1 : -1
  const dx = w * (dice() - 0.5) * 0.29,
    dz = d * (dice() - 0.5) * 0.27
  const tier = 0.41 + dice() * 0.27
  const taper = style === 1 ? 0.66 : 0.83
  m.hull(c, [-2.9, x, z, w, d, 2], [h * tier, x + dx * 0.41, z + dz * 0.46, w * taper, d * 0.9, 1.17])
  m.box(
    shade(umber, 0.9),
    x + dx * 0.41,
    h * tier - 0.72,
    z + dz * 0.46,
    w * (taper + 0.04),
    0.76,
    d * 0.918,
  )
  m.box(c, x + dx * 0.41, h * tier, z + dz * 0.46, w * (taper + 0.061), 0.77, d * 0.95)
  const l = (style === 1 ? 0.48 : 0.63) * w
  if (style === 0) {
    m.hull(
      shade(c, 1.16),
      [h * tier - 0.7, x + dx, z + dz, l, d * 0.67, 1.32],
      [h, x + dx * 1.48, z + dz * 0.55, l * 0.683, d * 0.44, 1.13],
    )
    m.box(ash, x + dx * 1.48, h - 0.71, z + dz * 0.55, l * 0.729, 1.16, d * 0.48)
    m.box(c, x + dx * 1.48, h + 0.1, z + dz * 0.55, l * 0.763, 0.748, d * 0.492)
    for (let i = 0; i < 6; i++)
      m.hull(
        c,
        [h * tier, x - l * 0.52 + dx, z + dz + (i - 2.5) * d * 0.089, 2, 1.3],
        [h, x - l * 0.36 + dx * 1.48, z + dz * 0.55 + (i - 2.5) * d * 0.078, 1, 1.15],
      )
  } else if (style === 1) {
    m.box(c, x + dx, h * (1 + tier) * 0.5, z + dz, l, h * (1 - tier), d * 0.58, 1.1)
    m.oval(shade(c, 1.17), x + dx, h - 0.96, z + dz, l * 0.51, l * 0.41, d * 0.254, 12)
    m.post(steel, x + dx, h, z + dz, 0.086, l * 0.55, 6, 0.04)
    m.box(shade(wood, 0.8), x + dx, h - 0.85, z + dz, l * 1.055, 0.64, d * 0.618)
  } else {
    for (const k of sides) {
      const rise = h * (1 - tier) * (k === s ? 1 : 0.54)
      const u = x + k * w * 0.216
      m.hull(
        shade(c, k === s ? 0.94 : 1.16),
        [h * tier - 0.48, u, z + dz * 0.46, w * 0.365, d * 0.84],
        [h * tier + rise, u + dx * 0.68, z + dz * 0.72, w * 0.303, d * 0.62],
      )
      const top = h * tier + rise
      m.box(ash, u + dx * 0.68, top - 0.64, z + dz * 0.72, w * 0.315, 1.02, d * 0.641)
      m.box(c, u + dx * 0.68, top + 0.27, z + dz * 0.72, w * 0.341, 0.785, d * 0.683)
      m.box(umber, u + dx * 0.68, top + 0.65, z + dz * 0.72, w * 0.221, 0.1, d * 0.51)
    }
    m.box(brass, x + dx * 0.39, h * tier + 2, z + dz, 4, 0.68, d * 0.25)
  }
  for (const sign of sides) {
    const f = z + sign * d * 0.499
    const left = x + sign * dx * 0.514
    m.hull(ash, [0.02, left, f, 6.4, 1.78], [4.82, left, f - sign * 1.2, 5.6, 2.3])
    m.box(wood, left, 1.995, f + 0.83 * sign, 3.59, 4.02, 0.31)
    m.box(glow, left, 4.11, f + 0.87 * sign, 2.54, 0.143, 0.41)
    for (let j = 0; j < 3; j++) {
      const a = x + (j - 1) * w * 0.31
      m.hull(
        c,
        [-2, a, f, 1.67, 2.11],
        [h * tier, a + dx * 0.41, f - sign * d * 0.051 + dz * 0.46, 1.21, 1.8],
      )
    }
  }
}
// A distant observer only needs the roof positions. Follow the same
// seeded subdivision and section numbering without building the facades.
export function quarterRoofs(q: number) {
  const floor = foundation(cityLevel)
  quarter(null, floor, q)
  return floor.boxes
}
function quarter(m: Model | null, { solid, section }: Design, q: number) {
  const random = rand(q * 763 + 857)
  const row = q % 2 ? 1 : -1
  const dir = q >= 2 ? 1 : -1
  // Each block grew out towards the rampart at a different rate. Keep
  // adjacent parcels on the same side of every shared property line.
  const lines = rand(8415 + q * 43)
  const borders = Array.from({ length: 10 }, (_, i) =>
    i === 0 ? 25 : i === 9 ? 456 : 27 + 47 * i + (lines() - 0.5) * 23,
  )
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 5; j++) {
      const anchor = dir * (55 + i * 48),
        lane = row * (70 + 43.5 * j)
      const dice = rand(4161 + q * 521 + i * 571 + j * 921)
      const cut = (k: number) =>
        k === 0 ? 54 : k === 5 ? 278 : 54 + 45 * k + (rand(85 + q * 951 + i * 31 + k)() - 0.5) * 19
      const a = borders[i],
        b = borders[i + 1]
      const low = cut(j),
        high = cut(j + 1)
      const x = dir * ((a + b) * 0.5 + 1.4 * (dice() - 0.5)),
        z = row * ((low + high) * 0.5 + 1.1 * (dice() - 0.5))
      if (anchor < 0 && anchor > -380 && Math.abs(lane) < 207) continue
      if (anchor > 0 && anchor < 127 && Math.abs(lane) < 145) continue
      if (random() < 0.086) continue
      section(m)
      const w = b - a - 3.15 - random() ** 2 * 5.7,
        d = high - low - 3.45 - random() ** 2 * 4.3
      const h = (13 + random() ** 2 * 49) * (0.69 + j * 0.095) * (q % 2 ? 0.92 : 1.12)
      const c = shade(random() < 0.45 ? marl : ochre, 0.64 + 0.38 * random())
      if (random() < 0.077) {
        const high = 76 + random() * 68
        const span = Math.min(25, w * 0.67, d * 0.67)
        if (m) mast(m, x, z, high, span, c)
        solid(x, z, span * 1.5, span * 1.48, high)
        continue
      }
      if (!m) {
        solid(x, z, w, d, h)
        // A standard lot consumes one chimney roll and six window rolls.
        for (let l = 0; l < 7; l++) random()
        continue
      }
      if (dice() < 0.83) {
        if (w > 32 && d > 32 && dice() < 0.38) {
          // Open courtyard of a spice merchant. The low front arcade
          // leads to a raised residence and a wing on the shady side.
          const face = dir
          const tw = w * 0.34,
            td = d * 0.24
          const u = x + face * (tw - w) * 0.5
          const r = x + face * tw * 0.5
          const e = z + row * (d - td) * 0.5
          medina(m, c, u, z, tw, d, h * 1.16, 0, dice)
          solid(u, z, tw, d, h * 1.16)
          m.hull(c, [-3, r, e, w - tw, td, 1], [h * 0.73, r, e, (w - tw) * 0.8, td * 0.78, 1])
          solid(r, e, w - tw, td, h * 0.73)
          m.box(ash, r, h * 0.73, e, (w - tw) * 0.83, 0.63, td * 0.84)
          m.box(c, r, h * 0.73 + 0.72, e, (w - tw) * 0.85, 0.92, td * 0.87)
          for (let n = 0; n < 5; n++) {
            const xx = r + (n - 2) * (w - tw) * 0.2,
              zz = z - row * (d * 0.5 - 2)
            m.hull(shade(c, 0.86), [-1, xx, zz, 1.82, 2.6], [6, xx, zz, 1.43, 1.83])
            solid(xx, zz, 1.82, 2.6, 6)
          }
          m.box(shade(c, 1.16), r, 6, z - row * (d * 0.5 - 2), (w - tw) * 1.01, 1.68, 4.16)
          solid(r, z - row * (d * 0.5 - 2), w - tw, 4.16, 6.9, 5.1)
          const cloth = shade(dice() < 0.5 ? wood : ochre, 0.71 + dice() * 0.4)
          m.place([r, 6.72, z - row * (d * 0.5 - 0.113 * d)], [row * 0.19, 0, 0.03], () => {
            m.box(cloth, 0, 0, 0, (w - tw) * 0.936, 0.18, d * 0.26)
          })
          for (let l = 0; l < 7; l++) random()
          continue
        }
        medina(m, c, x, z, w, d, h, Math.floor(dice() * 4), dice)
        solid(x, z, w, d, h)
        // Preserve the established order of lots and saved structure IDs.
        for (let l = 0; l < 7; l++) random()
        continue
      }
      m.hull(
        c,
        [-3, x, z, w, d, 1.7],
        [h * 0.83, x, z, w * 0.84, d * 0.88, 1.31],
        [h, x, z, w * 0.83, d * 0.86, 1],
      )
      m.box(umber, x, h * 0.8, z, w * 0.89, h * 0.062, d * 0.898, 1.7)
      m.box(c, x, h, z, w * 0.867, 1.6, d * 0.89, 0.95)
      solid(x, z, w, d, h)
      const chimney = 3 + 9 * random()
      m.box(ash, x + 5, h + chimney * 0.5, z + 2, 8, chimney, 9, 0.81)
      m.box(c, x - 4, h + 2, z - 5, 9, 5, 8, 0.91)
      m.post(steel, x + 3, h + chimney, z, 0.088, 7, 5)
      for (const s of sides) {
        m.box(ash, x + s * w * 0.424, h * 0.895, z, 0.69, h * 0.086, d * 0.667)
        m.box(dark, x, h * 0.895, z + s * d * 0.44, w * 0.621, h * 0.078, 0.75)
        m.box(umber, x + s * w * 0.432, h * 0.844, z, 1.42, 0.64, d * 0.692)
        m.box(ash, x, 3, z + s * d * 0.485, 4.8, 6.3, 2)
        m.box(dark, x, 2.82, z + s * d * 0.521, 3.26, 5.96, 0.74)
        for (let k = -1; k <= 1; k++) {
          m.box(
            random() < 0.39 ? glow : iron,
            x + k * w * 0.19,
            h * 0.893,
            z + s * d * 0.454,
            w * 0.098,
            0.66,
            0.27,
          )
          m.box(c, x + s * w * 0.443, h * 0.898, z + k * d * 0.185, 2.36, h * 0.14, 0.96)
        }
      }
      if (h > 32) m.oval(c, x, h - 1, z, 12.3, 7.8, 11.21, 12)
    }
}
export function districtPlan(i: number) {
  const floor = foundation(cityLevel),
    m = new Model()
  if (i === 0) rampart(m, floor)
  else if (i === 1) keep(m, floor)
  else if (i === 6) court(m, floor)
  else quarter(m, floor, i - 2)
  return { model: m, boxes: floor.boxes }
}
