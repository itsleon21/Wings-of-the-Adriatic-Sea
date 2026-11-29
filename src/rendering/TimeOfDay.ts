export const timePresets={morning:{name:'晨',hour:6.12},noon:{name:'午',hour:12},dusk:{name:'昏',hour:17.88},night:{name:'夜',hour:23}} as const;
export type TimeId=keyof typeof timePresets;
export const timeIds=Object.keys(timePresets) as TimeId[];
export function resolveTime(value:string|null):TimeId|undefined{return timeIds.includes(value as TimeId)?value as TimeId:undefined;}
const wrap=(h:number)=>(h%24+24)%24;
export function daylightAt(hour:number){
 const h=wrap(hour),elevation=Math.sin((h-6)/24*Math.PI*2),day=Math.max(0,Math.min(1,(elevation+.16)/.48)),nightness=1-Math.max(0,Math.min(1,(elevation+.14)/.20)),warm=(1-nightness)*(1-Math.max(0,elevation));
 const angle=(h-6)/24*Math.PI*2;const raw=[Math.cos(angle),elevation,.35] as const;
 const moonAngle=(h-18)/24*Math.PI*2;
 const moonDirection=[Math.cos(moonAngle),Math.sin(moonAngle),-.35] as const;
 const blend=Math.min(1,day/.18);
 const direction=[moonDirection[0]*(1-blend)+raw[0]*blend,Math.max(.04,moonDirection[1])*(1-blend)+Math.max(-.12,raw[1])*blend,moonDirection[2]*(1-blend)+raw[2]*blend];
 const sunset=(1-Math.cos(angle))/2;
 const color=[1,.91-warm*(.13+.18*sunset),.74-warm*(.32+.13*sunset)];
 const phase:TimeId=h<5||h>=21?'night':h<10?'morning':h<16?'noon':h<21?'dusk':'night';
 return{hour:h,sunset,solarElevation:elevation,solarDirection:raw,moonDirection,phase,day,warm,nightness,direction,color,label:`${String(Math.floor(h)).padStart(2,'0')}:${String(Math.floor(h%1*60)).padStart(2,'0')}`};
}
export type DaylightValues=ReturnType<typeof daylightAt>;
export const dayCycleSeconds=24*60;
/** One full day takes 24 real minutes (60 seconds per game hour). All clocks stop on pause, help or hidden pages. */
export class TimeOfDay{
 hour=8;automatic=true;private chosen:TimeId='morning';private destination?:number;
 constructor(id?:TimeId){if(id){this.hour=timePresets[id].hour;this.chosen=id;}}
 select(id:TimeId,instant=false){this.automatic=false;this.chosen=id;this.destination=timePresets[id].hour;if(instant){this.hour=this.destination;this.destination=undefined;}}
 waitUntil(hour:number){
  this.hour=wrap(hour);this.chosen=this.current.phase;this.destination=undefined;
 }
 setAutomatic(value:boolean){this.automatic=value;if(!value)this.chosen=this.current.phase;if(value)this.destination=undefined;}
 update(dt:number,active:boolean){if(!active||!Number.isFinite(dt)||dt<=0)return;
  if(this.destination!==undefined){const delta=wrap(this.destination-this.hour+12)-12;this.hour=wrap(this.hour+delta*(1-Math.exp(-dt*.65)));if(Math.abs(delta)<.005){this.hour=this.destination;this.destination=undefined;}}
  else if(this.automatic)this.hour=wrap(this.hour+dt*24/dayCycleSeconds);
 }
 get selection(){return this.automatic?this.current.phase:this.chosen;}
 get current(){return daylightAt(this.hour);}
}
