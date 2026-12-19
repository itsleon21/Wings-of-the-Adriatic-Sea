import {islandDay} from './IslandDay.ts';
import {flightLane} from './FlightLanes.ts';
import {inRaceDeparture} from '../race/RaceManager.ts';
import {clearShipPassage,prepareNightBerths,routeToNightBerth,wantsNightMooring} from './HarborNavigation.ts';
import {waterfrontPoint,inTakeoffChannel} from './IslandDetails.ts';
import {mooringSites} from './Moorings.ts';
import {buildVessel,trimVesselSails,setVesselSailNightness,setVesselPose,offshoreVesselScale,docksideVesselScale} from './VesselModel.ts';
import * as T from 'three';
import {islands,hotelIsland,northCoast,allLandforms,harborRunway,terrainHeight,bayProfile,random,townPoint,townLocal,terrainRadii,coveLocal} from './WorldConfig.ts';
import type {IslandDefinition} from './WorldConfig.ts';
const step=120,size=101,origin=-6000;
const base=islands[0],town=islands[1];
type NightBerth=NonNullable<ReturnType<typeof routeToNightBerth>>;
type NightVoyage=NightBerth&{progress:number};

const townApproach=townPoint(town,town.x-70,town.z+town.rz*bayProfile(town).offset+235);
export const bayShuttleEndpoints=[new T.Vector3(base.x-base.rz*bayProfile(base).offset-159,0,base.z-210),new T.Vector3(townApproach.x+180,0,townApproach.z+190)] as const;
/** Seeded personal tracks keep traffic inside the bay-to-bay corridor without a queue of identical lines. */
export function bayShuttleCurve(seed:number){
 const rng=random(seed),[a,b]=bayShuttleEndpoints,forward=b.clone().sub(a),normal=new T.Vector3(-forward.z,0,forward.x).normalize();
 for(let attempt=0;attempt<40;attempt++){
  const start=a.clone().addScaledVector(normal,(rng()-.5)*15),end=b.clone().addScaledVector(normal,(rng()-.5)*20),c1=start.clone().addScaledVector(forward,.27+rng()*.10).addScaledVector(normal,(rng()-.5)*250),c2=end.clone().addScaledVector(forward,-.27-rng()*.10).addScaledVector(normal,(rng()-.5)*250),curve=new T.CubicBezierCurve3(start,c1,c2,end);
  if(Array.from({length:241},(_,i)=>curve.getPoint(i/240)).every(p=>!flightLane(p.x,p.z)&&allLandforms.every(d=>[-24,24].every(dx=>[-24,24].every(dz=>terrainHeight(d,p.x+dx,p.z+dz)<-3)))))return curve;
 }
 throw Error('No safe varied bay shuttle track');
}

