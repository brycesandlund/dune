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
uniform vec2 screenSize;
varying vec3 point;
varying vec4 plume;
varying vec2 local;
uniform vec4 wakeTrail[WAKE_SAMPLES];
vec4 launch(float seconds){
  float sampleIndex=seconds/WAKE_INTERVAL;
  int i=int(floor(sampleIndex));
  return mix(wakeTrail[i],wakeTrail[i+1],fract(sampleIndex));
}
// A cross-section of the sand peeled off each shoulder. Evaluate the
// launch conditions at emission time so a crest rolls away on its own
// trajectory, even as the head pitches down or accelerates past it.
void castSand(bool grains){
  bool veil=color.w>5.5;
  float r=maw.w;
  float flank=grains?color.y:position.x;
  float side=grains?sign(color.x-.5):position.z;
  float layer=grains?abs(2.*color.x-1.):color.x;
  float scale=sqrt(r/75.);
  float duration=5.9*scale;
  float u=grains?fract(position.z+course.z/duration):position.y;
  float age=duration*u;
  vec4 vent=launch(age);
  float hit=max(0.,vent.w);
  float strength=smoothstep(-.94,-.25,vent.w);
  float when=(course.z-age)/scale;
  vec2 axis=course.xy, across=side*vec2(-axis.y,axis.x);
  float phase=side*1.7+flank*5.+layer*2.27;
  float lobe=sin(phase+when*1.81)+.55*sin(phase*2.4-when*2.7);
  float broken=sin(phase*4.2+when*3.)*sin(phase*7.-when*4.6);
  float speed=sqrt(9.81*r);
  float force=(.91+.12*lobe+.035*broken+.31*hit)*(.83+.21*sin(flank*3.14159));
  // Near the nose the throw is low and forward. Behind it sand
  // climbs the curved side, then shears off in a steeper arc.
  float nose=1.-smoothstep(.02,.42,flank);
  // A buried head peels sand low across the bow before the full
  // shoulder spray breaks through. Use each packet's own launch time.
  float bow=(1.-strength)*(1.-smoothstep(.18,.63,flank));
  strength+=.81*bow;
  float throwOut=speed*force*(2.04-1.11*layer)*(1.-.72*nose);
  float throwUp=speed*force*(.46+1.06*layer+.08*lobe)*(1.-.55*nose);
  throwUp*=1.-.46*bow;
  float carry=speed*(1.55-2.06*flank+.11*lobe+.83*nose+.17*hit);
  if(grains){
    throwUp*=.68+.76*color.z;
    throwOut*=.64+.79*position.z;
    carry+=speed*.67*(color.z-.5);
  }
  float x=.54+.62*flank+.08*layer+.019*broken-.59*nose;
  float z=.64-1.95*flank+.13*layer-.13*nose+.53*bow;
  vec2 drift=across*throwOut+axis*carry;
  vec2 xz=maw.xz+r*(vent.xy+across*x+axis*z)+drift*age;
  xz.x+=wind*.44*age*age;
  float y=eruption.x+r*(vent.z+.057+.24*flank+.039*lobe+.18*bow)
           +age*(throwUp-4.905*age);
  point=vec3(xz.x,y,xz.y);
  float d=length(point-eye);
  float opacity=eruption.y*strength*smoothstep(.01,.095,u)*(1.-smoothstep(.53,1.,u));
  opacity*=smoothstep(.0,.068,flank)*(1.-smoothstep(.68,1.,flank));
  if(veil){
    // Fine material is arrested by the air and hangs over the heavier
    // grains. Crowd the base, leaving much thinner dust at the crest.
    vec3 look=normalize(eye-point);
    vec3 right=normalize(cross(vec3(0.,1.,0.),look));
    float radius=min(r*(.11+.27*position.z)*(.49+u),d*.28);
    float loft=.32*u*u+.07*color.z;
    point.y+=r*loft;
    point+=radius*(right*position.x+cross(look,right)*position.y);
    local=position.xy;
    plume=vec4(position.z,opacity*.2*smoothstep(.06,.59,d/r),0.,u);
  }else if(grains){
    vec3 vel=vec3(drift.x,throwUp-9.81*age,drift.y);
    vec3 right=normalize(cross(vel,eye-point));
    float width=scale*(.052+.116*position.z*position.z);
    float pixel=max(.003,d/screenSize.y);
    opacity*=min(1.,width/pixel)*smoothstep(.8,4.,d);
    point+=position.x*right*max(width,pixel*.63)+position.y*vel*.008;
    local=position.xy;
    plume=vec4(position.z,opacity,1.,u);
  }else{
    // Texture coordinates travel with the released material, not
    // with the worm or camera. Feather the near plane on a fly-through.
    local=vec2(flank*11.+layer*34.+side*19.,when);
    plume=vec4(layer,opacity,3.,u);
  }
  gl_Position=worldViewProjection*vec4(point,1.);
}
// A porous sheet spilling down from the upper lip. Neighbouring streams
// leave together, then accelerate and separate as they fall.
void shedSand(){
  float r=maw.w, side=position.z, u=position.y;
  float t=course.z*sqrt(19./r);
  float a=position.x*1.89;
  float start=t-1.85*u;
  float f=sin(a*11.+side*7.+start*.83)+.54*cos(a*23.-start*2.3)+.28*sin(a*53.+start*.94);
  float launch=.885+.024*f;
  float radius=launch-.22*u*u;
  float lateral=radius*sin(a)+.049*sin(a*5.+start)*u;
  float y=radius*cos(a)-u*u*(.92+.18*f)+.028*sin(a*13.+t);
  float ahead=.008+u*(.33+.053*f)-.14*u*u;
  vec2 axis=course.xy;
  vec2 xz=axis*ahead+side*vec2(-axis.y,axis.x)*lateral;
  xz.x+=wind*.058*u*u;
  point=maw.xyz+r*vec3(xz.x,y,xz.y);
  float opacity=eruption.y*smoothstep(.23,.85,course.w);
  opacity*=smoothstep(.04,.21,u)*(1.-smoothstep(.28,.89,u));
  opacity*=smoothstep(0.,.07,a)*(1.-smoothstep(1.45,1.89,a));
  opacity*=.22+.68*smoothstep(-.73,1.27,f);
  local=vec2(a*side*14.,start*4.);
  plume=vec4(f,opacity,4.,u);
  gl_Position=worldViewProjection*vec4(point,1.);
}

