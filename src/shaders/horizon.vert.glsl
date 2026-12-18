precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform vec2 center;
varying vec3 point;
varying vec3 slope;
#include<ridge>
void main(){
  vec2 xz=position.xz+world[3].xz;
  float visibility;
  vec4 bed=ridgeSample(ivec2(round((xz-center)/RIDGE_STEP)),visibility);
  point=vec3(xz.x,bed.x,xz.y);
  slope=vec3(bed.y,1.,bed.z);
  ridgeSurface=vec2(bed.w,visibility);
  gl_Position=worldViewProjection*vec4(position.x,bed.x,position.z,1.);
}
