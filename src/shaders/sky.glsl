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

void main(){
  vec3 rd=normalize(point-eye);
  float d=distance(rd,solar);
  float y=max(0.,rd.y), day=smoothstep(.06,.58,solar.y);
  float e=exp(-y*(4.2-1.3*day));
  float pixel=max(length(dFdx(rd)),length(dFdy(rd)));
  float dark=skyLight.x;
  float dusk=1.-smoothstep(-.23,.09,solar.y);
  vec3 top=mix(vec3(.10,.257,.335),vec3(.082,.286,.476),day);
  top=mix(top,vec3(.053,.053,.123),dusk);
  top=mix(top,vec3(.006,.011,.026),dark);
  vec3 col=mix(top,air(rd),e);
  col+=vec3(.17,.116,.095)*exp(-abs(y-.15)*5.)*(1.-day)*(1.-dusk);
  col+=vec3(.37,.08,.019)*exp(-y*9.-d*1.6)*(1.-smoothstep(.0,.16,abs(solar.y+.04)));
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
  vec2 uv=rd.xz/(y+.07);
  vec2 p=uv*vec2(1.2,4.2)+clockTime*vec2(-.009,.003);
  float mist=clouds(p+noise(p*.53)*1.7);
  float veil=smoothstep(.42,.79,mist)*smoothstep(.02,.24,y);
  col+=vec3(.178,.149,.11)*veil*(1.-dark*.964);
  // The terrain depth test occludes the disc and its glare together.
  // Leave the broad twilight gradient above the horizon as the sun sets.
  float visible=smoothstep(-.033,.033,solar.y);
  col+=visible*vec3(1.,.82,.55)*(.24*exp(-d*9.)+.13*exp(-d*26.));
  float disc=(1.-smoothstep(.031,.033,d))*smoothstep(-pixel,pixel,rd.y);
  col=mix(col,vec3(2.,1.9,1.6),disc);
  col+=visible*vec3(1.,.64,.32)*(.027/(d+.095)+.068*exp(-d*5.));
  gl_FragColor=vec4(finish(col),1.);
}
