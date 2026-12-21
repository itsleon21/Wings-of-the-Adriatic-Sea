import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {inCoralClearing} from './CoralBonfire.ts';
import {addCanopyDetails} from './FoliageDetail.ts';
import {foliateCrown} from './PlantGeometry.ts';
import {roomLight} from './WindowLight.ts';
import * as T from 'three';
import {terrainHeight,random,islands,coralIslets,coralReefLinks} from './WorldConfig.ts';
import {mooringSites,inCoralJettyClearance,inCoralReefApproach} from './Moorings.ts';
import type {IslandDefinition} from './WorldConfig.ts';
import {appendSurfacePolygon,levelFoundation} from './TerrainSurface.ts';

function lodge(root:T.Group,blockers:T.Box3[],d:IslandDefinition,lx:number,lz:number){
 const x=d.x+lx,z=d.z+lz;
 if(terrainHeight(d,x,z)<5)return;
 const {floor:y,bottom}=levelFoundation(d,x,z,13,11);
 const footing=new T.Mesh(new T.BoxGeometry(13,y-bottom,11),new T.MeshStandardMaterial({color:0xb5a68c,roughness:.98}));
 footing.name='Lighthouse island / lodge footing';
 footing.position.set(x,(y+bottom)/2,z);footing.castShadow=footing.receiveShadow=true;root.add(footing);
 // Lit windows and an opaque shell are each a single batch per cottage.
 const panes:T.BufferGeometry[]=[],shell:T.BufferGeometry[]=[];
 const white=0xf1deba,stone=0xe6d2a7,wood=0x624436,trim=0xcbb896;
 const clay=lx>0?0x9b4227:lz<0?0xba643e:0xab4930;
 const add=(g:T.BufferGeometry,color:number,px:number,py:number,pz:number)=>{
  g.translate(px,py,pz);
  if(!color){panes.push(g);return;}
  const tint=new T.Color(color),rgb=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<rgb.length;i+=3)tint.toArray(rgb,i);
  g.setAttribute('color',new T.BufferAttribute(rgb,3));shell.push(g);
 };
 const box=(c:number,px:number,py:number,pz:number,w:number,h:number,l:number)=>
  add(new T.BoxGeometry(w,h,l),c,px,py,pz);
 // Stone plinth with broken courses. Only build faces exposed downhill.
 const masonry=[0xab9678,0xc0af94,0xcab99e,0xb7a389,0xb0a38c];
 for(let side=0;side<4;side++){
  const along=side%2===0,sign=side<2?1:-1,half=along?6.5:5.5;
  for(let row=0;row<Math.ceil((y-bottom)/.86);row++){
   const top=-row*.86;
   for(let start=-half-(row%2)*.99;start<half;start+=2.04){
    const a=Math.max(-half,start),b=Math.min(half,start+2.04);
    if(b-a<.12)continue;
    const u=(a+b)*.5,v=(along?5.52:6.52)*sign;
    const dx=along?u:v,dz=along?v:u;
    if(y+top<terrainHeight(d,x+dx,z+dz)-.85)continue;
    const w=b-a-.045;
    box(masonry[(side*3+row*7+Math.floor(a+half))%masonry.length],dx,top-.42,dz,along?w:.18,.813,along?.18:w);
   }
  }
 }
 box(stone,0,-.08,0,13.58,.32,11.58);
 box(white,0,4.45,0,12,9,10);
 box(stone,0,.39,0,12.3,.8,10.3);
 box(wood,0,8.9,0,12.92,.3,10.75);
 // A pitched terracotta roof with two filled gables, distinct eaves and a ridge cap.
 const angle=Math.atan2(3.4,5);
 for(const side of [-1,1]){
  const gable=new T.Shape();gable.moveTo(-5,0);gable.lineTo(5,0);gable.lineTo(0,3.4);gable.closePath();
  const wall=new T.ShapeGeometry(gable);wall.rotateY(side*Math.PI/2);
  add(wall,white,side*6,8.92,0);
  const roof=new T.BoxGeometry(13.42,.39,6.85);roof.rotateX(angle*side);
  add(roof,clay,0,10.56,side*2.75);
  for(let i=1;i<7;i++){
   const rib=new T.BoxGeometry(13.45,.11,.185);rib.rotateX(angle*side);
   add(rib,0xb45c39,0,12.67-i*.55,side*i*.81);
  }
 }
 box(clay,0,12.52,0,13.5,.5,.56);
 box(white,3.4,11.9,1.85,1.26,3.45,1.24);
 box(clay,3.4,13.55,1.85,1.54,.47,1.51);
 // Local u is horizontal along a wall, depth is measured from the plaster.
 for(let side=0;side<4;side++){
  const along=side%2===0,sign=side<2?1:-1;
  const wall=(c:number,u:number,h:number,offset:number,w:number,t:number,depth:number)=>{
   const v=sign*((along?5:6)+offset);
   box(c,along?u:v,h,along?v:u,along?w:depth,t,along?depth:w);
  };
  for(const u of [-3,3]){
   wall(wood,u,5.1,.045,2.2,3.4,.2);
   wall((side+u+5)%3===0?0x304343:0,u,5.1,.156,1.85,3.1,.06);
   wall(trim,u,5.1,.219,.12,3.15,.09);
   wall(trim,u,5.62,.221,1.9,.115,.1);
   wall(stone,u,3.37,.165,2.62,.27,.72);
   wall(stone,u,6.92,.09,2.51,.31,.42);
   for(const d of [-1,1])wall(0xb9ac8a,u+d*1.56,5.12,.125,.81,3.26,.22);
  }
  if(side===0||side===3){
   wall(wood,0,2.23,.23,2.21,4.55,.45);
   wall(stone,0,4.6,.26,2.7,.36,.58);
  }
 }
 const solid=new T.Mesh(mergeGeometries(shell)!,new T.MeshStandardMaterial({vertexColors:true,roughness:.86}));
 solid.name='Lighthouse / tiled cottage';solid.castShadow=solid.receiveShadow=true;
 const windows=new T.Mesh(mergeGeometries(panes)!,new T.MeshStandardMaterial({color:0x365258,roughness:.42,emissive:roomLight(x*11+z*7),emissiveIntensity:0}));
 windows.userData.nightWindow=true;
 for(const mesh of [solid,windows]){mesh.position.set(x,y,z);root.add(mesh);}
 for(const part of [...panes,...shell])part.dispose();
 blockers.push(new T.Box3(new T.Vector3(x-7,bottom,z-6),new T.Vector3(x+7,y+14,z+6)));
}

