import {MC72FlightConfig} from '../aircraft/FlightConfig.ts';
import {mc72CockpitEye} from '../aircraft/MC72Dimensions.ts';
import type {AircraftDefinition} from '../aircraft/AircraftCatalog.ts';

export const mc72Aircraft:AircraftDefinition={
 id:'mc72',name:'马基 MC.72',number:'03',subtitle:'双浮筒 · 同轴对转 · 竞速特技',
 description:'意大利低翼水上竞速飞机。双浮筒、同轴对转双桨与黄铜散热蒙皮，适合疾速掠海与游戏特技飞行。',
 modelFile:'mc72.glb',span:9.48,length:8.32,color:0xb51e15,
 engineFocus:[0,.22,-3.5],propellerRadius:1.25,propellerDirection:1,cockpitEye:mc72CockpitEye,tuning:MC72FlightConfig,
};

// Game balance targets, not historical measurements.
// The open-water MC.72 uses its own long-run record configuration.
const courseConfig={...MC72FlightConfig,drag:.00070};

// Convert the brief's ratings to rates and solve drag at full-power equilibrium.
function profile(kmh:number,accel:number,roll:number,pitch:number,stability:number,assist:number,inertia:number,climb:number,water:number,stall:number,liftSpeed:number,cruiseSpeed:number){
 const maxSpeed=kmh/3.6,thrust=14.5+Math.min(1.5,(accel-75)*.135),highSpeedPower=(accel-75)*.009;
 const induced=.12*courseConfig.gravity*liftSpeed**2*(1/maxSpeed**2-1/cruiseSpeed**2);
 const drag=(thrust*(1+highSpeedPower)-courseConfig.linearDrag*maxSpeed-induced)/maxSpeed**2;
 return {maxSpeed,thrust,drag,liftSpeed,cruiseSpeed,attitudeResponse:pitch/32,
  handling:{highSpeedPower,rollResponse:1.73+(roll-80)*.023+(roll-80)**2*.00078+(75-inertia)*.001,
   yawGain:1+(90-stability)*.012,waterGain:water/95,climbGain:climb/85,
   stallAid:(stall-60)/100,turnGain:assist/85}};
}
const s6=profile(530,85,80,85,95,85,75,85,85,85,34,112);
const arrow=profile(540,75,95,90,80,90,65,75,80,80,32,109);
const macchi=profile(710,100,65,70,90,65,100,100,75,65,35,113);
function tune({handling,...values}:ReturnType<typeof profile>){return values;}

export const raceAircraftCatalog:readonly AircraftDefinition[]=[
 {
  id:'s6',name:'Supermarine S.6',number:'R1',subtitle:'长弧保速',
  description:'姿态稳定，持续转弯时保速更好。用一次连贯的倾斜飞过长弯，稳住机翼再给足油门。',
  span:9.7,length:7.87,color:0x22528c,modelFile:'race/s6.glb',engineFocus:[0,.3,-2.7],
  propellerRadius:1.2,propellerDirection:1,cockpitEye:[0,1.03,.66],
  tuning:Object.freeze({
   ...courseConfig,...tune(s6),id:'s6',takeoffSpeed:38,
   throttleRate:.29,hullOffset:1.82,floatHalfSpan:1.40,maxBank:.74,turnRate:.66,
   raceHandling:{...s6.handling,trackResponse:2.08,throttleResponse:2.8,turnDrag:.68,arcSpeed:112,chicaneSpeed:100},
  }),
 },
 {
  id:'gloster6',name:'Gloster VI',number:'R2',subtitle:'轻快换向',
  description:'滑跑短，换坡快，适合连续航门。深坡度维持过久会掉速，尽早回正能保住下一个弯的速度。',
  span:9,length:8.23,color:0xc49a45,modelFile:'race/gloster6.glb',engineFocus:[0,.42,-2.15],
  propellerRadius:1.2,propellerDirection:1,cockpitEye:[0,1.09,.16],
  tuning:Object.freeze({
   ...courseConfig,...tune(arrow),id:'gloster6',takeoffSpeed:34.5,
   waterDrag:.112,throttleRate:.36,hullOffset:1.82,floatHalfSpan:1.16,maxBank:.81,turnRate:.77,
   raceHandling:{...arrow.handling,trackResponse:2.45,throttleResponse:3.65,turnDrag:1.66,arcSpeed:106.5,chicaneSpeed:114},
  }),
 },
 {
  ...mc72Aircraft,number:'R3',subtitle:'直道冲刺',
  description:'滑跑较长，高速推力强。提早收油，走宽一些的入弯线，出弯回正后全力加速。',
  tuning:Object.freeze({
   ...courseConfig,...tune(macchi),takeoffSpeed:41,
   waterDrag:.181,throttleRate:.205,maxBank:.66,turnRate:.59,
   raceHandling:{...macchi.handling,trackResponse:1.25,throttleResponse:1.85,turnDrag:1.2,arcSpeed:100,chicaneSpeed:89},
  }),
 },
];
export const getRaceAircraft=(id:unknown)=>raceAircraftCatalog.find(d=>d.id===id)??raceAircraftCatalog[0];

// Keep legacy model lookups valid for the archived 1929 aircraft.
export const retiredM67:AircraftDefinition={
 id:'m67',name:'Macchi M.67',number:'R3',subtitle:'意大利红 · 强劲加速',
 description:'1929年意大利三叶桨竞速机。宽W18发动机罩、红色机身与铜色翼面散热器。',
 span:9.98,length:7.65,color:0xc53421,modelFile:'race/m67.glb',engineFocus:[0,0,-2.6],
 propellerRadius:1.2,propellerDirection:1,cockpitEye:[0,.65,1],
 tuning:Object.freeze({...courseConfig,id:'m67',thrust:16,maxSpeed:134,cruiseSpeed:113,liftSpeed:35,takeoffSpeed:39,hullOffset:1.60,floatHalfSpan:1.4,attitudeResponse:2.5,maxBank:.70}),
};
