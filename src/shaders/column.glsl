uniform sampler2D bedMap;
const vec3 origin=vec3(0.,.68,0.);
float bed(vec2 xz){
  vec2 h=textureLod(bedMap,.5+xz*.25,0.).rg;
  return (h.r+h.g/255.-.5)*6.;
}

void main(){
  if(phase<0.)discard;
  vec3 rd=normalize(cube-source);
  if(backs(rd))discard;
  float t=min(1.,phase);
  float age=t*17.8;
  float pull=sqrt(t);
  float flare=1.-exp(-age*1.53);
  float expansion=1.-exp(-age*.103);
  float altitude=.055+.34*flare+1.55*pow(t,.84);
  float cap=.061+.304*flare+.81*expansion;
  float dome=.066+.301*flare+.092*pull-.077*expansion;
  float torus=smoothstep(.021,.49,t);
  float shock=1.62*(1.-exp(-age*.41));
  float wave=max(.28,shock);
  float width=min(1.98,max(cap*1.4,wave+.56));
  vec3 eye=source*2.+origin;
  vec2 span=clipBox(eye,rd,vec3(-width,-1.29,-width),vec3(width,min(2.66,altitude+dome+.33),width));
  if(span.y<=span.x)discard;
  float seed=.5+(jitter()-.5)*.72;
  float stride=(span.y-span.x)/80.;
  vec3 light=vec3(0.);
  float tr=1.,first=span.y;
  float hot=1.-smoothstep(.066,.68,t);
  float dustWave=.144+pull*.88;
  float sway=.086*expansion;
  for(int i=0;i<80;i++){
    float at=span.x+(float(i)+seed)*stride;
    vec3 p=eye+rd*at;
    float d=length(p.xz);
    if(d>width)continue;
    float ground=bed(p.xz);
    float h=p.y-ground;
    if(h<-.024)continue;
    // Horizontal roll in the crown. The rim rises more slowly than its
    // centre. Entrain the narrow rising stem through the eye of the roll.
    vec3 u=p;
    u.xz-=sway*vec2(1.,.37)*max(0.,u.y);
    u.xz+=vec2(.051,.036)*sin(vec2(7.3,11.41)*p.y-t*7.42)*pull;
    float r=length(u.xz);
    float top=u.y-altitude+.116*torus*r*r/(cap*cap);
    float a=(r/cap-.656*torus)/(1.-.571*torus);
    float crown=length(vec2(a,top/dome))-.953;
    float centre=length(vec2(r/(cap*.827),(top-.053*pull)/dome))-.99;
    float capEdge=min(crown,centre);
    float level=sat(u.y/altitude);
    float fluting=.035*sin(level*14.4-3.*pull)+.276*pow(level,3.);
    float neck=.05+.179*pull+fluting*expansion+.286*max(0.,1.-2.8*u.y);
    float stem=max(r-neck,abs(level-.43)-.48);
    stem=max(stem,max(-.19-u.y,u.y-altitude-.041));
    // Push a turbulent shelf of lifted sand along the ground. It
    // breaks into lobes instead of travelling as one perfect hoop.
    vec2 radial=u.xz/max(r,.01);
    float displaced=d-shock;
    float fracture=smoothstep(.06,.37,t);
    float ridge=displaced/(.073+.219*pull);
    float toe=length(vec2(ridge,h/(.05+.278*pull)));
    float skirt=h+.113*d-(.039+.24*dustWave);
    if(capEdge>.76&&stem>.24&&toe>2.24&&(d>shock+.224||skirt>.24))continue;
    // Advect coarse cells, then carry successively finer curls with them.
    // The horizontal sheet and rising hot column have separate velocities.
    float sheet=(1.-smoothstep(.136,.526,h))*smoothstep(.26,.56,d);
    vec3 flow=u;
    float turn=(r-cap*.46)*5.1+top*5.7-t*9.11;
    flow.xz-=radial*(.095*pull*sin(turn)+.19*pull);
    flow.y-=altitude*.86+.58*t-.062*pull*cos(turn);
    float scud=displaced*6.5+h*6.36-2.19*pull;
    vec2 sandFlow=p.xz-radial*(shock*.282+.083*cos(scud)*pull);
    flow=mix(flow,vec3(sandFlow*1.45,1.64*h-.31*pull-.142*sin(scud)*pull).xzy,sheet);
    vec3 q=flow*(5.4/(.46+.72*pull));
    q+=vec3(18.4,6.1,10.24);
    vec3 cell=eddy(q)-.5;
    vec3 wavelet=eddy(2.27*q+1.15*cell.yzx+vec3(0.,-2.3*t,0.))-.5;
    vec3 smoke=eddy(5.23*q+2.12*wavelet.zxy+cell)-.5;
    vec3 grit=eddy(12.82*q+2.1*smoke+wavelet)-.5;
    float f=.526*cell.r+.27*wavelet.g+.144*smoke.b+.06*grit.r;
    float g=.53*cell.b+.27*wavelet.r+.14*smoke.r+.06*grit.g;
    float clouds=capEdge-.899*f-.4*g-.103*wavelet.r;
    float cloud=1.-smoothstep(-.124,.057,clouds);
    float updraft=(1.-smoothstep(-.04,.074,stem-.26*f-.104*g))*smoothstep(.007,.145,t);
    toe=length(vec2(ridge+.8*(cell.b+.63*wavelet.b)*fracture,h/(.04+.286*pull)));
    float roll=(1.-smoothstep(.35,1.14,toe-1.77*g-1.29*f))*(1.-smoothstep(.33,.91,t));
    float base=(1.-smoothstep(-.04,.065,skirt-.46*g-.209*f))*(1.-smoothstep(.44*shock,shock+.122,d));
    float dust=max(roll,base)*smoothstep(0.,.64,age)*(1.-smoothstep(1.71,1.947,d))*(1.-smoothstep(.54,1.04,t)*.64);
    float vapour=max(cloud,updraft);
    float density=2.24*max(vapour,dust*.62)*max(.12,1.+1.55*f+1.09*g);
    float opacity=1.-exp(-density*stride*10.);
    if(opacity<.001)continue;
    first=min(first,at+(.5-seed)*stride);
    // A finite difference towards the sun resolves separate sunlit lobes
    // and the dark bands curled beneath them.
    float gradient=cell.r-eddy(q+sun*.32).r;
    float fine=wavelet.g-eddy(q*2.27+1.15*cell.yzx+vec3(0.,-2.3*t,0.)+sun*.31).g;
    float highlight=gradient*.98+.48*fine+.064*smoke.b+.12*grit.b;
    vec3 normal=normalize(vec3(u.x,top*1.48,u.z)+vec3(.001));
    float above=smoothstep(-.39,.41,top/dome);
    float illumination=sat(.27+.32*dot(sun,normal)+.32*above+.52*highlight+.51*f+.19*smoke.r);
    illumination*=.67+.33*max(cloud,smoothstep(.12,.53,u.y));
    float capShade=sat(1.-.87*exp(-2.12*r)*torus);
    illumination*=mix(capShade,1.,cloud);
    vec3 ash=mix(vec3(.09,.084,.087),vec3(.853,.774,.671),illumination);
    vec3 sand=mix(vec3(.257,.202,.169),vec3(.929,.76,.583),sat(.45+.76*f+.47*highlight+.134*roll+.2*smoke.b+1.44*h+.21*grit.b));
    sand*=.64+.36*capShade;
    vec3 soot=mix(sand,ash,smoothstep(.0,.69,vapour));
    soot*=mix(vec3(.251,.299,.382),vec3(1.),day);
    float boil=1.24*f+g*.92+.34*smoke.r+.21*grit.b;
    float core=(1.-smoothstep(.01,1.19,r/cap))*(1.-smoothstep(.18,1.13,abs(top/dome)));
    float furnace=hot*(.719+.82*core-.376*pull)+boil*.717-.134*torus-.286*above*torus;
    furnace+=.229*exp(-age*.41);
    furnace*=sat(1.15-1.55*t);
    float bright=smoothstep(.054,.362,furnace)*smoothstep(.01,.55,vapour);
    vec3 gas=mix(soot,ember(furnace),bright);
    gas+=vec3(1.,.426,.081)*(.056+hot)*hot*(1.-above*.53)*exp(-1.95*d)*sat(.45+vapour);
    gas+=vec3(1.1,.632,.313)*exp(-age*1.18)*(roll+.33);
    light+=gas*opacity*tr;
    tr*=1.-opacity;
    if(tr<.012)break;
  }
  float alpha=1.-tr;
  if(alpha<.008)discard;
  vec3 c=light/alpha;
  c=mix(c,vec3(.79,.592,.448)*day+vec3(.063,.067,.09)*(1.-day),.115*sat(first*.58)*smoothstep(.043,.74,t));
  visibleDepth((eye+rd*first-origin)*.5);
  gl_FragColor=vec4(c,alpha);
}
