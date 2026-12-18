precision highp float;
uniform vec3 eye;
// sun is the dominant light for surface shading, solar the actual star.
uniform vec3 sun;
uniform vec3 solar;
uniform vec3 skyLight; // night adaptation, moonlight, directional visibility
uniform float clockTime;
uniform float wind;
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
vec3 surfaceLight(vec3 col){
  float lum=dot(col,vec3(.3,.56,.14));
  vec3 dusk=mix(vec3(.55,.50,.66),vec3(1.),smoothstep(-.12,.06,solar.y));
  vec3 silver=vec3(.73,.811,.957)*(.052+lum*(.26+.31*min(1.,skyLight.y)));
  return mix(col*dusk,silver,skyLight.x);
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
// World-space depth along a travelling bank of airborne sand. Keep the
// entry point fixed in the world so near objects can cut through the veil.
uniform vec4 sandstorm; // front z, width, seconds, strength
float billow(vec2 p){
  vec2 cell=floor(p), f=fract(p);
  return skyNoise(cell+f*f*(3.-2.*f));
}
vec3 stormLight(vec3 col, vec3 rd, float farT){
  float depth=eye.z-sandstorm.x;
  float width=sandstorm.y;
  float clock=sandstorm.z;
  float slope=abs(rd.z)<.0001?.0001:rd.z;
  vec2 limits=(vec2(-105.,width+110.)-depth)/slope;
  float start=max(0.,min(limits.x,limits.y));
  float end=min(farT,max(limits.x,limits.y));
  if(start>=end)return col;

  // March from the near boundary with short steps by the viewer. The
  // folded leading edge rolls up, then sheds smaller curls into the wake.
  float through=1.;
  vec3 light=vec3(0.);
  float toward=sat(dot(rd,sun));
  float glow=pow(toward,6.)*skyLight.z;
  vec3 haze=air(rd);
  float t=start;
  float stride=1.6+min(24.,start*.05);
  for(int i=0;i<16;i++){
    float stepLen=min(stride,end-t);
    float d=t+stepLen*.5;
    vec3 p=eye+rd*d;
    if(rd.y>0. && p.y>440.)break;
    float deep=depth+rd.z*d;
    vec2 field=vec2(p.x-.19*deep,p.y-.12*deep);
    vec2 uv=field*vec2(.008,.009)-clock*vec2(.012,.028);
    float mass=billow(uv);
    uv+=vec2(.56,-.47)*(mass-.5);
    float roll=billow(uv*2.32+clock*vec2(.035,-.052));
    float curl=billow(uv*5.78+roll*.86-clock*vec2(.063,.039));
    float fleck=skyNoise(uv*16.7+curl*1.6-clock*.12);
    float billows=.49*mass+.28*roll+.15*curl+.08*fleck;
    float height=p.y-226.-(billows-.5)*257.-102.*(billow(vec2(p.x*.005,clock*.035))-.5);
    float lead=deep-.0022*max(0.,p.y-30.)*max(0.,p.y-30.)+158.*(billows-.5);
    float tail=width-deep+112.*(roll-.5);
    float layer=smoothstep(-37.,65.,lead)*smoothstep(-65.,260.,tail)*(1.-smoothstep(-122.,42.,height));
    // Fine dust shreds across the sightline faster than the rolling wall.
    float close=1.-smoothstep(12.,55.,d);
    vec2 stream=p.xy+vec2(.38,-.16)*deep;
    float wisp=skyNoise(stream*vec2(.21,.95)+vec2(.45,-.21)*clock+roll);
    float grit=skyNoise(stream*vec2(.75,4.1)-clock*vec2(-1.,2.)+wisp);
    float sigma=layer*layer*(.16+.22*billows)*(.66+.68*wisp);
    float scatter=1.-exp(-sigma*stepLen);
    float rim=smoothstep(-152.,10.,height);
    float lightSide=smoothstep(-38.,18.,lead-37.*(curl-.5));
    float bright=.115+.41*billows+.2*roll+.102*curl+.26*rim+.05*fleck;
    bright+=.15*(.5-lightSide)+close*(.125*(wisp-.5)+.05*(grit-.5));
    bright+=.21*glow+.055*sat(rd.y+.35);
    bright*=.8+.2*skyLight.z;
    vec3 dust=vec3(1.,.666,.379)*bright;
    dust=mix(dust,haze,.13+.12*rim+.12*glow);
    dust=mix(dust,haze*(.45+.76*bright),skyLight.x);
    dust=mix(dust,haze,1.-exp(-.00045*d)*(1.-smoothstep(1500.,3100.,d)));
    light+=dust*through*scatter;
    through*=1.-scatter;
    t+=stepLen;
    if(through<.005 || t>=end)break;
    stride=min(stride*1.63,44.+d*.028);
  }
  return light+col*through;
}

vec3 finishAt(vec3 col,float d){
  if(sandstorm.w>0.)col=mix(col,stormLight(col,normalize(point-eye),d),sandstorm.w);
  vec2 uv=gl_FragCoord.xy/screenSize-.5;
  col *= 1.035-.42*dot(uv,uv);
  return mix(desertGrade(col),col,skyLight.x)+(randomPixel(gl_FragCoord.xy)-.5)*mix(.023,.009,skyLight.x);
}
vec3 finish(vec3 col){return finishAt(col,length(point-eye));}
