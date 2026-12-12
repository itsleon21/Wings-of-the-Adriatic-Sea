import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {terrainHeight,harborPoint,random,type IslandDefinition} from './WorldConfig.ts';

/** Three bevel rings, slanted bedding and a fractured rear edge. Variants share
 * a material so the entire coast costs one draw call. */
function limestoneSlab(rng:()=>number){
 const shape=[[-.9,-.69],[-.35,-.94],[.53,-.87],[.93,-.32],[.91,.57],[.35,.88],[-.62,.81],[-1,.21]];
 const vertices:number[]=[],indices:number[]=[];
 const rings=[{y:-1,s:.65},{y:-.54,s:1},{y:.47,s:.93},{y:.83,s:.67}];
 for(const {y,s} of rings)for(const [x,z] of shape){
  vertices.push(x*s+y*.28+(rng()-.5)*.13,y+.15*z+(rng()-.5)*.14,z*s+(rng()-.5)*.13);
 }
 const n=shape.length;
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){
  const a=j*n+i,b=j*n+(i+1)%n;indices.push(a,a+n,b,b,a+n,b+n);
 }
 for(let i=1;i<n-1;i++)indices.push(0,i,i+1,3*n,3*n+i+1,3*n+i);
 const indexed=new T.BufferGeometry();
 indexed.setAttribute('position',new T.Float32BufferAttribute(vertices,3));indexed.setIndex(indices);
 const geometry=indexed.toNonIndexed();indexed.dispose();geometry.computeVertexNormals();return geometry;
}

export function addPineCliffs(root:T.Group,d:IslandDefinition,blockers:T.Box3[]){
 const ground=(x:number,z:number)=>{const p=harborPoint(d,x,z);return terrainHeight(d,p.x,p.z);};
 const rng=random(10701),parts:T.BufferGeometry[]=[];
 const colorBands=[0xb2aa96,0xb9b09b,0xa9a28e,0xc4b9a1,0xb5aa90];
 for(const side of [-1,1])for(let lane=0;lane<3;lane++){
  for(let i=0;i<11;i++){
   if(rng()<.16)continue;
   const x=d.x+d.rx*(.34+i*.051)+(rng()-.5)*10;
   const yTarget=5+lane*10+5*Math.sin(i*.77+side)+rng()*8;
   let z=d.z+.03*d.rz;
   while(Math.abs(z-d.z)<d.rz*.65&&ground(x,z)<yTarget)z+=side*2;
   const h=ground(x,z),seaward=ground(x,z-side*9);
   if(h<yTarget||h-seaward<4)continue;
   const sx=7+rng()*8,sy=2.6+rng()*3.4,sz=4.5+rng()*5;
   const g=limestoneSlab(rng);
   g.scale(sx,sy,sz);g.rotateY((rng()-.5)*.55);
   const p=harborPoint(d,x,z+side*2.9);g.rotateY(-Math.PI/2);g.translate(p.x,h-2.2,p.z);
   const tint=new T.Color(colorBands[Math.floor(rng()*colorBands.length)]);
   const colors=new Float32Array(g.attributes.position.count*3);
   for(let k=0;k<colors.length;k+=3)tint.toArray(colors,k);
   g.setAttribute('color',new T.BufferAttribute(colors,3));
   g.computeBoundingBox();blockers.push(g.boundingBox!.clone());
   parts.push(g);
  }
 }
 if(!parts.length)return;
 const geometry=mergeGeometries(parts)!;parts.forEach(part=>part.dispose());
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
 material.userData.coastalRock=true;
 const mesh=new T.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;
 mesh.name='Old Naval Harbor Island / jointed headland limestone slabs';root.add(mesh);
}
