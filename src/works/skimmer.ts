import {
  Model,
  tau,
  sides,
  shade,
  rubber,
  steel,
  iron,
  brass,
  lamp,
  type V,
  type Paint,
} from './model.ts'
import { pipe } from '../people/cloth.ts'

// The scout has an egg-shaped pressurised cabin, a split keel and
// two pairs of wing bearings per side. +Z is towards the windshield.
const bone: Paint = [0.802, 0.721, 0.553, 1],
  porcelain: Paint = [0.881, 0.799, 0.651]
const nickel: Paint = [0.468, 0.439, 0.364],
  carbon: Paint = [0.08, 0.077, 0.067],
  amber: Paint = [0.874, 0.437, 0.069, 13]
const point = (a: number, b: number, k = 1): V => {
  const u = Math.sin(a) * Math.cos(b)
  return [
    1.902 * k * u,
    3.09 + 1.825 * k * Math.sin(b),
    -0.28 + k * Math.cos(a) * Math.cos(b) * (Math.cos(a) > 0 ? 3.37 : 4.17),
  ]
}

// A separate angular seal around the circular side hatch. The central
// pane bows out from the hull and its collar catches a grazing sun.
function hatch(m: Model, s: number) {
  const rim = (r: number, depth: number, n = 30): V[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i * tau) / n
      const v = Math.sin(a)
      const z = Math.cos(a)
      const y = 0.993 * r * v * (1 + 0.113 * z)
      const u = 1.119 * r * z - 0.184 * y
      return [s * (depth - 0.21 * y * y - 0.14 * u * u - 0.114 * u), 3.145 + y, 0.701 + u]
    })
  m.join(iron, [rim(0.855, 1.728), rim(0.819, 2.094)], true, false)
  m.join(porcelain, [rim(0.928, 2.085), rim(0.891, 2.113), rim(0.86, 2.097)], true, false)
  m.join(rubber, [rim(1.255, 1.928), rim(1.239, 1.993), rim(1.101, 2.031)], true, false)
  m.join(bone, [rim(1.201, 2.02), rim(1.172, 2.047), rim(0.981, 2.083), rim(0.928, 2.071)], true, false)
  m.join(nickel, [rim(0.932, 2.09), rim(0.861, 2.093)], true, false)
  m.join(rubber, [rim(0.863, 2.081), rim(0.812, 2.089)], true, false)
  for (let j = 0; j < 6; j++) {
    const [x, y, z] = rim(1.069, 2.099, 6)[j]
    m.rail(iron, [x - s * 0.082, y, z], [x + s * 0.005, y, z], 0.029, 8)
    m.rail(nickel, [x, y, z], [x + s * 0.008, y, z], 0.016, 6)
  }
  // Thin engraved line following the hatch.
  const seam = rim(1.112, 2.074)
  pipe(m, iron, [...seam, seam[0]], 0.006)
}

export function scoutGlass() {
  const m = new Model()
  const n = 32
  // The entire windshield is one curved surface underlying the seals.
  const curve = (u: number, v: number) => point(u * (0.712 + 0.13 * Math.abs(v)), v, 1.013)
  const rings = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => curve((i / n) * 2 - 1, (j / n) * 1.75 - 0.881)),
  )
  // Share normals across adjacent panes, but do not wrap across the open
  // rear edge as one would for the fuselage rings.
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const [x, y, z] = rings[i][j]
      const k = m.positions.length / 3
      m.vertex(
        [x, y, z],
        [x / 1.902 ** 2, (y - 3.09) / 1.825 ** 2, (z + 0.28) / 3.37 ** 2],
        amber,
        i / n,
        j / n,
      )
      if (i < n && j < n) m.indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  for (const s of sides) {
    const panes = Array.from({ length: 11 }, (_, j) => {
      const r = 0.836 - 0.0835 * j
      return Array.from({ length: 30 }, (_, i): V => {
        const a = (i * tau) / 30
        const y = 0.993 * r * Math.sin(a) * (1 + 0.113 * Math.cos(a))
        const u = 1.119 * r * Math.cos(a) - 0.184 * y
        return [s * (2.124 - 0.231 * y * y - 0.166 * u * u - 0.114 * u), 3.145 + y, 0.701 + u]
      })
    })
    m.join(amber, panes, true, false)
  }
  return m
}
export const hinge = (s: number, i: number): V => [
  s * (2.122 - 0.104 * (i % 2)),
  i < 2 ? 3.997 : 2.503,
  -1.046 - (i % 2) * 1.35,
]

