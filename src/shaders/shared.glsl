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
vec3 finish(vec3 col){
  vec2 uv=gl_FragCoord.xy/screenSize-.5;
  col *= 1.035-.42*dot(uv,uv);
  return mix(desertGrade(col),col,skyLight.x)+(randomPixel(gl_FragCoord.xy)-.5)*mix(.023,.009,skyLight.x);
}
