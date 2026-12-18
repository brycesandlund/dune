import { wormRenderer, terrainWorms, terrainLight, dustFields } from './wormRenderer.ts'
import wake from './shaders/wake.glsl?raw'
import { stations } from './stations.ts'
import type { stormAt } from './storm.ts'
import postVertex from './shaders/station.vert.glsl?raw'
import postFragment from './shaders/station.glsl?raw'
import { projection, type Light } from './shadow.ts'
import { pole, west, type Sky } from './cycle.ts'
import { Constants } from '@babylonjs/core/Engines/constants'
import { exposureLife } from './sole.ts'
import { Tracks } from './tracks.ts'
import { drift } from './dust.ts'
import { Engine } from '@babylonjs/core/Engines/engine'
import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine'
import { Scene } from '@babylonjs/core/scene'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector2, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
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
import { CORNER_HORIZON, HORIZON, nextCenter } from './stream.ts'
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
  skyState: Sky,
  start?: { x: number; z: number },
) {
  const scene = new Scene(engine)
  let current = projection(skyState.key)
  const source = await openTerrain(
    scene,
    seed,
    nextCenter(start?.x ?? 0, 0),
    nextCenter(start?.z ?? 0, 0),
    current,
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
  const shadowUniforms = [
    'grid',
    'center',
    'oldCenter',
    'projectionNow',
    'projectionOld',
    'transition',
    'joints',
  ]
  const daylight = ['sun', 'solar', 'skyLight', 'sandstorm']
  const storm = new Vector4()
  const solar = new Vector3(),
    moonA = new Vector3(),
    moonB = new Vector3(),
    lighting = new Vector3()
  const sun = new Vector3(),
    screen = new Vector2()
  const waves = '#define RIPPLE_RADIUS ' + RIPPLE_RADIUS.toFixed(1) + '\n' + rippleSrc
  const surface = surfaceSrc
    .replace('#include<windBed>', waves)
    .replace('#include<wormWake>', terrainWorms + wake)
  function shader(name: string, mode: 'sky' | 'terrain' | 'detail' | 'prints') {
    const land = mode !== 'sky'
    const print = mode === 'prints'
    const defines = [
      '#define TERRAIN_WORMS',
      ...(land
        ? [
            '#define HORIZON ' + HORIZON.toFixed(1),
            '#define CORNER_HORIZON ' + CORNER_HORIZON.toFixed(1),
            '#define DEEP ' + (DEEP / 255).toFixed(8),
          ]
        : []),
      ...(print ? ['#define PRINTS', '#define EXPOSURE_LIFE ' + exposureLife.toFixed(1)] : []),
      ...(print || mode === 'detail' ? ['#define DETAIL'] : []),
    ]
    const fragment = land
      ? visibility + walkerSrc + waves + sandSrc + terrainLight + groundSrc
      : moons + terrainLight + skySrc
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
          ...daylight,
          'wormCount',
          'approaches',
          ...(land
            ? ['heat', 'stationPoint', 'footing', 'footPoint', 'beacon']
            : ['moonA', 'moonB', 'pole', 'west', 'sidereal', 'skyTime']),
          'screenSize',
          'wind',
          'clockTime',
          ...(print ? ['trailTime'] : []),
          ...(land ? shadowUniforms : []),
        ],
        samplers: land
          ? ['grain', 'lightMap', 'shadows', 'oldShadows', ...dustFields]
          : ['grain', ...dustFields],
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
      uniforms: [
        'world',
        'worldViewProjection',
        'pose',
        'eye',
        ...daylight,
        'screenSize',
        ...shadowUniforms,
      ],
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
  air.setVector3('pole', new Vector3(pole.x, pole.y, pole.z))
  air.setVector3('west', new Vector3(west.x, west.y, west.z))
  // Plumes can crest the terrain skyline beyond the sky box itself.
  // Leave the depth buffer to the dunes and other opaque geometry.
  air.disableDepthWrite = true
  sky.material = air
  const sand = shader('sand', 'terrain')
  const ripples = shader('wind ripples', 'detail')
  const prints = shader('boot tracks', 'prints')
  const worms = wormRenderer(scene, grain, [sand, ripples, prints, air], dust, terrain)
  const tracks = new Tracks(scene, terrain, prints, ripples)
  const post = new ShaderMaterial(
    'survey kit',
    scene,
    { vertexSource: postVertex, fragmentSource: shared + visibility + postFragment },
    {
      attributes: ['position', 'normal', 'color'],
      uniforms: [
        'world',
        'worldViewProjection',
        'eye',
        'scopePower',
        'clockTime',
        'wind',
        'screenSize',
        ...daylight,
        ...shadowUniforms,
      ],
      samplers: ['grain', 'shadows', 'oldShadows'],
    },
  )
  post.backFaceCulling = false
  post.setTexture('grain', grain)
  const sites = stations(scene, post, terrain)
  const lit = [sand, ripples, prints, clothes, post]
  for (const mat of [sand, ripples, prints]) mat.setTexture('lightMap', light)
  const center = new Vector2(terrain.cx, terrain.cz),
    oldCenter = new Vector2()
  let prior = current
  function bindMaps() {
    dust.setVector2('center', center)
    for (const mat of lit) {
      mat.setVector2('projectionNow', new Vector2(current.shear, Number(current.swap)))
      mat.setVector2('projectionOld', new Vector2(prior.shear, Number(prior.swap)))
      mat.setTexture('shadows', shadows)
      mat.setTexture('oldShadows', previous)
      mat.setVector2('grid', new Vector2(N * STEP, N))
      mat.setVector2('center', center)
      mat.setVector2('oldCenter', oldCenter)
    }
  }
  bindMaps()
  let changed = -Infinity
  function replace(lightProjection: Light, next: Uint8Array) {
    prior = current
    current = lightProjection
    terrain.shadows = next
    ;[previous, shadows] = [shadows, previous]
    shadows.update(next)
    changed =
      Math.hypot(center.x - oldCenter.x, center.y - oldCenter.y) < 300 ? performance.now() : -Infinity
    bindMaps()
  }
  const stream = landscape(
    scene,
    source,
    sand,
    dust,
    tracks,
    (batch) => {
      oldCenter.copyFrom(center)
      terrain.install(batch.field)
      center.set(terrain.cx, terrain.cz)
      light.update(terrain.light)
      replace(batch.light, batch.field.shadows)
    },
    (lightProjection, next) => {
      oldCenter.copyFrom(center)
      replace(lightProjection, next)
    },
  )
  function advance(x: number, z: number, state: Sky) {
    skyState = state
    const next = projection(state.key)
    const distance = Math.abs(next.angle - current.angle) + 0.4 * Math.abs(next.shear - current.shear)
    const refresh =
      next.swap !== current.swap ||
      next.reverse !== current.reverse ||
      distance > 0.01 ||
      (distance > 0.0015 && performance.now() - changed >= 1050)
    return stream.update(x, z, next, refresh)
  }
  function exposure(x: number, z: number) {
    return terrain.visibility(x, z, current)
  }
  const footPoint = new Vector2(),
    footing = new Vector4()
  function animate(
    player: Player,
    clock: number,
    breath: number,
    windTime: number,
    wind: number,
    swallowed = false,
  ) {
    body.setEnabled(!player.free && !swallowed)
    if (player.free || swallowed) {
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
    const { height, dx, dz } = player.footing
    footPoint.set(player.x, player.z)
    footing.set(height, dx, dz, Number(!player.free && !swallowed))
    for (const mat of [sand, ripples, prints]) {
      mat.setArray4('joints', pose.joints)
      mat.setVector2('footPoint', footPoint)
      mat.setVector4('footing', footing)
    }
  }
  const buried = new Vector3(0, -1000, 0)
  function render(
    time: number,
    wind: number,
    gust: number,
    seconds: number,
    heat: number,
    weather: ReturnType<typeof stormAt>,
  ) {
    const { first, second, key, solar: star, night, moonPower, beam, spin } = skyState
    sun.set(key.x, key.y, key.z)
    solar.set(star.x, star.y, star.z)
    lighting.set(night, moonPower, beam)
    air.setVector3('moonA', moonA.set(first.dir.x, first.dir.y, first.dir.z))
    air.setVector3('moonB', moonB.set(second.dir.x, second.dir.y, second.dir.z))
    air.setFloat('sidereal', spin)
    air.setFloat('skyTime', seconds)
    const station = sites.closest(camera.position.x, camera.position.z)
    post.setFloat('scopePower', Math.max(0, Math.min(1, (1.08 - camera.fov) * 2)))
    for (const mat of [sand, ripples, prints]) {
      mat.setFloat('heat', heat)
      if (station) mat.setVector3('stationPoint', station)
      mat.setVector3('beacon', sites.beacon ?? buried)
    }
    screen.set(engine.getRenderWidth(), engine.getRenderHeight())
    sky.position.copyFrom(camera.position)
    right.set(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y))
    dust.setVector3('rightDir', right)
    dust.setFloat('gust', gust)
    const nearFeet = Math.hypot(camera.position.x - footPoint.x, camera.position.z - footPoint.y) < 1
    const groundLevel = terrain.sample(camera.position.x, camera.position.z) + (nearFeet ? footing.x : 0)
    dust.setFloat('altitude', camera.position.y - groundLevel)
    tracks.updateSurface(camera.position.x, camera.position.z)
    storm.set(weather.front, weather.width, seconds, weather.height)
    for (const mat of [air, dust, ...lit, ...worms.materials]) {
      mat.setVector4('sandstorm', storm)
      mat.setVector3('eye', camera.position)
      mat.setVector2('screenSize', screen)
      mat.setVector3('sun', sun)
      mat.setVector3('solar', solar)
      mat.setVector3('skyLight', lighting)
      mat.setFloat('clockTime', time)
      mat.setFloat('wind', wind)
    }
    const transition = Math.min(1, (performance.now() - changed) / 1000)
    for (const mat of lit) mat.setFloat('transition', transition)
    worms.illuminate(sun, camera.position, wind, gust, groundLevel)
    scene.render()
  }
  return {
    camera,
    worms,
    scene,
    render,
    exposure,
    sites,
    tracks,
    animate,
    terrain,
    advance,
    stats: stream.stats,
  }
}
