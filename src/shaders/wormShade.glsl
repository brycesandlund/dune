// The crest cuts the directional beam, and occludes diffuse sky at its base.
vec2 wormShade(vec3 p){
  if(eruption.y<=0.)return vec2(1.);
  vec3 v=(maw.xyz-p)/maw.w;
  if(eruption.z>.5){
    float sink=(1.-smoothstep(.9,1.37,length(v.xz)))*course.w*smoothstep(-.39,.18,v.y);
    return vec2(1.-.83*sink,1.-.56*sink);
  }
  float penumbra=dustShade(p);
  if(course.w<=0.)return vec2(1.-.69*penumbra,1.-.13*penumbra);
  vec3 tail=v-vec3(course.x,.36,course.y)*1.57;
  vec3 a=v-sun*dot(v,sun);
  vec3 b=tail-sun*dot(tail,sun);
  float k=sat(-dot(a,b-a)/max(.001,dot(b-a,b-a)));
  float gap=length(mix(a,b,k));
  float depth=dot(mix(v,tail,k),sun);
  float shadeFactor=(1.-smoothstep(.94,1.08+.014*max(0.,depth),gap))*smoothstep(-.38,.52,depth);
  float occlusion=1.-smoothstep(.86,1.78,length(v.xz+.45*course.xy));
  float amount=course.w*eruption.y;
  return vec2((1.-shadeFactor*amount)*(1.-.69*penumbra),(1.-occlusion*amount*.69)*(1.-.13*penumbra));
}
// Each plume intercepts the light independently. Use the closest active
// head in units of its radius for the fine flow texture on the shared bed.
vec2 combinedShade(vec3 p){
  maw=vec4(0.,0.,0.,1.);
  course=eruption=vec4(0.);
  wormSlot=0;
  vec2 light=vec2(1.);
  float best=1.e20;
  int closest=0;
  for(int i=0;i<wormCount;i++){
    loadWorm(i);
    vec2 q=(p.xz-maw.xz)/maw.w;
    float d2=dot(q,q);
    if(d2>100. && course.w<=0.)continue;
    float score=d2/max(.001,eruption.y);
    if(score<best){
      closest=i;
      best=score;
    }
    light*=wormShade(p);
  }
  if(wormCount>1)loadWorm(closest);
  return light;
}
