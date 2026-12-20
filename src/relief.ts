import { basinsIn, noiseSeed } from './geography.ts'
import { crag, formations } from './ranges.ts'
import { cityLevel, urbanFoundation } from './landmarks.ts'
import type { Terrain } from './terrain.ts'

// Sample only for a change of map extent. Work in blocks so a distant
// summit costs nothing in the thousands of pixels outside its footprint.
export function elevations(
  terrain: Terrain,
  grid: { x: number; z: number; scale: number },
  w: number,
  h: number,
) {
  const s = grid.scale,
    noise = noiseSeed(terrain.seed)
  const r = Math.max(w, h) * s * 0.5
  const sites = basinsIn(terrain.seed, grid.x, grid.z, r + 1570, noise)
  const rocks = formations(terrain.seed, grid.x, grid.z, sites, noise, r)
  const field = new Float32Array(w * h)
  const x0 = grid.x - w * 0.5 * s,
    z0 = grid.z + h * 0.5 * s
  const block = 24
  const half = block * 0.5 * s
  for (let j = 0; j < h; j += block)
    for (let i = 0; i < w; i += block) {
      const cx = x0 + i * s + half,
        cz = z0 - j * s - half
      const near = sites.filter(
        (b) =>
          Math.abs(b.x - cx) <= b.length + b.width + half &&
          Math.abs(b.z - cz) <= b.length + b.width + half,
      )
      const peaks = rocks.filter(
        ([x, z, a, b]) => Math.abs(x - cx) <= a * 1.8 + half && Math.abs(z - cz) <= b * 1.8 + half,
      )
      for (let row = j; row < Math.min(h, j + block); row++)
        for (let col = i; col < Math.min(w, i + block); col++) {
          const x = x0 + col * s,
            z = z0 - row * s
          let height = terrain.sand(x, z, undefined, near)
          for (const [a, b, rx, rz, top] of peaks)
            height = Math.max(height, crag(noise, x, z, (x - a) / rx, (z - b) / rz, top))
          field[col + row * w] = height + (cityLevel - height) * urbanFoundation(x, z)
        }
    }
  return { field, sites }
}
