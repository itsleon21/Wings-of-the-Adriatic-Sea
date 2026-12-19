import {Vector3, type PerspectiveCamera} from 'three';
import {coastalLandmarkSites} from '../world/CoastalLandmarkSites.ts';
import {allLandforms,terrainHeight} from '../world/WorldConfig.ts';
import type {NavigationTarget} from '../ui/NavigationReadout.ts';

export const editions=[
 {id:'beacon',title:'第一束光',en:'First Light',hour:6.5,subjects:['lighthouse','harbor'],offset:[-1100,204,-495],aim:158},
 {id:'reef',title:'浅海来信',en:'Reef Colours',hour:11.25,subjects:['coral','town'],offset:[-630,254,935],aim:176},
 {id:'villa',title:'日落留声机',en:'Last Record',hour:17.5,subjects:['hotel','cove'],offset:[790,106,-304],aim:90},
 {id:'quay',title:'夜航归港',en:'After Dark',hour:21.5,subjects:['pine','harbor'],offset:[-335,204,1100],aim:175},
] as const;
export type Edition=typeof editions[number];
export function subject(id:string){
 const island=allLandforms.find(d=>d.id===id)!;
 // A town's geometric centre is behind the ridge when arriving from the reef.
 // Focus on the actual summit mill, and the visible headland framing the cove.
 const anchor=id==='town'?coastalLandmarkSites.find(s=>s.id==='town-hill-mill')!:
  id==='cove'?{x:island.x+149,z:island.z-248}:island;
 const y=id==='hotel'?44:id==='lighthouse'?terrainHeight(island,island.x,island.z)+48:
  Math.max(id==='cove'?35:10,terrainHeight(island,anchor.x,anchor.z)+(id==='town'?30:11));
 const radius=id==='hotel'?82:Math.max(island.rx,island.rz);
 return {name:island.name,position:new Vector3(anchor.x,y,anchor.z),reach:Math.min(1900,1150+radius),radius};
}
export function flightStart(edition:Edition,leg=0){
 const first=subject(edition.subjects[0]),second=subject(edition.subjects[1]);
 const position=first.position.clone().add(new Vector3(...edition.offset));
 position.y=edition.offset[1];
 if(leg===1){
  const approach=first.position.clone().sub(second.position).setY(0).normalize();
  position.copy(second.position).addScaledVector(approach,second.reach*.82);
  position.y=235;
 }
 // Leave a little negative space beside the aircraft. Both passes clear the ridge.
 const target=leg===1?second:first;
 const heading=Math.atan2(position.x-target.position.x,position.z-target.position.z)+
  Math.atan2(edition.aim,position.distanceTo(target.position));
 return {position,heading};
}
export type FrameCheck='nearer'|'turn'|'blocked'|'ready';
export function checkFrame(target:ReturnType<typeof subject>,plane:Vector3,camera:PerspectiveCamera,
 ground:(x:number,z:number)=>number):FrameCheck{
 const focus=target.position;
 if(plane.distanceTo(focus)>target.reach||camera.position.distanceTo(focus)>target.reach+180)return 'nearer';
 const ndc=focus.clone().project(camera);
 if(![ndc.x,ndc.y,ndc.z].every(Number.isFinite)||Math.abs(ndc.x)>.85||Math.abs(ndc.y)>.80||Math.abs(ndc.z)>1)return 'turn';
 // Catch intervening ridges, even if orbiting the camera from behind the island.
 const ray=focus.clone().sub(camera.position),steps=Math.ceil(ray.length()/38);
 for(let i=1;i<steps;i++){
  const t=i/steps;
  if(ground(camera.position.x+ray.x*t,camera.position.z+ray.z*t)>camera.position.y+ray.y*t)return 'blocked';
 }
 return 'ready';
}
export class PhotoFlight {
 private destinations:ReturnType<typeof subject>[];
 private index=0;
 readonly edition:Edition;
 constructor(edition:Edition,leg=0){
  this.edition=edition;this.destinations=edition.subjects.map(subject);this.index=leg===1?1:0;
 }
 get subject(){return this.destinations[this.index];}
 get leg(){return this.index;}
 get done(){return this.index>=this.destinations.length;}
 get points(){return this.destinations.slice(this.index).map(d=>d.position);}
 target(plane:Vector3):NavigationTarget|undefined{
  const stop=this.subject;
  if(!stop)return;
  const near=plane.distanceTo(stop.position)<=stop.reach;
  return {kind:'photo',name:(this.index+1)+'/2 · '+stop.name+(near?' · P 取景':''),position:stop.position};
 }
 expose(leg:number,check:FrameCheck){
  if(this.done||leg!==this.index||check!=='ready')return false;
  this.index++;return true;
 }
}
