import {CubicBezierCurve3,MathUtils,Vector3} from 'three';
import type {Checkpoint} from '../missions/MissionManager.ts';
import {coastalCheckpoint} from '../missions/GeographicCheckpoints.ts';
import {islands,hotelIsland} from '../world/WorldConfig.ts';

const [base,town,,,pine,coral]=islands;
export const raceCourseId='garden-hotel-to-home-harbor-5';
export const raceStops=[hotelIsland,pine,town,coral,base] as const;
export const raceLaunch=new Vector3(hotelIsland.x+320,0,hotelIsland.z+140);
const departure=new Vector3(pine.x-raceLaunch.x,0,pine.z-raceLaunch.z).normalize();
export const raceHeading=Math.atan2(-departure.x,-departure.z);

type RaceGate=Checkpoint&{islandId:string};
type CoursePoint={position:Vector3;normal:Vector3};
const radians=MathUtils.degToRad;
const horizontal=(from:Vector3,to:Vector3)=>to.clone().sub(from).setY(0).normalize();
const signedAngle=(from:Vector3,to:Vector3)=>Math.atan2(from.x*to.z-from.z*to.x,from.dot(to));

function arc(entry:CoursePoint,radius:number,sweep:number,fraction:number):CoursePoint{
 const angle=Math.abs(sweep)*fraction,side=new Vector3(-entry.normal.z,0,entry.normal.x).multiplyScalar(Math.sign(sweep));
 return {
  position:entry.position.clone().addScaledVector(entry.normal,radius*Math.sin(angle)).addScaledVector(side,radius*(1-Math.cos(angle))),
  normal:entry.normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(side,Math.sin(angle)),
 };
}

function corner(previous:Vector3,vertex:Vector3,next:Vector3,radius:number){
 const incoming=horizontal(previous,vertex),outgoing=horizontal(vertex,next),sweep=signedAngle(incoming,outgoing);
 const entry={position:vertex.clone().addScaledVector(incoming,-radius*Math.tan(Math.abs(sweep)*.5)),normal:incoming};
 return [entry,arc(entry,radius,sweep,.5),arc(entry,radius,sweep,1)] as const;
}

const pineEntry={position:new Vector3(pine.x-60,270,pine.z-30),normal:departure};
const pineApex=arc(pineEntry,590,radians(-172),.5),pineExit=arc(pineEntry,590,radians(-172),1);
const townCorner=new Vector3(town.x-120,318,town.z-120);
const coralCorner=new Vector3(coral.x-285,256,coral.z+230);
const coralExitHeading=new Vector3(coralCorner.x+940,256,coralCorner.z+120);
const [townEntry,townApex,townExit]=corner(pineExit.position,townCorner,coralCorner,950);
const [coralEntry,coralApex,coralExit]=corner(townCorner,coralCorner,coralExitHeading,535);
const coralSwitch=arc(coralExit,495,radians(-48),1);
const coralSprint=arc(coralSwitch,515,radians(39),1);
const finish=new Vector3().copy(coastalCheckpoint('harbor',280,170));

const gate=(islandId:string,name:string,point:CoursePoint,radius:number):RaceGate=>({islandId,name,...point,radius});
const courseWaypoints:RaceGate[]=[
 gate('hotel','起点 · 花园酒店外海',{position:raceLaunch.clone().addScaledVector(departure,1100).setY(160),normal:departure},150),
 gate('pine','军港岛 · 入弯',pineEntry,150),
 gate('pine','军港岛 · 弯心',pineApex,142),
 gate('pine','军港岛 · 出弯',pineExit,150),
 gate('town','风车小镇 · 长弧入口',townEntry,155),
 gate('town','风车小镇 · 长弧弯心',townApex,148),
 gate('town','风车小镇 · 长弧出口',townExit,155),
 gate('coral','珊瑚群岛 · 入弯',coralEntry,140),
 gate('coral','珊瑚群岛 · 西弯',coralApex,132),
 gate('coral','珊瑚群岛 · 连弯入口',coralExit,124),
 gate('coral','珊瑚群岛 · 换坡门',coralSwitch,122),
 gate('coral','珊瑚群岛 · 冲刺出口',coralSprint,134),
 gate('harbor','终点 · 港口基地',{position:finish,normal:horizontal(coralSprint.position,finish)},175),
];

