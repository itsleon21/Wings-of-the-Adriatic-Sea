import {random,smooth,islands} from '../world/WorldConfig.ts';
import {dayCycleSeconds} from './TimeOfDay.ts';
export type WeatherId='sunny'|'cloudy'|'rain'|'fog';
export interface WeatherValues {coverage:number;density:number;sun:number;ambient:number;haze:number;fogNear:number;fogFar:number;rain:number;wind:number;wetness:number;tint:number[]}
export const weatherPresets:Record<WeatherId,WeatherValues&{name:string}>={
 sunny:{name:'晴天',coverage:.055,density:.65,sun:3.6,ambient:.16,haze:1.7,fogNear:4500,fogFar:18500,rain:0,wind:.25,wetness:0,tint:[.65,.69,.68]},
 cloudy:{name:'多云',coverage:.58,density:.85,sun:2.15,ambient:.44,haze:2.8,fogNear:3400,fogFar:14500,rain:0,wind:.48,wetness:0,tint:[.67,.68,.67]},
 rain:{name:'雨天',coverage:.995,density:1.6,sun:.32,ambient:.68,haze:6.5,fogNear:650,fogFar:4600,rain:1,wind:.85,wetness:1,tint:[.49,.51,.52]},
 fog:{name:'多雾',coverage:.67,density:.78,sun:.95,ambient:.66,haze:5.8,fogNear:250,fogFar:2400,rain:0,wind:.12,wetness:.28,tint:[.73,.74,.72]},
};
const maxRainSeconds=dayCycleSeconds/6,weatherFade=7;
export const morningFogWindow=(hour:number)=>hour>=3.5&&hour<6;
export const weatherIds=Object.keys(weatherPresets) as WeatherId[];
export const resolveWeather=(value:string|null|undefined):WeatherId=>value==='overcast'?'cloudy':weatherIds.includes(value as WeatherId)?value as WeatherId:'sunny';
const clone=(w:WeatherValues):WeatherValues=>({coverage:w.coverage,density:w.density,sun:w.sun,ambient:w.ambient,haze:w.haze,fogNear:w.fogNear,fogFar:w.fogFar,rain:w.rain,wind:w.wind,wetness:w.wetness,tint:[...w.tint]});
type Position={x:number;y:number;z:number};
export interface RainCell {x:number;z:number;radius:number;strength:number;electric?:boolean}
interface Band extends RainCell {
 originX:number;originZ:number;vx:number;vz:number;start:number;end:number;peak:number
}
export function rainAt(cell:RainCell,p:Position){
 const x=(p.x-cell.x)/cell.radius,z=(p.z-cell.z)/cell.radius;
 const r=Math.hypot(x+.11*Math.sin(5*z+2*x),z+.09*Math.sin(6*x-3*z));
 return cell.strength*(1-smooth(.39,1,r))*(1-smooth(530,860,p.y));
}
// A passing front follows a world-space track, independent of subsequent camera motion.
export class WeatherController{
 cell?:RainCell;
 private track={x:0,z:0,dx:0,dz:0,peak:0};
 readonly bands:Band[]=[];
 private firstBreak=true;
 private breakLight=0;
 private residual=0;
 clearing=0;
 get backgroundWind(){return this.cell?weatherPresets.cloudy.wind:this.current.wind;}
 private fade=weatherFade;
 get localWeather(){return this.cell&&this.current.rain<.08?'cloudy':this.target;}
 private scheduleRain(observer?:Position){
  this.select('rain');
  if(!observer)return;
  const angle=this.rng()*Math.PI*2, speed=12+this.rng()*15;
  const anchor=this.rng()<.6?observer:islands[Math.floor(this.rng()*islands.length)];
  const radius=1450+this.rng()*1650;
  const offset=(this.rng()-.5)*radius;
  this.track={x:anchor.x-Math.sin(angle)*offset,z:anchor.z+Math.cos(angle)*offset,
   dx:speed*Math.cos(angle),dz:speed*Math.sin(angle),peak:.55+.45*this.rng()};
  this.cell={x:0,z:0,radius,strength:0,electric:this.track.peak>.84};
  // Secondary showers drift over different basins, never following the aircraft.
  // Stagger their life cycles inside the same four-hour weather window.
  const count=this.rng()<.40?2:1;
  const candidates=islands.filter(i=>Math.hypot(i.x-this.track.x,i.z-this.track.z)>3200);
  for(let i=0;i<count&&candidates.length;i++){
   const target=candidates.splice(Math.floor(this.rng()*candidates.length),1)[0];
   const heading=angle+this.rng()*1.5-.75,pace=8+this.rng()*12;
   const start=this.rainDuration*(.05+i*.18+this.rng()*.12);
   const end=this.rainDuration*(.79+this.rng()*.20);
   this.bands.push({x:target.x,z:target.z,originX:target.x,originZ:target.z,
    radius:1020+this.rng()*950,strength:0,start,end,peak:.48+.39*this.rng(),
    vx:Math.cos(heading)*pace,vz:Math.sin(heading)*pace});
  }
 }

