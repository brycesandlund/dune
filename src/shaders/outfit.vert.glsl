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
uniform vec4 joints[18];
varying vec3 point;
varying vec3 surfaceNormal;
varying vec4 dye;
varying vec2 cloth;
void main(){
  int joint=int(uv2.x);
  mat4 skin=pose[joint]*(1.-uv2.y)+pose[min(joint+1,12)]*uv2.y;
  if(color.a< -3.5)skin=mat4(1.); // The robe already follows both legs.
  vec3 local=position;
  // Fingers that curl into the palm while walking flatten under load.
  // Keep the cuffs fixed while the fingertips open and spread.
  if((joint==6 || joint==12) && joints[9].w>0.){
    float reach=smoothstep(.085,.178,-position.y)*joints[9].w;
    local.x+=(joint==6?-.039:.039)*reach;
    local.z*=1.+.36*reach;
    local.y-=.021*reach;
  }
  vec4 p=skin*vec4(local,1.);
  point=(world*p).xyz;
  surfaceNormal=normalize(mat3(world)*mat3(skin)*normal);
  dye=color;
  cloth=uv;
  gl_Position=worldViewProjection*p;
  if(armed>.5 && color.a>=-3.5 && ((joint>=4 && joint<=6)||joint>=10))gl_Position=vec4(0.,0.,3.,1.);
}