// Cut the windscreen and both hatches out of the actual pressure shell.
// Clip at the gaskets so a view through a window never sees the skin of
// the craft just behind it, even from a grazing angle.
function shell(m: Model) {
  const n = 80
  const rings = Array.from({ length: 45 }, (_, k) => {
    const b = -1.567 + (3.134 * k) / 44
    return Array.from({ length: n }, (_, i) => point((tau * i) / n, b))
  })
  m.join(bone, rings, true)
  const outside = (x: number, y: number, z: number) => {
    const b = Math.abs(Math.asin((y - 3.09) / 1.825))
    const a = Math.atan2(Math.abs(x) / 1.902, (z + 0.28) / 3.37)
    const front = Math.max(b - 0.87, a - 0.699 - 0.13 * b)
    const u = (z - 0.701 + 0.184 * (y - 3.145)) / 1.119
    const v = (y - 3.145) / (0.993 * (1 + 0.113 * u))
    return Math.min(front, Math.hypot(u, v) - 1.029)
  }
  const distances = []
  for (let i = 0; i < m.positions.length; i += 3)
    distances.push(outside(m.positions[i], m.positions[i + 1], m.positions[i + 2]))
  const faces = m.indices
  m.indices = []
  for (let i = 0; i < faces.length; i += 3) {
    const polygon: number[] = []
    for (let j = 0; j < 3; j++) {
      const a = faces[i + j],
        b = faces[i + ((j + 1) % 3)],
        da = distances[a],
        db = distances[b]
      if (da >= 0) polygon.push(a)
      if (da >= 0 === db >= 0) continue
      const t = da / (da - db)
      const interpolate = (v: number[]): V =>
        [0, 1, 2].map((k) => v[a * 3 + k] * (1 - t) + v[b * 3 + k] * t) as V
      polygon.push(m.positions.length / 3)
      m.vertex(interpolate(m.positions), interpolate(m.normals), bone, 0.5, 0.5)
    }
    for (let j = 2; j < polygon.length; j++) m.indices.push(polygon[0], polygon[j - 1], polygon[j])
  }
}

