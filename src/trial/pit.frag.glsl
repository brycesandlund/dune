precision highp float;
varying vec3 p;
varying vec3 norm;
varying vec4 paint;
uniform vec3 eye;
uniform float seconds;
uniform float flare;
uniform vec2 entrant;
uniform vec4 fighters[3];
uniform vec4 limbSpans[24];
uniform vec3 barrier;
uniform vec2 device;
const vec3 sun=vec3(.328,.56,.761);
float hash(vec2 u){
  vec3 h=fract(vec3(u.xyx)*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);
  return fract((h.x+h.y)*h.z);
}
float noise(vec2 u){
  vec2 a=floor(u),t=fract(u);
  t=t*t*(3.-2.*t);
  return mix(mix(hash(a), hash(a+vec2(1.,0.)),t.x),mix(hash(a+vec2(0.,1.)),hash(a+1.),t.x),t.y);
}
// Dark powder flowers above the crown. The outer wisps coast and fall
// while the cores expand slowly and blow to the left.
float bloom(vec2 u,float t,float id){
  if(t<=0.||t>=4.3)return 0.;
  float k=1.-exp(-3.1*t);
  u+=vec2(.052*t,.032*t*t);
  u/=.04+k*.84+t*.076;
  float r=length(u);
  if(r>1.9)return 0.;
  float a=atan(u.y,u.x);
  float ripple=noise(8.*u+id)+.44*noise(19.*u-.2*t)+.196*noise(64.*u);
  float spur=noise(vec2(28.*a,id*2.))*.43+noise(vec2(86.*a,r*.5+id))*.29;
  float radial=.19+.455*ripple+spur*spur;
  float ink=1.-smoothstep(radial-.025,radial+.044,r);
  ink+=smoothstep(.87,.965,noise(vec2(100.*a,r*12.+id)))*(1.-smoothstep(radial,radial+.62,r));
  return ink*(1.-smoothstep(.82,4.3,t))*smoothstep(0.,.12,t);
}
float sky(vec3 d){
  float r=length(d-sun);
  float l=.834+.145*(1.-d.y)+.032*noise(d.xz*8.+3.*d.y);
  l+=.123*exp(-r*4.)+.159*exp(-abs(r-.088)*29.);
  l=mix(.014+.104*pow(clamp(r/.088,0.,1.),11.),l,smoothstep(.086,.089,r));
  if(flare>=0. && d.z>0.){
    vec2 q=d.xy/d.z;
    float ink=bloom((q-vec2(-.37,.74))*6.5,flare,4.);
    ink+=bloom((q-vec2(.08,.91))*11.,flare-.47,1.);
    ink+=bloom((q-vec2(.65,.81))*8.,flare-1.1,2.);
    ink+=bloom((q-vec2(-.69,.88))*8.9,flare-1.38,12.);
    ink+=bloom((q-vec2(-.17,.67))*10.3,flare-2.17,23.);
    l=mix(l,.017,clamp(ink,0.,1.));
  }
  return l;
}
float contact(vec2 q){
  return exp(-dot(q,q)*4.8);
}
float bodyShadow(vec2 q){
  float u=clamp(-dot(q,vec2(.396,.918))*.376,0.,1.);
  vec2 e=q+vec2(1.056,2.446)*u;
  float w=.11+.16*smoothstep(.06,.54,u)-.1*smoothstep(.81,.91,u);
  return 1.-smoothstep(w-.043,w+.05+.08*u,length(e));
}
float segment(vec2 p,vec4 e,float r,float penumbra){
  vec2 ab=e.zw-e.xy;
  vec2 delta=p-e.xy;
  float t=clamp(dot(ab,delta)/max(.00001,dot(ab,ab)),0.,1.);
  return 1.-smoothstep(r-penumbra,r+penumbra,length(delta-ab*t));
}
float bladeCast(vec2 q,int first){
  vec4 trunk=limbSpans[first+0];
  vec2 shoulders=(limbSpans[first+3].xy+limbSpans[first+5].xy)*.5;
  float shade=segment(q,vec4(trunk.xy,shoulders),.243,.072);
  shade=max(shade,segment(q,vec4(shoulders,trunk.zw),.132,.069));
  shade=max(shade,segment(q,vec4(trunk.xy,limbSpans[first+1].xy),.111,.047));
  shade=max(shade,segment(q,vec4(trunk.xy,limbSpans[first+2].xy),.111,.047));
  shade=max(shade,segment(q,limbSpans[first+1],.080,.024));
  shade=max(shade,segment(q,limbSpans[first+2],.080,.024));
  shade=max(shade,segment(q,limbSpans[first+3],.088,.061));
  shade=max(shade,segment(q,limbSpans[first+4],.060,.059));
  shade=max(shade,segment(q,limbSpans[first+5],.088,.061));
  shade=max(shade,segment(q,limbSpans[first+6],.060,.059));
  return max(shade,segment(q,limbSpans[first+7],.02,.052));
}
float sand(vec2 q,float dist){
  float under=contact(q-entrant);
  float bladeShadow=max(bodyShadow(q-entrant),contact(6.*(q-device)));
  float scrapeDust=0.;
  for(int i=0;i<3;i++){
    vec4 pose=fighters[i];
    vec2 delta=q-pose.xy;
    float r2=dot(delta,delta);
    if(r2>30.)continue;
    bladeShadow=max(bladeShadow,bladeCast(q,i*8));
    if(r2>5.)continue;
    // The shoulders and heels drag through the fine powder as they land.
    float down=smoothstep(.31,.76,pose.z);
    vec2 f=vec2(sin(pose.w),cos(pose.w));
    vec2 local=vec2(dot(delta,f.yx*vec2(1.,-1.)),dot(delta,f));
    under=max(under,contact(mix(delta,local*vec2(1.26,.534),down)));
    if(pose.z>.36){
      float t=pose.z-.36;
      float stain=noise(local*17.)+.54*noise(local*6.);
      float r=length(local*vec2(1.,.66))+.087*stain;
      float edge=1.-smoothstep(.04,.17,abs(r-.51));
      float halo=1.-smoothstep(.43,.85,r);
      float kick=1.-smoothstep(.0,.28,abs(r-.38-.47*t));
      scrapeDust+=(.063*edge-.094*halo)*stain*down+
        kick*stain*.19*smoothstep(.0,.3,t)*(1.-smoothstep(.31,1.26,t));
    }
  }
  vec2 uv=mat2(.88,.47,-.47,.88)*q;
  float wave=noise(uv*vec2(1.3,11.4)+noise(q*.48)*3.);
  float scour=noise(q*.39)+.39*noise(q*2.7)+.22*noise(q*8.4);
  float detail=1.-smoothstep(9.,54.,dist);
  float grit=(noise(q*78.)-.5)*.17+(.5-noise(q*32.))*.071;
  float arc=abs(length(q)-16.);
  float line=(1.-smoothstep(.037,.074+dist*.0014,arc))*.32;
  line+= (1.-smoothstep(.026,.046+dist*.0014,abs(arc-.29)))*.14;
  float circles=length(q+.046*vec2(noise(uv),noise(uv+1.)));
  float scrape=(.5-.5*cos(circles*48.))*(.46+.54*noise(uv*.7));
  float scars=smoothstep(.65,1.06,noise(uv*vec2(1.,4.))+.23*noise(uv*3.))*noise(q*.75);
  float base=.808+.109*(scour-.61)+.061*(wave-.5)+grit*detail-line-.073*scrape*detail-.125*scars;
  base-=.25*smoothstep(.914,1.,length(pow(abs(q)/vec2(36.,45.),vec2(2.))));
  // The tribunal's triangular sail projects across the bleached sand.
  float lit=smoothstep(-.29,.38,12.5-q.y-.45*q.x-.0048*q.x*q.x);
  float shadows=mix(.394,1.,lit*(1.-.93*bladeShadow));
  return (base+scrapeDust)*shadows*(1.-.54*under);
}
void main(){
  vec3 ray=p-eye;
  float dist=length(ray);
  vec3 d=ray/dist;
  float tag=paint.a;
  float light;
  if(abs(tag-19.)<.4) light=sky(d);
  else{
    if(abs(tag-18.)<.4)light=sand(p.xz,dist);
    else {
      vec3 n=normalize(norm);
      if(dot(n,d)>0.)n=-n;
      float albedo=dot(paint.rgb,vec3(.46,.43,.11));
      float metallic=1.-step(.4,abs(tag-2.));
      float ndl=dot(n,sun);
      float rim=pow(max(0.,1.+dot(n,d)),3.);
      float below=smoothstep(-.38,.62,12.5-p.z-.45*p.x-.0048*p.x*p.x+p.y*.87);
      float skyFill=.23+.33*(.5*n.y+.5)+.12*rim;
      float sunlit=.86*max(.0,ndl)*below;
      float spec=pow(max(0.,dot(reflect(d,n),sun)),mix(24.,53.,metallic));
      light=albedo*(skyFill+sunlit);
      light+=(.13+metallic*.78)*(rim*.34+spec*below);
      light+=metallic*.29*smoothstep(.35,.85,reflect(d,n).y);
      light*=.94+noise(p.xz*1.7+p.y)*.095;
      if(tag<15. && dist<18.) {
        // Bounce off the floor and cold rim on the black duelling gear.
        light+=.044+.25*rim+.075*abs(n.y);
        if(abs(tag-7.)<.3)light+=.114*max(0.,dot(n,vec3(-.57,.2,-.79)));
        light+=.37*smoothstep(.2,.49,albedo)*spec;
      }
      if(abs(tag-20.)<.4)light*=1.16-.34*smoothstep(.0,60.,p.z);
    }
    light=mix(light,.723,1.-exp(-max(0.,dist-16.)*.00199));
  }
  float grain=hash(gl_FragCoord.xy+mod(floor(seconds*21.),79.))-.5;
  vec3 col=mix(vec3(.011,.012,.016),vec3(.986,.982,.955),smoothstep(-.134,1.095,light));
  if(barrier.z>=0. && barrier.z<.36){
    vec3 direction=normalize(vec3(barrier.x,-.38,barrier.y));
    float age=barrier.z/.36;
    float r=length(d-direction);
    vec2 filaments=vec2(dot(d,vec3(direction.z,0.,-direction.x)),d.y);
    float film=noise(filaments*28.+age*3.)+.37*noise(filaments*89.-age*2.);
    float wave=r-.04-.88*sqrt(age)+.063*(film-.61);
    float edge=exp(-abs(wave)*36.)+.26*exp(-abs(wave+.093)*56.);
    float glow=exp(-4.3*r)*.59*film;
    col+=vec3(.5,.76,1.)*(edge*.31+glow)*(1.-age);
  }
  col+=.036*grain;
  gl_FragColor=vec4(col,1.);
}
