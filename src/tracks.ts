import type { WormView } from './worm.ts'
import { stance } from './gait.ts'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { METRES, STEP, Terrain } from './terrain.ts'
import { RIPPLE_RADIUS, Ripples } from './ripples.ts'
import { tileId } from './stream.ts'
import { solidRock } from './mesh.ts'
import { type Surface, touches, combineOverlaps } from './impression.ts'
import { exposureLife } from './sole.ts'
import type { Contact, Change, Task } from './trail.ts'

interface Tile {
  mesh: Mesh
  base: Surface
  visible?: Surface['indices']
  patches: Map<number, Mesh>
}

const tileOrigin = (p: number) => Math.floor(p / METRES) * METRES

// Conservative projection of the vertex shader's wake onto the ground.
// A circle centred on a tile (or the camera) only needs extra culling
// margin when it meets the actual wave or its trailing trench.
function touchesWake(view: WormView, x: number, z: number, margin: number) {
  const u = x - view.x,
    v = z - view.z
  if (view.radial) return u * u + v * v <= (2 * view.r + margin) ** 2
  const along = u * view.dx + v * view.dz
  return (
    along <= 1.8 * view.r + margin &&
    along >= -5.3 * view.r - margin &&
    Math.abs(u * view.dz - v * view.dx) <= 3.6 * view.r + margin
  )
}

export class Tracks {
  private ripples: Ripples
  private dirty = new Set<Tile>()
  private compiling = new Map<Mesh, Tile>()
  private ready = false
  private nearby = new Map<Tile, number[]>()
  private centerX = Infinity
  private centerZ = Infinity
  private tiles = new Map<string, Tile>()
  private worker = new Worker(new URL('./trail.worker.ts', import.meta.url), { type: 'module' })
  private time = 0
  private sequence = 0
  private blended = new Map<Mesh, NonNullable<Change['data']>>()
  private expiry: number[] = []
  constructor(
    private scene: Scene,
    private terrain: Terrain,
    private material: ShaderMaterial,
    detail: ShaderMaterial,
  ) {
    this.material.setFloat('trailTime', 0)
    this.ripples = new Ripples(scene, detail)
    this.worker.onmessage = ({ data }: MessageEvent<Change[]>) => this.apply(data)
    scene.onDisposeObservable.addOnce(() => this.worker.terminate())
  }
  register(id: string, mesh: Mesh, base: Surface) {
    mesh.isVisible = !this.regional
    this.tiles.set(id, { mesh, base, patches: new Map() })
  }
  unregister(id: string) {
    const tile = this.tiles.get(id)!
    this.nearby.delete(tile)
    this.dirty.delete(tile)
    for (const mesh of tile.patches.values()) {
      this.blended.delete(mesh)
      this.compiling.delete(mesh)
      mesh.dispose()
    }
    tile.mesh.dispose()
    this.tiles.delete(id)
  }
  // Swap entire batches between frames so no holes open between neighbours.
  private apply(changes: Change[]) {
    for (const { tile: id, k, data } of changes) {
      const tile = this.tiles.get(id)
      if (!tile) continue
      this.dirty.add(tile)
      const old = tile.patches.get(k)
      if (old) {
        this.blended.delete(old)
        this.compiling.delete(old)
        old.dispose()
      }
      if (data) {
        const mesh = new Mesh('deformed sand', this.scene)
        const attributes = new VertexData()
        const { overlaps, ...geometry } = data
        if (overlaps.length) {
          combineOverlaps(data, this.time)
          this.blended.set(mesh, data)
        }
        Object.assign(attributes, geometry)
        attributes.applyToMesh(mesh, overlaps.length > 0)
        mesh.material = this.material
        mesh.freezeWorldMatrix()
        if (!this.ready) {
          mesh.setEnabled(false)
          this.compiling.set(mesh, tile)
        }
        tile.patches.set(k, mesh)
      } else {
        tile.patches.delete(k)
      }
    }
  }
  // Babylon sees the undisturbed tile bounds. Keep a tile and its
  // boot patches active if a passing wake could lift them into view.
  setWake(views: readonly WormView[], eye: { x: number; z: number }) {
    const scour = this.terrain.scour
    if (!views.length && !scour.count && !this.disturbed) return
    const active = views.filter((view) => view.fade > 0)
    this.disturbed = active.length > 0 || scour.count > 0
    this.ripples.displacement = scour.extent(eye.x, eye.z, RIPPLE_RADIUS + 4)
    for (const view of active) {
      if (touchesWake(view, eye.x, eye.z, RIPPLE_RADIUS + 4)) this.ripples.displacement += view.r * 6
    }
    for (const { mesh, patches } of this.tiles.values()) {
      const bounds = mesh.getBoundingInfo().boundingSphere
      const touched =
        scour.extent(bounds.center.x, bounds.center.z, bounds.radius) > 0 ||
        active.some((view) => touchesWake(view, bounds.center.x, bounds.center.z, bounds.radius))
      mesh.alwaysSelectAsActiveMesh = touched
      for (const patch of patches.values()) patch.alwaysSelectAsActiveMesh = touched
    }
  }
  private disturbed = false