// Curved open-water excursions, with complete hull-clearance sampling.
export function roamingSeaCurve(seed:number){
 const rng=random(seed);
 for(let attempt=0;attempt<250;attempt++){
  const cx=(rng()-.5)*10000,cz=(rng()-.5)*10000,rx=240+rng()*520,rz=200+rng()*480;
  const points=Array.from({length:9},(_,i)=>{const a=i/8*Math.PI*2;return new T.Vector3(cx+Math.cos(a)*rx,0,cz+Math.sin(a)*rz);});
  const curve=new T.CatmullRomCurve3(points,true,'centripetal');
  if(Array.from({length:121},(_,i)=>curve.getPointAt(i/120)).every(p=>trafficWater(p.x,p.z)&&allLandforms.every(d=>[-30,30].every(dx=>[-30,30].every(dz=>terrainHeight(d,p.x+dx,p.z+dz)<-3)))))return curve;
 }throw Error('No open-water excursion');
}
export function inBayShuttleLane(x:number,z:number){const [a,b]=bayShuttleEndpoints,dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(x-a.x-t*dx,z-a.z-t*dz)<72;}
/** Offshore service routes exclude the secret cove, reefs and the base takeoff lane. */
export function trafficWater(x:number,z:number){
 if(flightLane(x,z)||Math.abs(x)>5900||Math.abs(z)>5900)return false;
 if(inBayShuttleLane(x,z))return allLandforms.every(d=>[-24,24].every(dx=>[-24,24].every(dz=>terrainHeight(d,x+dx,z+dz)<-3)));
 if(Math.abs(x-harborRunway.x)<280&&z>harborRunway.z-180&&z<harborRunway.z+1700)return false;
 return allLandforms.every(d=>d.id===northCoast.id
  ? [-35,0,35].every(dx=>terrainHeight(d,x+dx,z-45)<-4)&&terrainHeight(d,x,z)<-5
  : trafficIslandClearance(d,x,z));
}
function trafficIslandClearance(d:(typeof islands)[number],x:number,z:number){
 const p=d.id==='town'?townLocal(d,x,z):d.id==='cove'?coveLocal(d,x,z):{x,z};
 return Math.hypot((p.x-d.x)/(d.rx*1.6+100),(p.z-d.z)/(d.rz*1.6+100))>(d.id==='cove'?1.35:1);
}
function route(a:T.Vector3,b:T.Vector3){
 const key=(x:number,z:number)=>z*size+x,cell=(p:T.Vector3)=>[Math.round((p.x-origin)/step),Math.round((p.z-origin)/step)],start=cell(a),end=cell(b),from=new Int32Array(size*size).fill(-1),queue=[key(start[0],start[1])],goal=key(end[0],end[1]);from[queue[0]]=queue[0];
 for(let i=0;i<queue.length&&from[goal]<0;i++){const id=queue[i],x=id%size,z=Math.floor(id/size);for(const [dx,dz] of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){const nx=x+dx,nz=z+dz,n=key(nx,nz);if(nx<0||nz<0||nx>=size||nz>=size||from[n]>=0||!trafficWater(origin+nx*step,origin+nz*step)||[.25,.5,.75].some(t=>flightLane(origin+(x+t*dx)*step,origin+(z+t*dz)*step)))continue;if(dx&&dz&&(!trafficWater(origin+x*step,origin+nz*step)||!trafficWater(origin+nx*step,origin+z*step)))continue;from[n]=id;queue.push(n);}}
 if(from[goal]<0)throw Error('Missing safe sea traffic route');const points:T.Vector3[]=[];let id=goal;while(true){points.push(new T.Vector3(origin+(id%size)*step,0,origin+Math.floor(id/size)*step));if(from[id]===id)break;id=from[id];}points.reverse();return new T.CatmullRomCurve3(points,false,'centripetal');
}
export function vesselIslandScale(from:string,to:string){
 const ports=[...islands,hotelIsland],a=ports.find(d=>d.id===from)!,b=ports.find(d=>d.id===to)!;
 const small=Math.sqrt(Math.min(a.rx*a.rz,b.rx*b.rz));
 return T.MathUtils.clamp(.66+small/1200,.72,1.10);
}
export const trafficSchedule=[
 ['harbor','town',9],['harbor','hotel',2],['harbor','pine',1],['town','lighthouse',1],
 ['town','coral',1],['coral','hotel',2],['pine','lighthouse',1],['pine','coral',1],['hotel','lighthouse',1],
] as const;
let cachedRoutes:{from:string;to:string;curve:T.Curve<T.Vector3>;count:number;direct:boolean}[]|undefined;
export function buildTrafficRoutes(){
 if(cachedRoutes)return cachedRoutes;
 const ports=[...islands,hotelIsland].filter(d=>d.id!=='cove').map(d=>({id:d.id,point:new T.Vector3(d.x-d.rx*1.6-250,0,d.z)}));
 return cachedRoutes=trafficSchedule.map(([from,to,count])=>{
  const direct=from==='harbor'&&to==='town';
  return{from,to,count,direct,curve:direct?new T.LineCurve3(...bayShuttleEndpoints):route(ports.find(p=>p.id===from)!.point,ports.find(p=>p.id===to)!.point)};
 });
}
let cachedAnchorages:{island:string;x:number;z:number;heading:number}[]|undefined;
export function harborVesselSites(){if(cachedAnchorages)return cachedAnchorages;const sites:{island:string;x:number;z:number;heading:number}[]=[];for(const d of islands.filter(d=>d.id==='harbor'||d.id==='town')){const chosen:typeof sites=[];for(let i=0;i<320&&chosen.length<3;i++){const a=-3.0+(i%80)/80*2.85,p=waterfrontPoint(d,a,-65-Math.floor(i/80)*30);
 if(flightLane(p.x,p.z)||inTakeoffChannel(d,p.x,p.z,45)||mooringSites.some(m=>Math.hypot(m.berth.x-p.x,m.berth.z-p.z)<90)||chosen.some(s=>Math.hypot(s.x-p.x,s.z-p.z)<85))continue;
 if(![-25,0,25].every(dx=>[-25,0,25].every(dz=>terrainHeight(d,p.x+dx,p.z+dz)<-2)))continue;
 chosen.push({island:d.id,x:p.x,z:p.z,heading:Math.atan2(-p.nx,-p.nz)});
 }if(chosen.length!==3)throw new Error('Insufficient safe harbour anchorages: '+d.id);sites.push(...chosen);}return cachedAnchorages=sites;}

