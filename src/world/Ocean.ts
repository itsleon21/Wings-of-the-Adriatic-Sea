import {shelfGLSL} from '../rendering/ShelfLookup.ts';
import {useSecondarySkins} from '../rendering/AirframeLOD.ts';
import {regionGLSL} from '../rendering/WaterRegions.ts';
import {LocalWaves,localWavesGLSL} from './LocalWaves.ts';
import {marineSkyGLSL,cloudAttenuationGLSL} from '../rendering/MarineLight.ts';
import {WakeField,wakeFieldGLSL} from './WakeField.ts';
import {SeaSpectrum,addWindSea,displacementGLSL} from './SeaSpectrum.ts';
import {waterOpticsGLSL} from '../rendering/SeaOptics.ts';
import {seaLightGLSL} from '../rendering/SeaLight.ts';
import {hasTwinFloats} from '../aircraft/WaterContact.ts';
import type {FlightTuning} from '../aircraft/FlightConfig.ts';
import {BreakerFoam} from './BreakerFoam.ts';
import {bakeCoastLight,coastLightGLSL} from '../rendering/CoastLight.ts';
import {seaSurfaceNoise} from './CapillaryWaves.ts';
import {pineDawnHorizon,pineDawnGLSL} from './PineDawn.ts';
import * as T from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {sampleOceanWaves,oceanWaveGLSL,oceanGridCoordinate} from './OceanWaves.ts';
import {marineWindDirection} from './MarineWind.ts';
import {allLandforms as islands,terrainHeight,smooth} from './WorldConfig.ts';
import {coastAtlas,bakeShore,shoreDomains,shoreResolution} from './CoastalAtlas.ts';

const pine=islands.find(d=>d.id==='pine')!;
export const shoreGLSL=`uniform sampler2D shoreMap;uniform vec4 islands[${islands.length}];
 ${shelfGLSL}
 float chartDepth(vec2 uv,int i){
  if(any(lessThanEqual(uv,vec2(0.)))||any(greaterThanEqual(uv,vec2(1.))))return -20.;
  return textureLod(shoreMap,vec2((float(i)+clamp(uv.x,.002,.998))/${islands.length.toFixed(1)},clamp(uv.y,.002,.998)),0.).r*40.-20.;
 }
 vec2 chartUV(vec2 p,int i){return (p-islands[i].xy)/(islands[i].zw*2.4)+.5;}
 float seaBed(vec2 p){int i=shelfAt(p);return chartDepth(chartUV(p,i),i);}`;
// Short run-up on the shallow strip only. Both stages use the same phase
// so the foam lip follows the moving edge instead of painting a fixed line.
const swashGLSL=`
 float swashPhase(vec2 p,float depth,float t){
  return depth*1.09+t*.93+1.23*sin(dot(p,vec2(.084,.037))-.27*t)
    +.69*sin(dot(p,vec2(-.053,.133))+.41*t);
 }`;
