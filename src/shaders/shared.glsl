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
vec3 finish(vec3 col,vec3 rd){
  float d=distance(rd,solar);
  vec2 uv=gl_FragCoord.xy/screenSize-.5;
  // Forward scattered light, film grain and gentle optical falloff.
  col += (1.-skyLight.x)*vec3(1.,.64,.32)*(.027/(d+.095) + .068*exp(-d*5.));
  col *= 1.035-.42*dot(uv,uv);
  return mix(desertGrade(col),col,skyLight.x)+(randomPixel(gl_FragCoord.xy)-.5)*mix(.023,.009,skyLight.x);
}
