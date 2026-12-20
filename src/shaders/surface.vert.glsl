precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec3 eye;
uniform vec2 focusXZ;
uniform vec2 pulse;
uniform float clockTime;
uniform float heat;
varying vec3 point;
varying vec3 slope;
varying float horizonMargin;
#ifdef INSTANCES
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
#else
attribute vec3 normal;
#endif
#ifdef PRINTS
attribute vec4 color;
attribute vec2 uv;
uniform float trailTime;
varying vec4 impression;
#endif
uniform sampler2D grain;
#ifdef DETAIL
#include<windBed>
#endif
uniform sampler2D lightMap;
uniform vec2 grid;
uniform vec2 center;
#ifndef DETAIL
#include<ridge>
#endif
#include<wormWake>
void main(){
#ifdef INSTANCES
  // Each instance is one triangle from the underlying dune. Position
  // holds barycentric weights and world0..3 carry the parent attributes.
  point=world0.xyz*position.x+world1.xyz*position.y+world2.xyz*position.z;
  slope=vec3(dot(vec3(world0.w,world1.w,world2.w),position),1.,dot(world3.xyz,position));
#else
  point=position;
  slope=normal;
#endif
  vec2 offset=abs(point.xz-focusXZ);
  horizonMargin=min(HORIZON-max(offset.x,offset.y),CORNER_HORIZON-length(offset));
  horizonMargin-=max(.0,pulse.y-1.)*(HORIZON+4.);
  float localRelief=1.;
#ifndef DETAIL
  localRelief=meetRidge(horizonMargin);
#endif
  disturbedBed=settle(point,slope);
  float dent=0.;
#ifdef PRINTS
  float wear=(trailTime-color.z)/EXPOSURE_LIFE;
  // Distance only controls visibility. Age advances solely with wind.
  float strength=color.w<0.?1.:1.-smoothstep(0.,1.,wear);
  strength*=1.-smoothstep(15.,20.,distance(eye.xz,point.xz));
  // Loose sand compacts progressively. Apply the derivative of the same
  // soft limit to the surface gradient so no hard ledge forms at the cap.
  float height=color.x*strength;
  float limit=height<0.?.026:.009;
  float excess=max(0.,abs(height)-limit);
  float gain=limit/(limit+excess);
  height=sign(height)*(min(abs(height),limit)+excess*gain);
  point.y+=height;
  impression=vec4(uv*strength*gain*gain,color.y*strength,height);
  dent=-impression.w;
#endif
#ifdef DETAIL
  float detail=meshDetail(distance(eye,point));
  Ripples r=windBed(point.xz);
  windBands=vec4(r.broad,r.curl,r.eddy,r.small);
  windPhases=vec4(r.phase,r.second,r.blend,r.density);
  windShape=vec2(r.axis,0.);
  if(detail>0.){
    // Estimate the local bend across the wind. Keeping phases unwrapped
    // avoids a discontinuity at the end of every cycle.
    Ripples side=windBed(point.xz+vec2(-.84,.54)*.018);
    windShape.y=mix(side.phase-r.phase,side.second-r.second,r.blend)*detail/.018;
    vec2 bed=texture2D(lightMap,(point.xz-center)/grid.x+.5).ba;
    float coverage=(1.-smoothstep(.02,.48,bed.x))*(1.-flattening(dent))*(1.-.84*drumSand(bed.y));
    vec4 rut=ruts(point.xz,disturbedBed.x);
    float comb=(1.-.9*disturbedBed.x)*(1.-min(.92,rut.z));
    point.y+=(rut.x+comb*amplitude*profile(crests(r))*r.density*coverage)*detail;
  }
#endif
  bool nearWave=disturb(point,slope) || disturbedBed.x>0.;
#ifdef INSTANCES
  // A subdivided ripple edge borders a single straight edge on the
  // coarse mesh. The nonlinear bow wave would pull the two apart.
  // At that boundary interpolate the displaced endpoints instead.
  if(nearWave && min(min(position.x,position.y),position.z)<.00001 &&
      distance(eye.xz,point.xz)>RIPPLE_RADIUS){
    vec3 state=upheaval;
    float edgeHeight=0.;
    for(int i=0;i<3;i++){
      if(position[i]<=.00001)continue;
      vec3 corner=i==0?world0.xyz:(i==1?world1.xyz:world2.xyz);
      vec3 dummy=vec3(0.,1.,0.);
      settle(corner,dummy);
      disturb(corner,dummy);
      edgeHeight+=position[i]*corner.y;
    }
    point.y=edgeHeight;
    upheaval=state;
  }
#endif
  gl_Position=worldViewProjection*vec4(point,1.);
  // Keep the mirage on the desert floor. Moving individual vertices on a
  // steep face aliases the narrow crevices and high-contrast silhouettes.
  float haze=smoothstep(85.,470.,gl_Position.w)*(1.-smoothstep(32.,98.,point.y));
  gl_Position.y+=gl_Position.w*.00032*heat*localRelief*haze*sin(.62*point.x+clockTime*4.5+sin(point.z*.24-clockTime*1.75));
}
