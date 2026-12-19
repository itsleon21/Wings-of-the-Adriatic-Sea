import * as T from 'three';

// See art/tools/cloud_bank.mjs. RGB is optical transfer for three light
// directions and alpha is extinction. No baked sky colour or sun disc.
export function bankTexture(bytes?:Uint8Array){
 const width=4096,height=352;
 if(bytes&&bytes.length!==width*height*4)throw Error('Invalid cloud bank length');
 const t=new T.DataTexture(bytes??new Uint8Array(4),bytes?width:1,bytes?height:1);
 t.wrapS=T.RepeatWrapping;t.generateMipmaps=true;
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
 return t;
}
export class MarineBank{
 readonly texture=bankTexture();
 private controller=new AbortController();
 readonly ready=this.load();
 private async load(){
  const signal=this.controller.signal;
  try{
   const response=await fetch(import.meta.env.BASE_URL+'textures/marine-bank-v1.rgba',{signal});
   if(!response.ok)throw Error(String(response.status));
   const data=new Uint8Array(await response.arrayBuffer());
   if(signal.aborted)return;
   const map=bankTexture(data);
   this.texture.dispose();
   this.texture.image=map.image;this.texture.needsUpdate=true;
  }catch(error){if(!signal.aborted)console.warn('Distant cloud bank unavailable',error);}
 }
 dispose(){this.controller.abort();this.texture.dispose();}
}

export const marineBankGLSL=`
 // Clear marine air tends toward pale blue at grazing angles.
 float fairAir=smoothstep(.065,.34,solarDirection.y)*(1.-smoothstep(.0,.5,weatherVeil));
 vec3 marineBlue=mix(vec3(.36,.59,.82),vec3(.065,.242,.51),smoothstep(.0,.56,skyRay.y));
 marineBlue=mix(marineBlue,vec3(.029,.112,.298),smoothstep(.46,1.,skyRay.y));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,marineBlue,fairAir*.76*smoothstep(0.,.085,skyRay.y));
 float bankVisibility=0.;
 float heightShift=max(0.,cameraPosition.y)/15700.;
 // Vary apparent range with the moving bank, not the camera. Integer
 // harmonics close through north. Keep the zenith out of azimuth math.
 if(skyRay.y>-.02&&skyRay.y<.90&&nightness<.998){
 vec2 radial=normalize(skyRay.xz);
 float az=atan(radial.y,radial.x)+time*.000364425;
 float rangeField=.74*sin(4.*az+.42)+.26*sin(7.*az-1.2);
 float rangeScale=1.+.10*rangeField;
 float bankHeight=(skyRay.y*rangeScale+heightShift-.055)/(1.+.45*bankCover)+.055;
 bankHeight-=.018*(1.-rangeField);
 // A weaker lapse rate above the deck limits the tallest distant tufts
 // without squashing the broad bases or moving their horizon.
 float top=max(0.,bankHeight-.114);
 bankHeight+=2.8*top*top;
 if(bankHeight>.005&&bankHeight<.46){
  float bearing=az/6.2831853;
  float lateral=dot(vec2(-radial.y,radial.x),solarDirection.xz);
  vec2 uv=vec2(bearing,bankHeight/.46);
  // Explicit derivatives avoid a vertical mip seam at the azimuth wrap.
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec4 volume=textureGrad(bankMap,uv,dx,dy);
  float moisture=.70*sin(6.*az-.6)+.30*sin(10.*az+1.1);
  volume.a*=smoothstep(-1.06,-.31,moisture);
  // A lower, more distant layer fills breaks in overcast weather. Combine
  // extinction before lighting to prevent overlapping edges turning white.
  if(bankCover>.01){
   vec2 stretch=vec2(1.,1.43);
   vec4 lower=textureGrad(bankMap,uv*stretch+vec2(.417+time*.000019,-.038),dx*stretch,dy*stretch);
   // Separate distant showers by clear sectors instead of filling every gap.
   float sector=texture2D(cirrusMap,radial*.45+vec2(.3,-.1)*time*.00015).g;
   float openings=smoothstep(.31,.65,sector);
   float fill=(1.-volume.a)*lower.a*bankCover*mix(.05,.88,openings);
   volume.rgb=mix(volume.rgb,lower.rgb*.83,fill/max(.001,volume.a+fill));
   volume.a+=fill;
  }
  float side=smoothstep(.0,1.,abs(lateral))*(1.-.74*max(0.,solarDirection.y));
  float scatter=mix(volume.g,mix(volume.r,volume.b,smoothstep(-.35,.35,lateral)),side);
  float thin=1.-volume.a;
  float sunlit=smoothstep(.12,.97,scatter)*(.78+.22*solarSide)+thin*.074;
  vec3 cool=mix(vec3(.145,.199,.267),vec3(.52,.59,.685),sunlit);
  vec3 direct=mix(vec3(1.,.976,.91),amber,lowDay*.95);
  vec3 source=cool*(1.-.48*lowDay)+direct*(.048+sunlit*1.13+thin*pow(sunCos,10.)*.64)*sunUp;
  // Skylight fades out once the cloud deck crosses into earth shadow.
  source*=mix(.035,1.,smoothstep(-.116,.014,solarDirection.y));
  source*=1.-.19*bankCover-.52*weatherVeil;
  source=mix(source,horizonColor,.092+.42*(1.-smoothstep(.016,.145,bankHeight))+.48*weatherVeil);
  float mask=smoothstep(.008,.085,bankHeight)*(1.-smoothstep(.26,.445,bankHeight));
  bankVisibility=mask*smoothstep(.046,.99,volume.a)*(.86+.11*bankCover-.95*weatherVeil)*(1.-smoothstep(2700.,5200.,cameraPosition.y));
  bankVisibility*=smoothstep(-.137,-.044,solarDirection.y)*smoothstep(-.015,.048,skyRay.y);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,source,bankVisibility);
 }
 }
`;


