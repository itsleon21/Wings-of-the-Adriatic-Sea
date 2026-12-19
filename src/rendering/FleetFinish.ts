// Distances in model metres. Fade fine marks before they alias in chase view.
export function fleetFinish(name:string,service:string){
 // Float panel laps follow the sheer; avoid vertical streaks at grazing angles.
 if(/brushed duralumin alloy|s6 enamel/.test(name))return `
  float hullMask=(1.-smoothstep(-1.03,-.96,finishPoint.y))*smoothstep(.82,.98,abs(finishPoint.x));
  float strake=finishPoint.y+.013*finishPoint.z+.014*finishPoint.z*finishPoint.z;
  vec2 joints=vec2(finishPoint.z+.25*finishPoint.y,strake);
  vec2 steps=vec2(.57,.178);
  vec2 lineDist=abs(fract(joints/steps+.5)-.5)*steps;
  vec2 footprint=max(vec2(.0003),fwidth(joints));
  vec2 laps=(1.-smoothstep(vec2(.001),vec2(.003)+footprint,lineDist))*(1.-smoothstep(vec2(.005),vec2(.05),footprint));
  float rivetDist=length(vec2(lineDist.x-.017,mod(strake,.048)-.024));
  float stud=(1.-smoothstep(.002,.005+footprint.x,rivetDist))*(1.-smoothstep(.004,.019,max(footprint.x,footprint.y)));
  float patina=sin(floor(joints.x/.57)*17.+floor(strake/.178)*31.);
  diffuseColor.rgb*=1.-hullMask*(.35*laps.x+.20*laps.y+.49*stud-.046*patina);
  roughnessFactor=clamp(roughnessFactor+hullMask*(.14*laps.x+.04*patina),.20,.85);`;
 if(/brass cooling skin|aluminium cooling skin|brass surface radiators|bronze belly oil/.test(name))return `
  float plateAxis=abs(finishPoint.x)>.67?finishPoint.z:finishPoint.y;
  float channel=plateAxis*232.;
  float grille=cos(channel)*(1.-smoothstep(.7,3.,fwidth(channel)));
  float solder=abs(fract((finishPoint.x+finishPoint.z*.04)*2.4+.5)-.5);
  float lap=(1.-smoothstep(.005,.014+fwidth(solder),solder))*(1.-smoothstep(.018,.1,fwidth(solder)));
  diffuseColor.rgb*=1.-.13*grille-.26*lap;
  roughnessFactor=clamp(roughnessFactor+.065*grille+.08*lap,${name.startsWith('mc72 ')?'.215':'.25'},.64);`;
 // Fixed fin and moving rudder use different origins but the same cloth.
 if(name==='m5 light grey fin fabric')return `
  float tailZ=finishPoint.z<1.?finishPoint.z+3.9072:finishPoint.z;
  float edgeAA=max(.002,fwidth(tailZ));
  vec3 linen=mix(vec3(.025,.168,.088),vec3(.78,.748,.66),smoothstep(3.35-edgeAA,3.35+edgeAA,tailZ));
  diffuseColor.rgb=mix(linen,vec3(.47,.027,.017),smoothstep(3.907-edgeAA,3.907+edgeAA,tailZ));
  roughnessFactor=.77;`;
 const band=service==='s56'?['4.54','vec3(.07,.32,.31)']:service==='fba17'?['5.65','vec3(.62,.17,.055)']:['5.1','vec3(.085,.19,.37)'];
 if(name==='doped linen'||name==='m5 light grey fabric')return `
  float spanM=abs(finishPoint.x);
  float tapePitch=${service?'.39':'.33'};
  float feather=max(.001,fwidth(spanM));
  float ribDist=abs(fract(spanM/tapePitch+.5)-.5)*tapePitch;
  float tape=(1.-smoothstep(.012,.019+feather,ribDist))*(1.-smoothstep(.018,.10,feather));
  diffuseColor.rgb*=1.+.086*tape;
  roughnessFactor*=1.-.11*tape;
  ${service?`
   float bandDist=abs(spanM-${band[0]});
   float marking=min(bandDist-.098,abs(bandDist-.156)-.016);
   diffuseColor.rgb*=mix(${band[1]},vec3(1.),smoothstep(-feather,feather,marking));`:''}`;
 if(name==='m5 varnished ash struts')return ` 
  // Quarter-sawn ash dashboard, warmer around the outer rails.
  if(finishPoint.z< -2.265 && finishPoint.z> -2.34 && abs(finishPoint.x)<.25 && finishPoint.y<.27){
   vec2 p=finishPoint.xy;
   float wave=p.y+.008*sin(13.*p.x+15.*p.y)+.004*sin(28.*p.x-32.*p.y);
   float rings=wave*625.+1.6*sin(wave*139.+p.x*9.);
   float fibres=(sin(rings)+.5*sin(2.7*rings+p.x*8.))*(1.-smoothstep(.4,1.7,fwidth(rings)));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.255,.091,.029),.72)*(1.+.105*fibres+.07*sin(wave*142.));
   roughnessFactor=clamp(.4+.044*fibres,.32,.5);
  }`;
 if(/m5 mahogany|varnished topsides/.test(name))return `
  float plank=finishPoint.y-.021*finishPoint.z*finishPoint.z;
  float seam=abs(fract(plank/.142+.5)-.5)*.142;
  float pixel=max(.0005,fwidth(plank));
  float joint=(1.-smoothstep(.001,.003+pixel,seam))*(1.-smoothstep(.005,.038,pixel));
  float pores=sin(plank*246.+2.8*sin(plank*44.+finishPoint.z*1.7))*(1.-smoothstep(.003,.012,pixel));
  float varnish=(.046*pores-.30*joint+.038*sin(plank*22.))*${service?'1.':'smoothstep(-.45,-.36,plank)'};
  diffuseColor.rgb*=vec3(1.)+varnish*vec3(.78,1.,1.15);
  roughnessFactor=clamp(roughnessFactor-.45*varnish,.18,.96);`;
 if(/mc72 italian racing lacquer|s6 mixed manufactured skin|gloster golden metallic skin|m67 enamel/.test(name))return `
  float spanM=abs(finishPoint.x);
  ${name.includes('mc72')?`
  // Lower cowl heat shield, confined to the engine cheek, never the pontoons.
  float cowl=1.-smoothstep(-3.48,-3.45,finishPoint.z+.83*(finishPoint.y-.20));
  cowl*=smoothstep(-.15,-.11,finishPoint.y)*(1.-smoothstep(.242,.26,finishPoint.y))*(1.-smoothstep(.34,.36,spanM));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.31,.11),cowl);
  metalnessFactor=mix(metalnessFactor,.90,cowl);
  roughnessFactor=mix(roughnessFactor,.275,cowl);`:''}
  float outboard=smoothstep(.58,.81,spanM);
  float sheet=mix(finishPoint.z+.037*finishPoint.y,spanM+.06*finishPoint.z,outboard);
  float across=mix(finishPoint.y+spanM*.42,finishPoint.z,outboard);
  float spacing=${name.includes('gloster')?'.63':name.includes('s6')?'.74':'.69'};
  float seam=abs(fract(sheet/spacing+.5)-.5)*spacing;
  float pixel=max(.0005,fwidth(sheet));
  float joint=(1.-smoothstep(.001,.003+pixel,seam))*(1.-smoothstep(.005,.047,pixel));
  float studR=length(vec2(seam-.023,(fract(across/.077)-.5)*.077));
  float stud=(1.-smoothstep(.003,.006+pixel,studR))*(1.-smoothstep(.004,.024,max(pixel,fwidth(across))));
  diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.31*joint),vec3(.34,.30,.25),.45*stud);
  roughnessFactor=clamp(roughnessFactor+.13*joint-.09*stud,.16,.95);`;
 return '';
}
