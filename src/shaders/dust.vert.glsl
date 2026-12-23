precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;
uniform mat4 worldViewProjection;
uniform vec3 eye;
uniform vec2 center;
uniform float altitude;
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
uniform float wind;
uniform float gust;
uniform vec4 sandstorm;
uniform vec4 scorch;
uniform vec2 pulse;
uniform vec2 grid;
uniform sampler2D lightMap;
varying float spice;
uniform vec3 rightDir;
uniform float clockTime;
varying vec3 point;
varying vec2 local;
varying float strength;
varying float seed;
varying float squall;
void main(){
  spice=0.;
  squall=0.;
  seed=normal.z;
  float t=fract(clockTime*.115+seed);
  local=uv;
  vec3 shift=vec3(t*9.-1.,.3+t*.65,t*1.5);
  point=position+shift+(rightDir*uv.x+vec3(0.,uv.y*.21,0.))*normal.x;
  float d=length(point-eye);
  strength=normal.y*(1.-abs(t*2.-1.))*smoothstep(1.,9.,d)*(1.-smoothstep(92.,265.,d));
  if(normal.y<0.){
    // Broad, overlapping veils rise together as the gust reaches each
    // part of the bed. The front travels in the same direction as the grains.
    spice=-normal.y;
    float front=sin(dot(position.xz,vec2(.077,.018))-clockTime*.55);
    float suspension=smoothstep(.35,1.28,wind*(gust+.14*front));
    t=fract(clockTime*(.067+.027*seed)+seed);
    float lift=sin(t*3.141593);
    float width=normal.x*1.9;
    float height=(1.+2.2*suspension)*(.58+.66*seed);
    shift=vec3(29.*t-4.,.22+lift*height,6.*t+sin(seed*52.+t*4.));
    vec3 origin=position+shift;
    point=origin+rightDir*uv.x*width+vec3(0.,uv.y*(1.3+height),0.);
    float range=length(origin-eye);
    strength=spice*lift*lift*(.06+.94*suspension)*smoothstep(4.,19.,range)
             *(1.-smoothstep(160.,400.,range));
    if(strength==0.||wind==0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  }else if(normal.x<0.){
    vec3 bounds=vec3(19.,6.,19.);
    vec3 flow=vec3(clockTime*(2.4+seed*2.),sin(clockTime*2.+seed*52.)*.13,clockTime*.72);
    // Interleave two grain populations. Both move in world space and
    // wrap locally. Fade between them at each grain's actual location.
    bool driven=normal.x< -1.5;
    vec3 velocity=vec3(4.+seed*7.,normal.y*1.8-.9,-13.-seed*9.);
    // A short lateral blast reuses the suspended grain pool. Compute
    // passage at each grain and push it away from the strike centre.
    float blow=0.;
    bool surge=pulse.y<.5 && scorch.z>0. && scorch.w<.93;
    if(driven){
      float z=(sandstorm.w>900.?dot(eye.xz,vec2(-.98366661,-.18)):eye.xz.y)-sandstorm.x;
      float time=sandstorm.z;
      if(surge){
        vec2 delta=eye.xz-scorch.xy;
        float distance=length(delta);
        float gap=pulse.x*scorch.z-distance;
        blow=smoothstep(-40.,130.,gap)*(1.-smoothstep(360.,1040.,gap));
        if(blow>0.){
          vec2 dir=delta/max(1.,distance);
          velocity.xz=(22.+19.*seed)*dir+vec2(-dir.y,dir.x)*(normal.y-.5)*12.;
          velocity.y=normal.y*4.6-1.7;
          time=scorch.w*28.;
        }
      }
      if(blow<=0.&&(z< -270.||z>sandstorm.y+270.)){gl_Position=vec4(2.,2.,2.,1.);return;}
      flow=velocity*time;
      flow.y+=.42*sin(1.61*time+seed*39.);
      bounds=vec3(14.,5.,14.);
    }
    // Airborne flecks only follow a camera within blowing sand. A high
    // relay can cross a storm's footprint far above the actual front.
    float high=driven?smoothstep(sandstorm.w*.64,sandstorm.w+112.,eye.y):smoothstep(33.,178.,altitude);
    if(high>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 q=mod(position*bounds+flow-eye,bounds)-bounds*.5;
    float deep=(sandstorm.w>900.?dot((eye.xz+q.xz),vec2(-.98366661,-.18)):(eye.xz+q.xz).y)-sandstorm.x;
    float rush=smoothstep(-245.,30.,min(deep,sandstorm.y-deep));
    if(blow>0.)rush=max(rush,blow*smoothstep(-16.,11.,pulse.x*scorch.z-length(eye.xz+q.xz-scorch.xy)));
    if(driven?rush<=0.:rush>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    // Sample underneath each airborne grain to feather the field boundary.
    spice=texture2D(lightMap,(eye.xz+q.xz-center)/grid.x+.5).r*(1.-smoothstep(2.5,12.,altitude));
    float rise=sin(seed*46.+clockTime*(.83+.27*seed));
    q.y+=spice*(rise*.38-.27);
    float radius=(.0028+.006*normal.y)*(1.-spice*.12);
    point=eye+q+(rightDir*uv.x+vec3(0.,uv.y*.8,0.))*radius;
    if(driven){
      // A short shutter interval stretches the grain along its true
      // velocity. Wind cuts across the nose and plunges down the face.
      float shutter=.001+.0029*normal.y;
      point+=uv.x*velocity*shutter;
      squall=rush;
    }
    strength=-smoothstep(.8,2.,length(q))*(1.-smoothstep(4.,9.,length(q)))*(1.-smoothstep(1.,2.9,abs(q.y)));
    strength*=(1.-high)*(driven?rush:1.-rush);
  }
  // Low mineral haze is normally anchored to the undisturbed bed.
  // Clear it out of the open throat as the floor falls away.
  if(eruption.y>0. && course.w>0.){
    vec2 v=(point.xz-maw.xz)/maw.w;
    float d=length(v+course.xy*(eruption.z>.5?0.:clamp(-dot(v,course.xy),0.,4.)));
    strength*=1.-smoothstep(.03,.58,course.w)*(1.-smoothstep(.91,1.44,d));
  }
  gl_Position=worldViewProjection*vec4(point,1.);
}
