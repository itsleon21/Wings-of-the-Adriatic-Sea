import type {Vector3} from 'three';
import {crossesCheckpoint} from '../missions/MissionManager.ts';
import type {FlightController} from '../aircraft/FlightController.ts';
import {raceCourse} from './RaceCourse.ts';
export {raceCourse,raceCourseId,raceStops,raceLaunch,raceHeading,inRaceDeparture} from './RaceCourse.ts';
export class RaceInvitation{
 private armed=true;
 constructor(suppressed=false){this.armed=!suppressed;}
 update(distance:number,height:number){if(distance>350)this.armed=true;if(this.armed&&distance<165&&height<80){this.armed=false;return true;}return false;}
}
export class RaceManager{
 state:'COUNTDOWN'|'READY'|'RUNNING'|'COMPLETED'|'FAILED'='COUNTDOWN';
 recovering=false;countdown=3;elapsed=0;lap=0;index=0;readonly laps=1;readonly splits:number[]=[];readonly sectors:number[]=[];
 takeoffTime?:number;
 readonly gateSpeeds:(number|undefined)[]=[];
 get current(){return this.state==='READY'||this.state==='RUNNING'?raceCourse[this.index]:undefined;}
 reset(){
  this.recovering=false;this.state='COUNTDOWN';this.countdown=3;this.elapsed=0;this.lap=this.index=0;
  this.splits.length=0;this.sectors.length=0;this.gateSpeeds.length=0;this.takeoffTime=undefined;
 }
 fail(){if(this.state!=='COMPLETED')this.state='FAILED';}
 update(dt:number,from:Vector3,to:Vector3,flight?:Pick<FlightController,'state'|'airspeed'>){
  if(!Number.isFinite(dt)||dt<=0)return false;
  if(this.state==='COUNTDOWN'){this.countdown=Math.max(0,this.countdown-dt);if(this.countdown===0)this.state='RUNNING';return false;}
  if(this.state!=='READY'&&this.state!=='RUNNING')return false;
  if(this.state==='RUNNING')this.elapsed+=dt;
  if(this.takeoffTime===undefined&&flight?.state==='AIRBORNE')this.takeoffTime=this.elapsed;
  const gate=this.current!;
  const a=from.clone().sub(gate.position).dot(gate.normal),b=to.clone().sub(gate.position).dot(gate.normal);
  if(this.recovering&&b< -gate.radius*.8)this.recovering=false;
  if(!crossesCheckpoint(from,to,gate)||b<=a){
   if(b>gate.radius)this.recovering=true;
   return false;
  }
  const fraction=a/(a-b);
  if(from.y+(to.y-from.y)*fraction<45)return false;
  this.recovering=false;
  const crossing=this.state==='READY'?0:this.elapsed-dt*(1-fraction);
  this.state='RUNNING';
  this.sectors.push(crossing);
  this.gateSpeeds.push(flight?.airspeed);
  if(this.index===raceCourse.length-1){
   this.elapsed=crossing;this.lap=1;this.splits.push(crossing);this.state='COMPLETED';return true;
  }
  this.index++;return true;
 }
}
