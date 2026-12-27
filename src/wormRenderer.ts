import { castMaps, castUniforms, type castShadows } from './works/sun.ts'
import objectShadow from './shaders/cast.glsl?raw'
import { surgeSlice, section } from './surge.ts'
import surgeShader from './shaders/surge.glsl?raw'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector4, type Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { clamp, mix, smooth } from './geography.ts'
import type { Scene } from '@babylonjs/core/scene'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { maxWorms, type Charge, type WormView } from './worm.ts'
import encounters from './shaders/encounters.glsl?raw'
import { Wake, wakeSamples, wakeInterval } from './wake.ts'
import { inWormView, PlumeClock } from './wormDetail.ts'
import { carapace, ejecta, gritCount } from './leviathan.ts'
import { Constants } from '@babylonjs/core/Engines/constants'
import { RawTexture3D } from '@babylonjs/core/Materials/Textures/rawTexture3D'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import lighting from './shaders/dustLight.glsl?raw'
import { Plume, dustResolution, dustScale } from './plume.ts'
import type { Terrain } from './terrain.ts'
import cloudVertex from './shaders/plume.vert.glsl?raw'
import cloudPixel from './shaders/plume.glsl?raw'
import shared from './shaders/shared.glsl?raw'
import bodyVertex from './shaders/leviathan.vert.glsl?raw'
import bodyPixel from './shaders/leviathan.glsl?raw'
import sprayVertex from './shaders/ejecta.vert.glsl?raw'
import sprayPixel from './shaders/ejecta.glsl?raw'

export const wormUniforms = ['maw', 'course', 'eruption']
export const terrainWorms = encounters.replace('WORM_VECTORS', String(3 * maxWorms))
export const dustFields = Array.from({ length: maxWorms }, (_, i) => 'dustField' + i)
function dustLight(channels: string) {
  return lighting
    .replace('DUST_SCALE', dustScale.toFixed(2))
    .replace('DUST_RESOLUTION', dustResolution.toFixed(1))
    .replace('#include<dustChannels>', channels)
}
const singleLight = dustLight(`
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
uniform sampler3D dustField;
float densityAt(vec3 uvw){return textureLod(dustField,uvw,0.).r;}
`)
// WebGL 2 only permits constant indices for arrays of samplers. Keep the
// call sites static while the six sets of per-head uniforms remain indexed.
export const flow = surgeShader
  .replaceAll('SECTION', section.toFixed(1))
  .replaceAll('SLICES', maxWorms.toFixed(1))
export const terrainLight = dustLight(`
${terrainWorms}
${dustFields.map((name) => 'uniform sampler3D ' + name + ';').join('\n')}
float densityAt(vec3 uvw){
  ${dustFields.map((name, i) => 'if(wormSlot==' + i + ')return textureLod(' + name + ',uvw,0.).r;').join('\n')}
  return 0.;
}
`)

