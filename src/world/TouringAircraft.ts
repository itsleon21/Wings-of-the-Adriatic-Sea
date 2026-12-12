import {prepareAircraftMeshes} from '../rendering/AircraftSurface.ts';
import {createPropellerDisc,type PropellerLight} from '../aircraft/PropellerDisc.ts';
import {propellerBlur,propellerVisualAdvance} from '../aircraft/PropellerDynamics.ts';
import {safeShipWater} from './HarborNavigation.ts';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dayCycleSeconds} from '../rendering/TimeOfDay.ts';
import {harborRoutePoint,mooringSites} from './Moorings.ts';

import {boatplaneHulls} from './HullContact.ts';

const services=[
 {id:'s56',ports:['harbor','hotel'],harborOffset:-72,harborStart:330,speed:30,cruiseSpeed:37,altitude:82,scale:1.24,waterline:boatplaneHulls.s56.waterline*1.24},
 {id:'fba17',ports:['harbor','coral','pine'],harborOffset:62,harborStart:320,speed:32,cruiseSpeed:72,altitude:104,scale:1.52,waterline:boatplaneHulls.fba17.waterline*1.52},
 {id:'parasol',ports:['harbor','town'],harborOffset:-12,harborStart:425,speed:30,cruiseSpeed:37,altitude:116,scale:1.37,waterline:boatplaneHulls.parasol.waterline*1.37},
] as const;
const turnRadius=20;
const runwayLength=850;
const smooth=T.MathUtils.smoothstep;

function runway(id:string,baseOffset:number,baseStart:number,offset=0,advance=0){
 const berth=harborRoutePoint(id,0,0),out=harborRoutePoint(id,0,100);
 const outward=new T.Vector3(out.x-berth.x,0,out.z-berth.z).normalize();
 const across=new T.Vector3(outward.z,0,-outward.x);
 const start=id==='harbor'?baseStart:id==='pine'?100:165;
 const center=new T.Vector3(berth.x,0,berth.z).addScaledVector(outward,start+advance)
  .addScaledVector(across,offset+(id==='harbor'?baseOffset:id==='pine'?-40:0));
 const point=(distance:number,offset:number)=>center.clone().addScaledVector(outward,distance).addScaledVector(across,offset);
 return {id,outward,across,point};
}
type Runway=ReturnType<typeof runway>;

function buildLeg(from:Runway,to:Runway){
 const departure=from.point(runwayLength,-turnRadius),arrival=to.point(runwayLength,turnRadius);
 const reach=Math.min(1100,departure.distanceTo(arrival)*.24);
 const cruise=new T.CubicBezierCurve3(departure,departure.clone().addScaledVector(from.outward,reach),
  arrival.clone().addScaledVector(to.outward,reach),arrival);
 cruise.arcLengthDivisions=600;
 return {from,to,cruise,cruiseLength:cruise.getLength()};
}


const secondsPerHour=dayCycleSeconds/24;
const trafficStep=1/60;
const taxiSpeed=10;
const flatSea=()=>0;
type WaveHeight=(x:number,z:number,secondsBehind:number)=>number;
const stopMinutes=30;
const stopSeconds=stopMinutes*secondsPerHour/60;
const taxiBerths=[[50,-48],[36,35],[62,35]] as const;

