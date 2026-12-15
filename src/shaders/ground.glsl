varying vec3 slope;
uniform sampler2D lightMap;
uniform sampler2D shadows;
uniform vec2 grid;
#ifdef PRINTS
varying vec4 impression;
#endif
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
// Use an explicit footprint so rock-only texture reads can be skipped on
// pure sand without taking screen derivatives in a divergent branch.
float rockNoise(vec2 p, float texels){
  return textureLod(grain,(p+.5)/512.,log2(max(1.,texels))).r;
}
void main(){
  vec3 rd=normalize(point-eye);
  float dist=length(point-eye);
  vec2 p=point.xz;
  vec3 n=normalize(slope);
  vec3 field=texture2D(lightMap,p/grid.x+.5).rgb;
  float shadow=visibility(p), rock=field.b;
  shadow*=1.-silhouette(point-eye);
  float day=smoothstep(.06,.58,sun.y);
  float a=noise(p*.22), b=noise(p*.67);
  vec2 track=vec2(0.);
#ifdef PRINTS
  // Local terrain gradient plus sand compression. The horizon is measured
  // relative to the undisturbed bed, in the direction of the sun.
  float incidence=dot(n,sun)/max(.1,n.y*length(sun.xz));
  float dent=max(0.,-impression.w);
  float rim=max(0.,impression.w);
  float obstruction=smoothstep(.0,.135,impression.z)*(1.-smoothstep(-.09,.16,incidence-impression.z));
  shadow*=1.-.67*obstruction;
  n=normalize(slope-vec3(impression.x,0.,impression.y));
  track=vec2(sat(dent*46.),sat(rim*178.));
#endif
  // Loose sand can blow across the bed, but cannot climb exposed walls.
  float sandWind=wind*(1.-smoothstep(.02,.38,rock))*smoothstep(.45,.76,normalize(slope).y);
  vec3 sand=duneMaterial(p,n,rd,shadow,day,dist,track,sandWind);
  // Sandstone bands and exposed cliff faces.
  vec3 col=sand;
  vec3 dx=dFdx(point), dy=dFdy(point);
  if(rock>.18){
    float span=max(length(dx),length(dy));
    float strata=point.y*.83+rockNoise(p*.046,.046*span)*2.4+point.x*.05;
    vec2 wall=vec2(point.x-point.z*.47,point.y);
    vec2 chipsUV=wall*vec2(.52,2.)+rockNoise(p*.52,.52*span);
    float chips=rockNoise(chipsUV,span)*.48+rockNoise(chipsUV*2.13,2.13*span)*.27
               +rockNoise(chipsUV*4.47,4.47*span)*.16+rockNoise(chipsUV*9.28,9.28*span)*.09;
    float layers=.27*rockNoise(vec2(strata*.38,2.),.38*span)+.26*rockNoise(p*.45,.45*span)+.47*chips;
    vec3 face=normalize(cross(dx,dy));
    if(dot(face,n)<0.) face=-face;
    float lit=sat(dot(sun,normalize(mix(n,face,.62))))*shadow;
    vec3 stone=(vec3(.162,.087,.09)+vec3(.81,.50,.31)*lit)*(.31+layers*1.1+.044*sin(strata*5.)+(rockNoise(wall*7.,7.*span)-.5)*.23);
    col=mix(sand,stone,smoothstep(.18,.94,rock));
  }
  col*=1.-.48*field.g;
  // Low wind-driven sheets of airborne sand.
  vec2 drift=p*vec2(.041,.29)-clockTime*vec2(.45,.18);
  float dust=smoothstep(.57,.86,clouds(drift+vec2(b*.23,a*.7)));
  col=mix(col,vec3(1.,.72,.43),dust*sandWind*.12*smoothstep(1.,28.,dist));
  float optical=dist*(.00132+.00041*wind)*exp(-max(0.,point.y)*.005);
  float fog=1.-exp(-optical);
  fog=mix(fog,1.,smoothstep(755.,1020.,dist));
  fog=max(fog,smoothstep(743.,957.,max(abs(p.x),abs(p.y))));
  col=mix(col,air(rd),fog);
  gl_FragColor=vec4(finish(col,rd),1.);
}
