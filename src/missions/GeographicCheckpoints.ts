import {harborRoutePoint} from '../world/Moorings.ts';

// Use the same berth and heading as the departure channel. Lateral offsets
// let distinct activities approach different parts of the same coast.
export function coastalCheckpoint(island:string,altitude:number,reach=880,lateral=0){
 const point=harborRoutePoint(island,altitude,reach);
 if(lateral===0)return point;
 const berth=harborRoutePoint(island,altitude,0);
 const length=Math.hypot(point.x-berth.x,point.z-berth.z);
 return {x:point.x+(point.z-berth.z)*lateral/length,y:altitude,z:point.z-(point.x-berth.x)*lateral/length};
}

export function observationCheckpoint(island:string){
 return {name:'外海观察点',position:coastalCheckpoint(island,120,900)};
}

export const festivalCheckpoints=[
 {name:'开幕航标',altitude:110,reach:1000,lateral:480},
 {name:'定点着水',altitude:0,reach:700,lateral:180},
 {name:'水上滑行标',altitude:0,reach:380,lateral:180},
 {name:'浮标折返点',altitude:0,reach:450,lateral:-180},
 {name:'离水冲刺门',altitude:70,reach:950,lateral:-180},
].map(({name,altitude,reach,lateral})=>({name,point:coastalCheckpoint('town',altitude,reach,lateral)}));

export function nearTourOrigin(x:number,z:number){
 const home=harborRoutePoint('harbor',0,0);
 return Math.hypot(x-home.x,z-home.z)<=450;
}
