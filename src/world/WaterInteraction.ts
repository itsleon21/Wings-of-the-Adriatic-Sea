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
interface WakeSample{x:number;z:number;sideX:number;sideZ:number;age:number;strength:number;segment:number;planing:number;left:number;right:number}
/** Wake history stays in world space after takeoff; spray follows gravity instead of the aircraft. */
export class WaterInteraction{
 readonly root=new T.Group();private brightness={value:1};private samples:WakeSample[]=[];private emission=0;private dropEmission=0;private rng=random(731);private last=new T.Vector3(Infinity,0,0);private wasOnWater=false;
 private positions=new Float32Array(700*3);private velocities=new Float32Array(700*3);private ages=new Float32Array(700).fill(10);private alpha=new Float32Array(700);private cursor=0;private rebound=new Uint8Array(700);private surfaceFoam=new Float32Array(700);private spraySize=new Float32Array(700);private lifetime=new Float32Array(700);
 private fan=new SprayFan();private drops:T.Mesh<T.InstancedBufferGeometry,T.ShaderMaterial>;private wake:T.Mesh;private wakePositions=new Float32Array(80*4*2*3);private wakeOpacity=new Float32Array(80*4*2);private wakeEdge=new Float32Array(80*4*2);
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
  this.drops=new T.Mesh(geometry,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{foamBrightness:this.brightness},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 dropCenter,dropVelocity;attribute float opacity,spraySize,surfaceFoam;
varying float alpha,light;
void main(){
 alpha=opacity;
 vec3 axis=normalize(dropVelocity+vec3(0.,.0001,0.));
 float stretch=clamp(length(dropVelocity)*.045,0.,1.4);
 vec3 shape=position+axis*dot(position,axis)*stretch;
 shape=mix(shape,position*vec3(1.6,.22,1.35),surfaceFoam);
 vec3 n=normalize(normal-axis*dot(axis,normal)*stretch/(1.+stretch));
 vec3 v=normalize(cameraPosition-dropCenter);
 light=.42+.36*max(n.y,0.)+.22*pow(1.-abs(dot(n,v)),3.);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(dropCenter+shape*spraySize*.36,1.);
 if(alpha<=0.)gl_Position=vec4(2.,2.,2.,1.);
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <logdepthbuf_pars_fragment>
uniform float foamBrightness;varying float alpha,light;
void main(){gl_FragColor=vec4(vec3(.79,.91,.93)*light*foamBrightness,alpha);
#include <logdepthbuf_fragment>
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));
  this.drops.frustumCulled=false;this.drops.name='Hull and float spray / gravity particles';this.root.add(this.drops);
  const geo=new T.BufferGeometry(),indices:number[]=[];for(let strip=0;strip<4;strip++)for(let i=0;i<79;i++){const k=strip*160+i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}geo.setIndex(indices);geo.setAttribute('position',new T.BufferAttribute(this.wakePositions,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('opacity',new T.BufferAttribute(this.wakeOpacity,1).setUsage(T.DynamicDrawUsage));for(let i=0;i<this.wakeEdge.length;i++)this.wakeEdge[i]=i%2;geo.setAttribute('foamEdge',new T.BufferAttribute(this.wakeEdge,1));
  this.wake=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{foamBrightness:this.brightness},vertexShader:`#include <common>
#include <logdepthbuf_pars_vertex>
attribute float opacity;attribute float foamEdge;uniform float foamBrightness;varying float vOpacity;varying float vEdge;varying vec3 vFoamWorld;void main(){vOpacity=opacity;vEdge=foamEdge;vFoamWorld=position;vec4 mvPosition=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mvPosition;
#include <logdepthbuf_vertex>
}`,fragmentShader:`#include <logdepthbuf_pars_fragment>
uniform float foamBrightness;varying float vOpacity;varying float vEdge;varying vec3 vFoamWorld;void main(){if(vOpacity<.005)discard;float edge=1.-pow(abs(vEdge*2.-1.),1.4);float churn=.5+.5*sin(vFoamWorld.x*3.+sin(vFoamWorld.z*2.7))*sin(vFoamWorld.z*4.1+vFoamWorld.x);float footprint=max(length(dFdx(vFoamWorld.xz)),length(dFdy(vFoamWorld.xz)));churn=mix(.5,churn,1.-smoothstep(.25,1.4,footprint));float alpha=vOpacity*edge*smoothstep(.1,.85,churn)*.38;gl_FragColor=vec4(.77,.85,.78,alpha);
#include <logdepthbuf_fragment>
gl_FragColor.rgb*=foamBrightness;
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));this.wake.frustumCulled=false;this.wake.name='World-space wake / spreading foam ribbons';this.root.add(this.wake);
 }
 setNightness(nightness:number){this.brightness.value=1-.82*T.MathUtils.clamp(nightness,0,1);for(const ring of this.rings)ring.material.color.setRGB(.80*this.brightness.value,.88*this.brightness.value,.82*this.brightness.value);}
 private emit(x:number,y:number,z:number,vx:number,vy:number,vz:number,size=.08,life=1.25,secondary=false){const i=this.cursor++%700,k=i*3;this.positions[k]=x;this.positions[k+1]=y;this.positions[k+2]=z;this.velocities[k]=vx;this.velocities[k+1]=vy;this.velocities[k+2]=vz;this.ages[i]=0;this.rebound[i]=Number(secondary);this.surfaceFoam[i]=0;this.spraySize[i]=size;this.lifetime[i]=life;}
 reset(){this.fan.reset();this.drops.geometry.attributes.opacity.needsUpdate=true;this.samples=[];this.ages.fill(10);this.alpha.fill(0);this.wakeOpacity.fill(0);this.emission=this.dropEmission=0;this.dripTime=this.dripBudget=0;this.segment=0;this.impactStrength=0;this.wasOnWater=false;this.impactTime=10;for(const ring of this.rings)ring.visible=false;}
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
  const contactFore=port?(port.x-position.x)*fx+(port.z-position.z)*fz:1.55-2.3*planing;
  this.fan.update(dt,position.x,position.z,heading,speed,touching,twinFloat?floatSpan:.56,contactFore,impact,wetLeft,wetRight,
   (x,z)=>this.ocean.heightAt(x,z));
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
   const water=this.ocean.surfaceAt(center.x,center.y),attr=ring.geometry.attributes.position;
   for(let i=0;i<attr.count;i++){
    const angle=i%49/48*Math.PI*2,r=(i<49?radius*.75:radius)*(1.+.11*Math.sin(angle*3.+index*2.));
    const lateral=Math.cos(angle)*r,along=Math.sin(angle)*r*elongation;
    const dx=acrossX*lateral+acrossZ*along,dz=acrossZ*lateral-acrossX*along;
    attr.setXYZ(i,center.x+dx,water.height+water.dx*dx+water.dz*dz+.10,center.y+dz);
   }
   attr.needsUpdate=true;ring.material.opacity=(.022+.045*this.impactStrength)*Math.pow(1-this.impactTime/2.2,2);
  });
  for(const s of this.samples)s.age+=dt;this.samples=this.samples.filter(s=>s.age<11);
  if(touching&&speed>2){this.emission+=dt;while(this.emission>=.14){this.emission-=.14;this.samples.unshift({x:position.x+fx*(contactFore-.8),z:position.z+fz*(contactFore-.8),sideX:sx,sideZ:sz,age:0,strength:Math.min(.7,speed/48),segment:this.segment,planing,left:wetLeft,right:wetRight});if(this.samples.length>80)this.samples.pop();}}
  else this.emission=0;
  this.wakeOpacity.fill(0);const lastSample=this.samples[this.samples.length-1],tailHeight=lastSample?this.ocean.heightAt(lastSample.x,lastSample.z)+.075:position.y;
  // Every strip starts at the most recent valid sample; unused vertices cannot bridge to origin.
  for(let strip=0;strip<4;strip++)for(let i=this.samples.length;i<80;i++)for(let edge=0;edge<2;edge++){
   const k=(strip*160+i*2+edge)*3,last=lastSample;this.wakePositions[k]=last?.x??position.x;this.wakePositions[k+1]=tailHeight;this.wakePositions[k+2]=last?.z??position.z;
  }
  for(let i=0;i<this.samples.length;i++){
   const s=this.samples[i],surface=this.ocean.surfaceAt(s.x,s.z),joined=(i===0||this.samples[i-1].segment===s.segment)&&(i===this.samples.length-1||this.samples[i+1].segment===s.segment),fade=joined?(1-s.age/11)*Math.min(1,s.age*5)*s.strength:0;
   for(let strip=0;strip<4;strip++)for(let edge=0;edge<2;edge++){
    const side=strip%2===0?-1:1,outer=strip>=2;
    const spread=(outer?.54:.91)*(1-.47*s.planing)*profile.spread;
    const base=twinFloat?floatSpan+(outer?.42:0):outer?floatSpan:.82-.32*s.planing;
    const offset=side*(base+s.age*spread),width=.24+s.age*.11;
    const load=side===-1?s.left:s.right;
    const strength=twinFloat?load*(outer?.58:1):outer?.36*load:1;
    const delta=offset+(edge?width:-width),x=s.x+s.sideX*delta,z=s.z+s.sideZ*delta,k=strip*160+i*2+edge;
    this.wakePositions[k*3]=x;this.wakePositions[k*3+1]=surface.height+surface.dx*(x-s.x)+surface.dz*(z-s.z)+.075;this.wakePositions[k*3+2]=z;this.wakeOpacity[k]=fade*strength;
   }
  }
  (this.wake.geometry.attributes.position as T.BufferAttribute).needsUpdate=true;(this.wake.geometry.attributes.opacity as T.BufferAttribute).needsUpdate=true;
  if(touching){
   const moving=T.MathUtils.smoothstep(speed,2.5,20);
   const rate=moving*profile.spray*(42+275*T.MathUtils.smoothstep(speed,9,39)+25*impact);
   this.dropEmission+=dt*rate;
   const continuous=Math.floor(this.dropEmission);
   this.dropEmission-=continuous;
   const burst=touchdown?Math.round(16+90*this.impactStrength):0;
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
    const scatter=this.rng()*.46-.23;
    const x=cx+sx*side*lip+fx*scatter,z=cz+sz*side*lip+fz*scatter;
    const force=entering?this.impactStrength:impact*.35;
    const mist=this.rng()<.29;
    const outward=(.43+this.rng()*.72)*(1+speed*.21+force*4.)*profile.spread;
    const lift=(.50+this.rng())*(.40+speed*.060+force*3.8)*(1-.35*planing);
    const carry=speed*(mist?.30:.54)*(0.82+.33*this.rng());
    this.emit(x,this.ocean.heightAt(x,z)+.09,z,fx*carry+sx*side*outward,lift,fz*carry+sz*side*outward,
     mist?.17+this.rng()*.15:.045+this.rng()*.103,mist?.50:.90);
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
  for(let i=0;i<700;i++){
   const k=i*3;
   this.ages[i]+=dt;
   const remaining=1-this.ages[i]/this.lifetime[i];
   if(remaining<=0){this.alpha[i]=0;continue;}
   if(this.surfaceFoam[i]){
    this.positions[k]+=this.velocities[k]*dt;this.positions[k+2]+=this.velocities[k+2]*dt;
    this.positions[k+1]=this.ocean.heightAt(this.positions[k],this.positions[k+2])+.014;
    this.alpha[i]=remaining*.65;
    continue;
   }
   const mist=this.spraySize[i]>.16;
   this.velocities[k+1]-=(mist?4.1:9.81)*dt;
   for(let n=0;n<3;n++)this.positions[k+n]+=this.velocities[k+n]*dt;
   this.alpha[i]=remaining*(mist?.37:.85);
   if(this.velocities[k+1]<=0&&this.positions[k+1]<this.ocean.heightAt(this.positions[k],this.positions[k+2])-.07){
    // Larger falling drops kick up a smaller, short-lived splash on re-entry.
    const fall=-this.velocities[k+1];
    if(!this.rebound[i]&&!mist&&fall>1.3&&this.rng()<.46){
     const x=this.positions[k],z=this.positions[k+2],y=this.ocean.heightAt(x,z)+.018;
     const angle=this.rng()*Math.PI*2,spread=Math.min(2.6,fall*.36);
     this.emit(x,y,z,Math.cos(angle)*spread,Math.min(1.7,fall*.28),Math.sin(angle)*spread,.052,.42,true);
    }
    this.surfaceFoam[i]=1;
    this.velocities[k]*=.065;this.velocities[k+2]*=.065;this.velocities[k+1]=0;
    this.spraySize[i]=.10+this.rng()*.24;
    this.ages[i]=0;this.lifetime[i]=.26+this.rng()*.72;
    this.positions[k+1]=this.ocean.heightAt(this.positions[k],this.positions[k+2])+.014;
   }
  }
  for(const name of ['dropCenter','dropVelocity','opacity','spraySize','surfaceFoam'])this.drops.geometry.attributes[name].needsUpdate=true;
 }
}
