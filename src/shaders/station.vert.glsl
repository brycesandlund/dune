precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform float clockTime;
uniform float wind;
uniform vec4 sandstorm;
varying vec4 finishType;
varying vec3 postNormal;
varying vec3 point;
void main(){
  vec3 p=position;
  finishType=color;
  postNormal=normal;
  if(color.a>1.5){
    float t=p.x;
    float depth=(sandstorm.w>900.?dot(world[3].xz,vec2(-.98366661,-.18)):world[3].xz.y)-sandstorm.x;
    float rush=smoothstep(-260.,0.,min(depth,sandstorm.y-depth));
    float span=min(1.,wind*2.+rush);
    // Finish on a whole cycle so changing distant bands cannot snap the flag.
    float cycles=123.*clamp((depth+260.)/(sandstorm.y+520.),0.,1.);
    float phase=11.*t-5.6*clockTime-6.283185*cycles;
    p.x*=.14+.86*span;
    p.z+=.07*t*sin(phase)+.09*t;
    p.y+=t*(.057*cos(phase*.74)-.71*(1.-span));
    postNormal=normalize(vec3(.85*t*cos(phase),.17,-1.));
  }
  point=(world*vec4(p,1.)).xyz;
  gl_Position=worldViewProjection*vec4(p,1.);
}
