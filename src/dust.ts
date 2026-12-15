import type { Scene } from '@babylonjs/core/scene'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { HALF, N, STEP, rand, Terrain } from './terrain.ts'
import vertexSource from './shaders/dust.vert.glsl?raw'
import shared from './shaders/shared.glsl?raw'
import dust from './shaders/dust.glsl?raw'

// Place wisps where the crosswind clears a crest. Cull by patch.
export function drift(scene: Scene, terrain: Terrain) {
  const material = new ShaderMaterial(
    'spindrift',
    scene,
    { vertexSource, fragmentSource: shared + dust },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: ['worldViewProjection', 'eye', 'rightDir', 'clockTime', 'wind', 'sun', 'screenSize'],
      samplers: ['grain'],
      needAlphaBlending: true,
    },
  )
  material.backFaceCulling = false
  material.disableDepthWrite = true
  const random = rand(311)
  for (let z0 = -900; z0 < 900; z0 += 180)
    for (let x0 = -900; x0 < 900; x0 += 180) {
      const pos: number[] = [],
        info: number[] = [],
        uv: number[] = [],
        indices: number[] = []
      for (let i = 0; i < 2400; i++) {
        const x = x0 + random() * 180,
          z = z0 + random() * 180,
          h = terrain.sample(x, z)
        if (h > 45 || h - terrain.sample(x - 4, z) < 0.34 || h - terrain.sample(x + 5, z) < 0.52)
          continue
        const k = pos.length / 3,
          w = 4 + random() * 8,
          t = random(),
          density = 0.45 + random() * 0.85
        const cell = Math.round((x + HALF) / STEP) + N * Math.round((z + HALF) / STEP)
        if (terrain.light[cell * 4 + 2]) continue
        for (let j = 0; j < 4; j++) {
          pos.push(x, h, z)
          info.push(w, density, t)
        }
        uv.push(-1, -1, 1, -1, -1, 1, 1, 1)
        indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      }
      if (!pos.length) continue
      const mesh = new Mesh('wind', scene),
        data = new VertexData()
      data.positions = pos
      data.normals = info
      data.uvs = uv
      data.indices = indices
      data.applyToMesh(mesh)
      mesh.material = material
      mesh.freezeWorldMatrix()
    }
  // A small volume of individually lit airborne grains follows the camera.
  const flecks = new Mesh('grains', scene),
    data = new VertexData()
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    ix: number[] = []
  for (let i = 0; i < 1750; i++) {
    const k = i * 4,
      x = random(),
      y = random(),
      z = random(),
      size = random(),
      phase = random()
    for (let j = 0; j < 4; j++) {
      positions.push(x, y, z)
      normals.push(-1, size, phase)
    }
    uvs.push(-1, -1, 1, -1, -1, 1, 1, 1)
    ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  data.positions = positions
  data.normals = normals
  data.uvs = uvs
  data.indices = ix
  data.applyToMesh(flecks)
  flecks.alwaysSelectAsActiveMesh = true
  flecks.material = material
  return material
}