export function wormRenderer(
  scene: Scene,
  grain: RawTexture,
  scenery: ShaderMaterial[],
  drift: ShaderMaterial,
  terrain: Terrain,
  shadows: ReturnType<typeof castShadows>,
) {
  const slices = new Uint8Array(section * section * maxWorms * 4)
  const beds = RawTexture.CreateRGBATexture(
    slices,
    section,
    section * maxWorms,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  )
  beds.wrapU = beds.wrapV = Texture.CLAMP_ADDRESSMODE
  for (const mat of scenery) mat.setTexture('surgeBed', beds)
  function material(
    name: string,
    vertexSource: string,
    source: string,
    transparent = false,
    attributes = ['position', 'color'],
  ) {
    const mat = new ShaderMaterial(
      name,
      scene,
      { vertexSource, fragmentSource: shared + singleLight + source },
      {
        attributes,
        uniforms: [
          'worldViewProjection',
          'eye',
          'wind',
          'sun',
          'solar',
          'skyLight',
          'sandstorm',
          'weatherDust',
          'screenSize',
          'groundLevel',
          'surgeSlot',
          'closure',
          'heave',
          'bow',
          'wakeTrail',
          ...wormUniforms,
          ...(transparent ? [] : castUniforms),
        ],
        samplers: ['grain', 'dustField', 'surgeBed', ...(transparent ? [] : castMaps)],
        needAlphaBlending: transparent,
      },
    )
    mat.backFaceCulling = false
    mat.disableDepthWrite = transparent
    mat.setTexture('grain', grain)
    return mat
  }
  // Bodies and spray particles are animated entirely in vertex shaders.
  // Instances can share their immutable geometry, with separate materials
  // so each draws a different path, its own history and its own shadow.
  let bodySource: Mesh | undefined, spraySource: Mesh | undefined
  function model(mat: ShaderMaterial, source: Mesh | undefined, build: typeof carapace) {
    const mesh = new Mesh(mat.name, scene)
    if (source?.geometry) source.geometry.applyToMesh(mesh)
    else {
      const data = new VertexData()
      Object.assign(data, build())
      data.applyToMesh(mesh)
    }
    mesh.material = mat
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    return mesh
  }
  function createField() {
    const field = new RawTexture3D(
      new Uint8Array(dustResolution ** 3),
      dustResolution,
      dustResolution,
      dustResolution,
      Constants.TEXTUREFORMAT_RED,
      scene,
      false,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    )
    field.wrapU = field.wrapV = field.wrapR = Texture.CLAMP_ADDRESSMODE
    return field
  }
  let serial = 0
  function createSlot() {
    const body = material('sandworm', bodyVertex, flow + objectShadow + bodyPixel)
    body.setTexture('surgeBed', beds)
    const dust = material(
      'sand spray',
      sprayVertex
        .replace('WAKE_SAMPLES', String(wakeSamples))
        .replace('WAKE_INTERVAL', String(wakeInterval)),
      sprayPixel,
      true,
    )
    const cloud = material('suspended sand', cloudVertex, cloudPixel, true, [
      'position',
      'color',
      'normal',
      'uv',
    ])
    const materials = [body, dust, cloud]
    const maw = new Vector4(),
      course = new Vector4(),
      eruption = new Vector4()
    const field = createField()
    for (const mat of materials) mat.setTexture('dustField', field)
    const creature = model(body, bodySource, carapace),
      spray = model(dust, spraySource, ejecta)
    const shadow = shadows.attach(creature, body, bodyVertex, [
      ...wormUniforms,
      'closure',
      'heave',
      'bow',
    ])
    bodySource ??= creature
    spraySource ??= spray
    const clock = new PlumeClock((serial++ * 0.618) % 1)
    const fullSpray = spray.getTotalIndices()
    let projectedRange = 0
    const plume = new Plume()
    const suspended = new Mesh(cloud.name, scene)
    const { positions, colors, normals, uvs, indices } = plume
    const data = new VertexData()
    Object.assign(data, { positions, colors, normals, uvs, indices })
    data.applyToMesh(suspended, true)
    suspended.isPickable = false
    suspended.alwaysSelectAsActiveMesh = true
    suspended.material = cloud
    let trail: number[]
    let view: WormView
    function bind(mat: ShaderMaterial) {
      mat.setVector4('maw', maw)
      mat.setVector4('course', course)
      mat.setVector4('eruption', eruption)
    }
    function update(next: WormView, offset: number, path: number[], camera: FreeCamera) {
      view = next
      body.setFloat('surgeSlot', offset / 12)
      body.setFloat('closure', view.closure)
      body.setFloat('heave', view.heave).setFloat('bow', view.bow)
      const { x, y, z, dx, dz, age, lift, r, height, fade } = view
      maw.set(x, y, z, r).toArray(approaches, offset)
      course.set(dx, dz, age, lift).toArray(approaches, offset + 4)
      eruption.set(height, fade, Number(view.radial), view.stroke).toArray(approaches, offset + 8)
      trail = path
      projectedRange = (Math.hypot(camera.position.y - height, view.range) * camera.fov) / r
      dust.setArray4('wakeTrail', trail)
      for (const mat of materials) bind(mat)
      creature.setEnabled(lift > 0.015)
      // A vertical attack exposes just the crown. Retain the volume
      // shadow for lateral charges, whose bodies run for kilometres.
      shadow.center.set(x, y, z)
      shadow.radius = view.radial && lift > 0.46 ? 1.38 * r : 0
      if (shadow.radius)
        for (const pass of shadow.passes) {
          bind(pass)
          pass.setFloat('closure', view.closure)
          pass.setFloat('heave', view.heave).setFloat('bow', view.bow)
        }
      // During an ambush only the deforming surface betrays the approach.
      // Before breach the shader clips every sheet and rim vertex. Draw
      // only the tail of the index buffer containing the loose grains.
      const sprayPart = spray.subMeshes[0]
      sprayPart.indexCount = lift > 0 ? fullSpray : gritCount * 6
      sprayPart.indexStart = fullSpray - sprayPart.indexCount
      spray.setEnabled(!view.radial && (lift > 0 || projectedRange < 32))
      suspended.setEnabled(!view.radial)
      // Keep a distant spray behind nearer dust as two paths cross.
      const order = -2 * Math.round(view.range)
      suspended.alphaIndex = order - 1
      spray.alphaIndex = order
    }
    function clear() {
      clock.reset()
      shadow.radius = 0
      creature.setEnabled(false)
      spray.setEnabled(false)
      suspended.setEnabled(false)
    }
    function illuminate(sun: Vector3, eye: Vector3, wind: number, gust: number, groundLevel: number) {
      if (view.radial) return
      dust.setFloat('groundLevel', groundLevel)
      const pass = clock.next(view.age, projectedRange)
      if (pass === 'hold') return
      const relight = pass === 'light'
      plume.update(view, trail, terrain, sun, eye, wind, gust, relight)
      if (relight) field.update(plume.light.volume)
      suspended.updateVerticesData('position', plume.positions)
      suspended.updateVerticesData('normal', plume.normals)
      suspended.updateVerticesData('color', plume.colors)
    }
    return { materials, field, bind, update, illuminate, clear }
  }
  // Only allocate a slot when the number of overlapping charges grows.
  // Camera priority can reorder the inputs without swapping wake histories.
  type Slot = ReturnType<typeof createSlot>
  const paths = new Map<Charge, Wake>()
  const slots = new Map<Charge, Slot>()
  const spare: Slot[] = []
  const materials: ShaderMaterial[] = []
  const approaches = new Array<number>(12 * maxWorms).fill(0)
  const empty = createField()
  const zero = new Vector4()
  for (const mat of scenery) {
    for (const name of dustFields) mat.setTexture(name, empty)
    mat.setInt('wormCount', 0).setArray4('approaches', approaches)
  }
  function resetDrift() {
    for (const name of wormUniforms) drift.setVector4(name, zero)
  }
  resetDrift()
  function update(views: ReadonlyMap<Charge, WormView>, camera: FreeCamera, aspect: number) {
    if (!views.size && !paths.size) return
    for (const charge of paths.keys()) if (!views.has(charge)) paths.delete(charge)
    for (const [charge, slot] of slots) {
      const view = views.get(charge)
      if (view && inWormView(view, camera, aspect, paths.get(charge)?.span)) continue
      slot.clear()
      slots.delete(charge)
      spare.push(slot)
    }
    materials.length = 0
    let i = 0
    for (const [charge, view] of views) {
      // Preserve the real wake across a camera turn, without allocating a
      // mesh, splatting shadows or uploading a volume for a distant peer.
      let wake = paths.get(charge)
      if (!wake) paths.set(charge, (wake = new Wake()))
      const path = wake.sample(view)
      if (!slots.has(charge) && !inWormView(view, camera, aspect, wake.span)) continue
      let slot = slots.get(charge)
      if (!slot) {
        slot = spare.pop() ?? createSlot()
        slots.set(charge, slot)
      }
      slot.update(view, i * 12, path, camera)
      surgeSlice(slices, i, view, terrain)
      if (!i) slot.bind(drift)
      materials.push(...slot.materials)
      for (const mat of scenery) mat.setTexture(dustFields[i], slot.field)
      i++
    }
    if (i) beds.update(slices)
    if (!i) resetDrift()
    for (const mat of scenery) mat.setInt('wormCount', i).setArray4('approaches', approaches)
  }
  function illuminate(sun: Vector3, eye: Vector3, wind: number, gust: number, groundLevel: number) {
    for (const slot of slots.values()) slot.illuminate(sun, eye, wind, gust, groundLevel)
  }
  return { materials, update, illuminate }
}

