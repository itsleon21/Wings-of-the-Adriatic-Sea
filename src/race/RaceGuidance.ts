import {raceCourse} from './RaceManager.ts';
import type {RaceManager} from './RaceManager.ts';
import type {FlightController} from '../aircraft/FlightController.ts';
export function raceGuidance(race:RaceManager,flight:FlightController){
 const gate=race.current;if(!gate)return{message:'',warning:false};
 if(race.recovering)return{message:'漏过航门 · 跟随航向指引绕回进门侧',warning:true};
 if(flight.state!=='AIRBORNE')return{message:flight.airspeed<flight.tuning.takeoffSpeed?'按住 Shift 滑跑，再抬头起飞':'保持油门，抬头离水后穿过起点',warning:false};
 if(flight.altitude<65)return{message:'高度偏低 · 轻抬机头，先保持安全高度',warning:true};
 if(race.index===raceCourse.length-1)return{message:'最后冲刺 · 对准终点航门',warning:false};
 return {message:'对准当前航门 · 自行选择转弯时机',warning:false};
}
