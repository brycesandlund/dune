precision highp float;
#ifdef INSTANCES
attribute vec4 world0;
attribute vec4 world1;
attribute vec4 world2;
attribute vec4 world3;
mat2 hinge(float a) {
  float c=cos(a),s=sin(a);
  return mat2(c,s,-s,c);
}
// The integer band above the material identifies a joint. Both light
// projections and the colour pass apply precisely the same pose.
vec3 formation(vec3 p,float joint){
  float foot=world0.w, attack=world1.w, block=world2.w;
  bool calf=joint>13.5&&joint<15.5;
  if(calf)joint-=13.;
  if(joint>.5&&joint<6.5){
    float s=mod(joint,2.)>.5?-1.:1.;
    float stepAngle=s*foot;
    if(joint<2.5){
      if(calf||p.y<.477){
        p.yz=vec2(.502,0.)+hinge(.58*max(-stepAngle,0.))*(p.yz-vec2(.502,0.));
      }
      p.yz=vec2(.946,0.)+hinge(.59*stepAngle)*(p.yz-vec2(.946,0.));
    }else if(joint<4.5){
      vec3 axis=vec3(.21*s,1.4,.0);
      p-=axis;
      p.yz=hinge(-.59*stepAngle-(s>.0?attack*1.28:block*.82))*p.yz;
      p.xz=hinge(s>.0?(attack-.4)*1.72*attack:-.48*block)*p.xz;
      p+=axis;
    }else if(joint<5.5){
      p.z-=.139*abs(foot)*(1.-smoothstep(.08,.81,p.y));
      p.x+=(.048*foot)*(1.-smoothstep(.0,.83,p.y));
    }
    p.z+=attack*.29*smoothstep(.74,1.43,p.y);
    p.x+=.038*foot*smoothstep(.5,1.7,p.y);
    p.y-=.084*foot*foot;
  }else if(joint>15.5&&joint<16.5){
    p.y*=attack;
    p.x-=p.y*(.021+.032*sin(foot+p.z*.486+p.y*.139));
    p.z+=.023*p.y*cos(foot*.82+p.y*.22);
  }else if(joint>6.5&&joint<7.5){
    float k=max(.0,p.x);
    p.z+=k*(.112*sin(foot-1.21*k+.43*p.y)+.058*sin(foot*.64-2.52*k));
    p.y-=k*(.09+.06*sin(.63*foot-1.41*k));
  }else if(joint>7.5&&joint<8.5){
    p.y+=abs(p.x)*foot;
  }else if(joint>8.5&&joint<9.5){
    p.y+=foot*max(.0,-p.z);
    p.x+=attack*max(.0,-p.z);
  }else if(joint>9.5&&joint<10.5){
    p.y+=.018*p.y*sin(attack*6.2);
    // Keep the mouse upright on a dune, and turn the fox's head
    // around the neck instead of orbiting the centre of the body.
    if(p.y<.27){
      // Ease out the planted-feet correction as the body rolls onto
      // its side. Dividing by the sideways up-axis stretches the mesh.
      float upright=world1.y/max(.001,length(world1.xyz));
      vec2 lean=vec2(world0.y,world2.y)/max(.15,world1.y);
      p.xz+=smoothstep(.34,.8,upright)*lean*max(.0,p.y-.059)*.63;
      p.xz=hinge(.64*attack)*p.xz;
    }else{
      vec2 neck=vec2(.0,.189);
      p.xz=neck+hinge(.83*attack)*(p.xz-neck);
    }
  }else if(joint>10.5&&joint<11.5){
    p.yz=vec2(.061,0.)+hinge(.58*block)*(p.yz-vec2(.061,0.));
  }else if(joint>11.5&&joint<13.5){
    float z=p.z>0.?.148:-.214;
    p.yz=vec2(.21,z)+hinge((joint>12.5?.78:-.78)*block)*(p.yz-vec2(.21,z));
  }
  return mat3(world0.xyz,world1.xyz,world2.xyz)*p+world3.xyz;
}
#endif
