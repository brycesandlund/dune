// Integrate the bright column and the terrain-hugging surge separately.
// Both use the same ray, with all distances in units of the scar radius.
// The accumulated optical depth keeps foreground dust in front of the
// rising cloud even as the camera moves from above it to below the cap.
layout(location = 0) out vec4 plume;
layout(location = 1) out vec4 distanceMap;
uniform sampler2D bedMap;
uniform float bedLevel;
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
  return (height.r+height.g/255.-.5)*6.-bedLevel;
}

// The light march uses the same swollen lobes as the view march. Work in
// units of the current radius to keep the samples on the rising material.
uniform vec4 crown;
const vec2 crosswind=vec2(1.,.32);
struct Thermal {
  float height;
  float lift;
  float roll;
  float wind;
  float curl;
  float erosion;
  float separation;
};
float joinFields(float a,float b,float k){
  float h=sat(.5+.5*(a-b)/k);
  return mix(b,a,h)+k*h*(1.-h);
}
vec2 rotateFlow(vec2 v,float a){
  vec2 m=vec2(cos(a),sin(a));
  return v.x*m+v.y*vec2(-m.y,m.x);
}
// Inverse flow around the outside of the torus. Never wrap the centre
// around the axis. The column shears upward independently of the rim.
vec3 circulation(vec3 p,Thermal s,float span,float level){
  vec2 axis=p.xz/max(.012,span);
  vec2 arm=vec2(span-.649,p.y+.012);
  float angle=s.curl*smoothstep(.19,.56,span)*(1.-smoothstep(.36,1.13,abs(p.y)));
  vec2 offset=rotateFlow(arm,angle)-arm;
  float entrained=1.-smoothstep(-.78,-.09,p.y);
  float slip=s.lift*.731*entrained;
  vec3 q=p+vec3(axis.x*offset.x,offset.y,axis.y*offset.x);
  q.xz=rotateFlow(q.xz,.038*level+.088*s.lift);
  q.y-=s.lift*.23+slip;
  return q;
}
// x is signed depth inside the billows, y the cap / stalk blend, zw
// the coarse folds. Do the expensive fine erosion only along visible rays.
vec4 mantle(vec3 p,Thermal s,out vec3 flow){
  float level=sat(1.+p.y/s.height);
  vec3 u=p;
  u.xz-=crosswind*s.wind*level*level;
  u.xz-=vec2(.038,.027)*s.roll*sin(level*vec2(11.7,9.2)-s.lift*3.75);
  float r=length(u.xz);
  float turn=s.roll;
  float y=u.y+turn*(.062*r+.039*u.x-.018*u.z);
  float ring=.341-length(vec2(r-.676,y*1.161));
  float centre=.38-length(vec2(r*.551,y-.069));
  // A low, flattened ignition. The lower edge brakes against the
  // ground while the plume pours up through the middle of the torus.
  float underside=1.-smoothstep(-.72,-.031,u.y);
  float sphere=.963-length(vec3(u.x,y*(1.14-.24*underside),u.z));
  sphere-=.052*underside*smoothstep(.36,.8,r);
  float head=mix(sphere,joinFields(ring,centre,.19),turn);
  float taper=1.-smoothstep(.01,.346,level);
  float shaft=.153+.274*taper+.192*(level*level*level*level)+.295*(1.-turn)+.012*sin(14.*level-6.61*s.lift);
  float stem=min(shaft-r,-p.y+.077)-.46*s.separation*taper;
  float capPortion=smoothstep(-.09,.134,head-stem);
  float shell=joinFields(head,stem,.146);
  flow=vec3(0.);
  if(shell<-.293)return vec4(shell,capPortion,0.,0.);
  vec3 q=circulation(u,s,r,level);
  // Roll the head at different rates around the column. A slower,
  // larger swell breaks the symmetry without swimming over the rim.
  vec3 churn=eddy(1.94*u-vec3(.173,.543,.21)*s.lift+4.73)-.5;
  q+=.143*churn.gbr*s.roll;
  vec3 broad=eddy(q*3.48+vec3(17.13,1.55,32.48))-.5;
  vec3 curl=eddy(q*8.13+.949*broad.yzx+vec3(.0,-.61*s.lift,0.))-.5;
  flow=q*4.18+vec3(1.433,5.643,2.055)+.355*broad.zxy+.164*curl;
  vec4 cell=textureLod(cells,flow/7.,0.)-.46;
  float folds=dot(cell,vec4(.56,.263,.119,.058));
  float ridge=.46*broad.b+.222*broad.r+.461*curl.g+.437*churn.r;
  float rim=mix(.73,1.,capPortion);
  float displacement=(.236*ridge+.123*curl.b+.429*folds)*s.erosion*rim;
  displacement*=1.-.93*smoothstep(.054,.267,-shell);
  // Erosion breaks up the surface without severing the central updraft.
  float column=min(.109+.157*taper+.082*level*level-r,-u.y+.01)-.51*s.separation*taper;
  return vec4(joinFields(shell+displacement,column,.058),capPortion,folds,ridge);
}
float occluder(vec3 p,Thermal s){
  vec3 unused;
  float shell=mantle(p,s,unused).x;
  return smoothstep(-.097,.074,shell);
}
// Probe the same field along the light, with wider steps for distant
// blockers. The warm, indirect lobe stays visible on the shaded side.
vec3 cloudLight(vec3 p,Thermal s,float grainLight,float skin,float crownWeight){
  float nearDepth=occluder(p+.066*sun,s);
  float midDepth=occluder(p+.213*sun,s);
  // Distant lobes cast broader shadows. Use the projected cap for
  // this path and keep the individual puffs for the two short paths.
  vec3 highPoint=p+sun*.492;
  highPoint.xz-=crosswind*s.wind;
  float ceiling=.94-.609*s.roll;
  float overhead=length(vec3(highPoint.xz,highPoint.y/ceiling));
  float farDepth=1.-smoothstep(.745,1.12,overhead);
  float skyDepth=1.-smoothstep(.73,1.14,length(vec3(p.xz,(p.y+.24)/ceiling)));
  float path=nearDepth*1.24+midDepth*2.33+farDepth*3.78;
  float direct=exp(-max(0.,path+skin));
  float soft=exp(-.423*path);
  float sky=(1.-skyDepth)*.37+.63*soft;
  vec3 light=mix(vec3(.93,.717,.528),vec3(1.,.915,.764),smoothstep(.12,.64,sun.y));
  float altitude=smoothstep(-.332,.59,p.y+.11);
  float high=altitude*crownWeight;
  vec3 fill=vec3(.10,.079,.072)+sky*vec3(.127,.148,.19)+vec3(.066,.069,.074)*high;
  vec3 sunlit=light*(.536*direct+.17*soft)*(.429+.853*grainLight)*(.369+.631*high);
  vec3 shade=fill*(.628+.559*grainLight)+sunlit;
  shade*=mix(vec3(.79,.663,.529),vec3(1.),crownWeight);
  return shade*mix(vec3(.195,.233,.319),vec3(1.),day);
}
// A thin layer of pale suspended material is drawn up at the centre
// before the faster outer folds lift its rim. Evaluate in the same ray
// as the stem so that the far arc passes behind it, including from below.
float entrainedBand(vec3 p, Thermal s, float rise) {
  float f=1.+p.y/s.height;
  float y=.396+.19*rise;
  if(abs(f-y)>.245)return 0.;
  vec2 u=p.xz-s.wind*crosswind*f;
  float r=length(u);
  if(r>1.02)return 0.;
  vec3 gust=eddy(vec3(u*3.1,5.427-.79*rise))-.5;
  vec3 fray=eddy(vec3(u*12.6+gust.rg,4.57*f-1.68*rise))-.5;
  float band=f-y-.323*exp(-5.97*r)-.051*gust.r-.012*fray.r;
  band+=.047*u.x-.056*u.y;
  float radial=r-.133*gust.g-.048*fray.b;
  vec2 d=vec2(band,band+.084)/vec2(.032,.012);
  vec2 rings=exp(-d*d);
  float thin=sat(.36+1.49*gust.b+.627*fray.r+.27*fray.b);
  return dot(vec2(.344,.084),rings)*thin*smoothstep(.19,.33,radial)*
    (1.-smoothstep(.47+.124*rise,.764+.211*rise,radial));
}

