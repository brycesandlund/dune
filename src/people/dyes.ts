import { type Paint, Model, shade, brass } from '../works/model.ts'
import { drape, belt, carbon } from './cloth.ts'
import { thigh } from './kit.ts'

// The same family of dyes is used by the first-person sleeve and the
// full body seen by other players. Four cuts × twelve dyes × two trims.
const colours: Paint[] = [
  [0.79, 0.69, 0.52, 4],
  [0.107, 0.133, 0.218, 4],
  [0.391, 0.092, 0.076, 4],
  [0.318, 0.211, 0.136, 4],
  [0.105, 0.095, 0.103, 4],
  [0.524, 0.272, 0.116, 4],
  [0.268, 0.292, 0.23, 4],
  [0.57, 0.41, 0.263, 4],
  [0.193, 0.111, 0.162, 4],
  [0.135, 0.206, 0.22, 4],
  [0.633, 0.487, 0.372, 4],
  [0.28, 0.281, 0.295, 4],
]
export const clothDye = (outfit: number) => colours[Math.floor(outfit / 4) % colours.length]
export const wrapDye = (outfit: number) => (outfit >= 48 ? colours[(outfit % 4) * 2] : clothDye(outfit))
export function dye(m: Model, paint: Paint, brightness = 1) {
  const c = m.colors
  for (let i = 0; i < c.length; i += 4) {
    // Tint the woven cloth only. Keep shadows, belt, eyes and skin.
    if (c[i + 3] !== 4 || c[i] + c[i + 1] + c[i + 2] < 0.24) continue
    const v = brightness * Math.min(1.36, (c[i] + c[i + 1] + c[i + 2]) / 0.63)
    for (let k = 0; k < 3; k++) c[i + k] = paint[k]! * v
  }
  // Cover the dark lining visible behind the face wrap.
  drape(
    m,
    shade(paint, 0.85),
    [
      [-0.062, 0.137, 0.052, -0.139],
      [-0.012, 0.152, 0.071, -0.138],
      [0.074, 0.128, 0.085, -0.116],
      [0.135, 0.12, 0.09, -0.111],
      [0.176, 0.118, 0.083, -0.105],
      [0.212, 0.105, 0.066, -0.108],
      [0.24, 0.081, 0.062, -0.079],
      [0.255, 0.051, 0.046, -0.034],
    ],
    0.047,
    24,
  )
  return m
}

// A divided riding coat follows the two legs independently. Each half is
// pleated, flares away from the shin and carries two woven border stripes.
export const hemLength = (outfit: number) => [0.57, 0.68, 0.537, 0.605][outfit % 4]
export const braid = (outfit: number): Paint =>
  outfit >= 48 ? [0.85, 0.59, 0.23, 4] : [0.75, 0.64, 0.49, 4]
