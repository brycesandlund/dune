// Project the same joints used by the skin into the sun's image plane.
uniform vec4 joints[18];
float taper(vec2 p,vec2 a,vec2 b,float startRadius,float endRadius){
  vec2 d=b-a;
  float t=sat(dot(p-a,d)/max(dot(d,d),.000001));
  return length(p-a-d*t)-mix(startRadius,endRadius,t);
}
float limb(vec2 p,vec2 a,vec2 b,float thickness){
  return taper(p,a,b,thickness,thickness);
}
vec2 projectJoint(int i,vec3 across,vec3 up){
  vec3 v=joints[i].xyz-joints[0].xyz;
  return vec2(dot(v,across),dot(v,up));
}
// The robe spans the moving legs. Cover the projected fabric between
// the outer edges even when the feet are far apart in a long stride.
float wedge(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
bool covered(vec2 p,vec2 a,vec2 b,vec2 c){
  float x=wedge(b-a,p-a), y=wedge(c-b,p-b), z=wedge(a-c,p-c);
  return min(min(x,y),z)>0. || max(max(x,y),z)<0.;
}
float silhouette(vec3 p){
  if(joints[0].w<.5)return 0.;
  vec3 pos=p-joints[0].xyz;
  vec3 across=normalize(vec3(sun.z,0.,-sun.x));
  vec3 up=cross(sun,across);
  vec2 q=vec2(dot(pos,across),dot(pos,up));
  float along=-dot(pos,sun);
  if(abs(q.x)>1.1||q.y<-.86||q.y>2.25||along<-.72||along>29.)return 0.;
  vec2 hips=projectJoint(1,across,up);
  vec2 chest=projectJoint(2,across,up);
  vec2 head=projectJoint(3,across,up);
  vec2 waist=mix(hips,chest,.36);
  float d=taper(q,hips,waist,.194,.164);
  d=min(d,taper(q,waist,chest,.164,.205));
  vec2 left=projectJoint(4,across,up),right=projectJoint(11,across,up);
  vec2 hemL=mix(left,projectJoint(5,across,up),.73);
  vec2 hemR=mix(right,projectJoint(12,across,up),.73);
  d=min(d,limb(q,hemL,hemR,.092));
  d=min(d,limb(q,left,right,.124));
  if(covered(q,hips,left,right)||covered(q,left,right,hemL)||covered(q,right,hemL,hemR))
    d=min(d,-.14);
  d=min(d,limb(q,chest,head,.09));
  d=min(d,limb(q,head-vec2(0.,.057),head+vec2(0.,.023),.116));
  for(int k=4;k<18;k+=7){
    vec2 knee=projectJoint(k,across,up);
    vec2 ankle=projectJoint(k+1,across,up);
    vec2 toe=projectJoint(k+2,across,up);
    vec2 shoulder=projectJoint(k+3,across,up);
    vec2 elbow=projectJoint(k+4,across,up);
    vec2 wrist=projectJoint(k+5,across,up);
    vec2 hand=projectJoint(k+6,across,up);
    d=min(d,limb(q,ankle,knee,.081));
    d=min(d,limb(q,knee,mix(knee,ankle,.67),.119));
    // Hips counter-rotate against the shoulders. Keep the robe
    // gathered at the waist even when a knee drives forward.
    d=min(d,taper(q,knee,hips,.131,.178));
    d=min(d,limb(q,ankle,toe,.075));
    vec2 cuff=mix(elbow,wrist,.61);
    d=min(d,taper(q,chest,shoulder,.137,.099));
    d=min(d,taper(q,shoulder,elbow,.105,.092));
    d=min(d,taper(q,elbow,cuff,.096,.08));
    d=min(d,taper(q,cuff,wrist,.06,.042));
    d=min(d,taper(q,wrist,hand,.046,.033));
  }
  float pen=.011+max(0.,along)*.014;
  return (1.-smoothstep(-pen,pen,d))*smoothstep(-.53,-.08,along)*(1.-smoothstep(17.,28.,along));
}