/** Small harbour shuttles use a side corridor, not the aircraft's straight-in approach. */
export function localTrafficRoutes(){return mooringSites.map((site,index)=>{
 for(const lateral of [150,220,300,400,550])for(const side of [-1,1])for(const outward of [100,200,350,500]){
  const point=(t:number)=>new T.Vector3(site.x+site.dz*lateral*side+site.dx*(outward+t*260),0,site.z-site.dx*lateral*side+site.dz*(outward+t*260));
  const samples=Array.from({length:25},(_,i)=>point(i/24));
  if(samples.every(p=>!flightLane(p.x,p.z)&&Math.abs(p.x)<5900&&Math.abs(p.z)<5900&&allLandforms.every(d=>terrainHeight(d,p.x,p.z)<-3&&!inTakeoffChannel(d,p.x,p.z,65))&&mooringSites.every(m=>{const dx=p.x-m.berth.x,dz=p.z-m.berth.z;return Math.hypot(dx,dz)>130&&!(Math.abs(dx*m.dz-dz*m.dx)<110&&dx*m.dx+dz*m.dz>-80&&dx*m.dx+dz*m.dz<600);})))return{island:site.id,curve:new T.LineCurve3(point(0),point(1)),phase:(index*.381)%1};
 }
 throw new Error('No clear harbour service lane: '+site.id);
});}

function crossesStartingLane(curve:T.Curve<T.Vector3>){
 const steps=Math.max(1,Math.ceil(curve.getLength()/45));
 // Includes hull length, traffic lane offset and half the sample interval.
 for(let i=0;i<=steps;i++){
  const p=curve.getPointAt(i/steps);
  if(inRaceDeparture(p.x,p.z,125))return true;
 }
 return false;
}
// A short acceleration ramp at each berth, with constant speed on the open passage.
function passageFraction(t:number,ramp:number){
 const end=Math.min(t,1-t);
 if(end>=ramp)return (t-ramp*.5)/(1-ramp);
 const eased=end*end/(2*ramp*(1-ramp));
 return t<.5?eased:1-eased;
}
export class SeaTraffic{
 bands:readonly import('../rendering/WeatherConfig.ts').RainCell[]=[];
 front?:import('../rendering/WeatherConfig.ts').RainCell;
 private shelter=new WeakSet<T.Object3D>();
 readonly root=new T.Group();readonly routes=buildTrafficRoutes();readonly bounds:T.Box3[]=[];private vessels:{root:T.Group;route:number;path:T.Curve<T.Vector3>;offset:number;speed:number;length:number;lane:number;sailing:boolean;wait:number;yielding?:boolean}[]=[];private anchored:{root:T.Group;x:number;z:number;heading:number;bounds:T.Box3}[]=[];private local:{root:T.Group;curve:T.LineCurve3;phase:number;bounds:T.Box3;wait:number}[]=[];private hour=12;private previousTime=0;private initialized=false;private lamps=new T.MeshBasicMaterial({color:0xffd18a,toneMapped:false});
 private readonly racing:boolean;
 private reservedBerths:readonly T.Vector3[]=[];
 reserveBerths(points:readonly T.Vector3[]){this.reservedBerths=points;}
 private readonly overnight=new Map<T.Object3D,NightVoyage>();

