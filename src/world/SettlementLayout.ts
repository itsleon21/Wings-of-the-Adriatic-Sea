import {harborPoint,harborLocal,townPoint,townYaw} from './WorldConfig.ts';
import {coastalLandmarkOccupied,coastalLandmarkSites} from './CoastalLandmarkSites.ts';
import {churchSite} from './ChurchSite.ts';
import {contourRoad} from './ContourRoad.ts';
import {terrainHeight,random} from './WorldConfig.ts';
import type {IslandDefinition} from './WorldConfig.ts';
import {waterfrontPoint,inTakeoffChannel} from './IslandDetails.ts';

export const houseKinds=['HouseFisher','HouseTownhouse','HouseArcade','HouseVilla','HouseWorkshop','HouseTerrace','HouseLoggia','HousePalazzo','HouseBoatyard','HouseMill','HouseMillTall','HouseMillSquare','HouseGranary','HouseMarketHall'] as const;
export type HouseKind=typeof houseKinds[number];
export type District='waterfront'|'village'|'hillside';
export interface HousePlot {kind:HouseKind;district:District;x:number;z:number;ground:number;low:number;width:number;depth:number;height:number;angle:number;tint:number[]}
export interface VillageRoad {points:{x:number;z:number}[];width:number}
export interface VillagePlaza {x:number;z:number;radius:number;market?:boolean}
export interface SettlementLayout {houses:HousePlot[];roads:VillageRoad[];plazas:VillagePlaza[]}
const clamp=(x:number,a:number,b:number)=>Math.min(b,Math.max(a,x));
const dimensions:Record<HouseKind,[number,number,number]>={HouseFisher:[12,8,11],HouseTownhouse:[12,15,14],HouseArcade:[19,12,15],HouseVilla:[19,10,17],HouseWorkshop:[23,8,15],HouseTerrace:[19,11,17],HouseLoggia:[25,10,14],HousePalazzo:[18,20,17],HouseBoatyard:[29,10,19],HouseMill:[16,15,14],HouseMillTall:[16,17,14],HouseMillSquare:[17,14,15],HouseGranary:[25,11,17],HouseMarketHall:[24,10,16]};
export function plotCorners(p:HousePlot,padding=0){const w=p.width*.66+padding,d=p.depth*.66+padding,c=Math.cos(p.angle),s=Math.sin(p.angle);return[[-w,-d],[w,-d],[w,d],[-w,d]].map(([x,z])=>({x:p.x+x*c+z*s,z:p.z-x*s+z*c}));}
/** Exact separating axes keep rotated roofs and balconies out of neighbouring plots. */
export function plotsOverlap(a:HousePlot,b:HousePlot,padding=0){
 const ac=plotCorners(a,padding),bc=plotCorners(b,padding);
 for(const p of[a,b])for(const axis of[{x:Math.cos(p.angle),z:-Math.sin(p.angle)},{x:Math.sin(p.angle),z:Math.cos(p.angle)}]){
  const aa=ac.map(v=>v.x*axis.x+v.z*axis.z),bb=bc.map(v=>v.x*axis.x+v.z*axis.z);
  if(Math.max(...aa)<=Math.min(...bb)||Math.max(...bb)<=Math.min(...aa))return false;
 }return true;
}
export function plotContains(p:HousePlot,x:number,z:number,padding=0){const dx=x-p.x,dz=z-p.z,c=Math.cos(p.angle),s=Math.sin(p.angle);return Math.abs(dx*c-dz*s)<p.width*.66+padding&&Math.abs(dx*s+dz*c)<p.depth*.66+padding;}
const segmentDistance=(x:number,z:number,a:{x:number;z:number},b:{x:number;z:number})=>{const dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);};
export function nearRoad(x:number,z:number,road:VillageRoad,clearance:number){for(let i=1;i<road.points.length;i++)if(segmentDistance(x,z,road.points[i-1],road.points[i])<road.width/2+clearance)return true;return false;}

