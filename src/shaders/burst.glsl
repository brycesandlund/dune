precision highp float;
varying vec3 cube;
varying vec3 n;
uniform vec3 source;
uniform float phase;
uniform float hue;
uniform sampler2D grain;
float grit(vec3 p) {
  // Interpolate neighbouring slices of a packed 3D field. A single
  // diagonal projection makes vertical streaks in long sightlines.
  float z=floor(p.z);
  vec2 jump=vec2(47.,113.);
  vec2 uv=(p.xy+z*jump+.5)/512.;
  float a=textureLod(grain,uv,0.).r;
  float b=textureLod(grain,uv+jump/512.,0.).r;
  return mix(a,b,smoothstep(.0,1.,fract(p.z)));
}
void main(){
  vec3 rd=normalize(cube-source);
  if(dot(cube,n)*dot(rd,n)>0.) discard;
  float mid=-dot(rd,source);
  vec3 foot=source+mid*rd;
  float r=length(foot);
  if(r>.98||mid<0.)discard;
  if(hue>2.5){
    float t=phase;
    float radius=.82*pow(t,.34);
    float rise=1.-pow(1.-t,2.2);
    float tr=1.;
    vec3 color=vec3(0.);
    float seed=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    for(int i=0;i<28;i++){
      vec3 p=foot+(float(i)+seed-14.)*.075*rd;
      float y=p.y+.47;
      if(y<-.065) continue;
      float d=length(p.xz);
      vec3 q=p*vec3(7.3,7.1,7.3);
      float lift=sin(12.*y-t*6.+2.31*grit(q));
      q.xz-=p.xz*(t*3.9+lift*1.71);
      q.y+=1.3*sin(12.*d-t*3.8);
      q.y-=t*7.;
      float n=grit(q)*.47+grit(q*2.75+2.2*grit(q*1.42))*.28+grit(q*8.9)*.16+grit(q*19.)*.09-.5;
      float crown=length(vec2(d-.32*radius,(y-rise*.83)*1.23))-.39*radius;
      float pillar=d-radius*(.24-.08*sin(y*6.))+max(.0,y-rise*.8);
      float shock=length(vec2(max(.0,d-.76*radius),y*2.27))-.271*radius;
      float wedge=min(min(crown,pillar),shock)-n*(.19+.32*radius);
      float a=1.-smoothstep(-.065,.081,wedge);
      if(a<.006)continue;
      float light=.11+smoothstep(.0,.36,y)*.17+.19*smoothstep(rise*.79,rise*1.25,y);
      float brightness=clamp(light+n*1.87+p.z*.49+p.x*.13+.21*grit(q*7.8),0.,1.);
      vec3 fume=mix(vec3(.077,.052,.042),vec3(.76,.634,.534),brightness);
      float hot=(1.-smoothstep(.083,.516,t))*(.58+.41*cos(d*10.+n*13.))*(1.-smoothstep(.02,.47,d));
      vec3 heat=vec3(1.97,.596,.124)*hot+vec3(1.5,1.1,.698)*hot*hot;
      color+=a*tr*(fume+heat);
      tr*=1.-a;
      if(tr<.005)break;
    }
    gl_FragColor=vec4(color/max(.0001,1.-tr),1.-tr);
    return;
  }
  float size=.21+.74*sqrt(phase);
  float alpha=(1.-smoothstep(.33,.97,phase));
  if(hue>.5&&hue<1.5){
    float pulse=exp(-16.*abs(r-size))*(.51+.49*sin(151.*foot.y+phase*2.));
    gl_FragColor=vec4(.19,.76,1.,pulse*alpha);
    return;
  }
  vec3 color=vec3(0.);
  float tr=1.;
  float hot=hue>1.5?.045:1.;
  for(int i=0;i<13;i++){
    vec3 p=foot+(float(i)-6.)*.133*rd;
    vec3 q=p;
    q.y-=phase*1.41;
    float c=grit(q*4.9);
    c=c*.5+grit(q*11.+c*4.)*.31+grit(q*27.+c*3.)*.19;
    float mass=length(p)+.72*(c-.5);
    float a=(1.-smoothstep(size*.31,size,mass))*(1.-smoothstep(.8,.99,length(p)));
    float fire=(1.-smoothstep(.21,.75,phase))*(1.-smoothstep(.04,.7,mass))*hot;
    vec3 soot=mix(vec3(.083,.066,.057),vec3(.56,.425,.298),c+q.y*.26);
    vec3 heat=vec3(2.7,.58,.071)*fire+vec3(1.05,.87,.49)*pow(fire,4.);
    color+=a*tr*(soot+heat);
    tr*=1.-a;
  }
  gl_FragColor=vec4(color/max(.0001,1.-tr),alpha*(1.-tr));
}
