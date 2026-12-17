uniform vec4 course;
varying vec4 plume;
varying vec2 local;
void main(){
  vec3 rd=normalize(point-eye);
  float soft=1.-dot(local,local);
  if(soft<=0. || plume.y<.003)discard;
  float seed=plume.x;
  vec2 uv=local*3.7+vec2(seed*113.+course.z*.3,seed*97.+plume.w*3.);
  vec3 eddy=textureLod(grain,(uv+.5)/512.,0.).rgb;
  float f=dot(eddy,vec3(.43,.083,.067))+.42*skyNoise(uv*3.6+eddy.gb*3.);
  float density=soft*smoothstep(.14,.79,f+.16*soft);
  float back=pow(sat(dot(rd,sun)),6.);
  float phase=.24+.56*seed+.22*back+.43*local.y-.14*f;
  vec3 dust=mix(vec3(.19,.108,.054),vec3(1.1,.76,.44),sat(phase)*(.46+.54*skyLight.z));
  if(plume.z>.5){
    density=smoothstep(.16,.56,soft+.63*(f-.55))*mix(.48,.91,seed);
    dust*=.33+.72*seed;
  }
  float fog=1.-exp(-length(point-eye)*.00126);
  vec3 col=mix(surfaceLight(dust),air(rd),fog);
  col+=skyLight.x*(.032+.092*sat(phase))*vec3(.78,.84,1.);
  gl_FragColor=vec4(finish(col),density*plume.y);
}