  // Choose exactly one representation for each face, in priority order:
  // boot patch, instanced ripple mesh, or distant terrain. Keep a guard
  // band so the vertex displacement is already zero at every outside edge.
  private regional = false
  updateSurface(x: number, z: number, regional = false) {
    // After the survey lens has blended every patch into the coarse
    // bed, retire the millions of underfoot vertices until the return.
    if (this.regional !== regional) {
      this.regional = regional
      for (const { mesh } of this.tiles.values()) mesh.isVisible = !regional
    }
    if (regional) return
    // A long relocation can put the camera over a tile still in transit.
    // Defer the trail query until its faces can receive the worker reply.
    const underfoot = this.tiles.get(tileId(tileOrigin(x), tileOrigin(z)))
    if (!underfoot?.mesh.isEnabled()) return
    // On cold WebGL starts the print shader can take several frames to
    // link. Keep the original triangles until the whole batch can draw.
    if (this.compiling.size) {
      const first = this.compiling.keys().next().value!
      if (this.material.isReadyForSubMesh(first, first.subMeshes[0], false)) {
        this.ready = true
        for (const [mesh, tile] of this.compiling) {
          mesh.setEnabled(true)
          this.dirty.add(tile)
        }
        this.compiling.clear()
      }
    }
    const margin = 1
    if ((x - this.centerX) ** 2 + (z - this.centerZ) ** 2 >= margin ** 2) {
      this.worker.postMessage({ time: this.time, center: { x, z } } satisfies Task)
      this.centerX = x
      this.centerZ = z
      for (const tile of this.nearby.keys()) this.dirty.add(tile)
      this.nearby.clear()
      const r = RIPPLE_RADIUS + margin + STEP
      for (let a = tileOrigin(x - r); a <= tileOrigin(x + r); a += METRES)
        for (let b = tileOrigin(z - r); b <= tileOrigin(z + r); b += METRES) {
          const tile = this.tiles.get(tileId(a, b))
          if (!tile) continue
          const { positions: p, indices: t } = tile.base
          const faces: number[] = []
          for (let k = 0; k < t.length; k += 3) {
            const i = 3 * t[k],
              j = 3 * t[k + 1],
              l = 3 * t[k + 2]
            const dx = (p[i] + p[j] + p[l]) / 3 - x
            const dz = (p[i + 2] + p[j + 2] + p[l + 2]) / 3 - z
            if (
              dx * dx + dz * dz <= r * r &&
              !solidRock(this.terrain.light, x + dx - this.terrain.cx, z + dz - this.terrain.cz)
            )
              faces.push(k)
          }
          this.nearby.set(tile, faces)
          this.dirty.add(tile)
        }
    }
    if (!this.dirty.size) return
    for (const tile of this.dirty) {
      const visible = (tile.visible ??= tile.base.indices.slice())
      visible.set(tile.base.indices)
      if (this.ready) for (const k of tile.patches.keys()) visible.fill(0, k, k + 3)
      const faces = this.nearby.get(tile)
      if (faces) for (const k of faces) visible.fill(0, k, k + 3)
      tile.mesh.updateIndices(visible, 0, true)
      if (!faces && !tile.patches.size) tile.visible = undefined
    }
    this.ripples.clear()
    for (const [tile, faces] of this.nearby) {
      for (const k of faces) if (!this.ready || !tile.patches.has(k)) this.ripples.add(tile.base, k)
    }
    this.dirty.clear()
  }
  add(x: number, z: number, yaw: number, side: number, speed: number) {
    if (side === 0) {
      // Land in a stable stance. Walking jitter would leave several
      // slightly offset outlines when jumping repeatedly in one spot.
      for (const foot of [-1, 1]) {
        const rest = stance(foot)
        this.add(
          x + Math.cos(yaw) * rest.x + Math.sin(yaw) * rest.z,
          z - Math.sin(yaw) * rest.x + Math.cos(yaw) * rest.z,
          yaw + rest.yaw,
          foot,
          speed,
        )
      }
      return
    }
    const g = this.terrain
    if (g.rockAt(x, z) > 100) return
    const dx = (g.sample(x + 0.07, z) - g.sample(x - 0.07, z)) / 0.14
    const dz = (g.sample(x, z + 0.07) - g.sample(x, z - 0.07)) / 0.14
    const faces: Contact[] = []
    // Pass only neighbouring triangles to the worker, never a copy of the world.
    for (let a = tileOrigin(x - 3); a <= tileOrigin(x + 3); a += METRES)
      for (let b = tileOrigin(z - 3); b <= tileOrigin(z + 3); b += METRES) {
        const id = tileId(a, b),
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
      step: { args: [x, z, yaw, side, speed, this.time, dx, dz, ++this.sequence], faces },
    } satisfies Task)
  }
  clear() {
    this.expiry = []
    this.sequence = 0
    this.worker.postMessage({ time: this.time, clear: true })
  }
  fade(dt: number, wind: number) {
    if (wind <= 0) return
    this.time += dt * wind
    for (const [mesh, data] of this.blended) {
      combineOverlaps(data, this.time)
      mesh.updateVerticesData('color', data.colors)
      mesh.updateVerticesData('uv', data.uvs)
    }
    this.material.setFloat('trailTime', this.time)
    if (this.expiry.length && this.time >= this.expiry[0]) {
      while (this.expiry.length && this.time >= this.expiry[0]) this.expiry.shift()
      this.worker.postMessage({ time: this.time })
    }
  }
}
