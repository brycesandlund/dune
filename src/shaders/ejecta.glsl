varying vec4 plume;
varying vec2 local;
// Dense sand is a moving, porous curtain. Erode it along the path
// of flight into ropes, clumps, then individual grains at the edges.
vec4 fallingSand(vec2 change){
  float d=length(point-eye);
  // Fade folds viewed edge-on, where a collapsed patch covers a pixel
  // many times. The scattered grains persist beyond the dense base.
  vec2 footprint=change*screenSize.y*maw.w/max(d,1.);
  float coverage=1.-smoothstep(14.,60.,max(footprint.x,footprint.y));
  float alpha=plume.y*smoothstep(.5,6.,d)*coverage;
  if(alpha<.002)discard;
  vec2 st=local*vec2(.9,1.3);
  vec3 eddy=textureLod(grain,(st*.47+.5)/512.,0.).rgb;
  st+=1.5*eddy.gb;
  float coarse=skyNoise(st);
  float ropes=skyNoise(st*vec2(3.7,1.42)+coarse*1.3);
  float clods=skyNoise(st*vec2(13.6,4.3)+ropes*2.1);
  float grains=skyNoise(st*vec2(54.,23.)+clods);
  float f=.23*eddy.r+.24*coarse+.25*ropes+.18*clods+.1*grains;
  float holes=smoothstep(.32,.69,f-.22*plume.w+.076*grains);
  float grit=randomPixel(gl_FragCoord.xy);
  alpha*=holes*(.81+.29*grit)*(1.-smoothstep(.04,.57,plume.w));
  vec3 rd=normalize(point-eye);
  float h=(point.y-eruption.x)/maw.w;
  alpha*=1.-smoothstep(.44,1.49,h+.32*ropes);
  float reach=length(point.xz-maw.xz)/maw.w;
  float back=pow(sat(dot(rd,sun)),5.);
  float high=smoothstep(-.02,1.56,h+.39*coarse+.25*plume.x);
  float light=.055+(.35*high+.23*smoothstep(.8,2.4,reach)+.086*back)*(1.-.47*dustShade(point));
  light+=.59*(f-.5)+.32*(grains-.5)+.11*(grit-.5);
  vec3 sand=mix(vec3(.18,.103,.067),vec3(1.16,.865,.53),sat(light)*(.56+.44*skyLight.z));
  vec3 col=mix(surfaceLight(sand),air(rd),1.-exp(-d*.001));
  return vec4(finish(col),alpha);
}
void main(){
  vec2 change=fwidth(local);
  if(plume.z>3.5){
    float d=length(point-eye);
    float alpha=plume.y*smoothstep(.08,.42,d/maw.w);
    if(alpha<.005)discard;
    float ridge=skyNoise(local*vec2(.66,.44));
    float ropes=skyNoise(local*vec2(4.,.8)+ridge*.85);
    float trail=skyNoise(local*vec2(12.,2.4)+ropes*1.75);
    float grit=skyNoise(local*vec2(37.,13.)+trail*2.);
    float density=.32*ridge+.26*ropes+.26*trail+.16*grit;
    alpha*=smoothstep(.395,.715,density-.12*plume.w);
    float h=(point.y-maw.y)/maw.w;
    float beam=(1.-.82*dustShade(point))*smoothstep(-.53,1.12,h);
    float light=.21+.56*beam*skyLight.z+.58*(density-.5)+.32*(grit-.5);
    vec3 sand=vec3(.88,.582,.354)*light;
    vec3 col=mix(surfaceLight(sand),air(normalize(point-eye)),1.-exp(-d*.001));
    gl_FragColor=vec4(finish(col),alpha);
    return;
  }
  if(plume.z>2.5){
    gl_FragColor=fallingSand(change);
    return;
  }
  float soft=1.-dot(local,local);
  if(soft<=0. || plume.y<.003)discard;
  // The two broadest cloud layers taper to zero at the silhouette.
  // Avoid sampling turbulence where even full density is invisible.
  if(plume.z<.5 && soft*plume.y<.003)discard;
  vec3 rd=normalize(point-eye);
  float seed=plume.x;
  // Erode the silhouette of each billow in multiple octaves. A stable
  // sample offset and a rolling interior avoid a screen of round puffs.
  vec2 uv=local*4.4+vec2(seed*113.+plume.w*.55,seed*97.+plume.w*2.7);
  vec3 eddy=textureLod(grain,(uv+.5)/512.,0.).rgb;
  float swirl=skyNoise(uv*2.18+eddy.gb*2.6);
  float grit=skyNoise(uv*7.32+swirl*2.9);
  float fine=skyNoise(uv*32.);
  float f=dot(eddy,vec3(.38,.064,.056))+.27*swirl+.15*grit+.08*fine;
  float density=soft*smoothstep(.25,.77,f+.15*soft);
  float back=pow(sat(dot(rd,sun)),6.);
  float phase=.29+.30*seed+.23*back+.35*local.y-.20*f+.23*dot(sun,normalize(vec3(local,1.)));
  vec3 dust=mix(vec3(.27,.16,.096),vec3(1.06,.81,.51),sat(phase)*(.44+.56*skyLight.z));
  dust*=1.+.16*(grit-.5)+.09*(fine-.5);
  if(plume.z>1.5){
    vec2 stream=vec2(8.*local.x+seed*34.+eddy.b,local.y*3.2+course.z*7.);
    float sand=skyNoise(stream)*.58+skyNoise(stream*vec2(5.,3.3))*.42;
    density=soft*smoothstep(.15,.76,sand+.24*f);
    dust*=.91+.46*grit;
  }else if(plume.z>.5){
    density=smoothstep(.12,.88,soft+.36*(f-.55))*.72;
    dust*=.58+.77*fract(seed);
  }
  float mist=.00111;
  if(eruption.z<.5){
    // Warm, scattering tops above a cooler self-shadowed core. Preserve
    // enough contrast for the silhouette to register above the skyline.
    // Billboard edges can intersect the hollow mesh. Keep the deep
    // throat in darkness and let only the forward spills cross the teeth.
    density*=1.-throatMask(point);
    float h=(point.y-eruption.x)/maw.w;
    float shade=smoothstep(-.23,1.64,h+.36*swirl+.19*local.y);
    float core=1.-smoothstep(.38,1.31,length(point.xz-maw.xz)/maw.w);
    dust*=mix(.51,1.24,shade)*(.99+.25*back)*(1.-.62*core*course.w);
    dust*=.83+.29*swirl+.13*(fine-.5);
    dust+=vec3(.129,.097,.062)*shade*skyLight.z;
    mist=mix(.0011,.00043,smoothstep(360.,1200.,length(point-eye)));
  }
  if(plume.z>1.5 && eruption.z<.5){
    // Sunlight catches broken rivulets spilling over the crown.
    dust+=vec3(.22,.15,.085)*skyLight.z*sat((point.y-maw.y)/maw.w);
  }
  if(density*plume.y<.002)discard;
  float fog=1.-exp(-length(point-eye)*mist);
  vec3 col=mix(surfaceLight(dust),air(rd),fog);
  col+=skyLight.x*(.032+.092*sat(phase))*vec3(.78,.84,1.);
  gl_FragColor=vec4(finish(col),density*plume.y);
}
