import { basinsIn, clamp, noiseSeed, smooth } from './geography.ts'
import { cityLevel, urbanFoundation } from './landmarks.ts'
import { formations, crag } from './ranges.ts'
import type { Light } from './shadow.ts'
import { HALF, STEP, SIZE, LANES, type Terrain } from './terrain.ts'

// The distant and walkable surfaces are nested grids with the same NW-SE
// triangulation. The extra 240 m covers a streaming delay on both axes.
const scale = 8
export const distantStep = STEP * scale
export const distantRadius = 410
export const distantWidth = 2 * distantRadius + 1
const n = distantWidth,
  side = n - 1
const border = distantRadius - HALF / distantStep

// Retain the overlap in the worker. Only a strip of 16 samples has to be
// evaluated on a normal window shift, regardless of draw distance.
export class Backdrop {
  private x = Infinity
  private z = Infinity
  private bed = new Float32Array(n * n * 4)
  private spare = new Float32Array(n * n * 4)

  shift(terrain: Terrain) {
    const { seed, cx, cz } = terrain
    if (this.x === cx && this.z === cz) return this.bed
    const dx = (cx - this.x) / distantStep,
      dz = (cz - this.z) / distantStep
    const bed = this.spare
    this.spare = this.bed
    this.bed = bed
    this.x = cx
    this.z = cz
    const left = Math.max(0, -dx),
      right = Math.min(n, n - dx)
    const bottom = Math.max(0, -dz),
      top = Math.min(n, n - dz)
    const noise = noiseSeed(seed)
    const reach = distantRadius * distantStep
    const sites = basinsIn(seed, cx, cz, reach + 1520, noise)
    const rocks = formations(seed, cx, cz, sites, noise, reach)
    // Filter possible formations once per block, outside the sample loop.
    function fill(x0: number, x1: number, z0: number, z1: number) {
      for (let j = z0; j < z1; j += 32)
        for (let i = x0; i < x1; i += 32) {
          const a = Math.min(x1, i + 32),
            b = Math.min(z1, j + 32)
          const midX = cx + ((i + a) * 0.5 - distantRadius) * distantStep
          const midZ = cz + ((j + b) * 0.5 - distantRadius) * distantStep
          const w = (a - i) * distantStep * 0.5,
            h = (b - j) * distantStep * 0.5
          const near = sites.filter(
            (s) => Math.abs(s.x - midX) < s.length + w && Math.abs(s.z - midZ) < s.length + h,
          )
          const peaks = rocks.filter(
            ([x, z, rx, rz]) => Math.abs(x - midX) < rx * 1.8 + w && Math.abs(z - midZ) < rz * 1.8 + h,
          )
          for (let v = j; v < b; v++)
            for (let u = i; u < a; u++) {
              const x = cx + (u - distantRadius) * distantStep,
                z = cz + (v - distantRadius) * distantStep
              const sand = terrain.sand(x, z, undefined, near)
              let y = sand
              for (const [px, pz, rx, rz, top] of peaks)
                y = Math.max(y, crag(noise, x, z, (x - px) / rx, (z - pz) / rz, top))
              const foundation = urbanFoundation(x, z)
              const k = 4 * (u + v * n)
              bed[k] = y + (cityLevel - y) * foundation
              bed[k + 3] = Math.max(foundation, clamp((y - sand) * 0.23))
            }
        }
    }
    if (left >= right || bottom >= top) fill(0, n, 0, n)
    else {
      for (let j = bottom; j < top; j++) {
        const first = 4 * ((j + dz) * n + left + dx)
        bed.set(this.spare.subarray(first, first + 4 * (right - left)), 4 * (j * n + left))
      }
      fill(0, n, 0, bottom)
      fill(0, n, top, n)
      fill(0, left, bottom, top)
      fill(right, n, bottom, top)
    }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = 4 * (i + n * j)
        bed[k + 1] = (bed[i ? k - 4 : k] - bed[i < side ? k + 4 : k]) / (2 * distantStep)
        bed[k + 2] = (bed[j ? k - 4 * n : k] - bed[j < side ? k + 4 * n : k]) / (2 * distantStep)
      }
    return bed
  }

  // Sweep the same light-space lanes as Terrain.illuminate. The rays
  // entering the fine window already carry the height and distance of
  // their highest blocker, even if that ridge is still kilometres away.
  illuminate(light: Light) {
    return ridgeShadows(this.bed, light)
  }
}

export function ridgeShadows(bed: Float32Array, { angle, shear, swap, reverse }: Light) {
  const stride = distantStep * Math.hypot(1, shear / 2)
  const drop = stride * Math.tan(angle)
  const shadow = new Uint8Array(n * n)
  const count = 4 * side + 1
  const horizon = new Float32Array(count).fill(-10000)
  const origin = new Uint16Array(count)
  const height = new Float32Array(LANES),
    source = new Int16Array(LANES)
  const offset = (side - SIZE / scale) * (1 + Math.abs(shear) * 0.5)
  let left = LANES,
    right = -1
  function fineShift(scan: number) {
    const j = reverse ? scan : SIZE - scan
    return shear * (shear < 0 ? j - SIZE : j)
  }
  function enter(start: number, end: number, scan: number) {
    for (let i = start; i <= end; i++) {
      const lane = offset + i / scale,
        a = Math.floor(lane),
        f = lane - a
      height[i] = horizon[a] + f * (horizon[a + 1] - horizon[a]) + drop * (scan - border)
      source[i] = (origin[f < 0.5 ? a : a + 1] - border) * scale
    }
  }
  const row = new Float32Array(count)
  const step = swap ? n : 1
  for (let scan = 0; scan < n; scan++) {
    const j = reverse ? scan : side - scan,
      base = swap ? j : j * n
    const shift = shear * (shear < 0 ? j - side : j)
    const start = Math.ceil(shift),
      end = Math.floor(shift + 2 * side)
    for (let lane = start; lane <= end; lane++) {
      const x = (lane - shift) * 0.5,
        i = Math.min(side - 1, Math.floor(x))
      const k = 4 * (base + i * step)
      const y = bed[k] + (x - i) * (bed[k + 4 * step] - bed[k])
      const blocker = horizon[lane] - drop
      const softness = 1.35 + 0.015 * stride * (scan - origin[lane])
      row[lane] = smooth(clamp(0.8 + (y - blocker) / (2 * softness)))
      if (y >= blocker) {
        origin[lane] = scan
        horizon[lane] = y
      } else horizon[lane] = blocker
    }
    for (let i = 0; i < n; i++) {
      const lane = Math.max(start, Math.min(end, 2 * i + shift))
      const a = Math.floor(lane)
      shadow[base + i * step] = Math.round(
        255 * (row[a] + (lane - a) * (row[Math.min(end, a + 1)] - row[a])),
      )
    }
    // Admit each fine ray at the last coarse row *before* it enters
    // the near bed. At a grazing angle adjacent rays can enter through
    // the side hundreds of metres apart. Sampling both at the later
    // crossing would allow a downstream ridge to cast backwards.
    if (scan >= border - 1 && scan < side - border) {
      const first = (scan + 1 - border) * scale
      const a = fineShift(first),
        b = fineShift(Math.min(SIZE, first + scale - 1))
      const lo = Math.ceil(Math.min(a, b)),
        hi = Math.floor(Math.max(a, b) + 2 * SIZE)
      if (right < 0) enter(lo, hi, scan)
      else {
        enter(lo, left - 1, scan)
        enter(right + 1, hi, scan)
      }
      left = Math.min(lo, left)
      right = Math.max(hi, right)
    }
  }
  return { shadow, height, scan: source }
}
