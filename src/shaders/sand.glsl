// Estimate the horizon of the neighbouring crest along the sun ray using
// the local wave shape. Sample in phase so the test adapts to the spacing.
float rippleLight(vec2 wave, float height, float freqSun, float rise){
  wave.x*=sign(freqSun);
  float y=profile(wave);
  vec2 ortho=vec2(wave.y,-wave.x);
  float h=(profile(wave*.5403+ortho*.8415)-y);
  h=max(h,(profile(wave*(-.4161)+ortho*.9093)-y)*.5);
  h=max(h,(profile(wave*(-.9900)+ortho*.1411)-y)/3.);
  h=max(h,(profile(wave*(-.6536)-ortho*.7568)-y)*.25);
  float horizon=max(0.,h)*height*abs(freqSun);
  return 1.-.74*smoothstep(0.,.075,horizon)*(1.-smoothstep(-.056,.064,rise-horizon));
}

// Hairline seams between irregular plates of compacted sand. Compare
// the two nearest centres and filter the edge over the pixel footprint.
float plateSeam(vec2 p,float span){
  vec2 cell=floor(p),f=fract(p);
  float first=8.,second=8.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 offset=vec2(float(i),float(j));
    vec2 jitter=textureLod(grain,(cell+offset+.5)/512.,0.).rg-.5;
    vec2 delta=offset+.5+.79*jitter-f;
    float d=dot(delta,delta);
    second=min(second,max(first,d));
    first=min(first,d);
  }
  float w=.017+span;
  return (1.-smoothstep(0.,w,second-first))*.017/w;
}

