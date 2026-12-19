import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Scene } from '@babylonjs/core/scene'
import type { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Model } from './model.ts'
import { rand } from '../geography.ts'

// Each strip follows the recent flight of a single ember. Project its
// width perpendicular to the line of flight, even at steep angles.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 viewProjection;
uniform vec3 observer;
uniform vec3 origin;
uniform float size;
uniform float salt;
uniform float elapsed;
uniform float spray;
varying vec4 hot;
vec3 path(vec3 velocity, float age){
  vec3 p=velocity*(1.-exp(-age*1.82))*.55;
  p.y-=age*age*5.87;
  return origin+p;
}
void main(){
  float a=color.x*6.283185+salt;
  float debris=step(.83,color.y);
  float small=1.-step(2.,size);
  float speed=mix(7.7,19.5,color.z)*sqrt(size)*mix(1.,.68,debris);
  float up=mix(.053,1.18,color.w);
  vec3 velocity=vec3(cos(a),up,sin(a))*speed;
  float t=elapsed-color.y*color.y*(.036+size*.014);
  float duration=(.236+.42*color.x+.26*color.z)*min(2.57,sqrt(size)*.49);
  if(spray>.5){
    duration=.143+color.z*.131;
    t=fract(elapsed/duration+color.x)*duration;
  }
  float fade=smoothstep(.0,.033,t)*(1.-smoothstep(duration*.55,duration,t));
  float trail=(.017+color.x*.066)*(1.-.85*debris)*mix(1.,.53,small);
  float stamp=max(0.,t-(1.-position.z)*trail);
  vec3 p=path(velocity,stamp);
  vec3 axis=normalize(path(velocity,stamp+.007)-p);
  vec3 across=cross(axis,observer-p);
  across/=max(length(across),.00001);
  float d=distance(p,observer);
  float radius=.009*sqrt(size)*(.67+1.25*color.y*color.y)+min(.08,d*.00073);
  p+=across*position.x*radius*(.14+.86*position.z);
  hot=vec4(position.x,position.z,fade,1.-debris-.63*t/duration);
  gl_Position=viewProjection*vec4(p,1.);
}`
const fragmentSource = `
precision highp float;
varying vec4 hot;
void main(){
  float x=abs(hot.x);
  float brightness=smoothstep(-.13,.78,hot.w);
  vec3 col=mix(vec3(.166,.118,.083),vec3(1.37,.32,.046),brightness);
  col+=vec3(.56,.87,.59)*brightness*brightness*(1.-x)*hot.y;
  float alpha=(1.-smoothstep(.15,1.,x))*hot.z*smoothstep(.0,.68,hot.y);
  gl_FragColor=vec4(col,alpha);
}`
export function fragments(scene: Scene) {
  const mat = new ShaderMaterial(
    'spall',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'color'],
      uniforms: ['viewProjection', 'origin', 'observer', 'salt', 'elapsed', 'size', 'spray'],
      needAlphaBlending: true,
    },
  )
  mat.disableDepthWrite = true
  mat.backFaceCulling = false
  const m = new Model(),
    random = rand(83579)
  for (let i = 0; i < 148; i++) {
    const c: [number, number, number, number] = [random(), random(), random(), random()]
    for (let j = 0; j < 4; j++) {
      m.face(c, [-1, 0, j / 4], [1, 0, j / 4], [1, 0, (j + 1) / 4], [-1, 0, (j + 1) / 4])
    }
  }
  const mesh = m.mesh(scene, mat, 'scattered fragments')
  mesh.alwaysSelectAsActiveMesh = true
  mesh.setEnabled(false)
  mesh.alphaIndex = 2
  return {
    mesh,
    launch(origin: Vector3, eye: Vector3, r: number, elapsed: number, salt: number, spray: boolean) {
      mesh.setEnabled(elapsed < 2.2)
      mesh.position.copyFrom(origin)
      mat.setVector3('origin', origin)
      mat.setVector3('observer', eye)
      mat.setFloat('size', r)
      mat.setFloat('salt', salt)
      mat.setFloat('elapsed', elapsed)
      mat.setFloat('spray', +spray)
    },
  }
}
