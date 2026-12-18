precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform float clockTime;
uniform float wind;
uniform float piston;
varying vec4 finishType;
varying vec3 postNormal;
varying vec3 point;
void main(){
  vec3 p=position;
  if(color.a<-.5)p.y-=.112*piston;
  finishType=color;
  postNormal=normal;
  if(color.a>1.5){
    float t=p.x;
    float span=min(1.,wind*2.);
    float phase=11.*t-5.6*clockTime;
    p.x*=.14+.86*span;
    p.z+=.07*t*sin(phase)+.09*t;
    p.y+=t*(.057*cos(phase*.74)-.71*(1.-span));
    postNormal=normalize(vec3(.85*t*cos(phase),.17,-1.));
  }
  point=(world*vec4(p,1.)).xyz;
  gl_Position=worldViewProjection*vec4(p,1.);
}
