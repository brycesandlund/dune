precision highp float;
attribute vec3 position;
attribute vec4 color;
#ifdef CAST_DEPTH
uniform mat4 beam;
varying float depth;
vec3 point;
#else
uniform mat4 worldViewProjection;
varying vec3 point;
varying vec3 hide;
varying vec3 tissue;
varying vec3 plate;
#endif
uniform vec4 maw;
uniform vec4 course;
uniform vec4 eruption;
uniform float closure;
uniform float heave;
uniform float bow;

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
  if(eruption.z>.5){
    // Behind the wave the teeth are still folded down. The projecting
    // tips uncurl as the leading ring of armour clears the sand.
    float buried=1.-smoothstep(-.14,.28,eruption.w);
    q.z+=buried*.55*max(-q.z,0.);
    if(color.x>1.5)q.z+=buried*color.w*(.146+.061*color.z);
  }
  if(closure>0. && color.w>0.){
    // A drawstring of overlapping plates rolls inward over the prey.
    // Uneven tension travels round the rim, then the seam meets at a
    // single point. Deforming in the local frame keeps the shell broad.
    float a=atan(position.y,position.x);
    float pull=closure+closure*(1.-closure)*(.4*sin(a*5.+t*.35)+.19*sin(11.*a));
    float fold=pull*color.w;
    float curl=fold*(.254+.055*sin(5.*a+3.*color.w)+.028*sin(12.*a+4.*color.w));
    q.xy=mat2(cos(curl),sin(curl),-sin(curl),cos(curl))*q.xy;
    if(color.x<.5){
      float u=1.-color.w;
      // Broad lobes buckle as they meet. The centre draws down into
      // the throat while the hard outer rings carry the load.
      float pleat=.035*sin(a*13.+7.*u)+.049*sin(5.*a-3.*u)+.012*cos(37.*a+12.*u);
      float curlIn=.11*(1.-smoothstep(0.,.29,u));
      float roll=.012*sin(u*37.+2.*sin(a*7.))+.024*cos(u*19.-sin(5.*a));
      float cap=-.193+.38*u*u+curlIn+sin(3.14159*u)*(pleat+roll);
      q.xy*=1.-fold;
      q.z=mix(q.z,cap,pull*(1.-smoothstep(.62,1.,u)));
    }else{
      // Turn the teeth toward the throat while their roots are still
      // moving inward. The deeper ranks follow rather than telescoping.
      q.xy*=1.-.995*fold;
      q.z+=fold*(.08+.14*step(1.5,color.x)*color.z);
    }
  }
  // Carry the collar and the rider together. The long tail stays
  // rooted in the dune even at the top of a breaching arc.
  if(bow!=0.){
    float tilt=bow*(1.-smoothstep(.48,2.35,d));
    vec2 pivot=vec2(0.,.329);
    q.yz=pivot+mat2(cos(tilt),sin(tilt),-sin(tilt),cos(tilt))*(q.yz-pivot);
  }
  q.y-=heave*smoothstep(.85,3.6,d);
  vec2 xz=across*q.x-axis*(eruption.z>.5?q.y:q.z);
  point=maw.xyz+maw.w*vec3(xz.x,eruption.z>.5?-q.z:q.y,xz.y);
#ifdef CAST_DEPTH
  vec3 clip=(beam*vec4(point,1.)).xyz;
  depth=clip.z;
  gl_Position=vec4(clip.xy*2.-1.,depth,1.);
#ifdef USE_REVERSE_DEPTHBUFFER
  // Only reverse the hardware test. Receivers still compare distance
  // along the light ray against the forward depth in the colour map.
  gl_Position.z=1.-depth;
#endif
#else
  // A second, ring-aligned surface parameterization opens out as
  // the narrow lip expands to cover the entire mouth.
  plate=vec3(position.xy*((1.-color.w)/max(.01,length(position.xy))),color.w);
  hide=position;
  tissue=color.rgb;
  gl_Position=worldViewProjection*vec4(point,1.);
#endif
}
