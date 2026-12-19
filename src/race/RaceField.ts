import * as T from 'three';
import {FlightController} from '../aircraft/FlightController.ts';
import {AircraftModel} from '../aircraft/AircraftModel.ts';
import {getRaceAircraft,raceAircraftCatalog} from './RaceAircraft.ts';
import {RaceManager} from './RaceManager.ts';
import {raceCourse,raceGateSamples,raceHeading,raceLaunch,raceLine,raceStation} from './RaceCourse.ts';
import {RaceControls} from './RaceControls.ts';
import {RacePilot} from './RacePilot.ts';
import type {RaceDifficulty} from './RacePilot.ts';
import type {AircraftId} from '../aircraft/FlightConfig.ts';

const clamp=T.MathUtils.clamp;
interface Rival {
 id:AircraftId;name:string;lane:number;
 flight:FlightController;race:RaceManager;controls:RaceControls;pilot:RacePilot;model:AircraftModel;
}

export class RaceField{
 readonly rivals:Rival[];
 readonly ready:Promise<boolean[]>;
 readonly difficulty:RaceDifficulty;
 winner='';place=1;ended=false;

 constructor(scene:T.Scene,player:AircraftId,renderer?:T.WebGLRenderer,difficulty:RaceDifficulty='standard'){
  this.difficulty=difficulty;
  const selected=getRaceAircraft(player).id;
  this.rivals=raceAircraftCatalog.filter(aircraft=>aircraft.id!==selected).map((aircraft,i)=>{
   const model=new AircraftModel(aircraft.id),lane=i===0?-18:18;
   scene.add(model.root);
   return {
    id:aircraft.id,name:aircraft.name,lane,model,flight:new FlightController(false,aircraft.tuning),
    race:new RaceManager(),controls:new RaceControls(),pilot:new RacePilot(aircraft.tuning,difficulty,lane),
   };
  });
  this.ready=Promise.all(this.rivals.map(rival=>rival.model.load(renderer)));
  this.reset();
 }
 reset(){
  this.winner='';this.place=1;this.ended=false;
  for(const r of this.rivals){
   r.flight.reset();
   r.flight.moorAt(raceLaunch.x+Math.cos(raceHeading)*r.lane,raceLaunch.z-Math.sin(raceHeading)*r.lane,raceHeading);
   r.race.reset();r.controls.reset();r.pilot.reset();r.model.root.position.copy(r.flight.position);
  }
 }
 progress(race:RaceManager,position:T.Vector3){
  if(race.state==='COMPLETED')return raceCourse.length;
  const i=race.index,first=raceLine[raceGateSamples[i-1]??0].distance,last=raceLine[raceGateSamples[i]].distance;
  return i+clamp((raceStation(position,i)-first)/(last-first),0,.999);
 }
 splitGap(race:RaceManager,index=race.sectors.length-1){
  const time=race.sectors[index];
  if(time===undefined)return;
  let reference:Rival|undefined,best=Infinity;
  for(const rival of this.rivals){
   const split=rival.race.sectors[index];
   if(split===undefined||split>=best)continue;
   reference=rival;best=split;
  }
  if(reference)return {delta:time-best,at:Math.max(time,best),rival:reference.name};
 }
 update(dt:number,player:FlightController,race:RaceManager,collides:(a:T.Vector3,b:T.Vector3)=>boolean){
  if(dt<=0)return;
  const traffic=[player,...this.rivals.map(r=>r.flight)];
  for(const r of this.rivals){
   const f=r.flight;
   if(r.race.state==='COUNTDOWN'){r.race.update(dt,f.position,f.position);continue;}
   if(r.race.state==='FAILED')continue;
   if(r.race.state==='COMPLETED'){
    if(f.state==='AIRBORNE')f.update(dt,{pitch:clamp((285-f.position.y)*.015-f.velocity.y*.1,-.2,.25),roll:.22,yaw:0,throttle:0});
    continue;
   }
   f.update(dt,r.controls.update(dt,r.pilot.input(dt,f,r.race,traffic),f));
   if(collides(f.previousPosition,f.position))f.crash('与地形碰撞');
   if(f.state==='CRASHED')r.race.fail();
   else r.race.update(dt,f.previousPosition,f.position,f);
  }
  if(this.ended)return;
  const entries=[
   {name:getRaceAircraft(player.tuning.id).name,race,position:player.position,player:true},
   ...this.rivals.map(r=>({name:r.name,race:r.race,position:r.flight.position,player:false})),
  ];
  const finishers=entries.filter(entry=>entry.race.state==='COMPLETED').sort((a,b)=>a.race.elapsed-b.race.elapsed);
  if(!this.winner&&finishers.length)this.winner=finishers[0].name;
  const inFlight=entries.filter(entry=>entry.race.state!=='COMPLETED'&&entry.race.state!=='FAILED');
  const progress=inFlight.map(entry=>({entry,distance:this.progress(entry.race,entry.position)}));
  progress.sort((a,b)=>b.distance-a.distance);
  const standings=[...finishers,...progress.map(item=>item.entry),...entries.filter(entry=>entry.race.state==='FAILED')];
  this.place=standings.findIndex(entry=>entry.player)+1;
  this.ended=inFlight.length===0;
 }
 render(alpha:number,dt:number){
  for(const r of this.rivals){
   r.model.root.position.lerpVectors(r.flight.previousPosition,r.flight.position,alpha);
   r.model.root.quaternion.slerpQuaternions(r.flight.previousOrientation,r.flight.orientation,alpha);
   const input=r.flight.surfaceInput;
   r.model.update(dt,r.flight.shaftPower,input.roll,input.pitch,input.yaw,r.flight.airspeed,r.flight.state==='AIRBORNE',r.flight.state==='CRASHED');
  }
 }
 dispose(){
  for(const r of this.rivals){r.model.root.removeFromParent();r.model.dispose();}
 }
}
