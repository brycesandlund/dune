import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Camera } from '@babylonjs/core/Cameras/camera'
import { Model, steel } from './model.ts'
import type { Flash } from '../combat.ts'
import type { Direction } from '../cycle.ts'

// Expand in the plane facing the eye. A cylinder viewed nearly end-on
// collapses to a bright flat disk. This keeps a narrow white core inside a
// much broader scattering halo all the way out to the point of contact.
const vertexSource = `
precision highp float;
attribute vec3 position;
uniform mat4 viewProjection;
uniform vec3 pointA;
uniform vec3 pointB;
uniform vec3 observer;
uniform float width;
varying vec2 dust;
void main(){
  vec3 pos=mix(pointA,pointB,position.z);
  vec3 lateral=cross(pointB-pointA,observer-pointA);
  lateral/=max(.00001,length(lateral));
  float w=width*5.+min(distance(pos,observer)*.004,5.);
  dust=position.xz;
  gl_Position=viewProjection*vec4(pos+position.x*w*lateral,1.);
}`
const fragmentSource = `
precision highp float;
varying vec2 dust;
uniform float progress;
void main(){
  float x=abs(dust.x);
  float flow=sin(dust.y*84.-progress*120.);
  float pulse=1.+.058*flow+.071*cos(progress*158.);
  float core=1.-smoothstep(.027,.2*pulse,x);
  float burn=exp(-5.2*x*x);
  float glow=exp(-3.7*x)*(1.-smoothstep(.71,.99,x));
  float life=1.-smoothstep(.84,1.,progress);
  vec3 light=vec3(1.,.28,.045)*burn+vec3(1.,.89,.69)*core+vec3(.54,.055,.01)*glow;
  gl_FragColor=vec4(light*life,pulse*(.51*glow+.8*burn+core)*life);
}`
export function cuttingBeam(camera: Camera) {
  const scene = camera.getScene()
  const mat = new ShaderMaterial(
    'scattering around cutter',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position'],
      uniforms: ['viewProjection', 'pointA', 'pointB', 'observer', 'width', 'progress'],
      needAlphaBlending: true,
    },
  )
  mat.backFaceCulling = false
  mat.disableDepthWrite = true
  const strip = new Model()
  strip.face(steel, [-1, 0, 0], [1, 0, 0], [1, 0, 1], [-1, 0, 1])
  const mesh = strip.mesh(scene, mat, 'cutter light')
  mesh.alwaysSelectAsActiveMesh = true
  mesh.setEnabled(false)
  const a = new Vector3(),
    b = new Vector3()
  return (f?: Flash, start?: Direction, scope = false) => {
    mesh.setEnabled(!!f && !!start)
    if (!f || !start) return
    a.set(start.x, start.y, start.z)
    b.set(f.to.x, f.to.y, f.to.z)
    mat.setVector3('pointA', a)
    mat.setVector3('pointB', b)
    mat.setVector3('observer', camera.position)
    mat.setFloat('width', scope ? 0.039 : 0.117)
    mat.setFloat('progress', 1 - f.remaining / f.duration)
  }
}