// A recessed instrument shelf, seat and harness under the tinted canopy.
// They stay fixed to the fuselage. The flying view uses the live panel.
function cabin(m: Model) {
  const leather: Paint = [0.267, 0.153, 0.065, 4]
  const indicator: Paint = [1.27, 0.58, 0.121, 3]
  m.hull(carbon, [1.88, 0, 0.14, 2.64, 2.69, 0.18], [2.05, 0, 0.18, 2.66, 2.76, 0.17])
  m.hull(
    iron,
    [2, 0, -0.89, 2.76, 0.37, 0.15],
    [3.45, 0, -1.003, 2.95, 0.33, 0.14],
    [4.57, 0, -1.12, 1.58, 0.34, 0.13],
  )
  m.hull(
    rubber,
    [2.12, 0, -0.09, 0.663, 0.37, 0.092],
    [3.081, 0, -0.251, 0.748, 0.313, 0.092],
    [3.557, 0, -0.366, 0.404, 0.253, 0.079],
  )
  m.box(leather, 0, 3.49, -0.216, 0.346, 0.389, 0.177, 0.07)
  m.box(iron, 0, 2.19, 0.019, 0.81, 0.16, 0.774, 0.06)
  m.box(leather, 0, 2.35, 0.02, 0.766, 0.19, 0.761, 0.069)
  for (let k = 0; k < 6; k++)
    m.box(leather, 0, 2.502 + 0.118 * k, 0.015 - 0.017 * k, 0.488, 0.103, 0.147, 0.05)
  m.hull(
    rubber,
    [2.07, 0, 1.142, 1.071, 1.35, 0.214],
    [2.71, 0, 1.179, 1.68, 1.239, 0.154],
    [2.87, 0, 1.144, 1.89, 0.805, 0.131],
  )
  m.box(steel, 0, 2.899, 1.122, 1.821, 0.077, 0.831, 0.033)
  for (const s of sides) {
    m.rail(nickel, [s * 0.353, 2.14, -0.04], [s * 0.321, 3.31, -0.302], 0.048)
    m.rail(steel, [s * 0.318, 3.29, -0.302], [s * 0.125, 3.54, -0.33], 0.067)
    m.rail(carbon, [s * 0.245, 3.19, -0.084], [s * 0.092, 2.47, 0.12], 0.057, 6)
    m.box(brass, 0.177 * s, 2.89, 0.019, 0.12, 0.081, 0.04, 0.021)
    m.rail(rubber, [s * 0.77, 2.41, 1.42], [s * 0.454, 4.38, 0.38], 0.055, 9)
    m.rail(nickel, [s * 0.86, 2.46, 1.411], [s * 0.53, 4.38, 0.364], 0.024, 8)
    m.rail(steel, [s * 0.5, 4.196, 0.564], [s * 1.31, 3.502, -0.43], 0.065)
    m.rail(carbon, [s * 0.671, 2.14, -0.24], [s * 0.727, 2.983, 0.629], 0.099, 8)
    m.box(rubber, 0.889 * s, 2.524, 0.255, 0.272, 0.461, 0.802, 0.054)
    for (let i = 0; i < 5; i++) {
      m.box(i % 3 === 0 ? indicator : steel, 0.85 * s, 2.78, -0.024 + 0.121 * i, 0.091, 0.079, 0.061)
      m.box(carbon, 0.26 * s + i * 0.115 * s, 2.842, 1.601, 0.08, 0.115, 0.122)
    }
    m.box(iron, s * 1.1, 2.777, 1.029, 0.479, 0.338, 0.447, 0.067)
    pipe(
      m,
      brass,
      [
        [s * 1.217, 3.914, -0.575],
        [s * 1.241, 3.685, -0.506],
        [s * 1.34, 3.569, -0.366],
        [s * 1.45, 3.467, -0.165],
      ],
      0.023,
    )
  }
}

