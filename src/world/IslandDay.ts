// Local civil time. Soft shoulders keep visible traffic continuous across shifts.
function ramp(h:number,start:number,end:number){
 const t=Math.max(0,Math.min(1,(h-start)/(end-start)));
 return t*t*(3-2*t);
}
function shift(h:number,start:number,end:number,fade:number){
 return ramp(h,start,start+fade)*(1-ramp(h,end-fade,end));
}
export function islandDay(hour:number){
 const h=((hour%24)+24)%24;
 const morning=shift(h,5.7,10,.85),evening=shift(h,15.5,19.6,.85);
 return {
  mills:shift(h,6.35,18.5,.75)*(1-.76*shift(h,11.8,14,.5)),
  gulls:shift(h,5.35,19.75,1),
  embers:1-.91*shift(h,0,6,.85),
  feeding:morning+evening,
  // Street lamps stay on. Residential windows dim after the last service.
  windows:.18+.82*shift(h,4.8,23.95,1.45),
  fishing:.42+.58*(morning+evening),
  leisure:.34+.66*shift(h,8,18,1.6)
 };
}
