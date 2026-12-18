// The same sun-aligned optical depth lights the suspended dust, the
// moving sheets of sand and the surfaces below. Units are mouth radii.
precision highp sampler3D;
#include<dustChannels>
float dustDepth(vec3 relative){
  vec3 right=length(sun.xz)>.00001?normalize(vec3(sun.z,0.,-sun.x)):vec3(1.,0.,0.);
  vec3 up=cross(sun,right);
  vec3 p=vec3(dot(relative,right),dot(relative,up),-dot(relative,sun));
  // Fade the edges of the moving grid. Rays leaving the far face
  // keep casting their shadows down-sun, especially at dawn.
  float edge=max(abs(p.x),abs(p.y));
  float fade=(1.-smoothstep(5.1,6.1,edge))*smoothstep(-6.1,-5.1,p.z);
  vec3 uvw=(p*DUST_SCALE+.5)/DUST_RESOLUTION+.5;
  return densityAt(uvw)*5.1*fade;
}
float dustShade(vec3 pos){
  if(eruption.z>.5 || eruption.y<=0.)return 0.;
  vec3 v=(pos-vec3(maw.x,eruption.x,maw.z))/maw.w;
  float fade=1.-smoothstep(6.,10.,length(v));
  if(fade<=0.)return 0.;
  return (1.-exp(-.84*dustDepth(v)))*fade;
}

// From a high ridge the plume can be seen kilometres beyond the last
// detailed dune. Continue its shadow onto the hazy bed at the launch
// elevation. Both passes must agree where the last tiles meet the sky.
#ifdef TERRAIN_WORMS
float distantPlume(vec3 rd){
  if(eruption.y<=0. || eruption.z>.5)return 1.;
  float d=(eye.y-eruption.x)/(-rd.y);
  if(d<720.)return 1.;
  vec3 bed=eye+rd*d;
  float radius=length(bed.xz-maw.xz)/maw.w;
  if(radius>=4.)return 1.;
  float edge=1.-smoothstep(1.5,4.,radius);
  float contact=1.-smoothstep(.1,1.65,radius);
  float shadow=.38*dustShade(bed)+.24*contact*eruption.y;
  float visibility=smoothstep(.005,.06,-rd.y)*smoothstep(720.,1020.,d)*exp(-.00056*d);
  return 1.-shadow*visibility*edge;
}

float distantDustShade(vec3 rd){
  if(rd.y>=-.001 || wormCount==0)return 1.;
  int previous=wormSlot;
  float light=1.;
  for(int i=0;i<wormCount;i++){
    loadWorm(i);
    light*=distantPlume(rd);
  }
  loadWorm(previous);
  return light;
}
#endif

// Match the bend of the body in leviathan.vert. Keep displaced sand and
// airborne dust out of the throat without cutting a hole through the wake.
float throatMask(vec3 pos){
  if(course.w<=.0 || eruption.z>.5 || eruption.y<=0.)return 0.;
  vec3 q=(pos-maw.xyz)/maw.w;
  float d=-dot(q.xz,course.xy);
  if(d<-.11 || d>4.7)return 0.;
  float t=course.z*sqrt(19./maw.w);
  float x=dot(q.xz,vec2(-course.y,course.x))-.66*smoothstep(.35,4.,d)*sin(d*.88-1.1*t);
  float y=q.y+d*(.05+.36*smoothstep(.32,4.,d));
  float core=1.-smoothstep(.73,1.04,length(vec2(x,y)));
  return core*smoothstep(-.11,.15,d)*(1.-smoothstep(4.,4.7,d))*smoothstep(.03,.44,course.w);
}
