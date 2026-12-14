// Project a simple articulated figure into the plane perpendicular to the sun.
// Capsules overlap at joints, including when the figure crouches or turns.
uniform vec4 walker; // eye height (zero in free camera), heading, step swing, jump height
float limb(vec2 p,vec2 a,vec2 b,float thickness){
  vec2 d=b-a;
  return length(p-a-d*sat(dot(p-a,d)/max(dot(d,d),.000001)))-thickness;
}
float silhouette(vec3 pos){
  if(walker.x<=0.)return 0.;
  vec2 axis=normalize(sun.xz);
  float along=-dot(pos.xz,axis);
  float rise=sun.y/length(sun.xz);
  vec2 q=vec2(dot(pos.xz,vec2(axis.y,-axis.x)),pos.y+along*rise+walker.x+walker.w);
  if(abs(q.x)>1.||q.y<-.55||q.y>2.5||along<-.52||along>29.)return 0.;
  float theta=walker.y+.463648;
  vec2 front=vec2(sin(theta),-cos(theta)*rise);
  vec2 side=vec2(cos(theta),sin(theta)*rise);
  float crouch=sat((1.69-walker.x)*1.5);
  float swing=walker.z;
  vec2 hips=vec2(0.,.93-.44*crouch)-front*.13*crouch;
  vec2 chest=vec2(0.,walker.x-.29)+front*.026;
  vec2 hood=vec2(0.,walker.x-.025)+front*.052;
  float d=limb(q,hips,chest,.202);
  d=min(d,limb(q,chest,hood,.118));
  d=min(d,limb(q,hood-vec2(0.,.065),hood+vec2(0.,.015),.144));
  d=min(d,limb(q,chest+vec2(0.,.07)-side*.102,chest+vec2(0.,.07)+side*.102,.121));
  d=min(d,limb(q,chest-front*.194,chest-front*.194-vec2(0.,.27),.147));
  for(int i=0;i<2;i++){
    float signSide=float(i)*2.-1.;
    float gait=swing*signSide;
    vec2 ankle=side*signSide*.115+front*gait*.31+vec2(0.,.081);
    vec2 knee=mix(ankle,hips,.49)+front*(.056+.27*crouch)+side*signSide*.07;
    d=min(d,limb(q,ankle,knee,.084));
    d=min(d,limb(q,knee,hips+side*signSide*.094,.111));
    d=min(d,limb(q,ankle-front*.051,ankle+front*.149,.082));
    vec2 shoulder=chest+side*signSide*.208;
    vec2 elbow=shoulder+side*signSide*.051-vec2(0.,.295)-front*(.063+gait*.153);
    vec2 hand=elbow+front*(.156+.156*crouch-gait*.105)-vec2(0.,.226-.13*crouch);
    d=min(d,limb(q,shoulder,elbow,.088));
    d=min(d,limb(q,elbow,hand,.067));
    d=min(d,limb(q,hand,hand-vec2(0.,.052),.056));
  }
  float pen=.015+max(0.,along)*.014;
  return (1.-smoothstep(-pen,pen,d))*smoothstep(-.13,.01,q.y)*smoothstep(-.5,-.05,along)*(1.-smoothstep(17.,28.,along));
}