/** Height-derived shallows and a low-resolution HDR planar reflection share the world geometry. */
export class Ocean {
 readonly mesh:Reflector;
 readonly localWaves=new LocalWaves();
 readonly wash=new WakeField();
 deferMirror=false;
 private readonly spectrum=new SeaSpectrum();
 readonly ready=this.spectrum.ready;
 private breakerFoam:BreakerFoam;
 private material:T.ShaderMaterial;private noiseMap:T.DataTexture;private shoreMap:T.DataTexture;private pineHorizon:T.DataTexture;
 readonly coastLightUniforms={coastLightMap:{value:bakeCoastLight(coastAtlas?.coast)},coastSun:{value:new T.Vector3()}};
 private reflections=true;private reflectionExclusions:T.Object3D[]=[];
 private reflectedBoat?:T.Object3D;
 get boatContact():T.Vector4|undefined{return this.dynamicContact;}
 private dynamicContact?:T.Vector4;
 reflectFlyingBoat(root:T.Object3D,contact?:T.Vector4){
  this.reflectedBoat=root;
  this.dynamicContact=contact;
  this.material.uniforms.boatContact.value=contact??new T.Vector4(0,0,0,0);
 }
 private reflectedGroves:{close:T.Group;distant:T.Group;swapped:boolean}[]=[];
 private reflectedBlocks:T.InstancedMesh[]=[];
 constructor(){
  const dawn=pineDawnHorizon(pine,coastAtlas?.dawn);this.pineHorizon=dawn.texture;
  this.noiseMap=seaSurfaceNoise();
  const resolution=shoreResolution,shore=coastAtlas?.shore??bakeShore();
  this.breakerFoam=new BreakerFoam(shoreDomains,shore,resolution);
  this.shoreMap=new T.DataTexture(shore,resolution*islands.length,resolution,T.RedFormat);this.shoreMap.magFilter=this.shoreMap.minFilter=T.LinearFilter;this.shoreMap.needsUpdate=true;
  const seaGeometry=new T.PlaneGeometry(1,1,256,256),vertices=seaGeometry.attributes.position;
  for(let i=0;i<vertices.count;i++){vertices.setXY(i,oceanGridCoordinate(vertices.getX(i)*2),oceanGridCoordinate(vertices.getY(i)*2));}seaGeometry.computeBoundingSphere();
  // The water samples a blurred mip chain, so resolving an MSAA mirror is redundant.
  // The projected mirror uses the camera's aspect. Match its landscape
  // footprint without oversampling the already mip-filtered vertical axis.
  this.mesh=new Reflector(seaGeometry,{textureWidth:768,textureHeight:512,multisample:0,clipBias:.001,shader:{name:'Adriatic sea',uniforms:T.UniformsUtils.merge([{
   color:{value:new T.Color(0xffffff)},tDiffuse:{value:null},textureMatrix:{value:new T.Matrix4()},
   pineHorizon:{value:this.pineHorizon},pineDomain:{value:dawn.domain},
   hullSpeed:{value:0},hullPose:{value:new T.Vector4()},hullSize:{value:new T.Vector4(0,1,1,0)},boatContact:{value:new T.Vector4(0,0,0,0)},
   townPier:{value:new T.Vector4()},townPierLength:{value:0},
   residualSea:{value:Array.from({length:3},()=>new T.Vector4(0,0,1,0))},front:{value:Array.from({length:3},()=>new T.Vector4(0,0,1,-1))},storm:{value:new T.Vector4(.25,0,3800,16000)},beacon:{value:new T.Vector4()},harborLights:{value:Array.from({length:4},()=>new T.Vector4())},jettyLights:{value:[new T.Vector4(),new T.Vector4()]},beaconDirection:{value:new T.Vector3(0,-.17,-.98)},dayGain:{value:1},sunStrength:{value:1},time:{value:0},windTravel:{value:0},foamHistory:{value:this.breakerFoam.texture},noiseMap:{value:this.noiseMap},shoreMap:{value:this.shoreMap},
   islands:{value:shoreDomains.map(({island,rx,rz})=>new T.Vector4(island.x,island.z,rx,rz))},
   sun:{value:new T.Vector3(-.52,.64,.56).normalize()},moon:{value:new T.Vector3(1,0,0)},moonlight:{value:0},sunColor:{value:new T.Color(0xffefd9)},fogColor:{value:new T.Color(0x86aebc)},waterScreen:{value:0},reflectionEnabled:{value:1},
  }]),vertexShader:`
   #include <common>
   #include <logdepthbuf_pars_vertex>
   varying vec3 vWorld;varying vec4 vMirror;varying vec4 vWave;varying float vAir;uniform mat4 textureMatrix;uniform float time;uniform vec4 front[3];uniform vec4 storm;
   ${shoreGLSL}
   ${swashGLSL}
   ${oceanWaveGLSL}
   ${displacementGLSL}
   ${localWavesGLSL}
   void main(){
    vec4 worldPosition=modelMatrix*vec4(position,1.);
    float sounding=-seaBed(worldPosition.xz);
    float fade=smoothstep(1.,7.,sounding)*(1.-smoothstep(1000.,2800.,distance(cameraPosition.xz,worldPosition.xz)));
    vWave=displacedWater(worldPosition.xz,time,storm.x);
    vec4 localFlow=localSurface(worldPosition.xz);
    vWave.xyz+=localFlow.xyz;
    vAir=localFlow.w*fade;
    worldPosition.y+=vWave.x*fade;
    // Shoaling crests lean towards shore and collapse before the swash.
    // Limit the horizontal excursion to a fraction of the near-field grid.
    if(sounding>.5&&sounding<7.&&distance(cameraPosition,worldPosition.xyz)<330.){
     vec2 q=worldPosition.xz;
     vec2 grad=vec2(seaBed(q+vec2(1.,0.))-seaBed(q-vec2(1.,0.)),
                    seaBed(q+vec2(0.,1.))-seaBed(q-vec2(0.,1.)));
     float phase=swashPhase(q,sounding,time);
     float bank=smoothstep(.5,1.8,sounding)*(1.-smoothstep(3.,7.,sounding));
     bank*=vWave.w*(1.-smoothstep(140.,330.,distance(cameraPosition,worldPosition.xyz)));
     float lip=smoothstep(.04,.99,sin(phase));
     float lift=bank*(.096+.24*storm.x);
     worldPosition.y+=lift*(lip*lip-.19);
     worldPosition.xz+=grad*inversesqrt(.001+dot(grad,grad))*lift*.68*lip;
     vAir+=bank*lip*lip*smoothstep(-.05,.63,-cos(phase))*.56;
    }
    if(abs(sounding)<2.4){
     float runup=sin(swashPhase(worldPosition.xz,sounding,time));
     float range=1.-smoothstep(120.,460.,distance(cameraPosition,worldPosition.xyz));
     worldPosition.y+=range*(1.-smoothstep(.38,2.4,abs(sounding)))*vWave.w*
       (.11+.17*storm.x)*(.43+runup+.28*runup*runup);
    }
    vWorld=worldPosition.xyz;
    vMirror=textureMatrix*vec4(position,1.);
    vec4 mvPosition=viewMatrix*worldPosition;
     gl_Position=projectionMatrix*mvPosition;
    #include <logdepthbuf_vertex>
   }`,fragmentShader:`
   #include <common>
   #include <logdepthbuf_pars_fragment>
   varying vec3 vWorld;varying vec4 vMirror;varying vec4 vWave;varying float vAir;
   uniform sampler2D cloudShadowMap;uniform vec2 cloudDrift;uniform float cloudCover;uniform vec4 front[3];uniform vec4 residualSea[3];uniform vec4 storm;uniform float sunStrength;uniform float dayGain;uniform float moonlight;uniform vec4 beacon;uniform vec3 beaconDirection;uniform vec4 harborLights[4];uniform vec4 jettyLights[2];uniform float time;uniform sampler2D foamHistory;uniform float windTravel;uniform sampler2D noiseMap;uniform sampler2D tDiffuse;
   ${pineDawnGLSL}
   ${seaLightGLSL}
   ${coastLightGLSL}
   uniform vec4 townPier;
   uniform vec4 boatContact;
   uniform float townPierLength;
   ${shoreGLSL}
   ${swashGLSL}
   ${regionGLSL}
   uniform vec3 sun;uniform vec3 moon;uniform vec3 sunColor;uniform vec3 fogColor;uniform float waterScreen;uniform float reflectionEnabled;
   // Bilinear, mip-filtered noise uses the same continuous field at every altitude.
   float valueNoise(vec2 p){return textureLod(noiseMap,(p+.5)/128.,0.).r;}
   float noise(vec2 p,float footprint){
    vec3 weights=vec3(.63,.25,.12)*(1.-smoothstep(vec3(.18),vec3(.85),footprint*vec3(1.,2.13,4.37)));
    vec3 samples=vec3(valueNoise(p),valueNoise(mat2(.8,-.6,.6,.8)*p*2.13+47.),valueNoise(p*4.37-19.));
    return .5+dot(weights,samples-.5);
   }
   float noise(vec2 p){return noise(p,max(length(dFdx(p)),length(dFdy(p))));}
   ${marineSkyGLSL}
   ${cloudAttenuationGLSL}
   ${waterOpticsGLSL}
   ${wakeFieldGLSL}
   void main(){
    vec2 p=vWorld.xz;
    vec2 dpdx=dFdx(p),dpdy=dFdy(p);
    float footprint=max(length(dpdx),length(dpdy));
    // A footprint closer to area than maximum axis preserves slender streaks
    // seen at a glancing angle. Limit anisotropy at the distant horizon.
    float pixelWidth=max(.52*footprint,sqrt(abs(dpdx.x*dpdy.y-dpdy.x*dpdx.y)));
    int shelf=shelfAt(p);vec2 shelfUV=chartUV(p,shelf);
    vec4 region=waterRegion(p,shelf);
    float bed=chartDepth(shelfUV,shelf),depth=max(0.,-bed);
    // Convert screen-space bathymetry derivatives to a shore-facing world vector.
    float detJ=dpdx.x*dpdy.y-dpdx.y*dpdy.x;
    vec2 shoreSlope=vec2(dpdy.y,-dpdy.x)*dFdx(bed)+vec2(-dpdx.y,dpdx.x)*dFdy(bed);
    shoreSlope*=sign(detJ)/max(1.e-7,abs(detJ));
    vec2 inland=shoreSlope*inversesqrt(.0002+dot(shoreSlope,shoreSlope));
    float shoreAA=max(.04,fwidth(bed)*1.5);

    vec2 coralCenter=islands[${islands.findIndex(d=>d.id==='coral')}].xy;
    vec2 coralRadius=islands[${islands.findIndex(d=>d.id==='coral')}].zw;
    float lagoon=1.-smoothstep(.86,1.17,length((p-coralCenter)/coralRadius));
    vec2 windDrift=vec2(${marineWindDirection.x.toFixed(3)},${marineWindDirection.z.toFixed(3)})*windTravel;
    float distanceToCamera=distance(cameraPosition,vWorld);
    float aerialView=smoothstep(230.,1150.,cameraPosition.y-vWorld.y);
    float nearWater=1.-smoothstep(180.,1000.,distanceToCamera);
    float offshore=smoothstep(38.,296.,distanceToCamera);
    vec3 view=normalize(cameraPosition-vWorld);

    vec2 basin=mat2(.84,-.54,.54,.84)*p*.0017;
    vec2 bend=vec2(valueNoise(basin*.75+11.),valueNoise(basin*.93-24.))-.5;
    float current=noise(basin+bend*1.34);
    float seabedTexture=depth<20.?noise(p*.028+17.+bend,footprint*.028):.5;
    vec2 windPoint=p-windDrift;
    vec2 gust=vec2(valueNoise(windPoint*.019),valueNoise(windPoint*.011+31.))-.5;
    float n3=noise(windPoint*.025+gust);
    float fetchMask=smoothstep(.1,.85,.27*current+.73*n3+.27*gust.x);
    float exposure=vWave.w;
    float sheltered=1.-smoothstep(.41,.997,exposure);
    float waveFade=smoothstep(1.,7.,depth);
    float littoral=max(sheltered,1.-smoothstep(3.,17.,depth));
    // Beyond the resolved geometry use two independent, crossing spectra.
    // A long, oblique pixel must not resolve a line of subpixel wavelets.
    vec3 wave=vWave.xyz*(1.-smoothstep(85.,340.,distanceToCamera));
    float swellRelief=clamp(wave.x/(.49+storm.x*.68),-1.,1.);
    float lingering=0.;
    float surfaceRain=front[0].w<0.?storm.y:0.;
    for(int i=0;i<3;i++){
     vec4 old=residualSea[i];
     if(old.w>.001)lingering=max(lingering,old.w*(1.-smoothstep(.32,1.,length(p-old.xy)/old.z)));
     vec4 cell=front[i];
     if(cell.w<=0.)continue;
     vec2 uv=(p-cell.xy)/cell.z;
     if(dot(uv,uv)>1.4)continue;
     uv+=vec2(.11*sin(5.*uv.y+2.*uv.x),.09*sin(6.*uv.x-3.*uv.y));
     surfaceRain=max(surfaceRain,cell.w*(1.-smoothstep(.39,1.,length(uv))));
    }
    float seaState=max(surfaceRain,.8*lingering);
    float roughWater=clamp(.13+(.67*storm.x+.22*fetchMask)*mix(1.,.39,sheltered)+.19*seaState,0.,1.);

    // Independent wave packets. An octave scaled in space by S advances in
    // time by sqrt(S). Long-wave orbital motion carries shorter ripples.
    vec2 orbital=(wave.yz*1.73+gust*1.34+vec2(.37,.28)*wave.x)*waveFade;
    // Break the repeating 16 m atlas and de-correlate the crossing
    // wave bands on steep downward views. Keep the contact field intact.
    float overhead=smoothstep(80.,315.,cameraPosition.y)*smoothstep(.38,.92,view.y);
    vec2 meander=vec2(noise(p*.008+31.),noise(p*.006-17.))-.5;
    // Slow pressure groups travel with the wind. They rotate the short-wave
    // slopes without translating the hull contact or changing the mean sea level.
    vec2 eddy=vec2(n3-.5,meander.x)+gust.yx*.4;
    float packet=smoothstep(.14,.83,n3+.46*gust.y+.37*eddy.x);
    float washPhase=0.,backwash=0.;
    if(depth<9.){
     washPhase=swashPhase(p,-bed,time);
     backwash=(1.-smoothstep(.7,6.7,depth))*smoothstep(.04,.83,-cos(washPhase));
    }
    vec2 field=p-orbital-eddy*.85+inland*backwash*.53+smoothstep(40.,250.,distanceToCamera)*(meander*8.+gust*1.6);
    mat2 chopAxis=mat2(.78,-.62578,.62578,.78);
    vec4 longW=pixelWidth<14.?shortWaves(swellAxis*(p+overhead*meander*23.)/swellScale,swellSpeed,pixelWidth/swellScale):vec4(0.);
    vec4 chop=pixelWidth<3.8?shortWaves(field/16.,1.,pixelWidth/16.):vec4(0.);
    vec4 fineW=pixelWidth<1.2?shortWaves(chopAxis*(field+chop.xy*.18)/4.87,1.81258,pixelWidth/4.87):vec4(0.);
    vec2 ripples=chop.xy*4.1,fine=fineW.xy*4.1;
    float n2=clamp(.5+chop.z*7.3+fineW.y*.9,0.,1.);
    float shortCrest=clamp(.5+4.8*chop.z+4.*longW.z,0.,1.);
    vec2 capillary=(texture2D(noiseMap,(field-windDrift*.26)/2.75).gb*2.-1.)
                     *(1.-smoothstep(.034,.23,footprint));
    float waveEnergy=(.54+.78*storm.x)*mix(.77,1.28,fetchMask)*mix(1.,.52,sheltered)*mix(.52,1.,waveFade);
    vec2 longGradient=transpose(swellAxis)*longW.xy*(16./swellScale)*swellAmplitude(storm.x,exposure);
    vec2 shortSlope=.68*chop.xy+.43*transpose(chopAxis)*fineW.xy;
    shortSlope+=capillary*(.076+.112*roughWater);
    float yaw=.54*eddy.y+.29*gust.x;
    shortSlope=mat2(1.,yaw,-yaw,1.)*shortSlope*mix(.73,1.24,packet);
    shortSlope+=inland*(.055*sin(washPhase)*backwash);
    float crestGain=clamp(1.+swellRelief*.29+.86*longW.z,.74,1.36);
    vec2 slope=(wave.yz+longGradient)*waveFade+shortSlope*waveEnergy*crestGain*(1.+.34*seaState);
    // No projected sine streaks. Two rotated, incommensurate fetch lengths
    // and different clocks prevent a single wave train from dominating the bay.
    // World anchored wave groups. Warp the phase slowly, irrespective of
    // camera tilt. The two spectra already encode different directions.
    vec2 swellPoint=p+vec2(bend.y,-bend.x)*73.+meander*5.;
    vec3 crossSea=offshore>.001?offshoreBand(swellPoint,footprint,197.,15.,64.):vec3(0.);
    vec3 broad=offshore>.001?offshoreBand(p+bend*107.,footprint,487.,28.,96.):vec3(0.);
    float windPatch=smoothstep(.16,.84,current+.22*bend.x+.34*(n3-.5));
    float farField=smoothstep(.28,3.7,pixelWidth);
    // Ease out subpixel facets and sharp glints during low passes.
    float unresolved=smoothstep(24.,125.,cameraPosition.y)*smoothstep(.045,.22,pixelWidth);
    slope*=1.-.31*unresolved;
    roughWater=mix(roughWater,max(.61,roughWater),unresolved*.62);
    float lead=smoothstep(.21,.84,windPatch+.34*meander.x);
    float windEnergy=(.66+.73*storm.x+.24*seaState)*mix(1.,.46,sheltered);
    float crossGain=mix(.51,.14,lead)*(1.-smoothstep(2.,12.,footprint));
    float broadGain=mix(.19,.48,lead)*(1.+.48*region.w);
    vec2 remote=crossSea.xy*crossGain+broad.xy*broadGain;
    slope*=(1.-.83*farField)*(1.-.56*overhead);
    slope+=remote*windEnergy*offshore;
    float seaRoll=clamp(14.*(crossSea.z*crossGain+broad.z*broadGain),-1.,1.)*windEnergy;
    seaRoll*=1.-.72*overhead;
    swellRelief=mix(swellRelief,seaRoll,.75*offshore);
    slope*=mix(1.,.49,aerialView)*(1.-.88*smoothstep(2.5,23.,pixelWidth));
    vec2 wake=disturbWater(p,ripples.yx+fine*.56,pixelWidth,slope);
    roughWater=clamp(roughWater*(.78+.42*packet)*(1.-.61*wake.x)+.13*backwash,0.,1.);
    slope+=bowCompression(p,ripples.x+fine.y);
    if(surfaceRain>.001&&pixelWidth<.07){
     vec2 drops=rainImpact(p*1.49)+transpose(chopAxis)*rainImpact(chopAxis*p*2.29);
     slope+=.102*drops*surfaceRain*(1.-smoothstep(.009,.07,pixelWidth));
    }
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
    vec3 reflected=reflect(-view,normal);
    float noV=clamp(dot(view,normal),.001,1.);
    float noL=max(0.,dot(normal,sun));
    float solarEnergy=dayGain*smoothstep(-.008,.025,sun.y);
    float lowSun=(1.-smoothstep(.07,.43,sun.y))*solarEnergy;
    float cloudShadow=cloudExtinction(texture2D(cloudShadowMap,(p-cloudDrift)/22000.+.5).rgb,cloudCover);
    float occlusion=castOnWater(vWorld,footprint);
    float sunlight=smoothstep(.015,.25,sun.y)*smoothstep(.14,.67,sunStrength);
    vec2 pineUV=pineDawnUV(p);
    float pineShade=pineDawnShade(pineUV,sun,0.);
    if(coastSun.z>.002)pineShade=max(pineShade,headlandShadow(coastAirAt(p),vWorld.y));
    float directVisibility=(1.-.70*cloudShadow)*(1.-occlusion)*(1.-pineShade*.90);
    float nightWater=1.-dayGain;
    vec3 deep=mix(vec3(.005,.036,.074),vec3(.009,.081,.116),mix(.5,current,1.-aerialView*.59));
    deep*=mix(vec3(1.),vec3(1.24,1.31,1.64),dayGain*(1.-surfaceRain*.74));
    deep=mix(deep,vec3(.018,.059,.073),surfaceRain*.61);
    // Fine sediments add a diffuse green return through deeper harbour water.
    deep=mix(deep,vec3(.028,.151,.188)*(.84+.32*current),.67*littoral*dayGain);
    deep*=vec3(1.+region.x*.36,1.+region.y*.31,1.-region.y*.32-region.x*.2);
    vec3 body=submergedLight(deep,view,normal,depth,lagoon,region,seabedTexture,
                              directVisibility*sunlight,pixelWidth,distanceToCamera);
    // Refract the apparent bottom toward the eye and break up sand with limestone and weed.
    if(depth<12.&&distanceToCamera<380.){
     vec3 transmitted=refract(-view,normal,.751);
     vec2 bottom=p+transmitted.xz*depth/max(.38,-transmitted.y);
     float stone=noise(bottom*.37+bend*2.,footprint*.37);
     float flora=smoothstep(.48,.74,noise(bottom*.081+stone*.24,footprint*.081));
     vec3 floorTint=mix(vec3(1.16,1.09,.94),vec3(.53,.76,.65),flora);
     float clarity=(1.-smoothstep(2.,12.,depth))*smoothstep(.12,.78,noV)*sunlight*
       (1.-smoothstep(130.,380.,distanceToCamera));
     body*=mix(vec3(1.),floorTint*(.79+.41*stone),clarity);
    }
    // Shallows lose direct caustic contrast in rain. The overcast bank
    // supplies a cooler, broader fill instead of a turquoise emissive floor.
    float overcast=smoothstep(.42,.99,cloudCover);
    float hazeLuma=dot(body,vec3(.2126,.7152,.0722));
    body=mix(body,hazeLuma*vec3(.55,.93,1.21),overcast*.67);
    // Thin, backlit crests transmit more blue-green light than their troughs.
    float crest=smoothstep(.06,.72,swellRelief+.5*(shortCrest-.5));
    float backLight=pow(max(dot(-view,sun),0.),3.);
    float facing=dot(normal.xz,sun.xz);
    body*=clamp(.70+.34*noL+.23*swellRelief+1.06*facing,.51,1.32);
    body+=vec3(.002,.059,.050)*crest*(.16+.95*backLight)*waveFade*directVisibility*sunlight*nearWater;
    body*=mix(vec3(.135,.157,.215),vec3(1.),dayGain)*mix(vec3(1.),vec3(.58,.71,.83),pineShade);

    // Fresnel and projected scene radiance share one world-space wave normal.
    float fresnel=surfaceReflection(noV,view.y,roughWater,pixelWidth,littoral);
    vec3 skyReflection=mix(fogColor,vec3(.058,.175,.342)*(.07+.93*dayGain),smoothstep(.0,.74,reflected.y));
    skyReflection=skyLobe(skyReflection,reflected,dayGain);
    float golden=lowSun*(1.-surfaceRain)*smoothstep(.01,.09,sun.y);
    float sunward=pow(max(0.,dot(reflected,sun)),8.);
    vec3 sunsetTint=mix(vec3(1.,.76,.49),vec3(1.,.56,.29),smoothstep(.45,.95,-sun.x));
    skyReflection=mix(skyReflection,skyReflection*sunsetTint,.54*golden*sunward);
    skyReflection+=sunColor*lowSun*smoothstep(.65,.99,dot(reflected,sun))*.071;
    vec4 mirror=planarLight(reflected,skyReflection,roughWater,pixelWidth,distanceToCamera);
    float valid=mirror.a*(1.-smoothstep(2100.,4600.,distanceToCamera));
    vec3 mirrorColor=mirror.rgb;
    float mirrorWeight=valid*mix(.81,.91,sheltered)*(1.-.5*nightWater*smoothstep(240.,1700.,distanceToCamera));
    // At range the mirror records mostly sky. Blend to the shared sky lobe
    // across wave facets without losing local vessels or waterfront detail.
    float openSky=smoothstep(.045,.43,reflected.y)*smoothstep(50.,370.,distanceToCamera);
    vec3 reflection=mix(skyReflection,mirrorColor,mirrorWeight*(1.-.57*openSky*dayGain));
    // Overlapping facets near grazing angles mask the far side of a wave.
    // Rays that dip back into the surface strike other waves, not the
    // bright sky below the mirror horizon. Approximate the second bounce.
    float grazing=smoothstep(-.07,.075,reflected.y);
    reflection=mix(body*.96+skyReflection*.125,reflection,mix(.24,1.,grazing));
    float visibility=mix(.61,1.,smoothstep(.00,.26,view.y));
    float horizon=1.-smoothstep(.001,.041,view.y);
    visibility=mix(visibility,.96,horizon);
    reflection=mix(reflection,mix(fogColor,skyReflection,.42),horizon*.76);
    visibility*=1.-.22*smoothstep(.06,.88,pixelWidth)*(1.-aerialView)*(1.-horizon);
    // Fade into the atmospheric horizon continuously; retain dark reflections
    // without superimposing a second mirror on the hull contact patch.
    float waterView=dayGain*(1.-horizon);
    reflection=filterSkyRadiance(reflection,body,littoral,waterView);
    visibility*=1.-waterView*(.10+(.26+.13*roughWater)*littoral);
    // Windward faces catch skylight while the lee faces lose it.
    // Conserve the mean brightness instead of whitening the entire bay.
    float relief=clamp(1.65*(noV-view.y),-.145,.145);
    body*=1.+relief*littoral*waterView*(1.-aerialView);
    // The bright sky near grazing incidence forms a broken satin highlight
    // even when the solar disc is outside the reflection cone.
    float skySheen=(1.-noV)*(1.-noV)*(1.-noV)*smoothstep(.005,.22,reflected.y);
    float skylit=dayGain*(1.-.72*cloudShadow)*(1.-occlusion)*(1.-.87*pineShade);
    float satin=skySheen*skylit*(1.-.67*roughWater)*(1.-horizon)*(1.-.63*littoral);
    vec3 color=mix(body,reflection,fresnel*visibility);
    color+=skyReflection*satin*.36;
    float glint=sunGlint(normal,view,noV,roughWater,pixelWidth);
    // Retain bright glints on resolved facets and integrate the microfacet
    // shoulder into a wider, low-energy track at glancing angles.
    float resolvedSun=1.-smoothstep(.04,.89,pixelWidth);
    float specAngle=clamp(dot(reflected,sun),0.,1.);
    float lobe=1./(1.+(1.-specAngle)*mix(27.,6.,roughWater));
    float shoulder=lobe*lobe*lobe;
    glint=glint*(1.+.63*resolvedSun)+shoulder*(.047+.085*skySheen)*(1.-.62*roughWater);
    float solarPath=mix(1.,smoothstep(.925,.996,dot(normalize(vec3(view.x,.0001,view.z)),normalize(vec3(-sun.x,.0001,-sun.z)))),lowSun*.70);
    color+=mix(sunColor,sunsetTint,golden)*glint*directVisibility*sunStrength*.72*(1.-.48*littoral)*solarPath*(1.-.87*smoothstep(800.,6500.,distanceToCamera));
    float marineGlow=lowSun*sunStrength*pow(max(dot(view,-sun),0.),8.)*(1.-exp(-distanceToCamera/5000.))*.12;
    color=mix(color,sunColor*.42,marineGlow);
    if(nightWater>0.){
    vec2 reflectedAzimuth=reflected.xz*inversesqrt(max(.00001,dot(reflected.xz,reflected.xz)));
    vec2 moonAzimuth=moon.xz*inversesqrt(max(.00001,dot(moon.xz,moon.xz)));
    float moonTrack=smoothstep(.9986,.99998,dot(reflectedAzimuth,moonAzimuth));
    float moonGlints=pow(max(0.,dot(reflected,moon)),156.)*moonTrack*smoothstep(-.002,.012,moon.y);
    color+=vec3(.093,.129,.16)*moonGlints*moonlight*nightWater*(1.-occlusion)*(1.-.61*cloudShadow);
    color+=vec3(.0018,.0048,.008)*nightWater*nearWater*(.78+.22*noL);
    color+=vec3(.003,.006,.011)*nightWater*nearWater*(crest+.58*moonlight*max(dot(normal,moon),0.));
    }
    float overturn=smoothstep(.18,.56,swellRelief+.45*(shortCrest-.5));
    float steep=length(slope)+.053*max(0.,swellRelief);
    float tornLip=smoothstep(.29,.78,.54*n2+.32*packet+.24*shortCrest+.28*eddy.y);
    float breakerLoad=storm.x+.34*seaState+.24*packet+.22*region.w;
    float whitecaps=smoothstep(.079,.205,steep)*overturn*tornLip*(.19+.81*smoothstep(.24,.79,breakerLoad));
    whitecaps*=smoothstep(.27,.68,n2+.16*chop.x)*waveFade;
    color=mix(color,vec3(.56,.68,.72)*(.10+.90*dayGain),whitecaps*.66*(1.-.86*sheltered)*nearWater);

    // Advancing depth contours break into patches. Filter narrow bands at flight altitude.
    vec3 foamLight=mix(vec3(.65,.79,.77),sunColor*.87,lowSun*.34)*(.12+.88*dayGain)*mix(vec3(1.),vec3(.71,.81,.89),pineShade);
    float foam=0.,shoreNoise=.5;
    if(depth<9.){
     shoreNoise=noise(p*.052+vec2(.1*time,0.),footprint*.052);
     float shoreZone=(1.+region.w)*smoothstep(.10,.85,depth)*(1.-smoothstep(2.4,6.7,depth));
     float patches=smoothstep(.22,.72,.43*seabedTexture+.41*shoreNoise+.16*n2);
     float breakerPhase=washPhase+1.24*swellRelief+.58*shortCrest+.88*eddy.x;
     float phaseWidth=max(.035,shoreAA*.52+pixelWidth*.11);
     float crestFoam=smoothstep(.72-phaseWidth,.94+phaseWidth,sin(breakerPhase));
     float brokenEdge=smoothstep(.27,.68,shoreNoise+noise(p*.21-vec2(time*.08),footprint*.21)*.24);
     float surfDetail=1.-smoothstep(.4,1.8,phaseWidth);
     float breaking=shoreZone*(crestFoam+.46*crest*smoothstep(.14,.53,shoreNoise))
      *mix(.24,1.,brokenEdge)*surfDetail*mix(.34,1.,patches)*smoothstep(.18,.55,seabedTexture+.18*n3);
     float wash=(1.-smoothstep(.2-shoreAA,2.8+shoreAA,abs(bed+.4)))*(.20+.42*shoreNoise);
     wash*=.62+.38*sin(time*1.25+noise(p*.012,footprint*.012)*5.);
     wash*=smoothstep(.27,.65,seabedTexture);
     float pineVicinity=(1.-smoothstep(.86,1.04,length((pineUV-.5)*2.)));
     float harbourWash=mix(1.,.24,smoothstep(.25,.79,sheltered)*pineVicinity);
     foam=clamp((wash*(1.-.42*sheltered)+breaking*mix(.87,1.12,lagoon)*(1.-.75*sheltered))*harbourWash,0.,.86);
    }
    if(depth<9.&&distanceToCamera<850.){
     float history=0.;
     if(all(greaterThan(shelfUV,vec2(.006)))&&all(lessThan(shelfUV,vec2(.994))))
      history=textureLod(foamHistory,vec2((float(shelf)+shelfUV.x)/${islands.length.toFixed(1)},shelfUV.y),0.).r;
     vec2 drift=p+inland*(.82*backwash+.62*sin(washPhase))+.55*eddy;
     float lace=smoothstep(.26,.71,noise(drift*.48-windDrift*.045,footprint*.48)+.22*n2);
     float streak=noise(vec2(dot(inland,drift-p)*.35+depth*.42,p.x*.54+p.y*.32)+eddy,footprint*.58);
     float retreat=history*backwash*smoothstep(.29,.71,streak+.17*lace);
     foam=max(foam,retreat*.72*(1.-smoothstep(130.,460.,distanceToCamera)));
     // Narrow, frayed swash line advancing along the local depth contour.
     float runup=.37-.26*sin(washPhase)+.23*(shortCrest-.5)+.12*packet-vWorld.y;
     float lip=abs(bed+runup+.21*(lace-.5)+.14*ripples.x);
     // Streaks follow the outgoing flow. Break long white edges into
     // short tongues, preserving distant coverage as the foam goes subpixel.
     float tongues=noise(drift*.145+eddy*.22-windDrift*.017,footprint*.145);
     float gaps=smoothstep(.31,.65,tongues*.71+.18*streak+.11*shoreNoise);
     float breakup=mix(.19+.81*gaps,1.,smoothstep(80.,370.,distanceToCamera));
     float swash=1.-smoothstep(.034,.19+.18*gaps+min(.32,shoreAA),lip);
     float froth=smoothstep(.23,.79,.42*lace+.39*n2+.35*shoreNoise+.13*fine.x);
     foam=max(foam,swash*breakup*(.15+.85*froth)*(1.-.74*sheltered)*(1.-smoothstep(210.,670.,distanceToCamera)));
     foam=max(foam,history*(.4+.6*breakup)*(.18+.74*lace)*(1.-.67*sheltered)*(1.-smoothstep(450.,850.,distanceToCamera)));
    }
    // Short broken foam patches collect down-current of the windmill town piles.
    if(distanceToCamera<260.&&townPierLength>0.&&distance(p,townPier.xy)<townPierLength+20.){
     vec2 offset=p-townPier.xy;
     float along=dot(offset,townPier.zw);
     float across=abs(dot(offset,vec2(townPier.w,-townPier.z)))-2.6;
     float lastPile=2.+12.*floor((townPierLength-2.01)/12.);
     float pile=clamp(2.+12.*floor((along+4.)/12.),2.,lastPile);
     float localAlong=(along-pile-.45)*.63;
     float foamRadius=length(vec2(localAlong,across));
     float rim=smoothstep(.49,.77,foamRadius)*(1.-smoothstep(.97,1.37,foamRadius));
     float gaps=smoothstep(.42,.66,noise(p*1.03+townPier.zw*time*.31,footprint*1.03)+.17*wave.x);
     foam=max(foam,rim*gaps*.62*(1.-smoothstep(105.,260.,distanceToCamera)));
    }
    // Fine bubbles are in the water and follow the displaced sea surface
    // even where individual spray fragments have fallen behind a wave.
    // At the bow the pressure grid carries dense whitewater. Downstream
    // broken bubbles travel with the surface orbit over a deeper turquoise plume.
    if(vAir>.003){
     vec2 advected=field+gust*.37-windDrift*.11;
     float lace=noise(advected*7.6,footprint*7.6);
     float pockets=noise(advected*1.57+chop.xy*1.7,footprint*1.57);
     float entrained=smoothstep(.012,.78,vAir);
     float film=smoothstep(.46,.83,.61*lace+.39*pockets+.09*entrained);
     color=mix(color,vec3(.085,.37,.39)*(.1+.9*dayGain),.28*sqrt(vAir));
     foam=max(foam,entrained*(.018+.47*film));
    }
    foam=max(foam,wake.y*.87);
    color*=1.-.094*wake.x;
    color=mix(color,foamLight*(1.+.14*sunlight),min(.87,foam));
    color*=mix(vec3(1.),vec3(.40,.57,.69),occlusion*sunlight*(1.-.68*cloudShadow));
    color*=1.-.46*hullContactShade(vWorld);
    // Contact foam and occlusion follow the immersed hull and each float.
    if(hullSize.w>0. && dot(boatContact.xyz,vec3(1.))>.001){
     vec2 d=vWorld.xz-hullPose.xy;
     float d2=dot(d,d);
     if(d2<121.){
      vec2 rel=vec2(dot(d,hullPose.zw),dot(d,vec2(-hullPose.w,hullPose.z)));
      float tip=rel.x<0.?boatContact.y:boatContact.z;
      vec2 pad=vec2(abs(rel.x)-4.12,rel.y+.76)/vec2(.295,1.05);
      float chop=.15*ripples.x+.085*fine.y;
      float stabiliser=length(pad)+chop;
      float keel=length((rel+vec2(0.,1.19))/vec2(.63,2.48))+.62*chop;
      float pressure=max((1.-smoothstep(.53,1.46,stabiliser))*tip,
                         (1.-smoothstep(.76,1.26,keel))*boatContact.x);
      float lip=max((1.-smoothstep(.015,.22,abs(stabiliser-1.1)))*tip,
                    (1.-smoothstep(.012,.16,abs(keel-1.08)))*boatContact.x);
      float froth=.49+.23*clamp(.23*fine.x+.52*ripples.y,-1.,1.);
      color*=1.-.29*pressure;
      color=mix(color,foamLight,lip*froth*(.063+.41*boatContact.w));
     }
    }
    if(beacon.w>0.){
    vec3 toWater=vWorld-beacon.xyz;float beaconDistance=max(1.,length(toWater));vec3 oppositeBeam=vec3(-beaconDirection.x,beaconDirection.y,-beaconDirection.z);float beamAngle=max(dot(toWater/beaconDistance,beaconDirection),dot(toWater/beaconDistance,oppositeBeam));float beamPool=smoothstep(.996,.9988,beamAngle)*(1.-smoothstep(1100.,1400.,beaconDistance));
    color+=vec3(1.,.77,.38)*beacon.w*(beamPool+smoothstep(.975,.998,beamAngle)*.18)*min(.18,85000./(beaconDistance*beaconDistance));
    }
    if(nightWater>.01){
     float rippledLamp=mix(.18,1.55,smoothstep(.28,.75,n2*.72+shortCrest*.28));
     for(int i=0;i<4;i++){
      vec2 delta=vWorld.xz-harborLights[i].xy;
      float falloff=exp(-dot(delta,delta)/max(1.,harborLights[i].z*harborLights[i].z));
      float alignment=max(0.,dot(reflected,normalize(vec3(-delta.x,10.,-delta.y))));
      float sheen=(pow(alignment,12.)*.021+pow(alignment,38.)*.095)*rippledLamp;
      color+=mix(vec3(1.,.62,.39),vec3(.50,1.,.80),float(i%2))*harborLights[i].w*falloff*(.007+sheen);
     }
     for(int i=0;i<2;i++){
      vec4 lamp=jettyLights[i];
      vec2 delta=lamp.xy-p;
      float distanceSq=dot(delta,delta)+lamp.z*lamp.z;
      vec3 incoming=vec3(delta.x,lamp.z,delta.y)*inversesqrt(max(1.,distanceSq));
      float direct=max(0.,dot(normal,incoming))*(1.-smoothstep(20.,75.,sqrt(distanceSq)));
      float reflection=pow(max(0.,dot(reflected,incoming)),42.)*rippledLamp;
      color+=vec3(1.,.61+float(i)*.10,.28)*lamp.w*
       (direct*.08+reflection*.21)*(72./max(72.,distanceSq));
     }
    }
    color*=1.-cloudShadow*sunStrength*(.32+.13*lowSun)*mix(1.,.62,aerialView);
    color*=1.-surfaceRain*.12;
    float distanceHaze=smoothstep(storm.z*mix(.45,1.,dayGain),storm.w*mix(.55,1.,dayGain),distanceToCamera);
    float grazingHaze=(1.-smoothstep(.025,.115,view.y))*smoothstep(1800.,6500.,distanceToCamera);
    color=mix(color,fogColor,max(distanceHaze,grazingHaze*surfaceRain*aerialView));
    float tag=1.;
    if(waterScreen>.5&&reflectionEnabled>.5&&foam<.21&&distanceToCamera<125.){
     vec2 slopeCode=clamp(floor(normal.xz/max(.4,normal.y)/.009+16.5),0.,31.);
     tag=2.+dot(slopeCode,vec2(1.,32.))/512.;
    }
    gl_FragColor=vec4(color,tag);
    #include <logdepthbuf_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`}});
  const reflectionTexture=this.mesh.getRenderTarget().texture;reflectionTexture.generateMipmaps=true;reflectionTexture.minFilter=T.LinearMipmapLinearFilter;
  this.material=this.mesh.material as T.ShaderMaterial;this.material.uniforms.foamHistory.value=this.breakerFoam.texture;this.material.lights=false;Object.assign(this.material.uniforms,this.coastLightUniforms);
  const target=this.mesh.getRenderTarget();
  target.depthTexture=new T.DepthTexture(target.width,target.height,T.UnsignedIntType);
  this.material.uniforms.mirrorDepth={value:target.depthTexture};
  this.material.uniforms.skyRadiance={value:null};
  this.material.uniforms.probeLayout={value:new T.Vector3()};
  this.material.uniforms.waveAtlas=this.spectrum.uniform;
  this.material.uniforms.localWaves={value:this.localWaves.texture};
  this.material.uniforms.waveOrigin={value:this.localWaves.origin};
  this.material.uniforms.wakeField={value:this.wash.texture};
  this.material.uniforms.wakeArea={value:this.wash.area};
  this.mesh.rotation.x=-Math.PI/2;this.mesh.receiveShadow=false;this.mesh.frustumCulled=false;this.mesh.name='Reflective Adriatic water';
  const capture=this.mesh.onBeforeRender,sourceProjection=new T.Matrix4();
  const lastPosition=new T.Vector3(),lastRotation=new T.Quaternion(),lastScale=new T.Vector2();
  const center=new T.Vector3();
  const mirrorFromWorld=new T.Matrix4(),worldToSea=new T.Matrix4();
  let lastCamera=-1,capturedAt=-Infinity,lastDay=-1;
  this.mesh.onBeforeRender=(renderer,scene,camera,geometry,material,group)=>{
   this.mesh.position.x=camera.position.x;this.mesh.position.z=camera.position.z;this.mesh.updateMatrixWorld();
   const env=scene.environment,u=this.material.uniforms;
   if(env!==u.skyRadiance.value){
    u.skyRadiance.value=env;
    if(env?.mapping===T.CubeUVReflectionMapping){
     const {width,height}=env.image as {width:number;height:number};
     u.probeLayout.value.set(1/width,1/height,Math.log2(height/4));
    }else u.probeLayout.value.setScalar(0);
   }
   const visibleReflection=this.reflections&&camera.position.y<=1600;
   this.material.uniforms.reflectionEnabled.value=visibleReflection?1:0;
   if(!visibleReflection){lastCamera=-1;return;}
   const projection=camera.projectionMatrix,now=performance.now(),day=this.material.uniforms.dayGain.value;
   // Reflection parallax contracts with altitude. Rotation about the eye only
   // reveals new pixels at the outer edge of the overscanned mirror.
   // At cruising altitude the same reflected scene covers several frames.
   // Reproject only the scene image. The wave normals and glints run every frame.
   const airborne=T.MathUtils.smoothstep(camera.position.y,8,58);
   // Bound the reprojection window in metres as well as milliseconds.
   const speed=this.material.uniforms.hullSpeed.value;
   const taxi=Math.min(2.25,.069*speed);
   const lift=1-this.material.uniforms.hullSize.value.w;
   const travel=Math.max(.20+taxi+lift*Math.min(4,speed*.069),.20+Math.min(16,Math.max(0,camera.position.y-3)*(.058+.11*airborne)));
   const lifetime=65+airborne*75+lift*Math.min(28,speed);
   // Allow one extra display interval on a static shadow refresh. Never
   // postpone a cut, a close camera turn or a large camera displacement.
   const grace=this.deferMirror?23:0;
   const mirrorMatrix=this.material.uniforms.textureMatrix.value as T.Matrix4;
   if(lastCamera===camera.id&&!this.mesh.forceUpdate&&now-capturedAt<lifetime+grace&&Math.abs(lastDay-day)<.04
    &&lastPosition.distanceToSquared(camera.position)<(travel+speed*grace*.001)**2&&Math.abs(lastRotation.dot(camera.quaternion))>.99988-.00037*airborne
    &&Math.abs(projection.elements[0]-lastScale.x)<.018&&Math.abs(projection.elements[5]-lastScale.y)<.024){
    // The adaptive water grid follows the camera. Reproject the previous image in
    // fixed world coordinates so quays and boats stay attached to their reflections.
    mirrorMatrix.multiplyMatrices(mirrorFromWorld,this.mesh.matrixWorld);
    return;
   }
   // Reflect the active aircraft when it can be seen at the waterline.
   const hidden=this.reflectionExclusions.filter(root=>root.visible);
   if(this.reflectedBoat?.visible&&this.material.uniforms.hullSize.value.w<=0)hidden.push(this.reflectedBoat);
   for(const root of hidden)root.visible=false;
   const proxies=new Map<T.Mesh,T.BufferGeometry>();
   if(this.reflectedBoat?.visible)useSecondarySkins(this.reflectedBoat,proxies);
   for(const object of this.reflectedBlocks){
    if(!object.visible||object.geometry===object.userData.secondaryGeometry)continue;
    if(!object.boundingSphere||object.boundingSphere.distanceToPoint(camera.position)<100)continue;
    proxies.set(object,object.geometry);
    object.geometry=object.userData.secondaryGeometry;
   }
   // Extend the reflected view beyond the screen to leave room for wave distortion.
   // The parent render already propagated world transforms. The reflected
   // camera alone changes. Temporarily omit details below a filtered texel.
   const autoMatrix=scene.matrixWorldAutoUpdate;
   scene.matrixWorldAutoUpdate=false;
   sourceProjection.copy(projection);
   projection.elements[0]*=.88;projection.elements[5]*=.88;
   try{
    // The reflection already has a mip bias. Preserve individual tree positions
    // but skip subpixel twigs, flowers and bark in this second scene pass.
    for(const grove of this.reflectedGroves){
     grove.swapped=grove.close.visible&&!grove.distant.visible;
     if(grove.swapped){grove.close.visible=false;grove.distant.visible=true;}
    }
    const texel=2/(this.mesh.getRenderTarget().height*projection.elements[5]);
    scene.traverseVisible(object=>{
     if(!(object instanceof T.Mesh)||object.children.length||object instanceof T.InstancedMesh||object instanceof T.SkinnedMesh||!object.frustumCulled)return;
     const sphere=object.geometry.boundingSphere;
     if(!sphere||sphere.radius<=0)return;
     center.copy(sphere.center).applyMatrix4(object.matrixWorld);
     const d2=center.distanceToSquared(camera.position);
     if(d2<45*45)return;
     const radius=sphere.radius*object.matrixWorld.getMaxScaleOnAxis();
     if(radius*radius<d2*texel*texel*.96){hidden.push(object);object.visible=false;}
    });
    capture.call(this.mesh,renderer,scene,camera,geometry,material,group);
    lastCamera=camera.id;capturedAt=now;lastDay=day;lastPosition.copy(camera.position);lastRotation.copy(camera.quaternion);
    lastScale.set(sourceProjection.elements[0],sourceProjection.elements[5]);
    mirrorFromWorld.multiplyMatrices(mirrorMatrix,worldToSea.copy(this.mesh.matrixWorld).invert());
   }
   finally{
    for(const grove of this.reflectedGroves){
     if(grove.swapped){grove.close.visible=true;grove.distant.visible=false;grove.swapped=false;}
    }
    scene.matrixWorldAutoUpdate=autoMatrix;
    projection.copy(sourceProjection);
    for(const root of hidden)root.visible=true;
    for(const [mesh,geometry] of proxies)mesh.geometry=geometry;
   }
  };
 }
 setHull(position:T.Vector3,heading:number,config:FlightTuning,visible:boolean,speed=0){
  this.material.uniforms.hullSpeed.value=speed;
  const twin=hasTwinFloats(config.id);
  const clearance=position.y-config.hullOffset;
  this.material.uniforms.hullPose.value.set(position.x,position.z,Math.cos(heading),-Math.sin(heading));
  this.material.uniforms.hullSize.value.set(twin?config.floatHalfSpan:0,twin?.69:1.04,twin?3.63:3.9,
   visible?1-T.MathUtils.smoothstep(clearance,.05,2.6):0);
 }
 setTownPier(x:number,z:number,dx:number,dz:number,length:number){
  this.material.uniforms.townPier.value.set(x,z,dx,dz);
  this.material.uniforms.townPierLength.value=length;
 }
 setHarborLights(lights:T.Vector4[],jettyLights:T.Vector4[]){
  this.material.uniforms.harborLights.value=lights;
  this.material.uniforms.jettyLights.value=jettyLights;
 }
 bindCloudShadows(uniforms:Record<string,T.IUniform>){Object.assign(this.material.uniforms,uniforms);}
 excludeFromReflection(object:T.Object3D){this.reflectionExclusions.push(object);}
 registerGrove(close:T.Group,distant:T.Group){this.reflectedGroves.push({close,distant,swapped:false});}
 registerSettlement(root:T.Object3D){root.traverse(o=>{if(o instanceof T.InstancedMesh&&o.userData.secondaryGeometry)this.reflectedBlocks.push(o);});}
 get pineDawnUniforms(){const {pineHorizon,pineDomain}=this.material.uniforms;return {pineHorizon,pineDomain};}
 get sprayLighting(){
  const u=this.material.uniforms;
  return {spraySun:u.sun,sprayGain:u.sunStrength,sprayTint:u.sunColor};
 }
 get foamNoise(){return this.noiseMap;}
 get wakeUniforms(){const {shoreMap,islands,dayGain}=this.material.uniforms;return {...this.waveUniforms,shoreMap,islands,dayGain};}
 get waveUniforms(){return{time:this.material.uniforms.time,storm:this.material.uniforms.storm,waveAtlas:this.spectrum.uniform};}
 surfaceAt(x:number,z:number,time=this.material.uniforms.time.value){
  let bed=-20;
  // The shader samples each shore atlas over this same extent.
  for(const {island,rx,rz} of shoreDomains){
   if(Math.abs(x-island.x)>=rx*1.2||Math.abs(z-island.z)>=rz*1.2)continue;
   bed=Math.max(bed,terrainHeight(island,x,z));
  }
  const fade=smooth(1,7,-bed);
  if(fade===0)return{height:0,dx:0,dz:0,velocity:0};
  const wind=this.material.uniforms.storm.value.x;
  const wave=sampleOceanWaves(x,z,time,wind);
  addWindSea(wave,this.spectrum.uniform.value.image.data,x,z,time,wind,wave.exposure);
  this.localWaves.apply(wave,x,z);
  return{height:wave.height*fade,dx:wave.dx*fade,dz:wave.dz*fade,velocity:wave.velocity*fade};
 }
 heightAt(x:number,z:number,time?:number){return this.surfaceAt(x,z,time).height;}
 update(time:number){
  const uniforms=this.material.uniforms;
  const delta=time-uniforms.time.value;
  // Integrate the current drift rate so changing wind never repositions existing ripples.
  if(delta<0)uniforms.windTravel.value=0;
  else uniforms.windTravel.value+=delta*(.12+uniforms.storm.value.x*.68);
  uniforms.time.value=time;
  // Rain stops quickly. The disturbed patch trails the moving shower and
  // gradually loses energy. Never drag an old patch to a newly spawned cell.
  for(let i=0;i<3;i++){
   const old:T.Vector4=uniforms.residualSea.value[i],cell:T.Vector4=uniforms.front.value[i];
   if(delta<0)old.w=0;
   if(delta<=0)continue;
   if(cell.w>.001&&(old.w<.002||Math.hypot(old.x-cell.x,old.y-cell.y)<old.z*1.4)){
    if(old.w<.002)old.set(cell.x,cell.y,cell.z,0);
    const follow=1-Math.exp(-delta/15);
    old.x+=(cell.x-old.x)*follow;old.y+=(cell.y-old.y)*follow;
    old.z+=(cell.z-old.z)*follow;
    old.w+=(cell.w-old.w)*(1-Math.exp(-delta/(cell.w>old.w?7:29)));
   }else old.w*=Math.exp(-delta/29);
  }
  this.breakerFoam.update(time,uniforms.storm.value.x);
 }
 setFront(primary?:import('../rendering/WeatherConfig.ts').RainCell,bands:readonly import('../rendering/WeatherConfig.ts').RainCell[]=[]){
  for(let i=0;i<3;i++){
   const c=i===0?primary:bands[i-1];
   this.material.uniforms.front.value[i].set(c?.x??0,c?.z??0,c?.radius??1,c?.strength??-1);
  }
 }
 setWeather(wind:number,rain:number,sun:number,near:number,far:number){this.material.uniforms.storm.value.set(wind,rain,near,far);this.material.uniforms.sunStrength.value=sun/3.1;}
 setScreenLight(enabled:boolean,width:number){this.mesh.getRenderTarget().setSize(width,Math.round(width*2/3));this.material.uniforms.waterScreen.value=enabled?1:0;}
 setQuality(low:boolean){this.reflections=!low;this.material.uniforms.reflectionEnabled.value=low?0:1;}
 setBeacon(position:T.Vector3,direction:T.Vector3,strength:number){this.material.uniforms.beacon.value.set(position.x,position.y,position.z,strength);this.material.uniforms.beaconDirection.value.copy(direction);}
 setLighting(sun:T.Vector3,color:T.Color,fog:T.Color,_focus:T.Vector3,day=1,moon?:readonly [number,number,number],solar?:readonly [number,number,number],moonlight=1){this.material.uniforms.dayGain.value=day;this.material.uniforms.moonlight.value=moonlight;const solarVector=this.material.uniforms.sun.value;if(solar)solarVector.fromArray(solar).normalize();else solarVector.copy(sun);
  const slope=solarVector.y/Math.max(.001,Math.hypot(solarVector.x,solarVector.z));
  this.coastLightUniforms.coastSun.value.set(solarVector.x<0?1:0,slope,
   T.MathUtils.smoothstep(slope,0,.025)*(1-T.MathUtils.smoothstep(slope,.38,.55))*(1-this.material.uniforms.storm.value.y));
  if(moon)this.material.uniforms.moon.value.fromArray(moon).normalize();this.material.uniforms.sunColor.value.copy(color);this.material.uniforms.fogColor.value.copy(fog);}
 dispose(){this.localWaves.texture.dispose();this.wash.dispose();this.spectrum.dispose();this.breakerFoam.texture.dispose();this.coastLightUniforms.coastLightMap.value.dispose();this.noiseMap.dispose();this.shoreMap.dispose();this.pineHorizon.dispose();this.mesh.getRenderTarget().dispose();}
}
