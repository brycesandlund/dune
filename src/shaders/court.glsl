uniform vec4 capital;
vec3 paving(vec3 original,float span,float shadow){
  vec2 p=point.xz-capital.xz;
  if(capital.w<.5 || p.x>559. || p.x< -2750. || abs(p.y)>1116.)return original;
  vec2 lane=abs(p);
  float spill=rockNoise(p*.231,span);
  float street=1.-smoothstep(5.,11.,max(max(p.x-510.,-p.x-2700.),lane.y-1065.)+13.*spill);
  if(street<.002)return original;
  vec2 slabs=p/vec2(2.04,1.13);
  slabs.x+=step(.5,fract(slabs.y*.5))*.5;
  float detail=1.-smoothstep(.09,.91,span);
  float shade=rockNoise(floor(slabs),1.);
  float sand=rockNoise(p*6.1,span*6.);
  vec2 edge=vec2(.5)-abs(fract(slabs)-.5);
  float seam=1.-smoothstep(.0,.021+.63*span,min(edge.x*2.,edge.y));
  float y=lane.y;
  float crown=1.-smoothstep(12.,14.,y);
  vec3 slab=mix(vec3(.49,.37,.254),vec3(.675,.52,.338),crown);
  slab*=.93+.17*spill+(shade*.154-.341*seam-.054)*detail+.181*(sand-.5);
  float paint=1.-smoothstep(.0,.087+span,min(abs(y-13.85),abs(y-14.45)));
  float border=smoothstep(-40.,-19.,p.x)*(1.-smoothstep(519.,532.,p.x));
  slab=mix(slab,vec3(.172,.153,.112),(.42*paint+.31*(1.-smoothstep(.35,.66+span,abs(y-19.4))))*border*detail);
  // Inlaid brass sun in the training court.
  vec2 plaza=p-vec2(0.,-85.);
  float r=length(plaza);
  float star=abs(dot(abs(plaza),vec2(.7071,-.7071)));
  float spoke=step(1.45,r)*(1.-step(6.42,r))*(1.-smoothstep(.0,.142+span,min(star,min(abs(plaza.x),abs(plaza.y)))));
  float ring=1.-smoothstep(0.,.111+span,min(abs(r-1.5),abs(r-6.43)));
  slab=mix(slab,vec3(1.01,.529,.143),max(ring,spoke)*detail);
  vec3 light=vec3(.405,.343,.29)+vec3(1.04,.803,.596)*shadow*sat(sun.y);
  float scoured=smoothstep(.38,.76,spill+.13*(sand-.5));
  return mix(original,light*slab,street*(.94-.17*scoured));
}
// Lamp positions mirror the physical road standards and market counters.
// The nearest of each class illuminates people as well as the pavement.
float lantern(vec3 d,vec3 n,float r){
  return (.31+.69*sat(dot(n,normalize(d+vec3(.001)))))/(1.+dot(d,d)/(r*r));
}
vec3 streetlight(vec3 col,vec3 albedo,vec3 n){
  if(capital.w<.5)return col;
  vec3 p=point-capital.xyz;
  if(abs(p.z)>135.||p.x< -86.||p.x>570.||p.y>36.)return col;
  // A hit on the court leaves the distant wards and their paving intact.
  if(scorch.z>0. && length(point.xz-scorch.xy)<scorch.z*min(pulse.x,1.))return col;
  float s=p.z>.0?1.:-1.;
  float x=12.+24.5*clamp(floor((p.x-12.)/24.5+.5),0.,20.);
  float lamp=lantern(vec3(x,7.32,s*19.14)-p,n,4.75);
  lamp+=lantern(vec3(x,2.78,s*20.75)-p,n,1.49);
  float arcade=93.5+49.*clamp(floor((p.x-93.5)/49.+.5),0.,5.);
  lamp+=.71*lantern(vec3(arcade,4.,s*38.)-p,n,4.6);
  lamp+=1.41*lantern(vec3(0.,6.,-85.)-p,n,5.74);
  lamp+=.85*lantern(vec3(-33.,18.,s*19.)-p,n,9.1);
  float rim=1.-smoothstep(16.,35.,p.y);
  return col+vec3(1.,.481,.148)*(.41+skyLight.x)*rim*lamp*(albedo+.055);
}
