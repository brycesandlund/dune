import { boroughs, type Ward, parcels } from '../boroughs.ts'
import { wards } from '../plateau.ts'
import { city, cityLevel } from '../landmarks.ts'
import { rand } from '../geography.ts'
import { Model, iron, brass, shade, sides, type Paint } from './model.ts'
import { foundation } from './space.ts'
import { quarterRoofs } from './metropolis.ts'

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

// These old structures predate the streets. Most of the bulk is below
// the eaves. Upper terraces use separate solids so the roof is landable.
function civicHall(
  m: Model,
  floor: ReturnType<typeof foundation>,
  plot: ReturnType<typeof parcels>[number],
  wall: Paint,
  detail: boolean,
) {
  const { x, z, w, d, h, seed, kind } = plot
  const yaw = seed % 2 ? 1 : -1
  const limit = Math.min(w, d)
  const plinth = h * (kind === 11 ? 0.7 : 0.32)
  if (detail) {
    // A person-height wicket inside the tall public entrance.
    for (const s of sides) {
      const u = x + s * (w * 0.5 - 0.28)
      const cut = z + s * d * 0.115
      m.box(earth, u, 4, cut, 1.15, 8.26, 10)
      m.box(dark, u + s * 0.61, 3.17, cut, 0.4, 6.61, 6.88)
      for (let i = -2; i <= 2; i++) m.box(copper, u + s * 0.825, 2.83, cut + i * 1.17, 0.53, 5.63, 0.961)
      m.box(lamp, u + s * 1.05, 6.4, cut, 0.13, 0.22, 5.84)
      for (let k = 0; k < 13; k++) {
        const v = z + d * (k - 6) * 0.064
        m.box((k + seed) % 4 ? iron : lamp, u - s * 0.5, plinth - 3.21, v, 1.88, 0.85, 0.66)
      }
    }
    return
  }
  m.hull(shade(wall, 0.91), [-3, x, z, w, d, 1], [plinth, x, z, w - 2, d - 2, 7])
  m.box(earth, x, plinth + 0.1, z, w - 1, 1.53, d - 1, 3)
  m.box(wall, x, plinth + 1.6, z, w, 1.94, d, 3)
  floor.solid(x, z, w, d, plinth + 2.55)
  if (kind === 11) {
    // A dark cistern mouth between long fretted parapets and two
    // diagonal louver banks, continuing down the lee face.
    const r = limit * 0.273
    m.post(dark, x, plinth + 2.48, z, r, 0.62, 16)
    m.post(brass, x, plinth + 2.84, z, r * 0.87, 0.51, 16)
    m.post(iron, x, plinth + 3.03, z, r * 0.816, 0.53, 16)
    m.place([x, plinth + 3.63, z], [0, yaw * 0.65, 0], () => {
      for (let k = -6; k <= 6; k++) {
        m.box(
          shade(sand, 0.73),
          r * 0.124 * k,
          0,
          0,
          r * 0.062,
          1.53,
          1.67 * r * Math.sqrt(1 - (k * k) / 42),
        )
      }
    })
    for (const s of sides) {
      const u = x + w * 0.392 * s
      m.hull(
        wall,
        [plinth, u, z, 0.16 * w, 0.81 * d, 1.6],
        [h, u - w * 0.041 * s, z - s * 0.084 * d, 0.083 * w, 0.53 * d, 1],
      )
      m.box(earth, u - w * 0.041 * s, h, z - s * 0.084 * d, 0.097 * w, 2.03, 0.551 * d)
      m.box(chalk, u - w * 0.041 * s, h + 1.38, z - s * 0.084 * d, 0.104 * w, 1.46, 0.566 * d)
      floor.solid(u - w * 0.025 * s, z, 0.183 * w, 0.8 * d, h + 2, plinth)
      for (let k = 0; k < 6; k++) {
        const v = z + s * d * 0.414
        const q = x + w * (k - 2.5) * 0.117
        m.hull(
          chalk,
          [plinth, q, v, 0.075 * w, 0.132 * d],
          [plinth + 6.54, q + 2, v, 0.049 * w, 0.083 * d],
        )
      }
    }
    return
  }
  if (kind === 10) {
    // The archives. Inclined walls fold back in broad ledges towards
    // a roof lantern. The narrow sides step down in smaller flights.
    let y = plinth + 1.51
    for (let i = 0; i < 4; i++) {
      const top = y + (h - plinth) * [0.44, 0.25, 0.19, 0.12][i]
      const a = w * (0.912 - i * 0.124),
        b = d * (0.876 - i * 0.153)
      const u = x + yaw * i * 0.043 * w,
        v = z + yaw * i * 0.035 * d
      m.hull(wall, [y - 0.91, u, v, a, b, 0.145 * limit], [top, u, v, a * 0.79, b * 0.82, 0.128 * limit])
      m.box(earth, u, top, v, a * 0.811, 1.63, b * 0.833, limit * 0.116)
      m.box(chalk, u, top + 1.16, v, a * 0.839, 1.15, b * 0.857, limit * 0.128)
      floor.solid(u, v, a * 0.89, b * 0.92, top + 1.59, y - 0.76)
      y = top + 1
    }
    for (const s of sides)
      for (let k = 0; k < 9; k++) {
        const u = x + w * (k - 4) * 0.052
        m.hull(
          k % 3 ? chalk : sand,
          [0, u, z + s * d * 0.491, 4, d * 0.017],
          [plinth + 3, u + 3, z + s * d * 0.426, 3, 0.06 * d],
          [h * 0.652, u + 6, z + s * d * 0.321, 2.9, 0.058 * d],
        )
      }
    return
  }
  // Windworks. A fan of flared scoops rises in profile over the long
  // west roof. A high recessed throat breaks the silhouette.
  for (let k = 0; k < 6; k++) {
    const u = x + (k - 2.5) * w * 0.139,
      v = z + yaw * d * (k - 2.5) * 0.053
    const top = h * (0.628 + 0.44 * Math.sin((Math.PI * (k + 0.6)) / 6))
    m.hull(
      shade(wall, 0.9 + 0.048 * (k % 3)),
      [plinth, u, z, w * 0.145, d * 0.903, 1],
      [top, u, v, w * 0.099, d * 0.326, 1],
    )
    m.box(earth, u, top, v, w * 0.112, 3.83, d * 0.332)
    m.box(chalk, u, top + 2.01, v, w * 0.129, 1.72, d * 0.347)
    m.box(dark, u, top + 2.91, v, w * 0.09, 0.38, d * 0.311)
    for (const s of sides) m.box(chalk, u + s * 0.051 * w, top + 4.51, v, 1.35, 3.79, d * 0.344)
    floor.solid(u, v, w * 0.133, d * 0.397, top + 5.72, plinth)
  }
}

