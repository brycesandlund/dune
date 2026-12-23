uniform vec3 moonA;
uniform vec3 moonB;
uniform vec3 pole;
uniform vec3 west;
uniform float sidereal;
uniform float skyTime;

// Distribute points in cube faces in the rotating star frame. Keep the core
// resolved at low render scales and retain a faint halo on the brightest stars.
vec3 catalogue(vec2 uv,float face,float scale,float footprint,float probability,float size){
  vec2 v=uv*scale;
  vec4 seed=textureLod(grain,(floor(v)+vec2(face,scale)+.5)/512.,0.).rgba;
  if(seed.w>probability)return vec3(0.);
  vec2 delta=fract(v)-.5-.70*(seed.xy-.5);
  float mag=seed.z*seed.z;
  float r=size*(.48+.72*mag);
  float width=max(.67*footprint,r);
  float d2=dot(delta,delta)/(scale*scale*width*width);
  float core=exp(-1.43*d2)+.072*mag*exp(-.13*d2);
  float twinkle=.92+.08*sin(237.*seed.y+skyTime*(2.+seed.x*3.));
  vec3 colour=mix(vec3(.66,.79,1.),vec3(1.,.87,.72),seed.x);
  return colour*core*twinkle*(.28+1.7*mag)*(r/width);
}

vec3 heavens(vec3 rd,float pixel,float clearSky){
  vec3 local=vec3(dot(rd,west),dot(rd,cross(west,pole)),dot(rd,pole));
  float c=cos(sidereal),s=sin(sidereal);
  vec3 p=vec3(c*local.x-s*local.y,s*local.x+c*local.y,local.z);
  vec3 m=abs(p);
  vec3 cube=m.x>max(m.y,m.z)?p.yzx:m.y>m.z?p.zxy:p;
  vec2 uv=cube.xy/abs(cube.z);
  float face=(m.x>max(m.y,m.z)?27.:m.y>m.z?91.:183.)*sign(cube.z);
  float footprint=pixel*(1.+dot(uv,uv)*.7);

  // Broad, uneven stellar clouds cut by dark branching dust lanes.
  vec3 axis=normalize(vec3(.61,-.58,.54));
  vec2 q=vec2(dot(p,vec3(.69,.72,0.)),dot(p,axis));
  float depth=dot(p,vec3(-.39,.37,.84));
  float n=clouds(q*vec2(10.,21.)+vec2(36.,36.+depth*6.));
  float knots=clouds(q*57.+vec2(n*2.,depth*46.));
  float detail=clouds(q*221.+vec2(0.,depth*147.));
  float belt=q.y+.105*(n-.5)+.047*(knots-.5);
  float mass=exp(-abs(belt)*6.3);
  float lane=exp(-abs(belt+.044*(detail-.5)+.06*(knots-.4))*58.);
  float cluster=mass*max(0.,.43+1.33*(n-.5)+.98*(knots-.5)+.54*(detail-.5))*(1.-.84*lane);
  vec3 band=mix(vec3(.155,.177,.242),vec3(.34,.28,.23),smoothstep(.41,.84,n))*cluster;
  vec3 stars=catalogue(uv,face,27.,footprint,.123,.00123);
  stars+=catalogue(uv,face,88.,footprint,.108+mass*.08,.00070);
  stars+=catalogue(uv,face,241.,footprint,.049+cluster*.28,.00037);
  return (stars*clearSky+band)*smoothstep(.012,.31,rd.y)/(1.+skyLight.y*.45);
}

