void main(){
  vec3 rd=normalize(point-eye);
  float d=distance(rd,sun);
  float y=max(0.,rd.y), day=smoothstep(.06,.58,sun.y);
  float e=exp(-y*(4.2-1.3*day));
  vec3 top=mix(vec3(.10,.257,.335),vec3(.082,.286,.476),day);
  vec3 col=mix(top,air(rd),e);
  col+=vec3(.17,.116,.095)*exp(-abs(y-.15)*5.)*(1.-day);
  float pixel=max(length(dFdx(rd)),length(dFdy(rd)));
  col=satellite(col,rd,normalize(vec3(.408,.325,1.)),.099,false,pixel,e);
  col=satellite(col,rd,normalize(vec3(.154,.4,1.)),.052,true,pixel,e);
  // Streaks of high-altitude dust.
  vec2 uv=rd.xz/(y+.07);
  vec2 p=uv*vec2(1.2,4.2)+clockTime*vec2(-.009,.003);
  float mist=clouds(p+noise(p*.53)*1.7);
  float veil=smoothstep(.42,.79,mist)*smoothstep(.02,.24,y);
  col+=vec3(.178,.149,.11)*veil;
  col+=vec3(1.,.82,.55)*(.24*exp(-d*9.) + .13*exp(-d*26.));
  col=mix(col,vec3(2.,1.9,1.6),1.-smoothstep(.031,.033,d));
  gl_FragColor=vec4(finish(col,rd),1.);
}
