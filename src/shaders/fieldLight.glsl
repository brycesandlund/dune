uniform vec4 beltLight;
uniform vec4 airLight;

// Spill from the belt can catch a weapon even with the incoming shot
// outside the view. Glossy surfaces pick up the arc at grazing angles.
vec3 fieldLight(vec3 n,vec3 rd) {
  vec3 reflected=vec3(0.);
  vec3 blue=vec3(.12,.58,1.);
  if(beltLight.w>0.){
    float d=length(point-eye);
    float fall=1.-smoothstep(1.2,2.1,d);
    float glint=pow(sat(1.-abs(dot(n,rd))),3.);
    float key=sat(dot(n,beltLight.xyz));
    reflected=blue*(.12+.42*key+.72*glint)*beltLight.w*fall;
  }
  if(airLight.w!=0.){
    vec3 delta=airLight.xyz-point;
    float d2=dot(delta,delta);
    vec3 dir=delta*inversesqrt(max(d2,.001));
    float light=sat(dot(n,dir));
    float glint=pow(sat(dot(reflect(rd,n),dir)),16.);
    vec3 tint=airLight.w>0.?blue:vec3(1.,.27,.062);
    reflected+=tint*(.11+.48*light+.72*glint)*abs(airLight.w)/(1.+.22*d2);
  }
  return reflected;
}