 target:WeatherId;readonly current:WeatherValues;automatic=true;private from:WeatherValues;private transition=1;private elapsed=0;private nextChange=210;private rng:()=>number;private rainDuration=0;
 constructor(initial:WeatherId='sunny',seed=Math.floor(Math.random()*2**32)){this.rng=random(seed);this.target=initial;this.current=clone(weatherPresets[initial]);this.from=clone(this.current);this.nextChange=55+75*this.rng();this.rainDuration=this.randomRainDuration();}
 private randomRainDuration(){return 54+this.rng()*(maxRainSeconds-weatherFade-.1-54);}
 select(id:WeatherId,immediate=false){if(id==='rain'&&this.target==='rain'&&!this.cell)return;if(id==='rain')this.rainDuration=this.randomRainDuration();this.bands.length=0;this.cell=undefined;this.breakLight=0;this.fade=weatherFade;this.target=id;this.from=clone(this.current);this.transition=immediate?1:0;this.elapsed=0;if(immediate)Object.assign(this.current,clone(weatherPresets[id]));}
 setAutomatic(enabled:boolean){this.automatic=enabled;if(this.target!=='rain')this.elapsed=0;}
 update(dt:number,advance=true,hour=12,touring=false,observer?:Position){
  if(!Number.isFinite(dt)||dt<=0)return;dt=Math.min(dt,.1);
  if(advance){
   this.elapsed+=dt;
   const morning=morningFogWindow(hour);
   if(this.target==='rain'){
    if(this.elapsed>=this.rainDuration){this.select('cloudy');this.nextChange=65+this.rng()*85;}
   }else if(this.automatic){
    if(this.target==='fog'&&!morning)this.select('sunny');
    if(this.elapsed>=this.nextChange){
     // Broad overnight bias without an on/off boundary at 04:00.
     const night=.5+.5*Math.cos((hour-2)*Math.PI/12);
     const first=this.firstBreak&&this.target==='cloudy';
     const chance=(.29+.22*night+(first?.095:0))*(touring?.21:1);
     if(this.target==='cloudy')this.firstBreak=false;
     if(this.target==='cloudy'&&this.rng()<chance)this.scheduleRain(observer);
     else if(morning&&this.target!=='fog'&&this.rng()<.29)this.select('fog');
     else this.select(this.target==='cloudy'?'sunny':'cloudy');
     this.fade=15+this.rng()*19;
     if(this.target==='sunny')this.breakLight=1;
     this.nextChange=this.target==='cloudy'?
      (this.firstBreak?68+this.rng()*85:70+this.rng()*105):105+this.rng()*180;
    }
   }
  }
  this.transition=Math.min(1,this.transition+dt/this.fade);const t=this.transition*this.transition*(3-2*this.transition),to=weatherPresets[this.cell?'cloudy':this.target];
  for(const key of Object.keys(this.from) as (keyof WeatherValues)[]){if(key==='tint'){this.current.tint=this.from.tint.map((v,i)=>v+(to.tint[i]-v)*t);}else this.current[key]=this.from[key]+(to[key]-this.from[key])*t;}
  if(this.cell&&observer){
   const c=this.cell,k=this.track,offset=this.elapsed-this.rainDuration*.5;
   c.x=k.x+k.dx*offset;c.z=k.z+k.dz*offset;
   c.strength=k.peak*t*smooth(0,17,this.rainDuration-this.elapsed);
   let intensity=rainAt(c,observer);
   for(const band of this.bands){
    const age=this.elapsed-(band.start+band.end)*.5;
    band.x=band.originX+age*band.vx;
    band.z=band.originZ+age*band.vz;
    const phase=(this.elapsed-band.start)/(band.end-band.start);
    band.strength=band.peak*smooth(0,.25,phase)*(1-smooth(.68,1,phase));
    intensity=Math.max(intensity,rainAt(band,observer));
   }
   for(const key of ['rain','wetness','sun','ambient','haze','fogNear','fogFar','density','coverage','wind'] as const){
    this.current[key]+=(weatherPresets.rain[key]-this.current[key])*intensity;
   }
   this.current.tint.forEach((v,i)=>this.current.tint[i]=v+(weatherPresets.rain.tint[i]-v)*intensity);
  }
  if(advance){
   this.residual=Math.max(this.current.rain,this.residual*Math.exp(-dt/58));
   const gap=this.breakLight*smooth(0,8,this.elapsed)*(1-smooth(12,43,this.elapsed));
   this.clearing=this.automatic?Math.max(this.residual,gap*.74)*(1-smooth(.03,.54,this.current.rain)):0;
   if(this.automatic){
    this.current.wetness=Math.max(this.current.wetness,this.residual*.8);
    this.current.sun+=this.clearing*.68;
   }
  }
 }
 get settled(){return this.transition===1;}
}
