precision highp float;
uniform vec3 eye;
uniform vec3 sun;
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
  float towards = sat(dot(rd,sun));
  float day = smoothstep(.06,.58,sun.y);
  vec3 haze = mix(vec3(.895,.572,.366), vec3(1.,.835,.62), day);
  return haze + vec3(.105,.17,.17)*pow(towards,5.);
}
vec3 finish(vec3 col,vec3 rd){
  float d=distance(rd,sun);
  vec2 uv=gl_FragCoord.xy/screenSize-.5;
  // Forward scattered light, film grain and gentle optical falloff.
  col += vec3(1.,.64,.32)*(.027/(d+.095) + .068*exp(-d*5.));
  col *= 1.035-.42*dot(uv,uv);
  return col+(randomPixel(gl_FragCoord.xy)-.5)*.023;
}
