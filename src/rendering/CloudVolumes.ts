import {pineDawnGLSL} from '../world/PineDawn.ts';
import {islands,smooth} from '../world/WorldConfig.ts';
import * as T from 'three';
import {cloudResolution as atlasSize,createCloudLayout,cloudImmersionAt,IslandCloudWatch} from './CloudLayout.ts';
import {cloudShapes,createCloudField} from './CloudShapes.ts';
import {cloudPalette} from './CloudLighting.ts';
import type {DaylightValues} from './TimeOfDay.ts';
import {weatherIds,type WeatherId} from './WeatherConfig.ts';
const atlasKinds=cloudShapes.length*2;
const layoutCapacity=82;
const pine=islands.find(d=>d.id==='pine')!;
const pineMist=Object.freeze({
 x:pine.x-pine.rz*.17,z:pine.z+pine.rx*.62,y:2,width:132,height:7,depth:38,shape:'streak',
 variant:0,rotation:-1.39,seed:622,island:false,layer:'pine-mist',anchored:true,density:.30,
} as const);
type CloudLayout=ReturnType<typeof createCloudLayout>;
function cloudyLife(time:number,seed:number){
 const phase=(time/(175+seed%110)+(seed%100)/100)%1;
 return T.MathUtils.smoothstep(phase,.015,.23)*(1-T.MathUtils.smoothstep(phase,.74,.99));
}
let atlasData:Uint8Array|undefined;
/** Bake the eroded density fields once; one filtered 3D lookup replaces per-step shape/noise stacks. */
function densityAtlas(){
 if(atlasData)return atlasData;
 const data=new Uint8Array(atlasSize**3*atlasKinds);
 for(let kind=0;kind<atlasKinds;kind++){
  const field=createCloudField(cloudShapes[Math.floor(kind/2)],57+(kind%2)*83);
  for(let z=0;z<atlasSize;z++)for(let y=0;y<atlasSize;y++)for(let x=0;x<atlasSize;x++){
   const px=(x/(atlasSize-1)*2-1)*1.8,py=(y/(atlasSize-1)*2-1)*1.5+.4,pz=(z/(atlasSize-1)*2-1)*1.3;
   const d=T.MathUtils.smoothstep(.065-field(px,py,pz),0,.19);
   data[((kind*atlasSize+z)*atlasSize+y)*atlasSize+x]=Math.round(d*255);
  }
 }
 atlasData=data;return data;
}
/** Depth-clipped, front-to-back ray integration inside independently positioned 3D clouds. */
export class CloudVolumes{
 readonly mesh:T.InstancedMesh;layout:ReturnType<typeof createCloudLayout>=[];
 readonly ready:Promise<void>;
 private controller=new AbortController();
 private async loadDensity(){
  const signal=this.controller.signal;
  try{
   const res=await fetch(import.meta.env.BASE_URL+'textures/marine-clouds-v1.r8',{signal});
   if(!res.ok)throw Error(String(res.status));
   const volume=new Uint8Array(await res.arrayBuffer());
   if(volume.length!==atlasSize**3*atlasKinds)throw Error('Unexpected density field length');
   if(signal.aborted)return;
   this.texture.image.data=volume;
  }catch(error){
   if(signal.aborted)return;
   console.warn('Using analytic cloud density',error);
   this.texture.image.data=densityAtlas();
  }
  this.texture.needsUpdate=true;
 }
 private texture:T.Data3DTexture;private elapsed=0;private cloudTime=0;private weather?:WeatherId;private seed:number;
 private weatherFields=new Map<WeatherId,{clouds:CloudLayout;mist:CloudLayout;weight:number}>();
 private islandWatch:IslandCloudWatch;private islandBanks:CloudLayout=[];
 private shadowCountdown=0;shadowLayout:CloudLayout=[];
 private drift=new T.Vector3();private dummy=new T.Object3D();private frustum=new T.Frustum();private viewMatrix=new T.Matrix4();private bound=new T.Sphere();
 constructor(scene:T.Scene,seed=Math.floor(Math.random()*1000000)){
  this.seed=seed;this.islandWatch=new IslandCloudWatch(seed);const browser=typeof window!=='undefined';this.texture=new T.Data3DTexture(browser?new Uint8Array(atlasSize**3*atlasKinds):densityAtlas(),atlasSize,atlasSize,atlasSize*atlasKinds);this.texture.format=T.RedFormat;this.texture.minFilter=this.texture.magFilter=T.LinearFilter;this.texture.unpackAlignment=1;this.texture.needsUpdate=true;
  this.ready=browser?this.loadDensity():Promise.resolve();
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,side:T.BackSide,toneMapped:false,uniforms:{lightning:{value:new T.Vector4()},pineHorizon:{value:null},pineDomain:{value:new T.Vector4(0,0,1,1)},densityMap:{value:this.texture},viewSteps:{value:24},cloudResolution:{value:new T.Vector2(1,1)},sceneDepth:{value:null},cameraFar:{value:26000},useSceneDepth:{value:0},sunDirection:{value:new T.Vector3(-.52,.64,.56).normalize()},lightTint:{value:new T.Color(1,.91,.76)},dayGain:{value:1},sunStrength:{value:1},ambientHigh:{value:new T.Color(.84,.87,.89)},ambientLow:{value:new T.Color(.30,.37,.49)},aerialTint:{value:new T.Color(.39,.54,.69)},rain:{value:0},visibility:{value:16000},probeNeutralness:{value:0}},
  vertexShader:`varying vec3 vEye;varying vec3 vLocal;varying vec3 vSize;varying vec2 vTurn;varying float vKind;varying float vDensity;varying float vExtinction;
attribute float cloudKind;attribute vec2 cloudDensity;attribute vec2 cloudTurn;
void main(){vec3 center=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vSize=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vTurn=cloudTurn;vec3 eye=cameraPosition-center;vEye=vec3(eye.x*vTurn.x+eye.z*vTurn.y,eye.y,-eye.x*vTurn.y+eye.z*vTurn.x)/vSize;vLocal=position;vKind=cloudKind;vDensity=cloudDensity.x;vExtinction=cloudDensity.y;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`precision highp sampler3D;
uniform vec4 lightning;uniform sampler3D densityMap;uniform sampler2D sceneDepth;uniform float viewSteps;uniform vec2 cloudResolution;uniform float cameraFar;uniform float useSceneDepth;uniform vec3 sunDirection;uniform vec3 lightTint;uniform vec3 ambientHigh;uniform vec3 ambientLow;uniform vec3 aerialTint;uniform float dayGain;uniform float sunStrength;uniform float rain;uniform float visibility;uniform float probeNeutralness;
varying vec3 vEye;varying vec3 vLocal;varying vec3 vSize;varying vec2 vTurn;varying float vKind;varying float vDensity;varying float vExtinction;
${pineDawnGLSL}
vec3 toWorld(vec3 p){return vec3(p.x*vTurn.x-p.z*vTurn.y,p.y,p.x*vTurn.y+p.z*vTurn.x);}
float density(vec3 p){
 if(any(greaterThan(abs(p),vec3(1.))))return 0.;
 vec3 uv=(p*.5+.5)*${(atlasSize-1)/atlasSize}+.5/${atlasSize}.;
 uv.z=((vKind<0.?-1.-vKind:vKind)+uv.z)/${atlasKinds}.;
 // Wispy lower skirt becomes denser upwards, leaving sea and low coasts readable.
 float raw=textureLod(densityMap,uv,0.).r;
 if(vExtinction<.9){
  float skirt=1.-smoothstep(.22,1.,dot(p,p));
  return (.74*raw+.26*skirt)*vDensity*smoothstep(-.95,-.2,p.y);
 }
 float evolving=smoothstep((1.-clamp(vDensity,0.,1.))*.42,1.,raw);
 return mix(raw,evolving,.65)*vDensity*mix(.46,1.,smoothstep(-.52,.52,p.y));
}
void main(){
 vec3 rd=normalize(vLocal-vEye),safeRay=mix(vec3(-1.),vec3(1.),step(vec3(0.),rd))*max(abs(rd),vec3(.00001));
 vec3 a=(-1.-vEye)/safeRay,b=(1.-vEye)/safeRay,lo=min(a,b),hi=max(a,b);
 float entry=max(0.,max(lo.x,max(lo.y,lo.z))),exit=min(hi.x,min(hi.y,hi.z));if(exit<=entry)discard;
 float distanceToCloud=length(toWorld(rd*vSize))*entry;
 if(distanceToCloud>visibility*1.25)discard;
 float sceneDistance=useSceneDepth>.5?exp2(texture2D(sceneDepth,gl_FragCoord.xy/cloudResolution).r*log2(cameraFar+1.))-1.:1.e8;
 // Clip the complete integration interval before sampling: geometry no longer removes whole depth slices.
 float viewDepthPerUnit=-(viewMatrix*vec4(toWorld(rd*vSize),0.)).z;
 if(useSceneDepth>.5&&viewDepthPerUnit>.00001)exit=min(exit,sceneDistance/viewDepthPerUnit);
 if(exit<=entry)discard;
 if(vExtinction>3.5){
  // Integrate wind-sheared filaments down to sea level, fading into the cloud base.
  float stride=(exit-entry)/16.,column=0.;
  for(int j=0;j<16;j++){
   vec3 q=vEye+rd*(entry+(float(j)+.5)*stride);
   vec2 uv=q.xz+vec2(.052,.018)*(q.y+.52);
   vec2 broken=uv+vec2(.11*sin(5.*uv.y+2.*uv.x),.09*sin(6.*uv.x-3.*uv.y));
   float edge=1.-smoothstep(.39,1.,length(broken));
   float grain=textureLod(densityMap,vec3(uv*.42+.5,(6.5+.18*q.y)/${atlasKinds}.),0.).r;
   float streak=textureLod(densityMap,vec3(fract(uv*vec2(3.7,2.3)+grain*.13), (2.5+.12*q.y)/${atlasKinds}.),0.).r;
   column+=edge*(.32+1.36*grain+.48*streak)*(1.-smoothstep(.49,.97,q.y));
  }
  float opacity=1.-exp(-column*stride*length(rd*vSize)*vDensity*.0011);
  vec3 tint=mix(vec3(.076,.114,.167),aerialTint,.22)*(.04+.96*dayGain);
  gl_FragColor=vec4(tint,opacity*(1.-smoothstep(.65,1.25,distanceToCloud/visibility)));return;
 }
 float inside=1.-smoothstep(0.,.08,entry);
 float samples=vExtinction<.9?max(36.,viewSteps):viewSteps;
 float steps=ceil(mix(mix(samples,20.,smoothstep(6000.,15000.,distanceToCloud)),48.,inside)),stepSize=(exit-entry)/steps;
 vec3 sunLocal=normalize(vec3(sunDirection.x*vTurn.x+sunDirection.z*vTurn.y,sunDirection.y,-sunDirection.x*vTurn.y+sunDirection.z*vTurn.x)/vSize);
 vec3 worldRay=normalize(toWorld(rd*vSize));float mu=dot(worldRay,sunDirection),forward=.12/(pow(max(.08,1.36-1.2*mu),1.5));
 float sunsetEdge=(1.-smoothstep(.08,.45,sunDirection.y))*smoothstep(.65,.99,mu)*(1.-rain);
 float trans=1.,worldStep=length(rd*vSize)*stepSize,previousDensity=density(vEye+rd*entry);vec3 sum=vec3(0.);
 for(int i=0;i<64;i++){
  if(float(i)>=steps||trans<.02)break;
  vec3 p=vEye+rd*(entry+(float(i)+.5)*stepSize);
  float nextDensity=density(vEye+rd*(entry+(float(i)+1.)*stepSize));
  float d=(previousDensity+nextDensity)*.5;previousDensity=nextDensity;if(d<.004)continue;
  // Near and far samples approximate the optical thickness toward the sun.
  float shade=density(p+sunLocal*.105)*.43+density(p+sunLocal*.40)*.88;
  // At low angles an oblique path crosses more of the cloud mass.
  shade*=1.12+.37*(1.-max(0.,sunDirection.y));
  float sunlight=exp(-shade*2.05),altitude=smoothstep(-.61,.67,p.y);
  if(vKind<0.){
   vec3 sampleWorld=cameraPosition+toWorld((p-vEye)*vSize);
   sunlight*=1.-.9*pineDawnShade(pineDawnUV(sampleWorld.xz),sunDirection,max(0.,sampleWorld.y));
  }
  vec3 ambient=mix(ambientLow,ambientHigh,altitude)*mix(.81,.30,rain)*(.72+.28*exp(-shade));
  float powder=1.-exp(-d*3.5);
  // The outline glows where the ray looks toward the sun and the edge is thin.
  float rim=pow(max(mu,0.),7.)*sunlight*(1.-d*.72);
  float thinEdge=smoothstep(.008,.055,d)*(1.-smoothstep(.10,.54,d));
  vec3 light=ambient*(.06+.94*dayGain)+lightTint*dayGain*sunStrength*(sunlight*(.39+.61*powder)*1.05+forward*sunlight*(.55+.28*sunsetEdge)+rim*(.42+.78*sunsetEdge*(1.-smoothstep(.12,.65,d))));
  light+=mix(lightTint,vec3(1.,.93,.84),.33)*dayGain*sunStrength*rim*thinEdge*(.34+.84*sunsetEdge)*(1.-rain);
  light+=lightTint*ambient*dayGain*sunStrength*(1.-sunlight)*powder*.19;
  light=mix(light,vec3(dot(light,vec3(.2126,.7152,.0722))),probeNeutralness*.94);
  // Condensed cores attenuate distant scenery more than the thin skirts.
  float extinction=mix(1.,vExtinction,smoothstep(.045,.38,d));
  float opacity=1.-exp(-d*worldStep*mix(.0052,.008,rain)*extinction);sum+=trans*opacity*light;trans*=1.-opacity;
 }
 float alpha=1.-trans;if(alpha<.001)discard;
 vec3 radiance=sum/max(.001,alpha);float aerial=1.-exp(-distanceToCloud/23000.);
 radiance=mix(radiance,aerialTint*(.06+.94*dayGain),aerial*.32);
 alpha*=1.-smoothstep(visibility*.65,visibility*1.25,distanceToCloud);
 // Reduce local contrast as the rain column between camera and cloud
 // approaches the weather visibility limit. Use the same daylight scale at night.
 float rainPath=smoothstep(.04,.99,distanceToCloud/max(1.,visibility));
 radiance=mix(radiance,vec3(.162,.186,.224)*(.06+.94*dayGain),rain*rainPath*.78);
 // Keep the integrated radiance continuous across optical depths.
 radiance=mix(radiance,aerialTint*dayGain,.29*aerial*(1.-rain));
 float goldenHour=(1.-smoothstep(.08,.44,sunDirection.y))*dayGain*(1.-rain);
 radiance=mix(radiance,radiance*vec3(1.09,.91,.76),goldenHour);
 alpha*=1.-.21*goldenHour*smoothstep(2700.,7500.,distanceToCloud);

 if(lightning.w>.001){
  vec3 offset=cameraPosition+worldRay*max(distanceToCloud,dot(lightning.xyz-cameraPosition,worldRay))-lightning.xyz;
  radiance+=vec3(.49,.62,1.)*lightning.w*exp(-dot(offset,offset)/600000.);
 }
 gl_FragColor=vec4(radiance,alpha);
}`});
  const capacity=layoutCapacity*weatherIds.length;
  const geometry=new T.BoxGeometry(2,2,2);geometry.setAttribute('cloudKind',new T.InstancedBufferAttribute(new Float32Array(capacity),1));geometry.setAttribute('cloudDensity',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2));geometry.setAttribute('cloudTurn',new T.InstancedBufferAttribute(new Float32Array(capacity*2),2));
  this.mesh=new T.InstancedMesh(geometry,material,capacity);this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.mesh.frustumCulled=false;this.mesh.name='Weather / layered volumetric maritime clouds';scene.add(this.mesh);this.setWeather('sunny',true);this.writeInstances(this.layout);
 }
 setWeather(weather:WeatherId,immediate=false){
  if(weather===this.weather)return;
  this.weather=weather;
  if(immediate)this.weatherFields.clear();
  if(!this.weatherFields.has(weather)){
   const layout=createCloudLayout(this.seed,weather);
   this.weatherFields.set(weather,{
    clouds:layout.filter(c=>c.layer!=='cove-mist'),mist:layout.filter(c=>c.layer==='cove-mist'),weight:immediate?1:0,
   });
  }
  this.composeLayout();
 }
 private composeLayout(){
  const clouds:CloudLayout=[],live=this.weatherFields.get(this.weather!)!;
  let mistDensity=0,totalWeight=0;
  for(const [weather,field] of this.weatherFields){
   const weight=T.MathUtils.smoothstep(field.weight,0,1);
   totalWeight+=weight;mistDensity+=(field.mist[0].density??1)*weight;
   for(const cloud of field.clouds){
    const life=weather==='cloudy'?cloudyLife(this.cloudTime+64,cloud.seed):1;
    cloud.opacity=weight*life;
    clouds.push(cloud);
   }
  }
  for(const mist of live.mist){
   const phase=this.cloudTime*.041+mist.seed;
   const drift=19*Math.sin(phase);
   clouds.push({...mist,x:mist.x+drift*Math.cos(mist.rotation),z:mist.z+drift*Math.sin(mist.rotation),
    y:mist.y+5*Math.cos(phase*.73),density:mistDensity/Math.max(totalWeight,.001)*(.91+.09*Math.sin(phase))});
  }
  clouds.push(...this.islandBanks);if(this.pineMistOpacity>.006)clouds.push({...pineMist,opacity:this.pineMistOpacity});
  for(const f of [this.front,...this.bands])if(f&&f.strength>.001){
   // The cap participates in existing shadow maps and cockpit immersion.
   clouds.push({...pineMist,x:f.x,z:f.z,y:672,width:f.radius*.92,depth:f.radius*1.14,
    height:352,rotation:0,opacity:f.strength,density:1.36,layer:'cruising',shape:'bank'});
   if(f.electric){
    for(const side of [-1,1]){
     clouds.push({...pineMist,x:f.x+side*f.radius*.28,z:f.z+side*240,y:935,
      width:f.radius*.56,depth:f.radius*.7,height:side===1?835:590,rotation:side*.52,
      opacity:f.strength,density:1.28,layer:'cruising',shape:'tower',variant:side===1?1:0});
    }
   }
  }
  this.layout=clouds;
 }
 flash=0;
 bands:readonly import('./WeatherConfig.ts').RainCell[]=[];
 front?:import('./WeatherConfig.ts').RainCell;
 private pineMistOpacity=0;
 bindPineDawn(uniforms:Record<string,T.IUniform>){Object.assign((this.mesh.material as T.ShaderMaterial).uniforms,uniforms);}
 private writeInstances(cells:ReturnType<typeof createCloudLayout>){
  const densities=this.mesh.geometry.getAttribute('cloudDensity') as T.InstancedBufferAttribute,kinds=this.mesh.geometry.getAttribute('cloudKind') as T.InstancedBufferAttribute,turns=this.mesh.geometry.getAttribute('cloudTurn') as T.InstancedBufferAttribute;
  cells.forEach((c,i)=>{const fixed=c.anchored||c.layer==='cove-mist';this.dummy.position.set(c.x+(fixed?0:this.drift.x),c.y+c.height*.4,c.z+(fixed?0:this.drift.z));densities.setXY(i,(c.density??1)*(c.opacity??1),c.seed===-601?4:c.layer==='cruising'?2.65:c.layer==='cove-mist'?.76:1);this.dummy.scale.set(c.width*1.8,c.height*1.5,c.depth*1.3);this.dummy.rotation.set(0,-c.rotation,0);this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);const kind=cloudShapes.indexOf(c.shape)*2+c.variant;kinds.setX(i,c.layer==='pine-mist'?-1-kind:kind);turns.setXY(i,Math.cos(c.rotation),Math.sin(c.rotation));});
  this.mesh.count=cells.length;this.mesh.instanceMatrix.needsUpdate=true;kinds.needsUpdate=turns.needsUpdate=densities.needsUpdate=true;
 }
 setView(camera:T.Camera){
  camera.updateMatrixWorld();this.viewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.viewMatrix);
  const visible=this.layout.filter(c=>{if((c.opacity??1)<.006)return false;this.bound.center.set(c.x+(c.anchored||c.layer==='cove-mist'?0:this.drift.x),c.y+c.height*.4,c.z+(c.anchored||c.layer==='cove-mist'?0:this.drift.z));this.bound.radius=Math.hypot(c.width*1.8,c.height*1.5,c.depth*1.3);return this.frustum.intersectsSphere(this.bound);});
  const distance=(c:typeof visible[number])=>{const fixed=c.anchored||c.layer==='cove-mist';return (c.x+(fixed?0:this.drift.x)-camera.position.x)**2+(c.y-camera.position.y)**2+(c.z+(fixed?0:this.drift.z)-camera.position.z)**2;};
  // Rain shafts share the depth-clipped cloud pass, never the cloud shadow or immersion lists.
  for(const f of [this.front,...this.bands])if(f&&f.strength>.001)visible.push({...pineMist,x:f.x,z:f.z,y:176,width:f.radius/1.8,
   depth:f.radius/1.3,height:320,rotation:0,opacity:f.strength,density:1,layer:'sea',shape:'broken',seed:-601});
  visible.sort((a,b)=>distance(b)-distance(a));this.writeInstances(visible);
 }
 update(dt:number,rain:number,wind:number,weather:WeatherId='cloudy',visibility=16000,hour=12){
  this.islandBanks=this.islandWatch.at(hour);
  this.pineMistOpacity=smooth(5.45,5.95,hour)*(1-smooth(6.25,7.25,hour))*(1-rain);
  this.setWeather(weather,dt===0);
  this.elapsed+=dt*(.3+wind);this.cloudTime+=dt;
  if(dt>0){
   for(const [id,field] of this.weatherFields){
    field.weight=T.MathUtils.clamp(field.weight+dt*(id===weather?1:-1)/9,0,1);
    if(id!==weather&&field.weight===0)this.weatherFields.delete(id);
   }
  }
  this.composeLayout();
  this.shadowCountdown-=dt;
  if(this.shadowCountdown<=0||dt===0){this.shadowLayout=this.layout.filter(c=>c.layer!=='pine-mist');this.shadowCountdown=.4;}
  const u=(this.mesh.material as T.ShaderMaterial).uniforms;const f=this.front;
  u.lightning.value.set(f?.x??0,830,f?.z??0,f?this.flash:0);
  u.rain.value=rain;u.visibility.value=visibility;
  this.drift.set(Math.sin(this.elapsed*.0003)*300,0,Math.sin(this.elapsed*.0002)*180);
  this.writeInstances(this.layout);
 }
 immersion(point:T.Vector3){return cloudImmersionAt(point,this.layout,this.drift,1,this.texture.image.data as Uint8Array);}
 setDetail(scale:number){(this.mesh.material as T.ShaderMaterial).uniforms.viewSteps.value=scale>=.42?40:scale>=.25?32:24;}
 setProbeNeutralness(value:number){(this.mesh.material as T.ShaderMaterial).uniforms.probeNeutralness.value=value;}
 setLighting(direction:T.Vector3,color:T.Color,day:number,sunStrength=1,clock?:Pick<DaylightValues,'day'|'warm'|'sunset'>){const u=(this.mesh.material as T.ShaderMaterial).uniforms;u.sunDirection.value.copy(direction);u.lightTint.value.copy(color);u.dayGain.value=day;u.sunStrength.value=sunStrength;const palette=cloudPalette(clock??{day,warm:0,sunset:0});u.ambientHigh.value.fromArray(palette.top);u.ambientLow.value.fromArray(palette.bottom);u.aerialTint.value.fromArray(palette.aerial);}
 setSceneDepth(texture:T.DepthTexture|null,width:number,height:number,far:number){const u=(this.mesh.material as T.ShaderMaterial).uniforms;u.sceneDepth.value=texture;u.cloudResolution.value.set(width,height);u.cameraFar.value=far;u.useSceneDepth.value=texture?1:0;}
 dispose(){this.controller.abort();this.mesh.removeFromParent();this.mesh.geometry.dispose();(this.mesh.material as T.Material).dispose();this.texture.dispose();}
}
