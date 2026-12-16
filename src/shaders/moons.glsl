// Basalt plains are broken up by smaller impacts and fault lines. Their
// shapes suggest a fist on the large moon and a desert mouse on its companion.
float basin(vec2 p,vec2 centre,vec2 radii){
  return 1.-smoothstep(.66,1.19,length((p-centre)/radii));
}
float maria(vec2 p,bool smallMoon){
  if(smallMoon){
    float hind=basin(p,vec2(.13,-.191),vec2(.314,.32));
    float head=basin(p,vec2(-.247,.233),vec2(.25,.18));
    float ear=basin(p,vec2(-.12,.455),vec2(.129,.175));
    float tail=abs(length((p-vec2(.357,-.23))*vec2(1.14,1.))-.303);
    float arc=(1.-smoothstep(.015,.063,tail))*smoothstep(.15,.39,p.x);
    float body=basin(p,vec2(-.066,.016),vec2(.202,.272));
    float foot=basin(p,vec2(-.115,-.434),vec2(.235,.076));
    return max(max(hind,max(arc,foot)),max(max(head,ear),body));
  }
  p=mat2(.954,.3,-.3,.954)*p;
  float palm=basin(p,vec2(.036,.03),vec2(.397,.323));
  float wrist=basin(p,vec2(.007,-.447),vec2(.216,.444));
  float thumb=basin(p,vec2(-.344,-.037),vec2(.172,.223));
  float knuckles=max(basin(p,vec2(-.24,.314),vec2(.12,.216)),
                     basin(p,vec2(-.054,.343),vec2(.125,.257)));
  knuckles=max(knuckles,max(basin(p,vec2(.137,.328),vec2(.116,.219)),
                            basin(p,vec2(.305,.249),vec2(.118,.19))));
  float rift=basin(p,vec2(-.232,.057),vec2(.135,.068));
  return max(max(thumb,wrist),max(knuckles,palm))*(1.-.64*rift);
}

// One impact per irregular cell. The rim catches light from the same
// direction as the dunes, with a scooped floor and a fine ejecta apron.
float impacts(vec2 p,vec2 light,float lod){
  vec3 seed=textureLod(grain,(floor(p)+.5)/512.,0.).rgb;
  vec2 delta=fract(p)-.5-(seed.xy-.5)*.51;
  float r=length(delta)/(.027+.20*seed.z*seed.z);
  float slope=dot(delta,light)/max(.001,length(delta));
  float lip=1.-smoothstep(.0,.22+lod,abs(r-.96));
  float wall=smoothstep(.32,.83,r)*(1.-smoothstep(.84,1.+lod,r));
  float floorShade=1.-smoothstep(.55,.98+lod,r);
  return (.16+.16*slope)*lip-.38*wall*slope-.13*floorShade;
}

vec3 satellite(vec3 sky, vec3 rd, vec3 axis, float radius, bool smallMoon, float pixel, float haze){
  // Project each disc onto the moving celestial sphere.
  vec3 right=normalize(vec3(axis.z,0.,-axis.x));
  vec3 up=cross(axis,right);
  vec2 uv=vec2(dot(rd,right),dot(rd,up))/radius;
  float r2=dot(uv,uv);
  float aa=pixel/radius;
  if(r2>1.+aa || dot(rd,axis)<0.)return sky;
  float z=sqrt(max(0.,1.-r2));
  vec3 n=normalize(right*uv.x+up*uv.y-axis*z);
  vec2 light=vec2(dot(right,solar),dot(up,solar));
  // Compress features toward the limb and sample explicit mip levels.
  vec2 p=uv/(.67+.33*z);
  vec2 offset=smallMoon?vec2(126.,53.):vec2(18.,201.);
  vec2 warp=textureLod(grain,(p*5.+offset)/512.,0.).xy-.5;
  p+=.031*warp;
  vec4 hills=textureLod(grain,(p*15.+offset)/512.,0.)-.5;
  vec4 rock=textureLod(grain,(p*54.+offset)/512.,log2(max(1.,aa*54.)))-.5;
  vec4 fines=textureLod(grain,(p*191.+offset)/512.,log2(max(1.,aa*191.)))-.5;
  float plains=maria(p+warp*.132+hills.rg*.093+rock.rg*.061+fines.rg*.036,smallMoon);
  // Secondary plains and ejecta interrupt the silhouettes. A fresh
  // impact has thin, bright rays that fade before the opposite limb.
  float lowlands=smoothstep(.18,.44,warp.x+.47*hills.g+.32*rock.a);
  vec2 ray=p-(smallMoon?vec2(.364,.411):vec2(-.50,-.43));
  float span=length(ray);
  float ejecta=textureLod(grain,(ray/max(.01,span)*24.+offset)/512.,log2(max(1.,aa*24./max(.01,span)))).r;
  float streak=smoothstep(.68,.95,ejecta)*(1.-smoothstep(.03,.32,span));
  float craters=impacts(p*3.9+offset,light,aa*20.)+
                .71*impacts(p*10.3-offset,light,aa*46.)+
                .46*impacts(p*25.6+offset,light,aa*89.);
  float albedo=.96-.39*plains-.17*lowlands+.175*warp.y+.208*hills.b+.235*rock.b+.255*fines.b+craters;
  albedo+=.23*streak+.54*(1.-smoothstep(.015,.04,span));
  float cosine=dot(n,solar)+.061*rock.a+.044*fines.a;
  float phase=pow(sat(cosine),.62);
  vec3 stone=smallMoon?vec3(.727,.888,1.23):vec3(1.,.979,.947);
  // The sky already masks stars behind the disc. Retain its atmospheric
  // colour on the night side, with albedo and craters only in direct light.
  vec3 surface=stone*mix(1.2,1.02,skyLight.x)*(1.+(albedo-.86)*(.64+.31*phase));
  float disc=1.-smoothstep(1.-aa,1.+aa,r2);
  return mix(sky,surface,phase*disc*(1.-haze)*.94);
}
