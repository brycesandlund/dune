precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
uniform vec3 eye;
uniform float wind;
varying vec3 point;
varying vec4 plume;
varying vec2 local;
void main(){
  float r=maw.w, t=course.z, surf=course.w;
  vec2 axis=course.xy, across=vec2(-axis.y,axis.x);
  float seed=position.z;
  float side=color.x<.5?-1.:1.;
  float fine=step(1.5,color.w), foam=step(.5,color.w);
  float rate=.28+.24*color.z+.31*fine;
  float cycle=fract(seed+t*rate);
  float arc=4.*cycle*(1.-cycle);
  // Spray peels off the rising front. Coarser particles arc outward
  // over the shoulders, fine dust lingers in the channel behind them.
  float trail=(1.-foam)*color.z*3.8;
  float spread=abs(color.x*2.-1.);
  float lateral=side*(.08+surf*.79+spread*.47+cycle*(.2+1.88*color.z)+.21*trail);
  float height=(.29+color.y*color.y*(1.12+surf*1.22))*arc;
  float depth=trail-.53+.57*spread+cycle/rate*(.56+seed*.7);
  float size=(.36+.83*color.y)*(.39+.77*cycle);
  float opacity=sin(3.14159*cycle)*(.53-.11*foam);
  if(fine>.5){
    height*=1.13;
    size=.0014+.009*pow(color.z,4.);
    depth-=.52*color.z;
    opacity=1.-smoothstep(.71,1.,cycle);
  } else {
    height+=.57*(1.-surf)+.1;
    height+=arc*(1.-surf)*color.y*(.9+.65*sin(1.7*t+2.*seed));
    opacity*=1.+.38*(1.-surf);
    if(foam>.5 && seed<.32){
      // Low rolling curtain at the leading edge.
      depth-=.87*cycle+.28;
      height*=.52;
      lateral*=.72;
    }
  }
  vec2 xz=maw.xz+r*(across*lateral-axis*depth);
  xz.x+=wind*cycle*cycle*r*.52*(1.-fine);
  vec3 origin=vec3(xz.x,eruption.x+r*height,xz.y);
  // Bound the projected area of each soft particle during a near miss.
  // Otherwise dozens of translucent layers can cover the entire screen.
  float distanceR=length(eye-origin)/r;
  float alpha=opacity*eruption.y*smoothstep(.2,.87,distanceR);
  size=min(size,.39*distanceR)*step(.003,alpha);
  vec3 look=normalize(eye-origin);
  vec3 right=normalize(cross(vec3(0.,1.,0.),look));
  vec3 up=cross(look,right);
  vec2 skew=position.xy;
  skew.x+=fine*(seed-.5)*1.74*skew.y;
  skew.y*=1.+fine*(color.y-.31);
  point=origin+size*r*(right*skew.x+up*skew.y*(1.-.16*foam));
  local=position.xy;
  plume=vec4(seed,alpha,fine,cycle);
  gl_Position=worldViewProjection*vec4(point,1.);
}
