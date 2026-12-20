varying vec3 slope;
uniform vec2 focusXZ;
void main(){
  float dist=distance(point,eye);
  vec2 delta=abs(point.xz-focusXZ);
  // A couple metres of identical triangles cover rasterisation precision
  // at grazing angles. Never let the underlay poke into the near cliffs.
  float outer=pulse.y>.5?length(delta)/6.:dist;
  float border=max(.0,pulse.y-1.)*(HORIZON+4.)+2.;
  if(outer>3860. || (max(delta.x,delta.y)<HORIZON-border && length(delta)<CORNER_HORIZON-border))discard;
  vec3 rd=normalize(point-eye);
  float span=max(length(dFdx(point)),length(dFdy(point)));
  vec3 col=ridgeColour(normalize(slope),span,dist,rd);
  if(outer>2230.){
    float y=max(0.,rd.y),d=distance(rd,solar);
    float day=smoothstep(.06,.58,solar.y);
    vec3 sky=skyGradient(air(rd),y,day,horizonWeight(y,day),d)+skyVeil(rd,y,d);
    col=mix(col,sky*distantDustShade(rd),smoothstep(2230.,3850.,outer));
  }
  gl_FragColor=vec4(finish(sandFlow(col,rd,dist)),1.);
}
