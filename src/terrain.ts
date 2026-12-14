// One world unit = one metre. The same samples drive collision, light and mesh.
export const SIZE = 1536,
  N = SIZE + 1,
  STEP = 1.25,
  HALF = (SIZE * STEP) / 2
export const LIMIT = 660
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const rand = (seed: number) => () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}

function makeNoise(seed: number) {
  const random = rand(seed)
  const values = Float32Array.from({ length: 65536 }, () => random() * 2 - 1)
  return function noise(x: number, z: number) {
    const a = Math.floor(x),
      b = Math.floor(z),
      u = smooth(x - a),
      v = smooth(z - b)
    const l = a & 255,
      r = (a + 1) & 255,
      i = (b & 255) << 8,
      j = ((b + 1) & 255) << 8
    return mix(mix(values[i + l], values[i + r], u), mix(values[j + l], values[j + r], u), v)
  }
}

// Rounded troughs, sharp wind-swept crests. Distort two crossing dune trains.
function ridge(t: number) {
  return 1 - Math.sqrt(0.50007 - 0.5 * Math.cos(t))
}
function dune(x: number, z: number, noise: ReturnType<typeof makeNoise>) {
  const a = noise(x * 0.004 + 19, z * 0.004),
    b = noise(x * 0.008, z * 0.008 + 5)
  const warp = a * 1.95 + b * 0.73 + 0.24 * noise(x * 0.019, z * 0.019)
  const longitudinal = ridge(x * 0.039 - z * 0.024 + warp + 0.5)
  const cross = ridge(z * 0.051 + x * 0.021 - warp * 1.6 + 2.3)
  const small = ridge(x * 0.106 - z * 0.065 + b * 2 + a * 4)
  return (
    23 * noise(x * 0.0027 + 41, z * 0.0027) +
    8 * a +
    6 * b +
    longitudinal * (25 + b * 9) +
    cross * (11 - a * 7) +
    1.6 * small
  )
}

