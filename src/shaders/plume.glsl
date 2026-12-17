varying vec2 local;
varying vec4 eddy;
varying vec3 lightDir;
void main(){
  float rim=1.-dot(local,local);
  if(rim*eddy.w<.014)discard;
  float seed=eddy.x, age=eddy.y;
  // Texture moves with the air parcel. Vary the curl and break the
  // silhouette at several scales before evaluating the optical depth.
  vec2 st=local*3.7+seed*vec2(97.,304.)+age*vec2(1.36,2.13);
  vec3 warp=textureLod(grain,(st+.5)/512.,0.).rgb;
  vec2 u=st*1.96+warp.gb*2.21;
  float curl=skyNoise(u);
  float grit=skyNoise(st*8.7+curl*3.4);
  float detail=skyNoise(st*33.+grit*2.);
  float f=dot(warp,vec3(.42,.05,.05))+.24*curl+.16*grit+.08*detail;
  // Correlated clearings break across neighbouring parcels instead
  // of averaging to uniform opacity wherever several layers overlap.
  vec3 p=(point-vec3(maw.x,eruption.x,maw.z))/maw.w;
  float t=course.z*sqrt(19./maw.w);
  vec2 stV=vec2(dot(p.xz,vec2(-course.y,course.x))-.32*t*wind,p.y-.41*t);
  stV+=dot(p.xz,course.xy)*vec2(.28,.45);
  vec3 haze=textureLod(grain,(stV*1.52+.5)/512.,0.).rgb;
  float fold=skyNoise(stV*4.6+haze.bg*2.1);
  float wisps=skyNoise(stV*12.+fold*1.6);
  float ridge=.49*haze.r+.31*fold+.2*wisps;
  float cloud=smoothstep(.335,.775,f+.178*rim+.74*(ridge-.51));
  float tau=eddy.w*cloud*rim*1.96;
  if(tau<.011)discard;
  // Keep the throat clear as the mouth cuts through the cloud.
  tau*=1.-throatMask(point);
  // Incoming light lost to other eddies, then to this one. A grazing
  // ray at the sunward edge traverses much less suspended material.
  float ndl=dot(lightDir,vec3(local,sqrt(rim)));
  float facet=skyNoise(u+.63*lightDir.xy)-curl;
  vec3 bias=sun*(.056+.32*eddy.z);
  float depth=max(0.,dustDepth(p+bias)*.93+.56*cloud-.56*ndl+.67*facet-.14);
  float beam=exp(-1.23*depth);
  float forward=pow(sat(-lightDir.z),5.);
  float h=(point.y-eruption.x)/maw.w;
  float open=smoothstep(-.22,2.5,h+.46*f);
  vec3 bounce=mix(vec3(.259,.16,.103),vec3(.508,.329,.194),open);
  float shaft=skyNoise(stV*4.6+haze.bg*2.1+lightDir.xy*.85);
  bounce*=.73+.46*ridge+.43*(fold-shaft)+.39*(curl-.39);
  vec3 dust=bounce+vec3(.92,.698,.451)*beam*(.89+.62*forward)*skyLight.z;
  dust*=.66+.46*grit+.16*detail+.18*(warp.r-.5);
  vec3 rd=normalize(point-eye);
  float d=length(point-eye);
  float fog=1.-exp(-d*mix(.00084,.00037,smoothstep(360.,1200.,d)));
  vec3 col=mix(surfaceLight(dust),air(rd),fog);
  gl_FragColor=vec4(finish(col),1.-exp(-tau));
}
