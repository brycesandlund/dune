import { clamp, rand, smooth } from './geography.ts'

// Body-space units are mouth radii. +Z runs down the gullet. A continuous
// cross-section turns back on itself over the lip and down the outer hide.
function buffers() {
  return { positions: [] as number[], colors: [] as number[], indices: [] as number[] }
}

let plates: Float32Array | undefined
let rim: Float32Array, shoulder: Float32Array
const samples = 320
const tau = Math.PI * 2
function fold(a: number) {
  return (
    0.028 * Math.sin(5 * a + 0.4) +
    0.025 * Math.sin(9 * a + 1) +
    0.018 * Math.cos(17 * a) +
    0.01 * Math.cos(33 * a)
  )
}
function lipEdge(a: number) {
  return (
    0.088 * Math.sin(5 * a + 0.4) +
    0.047 * Math.sin(9 * a + 1) +
    0.033 * Math.cos(23 * a) +
    0.014 * Math.sin(37 * a)
  )
}

export function carapace() {
  const mesh = buffers()
  const { positions, colors, indices } = mesh
  const random = rand(42951)
  const n = samples
  function join(k: number, count: number) {
    const next = k + 1 - Number(k % count === count - 1) * count
    indices.push(k - count, next - count, k, k, next - count, next)
  }
  function ring(d: number, radius: number, kind: number, tone: number, groove = 0) {
    const start = positions.length / 3
    // Material-space hinge weights run from the throat, over the curled
    // lip, to the first rigid plates. Each ring keeps the same neighbours
    // throughout the bite, even where a scallop extends past the next ring.
    const hinge = kind === 1 ? 1 - smooth(clamp((d - 0.13) / 0.64)) : 1 - clamp((radius - 0.805) / 0.2)
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n
      const ridge = fold(a + 0.09 * d)
      const flute = 0.5 + 0.5 * Math.cos(41 * a + 0.72 * Math.sin(9 * a) + 0.17 * d)
      const edge = lipEdge(a)
      const lip = Math.exp(-Math.abs(d) * 1.55)
      const r = radius * (1 + ridge * (0.44 + 0.56 * lip) + 0.023 * flute + 0.009 * (random() - 0.5))
      const z =
        d -
        edge * lip +
        0.064 * Math.sin(4 * a + d * 1.8) * (1 - lip) +
        groove * 0.016 * Math.sin(a * 52)
      positions.push(r * Math.cos(a), r * Math.sin(a), z)
      colors.push(
        kind,
        tone * (0.77 + 0.21 * flute + 0.09 * random()),
        ridge,
        d > 0.235 && kind === 0 ? 0 : hinge,
      )
      if (start) join(start + i, n)
    }
  }
  // Throat folds occlude one another toward the vanishing point.
  ring(4.5, 0.001, 1, 0)
  for (let i = 16; i >= 0; i--) {
    const d = 0.22 + i * 0.212
    const r = 0.747 * Math.exp(-0.38 * d)
    ring(d + 0.164, r * 1.05, 1, 0.46)
    ring(d + 0.078, r * 0.92, 1, 0.98)
    ring(d, r, 1, 0.68)
  }
  ring(0.135, 0.745, 1, 0.65)
  ring(0.04, 0.762, 1, 1)
  ring(-0.015, 0.805, 0, 0.65)
  ring(-0.033, 0.816, 0, 1.02, 1)
  ring(-0.045, 0.833, 0, 0.63, 1)
  ring(-0.054, 0.841, 0, 1.42, 1)
  ring(-0.033, 0.85, 0, 0.91, 1)
  ring(-0.014, 0.856, 0, 0.34, 1)
  ring(-0.025, 0.864, 0, 1.38, 1)
  ring(-0.023, 0.898, 0, 1.17)
  ring(0.018, 0.924, 0, 0.72)
  ring(0.027, 0.935, 0, 1.43)
  ring(0.045, 0.949, 0, 1.07, 1)
  ring(0.079, 0.956, 0, 0.42, 1)
  ring(0.099, 0.962, 0, 1.18, 1)
  ring(0.127, 0.99, 0, 1.11)
  rim = new Float32Array(positions.slice(-3 * n))
  ring(0.235, 1.005, 0, 0.75)
  shoulder = new Float32Array(positions.slice(-3 * n))
  // Interleaved mineral scutes with a recessed flexible seam.
  for (let i = 0; i < 27; i++) {
    const d = 0.24 + i * 0.357
    const r = (1.035 + 0.052 * Math.sin(d * 1.43)) * (1 - Math.max(0, d - 6) * 0.23)
    ring(d + 0.009, r * 0.954, 0, 0.29, 1)
    ring(d + 0.042, r * 0.96, 0, 0.53, 1)
    ring(d + 0.059, r * 0.996, 0, 1.26, 1)
    ring(d + 0.089, r, 0, 1.42, 1)
    if (i === 0) plates = new Float32Array(positions.slice(-3 * samples))
    ring(d + 0.213, r * 0.997, 0, 1)
    ring(d + 0.29, r * 0.989, 0, 0.78)
    ring(d + 0.316, r * 1.007, 0, 1.17, 1)
    ring(d + 0.344, r * 0.974, 0, 0.36, 1)
  }
  // Tapered, hooked mineral teeth in staggered ranks. Each is swept along
  // a curved centreline with a flattened cutting edge and a buried root.
  const sides = 5
  for (let row = 0; row < 10; row++) {
    const count = row < 2 ? 186 : 143 - row * 7
    for (let i = 0; i < count; i++) {
      const a = (tau * (i + random() * 0.66)) / count + row * 0.457
      const depth = 0.086 + row * 0.158 + random() * 0.058
      const root = (row === 0 ? 0.789 : 0.78 * Math.exp(-depth * 0.37)) * (1 + fold(a + 0.09 * depth))
      const length =
        root * (0.12 + 0.37 * random() + 0.052 * Math.sin(11 * a + row) + 0.041 * Math.cos(27 * a))
      const width = root * (0.013 + 0.014 * random()) * (row < 2 ? 1 : 1.32)
      const skew = (random() - 0.5) * 0.135 + 0.033 * Math.sin(13 * a + row)
      const hue = 0.66 + 0.39 * random()
      const edge = lipEdge(a)
      const z = depth - edge * Math.exp(-depth * 1.55)
      for (const t of [0, 0.32, 0.69, 1]) {
        const theta = a + t * skew
        const h = root - length * (t * 0.74 + t * t * 0.26)
        const b = width * (1 - 0.986 * t)
        for (let j = 0; j < sides; j++) {
          const f = (tau * j) / sides
          const u = b * Math.sin(f)
          positions.push(
            h * Math.cos(theta) - u * Math.sin(theta),
            h * Math.sin(theta) + u * Math.cos(theta),
            z + length * t * (0.54 * t - 0.41) + b * Math.cos(f) * 1.6,
          )
          colors.push(2, hue * (0.78 + 0.43 * t), t, 1 - smooth(clamp((depth - 0.13) / 0.64)))
          if (t) {
            const k = positions.length / 3 - 1
            const next = k + 1 - (j === sides - 1 ? sides : 0)
            indices.push(k - sides, next - sides, k, k, next - sides, next)
          }
        }
      }
    }
  }
  return mesh
}