// Fit both approaches together so the parked heading also leads into departure.
function dockTracks(runway:Runway,index=0){
 const jetty=mooringSites.find(site=>site.id===runway.id)!;
 const base=runway.id==='harbor';
 const [along,side]=base?taxiBerths[index]:runway.id==='pine'?[jetty.length+20,-30]:[jetty.length,-34];
 const arrival=runway.point(0,turnRadius),departure=runway.point(0,-turnRadius);
 for(const shift of [0,12,25,40,60,85]){
  const dock=new T.Vector3(jetty.shoreX+(along+shift)*jetty.dx+side*jetty.dz,0,
   jetty.shoreZ+(along+shift)*jetty.dz-side*jetty.dx);
  for(const angle of [0,180,45,-45,90,-90,135,-135]){
   const tangent=new T.Vector3(jetty.dx,0,jetty.dz).applyAxisAngle(new T.Vector3(0,1,0),angle*Math.PI/180);
   for(const reach of [45,75,110,150]){
    const inbound=new T.CubicBezierCurve3(arrival,arrival.clone().addScaledVector(runway.outward,-reach),dock.clone().addScaledVector(tangent,-reach),dock);
    const outbound=new T.CubicBezierCurve3(dock,dock.clone().addScaledVector(tangent,reach),departure.clone().addScaledVector(runway.outward,-reach),departure);
    if([inbound,outbound].every(path=>path.getSpacedPoints(Math.ceil(path.getLength()/4)).every(p=>safeShipWater(p.x,p.z,13))))return {inbound,outbound};
   }
  }
 }
 return undefined;
}
function taxiPace(path:T.CubicBezierCurve3,d:number,departing:boolean){
 const length=path.getLength(),t=Math.min(1,d/length);
 const span=Math.min(6,length-d);
 const bend=span>.1?path.getTangentAt(t).angleTo(path.getTangentAt(Math.min(1,(d+span)/length)))/span:0;
 const berthDistance=departing?d:length-d;
 return Math.min(taxiSpeed,Math.sqrt(2+3.2*Math.max(0,berthDistance)),.30/Math.max(.001,bend));
}
function taxiSeconds(path:T.CubicBezierCurve3,departing:boolean){
 const length=path.getLength(),count=Math.ceil(length/2),step=length/count;
 let total=0;
 for(let i=0;i<count;i++)total+=step/taxiPace(path,(i+.5)*step,departing);
 return total;
}
function runwaySeconds(speed:number,acceleration:number){
 const accelerationDistance=(speed*speed-25)/(2*acceleration);
 return (speed-5)/acceleration+(runwayLength-accelerationDistance)/speed;
}

function cruiseSpeedAt(distance:number,length:number,runwaySpeed:number,cruiseSpeed:number){
 return T.MathUtils.lerp(runwaySpeed,cruiseSpeed,smooth(Math.min(distance,length-distance),0,350));
}
function cruiseSeconds(length:number,runwaySpeed:number,cruiseSpeed:number){
 const intervals=Math.ceil(length/25),step=length/intervals;
 let seconds=0;
 for(let i=0;i<intervals;i++)seconds+=step/cruiseSpeedAt((i+.5)*step,length,runwaySpeed,cruiseSpeed);
 return seconds;
}

export interface TouringChart{
 aircraft:readonly {position:{x:number;z:number};rotation:{y:number}}[];
 routes:readonly (readonly {x:number;z:number}[])[];
}

interface TouringPropeller{
 pivot:T.Object3D;
 restAngle:number;
 blades:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
 disc:ReturnType<typeof createPropellerDisc>;
}

