varying vec3 slope;
uniform sampler2D lightMap;
uniform vec2 grid;
uniform sampler2D marks;
uniform vec2 trackCenter;
// Cast a soft walker silhouette along the light vector onto the actual dune.
uniform vec3 walker;
float silhouette(vec3 pos){
  vec2 axis=normalize(sun.xz);
  vec2 perp=vec2(axis.y,-axis.x);
  float len=-dot(pos.xz,axis);
  float z=pos.y+len*sun.y/length(sun.xz)+walker.x;
  float u=dot(pos.xz,perp);
  float spread=walker.y;
  float legs=min(abs(u-spread),abs(u+spread))-.092;
  float body=abs(u)-(.195+.048*sin(z*6.))-.062*smoothstep(.87,1.37,z);
  float head=length(vec2(u,(z-walker.x)*.89))-.147;
  float coat=mix(legs,body,smoothstep(.23,.42,z));
  float d=min(max(coat,z-walker.x+.10),head);
  float pen=.023+max(0.,len)*.014;
  return (1.-smoothstep(-pen,pen,d))*smoothstep(-.10,.01,z)*step(-.1,len)*(1.-smoothstep(17.,28.,len))*walker.z;
}
void main(){
  vec3 rd=normalize(point-eye);
  float dist=length(point-eye);
  vec2 p=point.xz;
  vec3 n=normalize(slope);
  vec3 field=texture2D(lightMap,p/grid.x+.5).rgb;
  float shadow=field.r, rock=field.b;
  shadow*=1.-silhouette(point-eye);
  float day=smoothstep(.06,.58,sun.y);
  float a=noise(p*.22), b=noise(p*.67), c=noise(p*2.72);
  vec3 scuff=texture2D(grain,p*.33).rgb;
  float grit=scuff.g+scuff.b-1.;
  float variation=noise(p*.032)*.6+.26*a+.14*b;
  // Locally bent sand ripples. Filter high frequencies as they recede.
  vec2 crosswind=vec2(.59,.808);
  float t=dot(p,crosswind)*24.+10.*a+3.*b+.54*c+grit*.04;
  float fade=1.-smoothstep(.6,3.8,fwidth(t));
  float ridges=(sin(t)+.38*sin(2.*t-.8))*(.17+.79*b)*fade;
  float detail=grit*.17 + (c-.5)*.02;
  vec3 micro=normalize(n+vec3(crosswind.x,.0,crosswind.y)*ridges*.27 + vec3(detail,0.,detail*.6));
  float diffuse=dot(n,sun);
  float facing=dot(micro,sun);
  float lum=sat((.32+.92*diffuse+.45*(facing-diffuse))*shadow);
  vec3 umbra=mix(vec3(.225,.102,.107),vec3(.48,.265,.185),day);
  umbra+=vec3(.18,.111,.065)*sat(.5+diffuse);
  vec3 light=mix(vec3(1.055,.491,.163),vec3(1.04,.735,.39),day);
  vec3 sand=mix(umbra,light,sqrt(lum)) + vec3(.13,.205,.135)*lum*lum;
  sand *= 1.+(variation-.52)*.15 + grit*.21 + ridges*.06;
  sand += vec3(.23,.17,.13)*pow(1.-sat(dot(n,-rd)),6.)*shadow;
  float facet=dot(rd,normalize(scuff*2.-1.+vec3(.001)));
  sand+=.61*smoothstep(.62,.84,grit)*shadow*sat(facet*4.+.4);
  float windLace=noise(p*vec2(.48,3.9)-clockTime*vec2(1.9,.34));
  sand+=vec3(.12,.091,.065)*smoothstep(.62,1.,windLace)*wind*shadow*fade*(.25+c);
  sand*=.964+.065*noise(p*6.5);
  vec2 uv=(p-trackCenter)/16.;
  vec2 track=texture2D(marks,uv+.5).rg*(1.-smoothstep(.47,.5,max(abs(uv.x),abs(uv.y))));
  sand*=1.-track.r*.54+track.g*.24;
  // Sandstone bands and exposed cliff faces.
  float strata=point.y*.83+noise(p*.046)*2.4+point.x*.05;
  vec2 wall=vec2(point.x-point.z*.47,point.y);
  float chips=clouds(wall*vec2(.52,2.)+noise(p*.52));
  float layers=.27*noise(vec2(strata*.38,2.))+.26*noise(p*.45)+.47*chips;
  vec3 face=normalize(cross(dFdx(point),dFdy(point)));
  if(dot(face,n)<0.) face=-face;
  float lit=sat(dot(sun,normalize(mix(n,face,.62))))*shadow;
  vec3 stone=(vec3(.162,.087,.09)+vec3(.81,.50,.31)*lit)*(.31+layers*1.1+.044*sin(strata*5.)+grit*.2);
  vec3 col=mix(sand,stone,smoothstep(.18,.94,rock));
  col*=1.-.48*field.g;
  // Low wind-driven sheets of airborne sand.
  vec2 drift=p*vec2(.041,.29)-clockTime*vec2(.45,.18);
  float dust=smoothstep(.57,.86,clouds(drift+vec2(b*.23,a*.7)));
  col=mix(col,vec3(1.,.72,.43),dust*wind*.12*smoothstep(1.,28.,dist));
  float optical=dist*(.00132+.00041*wind)*exp(-max(0.,point.y)*.005);
  float fog=1.-exp(-optical);
  fog=mix(fog,1.,smoothstep(755.,1020.,dist));
  fog=max(fog,smoothstep(743.,957.,max(abs(p.x),abs(p.y))));
  col=mix(col,air(rd),fog);
  gl_FragColor=vec4(finish(col,rd),1.);
}