void main(){
  if(phase<0.)discard;
  vec3 rd=normalize(cube-source);
  if(backs(rd))discard;
  vec3 eye=source*2.+origin;
  float seed=.5+(fract(jitter()+.57*textureLod(grain,gl_FragCoord.xy/512.,0.).r)-.5)*.694;
  float t=min(1.,phase);
  float pull=sqrt(t);
  float linger=max(0.,phase-1.);
  float fire=1.-smoothstep(.036,.684,t);
  float flash=exp(-age*2.1);
  vec3 ambient=mix(vec3(.305,.338,.411),vec3(1.),day);

  // Bound the rising cloud separately from the low dust, otherwise a
  // small ignition would receive the same step length as a mature cap.
  float altitude=crown.x;
  float cap=crown.y;
  float turn=crown.z;
  float detached=smoothstep(.84,2.59,phase);
  float current=t+.21*min(4.,linger);
  Thermal flowField=Thermal(altitude/cap,current,turn,crown.w/cap,
    .846*turn+.725*current,.089+.896*smoothstep(.0,3.3,age),detached);
  float width=min(1.991,cap*1.372+crown.w+.013);
  float highest=min(2.66,altitude+cap*(1.374-.555*turn));
  vec2 bounds=clipBox(eye,rd,vec3(-width,-min(.245,cap),-width),vec3(width,highest,width));
  float first=100.,tr=1.;
  vec2 contactSum=vec2(0.);
  vec3 light=vec3(0.);
  float hotLight=0.;
  float decay=(1.-smoothstep(2.8,7.,phase))*(1.-smoothstep(3.74,5.09,length(eye.xz)));
  if(bounds.y>bounds.x){
    float stride=(bounds.y-bounds.x)/100.;
    float advance=cap/stride;
    float energy=36.*exp(-1.87*age)+14.41*exp(-.302*age);
    float rimFire=smoothstep(.44,4.8,age)*(1.-smoothstep(9.,20.,age));
    float groundLight=1.-smoothstep(3.,15.,age);
    float feather=smoothstep(5.13,11.3,age)*(1.-smoothstep(15.43,28.41,age));
    float rise=smoothstep(4.5,25.,age);
    vec3 ribbon=mix(vec3(.135,.161,.219),vec3(.867,.825,.788),day)+vec3(.262,.147,.057)*fire;
    float split=smoothstep(.248,1.931,age);
    for(int i=0;i<100;i++){
      float at=bounds.x+(float(i)+seed)*stride;
      vec3 p=eye+rd*at;
      if(p.y<-.214)continue;
      vec3 local=(p-vec3(0.,altitude,0.))/cap;
      if(feather>.0){
        float mist=entrainedBand(local,flowField,rise)*feather;
        if(mist>.001){
          float coat=1.-exp(-mist*stride/cap*9.14);
          float lead=tr*tr*tr*tr*coat;
          contactSum+=vec2(at,1.)*lead;
          light+=ribbon*tr*coat;
          tr*=1.-coat;
        }
      }
      vec3 flow;
      vec4 wall=mantle(local,flowField,flow);
      if(wall.x<-.147){
        // Jump over known empty space on the original sampling lattice.
        // Keeping that lattice fixed avoids a crawling rim when a ray
        // saves or loses a step as the camera pulls back.
        if(wall.x<-.34 && (feather<.01 || local.y>-.17))i+=int((-.315-wall.x)*.69*advance);
        continue;
      }
      if(p.y<.275 && p.y<bed(p.xz)-.009)continue;

      // The broad folds follow the vortex. Smaller scales climb across
      // the surface and tear off in the wind as the crown slows down.
      vec3 drift=vec3(.071,-1.84,.046)*current;
      vec3 w=eddy(flow*3.11+drift)-.5;
      vec3 q=flow*2.55+w*.31+drift;
      float tufts=lobes(q);
      vec3 f=eddy(flow*7.33+.854*w.zxy+drift*2.14)-.5;
      vec3 grainPoint=flow*16.3+1.15*f.zxy+w+drift*3.18;
      vec3 fine=eddy(grainPoint)-.5;
      float shred=lobes(grainPoint*.433+fine*.29);
      float folds=tufts*.142+.069*w.r+.04*f.g+.022*fine.r+.036*shred;
      float depthIn=wall.x+folds*flowField.erosion;
      float density=smoothstep(-.036,.063,depthIn);
      density*=max(.068,.98+1.26*wall.z+.81*tufts+.742*w.r+.58*f.g+.332*fine.b+.341*shred);
      float skirt=smoothstep(-.15,.013+.69*detached,p.y-.097*linger+.125*wall.w);
      density*=mix(1.,skirt,detached);
      if(survey<.5)density*=smoothstep(-.061,.106,p.y)*smoothstep(.041,.226,at);
      if(density<.002)continue;
      float opacity=1.-exp(-density*(stride/cap)*22.53*max(.07,decay));
      if(first>90. && opacity>.006)first=at+(.5-seed)*stride;
      float lead=tr*opacity*tr*tr*tr;
      contactSum+=vec2(at,1.)*lead;

      float wrap=tufts-lobes(q+sun*.226);
      float fineShade=f.g+.5-eddy(flow*7.33+.854*w.zxy+drift*2.14+sun*.385).g;
      float speckle=.31*fine.r+.265*fine.b+.528*f.g+.29*w.r+.471*shred;
      float grainLight=sat(.545+1.02*fineShade+1.34*wrap+.731*speckle);
      float skin=-.802*fineShade-1.97*wrap-.727*speckle;
      vec3 ash=cloudLight(local,flowField,grainLight,skin,wall.y);
      float fast=exp(-age*.256);
      ash*=1.-.74*fast-.343*(1.-smoothstep(.083,.331,t));
      float root=1.-smoothstep(.0,.41,p.y/altitude);
      ash+=vec3(.061,.037,.021)*root*(.4+.6*day);
      float scorch=dot(wall.zw,vec2(1.21,.652))+.761*tufts+.596*w.r+.314*f.g+.146*fine.b+.251*shred;
      // A receding incandescent core lights the porous side from within.
      // The skin cools first, leaving narrow hot seams under the cap.
      float r=length(local.xz-crosswind*flowField.wind);
      float top=local.y+.22*turn;
      float shroud=(.323+.837*turn)*smoothstep(-.584,.548,top);
      float insulated=split*(.676+.559*turn)*scorch+split*shroud;
      float shaft=mix(.45,.057,turn)*groundLight;
      float rim=exp(-4.28*abs(top+.04))*wall.y;
      float glowLevel=mix(shaft,1.-.487*turn,wall.y)*mix(1.,.16,root*turn);
      float inside=1.16-smoothstep(.28,1.19,r)*.683;
      float trapped=exp(-max(-1.26,insulated)*3.73);
      float crust=1.-.58*(1.-turn)*smoothstep(.66,1.08,r);
      float heat=energy*inside*glowLevel*trapped*crust;
      heat+=rimFire*(rim+.116)*(.02+exp(-5.41*scorch)*.199);
      vec3 radiance=heat*mix(vec3(1.,.116,.009),vec3(1.,.384,.106),smoothstep(.15,3.99,heat));
      radiance+=rimFire*vec3(.129,.039,.009)*rim;
      radiance.b+=heat*smoothstep(.0,.744,.724-age)*.213;
      radiance+=vec3(.148,.061,.009)*rimFire*exp(-abs(top+.122)*3.38)*exp(-2.08*abs(scorch))*(.23+.39*groundLight);
      vec3 gas=sqrt(max(vec3(0.),1.-(1.-ash*ash)*exp(-radiance)));
      gas=mix(gas,vec3(.374,.267,.188)*(.38+.62*day)+vec3(.171,.056,.011)*groundLight,
        (1.-wall.y)*(.08+.517*root));
      hotLight+=tr*opacity*(1.-exp(-.612*heat));
      light+=gas*opacity*tr;
      tr*=1.-opacity;
      if(tr<.011)break;
    }
  }
  if(contactSum.y>.0001)first=contactSum.x/contactSum.y;
  // Integrate the moving dust only from the observer to the face of
  // the thermal. Clipping the ray at the bed keeps the far side of a
  // ridge out of the foreground. Thin fringes admit the layers behind.
  vec3 veil=vec3(0.);
  float through=1.,contact=100.;
  float extent=min(1.82,front+.065);
  vec2 groundSpan=clipBox(eye,rd,vec3(-extent,-.29,-extent),vec3(extent,.411,extent));
  float scud=1.-smoothstep(.62,1.72,phase);
  if(survey>.5 && groundSpan.y>groundSpan.x && scud>.001){
    float stepSize=(groundSpan.y-groundSpan.x)/52.;
    float lift=.018+.064*smoothstep(.012,.321,t);
    float swell=.033+.085*smoothstep(.014,.485,t);
    float strain=.033+.173*pull;
    // A brief upright skirt of lofted earth wraps the lower fireball.
    float launch=smoothstep(.22,1.74,age)*(1.-smoothstep(3.94,8.41,age));
    float jetHeight=.105*launch;
    float dustFall=1.-smoothstep(.38,.813,t);
    float edge=1.-smoothstep(.63,1.53,front);
    float hot=exp(-age*.18);
    float iris=1.-.281*(1.-exp(-age*7.21))*exp(-age*.18)*day;
    float capShadow=smoothstep(.08,.39,t)*day;
    vec2 leeward=crown.w*crosswind-sun.xz*altitude/max(.11,sun.y);
    for(int i=0;i<52;i++){
      float at=groundSpan.x+(float(i)+seed)*stepSize;
      float visible=1.-(1.-tr)*smoothstep(first-stepSize,first+stepSize,at);
      if(visible<.021)break;
      vec3 p=eye+rd*at;
      float r=length(p.xz);
      float trail=front-r;
      if(trail<-.035||r>1.83)continue;
      float land=bed(p.xz);
      float h=p.y-land;
      if(h<-.011)break;
      if(h>max(2.62*max(lift,swell),1.51*jetHeight))continue;
      vec2 dir=p.xz/max(r,.002);
      // Roll the windward lip forward while sand left by individual
      // streets and valley floors trails it in radial streamers.
      float bank=sat(trail/strain);
      float crest=1.-smoothstep(.47,1.86,trail/strain);
      float ripple=trail*17.6-pull*7.9+h*17.;
      vec2 swept=p.xz-dir*(.031*pull*cos(ripple)+.13*front);
      vec3 q=vec3(swept.x,(p.y-.53*land)*1.12-.031*sin(ripple)*pull-.136*t,swept.y);
      q*=14.1/(.617+.583*pull);
      vec3 c=eddy(q+21.74)-.5;
      vec3 w=eddy(q*2.91+c.zxy*1.54+vec3(.0,-3.44*t,.0))-.5;
      vec3 f=eddy(q*7.29+w*1.45+c.yzx)-.5;
      float puff=lobes(q*.71+c.yzx*.58+.232*w);
      float ray=textureLod(grain,(dir*65.+vec2(8.73,12.14)*(r+h*1.41)+c.rg*3.4+w.gb*2.78)/512.,0.).r-.5;
      float n=.509*c.r+.281*w.b+.152*f.g+.523*puff+.078*ray;
      float m=.5*c.b+.297*w.r+.17*f.g;
      float ridge=trail/strain-.751+.436*n+.293*m;
      float mass=length(vec2(ridge,h/lift))-1.24*n-1.02*m;
      float roll=(1.-smoothstep(.45,.981,mass))*dustFall;
      float finger=textureLod(grain,(dir*34.+vec2(1.,19.)*r+1.67*c.bg+h*7.)/512.,0.).b;
      float jets=smoothstep(.065,.211,trail)*(1.-smoothstep(.23,.65,trail));
      float plume=h/swell+.572*r-1.694*n-1.41*m-.46*jets*finger;
      float skirt=(1.-smoothstep(.26,.95,plume))*(1.-smoothstep(.48,1.51,r))*.816;
      float scouring=smoothstep(.01,.77,bank+.46*n+.173*ray)*smoothstep(-.008,.042,trail);
      float rising=(1.-smoothstep(.042,.404,r))*smoothstep(.01,.143,t);
      float spindrift=exp(-17.*abs(p.y-land-.039+.057*m))*jets*sat(finger*2.-.45);
      float soil=max(roll,skirt+rising*(.347+.47*n)*(1.-smoothstep(.0,swell*2.04,h)))*scouring;
      soil*=1.-smoothstep(1.44,1.82,r);
      soil*=1.-.91*smoothstep(.019,.147,land);
      // A thin, ragged mist runs slightly ahead of the dense wall.
      float rim=(trail-.012+.012*n+.009*ray)/(.012+.181*stepSize);
      float air=exp(-rim*rim)*edge*(1.-smoothstep(.0,.023+.064*pull,h))*.819;
      float spray=0.;
      if(launch>.001 && h>0. && r<.53){
        float slope=r-.614*cap-h*.64-.054*(m+n);
        float fan=exp(-slope*slope*89.)*smoothstep(.006,.048,trail);
        float tip=.71+.61*finger+.91*ray+.59*n+.34*m;
        spray=launch*fan*sat(tip-h/(jetHeight+.001))*(.302+.54*finger);
      }
      float head=soil+spray+.317*spindrift+.197*crest*scouring*exp(-h*31.)*(1.13+ray)*dustFall;
      float density=(head+air)*visible*scud*smoothstep(-.011,.012,h);
      float opacity=1.-exp(-density*stepSize*smoothstep(.0,.411,age)*max(.16,1.1+2.39*n)*(70.-32.*pull));
      if(opacity<.001)continue;
      float gradient=c.r+.5-eddy(q+21.74+sun*.435).r;
      gradient+=.53*(puff-lobes(q*.71+c.yzx*.58+.232*w+sun*.22));
      float facing=dot(dir,sun.xz);
      float scatter=sat(.17+.27*h/lift+.71*n+.67*gradient+.169*f.b+.107*roll+.166*facing);
      float shade=1.-.462*capShadow*(1.-smoothstep(.67*cap,1.23*cap,length(p.xz-leeward)));
      vec3 albedo=mix(vec3(.178,.149,.129),vec3(.831,.708,.589),scatter);
      albedo*=.688+.312*smoothstep(.014,.109+.435*t,r);
      vec3 dust=albedo*ambient*shade*iris;
      float irradiation=hot*exp(-r*2.56)*(.455+.433*scatter);
      dust+=mix(vec3(1.82,1.256,.713),vec3(1.,.381,.063),smoothstep(.26,4.463,age))*irradiation;
      dust+=vec3(.964,.528,.129)*spray*(.204+.37*n);
      vec3 litRim=mix(vec3(.133,.131,.15)+.776*hot*vec3(1.,.573,.239),vec3(.992,.938,.837),day);
      dust=mix(dust,litRim*(.601+.399*iris),air/(.001+head+air));
      dust+=vec3(1.,.829,.572)*flash;
      dust=mix(dust,vec3(.767,.64,.522)*ambient,.347*smoothstep(.354,1.,t));
      veil+=through*opacity*dust;
      through*=1.-opacity;
      if(contact>90. && through<.991)contact=max(.001,at-(seed+1.34)*stepSize);
      if(through<.012)break;
    }
  }
  float alpha=1.-tr*through;
  if(alpha<.009)discard;
  vec3 c=(veil+through*light)/alpha;
  float depth=min(first,contact);
  if(depth>90.)discard;
  vec3 haze=mix(vec3(.039,.047,.071),vec3(.768,.632,.524),day);
  c=mix(c,haze,(.083+.24*smoothstep(1.,5.,phase))*sat(depth*.51)*smoothstep(.073,.7,t));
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
  // RG carry the linear ray distance. B marks valid depth samples when
  // interpolating the edges. A carries heat through the foreground dust.
  plume=vec4(min(c,vec3(1.))*alpha,alpha);
  float encoded=depth*24.;
  distanceMap=vec4(floor(encoded)/255.,fract(encoded),1.,hotLight*through*alpha);
}
