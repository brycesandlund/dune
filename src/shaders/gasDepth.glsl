precision highp float;
varying vec3 cube;
varying vec3 n;
uniform mat4 worldViewProjection;
uniform vec3 source;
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
