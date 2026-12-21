import {useSecondarySkins} from './AirframeLOD.ts';
import {quayFrame,timberFrame,localBounceGLSL} from './LocalIrradiance.ts';
import {coastLightGLSL} from './CoastLight.ts';
import {cloudAttenuationGLSL} from './MarineLight.ts';
import * as T from 'three';
import {rasterCloudShadows} from './CloudShadowMap.ts';
import type {createCloudLayout} from './CloudLayout.ts';
/** Portable RGBA8 depth avoids sampling native depth/half-float shadow textures on this GPU.
 * Camera-independent light grids are snapped to texels; fixed taps never introduce screen noise. */
export class PackedSunShadows{
 private targets=[0,1,2].map(()=>new T.WebGLRenderTarget(2048,2048,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,type:T.UnsignedByteType,depthBuffer:true,stencilBuffer:false}));
 private cameras=[new T.OrthographicCamera(-70,70,70,-70,.5,500),new T.OrthographicCamera(-1400,1400,1400,-1400,.5,5000),new T.OrthographicCamera(-14,14,14,-14,.5,200)];
 private depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
 readonly uniforms={incidentFlux:{value:new T.Vector2()},quayFrame:{value:quayFrame},timberFrame:{value:timberFrame},berthLamps:{value:[new T.Vector4(),new T.Vector4()]},packedShadowSize:{value:2048},packedSunNear:{value:this.targets[0].texture},packedSunFar:{value:this.targets[1].texture},packedNearMatrix:{value:new T.Matrix4()},packedFarMatrix:{value:new T.Matrix4()},packedFocus:{value:new T.Vector3()},packedEnabled:{value:1},airSun:{value:new T.Vector3()},airColor:{value:new T.Color()},horizonFill:{value:new T.Color(0)},airWarmth:{value:0}};
 private coastLight?:Record<string,T.IUniform>;
 bindCoastLight(uniforms:Record<string,T.IUniform>){this.coastLight=uniforms;}
 private aircraft?:T.Object3D;private aircraftFocus=new T.Vector3();private aircraftDirty=true;private aircraftMatrix=new T.Matrix4();
 setAircraft(root:T.Object3D){this.aircraft=root;this.aircraftDirty=true;}
 get seaCloudUniforms(){const u=this.uniforms as unknown as Record<string,T.IUniform>;return {packedAircraft:u.packedAircraft,packedAircraftEnabled:u.packedAircraftEnabled,packedAircraftMatrix:u.packedAircraftMatrix,packedSunNear:u.packedSunNear,packedNearMatrix:u.packedNearMatrix,packedShadowSize:u.packedShadowSize,packedEnabled:u.packedEnabled,cloudShadowMap:u.cloudShadowMap,cloudDrift:u.cloudDrift,cloudCover:u.cloudCover};}
 private cells:ReturnType<typeof createCloudLayout>=[];private cloudsDirty=true;private cloudTexture:T.DataTexture;private cloudTime=0;private coverage=.38;private wind=.25;
 private nearFocus=new T.Vector3(Infinity,0,0);
 terrainUpdated=false;
 private nearAge=0;
 private farFocus=new T.Vector3(Infinity,0,0);private prepared=new WeakSet<T.Material>();enabled=true;
 constructor(){
  this.cloudTexture=new T.DataTexture(new Uint8Array(64*64*4),64,64);this.cloudTexture.minFilter=this.cloudTexture.magFilter=T.LinearFilter;this.rebuildCloudShadows(new T.Vector3(-.52,.64,.56).normalize());
  Object.assign(this.uniforms,{cloudShadowMap:{value:this.cloudTexture},cloudCover:{value:.38},cloudDrift:{value:new T.Vector2()},cloudEnabled:{value:1},cloudSun:{value:new T.Vector2(-.52/.64,.56/.64)},packedAircraft:{value:this.targets[2].texture},packedAircraftMatrix:{value:new T.Matrix4()},packedAircraftEnabled:{value:0},packedAircraftFocus:{value:this.aircraftFocus}});
 }
 private cloudAccumulation=new Float32Array(64*64);
 private shadowDirection=new T.Vector3();private cloudDirection=new T.Vector3();
 private rebuildCloudShadows(sun:T.Vector3){rasterCloudShadows(this.cells,sun,this.cloudTexture.image.data as Uint8Array,this.cloudAccumulation);this.cloudTexture.needsUpdate=true;this.cloudDirection.copy(sun);}

 setCloudLayout(cells:ReturnType<typeof createCloudLayout>){if(cells!==this.cells){this.cells=cells;this.cloudsDirty=true;}}
 setAtmosphere(direction:T.Vector3,color:T.Color,warmth:number,horizon:T.Color,sun:number,sky:number){
  this.uniforms.incidentFlux.value.set(sun,sky);
  this.uniforms.horizonFill.value.copy(horizon);
  this.uniforms.airSun.value.copy(direction);this.uniforms.airColor.value.copy(color);this.uniforms.airWarmth.value=T.MathUtils.clamp(warmth,0,1);
 }
 setWeather(coverage:number,wind:number){this.coverage=coverage;this.wind=wind;}
 prepare(root:T.Object3D){this.aircraftDirty=true;this.nearFocus.set(Infinity,0,0);this.farFocus.set(Infinity,0,0);root.traverse(o=>{if(!(o instanceof T.Mesh))return;for(const m of Array.isArray(o.material)?o.material:[o.material]){
  if(!(m instanceof T.MeshStandardMaterial)||this.prepared.has(m))continue;this.prepared.add(m);const before=m.onBeforeCompile;
  const cacheKey=m.customProgramCacheKey.bind(m);
  const usesCoast=!!this.coastLight;
  const vesselSurface=m.userData.vesselSurface===true;
  const airframe=m.userData.aircraftSurface===true;
  if(vesselSurface||airframe||usesCoast){
   const baseKey=cacheKey();
   m.customProgramCacheKey=()=>baseKey+(airframe?'|airframe-shadow-v2':vesselSurface?'|vessel-shadow-offset':'')+(usesCoast?'|coast-skyline':'');
  }
  m.onBeforeCompile=(shader,renderer)=>{before.call(m,shader,renderer);Object.assign(shader.uniforms,this.uniforms,this.coastLight);
   shader.vertexShader='varying vec3 vPackedWorld;varying vec3 vPackedNormal;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nvPackedNormal=inverseTransformDirection(normalize(transformedNormal),viewMatrix);');
   shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
vec4 packedWorld=vec4(transformed,1.);
#ifdef USE_INSTANCING
packedWorld=instanceMatrix*packedWorld;
#endif
vPackedWorld=(modelMatrix*packedWorld).xyz;`);
   shader.fragmentShader=`${usesCoast?coastLightGLSL:''}
${cloudAttenuationGLSL}
varying vec3 vPackedWorld;varying vec3 vPackedNormal;uniform float packedShadowSize;
uniform sampler2D packedSunNear;uniform sampler2D packedSunFar;uniform mat4 packedNearMatrix;uniform mat4 packedFarMatrix;uniform vec3 packedFocus;uniform float packedEnabled;uniform sampler2D packedAircraft;uniform mat4 packedAircraftMatrix;uniform float packedAircraftEnabled;uniform vec3 packedAircraftFocus;uniform sampler2D cloudShadowMap;uniform float cloudCover;uniform vec2 cloudDrift;uniform float cloudEnabled;uniform vec2 cloudSun;uniform vec4 berthLamps[2];uniform vec3 airSun;uniform vec3 airColor;uniform float airWarmth;uniform vec3 horizonFill;uniform vec2 incidentFlux;uniform vec4 quayFrame;uniform vec4 timberFrame;
float shadowDepth(vec4 v){return dot(v,vec4(.99609375,.0038909912109375,.00001519918441772461,.000000059604644775390625));}
float packedShadowUV(sampler2D map,vec3 p,float bias){if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;// A fixed world-space bias avoids discontinuous receiver derivatives at triangulated facade edges.
// Interpolate comparison results, never packed RGBA depth. This removes texel-sized steps.
vec2 pixel=p.xy*packedShadowSize-.5,origin=floor(pixel),f=fract(pixel);float sum=0.;
for(int y=0;y<2;y++)for(int x=0;x<2;x++){
 vec2 offset=vec2(float(x),float(y)),uv=(origin+offset+.5)/packedShadowSize;vec4 v=texture2D(map,uv);
 float d=shadowDepth(v);
 float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);sum+=step(p.z-bias,d)*w;
}return sum;}
float softPackedShadow(sampler2D map,mat4 matrix,vec3 world,float bias,float depthToWidth){
 vec3 p=(matrix*vec4(world,1.)).xyz;
 vec2 pixelSpan=fwidth(p.xy)*packedShadowSize;
 if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
 // Bilinear blocker separation in texels. Keep the distant cascade inexpensive.
 float radius=1.35;
 if(depthToWidth>0.){
  vec2 pix=p.xy*packedShadowSize-.5,base=floor(pix),f=fract(pix);
  radius=.84;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
   float depth=shadowDepth(texture2D(map,(base+vec2(float(i),float(j))+.5)/packedShadowSize));
   float separation=max(0.,p.z-bias-depth)*depthToWidth*packedShadowSize;
   radius+=min(1.48,separation*.014)*(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y);
  }
 }
 vec2 footprint=clamp(pixelSpan,vec2(radius),vec2(3.5));
 float sum=0.;for(int y=0;y<2;y++)for(int x=0;x<2;x++){
 vec2 offset=(vec2(float(x),float(y))-.5)*footprint/packedShadowSize;
 sum+=packedShadowUV(map,p+vec3(offset,0.),bias);
 }return sum*.25;}

`+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
vec3 airRay=normalize(vPackedWorld-cameraPosition);
float airForward=pow(max(0.,dot(airRay,airSun)),12.);
float airDistance=length(vPackedWorld-cameraPosition);
float airScatter=(1.-exp(-airDistance/6500.))*airForward*airWarmth*.20;
gl_FragColor.rgb=mix(gl_FragColor.rgb,airColor*.72,airScatter);
#include <tonemapping_fragment>`);
   shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
float packedRange=length(vPackedWorld-packedFocus);vec3 packedN=vPackedNormal*inversesqrt(max(dot(vPackedNormal,vPackedNormal),1e-8));
float packedVisibility=1.;
if(packedEnabled>.5){
 if(packedRange<45.)packedVisibility=softPackedShadow(packedSunNear,packedNearMatrix,vPackedWorld+packedN*${vesselSurface?'.16':'.07'},.0004,499.5/140.);
 else {
  packedVisibility=softPackedShadow(packedSunFar,packedFarMatrix,vPackedWorld+packedN*${vesselSurface?'.62':'.45'},.001,0.);
  if(packedRange<64.)packedVisibility=mix(softPackedShadow(packedSunNear,packedNearMatrix,vPackedWorld+packedN*${vesselSurface?'.16':'.07'},.0004,499.5/140.),packedVisibility,smoothstep(45.,64.,packedRange));
 }
// The aircraft casts in a separate 28m grid (~14mm/texel), not the 140m island grid.
if(packedAircraftEnabled>.5&&distance(vPackedWorld,packedAircraftFocus)<36.){
 ${airframe?`// A grazing foil covers several depths within one PCF footprint.
 // Scale the receiver offset in metres with the dedicated shadow grid.
 float texelMetres=28./packedShadowSize;
 vec3 depthAxis=normalize(vec3(packedAircraftMatrix[0].z,packedAircraftMatrix[1].z,packedAircraftMatrix[2].z));
 float facing=abs(dot(packedN,depthAxis));
 float slope=min(2.4,sqrt(max(0.,1.-facing*facing))/max(.22,facing));
 float receiverBias=(.005+texelMetres*slope)/199.5;
 float aircraftShade=softPackedShadow(packedAircraft,packedAircraftMatrix,vPackedWorld+packedN*.009,receiverBias,199.5/28.);`:
 'float aircraftShade=softPackedShadow(packedAircraft,packedAircraftMatrix,vPackedWorld+packedN*.012,.00008,199.5/28.);'}
 packedVisibility=min(packedVisibility,aircraftShade);
}
}
vec3 cloudLayers=texture2D(cloudShadowMap,(vPackedWorld.xz-vPackedWorld.y*cloudSun-cloudDrift)/22000.+.5).rgb;
float cloudShade=cloudExtinction(cloudLayers,cloudCover);
if(isnan(packedVisibility)||isinf(packedVisibility))packedVisibility=1.;
packedVisibility=mix(1.,packedVisibility,packedEnabled*.94);
${usesCoast?`if(coastSun.z>.002)packedVisibility=min(packedVisibility,1.-.89*headlandShadow(coastAirAt(vPackedWorld.xz),vPackedWorld.y));`:''}
// Broad horizon illumination falls off below overhangs. Indirect light is
// subsequently attenuated by the material's baked AO, including under trees.
float horizonFacing=.5+.5*dot(packedN.xz,airSun.xz);
float horizonView=1.-packedN.y*packedN.y;
float skyAccess=(.34+.66*horizonFacing)*horizonView*(1.-.41*cloudShade);
reflectedLight.indirectDiffuse+=material.diffuseColor*horizonFill*skyAccess;
${airframe||vesselSurface?localBounceGLSL:''}
packedVisibility*=1.-cloudShade*(.61+.13*airWarmth)*cloudEnabled;reflectedLight.directDiffuse*=packedVisibility;reflectedLight.directSpecular*=packedVisibility;
${airframe?`// Jetty lamps use the same world positions and dimmer as their water glints.
if(berthLamps[0].w>.001){
 vec3 paintNormal=inverseTransformDirection(normal,viewMatrix);
 vec3 toEye=normalize(cameraPosition-vPackedWorld);
 for(int l=0;l<2;l++){
  vec4 lamp=berthLamps[l];
  vec3 delta=lamp.xzy-vPackedWorld;
  float d2=dot(delta,delta);
  if(d2>1600.)continue;
  vec3 incident=delta*inversesqrt(max(.01,d2));
  float power=lamp.w*(1.-smoothstep(400.,1600.,d2))*31./(45.+d2);
  vec3 light=vec3(1.,.54+.085*float(l),.245)*power;
  float ndl=max(0.,dot(paintNormal,incident));
  vec3 h=incident+toEye;
  float gloss=max(0.,dot(paintNormal,h)*inversesqrt(max(.00001,dot(h,h))));
  reflectedLight.indirectDiffuse+=diffuseColor.rgb*light*(.17+.83*ndl);
  reflectedLight.indirectSpecular+=light*pow(gloss,65.-42.*material.roughness)*ndl*.21;
 }
}
// A soft rim at grazing incidence from the low sun. Use the very same
// shadow factors as the direct reflection so an occluded wing stays shaded.
float eyeRim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
float backScatter=pow(max(0.,dot(normalize(vPackedWorld-cameraPosition),airSun)),3.);
reflectedLight.indirectSpecular+=airColor*airWarmth*backScatter*eyeRim*eyeRim*(.025+.20*packedVisibility);
#ifdef USE_CLEARCOAT
 clearcoatSpecularDirect*=packedVisibility;
#endif
#ifdef USE_SHEEN
 sheenSpecularDirect*=packedVisibility;
#endif`:''}`);
  };m.needsUpdate=true;
 }});}
 setResolution(size:number){
  if(size===this.uniforms.packedShadowSize.value)return;
  this.uniforms.packedShadowSize.value=size;
  for(const target of this.targets)target.setSize(size,size);
  this.nearFocus.set(Infinity,0,0);
  this.farFocus.set(Infinity,0,0);
  this.aircraftDirty=true;
 }
 update(renderer:T.WebGLRenderer,scene:T.Scene,focus:T.Vector3,direction:T.Vector3,dt:number,dynamic=true){
  this.terrainUpdated=false;
  const change=this.shadowDirection.distanceToSquared(direction);
  const lightStep=change>.000025&&change<=.0025&&dynamic;
  if(change>.000025){
   this.aircraftDirty=true;
   // Stagger the two static maps by a frame during a continuous time change.
   // A discontinuous jump (time preset, reset) still refreshes both immediately.
   if(!lightStep)this.nearFocus.set(Infinity,0,0);
   else this.nearAge=.14;
   this.farFocus.set(Infinity,0,0);
   this.shadowDirection.copy(direction);
  }
  if(this.cloudsDirty||this.cloudDirection.distanceToSquared(direction)>.0064){this.rebuildCloudShadows(direction);this.cloudsDirty=false;}
  const sunUniforms=this.uniforms as unknown as Record<string,T.IUniform>;sunUniforms.cloudSun.value.set(direction.x/Math.max(.08,direction.y),direction.z/Math.max(.08,direction.y));
  this.cloudTime+=dt*(.3+this.wind);const u=this.uniforms as unknown as Record<string,T.IUniform>;u.cloudCover.value=this.coverage;u.cloudDrift.value.set(Math.sin(this.cloudTime*.0003)*300,Math.sin(this.cloudTime*.0002)*180);
  this.uniforms.packedEnabled.value=this.enabled?1:0;if(!this.enabled)return;
  const aircraftVisible=!!this.aircraft?.visible,airUniforms=this.uniforms as unknown as Record<string,T.IUniform>;
  airUniforms.packedAircraftEnabled.value=aircraftVisible?1:0;
  this.aircraft?.updateWorldMatrix(true,false);
  const drawAircraft=aircraftVisible&&(dynamic||this.aircraftDirty||!this.aircraftMatrix.equals(this.aircraft!.matrixWorld));
  this.nearAge+=dt;
  const nearDelta=this.nearFocus.distanceToSquared(focus),farDelta=this.farFocus.distanceToSquared(focus);
  // The aircraft has its own live grid. City geometry and slow-moving vessels
  // can reuse the current world-space map between small camera translations.
  const drawNear=nearDelta>36||(dynamic?this.nearAge>=.14:nearDelta>=1e-6);
  const drawFar=farDelta>=784&&(!drawNear||!Number.isFinite(nearDelta)||(!lightStep&&farDelta>=10000));
  this.terrainUpdated=drawNear||drawFar;
  this.uniforms.packedFocus.value.copy(drawNear?focus:this.nearFocus);
  if(!drawAircraft&&!drawNear&&!drawFar)return;
  const hidden:T.Object3D[]=[];
  const casters=drawNear||drawFar?scene:this.aircraft!;
  casters.traverseVisible(o=>{if((o instanceof T.Mesh||o instanceof T.Points||o instanceof T.Line)&&!o.castShadow){o.visible=false;hidden.push(o);}});
  if(aircraftVisible){this.aircraft!.getWorldPosition(this.aircraftFocus);this.aircraft!.visible=false;}
  const previous=renderer.getRenderTarget(),override=scene.overrideMaterial,background=scene.background,clear=new T.Color();renderer.getClearColor(clear);const alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
  scene.overrideMaterial=this.depth;scene.background=null;renderer.autoClear=true;renderer.setClearColor(0xffffff,1);
  const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
  // renderer.render would otherwise walk the entire archipelago for each
  // depth pass, including the aircraft-only camera.
  const autoMatrix=scene.matrixWorldAutoUpdate;
  if(autoMatrix){
   if(drawNear||drawFar)scene.updateMatrixWorld();
   else this.aircraft?.updateWorldMatrix(true,true);
   scene.matrixWorldAutoUpdate=false;
  }
  const siblings:T.Object3D[]=[];
  try{for(let i=0;i<3;i++){
   if(i===2&&!drawAircraft||i===0&&!drawNear||i===1&&!drawFar)continue;
   if(i===0){this.nearFocus.copy(focus);this.nearAge=0;}if(i===1)this.farFocus.copy(focus);
   if(i===2){for(const child of scene.children)if(child!==this.aircraft&&child.visible){child.visible=false;siblings.push(child);}this.aircraft!.visible=true;}
   const camera=this.cameras[i],distance=i===0?250:i===1?2500:100,center=i===2?this.aircraftFocus:focus;
   camera.position.copy(center).addScaledVector(direction,distance);camera.lookAt(center);camera.updateMatrixWorld();
   // Quantize light-space translation so small camera motion cannot crawl through shadow texels.
   const texel=(camera.right-camera.left)/this.uniforms.packedShadowSize.value;
   const worldOrigin=new T.Vector3().applyMatrix4(camera.matrixWorldInverse),shift=new T.Vector3((worldOrigin.x-Math.round(worldOrigin.x/texel)*texel),(worldOrigin.y-Math.round(worldOrigin.y/texel)*texel),0);shift.applyQuaternion(camera.quaternion);camera.position.add(shift);camera.updateMatrixWorld();
   (i===0?this.uniforms.packedNearMatrix:i===1?this.uniforms.packedFarMatrix:airUniforms.packedAircraftMatrix).value.copy(bias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
   const proxies=new Map<T.Mesh,T.BufferGeometry>();
   if(i===2&&this.aircraft)useSecondarySkins(this.aircraft,proxies);
   if(i===1)scene.traverseVisible(o=>{
    if(o instanceof T.Mesh&&o.userData.secondaryGeometry&&o.geometry!==o.userData.secondaryGeometry){
     proxies.set(o,o.geometry);o.geometry=o.userData.secondaryGeometry;
    }
   });
   try{renderer.setRenderTarget(this.targets[i]);renderer.render(scene,camera);}
   finally{for(const [mesh,geometry] of proxies)mesh.geometry=geometry;}
   if(i===2){this.aircraftDirty=false;this.aircraftMatrix.copy(this.aircraft!.matrixWorld);}
  }}finally{scene.matrixWorldAutoUpdate=autoMatrix;if(aircraftVisible)this.aircraft!.visible=true;for(const child of siblings)child.visible=true;scene.overrideMaterial=override;scene.background=background;for(const o of hidden)o.visible=true;renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);renderer.autoClear=auto;}
 }
 dispose(){this.targets.forEach(t=>t.dispose());this.depth.dispose();this.cloudTexture.dispose();}
}
