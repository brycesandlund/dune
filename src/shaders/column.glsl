// Distances in units of the damage radius. First solve for the ground
// surge, then integrate the much taller convection column at its own
// resolution. A thin leading edge must survive a 10 km camera pullback.
layout(location = 0) out vec4 plume;
layout(location = 1) out vec4 distanceMap;
uniform sampler2D bedMap;
precision highp sampler3D;
uniform sampler3D cells;
float lobes(vec3 q){
  return dot(textureLod(cells,q*.142857,0.)-.51,vec4(.55,.254,.142,.054));
}
uniform float front;
uniform float age;
uniform float survey;
const vec3 origin=vec3(0.,.68,0.);
float bed(vec2 xz){
  vec2 height=textureLod(bedMap,.5+xz*.25,0.).rg;
  return (height.r+height.g/255.-.5)*6.;
}

void main(){
  if(phase<0.)discard;
  vec3 rd=normalize(cube-source);
  if(backs(rd))discard;
  vec3 eye=source*2.+origin;
  float seed=.5+(fract(jitter()+textureLod(grain,gl_FragCoord.xy/512.,0.).r)-.5)*.59;
  float t=min(1.,phase);
  float pull=sqrt(t);
  float spread=smoothstep(.0,1.,t);
  float linger=max(0.,phase-1.);
  float fire=1.-smoothstep(.036,.684,t);
  float flash=exp(-age*2.1);
  float initial=1.-exp(-age*2.18);
  vec3 ambient=mix(vec3(.305,.338,.411),vec3(1.),day);
  vec3 glow=vec3(1.,.422,.087);

  // Rising debris follows the wave across the actual receiving terrain.
  // The clear rim leads the dusty hydraulic jump. Columns raised by
  // foundations stay behind, while the moving face keeps shedding sand.
  vec3 veil=vec3(0.);
  float through=1.,contact=100.;
  float extent=min(1.88,front+.082);
  vec2 groundSpan=clipBox(eye,rd,vec3(-extent,-.29,-extent),vec3(extent,.42,extent));
  float scud=1.-smoothstep(.59,1.69,phase);
  // Street-level dust is integrated per receiving surface after the relay.
  if(survey>.5 && groundSpan.y>groundSpan.x && scud>.001){
    float stepSize=(groundSpan.y-groundSpan.x)/58.;
    float lift=.018+.13*smoothstep(.0,.44,t);
    float swell=.025+.148*smoothstep(0.,.62,t);
    float strain=.067+.15*pull;
    float dustFall=1.-smoothstep(.35,.92,t);
    float edge=1.-smoothstep(.84,1.46,front);
    for(int i=0;i<58;i++){
      float at=groundSpan.x+(float(i)+seed)*stepSize;
      vec3 p=eye+rd*at;
      float r=length(p.xz);
      float trail=front-r;
      if(trail<-.023||r>1.86)continue;
      float land=bed(p.xz);
      float h=p.y-land;
      if(h<-.007||h>2.28*max(lift,swell))continue;
      vec2 dir=p.xz/max(r,.007);
      float passed=sat(trail/strain);
      float wind=trail*21.-pull*6.8+h*18.;
      vec3 q=vec3((p.xz-dir*(.018*pull*cos(wind)+.076*front)),(p.y-.44*land)*1.34-.019*sin(wind)*pull-.153*t).xzy;
      q*=13.6/(.62+.67*pull);
      vec3 c=eddy(q+21.74)-.5;
      vec3 w=eddy(q*2.47+c.zxy*1.32+vec3(0.,-3.8*t,0.))-.5;
      vec3 f=eddy(q*6.1+w*2.05+c.yzx)-.5;
      float n=.542*c.r+.304*w.b+.154*f.g;
      float m=.51*c.b+.31*w.r+.18*f.g;
      float ridge=(trail/strain-.8)+.68*n+.25*m;
      float mass=length(vec2(ridge,h/lift))-1.29*n-1.41*m;
      float roll=(1.-smoothstep(.23,1.06,mass))*dustFall;
      float plume=h/swell+.43*r-1.89*n-1.5*m;
      float skirt=(1.-smoothstep(.12,.96,plume))*(1.-smoothstep(.51,1.53,r))*.73;
      float soil=(1.-.88*smoothstep(.018,.14,land))*max(roll,skirt)*smoothstep(.025,.93,passed)*(1.-smoothstep(1.44,1.86,r));
      // Narrow, fleeting condensation at the leading face. Vary the
      // optical width with the integration step to keep a continuous arc.
      float rim=(trail-.012+.007*n)/(.0049+.35*stepSize);
      float air=exp(-rim*rim)*edge*(1.-smoothstep(.0,.017+.041*pull,h))*.35;
      float wake=smoothstep(.031,.114,trail+.02*m);
      float opacity=1.-exp(-(soil*wake+air)*stepSize*scud*smoothstep(.02,.62,age)*(.5+sat(.56+3.3*n))*(55.-24.*pull));
      if(opacity<.001)continue;
      float slope=c.r+.5-eddy(q+21.74+sun*.32).r;
      float scatter=sat(.26+.32*h/lift+.72*n+.67*slope+.192*f.b+.191*roll);
      vec3 albedo=mix(vec3(.185,.147,.13),vec3(.857,.733,.584),scatter);
      albedo*=.54+.46*smoothstep(.03,.24+.54*t,r);
      vec3 dust=albedo*ambient+(.033+.37*fire)*glow*fire*exp(-r*3.68)*(.8+scatter);
      dust=mix(dust,vec3(1.,.921,.809)*(.62+.38*day),air/(.001+soil*wake+air));
      dust+=vec3(1.,.8,.53)*flash;
      veil+=through*opacity*dust;
      through*=1.-opacity;
      if(contact>90. && through<.99)contact=at+(.5-seed)*stepSize;
      if(through<.012)break;
    }
  }

  // The fireball detaches slowly. The hot centre punches up through a
  // wider rolling torus, then entrains colder, soot-laden air in its wake.
  float liftOff=smoothstep(.032,.396,t)*(1.-smoothstep(.41,.786,t));
  float altitude=.013+.027*initial+.725*t+.947*spread+.044*min(3.,linger)+.062*liftOff;
  float cap=.016+.054*initial+.475*t+.61*spread+.032*min(3.,linger);
  float curl=smoothstep(.036,.48,t);
  float dome=cap*(.934-.646*smoothstep(.01,.52,t));
  float bend=.053*spread+.028*min(2.9,linger);
  float width=min(1.986,cap*1.39+bend*altitude+.037);
  vec2 bounds=clipBox(eye,rd,vec3(-width,-min(.29,cap),-width),vec3(width,min(2.67,altitude+1.62*dome),width));
  float first=100.,tr=1.;
  vec2 contactSum=vec2(0.);
  vec3 light=vec3(0.);
  float decay=(1.-smoothstep(2.8,7.,phase))*(1.-smoothstep(3.74,5.09,length(eye.xz)));
  if(bounds.y>bounds.x){
    float stride=(bounds.y-bounds.x)/76.;
    float core=.013+.146*t+.016*pull;
    float detached=smoothstep(.88,2.54,phase);
    float churn=t+.109*linger;
    float spin=1.51*curl-.13+.53*churn;
    mat2 tumble=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
    float halo=smoothstep(.21,.39,t)*(1.-smoothstep(.55,.918,phase));
    for(int i=0;i<76;i++){
      float at=bounds.x+(float(i)+seed)*stride;
      vec3 p=eye+rd*at;
      float level=sat(p.y/altitude);
      vec3 u=p;
      u.xz-=bend*vec2(1.,.33)*max(.0,u.y);
      u.xz-=vec2(.026,.018)*sin(vec2(8.17,13.43)*level-churn*6.63)*t;
      float r=length(u.xz);
      float span=r/cap;
      vec2 dir=u.xz/max(.001,r);
      float top=(p.y-altitude)/dome;
      float radial=span-.672*curl;
      float crown=length(vec2(radial/(1.-.634*curl),top+.274*curl*span*span))-.969;
      float centre=length(vec2(span/.812,top-.164*curl))-1.006;
      float head=min(crown,centre);
      float root=1.-smoothstep(.0,.32,level);
      float funnel=(1.04-.96*detached)*root+1.46*pow(level,4.)+.148*sin(15.*level-5.*churn);
      float stem=max(r/core-(1.+funnel),(u.y-altitude)/core);
      float sheet=0.;
      if(halo>.0 && span<1.21 && level>.11 && level<.78){
        // Thin disturbed bands of vapour, drawn inward and lifted
        // around the stem as the torus rolls over the top.
        vec3 drift=eddy(vec3(8.*p.xz,9.-4.9*t))-.5;
        float flange=level-.446-.17*t-.102*exp(-5.91*span)-.046*drift.r+.026*span+.016*drift.g;
        vec2 rings=vec2(flange,flange+.093)/vec2(.018,.0095);
        vec2 falloff=exp(-rings*rings);
        float aperture=span+.21*drift.b;
        sheet=halo*dot(falloff,vec2(.178,.064))*(1.-smoothstep(.59,1.09,aperture))*
          smoothstep(.26,.42,aperture)*sat(.41+drift.r*1.49+.85*drift.g);
      }
      if((head>.63&&stem>1.15&&sheet<.001)||p.y<-.22)continue;
      if(p.y<.275 && p.y<bed(p.xz)-.009)continue;

      // Inward flow in the stalk, outward flow across the crown. Lift
      // the inner rim and overturn the outer folds into the cooler air.
      vec2 arc=vec2(r-.676*cap,p.y-altitude+.089*dome);
      vec2 delta=(tumble*arc-arc)*smoothstep(.25,.67,span)*curl*(1.-smoothstep(.78,2.42,abs(top)));
      vec3 vap=u-vec3(0.,altitude,0.);
      vap.xz+=dir*.61*delta.x;
      vap.y+=.71*delta.y;
      vap*=3.91/(.083+.85*cap);
      vap.y-=.813*churn;
      vec3 q=u;
      q.xz+=dir*delta.x*.82;
      q.y+=delta.y*.82-altitude;
      q*=6.46/(.127+.78*cap);
      q.y-=2.94*churn;
      q+=vec3(33.12,11.23,23.71);
      vec3 body=eddy(q*.658)-.5;
      q+=.64*body.zxy;
      vec3 cell=eddy(q)-.5;
      vec3 q1=q*2.33+cell.yzx*1.18+vec3(0.,-1.7*churn,0.);
      vec3 w=eddy(q1)-.5;
      vec3 f=eddy(q*5.58+2.07*w.zxy+.8*cell)-.5;
      vec3 grit=eddy(q*13.2+f*2.43+w)-.5;
      float n=.473*cell.r+.261*w.g+.131*f.b+.071*grit.r+.064*body.g;
      float m=.54*cell.b+.243*w.r+.121*f.r+.096*grit.g;
      vec3 curlPoint=vap+.266*body.yzx+.126*w.xyz;
      float bulb=lobes(curlPoint);
      float smallFold=lobes(curlPoint*2.17+.237*cell.yzx+.15*f.xyz);
      float noise=.614*n+.373*m+.219*body.r+.84*bulb+.32*smallFold;
      float clump=head-noise;
      float cloud=1.-smoothstep(-.138,.095,clump);
      float updraft=(1.-smoothstep(-.24,.36,stem-1.91*noise-.51*cell.g))*smoothstep(.016,.126,t);
      // As heavier material settles, open up sight lines near the
      // ground before the upper cloud shears apart.
      float loft=smoothstep(-.11,.004+.68*detached,p.y-.101*linger+.116*noise);
      updraft*=mix(1.,loft,detached);
      if(survey<.5)updraft*=smoothstep(-.061,.103,p.y)*smoothstep(.041,.226,at);
      float density=max(cloud,updraft*.898)*max(.16,1.+1.39*n+.94*m+1.29*bulb+.438*smallFold)+sheet;
      if(density<.002)continue;
      float opacity=1.-exp(-density*stride*(15.7/max(.125,dome*2.82))*max(.07,decay));
      if(first>90. && opacity>.006)first=at+(.5-seed)*stride;
      // From below the cloud, track the mean of its leading optical
      // layer. A single thin, jittered sample is unstable at a ridgeline.
      if(survey<.5){
        float lead=tr*opacity*tr*tr*tr;
        contactSum+=vec2(at,1.)*lead;
      }
      // Sample along the light for the shadow side of each fold.
      float large=cell.r-eddy(q+sun*.42).r;
      float fine=w.g-eddy(q1+sun*.37).g;
      float detail=f.b-eddy(q*5.58+2.07*w.zxy+.8*cell+sun*.32).b;
      float skin=bulb-lobes(curlPoint+sun*.29);
      float scatter=.356*large+.218*fine+.125*detail+.086*grit.b+.661*skin+.31*bulb+.134*smallFold;
      float slope=mix(span,radial*2.67,curl*smoothstep(.45,.69,span));
      vec3 normal=normalize(vec3(dir.x*slope,top*.71,dir.y*slope)+vec3(.001));
      float above=smoothstep(-.41,.643,top);
      float irradiance=dot(sun,normal);
      float lit=sat(.467+.226*irradiance+.139*above+scatter+.326*n+.174*m+.096*f.r);
      // Indirect desert bounce, rim scattering and hot filaments are
      // visible beneath the self-shadowing crown even against the sun.
      float occlusion=mix(.74+.133*root,1.,cloud)*(.76+.24*max(above,smoothstep(.18,.89,span)));
      lit*=occlusion;
      float rim=smoothstep(.69,1.19,span)*(.49+.51*sat(irradiance));
      vec3 shade=mix(vec3(.135,.116,.103),vec3(.939,.871,.819),lit);
      shade+=vec3(.26,.212,.169)*root*(.21+.68*detached);
      shade+=.14*smoothstep(.14,.986,top)*sat(.49+irradiance+scatter);
      shade+=vec3(.18,.15,.137)*rim*(.57+scatter);
      vec3 ash=shade*ambient;
      float heat=fire*(.586+.449*(1.-sat(span)))-.237*pull-.27*above*curl;
      heat+=.191*flash+1.126*n+.967*m+.28*f.r+.184*grit.b-.27*bulb-.21*smallFold;
      heat-=.17*curl*root+.096*curl;
      float flicker=smoothstep(.012,.331,heat)*fire;
      vec3 gas=mix(ash,ember(heat),flicker);
      gas+=glow*(.061+.47*fire)*fire*fire*(1.-above*.59)*exp(-1.49*span);
      gas+=glow*.29*fire*(1.-above)*(.54+lit)*curl;
      float under=exp(-1.44*abs(top+.71))*cloud+updraft*.22;
      float embers=smoothstep(.018,.58,.19+.743*m+.67*n+.32*f.r+.23*grit.r-.31*t-.24*bulb);
      gas+=vec3(1.28,.32,.046)*under*(.137+embers)*smoothstep(.17,.47,t)*(1.-smoothstep(.39,1.07,phase));
      vec3 vapour=ambient*vec3(.855,.828,.797)*(.92+.34*n+.26*sat(irradiance))+.19*fire*glow;
      gas=mix(gas,vapour,sheet/density);
      light+=gas*opacity*tr;
      tr*=1.-opacity;
      if(tr<.013)break;
    }
  }
  if(contactSum.y>.0001)first=contactSum.x/contactSum.y;
  float alpha=1.-tr*through;
  if(alpha<.009)discard;
  float shell=smoothstep(-.071,.068,first-contact);
  vec3 c=mix(light+tr*veil,veil+through*light,shell)/alpha;
  float depth=min(first,contact);
  if(depth>90.)discard;
  vec3 haze=mix(vec3(.039,.047,.071),vec3(.768,.632,.524),day);
  c=mix(c,haze,(.083+.24*smoothstep(1.,5.,phase))*sat(depth*.51)*smoothstep(.073,.7,t));
  // Store premultiplied colour and linear ray distance. The mask in
  // blue corrects interpolation across partially covered samples.
  alpha*=decay;
  // The same veil that softens the horizon hides the foot of the
  // column. Above the blowing dust the silhouette stays distinct.
  if(survey<.5){
    float altitudeHere=max(0.,eye.y+rd.y*depth);
    float open=smoothstep(.005,.602,altitudeHere);
    float depthHaze=1.-exp(-depth*2.78);
    float skirting=1.-smoothstep(1.26,2.13,phase);
    depthHaze*=1.-fire;
    float swept=front-length(eye.xz);
    float gust=smoothstep(-.036,.057,swept)*(1.-smoothstep(.076,.244,swept));
    c+=(1.-day)*vec3(.174,.068,.027)*smoothstep(.21,.38,phase)*(1.-smoothstep(.44,.78,phase));
    alpha*=1.-.87*gust*(1.-smoothstep(.009,.134,eye.y))*(1.-smoothstep(.21,.91,rd.y));
    alpha*=1.-(.86+.14*skirting)*depthHaze*(1.-open);
    c=mix(c,haze,.38*depthHaze*(1.-smoothstep(.03,.85,altitudeHere)));
  }
  plume=vec4(min(c,vec3(1.))*alpha,alpha);
  float encoded=depth*24.;
  distanceMap=vec4(floor(encoded)/255.,fract(encoded),1.,1.);
}
