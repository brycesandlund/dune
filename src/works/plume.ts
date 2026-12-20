import '@babylonjs/core/Engines/WebGPU/Extensions/engine.multiRender'
import { MultiRenderTarget } from '@babylonjs/core/Materials/Textures/multiRenderTarget'
import { Color4 } from '@babylonjs/core/Maths/math.color'
import { Vector2 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import resolve from '../shaders/column.resolve.glsl?raw'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import { RawTexture3D } from '@babylonjs/core/Materials/Textures/rawTexture3D'
import { Constants } from '@babylonjs/core/Engines/constants'
import { rand } from '../geography.ts'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { scarRadius, wavefront, relayDuration, cloudAt } from '../strikes.ts'
import { elevations } from '../relief.ts'
import type { Terrain } from '../terrain.ts'
import { fragments } from './fragments.ts'
import { weapons } from '../arms.ts'
import { Vector4, type Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Flash } from '../combat.ts'
import { Model, iron } from './model.ts'
import depth from '../shaders/gasDepth.glsl?raw'
import fire from '../shaders/fire.glsl?raw'
import column from '../shaders/column.glsl?raw'
import burst from '../shaders/burst.glsl?raw'

const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 worldViewProjection;
varying vec3 cube;
varying vec3 n;
void main(){
  cube=position;
  n=normal;
  gl_Position=worldViewProjection*vec4(position,1.);
}`
// Bake four periodic layers of overlapping puffs once per release. Each
// channel contains the nearest inflated cell at a different frequency.
// A single filtered 3D fetch then gives nested rolls, from the rising
// lobes of the cap to the smaller curls breaking off their surfaces.
function convection(scene: Scene) {
  const n = 80
  const field = new Uint8Array(n * n * n * 4)
  const random = rand(712047)
  for (const [channel, count] of [7, 13, 21, 33].entries()) {
    const step = n / count
    for (let k = 0; k < count; k++)
      for (let j = 0; j < count; j++)
        for (let i = 0; i < count; i++) {
          const x = step * (i + random()),
            y = step * (j + random()),
            z = step * (k + random())
          const r = step * (0.59 + 0.35 * random()),
            scale = 255 / (r * r)
          for (let v = Math.ceil(z - r); v < z + r; v++) {
            const iz = ((v + n) % n) * n * n
            for (let u = Math.ceil(y - r); u < y + r; u++) {
              const base = iz + ((u + n) % n) * n
              const peak = 255 - ((u - y) ** 2 + (v - z) ** 2) * scale
              if (peak <= 0) continue
              for (let a = Math.ceil(x - r); a < x + r; a++) {
                const index = 4 * (base + ((a + n) % n)) + channel
                const value = peak - (a - x) ** 2 * scale
                if (value > field[index]) field[index] = value
              }
            }
          }
        }
  }
  const cells = new RawTexture3D(
    field,
    n,
    n,
    n,
    Constants.TEXTUREFORMAT_RGBA,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  )
  cells.wrapU = cells.wrapV = cells.wrapR = Texture.WRAP_ADDRESSMODE
  return cells
}
// A mature cap can fill the whole display. Bound just the volumetric
// work, preserving the chosen pixel density for terrain and silhouettes.
function gasPass(scene: Scene, mesh: Mesh, mat: ShaderMaterial, cells: RawTexture3D) {
  const engine = scene.getEngine()
  const size = new Vector2()
  const coating = new ShaderMaterial(
    'cloud depth',
    scene,
    { vertexSource, fragmentSource: depth + '\n' + resolve },
    {
      attributes: ['position', 'normal'],
      uniforms: ['worldViewProjection', 'screen', 'source', 'crown', 'phase'],
      samplers: ['vapor', 'contact', 'cells'],
      needAlphaBlending: true,
    },
  )
  coating.setTexture('cells', cells)
  coating.backFaceCulling = false
  coating.disableDepthWrite = true
  coating.alphaMode = Constants.ALPHA_PREMULTIPLIED_PORTERDUFF
  mesh.material = coating
  const sample = Texture.TRILINEAR_SAMPLINGMODE
  const pass = new MultiRenderTarget('convection', { width: 1, height: 1 }, 2, scene, {
    generateDepthBuffer: false,
    generateMipMaps: true,
    samplingModes: [sample, sample],
    doNotChangeAspectRatio: true,
  })
  pass.renderParticles = false
  pass.clearColor = new Color4(0, 0, 0, 0)
  pass.renderList = [mesh]
  pass.setMaterialForRendering(mesh, mat)
  const hide = () => {
    const i = scene.customRenderTargets.indexOf(pass)
    if (i >= 0) scene.customRenderTargets.splice(i, 1)
  }
  const draw = (source: Vector3, crown: Vector4, phase: number) => {
    if (!scene.customRenderTargets.includes(pass)) scene.customRenderTargets.push(pass)
    const w = engine.getRenderWidth(),
      h = engine.getRenderHeight()
    if (size.x !== w || size.y !== h) {
      size.set(w, h)
      const k = Math.min(1, Math.sqrt(810000 / (w * h)))
      pass.resize({ width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) })
      coating.setTexture('vapor', pass.textures[0])
      coating.setTexture('contact', pass.textures[1])
      coating.setVector2('screen', size)
    }
    coating.setVector3('source', source)
    coating.setVector4('crown', crown)
    coating.setFloat('phase', phase)
  }
  return {
    draw,
    hide,
    dispose() {
      hide()
      pass.dispose()
      coating.dispose()
    },
  }
}
function volume(scene: Scene, dust: BaseTexture, ground?: RawTexture) {
  const fragmentSource = depth + fire + '\n' + (ground ? column : burst)
  const mat = new ShaderMaterial(
    'impact',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal'],
      uniforms: [
        'worldViewProjection',
        'source',
        'phase',
        'sun',
        'day',
        ...(ground ? ['age', 'front', 'survey', 'crown', 'bedLevel'] : ['hue', 'salt']),
      ],
      samplers: ground ? ['grain', 'bedMap', 'cells'] : ['grain'],
      needAlphaBlending: !ground,
    },
  )
  mat.backFaceCulling = false
  mat.disableDepthWrite = true
  const cells = ground ? convection(scene) : undefined
  if (ground && cells) {
    mat.setTexture('bedMap', ground)
    mat.setTexture('cells', cells)
  }
  mat.setTexture('grain', dust)
  const box = new Model()
  box.box(iron, 0, 0, 0, 2, 2, 2)
  const mesh = box.mesh(scene, mat, 'hot gases')
  const pass = cells ? gasPass(scene, mesh, mat, cells) : undefined
  return {
    mesh,
    mat,
    pass,
    dispose: ground
      ? () => {
          // The noise atlas is shared by every terrain and dust shader.
          // Dispose only the cloud's own textures, pass and material.
          mesh.dispose()
          pass?.dispose()
          mat.dispose()
          ground.dispose()
          cells?.dispose()
        }
      : undefined,
    cinders: ground ? undefined : fragments(scene),
  }
}
// Keep absolute elevations. The destination height can still change
// while its detailed tiles stream in, especially over a cave entrance.
function bedMap(scene: Scene, terrain: Terrain, point: { x: number; z: number }) {
  const n = 384,
    data = new Uint8Array(n * n * 4)
  const width = scarRadius * 4
  const scale = width / n
  const { field } = elevations(
    terrain,
    { x: point.x + scale * 0.5, z: point.z - scale * 0.5, scale },
    n,
    n,
  )
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const h = 0.5 + field[col + (n - 1 - row) * n] / (6 * scarRadius)
      const p = 4 * (row * n + col)
      const a = Math.min(255, Math.max(0, h * 255))
      data[p] = Math.floor(a)
      data[p + 1] = Math.round((a - data[p]) * 255)
    }
  }
  const map = RawTexture.CreateRGBATexture(
    data,
    n,
    n,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  )
  map.wrapU = map.wrapV = Texture.CLAMP_ADDRESSMODE
  return map
}
export class Burst {
  private bank: ReturnType<typeof volume>[] = []
  private cloud?: ReturnType<typeof volume>
  readonly light = new Vector4()
  readonly canopy = new Vector4()
  private crown = new Vector4()
  progress = 7
  constructor(
    private scene: Scene,
    private dust: BaseTexture,
    private terrain: Terrain,
    private sun: Vector3,
    private lighting: Vector3,
  ) {}
  private origin?: Flash['to']
  // The relay freezes the player in the vault. The existing column
  // resumes in world space after the feed ends, even after a reload.
  lingering(eye: Vector3, p: { x: number; z: number }, elapsed: number, sheltered: boolean) {
    const range = Math.hypot(p.x - eye.x, p.z - eye.z)
    const t = elapsed / relayDuration
    if (t >= 7) {
      this.cloud?.dispose?.()
      this.cloud = undefined
      return false
    }
    if (sheltered || range > 20600) {
      this.cloud?.pass?.hide()
      return false
    }
    const from = (this.origin ??= { ...p, y: this.terrain.sample(p.x, p.z) })
    this.column(from, eye, t, false)
    return true
  }
  // One release per world. Build the two procedural textures behind
  // the cut to the relay, or during load for the street-level visit.
  prepare(point: { x: number; z: number }) {
    if (!this.cloud) {
      this.cloud = volume(this.scene, this.dust, bedMap(this.scene, this.terrain, point))
      this.cloud.mesh.setEnabled(false)
    }
    return this.cloud
  }
  private column(point: Flash['to'], eye: Vector3, t: number, survey = true) {
    this.origin = point
    const r = scarRadius * 2
    const { mesh, mat, pass } = this.prepare(point)
    mesh.setEnabled(true)
    mesh.position.set(point.x, point.y + 0.34 * r, point.z)
    mesh.scaling.setAll(r)
    const source = eye.subtract(mesh.position).scale(1 / r)
    mat.setVector3('source', source)
    mat.setVector3('sun', this.sun)
    mat.setFloat('day', 1 - this.lighting.x)
    mat.setFloat('phase', t)
    mat.setFloat('survey', Number(survey))
    mat.setFloat('bedLevel', point.y / scarRadius)
    this.progress = t < 0 ? 7 : t
    const age = Math.max(0, t * relayDuration)
    const { height, radius, roll, drift } = cloudAt(age)
    mat.setVector4('crown', this.crown.set(height, radius, roll, drift))
    pass?.draw(source, this.crown, t)
    this.canopy.set(height + point.y / scarRadius, radius, roll, drift)
    mat.setFloat('age', age)
    mat.setFloat('front', wavefront(age) / scarRadius)
  }
  update(events: Flash[], eye: Vector3) {
    let used = 0
    this.light.w = 0
    this.progress = 7
    this.cloud?.mesh.setEnabled(false)
    for (const f of events) {
      const t = 1 - f.remaining / f.duration
      if (f.kind === 'atomic') {
        this.column(f.to, eye, t)
        continue
      }
      const torch = f.kind === 'cutter'
      const collapse = f.kind === 'collapse'
      const r = collapse
        ? f.size!
        : f.kind === 'crash'
          ? 33
          : f.kind === 'blast'
            ? 9
            : f.kind === 'impact'
              ? 0.59
              : torch
                ? 1.3
                : 0
      if (
        !r ||
        (torch &&
          Math.hypot(f.from.x - f.to.x, f.from.y - f.to.y, f.from.z - f.to.z) >=
            weapons.cutter.range - 0.02)
      )
        continue
      const { mesh, mat, cinders } = (this.bank[used++] ??= volume(this.scene, this.dust))
      mesh.setEnabled(true)
      const lift = collapse ? 0.13 + 0.18 * t : torch ? 0 : 0.38 * t * t
      mesh.position.set(f.to.x, f.to.y + lift * r, f.to.z)
      mesh.scaling.setAll(r)
      mat.setVector3('source', eye.subtract(mesh.position).scale(1 / r))
      mat.setVector3('sun', this.sun)
      mat.setFloat('day', 1 - this.lighting.x)
      mat.setFloat('phase', t)
      mat.setFloat(
        'hue',
        collapse ? 4 : torch ? 3 : f.kind === 'impact' ? 2 : f.kind === 'crash' ? 1 : 0,
      )
      const salt = (f.to.z * 0.17 + f.to.x * 0.29) % 29
      mat.setFloat('salt', torch ? 15 + t * 2.7 : salt)
      if (collapse) {
        cinders?.mesh.setEnabled(false)
        continue
      }
      cinders?.launch(mesh.position, eye, r, t * f.duration, torch ? 3 : salt, torch)
      const range = torch ? 4 * (1 - 0.63 * t) : r * 4.2 * Math.exp(-5.75 * t)
      if (this.light.w < range) this.light.set(f.to.x, f.to.y + r * 0.12, f.to.z, range)
    }
    for (let i = used; i < this.bank.length; i++) {
      this.bank[i].mesh.setEnabled(false)
      this.bank[i].cinders?.mesh.setEnabled(false)
    }
  }
}
