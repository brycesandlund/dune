precision highp float;
varying vec2 centre;
uniform mat4 view;
uniform vec4 impact;
uniform float charge;
uniform float aspect;
uniform float motion;
uniform float clockTime;
uniform sampler2D grain;

void main(){
  vec2 q=centre;
  vec2 p=q*vec2(aspect,1.);
  float a=impact.w;
  float sweep=4.*charge-2.;
  float rim=dot(q,q);
  float edge=smoothstep(.49,1.59,rim);
  if(a<0. && charge>=1. && edge<=0.)discard;
  // View-space film with an expanding arc on the incoming side.
  // The ray is stored in world space, so the arc follows a quick turn.
  vec3 incoming=mat3(view)*impact.xyz;
  vec2 ray=incoming.xy;
  float off=1.-smoothstep(-.09,.84,incoming.z);
  // A direct rear hit enters along the lower edge of the visor.
  vec2 bias=ray/max(.0001,length(ray));
  bias=mix(bias,vec2(0.,-1.),smoothstep(.974,1.,-incoming.z));
  vec2 centreHit=mix(.65*ray,1.13*bias,off)*vec2(aspect,1.);
  vec2 delta=p-centreHit;
  float t=clockTime*motion;
  vec2 uv=(p*vec2(5.,3.7)+vec2(.16,-.27)*t);
  vec3 cell=texture2D(grain,(uv+.5)/512.).rgb;
  vec3 grain2=texture2D(grain,(uv*6.8+cell.gb*2.7+.5)/512.).rgb;
  float shift=cell.b-.5+.31*(grain2.b-.5);
  float arrive=q.y-sweep+.2*shift+.32*q.x*q.x;
  float start=exp(-7.*abs(arrive))+.22*exp(-3.4*abs(arrive+.29));
  float hit=0.,ring=0.;
  if(a>=0.){
    float d=length(delta)+.086*shift;
    float front=d-.09-a*mix(1.78,4.11,motion);
    float decay=1.-smoothstep(.05,.74,a);
    hit=decay*(.65*exp(-2.04*d)+.39*exp(-4.2*abs(front+.19))+.18*edge);
    ring=decay*(exp(-38.*abs(front))+.29*exp(-46.*abs(front+.135)));
  }
  vec3 colour=mix(vec3(.18,.4,.87),vec3(.44,.89,1.),.5+.5*sin(5.*rim+7.*shift));
  float power=edge*.071*charge*(.66+cell.g*.5)+(.32*start+.63*ring+.72*hit)*(.78+.22*grain2.r)*(.6+.4*motion);
  vec3 flash=mix(colour,vec3(.82,.98,1.),clamp(.4*start+.95*ring,0.,1.));
  gl_FragColor=vec4(flash,clamp(power,0.,.72));
}
