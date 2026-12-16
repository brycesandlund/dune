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
import { travelClothes } from './outfit.ts'
import { Robe } from './robe.ts'
import { Pose } from './pose.ts'
import type { Player } from './player.ts'
import clothingVertex from './shaders/outfit.vert.glsl?raw'
import clothingFragment from './shaders/outfit.glsl?raw'
import visibility from './shaders/visibility.glsl?raw'
import shared from './shaders/shared.glsl?raw'
import surfaceSrc from './shaders/surface.vert.glsl?raw'
import rippleSrc from './shaders/ripples.glsl?raw'
import { RIPPLE_RADIUS } from './ripples.ts'
import sandSrc from './shaders/sand.glsl?raw'
import walkerSrc from './shaders/walker.glsl?raw'
import groundSrc from './shaders/ground.glsl?raw'
import moons from './shaders/moons.glsl?raw'
import skySrc from './shaders/sky.glsl?raw'
import { DEEP } from './geography.ts'
import { HORIZON, nextCenter } from './stream.ts'
import { openTerrain, landscape } from './landscape.ts'
import { LANES, N, STEP, rand } from './terrain.ts'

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

export async function createWorld(
  engine: Engine | WebGPUEngine,
  seed: number,
  start?: { x: number; z: number },
) {
  const scene = new Scene(engine)
  const source = await openTerrain(
    scene,
    seed,
    nextCenter(start?.x ?? 0, 0),
    nextCenter(start?.z ?? 0, 0),
  )
  const { terrain } = source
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
  const shadowMap = () =>
    RawTexture.CreateRTexture(
      terrain.shadows,
      LANES,
      N,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
      Constants.TEXTURETYPE_UNSIGNED_BYTE,
    )
  let shadows = shadowMap(),
    previous = shadowMap()
  for (const map of [shadows, previous]) map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE
  const shadowUniforms = ['grid', 'center', 'oldCenter', 'transition', 'joints']
  const sun = new Vector3(),
    screen = new Vector2()
  const waves = '#define RIPPLE_RADIUS ' + RIPPLE_RADIUS.toFixed(1) + '\n' + rippleSrc
  const surface = surfaceSrc.replace('#include<windBed>', waves)
  function shader(name: string, mode: 'sky' | 'terrain' | 'detail' | 'prints') {
    const land = mode !== 'sky'
    const print = mode === 'prints'
    const defines = [
      ...(land
        ? ['#define HORIZON ' + HORIZON.toFixed(1), '#define DEEP ' + (DEEP / 255).toFixed(8)]
        : []),
      ...(print ? ['#define PRINTS', '#define EXPOSURE_LIFE ' + exposureLife.toFixed(1)] : []),
      ...(print || mode === 'detail' ? ['#define DETAIL'] : []),
    ]
    const fragment = land ? visibility + walkerSrc + waves + sandSrc + groundSrc : moons + skySrc
    const vertexSource = land
      ? surface
      : `
      precision highp float;
      attribute vec3 position;
      uniform mat4 worldViewProjection;
      uniform vec3 eye;
      varying vec3 point;
      void main(){
        point=position+eye;
        gl_Position=worldViewProjection*vec4(position,1.);
      }`
    const mat = new ShaderMaterial(
      name,
      scene,
      { vertexSource, fragmentSource: shared + fragment },
      {
        defines,
        attributes: print
          ? ['position', 'normal', 'color', 'uv']
          : mode === 'terrain'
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
          ...(land ? shadowUniforms : []),
        ],
        samplers: land ? ['grain', 'lightMap', 'shadows', 'oldShadows'] : ['grain'],
      },
    )
    mat.backFaceCulling = false
    mat.setTexture('grain', grain)
    return mat
  }
  const pose = new Pose()
  const body = new Mesh('traveller', scene)
  const skin = new VertexData()
  Object.assign(skin, travelClothes())
  skin.applyToMesh(body)
  body.isPickable = false
  body.alwaysSelectAsActiveMesh = true
  const clothes = new ShaderMaterial(
    'travel clothes',
    scene,
    { vertexSource: clothingVertex, fragmentSource: shared + visibility + clothingFragment },
    {
      attributes: ['position', 'normal', 'color', 'uv', 'uv2'],
      uniforms: ['world', 'worldViewProjection', 'pose', 'eye', 'sun', 'screenSize', ...shadowUniforms],
      samplers: ['grain', 'shadows', 'oldShadows'],
    },
  )
  clothes.backFaceCulling = false
  clothes.setTexture('grain', grain)
  body.material = clothes
  const drape = new Robe()
  const robe = new Mesh('robe', scene)
  robe.parent = body
  robe.isPickable = false
  robe.alwaysSelectAsActiveMesh = true
  const panel = new VertexData()
  Object.assign(panel, drape)
  panel.applyToMesh(robe, true)
  robe.material = clothes
  const dust = drift(scene)
  const right = new Vector3()
  dust.setTexture('grain', grain)
  dust.setTexture('lightMap', light)
  dust.setVector2('grid', new Vector2(N * STEP, N))
  const sky = CreateBox('sky', { size: 3900 }, scene)
  const air = shader('sky', 'sky')
  sky.material = air
  const sand = shader('sand', 'terrain')
  const ripples = shader('wind ripples', 'detail')
  const prints = shader('boot tracks', 'prints')
  const tracks = new Tracks(scene, terrain, prints, ripples)
  const lit = [sand, ripples, prints, clothes]
  for (const mat of [sand, ripples, prints]) mat.setTexture('lightMap', light)
  const center = new Vector2(terrain.cx, terrain.cz),
    oldCenter = new Vector2()
  function bindMaps() {
    dust.setVector2('center', center)
    for (const mat of lit) {
      mat.setTexture('shadows', shadows)
      mat.setTexture('oldShadows', previous)
      mat.setVector2('grid', new Vector2(N * STEP, N))
      mat.setVector2('center', center)
      mat.setVector2('oldCenter', oldCenter)
    }
  }
  bindMaps()
  let angle = Math.PI / 18,
    changed = -Infinity
  const stream = landscape(scene, source, sand, dust, tracks, (batch) => {
    oldCenter.copyFrom(center)
    terrain.install(batch.field)
    center.set(terrain.cx, terrain.cz)
    if (batch.angle !== angle) terrain.illuminate(angle)
    light.update(terrain.light)
    ;[previous, shadows] = [shadows, previous]
    shadows.update(terrain.shadows)
    // At low sun a new distant blocker can cast into the overlap.
    changed =
      Math.hypot(center.x - oldCenter.x, center.y - oldCenter.y) < 300 ? performance.now() : -Infinity
    bindMaps()
  })
  function sunlight(degrees: number) {
    const a = (degrees * Math.PI) / 180
    sun.set(-1, Math.tan(a) * Math.sqrt(5), 2).normalize()
    if (a === angle) return
    angle = a
    changed = -Infinity
    terrain.illuminate(a)
    shadows.update(terrain.shadows)
  }
  function advance(x: number, z: number) {
    return stream.update(x, z, angle)
  }
  function animate(player: Player, clock: number, breath: number, windTime: number, wind: number) {
    body.setEnabled(!player.free)
    if (player.free) {
      pose.joints[3] = 0
    } else {
      pose.update(player, clock, breath)
      body.position.set(player.x, player.y, player.z)
      body.rotation.y = player.yaw
      // Skip the cloth sweep and buffer uploads while looking out at the horizon.
      robe.isVisible = player.pitch > 0.12
      if (robe.isVisible) {
        drape.update(pose, player, windTime, wind)
        robe.updateVerticesData('position', drape.positions)
        robe.updateVerticesData('normal', drape.normals)
      }
      clothes.setMatrices('pose', pose.bones)
      clothes.setArray4('joints', pose.joints)
      // As the neck pitches forward the eyes clear the chest and belt.
      camera.position.x += Math.sin(player.yaw) * pose.lean
      camera.position.z += Math.cos(player.yaw) * pose.lean
    }
    for (const mat of [sand, ripples, prints]) mat.setArray4('joints', pose.joints)
  }
  function render(time: number, wind: number, gust: number) {
    screen.set(engine.getRenderWidth(), engine.getRenderHeight())
    sky.position.copyFrom(camera.position)
    right.set(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y))
    dust.setVector3('rightDir', right)
    dust.setFloat('gust', gust)
    dust.setFloat('altitude', camera.position.y - terrain.sample(camera.position.x, camera.position.z))
    tracks.updateSurface(camera.position.x, camera.position.z)
    for (const mat of [air, sand, ripples, dust, prints, clothes]) {
      mat.setVector3('eye', camera.position)
      mat.setVector2('screenSize', screen)
      mat.setVector3('sun', sun)
      mat.setFloat('clockTime', time)
      mat.setFloat('wind', wind)
    }
    const transition = Math.min(1, (performance.now() - changed) / 1000)
    for (const mat of lit) mat.setFloat('transition', transition)
    scene.render()
  }
  return { camera, scene, render, sunlight, tracks, animate, terrain, advance, stats: stream.stats }
}
