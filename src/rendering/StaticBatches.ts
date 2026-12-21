import * as T from 'three';

// Recover the vertex cache of merged static parts without changing a single
// triangle, UV seam, hard normal or baked attribute. Keep the original arrays
// for the CPU detail and collision queries. Only exact matches share an index.
export function indexStaticSurface(g:T.BufferGeometry){
 const pos=g.getAttribute('position'),attrs=Object.values(g.attributes);
 if(!pos||g.index||pos.count<192||Object.keys(g.morphAttributes).length||
    attrs.some(a=>!(a instanceof T.BufferAttribute)||a.count!==pos.count||a instanceof T.InstancedBufferAttribute))return;
 const n=pos.count,ix=n<65535?new Uint16Array(n):new Uint32Array(n);
 const table=new Uint32Array(4096),bits=new Uint32Array(pos.array.buffer,pos.array.byteOffset,pos.array.length);
 if(!(pos.array instanceof Float32Array)||pos.itemSize!==3)return;
 let hits=0;
 for(let i=0;i<n;i++){
  const key=(Math.imul(bits[i*3],73856093)^Math.imul(bits[i*3+1],19349663)^Math.imul(bits[i*3+2],83492791))>>>20;
  const j=table[key]-1;
  ix[i]=i;
  table[key]=i+1;
  if(j<0)continue;
  let equal=true;
  for(let k=0;k<attrs.length&&equal;k++){
   const {itemSize:s,array}=attrs[k];
   for(let c=0;c<s;c++)if(array[i*s+c]!==array[j*s+c]){equal=false;break;}
  }
  if(equal){ix[i]=ix[j];hits++;}
 }
 if(hits>n*.12)g.setIndex(new T.BufferAttribute(ix,1));
}

// A whole island's bounding sphere crosses the frustum even when the
// camera looks out to sea. Split only heavy batches along their widest
// axis. Every pass culls its own cells, including reflected and shadow views.
export function splitWoodland(group:T.Group){
 for(const source of [...group.children]){
  if(!(source instanceof T.InstancedMesh)||!source.instanceColor)continue;
  const m=source.instanceMatrix.array;
  const cost=(source.geometry.index?.count??source.geometry.attributes.position.count)/3;
  if(cost*source.count<48000)continue;
  const matrix=new T.Matrix4(),tint=new T.Color();
  function build(ids:number[],level:number){
   let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
   for(const i of ids){
    const x=m[i*16+12],z=m[i*16+14];
    x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);
   }
   if(level<3&&ids.length*cost>=48000&&Math.max(x1-x0,z1-z0)>100){
    const axis=x1-x0>z1-z0?12:14;
    ids.sort((a,b)=>m[a*16+axis]-m[b*16+axis]);
    const half=ids.length>>1;
    build(ids.slice(0,half),level+1);build(ids.slice(half),level+1);return;
   }
   if(!level)return;
   const original=source as T.InstancedMesh;
   const cell=new T.InstancedMesh(original.geometry,original.material,ids.length);
   cell.name=original.name;cell.castShadow=original.castShadow;cell.receiveShadow=original.receiveShadow;
   ids.forEach((id,i)=>{
    original.getMatrixAt(id,matrix);original.getColorAt(id,tint);
    cell.setMatrixAt(i,matrix);cell.setColorAt(i,tint);
   });
   cell.computeBoundingSphere();
   cell.boundingSphere!.radius+=3; // wind displacement
   group.add(cell);
  }
  const before=group.children.length;
  build(Array.from({length:source.count},(_,i)=>i),0);
  if(group.children.length!==before){group.remove(source);source.dispose();}
 }
}
