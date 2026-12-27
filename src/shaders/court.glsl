uniform vec4 capital;
// Compacted sand around the cistern, under tent awnings and along
// the spoke roads. Keep the cliff texture on the enclosing ridges.
vec3 campCourt(vec2 p,vec3 original,float span,float shadow){
  float r=length(p);
  if(r>254.)return original;
  float hollow=rockNoise(.132*p,span*.2);
  float stepWear=rockNoise(p*.601,span*.59);
  float scuff=rockNoise(p*4.2,span*4.);
  float grains=rockNoise(p*21.,span*21.);
  float path=min(abs(p.x),abs(p.y));
  float ring=abs(mod(r-23.,28.)-14.);
  float worn=mix(ring,min(abs(r-10.),abs(r-25.)),1.-smoothstep(25.,42.,r));
  float lane=1.-smoothstep(1.,6.4,min(worn,path)+1.7*(stepWear-.5)+3.*(hollow-.45));
  vec3 earth=mix(vec3(.655,.445,.265),vec3(.445,.275,.144),.76*lane+.19*(1.-smoothstep(7.,14.,r)));
  float paths=.097*(hollow-.5)+.161*(stepWear-.5)+.24*(scuff-.5)+.21*(grains-.5);
  float edges=1.-smoothstep(7.,8.5,r);
  float stripes=1.-smoothstep(.034,.123+span,min(abs(r-8.45),abs(r-9.02)));
  vec3 albedo=earth*(.991+paths-.033*edges-.241*stripes);
  vec3 light=vec3(.423,.379,.354)+vec3(1.08,.927,.781)*shadow*sat(sun.y);
  return mix(light*albedo,original,smoothstep(164.,246.,r+17.*(hollow-.5)));
}
vec3 paving(vec3 original,float span,float shadow){
  vec2 p=point.xz-capital.xz;
  if(capital.w>1.5)return campCourt(p,original,span,shadow);
  if(capital.w<.5 || p.x>559. || p.x< -2750. || abs(p.y)>1047.)return original;
  vec2 lane=abs(p);
  float spill=rockNoise(p*.231,span);
  float street=1.-smoothstep(5.,11.,max(max(p.x-510.,-p.x-2700.),lane.y-996.)+13.*spill);
  if(street<.002)return original;
  vec2 slabs=p/vec2(2.04,1.13);
  slabs.x+=step(.5,fract(slabs.y*.5))*.5;
  float detail=1.-smoothstep(.09,.91,span);
  float shade=rockNoise(floor(slabs),1.);
  float sand=rockNoise(p*6.1,span*6.);
  vec2 edge=vec2(.5)-abs(fract(slabs)-.5);
  float seam=1.-smoothstep(.0,.021+.63*span,min(edge.x*2.,edge.y));
  float y=lane.y;
  float crown=1.-smoothstep(12.,14.,min(lane.x,y));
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
  if(capital.w>1.5){
    // Lanterns hang from the eight poles surrounding the water court.
    if(dot(p.xz,p.xz)>484.)return col;
    vec2 q=abs(p.xz);
    vec3 lamp=vec3(max(q.x,q.y),p.y,min(q.x,q.y));
    vec3 l=vec3(8.59,4.61,3.56)-lamp;
    float glow=.52/(1.+dot(l,l)/14.)+.58/(1.+dot(p,p)/27.);
    return col+vec3(1.,.544,.243)*(.36+skyLight.x)*glow*(albedo+.095);
  }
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