export function scout() {
  const m = new Model()
  // Offset skins with actual recessed seams, aft ribs and roof hatch.
  shell(m)
  cabin(m)
  for (const a of [-2.65, -2.14, -1.71, -0.748, 0.748, 1.71, 2.14, 2.65]) {
    const seam = Array.from({ length: 32 }, (_, i) => point(a, -1.4 + i * 0.089, 1.003))
    pipe(m, iron, seam, 0.011)
  }
  for (const b of [-0.96, -0.594, -0.274, 0.324, 0.784, 1.095]) {
    const line = Array.from({ length: 64 }, (_, k) => point(0.793 + ((tau - 1.586) * k) / 63, b, 1.003))
    pipe(m, shade(steel, 1.33), line, 0.009)
  }
  m.post(iron, 0, 4.867, -0.66, 0.43, 0.086, 24, 0.39)
  m.post(nickel, 0, 4.951, -0.66, 0.368, 0.051, 24)
  for (const s of sides) {
    hatch(m, s)
    const border = Array.from({ length: 34 }, (_, i) => {
      const b = -0.909 + (1.804 * i) / 33
      return point(s * (0.715 + 0.13 * Math.abs(b)), b, 1.022)
    })
    pipe(m, carbon, border, 0.058)
    pipe(
      m,
      porcelain,
      border.map(([x, y, z]) => [x + s * 0.056, y, z - 0.038]),
      0.047,
    )
    const inner = border.map((_, i) => {
      const b = -0.87 + (1.749 * i) / 33
      return point(s * (0.47 + 0.14 * Math.abs(b)), b, 1.016)
    })
    pipe(m, iron, inner, 0.039)
    // A gasket inside the glass, with a narrow bright outer bead.
    pipe(
      m,
      nickel,
      inner.map(([x, y, z]) => [x + s * 0.019, y, z + 0.027]),
      0.014,
    )
    pipe(
      m,
      rubber,
      border.map(([x, y, z]) => [x * 0.926, y * 0.926 + 0.228, (z + 0.28) * 0.913 - 0.28]),
      0.079,
    )
    for (let i = 0; i < 9; i++) {
      const b = -0.632 + i * 0.156
      const a = s * (0.725 + 0.13 * Math.abs(b))
      m.rail(steel, point(a, b, 1.024), point(a, b, 1.052), 0.025, 8, 0.018)
    }
    for (const b of [-0.889, 0.879]) {
      const arc = Array.from({ length: 15 }, (_, i) => point((i * s * 0.834) / 14, b, 1.02))
      pipe(m, iron, arc, 0.066)
      pipe(
        m,
        nickel,
        arc.map(([x, y, z]) => [x, y + 0.061 * Math.sign(b), z - 0.024]),
        0.051,
      )
    }
    for (let k = -3; k <= 3; k++) {
      const v = 0.232 * k
      pipe(
        m,
        steel,
        [
          point(s * (0.466 + 0.14 * Math.abs(v)), v, 1.017),
          point(s * (0.727 + 0.13 * Math.abs(v)), v, 1.019),
        ],
        0.014,
      )
    }
    // A pair of shrouded nose lamps and an underslung sensor.
    m.rail(carbon, [0.714 * s, 1.701, 1.21], [0.714 * s, 1.701, 1.888], 0.189, 14, 0.149)
    m.rail(lamp, [0.714 * s, 1.701, 1.888], [0.714 * s, 1.701, 1.907], 0.109, 14, 0.12)
    for (let k = 0; k < 5; k++) {
      m.box(iron, s * 0.79, 1.46, -0.049 - k * 0.24, 0.246, 0.099, 0.14, 0.03)
    }
    for (let i = 0; i < 4; i++) {
      const [x, y, z] = hinge(s, i)
      const ax = (u: number): V => [x + s * u, y, z]
      m.rail(iron, ax(-1.143), ax(-0.111), 0.462, 14, 0.549)
      for (let j = 0; j < 4; j++)
        m.rail(
          j % 2 ? nickel : rubber,
          ax(-0.32 + 0.094 * j),
          ax(-0.254 + 0.094 * j),
          0.504 - j * 0.015,
          20,
        )
      m.rail(bone, ax(-0.01), ax(0.171), 0.464, 20, 0.419)
      m.rail(iron, ax(0.17), ax(0.235), 0.327, 20, 0.273)
      m.rail(steel, ax(0.236), ax(0.26), 0.139, 12)
      for (let j = 0; j < 8; j++) {
        const offset = 0.366 * Math.cos((j * tau) / 8),
          height = 0.366 * Math.sin((j * tau) / 8)
        m.rail(
          iron,
          [x + 0.139 * s, y + height, z + offset],
          [x + 0.193 * s, y + height, z + offset],
          0.023,
          6,
        )
      }
      m.rail(iron, [s * 0.71, y, z - 1.162], [x, y, z], 0.193, 10)
    }
  }
  // The taper of the tail stays visible in between the folded foils.
  m.hull(
    iron,
    [1.724, 0, -4.167, 1.581, 3.8, 0.31],
    [2.41, 0, -4.172, 2.315, 6.275, 0.43],
    [3.549, 0, -4.16, 2.57, 6.83, 0.637],
    [4.53, 0, -3.05, 1.666, 3.383, 0.38],
  )
  m.hull(
    bone,
    [3.292, 0, -5.541, 2.446, 5.309, 0.39],
    [3.867, 0, -5.31, 2.057, 5.15, 0.412],
    [4.456, 0, -3.384, 1.447, 3.454, 0.32],
  )
  for (let j = 0; j < 11; j++) {
    const z = -4.42 - 0.266 * j
    m.box(steel, 0, 4.18 - 0.088 * j, z, 1.162, 0.19, 0.146, 0.054)
  }
  m.rail(carbon, [0, 3.08, -6.446], [0, 2.64, -11.61], 0.678, 14, 0.239)
  for (const s of sides) {
    m.rail(steel, [s * 0.876, 3.09, -5.14], [s * 0.218, 2.711, -10.938], 0.237, 10, 0.068)
    m.place([0, 2.658, -10.234], [0, 0.46 * s, 0.24 * s], () => {
      m.hull(
        iron,
        [-0.09, 1.131 * s, -0.18, 2.563, 1.786, 0.46],
        [0.102, 1.15 * s, -0.151, 2.498, 1.736, 0.52],
      )
      m.box(nickel, 1.216 * s, 0.001, 0.691, 1.82, 0.229, 0.102)
    })
  }
  m.box(iron, 0, 1.212, 1.135, 0.826, 0.419, 0.994, 0.14)
  m.oval(carbon, 0, 0.99, 1.26, 0.301, 0.274, 0.302)
  m.rail(brass, [0, 1.03, 1.46], [0, 1.03, 1.565], 0.12, 12)
  return m
}

