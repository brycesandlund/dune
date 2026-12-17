uniform vec4 course;
uniform vec4 eruption;
uniform vec4 maw;
varying vec4 plume;
varying vec2 local;
void main(){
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
  if(plume.z>2.5){
    // Opaque clots in the core of a jet, torn into fine filaments at
    // the edges. The upper side catches the sun through the dust.
    vec2 streak=vec2(local.x*13.+seed*41.+2.3*eddy.g,local.y*3.-plume.w*3.);
    float clot=.55*skyNoise(streak)+.29*skyNoise(streak*3.7+grit)+.16*fine;
    density=smoothstep(.03,.91,soft)*smoothstep(.24,.68,.42*f+.83*clot+.19*soft-.12);
    dust*=.39+.92*clot;
  }else if(plume.z>1.5){
    vec2 stream=vec2(8.*local.x+seed*34.+eddy.b,local.y*3.2+course.z*7.);
    float sand=skyNoise(stream)*.58+skyNoise(stream*vec2(5.,3.3))*.42;
    density=soft*smoothstep(.15,.76,sand+.24*f);
    dust*=.91+.46*grit;
  }else if(plume.z>.5){
    density=smoothstep(.19,.56,soft+.67*(f-.55))*.83;
    dust*=.43+.85*seed;
  }
  float mist=.00111;
  if(eruption.z<.5){
    // Warm, scattering tops above a cooler self-shadowed core. Preserve
    // enough contrast for the silhouette to register above the skyline.
    // Billboard edges can intersect the hollow mesh. Keep the deep
    // throat in darkness and let only the forward spills cross the teeth.
    vec3 q=(point-maw.xyz)/maw.w;
    float behind=-dot(q.xz,course.xy);
    float radial=length(vec2(dot(q.xz,vec2(course.y,-course.x)),q.y));
    density*=1.-smoothstep(-.11,.15,behind)*(1.-smoothstep(.68,1.07,radial))*smoothstep(.03,.44,course.w);
    float h=(point.y-eruption.x)/maw.w;
    float shade=smoothstep(-.23,1.64,h+.36*swirl+.19*local.y);
    float core=1.-smoothstep(.38,1.31,length(point.xz-maw.xz)/maw.w);
    dust*=mix(.51,1.24,shade)*(.99+.25*back)*(1.-.62*core*course.w);
    dust*=.83+.29*swirl+.13*(fine-.5);
    dust+=vec3(.129,.097,.062)*shade*skyLight.z;
    mist=mix(.0011,.00043,smoothstep(360.,1200.,length(point-eye)));
  }
  if(density*plume.y<.002)discard;
  float fog=1.-exp(-length(point-eye)*mist);
  vec3 col=mix(surfaceLight(dust),air(rd),fog);
  col+=skyLight.x*(.032+.092*sat(phase))*vec3(.78,.84,1.);
  gl_FragColor=vec4(finish(col),density*plume.y);
}
