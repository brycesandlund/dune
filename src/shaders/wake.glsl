// The same deformation runs on terrain tiles, close ripples and tracks.
// Local coordinates are in mouth radii, with +Y along the charge.
uniform vec2 footPoint;
uniform vec4 footing; // controller's bed offset, slope in X/Z, contact
// Pairs of support point (xz, shift, influence) and tangent (xz).
uniform int supportCount;
uniform vec4 supports[SUPPORT_VECTORS];
varying vec3 upheaval;
float mound(float d){
  float a=max(0.,1.-d*d);
  return a*a;
}
// Scour remaining after a breach. The slope is the analytic derivative
// of the cross section in scour.ts. Newly deposited sand has no wind comb.
uniform int cutCount;
uniform vec4 cuts[CUT_VECTORS];
varying vec2 disturbedBed;
float moundSlope(float x){
  return -4.*x*max(0.,1.-x*x);
}
vec2 settle(inout vec3 p,inout vec3 n){
  vec3 ditch=vec3(0.),bank=vec3(0.);
  float loose=0.,deposit=0.;
  for(int i=0;i<cutCount;i++){
    vec4 a=cuts[2*i], b=cuts[2*i+1];
    vec2 uv=(p.xz-a.xy)*a.z;
    vec2 side=vec2(-b.y,b.x);
    float along=dot(uv,b.xy);
    float tip=along-clamp(along,0.,a.w);
    float across=dot(uv,side);
    if(max(abs(across),abs(tip))>1.75)continue;
    vec2 phase=vec2(2.46,6.14)*along;
    across+=dot(sin(phase),vec2(.072,.026));
    float d=length(vec2(across,tip));
    vec2 grad=(side+dot(cos(phase),vec2(.17712,.15964))*b.xy)*across+b.xy*tip;
    grad*=a.z/max(.0001,d);
    vec3 v=(vec3(d)-vec3(1.07,1.46,0.))*vec3(2.5,6.,.94);
    float h=.564*mound(v.x)+.077*mound(v.y)-mound(v.z);
    float s=1.41*moundSlope(v.x)+.462*moundSlope(v.y)-.94*moundSlope(v.z);
    vec3 profile=vec3(h,grad*s)*b.z;
    if(profile.x<ditch.x)ditch=profile;
    if(profile.x>bank.x)bank=profile;
    loose=max(loose,(1.-smoothstep(.87,1.61,d))*b.w);
    deposit+=h*b.w;
  }
  if(loose<=.0)return vec2(0.);
  float mask=(1.-smoothstep(.0,.12,texture2D(lightMap,(p.xz-center)/grid.x+.5).b))
              *smoothstep(40.,230.,horizonMargin);
  vec3 section=(ditch+bank)*mask;
  p.y+=section.x;
  n.xz-=n.y*section.yz;
  return vec2(loose,clamp(deposit,-1.,1.))*mask;
}
float heave(vec2 q, float t){
  float surf=course.w, aft=max(-q.y,0.);
  float side=abs(q.x+.13*sin(1.85*q.y+t)*min(1.,aft));
  float pulse=sin(5.*q.y+t*4.2+q.x*3.);
  float wedge=.54+.31*aft+.51*surf+.059*pulse;
  float wake=mound((side-wedge)*1.05)*mound((q.y+1.78)*.296);
  float swell=mound(q.y*.65)*mound(side*.54);
  float shoulder=mound((side-1.22)*1.15)*mound((q.y+.24)*.73);
  float surge=(.61+.035*pulse)*(1.-surf)*swell;
  surge+=(.22+.04*pulse)*wake+(.025+.17*surf)*shoulder;
  // A train of lower ridges breaks off the moving bow wave.
  float bow=length(q*vec2(.61,.86))+.035*pulse;
  float crest=bow-.85-.048*sin(q.x*8.+t*1.7);
  float lip=mound(crest*(crest>0.?5.6:2.75))*smoothstep(-.67,.34,q.y);
  surge+=lip*(.13-.054*surf+.025*sin(q.x*17.-t*4.));
  surge+=.043*mound((bow-1.04)*2.16)*(.5+.5*sin(22.*bow-t*4.8));
  // The lower skirt sweeps sideways behind the nose. Overlapping
  // crests break up the wake before it settles back into the dune.
  float edge=side-1.23-.4*aft;
  surge+=surf*mound(edge*1.32)*mound((q.y+.76)*.51)*
         (.049+.03*sin(edge*17.-t*3.6+1.2*pulse));
  // The pressure ridge sheds a pair of outward-running slips. Leave a
  // shallow trough along the path when the two raised banks separate.
  float spill=mound((side-1.32-.34*aft)*1.41)*mound((q.y+.95)*.44);
  float trough=mound(side*1.24)*mound((q.y+2.34)*.52);
  surge+=(.052+.079*surf)*spill-.094*trough;
  float tongue=side-.39*aft-.54-.12*sin(q.y*4.1-t*1.8);
  float fan=mound(tongue*.83)*mound((q.y+.85)*.39);
  float comb=sin(21.*tongue-3.95*t+1.47*pulse);
  surge+=fan*(.038+.023*comb+.017*sin(42.*tongue-t*8.1+comb));
  // Include the slide towards the lip in the surface normals as well.
  float slip=.19*surf*mound(q.x*1.04)*mound(q.y*1.25);
  return surge*(1.+.10*sin(q.x*7.+t*2.+q.y*4.)+.047*sin(q.x*13.-q.y*8.-t*5.))-slip;
}
float collapse(vec2 q, float t){
  float d=length(q);
  float fall=smoothstep(-1.6,-.24,eruption.w);
  float lip=mound((d-1.03)*2.12);
  float flow=d*18.+t*3.9+1.2*sin(q.x*6.+q.y*4.)+.6*sin(q.x*11.-q.y*7.+t);
  float pulse=(d-1.055-.51*eruption.w)*5.55;
  float ring=(.033*mound(pulse)-.021*mound(pulse+1.08))*mound(eruption.w*1.18);
  return ring+lip*(.043+.056*fall+.025*sin(flow))+
      (.005+.009*fall)*sin(flow)*mound(d*.57)-(.029*fall+.028*course.w+.134*smoothstep(.1,1.06,eruption.w))*mound(d*1.03);
}
// Add the independent bow waves, but excavate an overlapping section
// once, to the deepest cut. Restore a single tangent beneath both boots.
void addWave(vec3 p,inout vec3 n,inout float span,inout float heaves,inout vec3 grit){
  if(eruption.y<=0.)return;
  vec2 axis=course.xy, across=vec2(-axis.y,axis.x);
  vec2 delta=(p.xz-maw.xz)/maw.w;
  vec2 q=vec2(dot(delta,across),dot(delta,axis));
  bool vertical=eruption.z>.5;
  if(vertical ? length(q)>2. : (abs(q.x)>3.6||q.y>1.8||q.y< -5.3))return;
  float rock=texture2D(lightMap,(p.xz-center)/grid.x+.5).b;
  float strength=eruption.y*(1.-smoothstep(.0,.12,rock));
  // Don't raise a sky-coloured wall through the distant dust. Bring
  // back the whole wave, including its normals, inside the visible bed.
  strength*=smoothstep(40.,230.,horizonMargin);
  float t=course.z*sqrt(19./maw.w);
  // Break the crest apart with world-anchored patches. The disturbance
  // travels through the sand, leaving the large dune profile in place.
  vec3 clods=texture2D(grain,(p.xz*.26+vec2(.36*t,.18*t))/512.).rgb-.5;
  vec2 warped=q+.048*clods.rg;
  if(!vertical){
    vec2 runner=vec2(abs(q.x)-.48*t,q.y+.55*t);
    vec3 shear=textureLod(grain,(runner*7.2+clods.xy*.36+.5)/512.,0.).rgb-.5;
    warped+=.091*shear.rg;
    clods.b+=shear.b*1.24;
  }
  vec2 e=vec2(.015,0.);
  float h=vertical?collapse(warped,t):heave(warped,t);
  vec2 gradient=vertical?vec2(collapse(warped+e,t),collapse(warped+e.yx,t))-h:
                         vec2(heave(warped+e,t),heave(warped+e.yx,t))-h;
  float loose=vertical ? 1.-smoothstep(1.18,1.93,length(q)) : smoothstep(.001,.094,abs(h));
  if(loose*strength>upheaval.x)upheaval.xy=vec2(loose*strength,h);
  span=max(span,maw.w);
  vec2 slope=(across*gradient.x+axis*gradient.y)*strength/e.x;
  n.xz-=n.y*slope;
  float relief=maw.w*h+min(1.2,maw.w*.035)*loose*clods.b;
  heaves+=strength*relief;
#ifdef DETAIL
  // Air escaping from the bed lifts grain clusters at the player's feet.
  vec2 flow=vertical ? normalize(delta+vec2(.0001)) : -axis;
  vec3 boil=texture2D(grain,(p.xz*10.+flow*t*4.)/512.).rgb-.5;
  float bump=loose*strength*(1.-smoothstep(4.,8.,distance(p.xz,eye.xz)));
  grit+=bump*boil;
#endif
  float bed=p.y+strength*relief;
  if(vertical){
    // Open the surface from the centre out. The lip conceals the edge
    // of the funnel while its floor drops below the inside of the throat.
    float opened=smoothstep(.005,.52,course.w)*smoothstep(-.058,.36,eruption.w);
    float rim=mix(.77,1.,opened);
    float edge=length(q)+.064*clods.r+.047*sin(q.x*8.+q.y*5.+t)*sin(9.*q.y);
    float hole=1.-smoothstep(.46*rim,1.13*rim,edge);
    // Draw the surface down in a shallow cone before the rim breaks.
    // The deeper cavity follows once the front ranks are in view.
    hole*=mix(.12,1.,smoothstep(-.01,.27,eruption.w));
    float floorY=maw.y-maw.w*mix(.95,2.8,1.-smoothstep(.23,.92,length(q)));
    upheaval.z=max(upheaval.z,(bed-floorY)*hole*opened*strength);
  }else{
    // Keep the deep cut behind the leading edge and within the bite.
    float trench=(1.-smoothstep(.65,.96,abs(q.x)))*(1.-smoothstep(-.38,.08,q.y))*smoothstep(-3.12,-1.72,q.y);
    float floorY=maw.y-maw.w*(.96+max(-q.y,0.)*.43);
    upheaval.z=max(upheaval.z,(bed-floorY)*trench*smoothstep(.24,.82,course.w)*strength);
  }
}
bool disturb(inout vec3 p,inout vec3 n){
  upheaval=vec3(0.);
  vec3 warped=n, grit=vec3(0.);
  float span=0., heaves=0.;
  bool nearby=false;
  for(int i=0;i<wormCount;i++){
    loadWorm(i);
    vec2 delta=p.xz-maw.xz;
    if(dot(delta,delta)>42.25*maw.w*maw.w)continue;
    nearby=true;
    addWave(p,warped,span,heaves,grit);
  }
  if(span>0.){
    // Blend local support planes by distance. Two people close together
    // share one unbroken crest, with fine spray still free to roll over it.
    vec2 offset=p.xz-footPoint;
    float contact=footing.w*(1.-smoothstep(1.1,max(4.,.22*span),length(offset)));
    float localDist=.025+dot(offset,offset);
    float sum=contact/(localDist*localDist);
    vec3 plane=vec3(footing.x+dot(offset,footing.yz),footing.yz)*sum;
    for(int j=0;j<supportCount;j++){
      vec4 anchor=supports[2*j];
      vec2 dir=p.xz-anchor.xy;
      float d2=dot(dir,dir);
      float limit=max(4.,.15*span);
      if(d2>limit*limit)continue;
      float strength=anchor.w*(1.-smoothstep(1.25,limit,sqrt(d2)));
      vec2 slope=supports[2*j+1].xy;
      float weight=strength/((.025+d2)*(.025+d2));
      plane+=vec3(anchor.z+dot(slope,dir),slope)*weight;
      sum+=weight;
      contact=max(contact,strength);
    }
    plane/=max(sum,1.e-10);
    upheaval.z*=1.-contact;
    n.xz=mix(warped.xz,n.xz-n.y*plane.yz,contact)+grit.rg*.43;
    p.y+=mix(heaves,plane.x,contact)+grit.b*mix(.058,.019,contact)-upheaval.z;
  }
  return nearby;
}
