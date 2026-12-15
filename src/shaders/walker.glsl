// Project the same joints used by the skin into the sun's image plane.
uniform vec4 joints[18];
float limb(vec2 p,vec2 a,vec2 b,float thickness){
  vec2 d=b-a;
  return length(p-a-d*sat(dot(p-a,d)/max(dot(d,d),.000001)))-thickness;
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
  float d=limb(q,hips,chest,.208);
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
    d=min(d,limb(q,knee,hips+(shoulder-chest)*.49,.127));
    d=min(d,limb(q,ankle,toe,.075));
    d=min(d,limb(q,chest,shoulder,.104));
    d=min(d,limb(q,shoulder,elbow,.117));
    d=min(d,limb(q,elbow,mix(elbow,wrist,.64),.116));
    d=min(d,limb(q,mix(elbow,wrist,.65),wrist,.059));
    d=min(d,limb(q,wrist,hand,.046));
  }
  float pen=.011+max(0.,along)*.014;
  return (1.-smoothstep(-pen,pen,d))*smoothstep(-.53,-.08,along)*(1.-smoothstep(17.,28.,along));
}
