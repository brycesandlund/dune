import type { Scene } from '@babylonjs/core/scene'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { wormUniforms } from './wormRenderer.ts'
import { rand } from './terrain.ts'
import vertexSource from './shaders/dust.vert.glsl?raw'
import shared from './shaders/shared.glsl?raw'
import dust from './shaders/dust.glsl?raw'

// Place wisps where the crosswind clears a crest. Cull by patch.
export function drift(scene: Scene) {
  const material = new ShaderMaterial(
    'spindrift',
    scene,
    { vertexSource, fragmentSource: shared + dust },
    {
      attributes: ['position', 'normal', 'uv'],
      uniforms: [
        'worldViewProjection',
        'eye',
        'rightDir',
        'clockTime',
        'wind',
        'gust',
        'sun',
        'skyLight',
        'sandstorm',
        'weatherDust',
        'solar',
        'screenSize',
        'grid',
        'center',
        'altitude',
        ...wormUniforms,
      ],
      samplers: ['grain', 'lightMap'],
      needAlphaBlending: true,
    },
  )
  material.backFaceCulling = false
  material.disableDepthWrite = true
  const random = rand(311)
  // A small volume of individually lit airborne grains follows the camera.
  const flecks = new Mesh('grains', scene),
    data = new VertexData()
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    ix: number[] = []
  // A second population is carried by the passing storm.
  const ambient = 1750,
    driven = 13800
  for (let i = 0; i < ambient + driven; i++) {
    const k = i * 4,
      x = random(),
      y = random(),
      z = random(),
      size = random(),
      phase = random()
    for (let j = 0; j < 4; j++) {
      positions.push(x, y, z)
      normals.push(i < ambient ? -1 : -2, size, phase)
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
  // Ambient grains come first. Storm visibility itself is volumetric and
  // never depends on the number of individual particles.
  function density(fraction: number) {
    flecks.subMeshes[0].indexCount = 6 * Math.round(ambient + driven * fraction)
  }
  return { material, density }
}
