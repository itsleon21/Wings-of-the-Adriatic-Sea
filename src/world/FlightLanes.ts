import * as T from 'three';
import {allLandforms,islands,terrainHeight} from './WorldConfig.ts';
import {harborRoutePoint,mooringSites} from './Moorings.ts';
import {boatplaneHulls} from './HullContact.ts';
import {breakwaterLayout,quayFingers} from './IslandDetails.ts';
const bayIslands=islands.filter(d=>d.id==='harbor'||d.id==='town');
const bayWalls=bayIslands.flatMap(d=>breakwaterLayout(d).flatMap(arm=>arm.points.slice(1).map((end,i)=>({start:arm.points[i],end}))));
const boatPiers=bayIslands.flatMap(d=>quayFingers(d).map(p=>({start:p,end:{x:p.x-p.nx*58,z:p.z-p.nz*58}})));
const piers=[...bayWalls,...boatPiers,...mooringSites.map(s=>({start:{x:s.shoreX,z:s.shoreZ},end:s}))];
const pineQuay=mooringSites.find(s=>s.id==='pine')!;
piers.push({start:{x:pineQuay.x-44,z:pineQuay.z},end:{x:pineQuay.x+44,z:pineQuay.z}});
export function safeShipWater(x:number,z:number,clearance=27){
 if(Math.abs(x)>5860||z< -5920||z>5860)return false;
 for(const {start,end} of piers){
  if(Math.abs(x-start.x)>280||Math.abs(z-start.z)>280)continue;
  const dx=end.x-start.x,dz=end.z-start.z;
  const along=T.MathUtils.clamp(((x-start.x)*dx+(z-start.z)*dz)/(dx*dx+dz*dz),0,1);
  if(Math.hypot(x-start.x-along*dx,z-start.z-along*dz)<clearance)return false;
 }
 const margin=clearance*23/27;
 return [-margin,margin].every(dx=>[-margin,margin].every(dz=>allLandforms.every(land=>terrainHeight(land,x+dx,z+dz)<-2.5)));
}
export const services=[
 {id:'s56',ports:['harbor','hotel'],harborOffset:-72,harborStart:330,speed:25,cruiseSpeed:33,altitude:82,scale:1.24,waterline:boatplaneHulls.s56.waterline*1.24},
 {id:'fba17',ports:['harbor','coral','pine'],harborOffset:62,harborStart:320,speed:28,cruiseSpeed:39,altitude:104,scale:1.52,waterline:boatplaneHulls.fba17.waterline*1.52},
 {id:'parasol',ports:['harbor','town'],harborOffset:-12,harborStart:425,speed:30,cruiseSpeed:37,altitude:116,scale:1.37,waterline:boatplaneHulls.parasol.waterline*1.37},
] as const;
export const turnRadius=20;
function runway(id:string,baseOffset:number,baseStart:number,offset=0,advance=0){
 const berth=harborRoutePoint(id,0,0),out=harborRoutePoint(id,0,100);
 const outward=new T.Vector3(out.x-berth.x,0,out.z-berth.z).normalize();
 const across=new T.Vector3(outward.z,0,-outward.x);
 const start=id==='harbor'?baseStart:id==='pine'?100:165;
 const center=new T.Vector3(berth.x,0,berth.z).addScaledVector(outward,start+advance)
  .addScaledVector(across,offset+(id==='harbor'?baseOffset:id==='pine'?-40:0));
 const point=(distance:number,offset:number)=>center.clone().addScaledVector(outward,distance).addScaledVector(across,offset);
 return {id,outward,across,point};
}
export type Runway=ReturnType<typeof runway>;

const taxiBerths=[[50,-48],[36,35],[62,35]] as const;

// Fit both approaches together so the parked heading also leads into departure.
function dockTracks(runway:Runway,index=0){
 const jetty=mooringSites.find(site=>site.id===runway.id)!;
 const base=runway.id==='harbor';
 const [along,side]=base?taxiBerths[index]:runway.id==='pine'?[jetty.length+20,-30]:[jetty.length,-34];
 const arrival=runway.point(0,turnRadius),departure=runway.point(0,-turnRadius);
 for(const shift of [0,12,25,40,60,85]){
  const dock=new T.Vector3(jetty.shoreX+(along+shift)*jetty.dx+side*jetty.dz,0,
   jetty.shoreZ+(along+shift)*jetty.dz-side*jetty.dx);
  for(const angle of [0,180,45,-45,90,-90,135,-135]){
   const tangent=new T.Vector3(jetty.dx,0,jetty.dz).applyAxisAngle(new T.Vector3(0,1,0),angle*Math.PI/180);
   for(const reach of [45,75,110,150]){
    const inbound=new T.CubicBezierCurve3(arrival,arrival.clone().addScaledVector(runway.outward,-reach),dock.clone().addScaledVector(tangent,-reach),dock);
    const outbound=new T.CubicBezierCurve3(dock,dock.clone().addScaledVector(tangent,reach),departure.clone().addScaledVector(runway.outward,-reach),departure);
    if([inbound,outbound].every(path=>path.getSpacedPoints(Math.ceil(path.getLength()/4)).every(p=>safeShipWater(p.x,p.z,13))))return {inbound,outbound};
   }
  }
 }
 return undefined;
}

function stopsFor(service:typeof services[number],index:number){
  const stops=service.ports.map(id=>{
   for(const advance of [0,100,200,350])for(const offset of [0,-60,60,-120,120,-200,200]){
    const port=runway(id,service.harborOffset,service.harborStart,offset,advance);
    if(![-turnRadius,turnRadius].every(side=>Array.from({length:71},(_,i)=>port.point(i*5,side)).every(p=>safeShipWater(p.x,p.z,13))))continue;
    const tracks=dockTracks(port,index);
    if(tracks)return {port,tracks};
   }
   throw new Error('No clear flying boat runway: '+id+' '+index);
  });

 return stops;
}
export const flightStops=services.map(stopsFor);

// Bin the curved taxi tracks and the low 475 m of each approach in 100 m cells.
// Cover the fuselage, wing tips, vessel radius and a small navigation margin.
const cells=new Map<number,{x:number;z:number;r2:number}[]>();
function reserve(p:T.Vector3,r:number){
 const mark={x:p.x,z:p.z,r2:r*r};
 for(let i=Math.floor((p.x-r)/100);i<=Math.floor((p.x+r)/100);i++)
  for(let j=Math.floor((p.z-r)/100);j<=Math.floor((p.z+r)/100);j++){
   const key=i*256+j;
   if(!cells.has(key))cells.set(key,[]);
   cells.get(key)!.push(mark);
  }
}
for(const {port,tracks} of flightStops.flat()){
 for(const path of [tracks.inbound,tracks.outbound])
  for(const p of path.getSpacedPoints(Math.ceil(path.getLength()/12)))reserve(p,43);
 for(let d=0;d<=480;d+=20)reserve(port.point(d,0),68);
}
for(const site of mooringSites){
 if(site.id==='cove')continue;
 for(let d=0;d<=540;d+=20){
  const p=harborRoutePoint(site.id,0,d);
  reserve(new T.Vector3(p.x,0,p.z),55);
 }
}
export function flightLane(x:number,z:number){
 const list=cells.get(Math.floor(x/100)*256+Math.floor(z/100));
 if(list)for(const p of list)if((p.x-x)**2+(p.z-z)**2<p.r2)return true;
 return false;
}
