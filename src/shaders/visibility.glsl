uniform sampler2D shadows;
uniform vec2 grid;
uniform sampler2D oldShadows;
uniform vec2 center;
uniform vec2 oldCenter;
uniform float transition;
uniform vec2 projectionNow;
uniform vec2 projectionOld;
// Tensor cubic B-spline with four bilinear reads. The independent lateral
// and longitudinal weights avoid a visible slope break at sample boundaries.
float readShadow(bool old,vec2 p){
  vec2 size=vec2(4.*grid.y-3.,grid.y);
  vec2 proj=old?projectionOld:projectionNow;
  vec2 q=mix(p,p.yx,proj.y)*(grid.y/grid.x);
  vec2 lane=vec2(2.*q.x+proj.x*q.y,q.y);
  lane.x+=(abs(proj.x)*.5-1.)*(grid.y-1.);
  vec2 f=fract(lane),g=1.-f;
  vec2 w0=g*g*g/6.,w3=f*f*f/6.;
  vec2 w1=(4.+f*f*(3.*f-6.))/6.;
  vec2 low=w0+w1,high=1.-low;
  vec2 base=floor(lane);
  vec2 a=(base-w0/low)/size+.5;
  vec2 b=(base+1.+w3/high)/size+.5;
  if(old)return mix(mix(texture2D(oldShadows,a).r,texture2D(oldShadows,vec2(b.x,a.y)).r,high.x),
             mix(texture2D(oldShadows,vec2(a.x,b.y)).r,texture2D(oldShadows,b).r,high.x),high.y);
  return mix(mix(texture2D(shadows,a).r,texture2D(shadows,vec2(b.x,a.y)).r,high.x),
             mix(texture2D(shadows,vec2(a.x,b.y)).r,texture2D(shadows,b).r,high.x),high.y);
}

float visibility(vec2 p){
  float current=readShadow(false,p-center);
  if(transition>=1.)return current;
  return mix(readShadow(true,p-oldCenter),current,smoothstep(0.,1.,transition));
}
