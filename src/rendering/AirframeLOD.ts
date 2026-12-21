import * as T from 'three';
import {MeshoptSimplifier} from 'meshoptimizer';
import {repairAircraftTangents} from './AircraftGeometry.ts';

// Cubic Hermite edge midpoint. Keep borders straight so that UV islands,
// movable control surfaces and hard chines cannot open at material seams.
export function refineSkin(g:T.BufferGeometry){
 const pos=g.attributes.position,norm=g.attributes.normal,src=g.index!;
 const count=pos.count,edges=new Map<number,number>(),pairs:number[]=[],uses:number[]=[];
 const indices:number[]=[];
 function half(a:number,b:number){
  const key=Math.min(a,b)*count+Math.max(a,b);
  let k=edges.get(key);
  if(k===undefined){k=uses.length;edges.set(key,k);pairs.push(a,b);uses.push(0);}
  uses[k]++;return count+k;
 }
 for(let i=0;i<src.count;i+=3){
  const a=src.getX(i),b=src.getX(i+1),c=src.getX(i+2);
  const u=half(a,b),v=half(b,c),w=half(c,a);
  indices.push(a,u,w,u,b,v,w,v,c,u,v,w);
 }
 const out=new T.BufferGeometry();out.setIndex(indices);
 for(const [name,attr] of Object.entries(g.attributes)){
  const size=attr.itemSize;
  const dst=new T.BufferAttribute(new Float32Array((count+uses.length)*size),size);
  for(let i=0;i<count;i++)for(let j=0;j<size;j++)dst.setComponent(i,j,attr.getComponent(i,j));
  for(let k=0;k<uses.length;k++){
   const a=pairs[k*2],b=pairs[k*2+1];
   for(let j=0;j<size;j++){
    const x=dst.getComponent(a,j),y=dst.getComponent(b,j);
    dst.setComponent(count+k,j,name==='tangent'&&j===3?x:(x+y)*.5);
   }
  }
  out.setAttribute(name,dst);
 }
 const A=new T.Vector3(),B=new T.Vector3(),d=new T.Vector3(),bend=new T.Vector3();
 for(let k=0;k<uses.length;k++){
  if(uses[k]!==2)continue;
  const a=pairs[2*k],b=pairs[2*k+1];
  A.fromBufferAttribute(norm,a);B.fromBufferAttribute(norm,b);
  if(A.dot(B)<.78)continue;
  d.fromBufferAttribute(pos,b).sub(bend.fromBufferAttribute(pos,a));
  const da=d.dot(A),db=d.dot(B);
  if(da*db>=0)continue;
  bend.copy(B).multiplyScalar(db).addScaledVector(A,-da).multiplyScalar(.125);
  bend.clampLength(0,Math.min(.004,d.length()*.07));
  d.fromBufferAttribute(out.attributes.position,count+k).add(bend);
  out.attributes.position.setXYZ(count+k,d.x,d.y,d.z);
 }
 out.normalizeNormals();repairAircraftTangents(out);
 return out;
}

// A filtered reflection or shadow texel cannot resolve the sub-centimetre curvature.
// Key on geometry so a distant aircraft never switches back up to medium.
const secondarySkins=new WeakMap<T.BufferGeometry,T.BufferGeometry>();
export function useSecondarySkins(root:T.Object3D,proxies:Map<T.Mesh,T.BufferGeometry>){
 root.traverseVisible(o=>{
  if(!(o instanceof T.Mesh))return;
  const medium=secondarySkins.get(o.geometry);
  if(medium){proxies.set(o,o.geometry);o.geometry=medium;}
 });
}

type Skin={mesh:T.Mesh;close:T.BufferGeometry;medium:T.BufferGeometry;far:T.BufferGeometry};
export class AirframeLOD{
 private skins:Skin[]=[];
 private level=0;
 build(root:T.Object3D,traffic=false){
  root.traverse(mesh=>{
   if(!(mesh instanceof T.Mesh)||mesh instanceof T.SkinnedMesh||Array.isArray(mesh.material)||mesh.material.transparent)return;
   const g:T.BufferGeometry=mesh.geometry;
   if(!g.index||!g.attributes.normal||g.groups.length||g.index.count<900)return;
   if(traffic&& !/AirframeNear/i.test(mesh.name+' '+mesh.parent?.name))return;
   const skin=/lacquer|linen|mahogany|fabric|enamel|skin|dural|golden|alloy|italian|paint|varnish|white|aluminium/i.test(mesh.material.name);
   const close=skin?refineSkin(g):g;
   if(close!==g)secondarySkins.set(close,g);
   let far=g;
   if(!traffic&&MeshoptSimplifier.supported){
    const p=g.attributes.position,coords=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){coords[3*i]=p.getX(i);coords[3*i+1]=p.getY(i);coords[3*i+2]=p.getZ(i);}
    const [ix]=MeshoptSimplifier.simplify(new Uint32Array(g.index.array),coords,3,3*Math.floor(g.index.count/15),.009,['Permissive']);
    if(ix.length>0&&ix.length<g.index.count){
     far=new T.BufferGeometry();
     for(const [key,attr] of Object.entries(g.attributes))far.setAttribute(key,attr);
     far.setIndex(new T.BufferAttribute(ix,1));
    }
   }
   this.skins.push({mesh,medium:g,close,far});mesh.geometry=close;
  });
 }
 update(distanceSquared:number,fine=true){
  const next=fine&&distanceSquared<(this.level===0?29:22)**2?0:distanceSquared>(this.level===2?155:195)**2?2:1;
  if(next===this.level)return;
  this.level=next;
  for(const part of this.skins)part.mesh.geometry=next===0?part.close:next===1?part.medium:part.far;
 }
 clear(){
  for(const {mesh,medium,close,far} of this.skins){
   mesh.geometry=medium;
   if(close!==medium){secondarySkins.delete(close);close.dispose();}
   if(far!==medium)far.dispose();
  }
  this.skins=[];this.level=0;
 }
}
export const lodReady=MeshoptSimplifier.ready;