/** Coconut palms use curved trunks and actual drooping leaf ribbons, all in a few GPU batches. */
export function addCoralBiome(root:T.Group,d:IslandDefinition){
 const rng=random(d.seed+900),trunks:number[]=[],leaves:number[]=[],colors:number[]=[],c=new T.Color();
 const tri=(a:T.Vector3,b:T.Vector3,e:T.Vector3,color:number)=>{c.setHex(color);for(const p of[a,b,e]){leaves.push(p.x,p.y,p.z);colors.push(c.r,c.g,c.b);}};
 const addTrunk=(a:T.Vector3,b:T.Vector3,r:number)=>{
  const delta=b.clone().sub(a),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),delta.clone().normalize());
  const geometry=new T.CylinderGeometry(r*.8,r,delta.length(),6);geometry.applyQuaternion(q);geometry.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);const expanded=geometry.toNonIndexed();trunks.push(...expanded.attributes.position.array);geometry.dispose();expanded.dispose();
 };
 let placed=0;
 for(let attempt=0;placed<163&&attempt<5000;attempt++){
  const x=d.x+(rng()-.5)*d.rx*1.65,z=d.z+(rng()-.5)*d.rz*1.65,h=terrainHeight(d,x,z);
  if(h<3||h>22||inCoralClearing(x,z,6)||inCoralJettyClearance(x,z))continue;placed++;
  const height=10+rng()*17,lean=rng()*6.28,bend=2+rng()*3,points:T.Vector3[]=[];
  for(let j=0;j<=5;j++){const t=j/5;points.push(new T.Vector3(x+Math.cos(lean)*bend*t*t,h+height*t,z+Math.sin(lean)*bend*t*t));if(j)addTrunk(points[j-1],points[j],.36*(1-t*.35));}
  const crown=points[5];
  for(let leaf=0;leaf<9;leaf++){
   const a=leaf/9*Math.PI*2+rng()*.2,length=7+rng()*4,normal=new T.Vector3(-Math.sin(a),0,Math.cos(a));
   for(let j=0;j<14;j++){
    const vertex=(t:number,side:number)=>crown.clone().add(new T.Vector3(Math.cos(a)*length*t,Math.sin(t*Math.PI)*1.5-t*t*2.4,Math.sin(a)*length*t)).addScaledVector(normal,side*Math.sin(t*Math.PI)*.78);
    const t=j/14,u=(j+1)/14,tip=Math.min(1,u+.055),color=[0x426a36,0x687f37,0x77974b,0x4d7231][(leaf+j+placed)%4];
    tri(vertex(t,-.17),vertex(t,.17),vertex(u,-.17),color);
    tri(vertex(u,-.17),vertex(t,.17),vertex(u,.17),color);
    for(const side of[-1,1]){
     tri(vertex(t,0),vertex(Math.min(.99,u+.04),side*(1.09+.28*Math.sin(j*4.8+leaf))),vertex(u,side*.21),color);
     tri(vertex(u,0),vertex(tip,side*.94),vertex(tip,0),side<0?0x60893e:color);
    }
   }
  }
 }
 const trunkGeo=new T.BufferGeometry();trunkGeo.setAttribute('position',new T.Float32BufferAttribute(trunks,3));trunkGeo.computeVertexNormals();
 const trunkMesh=new T.Mesh(trunkGeo,new T.MeshStandardMaterial({color:0x897252,roughness:1,flatShading:true}));trunkMesh.name='珊瑚小岛 / curved palm trunks';trunkMesh.castShadow=trunkMesh.receiveShadow=true;root.add(trunkMesh);
 const leafGeo=new T.BufferGeometry();leafGeo.setAttribute('position',new T.Float32BufferAttribute(leaves,3));leafGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));leafGeo.computeVertexNormals();
 const leafMesh=new T.Mesh(leafGeo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.95}));leafMesh.name='珊瑚小岛 / drooping palm fronds';leafMesh.castShadow=leafMesh.receiveShadow=true;root.add(leafMesh);
 const scrub=new T.InstancedMesh(foliateCrown(1,13),new T.MeshStandardMaterial({roughness:.89}),235),dummy=new T.Object3D();let n=0;
 for(let i=0;i<4000&&n<scrub.instanceMatrix.count;i++){const x=d.x+(rng()-.5)*d.rx*1.8,z=d.z+(rng()-.5)*d.rz*1.8,h=terrainHeight(d,x,z);if(h<2||inCoralClearing(x,z,3)||inCoralJettyClearance(x,z))continue;dummy.rotation.y=rng()*Math.PI*2;dummy.position.set(x,h+1,z);dummy.scale.set(1.8+rng()*2,1+rng(),1.5+rng()*2);dummy.updateMatrix();scrub.setColorAt(n,new T.Color([0x617944,0x78894c,0x486931,0x597945,0x8c9c58][n%5]));
  scrub.setMatrixAt(n++,dummy.matrix);}scrub.count=n;scrub.name='珊瑚小岛 / low coastal scrub';scrub.receiveShadow=true;scrub.material.userData.leafy=true;root.add(scrub);
 return addCanopyDetails(root,[scrub]);
}

