import { Model, iron, steel, brass, rubber, shade, sides, type Paint } from '../works/model.ts'
import { belt, seam, night, canvas, carbon, lacquer, signal, sand, ink, pipe, drape } from './cloth.ts'

const shell: Paint = [0.131, 0.139, 0.142]
export const weave = (v: number) => [canvas, night, [0.225, 0.17, 0.12, 4], sand][v % 4] as Paint
export const cover = (v: number) => [night, canvas, [0.183, 0.16, 0.135, 4], sand][v % 4] as Paint
export const hip = 0.946
export const shoulder = 0.484
export const neck = 0.582
export const arm = 0.324
export const reach = 0.319
export const thigh = 0.444
export const calf = 0.438

export function body(local: boolean, v: number) {
  const m = new Model()
  const textile = local ? night : carbon
  drape(
    m,
    textile,
    [
      [-0.09, 0.157, 0.11, -0.021],
      [-0.034, 0.172, 0.139, -0.019],
      [0.064, 0.164, 0.109],
      [0.167, 0.151, 0.104],
      [0.327, 0.196, 0.124, 0.004],
      [0.421, 0.212, 0.135, 0.011],
      [0.48, 0.224, 0.116],
      [0.526, 0.169, 0.094],
      [0.57, 0.061, 0.061],
    ],
    0.021,
    24,
  )
  // Flexible ribbed vest below the pectoral plates.
  for (let n = 0; n < 7; n++) {
    const w = 0.158 + 0.004 * n,
      y = 0.107 + 0.031 * n
    drape(
      m,
      n % 2 ? carbon : textile,
      [
        [y, w, 0.115, 0.006],
        [y + 0.014, w + 0.008, 0.134, 0.005],
        [y + 0.033, w + 0.003, 0.124],
      ],
      0.006,
    )
  }
  for (const s of sides) {
    const a = 0.102 * s
    m.place([a, 0.394, 0.116], [0.07, 0.22 * s, 0.091 * s], () => {
      m.hull(
        local ? carbon : lacquer,
        [-0.097, 0, 0, 0.114, 0.044, 0.012],
        [-0.03, 0, 0.006, 0.181, 0.064, 0.016],
        [0.071, -s * 0.009, 0, 0.181, 0.051, 0.011],
        [0.115, 0.012 * s, -0.022, 0.094, 0.043, 0.012],
      )
      for (let j = 0; j < 6; j++)
        m.box(local ? night : shell, 0, -0.041 + j * 0.017, 0.036, 0.128, 0.006, 0.016, 0.003)
      m.box(local ? belt : signal, 0, 0.069, 0.026, 0.11, 0.027, 0.009, 0.002)
    })
    pipe(
      m,
      local ? rubber : lacquer,
      [
        [0.132 * s, 0.52, -0.097],
        [0.141 * s, 0.543, 0.02],
        [a, 0.485, 0.115],
        [0.062 * s, 0.204, 0.141],
        [0.093 * s, 0.097, 0.119],
      ],
      0.022,
      8,
    )
    for (let j = 0; j < 4; j++)
      m.box(iron, a + s * 0.017 * j, 0.13 + 0.026 * j, 0.123 - 0.012 * j, 0.062, 0.026, 0.026, 0.006)
    m.rail(lacquer, [s * 0.179, 0.179, -0.035], [s * 0.174, 0.42, -0.064], 0.038, 10)
  }
  // Low collecting pack and return hoses, or rigid air cylinders.
  m.box(local ? night : iron, 0, 0.31, -0.151, 0.306, 0.398, 0.133, 0.042)
  m.box(local ? carbon : lacquer, 0, 0.34, -0.211, 0.262, 0.31, 0.08, 0.032)
  for (let j = 0; j < 9; j++)
    m.box(local ? belt : shell, 0, 0.238 + 0.026 * j, -0.252, 0.213, 0.012, 0.017, 0.005)
  for (const s of sides) {
    m.post(local ? carbon : iron, 0.142 * s, 0.138, -0.21, 0.041, 0.318, 10)
    m.post(local ? seam : signal, 0.142 * s, 0.41, -0.21, 0.043, 0.028, 10)
    pipe(
      m,
      rubber,
      [
        [0.14 * s, 0.47, -0.213],
        [0.14 * s, 0.555, -0.127],
        [0.117 * s, 0.546, 0.01],
        [0.114 * s, 0.48, 0.11],
        [0.137 * s, 0.276, 0.137],
        [0.167 * s, 0.138, 0.047],
      ],
      0.013,
      9,
    )
    m.rail(steel, [0.13 * s, 0.494, -0.178], [0.136 * s, 0.526, -0.149], 0.017, 10)
  }
  // Belt with a removable filter, knife sheath and independent pouches.
  drape(
    m,
    local ? belt : rubber,
    [
      [0.022, 0.183, 0.138, -0.012],
      [0.082, 0.18, 0.136, -0.006],
    ],
    0.003,
    24,
  )
  m.box(steel, 0, 0.054, 0.133, 0.107, 0.061, 0.02, 0.009)
  m.box(rubber, 0, 0.057, 0.144, 0.058, 0.038, 0.009)
  for (const s of sides) {
    for (let j = 0; j < 4; j++) {
      const a = (0.49 + j * 0.552) * s
      m.place([Math.sin(a) * 0.163, 0.037, 0.15 * Math.cos(a) - 0.016], [0, a, 0], () => {
        m.box(j % 2 ? carbon : weave(v), 0, 0, 0, 0.079, 0.113, 0.076, 0.011)
        m.box(j % 2 ? belt : rubber, 0, 0.033, 0.036, 0.078, 0.057, 0.025, 0.009)
        m.box(steel, 0, 0.02, 0.051, 0.018, 0.013, 0.006)
      })
    }
  }
  if (local) {
    const fabric = cover(v)
    for (let j = 0; j < 5; j++) {
      const y = 0.415 + j * 0.032,
        w = 0.217 - j * 0.012
      drape(
        m,
        shade(fabric, 1 - 0.067 * j),
        [
          [y - 0.031, w, 0.142, 0.009],
          [y, w + 0.027, 0.17, 0.008],
          [y + 0.027, w + 0.006, 0.154, 0.018],
          [y + 0.064, w - 0.021, 0.14, 0.019],
        ],
        0.05,
        32,
        j % 2 ? 0.045 : -0.044,
      )
    }
    m.place([-0.151, 0.483, 0.105], [0.29, -0.53, 0.28], () => {
      m.box(iron, 0, 0, 0, 0.049, 0.053, 0.023, 0.009)
      m.oval(brass, 0, 0.002, 0.012, 0.014, 0.014, 0.007)
    })
  } else {
    drape(
      m,
      lacquer,
      [
        [0.459, 0.222, 0.146],
        [0.542, 0.207, 0.128],
        [0.596, 0.156, 0.131],
        [0.606, 0.151, 0.121],
      ],
      0.001,
      14,
    )
    drape(
      m,
      signal,
      [
        [0.547, 0.205, 0.139],
        [0.565, 0.188, 0.139],
      ],
      0,
      14,
    )
    m.box(iron, 0, 0.355, 0.166, 0.061, 0.21, 0.047, 0.014)
    for (let i = 0; i < 4; i++)
      m.box(i === 0 ? signal : rubber, 0, 0.293 + 0.04 * i, 0.191, 0.044, 0.026, 0.007)
  }
  return m
}
export function leg(local: boolean, upper: boolean, s: number, v: number) {
  const m = new Model(),
    c = local ? shade(weave(v), 0.76) : carbon
  if (upper) {
    drape(
      m,
      c,
      [
        [-0.479, 0.058, 0.073, 0.003],
        [-0.402, 0.073, 0.083, 0.006],
        [-0.342, 0.081, 0.075],
        [-0.279, 0.088, 0.084],
        [-0.197, 0.092, 0.104],
        [-0.072, 0.097, 0.122, -0.012],
        [0.03, 0.087, 0.112, -0.015],
        [0.064, 0.06, 0.085],
      ],
      0.041,
    )
    m.box(local ? belt : lacquer, 0.081 * s, -0.219, 0, 0.05, 0.188, 0.145, 0.022)
    for (const y of [-0.162, -0.306])
      drape(
        m,
        local ? belt : rubber,
        [
          [y - 0.017, 0.098, 0.102],
          [y + 0.017, 0.096, 0.101],
        ],
        0.008,
      )
    if (local && s === 1) {
      m.place([0.092, -0.222, 0.031], [0.32, 0, 0], () => {
        m.box(belt, 0, 0, 0, 0.036, 0.341, 0.058, 0.013)
        m.post(iron, 0, 0.162, 0, 0.021, 0.079, 10)
        m.post(brass, 0, 0.231, 0, 0.023, 0.017, 10)
      })
    }
  } else {
    drape(
      m,
      c,
      [
        [-0.437, 0.058, 0.069],
        [-0.368, 0.058, 0.072],
        [-0.321, 0.067, 0.072],
        [-0.281, 0.063, 0.071],
        [-0.209, 0.076, 0.088, -0.016],
        [-0.166, 0.074, 0.092, -0.016],
        [-0.071, 0.062, 0.078],
        [-0.018, 0.074, 0.084, 0.003],
        [0.041, 0.053, 0.063, 0.01],
      ],
      0.033,
    )
    m.box(local ? carbon : lacquer, 0, -0.016, 0.066, 0.133, 0.149, 0.071, 0.029)
    m.box(local ? night : iron, 0, -0.015, 0.099, 0.105, 0.082, 0.017, 0.027)
    for (let i = 0; i < 5; i++) {
      const y = -0.364 + i * 0.045
      drape(
        m,
        local ? belt : rubber,
        [
          [y, 0.075, 0.083, -0.012],
          [y + 0.019, 0.074, 0.089, -0.011],
        ],
        0.024,
        16,
        0.014,
      )
    }
    if (!local) m.box(lacquer, 0, -0.231, 0.077, 0.126, 0.249, 0.058, 0.023)
  }
  return m
}
export function shoe(local: boolean) {
  const m = new Model()
  m.box(rubber, 0, -0.074, 0.048, 0.129, 0.044, 0.296, 0.033)
  m.hull(
    local ? belt : carbon,
    [-0.058, 0, 0.052, 0.132, 0.302, 0.036],
    [-0.013, 0, 0.041, 0.126, 0.266, 0.03],
    [0.05, 0, 0, 0.119, 0.157, 0.021],
    [0.112, 0, -0.003, 0.126, 0.151, 0.021],
  )
  m.box(local ? carbon : lacquer, 0, -0.019, 0.147, 0.122, 0.064, 0.104, 0.027)
  for (let j = 0; j < 4; j++)
    m.rail(
      steel,
      [-0.034, 0.008 + 0.014 * j, 0.129 - 0.018 * j],
      [0.034, 0.008 + 0.014 * j, 0.119 - 0.018 * j],
      0.004,
      6,
    )
  return m
}
export function sleeve(local: boolean, lower: boolean, s: number, v: number) {
  const m = new Model()
  if (lower) {
    drape(
      m,
      carbon,
      [
        [-0.279, 0.046, 0.042],
        [-0.207, 0.054, 0.049],
        [-0.14, 0.06, 0.066],
        [-0.074, 0.07, 0.076],
        [0.005, 0.062, 0.064],
        [0.04, 0.048, 0.044],
      ],
      0.026,
    )
    for (let i = 0; i < 5; i++) {
      const y = -0.252 + i * 0.038,
        k = 0.057 + i * 0.004
      drape(
        m,
        local ? belt : lacquer,
        [
          [y, k, k],
          [y + 0.024, k + 0.003, k + 0.003],
        ],
        0.015,
      )
    }
    m.box(local ? carbon : iron, s * 0.048, -0.131, 0, 0.04, 0.201, 0.089, 0.022)
    m.oval(carbon, 0, -reach, 0.007, 0.047, 0.091, 0.049, 14)
    for (let n = 0; n < 4; n++)
      m.box(local ? belt : lacquer, 0, -0.351 + 0.021 * n, 0.022, 0.082, 0.023, 0.071, 0.012)
    m.oval(carbon, -s * 0.033, -0.287, 0.027, 0.026, 0.046, 0.032)
  } else {
    drape(
      m,
      local ? weave(v) : carbon,
      [
        [-0.354, 0.045, 0.045],
        [-0.31, 0.068, 0.076],
        [-0.224, 0.067, 0.064],
        [-0.161, 0.076, 0.084],
        [-0.084, 0.087, 0.099],
        [0.006, 0.081, 0.104],
        [0.032, 0.068, 0.089],
        [0.063, 0.027, 0.046],
      ],
      0.033,
    )
    // Soft buckram and a rolled sleeve on the trail. Guard shoulder
    // plates have a raised rim and a separate lower louver.
    const fabric = cover(v)
    if (local) {
      drape(
        m,
        fabric,
        [
          [-0.148, 0.085, 0.103],
          [-0.124, 0.086, 0.104],
          [-0.113, 0.098, 0.118],
          [-0.089, 0.094, 0.109],
          [-0.073, 0.104, 0.124],
          [-0.045, 0.098, 0.112],
          [-0.016, 0.1, 0.114],
          [0.021, 0.092, 0.096],
          [0.045, 0.077, 0.081],
          [0.074, 0.039, 0.044],
          [0.077, 0.015, 0.018],
        ],
        0.043,
        26,
        0.012 * s,
      )
      drape(
        m,
        shade(fabric, 0.85),
        [
          [-0.062, 0.103, 0.122],
          [-0.056, 0.105, 0.124],
          [-0.052, 0.1, 0.116],
        ],
        0.019,
        22,
        0.031 * s,
      )
    } else {
      drape(
        m,
        lacquer,
        [
          [-0.151, 0.088, 0.113],
          [-0.118, 0.102, 0.131],
          [-0.083, 0.11, 0.14],
          [-0.003, 0.107, 0.125],
          [0.031, 0.099, 0.11],
          [0.047, 0.092, 0.089],
          [0.079, 0.057, 0.056],
          [0.083, 0.018, 0.018],
        ],
        0.003,
        24,
      )
      drape(
        m,
        iron,
        [
          [-0.073, 0.11, 0.139],
          [-0.071, 0.114, 0.145],
          [-0.065, 0.114, 0.145],
          [-0.062, 0.108, 0.139],
        ],
        0,
        24,
      )
      drape(
        m,
        shade(signal, 0.85),
        [
          [-0.068, 0.11, 0.137],
          [-0.047, 0.114, 0.143],
          [-0.022, 0.112, 0.134],
          [-0.018, 0.106, 0.123],
        ],
        0,
        24,
      )
      for (const sign of sides) {
        m.rail(steel, [0.06 * sign, -0.043, 0.115], [0.061 * sign, -0.043, 0.124], 0.0046, 7)
      }
    }
    drape(
      m,
      local ? belt : signal,
      [
        [-0.147, local ? 0.089 : 0.095, local ? 0.108 : 0.117],
        [-0.119, local ? 0.094 : 0.103, local ? 0.113 : 0.132],
      ],
      0.003,
    )
    m.box(local ? seam : iron, 0.091 * s, -0.066, 0, 0.029, 0.102, 0.101, 0.018)
    m.box(local ? ink : signal, 0.107 * s, -0.066, 0, 0.007, 0.071, 0.023, 0.003)
  }
  return m
}

