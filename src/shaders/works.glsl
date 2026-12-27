varying vec3 rawPos;
varying vec3 norm;
varying vec4 paint;
varying vec2 st;
varying float rack;
varying float damage;
uniform float houseColour;
uniform vec4 scuffs[8];

// Wear follows the masonry. Recent strikes also char a broken patch
// centred on the impact, allowing for slope and depth of buttresses.
vec3 spalled(vec3 albedo, vec3 n, vec3 grainA, vec3 grainB, float dist){
  float radius=2.;
  for(int i=0;i<8;i++){
    vec4 hit=scuffs[i];
    if(hit.w<=0.)continue;
    vec3 off=(point-hit.xyz)*hit.w;
    radius=min(radius,length(off-.73*n*dot(off,n)));
  }
  float d=radius+.44*(grainA.g-.5)+.22*(grainB.b-.5);
  float soot=1.-smoothstep(.22,1.35,d);
  float rim=smoothstep(.31,.53,d)*(1.-smoothstep(.55,.78,d));
  vec2 face=abs(n.y)>.73?point.xz:vec2(abs(n.x)>.69?point.z:point.x,point.y);
  vec2 warp=textureLod(grain,(face*.8+.5)/512.,0.).rg;
  vec2 torn=face+.38*warp+.097*grainB.gb;
  // Tension cracks follow the boundaries of broken, irregular blocks.
  // A few can split right through, most die away in stronger material.
  vec2 cells=torn*vec2(.187,.16)+.15*textureLod(grain,(face*.18+.5)/512.,0.).bg;
  vec2 home=floor(cells);
  vec2 local=fract(cells);
  float first=5., second=5.;
  for(int i=-1;i<=1;i++){
    for(int j=-1;j<=1;j++){
      vec2 offset=vec2(float(i),float(j));
      vec2 site=textureLod(grain,(home+offset+.5)/512.,0.).rg;
      vec2 reach=offset+site-local;
      float r=dot(reach,reach);
      second=min(second,max(r,first));
      first=min(r,first);
    }
  }
  float seam=sqrt(second)-sqrt(first);
  float split=textureLod(grain,(torn*.23+.5)/512.,0.).r;
  float width=(.011+.011*damage+.026*soot)*(.36+split);
  float cut=1.-smoothstep(width,width+.021,seam);
  float lip=1.-smoothstep(.01,.036,abs(seam-width-.028));
  float exposed=smoothstep(.59,1.17,damage+.82*soot+.77*(split-.47))*(1.-smoothstep(111.,264.,dist));
  vec3 rocks=vec3(.71,.61,.52)*(.21+.62*grainB.g);
  albedo=mix(albedo,rocks,rim*.37+lip*exposed*.52);
  return albedo*(1.-.68*cut*exposed)*(1.-.82*soot);
}
vec3 finishMetal(vec3 n,vec3 rd, float dist, float shine){
  // Procedural enamel, dust in seams and exposed primer on worn edges.
  // Texture coordinates move with the actual assembly.
  vec3 p=rawPos;
  vec2 uv=p.xz+vec2(.472,1.18)*p.y;
  vec3 broad=texture2D(grain,(uv*.49+.5)/512.).rgb;
  vec3 flake=texture2D(grain,(uv*9.2+broad.rg*1.7)/512.).rgb;
  vec3 speck=texture2D(grain,(uv*113.)/512.).rgb;
  float kind=paint.a;
  float worn=step(.5,kind)*(1.-step(1.5,kind));
  vec2 edge=min(st,1.-st)/max(fwidth(st),vec2(.0001));
  float corner=1.-smoothstep(.0,1.3,min(edge.x,edge.y));
  float seams=1.-smoothstep(.0,.025,min(min(st.x,st.y),1.-max(st.x,st.y)));
  float faceUp=max(.0,n.y);
  vec3 base=paint.rgb;
  if(kind>10.5 && kind<11.5 && base.r<.16 && houseColour>.5){
    base=houseColour>1.5?vec3(.04,.152,.26):vec3(.33,.038,.02);
  }
  if(kind>5.5 && kind<6.5){
    float mark=fract(dot(rawPos,vec3(.63,.37,.43)));
    base*=mix(.085,1.,smoothstep(.35,.45,mark));
  }
  float streak=noise((p.xz*vec2(.67,1.37)+p.y*.03)*4.4);
  float pit=smoothstep(.54,.81,dot(broad,vec3(.49,.33,.18))+.42*(flake.z-.5)+.24*(speck.b-.5));
  float cut=sat(.19*corner+.25*seams)*(.3+.62*flake.r)*(1.-smoothstep(28.,185.,dist));
  float surface=sat(.69*broad.r+.31*streak);
  float stone=step(4.5,kind)*(1.-step(5.5,kind));
  float cloth=step(3.5,kind)*(1.-step(4.5,kind))+step(10.5,kind);
  float matte=max(max(cloth,stone),step(6.5,kind));
  vec3 albedo=base*(.56+.39*surface+.26*flake.r+.22*speck.g);
  albedo*=1.-(.15+.21*worn)*seams;
  albedo=mix(albedo,vec3(.293,.119,.045),pit*(.16+.7*worn)*(1.-matte));
  albedo=mix(albedo,vec3(.56,.376,.246),(.031+.18*faceUp)*(.34+surface)*(1.-matte));
  albedo+=vec3(.15,.128,.104)*cut*(1.-matte);
  float thin=max(.001,length(fwidth(point)));
  if(kind>4.5&&kind<5.5){
    // Course lines, offset formwork and deposited grime on poured walls.
    vec2 q=vec2(abs(n.x)>.71?point.z:point.x,point.y);
    vec2 r=q/vec2(5.24,2.7);
    r.x+=.5*mod(floor(r.y),2.);
    float section=textureLod(grain,(floor(r)+.5)/512.,0.).g;
    vec2 gap=.5-abs(fract(r)-.5);
    float seam=1.-smoothstep(.0,.027+thin,min(gap.x*5.24,gap.y*2.7));
    float edge=1.-smoothstep(.0,.129+thin,min(gap.x*5.24,gap.y*2.7));
    float grime=rockNoise(q*vec2(2.04,.31),thin);
    albedo*=1.+(.112*(section-.5)+.11*(grime-.5)-.22*seam-.05*edge)*(1.-smoothstep(.04,.67,thin))*(1.-abs(n.y));
  }
  if(kind>6.5)albedo=base*(.9+.18*speck.r);
  if(damage>.001&&dist<490.)albedo=spalled(albedo,n,broad,flake,dist);
  // Close woven yarn and a lengthwise rib on soft equipment.
  float detail=cloth*(1.-smoothstep(1.1,6.,dist));
  // Woven thread directions disappear once smaller than a pixel.
  // Warp the weave around wrinkles to avoid marching parallel stripes.
  vec2 weave=vec2(dot(p,vec3(2711.,1549.,1938.)),dot(p,vec3(826.,-2271.,1083.)));
  weave+=2.71*speck.xy+1.1*flake.rg;
  vec2 loom=sin(weave)*(1.-smoothstep(vec2(1.14),vec2(3.47),fwidth(weave)));
  float rib=loom.x*.63+loom.y*.37;
  vec3 fibre=texture2D(grain,(uv*327.+.8*speck.rg)/512.).rgb;
  albedo+=cloth*vec3(.037,.027,.018);
  albedo*=1.+.14*detail*(rib+1.21*(fibre.r-.5))+.17*cloth*(speck.g-.5);
  float dust=detail*smoothstep(.41,.69,flake.r*.5+speck.g*.4+fibre.g*.1);
  albedo+=dust*vec3(.061,.039,.014)*(.24+faceUp);
  if(kind>4.3&&kind<4.47){
    // The grain follows the body, even while it bounds across the sand.
    vec2 coat=vec2(p.x+.62*p.z,p.y+.53*p.z-.41*abs(p.x));
    vec2 gust=textureLod(grain,coat*vec2(.17,.07),log2(max(1.,thin*72.))).rg;
    vec3 hairs=textureLod(grain,coat*vec2(4.31,1.08)+gust*.022,log2(max(1.,thin*1430.))).rgb;
    float weaveLight=dot(hairs-.5,vec3(.46,.27,.24))+.42*(gust.x-.5);
    albedo=base*(1.13+weaveLight+.24*speck.g);
    n=normalize(n+(hairs-.5)*.19);
  }
  float finishScale=kind>12.5&&kind<13.5?.05:1.;
  n=normalize(n+finishScale*((.036+.17*worn)*(flake-.5)+.069*(speck-.5)));
  float incidence=sat(dot(sun,n));
  float skylight=sat(.51+.49*n.y);
  float bounce=sat(.56-.45*n.y);
  vec3 indirect=vec3(.216,.279,.361)*skylight+vec3(.418,.278,.147)*bounce+vec3(.13,.115,.114);
  vec3 direct=vec3(1.21,.94,.69)*shine*incidence;
  vec3 reflection=reflect(rd,n);
  float fres=pow(sat(1.-abs(dot(n,rd))),4.);
  float spec=pow(sat(dot(sun,reflection)),48.+53.*(1.-worn));
  vec3 col=albedo*(indirect+direct+vec3(.25,.32,.45)*nightSkyFill(n));
  col+=(.025+.09*fres+.22*cut)*(1.-.64*worn)*(1.-.88*matte)*skylight;
  col+=spec*shine*(.12+.19*surface)*(1.-.74*matte);
  col+=cloth*(.018+.126*fres)*(.73+.17*rib*detail)*(skylight+.37);
  if(kind>6.5 && kind<7.5){
    // Warm rough skin catches light along the cheek. The fold under
    // each brow stays cool even against the bright ground.
    float brow=smoothstep(.123,.148,p.y)*(1.-smoothstep(.15,.16,p.y));
    float socket=brow*smoothstep(.011,.024,abs(p.x))*(1.-smoothstep(.05,.07,abs(p.x)));
    col+=vec3(.074,.035,.019)*(.43+.59*skylight)+vec3(.046)*spec*shine;
    col*=1.-.47*socket+.135*(fibre.g-.5);
  }
  if((kind>1.5 && kind<2.5)||kind>11.5){
    float sunGlare=pow(sat(dot(sun,reflection)),148.);
    // Mirror the sky and a distorted strip of sand across curved glass.
    float ridge=.025+.02*sin(22.*reflection.x)+.04*sin(13.*reflection.z);
    float sky=smoothstep(ridge-.015,ridge+.035,reflection.y);
    vec3 env=mix(vec3(.34,.196,.084)*sat(.93+reflection.y),air(reflection)*vec3(.48,.537,.649),sky);
    col=base*(.66+.62*shine)+env*(.18+.58*fres)+shine*sunGlare;
    if(kind>12.5 && kind<13.5){
      // A polarised amber coating and a rolling highlight over the
      // physical cabin. Pick up wind-driven scratches near the seals.
      vec3 tint=mix(vec3(.823,.427,.04),vec3(1.19,.861,.206),sky*.56+.41*fres);
      float grit=smoothstep(.57,.74,dot(fibre+flake,vec3(.15,.2,.15)));
      float etch=smoothstep(.28,.67,streak)*grit*(1.-smoothstep(2.7,16.,dist));
      float belt=1.-smoothstep(.031,.169,abs(reflection.y+.081));
      col=tint*(env*(.94+.53*fres+.27*shine)+.465+.18*belt+.11*etch);
      col+=vec3(.521,.322,.081)*pow(sat(dot(sun,reflection)),13.)*shine;
      col+=1.47*shine*sunGlare;
    }else if(kind>11.5) {
      // Copper interference coating on the guard's polarised visor.
      // The reflected sun and sand line move independently of the head.
      float edgeFade=smoothstep(.098,.123,p.y)*(1.-smoothstep(.15,.17,p.y));
      float streak=smoothstep(.72,.95,fibre.g*.56+fibre.r*.44);
      vec3 coat=mix(vec3(.83,.35,.076),vec3(.95,.68,.32),smoothstep(.04,.92,reflection.y));
      vec3 mirrored=env*coat*(.98+fres);
      col=base*.23+mirrored*(.27+.82*edgeFade)+vec3(1.,.88,.51)*shine*(sunGlare+.04*streak);
    }
  }
  return col;
}
void main(){
  vec3 delta=point-eye;
  float dist=length(delta);
  vec3 rd=delta/dist;
  vec3 n=normalize(norm);
  if(dot(rd,n)>0.)n=-n;
  bool cityBlock=rack>3.5;
  float edge=(cityBlock||rack<0.)?(rack>4.5?smoothstep(314.,474.,dist):smoothstep(2500.,3250.,dist)):smoothstep(1310.,1610.,dist);
  if(pulse.y>.5 && rack<4.5)edge=0.;
  if(rack<5.5 && edge>randomPixel(gl_FragCoord.xy))discard;
  float near=1.-smoothstep(804.,937.,length(delta.xz));
  float lit=mix(1.,visibility(point.xz),near)*skyLight.z;
  vec2 occlusion=combinedShade(point);
  lit*=occlusion.x*stormBeam(point);
  if(lit>.001)lit*=1.-castAt(point,n);
  float span=max(length(dFdx(point)),length(dFdy(point)));
  vec3 col=surfaceLight(finishMetal(n,rd,dist,lit),n);
  if(cityBlock && paint.a>4.5 && paint.a<5.5 && abs(n.y)<.57){
    // Deep narrow slots in the stone rather than a fully glazed facade.
    vec2 elevation=vec2(abs(n.x)>.71?point.z:point.x,rawPos.y);
    vec2 bay=elevation/vec2(4.836,4.313);
    vec2 brick=floor(bay);
    float cell=skyNoise(brick+floor((abs(n.x)>.71?point.x:point.z)/96.));
    float row=smoothstep(3.2,5.2,rawPos.y)*smoothstep(.26,.37,cell);
    vec2 pane=abs(fract(bay)-vec2(.5,.65));
    float aperture=(1.-smoothstep(.178,.218+span*.16,pane.x))*(1.-smoothstep(.079,.12+span*.14,pane.y));
    float light=smoothstep(.64,.77,cell)*skyLight.x*(1.-smoothstep(.29,.66,damage));
    col=mix(col,col*.217+light*vec3(.89,.393,.083),row*aperture*(1.-smoothstep(.48,2.22,span)));
  }
  bool cliff=paint.a>9.5&&paint.a<10.5;
  if(cliff)col=surfaceLight(glassField(sandstone(n,span,dist,lit)),n);
  col=streetlight(col,paint.rgb,n);
  if(hall.w!=0.){
    vec2 surface=rawPos.xz+vec2(.43,1.24)*rawPos.y;
    vec3 cloth=texture2D(grain,(surface*118.+.5)/512.).rgb;
    vec3 grit=texture2D(grain,(surface*3.17+.5)/512.).rgb;
    float layer=rockNoise(vec2(rawPos.y*1.8,surface.x*.23),span*2.);
    float grainTone=.514+.32*cloth.x+.28*grit.y+.26*layer;
    col=insideLight(col,paint.rgb*grainTone,n);
  }
  if(rack>2.5 && rack<3.5){
    // Two braziers flank the pool. A cool shaft from the opening above
    // catches the raised metalwork and the shoulders of the mantle.
    vec3 b=normalize(vec3(.68,.82,eye.z>point.z?.78:-.78));
    float key=.23+.58*sat(dot(n,b))+.22*sat(n.y);
    col*=.59;
    float reflectance=pow(sat(dot(b,reflect(rd,n))),29.);
    col+=paint.rgb*key*vec3(1.,.94,.84)+vec3(.041,.064,.089)*sat(n.y);
    col+=mix(vec3(.28,.20,.099),vec3(.019),step(.5,paint.a))*reflectance;
  }else if(rack>.5&&rack<2.5){
    // Each salvage case has its own short inspection lamp.
    float surface=rack<1.5?1.:.6*sat(rawPos.y-.58);
    float strip=1.-smoothstep(.4,.74,abs(rawPos.x));
    col+=(paint.rgb*.81+vec3(.061,.057,.052))*vec3(1.,.91,.766)*surface*strip*(.72+.56*n.y);
  }
  if(paint.a>2.5 && paint.a<3.5)col=paint.rgb*(.73+.31*skyLight.z);
  if(paint.a>7.5&&paint.a<8.5)col=paint.rgb*(.94+.26*lit)*(.55+.45*(1.-skyLight.x));
  if(paint.a>8.5&&paint.a<9.5){
    vec2 p=rawPos.xz;
    float swell=skyNoise(p*7.1+vec2(sandstorm.z*.37,.0));
    float glitter=skyNoise(p*40.+vec2(-sandstorm.z*1.71,swell*2.18));
    col=vec3(.018,.302,.64)*(.34+.97*swell)+vec3(.23,.61,.811)*pow(glitter,5.);
  }
  if(paint.a>14.5){
    vec3 refl=reflect(rd,n);
    float rim=pow(1.-sat(dot(-rd,n)),3.);
    float cell=skyNoise(rawPos.xy*49.+vec2(rawPos.z*46.,clockTime*.32));
    float h=n.y-.048+.035*(cell-.5);
    float fluid=1.-smoothstep(-.025,.019,h);
    vec3 water=mix(vec3(.012,.10,.61),vec3(.0,.51,1.36),cell*.71+rim*.64);
    vec3 vessel=mix(vec3(.145,.11,.078),vec3(.68,.635,.508),.55*sat(refl.y)+rim);
    col=mix(vessel,water,fluid);
    col+=vec3(.33,.74,.99)*(.48*exp(-abs(h)*43.)+.43*rim);
    col+=vec3(1.02,.91,.74)*(pow(sat(dot(normalize(vec2(refl.x,refl.y)),vec2(.66,.751))),31.)*.64
        +.7*pow(sat(1.-abs(refl.x+.74)),63.))*sat(1.+n.y);
  }
  col+=fieldLight(n,rd);
  float haze=1.-exp(-dist*.00128*exp(-.0024*max(0.,point.y)));
  if(cityBlock){
    // Keep the profile of the city distinct through the haze, with
    // deeper occlusion at street level below the far shadow cascade.
    float high=smoothstep(3.,64.,rawPos.y);
    col*=mix(.71+.29*high,1.,sat(n.y))*(.89+.11*high);
    haze=1.-exp(-dist*.00067*exp(-.0013*max(0.,point.y)));
    float elevated=skyLight.x*smoothstep(40.,240.,eye.y);
    haze=mix(haze*(1.-.37*elevated),1.,smoothstep(1890.+710.*elevated,3160.,dist));
  }
  if(cliff||pulse.y>.5)haze=1.-exp(-terrainDepth(dist));
  col=mix(col,aerialLight(rd),haze*(1.-underCover*0.954));
  if(rack>5.5){
    float radius=dot(st,st);
    float altitude=smoothstep(16.,200.,eye.y);
    float strength=skyLight.x*smoothstep(520.,1450.,dist)*(1.-smoothstep(4900.,7900.,dist));
    strength*=mix(1.-smoothstep(2350.,3450.,dist),1.,altitude);
    if(radius>1. || strength<.005 || (scorch.z>0. && length(point.xz-scorch.xy)<scorch.z*min(1.,pulse.x)))discard;
    vec3 lamps=paint.rgb*strength*exp(-radius*3.1)*exp(-dist*.00019);
    col=aerialLight(rd)+lamps;
  }
  vec3 finalCol=finish(sandFlow(col*occlusion.y,rd,dist));
  if(paint.a>7.5&&paint.a<9.5)finalCol=mix(finalCol,col,(1.-smoothstep(1.,18.,dist))*.8);
  float opacity=1.;
  if(paint.a>12.5&&paint.a<13.5){
    float rim=pow(1.-sat(dot(-rd,n)),2.74);
    float glint=pow(sat(dot(sun,reflect(rd,n))),43.)*lit;
    opacity=mix(sat(.395+.47*rim+.48*glint+.105*sat(n.y)),1.,smoothstep(16.,80.,dist));
  }
  gl_FragColor=vec4(finalCol,opacity);
}
