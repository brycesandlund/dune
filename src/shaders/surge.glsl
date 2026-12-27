// Integrate the dense, rolling toe of the dust cloud against the nearest
// opaque fragment. It is a volume, so it can pass over the observer, curl
// off a ridge or obscure part of a tooth without a cut-out edge.
uniform sampler2D surgeBed;
#ifndef TERRAIN_WORMS
uniform float surgeSlot;
#endif
vec3 sandRoll(vec3 behind, vec3 rd, float end, float slot){
  bool ring=eruption.z>.5;
  if(eruption.y<.001 || (ring && (eruption.w<=-.27 || eruption.w>=4.5)))return behind;
  float r=maw.w;
  float distanceToHead=length(eye.xz-maw.xz)-5.*r;
  if(distanceToHead>=1400.)return behind;
  vec3 origin=vec3(maw.x,eruption.x,maw.z);
  vec3 rayStart=(eye-origin)/r;
  vec3 along=vec3(course.x,0.,course.y);
  vec3 right=vec3(-course.y,0.,course.x);
  // Clip the view ray to the mouth's moving box, in radii.
  vec3 q=vec3(dot(rayStart,right),rayStart.y,dot(rayStart,along));
  vec3 dir=vec3(dot(rd,right),rd.y,dot(rd,along));
  vec3 inv=1./(dir+mix(vec3(-.00001),vec3(.00001),step(vec3(0.),dir)));
  vec3 a=(vec3(-3.,-1.2,-4.32)-q)*inv,b=(vec3(3.,1.8,1.68)-q)*inv;
  vec3 lo=min(a,b),hi=max(a,b);
  float start=max(0.,max(lo.x,max(lo.y,lo.z)));
  float stop=min(end/r,min(hi.x,min(hi.y,hi.z)));
  if(start>=stop || start*r>1900.)return behind;
  float clock=course.z*sqrt(24./r);
  float drift=clock*.66;
  int steps=17;
#ifdef TERRAIN_WORMS
  if(wormCount>1 && (screenSize.y<900. || distanceToHead>400.))steps=11;
#endif
  float stepSize=(stop-start)/float(steps);
  float seed=randomPixel(gl_FragCoord.xy);
  vec2 shearUV=rd.xy*21.+rd.yz*13.+vec2(clock*.27,0.);
  float rollOffset=eddies(shearUV).x;
  vec3 scattered=vec3(0.);
  float through=1.;
  float scale=(.89+course.w*.26)*(1.-smoothstep(1050.,1400.,distanceToHead));
  for(int i=0;i<steps;i++){
    float offset=.16+.37*fract(seed+float(i)*.618034)+.47*rollOffset;
    float t=start+(offset+float(i))*stepSize;
    vec3 p=q+dir*t;
    vec2 st=p.xz/6.+vec2(.5,.72);
    vec2 texel=st*(SECTION-1.)+.5;
    texel.y+=slot*SECTION;
    vec4 bed=textureLod(surgeBed,texel/vec2(SECTION,SECTION*SLICES),0.);
    float h=p.y-(bed.r-.5)/.29;
    if(bed.g<.007 || h>.94 || h<-.19)continue;
    // Grain velocity fans away from the moving nose. The ridged folds
    // have the same nested, advected eddies as the approaching storm.
    // One continuous current across the bow. A hard flip of either the
    // noise seed or lighting at the centre draws a line up the plume.
    float outflow=sqrt(p.x*p.x+.012)-.37*max(0.,-p.z);
    vec2 feed=vec2(outflow-drift*(.53+.33*bed.b),p.z+.66*drift);
    if(ring)feed=p.xz-normalize(p.xz+vec2(.001))*eruption.w*.198;
    vec3 wave=eddies(feed*3.5+vec2(2.3*h,1.87*p.x));
    vec2 curtain=vec2(2.1*p.x+p.z*4.+drift*3.,7.*h-1.94*drift);
    vec3 roll=eddies(curtain+wave.bg*2.8+feed*1.73);
    vec3 fold=eddies(feed*vec2(13.,19.)+roll.rg*2.2+wave.bg+vec2(h*7.,-clock));
    float filament=skyNoise(curtain*7.5+fold.rg*2.8+feed*5.2);
    float churn=dot(vec4(wave.r,roll.b,fold.r,filament)-.5,vec4(.44,.31,.17,.08));
    float roof=bed.g*(.32+.42*churn+.21*bed.b+.14*course.w);
    if(ring)roof*=.54;
    float softness=.061+.28*stepSize;
    float plume=smoothstep(-.19-softness,.06,h)*(1.-smoothstep(roof*.09-softness*.58,roof+softness,h));
    float sigma=(.34+bed.b*.71+.43*bed.a)*bed.g*plume*max(.03,1.+2.1*churn);
    if(ring)sigma*=1.-smoothstep(.15,.49,h);
    float opacity=1.-exp(-sigma*stepSize*4.55*eruption.y*scale);
    if(opacity<.001)continue;
    float contrast=smoothstep(-.1,.52,h);
    float sunward=dot(right,sun)*(.32*smoothstep(-.46,.46,p.x)-.16)+dot(along,sun)*bed.a*.16;
    float light=(.34+.41*contrast+.35*churn+sunward)*(ring?.71+.58*contrast:1.-.79*(1.-exp(-dustDepth(rayStart+rd*t))));
    vec3 dust=vec3(.244,.155,.107)*(.77+.23*contrast)+vec3(.94,.67,.41)*light*skyLight.z;
    dust*=.81+.38*fold.g+.16*(filament-.5);
    vec3 colour=mix(surfaceLight(dust),air(rd),1.-exp(-t*r*.00091));
    scattered+=through*opacity*colour;
    through*=1.-opacity;
    if(through<.014)break;
  }
  return scattered+through*behind;
}
vec3 sandFlow(vec3 col,vec3 ray,float limit){
#ifdef TERRAIN_WORMS
  for(int i=wormCount-1;i>=0;i--){
    loadWorm(i);
    col=sandRoll(col,ray,limit,float(i));
  }
  return col;
#else
  return sandRoll(col,ray,limit,surgeSlot);
#endif
}
