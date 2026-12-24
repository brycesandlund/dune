import {
  Model,
  iron,
  steel,
  rubber,
  brass,
  shade,
  sides,
  tau,
  type Paint,
  type V,
} from '../works/model.ts'
import { night, canvas, sand, belt, seam, carbon, lacquer, signal, drape, ink, pipe } from './cloth.ts'

const kohl: Paint = [0.046, 0.027, 0.021, 7]
const dark: Paint = [0.281, 0.122, 0.064, 7]
const blue: Paint = [0.025, 0.154, 0.349, 8]
const iris: Paint = [0.074, 0.341, 0.718, 8]
const light: Paint = [0.61, 0.913, 1.13, 8]

function eyes(m: Model, skin: Paint, spice: boolean) {
  const sclera: Paint = spice ? blue : [0.49, 0.436, 0.331, 7]
  const limbus: Paint = spice ? iris : [0.052, 0.027, 0.009, 7]
  const center: Paint = spice ? [0.024, 0.168, 0.412, 8] : [0.175, 0.079, 0.024, 7]
  for (const s of sides) {
    const path = (a: number, h: number, z: number): V => [
      s * (0.033 + 0.0165 * a),
      0.139 + 0.0017 * a + h,
      0.087 - 0.0097 * a - 0.0016 * a * a + z,
    ]
    const contour = (height: number, offset: number, size = 1) =>
      Array.from({ length: 17 }, (_, j) => {
        const x = j * 0.125 - 1
        return path(x * size, height * (1 - x * x), offset + 0.004 * (1 - x * x))
      })
    const lower = contour(-0.0046, 0.0),
      upper = contour(0.0061, 0)
    for (let j = 0; j < 16; j++) m.face(sclera, lower[j], lower[j + 1], upper[j + 1], upper[j])
    // Rotated iris lies just above the wet cornea and below the eyelids.
    m.place(path(0, 0.0006, 0.0043), [0, s * 0.53, 0], () => {
      m.oval(limbus, 0, 0, 0, 0.0061, 0.00555, 0.0014, 16)
      m.oval(center, 0, 0, 0.00061, 0.00497, 0.0048, 0.00126, 14)
      m.oval([0.005, 0.017, 0.057, 8], 0, 0, 0.00183, 0.0025, 0.00269, 0.00037, 12)
      m.oval(light, -0.00162, 0.002, 0.0021, 0.00102, 0.00095, 0.00037, 10)
    })
    pipe(m, kohl, upper, 0.0014)
    pipe(m, shade(skin, 0.49), lower, 0.0011)
    pipe(m, shade(skin, 0.68), contour(0.0095, -0.00045, 1.16), 0.00113)
    pipe(m, shade(skin, 1.12), contour(-0.0088, -0.00251, 1.08), 0.00134)
    for (let l = 0; l < 17; l++) {
      const a = (l - 8) / 8,
        side = 0.027 + s * 0.16
      const y = 0.006 * (1 - a * a)
      const base = path(a, y, 0.004 * (1 - a * a))
      m.rail(
        kohl,
        base,
        [
          base[0] + s * 0.002,
          base[1] + 0.0015 + 0.00064 * Math.sin(l * 2) + 0.001 * side,
          base[2] + 0.0015,
        ],
        0.00046,
        5,
        0.00019,
      )
    }
    const brow: V[] = []
    for (let j = 0; j <= 7; j++) {
      const a = j / 7
      brow.push([s * (0.012 + 0.048 * a), 0.153 + 0.011 * Math.sin(2.91 * a), 0.103 - 0.024 * a * a])
    }
    for (let i = 1; i < brow.length; i++)
      m.rail(kohl, brow[i - 1], brow[i], 0.0057 - 0.00049 * i, 6, 0.005 - 0.0006 * i)
  }
}

