precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec3 eye;
varying vec3 point;
varying vec3 slope;
varying float crag;
void main(){
  vec2 delta=abs(position.xz-eye.xz);
  float margin=min(HORIZON-max(delta.x,delta.y),CORNER_HORIZON-length(delta));
  point=position;
  // Pull the underlay into the near bed, away from z fighting.
  point.y-=smoothstep(0.,175.,margin)*(17.+.21*max(0.,point.y));
  slope=normal;
  crag=color.r;
  gl_Position=worldViewProjection*vec4(point,1.);
}
