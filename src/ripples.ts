import type { Plane } from '@babylonjs/core/Maths/math.plane'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import '@babylonjs/core/Meshes/thinInstanceMesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { rippleTemplate, type Surface } from './impression.ts'

export const RIPPLE_RADIUS = 11

// A single batch can span the whole circle around the player. Cull each
// parent before submitting its thousands of small triangles to the GPU.
function visibleFace(planes: Plane[], p: number[], i: number, displacement: number) {
  for (const {
    normal: { x, y, z },
    d,
  } of planes) {
    // The wake moves vertices vertically after CPU culling. Expand
    // planes only along their vertical component while it passes.
    const edge = -d - 0.04 - Math.abs(y) * displacement
    if (
      x * p[i] + y * p[i + 1] + z * p[i + 2] < edge &&
      x * p[i + 4] + y * p[i + 5] + z * p[i + 6] < edge &&
      x * p[i + 8] + y * p[i + 9] + z * p[i + 10] < edge
    )
      return false
  }
  return true
}

// Reuse one fine mesh per triangle shape (regular grid, ridge, stitching
// fans). Only the parent corners need to be uploaded as the camera moves.
export class Ripples {
  displacement = 0
  private batches = new Map<string, { mesh: Mesh; instances: number[]; visible: Float32Array }>()
  constructor(
    private scene: Scene,
    private material: ShaderMaterial,
  ) {
    scene.onBeforeActiveMeshesEvaluationObservable.add(() => this.cull())
  }
  clear() {
    for (const { instances } of this.batches.values()) instances.length = 0
  }

  add(base: Surface, k: number) {
    const { positions: p, normals: n, indices: t } = base
    const a = 3 * t[k],
      b = 3 * t[k + 1],
      c = 3 * t[k + 2]
    const key = [p[b] - p[a], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 2] - p[a + 2]].join(',')
    let batch = this.batches.get(key)
    if (!batch) {
      const mesh = new Mesh('wind ripples', this.scene)
      const data = new VertexData()
      Object.assign(data, rippleTemplate(base, k))
      data.applyToMesh(mesh)
      mesh.material = this.material
      // The instance matrix carries corner positions and surface gradients,
      // not a transform. The caller already selects faces near the viewer.
      mesh.doNotSyncBoundingInfo = true
      mesh.alwaysSelectAsActiveMesh = true
      mesh.isPickable = false
      mesh.freezeWorldMatrix()
      batch = { mesh, instances: [], visible: new Float32Array(0) }
      this.batches.set(key, batch)
    }
    batch.instances.push(
      p[a],
      p[a + 1],
      p[a + 2],
      n[a],
      p[b],
      p[b + 1],
      p[b + 2],
      n[b],
      p[c],
      p[c + 1],
      p[c + 2],
      n[c],
      n[a + 2],
      n[b + 2],
      n[c + 2],
      1,
    )
  }

  private cull() {
    for (const batch of this.batches.values()) {
      const { mesh, instances: p } = batch
      let count = 0,
        changed = false
      if (batch.visible.length < p.length) {
        batch.visible = new Float32Array(2 * p.length)
        mesh.thinInstanceSetBuffer('matrix', batch.visible, 16, false)
        changed = true
      }
      const out = batch.visible
      for (let i = 0; i < p.length; i += 16) {
        if (!visibleFace(this.scene.frustumPlanes, p, i, this.displacement)) continue
        // Static terrain: the first XZ corner uniquely identifies a
        // translated copy of this shape, even across tile boundaries.
        const j = count++ * 16
        if (!changed && j < mesh.thinInstanceCount * 16 && out[j] === p[i] && out[j + 2] === p[i + 2])
          continue
        changed = true
        for (let q = 0; q < 16; q++) out[j + q] = p[i + q]
      }
      mesh.setEnabled(count > 0)
      mesh.thinInstanceCount = count
      if (count && changed) mesh.thinInstanceBufferUpdated('matrix')
    }
  }
}
