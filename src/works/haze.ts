import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore'
import { ProceduralTexture } from '@babylonjs/core/Materials/Textures/Procedurals/proceduralTexture'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector3, type Vector4 } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import wash from '../shaders/wash.glsl?raw'

// Share one depth-resolved field between every visible surface. Keep
// its angular resolution independent of the native 4K rendering cost.
export function downwashVolume(scene: Scene, grain: Texture, receivers: ShaderMaterial[]) {
  ShaderStore.ShadersStore.ergWashPixelShader =
    `
    precision highp float;
    uniform sampler2D grain;
    uniform vec3 eye;
    float sat(float x){return clamp(x,0.,1.);}
    float randomPixel(vec2 uv){return textureLod(grain,uv/512.,0.).x;}
    vec3 eddies(vec2 p){
      vec2 f=fract(p);
      vec2 uv=floor(p)+f*f*(3.-2.*f);
      return textureLod(grain,(uv+.5)/512.,0.).rgb;
    }
    #define FILL_DUST
  ` + wash
  const field = new ProceduralTexture(
    'sand under load',
    { width: 1152, height: 672 },
    'ergWash',
    scene,
    null,
    false,
  )
  field.setTexture('grain', grain)
  field.wrapU = field.wrapV = Texture.CLAMP_ADDRESSMODE
  for (const mat of receivers) mat.setTexture('washVolume', field)
  const forward = new Vector3(),
    above = new Vector3(),
    across = new Vector3()
  return (camera: FreeCamera, clock: number, cutter: Vector4, fans: Vector4) => {
    field.isEnabled = cutter.w + fans.z > 0.0001
    camera.getViewMatrix(true)
    const m = camera.getWorldMatrix()
    const tangent = Math.tan(camera.fov * 0.5)
    Vector3.TransformNormalFromFloatsToRef(0, 0, 1, m, forward)
    Vector3.TransformNormalFromFloatsToRef(0, tangent, 0, m, above)
    Vector3.TransformNormalFromFloatsToRef(
      tangent * scene.getEngine().getAspectRatio(camera),
      0,
      0,
      m,
      across,
    )
    field.setVector3('eye', camera.position)
    field.setVector3('forward', forward)
    field.setVector3('above', above)
    field.setVector3('across', across)
    field.setVector4('extraction', cutter)
    field.setVector4('downdraft', fans)
    field.setFloat('time', clock)
  }
}