 constructor(racing=false){prepareNightBerths();this.racing=racing;this.root.name='Inter-island ferries / secret cove excluded';
  this.routes.forEach((r,index)=>{for(let n=0;n<r.count;n++){const roam=r.direct?n>=7:n>=Math.ceil(r.count/2),path=roam?roamingSeaCurve(371+index*313+n*73):r.direct?bayShuttleCurve(417+n*113):r.curve;if(racing&&crossesStartingLane(path))continue;const kind=n===0?'ferry':n%2?'fishing':'sailing',g=buildVessel(kind,index*7+n,this.lamps);g.name=`${r.from} ↔ ${r.to} / ${kind}`;g.userData.route=[r.from,r.to];g.userData.roaming=roam;if(r.direct)g.userData.track=path;g.scale.setScalar((kind==='ferry'?1.55:kind==='fishing'?1.45:1.65)*vesselIslandScale(r.from,r.to));this.root.add(g);this.vessels.push({root:g,route:index,path,offset:((Math.sin(index*81.3+n*37.1)*43758.5)%1+1)%1,speed:(kind==='sailing'?2.6:kind==='fishing'?3.5:5.0)*Math.sqrt(g.scale.x)*(.86+random(729+n*17+index*131)()*.28),length:path.getLength(),lane:r.direct?25:26+random(981+index*73+n*11)()*44,sailing:kind==='sailing',wait:0});this.bounds.push(new T.Box3());}});
  for(const [i,site] of harborVesselSites().entries()){if(racing&&inRaceDeparture(site.x,site.z,40))continue;const boat=buildVessel(i%3===2?'sailing':'fishing',31+i,this.lamps);boat.name=site.island+' / inner bay moored vessel';boat.userData.harbor=site.island;boat.scale.setScalar(i%3===2?.85:1);const bounds=new T.Box3();this.anchored.push({root:boat,...site,bounds});this.root.add(boat);this.bounds.push(bounds);}for(const [i,r] of localTrafficRoutes().entries()){if(racing&&crossesStartingLane(r.curve))continue;const boat=buildVessel(i%2?'fishing':'sailing',73+i,this.lamps);boat.scale.setScalar(.75*vesselIslandScale(r.island,r.island));boat.name=r.island+' / harbour arrival and departure';boat.userData.localHarbor=r.island;boat.userData.shift=i%2?'fishing':'leisure';const bounds=new T.Box3();this.local.push({root:boat,...r,bounds,wait:0});this.root.add(boat);this.bounds.push(bounds);}this.root.children.forEach(boat=>boat.scale.multiplyScalar(1.05*(boat.userData.route?offshoreVesselScale:docksideVesselScale)));this.update(0,()=>({height:0,dx:0,dz:0}));this.initialized=false;
 }