varying vec2 disturbedBed;
vec3 duneMaterial(vec2 p,vec3 n,vec3 rd,float sunlit,float day,float dist,vec2 track,float sandWind,vec2 deposit) {
#ifdef DETAIL
  Ripples r=Ripples(windBands.x,windBands.y,windBands.z,windBands.w,windShape.x,
                    windPhases.x,windPhases.y,windPhases.z,windPhases.w);
  float turn=windShape.y;
#else
  Ripples r=windBed(p);
  float turn=0.;
#endif
  vec2 crest=crests(r);
  vec2 waveSlope=vec2(.54,.84)*mix(24.8,31.5,r.blend)+vec2(-.84,.54)*turn;
  vec2 dir=normalize(waveSlope);
  float freq=mix(fwidth(r.phase),fwidth(r.second),r.blend);
  float fine=1.-smoothstep(.55,2.95,freq);
  float disturbed=sat(track.r+.62*track.g);
  float crust=drumSand(deposit.y);
  float span=max(length(dFdx(p)),length(dFdy(p)));
  float nearBed=1.-smoothstep(38.,130.,dist);
  float resolved=1.-smoothstep(.07,.44,span);
  float density=r.density*fine*(1.-.84*crust)*(1.-flattening(track.r/46.));
  vec4 rut=ruts(p,disturbedBed.x);
  float contact=1.-smoothstep(.093,.42,span);
  density*=(1.-.9*disturbedBed.x)*(1.-min(.92,rut.z));
  float grazing=1.-sat(dot(n,-rd));
  // Beyond the displaced mesh, carry the same waveform into a filtered
  // surface normal. Only apply simulated parallax to the missing height.
  float shift=clamp(dot(rd.xz,dir)/max(.22,1.-grazing),-3.,3.)*density*.29*crest.y*(1.-meshDetail(dist));
  vec2 wave=mat2(cos(shift),-sin(shift),sin(shift),cos(shift))*crest;
  // Negative derivative of profile() with respect to wave phase.
  float ripple=density*(wave.x*(1.+.76*wave.y)+.24*(wave.y*wave.y-wave.x*wave.x));
  float trough=density*sat(.47-.69*wave.y);
  vec2 detail=waveSlope*ripple;
  float facing=dot(n,sun);
  float occlusion=rippleLight(wave,amplitude*density,dot(waveSlope,sun.xz),facing/n.y);
  float direct=sunlit*occlusion;
  // Long, irregular channels of finer sand run downhill on slip faces.
  vec2 runoff=vec2(dot(p,vec2(.87,.49)),dot(p,vec2(-.49,.87)));
  float wash=bend(runoff*vec2(.13,.037));
  float slips=noise(runoff*vec2(.72,.061)+wash*3.3);
  float streak=noise(runoff*vec2(2.35,.096)+vec2(slips+wash,0.));
  float lee=smoothstep(.12,.64,length(n.xz))*(1.-.57*sunlit);
  float flute=((slips-.5)*.24+(streak-.5)*.11)*resolved;
  float strata=sin(r.axis*4.6+2.8*r.broad+r.curl)*(.5+.5*r.eddy)*(1.-smoothstep(38.,175.,dist));

  // Grain sizes from a few millimetres to submillimetre. Filter each band
  // separately so sand receding toward the horizon doesn't sparkle as a grid.
  vec3 quartz=texture2D(grain,p*.29).rgb;
  vec3 grains=texture2D(grain,vec2(p.x+p.y,p.x-p.y)*.79).rgb;
  float coarse=noise(p*27.);
  float grit=dot(quartz-.5,vec3(.53,.67,.59))+dot(grains-.5,vec3(.72,.96,.88));
  vec2 facets=(quartz.rg-.5)*.25+(grains.rg-.5)*.36;
  float comb=sin(r.second*1.95+r.eddy*2.)*fine*(1.-density);
  float undisturbed=1.-min(1.,rut.z);
  float relief=(.044*strata+.037*comb)*undisturbed+(r.small-.5)*.068;
  vec2 tilt=amplitude*n.y*detail+dir*relief+facets+vec2(.87,.49)*flute*lee;
  tilt-=pan.zw*(.149*contact*rut.y);
  vec3 m=normalize(n+vec3(tilt.x,0.,tilt.y));
  float incident=dot(m,sun);
  float lobe=pow(sat(dot(rd,sun)),7.);
  // A high sun used to saturate whole slopes at once. Leave room for the
  // differences in incident light between crests and slip faces.
  float noon=smoothstep(.46,.91,solar.y);
  float wrap=sat(.21-.105*noon+.86*facing+.91*(incident-facing));
  wrap*=1.-.32*noon*(1.-sat(facing));
  float lum=direct*wrap*(1.-trough*.39);
  float bounced=.46+.37*n.y+.21*wash;
  vec3 shade=mix(vec3(.167,.079,.091),vec3(.335,.198,.183),day);
  shade+=vec3(.197,.126,.076)*sat(.62+facing*skyLight.z);
  shade+=vec3(.33,.38,.47)*nightSkyFill(m)*(1.-.28*trough);
  shade*=bounced;
  vec3 amber=mix(vec3(1.105,.508,.163),vec3(1.055,.748,.387),day);
  vec3 sand=mix(shade,amber,sqrt(lum))+vec3(.13,.21,.135)*lum*lum;
  // Sheen near silhouette, darker hollows, warm reflected light under ripples.
  sand+=vec3(.24,.169,.097)*pow(grazing,5.)*direct*(.52+.64*lobe);
  sand*=1.-.13*noon*direct;
  sand+=vec3(.085,.041,.023)*trough*sunlit;
  // Fine powder at the crown and darker grains in the slack behind it.
  float sorted=disturbedBed.x*(-.028*strata+.11*(slips-.5)+.071*grit+.14*(wash-.5));
  sand*=1.+sorted+.133*disturbedBed.y;
  float mineral=(noise(p*.038)-.5)*.16+(r.broad-.5)*.089+(coarse-.5)*.085;
  sand*=1.+mineral+lee*flute+grit*.15+(strata*.035+comb*.021)*undisturbed+ripple*.063-trough*.194;
  float sparkle=smoothstep(.80,.975,quartz.b)*smoothstep(.939,1.,dot(m,normalize(sun-rd)));
  float flash=smoothstep(.70,.96,quartz.r+quartz.g-1.)*sat(dot(rd,quartz*2.-1.)*5.);
  sand+=vec3(1.,.91,.72)*(.43*sparkle+.52*flash)*direct*(1.-.68*disturbed);
  float windLace=noise(p*vec2(.48,3.9)-clockTime*vec2(1.9,.34));
  sand+=vec3(.12,.091,.065)*smoothstep(.62,1.,windLace)*sandWind*sunlit*fine*(.25+r.eddy);
  // Wind sorting over the long, exposed crossings. The red mineral
  // collects in ragged lee-side ribbons and between the ripple crests.
  float scour=noise(vec2(p.x*.29,p.y*1.38-.28*p.x)+wash*2.);
  float pool=.52*wash+.48*mix(.5,scour,resolved);
  // Powder gathers on the raised edges. The cutter leaves pale streaks
  // through the seam where the reddish mineral has been stripped away.
  float processed=1.-.93*rut.w;
  float trail=mix(-.014*min(1.,rut.z),3.35*rut.x+.015*rut.w,contact);
  sand*=1.+trail+.042*rut.w*(wash-.5);
  deposit.x*=processed;
  sand*=1.+min(1.,deposit.y/DEEP)*((pool-.5)*.17+.03*trough);
  // Preserve the actual ripple height mask. Only the local material
  // contrast and sheen fade out across the distant dune faces.
  float hard=nearBed*smoothstep(.02,.83,crust);
  // Flattened ripples and plate seams carry most of the distinction up close.
  sand*=mix(vec3(1.),vec3(.846,.886,.936)+.048*(wash-.5),hard);
  sand+=vec3(.072,.078,.09)*hard*direct*pow(grazing,3.);
  float closeBed=hard*(1.-smoothstep(8.,26.,dist))*(1.-smoothstep(.015,.065,span));
  if(closeBed>.001){
    vec2 warped=p*vec2(1.55,2.12)+.34*vec2(wash,r.broad)+.19*vec2(scour,r.small)+.054*vec2(streak,r.eddy);
    float seam=plateSeam(warped,span*2.);
    sand*=1.-closeBed*seam*(.12+.24*wash)*smoothstep(.22,.59,scour);
  }
  float thread=noise(vec2(.059*p.x,.35*p.y-.06*p.x)+vec2(r.broad,wash));
  float streaks=.34*thread+.43*pool+.23*slips;
  float oxide=smoothstep(.31,1.13,deposit.x*(1.65*streaks-.12+.44*trough+.39*grit));
  sand*=mix(vec3(1.),vec3(1.03,.69,.55),oxide);
  sand+=vec3(.28,.13,.055)*oxide*direct*(sparkle+flash+.17*pow(coarse,9.));
  // Exposed grains have the same colour as the surrounding sand. A little
  // warm bounce reaches into the pocket even on the lee side of the hollow.
  return sand*(1.-track.r*.171+track.g*.053)+vec3(.076,.044,.023)*track.r*(1.-lum);
}
