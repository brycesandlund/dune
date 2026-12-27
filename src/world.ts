import { insideValley } from './plateau.ts'
import { Flight, landingPads } from './flight.ts'
import { shields } from './works/shields.ts'
import { hangar } from './works/wings.ts'
import { scarOf, wavefront, scarRadius, relayDuration } from './strikes.ts'
import { Burst } from './works/plume.ts'
import stone from './shaders/stone.glsl?raw'
import { burrows, shelter, city, cityLevel } from './landmarks.ts'
import courtLight from './shaders/court.glsl?raw'
import caveLight from './shaders/cave.glsl?raw'
import { Lockers } from './works/lockers.ts'
import { newJourney, has } from './journey.ts'
import { Company, maxSupports } from './people/company.ts'
import { Works } from './works/scene.ts'
import { downwashVolume } from './works/haze.ts'
import { castShadows, castUniforms, castMaps } from './works/sun.ts'
import objectShadow from './shaders/cast.glsl?raw'
import fieldLight from './shaders/fieldLight.glsl?raw'
import { south } from './campaign/atlas.ts'
import { FieldLife } from './campaign/fieldLife.ts'
import { campaignView } from './campaign/view.ts'
import formation from './shaders/formation.glsl?raw'
import worksVertex from './shaders/works.vert.glsl?raw'
import worksPixel from './shaders/works.glsl?raw'
import ridgeVertex from './shaders/ridge.vert.glsl?raw'
import ridge from './shaders/ridge.glsl?raw'
import { skyline, ridgeDefines, ridgeMaps } from './horizon.ts'
import farVertex from './shaders/horizon.vert.glsl?raw'
import farFragment from './shaders/horizon.glsl?raw'
import { wormRenderer, flow, terrainWorms, terrainLight, dustFields } from './wormRenderer.ts'
import wake from './shaders/wake.glsl?raw'
import { stations } from './stations.ts'
import { dustWeather, type stormAt } from './storm.ts'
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
import { clothDye } from './people/dyes.ts'
import { travelClothes } from './outfit.ts'
import { Robe } from './robe.ts'
import { Pose } from './pose.ts'
import type { Player } from './player.ts'
import clothingVertex from './shaders/outfit.vert.glsl?raw'
import clothingFragment from './shaders/outfit.glsl?raw'
import visibility from './shaders/visibility.glsl?raw'
import common from './shaders/shared.glsl?raw'
import wash from './shaders/wash.glsl?raw'
import { maxCuts } from './scour.ts'
import surfaceSrc from './shaders/surface.vert.glsl?raw'
import { firstShoe, shoePitch } from './works/belt.ts'
import stampSrc from './shaders/stamp.glsl?raw'
import rippleSrc from './shaders/ripples.glsl?raw'
import { RIPPLE_RADIUS } from './ripples.ts'
import sandSrc from './shaders/sand.glsl?raw'
import walkerSrc from './shaders/walker.glsl?raw'
import wormShade from './shaders/wormShade.glsl?raw'
import groundSrc from './shaders/ground.glsl?raw'
import moons from './shaders/moons.glsl?raw'
import skySrc from './shaders/sky.glsl?raw'
import { DEEP } from './geography.ts'
import { CORNER_HORIZON, HORIZON, nextCenter, terrainFocus } from './stream.ts'
import { openTerrain, landscape } from './landscape.ts'
import { LANES, N, STEP, rand } from './terrain.ts'

async function startGPU(canvas: HTMLCanvasElement) {
  if (!(await WebGPUEngine.IsSupportedAsync)) return
  const gpu = new WebGPUEngine(canvas, {
    antialias: !new URLSearchParams(location.search).has('noaa'),
    audioEngine: false,
    // A 24-bit fixed depth buffer loses metres of separation at the
    // skyline with a 5 cm near plane. No passes use stencil. Request
    // depth32float and keep precision where the distant cliffs meet.
    stencil: false,
  })
  await gpu.initAsync(
    { jsPath: glslangJS, wasmPath: glslangWasm },
    { jsPath: twgslJS, wasmPath: twgslWasm },
  )
  await gpu.prepareGlslangAndTintAsync()
  gpu.useReverseDepthBuffer = true
  return gpu
}

