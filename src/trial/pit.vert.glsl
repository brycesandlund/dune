precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec4 color;
#ifdef INSTANCES
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
#endif
uniform mat4 viewProjection;
uniform mat4 world;
uniform float seconds;
uniform float cheer;
uniform float flare;
uniform float detailRadius;
uniform vec3 eye;
varying vec3 p;
varying vec3 norm;
varying vec4 paint;
void main(){
  vec3 v=position;
  paint=color;
#ifdef INSTANCES
  bool nearSeat=world1.w>=2.;
  float tick=seconds*(1.45+mod(world1.w,2.))+world0.w;
  // A roar runs up the bowl. The rail nearest the fighters rises first.
  float t=flare-(length(world3.xyz)-190.)/340.;
  float wave=flare<0.?1.:smoothstep(0.,.44,t);
  float rise=smoothstep(.0,.54,cheer*wave-world2.w*.51);
  float shout=rise+.46*smoothstep(.98,1.,sin(.35*tick)*world2.w);
  float lift=shout*(.88+.15*cos(3.2*tick));
  if(color.a>20.5) {
    float a=lift*(2.45+.36*sin(4.*tick+color.a));
    vec2 d=vec2(abs(v.x)-.175,v.y-.706);
    v.xy=vec2(sign(v.x),1.)*(vec2(.175,.706)+mat2(cos(a),sin(a),-sin(a),cos(a))*d);
  }
  v.x+=v.y*(.043+.059*rise)*sin(tick);
  v.y+=v.y*.05*cos(tick)+.32*lift;
  if(nearSeat){
    float dist=distance(eye,world3.xyz);
    v.y-=1.86*smoothstep(.78,.98,dist/detailRadius);
  }
  mat3 basis=mat3(world0.xyz,world1.xyz,world2.xyz);
  p=basis*v+world3.xyz;
  norm=basis*normal;
  paint=vec4(color.rgb*world3.w,20.);
#else
  p=(world*vec4(v,1.)).xyz;
  norm=mat3(world)*normal;
#endif
  gl_Position=viewProjection*vec4(p,1.);
}