// Pivot at the shoulder wrap so the hem can hang loose when kneeling.
export function cloak(v: number, distant = false) {
  const m = new Model()
  // A travel cloak is cut away at the arms. Tight flutes widen and
  // twist towards an uneven lower hem swept behind the legs.
  const rows = distant ? 5 : 24,
    cols = distant ? 14 : 35
  const rings = Array.from({ length: rows + 1 }, (_, j) => {
    const t = j / rows
    return Array.from({ length: cols + 1 }, (_, i): [number, number, number] => {
      const a = (i / cols - 0.5) * Math.PI * (1.32 - 0.35 * t),
        s = Math.sin(a)
      const fold = 0.021 * Math.sin(a * 14 + 0.37 * t) + 0.013 * Math.cos(a * 21 - 1.93 * t)
      const width = 0.243 + 0.043 * t + 0.178 * t * t + fold
      const drop = 0.93 + 0.216 * Math.cos(a) + 0.023 * Math.sin(8 * a)
      return [
        s * width,
        0.053 - t * drop + 0.022 * Math.cos(a * 6),
        0.157 - 0.11 * t - 0.19 * t * t - (0.208 + 0.079 * t + fold * 2) * Math.cos(a),
      ]
    })
  })
  // Mark the cloak and its piping for the same wind deformation.
  function mantle(c: Paint): Paint {
    return [c[0], c[1], c[2], 14]
  }
  m.join(mantle(weave(v)), rings, true, false)
  if (distant) return m
  for (const idx of [0, 2, 33, 35])
    pipe(
      m,
      mantle(idx === 2 || idx === 33 ? seam : belt),
      rings.map((r) => r[idx]),
      0.0035,
      5,
    )
  return m
}