export function addOutpostIslands(root:T.Group,blockers:T.Box3[]){
 const beacon=islands.find(d=>d.id==='lighthouse')!;
 for(const [x,z] of[[-90,130],[85,140],[-110,-115]])lodge(root,blockers,beacon,x,z);
 // The keeper trail connects to the one shared flying-boat jetty, with no duplicate pier.
 const berth=mooringSites.find(s=>s.id==='lighthouse')!;
 // The final approach to the summit follows a switchback across the southern slope.
 const positions:number[]=[],colors:number[]=[],points=[{x:berth.shoreX,z:berth.shoreZ},...[[.24,.72],[-.3,.56],[.28,.37],[-.14,.18],[0,0]].map(([x,z])=>({x:beacon.x+x*beacon.rx,z:beacon.z+z*beacon.rz}))];
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),ox=-dz/len*2,oz=dx/len*2;appendSurfacePolygon(beacon,[{x:a.x+ox,z:a.z+oz},{x:b.x+ox,z:b.z+oz},{x:b.x-ox,z:b.z-oz},{x:a.x-ox,z:a.z-oz}],.16,positions,colors,[.58,.49,.33]);}
 const pathGeo=new T.BufferGeometry();pathGeo.setAttribute('position',new T.Float32BufferAttribute(positions,3));pathGeo.setAttribute('color',new T.Float32BufferAttribute(colors,3));pathGeo.computeVertexNormals();const path=new T.Mesh(pathGeo,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));path.name='灯塔岛 / switchback keeper trail';path.receiveShadow=true;root.add(path);
}

/** Low exposed coral heads delineate the shallow links; sandbars stay below mean sea level. */
export function addCoralReefLinks(root:T.Group,d:IslandDefinition,blockers:T.Box3[]){
 const rng=random(d.seed+402),dummy=new T.Object3D(),mesh=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({color:0xbeb69a,roughness:1}),54);let count=0;
 mesh.name='Coral archipelago / reef stepping stones';mesh.receiveShadow=mesh.castShadow=true;
 for(const [a,b] of coralReefLinks){const p=coralIslets[a],q=coralIslets[b];for(let j=0;j<36&&count<54;j++){
  const t=.30+rng()*.40,x=d.x+(p.x+(q.x-p.x)*t)*d.rx+(rng()-.5)*21,z=d.z+(p.z+(q.z-p.z)*t)*d.rz+(rng()-.5)*21,h=terrainHeight(d,x,z);
  if(h>-.2||h<-6||inCoralReefApproach(x,z))continue;const sx=1.5+rng()*2.6,sy=1.8+rng()*2.7,sz=1.4+rng()*2.4,y=Math.max(-1.7,h+.6);
  if(mooringSites.some(m=>Math.hypot(x-m.berth.x,z-m.berth.z)<115))continue;
  dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set((rng()-.5)*.3,rng()*6.28,0);dummy.updateMatrix();mesh.setMatrixAt(count++,dummy.matrix);blockers.push(new T.Box3(new T.Vector3(x-sx,y-sy,z-sz),new T.Vector3(x+sx,y+sy,z+sz)));
 }}mesh.count=count;mesh.computeBoundingSphere();root.add(mesh);
}
