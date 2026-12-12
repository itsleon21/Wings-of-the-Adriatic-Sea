import * as T from 'three';
import {allLandforms,harborLocal,islands,terrainHeight,townLocal} from './WorldConfig.ts';
import {mooringSites} from './Moorings.ts';
import {breakwaterLayout,inTakeoffChannel,quayFingers} from './IslandDetails.ts';
export const wantsNightMooring=(hour:number)=>hour>=18||hour<6;

/** Overnight slots sit behind the breakwater heads or beside a dedicated island jetty. */
export function insideNightHarbor(home:string,x:number,z:number){
 const island=islands.find(d=>d.id===home);
 if(island&&(home==='town'||home==='harbor')){
  const p=home==='town'?townLocal(island,x,z):harborLocal(island,x,z);
  return Math.abs(p.x-island.x)<island.rx*.41&&p.z-island.z<island.rz*(home==='town'?.85:.70);
 }
 const jetty=mooringSites.find(site=>site.id===home)!;
 return Math.hypot(x-jetty.x,z-jetty.z)<(home==='hotel'?360:380);
}

type NightSlot={home:string;cell:number;point:T.Vector3};
const berthStep=40,berthSize=301;
const berthOrigin=-6000;
const blockedShipEdges=new Set<number>();
const shipEdge=(a:number,b:number)=>Math.min(a,b)*berthSize*berthSize+Math.max(a,b);
let slots:NightSlot[]|undefined,berthGrid:Uint8Array|undefined;
const bayIslands=islands.filter(d=>d.id==='harbor'||d.id==='town');
const bayWalls=bayIslands.flatMap(d=>breakwaterLayout(d).flatMap(arm=>arm.points.slice(1).map((end,i)=>({start:arm.points[i],end}))));
const boatPiers=bayIslands.flatMap(d=>quayFingers(d).map(p=>({start:p,end:{x:p.x-p.nx*58,z:p.z-p.nz*58}})));
const piers=[...bayWalls,...boatPiers,...mooringSites.map(s=>({start:{x:s.shoreX,z:s.shoreZ},end:s}))];
const pineQuay=mooringSites.find(s=>s.id==='pine')!;
piers.push({start:{x:pineQuay.x-44,z:pineQuay.z},end:{x:pineQuay.x+44,z:pineQuay.z}});
const berthPoint=(cell:number)=>new T.Vector3(berthOrigin+cell%berthSize*berthStep,0,berthOrigin+Math.floor(cell/berthSize)*berthStep);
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
function shipGrid(){
 if(berthGrid)return berthGrid;
 berthGrid=new Uint8Array(berthSize*berthSize);
 for(let cell=0;cell<berthGrid.length;cell++){
  const {x,z}=berthPoint(cell);
  if(safeShipWater(x,z))berthGrid[cell]=1;
 }
 return berthGrid;
}
function shelteredSlots(){
 if(slots)return slots;
 slots=[];
 for(const [cell,open] of shipGrid().entries()){
  if(!open)continue;
  const point=berthPoint(cell),{x,z}=point;
  for(const site of mooringSites){
   if(site.id==='cove'||!insideNightHarbor(site.id,x,z))continue;
   if((site.id==='town'||site.id==='harbor')&&Math.hypot(x-site.shoreX,z-site.shoreZ)>islands.find(d=>d.id===site.id)!.rx*.63)continue;
   if(mooringSites.some(berth=>Math.hypot(berth.berth.x-x,berth.berth.z-z)<85))continue;
   if(allLandforms.some(land=>inTakeoffChannel(land,x,z,35)))continue;
   slots.push({home:site.id,cell,point});
  }
 }
 return slots;
}

export function clearShipPassage(a:T.Vector3,b:T.Vector3){
 const samples=Math.max(1,Math.ceil(a.distanceTo(b)/12));
 for(let i=1;i<=samples;i++){
  const x=T.MathUtils.lerp(a.x,b.x,i/samples),z=T.MathUtils.lerp(a.z,b.z,i/samples);
  if(!safeShipWater(x,z))return false;
 }
 return true;
}

export function prepareNightBerths(){shelteredSlots();}

/** A route starts at the current ship position and ends at the closest available sheltered slot. */
export function routeToNightBerth(position:T.Vector3,occupied:readonly T.Vector3[],allows:(point:T.Vector3)=>boolean){
 const grid=shipGrid(),unavailable=new Uint8Array(grid.length);
 const start=position.clone().setY(0);
 const cellX=Math.round((start.x-berthOrigin)/berthStep),cellZ=Math.round((start.z-berthOrigin)/berthStep);
 for(const berth of occupied){
  const cx=Math.round((berth.x-berthOrigin)/berthStep),cz=Math.round((berth.z-berthOrigin)/berthStep);
  for(let z=Math.max(0,cz-2);z<=Math.min(berthSize-1,cz+2);z++){
   for(let x=Math.max(0,cx-2);x<=Math.min(berthSize-1,cx+2);x++){
    const cell=z*berthSize+x;
    if(berthPoint(cell).distanceToSquared(berth)<62*62)unavailable[cell]=1;
   }
  }
 }
 const candidates=shelteredSlots().filter(slot=>!unavailable[slot.cell]&&allows(slot.point))
  .sort((a,b)=>a.point.distanceToSquared(start)-b.point.distanceToSquared(start));
 const closest=candidates[0];
 if(!closest)return;
 const entries:number[]=[];
 for(let range=1;range<=3&&!entries.length;range++){
  for(let z=Math.max(0,cellZ-range);z<=Math.min(berthSize-1,cellZ+range);z++){
   for(let x=Math.max(0,cellX-range);x<=Math.min(berthSize-1,cellX+range);x++){
    const cell=z*berthSize+x,entry=berthPoint(cell);
    if(grid[cell]&&!unavailable[cell]&&clearShipPassage(start,entry))entries.push(cell);
   }
  }
 }
 // Hull clearance is verified along each edge, including gaps between grid samples.
 // Cache any failed edges and search again without that shortcut.
 while(entries.length){
  const from=new Int32Array(grid.length).fill(-1),queue=[...entries];
  for(const cell of entries)from[cell]=cell;
  for(let i=0;i<queue.length&&from[closest.cell]<0;i++){
   const cell=queue[i],x=cell%berthSize,z=Math.floor(cell/berthSize);
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){
    const nx=x+dx,nz=z+dz,next=nz*berthSize+nx;
    if(nx<0||nz<0||nx>=berthSize||nz>=berthSize||!grid[next]||unavailable[next]||from[next]!==-1)continue;
    if(dx&&dz&&(!grid[z*berthSize+nx]||!grid[nz*berthSize+x]))continue;
    if(blockedShipEdges.has(shipEdge(cell,next)))continue;
    from[next]=cell;queue.push(next);
   }
  }
  const slot=candidates.find(candidate=>from[candidate.cell]>=0);
  if(!slot)return;
  const cells:number[]=[];
  let blocked=false;
  for(let cell=slot.cell;;cell=from[cell]){
   cells.push(cell);
   const parent=from[cell];
   if(parent===cell)break;
   if(!clearShipPassage(berthPoint(parent),berthPoint(cell))){
    blockedShipEdges.add(shipEdge(parent,cell));blocked=true;
   }
  }
  if(blocked)continue;
  const points=[start,...cells.reverse().map(berthPoint)],path=new T.CurvePath<T.Vector3>();
  for(let i=1;i<points.length;i++){
   if(points[i-1].distanceToSquared(points[i])>.001)path.add(new T.LineCurve3(points[i-1],points[i]));
  }
  return {path,home:slot.home,point:slot.point};
 }
}
