import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { Terrain } from '../terrain.ts'
import { fragments } from './fragments.ts'
import { weapons } from '../arms.ts'
import { Vector4, type Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Flash } from '../combat.ts'
import { Model, iron } from './model.ts'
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
function volume(scene: Scene, dust: BaseTexture, ground?: RawTexture) {
  const fragmentSource = fire + '\n' + (ground ? column : burst)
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
        ...(ground ? [] : ['hue', 'salt']),
      ],
      samplers: ground ? ['grain', 'bedMap'] : ['grain'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  mat.disableDepthWrite = true
  if (ground) mat.setTexture('bedMap', ground)
  mat.setTexture('grain', dust)
  const box = new Model()
  box.box(iron, 0, 0, 0, 2, 2, 2)
  const mesh = box.mesh(scene, mat, 'hot gases')
  return { mesh, mat, cinders: ground ? undefined : fragments(scene) }
}
// The contact sheet follows the actual receiving landscape, even when
// looking into a valley from the opposite side of a ridge.
function bedMap(scene: Scene, terrain: Terrain, f: Flash) {
  const n = 256,
    data = new Uint8Array(n * n * 4)
  const width = f.size! * 4
  for (let row = 0; row < n; row++) {
    const z = f.to.z + ((row + 0.5) / n - 0.5) * width
    for (let col = 0; col < n; col++) {
      const x = f.to.x + ((col + 0.5) / n - 0.5) * width
      const h = 0.5 + (terrain.sample(x, z) - f.to.y) / (6 * f.size!)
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
  progress = 1
  constructor(
    private scene: Scene,
    private dust: BaseTexture,
    private terrain: Terrain,
    private sun: Vector3,
    private lighting: Vector3,
  ) {}
  update(events: Flash[], eye: Vector3) {
    let used = 0
    this.light.w = 0
    this.progress = 1
    this.cloud?.mesh.setEnabled(false)
    for (const f of events) {
      const atomic = f.kind === 'atomic'
      const torch = f.kind === 'cutter'
      const r = atomic
        ? f.size! * 2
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
      const { mesh, mat, cinders } = atomic
        ? (this.cloud ??= volume(this.scene, this.dust, bedMap(this.scene, this.terrain, f)))
        : (this.bank[used++] ??= volume(this.scene, this.dust))
      const t = 1 - f.remaining / f.duration
      mesh.setEnabled(true)
      const lift = atomic ? 0.34 : torch ? 0 : 0.38 * t * t
      mesh.position.set(f.to.x, f.to.y + lift * r, f.to.z)
      mesh.scaling.setAll(r)
      mat.setVector3('source', eye.subtract(mesh.position).scale(1 / r))
      mat.setVector3('sun', this.sun)
      mat.setFloat('day', 1 - this.lighting.x)
      mat.setFloat('phase', t)
      if (atomic) this.progress = Math.max(0, t)
      else {
        mat.setFloat('hue', torch ? 3 : f.kind === 'impact' ? 2 : f.kind === 'crash' ? 1 : 0)
        const salt = (f.to.z * 0.17 + f.to.x * 0.29) % 29
        mat.setFloat('salt', torch ? 15 + t * 2.7 : salt)
        cinders?.launch(mesh.position, eye, r, t * f.duration, torch ? 3 : salt, torch)
      }
      const range =
        t < 0
          ? 0
          : torch
            ? 4 * (1 - 0.63 * t)
            : r * (atomic ? 2.67 : 4.2) * Math.exp(-(atomic ? 6.3 : 5.75) * t)
      if (this.light.w < range)
        this.light.set(f.to.x, f.to.y + r * (atomic ? 0.19 : 0.12), f.to.z, range)
    }
    for (let i = used; i < this.bank.length; i++) {
      this.bank[i].mesh.setEnabled(false)
      this.bank[i].cinders?.mesh.setEnabled(false)
    }
  }
}
