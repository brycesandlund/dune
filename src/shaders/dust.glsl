varying vec2 local;
varying float strength;
varying float seed;
varying float squall;
varying float spice;
void main(){
  vec2 at=local*vec2(2.2,4.8)+vec2(seed*131.-clockTime*.49,seed*35.);
  float n=clouds(at+vec2(0.,noise(at*.5)*1.2));
  float a=sat(1.-dot(local,local));
  float amount=a*a*smoothstep(.31,.84,n)*strength*wind;
  vec3 col=mix(vec3(.83,.486,.227),vec3(1.,.84,.56),sat(dot(normalize(point-eye),sun)));
  if(strength<0.){
    float fleck=(.23+.21*sin(clockTime*2.6+seed*60.))*a*(-strength)*mix(wind,1.65,stormWind(windAxis(point.xz)));
    vec3 ordinary=desertGrade(mix(vec3(.28,.128,.064),vec3(1.,.87,.58),step(.3,seed)));
    float glint=pow(max(0.,sin(53.*seed+clockTime*(1.1+seed))),8.);
    vec3 copper=mix(vec3(.64,.395,.235),vec3(1.,.82,.54),.43*seed+glint*.53);
    float pigment=smoothstep(.06,.74,spice);
    vec3 mineral=mix(ordinary,copper,pigment);
    if(squall>0.){
      mineral=mix(vec3(.117,.058,.036),vec3(.95,.684,.414),step(.51,seed));
      fleck=.43*a*a*(-strength)*(.54+.46*seed)*(sandstorm.w>900.?1.:sandstorm.w/720.);
    }
    gl_FragColor=vec4(mineral,min(.75,fleck*(1.-.24*pigment)));
  }else if(spice>0.){
    // Low optical depth per layer keeps the terrain visible through
    // passing gusts. Fine suspended dust catches the low sun.
    float forward=pow(sat(dot(normalize(point-eye),sun)),5.);
    vec3 haze=mix(vec3(.84,.47,.32),vec3(1.,.78,.565),.16+.69*forward+.15*seed);
    float veil=a*a*strength*(.42+.75*n);
    gl_FragColor=vec4(haze,.119*veil*smoothstep(0.,1.4,wind)*(.86+.38*forward));
  }else gl_FragColor=vec4(desertGrade(col),.38*amount);
  gl_FragColor.rgb=surfaceLight(gl_FragColor.rgb);
  float z=windAxis(point.xz)-sandstorm.x;
  float depth=min(z,sandstorm.y-z);
  gl_FragColor.a*=1.-smoothstep(3.,15.,length(eye-point))*smoothstep(-110.,5.,depth);
}
