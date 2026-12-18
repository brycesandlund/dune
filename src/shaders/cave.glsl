// Coordinates in the nearest cut. Each ramp follows a 21 m descent.
// Illumination here comes from lanterns and the still-basin, independent
// of the hour outside. Keep the opening and the first arch in daylight.
uniform vec4 hall;
uniform float underCover;

// Integrate a soft cylinder of light below the angled condensation
// shaft. Its centre and diameter are the same from either side.
// The closest point on the eye ray also supplies the drifting dust.
vec3 lanternMist(float distanceToSurface){
  if(abs(hall.w)>1.5||distanceToSurface<.01)return vec3(0.);
  vec3 o=eye-hall.xyz;
  vec3 rd=(point-eye)/distanceToSurface;
  o.xz*=sign(hall.w);
  rd.xz*=sign(hall.w);
  if(o.z< -58.)return vec3(0.);
  vec2 origin=o.xz-vec2(-.283*o.y,26.3);
  vec2 axis=rd.xz+vec2(.283*rd.y,0.);
  float velocity=max(.028,dot(axis,axis));
  float closest=-dot(origin,axis)/velocity;
  float reach=6.8*inversesqrt(velocity);
  float start=max(0.,closest-reach),end=min(distanceToSurface,closest+reach);
  float path=max(.0,end-start);
  if(path<=0.)return vec3(0.);
  vec3 samplePoint=o+.5*(start+end)*rd;
  vec2 radial=samplePoint.xz-vec2(-.283*samplePoint.y,26.3);
  float broad=exp(-.069*dot(radial,radial));
  float edge=smoothstep(.05,2.4,samplePoint.y)*(1.-smoothstep(29.,39.,samplePoint.y));
  vec2 drift=vec2(radial.x+.017*samplePoint.y,radial.y+.062*samplePoint.y);
  float shafts=.48+.65*skyNoise(drift*1.12)+.17*skyNoise(drift*4.72+sandstorm.z*.049);
  return min(.41,path*.014)*broad*underCover*edge*shafts*vec3(.44,.738,.855);
}
vec3 insideLight(vec3 exposed,vec3 reflector,vec3 n){
  if(hall.w==0.)return exposed;
  vec3 p=point-hall.xyz;
  p.xz*=sign(hall.w);
  if(p.z< -140.||p.z>53.||abs(p.x)>57.||p.y>49.)return exposed;
  n.xz*=sign(hall.w);
  float court=smoothstep(-55.,-25.,p.z);
  float floorY=21.*(1.-smoothstep(-145.,-49.,p.z));
  float roof=8.8+33.*smoothstep(-58.,-34.,p.z);
  float mixIn=1.-smoothstep(roof*1.08,roof*1.12+1.,p.y-floorY);
  mixIn*=smoothstep(-138.,-123.,p.z)*(1.-smoothstep(47.,52.,p.z));
  mixIn*=1.-smoothstep(11.+39.*court,16.+40.*court,abs(p.x));
  if(mixIn<=0.)return exposed;
  bool armoury=abs(hall.w)>1.5;
  vec3 fire=armoury?vec3(.421,.736,1.06):vec3(1.,.436,.136);
  vec3 base=vec3(.125,.148,.198)*(.61+.35*n.y);
  // Daylight spills a short way down the ramp. Cool overhead light
  // outlines someone facing in. Warm floor bounce lifts the shadow side.
  float opening=(1.-smoothstep(-139.,-62.,p.z))*(1.-.93*skyLight.x);
  float incidence=sat(.19+.89*dot(n,vec3(.0,.45,-.893)));
  base+=opening*(vec3(.32,.229,.17)*(.78-.42*n.y)
            +vec3(.51,.623,.731)*incidence);
  float z=clamp(floor((p.z+140.)/12.),0.,7.)*12.-134.;
  vec3 bulb=vec3(sign(p.x)*3.77,floorY+2.8,z);
  float column=21.*clamp(floor(p.z/21.+.5),-1.,1.);
  vec3 lantern=vec3(sign(p.x)*17.91,1.35,column);
  vec3 source=mix(bulb,lantern,smoothstep(-51.,-31.,p.z))-p;
  float speckle=1.+.076*sin(sandstorm.z*4.1+z*7.)+.032*sin(sandstorm.z*9.87+p.y);
  float lambert=sat(dot(n,normalize(source)));
  float lamp=speckle*(.51+1.11*lambert)/(1.+dot(source,source)*mix(.119,.037,court));
  float street=1./(1.+.19*pow(abs(abs(p.x)-31.),2.));
  float ledge=1./(1.+.18*pow(abs(p.y-10.),2.));
  base+=fire*(lamp+.45*street+.215*ledge*court+.042);
  vec3 bowl=vec3(0.,1.27,27.)-p;
  float glare=1./(1.+dot(bowl,bowl)*.035);
  vec3 shaft=vec3(.21,.461,.633)*glare;
  base+=shaft*(.48+1.89*sat(dot(n,normalize(bowl))));
  float glow=1./(1.+.009*dot(p.xz,p.xz));
  base+=vec3(.66,.594,.512)*glow*sat(.57+n.y*.46);
  base+=fire*(.145+.17*sat(n.y))*court;
  float worldY=point.y-hall.y;
  float floorLight=1.-smoothstep(.01,1.84,abs(worldY));
  float path=abs(abs(p.x)-5.84);
  float pier=length(vec2(abs(p.x)-21.,p.z-column));
  float occlusion=mix(.38,1.,smoothstep(2.9,5.87,pier));
  vec2 paths=vec2(path,mod(p.z+23.2,4.4)-2.2);
  float full=1.-smoothstep(21.,24.,abs(p.z));
  if(!armoury)base+=fire*full*(1.24/(1.+2.04*dot(paths,paths)+worldY*worldY))*(.68+.32*n.y);
  float lightWell=1.-smoothstep(3.,16.,abs(p.z-26.));
  float top=1.-smoothstep(26.,42.,worldY);
  base+=top*lightWell*vec3(.19,.386,.563)*(1.-smoothstep(1.,9.,abs(p.x+.21*worldY)))*sat(.78+n.y*.29);
  if(!armoury){
    vec2 wellOffset=p.xz-vec2(-.283*worldY,26.3);
    float caustic=exp(-.102*dot(wellOffset,wellOffset));
    float beam=.56+.55*skyNoise(wellOffset*1.12)+.23*skyNoise(wellOffset*5.72);
    base+=vec3(.492,.971,1.23)*caustic*beam*(.63+.37*n.y);
    float illumination=smoothstep(.5,3.,abs(p.x))*(1.-smoothstep(30.,37.,abs(p.x)));
    base*=1.-illumination*court*.19;
    float between=abs(mod(p.z+10.5,21.)-10.5);
    vec2 glowOffset=vec2(abs(p.x)-14.,between);
    float hanging=1./(1.+.28*(dot(glowOffset,glowOffset)+pow(abs(worldY-11.1),2.)));
    base+=vec3(1.,.475,.211)*(2.68*hanging+.17*street);
    if(hall.w<.0)base*=vec3(.816,.971,1.18);
  }
  vec3 lit=reflector*base+.009*base;
  lit*=mix(1.,occlusion,floorLight*court);
  lit*=1.-.41*court*smoothstep(20.,38.,worldY);
  lit+=vec3(.008,.004,.005)*court+.004;
  lit=mix(lit,vec3(.199,.154,.12),min(.32,length(eye-point)*.0027));
  return mix(exposed,lit,mixIn);
}
