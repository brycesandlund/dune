varying vec2 ridgeSurface; // stone cover and visibility at the coarse triangle
vec3 ridgeColour(vec3 n,float span,float dist,vec3 rd){
  float rock=max(smoothstep(.2,.85,ridgeSurface.x),1.-smoothstep(.3,.72,n.y));
  // MSAA may evaluate a pixel centre just outside a steep triangle.
  // Keep the extrapolated irradiance in range before the square root.
  float shadow=sat(ridgeSurface.y)*skyLight.z*stormBeam(point);
  float day=smoothstep(.06,.58,solar.y);
  // The same sky bounce, warm grazing light and airborne dust on each
  // side of the join. The detailed bed adds wind and micro-occlusion.
  float facing=dot(n,sun);
  float noon=smoothstep(.46,.91,solar.y);
  float lum=shadow*sat(.21-.105*noon+.86*facing)*(1.-.32*noon*(1.-sat(facing)));
  vec3 shade=mix(vec3(.167,.079,.091),vec3(.335,.198,.183),day);
  shade+=vec3(.197,.126,.076)*sat(.62+facing*skyLight.z)+vec3(.33,.38,.47)*nightSkyFill(n);
  vec3 amber=mix(vec3(1.105,.508,.163),vec3(1.055,.748,.387),day);
  vec3 col=mix(shade*(.565+.37*n.y),amber,sqrt(lum))+vec3(.13,.21,.135)*lum*lum;
  col*=1.-.13*noon*shadow;
  if(rock>.0)col=mix(col,sandstone(n,span,dist,shadow),rock);
  float optical=terrainDepth(dist);
  return mix(aerialLight(rd),surfaceLight(glassField(col),n),exp(-optical))*distantDustShade(rd);
}
