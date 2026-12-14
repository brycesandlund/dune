void main(){
  vec3 rd=normalize(point-eye);
  float d=distance(rd,sun);
  float y=max(0.,rd.y), day=smoothstep(.06,.58,sun.y);
  float e=exp(-y*(4.2-1.3*day));
  vec3 top=mix(vec3(.10,.257,.335),vec3(.082,.286,.476),day);
  vec3 col=mix(top,air(rd),e);
  col+=vec3(.17,.116,.095)*exp(-abs(y-.15)*5.)*(1.-day);
  // A nearby moon. Attenuate the disc through dust at the horizon.
  vec3 axis=normalize(vec3(.365,.341,1.));
  vec3 q=cross(axis,rd)/.079;
  float r=dot(q,q);
  vec3 normalMoon=cross(q,axis)-axis*sqrt(max(0.,1.-r));
  float stone=clouds(normalMoon.xy*vec2(5.,12.)+normalMoon.z*3.);
  float phase=pow(sat(dot(sun,normalMoon)),.7);
  vec3 moon=mix(col*.91,vec3(1.,.92,.78),phase*(.63+stone*.6));
  col=mix(col,moon,(1.-smoothstep(.977,1.013,r))*step(0.,dot(axis,rd))*(1.-e)*.84);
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