 addRaceSpectators(islandsOnCourse:readonly IslandDefinition[]){
  if(!islandsOnCourse.length)return;
  const localLanes=localTrafficRoutes(),selected:T.Vector3[]=[];
  for(const [index,island] of islandsOnCourse.entries()){
   const rng=random(315+island.seed),{rx,rz}=terrainRadii(island),startAngle=rng()*Math.PI*2;
   const count=island.bay?3:2;
   for(let attempt=0,placed=0;attempt<120&&placed<count;attempt++){
    const angle=startAngle+attempt*2.39996,spacing=90+rng()*145;
    const point=new T.Vector3(island.x+Math.cos(angle)*(rx+spacing),0,island.z+Math.sin(angle)*(rz+spacing));
    if(Math.max(Math.abs(point.x),Math.abs(point.z))>5750)continue;
    if(island.id==='harbor'&&Math.abs(point.z-island.z)<160&&point.x<island.x)continue;
    if(flightLane(point.x,point.z)||inRaceDeparture(point.x,point.z,45)||inBayShuttleLane(point.x,point.z)||allLandforms.some(d=>inTakeoffChannel(d,point.x,point.z,110)))continue;
    if(allLandforms.some(d=>[-40,0,40].some(dx=>[-40,0,40].some(dz=>terrainHeight(d,point.x+dx,point.z+dz)>-5))))continue;
    if(mooringSites.some(m=>Math.hypot(point.x-m.berth.x,point.z-m.berth.z)<205))continue;
    if(localLanes.some(lane=>new T.Line3(lane.curve.v1,lane.curve.v2).closestPointToPoint(point,true,new T.Vector3()).distanceTo(point)<80))continue;
    if(selected.some(p=>p.distanceTo(point)<125)||this.anchored.some(v=>Math.hypot(v.x-point.x,v.z-point.z)<95))continue;
    if(this.vessels.some(v=>Math.hypot(v.root.position.x-point.x,v.root.position.z-point.z)<80))continue;
    const root=buildVessel(placed%2===0?'fishing':'sailing',index*13+placed+82,this.lamps);
    root.name=island.id+' / race spectator boat';root.userData.spectatorIsland=island.id;
    root.position.copy(point);root.scale.setScalar(1.05*docksideVesselScale);
    const heading=Math.atan2(point.x-island.x,point.z-island.z)+Math.PI*.32,bounds=new T.Box3();
    this.anchored.push({root,x:point.x,z:point.z,heading,bounds});this.root.add(root);this.bounds.push(bounds);
    selected.push(point);placed++;
   }
  }
  this.update(0,()=>({height:0,dx:0,dz:0}));
 }
 setNightness(n:number,hour=12){
  if(this.previousTime<1&&wantsNightMooring(hour)&&!wantsNightMooring(this.hour))this.initialized=false;
  this.hour=hour;
  this.lamps.color.setRGB(1,.62,.28).multiplyScalar(.12+n*1.6);
  for(const boat of this.root.children)if(boat instanceof T.Group)setVesselSailNightness(boat,n);
 }
 buildOffshoreFishingBoat(){return buildVessel('fishing',2,this.lamps,true);}
 /** Return from the actual daytime position and resume the same route at departure. */
 nightPosition(root:T.Object3D,dt:number,speed:number,settled=false){
  const shelter=this.shelter.has(root);
  const nearby=(f:NonNullable<typeof this.front>)=>f.strength>(shelter?.28:.56)&&
   Math.hypot(root.position.x-f.x,root.position.z-f.z)<f.radius*(shelter?1.24:.94);
  if(this.front&&nearby(this.front)||this.bands.some(nearby))this.shelter.add(root);
  else this.shelter.delete(root);
  const night=wantsNightMooring(this.hour)||this.shelter.has(root);
  let voyage=this.overnight.get(root);
  if(night&&!voyage){
   const occupied=[...this.reservedBerths,...this.anchored.filter(boat=>!boat.root.userData.spectatorIsland).map(boat=>new T.Vector3(boat.x,0,boat.z)),
    ...Array.from(this.overnight.values(),berth=>berth.point)];
   // A later arrival must not park across a passage already assigned to another vessel.
   const approaches=Array.from(this.overnight.values(),berth=>berth.path.curves as T.LineCurve3[]).flat();
   const segment=new T.Line3(),nearest=new T.Vector3();
   const berth=routeToNightBerth(root.position,occupied,p=>{
    if(flightLane(p.x,p.z)||this.racing&&inRaceDeparture(p.x,p.z,35))return false;
    return approaches.every(({v1,v2})=>{
     if(Math.max(v1.x,v2.x)<p.x-53||Math.min(v1.x,v2.x)>p.x+53||
        Math.max(v1.z,v2.z)<p.z-53||Math.min(v1.z,v2.z)>p.z+53)return true;
     segment.start=v1;segment.end=v2;
     return segment.closestPointToPoint(p,true,nearest).distanceToSquared(p)>=53*53;
    });
   });
   if(berth){
    voyage={...berth,progress:settled?1:0};
    this.overnight.set(root,voyage);
   }
  }
  if(!voyage)return;
  const path=voyage.path,distance=path.getLength();
  // Begin at dusk and finish the passage before late-night hours, even for offshore excursions.
  const berthDistance=(night?1-voyage.progress:voyage.progress)*distance;
  const returnSpeed=T.MathUtils.lerp(Math.min(speed,1.3),speed,T.MathUtils.smoothstep(berthDistance,0,85));
  const progress=distance>0?T.MathUtils.clamp(voyage.progress+(night?1:-1)*dt*returnSpeed/distance,0,1):1;
  const heading=distance>0?path.getTangent(Math.min(.99999,progress)).multiplyScalar(night?1:-1):new T.Vector3(0,0,-1);
  const current=root.position.clone().setY(0);
  let point=distance>0?path.getPoint(progress):voyage.point;
  if(!settled&&progress===voyage.progress)point=current;
  if(!settled&&distance>0&&progress!==voyage.progress){
   const otherBoats=new Set([...this.root.children,...this.overnight.keys()]);
   const segment=new T.Line3(current,point),nearest=new T.Vector3();
   const clearOfBoats=(target:T.Vector3)=>{
    segment.end=target;
    for(const berth of this.reservedBerths){
     const separation=28;
     if(segment.closestPointToPoint(berth,true,nearest).distanceToSquared(berth)<separation**2&&
        target.distanceToSquared(berth)<=current.distanceToSquared(berth))return false;
    }
    for(const other of otherBoats){
     if(other===root)continue;
     const otherPosition=other.position.clone().setY(0);
     if(segment.closestPointToPoint(otherPosition,true,nearest).distanceToSquared(otherPosition)<43*43&&
        target.distanceToSquared(otherPosition)<Math.max(43*43,current.distanceToSquared(otherPosition)))return false;
    }
    return true;
   };
   const expected=path.getPoint(voyage.progress),onPath=current.distanceToSquared(expected)<.001;
   const delta=point.clone().sub(current);
   if(delta.length()>returnSpeed*dt*1.25||!clearOfBoats(point)||!onPath&&!clearShipPassage(current,point)){
    const step=Math.min(returnSpeed*dt,22),right=new T.Vector3(-heading.z,0,heading.x);
    const direction=delta.normalize();
    const choices=[direction.clone(),direction.clone().addScaledVector(right,1.2),
     direction.clone().addScaledVector(right,-1.2),right,right.clone().negate()];
    point=current;
    const rejoin=expected.clone().sub(current).clampLength(0,step);
    if(!onPath&&clearOfBoats(current.clone().add(rejoin))&&clearShipPassage(current,current.clone().add(rejoin))){
     point=current.clone().add(rejoin);
     heading.copy(rejoin).normalize();
    }
    for(const choice of choices){
     if(point!==current)break;
     const candidate=current.clone().addScaledVector(choice.normalize(),step);
     if(clearOfBoats(candidate)&&clearShipPassage(current,candidate)){
      point=candidate;heading.copy(choice);break;
     }
    }
   }else voyage.progress=progress;
  }else voyage.progress=progress;
  if(!settled&&point.distanceToSquared(current)<1e-10)heading.set(-Math.sin(root.rotation.y),0,-Math.cos(root.rotation.y));
  if(!night&&voyage.progress===0)this.overnight.delete(root);
  const moored=voyage.progress===1;
  root.userData.nightMode=night?(moored?'moored':'returning'):'departing';
  root.userData.nightHarbor=voyage.home;
  return {point,heading,moored};
 }
 update(time:number,water:(x:number,z:number)=>{height:number;dx:number;dz:number},aircraft?:{position:T.Vector3;speed:number;onWater:boolean}){
  if(time<this.previousTime){
   this.initialized=false;this.overnight.clear();
   for(const v of this.vessels){v.wait=0;v.yielding=false;}
   for(const v of this.local)v.wait=0;
  }
  const dt=Math.max(0,time-this.previousTime);
  // A render without a new time sample must keep the last collision-resolved pose.
  if(this.initialized&&dt===0)return;
  this.previousTime=time;
  const turnTime=this.initialized?dt:undefined;
  const day=islandDay(this.hour);
  this.vessels.forEach((v,i)=>{
   const curve=v.path,duration=v.length/v.speed,cycle=duration*2+60;
   const start=v.root.position.clone().setY(0);
   // Hysteresis keeps the crossing stable as the aircraft moves through the edge of the approach.
   v.yielding=!!aircraft&&Math.abs(start.x-harborRunway.x)<220
    &&aircraft.speed>(v.yielding?7:9)&&aircraft.position.y<(v.yielding?22:16)
    &&Math.hypot(start.x-aircraft.position.x,start.z-aircraft.position.z)<(v.yielding?390:340);
   const hold=this.initialized&&v.yielding;
   const overnight=this.nightPosition(v.root,hold?0:dt,v.speed,!this.initialized);
   if(hold){
    v.wait+=dt;
    setVesselPose(v.root,start,water(start.x,start.z),v.root.rotation.y,dt);
    if(v.sailing)trimVesselSails(v.root,this.windSpeed,0,dt,!overnight?.moored);
    this.bounds[i].setFromObject(v.root);
    return;
   }
   const clearOfFleet=(p:T.Vector3,spawn=false)=>{
    if(flightLane(p.x,p.z)||this.racing&&inRaceDeparture(p.x,p.z,35))return false;
    const close=(q:T.Vector3,r:number)=>Math.hypot(p.x-q.x,p.z-q.z)<r;
    return !this.vessels.some((other,j)=>j!==i&&(!spawn||j<i)&&close(other.root.position,45))
     &&!this.anchored.some(other=>close(other.root.position,40))
     &&!this.local.some(other=>close(other.root.position,39))
     &&!this.reservedBerths.some(berth=>close(berth,28));
   };
   if(overnight)v.wait+=dt;
   const phase=((time-v.wait+v.offset*cycle)%cycle+cycle)%cycle;
   const backwards=phase>duration+30,t=phase<duration?phase/duration:phase<duration+30?1:phase<duration*2+30?1-(phase-duration-30)/duration:0;
   let p:T.Vector3,tangent:T.Vector3;
   if(overnight){p=overnight.point;tangent=overnight.heading;}
   else{const along=passageFraction(t,Math.min(.08,80/v.length));p=curve.getPointAt(along);tangent=curve.getTangentAt(along).multiplyScalar(backwards?-1:1);let turn=0;if(phase>=duration&&phase<=duration+30)turn=(phase-duration)/30;else if(phase>=duration*2+30)turn=(phase-duration*2-30)/30;const lane=new T.Vector3(-tangent.z,0,tangent.x).multiplyScalar(v.lane*Math.cos(turn*Math.PI));const offset=p.clone().add(lane);
    if(trafficWater(offset.x,offset.z))p.copy(offset);
    if(turn)tangent.applyAxisAngle(new T.Vector3(0,1,0),turn*Math.PI);}
   if(this.initialized&&!overnight){
    const delta=p.clone().sub(start),limit=v.speed*dt*1.45;
    if(delta.length()>limit){p=start.clone().add(delta.clampLength(0,limit));tangent=delta.normalize();}
   }
   if(!overnight&&!this.initialized&&!clearOfFleet(p,true)){
    // Pick another point on the same route rather than spawning a hull inside another boat.
    for(let attempt=1;attempt<=32;attempt++){
     const candidateT=(t+attempt*61/v.length)%1,candidate=curve.getPointAt(candidateT);
     if(!clearOfFleet(candidate,true))continue;
     p=candidate;tangent=curve.getTangentAt(candidateT);
     v.offset=(candidateT*duration-time+v.wait)/cycle;break;
    }
   }else if(!overnight&&this.initialized&&dt>0&&!clearOfFleet(p)){
    // Give way to the occupied channel, including across different route families.
    // Keeping the previous progress prevents a teleport when the channel clears.
    const side=new T.Vector3(-tangent.z,0,tangent.x).normalize();
    // At a merge use a short, speed-limited sidestep if the right-hand water is clear.
    // Smaller partial advances also let a following boat close a gap without overlapping.
    const step=v.speed*dt;
    const choices=[p.clone().addScaledVector(side,52),p.clone().addScaledVector(side,-52),p];
    p=start;tangent=new T.Vector3(0,0,-1).applyAxisAngle(new T.Vector3(0,1,0),v.root.rotation.y);
    const wet=(q:T.Vector3)=>[-20,20].every(dx=>[-20,20].every(dz=>
     allLandforms.every(land=>terrainHeight(land,q.x+dx,q.z+dz)<-2)));
    for(const goal of choices){
     if(!clearOfFleet(goal)||!wet(goal))continue;
     const heading=goal.clone().sub(start),candidate=start.clone().add(heading.clone().clampLength(0,step));
     if(candidate.distanceToSquared(start)<1e-6||!clearOfFleet(candidate)||!wet(candidate))continue;
     p=candidate;tangent=heading.normalize();break;
    }
    v.wait+=dt;
   }
   setVesselPose(v.root,p,water(p.x,p.z),Math.atan2(-tangent.x,-tangent.z),turnTime);
   if(!overnight)v.root.userData.nightMode='cruising';
   if(v.sailing)trimVesselSails(v.root,this.windSpeed,v.speed,dt,!overnight?.moored);
   this.bounds[i].setFromObject(v.root);
  });
  for(const v of this.local){
   const overnight=this.nightPosition(v.root,dt,4,!this.initialized);
   if(overnight)v.wait+=dt;
   else if(this.initialized){
    // Integrate the local run clock. A clock preset must never relocate a hull.
    const activity=v.root.userData.shift==='fishing'?day.fishing:day.leisure;
    v.wait+=dt*(1-activity);
   }
   const length=v.curve.getLength(),harborSpeed=1.85*Math.sqrt(v.root.scale.x),cycle=2*length/harborSpeed+12;
   const phase=(((time-v.wait+v.phase*cycle)%cycle)+cycle)%cycle;
   const travel=length/harborSpeed;
   const t=phase<travel?phase/travel:phase<travel+6?1:phase<2*travel+6?1-(phase-travel-6)/travel:0;
   const p=overnight?.point??v.curve.getPoint(passageFraction(t,.12));
   const direction=overnight?.heading??v.curve.getTangent(t);
   if(!overnight){
    const turn=phase<travel?0:phase<travel+6?(phase-travel)/6:phase<2*travel+6?1:1+(phase-2*travel-6)/6;
    direction.applyAxisAngle(new T.Vector3(0,1,0),turn*Math.PI);
    if(this.initialized){
     const start=v.root.position.clone().setY(0),delta=p.clone().sub(start),limit=harborSpeed*dt*1.45;
     if(delta.length()>limit)p.copy(start).add(delta.clampLength(0,limit));
     if([...this.vessels,...this.anchored,...this.local].some(other=>other!==v&&Math.hypot(other.root.position.x-p.x,other.root.position.z-p.z)<40)){
      v.wait+=dt;
      p.copy(start);
      direction.set(-Math.sin(v.root.rotation.y),0,-Math.cos(v.root.rotation.y));
     }
    }
   }
   setVesselPose(v.root,p,water(p.x,p.z),Math.atan2(-direction.x,-direction.z),turnTime,.55);
   trimVesselSails(v.root,this.windSpeed,harborSpeed,dt,!overnight?.moored);
   v.bounds.setFromObject(v.root);
  }
  for(const v of this.anchored){
   const overnight=v.root.userData.spectatorIsland?this.nightPosition(v.root,dt,5,!this.initialized):undefined;
   const p=overnight?.point??v;
   const heading=overnight?Math.atan2(-overnight.heading.x,-overnight.heading.z):v.heading;
   setVesselPose(v.root,p,water(p.x,p.z),overnight?heading:heading+Math.sin(time*.14+p.x)*.012,turnTime);
   trimVesselSails(v.root,this.windSpeed,0,dt,false);v.bounds.setFromObject(v.root);
  }
  this.initialized=true;
 }
 private windSpeed=2.25;
 setWind(speed:number){this.windSpeed=speed;}
}
