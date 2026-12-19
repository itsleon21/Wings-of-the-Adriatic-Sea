import * as T from 'three';
import {islands,hotelIsland,random,harborRunway,covePoint} from '../world/WorldConfig.ts';
import {cloudShapes,createCloudField} from './CloudShapes.ts';
import type {CloudShape} from './CloudShapes.ts';
import type {WeatherId} from './WeatherConfig.ts';
const profiles:Record<WeatherId,{count:number;width:number}>={
 sunny:{count:3,width:.75},
 cloudy:{count:34,width:1},
 rain:{count:52,width:1.45},
 fog:{count:18,width:.9},
};
const rainShapes:CloudShape[]=['bank','anvil','tower','bank','broken'];
const fairShapes:CloudShape[]=['cumulus','humilis','streak','broken','humilis'];
const cloudyShapes:Record<Exclude<CloudLayer,'cove-mist'|'pine-mist'>,CloudShape[]>={
 sea:['humilis','streak'],
 island:['tower','cumulus','humilis'],
 cruising:['cumulus','humilis','cumulus','tower','humilis','broken'],
 upper:['humilis','cumulus','bank','tower'],
 high:['streak','broken'],
};
export type CloudLayer='pine-mist'|'cove-mist'|'sea'|'island'|'cruising'|'upper'|'high';
interface CloudCell{
 x:number;z:number;y:number;width:number;height:number;depth:number;shape:CloudShape;
 variant:number;rotation:number;seed:number;island:boolean;layer:CloudLayer;density?:number;opacity?:number;anchored?:boolean;
}
/** Keep a single draw of coastal cloud banks for each uninterrupted clock window. */
export class IslandCloudWatch{
 private window='';
 private cells:CloudCell[]=[];
 private rng:()=>number;
 constructor(seed:number){this.rng=random(seed+17639);}
 at(hour:number){
  const morning=hour>=5&&hour<7,night=hour>=22||hour<3;
  const window=morning?'morning':night?'night':'';
  if(window!==this.window){
   this.window=window;this.cells=[];
   if(window){
    const pool=[...islands.filter(d=>d.id!=='cove'),hotelIsland],count=this.rng()<.5?2:3;
    for(let i=0;i<count;i++){
     const d=pool.splice(Math.floor(this.rng()*pool.length),1)[0];
     const width=Math.max(78,Math.min(315,d.rx*.7)),rotation=this.rng()*Math.PI*2;
     this.cells.push({x:d.x+(this.rng()-.5)*d.rx*.26,z:d.z+(this.rng()-.5)*d.rz*.26,
      y:Math.max(38,d.height*.56)+this.rng()*17,width,height:25+this.rng()*23,depth:width*(.68+this.rng()*.26),
      shape:this.rng()<.5?'bank':'broken',variant:i%2,rotation,seed:this.rng()*100000,
      island:true,layer:'island',anchored:true,density:.86});
    }
   }
  }
  const age=morning?hour-5:(hour+2)%24,duration=morning?2:5;
  const fade=T.MathUtils.smoothstep(Math.min(age,duration-age),0,.2);
  for(const c of this.cells)c.opacity=fade;
  return this.cells;
 }
}
export function createCloudLayout(seed:number,weather:WeatherId='cloudy'){
 const rng=random(seed),cells:CloudCell[]=[],p=profiles[weather];
 const cove=islands.find(island=>island.id==='cove')!;
 const cell=(x:number,z:number,layer:Exclude<CloudLayer,'cove-mist'|'pine-mist'>,floor=0):CloudCell=>{
  const high=layer==='high';
  const choices:CloudShape[]=weather==='cloudy'?cloudyShapes[layer]:layer==='sea'?['broken','streak','broken']:layer==='island'?['cumulus','broken','cumulus']:high?['streak','bank']:weather==='rain'?rainShapes:fairShapes;
  const shape=choices[Math.floor(rng()*choices.length)];
  const width=(layer==='sea'?100+rng()*140:layer==='island'?170+rng()*200:layer==='cruising'?280+rng()*340:layer==='upper'?580+rng()*480:(weather==='cloudy'?420+rng()*450:850+rng()*650))*p.width;
  let height=layer==='sea'?35+rng()*45:width*(shape==='tower'?.62:shape==='bank'?.34:shape==='streak'?.43:.53);
  if(weather==='cloudy'&&layer!=='sea'){
   const aspect=shape==='humilis'?.48:shape==='tower'?1.12:shape==='streak'?.48:1;
   height*=aspect*(.78+rng()*.38);
  }
  const base=layer==='sea'?65+rng()*100:layer==='island'?floor+55+rng()*140:layer==='cruising'?370+rng()*520:layer==='upper'?1450+rng()*1000:3500+rng()*1300;
  const y=Math.max(height*1.1+18,base);
  if(layer==='sea'&&Math.hypot(x-harborRunway.x,z-harborRunway.z)<650)x+=800;
  return{x,z,y,width,height,depth:width*(.6+rng()*.4),shape,variant:Math.floor(rng()*2),rotation:rng()*Math.PI*2,seed:rng()*100000,island:layer==='island',layer};
 };
 // Separate the horizontal footprints across altitude bands. This leaves open sky
 // between silhouettes even when seen from directly below or during a climb.
 const place=(candidate:CloudCell)=>{
  if(weather==='cloudy'){
   if(Math.hypot(candidate.x-cove.x,candidate.z-cove.z)<candidate.width+650)return false;
   if(cells.some(other=>Math.hypot(candidate.x-other.x,candidate.z-other.z)<(candidate.width+other.width)*1.23+185))return false;
  }
  cells.push(candidate);return true;
 };
 // Broken cumulus along the island crossings. The first group lies off the
 // departure headland, clear of the water runway even as the field drifts.
 if(weather==='sunny'||weather==='cloudy'){
  const routes=[[1860,760,240],[2260,2220,375],[1280,-1180,310],
    [-480,1560,470],[-2330,250,295],[420,420,650]];
  const routeNoise=random(seed+4971);
  for(const [i,[x,z,alt]] of routes.entries()){
   const width=(225+routeNoise()*115)*(weather==='cloudy'?1.22:1);
   const shape=i%3===1?'humilis':'cumulus';
   place({...cell(x,z,'cruising'),x:x+130*(routeNoise()-.5),z:z+180*(routeNoise()-.5),
    y:alt+35*(routeNoise()-.5),shape,width,height:width*(shape==='humilis'?.27:.39),
    depth:width*(.56+.36*routeNoise()),density:weather==='sunny'?.86:1});
  }
 }
 const remaining=weather==='cloudy'?p.count-cells.length:p.count;
 for(let i=0;i<remaining;i++){
  const band=i%10;
  const layer=weather==='sunny'?(i===0?'sea':i===1?'cruising':'upper')
   :weather==='fog'?(band<6?'sea':'cruising')
   :weather==='cloudy'?(band===0?'sea':band<7?'cruising':band<9?'upper':'high')
   :band<2?'sea':band<6?'cruising':band<9?'upper':'high';
  for(let attempt=0;attempt<28;attempt++){
   let x=(rng()-.5)*18000,z=(rng()-.5)*18000;
   if(layer==='sea'){
    const d=islands[Math.floor(rng()*islands.length)],a=rng()*Math.PI*2;
    x=d.x+Math.cos(a)*d.rx*(1.3+rng());z=d.z+Math.sin(a)*d.rz*(1.3+rng());
   }
   if(layer==='cruising'&&i%3===0){x=(rng()-.5)*11000;z=(rng()-.5)*11000;}
   const candidate=cell(x,z,layer);
   if(weather==='cloudy'&&layer==='upper'&&!cells.some(c=>c.layer==='upper')){
    candidate.shape='bank';candidate.width=Math.max(860,candidate.width);
    candidate.height=candidate.width*.33;
   }
   if(weather==='sunny'&&cells.some(c=>Math.hypot(c.x-x,c.z-z)<c.width+candidate.width+180))continue;
   if(place(candidate))break;
  }
 }
 for(const island of islands){
  const chance=weather==='sunny'?0:weather==='fog'?.4:weather==='cloudy'?.64:.72;
  const count=rng()>chance?0:weather==='sunny'||weather==='cloudy'?1:rng()<.6?1:2;
  for(let i=0;i<count;i++)place(cell(island.x+(rng()-.5)*island.rx*1.4,island.z+(rng()-.5)*island.rz*1.4,'island',island.height));
 }
 // This bank belongs to the coastline, so global wind never carries it away.
 const mist=random(seed+3807);
 for(let i=0;i<6;i++){
  const angle=(i+mist()*.42)*Math.PI/3;
  const p=covePoint(cove,cove.x+Math.cos(angle)*(cove.rx+32+mist()*75),cove.z+Math.sin(angle)*(cove.rz+24+mist()*68));
  cells.push({
   ...p,
   y:21+mist()*55,width:104+mist()*181,height:15+mist()**1.45*51,depth:54+mist()*95,
   shape:i%3===0?'broken':'streak',variant:i%2,rotation:angle+(mist()-.5)*.46,seed:mist()*100000,
   island:false,layer:'cove-mist',density:weather==='sunny'?.41:weather==='fog'?.67:.51,
  });
 }
 return cells;
}
/** Match the baked cloud boundary, including gaps between fragmented lobes. */
export function cloudImmersionAt(point:T.Vector3,cells:ReturnType<typeof createCloudLayout>,drift=new T.Vector3(),scale=1,atlas?:Uint8Array){
 let amount=0;
 for(const c of cells){
  const anchored=c.anchored||c.layer==='cove-mist',dx=point.x-c.x-(anchored?0:drift.x),dz=point.z-c.z-(anchored?0:drift.z),cs=Math.cos(c.rotation),sn=Math.sin(c.rotation),w=c.width*scale,h=c.height*scale,d=c.depth*scale;
  const x=(dx*cs+dz*sn)/w,y=(point.y-c.y)/h,z=(-dx*sn+dz*cs)/d;
  if(Math.abs(x)>2.1||y< -1.4||y>2.1||Math.abs(z)>1.6)continue;
  if(atlas){
   // Same local box, trilinear interpolation and edge erosion as density() in GLSL.
   const u=x/1.8,v=(y-.4)/1.5,t=z/1.3;
   if(Math.max(Math.abs(u),Math.abs(v),Math.abs(t))>=1)continue;
   const kind=cloudShapes.indexOf(c.shape)*2+c.variant;
   const raw=sampleDensity(atlas,kind,u,v,t);
   const weight=(c.density??1)*(c.opacity??1);
   const evolved=T.MathUtils.smoothstep(raw,(1-Math.min(1,weight))*.42,1);
   const mass=(raw*.35+evolved*.65)*weight*(.46+.54*T.MathUtils.smoothstep(v,-.52,.52));
   amount=Math.max(amount,1-Math.exp(-3.4*mass));
   continue;
  }
  const key=c.shape+':'+c.variant;let field=immersionFields.get(key);if(!field){field=createCloudField(c.shape,57+c.variant*83);immersionFields.set(key,field);}
  const distance=field(x,y,z)*Math.min(w,h,d);
  amount=Math.max(amount,(1-T.MathUtils.smoothstep(distance,-35,65))*(c.density??1)*(c.opacity??1));
 }
 return amount;
}
const immersionFields=new Map<string,ReturnType<typeof createCloudField>>();

export const cloudResolution=64;
function sampleDensity(data:Uint8Array,kind:number,u:number,v:number,w:number){
 const n=cloudResolution,m=(n-1)*.5;
 const x=(u+1)*m,y=(v+1)*m,z=(w+1)*m;
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
 const start=((kind*n+k)*n+j)*n+i;
 let result=0;
 for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++){
  const a=start+dz*n*n+dy*n;
  result+=(data[a]+(x-i)*(data[a+1]-data[a]))*(dy?y-j:1-(y-j))*(dz?z-k:1-(z-k));
 }
 return result/255;
}
