precision highp float;
varying vec2 uv;
varying vec4 props;
varying vec4 tint;
varying float span;
uniform sampler2D grain;
uniform float night;
uniform float veil;
vec3 pu(vec2 p){
  return textureLod(grain,(p+.5)/512.,0.).rgb;
}
float boil(vec2 p, float age) {
  vec2 drift=vec2(.88,1.27)*age;
  vec3 curl=pu(p*.73-drift);
  vec3 f=pu(2.37*p+curl.gb*1.48-1.86*drift);
  vec3 g=pu(5.6*p+f.gr-3.1*drift);
  vec3 i=pu(14.9*p+g.gb-6.*drift);
  return dot(curl,vec3(.29,.13,.03))+.276*f.r+.156*g.g+.074*i.r+.044*pu(p*51.).b;
}
void main(){
  float r2=dot(uv,uv);
  float mode=props.x,age=props.y,seed=props.z,power=props.w;
  float x=abs(uv.x);
  vec3 col=tint.xyz;
  float opacity=tint.w;
  float fall=exp(-.00039*span)*(1.-veil*smoothstep(2.,60.,span));
  if(mode>7.5){
    if(r2>1.)discard;
    float front=length(uv);
    float filaments=pu(uv*16.+vec2(seed,age*3.)).g;
    float delta=abs(front-.78-.052*(filaments-.5));
    float wave=exp(-delta*46.)+.27*exp(-delta*8.)+.24*exp(-abs(delta-.12)*73.);
    gl_FragColor=vec4(col*fall*power*wave*(.43+.84*filaments)*(1.-smoothstep(.92,1.,front)),0.);
    return;
  }
  if(mode>6.5){
    gl_FragColor=vec4(col*power*exp(-r2*5.4)*fall,0.);
    return;
  }
  if(mode>5.5){
    float a=opacity*exp(-r2*4.35)*fall*(1.-smoothstep(31.,45.,span));
    gl_FragColor=vec4(col*a,a);
    return;
  }
  if(mode<.5){
    // Halation around a hot source. An additive skirt can light the
    // smoke in front while fully opaque rocks still cut the halo.
    float halo=exp(-r2*6.6)*.131+exp(-r2*65.)*.371+exp(-r2*495.);
    float streak=exp(-abs(uv.y)*83.-abs(uv.x)*5.5);
    col*=power*(halo+.19*streak);
    opacity=0.;
  }else if(mode<1.5){
    if(r2>1.)discard;
    vec2 p=uv*2.73+seed*vec2(53.1,7.211);
    float f=boil(p,age*2.07);
    float edge=1.-sqrt(r2)+1.01*(f-.588);
    float gas=smoothstep(.024,.48,edge);
    // Cool outside-in. Individual curls go from incandescent orange
    // to opaque soot with only the thin rising lip still catching light.
    float hot=clamp(power*(.42+.95*f+.48*edge-.134*uv.y),0.,1.);
    float rim=clamp(.52+.69*uv.y-.38*uv.x+.35*(f-.5),0.,1.);
    vec3 soot=mix(vec3(.052,.045,.048),vec3(.285,.251,.208),rim*(1.-.66*night));
    soot*=.33+f*1.4;
    vec3 plume=mix(soot,col*vec3(.96,.41,.126),smoothstep(.12,.66,hot));
    plume+=vec3(.47,.582,.529)*smoothstep(.61,.975,hot);
    opacity*=gas;
    col=plume*opacity+.45*vec3(1.,.34,.05)*hot*hot*gas;
  }else if(mode<2.5){
    float noise=pu(vec2(9.*uv.x,8.*uv.y+seed)).g;
    float crossSection=abs(uv.x)+.19*(noise-.55);
    float alpha=(1.-smoothstep(.09,1.,crossSection))*(1.-smoothstep(.71,1.,abs(uv.y)));
    opacity*=alpha*(.84+.25*noise);
    col*=opacity;
  }else if(mode<3.5){
    float line=exp(-x*9.)+.24*exp(-x*3.);
    float k=(1.-smoothstep(.8,1.,abs(uv.y)));
    col*=k*power*line;
    opacity=0.;
  }else if(mode<4.5){
    if(r2>1.)discard;
    float f=boil(uv*2.+seed,age*.85);
    float lip=smoothstep(.18,.89,r2);
    float ring=exp(-abs(r2-.79)*17.);
    float pattern=(.42+.58*f)*(.163+lip*.682+ring)*(1.-smoothstep(.82,1.,r2));
    col*=power*pattern;
    opacity=0.;
  }else{
    if(r2>1.)discard;
    float f=boil(uv*3.+seed,age*.93);
    if(mode>5.2){
      float lip=smoothstep(-.1,.88,.76-r2+1.21*(f-.5));
      float shade=clamp(.32+1.7*(f-.35)+.35*uv.y-.18*uv.x,.18,1.4);
      opacity*=lip;
      col*=opacity*shade;
    }else{
      opacity*=smoothstep(0.,.881,.76-r2+.69*(f-.5));
      col*=opacity*(.61+.79*f);
    }
  }
  gl_FragColor=vec4(col*fall,opacity*fall);
}
