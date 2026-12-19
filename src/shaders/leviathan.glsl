varying vec3 hide;
varying vec3 tissue;
varying vec3 plate;
uniform float closure;
void main(){
  vec3 rd=normalize(point-eye);
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  if(dot(n,rd)>0.) n=-n;
  // Material space attaches the sediment and fine fissures to the rings.
  vec3 p=hide*maw.w;
  vec2 uv=p.xy+p.z*vec2(.59,-.73);
  // At a grazing pass the front projection runs tangent to two of
  // the flanks. Crossfade to a second projection along those panels.
  vec2 side=p.xy+p.z*vec2(.73,.59);
  float panel=abs(dot(hide.xy,vec2(.73,.59)))/max(.01,length(hide.xy));
  float blend=smoothstep(.11,.26,hide.z)*smoothstep(.53,.82,panel)*(1.-step(.5,tissue.x));
  float seam=0.;
  if(closure>0. && tissue.x<.5){
    float covered=smoothstep(.0,.14,plate.z)*smoothstep(.04,.81,closure);
    side=mix(side,plate.xy*maw.w,smoothstep(.0,.14,plate.z));
    blend=max(blend,covered);
    seam=covered*smoothstep(.66,.99,plate.z);
  }
  vec4 grainA=texture2D(grain,(uv*1.45+.5)/512.);
  grainA=mix(grainA,texture2D(grain,(side*1.45+.5)/512.),blend);
  vec4 grainB=texture2D(grain,(uv*8.3+grainA.rg*1.7)/512.);
  grainB=mix(grainB,texture2D(grain,(side*8.3+grainA.rg*1.7)/512.),blend);
  vec4 grainC=texture2D(grain,(uv*91.)/512.);
  grainC=mix(grainC,texture2D(grain,(side*91.)/512.),blend);
  float age=clouds(uv*.47+grainB.ra*.26);
  age=mix(age,clouds(side*.47+grainB.ra*.26),blend);
  float pits=smoothstep(.67,.91,.65*grainB.g+.35*grainC.r);
  float ridge=abs(sin(length(p.xy)*11.+p.z*32.+5.*grainA.b+grainB.r*2.));
  float crust=(.57+.45*age+.36*grainB.a+.21*(grainC.g-.5)-.25*pits-.23*pow(ridge,9.));
  n=normalize(n+.37*(grainB.gbr-.5)+.19*(grainC.brg-.5));
  // Cast and receive from the same animated plates, crawler and hoist.
  // Even the translucent enamel loses its warm backlight in their shade.
  float shade=skyLight.z>.001?castAt(point,n):0.;
  float lit=skyLight.z*stormBeam(point)*sat(dot(n,sun))*(1.-.57*dustShade(point))*(1.-shade);
  float sky=sat(.52+.49*n.y);
  float rim=pow(sat(1.+dot(n,rd)),3.);
  vec3 bounce=vec3(.32,.22,.16)+sky*vec3(.14,.15,.19);
  vec3 light=bounce+vec3(1.16,.92,.62)*lit;
  vec3 ochre=mix(vec3(.21,.151,.118),vec3(.64,.487,.315),smoothstep(.25,.8,age));
  vec3 col=ochre*light*crust*tissue.y+.058*rim*sky;
  col*=1.-.54*seam*seam;
  float depth=max(0.,hide.z+.04);
  float openLight=sat((eruption.z>.5?sun.y:dot(course.xy,sun.xz))*.84+.25);
  float occlusion=exp(-1.95*depth);
  if(tissue.x>.5){
    occlusion*=1.-.95*smoothstep(.18,1.,closure);
    if(eruption.z>.5)occlusion*=.27+.73*smoothstep(-.095,.235,eruption.w);
    vec3 inner=vec3(.42,.165,.067)*(.51+.63*openLight);
    col=inner*crust*occlusion*occlusion*tissue.y*(.68+lit);
    if(tissue.x>1.5){
      float polish=pow(sat(dot(reflect(rd,n),sun)),14.);
      vec3 enamel=mix(vec3(.43,.248,.121),vec3(.91,.766,.529),tissue.z);
      col=(enamel*(light+(vec3(.51,.385,.28)+.22*openLight)*(1.-.69*shade))+.32*polish*skyLight.z*(1.-shade))*occlusion*tissue.y*crust;
    }
  }
  float fog=1.-exp(-length(point-eye)*.00165);
  if(tissue.x>.5)fog*=exp(-depth*2.4);
  vec3 result=surfaceLight(col);
  result+=skyLight.x*(.042*sky*rim+.054*step(1.5,tissue.x)*occlusion)*vec3(.76,.87,1.);
  result*=mix(1.,.12,skyLight.x*smoothstep(.3,1.45,depth)*step(.5,tissue.x));
  gl_FragColor=vec4(finish(sandFlow(mix(result,aerialLight(rd),fog),rd,length(point-eye))),1.);
}