// A single draw for the heavy sheets, rim spills and individual grains.
// The forward charge has a separate depth-sorted plume in plume.ts.
export const gritCount = 4670
export function ejecta() {
  const mesh = buffers(),
    random = rand(973)
  function particles(kind: number, count: number) {
    for (let i = 0; i < count; i++) {
      const k = mesh.positions.length / 3
      const seed = [random(), random(), random(), kind]
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          mesh.positions.push(u, v, randomSeed(i + kind * 137))
          mesh.colors.push(...seed)
        }
      mesh.indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
  }
  particles(3, 440) // rim
  // One axis follows the launch edge and the other follows time of flight.
  function sheet(kind: number, side: number, layer: number, steps: number, lanes: number) {
    for (let j = 0; j <= steps; j++) {
      for (let i = 0; i <= lanes; i++) {
        const k = mesh.positions.length / 3
        mesh.positions.push(i / lanes, j / steps, side)
        mesh.colors.push(layer, 0, 0, kind)
        if (i && j) {
          const prev = k - lanes - 1
          mesh.indices.push(prev - 1, prev, k, k, k - 1, prev - 1)
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 5; layer++) sheet(4, side, layer / 4, 72, 36)
  }
  // Loose sand slipping off the crown and down the shoulders.
  for (const side of [-1, 1]) sheet(7, side, 0, 28, 80)
  particles(6, 680) // fine sand stripped off the rolling sheets
  particles(5, 18000) // spray breaking free
  particles(2, gritCount) // grit and grains at the eye
  return mesh
}
function randomSeed(index: number) {
  return (index * 0.618033989) % 1
}

// Sample the very same collar used by the renderer. The rider stands
// between adjacent scutes. Keep this transform with leviathan.vert.glsl.
export function hookPoint(angle: number, age: number, r: number, lift: number, bow = 0, anchor = false) {
  if (!plates) carapace()
  // The lines bite into the next live ring, ahead of the rider's
  // feet. Keep the ropes shorter on the giants by using the shoulder.
  const lip = anchor && r <= 36
  const ring = anchor ? (lip ? rim : shoulder) : plates!
  const station = anchor ? (lip ? 0.127 : 0.235) : 0.329
  const t = age * Math.sqrt(19 / r)
  const index =
    ((angle - r * 0.47 - 0.067 * Math.sin(t * 1.7 - station * 2) - 0.056 * station) * samples) / tau
  const start = Math.floor(index)
  function point(i: number) {
    const k = 3 * (((i % samples) + samples) % samples)
    const x = ring[k],
      y = ring[k + 1],
      d = ring[k + 2]
    const wave = Math.sin(d * 5 - t * 4.1 + y * 1.7)
    const ease = (t: number) => smooth(clamp(t))
    const collar = 1 - ease((d - 0.03) / 1.77)
    const gape = ease(Math.max(0, Math.min(1, (lift - 0.31) / 0.67)))
    const radius = (1 - (0.28 * (1 - gape) + 0.026 * wave) * collar) * (1 + 0.036 * wave * (1 - collar))
    const twist = r * 0.47 + 0.067 * Math.sin(t * 1.7 - d * 2) + 0.056 * d
    const c = Math.cos(twist),
      s = Math.sin(twist)
    const u = (x * c - y * s) * radius + ease((d - 0.35) / 3.65) * 0.66 * Math.sin(d * 0.88 - 1.1 * t)
    const excess = Math.max(0, Math.abs(u) - 0.72)
    const bend = excess / (0.24 - 0.38 / r)
    const across = excess === 0 ? u : Math.sign(u) * (0.72 + excess / (1 + bend ** 4) ** 0.25)
    const high =
      (y * c + x * s) * radius +
      0.025 * Math.sin(t * 2.4 + d) -
      d * (0.05 + 0.36 * ease((d - 0.32) / 3.68))
    const aft = d + 0.023 * wave - 0.329
    return [
      across,
      high * Math.cos(bow) - aft * Math.sin(bow),
      0.329 + aft * Math.cos(bow) + high * Math.sin(bow),
    ]
  }
  const a = point(start),
    b = point(start + 1)
  return a.map((v, i) => r * (v + (b[i] - v) * (index - start)))
}
