precision highp float;
attribute vec3 position;
attribute vec3 normal;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform mat4 toBody;
varying vec3 surface;
varying vec3 point;
varying vec3 facing;
varying vec3 local;
void main(){
  surface=position;
  facing=mat3(world)*normal;
  vec4 p=world*vec4(position,1.);
  point=p.xyz;
  // Trace the wave in the aircraft's frame. The leading edge sweeps
  // across the moving foils as they beat through the expanding front.
  local=(toBody*p).xyz;
  gl_Position=worldViewProjection*vec4(position,1.);
}