export function ridingCoat(outfit: number, s: number) {
  const m = new Model(),
    c = clothDye(outfit)
  drape(
    m,
    c,
    [
      // Tuck the upper fold inside the skirt so it cannot poke back
      // through the pleats when the knee is straight.
      [-thigh, 0.113, 0.127, -0.009, s * 0.02],
      [-0.358, 0.136, 0.158, -0.012, s * 0.018],
      [-0.24, 0.126, 0.15, -0.013, s * 0.016],
      [-0.15, 0.124, 0.15, -0.006, s * 0.01],
      [-0.04, 0.115, 0.14, -0.008],
      [0.045, 0.084, 0.105],
    ],
    0.047,
    24,
  )
  m.oval(c, s * 0.018, -thigh, -0.009, 0.119, 0.134, 0.133, 22)
  return m
}
export function gaiter(outfit: number, s: number) {
  const m = new Model()
  drape(
    m,
    shade(clothDye(outfit), 0.51),
    [
      [-0.405, 0.059, 0.062],
      [-0.34, 0.071, 0.078],
      [-0.243, 0.08, 0.087, -0.01],
      [-0.185, 0.088, 0.093, -0.013],
      [-0.1, 0.083, 0.089],
      [0.043, 0.081, 0.082],
    ],
    0.035,
  )
  const h = hemLength(outfit) - thigh
  const profile = (y: number, lift = 0): [number, number, number, number, number] => {
    const t = Math.max(0, -y / h)
    return [
      y,
      0.14 + 0.024 * t + lift,
      0.158 + 0.029 * t + lift,
      -0.009 - 0.02 * t,
      s * (0.02 + 0.003 * t),
    ]
  }
  drape(
    m,
    clothDye(outfit),
    [profile(-h), profile(-h * 0.75), profile(0), [0.06, 0.111, 0.126, -0.01, s * 0.018]],
    0.045,
    24,
  )
  drape(
    m,
    shade(wrapDye(outfit), 0.61),
    [profile(-h - 0.002, 0.006), profile(-h + 0.045, 0.01)],
    0.04,
    24,
  )
  for (const a of [0.007, 0.032])
    drape(m, braid(outfit), [profile(-h + a, 0.013), profile(-h + a + 0.006, 0.014)], 0.037, 24)
  for (let k = 0; k < 4; k++) {
    const y = -0.39 + 0.039 * k,
      w = 0.074 + 0.005 * k
    drape(
      m,
      shade(belt, 0.75 + 0.07 * k),
      [
        [y, w, w, -0.005],
        [y + 0.026, w + 0.003, w + 0.003, -0.005],
      ],
      0.022,
      14,
      0.009,
    )
  }
  return m
}
export function linenSleeve(outfit: number, s: number, lower: boolean) {
  const m = new Model(),
    c = clothDye(outfit),
    trim = braid(outfit)
  if (!lower) {
    drape(
      m,
      c,
      [
        [-0.356, 0.075, 0.072],
        [-0.298, 0.083, 0.081],
        [-0.253, 0.091, 0.093],
        [-0.16, 0.084, 0.09],
        [-0.08, 0.098, 0.101],
        [0.005, 0.103, 0.118],
        [0.047, 0.084, 0.097],
        [0.076, 0.034, 0.072],
      ],
      0.046,
    )
    if (outfit % 2) {
      drape(
        m,
        wrapDye(outfit),
        [
          [-0.179, 0.093, 0.105],
          [-0.128, 0.1, 0.101],
        ],
        0.027,
        18,
        -s * 0.023,
      )
      drape(
        m,
        trim,
        [
          [-0.159, 0.1, 0.108],
          [-0.151, 0.101, 0.108],
        ],
        0.027,
        18,
        -s * 0.023,
      )
    }
  } else {
    drape(
      m,
      c,
      [
        [-0.274, 0.064, 0.066],
        [-0.235, 0.071, 0.07],
        [-0.196, 0.082, 0.086],
        [-0.14, 0.075, 0.072],
        [-0.07, 0.084, 0.083],
        [0.025, 0.067, 0.074],
      ],
      0.047,
    )
    drape(
      m,
      shade(wrapDye(outfit), 0.69),
      [
        [-0.268, 0.069, 0.071],
        [-0.212, 0.081, 0.084],
      ],
      0.026,
    )
    for (const a of [0, 1]) {
      const y = -0.266 + 0.04 * a,
        w = 0.073 + 0.009 * a
      drape(
        m,
        trim,
        [
          [y, w, w + 0.002],
          [y + 0.008, w + 0.002, w + 0.003],
        ],
        0.026,
      )
    }
    m.oval(carbon, 0, -0.313, 0.006, 0.044, 0.08, 0.048, 12)
    for (let k = 0; k < 4; k++) m.box(belt, 0, -0.348 + 0.02 * k, 0.021, 0.079, 0.02, 0.062, 0.01)
    m.oval(carbon, -s * 0.032, -0.297, 0.029, 0.023, 0.037, 0.03)
    m.oval(brass, s * 0.077, -0.241, 0, 0.006, 0.011, 0.011)
  }
  return m
}
