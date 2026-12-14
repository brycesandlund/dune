// Smooth value noise for the slow displacement fields. Use hardware-filtered
// mipmapped noise for grains and keep all coordinates fixed to the terrain.
float bend(vec2 p){
  vec2 t=fract(p);
  return noise(floor(p)+t*t*(3.-2.*t));
}

vec3 duneMaterial(vec2 p,vec3 n,vec3 rd,float sunlit,float day,float dist,vec2 track) {
  // Wind follows the contour slightly. Two wave trains have different
  // wavelengths and phase delays, so crests fork and merge in the lee.
  vec2 dir=normalize(vec2(.54,.84)+n.xz*.38);
  vec2 w=vec2(dot(p,vec2(.54,.84)),dot(p,vec2(-.84,.54)));
  float broad=bend(p*.083);
  float curl=bend(w*vec2(.19,.52)+broad*1.6);
  float eddy=bend(w*vec2(.54,1.24)+curl*.6);
  float small=bend(w*vec2(1.88,4.8));
  float bed=bend(w*vec2(.64,.83)+3.7);
  float flex=broad*13.+curl*4.2+eddy*1.5+small*.28+bed*1.9;
  float axis=w.x+flex*.081;
  float phase=axis*24.8+1.81*bend(p*.83+2.);
  float second=w.x*31.5+w.y*1.87+flex*1.67;
  float crossfade=smoothstep(.16,.86,bend(w*vec2(.48,.43)+2.7));
  vec2 crest=mix(vec2(sin(phase),cos(phase)),vec2(sin(second),cos(second)),crossfade);
  float freq=mix(fwidth(phase),fwidth(second),crossfade);
  float fine=1.-smoothstep(.55,2.95,freq);
  float disturbed=sat(track.r+.62*track.g);
  float density=(.27+.65*bend(p*.47+1.31))*fine*(1.-.94*disturbed);
  // Approximate the parallax of a 1-2 cm asymmetric ripple. Sharper downwind
  // faces catch a narrow highlight and cast a soft shadow into the next trough.
  float grazing=1.-sat(dot(n,-rd));
  float shift=clamp(dot(rd.xz,dir)/max(.22,1.-grazing),-3.,3.)*density*.29*crest.y;
  vec2 wave=mat2(cos(shift),-sin(shift),sin(shift),cos(shift))*crest;
  float ripple=density*(wave.x*(1.+.77*wave.y)+.24*(wave.y*wave.y-wave.x*wave.x));
  float trough=density*sat(.42-.69*wave.y);
  // Long, irregular channels of finer sand run downhill on slip faces.
  vec2 runoff=vec2(dot(p,vec2(.87,.49)),dot(p,vec2(-.49,.87)));
  float wash=bend(runoff*vec2(.13,.037));
  float slips=noise(runoff*vec2(.72,.061)+wash*3.3);
  float streak=noise(runoff*vec2(2.35,.096)+vec2(slips+wash,0.));
  float lee=smoothstep(.12,.64,length(n.xz))*(1.-.57*sunlit);
  float flute=(slips-.5)*.24+(streak-.5)*.11;
  float strata=sin(axis*4.6+2.8*broad+curl)*(.5+.5*eddy)*(1.-smoothstep(38.,175.,dist));

  // Grain sizes from a few millimetres to submillimetre. Filter each band
  // separately so sand receding toward the horizon doesn't sparkle as a grid.
  vec3 quartz=texture2D(grain,p*.29).rgb;
  vec3 grains=texture2D(grain,vec2(p.x+p.y,p.x-p.y)*.79).rgb;
  float coarse=noise(p*27.);
  float grit=dot(quartz-.5,vec3(.53,.67,.59))+dot(grains-.5,vec3(.72,.96,.88));
  vec2 facets=(quartz.rg-.5)*.25+(grains.rg-.5)*.36;
  float comb=sin(second*1.95+eddy*2.)*fine*(1.-density);
  float relief=ripple*.51+.044*strata+(small-.5)*.068+.037*comb;
  vec2 tilt=dir*relief+facets+vec2(.87,.49)*flute*lee;
  vec3 m=normalize(n+vec3(tilt.x,0.,tilt.y));
  float facing=dot(n,sun), incident=dot(m,sun);
  float lobe=pow(sat(dot(rd,sun)),7.);
  float wrap=sat(.22+.86*facing+.72*(incident-facing));
  float lum=sunlit*wrap*(1.-trough*.34);
  float bounced=.46+.37*n.y+.21*wash;
  vec3 shade=mix(vec3(.167,.079,.091),vec3(.335,.198,.183),day);
  shade+=vec3(.197,.126,.076)*sat(.62+facing);
  shade*=bounced;
  vec3 amber=mix(vec3(1.105,.508,.163),vec3(1.055,.748,.387),day);
  vec3 sand=mix(shade,amber,sqrt(lum))+vec3(.13,.21,.135)*lum*lum;
  // Sheen near silhouette, darker hollows, warm reflected light under ripples.
  sand+=vec3(.24,.169,.097)*pow(grazing,5.)*sunlit*(.52+.64*lobe);
  sand+=vec3(.085,.041,.023)*trough*sunlit;
  float mineral=(noise(p*.038)-.5)*.16+(broad-.5)*.089+(coarse-.5)*.085;
  sand*=1.+mineral+lee*flute+grit*.15+strata*.035+comb*.021+ripple*.088-trough*.149;
  float sparkle=smoothstep(.80,.975,quartz.b)*smoothstep(.939,1.,dot(m,normalize(sun-rd)));
  float flash=smoothstep(.70,.96,quartz.r+quartz.g-1.)*sat(dot(rd,quartz*2.-1.)*5.);
  sand+=vec3(1.,.91,.72)*(.43*sparkle+.52*flash)*sunlit*(1.-.68*disturbed);
  float windLace=noise(p*vec2(.48,3.9)-clockTime*vec2(1.9,.34));
  sand+=vec3(.12,.091,.065)*smoothstep(.62,1.,windLace)*wind*sunlit*fine*(.25+eddy);
  // Exposed grains have the same colour as the surrounding sand. A little
  // warm bounce reaches into the pocket even on the lee side of the hollow.
  return sand*(1.-track.r*.171+track.g*.053)+vec3(.076,.044,.023)*track.r*(1.-lum);
}
