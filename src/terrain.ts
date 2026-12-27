import { south } from './campaign/atlas.ts'
import { insideValley, wards } from './plateau.ts'
import {
  city,
  cityLevel,
  urbanFoundation,
  burrows,
  slopeFloor,
  canyonWidth,
  vaultHeight,
} from './landmarks.ts'
import { crag, formations, type Rock } from './ranges.ts'
import { Scour } from './scour.ts'
import type { Light } from './shadow.ts'
import {
  DEEP,
  substrate,
  type Basin,
  basinsIn,
  flatAt,
  mineral,
  floorHeight,
  sandSea,
  cellSeed,
  clamp,
  mix,
  smooth,
  rand,
  noiseSeed,
} from './geography.ts'
export { cellSeed, clamp, mix, smooth, rand, noiseSeed } from './geography.ts'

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
export const LANES = 4 * SIZE + 1
export const METRES = TILE * STEP

// Only the dominant dune train breaks into sharp slip faces. Crossing
// cusps would cut a regular grid of creases across those faces.
function ridge(t: number) {
  return 1 - Math.sqrt(0.50019 - 0.5 * Math.cos(t))
}
function swell(t: number) {
  const c = Math.cos(t)
  return 0.32 + c * (0.43 + 0.09 * c)
}
function dune(x: number, z: number, noise: ReturnType<typeof noiseSeed>, sea: number) {
  const a = noise(x * 0.004 + 19, z * 0.004),
    b = noise(x * 0.008, z * 0.008 + 5)
  const warp = a * 1.95 + b * 0.73 + 0.24 * noise(x * 0.019, z * 0.019)
  const phase = x * 0.039 - z * 0.024 + warp + 0.5
  const cross = swell(z * 0.051 + x * 0.021 - warp * 1.6 + 2.3)
  const small = swell(x * 0.106 - z * 0.065 + b * 2 + a * 4)
  // Wind scallops and asymmetric lobe edges break up long planar slopes.
  const furrows = noise((x * 0.84 - z * 0.53) * 0.087, (z * 0.84 + x * 0.53) * 0.031)
  const lobe = noise(x * 0.036 + 4, z * 0.036 + furrows * 0.14)
  // Wider, more widely separated slip faces out in the great sand seas.
  const far = smooth(clamp((Math.max(Math.abs(x), Math.abs(z)) - 850) / 600)) * sea
  const longitudinal = mix(ridge(phase), swell(phase), smooth(far))
  const broadPhase = x * 0.019 - z * 0.012 + warp * 0.91 + 1.3
  const great = far > 0 ? mix(swell(broadPhase), ridge(broadPhase), smooth(far)) : 0
  return (
    0.39 * furrows +
    1.23 * lobe +
    23 * noise(x * 0.0027 + 41, z * 0.0027) +
    8 * a +
    6 * b +
    mix(longitudinal * (25 + b * 9), great * (46 + b * 9), far) +
    cross * (11 - a * 7) * (1 - 0.58 * far) +
    1.6 * small
  )
}

// The starting ridge lies inside the open dune field, away from rock
// formations and flats. Sample it without constructing a streaming window.
export function ridgeHeight(seed: number) {
  const noise = noiseSeed(seed)
  return (x: number, z: number) => dune(x, z, noise, 0)
}

