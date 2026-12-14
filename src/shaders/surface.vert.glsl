precision highp float;
attribute vec3 position;
uniform mat4 worldViewProjection;
uniform vec3 eye;
uniform float clockTime;
varying vec3 point;
varying vec3 slope;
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
uniform float trailProgress;
varying vec4 impression;
#endif
#ifdef DETAIL
uniform sampler2D grain;
uniform sampler2D lightMap;
uniform vec2 grid;
#include<windBed>
#endif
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
  float dent=0.;
#ifdef PRINTS
  float wear=(trailTime-color.z)/EXPOSURE_LIFE;
  // The oldest mesh must already be flat before the worker reclaims it.
  float steps=trailProgress-color.w;
  float retired=smoothstep(TRAIL_CAPACITY*.56,TRAIL_CAPACITY-1.,steps);
  float strength=color.w<0.?1.:(1.-retired)*(1.-smoothstep(0.,1.,wear));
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
    float rock=texture2D(lightMap,point.xz/grid.x+.5).b;
    float coverage=(1.-smoothstep(.02,.48,rock))*(1.-flattening(dent));
    point.y+=amplitude*profile(crests(r))*r.density*coverage*detail;
  }
#endif
  gl_Position=worldViewProjection*vec4(point,1.);
  float haze=smoothstep(85.,470.,gl_Position.w);
  gl_Position.y+=gl_Position.w*.00032*haze*sin(.62*point.x+clockTime*4.5+sin(point.z*.24-clockTime*1.75));
}
