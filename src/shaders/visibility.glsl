uniform sampler2D shadows;
uniform vec2 grid;
// Tensor cubic B-spline with four bilinear reads. The independent lateral
// and longitudinal weights avoid a visible slope break at sample boundaries.
float visibility(vec2 p){
  vec2 size=vec2(3.*grid.y-2.,grid.y);
  vec2 lane=vec2(2.*p.x+p.y,p.y)*(grid.y/grid.x);
  vec2 f=fract(lane),g=1.-f;
  vec2 w0=g*g*g/6.,w3=f*f*f/6.;
  vec2 w1=(4.+f*f*(3.*f-6.))/6.;
  vec2 low=w0+w1,high=1.-low;
  vec2 base=floor(lane);
  vec2 a=(base-w0/low)/size+.5;
  vec2 b=(base+1.+w3/high)/size+.5;
  return mix(mix(texture2D(shadows,a).r,texture2D(shadows,vec2(b.x,a.y)).r,high.x),
             mix(texture2D(shadows,vec2(a.x,b.y)).r,texture2D(shadows,b).r,high.x),high.y);
}
