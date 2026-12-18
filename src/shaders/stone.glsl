// Use an explicit footprint so rock-only texture reads can be skipped on
// pure sand without taking screen derivatives in a divergent branch.
float rockNoise(vec2 p, float texels){
  return textureLod(grain,(p+.5)/512.,log2(max(1.,texels))).r;
}
// Blend three world-space projections to keep the grain scale consistent
// on horizontal ledges and vertical walls. Filter each octave separately.
vec4 stoneNoise(vec3 q, vec3 weights, float texels){
  float lod=log2(max(1.,texels));
  return textureLod(grain,(q.zy+.5)/512.,lod)*weights.x
        +textureLod(grain,(q.xz+.5)/512.,lod)*weights.y
        +textureLod(grain,(q.xy+.5)/512.,lod)*weights.z;
}
uniform sampler2D strataMap;
// Project the two derivatives from each face into world coordinates before
// blending. All three axes use a fixed texel density, even over an edge.
vec4 section(vec3 q,vec3 w,float texels) {
  float lod=log2(max(1.,texels));
  vec3 a=textureLod(strataMap,q.zy,lod).rgb-.5;
  vec3 b=textureLod(strataMap,q.xz,lod).rgb-.5;
  vec3 c=textureLod(strataMap,q.xy,lod).rgb-.5;
  vec3 slope=vec3(0.,a.g,a.r)*w.x+vec3(b.r,0.,b.g)*w.y+vec3(c.r,c.g,0.)*w.z;
  return vec4(slope,dot(w,vec3(a.b,b.b,c.b)));
}
vec3 sandstone(vec3 n,float span,float dist,float shadow){
  vec3 w=n*n;
  w*=w;
  w/=dot(w,vec3(1.));
  vec4 mass=stoneNoise(point*vec3(.48,1.4,.48),w,span);
  vec3 q=point+(.23*(mass.gbr-.5));
  vec4 layers=stoneNoise(q*vec3(1.5,5.7,1.5),w,span*4.);
  float level=point.y*.83+point.x*.05+rockNoise(point.xz*.046,.046*span)*2.4;
  float bedding=rockNoise(vec2(level*.46,2.),.46*span);
  float seam=rockNoise(vec2(level*6.+layers.r*.5,mass.g),span*5.);
  float tone=.34+.29*bedding+.42*mass.r+.25*layers.r+.14*seam;
  // Short-range fracture edges, pits and mineral grit. The smooth terrain
  // normal keeps the triangle diagonal out of the lighting.
  // Outcrops follow the tilt of the beds on the collision surface.
  vec3 rock=point;
  rock.y+=.15*point.x-.093*point.z;
  vec3 bend=stoneNoise(point*vec3(.023,.037,.023),w,span*.037).rgb-.5;
  rock+=vec3(3.52,1.19,3.52)*bend;
  vec4 blocks=section(rock/157.,w,span*(768./157.));
  vec4 slabs=section((rock+2.65*blocks.xyz)/27.,w,span*(768./27.));
  vec3 relief=.84*blocks.xyz+.73*slabs.xyz;
  tone*=.984+.87*blocks.w+.64*slabs.w;
  if(dist<52.){
    float close=1.-smoothstep(14.,52.,dist);
    vec4 flakes=stoneNoise(q*vec3(13.,23.,13.),w,span*20.);
    vec4 grit=stoneNoise(point*113.,w,span*113.);
    vec4 pores=stoneNoise(point*428.,w,span*428.);
    float pits=smoothstep(.65,.91,flakes.a*.58+grit.r*.42);
    float fissure=1.-smoothstep(.0,.055,abs(seam-.31+.14*(flakes.r-.5)));
    tone+=close*(.24*(flakes.r-.5)+.21*(grit.b-.5)+.16*(pores.g-.5)-.23*pits-.12*fissure);
    vec4 chips=section((rock+.06*(mass.gar-.5))/3.51,w,span*(768./3.51));
    relief+=close*(.48*chips.xyz+.23*(flakes.gba-.5)+.15*(grit.rgb-.5)+.115*(pores.rgb-.5));
    tone*=1.+close*.57*chips.w;
  }
  vec3 normal=normalize(n+relief-n*dot(n,relief));
  float lit=sat(dot(sun,normal))*shadow;
  vec3 sky=vec3(.43,.48,.55)*nightSkyFill(normal);
  float fill=sat(.33+.54*normal.y+dot(normal.xz,vec2(-.28,.16)));
  sky+=vec3(.102,.093,.099)*fill*(1.-skyLight.x);
  return (vec3(.133,.075,.072)+sky+vec3(.81,.50,.31)*lit)*max(.16,tone);
}
