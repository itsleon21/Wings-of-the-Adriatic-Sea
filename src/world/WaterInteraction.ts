import {marineWindDirection} from './MarineWind.ts';
import * as T from 'three';
import {keelContact} from '../aircraft/KeelProfile.ts';
import {SprayFan} from './SprayFan.ts';
import {random} from './WorldConfig.ts';
import type {Ocean} from './Ocean.ts';
import {hasTwinFloats} from '../aircraft/WaterContact.ts';
import type {FlightTuning} from '../aircraft/FlightConfig.ts';
import type {TouchdownContact} from '../aircraft/WaterContact.ts';
export interface WaterMotion {
 readonly tuning?:Pick<FlightTuning,'id'|'floatHalfSpan'|'hullOffset'>;
 readonly orientation?:T.Quaternion;
 readonly velocity?:T.Vector3;
 readonly planing:number;
 readonly floatLoadLeft:number;
 readonly floatLoadRight:number;
 readonly lastTouchdown?:TouchdownContact;
}
function splashMask(){
 const size=96,pixels=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)*2/size-1,v=(y+.5)*2/size-1,angle=Math.atan2(v,u),radius=Math.hypot(u,v);
  const edge=.88+.035*Math.sin(angle*9)+.018*Math.cos(angle*17);
  const band=Math.exp(-Math.pow((radius-edge)/.046,2));
  const gaps=T.MathUtils.smoothstep(Math.sin(angle*7+.8*Math.cos(angle*13)), -.58,.38);
  const texture=.62+.38*Math.sin(u*83+Math.cos(v*54))*Math.sin(v*67);
  const value=Math.round(255*band*gaps*texture);
  pixels.set([value,value,value,255],(y*size+x)*4);
 }
 const map=new T.DataTexture(pixels,size,size);
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
 return map;
}
const stripCount=5; // Hull, stabilisers, and a central line of recirculating water.
interface WakeSample{tipShift:number;x:number;z:number;sideX:number;sideZ:number;age:number;strength:number;segment:number;planing:number;left:number;right:number}
/** Wake history stays in world space after takeoff; spray follows gravity instead of the aircraft. */
export class WaterInteraction{
 readonly root=new T.Group();private brightness={value:1};private samples:WakeSample[]=[];private emission=0;private dropEmission=0;private rng=random(731);private last=new T.Vector3(Infinity,0,0);private wasOnWater=false;
 private positions=new Float32Array(700*3);private velocities=new Float32Array(700*3);private ages=new Float32Array(700).fill(10);private alpha=new Float32Array(700);private cursor=0;private rebound=new Uint8Array(700);private surfaceFoam=new Float32Array(700);private spraySize=new Float32Array(700);private lifetime=new Float32Array(700);
 private wakeAge=new Float32Array(80*stripCount*2);
 // Droplets share the local wave tangent within a 60 cm cell. Only visual
 // particles use this cache. Keel contact and buoyancy sample the exact waves.
 readonly pressure={fore:0,left:0,right:0,impact:0,wet:false};
 private sprayCells=new Map<number,ReturnType<Ocean['surfaceAt']>>();
 private sprayHeight(x:number,z:number){
  const i=Math.round(x/.6),j=Math.round(z/.6),key=i*65536+j;
  let surface=this.sprayCells.get(key);
  if(!surface){
   surface=this.ocean.surfaceAt(i*.6,j*.6);
   this.sprayCells.set(key,surface);
  }
  return surface.height+surface.dx*(x-i*.6)+surface.dz*(z-j*.6);
 }
 private wakeClock={value:0};
 private fan=new SprayFan();private drops:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>;private wake:T.Mesh;private wakePositions=new Float32Array(80*stripCount*2*3);private wakeOpacity=new Float32Array(80*stripCount*2);private wakeEdge=new Float32Array(80*stripCount*2);
 private segment=0;private dripTime=0;private dripBudget=0;private impactStrength=0;private ocean:Ocean;private impactTime=10;private rings:T.Mesh<T.RingGeometry,T.MeshBasicMaterial>[]=[];private impactCenters:T.Vector2[]=[];
 private impactHeading=0;private impactSpeed=0;
 constructor(ocean:Ocean){this.ocean=ocean;
  const alphaMap=splashMask();
  for(let i=0;i<2;i++){const g=new T.RingGeometry(.75,1,48,1);g.rotateX(-Math.PI/2);const ring=new T.Mesh(g,new T.MeshBasicMaterial({color:0xdcefe4,alphaMap,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));ring.frustumCulled=false;ring.visible=false;ring.name='Touchdown expanding foam';this.rings.push(ring);this.root.add(ring);}
  this.root.name='Water interaction / persistent Kelvin wake and ballistic spray';
  this.root.add(this.fan.mesh);
  const bead=new T.IcosahedronGeometry(1,0),geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',bead.attributes.position);
  geometry.setAttribute('normal',bead.attributes.normal);
  for(const [name,array,dimension] of [
   ['surfaceFoam',this.surfaceFoam,1],['dropCenter',this.positions,3],['dropVelocity',this.velocities,3],['opacity',this.alpha,1],['spraySize',this.spraySize,1]
  ] as const)geometry.setAttribute(name,new T.InstancedBufferAttribute(array,dimension).setUsage(T.DynamicDrawUsage));
  geometry.instanceCount=this.ages.length;
  this.drops=new T.Mesh(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{foamBrightness:this.brightness,...ocean.sprayLighting},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 dropCenter,dropVelocity;attribute float opacity,spraySize,surfaceFoam;
uniform vec3 spraySun;uniform float sprayGain;
varying float alpha,light,spark;
void main(){
 alpha=opacity;
 vec3 axis=normalize(dropVelocity+vec3(0.,.0001,0.));
 float stretch=clamp(length(dropVelocity)*.045,0.,1.4);
 vec3 shape=position+axis*dot(position,axis)*stretch;
 shape=mix(shape,position*vec3(1.6,.22,1.35),surfaceFoam);
 vec3 n=normalize(normal-axis*dot(axis,normal)*stretch/(1.+stretch));
 vec3 v=normalize(cameraPosition-dropCenter);
 float rim=1.-min(1.,abs(dot(n,v)));
 light=.46+.34*max(n.y,0.)+.27*rim*rim;
 vec3 halfRay=v+spraySun;
 float spec=clamp(dot(n,halfRay)*inversesqrt(max(.0001,dot(halfRay,halfRay))),0.,1.);
 spark=(.29*rim+1.8*pow(spec,12.))*sprayGain*smoothstep(0.,.18,spraySun.y)*(1.-surfaceFoam);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(dropCenter+shape*spraySize*.43,1.);
 if(alpha<=0.)gl_Position=vec4(2.,2.,2.,1.);
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <logdepthbuf_pars_fragment>
uniform float foamBrightness;uniform vec3 sprayTint;varying float alpha,light,spark;
void main(){gl_FragColor=vec4((vec3(.79,.91,.93)*light+sprayTint*spark)*foamBrightness,alpha);
#include <logdepthbuf_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));
  this.drops.frustumCulled=false;this.drops.name='Hull and float spray / gravity particles';this.root.add(this.drops);
  const geo=new T.BufferGeometry(),indices:number[]=[];for(let strip=0;strip<stripCount;strip++)for(let i=0;i<79;i++){const k=strip*160+i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}geo.setIndex(indices);geo.setAttribute('position',new T.BufferAttribute(this.wakePositions,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('opacity',new T.BufferAttribute(this.wakeOpacity,1).setUsage(T.DynamicDrawUsage));for(let i=0;i<this.wakeEdge.length;i++)this.wakeEdge[i]=i%2;geo.setAttribute('foamEdge',new T.BufferAttribute(this.wakeEdge,1));
  geo.setAttribute('wakeAge',new T.BufferAttribute(this.wakeAge,1).setUsage(T.DynamicDrawUsage));
  this.wake=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{
   foamBrightness:this.brightness,wakeClock:this.wakeClock,surfaceNoise:{value:ocean.foamNoise}},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute float opacity;attribute float foamEdge;attribute float wakeAge;varying vec2 history;varying float vOpacity;varying float vEdge;varying vec3 vFoamWorld;void main(){vOpacity=opacity;vEdge=foamEdge;history=vec2(wakeAge,gl_VertexID>=640?1.:0.);vFoamWorld=position;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <logdepthbuf_pars_fragment>
uniform float foamBrightness;
uniform float wakeClock;
uniform sampler2D surfaceNoise;
varying float vOpacity;varying float vEdge;varying vec3 vFoamWorld;varying vec2 history;
void main(){
 float edge=1.-pow(abs(vEdge*2.-1.),1.4);
 {
  // Stretch bubbles along advancing ripples. Coordinates stay behind when
  // the aircraft banks, and mip filtering removes glints from distant foam.
  float t=wakeClock;
  vec2 p=vFoamWorld.xz;
  vec2 drift=texture2D(surfaceNoise,p/16.+vec2(.021,-.013)*t).gb-.5;
  vec2 turbulence=p+drift*(.38+.12*history.x);
  float broken=texture2D(surfaceNoise,turbulence/26.+vec2(.004,-.006)*t).r;
  float beads=texture2D(surfaceNoise,turbulence/8.4-vec2(.012,.007)*t).r;
  float clusters=smoothstep(.28,.71,broken*.54+beads*.46+.15*drift.x);
  float cells=clamp(.51+(beads-.5)*2.1,0.,1.);
  float froth=clusters*(.31+.69*cells);
  float edgeNoise=edge*clamp(1.+drift.y*.55,.45,1.45);
  float dissipation=exp(-.30*history.x);
  vec3 spray=mix(vec3(.106,.34,.37),vec3(.89,.97,.94),min(1.,froth*1.6+.23));
  float opacity=vOpacity*edgeNoise*(.16+froth*1.55)*dissipation;
  // A water channel in the middle outlasts the outer flecks and fades to teal.
  if(history.y>.5){
   spray=mix(vec3(.019,.119,.158),spray,clusters*.81);
   opacity*=1.28;
  }
  gl_FragColor=vec4(spray,min(.81,opacity));
 }
 if(gl_FragColor.a<.003)discard;
#include <logdepthbuf_fragment>
gl_FragColor.rgb*=foamBrightness;
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));this.wake.frustumCulled=false;this.wake.name='World-space wake / spreading foam ribbons';this.root.add(this.wake);
 }
 warmup(active:boolean){
  this.fan.mesh.visible=this.drops.visible=this.wake.visible=active;
  for(const ring of this.rings)ring.visible=active;
 }
 setNightness(nightness:number){this.brightness.value=1-.82*T.MathUtils.clamp(nightness,0,1);for(const ring of this.rings)ring.material.color.setRGB(.80*this.brightness.value,.88*this.brightness.value,.82*this.brightness.value);}
 private emit(x:number,y:number,z:number,vx:number,vy:number,vz:number,size=.08,life=1.25,secondary=false){const i=this.cursor++%700,k=i*3;this.positions[k]=x;this.positions[k+1]=y;this.positions[k+2]=z;this.velocities[k]=vx;this.velocities[k+1]=vy;this.velocities[k+2]=vz;this.ages[i]=0;this.alpha[i]=0;this.rebound[i]=Number(secondary);this.surfaceFoam[i]=0;this.spraySize[i]=size;this.lifetime[i]=life;}
 reset(){this.ocean.wash?.reset();this.fan.reset();this.drops.geometry.attributes.opacity.needsUpdate=true;this.samples=[];this.ages.fill(10);this.alpha.fill(0);this.wakeOpacity.fill(0);this.emission=this.dropEmission=0;this.dripTime=this.dripBudget=0;this.segment=0;this.impactStrength=0;this.wasOnWater=false;this.impactTime=10;for(const ring of this.rings)ring.visible=false;}
 update(dt:number,position:T.Vector3,heading:number,speed:number,onWater:boolean,impact:number,aircraft:string,motion?:WaterMotion){
  if(!Number.isFinite(dt)||dt<=0)return;
  if(position.distanceToSquared(this.last)>300**2)this.reset();this.last.copy(position);dt=Math.min(dt,.05);
  const twinFloat=motion?.tuning?hasTwinFloats(motion.tuning.id):aircraft!=='redwing'&&aircraft!=='m5';
  const floatSpan=motion?.tuning?.floatHalfSpan??(twinFloat?1.26:3.65);
  const profile=aircraft==='m5'?{spray:.70,spread:.75}:twinFloat?{spray:1.10,spread:.9}:{spray:1,spread:1};
  const sx=Math.cos(heading),sz=-Math.sin(heading),fx=-Math.sin(heading),fz=-Math.cos(heading);
  const planing=motion?.planing??0,left=motion?.floatLoadLeft??1,right=motion?.floatLoadRight??1;
  const probe=(side:-1|0|1)=>motion?.orientation&&motion.tuning?keelContact(motion.tuning.id,side,floatSpan,position,motion.orientation,
   this.ocean.surfaceAt(position.x+sx*floatSpan*side,position.z+sz*floatSpan*side),heading):undefined;
  const checkKeels=onWater||this.wasOnWater&&!!motion?.orientation&&position.y<this.ocean.heightAt(position.x,position.z)+(motion.tuning?.hullOffset??1)+1;
  const port=checkKeels?probe(twinFloat?-1:0):undefined;
  const starboard=checkKeels&&twinFloat?probe(1):port;
  const wetLeft=port?T.MathUtils.smoothstep(port.support-position.y+.025,0,.075):left;
  const wetRight=starboard?T.MathUtils.smoothstep(starboard.support-position.y+.025,0,.075):right;
  const touching=onWater||!!port&&Math.max(wetLeft,wetRight)>.04;
  const foreOf=(foot:NonNullable<typeof port>)=>(foot.x-position.x)*fx+(foot.z-position.z)*fz;
  const contactFore=port&&starboard?(wetLeft+wetRight>.001?
   (foreOf(port)*wetLeft+foreOf(starboard)*wetRight)/(wetLeft+wetRight):foreOf(port)):1.55-2.3*planing;
  // Relative normal speed through a moving surface. A rising face loads
  // the chine, while the same throttle on a receding face produces less spray.
  const strike=(foot:typeof port,side:number)=>{
   if(!foot)return 0;
   const arm=twinFloat?0:side*.56;
   const w=this.ocean.surfaceAt(foot.x+sx*arm,foot.z+sz*arm);
   return T.MathUtils.smoothstep((w.velocity??0)+speed*(w.dx*fx+w.dz*fz)-(motion?.velocity?.y??0),.12,2.85);
  };
  const portHit=strike(port,-1),starHit=strike(starboard,1);
  const hit=(portHit*wetLeft+starHit*wetRight)*.5;
  const patch=this.pressure;
  const settle=(prior:number,load:number)=>touching&&patch.wet?
   T.MathUtils.damp(prior,load,load>prior?24:16,dt):load;
  patch.left=settle(patch.left,wetLeft);patch.right=settle(patch.right,wetRight);patch.wet=touching;
  patch.impact=touching&&!this.wasOnWater?impact:hit*.24;
  patch.fore=touching&&this.wasOnWater?T.MathUtils.damp(patch.fore,contactFore,12,dt):contactFore;
  this.fan.update(dt,position.x,position.z,heading,speed,touching,twinFloat?floatSpan:.56,patch.fore,Math.min(1,impact*.76+.21*hit),patch.left,patch.right,
   (x,z)=>this.ocean.heightAt(x,z),portHit,starHit);
  const contact=motion?.lastTouchdown;
  if(onWater&&!this.wasOnWater)this.segment++;
  const touchdown=onWater&&!this.wasOnWater&&impact>.08;
  if(touchdown){
   this.impactTime=0;this.impactStrength=contact?.impact??impact;
   this.impactHeading=heading;this.impactSpeed=speed;
   this.impactCenters=contact?[new T.Vector2(contact.x,contact.z)]:(twinFloat?[-1,1]:[0]).map(side=>new T.Vector2(position.x+sx*side*floatSpan,position.z+sz*side*floatSpan));
  }
  if(onWater&&twinFloat&&contact&&this.impactTime<1&&this.impactCenters.length===1&&
    (contact.side===-1?right:left)>.48){
   const opposite=-contact.side;
   this.impactCenters.push(new T.Vector2(position.x+sx*opposite*floatSpan,position.z+sz*opposite*floatSpan));
  }
  this.impactTime+=dt;
  this.rings.forEach((ring,index)=>{
   const center=this.impactCenters[index];
   ring.visible=!!center&&this.impactTime<2.2;
   if(!ring.visible||!center)return;
   const radius=1+this.impactTime*3.25,elongation=1+Math.min(1.2,this.impactSpeed/28);
   const acrossX=Math.cos(this.impactHeading),acrossZ=-Math.sin(this.impactHeading);
   const attr=ring.geometry.attributes.position;
   for(let i=0;i<attr.count;i++){
    const angle=i%49/48*Math.PI*2,r=(i<49?radius*.75:radius)*(1.+.11*Math.sin(angle*3.+index*2.));
    const lateral=Math.cos(angle)*r,along=Math.sin(angle)*r*elongation;
    const dx=acrossX*lateral+acrossZ*along,dz=acrossZ*lateral-acrossX*along;
    attr.setXYZ(i,center.x+dx,this.ocean.heightAt(center.x+dx,center.y+dz)+.016,center.y+dz);
   }
   attr.needsUpdate=true;ring.material.opacity=(.022+.045*this.impactStrength)*Math.pow(1-this.impactTime/2.2,2);
  });
  for(const s of this.samples)s.age+=dt;this.samples=this.samples.filter(s=>s.age<11);
  const tips=aircraft==='redwing'?this.ocean.boatContact:undefined;
  this.wakeClock.value+=dt;
  if(touching&&speed>2){
   this.emission+=dt;
   const interval=Math.min(.14,2.15/speed);
   while(this.emission>=interval){
    this.emission-=interval;
    const fore=patch.fore-.8-speed*this.emission;
    this.samples.unshift({
     x:position.x+fx*fore,z:position.z+fz*fore,sideX:sx,sideZ:sz,
     age:this.emission,strength:Math.min(.88,speed/38)*(.84+.46*hit+.29*impact)*(.76+.24*Math.max(patch.left,patch.right)),segment:this.segment,planing,
     // The outer strips are emitted by the two stabilisers, not the keel.
     tipShift:tips ? .76-(patch.fore-.8) : 0,left:tips?.y??wetLeft,right:tips?.z??wetRight
    });
    if(this.samples.length>80)this.samples.pop();
   }
  }else{
   if(this.samples[0]?.segment===this.segment)this.segment++;
   this.emission=0;
  }
  this.ocean.wash?.update(this.samples,twinFloat,floatSpan,!!tips);
  this.wake.visible=this.samples.length>=2;
  this.wakeOpacity.fill(0);const lastSample=this.samples[this.samples.length-1],tailHeight=lastSample?this.ocean.heightAt(lastSample.x,lastSample.z)+.075:position.y;
  // Every strip starts at the most recent valid sample; unused vertices cannot bridge to origin.
  for(let strip=0;strip<stripCount;strip++)for(let i=this.samples.length;i<80;i++)for(let edge=0;edge<2;edge++){
   const k=(strip*160+i*2+edge)*3,last=lastSample;this.wakePositions[k]=last?.x??position.x;this.wakePositions[k+1]=tailHeight;this.wakePositions[k+2]=last?.z??position.z;
  }
  for(let i=0;i<this.samples.length;i++){
   const s=this.samples[i];
   // Taper both ends of each disconnected strip. The water field underneath
   // still carries the expanding impact ring after the hull leaves the water.
   const start=i===0||this.samples[i-1].segment!==s.segment;
   const end=i===this.samples.length-1||this.samples[i+1].segment!==s.segment;
   const tip=(end||start) ? 0 : (i===this.samples.length-2||this.samples[i+2].segment!==s.segment) ? .48 : 1;
   const fade=tip*(1-s.age/11)*Math.min(1,s.age*5)*s.strength;
   for(let strip=0;strip<stripCount;strip++)for(let edge=0;edge<2;edge++){
    const side=strip%2===0?-1:1,outer=strip===2||strip===3,centre=strip===4;
    const spread=(outer?.54:1.16)*(1-.38*s.planing)*profile.spread;
    const curl=Math.sin(s.x*.74+s.z*.41+side*2.2+s.age*3.4)*.19+Math.sin(s.z*1.94-s.x*1.37)*.12;
    const base=twinFloat?floatSpan+(outer?.42:0):outer?(tips?4.12:floatSpan):.82-.32*s.planing;
    const offset=centre?0:side*(base+s.age*spread+curl*Math.min(1,s.age*2));
    const width=centre?.80+s.age*.21:tips?(outer?.23:.42)+s.age*.21:.24+s.age*.11;
    const load=side===-1?s.left:s.right;
    const strength=centre?(tips?.74:0):twinFloat?load*(outer?.51:.83):outer?(tips?.68:.36)*load:1;
    const delta=offset+(edge?width:-width),shift=outer?s.tipShift:0;
    const x=s.x+s.sideX*delta+s.sideZ*shift,z=s.z+s.sideZ*delta-s.sideX*shift,k=strip*160+i*2+edge;
    // Only the narrow near-field flecks need geometry. The ocean itself
    // carries the longer lived froth, including through bends in the track.
    const coverage=fade*strength*(1-T.MathUtils.smoothstep(s.age,.68,1.85));
    // A transparent vertex still shapes its neighbour's triangle.
    // Keep both ends on the same surface even on the first dry sample.
    const height=s.age<2.05?this.ocean.heightAt(x,z):tailHeight;
    this.wakePositions[k*3]=x;this.wakePositions[k*3+1]=height+.018;
    this.wakePositions[k*3+2]=z;this.wakeOpacity[k]=coverage*.65;this.wakeAge[k]=s.age;
   }
  }
  this.wake.geometry.setDrawRange(0,(tips?5:4)*79*6);
  this.wake.geometry.attributes.wakeAge.needsUpdate=true;
  (this.wake.geometry.attributes.position as T.BufferAttribute).needsUpdate=true;(this.wake.geometry.attributes.opacity as T.BufferAttribute).needsUpdate=true;
  if(touching){
   const moving=T.MathUtils.smoothstep(speed,2.5,20);
   const rate=moving*profile.spray*(.83+.93*hit)*(52+410*T.MathUtils.smoothstep(speed,9,39)+25*impact);
   this.dropEmission+=dt*rate;
   const continuous=Math.floor(this.dropEmission);
   this.dropEmission-=continuous;
   const burst=touchdown?Math.round(35+155*this.impactStrength):0;
   for(let j=0;j<continuous+burst;j++){
    const entering=j<burst;
    const side=entering&&contact&&contact.side!==0?contact.side:this.rng()<(twinFloat?(left+.025)/(left+right+.05):.5)?-1:1;
    const load=side===-1?wetLeft:wetRight;
    if(!entering&&this.rng()>load)continue;
    const offset=side*(twinFloat?floatSpan:.54-.20*planing);
    const fore=2.15-2.65*planing+this.rng()*.65;
    const foot=side===-1?port:starboard;
    const lip=twinFloat?.19:.38;
    const cx=entering&&contact?contact.x:foot?foot.x:position.x+sx*offset+fx*fore;
    const cz=entering&&contact?contact.z:foot?foot.z:position.z+sz*offset+fz*fore;
    // Spread continuous ejections along the distance covered during the frame.
    const scatter=this.rng()*.46-.23-(entering?0:this.rng()*speed*dt);
    const x=cx+sx*side*lip+fx*scatter,z=cz+sz*side*lip+fz*scatter;
    const force=entering?this.impactStrength:impact*.29+.44*(side<0?portHit:starHit);
    // Incoming normal velocity sets droplet size and launch angle.
    const incidence=Math.max(0,-(motion?.velocity?.y??0))/Math.max(4,speed);
    const plunge=T.MathUtils.smoothstep(incidence,.025,.17);
    const atomization=T.MathUtils.smoothstep(speed,14,45)*(1-.33*plunge);
    const mist=this.rng()<(entering?.37:.12+.26*atomization);
    const outward=(.47+this.rng()*.58)*(.64+speed*.164+force*3.8)*profile.spread;
    const lift=(.52+this.rng()*.89)*(.26+speed*.079+force*3.45)*(1-.22*planing)*(1+.22*plunge);
    const carry=speed*(mist?.26:.49)*(0.82+.33*this.rng());
    this.emit(x,this.ocean.heightAt(x,z)+.09,z,fx*carry+sx*side*outward,lift,fz*carry+sz*side*outward,
     mist?.17+this.rng()*.061:.021+this.rng()**2*(.054+.022*plunge),mist?.48+.37*atomization:1.04);
   }
  }
  // Water clinging to the hull sheds behind it for an instant on rotation.
  if(this.wasOnWater&&!touching&&speed>12)this.dripTime=.85;
  if(touching)this.dripTime=0;
  if(this.dripTime>0){
   this.dripTime=Math.max(0,this.dripTime-dt);
   this.dripBudget+=dt*56*(this.dripTime/.85)**2;
   while(this.dripBudget>=1){
    this.dripBudget--;
    const side=this.rng()<.5?-1:1,offset=side*(twinFloat?floatSpan:.68),aft=.8+this.rng()*1.6;
    this.emit(position.x+sx*offset-fx*aft,position.y-(motion?.tuning?.hullOffset??1.05)+.12,position.z+sz*offset-fz*aft,
     fx*speed*.62+sx*side*this.rng(),this.rng()*.45-.2,fz*speed*.62+sz*side*this.rng());
   }
  }
  this.wasOnWater=touching;
  let live=false;
  this.sprayCells.clear();
  for(let i=0;i<700;i++){
   const k=i*3;
   this.ages[i]+=dt;
   const remaining=1-this.ages[i]/this.lifetime[i];
   if(remaining<=0){this.alpha[i]=0;continue;}
   live=true;
   if(this.surfaceFoam[i]){
    this.positions[k]+=this.velocities[k]*dt;this.positions[k+2]+=this.velocities[k+2]*dt;
    this.positions[k+1]=this.sprayHeight(this.positions[k],this.positions[k+2])+.014;
    this.alpha[i]=remaining*.27;
    continue;
   }
   const mist=this.spraySize[i]>.16;
   // Atomised spray loses momentum sooner and drifts downwind as it disperses.
   const drag=Math.exp(-(mist?5.4:.68)*dt);
   if(mist){
    this.velocities[k]+=(1/drag-1)*1.35*marineWindDirection.x;
    this.velocities[k+2]+=(1/drag-1)*1.35*marineWindDirection.z;
    this.spraySize[i]=Math.min(.49,this.spraySize[i]+dt*.34);
   }
   this.velocities[k]*=drag;
   this.velocities[k+2]*=drag;
   this.velocities[k+1]=this.velocities[k+1]*drag-(mist?3.2:9.81)*dt;
   for(let n=0;n<3;n++)this.positions[k+n]+=this.velocities[k+n]*dt;
   const rise=T.MathUtils.smoothstep(this.ages[i],0,.045);
   this.alpha[i]=rise*remaining*(mist?.082*remaining:.63);
   if(this.velocities[k+1]<=0&&this.positions[k+1]<this.sprayHeight(this.positions[k],this.positions[k+2])-.07){
    // Larger falling drops kick up a smaller, short-lived splash on re-entry.
    const fall=-this.velocities[k+1];
    if(!this.rebound[i]&&!mist&&fall>1.3&&this.rng()<.32&&this.cursor%700!==i){
     const x=this.positions[k],z=this.positions[k+2],y=this.sprayHeight(x,z)+.018;
     const angle=this.rng()*Math.PI*2,spread=Math.min(2.6,fall*.36);
     this.emit(x,y,z,Math.cos(angle)*spread,Math.min(1.7,fall*.28),Math.sin(angle)*spread,.052,.42,true);
    }
    this.surfaceFoam[i]=1;
    this.velocities[k]*=.065;this.velocities[k+2]*=.065;this.velocities[k+1]=0;
    this.spraySize[i]=tips?.038+this.rng()*.116:.055+this.rng()*.115;
    this.alpha[i]=Math.min(.27,this.alpha[i]);this.ages[i]=0;this.lifetime[i]=.26+this.rng()*.72;
    this.positions[k+1]=this.sprayHeight(this.positions[k],this.positions[k+2])+.014;
   }
  }
  this.drops.visible=live;
  if(live)for(const name of ['dropCenter','dropVelocity','opacity','spraySize','surfaceFoam'])this.drops.geometry.attributes[name].needsUpdate=true;
 }
}
