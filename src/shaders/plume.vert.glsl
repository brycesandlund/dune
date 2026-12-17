precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec3 eye;
uniform vec3 sun;
varying vec3 point;
varying vec2 local;
varying vec4 eddy;
varying vec3 lightDir;
void main(){
  vec3 toward=normalize(eye-position);
  vec3 right=normalize(cross(vec3(0.,1.,0.),toward)+vec3(.00001,0.,0.));
  vec3 up=cross(toward,right);
  lightDir=vec3(dot(sun,right),dot(sun,up),dot(sun,toward));
  point=position+color.z*(right*(uv.x+uv.y*normal.z)+up*uv.y*normal.y);
  eddy=vec4(color.xy,normal.x,color.w);
  local=uv;
  gl_Position=worldViewProjection*vec4(point,1.);
}