// Screen random starts before generating a whole terrain window. Choose
// an open ridge with a sightline to the first flag.
export function openRidge(seed: number, flag: { x: number; z: number }) {
  const height = ridgeHeight(seed)
  const start = height(-1, 101)
  const end = height(flag.x, flag.z)
  if (start < 22 || Math.abs(end - start) > 7) return false
  for (let k = 1; k < 10; k++) {
    const t = k / 10
    if (height(mix(-1, flag.x, t), mix(101, flag.z, t)) > mix(start, end, t) + 1.6) return false
  }
  return height(-14, 151) < start - 5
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

const shelf = 135
function shelfDepth(dx: number, dz: number) {
  return smooth(clamp((Math.sqrt(dx * dx + dz * dz) - 12) / (shelf - 12)))
}

export class Terrain implements Field {
  cx = 0
  cz = 0
  height!: Float32Array
  // Light texture channels: mineral, shelter, exposed rock, substrate.
  light!: Uint8Array
  shadows!: Uint8Array
  sites!: Basin[]
  protected nearby!: Basin[]
  private distant?: { sites: Basin[]; rocks: Rock[] }
  protected noise: ReturnType<typeof noiseSeed>
  readonly seed: number
  readonly scour = new Scour()
  constructor(seed = 7109, field?: Field, cx = 0, cz = 0) {
    this.seed = seed
    this.noise = noiseSeed(seed)
    if (field) this.install(field)
    else this.shift(cx, cz)
  }
  install({ cx, cz, height, light, shadows }: Field) {
    this.cx = cx
    this.cz = cz
    this.distant = undefined
    // Include sites far enough away to affect rock selection at the outer edge.
    this.sites = basinsIn(this.seed, cx, cz, HALF + 1450, this.noise)
    // Mesh refinement calls sand() millions of times. Keep only sites
    // that can reach this window or its rubble samples in the inner loop.
    this.nearby = this.sites.filter(
      (site) => Math.max(Math.abs(cx - site.x), Math.abs(cz - site.z)) <= HALF + site.length + 50,
    )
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
    const rocks = formations(this.seed, cx, cz, this.sites, this.noise, HALF)
    const rubble = this.scatter(rocks, this.nearby, cx, cz, HALF)
    for (const rect of strips) this.paint(rect, rocks, rubble)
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
  protected scatter(rocks: Rock[], sites: Basin[], cx: number, cz: number, reach: number) {
    const pieces: Rock[] = []
    // Sample the unmodified sand for rubble placement. Sampling a clipped
    // or partially built neighbour here would make the travel path matter.
    for (const [x, z, rx, rz] of rocks) {
      if (Math.abs(x - cx) > reach + rx * 1.8 + 30 || Math.abs(z - cz) > reach + rz * 1.8 + 30) continue
      const dice = rand(cellSeed(this.seed, Math.round(x), Math.round(z)))
      for (let i = 0; i < 28; i++) {
        const r = 1.13 + dice() * 0.67,
          a = dice() * Math.PI * 2
        const px = x + Math.cos(a) * rx * r,
          pz = z + Math.sin(a) * rz * r
        const width = 3 + dice() ** 2 * 12
        const level = this.sand(px, pz, undefined, sites)
        if (level < 38) pieces.push([px, pz, width, width * (0.55 + dice()), level + width * 0.86 + 4])
      }
    }

    return pieces
  }
  // Also used by the server to evaluate isolated collision samples with
  // the same ordering, masks, typed-array rounding and excavation as the GPU window.
  protected paint(rect: Rect, rocks: Rock[], rubble: Rock[]) {
    const { cx, cz, height, light } = this
    for (let j = rect.bottom; j < rect.top; j++)
      for (let i = rect.left; i < rect.right; i++)
        height[j * N + i] = this.sand(cx + i * STEP - HALF, cz + j * STEP - HALF, 4 * (j * N + i))
    for (const rock of rocks) {
      this.rock(rect, ...rock)
      this.bedrock(rect, rock[0], rock[1], rock[2], rock[3])
    }
    for (const piece of rubble) this.rock(rect, ...piece)
    const southern = Math.abs(this.cx - south.x) < HALF + 370
    if (southern || insideValley(this.cx, this.cz, HALF + 302)) {
      for (let j = rect.bottom; j < rect.top; j++) {
        const z = this.cz + j * STEP - HALF
        if (southern ? Math.abs(z - south.z) > 370 : Math.abs(z - city.z) > wards.side + 158) continue
        for (let i = rect.left; i < rect.right; i++) {
          const x = this.cx + i * STEP - HALF,
            weight = urbanFoundation(x, z)
          if (!weight) continue
          const k = j * N + i
          height[k] = mix(height[k], cityLevel + 0.07 * this.noise(x * 0.094, z * 0.081), weight)
          light[k * 4 + 3] *= 1 - weight
          light[k * 4 + 2] = Math.max(light[k * 4 + 2], weight * 255)
          light[k * 4] *= 1 - weight
        }
      }
    }
    this.excavate(rect)
  }

  sand(x: number, z: number, pixel?: number, sites = this.nearby) {
    const flat = flatAt(sites, this.noise, x, z)
    if (pixel === undefined && flat?.weight === 1) return floorHeight(this.noise, x, z, flat.site)
    const sea =
      pixel !== undefined || Math.max(Math.abs(x), Math.abs(z)) > 850 ? sandSea(this.noise, x, z) : 0
    if (pixel !== undefined) {
      // Rich deposits form in deep sand. Barren flats can also lie over
      // shallow bedrock, so don't infer worm habitat from slope alone.
      const rich = flat?.site.rich
      this.light[pixel] = rich ? 255 * mineral(this.noise, x, z, flat) : 0
      const depth = Math.max(0.2 + 0.8 * sea, rich ? flat.weight : 0)
      this.light[pixel + 3] = substrate(this.noise, x, z, depth)
    }
    if (!flat) return dune(x, z, this.noise, sea)
    const floor = floorHeight(this.noise, x, z, flat.site)
    return flat.weight === 1 ? floor : mix(dune(x, z, this.noise, sea), floor, flat.weight)
  }

  // Cut the ramp and chamber into the streamed height field. Restrict
  // edits to newly loaded strips so re-entry and a cold start agree.
  private excavate(rect: Rect) {
    for (const b of burrows) {
      const ix = (b.x - this.cx + HALF) / STEP,
        iz = (b.z - this.cz + HALF) / STEP
      const left = Math.max(rect.left, Math.floor(ix - 85 / STEP)),
        right = Math.min(rect.right, Math.ceil(ix + 85 / STEP))
      if (left >= right) continue
      for (
        let j = Math.max(rect.bottom, Math.floor(iz - 337 / STEP));
        j < Math.min(rect.top, Math.ceil(iz + 337 / STEP));
        j++
      ) {
        const z = (j - iz) * STEP * b.turn
        if (z < -332 || z > 81) continue
        // Grade a broad approach into the notch. A short, narrow blend
        // can leave a sheer cliff across the only way in on some seeds.
        const apron = smooth(clamp((-z - 140) / 75))
        const floor = slopeFloor(b, z),
          span = canyonWidth(z) + apron * 24
        const lip = floor + vaultHeight(z) + 13
        for (let i = left; i < right; i++) {
          const x = (i - ix) * STEP
          const side = Math.max(Math.abs(x) - span, z - 43)
          if (side > 36) continue
          const k = j * N + i
          const old = this.height[k]
          const amount = smooth(clamp((z + 331) / 138))
          const cut = smooth(clamp((9 + 22 * apron - side) / (7 + 21 * apron)))
          const ridge = smooth(clamp((34 - side) / 22)) * smooth(clamp((z + 170) / 35))
          const foundation = mix(old, Math.max(old, lip + 3.9 * this.noise(x * 0.17, z * 0.14)), ridge)
          const natural =
            floor + 0.125 * this.noise(x * 0.21, z * 0.16) + 0.059 * this.noise(x * 0.55, z * 0.59)
          this.height[k] = mix(old, mix(foundation, natural, cut), amount)
          const mask = Math.max(cut, ridge) * amount
          if (mask > 0) {
            this.light[k * 4 + 2] = Math.max(mask * 255, this.light[k * 4 + 2])
            this.light[k * 4 + 3] *= 1 - mask
          }
        }
      }
    }
  }
  canopy(x: number, z: number) {
    let height = this.sand(x, z)
    for (const [px, pz, rx, rz, top] of this.outlying().rocks) {
      if (top <= 95 || Math.abs(x - px) > rx * 1.8 || Math.abs(z - pz) > rz * 1.8) continue
      height = Math.max(height, crag(this.noise, x, z, (x - px) / rx, (z - pz) / rz, top))
    }
    return height
  }
  // Buried shoulders of major massifs divide the sand into traversable
  // corridors and shallow pockets. Loose fallen blocks only mask themselves.
  private bedrock(rect: Rect, x: number, z: number, rx: number, rz: number) {
    const ix = (x - this.cx + HALF) / STEP,
      iz = (z - this.cz + HALF) / STEP
    const left = Math.max(rect.left, Math.floor(ix - (rx + shelf) / STEP)),
      right = Math.min(rect.right, Math.ceil(ix + (rx + shelf) / STEP))
    if (left >= right) return
    const bottom = Math.max(rect.bottom, Math.floor(iz - (rz + shelf) / STEP)),
      top = Math.min(rect.top, Math.ceil(iz + (rz + shelf) / STEP))
    for (let j = bottom; j < top; j++) {
      const dz = Math.max(0, Math.abs(j - iz) * STEP - rz)
      for (let i = left; i < right; i++) {
        const dx = Math.max(0, Math.abs(i - ix) * STEP - rx)
        const k = (j * N + i) * 4 + 3
        const depth = shelfDepth(dx, dz)
        this.light[k] = Math.min(this.light[k], 255 * depth)
      }
    }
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
        let h: number
        if (top > 95) h = crag(noise, x, z, (x - x0) / rx, (z - z0) / rz, top)
        else {
          const a = noise(x * 0.034, z * 0.034),
            b = noise(x * 0.096, z * 0.096),
            c = noise(x * 0.24, z * 0.24)
          const u = Math.abs((x - x0) / rx),
            v = Math.abs((z - z0) / rz)
          const r = Math.pow(u ** 3 + v ** 3, 1 / 3) + 0.19 * a + 0.094 * b + 0.045 * c
          const edge = clamp((1.04 - r) * 3.7)
          h =
            top * (1.08 - 0.055 * u - 0.081 * a - 0.056 * b + 0.04 * c) * (0.32 + 0.68 * smooth(edge)) +
            Math.min(0.32, 1 - r) * 37 -
            14
        }
        if (h > this.height[k]) {
          this.light[4 * k] = this.light[4 * k + 3] = 0
          this.light[4 * k + 2] = 255 * clamp((h - this.height[k]) * 0.34)
          this.height[k] = h
        }
      }
    }
  }
  // The worker sweeps parallel rays from the sunward edge. Interpolate
  // along each row, never across horizons (which would diffuse a shadow
  // with distance). The receiver uses this same shear in visibility.glsl.
  illuminate(
    angle: number,
    { shear = 1, swap = false, reverse = false }: Partial<Light> = {},
    incoming?: { height: Float32Array; scan: Int16Array },
  ) {
    const stride = STEP * Math.hypot(1, shear / 2)
    const drop = stride * Math.tan(angle)
    const horizon = new Float32Array(LANES).fill(-10000)
    const source = new Int16Array(LANES).fill(-32768)
    const row = new Float32Array(LANES)
    const h = this.height,
      step = swap ? N : 1
    for (let scan = 0; scan <= SIZE; scan++) {
      const j = reverse ? scan : SIZE - scan
      const base = swap ? j : j * N
      const shift = shear * (shear < 0 ? j - SIZE : j)
      const start = Math.ceil(shift),
        end = Math.floor(shift + 2 * SIZE)
      for (let lane = start; lane <= end; lane++) {
        const x = (lane - shift) * 0.5
        const i = Math.min(SIZE - 1, Math.floor(x))
        const k = base + i * step
        const t = x - i
        const a = h[k],
          b = h[k + step]
        let y = a + t * (b - a)
        if (i > 0 && i < SIZE - 1 && !this.light[k * 4 + 2] && !this.light[(k + step) * 4 + 2]) {
          y +=
            0.5 * t * (1 - t) * ((1 - t) * (2 * a - h[k - step] - b) + t * (2 * b - h[k + 2 * step] - a))
        }
        if (incoming && source[lane] === -32768) {
          source[lane] = incoming.scan[lane]
          horizon[lane] = incoming.height[lane] - (scan - 1) * drop
        }
        const blocker = horizon[lane] - drop
        const distance = (scan - source[lane]) * stride
        const softness = 0.24 + distance * 0.011
        row[lane] = smooth(clamp(0.82 + (y - blocker) / (2 * softness)))
        if (y >= blocker) {
          source[lane] = scan
          horizon[lane] = y
        } else horizon[lane] = blocker
      }
      const offset = j * LANES
      for (let lane = start; lane <= end; lane++) {
        const left = Math.max(start, lane - 1),
          right = Math.min(end, lane + 1)
        this.shadows[offset + lane] = Math.round(
          255 * (0.25 * (row[left] + row[right]) + 0.5 * row[lane]),
        )
      }
    }
  }

  // Bilinear exposure for the player, in the same light space as the terrain.
  visibility(x: number, z: number, { shear, swap }: Light) {
    const u = (x - this.cx + HALF) / STEP,
      v = (z - this.cz + HALF) / STEP
    const row = swap ? u : v
    const lane = 2 * (swap ? v : u) + shear * (shear < 0 ? row - SIZE : row)
    const j = Math.floor(row),
      i = Math.floor(lane)
    const k = j * LANES + i
    const a = this.shadows
    return (
      mix(mix(a[k], a[k + 1], lane - i), mix(a[k + LANES], a[k + LANES + 1], lane - i), row - j) / 255
    )
  }
  // Calculate interpolation weights in world space before applying the
  // integer window offset. Shifting the window cannot change the fractions.
  private cell(x: number, z: number) {
    const left = (this.cx - HALF) / STEP,
      bottom = (this.cz - HALF) / STEP
    const u = clamp(x / STEP, left, left + SIZE),
      v = clamp(z / STEP, bottom, bottom + SIZE)
    const i = Math.min(Math.floor(u), left + SIZE - 1),
      j = Math.min(Math.floor(v), bottom + SIZE - 1)
    return { k: i - left + (j - bottom) * N, dx: u - i, dz: v - j }
  }
  // A far plume can be seen beyond the last mesh. Query the same dune
  // and basin functions out there without allocating more height grids.
  // Test the buried shoulders of massifs. Individual loose rocks only
  // matter once they are close enough to be in the full collision field.
  private outlying() {
    if (!this.distant) {
      const reach = 4000
      const sites = basinsIn(this.seed, this.cx, this.cz, reach + 1450, this.noise)
      const rocks = formations(this.seed, this.cx, this.cz, sites, this.noise, reach)
      this.distant = { sites, rocks }
    }
    return this.distant
  }
  private distantBed(x: number, z: number) {
    const { sites, rocks } = this.outlying()
    const flat = flatAt(sites, this.noise, x, z)
    const sea = sandSea(this.noise, x, z)
    const rich = flat?.site.rich
    const depth = Math.max(0.2 + 0.8 * sea, rich ? flat.weight : 0)
    let bed = substrate(this.noise, x, z, depth)
    for (const [px, pz, rx, rz] of rocks) {
      const dx = Math.max(0, Math.abs(x - px) - rx)
      if (dx >= shelf) continue
      const dz = Math.max(0, Math.abs(z - pz) - rz)
      if (dz < shelf) bed = Math.min(bed, 255 * shelfDepth(dx, dz))
    }
    const foundation = urbanFoundation(x, z)
    if (foundation > 0.18) bed = 0
    else bed *= 1 - foundation
    const worm = clamp(bed / DEEP)
    return {
      rock: bed === 0,
      worm,
      wormTerritory: worm >= 0.55,
      drum: clamp((bed - DEEP) / (255 - DEEP)),
      spice: rich ? mineral(this.noise, x, z, flat) : 0,
      flat: flat?.weight ?? 0,
    }
  }
  private channel({ k, dx, dz }: { k: number; dx: number; dz: number }, c: number) {
    const i = 4 * k + c,
      a = this.light
    return mix(mix(a[i], a[i + 4], dx), mix(a[i + 4 * N], a[i + 4 * N + 4], dx), dz)
  }
  sandWeight(x: number, z: number) {
    // Match the interpolated rock mask in wake.glsl, including shelf edges.
    return 1 - smooth(clamp(this.channel(this.cell(x, z), 2) / (255 * 0.12)))
  }
  conditions(x: number, z: number, wholeCell = false) {
    if (Math.abs(x - this.cx) > HALF || Math.abs(z - this.cz) > HALF) return this.distantBed(x, z)
    const cell = this.cell(x, z)
    const rock = this.channel(cell, 2) > 0.18 * 255
    // A point can skim the corner of a protruding rock. When tracing a
    // worm route, require sand at all four vertices of the sampled cell.
    const i = 4 * cell.k + 3,
      j = i + 4 * N
    const bed = rock
      ? 0
      : wholeCell
        ? Math.min(this.light[i], this.light[i + 4], this.light[j], this.light[j + 4])
        : this.channel(cell, 3)
    const worm = clamp(bed / DEEP)
    const drum = clamp((bed - DEEP) / (255 - DEEP))
    const spice = rock ? 0 : this.channel(cell, 0) / 255
    const flat = rock ? 0 : (flatAt(this.nearby, this.noise, x, z)?.weight ?? 0)
    return { rock, worm, flat, spice, drum, wormTerritory: worm >= 0.55 }
  }
  rockAt(x: number, z: number) {
    const i = Math.round((x - this.cx + HALF) / STEP),
      j = Math.round((z - this.cz + HALF) / STEP)
    return this.light[(i + j * N) * 4 + 2]
  }
  // Airborne dust can interpolate the loaded heightfield. Footing and
  // collisions still follow the exact sand profile between grid vertices.
  sample(x: number, z: number, refine = true) {
    const height = this.bed(x, z, refine)
    if (!this.scour.count) return height
    const mark = this.scour.sample(x, z)
    return mark ? height + mark * this.sandWeight(x, z) : height
  }
  private bed(x: number, z: number, refine = true) {
    if (Math.abs(x - this.cx) > HALF || Math.abs(z - this.cz) > HALF) {
      const sand = this.sand(x, z, undefined, this.outlying().sites)
      const grade = urbanFoundation(x, z)
      return grade ? mix(sand, cityLevel + 0.07 * this.noise(x * 0.094, z * 0.081), grade) : sand
    }
    const { k, dx, dz } = this.cell(x, z)
    const h = this.height
    // Follow the continuous sand profile at crests, preserving the height
    // field at shared grid vertices and where exposed rock displaces the sand.
    if (
      refine &&
      (dx !== 0 || dz !== 0) &&
      !this.light[k * 4 + 2] &&
      !this.light[(k + 1) * 4 + 2] &&
      !this.light[(k + N) * 4 + 2] &&
      !this.light[(k + N + 1) * 4 + 2]
    ) {
      return this.sand(x, z)
    }
    return mix(mix(h[k], h[k + 1], dx), mix(h[k + N], h[k + N + 1], dx), dz)
  }
}
