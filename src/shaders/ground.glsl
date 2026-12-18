varying vec3 slope;
varying vec3 upheaval;
varying float horizonMargin;
uniform sampler2D lightMap;
uniform vec3 stationPoint;
uniform vec3 beacon;
// The crest cuts the directional beam, and occludes diffuse sky at its base.
vec2 wormShade(vec3 p){
  if(eruption.y<=0.)return vec2(1.);
  vec3 v=(maw.xyz-p)/maw.w;
  if(eruption.z>.5){
    float sink=(1.-smoothstep(.9,1.37,length(v.xz)))*course.w;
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
// Project the pole and survey case in the dominant light's tangent plane.
float postShade(vec3 p){
  if(dot(p,p)>900.)return 0.;
  vec3 right=normalize(vec3(sun.z,0.,-sun.x));
  vec3 up=cross(sun,right);
  vec2 q=vec2(dot(p,right),dot(p,up));
  float depth=-dot(p,sun);
  float softness=.012+.021*max(0.,depth);
  float pole=limb(q,vec2(0.,-.2),vec2(0.,2.65*up.y),.043);
  vec3 mid=vec3(0.,.26,-.19);
  vec2 rect=abs(q-vec2(dot(mid,right),dot(mid,up)));
  vec2 box=rect-vec2(dot(abs(right.xz),vec2(.43,.24)),dot(abs(up),vec3(.43,.29,.24)));
  float d=min(pole,max(box.x,box.y));
  return (1.-smoothstep(-softness,softness,d))*smoothstep(-.27,.03,depth)*(1.-smoothstep(20.,29.,depth));
}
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
  vec3 sky=vec3(.43,.48,.55)*nightSkyFill(normal);
  return (vec3(.162,.087,.09)+sky+vec3(.81,.50,.31)*lit)*tone;
}
void main(){
  vec3 rd=normalize(point-eye);
  float dist=length(point-eye);
  vec2 p=point.xz;
  vec3 n=normalize(slope);
  vec4 field=texture2D(lightMap,(p-center)/grid.x+.5);
  float shadow=visibility(p), rock=field.b;
  // Steep cliff edges can cross the interpolated sand/stone mask.
  rock=max(rock,(1.-smoothstep(.38,.64,n.y))*(1.-upheaval.x));
  vec2 shade=combinedShade(point);
  shadow*=shade.x*skyLight.z*(1.-silhouette(point))*(1.-postShade(point-stationPoint));
  vec3 localBeacon=point-beacon;
  if(dot(localBeacon,localBeacon)<100.){
    vec3 up=vec3(0.,.83,0.);
    vec3 a=localBeacon-sun*dot(localBeacon,sun);
    vec3 b=up-sun*dot(up,sun);
    float shaft=length(a-b*clamp(dot(a,b)/max(.0001,dot(b,b)),0.,1.));
    float cover=1.-smoothstep(.045,.09+.014*length(localBeacon),shaft);
    shadow*=1.-cover*smoothstep(-.08,.03,-dot(localBeacon,sun));
  }
  // The wall cuts off the direct beam as it overtakes each ridge.
  float inside=point.z-sandstorm.x;
  shadow*=1.-.9*smoothstep(-135.,50.,min(inside,sandstorm.y-inside));
  float day=smoothstep(.06,.58,solar.y);
  float a=noise(p*.22), b=noise(p*.67);
  vec2 track=vec2(0.);
#ifdef PRINTS
  // Local terrain gradient plus sand compression. The horizon is measured
  // relative to the undisturbed bed, in the direction of the sun.
  float incidence=dot(n,sun)/max(.1,n.y*length(sun.xz));
  float dent=max(0.,-impression.w);
  float rim=max(0.,impression.w);
  float obstruction=smoothstep(.0,.135,impression.z)*(1.-smoothstep(-.09,.16,incidence-impression.z));
  // The cached tread horizon faces the original western bearing.
  // Defer to the live relief normal when the light is off that axis.
  shadow*=1.-.67*obstruction*smoothstep(.71,.98,dot(normalize(sun.xz),vec2(-.447214,.894427)));
  n=normalize(slope-vec3(impression.x,0.,impression.y));
  track=vec2(sat(dent*46.),sat(rim*178.));
#endif
  // Loose sand can blow across the bed, but cannot climb exposed walls.
  float squall=stormWind(point.z);
  float sandWind=mix(wind,1.65,squall)*(1.-smoothstep(.02,.38,rock))*smoothstep(.45,.76,normalize(slope).y);
  vec3 sand=duneMaterial(p,n,rd,shadow,day,dist,track,sandWind,field.ra);
  if(upheaval.x>.001){
    // Rolling sand loses its ordered wind comb. Uneven bands of loose
    // grains run down the shoulders, or inwards into a collapsing bed.
    vec2 q=p-maw.xz;
    vec2 lateral=vec2(-course.y,course.x);
    float radius=maw.w;
    float side=dot(q,lateral);
    float front=dot(q,course.xy);
    // In the moving frame, sand slides away from the spine while
    // the leading lip rolls forward. Use local metres to avoid drift.
    float clock=course.z*sqrt(radius/75.);
    vec2 stream=vec2(abs(side)-clock*9.,front+clock*11.);
    vec2 st=eruption.z>.5?p+normalize(q+vec2(.001))*course.z*.83:stream;
    float cell=skyNoise(st*2.7+skyNoise(st*.83)*.4);
    float grit=skyNoise(st*10.2+vec2(cell));
    float froth=smoothstep(.32,.84,cell*.67+grit*.33);
    float clumps=(froth-.42)*(1.-smoothstep(14.,82.,dist));
    float spray=smoothstep(.0,.43,upheaval.y);
    vec3 sift=vec3(.47,.31,.20)+vec3(.57,.48,.32)*sat(dot(n,sun))*shadow;
    sift*=1.+.19*clumps+.13*spray;
    if(eruption.z<.5){
      float fold=skyNoise(stream*vec2(.16,.31));
      float split=skyNoise(stream*vec2(.42,1.64)+fold*1.6);
      float churn=(.58*fold+.42*split-.47)*(1.-smoothstep(75.,240.,dist));
      sift*=1.+.76*churn+.2*(grit-.5);
      sift+=vec3(.13,.095,.064)*spray;
    }
    sand=mix(sand,sift,upheaval.x*(eruption.z>.5?.48:.74));
  }
  // Cover the collapsing inner face with falling sand. Project the
  // stream along gravity so the bed texture never stretches down it.
  if(upheaval.z>.02){
    vec2 offset=point.xz-maw.xz;
    float drop=point.y+course.z*6.;
    vec2 along=eruption.z>.5?maw.w*offset/max(.1,length(offset)):offset;
    float curl=skyNoise(along*.37+drop*vec2(.087,-.045));
    vec2 flow=along*1.89+vec2(curl*.85)+drop*vec2(.16,.29);
    float streak=skyNoise(flow);
    float grains=skyNoise(flow*5.2+streak+vec2(drop));
    grains=mix(grains,skyNoise(vec2(dot(along,vec2(.6,-.8)),drop)*6.7+curl),.48);
    float stream=.32*curl+.33*streak+.35*grains;
    float edge=smoothstep(.02,1.44,upheaval.z);
    float occlude=exp(-upheaval.z*1.52/maw.w);
    vec3 falling=mix(vec3(.49,.32,.19),vec3(1.,.72,.45),stream)*(.63+.37*skyLight.z);
    falling*=occlude*(.89+.14*stream+.24*grains);
    sand=mix(sand,falling,edge);
  }
  // Sandstone bands and exposed cliff faces.
  vec3 col=sand;
  vec3 dx=dFdx(point), dy=dFdy(point);
  if(rock>.18){
    float span=max(length(dx),length(dy));
    vec3 stone=sandstone(n,span,dist,shadow);
    col=mix(sand,stone,smoothstep(.18,.94,rock));
  }
  col*=mix(shade.y,1.,upheaval.x*.32*(1.-eruption.z))*(1.-.48*field.g);
  col*=.58+.42*smoothstep(.05,.18,length(localBeacon.xz)+max(0.,abs(localBeacon.y)-.12));
  vec3 gapToCase=abs(point-stationPoint+vec3(0.,0.,.19))-vec3(.426,.32,.21);
  col*=.58+.42*smoothstep(.0,.18,max(max(gapToCase.x,gapToCase.z),gapToCase.y));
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
  if(squall>0.){
    // Sheets race downwind above the saltating grains. They reach
    // the foreground before the dense wall hides the next ridge.
    vec2 path=vec2(p.y-sandstorm.x,p.x-5.5*sandstorm.z);
    vec3 gust=eddies(path*vec2(.056,.226));
    vec2 lines=path*vec2(.27,2.7)+gust.rg+vec2(-.8,.21)*sandstorm.z;
    float scouring=.56*gust.b+.3*skyNoise(lines)+.14*skyNoise(lines*vec2(1.9,4.4));
    dust=mix(dust,smoothstep(.27,.78,scouring),squall);
  }
  float driftAmount=mix(.12*smoothstep(1.,28.,dist),.38*smoothstep(.65,4.,dist),squall);
  col=mix(col,vec3(1.,.72,.43),dust*sandWind*driftAmount);
  // Thinner dust above the basin keeps the lit and shadowed sides of
  // distant cliffs distinct. Keep the stronger haze in low, grazing light.
  float optical=dist*(.00132+.00041*wind)*exp(-max(0.,point.y)*.005);
  optical*=1.-.33*day;
  vec3 haze=air(rd);
  col=mix(haze,surfaceLight(col),exp(-optical));
  // Fade to the same sky gradient and cloud layer as the background.
  // A constant horizon colour leaves bright cutouts above the skyline.
  float edge=1.-smoothstep(0.,135.,horizonMargin);
  if(edge>0.){
    float y=max(0.,rd.y);
    float d=distance(rd,solar);
    vec3 sky=skyGradient(haze,y,day,horizonWeight(y,day),d);
    col=mix(col,(sky+skyVeil(rd,y,d))*distantDustShade(rd),edge);
  }
  // Light falls off sharply down the throat, including any displaced
  // sand still falling across the back wall.
  if(upheaval.z>.0 && course.w>.0 && eruption.y>.0){
    vec3 local=(point-maw.xyz)/maw.w;
    float deep=eruption.z>.5 ? -local.y : -dot(local.xz,course.xy);
    float lateral=eruption.z>.5 ? length(local.xz):abs(dot(local.xz,vec2(course.y,-course.x)));
    float trench=smoothstep(.02,.55,upheaval.z/maw.w);
    if(eruption.z<.5)trench*=1.-smoothstep(.91,1.45,deep);
    col*=1.-.995*trench*smoothstep(.12,1.2,deep)*(1.-smoothstep(.76,1.05,lateral))*smoothstep(.03,.61,course.w);
  }
  if(eruption.y>0. && course.w>0. && eruption.z<.5){
    float inside=-dot(point.xz-maw.xz,course.xy)/maw.w;
    col*=1.-.998*throatMask(point)*smoothstep(.1,1.08,inside);
  }
  gl_FragColor=vec4(finishAt(col,mix(dist,3400.,edge)),1.);
}
