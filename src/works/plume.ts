import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture'
import type { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { Flash } from '../combat.ts'
import { Model, iron } from './model.ts'
import fragmentSource from '../shaders/burst.glsl?raw'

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
function volume(scene: Scene, dust: BaseTexture) {
  const mat = new ShaderMaterial(
    'impact',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'normal'],
      uniforms: ['worldViewProjection', 'source', 'phase', 'hue'],
      samplers: ['grain'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  mat.setTexture('grain', dust)
  const box = new Model()
  box.box(iron, 0, 0, 0, 2, 2, 2)
  const mesh = box.mesh(scene, mat, 'hot gases')
  return { mesh, mat }
}
export class Burst {
  private scene: Scene
  private dust: BaseTexture
  private bank: ReturnType<typeof volume>[] = []
  constructor(scene: Scene, dust: BaseTexture) {
    this.scene = scene
    this.dust = dust
  }
  update(events: Flash[], eye: Vector3) {
    let used = 0
    for (const f of events) {
      const r =
        f.size ??
        (f.kind === 'crash'
          ? 33
          : f.kind === 'blast'
            ? 8
            : f.kind === 'impact'
              ? 0.51
              : f.kind === 'shield'
                ? 2.15
                : 0)
      if (!r || Math.hypot(f.to.x - eye.x, f.to.z - eye.z, f.to.y - eye.y) < r * 0.65) continue
      const { mesh, mat } = (this.bank[used] ??= volume(this.scene, this.dust))
      used++
      const t = 1 - f.remaining / f.duration
      mesh.setEnabled(true)
      mesh.position.set(f.to.x, f.to.y + (f.size ? 0 : t * t * 0.79 * r), f.to.z)
      mesh.scaling.setAll(r)
      mat.setVector3('source', eye.subtract(mesh.position).scale(1 / r))
      mat.setFloat('phase', t)
      mat.setFloat('hue', f.size ? 3 : f.kind === 'shield' ? 1 : f.kind === 'impact' ? 2 : 0)
    }
    for (let i = used; i < this.bank.length; i++) this.bank[i].mesh.setEnabled(false)
  }
}
