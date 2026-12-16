// The mesh and the shading sample the same world-space wind field. These
// slowly varying inputs stay on the base mip at ripple viewing distances.
float bend(vec2 p){
  vec2 t=fract(p);
  vec2 q=floor(p)+t*t*(3.-2.*t);
  return texture2D(grain,(q+.5)/512.).r;
}

#ifdef DETAIL
// At 4K and above each near vertex can cover hundreds of fragments. Pass
// continuous phases across the triangle, evaluating the crests per pixel.
varying vec4 windBands;
varying vec4 windPhases;
varying vec2 windShape;
#endif

// Patches of compacted sand hold much less loose ripple relief.
float drumSand(float bed){
  return max(0.,bed-DEEP)/(1.-DEEP);
}

struct Ripples {
  float broad, curl, eddy, small, axis;
  float phase, second, blend, density;
};
Ripples windBed(vec2 p){
  Ripples r;
  vec2 w=vec2(dot(p,vec2(.54,.84)),dot(p,vec2(-.84,.54)));
  r.broad=bend(p*.083);
  r.curl=bend(w*vec2(.19,.52)+r.broad*1.6);
  r.eddy=bend(w*vec2(.54,1.24)+r.curl*.6);
  r.small=bend(w*vec2(1.88,4.8));
  float bed=bend(w*vec2(.64,.83)+3.7);
  // Short, irregular deposits interrupt the longer runs of parallel ridges.
  float drift=bend(w*vec2(3.1,1.85)+r.eddy*.45)-.5;
  float flex=r.broad*13.+r.curl*4.2+r.eddy*1.72+r.small*.48+bed*1.9+drift*.67;
  r.axis=w.x+flex*.081;
  r.phase=r.axis*24.8+1.81*bend(p*.83+2.);
  r.second=w.x*31.5+w.y*1.87+flex*1.67;
  r.blend=smoothstep(.16,.86,bend(w*vec2(.62,.51)+2.7));
  r.density=.28+.54*bend(p*.47+1.31)+.16*(bed-.25)+.23*drift;
  return r;
}

vec2 crests(Ripples r){
  return mix(vec2(sin(r.phase),cos(r.phase)),vec2(sin(r.second),cos(r.second)),r.blend);
}

// Sand accumulates into a rounded windward ramp and a steeper lee face.
// The second harmonic narrows the crest. Distances are in metres.
const float amplitude=.021;
float profile(vec2 wave){
  return wave.y+.19*(wave.y*wave.y-wave.x*wave.x)-.24*wave.x*wave.y;
}
float flattening(float dent){
  return .72*smoothstep(.0,.019,dent);
}
float meshDetail(float dist){
  return 1.-smoothstep(6.,RIPPLE_RADIUS,dist);
}
