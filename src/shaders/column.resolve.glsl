// Composite the downsampled gas pass at the scene's resolution. Reproject
// the first dense sample so silhouettes cut sharply through the dust.
uniform sampler2D vapor;
uniform sampler2D contact;
uniform vec2 screen;
precision highp sampler3D;
uniform sampler3D cells;
uniform vec4 crown;
uniform float phase;
// Let the smaller billows ride the rising surface at display resolution.
// Intersect a smooth approximation of the front face for the fine noise.
// Raw ray depth is discontinuous where one puff overlaps another.
float microfolds(vec3 ray,float along){
  vec3 fromHead=(2.*source+vec3(-crown.w,.68-crown.x,-.32*crown.w))/crown.y;
  float contactRadius=length(fromHead+ray*(along/crown.y));
  float mask=1.-smoothstep(1.07,1.52,contactRadius);
  if(mask<=0.)return 0.;
  float age=min(1.,phase)+.21*clamp(phase-1.,0.,4.);
  vec3 radial=fromHead-ray*dot(ray,fromHead);
  vec3 q=radial-ray*(.894-.395*dot(radial,radial));
  q.y-=.434*age;
  q.xz+=age*.042*vec2(q.z,-q.x);
  vec4 a=textureLod(cells,q*1.67,0.)-.46;
  vec4 b=textureLod(cells,q*4.28+a.yzx*.033-vec3(.0,.227,.0)*age,0.)-.46;
  vec4 c=textureLod(cells,q*9.31+a.yzx*.087+b.bgr*.038-vec3(.0,.792,.023)*age,0.)-.46;
  return mask*(dot(a,vec4(.092,.087,.064,.032))+dot(b,vec4(.16,.132,.093,.046))+
    dot(c,vec4(.124,.084,.04,.019)));
}

void main(){
  vec3 ray=normalize(cube-source);
  if(backs(ray))discard;
  vec2 uv=gl_FragCoord.xy/screen;
  vec4 gas=textureLod(vapor,uv,0.);
  if(phase>.74 && gas.a<.005)discard;
  // The remaining channel of the depth attachment carries transmitted
  // heat. Diffuse light from bright gaps across nearby ash, without
  // turning every pale surface or every hot pixel into a halo.
  vec4 at=textureLod(contact,uv,0.);
  float glow=0.,soft=0.;
  if(phase<=.74){
    vec4 broad=textureLod(contact,uv,5.16);
    soft=.39*textureLod(contact,uv,2.41).a+.364*textureLod(contact,uv,3.78).a+.246*broad.a;
    glow=max(0.,.624*soft-.27*at.a)*(1.-smoothstep(.59,.74,phase));
    if(gas.a+glow<.005)discard;
    if(at.b<.003)at=broad;
  }
  float along=dot(at.rg,vec2(255.,1.))/(max(.001,at.b)*24.);
  visibleDepth(source+.5*ray*along);
  // A small low pass takes the noise out of the dust without pushing
  // its colour past an occluder. Restore contrast within dense folds.
  vec2 px=vec2(.954,.432)/vec2(textureSize(vapor,0));
  vec2 py=vec2(px.y,-px.x)*vec2(screen.y/screen.x,screen.x/screen.y);
  vec4 nearby=textureLod(vapor,uv+px,0.)+textureLod(vapor,uv-px,0.)
              +textureLod(vapor,uv+py,0.)+textureLod(vapor,uv-py,0.);
  gas=mix(gas,nearby*.25,.681);
  vec4 mid=textureLod(vapor,uv,2.86);
  gas.rgb+=.256*(gas.rgb-mid.rgb)*smoothstep(.78,.992,min(gas.a,mid.a));
  if(gas.a>.22){
    float detail=microfolds(ray,along)*smoothstep(.22,.94,gas.a);
    gas.rgb+=detail*min(gas.rgb,gas.a-gas.rgb)*(.735-.274*at.a);
  }
  vec3 tone=mix(vec3(1.,.378,.087),vec3(1.,.743,.483),smoothstep(.424,1.,soft));
  // Premultiplied over. Extra light cannot darken an already white sky.
  vec3 scatter=glow*tone*(1.-gas.rgb)*(.64+.36*gas.a);
  gl_FragColor=vec4(gas.rgb+scatter,gas.a);
}
