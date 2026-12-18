
// Basin centre and forward direction. The track imprint is evaluated in
// metres in the same static frame as the contacting tread links.
uniform vec4 pan;
uniform vec4 sweep;
vec4 ruts(vec2 p, float loose){
  vec2 d=p-pan.xy;
  if(sweep.w<=0. || dot(d,d)>13500.)return vec4(0.);
  float x=dot(pan.zw,d);
  float z=abs(dot(vec2(-pan.w,pan.z),d));
  if(z>23.)return vec4(0.);
  float weight=1.-smoothstep(.08,.79,loose);
  float plough=smoothstep(-.5,2.9,x)*(1.-smoothstep(sweep.x+1.3,sweep.x+3.7,x));
  float scraped=sweep.y*plough*(1.-smoothstep(18.,20.32,z));
  // Crumbled lips do not reproduce the straight edge of a metal plate.
  vec2 lipNoise=textureLod(grain,(p*1.27+.5)/512.,0.).rg-.5;
  float gap=abs(z-15.5)+lipNoise.x*.55+lipNoise.y*.17;
  float shoulder=1.-smoothstep(3.83,4.75,gap);
  float edge=1.-smoothstep(.0,1.15,abs(gap-4.93));
  float pressed=0.,cleat=0.,rubber=0.;
  if(gap<6.2){
    // A rear bank overwrites the two front sets of prints. The point
    // of contact stays fixed as the hull advances by another link.
    for(int k=0;k<3;k++){
      float s=x+25.+float(k)*33.;
      float reach=1.-smoothstep(sweep.x+10.3,sweep.x+12.,s);
      float parked=(1.-smoothstep(10.3,12.,s))*sweep.z;
      float gain=smoothstep(-12.4,-10.8,s)*max(reach*sweep.y,parked);
      float phase=(s+FIRST_SHOE)*6.2831853/SHOE_PITCH;
      float c=cos(phase);
      float tooth=smoothstep(-.13,.97,c);
      cleat=mix(cleat,tooth,gain);
      rubber=mix(rubber,sin(phase)*smoothstep(-.39,.24,c),gain);
      pressed=max(pressed,gain);
    }
  }
  float track=shoulder*pressed;
  float lip=edge*pressed*(1.+.74*lipNoise.y);
  return weight*vec4(.022*lip-.017*track-.019*track*cleat-.003*scraped,
          track*rubber,1.01*track+.14*lip+.35*scraped,scraped);
}
