import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { HALF, N, STEP, Terrain } from './terrain.ts'
import { TILE } from './mesh.ts'
import { type Surface, touches } from './impression.ts'
import { exposureLife } from './sole.ts'
import type { Contact, Change, Task } from './trail.ts'

interface Tile {
  mesh: Mesh
  base: Surface
  visible?: Surface['indices']
  patches: Map<number, Mesh>
}

export class Tracks {
  private tiles = new Map<number, Tile>()
  private worker = new Worker(new URL('./trail.worker.ts', import.meta.url), { type: 'module' })
  private time = 0
  private expiry: number[] = []
  constructor(
    private scene: Scene,
    private terrain: Terrain,
    private material: ShaderMaterial,
  ) {
    this.worker.onmessage = ({ data }: MessageEvent<Change[]>) => this.apply(data)
    scene.onDisposeObservable.addOnce(() => this.worker.terminate())
  }
  register(x: number, z: number, mesh: Mesh, base: Surface) {
    this.tiles.set(x + z * N, { mesh, base, patches: new Map() })
  }
  // Swap entire batches between frames so no holes open between neighbours.
  private apply(changes: Change[]) {
    const dirty = new Set<Tile>()
    for (const { tile: id, k, data } of changes) {
      const tile = this.tiles.get(id)!
      dirty.add(tile)
      const indices = (tile.visible ??= tile.base.indices.slice())
      tile.patches.get(k)?.dispose()
      if (data) {
        const mesh = new Mesh('deformed sand', this.scene)
        const attributes = new VertexData()
        Object.assign(attributes, data)
        attributes.applyToMesh(mesh)
        mesh.material = this.material
        mesh.freezeWorldMatrix()
        tile.patches.set(k, mesh)
        indices.fill(0, k, k + 3)
      } else {
        indices.set(tile.base.indices.subarray(k, k + 3), k)
        tile.patches.delete(k)
      }
    }
    for (const tile of dirty) {
      tile.mesh.updateIndices(tile.visible!, 0, true)
      if (!tile.patches.size) tile.visible = undefined
    }
  }
  add(x: number, z: number, yaw: number, side: number, speed: number) {
    const g = this.terrain
    const i = Math.round((x + HALF) / STEP),
      j = Math.round((z + HALF) / STEP)
    if (g.light[(i + j * N) * 4 + 2] > 100) return
    const dx = (g.sample(x + 0.07, z) - g.sample(x - 0.07, z)) / 0.14
    const dz = (g.sample(x, z + 0.07) - g.sample(x, z - 0.07)) / 0.14
    const tileOrigin = (p: number) => Math.floor((p + HALF) / (STEP * TILE)) * TILE
    const faces: Contact[] = []
    // Pass only neighbouring triangles to the worker, never a copy of the world.
    for (let a = tileOrigin(x - 3); a <= tileOrigin(x + 3); a += TILE)
      for (let b = tileOrigin(z - 3); b <= tileOrigin(z + 3); b += TILE) {
        const id = a + b * N,
          tile = this.tiles.get(id)
        if (!tile) continue
        const base = tile.base,
          p = base.positions,
          t = base.indices
        for (let k = 0; k < t.length; k += 3) {
          const v = t[k] * 3
          if (Math.abs(p[v] - x) > 3 || Math.abs(p[v + 2] - z) > 3 || !touches(base, k, { x, z }))
            continue
          const surface = {
            positions: new Float32Array(9),
            normals: new Float32Array(9),
            indices: new Uint16Array([0, 1, 2]),
          }
          for (let q = 0; q < 3; q++) {
            const offset = t[k + q] * 3
            surface.positions.set(p.subarray(offset, offset + 3), q * 3)
            surface.normals.set(base.normals.subarray(offset, offset + 3), q * 3)
          }
          faces.push({ tile: id, k, surface })
        }
      }
    this.expiry.push(this.time + exposureLife)
    this.worker.postMessage({
      time: this.time,
      step: { args: [x, z, yaw, side, speed, this.time, dx, dz], faces },
    } satisfies Task)
  }
  clear() {
    this.expiry = []
    this.worker.postMessage({ time: this.time, clear: true })
  }
  fade(dt: number, wind: number) {
    this.time += dt * (0.24 + wind * 0.76)
    this.material.setFloat('trailTime', this.time)
    if (this.expiry.length && this.time >= this.expiry[0]) {
      while (this.expiry.length && this.time >= this.expiry[0]) this.expiry.shift()
      this.worker.postMessage({ time: this.time })
    }
  }
}
