precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform vec2 center;
uniform vec2 pulse;
uniform sampler2D wideBed;
uniform float reliefSpan;
varying vec3 point;
varying vec3 slope;
#include<ridge>
void main(){
  vec2 xz=position.xz+world[3].xz;
  float visibility;
  vec4 bed=ridgeSample(ivec2(round((xz-center)/RIDGE_STEP)),visibility);
  vec2 shift=vec2(0.);
  if(pulse.y>.5){
    vec2 offset=xz-center;
    float r=length(offset);
    if(r>2790.){
      float a=min(1.,(r-2790.)/1280.);
      shift=offset/r*a*a*19600.;
      xz+=shift;
      vec4 field=textureLod(wideBed,.5+(xz-center)/reliefSpan,0.)*255.;
      float h=dot(field.rg,vec2(256.,1.))/48.-128.;
      float t=smoothstep(2790.,3290.,r);
      bed=mix(bed,vec4(h,(field.ba-128.)/50.,smoothstep(65.,140.,h)),t);
      visibility=mix(visibility,.9,t);
    }
  }
  point=vec3(xz.x,bed.x,xz.y);
  slope=vec3(bed.y,1.,bed.z);
  ridgeSurface=vec2(bed.w,visibility);
  gl_Position=worldViewProjection*vec4(position.x+shift.x,bed.x,position.z+shift.y,1.);
}