export function face(m: Model, variant: number, spice = true) {
  const skin = shade(dark, [1, 1.42, 0.82, 1.64][variant % 4])
  // Tangent-space sculpt of the glabella, recessed orbit and cheekbone,
  // with a separate shaped bridge so the profile reads in grazing light.
  const slices: V[][] = []
  for (const [y, w, d, z] of [
    [0.016, 0.034, 0.053, 0.03],
    [0.042, 0.064, 0.076, 0.012],
    [0.079, 0.074, 0.092, 0.008],
    [0.105, 0.077, 0.094, 0.004],
    [0.122, 0.078, 0.097, 0],
    [0.132, 0.079, 0.093, 0],
    [0.141, 0.08, 0.091, 0],
    [0.153, 0.082, 0.102, 0],
    [0.165, 0.084, 0.101, 0],
    [0.201, 0.083, 0.097, 0],
    [0.226, 0.072, 0.075, 0],
    [0.244, 0.038, 0.049, 0],
    [0.251, 0.01, 0.01, 0],
  ]) {
    slices.push(
      Array.from({ length: 40 }, (_, j): V => {
        const a = (j * tau) / 40,
          x = w * Math.sin(a),
          v = Math.cos(a)
        const socket = Math.exp(-(((Math.abs(x) - 0.035) / 0.023) ** 2 + ((y - 0.14) / 0.011) ** 2))
        const cheek = Math.exp(-(((Math.abs(x) - 0.045) / 0.025) ** 2 + ((y - 0.107) / 0.019) ** 2))
        const bridge = Math.exp(-((x / 0.017) ** 2 + ((y - 0.133) / 0.039) ** 2))
        const detail = 0.009 * cheek + 0.011 * bridge - 0.009 * socket
        return [x, y, z + d * v + Math.max(0, v) * detail]
      }),
    )
  }
  m.join(skin, slices, true)
  drape(
    m,
    skin,
    [
      [0.096, 0.008, 0.006, 0.109],
      [0.102, 0.019, 0.013, 0.108],
      [0.109, 0.014, 0.019, 0.111],
      [0.115, 0.013, 0.017, 0.109],
      [0.136, 0.01, 0.013, 0.102],
      [0.157, 0.009, 0.007, 0.098],
    ],
    0,
    18,
  )
  for (const s of sides) {
    m.oval(skin, 0.0136 * s, 0.102, 0.112, 0.0086, 0.0073, 0.009, 12)
    m.oval(kohl, 0.0103 * s, 0.098, 0.118, 0.0053, 0.0026, 0.0032)
  }
  eyes(m, skin, spice)
}
// A folded selvedge wraps the forehead and rises toward the cinched
// temple. Pinch the folds near the knot and let them fall across the
// cheek. One continuous strip keeps the silhouette soft in profile.
function binding(m: Model, cloth: Paint, variant: number, upper: boolean) {
  const hand = variant % 2 ? 1 : -1
  const row = (a: number, t: number): V => {
    const u = Math.sin(a),
      v = Math.cos(a)
    const gather = (0.5 + 0.5 * Math.cos(a + hand * 1.08)) ** 5
    const crease = 0.0011 * Math.sin(15 * a + 5 * t) + 0.0017 * Math.cos(9 * a - 2 * t)
    const h = (upper ? 0.056 : 0.04) * (1 - 0.49 * gather)
    const wave = 0.003 * Math.sin(4 * a + variant) + 0.0025 * Math.sin(7 * a + variant + 0.8 * t)
    const offset = (upper ? 0.207 + 0.013 * hand * u : 0.033 - 0.021 * hand * u) + wave
    const folds =
      0.0041 * Math.sin(t * 11 + 0.75 * Math.sin(4 * a)) +
      0.003 * Math.cos(t * 18 - 2 * a) +
      0.004 * Math.sin(6 * a + 7 * t) * gather
    const r = crease + folds + 0.006 * Math.sin(t * Math.PI)
    const w = upper ? 0.105 + 0.009 * Math.sin(t * Math.PI) - 0.018 * t * t : 0.126
    const d = upper ? 0.138 - 0.035 * t * t : 0.149
    return [(w + r) * u, offset + (t - 0.46) * h, (upper ? 0.003 : 0.019) + (d + r) * v]
  }
  const n = 52
  const ring = (t: number) => Array.from({ length: n }, (_, j) => row((j * tau) / n, t))
  m.join(
    shade(cloth, upper ? 1.09 : 0.83),
    Array.from({ length: 12 }, (_, i) => ring(i / 11)),
    true,
    false,
  )
  const hem = ring(0.13)
  pipe(m, shade(cloth, 0.64), [...hem, hem[0]], 0.0015, 5)
  for (let i = -17; i < 18; i++) {
    const a = i * 0.061
    m.rail(i % 6 === 0 ? seam : shade(cloth, 1.73), row(a, 0.145), row(a + 0.034, 0.142), 0.00081, 4)
  }
}

