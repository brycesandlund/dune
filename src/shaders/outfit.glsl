varying vec3 surfaceNormal;
varying vec4 dye;
varying vec2 cloth;
uniform float suited;
uniform vec3 robeDye;
uniform vec4 joints[18];
// Soft occlusion from the head, torso and limbs. Fade at the surface
// facing the light to keep a limb from shadowing its own lit side.
float blocker(int a, int b, float radius){
  vec3 v=joints[a].xyz-point;
  vec3 d=joints[b].xyz-joints[a].xyz;
  vec3 span=d-sun*dot(d,sun);
  vec3 hit=v+d*sat(-dot(span,v)/max(.00001,dot(span,span)));
  float depth=dot(hit,sun);
  float penumbra=.012+.056*max(0.,depth);
  float separation=length(hit-sun*depth);
  return smoothstep(radius*.52,radius*1.26,depth)*
         (1.-smoothstep(radius-penumbra,radius+penumbra,separation));
}
// Narrow woven braid along the two open fronts and at the sleeve hems.
// All coordinates are in metres so the yarn keeps the same scale in motion.
vec3 braid(vec3 base,float along,float edge,float aa){
  float band=1.-smoothstep(.017-aa,.017+aa,abs(edge-.018));
  float cord=1.-smoothstep(.0012-aa,.0012+aa,abs(abs(edge-.018)-.012));
  float lozenge=abs(fract(along/.019)-.5)*.016+abs(edge-.018);
  float thread=1.-smoothstep(.0011-aa,.0011+aa,abs(lozenge-.006));
  vec3 umber=vec3(.248,.167,.109),flax=vec3(.89,.708,.421);
  vec3 brocade=mix(umber,flax,.85*cord+.62*thread);
  return mix(base,brocade,band);
}
void main(){
  vec3 rd=normalize(point-eye);
  vec3 n=normalize(surfaceNormal);
  float hide=step(.5,dye.w);
  vec3 fibreColour=dye.rgb;
  float aa=max(.00028,.6*max(fwidth(cloth.x),fwidth(cloth.y)));
  float yarn=noise(cloth*vec2(336.,720.))-.5;
  if(dye.w< -2.5){
    bool robe=dye.w< -3.5;
    float edge=robe?abs(cloth.x)-.064:cloth.y+.504;
    float along=robe?cloth.y:cloth.x;
    edge+=.00085*yarn;
    vec3 base=robeDye;
    if(robe){
      vec3 linen=vec3(.912,.846,.702);
      base=mix(linen,base,smoothstep(-.002-aa,-.002+aa,edge));
      base*=1.-.34*(1.-smoothstep(.0,.019,abs(edge+.003)));
    }
    float selvedge=1.-smoothstep(.0008-aa,.0008+aa,abs(edge-.041));
    vec3 panel=braid(base,along,edge,aa);
    fibreColour=dye.rgb*panel*(1.+.15*yarn-.38*selvedge);
  }
  vec4 fibre=texture2D(grain,cloth*1.64);
  float wear=clouds(cloth*74.)-.5;
  float nap=clouds(cloth*314.)-.5;
  vec2 threads=cloth*vec2(410.,570.);
  vec2 weave=cos(threads*6.28318)*(1.-smoothstep(vec2(.13),vec2(.49),fwidth(threads)));
  float linen=dot(weave,vec2(.025,.036))*(1.-hide);
  float rough=1.+.21*wear+.27*nap+.18*(fibre.b-.5)+linen;
  n=normalize(n+.095*(fibre.rgb-.5));
  float diffuse=sat((dot(n,sun)+.13)*.885);
  float light=skyLight.z*stormBeam(point)*visibility(point.xz);
  float shade=max(blocker(1,2,.151),blocker(3,3,.115));
  for(int k=4;k<18;k+=7){
    shade=max(shade,blocker(1,k,.084));
    shade=max(shade,blocker(k+3,k+4,.08));
    shade=max(shade,blocker(k+4,k+5,.066));
  }
  light*=1.-.91*shade;
  float edge=pow(sat(1.-abs(dot(n,rd))),4.);
  float gloss=pow(sat(dot(reflect(rd,n),sun)),mix(12.,53.,hide));
  vec3 fill=vec3(.40,.398,.364)+vec3(.065,.082,.109)*n.y;
  vec3 key=vec3(.75,.642,.49)*light;
  // Preserve the leather and brass while cooling the woven jacket.
  fibreColour*=mix(vec3(1.),vec3(.89,.984,1.052),suited*(1.-hide));
  vec3 col=fibreColour*rough*(fill+key*diffuse);
  col+=edge*(.044+.075*diffuse)*vec3(1.,.94,.83);
  col+=key*gloss*(.038+.106*hide);
  // Keep the subdued leather and dyed yarns distinct in shade.
  vec3 graded=finish(insideLight(surfaceLight(col),fibreColour,n));
  graded+=(1.-skyLight.x)*(.18+.12*hide)*(col-vec3(dot(col,vec3(.3,.6,.1))));
  gl_FragColor=vec4(graded+fieldLight(n,rd),1.);
}
