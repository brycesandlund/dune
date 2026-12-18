varying vec3 slope;
varying vec3 upheaval;
varying float horizonMargin;
uniform sampler2D lightMap;
uniform vec3 stationPoint;
uniform vec3 beacon;
uniform vec4 contacts[12];
// A small diffuse occlusion stays under each person, even when the roof
// or a tall wall cuts off the direct shadows.
float underfoot(vec3 p){
  float coverage=0.;
  for(int i=0;i<12;i++){
    vec4 foot=contacts[i];
    if(foot.w<=0.)break;
    vec3 q=foot.xyz-p;
    q.y*=1.9;
    float r=dot(q,q);
    coverage=max(coverage,foot.w*(.17*(1.-smoothstep(.0,.83,r))+.39*(1.-smoothstep(.0,.1,r))));
  }
  return coverage;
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
// Adjacent horizontal slices use displaced cells of the grain texture.
// Continuous interpolation in height keeps the fall coherent on a slope.
vec3 fallingNoise(vec3 p){
  vec2 u=p.xz+vec2(27.,101.)*floor(p.y);
  return mix(eddies(u),eddies(u+vec2(27.,101.)),smoothstep(0.,1.,fract(p.y)));
}
void main(){
  // The distant grid continues the actual ridge instead of painting
  // a patch of sky over its near edge. Keep grounded worm crests intact.
  if(horizonMargin<0. && upheaval.x<.001)discard;
  vec3 rd=normalize(point-eye);
  float dist=length(point-eye);
  vec2 p=point.xz;
  vec3 n=normalize(slope);
  vec4 field=texture2D(lightMap,(p-center)/grid.x+.5);
  float shadow=visibility(p), rock=field.b;
  // Steep cliff edges can cross the interpolated sand/stone mask.
  rock=max(rock,(1.-smoothstep(.38,.64,n.y))*(1.-upheaval.x));
  if(shadow*skyLight.z>.001)shadow*=1.-castAt(point,n);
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
      // Streamers shear across the folds, then race down the flanks.
      float age=course.z*sqrt(24./radius);
      vec2 moving=vec2(abs(side)-.34*max(0.,-front),front)/radius;
      vec3 foldAir=eddies(moving*6.2-age*vec2(2.4,-1.78));
      vec2 path=moving*vec2(3.8,18.)+foldAir.rg*1.4+vec2(-1.87,.86)*age;
      vec3 rolling=eddies(path+vec2(.008*side,.067*point.y));
      float streak=skyNoise(path*vec2(2.4,5.1)+rolling.rb*1.8);
      float scud=.5*rolling.g+.29*foldAir.b+.21*streak-.5;
      sift*=.91+.65*churn+.18*(grit-.5)+.68*scud;
      sift+=vec3(.13,.095,.064)*spray;
    }
    sand=mix(sand,sift,upheaval.x*(eruption.z>.5?.48:.92));
  }
  // Cover the collapsing inner face with falling sand. Project the
  // stream along gravity so the bed texture never stretches down it.
  if(upheaval.z>.02){
    vec2 offset=point.xz-maw.xz;
    vec3 falling;
    if(eruption.z>.5){
      // The cone is nearly vertical inside a bite. Project the slumping
      // sand in three dimensions so a band on the flat bed cannot turn
      // into a long stripe. Accelerating clumps draw finer grit after them.
      float height=point.y-eruption.x;
      float t=clamp(eruption.w+.25,0.,1.6);
      float drop=height+maw.w*t*(.14+.87*t);
      vec3 path=vec3(offset.x,drop,offset.y);
      vec3 fold=fallingNoise(path*.31);
      vec3 chunk=fallingNoise(path*vec3(1.49,.82,1.49)+2.3*fold);
      vec3 grit=fallingNoise(path*vec3(6.2,4.3,6.2)+chunk*2.+fold);
      vec2 spray=path.xz*18.6+path.y*vec2(7.2,-5.13)+grit.rg*2.;
      float speckle=skyNoise(spray);
      float stream=dot(vec4(fold.x,chunk.z,grit.g,speckle)-.5,vec4(.24,.32,.28,.16));
      float pool=smoothstep(.03,.72,upheaval.z/maw.w);
      float light=shadow*sat(.31+.62*dot(n,sun));
      falling=(vec3(.422,.297,.207)+vec3(.62,.45,.26)*light)*(.93+stream*.98);
      falling*=1.-.7*pool;
    }else{
      float drop=point.y+course.z*6.;
      float curl=skyNoise(offset*.37+drop*vec2(.087,-.045));
      vec2 flow=offset*1.89+vec2(curl*.85)+drop*vec2(.16,.29);
      float streak=skyNoise(flow);
      float grains=skyNoise(flow*5.2+streak+vec2(drop));
      grains=mix(grains,skyNoise(vec2(dot(offset,vec2(.6,-.8)),drop)*6.7+curl),.48);
      float stream=.32*curl+.33*streak+.35*grains;
      falling=mix(vec3(.49,.32,.19),vec3(1.,.72,.45),stream)*(.63+.37*skyLight.z);
      falling*=exp(-upheaval.z*1.52/maw.w)*(.89+.14*stream+.24*grains);
    }
    sand=mix(sand,falling,smoothstep(.02,1.44,upheaval.z));
  }
  // Sandstone bands and exposed cliff faces.
  vec3 col=sand;
  vec3 dx=dFdx(point), dy=dFdy(point);
  if(rock>.18){
    float span=max(length(dx),length(dy));
    vec3 stone=paving(sandstone(n,span,dist,shadow),span,shadow);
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
      if(joints[i+4].w>0.){
        vec3 wrist=joints[i+4].xyz;
        vec3 palm=joints[i+5].xyz-wrist;
        float u=sat(dot(point-wrist,palm)/max(.0001,dot(palm,palm)));
        float shadeGap=distance(point,wrist+u*palm);
        col*=1.-.24*joints[i+4].w*(1.-smoothstep(.045,.099,shadeGap));
      }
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
  float optical=dist*(.00132+.00041*wind)*exp(-max(0.,point.y)*.00245);
  optical*=1.-.33*day;
  vec3 haze=air(rd);
  vec3 exposed=streetlight(surfaceLight(col),vec3(.591,.449,.32),n);
  if(hall.w!=0.){
    float span=max(length(dx),length(dy));
    vec3 floorCoat=vec3(.38,.276,.166)*(.84+.3*rockNoise(point.xz*.78,span));
    vec2 p=(point.xz-hall.xz)*sign(hall.w);
    vec2 slab=p/vec2(1.83,1.23);
    slab.x+=.5*mod(floor(slab.y),2.);
    vec2 channel=.5-abs(fract(slab)-.5);
    float damage=rockNoise(p*36.,span*36.);
    float indent=1.-smoothstep(.0,.012+.135*span,min(channel.x,channel.y)*(.66+.64*damage));
    float joint=1.-smoothstep(.27,.71,span);
    float stone=skyNoise(floor(slab));
    float swept=(1.-smoothstep(1.,6.,abs(p.x)))*smoothstep(-99.,-61.,p.y);
    float depth=.26*indent+.156*(stone-.5);
    floorCoat*=1.-joint*depth*(.25+.75*swept)+.229*(damage-.5);
    float tracks=1.-smoothstep(.03,.081+span,abs(abs(p.x)-4.37));
    floorCoat=mix(floorCoat,vec3(.24,.151,.107),tracks*joint*smoothstep(-56.,-21.,p.y));
    floorCoat+=sandstone(n,span,dist,.0)*.38;
    exposed=insideLight(exposed,floorCoat,n);
  }
  if(contacts[0].w>.0 && dist<58.) exposed*=1.-underfoot(point);
  col=mix(haze,exposed,exp(-optical*(1.-underCover*.954)));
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
#ifndef DETAIL
  if(horizonMargin<232.){
    vec3 farColour=ridgeColour(n,max(length(dx),length(dy)),dist,rd);
    col=mix(farColour,col,smoothstep(18.,232.,horizonMargin));
  }
#endif
  gl_FragColor=vec4(finishAt(sandFlow(col,rd,dist),dist),1.);
}