export class Terrain {
  height = new Float32Array(N * N)
  // R = direct sunlight, G = shelter, B = exposed sandstone
  light = new Uint8Array(N * N * 4)
  private noise: ReturnType<typeof makeNoise>
  constructor(seed = 7109) {
    this.noise = makeNoise(seed)
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        this.height[j * N + i] = dune(i * STEP - HALF, j * STEP - HALF, this.noise)
      }
    // Grouped sandstone massifs, with smaller satellite pinnacles.
    const mesas = [
      [310, 465, 126, 118, 118],
      [222, 456, 44, 70, 136],
      [154, 465, 26, 34, 80],
      [366, 390, 72, 75, 53],
      [130, 495, 76, 70, 68],
      [111, 445, 10, 15, 89],
      [85, 459, 7, 17, 64],
      [445, 493, 110, 100, 116],
      [-515, 550, 130, 78, 90],
      [-365, 543, 44, 68, 63],
      [-590, 460, 58, 67, 110],
      [-220, 705, 148, 92, 50],
      [130, 860, 220, 75, 94],
      [42, 790, 26, 33, 110],
      [-70, 635, 22, 40, 65],
      [-270, -210, 90, 90, 84],
      [-190, -222, 26, 22, 56],
      [185, -510, 125, 122, 76],
      [148, -483, 63, 74, 121],
      [81, -467, 20, 26, 99],
      [302, -492, 24, 35, 54],
      [412, -385, 81, 71, 62],
      [635, -35, 155, 92, 73],
      [580, 14, 57, 49, 99],
      [531, 50, 16, 18, 67],
      [-717, 62, 120, 132, 43],
      [-654, 27, 62, 75, 68],
      [-630, -47, 18, 22, 100],
      [-609, -32, 9, 17, 92],
      [-518, -470, 118, 91, 58],
      [-488, -489, 48, 47, 113],
      [-490, -402, 12, 23, 80],
      [787, -521, 78, 124, 132],
      [820, 297, 110, 96, 148],
    ]
    for (const m of mesas) this.rock(...(m as [number, number, number, number, number]))
    // Break up the base of each cliff with fallen slabs.
    const dice = rand(633)
    for (const [x, z, rx, rz] of mesas) {
      for (let i = 0; i < 28; i++) {
        const r = 1.13 + dice() * 0.67,
          a = dice() * Math.PI * 2
        const px = x + Math.cos(a) * rx * r,
          pz = z + Math.sin(a) * rz * r
        const width = 3 + dice() ** 2 * 12
        const level = this.sample(px, pz)
        if (level < 38) this.rock(px, pz, width, width * (0.55 + dice()), level + width * 0.86 + 4)
      }
    }
    for (let z = 32; z < N - 32; z++)
      for (let x = 32; x < N - 32; x++) {
        const k = z * N + x,
          h = this.height
        let shade = 0
        for (const d of [6, 30]) {
          shade +=
            (Math.max(0, h[k + d] - h[k]) +
              Math.max(0, h[k - d] - h[k]) +
              Math.max(0, h[k + d * N] - h[k]) +
              Math.max(0, h[k - d * N] - h[k])) /
            d
        }
        this.light[k * 4 + 1] = clamp(shade * 0.11) * 255
      }
  }
  private rock(x0: number, z0: number, rx: number, rz: number, top: number) {
    const noise = this.noise
    const cell = (v: number) => clamp(Math.floor((v + HALF) / STEP), 0, SIZE)
    for (let j = cell(z0 - rz * 1.8); j <= cell(z0 + rz * 1.8); j++) {
      for (let i = cell(x0 - rx * 1.8); i <= cell(x0 + rx * 1.8); i++) {
        const k = j * N + i,
          x = i * STEP - HALF,
          z = j * STEP - HALF
        const a = noise(x * 0.034, z * 0.034),
          b = noise(x * 0.096, z * 0.096),
          c = noise(x * 0.24, z * 0.24)
        const u = Math.abs((x - x0) / rx),
          v = Math.abs((z - z0) / rz)
        const r = Math.pow(u ** 3 + v ** 3, 1 / 3) + 0.19 * a + 0.094 * b + 0.045 * c
        const edge = clamp((1.04 - r) * 3.7)
        const h =
          top * (1.08 - 0.055 * u - 0.081 * a - 0.056 * b + 0.04 * c) * (0.32 + 0.68 * smooth(edge)) +
          Math.min(0.32, 1 - r) * 37 -
          14
        if (h > this.height[k]) {
          this.light[4 * k + 2] = 255 * clamp((h - this.height[k]) * 0.34)
          this.height[k] = h
        }
      }
    }
  }
  // Sweep each diagonal from the sun. The skyline falls by one row's
  // vertical light travel each iteration. Sun azimuth is fixed at atan(-1/2).
  illuminate(angle: number) {
    const drop = STEP * Math.sqrt(1.25) * Math.tan(angle)
    const horizon = new Float32Array(N).fill(-1000)
    for (let j = SIZE; j >= 0; j--) {
      for (let i = SIZE; i >= 0; i--) {
        const k = j * N + i
        const shade = i > 0 ? horizon[i - (j & 1)] - drop : -1000
        horizon[i] = Math.max(this.height[k], shade)
        this.light[4 * k] = 255 * clamp(0.84 + (this.height[k] - shade) / 1.5)
      }
    }
  }
  sample(x: number, z: number) {
    const u = clamp((x + HALF) / STEP, 0, SIZE - 0.001),
      v = clamp((z + HALF) / STEP, 0, SIZE - 0.001)
    const i = Math.floor(u),
      j = Math.floor(v),
      k = i + j * N,
      h = this.height
    return mix(mix(h[k], h[k + 1], u - i), mix(h[k + N], h[k + N + 1], u - i), v - j)
  }
}
