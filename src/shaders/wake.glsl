// Local coordinates in mouth radii. The travelling compression front
// splits around the emerging head and leaves a diverging wake behind it.
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
float mound(float d){
  float a=max(0.,1.-d*d);
  return a*a;
}
float heave(vec2 q){
  float t=course.z, surf=course.w;
  float aft=max(-q.y,0.);
  float side=abs(q.x+.13*sin(1.85*q.y+t)*min(1.,aft));
  float pulse=sin(5.*q.y+t*4.2+q.x*3.);
  float wedge=.54+.31*aft+.51*surf+.059*pulse;
  float wake=mound((side-wedge)*1.05)*mound((q.y+1.78)*.296);
  float swell=mound(q.y*.65)*mound(side*.54);
  float shoulder=mound((side-1.22)*1.15)*mound((q.y+.24)*.73);
  float surge=(.67+.056*pulse)*(1.-surf)*swell;
  surge+=(.23+.055*pulse)*wake+(.03+.21*surf)*shoulder;
  return surge*(1.+.14*sin(q.x*7.+t*2.+q.y*4.)+.07*sin(q.x*13.-q.y*8.-t*5.));
}
void disturb(inout vec3 p,inout vec3 n){
  if(eruption.y<=0.)return;
  vec2 axis=course.xy, across=vec2(-axis.y,axis.x);
  vec2 delta=(p.xz-maw.xz)/maw.w;
  vec2 q=vec2(dot(delta,across),dot(delta,axis));
  if(abs(q.x)>3.6||q.y>1.8||q.y< -5.3)return;
  float rock=texture2D(lightMap,(p.xz-center)/grid.x+.5).b;
  // Leave a footing for a player just outside the path of the mouth.
  float strength=eruption.y*(1.-smoothstep(.0,.12,rock))*smoothstep(.09,.86,length(p.xz-eye.xz)/maw.w);
  float h=heave(q);
  vec2 gradient=vec2(heave(q+vec2(.014,0.)),heave(q+vec2(0.,.014)))-h;
  n.xz-=n.y*(across*gradient.x+axis*gradient.y)*strength/.014;
  p.y+=strength*maw.w*h;
  // Sand falls under the lower lip. Keep the entire gullet clear even
  // when the animal is coming over a rise or swallowing the camera.
  float trench=(1.-smoothstep(.79,1.13,abs(q.x)))*(1.-smoothstep(.08,.75,q.y))*smoothstep(-5.2,-3.9,q.y);
  float floorY=maw.y-maw.w*(.96+max(-q.y,0.)*.43);
  p.y=mix(p.y,min(p.y,floorY),trench*smoothstep(.24,.82,course.w));
}
