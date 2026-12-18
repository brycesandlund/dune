// Storage and lookup use the same box in machine space. Along a ray
// the planes crowd near the camera to resolve tracks crossing the eye.
uniform vec4 extraction;
uniform vec4 downdraft;
vec2 dustLimits(vec3 dir,out vec3 local,out vec3 ray,out vec2 hoist){
  float c=cos(downdraft.w),s=sin(downdraft.w);
  mat2 relative=mat2(c,-s,s,c);
  local=eye-vec3(extraction.x,extraction.z,extraction.y);
  hoist=relative*(downdraft.xy-extraction.xy);
  local.xz=relative*local.xz;
  ray=vec3(0.,dir.y,0.);
  ray.xz=relative*dir.xz;
  vec3 halfBox=downdraft.z>.001?vec3(146.,9.,137.):vec3(84.,6.,37.);
  vec3 centre=downdraft.z>.001?vec3(.38*hoist.x,7.,0.):vec3(1.,4.,0.);
  vec3 safe=sign(ray+0.000001)*max(abs(ray),vec3(0.000001));
  vec3 a=(centre-halfBox-local)/safe,b=(centre+halfBox-local)/safe;
  vec3 lo=min(a,b),hi=max(a,b);
  float begin=max(.06,max(max(lo.x,lo.y),lo.z));
  float end=min(min(hi.x,hi.y),hi.z);
  return vec2(begin,end);
}
#ifdef FILL_DUST
// The four atlas tiles each integrate two intervals in a continuous
// column of air. Each pair stores opacity and premultiplied radiance.
varying vec2 vUV;
uniform vec3 forward;
uniform vec3 across;
uniform vec3 above;
uniform float time;
vec2 integrate(vec3 local,vec3 ray,vec2 hoist,float start,float end,float jitter){
  float span=(end-start)*.25;
  float through=1.,lit=0.;
  for(int i=0;i<4;i++){
    vec3 p=local+ray*(start+(float(i)+jitter)*span);
    vec2 radial=abs(p.xz-hoist+vec2(4.,0.))-vec2(40.,66.);
    float r=length(radial);
    float y=p.y;
    float envelope=(1.-smoothstep(36.,68.,r))*smoothstep(2.,17.,r);
    float crest=1.2+.066*r;
    float wave=envelope*downdraft.z*(1.-smoothstep(.0,crest*2.3,abs(y-crest*.35)));
    float bow=sat(1.-abs(p.z)*.039);
    float dist=length(vec2((p.x-52.)*.63,max(0.,abs(p.z)-18.)))+y*.48;
    float spray=extraction.w*(1.-smoothstep(1.,18.,dist))*(1.-smoothstep(2.,10.,y));
    float tread=extraction.w*(1.-smoothstep(-54.,52.,p.x))*(1.-smoothstep(49.,83.,abs(p.x)))
                 *(1.-smoothstep(.0,12.,abs(abs(p.z)-19.)))*(1.-smoothstep(.6,5.8,y));
    float density=.045*wave+.132*spray*(1.-.47*bow)+.104*tread;
    if(density>.0001){
      vec2 uv=vec2(p.x+.51*p.z,p.z-.17*p.x);
      vec2 blast=vec2(r-time*23.+y,radial.y*.8)+uv*.34;
      vec2 jet=vec2(p.x+time*8.,p.z-sign(p.z)*time*5.+y*1.7);
      vec2 flow=mix(blast,jet,sat(4.*(spray+tread)));
      vec3 rolls=eddies(flow*.116+vec2(0.,-.31*time));
      vec3 grit=eddies(flow*.393+rolls.rb*1.58+vec2(y*1.65,-time*.81));
      float cloud=max(.0,.32+1.07*(rolls.r-.3)+.49*(grit.g-.5));
      float alpha=1.-exp(-span*density*cloud*cloud*smoothstep(-1.5,.2,y));
      lit+=through*alpha*(.51+.36*rolls.b+.37*grit.r+.14*sat(y*.25));
      through*=1.-alpha;
    }
  }
  return vec2(1.-through,lit*.69);
}
void main(){
  vec2 uv=vUV*2.;
  vec2 tile=floor(uv);
  vec2 d=fract(uv)*2.-1.;
  vec3 dir=normalize(forward+d.x*across+d.y*above);
  vec3 local,ray;
  vec2 hoist;
  vec2 span=dustLimits(dir,local,ray,hoist);
  if(span.x>=span.y){gl_FragColor=vec4(0.);return;}
  vec3 k=vec3(dot(tile,vec2(.25,.5)))+vec3(0.,.125,.25);
  vec3 t=mix(vec3(span.x),vec3(span.y),k*k);
  float offset=.4+.2*randomPixel(fract(uv)*500.);
  gl_FragColor=vec4(integrate(local,ray,hoist,t.x,t.y,offset),integrate(local,ray,hoist,t.y,t.z,1.-offset));
}
#else
uniform sampler2D washVolume;
vec3 tailings(vec3 col,vec3 dir,float stop){
  if(extraction.w+downdraft.z<.001) return col;
  vec3 local,ray;
  vec2 hoist;
  vec2 span=dustLimits(dir,local,ray,hoist);
  if(span.x>=min(stop,span.y))return col;
  vec2 uv=gl_FragCoord.xy/screenSize;
  uv=clamp(uv,vec2(.001,.002),vec2(.999,.998))*.5;
  float layer=8.*sqrt(sat((stop-span.x)/(span.y-span.x)));
  vec2 blend=vec2(0.);
  for(int i=0;i<4;i++){
    float k=float(i);
    if(layer<=2.*k)break;
    vec2 at=uv+.5*vec2(mod(k,2.),floor(.5*k));
    vec4 slice=textureLod(washVolume,at,0.);
    blend+=(1.-blend.r)*slice.rg*sat(layer-2.*k);
    blend+=(1.-blend.r)*slice.ba*sat(layer-2.*k-1.);
  }
  if(blend.r<=.0)return col;
  float light=.6+.34*skyLight.z*sat(.72+sun.y)+.16*pow(sat(dot(dir,sun)),4.);
  vec3 sand=surfaceLight(vec3(.94,.629,.382)*light);
  float haze=1.-exp(-span.x*.0013);
  return col*(1.-blend.r)+mix(sand,air(dir),haze)*(blend.g/.69);
}
#endif
