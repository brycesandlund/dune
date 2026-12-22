import { Terrain, HALF, N, STEP, METRES } from '../src/terrain.ts'
import { basinsIn, type Basin } from '../src/geography.ts'
import { formations, crag, type Rock } from '../src/ranges.ts'

type Patch = { sites: Basin[]; rocks: Rock[]; debris: Rock[] }
const square = { left: 0, bottom: 0, right: 2, top: 2 }

// One bounded, sparse physics grid per room. Only rasterize the four
// corners around each query. No light maps or 2 km windows per player.
// Cache the unmodified floor, never the moving surface or the worm trail.
export class Ground extends Terrain {
  private patches = new Map<number, Patch>()
  private cells = new Map<number, Float64Array>()
  private last = NaN
  constructor(seed: number) {
    super(seed, {
      cx: 0,
      cz: 0,
      height: new Float32Array(N + 2),
      light: new Uint8Array(4 * (N + 2)),
      shadows: new Uint8Array(0),
    })
  }
  private patch(x: number, z: number) {
    const a = Math.round(x / METRES),
      b = Math.round(z / METRES)
    const key = a + 65536 * b
    let patch = this.patches.get(key)
    if (!patch) {
      const cx = a * METRES,
        cz = b * METRES
      const reach = METRES / 2 + 4
      const all = basinsIn(this.seed, cx, cz, reach + 1450, this.noise)
      const rocks = formations(this.seed, cx, cz, all, this.noise, reach)
      const debris = this.scatter(rocks, all, cx, cz, reach).filter(
        ([u, v, w, d]) => Math.abs(u - cx) <= reach + w * 1.8 && Math.abs(v - cz) <= reach + d * 1.8,
      )
      const sites = all.filter(
        (s) => Math.max(Math.abs(s.x - cx), Math.abs(s.z - cz)) <= reach + s.length + 50,
      )
      patch = { sites, rocks, debris }
      if (this.patches.size >= 512) this.patches.delete(this.patches.keys().next().value!)
      this.patches.set(key, patch)
    }
    return patch
  }
  override sand(x: number, z: number, pixel?: number, sites?: Basin[]) {
    return super.sand(x, z, pixel, sites ?? (pixel === undefined ? this.patch(x, z).sites : this.nearby))
  }
  override canopy(x: number, z: number) {
    const patch = this.patch(x, z)
    let h = super.sand(x, z, undefined, patch.sites)
    for (const [u, v, a, b, top] of patch.rocks) {
      if (top > 95 && Math.abs(x - u) <= 1.8 * a && Math.abs(z - v) <= 1.8 * b)
        h = Math.max(h, crag(this.noise, x, z, (x - u) / a, (z - v) / b, top))
    }
    return h
  }
  private select(x: number, z: number) {
    const i = Math.floor(x / STEP),
      j = Math.floor(z / STEP)
    const key = i + j * 2 ** 22
    if (key === this.last) return
    this.last = key
    // Align the lower left sample of the usual renderer stride at (i,j).
    this.cx = i * STEP + HALF
    this.cz = j * STEP + HALF
    const h = this.height,
      l = this.light
    let cached = this.cells.get(key)
    if (cached) {
      for (let n = 0; n < 4; n++) {
        const k = n < 2 ? n : N + n - 2
        h[k] = cached[n * 4]
        l[k * 4] = cached[n * 4 + 1]
        l[k * 4 + 2] = cached[n * 4 + 2]
        l[k * 4 + 3] = cached[n * 4 + 3]
      }
      return
    }
    const patch = this.patch(i * STEP, j * STEP)
    this.nearby = patch.sites
    l.fill(0, 0, 8)
    l.fill(0, N * 4, N * 4 + 8)
    this.paint(square, patch.rocks, patch.debris)
    cached = new Float64Array(16)
    for (let n = 0; n < 4; n++) {
      const k = n < 2 ? n : N + n - 2
      cached.set([h[k], l[k * 4], l[k * 4 + 2], l[k * 4 + 3]], n * 4)
    }
    if (this.cells.size >= 32768) {
      const it = this.cells.keys()
      for (let n = 0; n < 4096; n++) this.cells.delete(it.next().value!)
    }
    this.cells.set(key, cached)
  }
  override sample(x: number, z: number) {
    this.select(x, z)
    return super.sample(x, z)
  }
  override conditions(x: number, z: number, whole = false) {
    this.select(x, z)
    this.nearby = this.patch(x, z).sites
    return super.conditions(x, z, whole)
  }
  override rockAt(x: number, z: number) {
    this.select(x, z)
    return super.rockAt(x, z)
  }
  override sandWeight(x: number, z: number) {
    this.select(x, z)
    return super.sandWeight(x, z)
  }
}
