precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
uniform vec3 eye;
uniform float wind;
uniform float groundLevel;
varying vec3 point;
varying vec4 plume;
varying vec2 local;
uniform vec4 wakeTrail[WAKE_SAMPLES];
vec4 launch(float seconds){
  float sampleIndex=seconds*4.;
  int i=int(floor(sampleIndex));
  return mix(wakeTrail[i],wakeTrail[i+1],fract(sampleIndex));
}
void main(){
  float r=maw.w, t=course.z*sqrt(19./r), surf=course.w;
  vec2 axis=course.xy, across=vec2(-axis.y,axis.x);
  float seed=position.z;
  float side=color.x<.5?-1.:1.;
  bool mantle=color.w>5.5;
  bool fan=color.w>3.5 && !mantle;
  if((fan || mantle) && (eruption.z>.5 || surf<.01)){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  bool sheet=color.w>2.5 && !fan;
  bool fine=color.w==2. || color.w==5., trail=color.w<.5;
  float rate=fine?.52+.45*color.y:(trail?.125:.23)+.19*color.z;
  float cycle=fract(seed+t*rate);
  float arc=4.*cycle*(1.-cycle);
  float height;
  vec2 offset;
  float size=(.22+.55*color.y)*(.56+cycle);
  float opacity=sin(3.14159*cycle)*.49;
  float spray=color.y*color.y;
  if(eruption.z>.5){
    // Sand vents through the crust, then tumbles down the inside of
    // the moving lip. The outer ring continues to eject dust upwards.
    float a=6.2831853*color.x;
    vec2 direction=vec2(cos(a),sin(a));
    float burst=smoothstep(-4.,-.3,eruption.w);
    float rim=.87+.13*sin(a*7.+t*.48)+.32*(color.z-.5);
    float radial=rim+cycle*(.08+.39*color.z);
    height=(.04+.34*burst)*arc*(.24+spray*1.3);
    if(trail){
      height+=.26*arc*burst;
      radial-=.24*burst;
      size*=.47;
    }else if(color.z<.59){
      radial=(.46+color.z)*(.99-.55*cycle*cycle);
      height=height*.35-cycle*cycle*.92*surf;
      size*=.21;
      opacity*=.52;
    }else size*=.29;
    if(fine)height*=1.42;
    offset=direction*radial;
    opacity*=.4+.75*burst;
  }else{
    // The suspended wake rolls up well behind the moving head. Its
    // oldest eddies mark the actual path, including turns before lock.
    float span=sqrt(r/74.);
    float life=trail?3.9+2.*color.z:1.9+1.6*seed;
    if(fine)life=1.1+color.y*1.65;
    if(fan)life=.74+1.72*color.y;
    life*=mix(.54,1.,span);
    cycle=fract(seed+course.z/life);
    float age=cycle*life;
    arc=4.*cycle*(1.-cycle);
    vec4 source=launch(age);
    float spread=abs(2.*color.x-1.);
    float jet=.94+.22*sin(11.*color.x+1.25*t)+.19*cos(23.*color.x-.73*t);
    float burst=max(0.,source.w);
    float buried=max(0.,-source.w);
    float pulse=course.z-age;
    float current=.37*sin(pulse*1.9+color.z)+.21*sin(.82*pulse-2.*color.y);
    float billow=.5+.5*sin(1.69*pulse+1.88*side+3.*color.x);
    float pitch=.72+.48*billow;
    float fade=smoothstep(0.,.18,cycle)*(1.-smoothstep(.45,1.,cycle));
    float path=spread*(1.-.67*surf)+.67*surf;
    float push=.68+1.12*color.z;
    height=arc*(.29+1.55*spray)*jet;
    size=(.24+.58*color.y)*(.59+cycle);
    opacity=fade*.52;
    float lead=.19;
    if(trail){
      // A high crown is visible over intervening dunes long before the
      // head clears them. Stronger jets shed a second, lower billow.
      path=spread*(1.+.34*cycle)+.65*cycle*push+(.5-seed)*1.48+side*current;
      height*=pitch*(1.07+1.58*span*buried);
      height+=.45*cycle+.69*burst*arc;
      size*=1.13+.46*span;
      opacity*=.99;
      lead=-1.4*color.z;
    }else if(fan){
      // A heavy, coherent fan breaks outward from each cheek. The
      // fastest clumps overshoot the fine dust, then rain down behind.
      float rib=sin(color.x*29.+floor(course.z/life+seed)*2.1);
      float power=(.8+.16*rib+.88*burst)*(.37+.73*color.z)*pitch;
      path=.47+.34*spread+power*cycle*(1.15+.62*color.y);
      height=.074+arc*power*(.19+1.14*color.y*color.y)-.12*cycle;
      lead=.27+.22*spread+.47*cycle;
      opacity=fade*(.76+.24*burst)*smoothstep(.01,.54,surf);
      size=(.067+.147*color.z)*(.62+.77*cycle);
      if(fine){
        path+=.55*cycle;
        height+=.35*arc;
      }
    }else if(seed<.36){
      // Dense leading skirt bulldozed ahead of the jaw.
      path+=cycle*push*.69;
      lead=.49+.59*cycle;
      height*=.32;
      size*=.57;
      opacity*=1.1;
    }else{
      path+=cycle*push*.78+side*current*.49;
      height+=(.54*buried+.48*burst)*arc;
      size*=.83;
    }
    if(fine){
      height*=1.16;
      lead+=.49*color.z;
    }
    offset=source.xy+across*(side*path)+axis*lead;
    height+=source.z;
    // The front pair of spouts carry part of the wave forward.
    if(!trail && !fan)offset-=.52*source.xy;
  }
  if(mantle){
    // Sand rolls around the emerging lip and peels off. A darker roll
    // comes forward from the crushed bed as the head ploughs back in.
    float x=2.*color.x-1.;
    bool crown=seed<.41;
    float life=(.78+color.z*1.39)*sqrt(r/52.);
    cycle=fract(seed+course.z/life);
    vec4 source=launch(cycle*life);
    float hit=max(0.,source.w);
    float extent=sqrt(max(0.,1.-x*x));
    float rise=sin(3.14159*cycle);
    float spray=.16+.55*color.z;
    float wall=(maw.y-eruption.x)/r;
    float path=x*(.82+.28*cycle)+.16*(color.y-.5);
    float lead=.15+.24*cycle;
    if(crown){
      height=wall+extent*(.8+.24*color.y)+.16*rise-.73*cycle*cycle;
      opacity=rise*.54*(1.-.51*smoothstep(.25,.67,wall));
      lead+=.19*(color.z-.5);
    }else{
      height=.035+.09*color.y+rise*spray*(.81+.48*hit)-.32*cycle;
      height+=.21*(1.-extent);
      opacity=rise*(.43+.55*hit+.27*abs(x))*(1.-smoothstep(.07,.65,wall));
      lead+=.22*cycle*color.y;
    }
    size=(.093+.23*color.y)*(.7+.75*cycle);
    offset=across*path+axis*lead+source.xy*(crown?.26:.42);
    opacity*=smoothstep(.21,.63,surf);
  }
  if(sheet){
    // Persistent streaks of collapsing sand at the rim. Their centre
    // moves inwards while the denser end falls away into the mouth.
    cycle=fract(seed+t*(.49+.22*color.z));
    size=.044+.12*color.z;
    if(eruption.z>.5){
      float a=color.x*6.2831853;
      float extent=mix(.43,1.,smoothstep(.03,.68,surf));
      float rim=extent*(.75+.32*color.y+.047*sin(8.*a+t*.5));
      offset=vec2(cos(a),sin(a))*(rim-.44*cycle*cycle);
      height=.058+.16*color.z+.21*surf-.97*cycle*cycle;
      opacity=sin(3.14159*cycle)*.56*smoothstep(-3.5,-1.7,eruption.w);
    }else{
      float a=(color.x-.5)*3.78;
      offset=across*(.96*sin(a)+.17*(color.z-.5))+axis*(.05+.25*cycle);
      height=(maw.y-eruption.x)/r+.98*cos(a)+.09*color.y-1.24*cycle*cycle;
      opacity=sin(3.14159*cycle)*(.69-.33*surf)*smoothstep(.12,.61,surf);
      // Leave sand cascading off the crown while the head sinks back.
      offset+=launch(cycle*.54).xy*.5;
    }
  }
  if(fine){
    size=(.001+.005*pow(color.z,4.))*sqrt(19./r);
    opacity*=1.63;
  }else{
    offset.x+=wind*cycle*cycle*.51;
    height+=.06;
  }
  vec2 xz=maw.xz+r*offset;
  vec3 origin=vec3(xz.x,eruption.x+r*height,xz.y);
  // Resolve the last few metres into short, independent bursts of grit.
  // Tile launch sites in world space. The grains follow ballistic arcs
  // even when the wind is still or the player runs across the wake.
  if(color.w==2. && seed<.32){
    float flight=.39+1.24*color.z;
    float u=fract(course.z/flight+position.z*9.);
    vec2 launch=mod(color.xy*16.-eye.xz+8.,16.)-8.;
    vec2 q=(eye.xz+launch-maw.xz)/r;
    float aft=clamp(-dot(q,axis),0.,2.8);
    float close=1.-smoothstep(1.3,2.15,length(q+axis*aft));
    vec2 thrust=axis*.46+across*sign(dot(q,across));
    if(eruption.z>.5){
      close=(1.-smoothstep(1.,1.43,length(q)))*smoothstep(-6.,-1.6,eruption.w);
      thrust=-normalize(q+vec2(.0001));
    }
    float h=4.9*flight*flight*u*(1.-u);
    vec2 shift=launch+thrust*u*flight+vec2(wind*u*u,0.);
    origin=vec3(eye.x+shift.x,groundLevel+h,eye.z+shift.y);
    float near=length(origin-eye);
    float visibility=smoothstep(.45,1.7,near)*(1.-smoothstep(4.2,7.,length(launch)));
    float alpha=close*visibility*eruption.y*.69*4.*u*(1.-u);
    float radius=(.002+.012*color.x*color.x)*step(.003,alpha);
    vec3 right=normalize(cross(vec3(0.,1.,0.),eye-origin+vec3(.0001)));
    point=origin+radius*(right*position.x+vec3(0.,position.y*(1.+abs(2.*u-1.)),0.));
    local=position.xy;
    plume=vec4(seed*3.,alpha,1.,u);
    gl_Position=worldViewProjection*vec4(point,1.);
    return;
  }
  float distanceR=length(eye-origin)/r;
  float alpha=opacity*eruption.y*smoothstep(.11,(fan||mantle)?.42:.78,distanceR);
  if(trail && eruption.z<.5)alpha*=1.-.58*smoothstep(2.5,4.9,height);
  size=min(size,.32*distanceR)*step(.003,alpha);
  vec3 look=normalize(eye-origin);
  vec3 right=normalize(cross(vec3(0.,1.,0.),look));
  vec3 up=cross(look,right);
  vec2 skew=position.xy;
  if(sheet){
    skew.x*=.62;
    skew.y*=1.85;
    skew.x+=.2*(seed-.5)*skew.y;
    if(eruption.z>.5)up=normalize(vec3(.56*normalize(offset).x,1.,.56*normalize(offset).y));
  }else if(fan){
    // Orient ragged spray along the outward, then downward trajectory.
    vec3 flight=vec3(across.x*side,(1.6-3.2*cycle)*(.37+1.16*color.y),across.y*side);
    up=normalize(flight+.17*up);
    right=normalize(cross(up,look));
    skew.x*=.72;
    skew.y*=fine?2.36:1.18+.61*color.y;
  }else if(fine){
    skew.x+=(seed-.5)*1.57*skew.y;
    skew.y*=1.+color.y;
  }else{
    skew.x+=.28*skew.y*sin(seed*41.);
    skew.y*=.82+.29*seed;
  }
  point=origin+size*r*(right*skew.x+up*skew.y);
  local=position.xy;
  plume=vec4(seed,alpha,sheet?2.:(fine?1.:(fan?3.:0.)),cycle);
  gl_Position=worldViewProjection*vec4(point,1.);
}
