uniform sampler2D localDepth;
uniform sampler2D wideDepth;
uniform mat4 localLight;
uniform mat4 wideLight;
// Depth is packed into two normalized bytes. Return actual metres from
// the caster to the receiver so the penumbra can grow with separation.
float separation(vec3 p,vec2 offset,bool wide){
  vec2 uv=p.xy+offset*(wide?1./2048.:1./1024.);
  vec2 depth=wide?textureLod(wideDepth,uv,0.).xy:textureLod(localDepth,uv,0.).xy;
  return (p.z-depth.x-depth.y/255.)*2400.;
}

vec2 contact(vec3 p,bool wide){
  vec2 f=fract(p.xy*(wide?2048.:1024.)-.5);
  vec4 height=vec4(separation(p,-f,wide),
                   separation(p,vec2(1.,0.)-f,wide),
                   separation(p,vec2(0.,1.)-f,wide),
                   separation(p,vec2(1.)-f,wide));
  vec4 shade=smoothstep(vec4(0.),vec4(wide?.61:.084),height);
  vec2 row=mix(shade.xz,shade.yw,f.x);
  return vec2(mix(row.x,row.y,f.y),max(max(height.x,height.y),max(height.z,height.w)));
}

// A tent kernel at contact grows into a smooth four-texel footprint
// on the sand below a carry-all. Weigh the edges continuously as the
// centre moves across the light grid. Keep thin cables and feet sharp.
vec2 broadShadow(vec3 p){
  vec2 f=fract(p.xy*2048.-.5);
  float sharp=0.,soft=0.,cover=0.,lift=0.;
  for(int j=-1;j<=2;j++){
    for(int i=-1;i<=2;i++){
      vec2 offset=vec2(float(i),float(j))-f;
      float height=separation(p,offset,true);
      float occluded=smoothstep(0.,.61,height);
      vec2 d=abs(offset);
      vec2 a=max(1.-d,vec2(0.));
      vec2 b=(1.-d*.5)*(1.-d*.5)*(1.+d);
      float w=b.x*b.y;
      sharp+=a.x*a.y*occluded;
      soft+=w*occluded;
      cover+=w;
      lift+=w*occluded*smoothstep(1.,63.,height);
    }
  }
  float penumbra=lift/max(.009,soft);
  return vec2(mix(sharp,soft/cover,penumbra),penumbra);
}
float castAt(vec3 p,vec3 n){
  vec3 v=(localLight*vec4(p+n*.059+sun*.046,1.)).xyz;
  float close=1.-smoothstep(.395,.49,max(abs(v.x-.5),abs(v.y-.5)));
  vec3 q=(wideLight*vec4(p+n*.46+sun*.28,1.)).xyz;
  float cover=1.-smoothstep(.43,.495,max(abs(q.x-.5),abs(q.y-.5)));
  if(cover==0.)return 0.;
  float fine=0.;
  if(close>0.)fine=contact(v,false).x;
  vec2 sharp=contact(q,true);
  // Most fragments see either empty sky or the middle of a shadow.
  // Check the outer corners before spending extra taps on an edge.
  vec4 probes=vec4(separation(q,vec2(-1.35,-1.35),true),separation(q,vec2(1.35,-1.35),true),
                   separation(q,vec2(-1.35,1.35),true),separation(q,vec2(1.35,1.35),true));
  float reach=max(sharp.y,max(max(probes.x,probes.y),max(probes.z,probes.w)));
  if(reach<1.)return mix(sharp.x*cover,fine,close);
  if(sharp.x>=1.&&all(greaterThan(probes,vec4(56.))))return cover;
  vec2 soft=broadShadow(q);
  return mix(soft.x*cover,fine,close*(1.-soft.y));
}
