varying vec3 slope;
varying float crag;
void main(){
  float dist=distance(point,eye);
  if(dist>3860. || distance(point.xz,eye.xz)<745.)discard;
  vec3 rd=normalize(point-eye);
  vec3 n=normalize(slope);
  float rock=max(smoothstep(.2,.85,crag),1.-smoothstep(.3,.72,n.y));
  float lit=max(0.,dot(n,sun))*skyLight.z;
  float span=max(length(dFdx(point)),length(dFdy(point)));
  vec3 stone=vec3(0.);
  if(rock>.0)stone=sandstone(n,span,dist,skyLight.z);
  vec3 sand=vec3(.35,.17,.11)+vec3(1.08,.68,.39)*lit;
  vec3 col=surfaceLight(mix(sand,stone,rock));
  float day=smoothstep(.06,.58,solar.y);
  vec3 haze=air(rd);
  float optical=dist*(.00132+.00041*wind)*(1.-.33*day)*exp(-max(0.,point.y)*.00245);
  col=mix(haze,col,exp(-optical));
  float y=max(0.,rd.y),d=distance(rd,solar);
  vec3 sky=skyGradient(haze,y,day,horizonWeight(y,day),d)+skyVeil(rd,y,d);
  col=mix(col,sky,smoothstep(2230.,3850.,dist));
  gl_FragColor=vec4(finish(sandFlow(col*distantDustShade(rd),rd,dist)),1.);
}
