import {deckGeometry,pierDeckMaterial,pierHardware} from './PierFinish.ts';
import {harborPoint,townPoint,townDirection,townYaw,covePoint} from './WorldConfig.ts';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {allLandforms,islands,hotelPoint,hotelScale,hotelWidthScale,terrainHeight,bayProfile} from './WorldConfig.ts';
import type {IslandDefinition} from './WorldConfig.ts';
import {inTakeoffChannel} from './IslandDetails.ts';
export interface MooringSite{id:string;name:string;x:number;z:number;shoreX:number;shoreZ:number;dx:number;dz:number;length:number;berth:T.Vector3;heading:number}
export function findMooring(d:IslandDefinition):MooringSite{
 if(d.id==='town'&&!d.canonical){const p=findMooring({...d,canonical:true}),shore=townPoint(d,p.shoreX,p.shoreZ),berth=townPoint(d,p.berth.x,p.berth.z),out=townDirection(p.dx,p.dz);return{...p,...townPoint(d,p.x,p.z),shoreX:shore.x,shoreZ:shore.z,dx:out.x,dz:out.z,berth:new T.Vector3(berth.x,p.berth.y,berth.z),heading:p.heading+townYaw};}
 // Launch piers sit on the shoulders of the bay mouths, clear of the breakwater heads.
 if(d.id==='harbor'&&!d.canonical){
  const local=findMooring({...d,canonical:true});
  const shore=harborPoint(d,local.shoreX,local.shoreZ),end=harborPoint(d,local.x,local.z);
  return {...local,...end,shoreX:shore.x,shoreZ:shore.z,dx:-local.dz,dz:local.dx,berth:new T.Vector3(end.x-24*local.dx,0,end.z-24*local.dz)};
 }
 if(d.id==='pine'){
  const shoreX=d.x-.03*d.rz;
  let shoreZ=d.z;
  while(shoreZ<d.z+d.rx && terrainHeight(d,shoreX,shoreZ+1)>2)shoreZ++;
  const length=19,z=shoreZ+length;
  return {id:d.id,name:'军港岛旧军港',shoreX,shoreZ,x:shoreX,z,dx:0,dz:1,length,
   berth:new T.Vector3(shoreX+24,0,z+16),heading:Math.PI};
 }
 if(d.id==='cove'){
  const localX=d.x-55;
  let localZ=d.z-100;
  while(localZ>d.z-d.rz && terrainHeight({...d,canonical:true},localX,localZ)<2) localZ--;
  const length=65;
  const point=(z:number)=>d.canonical?{x:localX,z}:covePoint(d,localX,z);
  const shore=point(localZ),tip=point(localZ+length);
  const dx=(tip.x-shore.x)/length,dz=(tip.z-shore.z)/length;
  return{id:d.id,name:d.name+'栈桥',...tip,shoreX:shore.x,shoreZ:shore.z,dx,dz,length,
   berth:new T.Vector3(tip.x-8*dx+24*dz,0,tip.z-8*dz-24*dx),heading:Math.atan2(-dx,-dz)};
 }
 const bay=d.id==='harbor'||d.id==='town',cx=d.x,cz=d.z+(bay?d.rz*bayProfile(d).offset:0);
 for(let attempt=0;attempt<64;attempt++){
  const a=bay?-2.6+attempt/64*1.9:d.id==='coral'?-2.12+attempt/64*.95:Math.PI*.25+attempt/64*Math.PI*2,dx=Math.cos(a),dz=Math.sin(a);let r=bay?20:Math.max(d.rx,d.rz)*1.35,land=bay?0:1;
  for(let j=0;j<600;j++,r+=bay?1.5:-1.5){const h=terrainHeight(d,cx+dx*r,cz+dz*r);if((bay&&h>1.8)||(!bay&&h>1.8)){land=r;break;}}
  if(land<=1)continue;const outward=bay?-1:1,nx=d.id==='town'||d.id==='coral'?0:dx*outward,nz=d.id==='coral'?-1:d.id==='town'?1:dz*outward,sx=cx+dx*land,sz=cz+dz*land;
  const h=terrainHeight(d,sx,sz);if(h>7||inTakeoffChannel(d,sx,sz,50))continue;
  let length=65;if(d.id==='coral'){while(length<155&&terrainHeight(d,sx+nx*(length-8)+nz*24,sz+nz*(length-8)-nx*24)>-4)length+=15;}else if(!bay){while(length<245){const bx=sx+nx*(length-8)+nz*24,bz=sz+nz*(length-8)-nx*24;if(Math.hypot((bx-d.x)/d.rx,(bz-d.z)/d.rz)>1.40)break;length+=15;}}const x=sx+nx*length,z=sz+nz*length,bx=x+nz*24-nx*8,bz=z-nx*24-nz*8;
  if(terrainHeight(d,x,z)>-4||terrainHeight(d,bx,bz)>-4)continue;
  if([.3,.6,1].some(t=>terrainHeight(d,bx+nx*t*110,bz+nz*t*110)>-3))continue;
  return{id:d.id,name:d.name+'栈桥',x,z,shoreX:sx,shoreZ:sz,dx:nx,dz:nz,length,berth:new T.Vector3(bx,0,bz),heading:Math.atan2(-nx,-nz)};
 }throw new Error(`未找到安全栈桥岸线: ${d.name}`);
}
const hotelJettyX=-85*hotelWidthScale,hotelJettyZ=189;
const hotelShore=hotelPoint(hotelJettyX,hotelJettyZ);
const hotelBerth=hotelPoint(hotelJettyX+24/hotelScale,hotelJettyZ+52/hotelScale);
export const mooringSites=[...islands.map(findMooring),{
 id:'hotel',name:'花园酒店岛栈桥',shoreX:hotelShore.x,shoreZ:hotelShore.z,
 x:hotelShore.x+60,z:hotelShore.z,dx:1,dz:0,length:60,
 berth:new T.Vector3(hotelBerth.x,0,hotelBerth.z),heading:Math.PI/2,
}];
// Launch along the longest clear strip outside each berth. Prefer the pier axis on ties.
const departureLanes=new Map<string,{dx:number;dz:number;length:number}>();
for(const site of mooringSites){
 let best={dx:site.dx,dz:site.dz,length:0};
 for(const degrees of [0,15,-15,30,-30,45,-45,60,-60,75,-75,90,-90]){
  const a=(site.id==='harbor'?290*Math.PI/180:Math.atan2(site.dx,site.dz))+degrees*Math.PI/180,dx=Math.sin(a),dz=Math.cos(a);
  let length=0;
  for(let t=20;t<=1000;t+=20){
   const clear=[-9,0,9].every(side=>{
    const x=site.berth.x+dx*t+dz*side,z=site.berth.z+dz*t-dx*side;
    const sx=x-site.shoreX,sz=z-site.shoreZ,along=sx*site.dx+sz*site.dz;
    if(along>=0&&along<=site.length+3&&Math.abs(sx*site.dz-sz*site.dx)<9)return false;
    return allLandforms.every(island=>terrainHeight(island,x,z)<-3);
   });
   if(!clear)break;
   length=t;
  }
  if(length>best.length)best={dx,dz,length};
  if(length===1000)break;
 }
 departureLanes.set(site.id,best);
 site.heading=Math.atan2(-best.dx,-best.dz);
}
export function harborRoutePoint(id:string,height:number,distance:number){
 const site=mooringSites.find(s=>s.id===id)!,lane=departureLanes.get(id)!;
 const reach=Math.min(distance,lane.length);
 return {x:site.berth.x+lane.dx*reach,y:height,z:site.berth.z+lane.dz*reach};
}
export function inCoralJettyClearance(x:number,z:number){
 const site=mooringSites.find(m=>m.id==='coral')!;
 const dx=x-site.shoreX,dz=z-site.shoreZ;
 const along=dx*site.dx+dz*site.dz,across=dx*site.dz-dz*site.dx;
 return along> -55&&along<site.length+300&&Math.abs(across)<140;
}
/** A broader reef-free fan preserves room to approach the north jetty from either side. */
export function inCoralReefApproach(x:number,z:number){
 const jetty=mooringSites.find(m=>m.id==='coral')!;
 const along=jetty.shoreZ-z,across=Math.abs(x-jetty.shoreX);
 return along> -28&&along<jetty.length+336&&across<154+Math.max(0,along)*.20;
}
export class Moorings{
 readonly root=new T.Group();
 readonly waterLights=[new T.Vector4(),new T.Vector4()];
 private lamps:T.MeshStandardMaterial;
 private nightStrength=0;
 private nearestLamps?:readonly T.Vector3[];
 private fittings:{mesh:T.Mesh;center:T.Vector3;lamps:T.Vector3[]}[]=[];
 constructor(blockers:T.Box3[]){
  const decking=pierDeckMaterial();
  this.root.name='Six islands / flying boat mooring jetties';this.lamps=new T.MeshStandardMaterial({color:0xffdea2,emissive:0xffc16d,emissiveIntensity:0});
  const wood=new T.MeshStandardMaterial({color:0x887353,roughness:.88}),stone=new T.MeshStandardMaterial({color:0xb7ad91,roughness:.94}),iron=new T.MeshStandardMaterial({color:0x48534e,metalness:.5,roughness:.48});
  for(const site of mooringSites){
   const group=new T.Group();group.name=site.name;group.position.set(site.shoreX,0,site.shoreZ);const angle=Math.atan2(site.dx,site.dz);group.rotation.y=angle;this.root.add(group);
   const add=(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;group.add(o);return o;};
   if(site.id==='pine'){
    // The quay runs along the inner shore. The face stays clear for taxiing boats.
    for(let i=-5;i<=5;i++){
     const top=3.32-(i===5?.65:0);
     add(new T.BoxGeometry(7.95,20,site.length+12),stone,i*8,top-10,(site.length-12)/2);
     if(i%2===0)add(new T.CylinderGeometry(.52,.72,1.2,9),iron,i*8,top+.55,site.length-2);
     add(new T.BoxGeometry(7.3,.48,.35),wood,i*8,top-.75,site.length+.06);
    }
    const patina=new T.MeshStandardMaterial({color:0x666d49,roughness:1});
    const scrub=new T.IcosahedronGeometry(1,1);
    const overgrowth=new T.MeshStandardMaterial({color:0x4f6035,roughness:.98});
    for(const x of [-39,-22,13,27,38]){
     add(new T.BoxGeometry(2.8,.04,1.05),patina,x,3.33,5);
     const patch=add(scrub.clone(),overgrowth,x,3.6,5.1);
     patch.geometry.scale(1.15,.38,.81);
     const creepers=add(scrub.clone(),overgrowth,x,2.87,site.length-.10);
     creepers.geometry.scale(.75,.68,.23);
    }
    scrub.dispose();
    // Disused slipway winch on the landward end, with an empty cradle and broken rail.
    for(const x of [-34,-30]){
     add(new T.BoxGeometry(.25,.24,12),iron,x,3.43,2);
     add(new T.BoxGeometry(.5,2.1,1.4),iron,x,4.3,-1);
    }
    const drum=add(new T.CylinderGeometry(.78,.78,4.6,14),iron,-32,4.8,-1);
    drum.rotation.z=Math.PI/2;
    for(let i=0;i<4;i++){
     const block=add(new T.BoxGeometry(2.6,1.15,1.6),stone,37+i%2*2.4,3.25+Math.floor(i/2)*.45,-3+i*1.4);
     block.rotation.y=i*.47;
    }
   }else{
   add(deckGeometry(6,site.length-8,(site.length-8)/2),decking,0,3,(site.length-8)/2);add(deckGeometry(15,8,site.length-4),decking,0,3,site.length-4);
   for(let z=2;z<site.length;z+=4){add(new T.BoxGeometry(6.2,.12,.16),wood,0,3.36,z);if(z%12===2)for(const x of[-2.6,2.6])add(new T.CylinderGeometry(.19,.24,7,7),wood,x,-.65,z);}
   }
   for(const x of[-6,6]){add(new T.CylinderGeometry(.35,.42,.8,8),iron,x,3.7,site.length-3);add(new T.CylinderGeometry(.10,.13,3.8,6),iron,x,5.1,site.length-3);add(new T.SphereGeometry(.28,8,6),this.lamps,x,7.1,site.length-3);}
   add(new T.BoxGeometry(9,2.2,9),stone,0,1.6,1);add(new T.BoxGeometry(3,1.3,.22),stone,0,3.94,site.length-5);
   // Merge the repeated planks and piles by material, preserving physical geometry and lamp emissive control.
   const batches=new Map<T.Material,T.BufferGeometry[]>();for(const child of [...group.children]){if(!(child instanceof T.Mesh))continue;child.updateMatrix();const g=child.geometry.clone().applyMatrix4(child.matrix),m=child.material as T.Material;const parts=batches.get(m)??[];parts.push(g);batches.set(m,parts);group.remove(child);child.geometry.dispose();}for(const [m,parts] of batches){const geometry=mergeGeometries(parts,false)!;parts.forEach(g=>g.dispose());const mesh=new T.Mesh(geometry,m);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}
   const fittings=pierHardware(site.length);group.add(fittings);group.updateMatrixWorld(true);
   this.fittings.push({mesh:fittings,center:group.localToWorld(new T.Vector3(0,3,site.length-4)),
    lamps:[-6,6].map(x=>group.localToWorld(new T.Vector3(x,7.1,site.length-3)))});
   const collision=(x:number,y:number,z:number,w:number,h:number,l:number)=>blockers.push(new T.Box3(new T.Vector3(x-w/2,y-h/2,z-l/2),new T.Vector3(x+w/2,y+h/2,z+l/2)).applyMatrix4(group.matrixWorld));
   if(site.id==='pine')collision(0,-6.68,(site.length-12)/2,88,20,site.length+12);
   for(let z=3;z<site.length;z+=6)collision(0,1,z,6,5,6.2);
   collision(0,1,site.length-4,15,5,8);collision(0,1,1,9,5,9);
   for(const x of[-6,6])collision(x,5.2,site.length-3,.8,4.5,.8);
  }
 }
 updateView(camera:T.Vector3){
  let closestDistance=260**2;
  this.nearestLamps=undefined;
  for(const {mesh,center,lamps} of this.fittings){
   const distance=camera.distanceToSquared(center);
   mesh.visible=distance<(mesh.visible?160:135)**2;
   if(distance<closestDistance){
    this.nearestLamps=lamps;
    closestDistance=distance;
   }
  }
  this.updateWaterLights();
 }
 setNightness(n:number){
  this.nightStrength=T.MathUtils.smoothstep(n,.24,.82);
  this.lamps.emissiveIntensity=this.nightStrength*2.5;
  this.updateWaterLights();
 }
 private updateWaterLights(){
  this.waterLights.forEach((light,i)=>{
   const lamp=this.nearestLamps?.[i];
   if(lamp)light.set(lamp.x,lamp.z,lamp.y,this.nightStrength);
   else light.set(0,0,0,0);
  });
 }
 nearest(p:T.Vector3){return mooringSites.reduce((best,s)=>p.distanceToSquared(s.berth)<p.distanceToSquared(best.berth)?s:best,mooringSites[0]);}
}
