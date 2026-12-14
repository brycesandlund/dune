import { Tracks } from './tracks.ts'
import { drift } from './dust.ts'
import { Engine } from '@babylonjs/core/Engines/engine'
import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import glslangJS from '@babylonjs/core/assets/glslang/glslang.js?url'
import glslangWasm from '@babylonjs/core/assets/glslang/glslang.wasm?url'
import twgslJS from '@babylonjs/core/assets/twgsl/twgsl.js?url'
import twgslWasm from '@babylonjs/core/assets/twgsl/twgsl.wasm?url'
import shared from './shaders/shared.glsl?raw'
import groundSrc from './shaders/ground.glsl?raw'
import skySrc from './shaders/sky.glsl?raw'
import { HALF, N, SIZE, STEP, Terrain, rand } from './terrain.ts'

export async function createEngine(canvas: HTMLCanvasElement) {
  if (!location.search.includes('webgl') && (await WebGPUEngine.IsSupportedAsync)) {
    try {
      const gpu = new WebGPUEngine(canvas, { antialias: false, audioEngine: false })
      await gpu.initAsync(
        { jsPath: glslangJS, wasmPath: glslangWasm },
        { jsPath: twgslJS, wasmPath: twgslWasm },
      )
      await gpu.prepareGlslangAndTintAsync()
      return gpu
    } catch (e) {
      console.warn('Trying WebGL 2', e)
    }
  }
  return new Engine(canvas, false, { audioEngine: false, stencil: false })
}

function landscape(scene: Scene, terrain: Terrain, shader: ShaderMaterial) {
  const width = 128,
    side = width + 1
  const indices = new Uint16Array(width * width * 6)
  let t = 0
  for (let j = 0; j < width; j++)
    for (let i = 0; i < width; i++) {
      const k = j * side + i
      indices[t++] = k
      indices[t++] = k + 1
      indices[t++] = k + side
      indices[t++] = k + side
      indices[t++] = k + 1
      indices[t++] = k + side + 1
    }
  const h = terrain.height
  for (let z = 0; z < SIZE; z += width)
    for (let x = 0; x < SIZE; x += width) {
      const tile = new Mesh('erg', scene)
      const data = new VertexData()
      const pos = new Float32Array(side * side * 3),
        normals = new Float32Array(pos.length)
      let v = 0
      for (let j = z; j <= z + width; j++)
        for (let i = x; i <= x + width; i++) {
          const k = i + j * N
          pos[v] = i * STEP - HALF
          pos[v + 1] = h[k]
          pos[v + 2] = j * STEP - HALF
          normals[v] = h[k - (i > 0 ? 1 : 0)] - h[k + (i < SIZE ? 1 : 0)]
          normals[v + 1] = 2 * STEP
          normals[v + 2] = h[k - (j > 0 ? N : 0)] - h[k + (j < SIZE ? N : 0)]
          v += 3
        }
      data.positions = pos
      data.normals = normals
      data.indices = indices
      data.applyToMesh(tile)
      tile.material = shader
      tile.freezeWorldMatrix()
    }
}

export function createWorld(engine: Engine | WebGPUEngine, terrain: Terrain) {
  const scene = new Scene(engine)
  const camera = new FreeCamera('eyes', Vector3.Zero(), scene)
  camera.minZ = 0.05
  camera.maxZ = 4400
  camera.fov = 1.08
  const random = rand(856)
  const grain = RawTexture.CreateRGBATexture(
    Uint8Array.from({ length: 512 * 512 * 4 }, () => random() * 256),
    512,
    512,
    scene,
    true,
    false,
    Texture.TRILINEAR_SAMPLINGMODE,
  )
  grain.wrapU = grain.wrapV = Texture.WRAP_ADDRESSMODE
  const light = RawTexture.CreateRGBATexture(
    terrain.light,
    N,
    N,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  )
  light.wrapU = light.wrapV = Texture.CLAMP_ADDRESSMODE
  const sun = new Vector3(),
    screen = new Vector2()
  function shader(name: string, fragment: string, land: boolean) {
    const vertexSource = `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      uniform vec3 eye;
      varying vec3 point;
      uniform float clockTime;
      ${land ? 'attribute vec3 normal; varying vec3 slope;' : ''}
      void main(){
        point=position;
        ${land ? 'slope=normal;' : 'point+=eye;'}
        gl_Position=worldViewProjection*vec4(position,1.);
        ${
          land
            ? `
        // Only shimmer in the distance. Keep the displacement subpixel.
        float haze=smoothstep(85.,470.,gl_Position.w);
        gl_Position.y+=gl_Position.w*.00065*haze*sin(1.7*position.x+clockTime*4.5+sin(position.z*.24-clockTime*1.75));
        `
            : ''
        }
      }`
    const mat = new ShaderMaterial(
      name,
      scene,
      { vertexSource, fragmentSource: shared + fragment },
      {
        attributes: land ? ['position', 'normal'] : ['position'],
        uniforms: [
          'worldViewProjection',
          'eye',
          'sun',
          'screenSize',
          'wind',
          'clockTime',
          ...(land ? ['grid', 'trackCenter', 'walker'] : []),
        ],
        samplers: land ? ['grain', 'lightMap', 'marks'] : ['grain'],
      },
    )
    mat.backFaceCulling = false
    mat.setTexture('grain', grain)
    return mat
  }
  const walker = new Vector3()
  const tracks = new Tracks(scene)
  const dust = drift(scene, terrain)
  const right = new Vector3()
  dust.setTexture('grain', grain)
  const sky = CreateBox('sky', { size: 3900 }, scene)
  const air = shader('sky', skySrc, false)
  sky.material = air
  const sand = shader('sand', groundSrc, true)
  sand.setTexture('lightMap', light)
  sand.setVector2('grid', new Vector2(N * STEP, N))
  sand.setTexture('marks', tracks.texture)
  landscape(scene, terrain, sand)
  function sunlight(degrees: number) {
    const a = (degrees * Math.PI) / 180
    sun.set(-1, Math.tan(a) * Math.sqrt(5), 2).normalize()
    terrain.illuminate(a)
    light.update(terrain.light)
  }
  function render(time: number, wind: number) {
    screen.set(engine.getRenderWidth(), engine.getRenderHeight())
    sky.position.copyFrom(camera.position)
    right.set(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y))
    dust.setVector3('rightDir', right)
    sand.setVector2('trackCenter', tracks.center)
    sand.setVector3('walker', walker)
    for (const mat of [air, sand, dust]) {
      mat.setVector3('eye', camera.position)
      mat.setVector2('screenSize', screen)
      mat.setVector3('sun', sun)
      mat.setFloat('clockTime', time)
      mat.setFloat('wind', wind)
    }
    scene.render()
  }
  return { camera, scene, render, sunlight, tracks, walker }
}