export async function createEngine(canvas: HTMLCanvasElement) {
  if (!new URLSearchParams(location.search).has('webgl')) {
    // Under contention a second window can wait indefinitely for a GPU
    // device. Fall back in place, preserving the existing world connection.
    const startup = startGPU(canvas)
    let timer: number | undefined
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('WebGPU startup timed out')), 5500)
      })
      const gpu = await Promise.race([startup, deadline])
      if (gpu) return gpu
    } catch (e) {
      console.warn('Trying WebGL 2', e)
      // A canvas cannot change context type. Retire a late device on its
      // original canvas without letting it take over the running game.
      const fresh = canvas.cloneNode(false) as HTMLCanvasElement
      canvas.replaceWith(fresh)
      canvas = fresh
      void startup.then(
        (late) => late?.dispose(),
        () => {},
      )
    } finally {
      clearTimeout(timer)
    }
  }
  return new Engine(canvas, false, { audioEngine: false, stencil: false })
}

export async function createWorld(
  engine: Engine | WebGPUEngine,
  seed: number,
  skyState: Sky,
  start?: { x: number; z: number },
  journey = newJourney(),
  outfit = 28,
) {
  const scene = new Scene(engine)
  // Gameplay owns the canvas. Babylon's default pointerdown handler cancels
  // native mouse events whenever the browser is outside pointer lock.
  scene.detachControl()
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
  // WebGL's default window depth is fixed point. Keep the near clip just
  // in front of the eye for additional precision there.
  camera.minZ = engine.useReverseDepthBuffer ? 0.05 : 0.15
  camera.maxZ = 8200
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
  // Linear slopes and occlusion from tools/strata.py. Reuse one mip chain
  // across projection axes, distance bands and all terrain materials.
  const strata = new Texture('/strata.png', scene, false, false, Texture.TRILINEAR_SAMPLINGMODE)
  strata.wrapU = strata.wrapV = Texture.WRAP_ADDRESSMODE
  strata.gammaSpace = false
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
  const shared = '#define DOWNWASH\n' + common.replace('// @wash', wash + caveLight)
  const daylight = [
    'sun',
    'solar',
    'firelight',
    'fronts',
    'scorch',
    'canopy',
    'pulse',
    'skyLight',
    'sandstorm',
    'weatherDust',
    'extraction',
    'downdraft',
    'hall',
    'underCover',
    'capital',
  ]
  const pan = new Vector4(),
    sweep = new Vector4()
  const extraction = new Vector4(),
    downwash = new Vector4(),
    hall = new Vector4()
  const storm = new Vector4(),
    capital = new Vector4(city.x, cityLevel, city.z, 0)
  const solar = new Vector3(),
    moonA = new Vector3(),
    moonB = new Vector3(),
    lighting = new Vector3()
  const sun = new Vector3(),
    screen = new Vector2()
  const waves =
    '#define RIPPLE_RADIUS ' +
    RIPPLE_RADIUS.toFixed(1) +
    '\n' +
    rippleSrc +
    stampSrc.replace('SHOE_PITCH', shoePitch.toFixed(8)).replace('FIRST_SHOE', firstShoe.toFixed(8))
  const surface = surfaceSrc
    .replace('#include<ridge>', ridgeVertex)
    .replace('#include<windBed>', waves)
    .replace(
      '#include<wormWake>',
      terrainWorms +
        wake
          .replace('CUT_VECTORS', String(maxCuts * 2))
          .replace('SUPPORT_VECTORS', String(maxSupports * 2)),
    )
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
      ...(mode === 'terrain' ? ridgeDefines : []),
      ...(print ? ['#define PRINTS', '#define EXPOSURE_LIFE ' + exposureLife.toFixed(1)] : []),
      ...(print || mode === 'detail' ? ['#define DETAIL'] : []),
    ]
    const fragment = land
      ? visibility +
        objectShadow +
        walkerSrc +
        waves +
        sandSrc +
        terrainLight +
        flow +
        stone +
        courtLight +
        wormShade +
        (mode === 'terrain' ? ridge : '') +
        groundSrc
      : moons + terrainLight + flow + skySrc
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
#ifdef USE_REVERSE_DEPTHBUFFER
        gl_Position.z=0.;
