precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec2 uv2;
attribute vec4 color;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform mat4 pose[13];
uniform float armed;
varying vec3 point;
varying vec3 surfaceNormal;
varying vec4 dye;
varying vec2 cloth;
void main(){
  int joint=int(uv2.x);
  mat4 skin=pose[joint]*(1.-uv2.y)+pose[min(joint+1,12)]*uv2.y;
  if(color.a< -3.5)skin=mat4(1.); // The robe already follows both legs.
  vec4 p=skin*vec4(position,1.);
  point=(world*p).xyz;
  surfaceNormal=normalize(mat3(world)*mat3(skin)*normal);
  dye=color;
  cloth=uv;
  gl_Position=worldViewProjection*p;
  if(armed>.5 && color.a>=-3.5 && ((joint>=4 && joint<=6)||joint>=10))gl_Position=vec4(0.,0.,3.,1.);
}
