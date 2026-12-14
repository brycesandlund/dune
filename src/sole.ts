import { clamp, smooth, noiseSeed, mix } from './terrain.ts'

// The local raster is aligned with the sunlight. Positive v points toward the
// sun. With a fixed solar bearing we can cache the horizon for any elevation.
const size = 192,
  spacing = 0.5 / size,
  cosine = 2 / Math.sqrt(5),
  sine = cosine / 2
export const exposureLife = 32
export const trailCapacity = 32
const noise = noiseSeed(3993)
const soft = (x: number) => smooth(clamp(x))
// Loose sand retains the pressure distribution of the boot more readily
// than the shape of individual lugs. Coordinates are metres in sole space.
function sole(x: number, z: number, n: number, grain: number, force: number, downhill: number) {
  const outer = x + 0.009 * Math.sin(21 * z - 0.35)
  const waist = Math.exp(-(((z + 0.035) / 0.042) ** 2))
  const width = 0.072 - 0.009 * waist - 0.008 * soft(-z * 12)
  const side = (outer - 0.008 * waist) / width
  const end = (z - clamp(z, -0.096, 0.087)) / 0.068
  const edge = (Math.hypot(side, end) - 1) * width + 0.006 * n + 0.0012 * grain
  const pressure = soft((0.013 - edge) / 0.052)
  const heel = Math.exp(-(((z + 0.096) / 0.054) ** 2))
  const ball = Math.exp(-(((z - 0.053) / 0.075) ** 2))
  // Only a broken trace of tread survives at the bottom of the hollow.
  const tread = Math.cos(167 * (z + 0.4 * Math.abs(x)) + n * 0.95)
  const floor =
    0.022 +
    0.01 * heel +
    0.009 * ball +
    0.003 * n +
    0.0016 * tread * soft(0.55 + n) * soft((-edge - 0.006) * 48)
  const displaced = 0.0049 * Math.exp(-(((edge - 0.027) / 0.027) ** 2))
  const skirt = displaced * (0.94 + 0.6 * n + 0.17 * grain + 0.68 * downhill)
  const scuff =
    0.0016 * soft((z - 0.127) * 24) * soft((0.226 - z) * 21) * soft((0.093 - Math.abs(x)) * 15)
  return force * (skirt + scuff - pressure * floor)
}

// Settle the stamp in the worker before estimating normals and shadows.
// Exchange height between neighbours, including the underlying dune tilt.
// Only move the grains disturbed by the boot, never erode the unmarked dune.
function settle(field: Float32Array, slopeU: number, slopeV: number) {
  const delta = new Float32Array(field.length)
  function transfer(a: number, b: number, slope: number) {
    const difference = field[a] - field[b]
    const limit = spacing * (0.63 + clamp(Math.sign(difference) * slope, -0.46, 0.46))
    const flow =
      0.082 * difference + 0.136 * Math.sign(difference) * Math.max(0, Math.abs(difference) - limit)
    delta[a] -= flow
    delta[b] += flow
  }
  for (let pass = 0; pass < 10; pass++) {
    delta.fill(0)
    for (let j = 1; j < size - 2; j++)
      for (let i = 1; i < size - 2; i++) {
        const k = j * size + i
        transfer(k, k + 1, slopeU)
        transfer(k, k + size, slopeV)
      }
    for (let k = 0; k < field.length; k++) field[k] += delta[k]
  }
}

export class Stamp {
  surface = new Float32Array(size * size)
  horizons = new Float32Array(size * size)
  x: number
  z: number
  born: number
  sequence: number
  constructor(
    x: number,
    z: number,
    yaw: number,
    side: number,
    speed: number,
    born: number,
    slopeX = 0,
    slopeZ = 0,
    sequence = 0,
  ) {
    this.x = x
    this.z = z
    this.born = born
    this.sequence = sequence
    const angle = yaw + side * 0.085 + noise(x * 5, z * 5) * 0.042
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const force = clamp(0.8 + speed * 0.067 + noise(x, z) * 0.115, 0.76, 1.32)
    // Compress the horizontal projection of a sole on steep slopes.
    const factor = 1 / (Math.sqrt(1 + slopeX * slopeX + slopeZ * slopeZ) + 1)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const u = (i - size / 2) * spacing,
          v = (j - size / 2) * spacing
        const dx = u * cosine - v * sine,
          dz = u * sine + v * cosine
        const tilt = (dx * slopeX + dz * slopeZ) * factor
        const px = dx + tilt * slopeX,
          pz = dz + tilt * slopeZ
        const across = (px * c - pz * s) * side,
          forward = px * s + pz * c
        if (Math.abs(across) > 0.149 || Math.abs(forward) > 0.236) continue
        const n = noise(x * 22 + dx * 25, z * 22 + dz * 25),
          grain = noise(x + dx * 163, z + dz * 163)
        const fade = soft((0.232 - Math.hypot(dx, dz)) * 25) * soft((0.149 - Math.abs(across)) * 32)
        const downhill = clamp(-10 * (dx * slopeX + dz * slopeZ), -1, 1)
        this.surface[j * size + i] = fade * sole(across, forward, n, grain, force, downhill)
      }
    settle(this.surface, slopeX * cosine + slopeZ * sine, slopeZ * cosine - slopeX * sine)
    // Cache maximum light-facing slope. Sample tightly over the tread and
    // more sparsely out to the opposite rim.
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const k = j * size + i,
          depth = this.surface[k]
        if (!depth) continue
        let high = 0
        for (let d = 2; j + d < size; d += 1 + (d >> 3)) {
          high = Math.max(high, (this.surface[k + d * size] - depth) / d)
        }
        this.horizons[k] = high / spacing
      }
  }

  read(dx: number, dz: number, result: Float32Array) {
    const a = (dx * cosine + dz * sine) / spacing + size / 2,
      b = (-dx * sine + dz * cosine) / spacing + size / 2
    const i = Math.floor(a),
      j = Math.floor(b)
    if (i < 2 || i >= size - 3 || j < 2 || j >= size - 3) return false
    const k = i + j * size
    const sample = (data: Float32Array, index: number) =>
      mix(
        mix(data[index], data[index + 1], a - i),
        mix(data[index + size], data[index + size + 1], a - i),
        b - j,
      )
    const h = sample(this.surface, k)
    if (Math.abs(h) < 0.000005) return false
    const u = (sample(this.surface, k + 1) - sample(this.surface, k - 1)) / (spacing * 2)
    const v = (sample(this.surface, k + size) - sample(this.surface, k - size)) / (spacing * 2)
    result[0] = h
    result[1] = u * cosine - v * sine
    result[2] = u * sine + v * cosine
    result[3] = sample(this.horizons, k)
    return true
  }
}
