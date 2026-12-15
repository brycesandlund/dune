// One world unit = one metre. The same samples drive collision, light and mesh.
// The window moves on tile boundaries. Keep a halo for shelter, normals
// and crest refinement so a tile never depends on its place in the window.
export const TILE = 128,
  RADIUS = 7,
  HALO = 32
export const SIZE = 2 * (RADIUS * TILE + HALO),
  N = SIZE + 1,
  STEP = 1.25,
  HALF = (SIZE * STEP) / 2
export const LANES = 3 * SIZE + 1
export const METRES = TILE * STEP

export function cellSeed(seed: number, x: number, z: number) {
  let n = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(z, 0x85ebca77)
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return n ^ (n >>> 16)
}
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => t * t * (3 - 2 * t)
export const rand = (seed: number) => () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
  return seed / 4294967296
}

export function noiseSeed(seed: number) {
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
  return 1 - Math.sqrt(0.50019 - 0.5 * Math.cos(t))
}
function dune(x: number, z: number, noise: ReturnType<typeof noiseSeed>) {
  const a = noise(x * 0.004 + 19, z * 0.004),
    b = noise(x * 0.008, z * 0.008 + 5)
  const warp = a * 1.95 + b * 0.73 + 0.24 * noise(x * 0.019, z * 0.019)
  const longitudinal = ridge(x * 0.039 - z * 0.024 + warp + 0.5)
  const cross = ridge(z * 0.051 + x * 0.021 - warp * 1.6 + 2.3)
  const small = ridge(x * 0.106 - z * 0.065 + b * 2 + a * 4)
  // Wind scallops and asymmetric lobe edges break up long planar slopes.
  const furrows = noise((x * 0.84 - z * 0.53) * 0.087, (z * 0.84 + x * 0.53) * 0.031)
  const lobe = noise(x * 0.036 + 4, z * 0.036 + furrows * 0.14)
  return (
    0.39 * furrows +
    1.23 * lobe +
    23 * noise(x * 0.0027 + 41, z * 0.0027) +
    8 * a +
    6 * b +
    longitudinal * (25 + b * 9) +
    cross * (11 - a * 7) +
    1.6 * small
  )
}