// Apply after the normal gait so these offsets never feed back into
// movement, the chase bearing or the location in a server checkpoint.
export function wormCamera(camera: FreeCamera, view: WormView, scale: number, engulfed: number) {
  const t = view.age
  const shock = view.shake * scale
  camera.position.y += shock * (0.102 * Math.sin(t * 27) + 0.064 * Math.sin(t * 43.2))
  camera.rotation.x += shock * (0.017 * Math.sin(t * 31.4) + 0.012 * Math.sin(t * 55))
  camera.rotation.y += shock * 0.012 * Math.sin(t * 34.8)
  camera.rotation.z += shock * (0.024 * Math.sin(t * 13.7) + 0.019 * Math.sin(t * 48))
  if (view.radial && engulfed > 0) {
    // Drag the observer under the rim. The last patch of daylight is
    // framed by teeth and closes overhead. Honour reduced head motion.
    const t = view.swallowed
    const pull = 1 - (1 - clamp(t / 0.66)) ** 2
    const pitch = smooth(clamp(t / 0.5)) * smooth(clamp(scale / 0.68))
    camera.rotation.x = mix(camera.rotation.x, -1.48, pitch)
    camera.rotation.z += 0.09 * pull * scale
    camera.position.x = mix(camera.position.x, view.x, pull)
    camera.position.z = mix(camera.position.z, view.z, pull)
    camera.position.y = mix(camera.position.y, view.height - view.r * 1.32, smooth(t))
  } else if (engulfed > 0) {
    const f = clamp(engulfed / 0.86)
    const pull = f * f * (3 - 2 * f)
    const aim = Math.atan2(-view.dx, -view.dz) - camera.rotation.y
    camera.rotation.y += Math.atan2(Math.sin(aim), Math.cos(aim)) * pull
    camera.rotation.x = mix(camera.rotation.x, -0.16, pull)
    camera.rotation.z += pull * 0.48 * scale
    camera.position.x = mix(camera.position.x, view.x - view.dx * view.r * 2.45, pull)
    camera.position.z = mix(camera.position.z, view.z - view.dz * view.r * 2.45, pull)
    camera.position.y = mix(camera.position.y, view.y + view.r * 0.03, pull)
  }
}
