uniform float hue;
uniform float salt;
void main(){
  vec3 rd=normalize(cube-source);
  if(backs(rd))discard;
  bool collapse=hue>3.5;
  bool sparks=hue>1.5&&!collapse;
  bool torch=hue>2.5&&!collapse;
  bool aerial=hue>.5&&hue<1.5;
  float t=phase;
  float pull=sqrt(t);
  if(collapse)t=sat((phase-.057)*1.055);
  float a=sparks?0.:.043*salt;
  float growth=collapse?.096+.78*(1.-exp(-4.01*t)):torch?.65:.163+.787*(1.-exp(-6.9*t));
  float roll=sparks?0.:smoothstep(.12,.98,t);
  float fade=collapse?smoothstep(.02,.23,t)*(1.-smoothstep(.31,.97,t)):torch?1.-smoothstep(.83,.998,t):1.-smoothstep(.56,1.,t);
  vec2 span=clipBox(source,rd,vec3(-1.),vec3(1.));
  if(span.x>=span.y||fade<=.0)discard;
  float stride=(span.y-span.x)/29.;
  float seed=.5+.74*(jitter()-.5);
  vec3 colour=vec3(0.);
  float tr=1.,first=span.y;
  for(int i=0;i<29;i++){
    float at=span.x+stride*(float(i)+seed);
    vec3 p=source+at*rd;
    vec3 u=p;
    if(collapse){
      // A low foot of powdered rock rolls out before the taller
      // curtains of falling debris catch the wind.
      u.y+=.065;
      u.y*=1.97-.75*t;
      u.xz*=.91;
    }
    u.y-=roll*.16;
    u.xz-=vec2(.279,-.126)*roll*(u.y+.46);
    float ring=length(u.xz);
    vec2 radial=u.xz/max(.015,ring);
    float d=length(u*vec3(1.2,1.085,1.19));
    float wedge=length(vec2(ring-.657*growth,1.94*(u.y+.154*roll+.067*pull)));
    if(d>growth*1.31&&wedge>.383)continue;
    // Expansion becomes buoyancy and the top of the smoke curls outward.
    vec3 q=u*vec3(3.3,2.86,3.3)/(.51+.49*growth)+salt;
    q.y-=1.96*t+.46*sin(7.8*ring-5.4*t+a)*growth;
    q.xz-=radial*growth*(.57+.25*cos(8.21*p.y-3.1*t+a));
    // Buoyant curls turn over at different rates; shear the lighter
    // shoulder of the plume downwind as the core cools.
    vec3 curl=eddy(q*.724+vec3(.07,1.29,.17)*pull)-.5;
    q+=curl.zxy*(.826+t*.438);
    vec3 l=eddy(q)-.5;
    vec3 m=eddy(2.36*q+1.3*l.yzx)-.5;
    vec3 f=eddy(5.72*q+1.99*m.zxy+l.yzx)-.5;
    vec3 grit=eddy(14.5*q+f*2.24+m)-.5;
    float noise=.517*l.r+.285*m.g+.143*f.b+.055*grit.x;
    float fleck=.57*l.b+.27*m.r+.16*f.g;
    float mass=d-1.217*noise-.343*fleck+.128*curl.y;
    if(aerial)mass+=.091*sin(u.x*6.28+a)*cos(u.y*8.6-t*3.1);
    float plume=1.-smoothstep(growth*.46,growth*.889,mass);
    float dust=(1.-smoothstep(.02,.234,wedge-.61*fleck-.34*noise))*(sparks||aerial?.0:1.-smoothstep(.085,.327,t));
    float density=max(plume,dust*.67)*(1.-smoothstep(.846,.99,length(u)*.94));
    if(collapse)density*=smoothstep(-.24-.12*t,-.10,p.y)*.48;
    if(density<=.002)continue;
    float opacity=1.-exp(-10.96*density*stride*fade);
    first=min(first,at+(.5-seed)*stride);
    float billow=l.r-eddy(q+sun*.43).r;
    float lightSlope=m.g-eddy(2.36*q+1.3*l.yzx+sun*.419).g;
    float lit=sat(.434+.25*dot(normalize(u+vec3(.01)),sun)+.67*noise+.5*billow+.18*grit.b+.342*lightSlope+.32*u.y);
    vec3 soot=mix(vec3(.104,.09,.086),vec3(.579,.52,.447),lit*(.42+.58*lit));
    soot=mix(soot,vec3(.83,.632,.443)*(.5+.63*lit),dust*.81);
    if(sparks)soot=vec3(.765,.584,.394)*(.35+.72*lit);
    soot*=mix(vec3(.17,.21,.27),vec3(1.),day);
    float heat=(1.-smoothstep(.021,.497,t))*(1.03-.79*d)+fleck*1.37+.34*l.x+.23*grit.b-.26*roll;
    heat+=.142*curl.z-.24*max(0.,u.y)-.13*dust;
    if(aerial)heat+=.25*sin(6.8*u.x+6.3*u.y-8.61*t+a)*(1.-t);
    if(sparks)heat=torch?1.33-1.82*d+noise:.68-4.*t+noise;
    float fire=smoothstep(.037,.315,heat)*smoothstep(.0,.36,plume)*(torch?1.:1.-smoothstep(.42,.76,t));
    vec3 gas=mix(soot,ember(heat),fire);
    if(torch)gas+=vec3(.57,.176,.057)*fire;
    if(!sparks)gas+=vec3(1.,.36,.058)*exp(-t*6.1)*sat(1.-d)*.86;
    if(collapse)gas=mix(vec3(.181,.141,.119),vec3(.845,.707,.542),sat(.041+lit*.89+.22*u.y))*mix(vec3(.28,.3,.39),vec3(1.),day);
    colour+=gas*opacity*tr;
    tr*=1.-opacity;
    if(tr<.008)break;
  }
  if(tr>.992)discard;
  visibleDepth(source+rd*first);
  gl_FragColor=vec4(colour/(1.-tr),1.-tr);
}
