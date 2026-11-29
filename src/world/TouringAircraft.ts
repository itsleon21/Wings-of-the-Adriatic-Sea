import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dayCycleSeconds} from '../rendering/TimeOfDay.ts';
import {harborRoutePoint,mooringSites} from './Moorings.ts';

const services=[
 {id:'s56',ports:['harbor','hotel'],harborOffset:-72,harborStart:330,speed:30,cruiseSpeed:37,altitude:82,scale:1.24,waterline:.81},
 {id:'fba17',ports:['harbor','coral','pine'],harborOffset:62,harborStart:320,speed:32,cruiseSpeed:72,altitude:104,scale:1.52,waterline:1.08},
 {id:'parasol',ports:['harbor','town'],harborOffset:-12,harborStart:425,speed:30,cruiseSpeed:37,altitude:116,scale:1.37,waterline:.89},
] as const;
const turnRadius=20;
const runwayLength=850;
const smooth=T.MathUtils.smoothstep;

function runway(id:string,baseOffset:number,baseStart:number){
 const berth=harborRoutePoint(id,0,0),out=harborRoutePoint(id,0,100);
 const outward=new T.Vector3(out.x-berth.x,0,out.z-berth.z).normalize();
 if(id==='pine')outward.set(1,0,-.20).normalize();
 const across=new T.Vector3(outward.z,0,-outward.x);
 const start=id==='harbor'?baseStart:id==='pine'?100:165;
 const center=new T.Vector3(berth.x,0,berth.z).addScaledVector(outward,start)
  .addScaledVector(across,id==='harbor'?baseOffset:id==='pine'?-60:0);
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

const baseJetty=mooringSites.find(site=>site.id==='harbor')!;
const secondsPerHour=dayCycleSeconds/24;
const taxiSpeed=10;
const flatSea=()=>0;
const pineStopSeconds=2*secondsPerHour;
const taxiBerths=[[50,-48],[36,35],[62,35]] as const;

function taxiTrack(base:Runway,index:number,departing:boolean){
 const [along,side]=taxiBerths[index];
 const dock=new T.Vector3(baseJetty.shoreX+along*baseJetty.dx+side*baseJetty.dz,0,
  baseJetty.shoreZ+along*baseJetty.dz-side*baseJetty.dx);
 const runwayEnd=base.point(0,departing?-turnRadius:turnRadius);
 const runwayTangent=runwayEnd.clone().addScaledVector(base.outward,-75);
 const dockTangent=dock.clone().addScaledVector(base.outward,65);
 return departing?new T.CubicBezierCurve3(dock,dockTangent,runwayTangent,runwayEnd):
  new T.CubicBezierCurve3(runwayEnd,runwayTangent,dockTangent,dock);
}
function pineTaxiTracks(runway:Runway){
 const jetty=mooringSites.find(site=>site.id==='pine')!;
 // Use the opposite side from the player berth, close to the outer end of the deck.
 const dock=new T.Vector3(jetty.x-34*jetty.dz,0,jetty.z+34*jetty.dx);
 const arrival=runway.point(0,turnRadius),departure=runway.point(0,-turnRadius);
 return {
  inbound:new T.CubicBezierCurve3(arrival,arrival.clone().addScaledVector(runway.outward,-62),
   dock.clone().addScaledVector(runway.outward,45),dock),
  outbound:new T.CubicBezierCurve3(dock,dock.clone().addScaledVector(runway.outward,-38).addScaledVector(runway.across,-48),
   departure.clone().addScaledVector(runway.outward,-62),departure),
 };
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

export class TouringAircraft{
 readonly root=new T.Group();
 private planes=services.map((service,index)=>{
  const ports=service.ports.map(id=>runway(id,service.harborOffset,service.harborStart));
  const legs=ports.map((port,i)=>buildLeg(port,ports[(i+1)%ports.length]));
  const outboundTaxi=taxiTrack(ports[0],index,true),inboundTaxi=taxiTrack(ports[0],index,false);
  const pine=ports.find(port=>port.id==='pine');
  const pineTaxi=pine?pineTaxiTracks(pine):undefined;
  const group=new T.Group();
  group.name=service.id;
  group.scale.setScalar(service.scale);
  // The chart uses one line per corridor. The return from Coral branches via Pine.
  const chartLegs=legs.slice(0,ports.length===2?1:legs.length);
  const chartRoutes=chartLegs.map(leg=>[
   ...(leg.from.id==='pine'&&pineTaxi?pineTaxi.outbound.getSpacedPoints(10):[leg.from.point(0,-turnRadius)]),
   ...leg.cruise.getSpacedPoints(80),
   ...(leg.to.id==='pine'&&pineTaxi?pineTaxi.inbound.getSpacedPoints(10):[leg.to.point(0,turnRadius)]),
  ]);
  const cycleSeconds=(outboundTaxi.getLength()+inboundTaxi.getLength())/taxiSpeed+
   legs.reduce((sum,leg)=>sum+cruiseSeconds(leg.cruiseLength,service.speed,service.cruiseSpeed)+
    runwaySeconds(service.speed,1.05)+runwaySeconds(service.speed,1.11),0)+
   (legs.length-(pineTaxi?2:1))*Math.PI*turnRadius/5+
   (pineTaxi?pineStopSeconds+(pineTaxi.inbound.getLength()+pineTaxi.outbound.getLength())/taxiSpeed:0);
  return {service,group,legs,chartRoutes,cycleSeconds,outboundTaxi,inboundTaxi,pineTaxi,leg:0,distance:0,
   phase:'parked' as 'parked'|'outboundTaxi'|'flight'|'turn'|'pineStop'|'inboundTaxi'|'pineInbound'|'pineOutbound',
   stopRemaining:0,pitch:0,bank:0,yaw:NaN,rotor:0,closeDetail:false,near:[] as T.Object3D[],far:[] as T.Object3D[],props:[] as T.Object3D[]};
 });
 private readonly chartRoutes=this.planes.flatMap(p=>p.chartRoutes);
 private readonly direction=new T.Vector3();
 private readonly ahead=new T.Vector3();
 private readonly position=new T.Vector3();
 private clockInitialized=false;
 private warmingDetail?:boolean;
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
 async load(){await Promise.all(this.planes.map(async p=>{
  const {scene}=await new GLTFLoader().loadAsync(import.meta.env.BASE_URL+'models/traffic/'+p.service.id+'.glb');
  scene.traverse(o=>{if(o instanceof T.Mesh){o.receiveShadow=true;o.castShadow=true;}
   if(['AirframeNear','PropellerNear','CloseFittings'].includes(o.name)){p.near.push(o);o.visible=p.closeDetail;}
   if(o.name.endsWith('Far')){p.far.push(o);o.visible=!p.closeDetail;}
   if(o.name.startsWith('Propeller'))p.props.push(o);
  });p.group.add(scene);
 }));}
 update(dt:number,hour:number,waveHeight:(x:number,z:number)=>number=flatSea){
  // Initialize to the timetable when the game starts partway through a day.
  if(!this.clockInitialized&&dt>0){
   this.clockInitialized=true;
   const elapsed=(hour-6)*secondsPerHour;
   if(hour>=6&&hour<19){
    for(let t=0;t<elapsed;t+=.25){
     this.advance(Math.min(.25,elapsed-t),6+t/secondsPerHour,flatSea);
    }
   }
  }
  this.advance(dt,hour,waveHeight);
 }
 private advance(dt:number,hour:number,waveHeight:(x:number,z:number)=>number){
  const workSeconds=(19-hour)*secondsPerHour;
  for(const [index,plane] of this.planes.entries()){
   if(hour<6||hour>=19){
    // Explicit clock jumps also put the fleet in its overnight berths.
    if(plane.phase!=='parked')plane.yaw=NaN;
    plane.phase='parked';
    plane.leg=0;
    plane.distance=0;
    plane.rotor=0;
   }else if(dt>0&&plane.phase==='parked'&&hour>=6+index*.08&&workSeconds>plane.cycleSeconds+15){
    plane.phase='outboundTaxi';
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
    speed=taxiSpeed;
   }else if(plane.phase==='pineInbound'||plane.phase==='pineOutbound'||plane.phase==='pineStop'){
    const path=plane.phase==='pineOutbound'?plane.pineTaxi!.outbound:plane.pineTaxi!.inbound;
    const stopped=plane.phase==='pineStop';
    const t=stopped?1:d/path.getLength();
    path.getPointAt(t,this.position);
    path.getTangentAt(t,this.direction);
    speed=stopped?0:taxiSpeed;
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

   const afloat=1-smooth(lift,0,4);
   const {x,z}=this.position;
   if(afloat>0){
    const bow=waveHeight(x+this.direction.x*2,z+this.direction.z*2);
    const stern=waveHeight(x-this.direction.x*2,z-this.direction.z*2);
    this.position.y+=afloat*(bow+stern)*.5;
    pitch+=afloat*T.MathUtils.clamp((bow-stern)*.25,-.08,.08);
    const left=waveHeight(x+this.direction.z*3,z-this.direction.x*3);
    const right=waveHeight(x-this.direction.z*3,z+this.direction.x*3);
    bank+=afloat*T.MathUtils.clamp((right-left)/6,-.06,.06);
   }
   this.position.y+=plane.service.waterline+lift;
   plane.group.position.copy(this.position);
   const heading=Math.atan2(-this.direction.x,-this.direction.z);
   const blend=1-Math.exp(-dt*4);
   if(!Number.isFinite(plane.yaw))plane.yaw=heading;
   const delta=heading-plane.yaw;
   plane.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*blend;
   plane.pitch+=(pitch-plane.pitch)*blend;
   plane.bank+=(bank-plane.bank)*blend;
   plane.group.rotation.set(plane.pitch,plane.yaw,plane.bank,'YXZ');

   const flightPower=d<runwayLength ? .87 : d<arrivalStart ? .65 : .37;
   const power=plane.phase==='flight' ? flightPower : speed>0 ? .21 : 0;
   const rotorTarget=power>0?14+82*power:0;
   plane.rotor+=(rotorTarget-plane.rotor)*(1-Math.exp(-dt*1.7));
   for(const prop of plane.props)prop.rotation.z+=dt*plane.rotor;
   if(plane.phase==='outboundTaxi'||plane.phase==='inboundTaxi'){
    const departing=plane.phase==='outboundTaxi';
    const length=(departing?plane.outboundTaxi:plane.inboundTaxi).getLength();
    plane.distance=Math.min(length,d+speed*dt);
    if(d>=length){plane.phase=departing?'flight':'parked';plane.leg=0;plane.distance=0;}
   }else if(plane.phase==='pineInbound'||plane.phase==='pineOutbound'){
    const departing=plane.phase==='pineOutbound';
    const length=(departing?plane.pineTaxi!.outbound:plane.pineTaxi!.inbound).getLength();
    plane.distance=Math.min(length,d+speed*dt);
    if(d>=length){
     plane.distance=0;
     if(departing){plane.leg++;plane.phase='flight';}
     else{plane.phase='pineStop';plane.stopRemaining=pineStopSeconds;}
    }
   }else if(plane.phase==='pineStop'){
    plane.stopRemaining-=dt;
    if(plane.stopRemaining<=0)plane.phase='pineOutbound';
   }else if(plane.phase==='turn'){
    const length=Math.PI*turnRadius;
    plane.distance=Math.min(length,d+speed*dt);
    if(d>=length){plane.leg++;plane.distance=0;plane.phase='flight';}
   }else if(plane.phase==='flight'){
    plane.distance=Math.min(end,d+speed*dt);
    if(d>=end){
     plane.distance=0;
     if(leg.to.id==='harbor')plane.phase='inboundTaxi';
     else if(leg.to.id==='pine')plane.phase='pineInbound';
     else plane.phase='turn';
    }
   }

  }
 }
 warmLOD(detail:boolean){this.warmingDetail=detail;this.view(this.position);}
 endWarmup(){this.warmingDetail=undefined;}
 view(eye:T.Vector3){
  for(const plane of this.planes){
   const distance=plane.group.position.distanceToSquared(eye);
   const warming=this.warmingDetail;
   plane.group.visible=warming!==undefined||distance<4000**2;
   const threshold=(plane.closeDetail?265:205)*plane.group.scale.x;
   if(warming===undefined)plane.closeDetail=distance<threshold**2;
   const detail=warming??plane.closeDetail;
   for(const node of plane.near)node.visible=detail;
   for(const node of plane.far)node.visible=!detail;
  }
 }
}
