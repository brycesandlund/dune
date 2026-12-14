precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform vec3 eye;
uniform vec3 rightDir;
uniform float clockTime;
varying vec3 point;
varying vec2 local;
varying float strength;
varying float seed;
void main(){
  seed=normal.z;
  float t=fract(clockTime*.115+seed);
  local=uv;
  vec3 shift=vec3(t*9.-1.,.3+t*.65,t*1.5);
  point=position+shift+(rightDir*uv.x+vec3(0.,uv.y*.21,0.))*normal.x;
  float d=length(point-eye);
  strength=normal.y*(1.-abs(t*2.-1.))*smoothstep(1.,9.,d)*(1.-smoothstep(92.,265.,d));
  if(normal.x<0.){
    vec3 bounds=vec3(19.,6.,19.);
    vec3 flow=vec3(clockTime*(2.4+seed*2.),sin(clockTime*2.+seed*52.)*.13,clockTime*.72);
    vec3 q=mod(position*bounds+flow-eye,bounds)-bounds*.5;
    float radius=.0028+.006*normal.y;
    point=eye+q+(rightDir*uv.x+vec3(0.,uv.y*.8,0.))*radius;
    strength=-smoothstep(.8,2.,length(q))*(1.-smoothstep(4.,9.,length(q)))*(1.-smoothstep(1.,2.9,abs(q.y)));
  }
  gl_Position=worldViewProjection*vec4(point,1.);
}
