varying vec3 slope;
uniform sampler2D lightMap;
#ifdef PRINTS
varying vec4 impression;
#endif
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
  vec3 normal=n;
  if(dist<52.){
    float close=1.-smoothstep(14.,52.,dist);
    vec4 flakes=stoneNoise(q*vec3(13.,23.,13.),w,span*20.);
    vec4 grit=stoneNoise(point*113.,w,span*113.);
    vec4 pores=stoneNoise(point*428.,w,span*428.);
    float pits=smoothstep(.65,.91,flakes.a*.58+grit.r*.42);
    float fissure=1.-smoothstep(.0,.055,abs(seam-.31+.14*(flakes.r-.5)));
    tone+=close*(.24*(flakes.r-.5)+.21*(grit.b-.5)+.16*(pores.g-.5)-.23*pits-.12*fissure);
    vec3 relief=.29*(flakes.gba-.5)+.18*(grit.rgb-.5)+.13*(pores.rgb-.5);
    normal=normalize(n+close*relief);
  }
  float lit=sat(dot(sun,normal))*shadow;
  return (vec3(.162,.087,.09)+vec3(.81,.50,.31)*lit)*tone;
}
void main(){
  vec3 rd=normalize(point-eye);
  float dist=length(point-eye);
  vec2 p=point.xz;
  vec3 n=normalize(slope);
  vec3 field=texture2D(lightMap,p/grid.x+.5).rgb;
  float shadow=visibility(p), rock=field.b;
  // Steep cliff edges can cross the interpolated sand/stone mask.
  rock=max(rock,1.-smoothstep(.38,.64,n.y));
  shadow*=1.-silhouette(point);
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
    vec3 stone=sandstone(n,span,dist,shadow);
    col=mix(sand,stone,smoothstep(.18,.94,rock));
  }
  col*=1.-.48*field.g;
  // Local contact persists in open shade and lifts away with each boot.
  if(joints[0].w>.5 && dist<3.5){
    for(int i=5;i<=12;i+=7){
      vec3 heel=joints[i].xyz;
      vec3 axis=joints[i+1].xyz-heel;
      float t=sat(dot(point-heel,axis)/max(.0001,dot(axis,axis)));
      float gap=distance(point,heel+t*axis)-mix(.084,.052,t);
      col*=.59+.41*smoothstep(.005,.081,gap);
    }
  }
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
