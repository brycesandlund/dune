precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
attribute vec2 uv;
uniform mat4 world;
uniform vec4 sandstorm;
uniform float clockTime;
uniform float wind;
uniform vec2 screenSize;
uniform float underCover;
uniform mat4 worldViewProjection;
varying vec3 point;
varying vec3 rawPos;
varying vec3 norm;
varying vec4 paint;
varying vec2 st;
varying float rack;
varying float damage;
void main(){
  vec3 posed=position;
#ifdef INSTANCES
  float joint=floor((color.a+.01)/16.);
  posed=formation(posed,joint);
  point=posed;
  norm=mat3(world0.xyz,world1.xyz,world2.xyz)*normal;
  paint=vec4(color.rgb*world3.w,color.a-16.*joint);
  damage=0.;
  rack=-1.;
#else
  if(color.a>7.5&&color.a<8.5){
    // Cornea, iris and pupil close together behind the lower eyelid.
    float phase=sandstorm.z+.51*sin(world[3].x*.811)+.77*cos(world[3].z*.597);
    float cycle=mod(phase,9.238);
    float blink=1.-smoothstep(.012,.121,min(abs(cycle-3.231),abs(cycle-7.18)));
    float axis=.136+.0017*((abs(position.x)-.033)/.0165);
    posed.y=mix(posed.y,axis,blink);
    posed.z-=.015*blink;
  }
  if(color.a>13.5&&color.a<14.5){
    float hem=1.-smoothstep(-.58,.49,position.y);
    float along=dot(world[3].xz,vec2(.51,.86));
    float t=4.8*clockTime+along*1.25+position.y*6.;
    float gust=(.58+.27*sin(t*.59)+.15*cos(t*1.3+7.*position.x))*min(wind,1.38)*(1.-underCover);
    // Express prevailing wind in local coordinates so fabric leans
    // downwind even when the wearer turns round.
    vec3 facing=vec3(.93,.0,.367);
    vec2 breeze=vec2(dot(world[0].xyz,facing),dot(world[2].xyz,facing));
    posed.xz+=.23*hem*gust*breeze;
    posed.z=min(posed.z-.069*hem*gust,position.z+.04*hem);
    posed.y+=.081*hem*hem*gust;
  }
  if(color.a>10.5&&color.a<11.5){
    float fall=smoothstep(.0,17.,30.8-position.y);
    float t=clockTime*2.35+.213*position.x+.82*position.y;
    posed.x+=wind*fall*(.86+.75*sin(t+.53*position.z)+.37*cos(1.48*t+.27*position.z));
    posed.y+=wind*fall*(.29-.217*cos(t));
  }
  point=(world*vec4(posed,1.)).xyz;
  norm=mat3(world)*normal;
  paint=color;
  damage=0.;
  if(paint.a>=128.){
    damage=fract(paint.a)*2.;
    paint.a=floor(paint.a)-128.;
  }
  rack=floor((paint.a+.01)/16.);
  paint.a-=rack*16.;
  if(paint.a>13.5&&paint.a<14.5)paint.a=4.;
#endif
  rawPos=position;
  st=uv;
  gl_Position=worldViewProjection*vec4(posed,1.);
  if(rack>5.5){
    // Keep a distant lamp at least a pixel across on low settings.
    gl_Position.xy+=st*gl_Position.w*max(2.95,screenSize.y*.0028)/screenSize;
  }
}
