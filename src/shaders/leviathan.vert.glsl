precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
varying vec3 point;
varying vec3 hide;
varying vec3 tissue;

void main(){
  float t=course.z*sqrt(19./maw.w), d=position.z;
  vec2 axis=course.xy, across=vec2(-axis.y,axis.x);
  float flex=sin(d*5.-t*4.1+position.y*1.7);
  float collar=1.-smoothstep(.03,1.8,d);
  float gape=smoothstep(.31,.98,course.w);
  float jaw=1.-(.28*(1.-gape)+.026*flex)*collar;
  float peristalsis=1.+.036*flex*(1.-collar);
  vec3 q=position;
  // Mouth opens in successive muscular waves. Teeth sweep forward
  // with the aperture, rotating as one with the mineral ridge at the root.
  if(color.x>1.5){
    q.xy*=1.+color.z*(.13*gape-.21+.042*flex);
    q.z-=color.z*(.098*gape+.03*flex);
  }
  q.xy*=jaw*peristalsis;
  float twist=maw.w*.47+.067*sin(t*1.7-d*2.)+.056*d;
  q.xy=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*q.xy;
  q.y+=.025*sin(t*2.4+d);
  q.x+=smoothstep(.35,4.,d)*.66*sin(d*.88-1.1*t);
  // Fold the outer plates inside the .96-radius bite. Otherwise a
  // survivor riding the shoulder can see through the back of the jaw.
  // Leave room for the eye to lean forward over a planted boot.
  float radius=eruption.z>.5?length(q.xy):abs(q.x);
  if(radius>.72){
    float excess=radius-.72;
    float limit=.24-.38/maw.w;
    float bend=excess/limit;
    float squeeze=(.72+excess*inversesqrt(sqrt(1.+bend*bend*bend*bend)))/radius;
    q.x*=squeeze;
    if(eruption.z>.5)q.y*=squeeze;
  }
  q.y-=d*(.05+.36*smoothstep(.32,4.,d));
  q.z+=.023*flex;
  vec2 xz=across*q.x-axis*(eruption.z>.5?q.y:q.z);
  point=maw.xyz+maw.w*vec3(xz.x,eruption.z>.5?-q.z:q.y,xz.y);
  hide=position;
  tissue=color.rgb;
  gl_Position=worldViewProjection*vec4(point,1.);
}