function veil(m: Model, variant: number) {
  const cloth = [night, canvas, [0.183, 0.16, 0.135, 4], sand][variant % 4] as Paint
  // Outside hood turns around the exposed strip of face. Recessed
  // inner folds follow the jaw down to the breather under the chin.
  drape(
    m,
    ink,
    [
      [0.006, 0.116, 0.113, -0.049],
      [0.128, 0.107, 0.131, -0.062],
      [0.212, 0.102, 0.118, -0.044],
      [0.246, 0.079, 0.073, 0],
    ],
    0.014,
  )
  const rings: V[][] = []
  for (let j = 0; j <= 14; j++) {
    const t = j / 14,
      r = 1 + 0.36 * Math.sin(Math.PI * t)
    rings.push(
      Array.from({ length: 44 }, (_, k): V => {
        const a = (k * tau) / 44,
          c = Math.cos(a),
          s = Math.sin(a)
        const w = 0.084 * r + 0.033 * t + 0.003 * Math.sin(t * 18 + 5 * a)
        const h = (c > 0 ? 0.069 : 0.087) * r + 0.061 * t
        return [
          s * w,
          0.13 + h * c - 0.038 * t + 0.005 * Math.sin(a * 9 + 3 * t),
          0.124 - 0.253 * t - 0.042 * Math.abs(s) * (1 - t) + 0.023 * c,
        ]
      }),
    )
  }
  m.join(cloth, rings, true, false)
  pipe(m, shade(cloth, 0.71), [...rings[0], rings[0][0]], 0.0061)
  drape(
    m,
    cloth,
    [
      [0.17, 0.095, 0.121, 0.008],
      [0.19, 0.104, 0.126, 0.004],
      [0.211, 0.111, 0.127, -0.008],
      [0.245, 0.097, 0.106, -0.017],
      [0.266, 0.065, 0.067, -0.021],
      [0.269, 0.021, 0.022, -0.018],
    ],
    0.043,
    26,
  )
  for (let j = 0; j < 3; j++) {
    const y = 0.19 + j * 0.016
    drape(
      m,
      shade(cloth, 1.04 + 0.13 * (j % 2)),
      [
        [y - 0.011, 0.104, 0.134, 0.009],
        [y, 0.117, 0.142, 0.006],
        [y + 0.009, 0.115, 0.138, 0.002],
        [y + 0.019, 0.106, 0.127, -0.004],
      ],
      0.019,
      32,
      -0.021 + 0.013 * j,
    )
  }
  binding(m, cloth, variant, true)
  // Bind the top folds with weathered cords. Each gathers at a small
  // clasp above the temple, at a different angle on every wrap.
  const handed = variant % 2 ? 1 : -1
  const tie = (a: number, k: number): V => {
    const wav = 0.002 * Math.sin(7 * a + 1.35 * k)
    const u = Math.sin(a),
      w = Math.cos(a)
    return [
      (0.116 + wav) * u,
      0.202 + u * 0.017 * handed + w * 0.004 + 0.002 * Math.sin(a * 4) + 0.0047 * k,
      (0.141 + wav) * w + 0.004,
    ]
  }
  for (let k = 0; k < 2; k++) {
    const band = Array.from({ length: 51 }, (_, n) => tie((tau * n) / 50, k))
    pipe(m, shade(cloth, k === 1 ? 1.19 : 0.62), band, 0.0034)
    for (let l = 0; l < 14; l++)
      m.rail(k % 2 ? seam : ink, tie((l - 0.56) * 0.11, k), tie((l - 0.2) * 0.11, k), 0.00373, 6)
  }
  m.place(tie(handed * 1.05, 0), [-0.1, handed * 1.17, 0.23 * handed], () => {
    m.box(belt, 0, 0, 0, 0.026, 0.022, 0.007, 0.003)
    m.box(iron, 0, 0, 0.004, 0.017, 0.018, 0.006, 0.002)
    m.oval(brass, 0, 0, 0.007, 0.005, 0.005, 0.00189, 10)
  })
  for (let j = 0; j < 4; j++) {
    const y = 0.008 + j * 0.021
    drape(
      m,
      shade(cloth, 1.05 - 0.089 * j),
      [
        [y - 0.025, 0.124, 0.133, 0.019],
        [y - 0.009, 0.132, 0.146, 0.021],
        [y + 0.01, 0.119, 0.139, 0.016],
        [y + 0.026, 0.113, 0.119, 0.012],
      ],
      0.036,
      28,
      j % 2 ? 0.031 : -0.024,
    )
  }
  drape(
    m,
    shade(cloth, 1.52),
    [
      [0.061, 0.134, 0.147, 0.019],
      [0.064, 0.135, 0.152, 0.019],
      [0.066, 0.132, 0.151, 0.019],
    ],
    0.021,
    36,
    -0.025,
  )
  binding(m, cloth, variant, false)
  // The opening is a turned edge with a dip at the nose.
  const lip = Array.from({ length: 41 }, (_, i): V => {
    const a = (i - 20) * 0.077
    const x = Math.sin(a)
    return [
      0.113 * x,
      0.081 + 0.034 * Math.abs(x) + 0.009 * x * handed + 0.0012 * Math.sin(a * 9),
      0.015 + 0.126 * Math.cos(a),
    ]
  })
  m.join(
    cloth,
    [
      lip.map(([x, y, z]): V => [x * 1.13, y - 0.051, z * 1.23]),
      lip.map(([x, y, z]): V => [x * 1.08, y - 0.019, z * 1.138]),
      lip.map(([x, y, z]): V => [x * 1.025, y - 0.007, z * 1.046]),
      lip,
      lip.map(([x, y, z]): V => [x * 0.945, y - 0.006, z * 0.94]),
    ],
    true,
    false,
  )
  pipe(m, shade(cloth, 0.67), lip, 0.00235, 6)
  // The water return line follows the cheek, well clear of the eyes.
  for (const s of sides) {
    const hose: V[] = [
      [0.011 * s, 0.099, 0.119],
      [0.012 * s, 0.094, 0.128],
      [0.017 * s, 0.091, 0.138],
      [0.024 * s, 0.094, 0.144],
      [0.04 * s, 0.097, 0.152],
      [0.068 * s, 0.1, 0.146],
      [0.083 * s, 0.101, 0.135],
      [0.107 * s, 0.099, 0.109],
      [0.125 * s, 0.094, 0.078],
      [0.126 * s, 0.087, 0.059],
      [0.118 * s, 0.057, 0.012],
      [0.114 * s, 0.005, -0.027],
    ]
    pipe(m, ink, hose, 0.0048, 10)
    for (let i = 2; i < 10; i += 3) {
      m.rail(i === 2 ? iron : steel, hose[i], hose[i + 1], 0.00534, 10)
      m.oval(i === 8 ? brass : steel, ...hose[i], 0.00564, 0.00571, 0.00564, 10)
    }
    m.rail(lacquer, hose[8], hose[9], 0.0093, 12)
  }
}
function helmet(m: Model, variant: number) {
  drape(
    m,
    lacquer,
    [
      [0.005, 0.089, 0.106],
      [0.048, 0.118, 0.121],
      [0.114, 0.123, 0.147],
      [0.169, 0.116, 0.142],
      [0.202, 0.109, 0.128],
      [0.239, 0.086, 0.102],
      [0.255, 0.048, 0.059],
      [0.259, 0.015, 0.016],
    ],
    0.003,
    28,
  )
  drape(
    m,
    rubber,
    [
      [0.072, 0.125, 0.152],
      [0.159, 0.126, 0.155],
      [0.189, 0.122, 0.154],
    ],
    0,
    28,
  )
  drape(
    m,
    [0.146, 0.069, 0.024, 12],
    [
      [0.095, 0.126, 0.154],
      [0.118, 0.131, 0.161],
      [0.136, 0.132, 0.162],
      [0.158, 0.13, 0.16],
      [0.173, 0.121, 0.153],
    ],
    0,
    48,
  )
  drape(
    m,
    iron,
    [
      [0.167, 0.13, 0.168],
      [0.178, 0.132, 0.172],
      [0.194, 0.121, 0.144],
      [0.223, 0.109, 0.122],
      [0.24, 0.097, 0.102],
      [0.256, 0.076, 0.084],
      [0.27, 0.016, 0.02],
    ],
    0.0,
    24,
  )
  // Laminated visor gasket and the two small sliding sun shutters.
  for (const [y, depth, width] of [
    [0.165, 0.162, 0.128],
    [0.104, 0.157, 0.129],
  ]) {
    drape(
      m,
      rubber,
      [
        [y - 0.002, width, depth],
        [y, width + 0.003, depth + 0.004],
        [y + 0.002, width, depth],
      ],
      0,
      42,
    )
  }
  for (const s of sides) {
    m.place([s * 0.106, 0.142, 0.096], [0.044, s * 1.096, -s * 0.21], () => {
      m.box(lacquer, 0, 0, 0, 0.061, 0.068, 0.016, 0.007)
      for (let i = -2; i <= 2; i++)
        m.box(i === 2 ? signal : steel, 0, i * 0.011, 0.01, 0.043, 0.004, 0.009, 0.002)
      for (const x of sides) m.rail(iron, [x * 0.025, 0, 0.007], [x * 0.025, 0, 0.011], 0.0025, 6)
    })
  }
  m.box(carbon, 0, 0.074, 0.132, 0.144, 0.093, 0.068, 0.03)
  m.box(iron, 0, 0.068, 0.157, 0.106, 0.076, 0.047, 0.019)
  for (let i = -3; i <= 3; i++) m.box(rubber, 0.011 * i, 0.063, 0.181, 0.006, 0.042, 0.006)
  for (const s of sides) {
    m.rail(lacquer, [0.105 * s, 0.098, 0], [0.139 * s, 0.098, 0], 0.07, 16, 0.061)
    m.rail(steel, [0.139 * s, 0.098, 0], [0.142 * s, 0.098, 0], 0.044, 16)
    m.rail(iron, [s * 0.057, 0.069, 0.116], [s * 0.084, 0.049, 0.163], 0.038, 14)
    const a: V = [s * 0.084, 0.049, 0.163]
    m.rail(steel, a, [s * 0.086, 0.046, 0.168], 0.0325, 18)
    m.rail(rubber, [s * 0.086, 0.046, 0.168], [s * 0.087, 0.045, 0.17], 0.029, 18)
    // Intake louvers, bezel fasteners and the inspection notches.
    m.place([s * 0.087, 0.045, 0.17], [0.16, s * 0.35, 0], () => {
      for (let j = -4; j <= 4; j++) {
        const w = Math.sqrt(1 - 0.045 * j * j)
        m.box(lacquer, 0, 0.0056 * j, 0, 0.053 * w, 0.00289, 0.004)
      }
      for (let i = 0; i < 6; i++) {
        const x = 0.033 * Math.sin((i * tau) / 6),
          y = 0.033 * Math.cos((i * tau) / 6)
        m.oval(iron, x, y, -0.002, 0.00156, 0.00156, 0.00186, 8)
      }
    })
    m.rail(iron, [s * 0.142, 0.098, 0], [s * 0.145, 0.098, 0], 0.035, 24)
    m.rail(lacquer, [s * 0.145, 0.098, 0], [s * 0.147, 0.098, 0], 0.025, 24)
    for (let k = -2; k <= 2; k++)
      m.box(k === 0 ? signal : rubber, s * 0.148, 0.098 + k * 0.007, 0, 0.004, 0.003, 0.029)
    m.rail(signal, [s * 0.106, 0.197, 0.04], [s * 0.124, 0.158, 0.042], 0.007, 6)
    for (let j = 0; j < 3; j++) m.box(steel, 0.083 * s, 0.18, 0.155 + j * 0.003, 0.006, 0.003, 0.005)
    const hose: V[] = [
      [s * 0.075, 0.039, 0.139],
      [s * 0.092, -0.021, 0.143],
      [s * 0.129, -0.06, 0.071],
      [s * 0.125, -0.078, -0.025],
    ]
    pipe(m, carbon, hose, 0.012, 12)
    for (let k = 1; k < hose.length; k++) {
      const a = hose[k - 1],
        b = hose[k]
      const point = (t: number): V => [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ]
      for (let i = 0; i < 8; i++)
        m.rail(i === 0 ? steel : rubber, point(i / 8), point((i + 0.52) / 8), 0.01356, 9)
    }
    m.box(shade(signal, 0.72), 0.094 * s, 0.178, 0.119, 0.041, 0.012, 0.062, 0.002)
  }
  for (const s of sides) {
    for (let j = 0; j < 4; j++)
      m.rail(
        iron,
        [s * 0.092, 0.056 + j * 0.011, 0.144],
        [s * 0.126, 0.071 + j * 0.006, 0.087],
        0.004,
        6,
      )
    m.rail(lacquer, [0.04 * s, 0.252, -0.033], [0.04 * s, 0.218, 0.112], 0.006, 6)
    m.rail(steel, [0.04 * s, 0.218, 0.112], [0.04 * s, 0.187, 0.156], 0.004, 6)
    m.rail(iron, [s * 0.074, 0.097, 0.139], [s * 0.112, 0.161, 0.095], 0.009, 6)
  }
  if (variant % 2 === 0) {
    m.box(signal, 0, 0.181, 0.171, 0.076, 0.008, 0.004)
    for (const s of sides)
      for (let k = 0; k < 3; k++)
        m.box(steel, s * (0.047 + 0.006 * k), 0.18, 0.159 - k * 0.003, 0.003, 0.006, 0.006)
  } else {
    m.place([0.069, 0.171, -0.046], [0.11, 0.45, -0.04], () => {
      m.post(iron, 0, 0.009, 0, 0.013, 0.082, 10)
      m.post(steel, 0, 0.091, 0, 0.003, 0.127, 8)
    })
  }
  m.place([-0.059, 0.146, 0.144], [0.07, -0.51, 0], () => {
    m.box(rubber, 0, 0, 0, 0.031, 0.008, 0.004, 0.002)
    for (let k = -1; k <= 1; k++)
      m.box([1.3, 0.26, 0.018, 3], k * 0.008, 0, 0.0023, 0.0065, 0.0024, 0.0016)
  })
}
// The household guard wear an open brow with a fitted dust filter.
// Leave the eyes inset under the peak so the face catches light from below.
export function guardHelm(variant: number) {
  const m = new Model()
  const alloy: Paint = [0.102, 0.151, 0.139]
  const trim: Paint = [0.65, 0.485, 0.226]
  const seal: Paint = [0.036, 0.044, 0.043]
  face(m, variant, false)
  drape(
    m,
    carbon,
    [
      [-0.135, 0.088, 0.086],
      [0.009, 0.091, 0.097],
      [0.051, 0.083, 0.091],
    ],
    0.04,
  )
  drape(
    m,
    seal,
    [
      [0.054, 0.091, 0.097, -0.047],
      [0.154, 0.102, 0.11, -0.035],
      [0.201, 0.096, 0.128, -0.013],
    ],
    0.008,
    24,
  )
  drape(
    m,
    alloy,
    [
      [0.165, 0.116, 0.141, -0.008],
      [0.184, 0.115, 0.14, -0.006],
      [0.221, 0.109, 0.127, -0.012],
      [0.25, 0.085, 0.108, -0.018],
      [0.268, 0.046, 0.071, -0.021],
      [0.271, 0.008, 0.02, -0.021],
    ],
    0.008,
    20,
  )
  drape(
    m,
    seal,
    [
      [0.158, 0.115, 0.135, -0.001],
      [0.165, 0.118, 0.148, 0.002],
      [0.176, 0.116, 0.141, 0.001],
    ],
    0,
    24,
  )
  drape(
    m,
    shade(alloy, 1.42),
    [
      [0.171, 0.119, 0.149, 0.002],
      [0.179, 0.117, 0.144, 0.002],
    ],
    0,
    24,
  )
  for (const s of sides) {
    // A pair of stepped gold wings above the field of view.
    for (let i = 0; i < 2; i++)
      m.rail(
        trim,
        [s * 0.001, 0.194 + 0.009 * i, 0.134],
        [s * (0.024 + 0.014 * i), 0.2 + 0.011 * i, 0.128 - 0.005 * i],
        0.0027,
        6,
        0.0016,
      )
    m.rail(steel, [s * 0.046, 0.182, 0.127], [s * 0.038, 0.243, 0.08], 0.0038, 6)
    m.rail(seal, [s * 0.038, 0.243, 0.08], [s * 0.029, 0.268, -0.015], 0.0034, 6)
    m.place([s * 0.084, 0.101, 0.043], [0.014, s * 0.51, -s * 0.186], () => {
      m.box(alloy, 0, 0, 0, 0.046, 0.153, 0.093, 0.014)
      m.box(shade(alloy, 1.24), 0, -0.006, 0.041, 0.035, 0.116, 0.02, 0.007)
      m.rail(shade(steel, 0.64), [s * 0.019, 0.008, -0.014], [s * 0.031, 0.008, -0.014], 0.033, 14)
      m.rail(seal, [s * 0.03, 0.008, -0.014], [s * 0.033, 0.008, -0.014], 0.023, 12)
      for (let j = -1; j <= 1; j++)
        m.box(iron, s * 0.034, 0.008 + 0.008 * j, -0.014, 0.004, 0.003, 0.031)
    })
    m.rail(iron, [s * 0.087, 0.05, 0.082], [s * 0.046, 0.055, 0.131], 0.014, 8)
    m.rail(trim, [s * 0.09, 0.045, 0.075], [s * 0.045, 0.036, 0.128], 0.0028, 6)
  }
  m.box(trim, 0, 0.203, 0.134, 0.004, 0.023, 0.004)
  // Contour the seal downwards around the eyes and up over the bridge.
  const rows: V[][] = []
  for (const [y, w, d, rise] of [
    [0.014, 0.068, 0.101, 0],
    [0.045, 0.084, 0.14, 0.004],
    [0.08, 0.084, 0.143, 0.01],
    [0.102, 0.08, 0.14, 0.014],
    [0.111, 0.077, 0.137, 0.014],
  ]) {
    rows.push(
      Array.from({ length: 28 }, (_, i): V => {
        const a = (tau * i) / 28,
          front = Math.cos(a)
        return [w * Math.sin(a), y + rise * Math.pow(Math.max(0, front), 25), d * front]
      }),
    )
  }
  m.join(seal, rows, true)
  pipe(m, alloy, [...rows[4], rows[4][0]], 0.003, 6)
  m.box(alloy, 0, 0.068, 0.139, 0.084, 0.058, 0.02, 0.012)
  for (let k = -2; k <= 2; k++)
    m.box(ink, 0, 0.067 + k * 0.008, 0.149, 0.064 - 0.003 * Math.abs(k), 0.004, 0.003)
  return m
}

export function head(local: boolean, variant: number) {
  const m = new Model()
  drape(
    m,
    carbon,
    [
      [-0.135, 0.077, 0.074],
      [0.051, 0.069, 0.076],
    ],
    0.04,
  )
  if (local) {
    face(m, variant)
    veil(m, variant)
  } else helmet(m, variant)
  return m
}