#else
        gl_Position.z=gl_Position.w;
#endif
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
            ? [
                'heat',
                'focusXZ',
                'stationPoint',
                'footing',
                'footPoint',
                'supportCount',
                'supports',
                'beacon',
                'cutCount',
                'cuts',
                'pan',
                'sweep',
              ]
            : ['moonA', 'moonB', 'pole', 'west', 'sidereal', 'skyTime', 'armada']),
          'screenSize',
          'wind',
          'clockTime',
          ...(print ? ['trailTime'] : []),
          ...(land ? ['contacts', 'suited', 'inHand', ...shadowUniforms, ...castUniforms] : []),
        ],
        samplers: land
          ? [
              'grain',
              'washVolume',
              'lightMap',
              'strataMap',
              'shadows',
              'oldShadows',
              ...castMaps,
              ...dustFields,
              'surgeBed',
              ...(mode === 'terrain' ? ridgeMaps : []),
            ]
          : ['grain', 'washVolume', ...dustFields, 'surgeBed'],
      },
    )
    mat.backFaceCulling = false
    mat.setTexture('grain', grain)
    if (land) mat.setTexture('strataMap', strata)
    return mat
  }
  const pose = new Pose()
  const body = new Mesh('traveller', scene)
  const inHand = new Vector4()
  let suited = has(journey, 'stillsuit')
  const dress = () => Object.assign(new VertexData(), travelClothes(suited)).applyToMesh(body)
  dress()
  body.isPickable = false
  body.alwaysSelectAsActiveMesh = true
  const clothes = new ShaderMaterial(
    'travel clothes',
    scene,
    {
      vertexSource: clothingVertex,
      fragmentSource: shared + visibility + fieldLight + clothingFragment,
    },
    {
      attributes: ['position', 'normal', 'color', 'uv', 'uv2'],
      uniforms: [
        'world',
        'worldViewProjection',
        'pose',
        'suited',
        'robeDye',
        'armed',
        'beltLight',
        'airLight',
        'eye',
        ...daylight,
        'screenSize',
        ...shadowUniforms,
      ],
      samplers: ['grain', 'washVolume', 'shadows', 'oldShadows'],
    },
  )
  const tint = clothDye(outfit)
  clothes.setVector3('robeDye', new Vector3(tint[0], tint[1], tint[2]))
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
  const { material: dust, density } = drift(scene)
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
  // Draw the sky once the depth buffer contains the nearby surfaces.
  // A covered sky pixel can otherwise march all the way through a dust
  // bank, only for the ground or the front of a vehicle to replace it.
  scene.setRenderingOrder(0, (a, b) => Number(a.getMesh() === sky) - Number(b.getMesh() === sky))
  const sand = shader('sand', 'terrain')
  const ripples = shader('wind ripples', 'detail')
  const prints = shader('boot tracks', 'prints')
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
      samplers: ['grain', 'washVolume', 'shadows', 'oldShadows'],
    },
  )
  post.backFaceCulling = false
  post.setTexture('grain', grain)
  const sites = stations(scene, post, terrain)
  const far = new ShaderMaterial(
    'horizon',
    scene,
    {
      vertexSource: farVertex.replace('#include<ridge>', ridgeVertex),
      fragmentSource: shared + terrainLight + flow + stone + ridge + farFragment,
    },
    {
      defines: [
        '#define TERRAIN_WORMS',
        ...ridgeDefines,
        '#define HORIZON ' + HORIZON.toFixed(1),
        '#define CORNER_HORIZON ' + CORNER_HORIZON.toFixed(1),
      ],
      attributes: ['position'],
      uniforms: [
        'world',
        'center',
        'focusXZ',
        'reliefSpan',
        'oldCenter',
        'transition',
        'worldViewProjection',
        'eye',
        ...daylight,
        'clockTime',
        'wind',
        'screenSize',
        'wormCount',
        'approaches',
      ],
      samplers: ['grain', 'strataMap', 'washVolume', ...dustFields, 'surgeBed', 'wideBed', ...ridgeMaps],
    },
  )
  far.backFaceCulling = false
  far.setTexture('grain', grain)
  far.setTexture('strataMap', strata)
  const ranges = skyline(scene, far, sand, source, terrain.cx, terrain.cz)
  const machinery = new ShaderMaterial(
    'field works',
    scene,
    {
      vertexSource: formation + worksVertex,
      fragmentSource:
        shared +
        visibility +
        objectShadow +
        stone +
        courtLight +
        terrainLight +
        flow +
        wormShade +
        fieldLight +
        worksPixel,
    },
    {
      defines: ['#define TERRAIN_WORMS'],
      attributes: ['position', 'normal', 'color', 'uv'],
      uniforms: [
        'houseColour',
        'world',
        'worldViewProjection',
        'eye',
        'screenSize',
        'clockTime',
        'wind',
        ...daylight,
        ...shadowUniforms,
        ...castUniforms,
        'beltLight',
        'airLight',
        'scuffs',
        'wormCount',
        'approaches',
      ],
      samplers: [
        'grain',
        'strataMap',
        'washVolume',
        'shadows',
        'oldShadows',
        ...castMaps,
        ...dustFields,
        'surgeBed',
      ],
    },
  )
  machinery.backFaceCulling = false
  machinery.setTexture('grain', grain)
  machinery.setTexture('strataMap', strata)
  const shadowsOf = castShadows(scene, [sand, ripples, prints, machinery])
  const worms = wormRenderer(
    scene,
    grain,
    [sand, ripples, prints, air, far, machinery],
    dust,
    terrain,
    shadowsOf,
  )
  const works = new Works(scene, machinery, terrain, journey)
  const fieldLife = new FieldLife(terrain.seed, works)
  const campaign = campaignView(scene, machinery, journey, terrain, works, grain, air, fieldLife)
  const lockers = new Lockers(terrain, works)
  const fleet = landingPads.map((_, i) => new Flight(journey, terrain, i))
  const flight = fleet[0]
  const aircraft = hangar(scene, works, fleet)
  const fields = shields(scene, grain, aircraft.patrol, flight)
  const company = new Company(terrain, works, journey)
  const lit = [sand, ripples, prints, clothes, post, machinery]
  const disperse = downwashVolume(scene, grain, [air, far, ...lit])
  for (const mat of [sand, ripples, prints]) mat.setTexture('lightMap', light)
  const center = new Vector2(terrain.cx, terrain.cz),
    oldCenter = new Vector2()
  let prior = current
  function bindMaps() {
    dust.setVector2('center', center)
    far.setVector2('center', center)
    far.setVector2('oldCenter', oldCenter)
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
  let upload: { light: Light; map: Uint8Array; ridge: Uint8Array; row: number } | undefined
  function replace(lightProjection: Light, next: Uint8Array, ridgeLight: Uint8Array, staged = false) {
    // A terrain shift also supersedes any partial update to the old window.
    upload = undefined
    ranges.relight(ridgeLight)
    prior = current
    current = lightProjection
    terrain.shadows = next
    ;[previous, shadows] = [shadows, previous]
    if (!staged) shadows.update(next)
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
      ranges.shift(batch)
      center.set(terrain.cx, terrain.cz)
      light.update(terrain.light)
      replace(batch.light, batch.field.shadows, batch.ridge)
    },
    (lightProjection, next, ridgeLight) => {
      // On WebGL, uploading all 13 MiB of shadow data in one go can
      // block a frame. Once the crossfade ends, the previous map is
      // idle and can be filled in strips. Keep using the current light
      // for both simulation and rendering until every row is ready.
      if (!engine.isWebGPU && performance.now() - changed >= 1000)
        upload = { light: lightProjection, map: next, ridge: ridgeLight, row: 0 }
      else {
        oldCenter.copyFrom(center)
        replace(lightProjection, next, ridgeLight)
      }
    },
  )
  function advance(x: number, z: number, state: Sky) {
    skyState = state
    if (upload) {
      const { light, map, ridge, row } = upload
      const target = previous.getInternalTexture()
      const end = Math.min(N, row + 224)
      if (target)
        engine.updateTextureData(
          target,
          map.subarray(row * LANES, end * LANES),
          0,
          row,
          LANES,
          end - row,
        )
      upload.row = end
      if (!target || end === N) {
        oldCenter.copyFrom(center)
        replace(light, map, ridge, !!target)
      }
    }
    const next = projection(state.key)
    const distance = Math.abs(next.angle - current.angle) + 0.4 * Math.abs(next.shear - current.shear)
    const refresh =
      next.swap !== current.swap ||
      next.reverse !== current.reverse ||
      distance > 0.01 ||
      (distance > 0.0015 && performance.now() - changed >= 1050)
    return stream.update(x, z, next, !upload && refresh)
  }
  function exposure(x: number, z: number) {
    if (shelter(x, terrain.sample(x, z) + 1, z) > 0.16) return 0
    if (sun.y > 0 && works.trace({ x, z, y: terrain.sample(x, z) + 1.26 }, sun, 310) < 310) return 0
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
    gripping = false,
  ) {
    clothes.setFloat('armed', journey.equipped && !player.footing.down && !gripping ? 1 : 0)
    if (suited !== has(journey, 'stillsuit')) {
      suited = !suited
      dress()
    }
    clothes.setFloat('suited', Number(suited))
    body.setEnabled(!player.free && !player.mounted && !swallowed)
    if (player.free || player.mounted || swallowed) {
      pose.joints[3] = 0
    } else {
      pose.update(player, clock, breath)
      body.position.set(player.x, player.y, player.z)
      body.rotation.y = pose.yaw
      // Skip the cloth sweep and buffer uploads while looking out at the horizon.
      robe.isVisible = !suited && (player.pitch > 0.12 || player.footing.down)
      if (robe.isVisible) {
        drape.update(pose, player, windTime, wind)
        robe.updateVerticesData('position', drape.positions)
        robe.updateVerticesData('normal', drape.normals)
      }
      clothes.setMatrices('pose', pose.bones)
      clothes.setArray4('joints', pose.joints)
      // As the neck pitches forward the eyes clear the chest and belt.
      const x = Math.sin(player.yaw),
        z = Math.cos(player.yaw)
      let lean = pose.lean
      // Looking down from a crouch can move the eye past the shoulders
      // and straight into a lid even when both boots are outside.
      if (lean > 0.25) {
        const gap = camera.minZ + 0.055
        const span = works.trace(camera.position, { x, y: 0, z }, lean + gap)
        lean = Math.max(0, span - gap)
      }
      camera.position.x += x * lean
      camera.position.z += z * lean
      if (player.footing.down) {
        const sand = player.surfaceAt(camera.position.x, camera.position.z)
        camera.position.y += player.footing.lean * (sand - player.y)
      }
    }
    const { height, dx, dz } = player.footing
    footPoint.set(player.x, player.z)
    const supportCount = company.supportCount(camera.position)
    const contacts = company.footprints(camera.position)
    const reach =
      journey.equipped && !player.footing.down
        ? { maula: 0.33, lasgun: 0.88, cutter: 1.73, launcher: 1, crysknife: -0.28, sword: -0.86 }[
            journey.equipped
          ]
        : 0
    inHand.set(Math.sin(player.yaw), Math.cos(player.yaw), player.pitch, reach)
    footing.set(height, dx, dz, Number(!player.free && !player.mounted && !swallowed))
    for (const mat of [sand, ripples, prints]) {
      mat.setArray4('joints', pose.joints)
      mat.setArray4('contacts', contacts)
      mat.setFloat('suited', Number(suited))
      mat.setVector4('inHand', inHand)
      mat.setVector2('footPoint', footPoint)
      mat.setInt('supportCount', supportCount)
      if (supportCount) mat.setArray4('supports', company.supports)
      mat.setVector4('footing', footing)
      mat.setInt('cutCount', terrain.scour.count)
      mat.setArray4('cuts', terrain.scour.profile)
    }
  }
  const focus = new Vector2()
  const buried = new Vector3(0, -1000, 0)
  const burst = new Burst(scene, grain, terrain, sun, lighting)
  const scorch = new Vector4(),
    pulse = new Vector2()
  function render(
    time: number,
    wind: number,
    gust: number,
    seconds: number,
    heat: number,
    weather: ReturnType<typeof stormAt>,
    remote = false,
    dimFlash = false,
  ) {
    const { first, second, key, solar: star, night, moonPower, beam, spin } = skyState
    sun.set(key.x, key.y, key.z)
    solar.set(star.x, star.y, star.z)
    lighting.set(night, moonPower, beam)
    air.setVector3('moonA', moonA.set(first.dir.x, first.dir.y, first.dir.z))
    air.setVector3('moonB', moonB.set(second.dir.x, second.dir.y, second.dir.z))
    air.setFloat('sidereal', spin)
    air.setFloat('skyTime', seconds)
    ranges.survey(terrain, remote)
    if (remote) focus.copyFrom(center)
    else
      focus.set(terrainFocus(camera.position.x, terrain.cx), terrainFocus(camera.position.z, terrain.cz))
    far.setVector2('focusXZ', focus)
    works.update(seconds, camera.position, time, night)
    sites.intact(works)
    const station = sites.closest(camera.position.x, camera.position.z)
    post.setFloat('scopePower', Math.max(0, Math.min(1, (1.08 - camera.fov) * 2)))
    for (const mat of [sand, ripples, prints]) {
      mat.setVector2('focusXZ', focus)
      mat.setFloat('heat', heat)
      mat.setVector3('stationPoint', station ?? buried)
      mat.setVector3('beacon', sites.beacon ?? buried)
    }
    screen.set(engine.getRenderWidth(), engine.getRenderHeight())
    sky.position.copyFrom(camera.position)
    right.set(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y))
    dust.setVector3('rightDir', right)
    dust.setFloat('gust', gust)
    const nearFeet = Math.hypot(camera.position.x - footPoint.x, camera.position.z - footPoint.y) < 1
    const groundLevel = terrain.sample(camera.position.x, camera.position.z) + (nearFeet ? footing.x : 0)
    const altitudeBlend = remote ? Math.max(0, Math.min(1, (works.age - 6.25) / 3.5)) : 0
    tracks.updateSurface(camera.position.x, camera.position.z, altitudeBlend === 1)
    hall.setAll(0)
    for (const b of burrows) {
      if (Math.hypot(camera.position.x - b.x, camera.position.z - b.z) < 248)
        hall.set(b.x, b.level, b.z, b.turn * (b.vault ? 2 : 1))
    }
    const sheltered = shelter(camera.position.x, camera.position.y, camera.position.z)
    const weatherDust = dustWeather(terrain.seed, seconds)
    storm.set(weather.front, weather.width, seconds, weather.height)
    dust.setFloat('altitude', sheltered > 0.01 ? 900 : camera.position.y - groundLevel)
    if (Math.abs(focus.x - south.x) < 1900 && Math.abs(focus.y - south.z) < 1900)
      capital.set(south.x, cityLevel, south.z, 2)
    else capital.set(city.x, cityLevel, city.z, Number(insideValley(focus.x, focus.y, 2140)))
    works.dust(camera.position, extraction, downwash, pan, sweep)
    for (const mat of [sand, ripples, prints]) {
      mat.setVector4('pan', pan)
      mat.setVector4('sweep', sweep)
    }
    disperse(camera, seconds, extraction, downwash)
    const crater = works.crater
    pulse.set(wavefront(works.age) / scarRadius, Number(remote) + altitudeBlend)
    if (!remote) {
      const visible =
        crater &&
        journey.releasedAt !== undefined &&
        burst.lingering(
          camera.position,
          crater,
          Number.isFinite(works.age)
            ? works.age
            : relayDuration + Math.max(0, seconds - journey.releasedAt),
          sheltered >= 0.94,
        )
      camera.maxZ = visible ? 36000 : 8200
    }
    if (crater) scorch.set(crater.x, crater.z, scarOf(journey), burst.progress)
    else scorch.z = 0
    const battleLights = campaign(seconds, camera.position, night, weather, dimFlash)
    machinery.setFloat(
      'houseColour',
      journey.war?.victory !== undefined ? 2 : seconds >= (journey.war?.occupied ?? Infinity) ? 1 : 0,
    )
    for (const mat of [air, dust, far, fields.material, ...lit, ...worms.materials]) {
      mat.setArray4('fronts', battleLights)
      mat.setVector4('firelight', burst.light)
      mat.setVector4('scorch', scorch)
      mat.setVector4('canopy', burst.canopy)
      mat.setVector2('pulse', pulse)
      mat.setVector4('hall', hall)
      mat.setFloat('underCover', sheltered)
      mat.setVector4('capital', capital)
      mat.setVector4('extraction', extraction)
      mat.setVector4('downdraft', downwash)
      mat.setVector4('sandstorm', storm)
      mat.setFloat('weatherDust', weatherDust)
      mat.setVector3('eye', camera.position)
      mat.setVector2('screenSize', screen)
      mat.setVector3('sun', sun)
      mat.setVector3('solar', solar)
      mat.setVector3('skyLight', lighting)
      mat.setFloat('clockTime', time)
      mat.setFloat('wind', wind)
    }
    const transition = Math.min(1, (performance.now() - changed) / 1000)
    far.setFloat('transition', transition)
    for (const mat of lit) mat.setFloat('transition', transition)
    worms.illuminate(sun, camera.position, wind, gust, groundLevel)
    lockers.update(camera.position, journey, seconds)
    company.render(seconds, camera.position, 1.08 / camera.fov)
    aircraft.update(seconds, camera.rotation.x, camera.position)

    works.done()
    fields.pose(body.isEnabled())
    fields.travellers(company.people, camera.position, sun, storm)
    for (const mat of [clothes, machinery]) {
      mat.setVector4('beltLight', fields.beltLight)
      mat.setVector4('airLight', fields.airLight)
    }
    shadowsOf.draw(works.casters, camera.position, sun)
    scene.render()
  }
  function quality(mode: string) {
    const low = mode === 'low',
      medium = mode === 'medium'
    density(low ? 0.2 : medium ? 0.55 : 1)
    shadowsOf.cadence(low ? 3 : medium ? 2 : 1)
  }
  return {
    quality,
    camera,
    works,
    company,
    lockers,
    fieldLife,
    flight,
    fleet,
    fields,
    burst,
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