// A high stratiform deck sits behind the finite fly-through volumes. At
// grazing angles curvature bounds the footprint and rain hides the far edge.
// Both sky and environment probes use this optical transfer.
export const stratusGLSL=`
 float cloudScreen=0.;
 if(bankCover>.015){
  float overcast=smoothstep(.04,.56,weatherVeil);
  float ceiling=max(180.,4150.-cameraPosition.y);
  float elev=max(0.,skyRay.y);
  float travel=2.*ceiling/(elev+sqrt(elev*elev+2.*ceiling/6371000.));
  vec2 area=(cameraPosition.xz+skyRay.xz*travel)/48500.;
  vec2 drift=vec2(.000181,-.000072)*time;
  float baseCloud=texture2D(cirrusMap,area+drift).g;
  vec2 detailUV=mat2(1.91,-1.07,1.07,1.91)*area+drift*2.52;
  float brokenCloud=texture2D(cirrusMap,detailUV+.19).g;
  float mass=.66*baseCloud+.34*brokenCloud;
  float coverage=smoothstep(.48,.78,mass)*bankCover*.66;
  cloudScreen=mix(coverage,.955+.04*baseCloud,overcast);
  float deckLight=mix(.64,.145,overcast)*exp2(2.9*(.50-mass));
  deckLight*=.87+.29*solarSide+.24*pow(sunCos,5.);
  vec3 deck=vec3(.87,.97,1.10)*deckLight*smoothstep(-.13,.19,solarDirection.y);
  deck=mix(deck,deck*amber,lowDay*.54*(1.-overcast));
  // The layer merges with the same horizon radiance as the ocean.
  float reveal=smoothstep(.0,.23,elev);
  vec3 ceilingColor=mix(horizonColor,deck,reveal);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,ceilingColor,cloudScreen*smoothstep(-.018,.03,skyRay.y));
 }
`;