export interface RaceSample {
 position:Vector3;
 distance:number;
 curvature:number;
 chicane:boolean;
}
export const raceLine:RaceSample[]=[{position:raceLaunch,distance:0,curvature:0,chicane:false}];
const waypointSamples=courseWaypoints.map((end,index)=>{
 const start=courseWaypoints[index-1]??{position:raceLaunch,normal:departure};
 const turn=signedAngle(start.normal,end.normal);
 const handle=start.position.distanceTo(end.position)/(3*Math.cos(turn*.25)**2);
 const curve=new CubicBezierCurve3(start.position,start.position.clone().addScaledVector(start.normal,handle),
  end.position.clone().addScaledVector(end.normal,-handle),end.position);
 const chicane=start.position===coralExit.position||start.position===coralSwitch.position;
 const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/40));
 for(const position of points.slice(1)){
  const previous=raceLine.at(-1)!;
  raceLine.push({position,distance:previous.distance+position.distanceTo(previous.position),curvature:0,chicane});
 }
 return raceLine.length-1;
});
// Sampled waypoints shape the reference line. Only the main route gates count.
const mainGateIndices=[0,1,5,8,courseWaypoints.length-1];
export const raceCourse=mainGateIndices.map((index,i)=>{
 const point=courseWaypoints[index];
 return i===0||i===mainGateIndices.length-1?point:{...point,name:raceStops[i].name+'上空',radius:175};
});
export const raceGateSamples=mainGateIndices.map(index=>waypointSamples[index]);

for(let i=1;i<raceLine.length-1;i++){
 const before=raceLine[i-1],sample=raceLine[i],after=raceLine[i+1];
 sample.curvature=signedAngle(horizontal(before.position,sample.position),horizontal(sample.position,after.position))*2/(after.distance-before.distance);
}

/** Keep board, spectators and commercial traffic clear of all three grid slots and the climb. */
export function inRaceDeparture(x:number,z:number,margin=0){
 const dx=x-raceLaunch.x,dz=z-raceLaunch.z;
 const along=MathUtils.clamp(dx*departure.x+dz*departure.z,-120,1100);
 return Math.hypot(dx-along*departure.x,dz-along*departure.z)<145+margin;
}

export function raceStation(position:Vector3,gateIndex:number){
 const first=raceGateSamples[gateIndex-1]??0,last=raceGateSamples[gateIndex];
 let distance=raceLine[first].distance,nearest=Infinity;
 for(let i=first;i<last;i++){
  const a=raceLine[i],b=raceLine[i+1],dx=b.position.x-a.position.x,dz=b.position.z-a.position.z;
  const x=position.x-a.position.x,z=position.z-a.position.z;
  const t=MathUtils.clamp((dx*x+dz*z)/(dx*dx+dz*dz),0,1),error=(x-dx*t)**2+(z-dz*t)**2;
  if(error>=nearest)continue;
  nearest=error;
  distance=MathUtils.lerp(a.distance,b.distance,t);
 }
 return distance;
}

export function raceLineIndex(distance:number){
 let first=0,last=raceLine.length-1;
 while(last-first>1){
  const middle=(first+last)>>1;
  if(raceLine[middle].distance<=distance)first=middle;
  else last=middle;
 }
 return first;
}

export function raceLinePoint(distance:number,offset:number,point:Vector3){
 const i=raceLineIndex(distance),a=raceLine[i],b=raceLine[i+1];
 const t=MathUtils.clamp((distance-a.distance)/(b.distance-a.distance),0,1);
 const dx=b.position.x-a.position.x,dz=b.position.z-a.position.z,length=Math.hypot(dx,dz);
 point.lerpVectors(a.position,b.position,t);
 point.x-=offset*dz/length;
 point.z+=offset*dx/length;
 return point;
}
