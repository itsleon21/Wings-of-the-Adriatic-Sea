import {windSeaGLSL,seaSpectrumFrames,seaSpectrumPeriod,seaSpectrumSize} from '../world/SeaSpectrum.ts';

// Linear radiance throughout. All lengths, including optical paths, are metres.
export const waterOpticsGLSL=`
 ${windSeaGLSL}
 uniform sampler2D mirrorDepth;
 uniform mat4 textureMatrix;

 // One octave uses two adjacent layers. Hardware mip filtering runs only
 // across the spatial axes. Time wraps continuously even at low frame rates.
 vec4 shortWaves(vec2 uv,float rate,float pixelWidth){
  float frame=mod(time*rate*${(seaSpectrumFrames/seaSpectrumPeriod).toFixed(1)},${seaSpectrumFrames.toFixed(1)});
  float next=mod(floor(frame)+1.,${seaSpectrumFrames.toFixed(1)});
  float level=max(0.,log2(max(.01,pixelWidth*${seaSpectrumSize.toFixed(1)})));
  vec4 a=textureLod(waveAtlas,vec3(uv,floor(frame)),level);
  vec4 b=textureLod(waveAtlas,vec3(uv,next),level);
  return (mix(a,b,fract(frame))-vec4(.5,.5,.5,0.))*vec4(.66,.66,.22,1.);
 }

 // Non-overlapping layers in the same array avoid another GPU sampler.
 vec3 offshoreBand(vec2 p,float width,float extent,float period,float start){
  if(textureSize(waveAtlas,0).z<128)
   return shortWaves(p/extent,sqrt(16./extent),width/extent).xyz;
  float frame=mod(time*32./period,32.);
  float lod=max(0.,log2(max(.01,width*163.84/extent)));
  vec2 uv=p/extent;
  vec3 a=textureLod(waveAtlas,vec3(uv,start+floor(frame)),lod).rgb;
  vec3 b=textureLod(waveAtlas,vec3(uv,start+mod(floor(frame)+1.,32.)),lod).rgb;
  return (mix(a,b,fract(frame))-.5)*vec3(.56,.56,.17);
 }

 // Impact centre, start phase and rate are independent of the camera.
 // The front dies inside the cell before the next impact is issued.
 vec2 rainImpact(vec2 uv){
  vec2 cell=floor(uv);
  vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
  float clock=time*(.97+.84*rnd.x)+rnd.z;
  vec2 centre=.5+.32*(fract(rnd.xy+floor(clock)*vec2(.618,.432))-.5);
  vec2 delta=fract(uv)-centre;
  float r=length(delta),age=fract(clock),front=r-.30*age;
  float ripple=cos(128.*front)*exp(-600.*front*front);
  return delta/max(.01,r)*ripple*smoothstep(.0,.08,age)*(1.-smoothstep(.35,1.,age));
 }

 // A pressure wave on the real water normal, under the existing spray
 // and foam. Local depth and planing speed govern how the bow fans open.
 uniform float hullSpeed;
 vec2 bowCompression(vec2 p,float chop){
  vec2 delta=p-hullPose.xy;
  if(hullSize.w<=0.||dot(delta,delta)>625.)return vec2(0.);
  vec2 across=hullPose.zw,aft=vec2(-across.y,across.x);
  float x=dot(delta,across),y=dot(delta,aft);
  float drive=smoothstep(.3,13.,hullSpeed);
  float arm=abs(x)-hullSize.x;
  float signX=sign(arm)*sign(x);
  float behind=y+hullSize.z*(.73-.28*drive);
  float spread=mix(.58,.28,drive),width=hullSize.y*.52+spread*max(0.,behind);
  float lip=abs(arm)-width+.068*chop;
  float edge=exp(-.33*lip*lip)*sin(6.1*lip-.64*sin(2.9*time-y));
  float gain=hullSize.w*smoothstep(-.8,1.,behind)*(1.-smoothstep(3.,19.,behind));
  return (across*signX-aft*spread)*edge*gain*(.012+.127*drive);
 }

 // Bending the viewing ray underwater, then correcting the first intersection
 // on the sloping shelf, keeps sand and seagrass tied to the sea floor.
 vec3 submergedLight(vec3 deep,vec3 view,vec3 normal,float depth,float lagoon,
                     vec4 region,float sediment,float light,float pixelWidth,float dist){
  if(depth>=19.99||dayGain<.005)return deep;
  vec3 ray=refract(-view,normal,1./1.333);
  vec2 across=ray.xz/max(.45,-ray.y);
  float base=max(0.,depth+vWorld.y);
  float hit=max(0.,vWorld.y-seaBed(vWorld.xz+across*base));
  float level=clamp(hit,base*.42,base*1.7+.05);
  vec2 bottom=vWorld.xz+across*level;
  vec3 incident=refract(-sun,vec3(0.,1.,0.),1./1.333);
  float down=level/max(.6,-incident.y);
  float up=level/max(.45,-ray.y);
  // Water attenuates warm wavelengths first. Two paths, solar irradiance
  // going down and the reflected bottom radiance travelling back to the eye.
  float stain=clamp(.62*(1.-lagoon)+.56*(sediment-.47)+.23*storm.y,0.,1.);
  vec3 sigma=mix(vec3(.225,.084,.064),vec3(.323,.139,.154),stain);

  sigma*=1.+region.x;
  float mip=max(.0,log2(max(.02,pixelWidth)));
  vec3 grain=textureLod(noiseMap,bottom/61.,mip+1.05).rgb;
  float ledge=textureLod(noiseMap,(bottom+grain.gb*3.)/680.,max(0.,mip-2.)).r;
  float sand=textureLod(noiseMap,bottom/220.+.028*grain.gb,mip).r;
  // Bed relief changes optical path length only. Keep the physical bed,
  // wave damping, hull physics and swash at the original chart depth.
  float shelfBand=smoothstep(2.,6.,level)*(1.-smoothstep(11.,18.,level));
  float bar=smoothstep(.31,.69,.62*sand+.38*ledge);
  float path=(up+down)*mix(1.,.54+.51*bar,shelfBand);
  vec3 transmission=exp(-sigma*path);
  float field=.47*sediment+.63*ledge+.30*sand+.18*grain.r;
  float grass=smoothstep(.85,1.04,field+region.z)*smoothstep(.5,2.8,level);
  vec3 floorColor=mix(vec3(.55,.501,.372),vec3(.74,.69,.54),lagoon);
  floorColor=mix(floorColor,vec3(.028,.087,.055),grass*.96)*(.71+.40*sand+.16*grain.r);
  // The alpha channel holds irradiance from a refracted ray grid. Sun angle
  // shifts the focus point, the viewing ray already accounts for parallax.
  if(light>.005&&level<11.&&dist<210.){
   vec2 entry=bottom-incident.xz*down;
   vec4 rays=shortWaves(entry/16.,1.,pixelWidth/16.);
   vec4 fineRays=shortWaves(mat2(.84,.5426,-.5426,.84)*entry/6.1+2.9*rays.xy,1.62,pixelWidth/6.1);
   float pattern=.66*exp2(3.*rays.a)+.34*exp2(3.*fineRays.a)-2.;
   float clarity=smoothstep(.07,1.35,level)*(1.-smoothstep(4.,11.,level))*(1.-smoothstep(80.,210.,dist));
   floorColor*=1.+clamp(pattern,-.73,2.1)*light*clarity*.74;
  }
  vec3 scatter=mix(vec3(.029,.162,.151),vec3(.021,.237,.215),lagoon);
  scatter=mix(scatter,vec3(.036,.18,.125),max(0.,region.y));
  scatter*=.80+.35*sediment-.19*grass+.38*min(0.,region.y);
  float shelf=1.-smoothstep(3.,18.5,level);
  vec3 backscatter=mix(deep,scatter,shelf);
  vec3 direct=mix(vec3(.57,.76,.86),sunColor,light);
  vec3 radiance=mix(backscatter,floorColor*direct,transmission);
  return mix(deep,radiance,dayGain*(1.-smoothstep(14.,20.,depth)));
 }

 // Integrate slopes smaller than a pixel before applying Fresnel. A ray
 // nearly tangent to a single wavelet is often occluded by its neighbours.
 float surfaceReflection(float noV,float elevation,float rough,float footprint,float littoral){
  float variance=.042+.12*rough+.073*smoothstep(.025,.69,footprint);
  float mean=max(.0,elevation);
  float cosine=mix(noV,mean,.18+.08*littoral);
  cosine=sqrt(cosine*cosine+(1.-cosine*cosine)*variance*variance);
  return .0204+.9796*pow(1.-min(1.,cosine),5.);
 }
 // Compress only radiance above local diffuse water light. Dark hulls,
 // pilings and shaded terrain keep their contrast and colour.
 vec3 filterSkyRadiance(vec3 radiance,vec3 water,float littoral,float day){
  const vec3 weights=vec3(.2126,.7152,.0722);
  float y=dot(radiance,weights);
  float excess=max(0.,y-dot(water,weights)-.055);
  return radiance/(1.+excess*day*(.46+1.27*littoral));
 }

 // Mirror in the actual reflected camera basis. Depth determines how far
 // each projected ray can bend: no vertical tearing at a pile or waterline.
 vec4 planarLight(vec3 ray,vec3 sky,float rough,float pixelWidth,float dist){
  if(reflectionEnabled<.5||vMirror.w<=.001||dist>=4600.||cameraPosition.y>=1550.)return vec4(sky,0.);
  vec2 base=vMirror.xy/vMirror.w;
  vec4 angle=textureMatrix*vec4(ray.x,-ray.z,ray.y,0.);
  vec2 turn=(angle.xy-base*angle.w)/max(.65,angle.w);
  float travel=.5;
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
   float raw=textureLod(mirrorDepth,clamp(base,.002,.998),0.).r;
   float sceneZ=exp2(raw*(2./logDepthBufFC))-1.;
   travel=smoothstep(.0,.98,clamp(1.-vMirror.w/max(.001,sceneZ),0.,1.));
  #endif
  float range=mix(.074,.63,travel)*(1.-.24*rough);
  vec2 shift=turn*range/(1.+3.*length(turn));
  vec2 uv=base+shift;
  vec2 edge=smoothstep(vec2(.001),vec2(.036),min(uv,1.-uv));
  float valid=edge.x*edge.y*(1.-smoothstep(900.,1550.,cameraPosition.y));
  // The distorted UV derivative can span a whole building. Filter by the
  // unresolved water lobe instead of blurring out these broken reflections.
  float lod=.42+rough*1.61+travel*(.61+.74*rough)+smoothstep(80.,800.,dist)+1.8*smoothstep(.04,.61,pixelWidth);
  // Reject disocclusions across the shore silhouette. Keep the undistorted
  // footprint underneath the distorted lobe when it crosses a foreground hull.
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
   if(dist<380.){
    float bentDepth=textureLod(mirrorDepth,clamp(uv,.002,.998),0.).r;
    float bentZ=exp2(bentDepth*(2./logDepthBufFC))-1.;
    float jump=abs(bentZ-sceneZ)/max(2.,min(sceneZ,bentZ));
    float reject=smoothstep(.25,1.7,jump)*(1.-smoothstep(180.,380.,dist));
    uv=mix(uv,base,.64*reject);
    lod+=.87*reject;
   }
  #endif
  vec3 radiance=textureLod(tDiffuse,clamp(uv,.002,.998),lod).rgb;
  if(any(isnan(radiance))||any(isinf(radiance)))return vec4(sky,0.);
  return vec4(min(radiance,vec3(2.2)),valid);
 }

 // Finite solar disc broadened by unresolved wind ripples. The Smith
 // visibility factor masks glints below the local horizon.
 float sunGlint(vec3 normal,vec3 view,float noV,float rough,float pixelWidth){
  vec3 h=view+sun;
  h*=inversesqrt(max(.000001,dot(h,h)));
  float nh=clamp(dot(normal,h),0.,1.);
  float nl=max(0.,dot(normal,sun)),vh=clamp(dot(view,h),0.,1.);
  float a=.022+.067*rough+.052*smoothstep(.04,1.6,pixelWidth);
  float a2=clamp(a*a+.16*fwidth(nh),.0006,.095);
  float d=nh*nh*(a2-1.)+1.;
  float distribution=a2/(3.14159265*d*d);
  float masking=.5/max(.005,nl*sqrt(noV*noV*(1.-a2)+a2)+noV*sqrt(nl*nl*(1.-a2)+a2));
  float energy=distribution*masking*(.0204+.9796*pow(1.-vh,5.))*nl;
  return 2.8*energy/(energy+2.8);
 }
`;