// Articulated bird feet. Each toe has its own shoe and the load runs up
// a pair of diverging struts, through the knee to the belly.
export function landingGear() {
  const m = new Model()
  const socket = (v: V, r: number) => {
    const [x, y, z] = v
    m.rail(iron, [x - r * 0.85, y, z], [x + r * 0.85, y, z], r, 16)
    for (const s of sides) {
      m.rail(nickel, [x + r * s * 0.841, y, z], [x + r * s * 0.969, y, z], r * 0.821, 16, r * 0.716)
      m.rail(carbon, [x + r * s * 0.964, y, z], [x + r * s, y, z], r * 0.5, 14)
    }
  }
  for (const s of sides)
    for (const aft of [false, true]) {
      const foot: V = [s * (aft ? 2.643 : 1.989), 0.302, aft ? -6.849 : 1.19]
      const knee: V = [s * (aft ? 1.732 : 1.57), aft ? 1.39 : 0.894, aft ? -4.572 : 0.153]
      const root: V = [s * 0.943, 1.986, aft ? -2.947 : 0.437]
      for (const [a, b, r] of [
        [root, knee, 0.267],
        [knee, foot, 0.197],
      ] as const) {
        m.rail(carbon, a, b, r, 8, 0.692 * r)
        m.rail(nickel, a, b, r * 0.713, 6, r * 0.824)
        const [x, y, z] = a
        const end: V = [x + 0.743 * (b[0] - x), y + 0.743 * (b[1] - y), z + 0.743 * (b[2] - z)]
        m.rail(bone, a, end, r * 1.257, 7, r * 0.982)
        m.rail(iron, [x + 0.171 * s, y, z - 0.181], [b[0] + s * 0.111, b[1], b[2] - 0.119], 0.064, 10)
        m.rail(
          steel,
          [x - 0.087 * s, y, z + 0.183],
          [b[0] - 0.081 * s, b[1], b[2] + 0.111],
          0.092,
          10,
          0.046,
        )
      }
      socket(root, 0.326)
      socket(knee, 0.244)
      socket(foot, 0.171)
      const [x, , z] = foot
      m.post(carbon, x, 0.102, z, 0.339, 0.184, 16, 0.242)
      m.post(nickel, x, 0.147, z, 0.363, 0.054, 16)
      for (let k = 0; k < 5; k++) {
        const a = (k * tau) / 5
        m.place([x, 0, z], [0, a, 0], () => {
          m.hull(
            steel,
            [-0.081, 0, 0.303, 0.247, 0.398, 0.046],
            [0.112, 0, 0.289, 0.206, 0.328, 0.04],
            [0.176, 0, 0.218, 0.125, 0.17, 0.025],
          )
          m.box(carbon, 0, 0.074, 0.455, 0.083, 0.128, 0.048)
        })
      }
    }
  return m
}
