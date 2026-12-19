precision highp float;
uniform vec3 eye;
// sun is the dominant light for surface shading, solar the actual star.
uniform vec3 sun;
uniform vec3 solar;
uniform vec4 firelight; // position and reach of the brightest flash
uniform vec4 scorch; // ground zero, burned radius and age
uniform vec3 skyLight; // night adaptation, moonlight, directional visibility
uniform float clockTime;
uniform float wind;
uniform vec4 sandstorm; // front z, width, simulation seconds, height
uniform vec2 screenSize;
uniform sampler2D grain;
varying vec3 point;

float sat(float f){return clamp(f,0.,1.);}
float noise(vec2 p){return texture2D(grain,(p+.5)/512.).r;}
float clouds(vec2 p) {
  return noise(p)*.48 + noise(p*2.13)*.27 + noise(p*4.47)*.16 + noise(p*9.28)*.09;
}
float randomPixel(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 air(vec3 rd){
  float towards = sat(dot(rd,solar));
  float day = smoothstep(.06,.58,solar.y);
  vec3 haze = mix(vec3(.895,.572,.366), vec3(1.,.835,.62), day);
  haze+=vec3(.105,.17,.17)*pow(towards,5.);
  vec3 twilight=mix(vec3(.305,.244,.352),vec3(.985,.435,.214),pow(towards,3.));
  haze=mix(twilight,haze,smoothstep(-.105,.096,solar.y));
  return mix(haze,vec3(.076,.093,.139)+skyLight.y*vec3(.052,.057,.06),skyLight.x);
}
// Match the distant terrain to the sky in its actual view direction.
// Celestial bodies stay in the sky pass, behind the terrain depth test.
float horizonWeight(float y,float day){
  return exp(-y*(4.2-1.3*day));
}
vec3 skyGradient(vec3 haze,float y,float day,float e,float d){
  float dark=skyLight.x;
  float dusk=1.-smoothstep(-.23,.09,solar.y);
  vec3 top=mix(vec3(.10,.257,.335),vec3(.082,.286,.476),day);
  top=mix(top,vec3(.053,.053,.123),dusk);
  top=mix(top,vec3(.006,.011,.026),dark);
  vec3 col=mix(top,haze,e);
  col+=vec3(.17,.116,.095)*exp(-abs(y-.15)*5.)*(1.-day)*(1.-dusk);
  col+=vec3(.37,.08,.019)*exp(-y*9.-d*1.6)*(1.-smoothstep(.0,.16,abs(solar.y+.04)));
  return col;
}
// Explicit LOD keeps the same wisps on both passes even when only some
// terrain fragments have reached the far band.
float skyNoise(vec2 p){
  return textureLod(grain,(p+.5)/512.,0.).r;
}
vec3 skyVeil(vec3 rd,float y,float d){
  vec2 uv=rd.xz/(y+.07);
  vec2 p=uv*vec2(1.2,4.2)+clockTime*vec2(-.009,.003);
  p+=skyNoise(p*.53)*1.7;
  float mist=.48*skyNoise(p)+.27*skyNoise(p*2.13)+.16*skyNoise(p*4.47)+.09*skyNoise(p*9.28);
  float veil=smoothstep(.42,.79,mist)*smoothstep(.02,.24,y);
  // Only the atmospheric halo belongs here. The disc itself is occluded.
  float visible=smoothstep(-.033,.033,solar.y);
  vec3 glow=vec3(1.,.82,.55)*(.24*exp(-d*9.)+.13*exp(-d*26.));
  glow+=vec3(1.,.64,.32)*(.027/(d+.095)+.068*exp(-d*5.));
  return vec3(.178,.149,.11)*veil*(1.-skyLight.x*.964)+glow*visible;
}
// Broad skylight keeps the terrain legible between moonset and moonrise.
// Bias it toward the brighter horizon at twilight without casting shadows
// from the sun below the horizon. It fades as a moon takes over.
float nightSkyFill(vec3 n){
  float dark=skyLight.x*(1.-smoothstep(.0,.48,skyLight.z));
  return dark*sat(.45+.46*n.y+.51*dot(n.xz,solar.xz));
}
// The front is opaque well before it reaches a sunlit slope. Project the
// path to the light up to the rolling roof. The shadow retreats up cliffs
// as the storm passes and falls on the other side at sunrise.
float stormBeam(vec3 p){
  float depth=p.z-sandstorm.x;
  float travel=sun.z*clamp((sandstorm.w-p.y)/max(.16,sun.y),0.,2400.);
  float shade=min(depth+max(0.,travel),sandstorm.y-depth-min(0.,travel));
  float feather=116.+abs(travel)*.19;
  float intercepted=smoothstep(-feather,feather,shade)
                   *(1.-smoothstep(sandstorm.w-146.,sandstorm.w+92.,p.y));
  return 1.-.91*intercepted;
}
float stormCover(float z){
  float depth=z-sandstorm.x;
  return smoothstep(-2150.,-92.,depth)*(1.-smoothstep(sandstorm.y-120.,sandstorm.y+460.,depth));
}
// Air between the observer and the mountain shares the same shade. Using
// the clear midday horizon here left luminous cut-outs against the front.
vec3 aerialLight(vec3 rd){
  float shade=(.35*stormCover(eye.z)+.65*stormCover(point.z))*(1.-skyLight.x);
  vec3 sky=air(rd)*mix(vec3(1.),vec3(.391,.403,.448),shade);
  // Airborne dust catches the large flash, including in moonlight.
  if(firelight.w>90.){
    vec3 offset=firelight.xyz-eye;
    float path=clamp(dot(rd,offset),.0,distance(eye,point));
    float glow=1.-smoothstep(.0,firelight.w*.89,length(offset-rd*path));
    sky+=vec3(.369,.171,.051)*glow*glow;
  }
  return sky;
}
// One optical depth for the near terrain, the horizon and the stone
// skin over a tunnel. Each must fade into the same air.
float terrainDepth(float d){
  return d*(.00132+.00041*wind)*exp(-max(0.,point.y)*.00245)
         *(1.-.33*smoothstep(.06,.58,solar.y));
}
vec3 glassField(vec3 col){
  if(scorch.z<=0.)return col;
  vec2 d=point.xz-scorch.xy;
  float radius=length(d)/scorch.z;
  if(radius>1.41)return col;
  float r=radius+(.54*skyNoise(d*.024)+.29*skyNoise(d*.107)+.17*skyNoise(d*.49)-.5)*.36;
  float reach=1.-exp(-6.05*scorch.w);
  float dark=1.-smoothstep(reach*.41,reach*1.26+.026,r);
  vec2 u=d/max(2.,length(d));
  float streak=skyNoise(u*80.+r*3.84);
  float sand=.51*skyNoise(d*.18)+.29*skyNoise(d*.81)+.2*skyNoise(d*3.1);
  float radial=.16*streak+.43*sand+.21*skyNoise(d*.053+streak)+.19*smoothstep(.12,.67,r);
  vec3 ash=vec3(.38,.327,.306)*(.36+.49*col)*radial+vec3(.049,.052,.049);
  return mix(col,ash,dark);
}
vec3 surfaceLight(vec3 col){
  float shade=stormCover(point.z);
  col*=mix(vec3(1.),vec3(.55,.58,.656),shade*(1.-skyLight.x));
  float lum=dot(col,vec3(.3,.56,.14));
  vec3 dusk=mix(vec3(.55,.50,.66),vec3(1.),smoothstep(-.12,.06,solar.y));
  vec3 silver=vec3(.73,.811,.957)*(.052+lum*(.26+.31*min(1.,skyLight.y)));
  col=mix(col*dusk,silver,skyLight.x);
  if(firelight.w>.0){
    float flash=1.-smoothstep(.0,firelight.w,length(point-firelight.xyz));
    col+=vec3(1.,.489,.136)*(col+.38)*flash*flash*(1.07+skyLight.x);
  }
  if(scorch.z>0. && scorch.w<1.){
    float age=scorch.w*17.8;
    float r=length(point.xz-scorch.xy)/scorch.z;
    float front=r-1.71*(1.-exp(-age*.48));
    float impact=exp(-front*front*461.)*smoothstep(.0,.36,age)*exp(-age*.68);
    col+=vec3(.98,.67,.38)*impact;
    vec2 delta=point.xz-scorch.xy+sun.xz*(scorch.w*710.);
    float penumbra=1.-smoothstep(101.,493.,length(delta));
    col*=1.-penumbra*smoothstep(.08,.61,scorch.w)*.58;
  }
  return col;
}
// Bleached sandstone in direct light, slate in open shade. Grade the
// combined light so that the sky, atmosphere and surfaces stay in balance.
vec3 desertGrade(vec3 col){
  float y=dot(col,vec3(.275,.625,.1));
  float light=smoothstep(.18,.86,y);
  vec3 tint=mix(vec3(-.012,.001,.017),vec3(.018,.012,-.005),light);
  vec3 mineral=mix(vec3(y),col,.379+.105*light);
  // Roll the brightest sunlit dunes off before they lose their ripples.
  vec3 tone=mineral*1.035+tint*sat(y*6.)+vec3(.003,.005,.006);
  vec3 high=max(tone-.82,vec3(0.));
  return tone-high*high/(.24+high);
}
// A turbulent front spans X. Flow, density and illumination use world
// metres relative to the advancing edge. Only optical path depends on eye.
float stormWind(float z){
  float depth=z-sandstorm.x;
  return smoothstep(-260.,0.,min(depth,sandstorm.y-depth));
}
vec3 eddies(vec2 q){
  vec2 f=fract(q);
  vec2 uv=floor(q)+f*f*(3.-2.*f);
  return textureLod(grain,(uv+.5)/512.,0.).rgb;
}
// A broad, high deck of suspended fines shades the lit side of the
// advancing wall. Altitude of this layer stays fixed as the camera flies.
vec3 dustCanopy(vec3 col,vec3 rd,float farT){
  if(rd.y<=.04)return col;
  float t=(1100.-eye.y)/rd.y;
  if(t<0.||t>farT)return col;
  vec2 p=eye.xz+t*rd.xz;
  p.y-=sandstorm.x;
  float cover=smoothstep(-1050.,360.,p.y)*(1.-smoothstep(sandstorm.y,sandstorm.y+780.,p.y));
  if(cover<=0.)return col;
  vec2 uv=p*vec2(.0017,.0021)-sandstorm.z*vec2(.005,.019);
  vec3 a=eddies(uv);
  vec2 shift=uv+.72*a.gb;
  float rain=.54*a.r+.27*skyNoise(shift*3.4)+.13*skyNoise(shift*9.2)+.06*skyNoise(shift*22.6);
  float grey=.22+.38*rain;
  vec3 ceiling=mix(vec3(.98,.98,1.04)*grey,vec3(.03,.042,.065)*(.54+rain),skyLight.x);
  return mix(col,ceiling,cover*.95*(1.-smoothstep(2830.,3400.,t)));
}
vec3 stormLight(vec3 col, vec3 rd, float farT, float nearT){
  col=dustCanopy(col,rd,farT);
  float depth=eye.z-sandstorm.x;
  float width=sandstorm.y;
  float clock=sandstorm.z;
  float slope=abs(rd.z)<.00001?.00001:rd.z;
  vec2 limits=(vec2(-230.,width+138.)-depth)/slope;
  float start=max(nearT,min(limits.x,limits.y));
  float end=min(farT,max(limits.x,limits.y));
  if(start>=end)return col;
  float through=1.;
  vec3 light=vec3(0.);
  float glow=pow(sat(dot(rd,sun)),6.)*skyLight.z;
  vec3 haze=air(rd);
  float t=start;
  // Spend the shortest steps where the extinction distance is only
  // a few metres. The mist at either edge is orders of magnitude thinner.
  float edge=min(depth,width-depth);
  float thin=1.-smoothstep(-152.,2.,edge);
  float stride=min(1.31+start*.28+thin*17.,26.);
  float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<24;i++){
    float stepLen=min(stride,end-t);
    float d=t+stepLen*(.5+mix(.13,.56,smoothstep(1.,19.,stepLen))*(jitter-.5));
    vec3 p=eye+rd*d;
    if(rd.y>0. && p.y>sandstorm.w+232.)break;
    float deep=depth+rd.z*d;
    // Flow and breakup remain visible in the opaque interior, where
    // neither the leading edge nor the cloud roof can affect the ray.
    float inside=smoothstep(220.,310.,deep)*smoothstep(445.,525.,width-deep)
                *(1.-smoothstep(.47,.55,p.y/sandstorm.w));
    float layer=1., core=1., fold=0., brightness=.27, tint=.5;
    if(inside<1.){
      // Slow rolling lip over the denser, faster outflow. Keep a single
      // connected crest, independent of the eddies colouring its face.
      float h=max(0.,p.y)/sandstorm.w;
      vec2 belt=vec2(p.x-.21*deep,deep+clock*2.);
      vec3 cell=eddies(belt*vec2(.00195,.0013)-vec2(.005*clock,0.));
      vec2 uv=vec2(p.x-.31*deep,p.y-.11*deep)*vec2(.0048,.00325)-clock*vec2(.011,.024);
      vec3 roll=eddies(uv+cell.rg*.64);
      vec2 curl=uv+1.16*(roll.gb-.5);
      vec3 wave=eddies(curl*vec2(2.8,2.)-vec2(.045,.04)*clock+deep*.0016);
      vec2 strand=curl*vec2(8.7,6.3)+wave.rg*.97-clock*vec2(.17,.086);
      vec3 filament=eddies(strand);
      fold=.51*(roll.r-.5)+.32*(wave.b-.5)+.17*(filament.x-.5);
      float roof=sandstorm.w+161.*(cell.g-.5)+99.*(roll.g-.5)+84.*fold+18.*(wave.g-.5);
      float top=p.y-roof;
      // The nose curls out over the flanks. Finer sand fans out near the bed.
      float rim=smoothstep(.71,1.09,h);
      float base=1.-smoothstep(.035,.26,h);
      float lead=deep-49.*h-98.*rim+28.*base+73.*(cell.r-.5)+116.*fold;
      vec2 curtain=vec2(p.x-.25*deep+.08*p.y, p.y-clock*7.);
      vec2 front=curtain*vec2(.012,.007)+wave.gb*.69-clock*vec2(.037,.012);
      float scud=skyNoise(front);
      // Nested folds are lifted off the rolling shelf, thinning to dust.
      vec3 fray=eddies(front*3.4+filament.yz*.61-.013*deep-clock*vec2(.16,.091));
      float breakup=skyNoise(strand*4.7+fray.yz+clock*vec2(.247,-.67));
      float tufts=.67*(fray.b-.5)+.33*(breakup-.5);
      // The outflow undercuts the wall. Protruding lobes roll over the
      // ground well before the faster grains reach the observer.
      float toe=smoothstep(-129.,54.,deep+89.*(wave.g-.5)+77.*fold+34.*tufts);
      toe*=1.-smoothstep(.035,.282+.143*(scud-.5)+.074*tufts,h);
      float overrun=smoothstep(-222.,-28.,deep+45.*(scud-.5)+45.*fold);
      overrun*=1.-smoothstep(.013,.134+.1*(wave.g-.5),h);
      overrun*=smoothstep(-230.,-177.,deep)*(1.-smoothstep(-35.,69.,deep));
      float tail=width-deep+98.*(wave.r-.5);
      layer=smoothstep(-46.,72.,lead+32.*tufts)*smoothstep(-85.,315.,tail)*(1.-smoothstep(-112.,51.,top));
      layer=max(layer,(toe*.31+overrun*.138)*smoothstep(0.,305.,tail));
      core=smoothstep(-2.,100.,lead)*smoothstep(12.,420.,tail);
      // Most light reaches the curled upper shelf. The opaque base and
      // downwind side sit in the shadow of the entire column.
      float high=smoothstep(.08,1.,h);
      float occlusion=smoothstep(-38.,90.,lead);
      float side=mix(cell.b,1.-cell.b,sun.x*.5+.5);
      brightness=.25+.21*high+.031*rim-.035*base+.105*(side-.5);
      brightness+= .245*fold+.085*(roll.g-.5)+.059*(wave.g-.5)-.09*occlusion+.034*glow;
      brightness+=(.172-.112*high)*(scud-.5)+.072*toe+.065*overrun;
      brightness+=.059*tufts+.047*(filament.g-.5)+.025*(fray.r-.5);
      tint=mix(roll.g,.5,inside);
      fold*=1.-inside;
      brightness=mix(brightness,.27,inside);
    }
    if(layer>0.){
      // Dense gusts cross the main body at an angle to the outflow.
      // Resolve the fine streamers only over their visible range.
      vec2 flow=vec2(p.x+.26*deep-7.2*clock,p.y+.047*deep);
      vec3 gust=eddies(flow*vec2(.053,.141)+vec2(.031*deep,-.15*clock));
      float stream=0.;
      if(d<96.){
        vec2 sheet=flow*vec2(.33,2.15)+1.46*gust.rg+vec2(.19*deep,-clock*.41);
        float streak=skyNoise(sheet);
        float grit=skyNoise(sheet*vec2(3.75,5.3)+.17*deep+.59*streak);
        stream=(1.-smoothstep(9.,96.,d))*(streak-.5+.63*(grit-.5));
      }
      float pulse=gust.b-.5;
      float sigma=layer*layer*(.255+.095*fold)*max(.15,1.+1.36*pulse+.66*stream);
      float scatter=1.-exp(-sigma*stepLen*(1.-smoothstep(2610.,3380.,d)));
      vec3 dust=vec3(1.34,.833,.612)*max(.06,brightness);
      dust=mix(dust,vec3(.56,.247,.094)*(.84+.29*tint),core);
      dust*=max(.21,1.+(.115+.59*core)*pulse+(.65+.26*core)*stream);
      dust=mix(dust,haze*(.30+.92*brightness+.165*stream+.093*pulse),skyLight.x);
      float aerial=exp(-.00018*d)*(1.-smoothstep(2080.,3340.,d));
      light+=mix(haze,dust,aerial)*through*scatter;
      through*=1.-scatter;
    }
    t+=stepLen;
    if(through<.009 || t>=end)break;
    float stepDepth=24.+16.*smoothstep(width-600.,width,deep);
    stride=min(stride*2.18,stepDepth/max(.6,abs(slope))+.009*d);
  }
  return light+col*through;
}
// @wash
vec3 finishAt(vec3 col,float d){
#ifdef DOWNWASH
  col=tailings(col,normalize(point-eye),d);
#endif
  float depth=eye.z-sandstorm.x;
  float clear=0.;
  float night=skyLight.x;
#ifdef DOWNWASH
  if(underCover>.0){
    // Outside dust starts at the doorway even when looking out from
    // shelter. Opposite views see the same advancing front.
    float across=(eye.z-hall.z)*sign(hall.w)+131.;
    float outwards=(eye.z-point.z)*sign(hall.w)/max(.001,d);
    clear=underCover*clamp(across/max(.0001,outwards),0.,d);
    night=mix(night,.378,underCover);
    col+=lanternMist(d);
  }
#endif
  if(d>clear && depth+d> -230. && depth-d<sandstorm.y+140.)col=stormLight(col,normalize(point-eye),d,clear);
  vec2 uv=gl_FragCoord.xy/screenSize-.5;
  col *= 1.035-.42*dot(uv,uv);
  return mix(desertGrade(col),col,night)+(randomPixel(gl_FragCoord.xy)-.5)*mix(.023,.009,night);
}
vec3 finish(vec3 col){return finishAt(col,length(point-eye));}