export class TouringAircraft{
 readonly root=new T.Group();
 readonly skySpecular={value:1};
 private planes=services.map((service,index)=>{
  const stops=service.ports.map(id=>{
   for(const advance of [0,100,200,350])for(const offset of [0,-60,60,-120,120,-200,200]){
    const port=runway(id,service.harborOffset,service.harborStart,offset,advance);
    if(![-turnRadius,turnRadius].every(side=>Array.from({length:71},(_,i)=>port.point(i*5,side)).every(p=>safeShipWater(p.x,p.z,13))))continue;
    const tracks=dockTracks(port,index);
    if(tracks)return {port,tracks};
   }
   throw new Error('No clear flying boat runway: '+id+' '+index);
  });
  const ports=stops.map(stop=>stop.port);
  const legs=ports.map((port,i)=>buildLeg(port,ports[(i+1)%ports.length]));
  const {outbound:outboundTaxi,inbound:inboundTaxi}=stops[0].tracks;
  const docks=new Map(stops.slice(1).map(({port,tracks})=>[port.id,tracks]));
  const group=new T.Group();
  group.name=service.id;
  group.userData.hullContact=boatplaneHulls[service.id];
  group.scale.setScalar(service.scale);
  group.rotation.order='YXZ';
  // The chart uses one line per corridor. The return from Coral branches via Pine.
  const chartLegs=legs.slice(0,ports.length===2?1:legs.length);
  const chartRoutes=chartLegs.map(leg=>[
   ...(docks.has(leg.from.id)?docks.get(leg.from.id)!.outbound.getSpacedPoints(10):[leg.from.point(0,-turnRadius)]),
   ...leg.cruise.getSpacedPoints(80),
   ...(docks.has(leg.to.id)?docks.get(leg.to.id)!.inbound.getSpacedPoints(10):[leg.to.point(0,turnRadius)]),
  ]);
  const cycleSeconds=taxiSeconds(outboundTaxi,true)+taxiSeconds(inboundTaxi,false)+
   legs.reduce((sum,leg)=>sum+cruiseSeconds(leg.cruiseLength,service.speed,service.cruiseSpeed)+
    runwaySeconds(service.speed,1.05)+runwaySeconds(service.speed,1.11),0)+
   [...docks.values()].reduce((sum,dock)=>sum+stopSeconds+taxiSeconds(dock.inbound,false)+taxiSeconds(dock.outbound,true),0);
  return {service,group,legs,chartRoutes,cycleSeconds,outboundTaxi,inboundTaxi,docks,leg:0,distance:0,
   phase:'parked' as 'parked'|'outboundTaxi'|'flight'|'turn'|'dockStop'|'inboundTaxi'|'dockInbound'|'dockOutbound',
   stopRemaining:0,speed:0,pitch:0,bank:0,yaw:NaN,rotor:0,rotorAngle:0,closeDetail:false,closeFittings:false,
   position:new T.Vector3(),previousPosition:new T.Vector3(),
   orientation:new T.Quaternion(),previousOrientation:new T.Quaternion(),
   near:[] as T.Object3D[],far:[] as T.Object3D[],fittings:undefined as T.Object3D|undefined,props:[] as TouringPropeller[]};
 });
 private readonly chartRoutes=this.planes.flatMap(p=>p.chartRoutes);
 private readonly direction=new T.Vector3();
 private readonly ahead=new T.Vector3();
 private readonly position=new T.Vector3();
 private readonly attitude=new T.Euler(0,0,0,'YXZ');
 private clockInitialized=false;
 private lastOnDuty?:boolean;
 private pendingTime=0;
 private frameInterval=trafficStep;
 private warmingDetail?:boolean;
 get escortService(){
  const plane=this.planes[0];
  return {group:plane.group,airborne:plane.phase==='flight'&&plane.group.position.y>45,speed:plane.speed};
 }
 get escortBoat(){
  const escort=this.planes[0];
  return escort.phase==='flight'?escort.group:undefined;
 }
 get chart():TouringChart{return {aircraft:this.root.children,routes:this.chartRoutes};}
 constructor(){
  this.root.name='Inter-island flying boats';
  this.root.add(...this.planes.map(p=>p.group));
  this.update(0,0);
 }
 async load(){await Promise.all(this.planes.map(async plane=>{
  const {scene}=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/traffic/'+plane.service.id+'.glb');
  this.installModel(plane,scene);
 }));}
 private installModel(plane:(typeof this.planes)[number],scene:T.Group){
  prepareAircraftMeshes(scene,false,4,this.skySpecular);
  plane.fittings=scene.getObjectByName('CloseFittings');
  if(plane.fittings)plane.fittings.visible=plane.closeFittings;
  for(const [suffix,nodes] of [['Near',plane.near],['Far',plane.far]] as const){
   const names=['Airframe'+suffix,'Propeller'+suffix];
   for(const name of names){
    const node=scene.getObjectByName(name);
    if(!node)continue;
    nodes.push(node);node.visible=plane.closeDetail===(suffix==='Near');
   }
   // GLTFLoader names the component meshes after the shaft. Rotate just its authored node.
   const pivot=scene.getObjectByName('Propeller'+suffix);
   if(!pivot)continue;
   const blades:TouringPropeller['blades']=[];
   pivot.traverse(part=>{
    if(!(part instanceof T.Mesh)||!(part.material instanceof T.MeshStandardMaterial)||
       part.material.name!=='Spruce and laminated propeller')return;
    blades.push(part);
   });
   const disc=createPropellerDisc(plane.service.id==='fba17'?1.04:.98,0x8a745b,blades.length);
   pivot.add(disc);
   plane.props.push({pivot,restAngle:pivot.rotation.z,blades,disc});
  }
  plane.group.add(scene);
 }
 update(dt:number,hour:number,waveHeight:WaveHeight=flatSea,frameInterval=dt){
  const onDuty=hour>=6&&hour<19;
  let sync=onDuty!==this.lastOnDuty;
  if(dt===0&&!sync)return;
  this.lastOnDuty=onDuty;
  if(dt>0)this.frameInterval+=(frameInterval-this.frameInterval)*(-Math.expm1(-dt*12));
  // Initialize to the timetable when the game starts partway through a day.
  if(!this.clockInitialized&&dt>0){
   this.clockInitialized=true;
   sync=true;
   const elapsed=(hour-6)*secondsPerHour;
   if(onDuty){
    for(let t=0;t<elapsed;t+=.25){
     this.advance(Math.min(.25,elapsed-t),6+t/secondsPerHour,flatSea);
    }
   }
  }
  if(sync){
   this.pendingTime=0;
   this.advance(0,hour,waveHeight);
   for(const plane of this.planes)this.savePreviousPose(plane);
  }
  // The camera and player already use sub-frame poses. A variable step leaves
  // touring aircraft one render interval behind, so their relative motion
  // jumps whenever frame time changes.
  this.pendingTime+=dt;
  while(this.pendingTime>=trafficStep-1e-8){
   this.pendingTime=Math.max(0,this.pendingTime-trafficStep);
   for(const plane of this.planes)this.savePreviousPose(plane);
   this.advance(trafficStep,hour,waveHeight,this.pendingTime);
  }
  const alpha=this.pendingTime/trafficStep;
  for(const plane of this.planes){
   plane.rotorAngle=(plane.rotorAngle+propellerVisualAdvance(plane.rotor,dt,this.frameInterval,2))%(Math.PI*2);
   plane.group.position.lerpVectors(plane.previousPosition,plane.position,alpha);
   plane.group.quaternion.slerpQuaternions(plane.previousOrientation,plane.orientation,alpha);
  }
 }
 private savePreviousPose(plane:(typeof this.planes)[number]){
  plane.previousPosition.copy(plane.position);
  plane.previousOrientation.copy(plane.orientation);
 }
 private advance(dt:number,hour:number,waveHeight:WaveHeight,secondsBehind=0){
  const workSeconds=(19-hour)*secondsPerHour;
  for(const [index,plane] of this.planes.entries()){
   if(hour<6||hour>=19){
    // Explicit clock jumps also put the fleet in its overnight berths.
    if(plane.phase!=='parked')plane.yaw=NaN;
    plane.phase='parked';
    plane.leg=0;
    plane.distance=0;
    plane.rotor=0;
   }else if(dt>0&&plane.phase==='parked'){
    plane.stopRemaining=Math.max(0,plane.stopRemaining-dt);
    if(plane.stopRemaining<=1e-8&&hour>=6+index*.08&&workSeconds>plane.cycleSeconds+5){
     plane.phase='outboundTaxi';
    }
   }
   const leg=plane.legs[plane.leg];
   const arrivalStart=runwayLength+leg.cruiseLength;
   const end=arrivalStart+runwayLength;
   const d=plane.distance;
   let lift=0,pitch=0,bank=0,speed=5;
   if(plane.phase==='parked'){
    plane.inboundTaxi.getPointAt(1,this.position);
    plane.inboundTaxi.getTangentAt(1,this.direction);
    speed=0;
   }else if(plane.phase==='outboundTaxi'||plane.phase==='inboundTaxi'){
    const path=plane.phase==='outboundTaxi'?plane.outboundTaxi:plane.inboundTaxi;
    const t=d/path.getLength();
    path.getPointAt(t,this.position);
    path.getTangentAt(t,this.direction);
    speed=taxiPace(path,d,plane.phase==='outboundTaxi');
   }else if(plane.phase==='dockInbound'||plane.phase==='dockOutbound'||plane.phase==='dockStop'){
    const path=plane.phase==='dockOutbound'?plane.docks.get(leg.to.id)!.outbound:plane.docks.get(leg.to.id)!.inbound;
    const stopped=plane.phase==='dockStop';
    const t=stopped?1:d/path.getLength();
    path.getPointAt(t,this.position);
    path.getTangentAt(t,this.direction);
    speed=stopped?0:taxiPace(path,d,plane.phase==='dockOutbound');
   }else if(plane.phase==='turn'){
    const angle=d/turnRadius;
    this.position.copy(leg.to.point(-turnRadius*Math.sin(angle),turnRadius*Math.cos(angle)));
    this.direction.copy(leg.to.outward).multiplyScalar(-Math.cos(angle));
    this.direction.addScaledVector(leg.to.across,-Math.sin(angle));
   }else if(d<runwayLength){
    this.position.copy(leg.from.point(d,-turnRadius));
    this.direction.copy(leg.from.outward);
    speed=Math.min(plane.service.speed,Math.sqrt(25+2*1.05*d));
    lift=(plane.service.altitude-plane.service.waterline)*smooth(d,240,runwayLength);
    pitch=.18*smooth(d,185,315)*(1-smooth(d,415,runwayLength-90));
   }else if(d<arrivalStart){
    const t=(d-runwayLength)/leg.cruiseLength;
    leg.cruise.getPointAt(t,this.position);
    leg.cruise.getTangentAt(t,this.direction);
    leg.cruise.getTangentAt(Math.min(1,t+35/leg.cruiseLength),this.ahead);
    const turn=this.direction.z*this.ahead.x-this.direction.x*this.ahead.z;
    const bankBlend=smooth(d-runwayLength,0,95)*smooth(arrivalStart-d,0,145);
    speed=cruiseSpeedAt(d-runwayLength,leg.cruiseLength,plane.service.speed,plane.service.cruiseSpeed);
    lift=plane.service.altitude-plane.service.waterline;
    pitch=.018*Math.sin(d*.009)*bankBlend;
    bank=bankBlend*T.MathUtils.clamp(Math.atan2(turn*speed*speed,35*9.81),-.34,.34);
   }else{
    const remaining=end-d;
    this.position.copy(leg.to.point(remaining,turnRadius));
    this.direction.copy(leg.to.outward).negate();
    speed=Math.min(plane.service.speed,Math.sqrt(25+2*1.11*remaining));
    lift=(plane.service.altitude-plane.service.waterline)*smooth(remaining,265,runwayLength);
    const flare=smooth(remaining,205,265)*(1-smooth(remaining,330,435));
    pitch=.12*flare-.10*smooth(remaining,310,475)*(1-smooth(remaining,650,runwayLength));
   }

   plane.speed=speed;
   const afloat=1-smooth(lift,0,4);
   const {x,z}=this.position;
   if(afloat>0){
    const bow=waveHeight(x+this.direction.x*2,z+this.direction.z*2,secondsBehind);
    const stern=waveHeight(x-this.direction.x*2,z-this.direction.z*2,secondsBehind);
    this.position.y+=afloat*(bow+stern)*.5;
    pitch+=afloat*T.MathUtils.clamp((bow-stern)*.25,-.08,.08);
    const left=waveHeight(x+this.direction.z*3,z-this.direction.x*3,secondsBehind);
    const right=waveHeight(x-this.direction.z*3,z+this.direction.x*3,secondsBehind);
    bank+=afloat*T.MathUtils.clamp((right-left)/6,-.06,.06);
   }
   const draft=boatplaneHulls[plane.service.id].draft*plane.service.scale;
   const planing=smooth(speed,11,23);
   this.position.y+=plane.service.waterline+lift+afloat*draft*.60*planing;
   plane.group.userData.wetContact=1-smooth(lift,0,draft*(1-.60*planing));
   plane.position.copy(this.position);
   const heading=Math.atan2(-this.direction.x,-this.direction.z);
   const blend=1-Math.exp(-dt*4);
   if(!Number.isFinite(plane.yaw))plane.yaw=heading;
   const delta=heading-plane.yaw;
   const rate=afloat>.5?.32:.19;
   plane.yaw+=T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta))*blend,-rate*dt,rate*dt);
   plane.pitch+=(pitch-plane.pitch)*blend;
   plane.bank+=(bank-plane.bank)*blend;
   plane.orientation.setFromEuler(this.attitude.set(plane.pitch,plane.yaw,plane.bank));

   const flightPower=d<runwayLength ? .87 : d<arrivalStart ? .65 : .37;
   const power=plane.phase==='flight' ? flightPower : speed>0 ? .21 : 0;
   const rotorTarget=power>0?14+82*power:0;
   plane.rotor+=(rotorTarget-plane.rotor)*(1-Math.exp(-dt*1.7));
   if(dt===0)continue;
   if(plane.phase==='outboundTaxi'||plane.phase==='inboundTaxi'){
    const departing=plane.phase==='outboundTaxi';
    const length=(departing?plane.outboundTaxi:plane.inboundTaxi).getLength();
    plane.distance=Math.min(length,d+speed*dt);
    if(d>=length){if(!departing)plane.stopRemaining=stopSeconds;plane.phase=departing?'flight':'parked';plane.leg=0;plane.distance=0;}
   }else if(plane.phase==='dockInbound'||plane.phase==='dockOutbound'){
    const departing=plane.phase==='dockOutbound';
    const length=(departing?plane.docks.get(leg.to.id)!.outbound:plane.docks.get(leg.to.id)!.inbound).getLength();
    plane.distance=Math.min(length,d+speed*dt);
    if(d>=length){
     plane.distance=0;
     if(departing){plane.leg++;plane.phase='flight';}
     else{plane.phase='dockStop';plane.stopRemaining=stopSeconds;}
    }
   }else if(plane.phase==='dockStop'){
    plane.stopRemaining-=dt;
    if(plane.stopRemaining<=1e-8)plane.phase='dockOutbound';
   }else if(plane.phase==='turn'){
    const length=Math.PI*turnRadius;
    plane.distance=Math.min(length,d+speed*dt);
    if(d>=length){plane.leg++;plane.distance=0;plane.phase='flight';}
   }else if(plane.phase==='flight'){
    plane.distance=Math.min(end,d+speed*dt);
    if(d>=end){
     plane.distance=0;
     if(leg.to.id==='harbor')plane.phase='inboundTaxi';
     else plane.phase='dockInbound';
    }
   }

  }
 }
 setPropellerLight(light:PropellerLight){
  for(const plane of this.planes)for(const {disc} of plane.props)disc.material.uniforms.propLight.value=light;
 }
 warmLOD(detail:boolean){this.warmingDetail=detail;this.view(this.position);}
 endWarmup(){this.warmingDetail=undefined;}
 view(eye:T.Vector3){
  for(const plane of this.planes){
   const distance=plane.group.position.distanceToSquared(eye);
   const warming=this.warmingDetail;
   plane.group.visible=warming!==undefined||distance<4000**2;
   const threshold=(plane.closeDetail?410:320)*plane.group.scale.x;
   const fittingsThreshold=(plane.closeFittings?155:110)*plane.group.scale.x;
   if(warming===undefined){
    plane.closeDetail=distance<threshold**2;
    plane.closeFittings=distance<fittingsThreshold**2;
   }
   const detail=warming??plane.closeDetail;
   for(const node of plane.near)node.visible=detail;
   for(const node of plane.far)node.visible=!detail;
   // Expensive rigging and engine fittings become visible after the airframe LOD.
   if(plane.fittings)plane.fittings.visible=warming??plane.closeFittings;
   const blur=propellerBlur(plane.rotor,Math.max(this.frameInterval,1/48),2);
   for(const {pivot,restAngle,blades,disc} of plane.props){
    pivot.rotation.z=restAngle+plane.rotorAngle;
    disc.material.uniforms.amount.value=blur*.55;
    disc.visible=warming!==undefined||blur>.001;
    for(const blade of blades){
     blade.castShadow=blur<.5;
    }
   }
  }
 }
}
