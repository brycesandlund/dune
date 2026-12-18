uniform sampler2D ridgeBed;
uniform sampler2D ridgeLight;
uniform sampler2D previousRidgeLight;
uniform vec2 oldCenter;
uniform float transition;
varying vec2 ridgeSurface;
vec4 ridgeSample(ivec2 cell,out float light){
  ivec2 p=cell+ivec2(RIDGE_RADIUS);
  light=texelFetch(ridgeLight,p,0).r;
  if(transition<1.){
    ivec2 old=p+ivec2(round((center-oldCenter)/RIDGE_STEP));
    if(min(old.x,old.y)>=0 && max(old.x,old.y)<=2*RIDGE_RADIUS)
      light=mix(texelFetch(previousRidgeLight,old,0).r,light,smoothstep(0.,1.,transition));
  }
  return texelFetch(ridgeBed,p,0);
}
// Each near vertex collapses onto its parent triangle, including its
// slope and light. Bilinear filtering would straddle the diagonal and
// produce a different silhouette along the seam of a steep cliff.
float meetRidge(float margin){
  ridgeSurface=vec2(0.);
  float t=smoothstep(18.,280.,margin);
  if(t>=1. || margin< -8.)return t;
  vec2 gridPos=(point.xz-center)/RIDGE_STEP;
  vec2 uv=fract(gridPos);
  float flip=step(1.,uv.x+uv.y);
  ivec2 a=ivec2(floor(gridPos)+flip);
  int signX=flip>0.?-1:1;
  vec2 f=(uv-flip)*float(signX);
  vec3 w=vec3(1.-f.x-f.y,f);
  float l0,l1,l2;
  vec4 v0=ridgeSample(a,l0);
  vec4 v1=ridgeSample(a+ivec2(signX,0),l1);
  vec4 v2=ridgeSample(a+ivec2(0,signX),l2);
  vec4 bed=v0*w.x+v1*w.y+v2*w.z;
  point.y=mix(bed.x,point.y,t);
  slope=mix(vec3(bed.y,1.,bed.z),slope,t);
  ridgeSurface=vec2(bed.w,dot(vec3(l0,l1,l2),w));
  return t;
}
