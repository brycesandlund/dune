varying vec2 local;
varying float strength;
varying float seed;
void main(){
  vec2 at=local*vec2(2.2,4.8)+vec2(seed*131.-clockTime*.49,seed*35.);
  float n=clouds(at+vec2(0.,noise(at*.5)*1.2));
  float a=sat(1.-dot(local,local));
  float amount=a*a*smoothstep(.31,.84,n)*strength*wind;
  vec3 col=mix(vec3(.83,.486,.227),vec3(1.,.84,.56),sat(dot(normalize(point-eye),sun)));
  if(strength<0.){
    float fleck=(.23+.21*sin(clockTime*2.6+seed*60.))*a*(-strength)*wind;
    gl_FragColor=vec4(desertGrade(mix(vec3(.28,.128,.064),vec3(1.,.87,.58),step(.3,seed))),fleck);
  }else gl_FragColor=vec4(desertGrade(col),.38*amount);
}
