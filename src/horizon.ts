import { Constants } from '@babylonjs/core/Engines/constants'
import { BoundingInfo } from '@babylonjs/core/Culling/boundingInfo'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { distantRadius, distantStep, distantWidth } from './backdrop.ts'
import type { Batch } from './stream.ts'

// Both terrain vertex shaders read the very same coarse triangle. Keep
// these textures in the vertex stage, leaving the fragment sampler budget
// available for the near bed, cast shadows and all six dust volumes.
export const ridgeMaps = ['ridgeBed', 'ridgeLight', 'previousRidgeLight']
export const ridgeDefines = [
  '#define RIDGE_RADIUS ' + distantRadius,
  '#define RIDGE_STEP ' + distantStep.toFixed(1),
]

export function skyline(
  scene: Scene,
  material: ShaderMaterial,
  sand: ShaderMaterial,
  initial: Pick<Batch, 'bed' | 'ridge'>,
  cx: number,
  cz: number,
) {
  const bed = RawTexture.CreateRGBATexture(
    initial.bed,
    distantWidth,
    distantWidth,
    scene,
    false,
    false,
    Texture.NEAREST_SAMPLINGMODE,
    Constants.TEXTURETYPE_FLOAT,
  )
  const light = () =>
    RawTexture.CreateRTexture(
      initial.ridge,
      distantWidth,
      distantWidth,
      scene,
      false,
      false,
      Texture.NEAREST_SAMPLINGMODE,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
    )
  let current = light(),
    previous = light()
  function bind() {
    for (const mat of [material, sand]) {
      mat.setTexture('ridgeBed', bed)
      mat.setTexture('ridgeLight', current)
      mat.setTexture('previousRidgeLight', previous)
    }
  }
  bind()
  // One immutable grid shared by all the patches. The worker supplies
  // elevations, so crossing a tile boundary never rebuilds meshes here.
  const count = 10,
    cells = (2 * distantRadius) / count,
    n = cells + 1,
    size = cells * distantStep
  const positions = new Float32Array(n * n * 3),
    indices = new Uint16Array(cells * cells * 6)
  for (let z = 0, k = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const i = z * n + x
      positions[3 * i] = x * distantStep
      positions[3 * i + 2] = z * distantStep
      if (x === cells || z === cells) continue
      indices[k++] = i
      indices[k++] = i + n
      indices[k++] = i + 1
      indices[k++] = i + 1
      indices[k++] = i + n
      indices[k++] = i + n + 1
    }
  const data = new VertexData()
  Object.assign(data, { positions, indices })
  const tiles: { mesh: Mesh; x: number; z: number }[] = []
  for (let j = -count / 2; j < count / 2; j++)
    for (let i = -count / 2; i < count / 2; i++) {
      const x = i * size,
        z = j * size
      if (
        Math.hypot(
          Math.max(0, Math.abs(x + size / 2) - size / 2),
          Math.max(0, Math.abs(z + size / 2) - size / 2),
        ) >
        distantRadius * distantStep
      )
        continue
      const mesh = new Mesh('far range ' + i + ',' + j, scene)
      if (tiles.length) tiles[0].mesh.geometry!.applyToMesh(mesh)
      else data.applyToMesh(mesh)
      mesh.isPickable = false
      mesh.material = material
      mesh.setBoundingInfo(new BoundingInfo(new Vector3(0, -120, 0), new Vector3(size, 960, size)))
      tiles.push({ mesh, x, z })
    }
  function align(x0: number, z0: number) {
    for (const { mesh, x, z } of tiles) mesh.position.set(x0 + x, 0, z0 + z)
  }
  align(cx, cz)
  return {
    shift(batch: Batch) {
      align(batch.field.cx, batch.field.cz)
      bed.update(batch.bed)
    },
    relight(ridge: Uint8Array) {
      ;[current, previous] = [previous, current]
      current.update(ridge)
      bind()
    },
  }
}