export function layoutOccupied(layout:SettlementLayout,x:number,z:number,padding=0){return layout.houses.some(p=>plotContains(p,x,z,padding))||layout.plazas.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+padding)||layout.roads.some(road=>nearRoad(x,z,road,padding));}
export function roadIntersectsPlot(road:VillageRoad,p:HousePlot,padding=0){
 const c=Math.cos(p.angle),s=Math.sin(p.angle),w=p.width*.66+road.width/2+padding,d=p.depth*.66+road.width/2+padding;
 const local=(q:{x:number;z:number})=>({x:(q.x-p.x)*c-(q.z-p.z)*s,z:(q.x-p.x)*s+(q.z-p.z)*c});
 for(let i=1;i<road.points.length;i++){
  const a=local(road.points[i-1]),b=local(road.points[i]);let near=0,far=1,hit=true;
  for(const [origin,delta,extent] of[[a.x,b.x-a.x,w],[a.z,b.z-a.z,d]]){
   if(Math.abs(delta)<1e-9){if(Math.abs(origin)>extent){hit=false;break;}}
   else{let t0=(-extent-origin)/delta,t1=(extent-origin)/delta;if(t0>t1)[t0,t1]=[t1,t0];near=Math.max(near,t0);far=Math.min(far,t1);if(near>far){hit=false;break;}}
  }if(hit)return true;
 }return false;
}

