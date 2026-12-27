precision highp float;
attribute vec3 position;
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
uniform mat4 viewProjection;
uniform mat4 view;
uniform vec3 eye;
varying vec2 uv;
varying vec4 props;
varying vec4 tint;
varying float span;
void main(){
  uv=position.xy;
  props=world2;
  tint=world3;
  vec3 rel=world0.xyz-eye;
  span=length(rel);
  vec3 axis=world1.xyz;
  vec3 p=world0.xyz;
  if(props.x>7.5){
    // A travelling horizontal disturbance over the top of the shield.
    p.xz+=position.xy*world0.w;
    p.y+=position.y*world1.w;
  }else if(props.x>5.5){
    // Tight contact shadow, parallel to the court and camp floor.
    p.xz+=position.xy*world0.w;
    p.y+=.085;
  }else if(dot(axis,axis)>.0001){
    vec3 crosswind=cross(axis,rel);
    vec3 right=crosswind*inversesqrt(max(.00000001,dot(crosswind,crosswind)));
    p+=right*position.x*world0.w+axis*position.y;
  }else{
    vec3 right=vec3(view[0][0],view[1][0],view[2][0]);
    vec3 up=vec3(view[0][1],view[1][1],view[2][1]);
    p+=right*position.x*world0.w+up*position.y*world1.w;
  }
  gl_Position=viewProjection*vec4(p,1.);
}
