import {appendSurfacePolygon} from './TerrainSurface.ts';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {terrainHeight,harborPoint,harborLocal,random,type IslandDefinition} from './WorldConfig.ts';

const sites=[[-.36,-.36,17],[.34,-.43,18],[-.69,.16,20],[-.58,.34,17]];
export function pineRuinClearance(d:IslandDefinition,x:number,z:number,pad:number){
 const local=harborLocal(d,x,z);
 x=local.x;z=local.z;
 const u=(x-d.x)/d.rx,v=(z-d.z)/d.rz;
 if(Math.abs(u+.24)<.24+pad/d.rx && Math.abs(v+.12)<.19+pad/d.rz)return true;
 return sites.some(([u,v,r])=>Math.hypot(x-d.x-u*d.rx,z-d.z-v*d.rz)<r+pad);
}
export function addPineRuins(root:T.Group,d:IslandDefinition,blockers:T.Box3[]){
 const groundAt=(x:number,z:number)=>{const p=harborPoint(d,x,z);return terrainHeight(d,p.x,p.z);};
 const rng=random(418),parts:T.BufferGeometry[]=[];
 const stone=[0x968e76,0xa49c85,0xb3ab94,0x898674],leaf=[0x59623a,0x465633,0x687245];
 const cube=new T.BoxGeometry(),bush=new T.IcosahedronGeometry(1,1),ring=new T.TorusGeometry(1,.11,5,24),round=new T.CylinderGeometry(1,1,1,16);
 function piece(shape:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,l:number,color:number,yaw=0,roll=0,solid=false){
  const g=shape.index?shape.toNonIndexed():shape.clone();
  g.scale(w,h,l);g.rotateZ(roll);g.rotateY(yaw);const p=harborPoint(d,x,z);g.rotateY(-Math.PI/2);g.translate(p.x,y,p.z);
  const tint=new T.Color(color),colors=new Float32Array(g.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)tint.toArray(colors,i);
  g.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(g);
  if(solid){g.computeBoundingBox();blockers.push(g.boundingBox!.clone());}
 }
 function masonry(x:number,y:number,z:number,w:number,h:number,l:number,yaw=0,roll=0){
  piece(cube,x,y,z,w,h,l,stone[Math.floor(rng()*stone.length)],yaw,roll,true);
 }
 function ivy(x:number,y:number,z:number,depth:number){
  for(let i=0;i<5;i++){
   const spread=.45+(.7*rng());
   piece(bush,x+(rng()-.5)*1.9,y-depth*i/4,z+(rng()-.5)*.36,spread,spread*.75,.50,leaf[Math.floor(rng()*leaf.length)]);
  }
 }
 function sapling(x:number,y:number,z:number){
  const height=2.3+rng()*2.7;
  piece(round,x,y+height*.41,z,.10,height*.82,.10,0x655744);
  for(let j=0;j<4;j++)piece(bush,x+(rng()-.5)*.88,y+height*(.49+j*.13),z+(rng()-.5)*.88,1.25-j*.21,.90,1.30-j*.24,leaf[j%3]);
 }
 sites.forEach(([u,v],index)=>{
  const x=d.x+u*d.rx,z=d.z+v*d.rz,base=groundAt(x,z);
  if(index>=2){
   const radius=index===2?13:9;
   for(let i=0;i<17;i++){
    const a=i*.19-.8,px=x+radius*Math.sin(a),pz=z+radius*Math.cos(a),ground=groundAt(px,pz);
    for(let row=0;row<(i%7<2?1:3);row++)masonry(px,ground-.45+row*1.1,pz,radius*.20,1.13,2.1,a);
    if(i%3===0)piece(bush,px,ground+1,pz,2.3,1.6,2,leaf[i%3]);
   }
   piece(round,x,base-.1,z,3.5,1.65,3.5,0x716858);
   const rim=ring.clone().rotateX(-Math.PI/2);
   piece(rim,x,base+.76,z,2.78,.68,2.78,0x594939);rim.dispose();
   for(let j=0;j<9;j++){
    const a=j*Math.PI*2/9;
    piece(round,x+2.38*Math.cos(a),base+.78,z+2.38*Math.sin(a),.15,.2,.15,0x684a33);
   }
   for(let j=0;j<9;j++){
    const px=x+(rng()-.5)*radius*2,pz=z+(rng()-.5)*radius*2;
    if(Math.hypot(px-x,pz-z)>4)piece(bush,px,groundAt(px,pz)+.38,pz,.5+rng(),.8,.6+rng(),leaf[j%3]);
   }
   const px=x+radius*.67,pz=z+radius*.35;sapling(px,groundAt(px,pz),pz);
  }else{
   // Deep footings follow the slope; gaps between the upper piers read as observation slits.
   for(const side of [-1,1])for(let i=-2;i<=2;i++){
    const px=x+i*3.8,pz=z+side*5,bottom=Math.min(base-1,groundAt(px,pz)-1);
    if(index===1&&side===1&&i===0)continue;
    masonry(px,(bottom+base+3)/2,pz,3.84,base+3-bottom,2);
    if(i%2===0)masonry(px,base+4,pz,1.6,2,2);
    if(side===-1||i<2)masonry(px,base+5.4,pz,3.85,.9,2.4);
    if(side===1&&i%2===0)ivy(px,base+5.1,pz+1.04,4.1);
    if(side===-1||i===-2)piece(bush,px,base+5.7,pz,2.3,.65+rng(),1.4,leaf[Math.floor(rng()*3)]);
   }
   for(const side of [-1,1])masonry(x+side*9,base,z,2,8,10);
   masonry(x-4,base+5.9,z,10,.85,11);
   // Roof vent, rust streaks, and hooded slit in the seaward elevation.
   masonry(x-5,base+6.65,z-2,2.5,1.1,2.3);
   for(let i=-1;i<=1;i++)piece(cube,x-5+i*.58,base+6.69,z-.80,.23,.38,.10,0x3b3931);
   masonry(x,base+5.15,z+6.2,6,.68,2.25);
   for(let j=0;j<3;j++)piece(bush,x-7+j*1.3,base+6.46,z-3.1,1.1,.43,.9,leaf[j]);
  }
 });
 // The old barrack square occupies a cut bench. Roofless blocks and breaches read from altitude.
 const yardX=d.x-.24*d.rx,yardZ=d.z-.12*d.rz;
 for(const [cx,cz,w,l] of [[-38,-24,40,15],[30,-25,44,15],[-45,23,24,20],[32,24,33,17]]){
  for(const side of [-1,1]){
   for(let i=0;i<8;i++){
    if((side===1&&i===3)||(side===-1&&i>5&&cx<0))continue;
    const px=yardX+cx+(i-3.5)*w/8,pz=yardZ+cz+side*l/2,ground=groundAt(px,pz);
    masonry(px,ground+.55,pz,w/8+.04,2.8,1.6);
    if(i%2===0)masonry(px,ground+3.1,pz,2.3,3.4,1.6);
    if(i%3===0)ivy(px,ground+3.6,pz+side*.88,2.9);
    else if(side===-1)piece(bush,px,ground+2,pz,2.8,.7,1.2,leaf[1]);
   }
   const endX=yardX+cx+side*w/2,endZ=yardZ+cz,endGround=groundAt(endX,endZ);
   masonry(endX,endGround+1.95,endZ,1.7,5,l);
   if(side===1)sapling(yardX+cx+2,endGround,endZ-3);
   for(let j=0;j<5;j++){
    const px=endX+side*(.5+rng()*4),pz=endZ+(rng()-.5)*l;
    piece(bush,px,groundAt(px,pz)+.4,pz,1.5,.62,1.1,leaf[j%3]);
   }
  }
 }
 // Broken curtain follows the edge of the excavated square.
 for(let i=0;i<29;i++){
  if(i===8||i===9||i===20)continue;
  const px=yardX-81+i*5.7,pz=yardZ-49+Math.abs(i-14)*.48;
  const ground=groundAt(px,pz),height=4+(i%5)*.53;
  masonry(px,ground+height/2-1.4,pz,5.75,height+2.8,3.4);
  if(i%4===0)ivy(px,ground+height,pz+1.77,height*.77);
 }
 const surface:number[]=[],tints:number[]=[];
 const paving=(points:number[][],color:number[])=>appendSurfacePolygon(d,points.map(([x,z])=>harborPoint(d,d.x+x,d.z+z)),.1,surface,tints,color);
 const qx=yardX-d.x,qz=yardZ-d.z;
 paving([[qx-75,qz-40],[qx+61,qz-40],[qx+70,qz+37],[qx-73,qz+43]],[.25,.23,.185]);
 const road=[[qx+69,qz],[6,-36],[32,-12],[d.rx*.19,9]];
 for(let i=1;i<road.length;i++){
  const [ax,az]=road[i-1],[bx,bz]=road[i],length=Math.hypot(bx-ax,bz-az);
  const dx=3*(bz-az)/length,dz=3*(ax-bx)/length;
  paving([[ax+dx,az+dz],[bx+dx,bz+dz],[bx-dx,bz-dz],[ax-dx,az-dz]],[.28,.25,.19]);
 }
 const apron=new T.BufferGeometry();
 apron.setAttribute('position',new T.Float32BufferAttribute(surface,3));
 apron.setAttribute('color',new T.Float32BufferAttribute(tints,3));apron.computeVertexNormals();
 const ground=new T.Mesh(apron,new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
 ground.receiveShadow=true;ground.name='Old barrack square and quay road';root.add(ground);
 const geometry=mergeGeometries(parts)!;
 parts.forEach(g=>g.dispose());cube.dispose();bush.dispose();ring.dispose();round.dispose();
 const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.96}));
 mesh.name='Pine Cape / abandoned coastal battery and abandoned barracks';mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
}
