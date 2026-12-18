import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector4, type Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { clamp, mix } from './geography.ts'
import type { Scene } from '@babylonjs/core/scene'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import type { WormView } from './worm.ts'
import { Wake, wakeSamples, wakeInterval } from './wake.ts'
import { carapace, ejecta } from './leviathan.ts'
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

export const dustLight = lighting.replace('DUST_SCALE', dustScale.toFixed(2))
export const wormUniforms = ['maw', 'course', 'eruption']

export function wormRenderer(
  scene: Scene,
  grain: RawTexture,
  scenery: ShaderMaterial[],
  drift: ShaderMaterial,
  terrain: Terrain,
) {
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
      { vertexSource, fragmentSource: shared + dustLight + source },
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
          'screenSize',
          'groundLevel',
          'wakeTrail',
          ...wormUniforms,
        ],
        samplers: ['grain', 'dustField'],
        needAlphaBlending: transparent,
      },
    )
    mat.backFaceCulling = false
    mat.disableDepthWrite = transparent
    mat.setTexture('grain', grain)
    return mat
  }
  const body = material('sandworm', bodyVertex, bodyPixel)
  const wake = new Wake()
  const dust = material(
    'sand spray',
    sprayVertex
      .replace('WAKE_SAMPLES', String(wakeSamples))
      .replace('WAKE_INTERVAL', String(wakeInterval)),
    sprayPixel,
    true,
  )
  function model(mat: ShaderMaterial, geometry: ReturnType<typeof carapace>) {
    const mesh = new Mesh(mat.name, scene)
    const data = new VertexData()
    Object.assign(data, geometry)
    data.applyToMesh(mesh)
    mesh.material = mat
    mesh.isPickable = false
    mesh.alwaysSelectAsActiveMesh = true
    return mesh
  }
  const maw = new Vector4(),
    course = new Vector4(),
    eruption = new Vector4()
  const cloud = material('suspended sand', cloudVertex, cloudPixel, true, [
    'position',
    'color',
    'normal',
    'uv',
  ])
  const materials = [body, dust, cloud]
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
  const all = [...materials, ...scenery]
  for (const mat of all) mat.setTexture('dustField', field)
  all.push(drift)
  let active: boolean | undefined
  let creature: Mesh | undefined, spray: Mesh | undefined
  let plume: Plume | undefined, suspended: Mesh | undefined
  let charge: WormView | undefined
  let trail: number[]
  function update(view?: WormView) {
    charge = view
    if (!view && active === false) return
    active = !!view
    if (view) {
      const { x, y, z, dx, dz, age, lift, r, height, fade } = view
      maw.set(x, y, z, r)
      course.set(dx, dz, age, lift)
      eruption.set(height, fade, Number(view.radial), view.elapsed)
      trail = wake.sample(view)
      dust.setArray4('wakeTrail', trail)
      spray ??= model(dust, ejecta())
      // Upload once during distant wormsign, well before the first breach.
      creature ??= model(body, carapace())
    } else {
      wake.clear()
      maw.set(0, 0, 0, 0)
      eruption.set(0, 0, 0, 0)
    }
    creature?.setEnabled(!!view && view.lift > 0.015)
    // Once it dives, only the deforming surface betrays the ambush.
    spray?.setEnabled(!!view && !view.radial)
    for (const mat of all) {
      mat.setVector4('maw', maw)
      mat.setVector4('course', course)
      mat.setVector4('eruption', eruption)
    }
  }
  function illuminate(sun: Vector3, eye: Vector3, wind: number, gust: number) {
    if (!charge || charge.radial) {
      suspended?.setEnabled(false)
      return
    }
    if (!plume || !suspended) {
      plume = new Plume()
      suspended = new Mesh(cloud.name, scene)
      const { positions, colors, normals, uvs, indices } = plume
      const data = new VertexData()
      Object.assign(data, { positions, colors, normals, uvs, indices })
      data.applyToMesh(suspended, true)
      suspended.isPickable = false
      suspended.alwaysSelectAsActiveMesh = true
      suspended.material = cloud
      suspended.alphaIndex = -1
    }
    plume.update(charge, trail, terrain, sun, eye, wind, gust)
    field.update(plume.light.volume)
    suspended.updateVerticesData('position', plume.positions)
    suspended.updateVerticesData('normal', plume.normals)
    suspended.updateVerticesData('color', plume.colors)
    suspended.setEnabled(true)
  }
  return { materials, sprayMaterial: dust, update, illuminate }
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
    // The floor collapses before the lip overtakes the camera. Track
    // the fall into the throat without rotating the player controller.
    const fall = clamp(engulfed / 2.12)
    const pitch = clamp(engulfed / 0.95)
    camera.rotation.x = mix(camera.rotation.x, 1.52, pitch * pitch * (3 - 2 * pitch))
    camera.rotation.z += 0.13 * fall * scale
    camera.position.x = mix(camera.position.x, view.x, fall)
    camera.position.z = mix(camera.position.z, view.z, fall)
    camera.position.y += view.r * (0.22 * Math.sin(fall * 3.14) - 1.65 * fall * fall)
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
