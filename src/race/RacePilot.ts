import {MathUtils,Vector3} from 'three';
import {airborneSpeed} from '../aircraft/AirborneEnergy.ts';
import type {FlightTuning} from '../aircraft/FlightConfig.ts';
import type {FlightController,FlightInput} from '../aircraft/FlightController.ts';
import {raceLine,raceLineIndex,raceLinePoint,raceStation} from './RaceCourse.ts';
import type {RaceSample} from './RaceCourse.ts';
import type {RaceManager} from './RaceManager.ts';

export const raceDifficulties={
 practice:{label:'练习',cornerPace:.80,braking:2.0,lookSeconds:2.10,outside:16},
 standard:{label:'标准',cornerPace:.94,braking:3.25,lookSeconds:1.70,outside:5},
 expert:{label:'专家',cornerPace:1,braking:4.5,lookSeconds:1.45,outside:0},
} as const;
export type RaceDifficulty=keyof typeof raceDifficulties;
export function resolveRaceDifficulty(value:string|null|undefined):RaceDifficulty{
 return value==='practice'||value==='expert'?value:'standard';
}
const {clamp,lerp,damp}=MathUtils;

function turnSpeed(tuning:Readonly<FlightTuning>,sample:RaceSample,pace=1){
 const handling=tuning.raceHandling;
 const speed=(sample.chicane?handling?.chicaneSpeed:handling?.arcSpeed)??tuning.cruiseSpeed*.87;
 const turn=clamp(Math.abs(sample.curvature)*970,0,1);
 return lerp(tuning.maxSpeed,speed*pace,turn);
}

export class RacePilot{
 private readonly speeds:number[];
 private readonly settings:(typeof raceDifficulties)[RaceDifficulty];
 private readonly tuning:Readonly<FlightTuning>;
 private readonly startLane:number;
 private lane=0;
 private passSide=0;
 private passTime=0;
 private readonly target=new Vector3();
 private readonly ahead=new Vector3();
 constructor(tuning:Readonly<FlightTuning>,difficulty:RaceDifficulty,startLane=0){
  this.tuning=tuning;this.startLane=startLane;
  this.settings=raceDifficulties[difficulty];
  this.speeds=raceLine.map(point=>turnSpeed(tuning,point,this.settings.cornerPace));
  // Work backwards from each turn to leave enough distance to slow with drag and power alone.
  for(let i=this.speeds.length-2;i>=0;i--){
   const distance=raceLine[i+1].distance-raceLine[i].distance;
   this.speeds[i]=Math.min(this.speeds[i],Math.sqrt(this.speeds[i+1]**2+2*this.settings.braking*distance));
  }
  this.reset();
 }
 reset(){
  this.lane=this.startLane;this.passSide=0;this.passTime=0;
 }
 input(dt:number,flight:FlightController,race:RaceManager,traffic:readonly FlightController[]=[]):FlightInput{
  if(flight.state!=='AIRBORNE')return {pitch:1,roll:0,yaw:0,throttle:1};
  const gate=race.current!;
  const speed=flight.airspeed,station=raceStation(flight.position,race.index);
  const look=clamp(speed*this.settings.lookSeconds,105,235);
  const bend=raceLine[raceLineIndex(station+look*.70)];
  const turn=clamp(Math.abs(bend.curvature)*930,0,1);
  const inside=this.tuning.id==='mc72'?-32:this.tuning.id==='s6'?16:bend.chicane?36:10;
  const plannedLane=lerp(this.startLane,Math.sign(bend.curvature)*(inside-this.settings.outside),turn);
  this.updatePassing(dt,flight,traffic,turn);
  this.lane=damp(this.lane,clamp(plannedLane+this.passSide*49,-64,64),1.7,dt);
  const targetStation=station+look;
  raceLinePoint(targetStation,this.lane,this.target);
  const i=raceLineIndex(station+Math.min(95,speed*.58));
  let targetSpeed=this.speeds[i];
  if(race.recovering){
   this.target.copy(gate.position).addScaledVector(gate.normal,-Math.max(510,speed*4.8));
   targetSpeed=Math.min(targetSpeed,this.tuning.cruiseSpeed*.72);
  }
  const dx=this.target.x-flight.position.x,dz=this.target.z-flight.position.z;
  const desired=Math.atan2(-dx,-dz);
  const headingError=Math.atan2(Math.sin(desired-flight.heading),Math.cos(desired-flight.heading));
  const height=Math.max(55,this.target.y);
  const pitch=clamp((height-flight.position.y)*.015-flight.velocity.y*.117,-.18,.20);
  const zeroPower=airborneSpeed(this.tuning,speed,flight.velocity.y,flight.bank,0).acceleration;
  const fullPower=airborneSpeed(this.tuning,speed,flight.velocity.y,flight.bank,1).acceleration;
  const acceleration=clamp((targetSpeed-speed)*.94,-8,9);
  const throttle=clamp((acceleration-zeroPower)/Math.max(1,fullPower-zeroPower),0,1);
  return {
   pitch:clamp(pitch/this.tuning.maxPitch,-1,1),
   roll:clamp(-headingError*2.7,-1,1),
   yaw:clamp(-headingError*.28,-.28,.28),
   throttle:clamp((throttle-flight.throttle)*8,-1,1),
  };
 }
 private updatePassing(dt:number,flight:FlightController,traffic:readonly FlightController[],turn:number){
  this.passTime=Math.max(0,this.passTime-dt);
  if(this.passTime>0)return;
  this.passSide=0;
  if(turn>.56)return;
  this.ahead.set(-Math.sin(flight.groundTrack),0,-Math.cos(flight.groundTrack));
  for(const rival of traffic){
   if(rival===flight||rival.state!=='AIRBORNE'||flight.groundSpeed-rival.groundSpeed<2.5||
      Math.abs(rival.position.y-flight.position.y)>28)continue;
   const x=rival.position.x-flight.position.x,z=rival.position.z-flight.position.z;
   const along=x*this.ahead.x+z*this.ahead.z,lateral=-x*this.ahead.z+z*this.ahead.x;
   if(along<28||along>210||Math.abs(lateral)>34||flight.velocity.dot(rival.velocity)<=0)continue;
   this.passSide=Math.abs(lateral)>6?-Math.sign(lateral):Math.sign(this.startLane)||1;
   this.passTime=5;
   return;
  }
 }
}
