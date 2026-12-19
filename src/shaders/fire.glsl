precision highp float;
varying vec3 cube;
varying vec3 n;
uniform mat4 worldViewProjection;
uniform vec3 source;
uniform vec3 sun;
uniform float day;
uniform float phase;
uniform sampler2D grain;

// Smooth 3D noise with two filtered reads per octave. Shearing the slices
// breaks up the lattice when looking along either of the principal axes.
vec3 eddy(vec3 p){
  vec3 f=fract(p);
  vec2 a=floor(p.xy)+f.xy*f.xy*(3.-2.*f.xy)+vec2(47.,113.)*floor(p.z)+.5;
  return mix(textureLod(grain,a/512.,0.).rgb,
    textureLod(grain,(a+vec2(47.,113.))/512.,0.).rgb,f.z*f.z*(3.-2.*f.z));
}
float sat(float x){return clamp(x,0.,1.);}
float jitter(){
  return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
}
// Geometry can pass between the viewer and the point of ignition. Use the
// depth where the ray first enters dense gas, never the enclosing cube.
void visibleDepth(vec3 p){
  vec4 clip=worldViewProjection*vec4(p,1.);
#ifdef IS_NDC_HALF_ZRANGE
  gl_FragDepth=clamp(clip.z/clip.w,0.,1.);
#else
  gl_FragDepth=clamp(.5+.5*clip.z/clip.w,0.,1.);
#endif
}
bool backs(vec3 ray){
  bool inside=max(abs(source.x),max(abs(source.y),abs(source.z)))<1.;
  return (dot(cube,n)*dot(ray,n)>0.)!=inside;
}
vec2 clipBox(vec3 origin,vec3 rd,vec3 lo,vec3 hi){
  vec3 inv=1./(rd+mix(vec3(-.000001),vec3(.000001),step(vec3(0.),rd)));
  vec3 a=(lo-origin)*inv,b=(hi-origin)*inv;
  vec3 start=min(a,b),end=max(a,b);
  return vec2(max(0.,max(start.x,max(start.y,start.z))),min(end.x,min(end.y,end.z)));
}
// Incandescent core, amber folds, tar-dark cooling surface.
vec3 ember(float heat){
  vec3 fire=mix(vec3(.43,.066,.013),vec3(1.,.344,.044),smoothstep(.0,.38,heat));
  fire=mix(fire,vec3(1.23,.816,.328),smoothstep(.28,.68,heat));
  return mix(fire,vec3(1.41,1.21,.916),smoothstep(.64,.98,heat));
}
