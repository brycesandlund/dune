varying vec4 finishType;
varying vec3 postNormal;
void main(){
  vec3 rd=normalize(point-eye);
  vec3 n=normalize(postNormal);
  if(dot(rd,n)>0.)n=-n;
  float sunlit=visibility(point.xz)*skyLight.z;
  float direct=sat(dot(n,sun));
  float patina=noise(point.xy*65.+point.z*36.)-.5;
  vec3 col=finishType.rgb*(.34+.12*n.y+direct*sunlit)*(.96+.28*patina);
  col+=.43*sunlit*pow(sat(dot(reflect(rd,n),sun)),35.);
  if(finishType.a>1.5){
    // Backlit canvas transmits some light through the weave.
    col+=finishType.rgb*vec3(.95,.57,.23)*sunlit*abs(dot(n,sun));
    col*=.93+.11*sin(1540.*point.y);
  }
  float range=length(point-eye);
  float fog=max(smoothstep(213.,310.,range),1.-exp(-range*.0016));
  col=surfaceLight(col);
  if(finishType.a>.5 && finishType.a<1.5)col=vec3(1.,.72,.29);
  gl_FragColor=vec4(finish(mix(col,air(rd),fog),rd),1.);
}
