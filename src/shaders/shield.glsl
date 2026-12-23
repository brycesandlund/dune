precision highp float;
varying vec3 surface;
varying vec3 point;
varying vec3 facing;
varying vec3 local;
uniform sampler2D grain;
uniform vec3 eye;
uniform vec3 sun;
uniform vec4 sandstorm;
uniform vec4 hitA;
uniform vec4 hitB;
uniform float activeField;

float sat(float n){return clamp(n,0.,1.);}
float band(float f,float span){return exp(-abs(f)/span);}
// A narrow, hot front, a second slower reflection, then the diffuse
// ring-down. Negative age denotes an empty channel. Penetrating rounds
// carry the same front through the membrane in a different spectrum.
vec3 impulse(vec4 hit,float shred,float aa){
  if(hit.w<0.)return vec3(0.);
  float pierce=step(1.,hit.w);
  float t=hit.w-pierce;
  float d=length(local-hit.xyz);
  float wave=d-.48-27.*t+.55*shred;
  float crush=exp(-.207*d-6.4*t);
  float edge=band(wave,.36+aa)+.39*band(wave+1.84,.18+aa);
  float trail=band(wave+2.,3.47);
  float spread=(1.-smoothstep(.28,.91,t))*(.51+.58*shred);
  return vec3((1.6*edge+.83*trail)*spread+1.57*crush,
              (edge*.94+.076*trail)*spread+crush,pierce*(1.-smoothstep(.41,.91,t)));
}

void main(){
  vec3 dir=point-eye;
  float d=max(.01,length(dir));
  vec3 rd=dir/d;
  // A field must go dark behind the storm, even with a clear observer.
  float face=(sandstorm.w>900.?dot(point.xz,vec2(-.98366661,-.18)):point.xz.y);
  float observer=(sandstorm.w>900.?dot(eye.xz,vec2(-.98366661,-.18)):eye.xz.y);
  float a=min(face,observer)-sandstorm.x;
  float b=max(face,observer)-sandstorm.x;
  float fog=smoothstep(-154.,40.,b)*(1.-smoothstep(sandstorm.y-40.,sandstorm.y+91.,a));
  float visibility=(1.-smoothstep(580.,1030.,d))*exp(-d*(.0016+fog*.11));
  vec3 n=normalize(facing);
  float angle=abs(dot(n,rd));
  float rim=pow(sat(1.-angle),2.5);
  float t=sandstorm.z;
  vec2 uv=surface.xy+surface.z*vec2(.483,.92);
  vec3 eddy=texture2D(grain,(uv*1.4+vec2(.173,-.89)*t)/512.).rgb;
  float fine=texture2D(grain,(uv*6.12+eddy.gb*3.+vec2(-.69,1.01)*t)/512.).b;
  float shred=.66*eddy.g+.34*fine;
  // Broken folds of light travel along the outermost film. Resolve
  // the bright caustics over a pixel at long range.
  float line=dot(uv,vec2(.71,.91))+4.7*eddy.r+fine*.86-2.23*t;
  float scatter=pow(.5+.5*cos(line*3.),6.);
  scatter=mix(scatter,.2,smoothstep(.19,1.22,fwidth(line)));
  float aa=min(.64,.52*length(fwidth(local)));
  vec3 pulse=impulse(hitA,shred,aa)+impulse(hitB,shred,aa);
  float wave=1.26*(1.-exp(-pulse.x));
  float bright=1.-exp(-pulse.y);
  // Thin-film interference. Keep the faces nearly clear at rest.
  float path=angle*5.6+shred*1.76-.45*t+local.z*.3+wave*.96;
  float iridescence=.5+.5*sin(path);
  float crest=pow(.5+.5*cos(4.25*path),8.);
  float spec=pow(sat(dot(reflect(rd,n),sun)),42.);
  vec3 cold=mix(vec3(.126,.334,.748),vec3(.41,.83,1.),iridescence);
  vec3 tone=mix(cold,vec3(1.,.27,.095),sat(pulse.z));
  float flare=pow(sat(1.-angle),7.);
  float skin=(.017+.14*rim+.18*flare+.05*spec)*(.44+shred*.46+scatter*.53);
  float shine=crest*(.12*rim+.36*wave)+spec*(.45+.42*wave)+.78*bright;
  float lace=(.34*scatter+.12*crest+.07*fine)*(.53+shred);
  vec3 tint=mix(tone,vec3(.74,.91,1.),.42*(1.-sat(wave*2.)));
  vec3 col=mix(tint,vec3(.98,1.,1.),sat(shine+lace*wave));
  float energy=skin*activeField+wave*(.264+.31*rim+lace)+.5*shine*max(activeField,sat(wave));
  gl_FragColor=vec4(col,visibility*sat(energy));
}
