import { Constants } from '@babylonjs/core/Engines/constants'
import { exposureLife } from './sole.ts'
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
import sandSrc from './shaders/sand.glsl?raw'
import walkerSrc from './shaders/walker.glsl?raw'
import groundSrc from './shaders/ground.glsl?raw'
import skySrc from './shaders/sky.glsl?raw'
import { meshBuilder, TILE } from './mesh.ts'
import { LANES, N, SIZE, STEP, Terrain, rand } from './terrain.ts'

export async function createEngine(canvas: HTMLCanvasElement) {
  if (!location.search.includes('webgl') && (await WebGPUEngine.IsSupportedAsync)) {
    try {
      const gpu = new WebGPUEngine(canvas, {
        antialias: !new URLSearchParams(location.search).has('noaa'),
        audioEngine: false,
      })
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

function landscape(scene: Scene, terrain: Terrain, shader: ShaderMaterial, tracks: Tracks) {
  const build = meshBuilder(terrain)
  for (let z = 0; z < SIZE; z += TILE)
    for (let x = 0; x < SIZE; x += TILE) {
      const tile = new Mesh('erg', scene)
      const data = new VertexData()
      const base = build(x, z)
      tracks.register(x, z, tile, base)
      Object.assign(data, base)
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
  const shadows = RawTexture.CreateRTexture(
    terrain.shadows,
    LANES,
    N,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
  )
  shadows.wrapU = shadows.wrapV = Texture.CLAMP_ADDRESSMODE
  const sun = new Vector3(),
    screen = new Vector2()
  function shader(name: string, fragment: string, land: boolean, print = false) {
    const vertexSource = `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      uniform vec3 eye;
      varying vec3 point;
      uniform float clockTime;
      ${land ? 'attribute vec3 normal; varying vec3 slope;' : ''}
      ${
        print
          ? `attribute vec4 color;
        attribute vec2 uv;
        uniform float trailTime;
        varying vec4 impression;
      `
          : ''
      }
      void main(){
        point=position;
        ${land ? 'slope=normal;' : 'point+=eye;'}
        ${
          print
            ? `
          float wear=(trailTime-color.z)/${exposureLife.toFixed(1)};
          float strength=color.w*(1.-smoothstep(0.,1.,wear));
          point.y+=color.x*strength;
          impression=vec4(uv*strength,color.y*strength,color.x*strength);
        `
            : ''
        }
        gl_Position=worldViewProjection*vec4(${print ? 'point' : 'position'},1.);
        ${
          land
            ? `
        // Only shimmer in the distance. Keep the displacement subpixel.
        float haze=smoothstep(85.,470.,gl_Position.w);
        gl_Position.y+=gl_Position.w*.00032*haze*sin(.62*position.x+clockTime*4.5+sin(position.z*.24-clockTime*1.75));
        `
            : ''
        }
      }`
    const mat = new ShaderMaterial(
      name,
      scene,
      { vertexSource, fragmentSource: shared + fragment },
      {
        attributes: print
          ? ['position', 'normal', 'color', 'uv']
          : land
            ? ['position', 'normal']
            : ['position'],
        uniforms: [
          'worldViewProjection',
          'eye',
          'sun',
          'screenSize',
          'wind',
          'clockTime',
          ...(print ? ['trailTime'] : []),
          ...(land ? ['grid', 'walker'] : []),
        ],
        samplers: land ? ['grain', 'lightMap', 'shadows'] : ['grain'],
      },
    )
    mat.backFaceCulling = false
    mat.setTexture('grain', grain)
    return mat
  }
  const walker = new Vector3()
  const dust = drift(scene, terrain)
  const right = new Vector3()
  dust.setTexture('grain', grain)
  const sky = CreateBox('sky', { size: 3900 }, scene)
  const air = shader('sky', skySrc, false)
  sky.material = air
  const sand = shader('sand', walkerSrc + sandSrc + groundSrc, true)
  const prints = shader('boot tracks', '#define PRINTS\n' + walkerSrc + sandSrc + groundSrc, true, true)
  const tracks = new Tracks(scene, terrain, prints)
  for (const mat of [sand, prints]) {
    mat.setTexture('lightMap', light)
    mat.setTexture('shadows', shadows)
    mat.setVector2('grid', new Vector2(N * STEP, N))
  }
  landscape(scene, terrain, sand, tracks)
  function sunlight(degrees: number) {
    const a = (degrees * Math.PI) / 180
    sun.set(-1, Math.tan(a) * Math.sqrt(5), 2).normalize()
    terrain.illuminate(a)
    shadows.update(terrain.shadows)
  }
  function render(time: number, wind: number) {
    screen.set(engine.getRenderWidth(), engine.getRenderHeight())
    sky.position.copyFrom(camera.position)
    right.set(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y))
    dust.setVector3('rightDir', right)
    sand.setVector3('walker', walker)
    prints.setVector3('walker', walker)
    for (const mat of [air, sand, dust, prints]) {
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
