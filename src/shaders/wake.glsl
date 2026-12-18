// The same deformation runs on terrain tiles, close ripples and tracks.
// Local coordinates are in mouth radii, with +Y along the charge.
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption; // surface level, envelope, vertical strike, seconds from impact
varying vec3 upheaval;
float mound(float d){
  float a=max(0.,1.-d*d);
  return a*a;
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
  return surge*(1.+.10*sin(q.x*7.+t*2.+q.y*4.)+.047*sin(q.x*13.-q.y*8.-t*5.));
}
float collapse(vec2 q, float t){
  float d=length(q);
  float fall=smoothstep(-4.,-.9,eruption.w);
  float lip=mound((d-1.03)*2.12);
  float flow=d*18.+t*3.9+1.2*sin(q.x*6.+q.y*4.)+.6*sin(q.x*11.-q.y*7.+t);
  return lip*(.043+.056*fall+.025*sin(flow))+
      (.005+.009*fall)*sin(flow)*mound(d*.57)-.072*fall*mound(d*1.03);
}
void disturb(inout vec3 p,inout vec3 n){
  upheaval=vec3(0.);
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
  vec2 e=vec2(.015,0.);
  float h=vertical?collapse(warped,t):heave(warped,t);
  vec2 gradient=vertical?vec2(collapse(warped+e,t),collapse(warped+e.yx,t))-h:
                         vec2(heave(warped+e,t),heave(warped+e.yx,t))-h;
  float loose=vertical ? 1.-smoothstep(1.18,1.93,length(q)) : smoothstep(.001,.094,h);
  upheaval.xy=vec2(loose*strength,h);
  float footing=smoothstep(.04,vertical?.36:.68,length(p.xz-eye.xz)/maw.w);
  float relief=strength*footing;
  n.xz-=n.y*(across*gradient.x+axis*gradient.y)*relief/e.x;
  p.y+=relief*(maw.w*h+min(1.2,maw.w*.035)*loose*clods.b);
#ifdef DETAIL
  // Air escaping from the bed lifts grain clusters at the player's feet.
  vec2 flow=vertical ? normalize(delta+vec2(.0001)) : -axis;
  vec3 boil=texture2D(grain,(p.xz*10.+flow*t*4.)/512.).rgb-.5;
  float bump=upheaval.x*(1.-smoothstep(4.,8.,distance(p.xz,eye.xz)));
  p.y+=bump*boil.b*.058;
  n.xz+=bump*boil.rg*.43;
#endif
  float bed=p.y;
  if(vertical){
    // Open the surface from the centre out. The lip conceals the edge
    // of the funnel while its floor drops below the inside of the throat.
    float opened=smoothstep(.005,.52,course.w);
    float rim=mix(.77,1.,opened);
    float edge=length(q)+.064*clods.r+.047*sin(q.x*8.+q.y*5.+t)*sin(9.*q.y);
    float hole=1.-smoothstep(.46*rim,1.13*rim,edge);
    float floorY=maw.y-maw.w*mix(.95,2.8,1.-smoothstep(.23,.92,length(q)));
    p.y=mix(p.y,min(p.y,floorY),hole*opened);
  }else{
    float trench=(1.-smoothstep(.79,1.13,abs(q.x)))*(1.-smoothstep(.08,.75,q.y))*smoothstep(-3.12,-1.72,q.y);
    float floorY=maw.y-maw.w*(.96+max(-q.y,0.)*.43);
    p.y=mix(p.y,min(p.y,floorY),trench*smoothstep(.24,.82,course.w));
  }
  upheaval.z=bed-p.y;
}
