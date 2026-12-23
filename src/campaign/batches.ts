import '@babylonjs/core/Meshes/thinInstanceMesh'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Model } from '../works/model.ts'

const mat = Matrix.Identity(),
  pos = Vector3.Zero(),
  size = Vector3.One(),
  q = Quaternion.Identity()

// The last row of each affine matrix is available for four animation
// channels. A whole column of marching troops costs a single draw.
export class Batch {
  readonly data: Float32Array
  readonly mesh: Mesh
  count = 0
  constructor(scene: Scene, shader: ShaderMaterial, name: string, model: Model, capacity: number) {
    this.data = new Float32Array(capacity * 16)
    const mesh = (this.mesh = model.mesh(scene, shader, name))
    mesh.alwaysSelectAsActiveMesh = true
    mesh.doNotSyncBoundingInfo = true
    mesh.freezeWorldMatrix()
    mesh.thinInstanceSetBuffer('matrix', this.data, 16, false)
    mesh.setEnabled(false)
  }
  put(
    x: number,
    y: number,
    z: number,
    yaw = 0,
    scale = 1,
    pitch = 0,
    bank = 0,
    a = 0,
    b = 0,
    c = 0,
    d = 1,
  ) {
    const k = this.count * 16
    if (k >= this.data.length) return
    const out = this.data
    this.count++
    if (!pitch && !bank) {
      const cs = Math.cos(yaw) * scale,
        sn = Math.sin(yaw) * scale
      out[k] = cs
      out[k + 1] = 0
      out[k + 2] = -sn
      out[k + 4] = 0
      out[k + 5] = scale
      out[k + 6] = 0
      out[k + 8] = sn
      out[k + 9] = 0
      out[k + 10] = cs
      out[k + 12] = x
      out[k + 13] = y
      out[k + 14] = z
    } else {
      Quaternion.RotationYawPitchRollToRef(yaw, pitch, bank, q)
      Matrix.ComposeToRef(size.setAll(scale), q, pos.set(x, y, z), mat)
      mat.copyToArray(out, k)
    }
    out[k + 3] = a
    out[k + 7] = b
    out[k + 11] = c
    out[k + 15] = d
  }
  flush(casters?: Mesh[]) {
    const count = this.count,
      mesh = this.mesh
    if (mesh.isEnabled() !== count > 0) mesh.setEnabled(count > 0)
    if (count) {
      mesh.thinInstanceCount = count
      mesh.thinInstanceBufferUpdated('matrix')
      if (casters) casters.push(mesh)
    }
    this.count = 0
  }
}
export type Pool = (name: string, make: () => Model, capacity: number, shadow?: boolean) => Batch
export function batches(scene: Scene, shader: ShaderMaterial) {
  const all: { batch: Batch; shadow: boolean }[] = []
  const make: Pool = (name, build, capacity, shadow = true) => {
    const batch = new Batch(scene, shader, name, build(), capacity)
    all.push({ batch, shadow })
    return batch
  }
  return {
    make,
    finish(casters: Mesh[]) {
      for (const { batch, shadow } of all) batch.flush(shadow ? casters : undefined)
    },
  }
}
