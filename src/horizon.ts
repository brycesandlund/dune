import { urbanFoundation, cityLevel } from './landmarks.ts'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { noiseSeed, basinsIn } from './geography.ts'
import { crag, formations } from './ranges.ts'
import type { Terrain } from './terrain.ts'

// Coarse, world-aligned tiles behind the collision field. The two grids
// share the same geology, including the off-centre outlying pinnacles.
// One sample of border on each side keeps normals continuous at joins.
const side = 64,
  step = 10,
  tile = side * step,
  n = side + 1
const indices = new Uint16Array(side * side * 6)
for (let z = 0, k = 0; z < side; z++)
  for (let x = 0; x < side; x++) {
    const i = z * n + x
    indices[k++] = i
    indices[k++] = i + n
    indices[k++] = i + 1
    indices[k++] = i + 1
    indices[k++] = i + n
    indices[k++] = i + n + 1
  }

export function skyline(scene: Scene, terrain: Terrain, material: ShaderMaterial) {
  const { seed } = terrain,
    noise = noiseSeed(seed)
  let oldX = Infinity,
    oldZ = Infinity
  const tiles = new Map<string, Mesh>()
  const stride = n + 2
  const heights = new Float32Array(stride * stride)
  return (cx: number, cz: number) => {
    if (cx === oldX && cz === oldZ) return
    oldX = cx
    oldZ = cz
    // Change only the outer ring when the full-resolution window moves.
    const keep = new Set<string>()
    const reach = 3860 + 220
    const sites = basinsIn(seed, cx, cz, reach + tile + 1510, noise)
    const rocks = formations(seed, cx, cz, sites, noise, reach + tile)
    for (let j = Math.floor((cz - reach) / tile); j <= Math.floor((cz + reach) / tile); j++)
      for (let i = Math.floor((cx - reach) / tile); i <= Math.floor((cx + reach) / tile); i++) {
        const left = i * tile,
          bottom = j * tile,
          x0 = left + tile * 0.5,
          z0 = bottom + tile * 0.5
        if (
          Math.hypot(
            Math.max(0, Math.abs(x0 - cx) - tile / 2),
            Math.max(0, Math.abs(z0 - cz) - tile / 2),
          ) > reach
        )
          continue
        const id = i + ',' + j
        keep.add(id)
        if (tiles.has(id)) continue
        const near = sites.filter(
          (s) => Math.max(Math.abs(s.x - x0), Math.abs(s.z - z0)) < tile / 2 + s.length + step,
        )
        const peaks = rocks.filter(
          ([x, z, rx, rz]) =>
            Math.abs(x - x0) < tile / 2 + rx * 1.8 + step &&
            Math.abs(z - z0) < tile / 2 + rz * 1.8 + step,
        )
        const positions = new Float32Array(n * n * 3),
          normals = new Float32Array(n * n * 3),
          colors = new Float32Array(n * n * 4)
        for (let y = -1; y <= n; y++)
          for (let u = -1; u <= n; u++) {
            const x = left + u * step,
              z = bottom + y * step
            const sand = terrain.sand(x, z, undefined, near)
            let h = sand
            for (const [px, pz, rx, rz, top] of peaks)
              h = Math.max(h, crag(noise, x, z, (x - px) / rx, (z - pz) / rz, top))
            h += (cityLevel - h) * urbanFoundation(x, z)
            heights[(y + 1) * stride + u + 1] = h
            if (y < 0 || y >= n || u < 0 || u >= n) continue
            const p = y * n + u
            positions[3 * p] = x
            positions[3 * p + 1] = h
            positions[3 * p + 2] = z
            colors[4 * p] = Math.min(1, (h - sand) * 0.12)
          }
        for (let y = 0; y < n; y++)
          for (let u = 0; u < n; u++) {
            const k = (y + 1) * stride + u + 1,
              q = 3 * (y * n + u)
            normals[q] = (heights[k - 1] - heights[k + 1]) / (2 * step)
            normals[q + 1] = 1
            normals[q + 2] = (heights[k - stride] - heights[k + stride]) / (2 * step)
          }
        const mesh = new Mesh('far range ' + id, scene)
        const data = new VertexData()
        Object.assign(data, { positions, normals, colors, indices })
        data.applyToMesh(mesh)
        mesh.isPickable = false
        mesh.material = material
        mesh.freezeWorldMatrix()
        tiles.set(id, mesh)
      }
    for (const [id, m] of tiles)
      if (!keep.has(id)) {
        m.dispose()
        tiles.delete(id)
      }
  }
}