export function streets(ward: Ward, detail = false) {
  const m = new Model(),
    floor = foundation(cityLevel)
  // The masonry changes with the quarry. Groups of related roofs read
  // as districts at altitude, with weathering on individual buildings.
  const kiln = (ward.i * 17 + (ward.j + 4) * 11) % 7
  const district: Paint = [
    sand,
    chalk,
    [0.572, 0.457, 0.391, 5],
    chalk,
    [0.713, 0.559, 0.454, 5],
    sand,
    [0.803, 0.696, 0.581, 5],
  ][kiln] as Paint
  for (const plot of parcels(ward)) {
    const { x, z, w, d, h, kind, seed } = plot
    floor.section(m)
    const random = rand(seed)
    const wall = shade(random() < 0.715 ? district : kiln % 2 ? sand : chalk, 0.735 + 0.386 * random())
    if (kind >= 10) {
      civicHall(m, floor, plot, wall, detail)
      continue
    }
    const r =
      kind === 3 || kind === 0 ? 0.622 : kind === 8 || kind === 6 ? 0.728 : 0.813 + 0.141 * random()
    const a = w * r,
      b = d * r
    const upper = kind % 3 === 0
    const top = upper ? h * 0.69 : h
    if (!detail) {
      const inset = kind === 5 || kind === 8 || kind === 6
      if (inset) {
        m.hull(
          wall,
          [-2.91, x, z, w, d, 1.8],
          [top * 0.59, x, z, (w + a) * 0.5, (d + b) * 0.5, 2],
          [top, x, z, a, b, 2.22],
        )
        m.box(shade(wall, 0.69), x, top * 0.59, z, (w + a) * 0.529, 0.82, (d + b) * 0.535)
        m.box(wall, x, top * 0.59 + 0.85, z, (w + a) * 0.539, 0.94, (d + b) * 0.541)
      } else m.hull(wall, [-2.91, x, z, w, d], [top, x, z, a, b])
      floor.solid(x, z, w, d, top)
      // Offset upper storeys, sunken roof courts and staggered penthouses.
      const style = rand(seed ^ 7494)
      const slope = style() - 0.5
      const porch = style()
      if (h > 30 && w > 22 && d > 26) {
        // Long, raked piers shelter the outer wall of tall wind towers.
        const side = slope < 0 ? -1 : 1
        for (const dz of [-0.32, 0, 0.32]) {
          m.hull(
            shade(wall, 0.91),
            [0.1, x + side * w * 0.468, z + dz * d, w * 0.061, 3.43],
            [top * 1.04, x + side * a * 0.478, z + dz * b, a * 0.065, 1.8],
          )
        }
        m.box(dark, x, top * 0.949, z + b * 0.501, a * 0.48, 1.83, 1.39)
      }
      if (upper) {
        const tw = a * 0.705,
          td = b * 0.781,
          tx = x + 0.087 * a
        const angle = Math.min(tw / td, td / tw) * slope * 0.824
        m.place([tx, 0, z], [0, angle, 0], () => {
          m.hull(shade(wall, 0.94), [top - 0.42, 0, 0, tw, td], [h, 0, 0, tw * 0.88, td * 0.81])
          m.box(earth, 0, h - 0.021, 0, tw * 0.913, 0.92, td * 0.857)
          m.box(wall, 0, h + 0.592, 0, tw * 0.93, 0.57, td * 0.871)
          if (porch < 0.38) {
            m.box(shade(wall, 0.79), 0, h + 0.892, 0, tw * 0.82, 0.15, td * 0.751)
            for (const k of sides) {
              m.box(chalk, k * tw * 0.424, h + 1.27, 0, tw * 0.063, 0.88, td * 0.78)
              m.box(wall, 0, h + 1.82, k * td * 0.299, tw * 0.73, 1.92, td * 0.119)
            }
          }
        })
        floor.solid(tx, z, tw, td, h + 1)
      } else if (kind === 1 && (kiln === 2 || kiln === 5 || porch < 0.42)) {
        // Deep vents and sawtooth hoods above the workrooms.
        m.place([x, h, z], [0, slope * 0.527, 0], () => {
          for (const u of [-0.28, 0, 0.28]) {
            const q = a * u
            m.hull(
              shade(wall, 0.81),
              [-0.62, q, 0, a * 0.281, b * 0.81],
              [3.6, q + a * 0.073, 0, a * 0.149, b * 0.66],
            )
            m.box(dark, q + 0.075 * a, 3.71, 0, a * 0.162, 0.8, b * 0.67)
            m.box(chalk, q + 0.086 * a, 4.37, 0, a * 0.19, 0.65, b * 0.698)
          }
        })
        floor.solid(x, z, a * 0.84, b * 0.76, h + 4.52, h - 0.5)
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
      } else if (kind === 7 || kind === 4) {
        const s = seed % 2 ? 1 : -1
        m.hull(
          wall,
          [h - 0.47, x, z, a * 0.81, b * 0.762, 1.87],
          [h + 4.27, x + s * 0.103 * a, z, a * 0.49, b * 0.57, 2],
        )
        m.box(earth, x + s * 0.103 * a, h + 4.18, z, a * 0.526, 0.83, b * 0.58)
        m.box(chalk, x + s * 0.103 * a, h + 4.93, z, a * 0.557, 0.76, b * 0.608)
        m.hull(
          shade(wall, 0.92),
          [h - 0.48, x - s * 0.31 * a, z + 0.194 * b, 0.31 * a, 0.48 * b],
          [h + 8.19, x - s * 0.285 * a, z + 0.23 * b, 0.19 * a, 0.326 * b],
        )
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
      if ((kind === 2 || kind === 5) && a > 16 && b > 17 && (kiln === 0 || kiln === 1 || porch > 0.56)) {
        const side = slope < 0 ? 1 : -1
        const tx = x + side * a * 0.323,
          tz = z - b * 0.264
        const high = h + 6.4 + porch * 10.8
        m.hull(wall, [h, tx, tz, 7.64, 8.1, 1.2], [high, tx - side * 1.1, tz, 4.62, 5.7, 0.6])
        m.box(earth, tx - side, high - 0.39, tz, 5.56, 2.34, 6.4)
        m.box(chalk, tx - side, high + 1, tz, 6.04, 0.83, 7.01)
        floor.solid(tx, tz, 6.9, 7.7, high + 1.2, h)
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

// At kilometre ranges a group of windows projects to a single light.
// Anchor clusters to real parcels, leaving streets and ruined lots dark.
export function nightLights(damage: Record<string, number> = {}) {
  const m = new Model()
  function cluster(x: number, y: number, z: number, intensity: number) {
    const start = m.positions.length / 3
    for (const u of sides)
      for (const v of sides)
        m.vertex(
          [city.x + x, cityLevel + y, city.z + z],
          [0, 1, 0],
          [intensity, 0.49 * intensity, 0.16 * intensity, 96],
          u,
          v,
        )
    m.indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
  }
  // Match the road standards in court() and the keep's crown and beacon masts.
  if ((damage['a6.0'] ?? 0) < 100) {
    for (const [row, s] of sides.entries())
      for (let i = 0; i < 21; i++)
        if ((damage['a6.' + (row * 37 + i + 1)] ?? 0) < 100)
          cluster(12 + i * 24.5, 7.32, 19.14 * s, 1.64)
  }
  if ((damage['a1.0'] ?? 0) < 100) {
    for (let i = -5; i <= 5; i++) cluster(-195, 173, i * 13 + 5, 2.15)
    for (const s of sides) {
      cluster(-257, 230, s * 138, 2.7)
      cluster(-308, 276, s * 165, 2.7)
    }
  }
  for (let i = 0; i < 4; i++) {
    const prefix = 'a' + (i + 2) + '.'
    if ((damage[prefix + '0'] ?? 0) >= 100) continue
    const pick = rand(845 + i)
    for (const roof of quarterRoofs(i)) {
      const intensity = 0.65 + pick() * 1.37
      if ((damage[prefix + roof.part] ?? 0) >= 100) continue
      cluster(roof.x, roof.high - cityLevel + 1, roof.z, intensity)
    }
  }
  for (const [i, ward] of boroughs.entries()) {
    if ((damage['b' + i + '.0'] ?? 0) >= 100) continue
    for (const [lot, p] of parcels(ward).entries()) {
      if ((damage['b' + i + '.' + (lot + 1)] ?? 0) >= 100) continue
      const pick = rand(p.seed)
      if (pick() < 0.23) continue
      const x = p.x + ward.x,
        z = p.z + ward.z
      cluster(x, p.h + 1, z, 0.4 + 1.1 * pick())
      if (p.w > 33) cluster(x + p.w * 0.31, p.h * 0.84, z, 0.25 + pick())
    }
  }
  return m
}

export function walls() {
  const m = new Model(),
    { solid, boxes, section } = foundation(cityLevel)
  // Each curtain meets a prow at the break in the wall. The east side
  // incorporates the historic gate and leaves its approach unchanged.
  function wall(x: number, z: number, len: number, cross: boolean) {
    const at = (u: number, v: number, w: number, d: number, top: number) =>
      solid(x + (cross ? v : u), z + (cross ? -u : v), cross ? d : w, cross ? w : d, top)
    m.place([x, 0, z], [0, cross ? Math.PI / 2 : 0, 0], () => {
      const n = Math.ceil(len / 60)
      for (let i = 0; i < n; i++) {
        const u = ((i + 0.5) * len) / n - len * 0.5
        section(m)
        const span = len / n
        // Each breach takes only the adjoining parapet and buttress.
        m.hull(sand, [-3, u, 0, span, 34], [41, u, 0, span, 17])
        m.box(earth, u, 41, 0, span, 3.673, 17.72)
        m.box(chalk, u, 43.49, 0, span, 1.47, 18.19)
        at(u, 0, span, 34, 44)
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
    // Split the physical curtain as well as the visual mesh. Terminal
    // watchtowers flank the four roads without closing their approaches.
    const { left, right, side } = wards
    const gap = 32
    wall((left - gap) / 2, side * s, -left - gap, false)
    wall((right + gap) / 2, side * s, right - gap, false)
    wall(right, (s * (side + 322)) / 2, side - 322, true)
    wall(left, (s * (side + gap)) / 2, side - gap, true)
  }
  return { model: stonework(m), boxes }
}

export function citadel() {
  const m = new Model(),
    { solid, boxes, section } = foundation(cityLevel)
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
    section(m, s === 1 ? 2 : 1)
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
    section(m, 0)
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
    section(m, s === 1 ? 2 : 1)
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
    section(m, 0)
    m.post(iron, -163, 318, 52 * s, 0.59, 36)
    m.post(lamp, -163, 353, 52 * s, 0.814, 1.67)
    for (let k = 0; k < 8; k++) {
      section(m, 10 + k + (s > 0 ? 8 : 0))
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
      // The route to the west palace narrows through broken galleries
      // and layered sun terraces. Preserve a broad lane through the middle.
      if (k < 7 && (k + (s > 0 ? 3 : 0)) % 5 !== 2) {
        const h = 7.7 + 5.4 * Math.sin(1.74 * k + s)
        m.hull(sand, [-1, x + 24, 48 * s, 31, 20], [h, x + 23, 47 * s, 26, 14])
        m.box(earth, x + 24, h, 47 * s, 26, 1.17, 13.93)
        m.box(k % 2 ? chalk : sand, x + 24, h + 1, 47 * s, 27, 0.94, 14.53)
        solid(x + 24, 48 * s, 30, 20, h + 1.4)
        m.hull(chalk, [-1, x, 37 * s, 19, 10], [17, x, 42 * s, 11, 4])
        solid(x, 37 * s, 18, 10, 13)
        for (let l = 0; l < 5; l++) m.box(chalk, x + 14 + 4.9 * l, h + 4, 42 * s, 1.55, 6, 1.64)
        m.box(shade(sand, 0.92), x + 24, h + 7.8, 47 * s, 24, 1.6, 14)
      }
    }
  }
  // Two shaded walks cross the public approach between the piers.
  // A lost pier takes its own span down, leaving the avenue passable.
  for (const k of [2, 6]) {
    section(m, 26 + k)
    const x = 286 + 48 * k
    const y = k === 2 ? 39 : 29
    const span = solid(x, 0, 14.8, 89, y + 9, y - 1.7)
    span.bearings = [10 + k, 18 + k]
    m.box(earth, x, y - 0.21, 0, 12.57, 3.67, 94, 1)
    m.box(sand, x, y + 1.12, 0, 15.41, 2.39, 97, 1.75)
    for (let n = -5; n <= 5; n++) {
      const z = n * 8.45
      m.hull(chalk, [y + 2, x, z, 13, 2.74], [y + 8, x - 0.43, z, 10, 1.77])
      if ((n + k) % 3 === 0) m.box(lamp, x + 6.42, y - 0.28, z, 0.4, 0.33, 5.72)
    }
    m.box(sand, x - 0.63, y + 8.52, 0, 14.94, 1.31, 94)
    m.box(chalk, x - 0.49, y + 9.47, 0, 16, 0.72, 96)
    m.box(earth, x - 0.49, y + 9.92, 0, 13.83, 0.2, 89)
    if (k === 2) {
      for (const s of sides) {
        m.hull(copper, [y + 9, x - 2, 23 * s, 6, 7], [y + 14, x - 3, 23 * s, 4, 5])
        m.hull(sand, [y + 9, x, 32 * s, 9, 7], [y + 19, x - 3, 32 * s, 4, 4.5])
        m.hull(chalk, [y + 9, x, 39 * s, 9.3, 7], [y + 28, x - 2, 39 * s, 3, 3.64])
      }
    }
  }
  section(m, 0)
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