uniform vec2 armada; // elapsed seconds, silhouette opacity
// A hollow transit hulk in low orbit, distant enough to have no parallax
// at street scale. Intersect the outer cylinder, throat and radial rim.
vec3 transit(vec3 sky,vec3 rd,float pixel){
  vec3 forward=normalize(vec3(.89,.498,.37));
  vec3 axis=normalize(vec3(.965,.226,-.034));
  vec3 across=normalize(cross(axis,vec3(0.,1.,0.))), up=cross(across,axis);
  vec3 ray=vec3(dot(rd,axis),dot(rd,up),dot(rd,across));
  vec3 origin=vec3(dot(forward,axis),dot(forward,up),dot(forward,across))*(-3.);
  origin.z+=.00046*(armada.x-80.);
  float halfLen=1.05,outer=.735,inner=.632,hit=100.;
  float t=(-halfLen-origin.x)/max(.0001,ray.x);
  vec2 rim=origin.yz+t*ray.yz;
  float r=length(rim);
  bool endFace=t>.0&&r<outer&&r>inner;
  if(endFace)hit=t;
  bool interior=false;
  for(int j=0;j<2;j++){
    float radius=(j==0)?outer:inner;
    float a=dot(ray.yz,ray.yz);
    float b=dot(ray.yz,origin.yz);
    float c=dot(origin.yz,origin.yz)-radius*radius;
    float d=b*b-a*c;
    if(d<=0.)continue;
    float h=(-b+sqrt(d)*(j==0?-1.:1.))/max(.0001,a);
    if(h<.0||h>=hit||abs(origin.x+h*ray.x)>halfLen)continue;
    hit=h;
    interior=j==1;
    endFace=false;
  }
  if(hit>90.)return sky;
  vec3 q=origin+ray*hit;
  vec2 n=normalize(q.yz);
  float a=atan(n.y,n.x)/6.2831853+.5;
  float panel=skyNoise(floor(vec2(a*104.,q.x*33.)));
  float shine=pow(sat(dot(n,normalize(vec2(.76,-.66)))),2.5);
  float ring=exp(-abs(abs(q.x)-1.034)*109.);
  float crown=exp(-abs(r-.722)*85.);
  float seam=smoothstep(.973,.992,fract(q.x*6.57));
  vec3 steel=vec3(.016,.02,.029)*(1.+.71*panel+.43*seam);
  if(interior)steel*=.41;
  if(endFace)steel+=vec3(.032,.04,.061)+vec3(.981,.728,.519)*shine*(.38+.62*crown);
  else steel+=vec3(.164,.199,.269)*shine*(.55+ring)*(.61+.38*panel);
  float windows=smoothstep(.76,.91,skyNoise(floor(vec2(216.*a,q.x*17.))));
  steel+=vec3(1.,.512,.159)*windows*ring*.84;
  float dock=mod(floor(a*43.),7.);
  if(dock<.1 && endFace)steel*=.25;
  return mix(sky,steel,armada.y);
}
void main(){
  vec3 rd=normalize(point-eye);
  float d=distance(rd,solar);
  float y=max(0.,rd.y), day=smoothstep(.06,.58,solar.y);
  float e=horizonWeight(y,day);
  float pixel=max(length(dFdx(rd)),length(dFdy(rd)));
  float dark=skyLight.x;
  vec3 col=skyGradient(air(rd),y,day,e,d);
  if(dark>0.){
    float clearSky=smoothstep(.099,.099+pixel,distance(rd,moonA))
                  *smoothstep(.052,.052+pixel,distance(rd,moonB));
    col+=heavens(rd,pixel,clearSky)*dark;
  }
  float haloA=exp(-max(0.,distance(rd,moonA)-.099)*12.)*sat(.5-.5*dot(moonA,solar));
  float haloB=exp(-max(0.,distance(rd,moonB)-.052)*19.)*sat(.5-.5*dot(moonB,solar));
  col+=vec3(.077,.089,.12)*(haloA+haloB)*dark*(1.-e);
  col=satellite(col,rd,moonA,.099,false,pixel,e);
  col=satellite(col,rd,moonB,.052,true,pixel,e);
  if(armada.y>.0){
    // Smoke above the lower city catches the firelight, leaving the
    // incoming aircraft dark against the underside of the cloud.
    if(rd.x>.0)col=transit(col,rd,pixel);
    float t=armada.x;
    float shroud=smoothstep(18.,61.,t)*armada.y;
    vec2 uv=(eye.xz+vec2(1560.,-255.))*.001+rd.xz*(.58/(y+.185));
    vec2 p=uv*vec2(2.3,3.4)-t*vec2(.024,.01);
    p+=vec2(skyNoise(p*1.33),skyNoise(p*1.43+4.3))*1.42;
    float cloud=.39*skyNoise(p*.75)+.27*skyNoise(p*2.19)+.19*skyNoise(p*4.58)+
                .106*skyNoise(p*9.17)+.044*skyNoise(p*23.);
    float density=smoothstep(.17,.927,cloud+.31*(1.-y));
    float glint=.92+.12*cos(t*1.65+uv.x)+.07*cos(t*2.1+uv.y*3.);
    float glow=shroud*glint*density*(1.-smoothstep(.21,.815,y));
    col=mix(col,vec3(.136,.128,.143),.47*glow);
    col+=vec3(.221,.098,.037)*glow*exp(-.095*dot(uv,uv));
  }
  col+=skyVeil(rd,y,d);
  col*=distantDustShade(rd);
  float disc=(1.-smoothstep(.031,.033,d))*smoothstep(-pixel,pixel,rd.y);
  col=mix(col,vec3(2.,1.9,1.6),disc);
  gl_FragColor=vec4(finishAt(sandFlow(col,rd,3400.),3400.),1.);
}
