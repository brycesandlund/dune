// Composite the low frequency gas pass against the scene at native
// resolution. Reproject the first dense sample so walls, hills and
// aircraft still cut sharply into the dust on either rendering backend.
uniform sampler2D vapor;
uniform sampler2D contact;
uniform vec2 screen;
void main(){
  vec3 ray=normalize(cube-source);
  if(backs(ray))discard;
  vec2 uv=gl_FragCoord.xy/screen;
  vec4 gas=texture2D(vapor,uv);
  if(gas.a<.005)discard;
  vec3 at=texture2D(contact,uv).rgb;
  float along=dot(at.rg,vec2(255.,1.))/(max(.001,at.b)*24.);
  visibleDepth(source+.5*ray*along);
  gl_FragColor=vec4(gas.rgb/gas.a,gas.a);
}