void placeSand(){
  float r=maw.w, t=course.z*sqrt(19./r), surf=course.w;
  vec2 axis=course.xy, across=vec2(-axis.y,axis.x);
  float seed=position.z;
  float side=color.x<.5?-1.:1.;
  if(color.w>3.5){
    if(eruption.z>.5 || surf<.01){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    if(color.w>6.5)shedSand();
    else castSand(color.w>4.5);
    return;
  }
  bool sheet=color.w==3.;
  bool fine=color.w==2., trail=color.w<.5;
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
    if(!fine && !sheet){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float life=(1.1+color.y*1.65)*mix(.54,1.,sqrt(r/75.));
    cycle=fract(seed+course.z/life);
    vec4 source=launch(cycle*life);
    float spread=abs(2.*color.x-1.);
    float path=mix(spread,.67+.33*spread,1.+min(source.w,0.))+cycle*(.53+.86*color.z);
    height=source.z+4.*cycle*(1.-cycle)*(.32+1.28*spray+.48*abs(source.w));
    offset=.61*source.xy+across*(side*path)+axis*(.19+.49*color.z);
    opacity=smoothstep(0.,.18,cycle)*(1.-smoothstep(.45,1.,cycle))*.52;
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
      size*=.85;
      float a=(color.x-.5)*4.2;
      float spill=sin(a*9.+t*.92)+.67*sin(a*17.-t*1.5)+.32*cos(a*33.+t*2.7);
      offset=across*((.98-.22*cycle*cycle)*sin(a)+.13*(color.z-.5))+axis*(.11+.24*cycle);
      height=(maw.y-eruption.x)/r+.98*cos(a)+.09*color.y-.91*cycle*cycle;
      opacity=sin(3.14159*cycle)*(.21+.37*smoothstep(-.36,1.35,spill))*smoothstep(.12,.61,surf);
      // Leave sand cascading off the crown while the head sinks back.
      offset+=launch(cycle*.54).xy*.31;
    }
  }
  if(fine){
    size=(.001+.005*pow(color.z,4.))*sqrt(19./r);
    opacity*=1.63;
  }else{
    offset.x+=wind*cycle*cycle*(sheet?.052:.51);
    height+=.06;
  }
  vec2 xz=maw.xz+r*offset;
  vec3 origin=vec3(xz.x,eruption.x+r*height,xz.y);
  // Resolve the last few metres into short, independent bursts of grit.
  // Tile launch sites in world space. The grains follow ballistic arcs
  // even when the wind is still or the player runs across the wake.
  if(fine && seed<(eruption.z>.5?.32:.43)){
    float flight=.39+1.24*color.z;
    float u=fract(course.z/flight+position.z*9.);
    vec2 launch=mod(color.xy*16.-eye.xz+8.,16.)-8.;
    vec2 q=(eye.xz+launch-maw.xz)/r;
    float aft=clamp(-dot(q,axis),0.,2.8);
    float close=1.-smoothstep(1.4,2.56,length(q+axis*aft));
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
    if(eruption.z<.5)radius*=1.26;
    vec3 right=normalize(cross(vec3(0.,1.,0.),eye-origin+vec3(.0001)));
    point=origin+radius*(right*position.x+vec3(0.,position.y*(1.+abs(2.*u-1.)),0.));
    local=position.xy;
    plume=vec4(seed*3.,alpha,1.,u);
    gl_Position=worldViewProjection*vec4(point,1.);
    return;
  }
  float distanceR=length(eye-origin)/r;
  float alpha=opacity*eruption.y*smoothstep(.11,.78,distanceR);
  size=min(size,.32*distanceR)*step(.003,alpha);
  vec3 look=normalize(eye-origin);
  vec3 right=normalize(cross(vec3(0.,1.,0.),look));
  vec3 up=cross(look,right);
  vec2 skew=position.xy;
  if(sheet){
    skew.x*=.62;
    skew.y*=eruption.z>.5?1.85:1.22;
    skew.x+=.2*(seed-.5)*skew.y;
    if(eruption.z>.5)up=normalize(vec3(.56*normalize(offset).x,1.,.56*normalize(offset).y));
  }else if(fine){
    skew.x+=(seed-.5)*1.57*skew.y;
    skew.y*=1.+color.y;
  }else{
    skew.x+=.28*skew.y*sin(seed*41.);
    skew.y*=.82+.29*seed;
  }
  point=origin+size*r*(right*skew.x+up*skew.y);
  local=position.xy;
  plume=vec4(seed,alpha,sheet?2.:(fine?1.:0.),cycle);
  gl_Position=worldViewProjection*vec4(point,1.);
}

// Babylon appends the WebGPU Y correction at the end of main.
void main(){
  placeSand();
}