type Rock = [number, number, number, number, number]
// Grouped sandstone massifs, with smaller satellite pinnacles.
const start: Rock[] = [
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

// A massif belongs to a fixed 640 m cell, even when only its outlying
// stones reach this window. Keep the original approach to the starting ridge.
function formations(seed: number, cx: number, cz: number) {
  const rocks = start.slice()
  const reach = HALF + 480
  for (let j = Math.floor((cz - reach) / 640); j <= Math.floor((cz + reach) / 640); j++)
    for (let i = Math.floor((cx - reach) / 640); i <= Math.floor((cx + reach) / 640); i++) {
      const dice = rand(cellSeed(seed, i, j))
      if (dice() < 0.24) continue
      const x = (i + 0.14 + 0.72 * dice()) * 640,
        z = (j + 0.14 + 0.72 * dice()) * 640
      if (Math.max(Math.abs(x), Math.abs(z)) < 1120) continue
      const angle = dice() * Math.PI,
        count = 3 + Math.floor(dice() * 6)
      const scale = 0.55 + 0.62 * dice()
      for (let n = 0; n < count; n++) {
        const d = (n / (count - 1) - 0.5) * 300
        const width = scale * (22 + 65 * dice())
        rocks.push([
          x + d * Math.cos(angle) + dice() * 64 - 32,
          z + d * Math.sin(angle) + dice() * 64 - 32,
          width,
          width * (0.55 + 0.65 * dice()),
          scale * (52 + 85 * dice()),
        ])
      }
    }
  return rocks
}

export interface Field {
  cx: number
  cz: number
  height: Float32Array
  light: Uint8Array
  shadows: Uint8Array
}
interface Rect {
  left: number
  right: number
  bottom: number
  top: number
}

export class Terrain implements Field {
  cx = 0
  cz = 0
  height!: Float32Array
  light!: Uint8Array
  shadows!: Uint8Array
  private noise: ReturnType<typeof noiseSeed>
  readonly seed: number
  constructor(seed = 7109, field?: Field) {
    this.seed = seed
    this.noise = noiseSeed(seed)
    if (field) this.install(field)
    else this.shift(0, 0)
  }
  install({ cx, cz, height, light, shadows }: Field) {
    this.cx = cx
    this.cz = cz
    this.height = height
    this.light = light
    this.shadows = shadows
  }
  // Copy the overlap exactly, and rasterize only the newly exposed strips.
  shift(cx: number, cz: number) {
    if (cx % METRES !== 0 || cz % METRES !== 0)
      throw new Error('Terrain windows must align with the tile grid')
    const dx = (cx - this.cx) / STEP,
      dz = (cz - this.cz) / STEP
    const height = new Float32Array(N * N),
      light = new Uint8Array(N * N * 4)
    const left = Math.max(0, -dx),
      right = Math.min(N, N - dx)
    const bottom = Math.max(0, -dz),
      top = Math.min(N, N - dz)
    let strips: Rect[]
    if (!this.height || left >= right || bottom >= top) {
      strips = [{ left: 0, right: N, bottom: 0, top: N }]
    } else {
      for (let j = bottom; j < top; j++) {
        const k = j * N + left,
          src = k + dz * N + dx
        height.set(this.height.subarray(src, src + right - left), k)
        light.set(this.light.subarray(src * 4, (src + right - left) * 4), k * 4)
      }
      strips = [
        { left: 0, right: N, bottom: 0, top: bottom },
        { left: 0, right: N, bottom: top, top: N },
        { left: 0, right: left, bottom, top },
        { left: right, right: N, bottom, top },
      ].filter((r) => r.left < r.right && r.bottom < r.top)
    }
    this.install({ cx, cz, height, light, shadows: new Uint8Array(LANES * N) })
    const rocks = formations(this.seed, cx, cz)
    for (const rect of strips) {
      for (let j = rect.bottom; j < rect.top; j++)
        for (let i = rect.left; i < rect.right; i++)
          height[j * N + i] = this.sand(cx + i * STEP - HALF, cz + j * STEP - HALF)
      for (const rock of rocks) this.rock(rect, ...rock)
      // Sample the unmodified sand for rubble placement. Sampling a clipped
      // or partially built neighbour here would make the travel path matter.
      for (const [x, z, rx, rz] of rocks) {
        if (Math.abs(x - cx) > HALF + rx * 1.8 + 30 || Math.abs(z - cz) > HALF + rz * 1.8 + 30) continue
        const dice = rand(cellSeed(this.seed, Math.round(x), Math.round(z)))
        for (let i = 0; i < 28; i++) {
          const r = 1.13 + dice() * 0.67,
            a = dice() * Math.PI * 2
          const px = x + Math.cos(a) * rx * r,
            pz = z + Math.sin(a) * rz * r
          const width = 3 + dice() ** 2 * 12
          const level = this.sand(px, pz)
          if (level < 38)
            this.rock(rect, px, pz, width, width * (0.55 + dice()), level + width * 0.86 + 4)
        }
      }
    }
    // Clear copied shelter values outside the valid area, where some
    // neighbours no longer exist. A cold build and a shift must agree.
    for (let z = 0; z < N; z++) {
      const margin = z < HALO || z >= N - HALO ? N : HALO
      for (let x = 0; x < margin; x++) light[4 * (z * N + x) + 1] = 0
      if (margin === N) continue
      for (let x = N - HALO; x < N; x++) light[4 * (z * N + x) + 1] = 0
      for (let x = HALO; x < N - HALO; x++) {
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
  }
  sand(x: number, z: number) {
    return dune(x, z, this.noise)
  }
  private rock(rect: Rect, x0: number, z0: number, rx: number, rz: number, top: number) {
    const noise = this.noise
    const cell = (v: number) => Math.floor((v + HALF) / STEP)
    const left = Math.max(rect.left, cell(x0 - this.cx - rx * 1.8)),
      right = Math.min(rect.right - 1, cell(x0 - this.cx + rx * 1.8))
    if (left > right) return
    const bottom = Math.max(rect.bottom, cell(z0 - this.cz - rz * 1.8)),
      upper = Math.min(rect.top - 1, cell(z0 - this.cz + rz * 1.8))
    for (let j = bottom; j <= upper; j++) {
      for (let i = left; i <= right; i++) {
        const k = j * N + i,
          x = this.cx + i * STEP - HALF,
          z = this.cz + j * STEP - HALF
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
  // Light-space scan lines. For sun azimuth atan(-1/2), 2*x+z stays
  // constant along the entire ray. Keep both half-cell lanes all the way
  // to the shader instead of resampling them onto a square ground grid.
  illuminate(angle: number) {
    const stride = STEP * Math.sqrt(1.25)
    const drop = stride * Math.tan(angle)
    const horizon = new Float32Array(LANES).fill(-1000)
    const source = new Uint16Array(LANES)
    const row = new Float32Array(LANES)
    const h = this.height
    for (let j = SIZE; j >= 0; j--) {
      const end = j + 2 * SIZE
      for (let lane = j; lane <= end; lane++) {
        const half = lane - j,
          k = j * N + (half >> 1)
        let y = h[k]
        if (half & 1) {
          // Cubic half-step on smooth dunes; keep sharp rocks monotone.
          y = (y + h[k + 1]) * 0.5
          if (half > 1 && half < 2 * SIZE - 1 && !this.light[k * 4 + 2] && !this.light[k * 4 + 6])
            y += (2 * y - h[k - 1] - h[k + 2]) * 0.0625
        }
        const blocker = horizon[lane] - drop
        const distance = Math.max(0, source[lane] - j) * stride
        // Project the solar disc onto the receiver. A nearby contact edge
        // stays defined while a faraway mesa casts a wider penumbra.
        const softness = 0.24 + distance * 0.011
        row[lane] = smooth(clamp(0.82 + (y - blocker) / (2 * softness)))
        if (y >= blocker) {
          source[lane] = j
          horizon[lane] = y
        } else horizon[lane] = blocker
      }
      const offset = j * LANES
      for (let lane = j; lane <= end; lane++) {
        const left = Math.max(j, lane - 1),
          right = Math.min(end, lane + 1)
        this.shadows[offset + lane] = Math.round(
          255 * (0.25 * (row[left] + row[right]) + 0.5 * row[lane]),
        )
      }
    }
  }
  rockAt(x: number, z: number) {
    const i = Math.round((x - this.cx + HALF) / STEP),
      j = Math.round((z - this.cz + HALF) / STEP)
    return this.light[(i + j * N) * 4 + 2]
  }
  sample(x: number, z: number) {
    const u = clamp((x - this.cx + HALF) / STEP, 0, SIZE - 0.001),
      v = clamp((z - this.cz + HALF) / STEP, 0, SIZE - 0.001)
    const i = Math.floor(u),
      j = Math.floor(v),
      k = i + j * N,
      h = this.height
    // Follow the continuous sand profile at crests, preserving the height
    // field at shared grid vertices and where exposed rock displaces the sand.
    if (
      (u !== i || v !== j) &&
      !this.light[k * 4 + 2] &&
      !this.light[(k + 1) * 4 + 2] &&
      !this.light[(k + N) * 4 + 2] &&
      !this.light[(k + N + 1) * 4 + 2]
    ) {
      return this.sand(x, z)
    }
    return mix(mix(h[k], h[k + 1], u - i), mix(h[k + N], h[k + N + 1], u - i), v - j)
  }
}