/** Density follows streets and neighbourhood pockets, rather than concentric rows. */
export function buildSettlementLayout(d:IslandDefinition):SettlementLayout {
 if(d.id==='harbor'&&!d.canonical){
  const layout=buildSettlementLayout({...d,canonical:true});
  for(const p of layout.houses){Object.assign(p,harborPoint(d,p.x,p.z));p.angle-=Math.PI/2;}
  for(const road of layout.roads)road.points=road.points.map(p=>harborPoint(d,p.x,p.z));
  for(const p of layout.plazas)Object.assign(p,harborPoint(d,p.x,p.z));
  return layout;
 }
 if(d.id==='town'&&!d.canonical){const layout=buildSettlementLayout({...d,canonical:true});for(const p of layout.houses){Object.assign(p,townPoint(d,p.x,p.z));p.angle+=townYaw;}for(const road of layout.roads)for(const p of road.points){Object.assign(p,townPoint(d,p.x,p.z));}for(const p of layout.plazas){Object.assign(p,townPoint(d,p.x,p.z));}return layout;}
 const rng=random(d.seed+410),houses:HousePlot[]=[],roads:VillageRoad[]=[],plazas:VillagePlaza[]=[];
 if(d.id!=='harbor'&&d.id!=='town')return{houses,roads,plazas};
 const town=d.id==='town';
 const realChurch=churchSite({...d,canonical:town});
 const church=town?realChurch:
  {...realChurch,...harborLocal(d,realChurch.x,realChurch.z),nx:realChurch.nz,nz:-realChurch.nx};
 const occupied=(x:number,z:number,pad:number)=>{
  const p=town?townPoint(d,x,z):harborPoint(d,x,z);
  return coastalLandmarkOccupied(p.x,p.z,pad);
 };
 const shoreRoad:VillageRoad={points:[],width:8};
 for(let i=0;i<=72;i++){const p=waterfrontPoint(d,-Math.PI+.18+i/72*(Math.PI-.36),3);shoreRoad.points.push({x:p.x,z:p.z});}
 roads.push(shoreRoad);
 const head=waterfrontPoint(d,-1.55,14);plazas.push({x:head.x,z:head.z-2,radius:town?18:15,market:true});
 const mainRoad:VillageRoad={points:[],width:town?7:5.5};
 mainRoad.points=contourRoad(d,{x:head.x,z:head.z},{x:d.x+d.rx*.12,z:d.z-d.rz*.61});
 if(mainRoad.points.length<2)throw new Error(`${d.name}缺少连通的缓坡道路`);

 roads.push(mainRoad);
 const porch={x:church.x-church.nx*43,z:church.z-church.nz*43},churchStart=mainRoad.points.reduce((a,b)=>Math.hypot(b.x-porch.x,b.z-porch.z)<Math.hypot(a.x-porch.x,a.z-porch.z)?b:a),churchRoad=contourRoad(d,churchStart,porch);
 if(churchRoad.length>1&&churchRoad.every(p=>!occupied(p.x,p.z,12))){roads.push({points:churchRoad,width:4.2});plazas.push({...porch,radius:10});}
 const sidePlaza=waterfrontPoint(d,town?-.78:-2.42,16);plazas.push({x:sidePlaza.x,z:sidePlaza.z,radius:12,market:true});

 const anchors=town?[[-.32,-.13],[.20,-.17],[-.08,-.41],[.38,-.60],[-.34,-.64],[-.52,-.31]]:[[-.35,-.08],[.30,-.18],[-.06,-.42],[-.36,-.60]];
 for(const [ax,az] of anchors){
  const x=d.x+ax*d.rx,z=d.z+az*d.rz,start=mainRoad.points.reduce((best,p)=>Math.hypot(p.x-x,p.z-z)<Math.hypot(best.x-x,best.z-z)?p:best),branch:VillageRoad={points:[],width:4.2};
  for(let i=0;i<=18;i++){const t=i/18,dx=x-start.x,dz=z-start.z,len=Math.hypot(dx,dz)||1,bend=Math.sin(t*Math.PI)*(town?24*Math.sin(ax*9+az*6):9);branch.points.push({x:start.x+dx*t-(town?dz/len*bend:0),z:start.z+dz*t+(town?dx/len*bend:Math.sin(t*Math.PI)*9)});}
  roads.push(branch);
  plazas.push({x,z,radius:town&&ax===-.08?14:8,market:town&&ax===-.08});
 }
 function add(kind:HouseKind,district:District,x:number,z:number,angle:number){
  const [bw,bh,bd]=dimensions[kind],scale=town?.73+rng()*.55:.88+rng()*.26;
  const p:HousePlot={kind,district,x,z,width:bw*scale,height:bh*((town?.74:.88)+rng()*(town?.66:.25)),depth:bd*((town?.80:.9)+rng()*(town?.42:.2)),ground:0,low:0,angle,tint:town?[[1,.88,.68],[.92,.97,.89],[1,.76,.60],[.80,.88,.83],[1,.98,.89],[.92,.82,.75]][Math.floor(rng()*6)]:[.89+rng()*.11,.88+rng()*.11,.86+rng()*.12]};
  if(district==='waterfront'){p.width*=.94;p.height*=.93+.17*Math.sin(angle*4);}
  if(district==='village')p.height*=1.10+.14*Math.sin(x*.023+z*.015);
  if(inTakeoffChannel(d,x,z,55))return false;
  const radius=Math.hypot(p.width*.66,p.depth*.66);
  if(occupied(x,z,radius+2))return false;
  if(plazas.some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+radius*.72))return false;
  // Sample plot edges as well as its centre: long rotated houses cannot straddle a lane.
  const corners=plotCorners(p,1),samples=[{x,z},...plotCorners(p),...corners,...corners.map((a,i)=>({x:(a.x+corners[(i+1)%4].x)/2,z:(a.z+corners[(i+1)%4].z)/2}))];
  if(roads.some(road=>roadIntersectsPlot(road,p,1.4)))return false;
  const heights=samples.map(q=>terrainHeight(d,q.x,q.z)),low=Math.min(...heights),high=Math.max(...heights);
  const slope=Math.hypot(terrainHeight(d,x+3,z)-terrainHeight(d,x-3,z),terrainHeight(d,x,z+3)-terrainHeight(d,x,z-3))/6;
  if(low<2||high>d.height*.93||high-low>(district==='waterfront'?6.0:district==='hillside'?5.8:7)||slope>.68)return false;
  p.ground=high+.12;p.low=low;
  if(district==='hillside'&&houses.some(other=>Math.hypot(x-other.x,z-other.z)<44))return false;
  if(houses.some(other=>plotsOverlap(p,other,district==='hillside'?3:1.1)))return false;
  // Reserve the campanile and harbour warehouse sites already used by the scene.
  if(Math.hypot(x-church.x,z-church.z)<radius+43)return false;
  for(const a of[-2.80,-.34]){const warehouse=waterfrontPoint(d,a,40);if(Math.hypot(x-warehouse.x,z-warehouse.z)<radius+19)return false;}
  houses.push(p);return true;
 }
 // Waterfront has compact, unequal runs of cottages and shops with intentional plaza gaps.
 const waterfrontClusters=town?[[-2.80,.28],[-2.14,.34],[-1.08,.26],[-.40,.17]]:[[-2.79,.22],[-2.03,.29],[-.97,.26],[-.34,.15]];
 let index=0;
 for(const [center,spread] of waterfrontClusters){
  for(let i=0;i<(town?100:64);i++){
   const a=center+(rng()-.5)*spread*2,p=waterfrontPoint(d,a,24+rng()*8);
   const kind:HouseKind=town?houseKinds[[2,5,0,6,5,1,7,0,2,3][index%10]]:(a< -2.1?(index%4===0?'HouseBoatyard':index%3===0?'HouseWorkshop':'HouseFisher'):(index%4===0?'HouseArcade':index%3===0?'HouseTownhouse':'HouseTerrace'));
   let angle=Math.atan2(-p.nx,-p.nz);
   if(town){
    const before=waterfrontPoint(d,a-.035,25),after=waterfrontPoint(d,a+.035,25);
    // In the curve of the harbour the radial bearing points shopfronts away
    // from the quay. Align the facades with the local shoreline tangent.
    const dx=after.x-before.x,dz=after.z-before.z;
    angle=Math.atan2(-dz,dx);
   }
   add(kind,'waterfront',p.x,p.z,angle+(rng()-.5)*.16);index++;
  }
 }
 // A few second-line pockets read as back lanes, not another continuous ring.
 for(const center of(town?[-2.7,-2.1,-1.55,-.95,-.45]:[-2.75,-2.2,-.65]))for(let i=0;i<(town?100:64);i++){
  const a=center+(rng()-.5)*.34,p=waterfrontPoint(d,a,61+rng()*37);
  add(town&&rng()<.18?'HousePalazzo':rng()<.40?'HouseFisher':rng()<.55?'HouseTerrace':'HouseTownhouse','village',p.x,p.z,Math.atan2(-p.nx,-p.nz)+(rng()-.5)*.25);
 }
 // A second irregular neighbourhood occupies the broad middle terrace of the larger town.
 if(town)for(const center of[-2.38,-1.58,-.92])for(let i=0;i<280;i++){
  const a=center+(rng()-.5)*.50,p=waterfrontPoint(d,a,148+rng()*75);
  const kind:HouseKind=houseKinds[[0,1,5,7,3,1,2,4][Math.floor(rng()*8)]];
  add(kind,'village',p.x,p.z,Math.atan2(-p.nx,-p.nz)+(rng()-.5)*.34);
 }
 // Upper hamlets grow in separate groups around flat terrain pockets. More open land is left at altitude.

 for(let k=0;k<anchors.length;k++){
  const [ax,az]=anchors[k],cx=d.x+ax*d.rx,cz=d.z+az*d.rz;
  for(let i=0;i<(town?520:175);i++){
   const theta=rng()*Math.PI*2,r=Math.sqrt(rng()),x=cx+Math.cos(theta)*r*(town?62+(k%3)*13:54),z=cz+Math.sin(theta)*r*(town?50+(k%4)*10:43);
   const district:District=(k<3||k>4)?'village':'hillside',kind:HouseKind=(k<3||k>4)?(town?houseKinds[[1,0,5,3,7,1,2,6][Math.floor(rng()*8)]]:(rng()<.4?'HouseTerrace':rng()<.4?'HouseTownhouse':'HouseFisher')):(rng()<.65?'HouseVilla':'HouseFisher');
   if(district==='hillside'&&rng()<.33)continue;
   let angle=Math.atan2(x-d.x,d.z+d.rz*.4-z)+(rng()-.5)*.55;
   if(town){let nearest=Infinity;for(const road of roads)for(let j=1;j<road.points.length;j++){const a=road.points[j-1],b=road.points[j],dist=segmentDistance(x,z,a,b);if(dist<nearest){nearest=dist;angle=Math.atan2(b.x-a.x,b.z-a.z)+Math.PI/2+(rng()-.5)*.32;}}}
   add(kind,district,x,z,angle);
  }
 }
 // A few isolated upper plots complete the hillside hamlets without filling the intervening woodland.
 for(let attempt=0;attempt<1200&&houses.filter(p=>p.district==='hillside').length<8;attempt++){
  const x=d.x+(rng()-.5)*d.rx*1.2,z=d.z-d.rz*(.18+rng()*.56);
  if(terrainHeight(d,x,z)<24)continue;
  add(rng()<.65?'HouseVilla':'HouseFisher','hillside',x,z,(rng()-.5)*.7);
 }
 if(!town){for(const p of houses.filter(p=>p.district==='village'&&p.kind==='HouseTerrace'&&p.x<d.x).slice(0,2)){p.kind='HouseWorkshop';p.height=8.5;}const shed=houses.find(p=>p.kind==='HouseWorkshop');if(shed)shed.kind='HouseBoatyard';}
 if(town){for(const [i,p] of houses.entries()){
  const market=plazas.filter(q=>q.market).find(q=>Math.hypot(q.x-p.x,q.z-p.z)<105);
  if(market&&p.width>14&&i%3===0)p.kind='HouseMarketHall';
  else if((p.district==='waterfront'||market)&&p.width>17&&i%3===1)p.kind='HouseGranary';

 }
 const assigned=new Set<HousePlot>();for(const market of plazas.filter(p=>p.market)){
  const near=houses.filter(p=>p.width>=12&&!assigned.has(p)&&Math.hypot(p.x-market.x,p.z-market.z)<135).sort((a,b)=>Math.hypot(a.x-market.x,a.z-market.z)-Math.hypot(b.x-market.x,b.z-market.z));
  for(const [i,p] of near.slice(0,2).entries()){p.kind=i===0?'HouseMarketHall':'HouseGranary';p.height=Math.min(p.height,i===0?12:13);assigned.add(p);}
 }
 // Concentrate working mills on the terraces and one quay-side lane.
 // Existing landmark mills count toward the overall reduction.
 const landmarks=coastalLandmarkSites.filter(site=>site.kind==='windmill'&&site.island===d.id).length;
 const previousMillCount=houses.length-Math.round(houses.length*.10)+landmarks;
 const target=Math.min(96,Math.round(previousMillCount*.70))-landmarks;
 const yards=[[-.40,-.24,15],[.34,-.21,13],[-.08,-.44,13],[.03,.20,10],[-.51,-.58,9]];
 const kinds=['HouseMill','HouseMillTall','HouseMillSquare'] as const;
 const candidates=houses.filter(plot=>!assigned.has(plot)&&plot.kind!=='HouseGranary'&&plot.kind!=='HouseMarketHall');
 const mills=new Set<HousePlot>();
 let allocatedShare=0;
 for(const [ax,az,share] of yards){
  const x=d.x+ax*d.rx,z=d.z+az*d.rz;
  const distance=(plot:HousePlot)=>Math.hypot(plot.x-x,(plot.z-z)*1.25)+(az<0&&plot.district==='waterfront'?100:0);
  const pocket=candidates.filter(plot=>!mills.has(plot)).sort((a,b)=>distance(a)-distance(b));
  allocatedShare+=share;
  for(const plot of pocket.slice(0,Math.round(allocatedShare*target/60)-mills.size))mills.add(plot);
 }
 for(const plot of mills){
  const style=Math.floor(rng()*kinds.length),size=rng();
  plot.kind=kinds[style];
  // Keep the full reserved footprint; only a few large lots carry a high tower.
  plot.width*=.95+.05*size;
  plot.depth*=.94+.06*size;
  const profile=[.76,1.08,.87][style];
  plot.height=Math.max(9,Math.min(32,(plot.width*.62+plot.depth*.38)*profile*(.86+.24*rng())));
 }
 }
 return{houses,roads,plazas};
}
