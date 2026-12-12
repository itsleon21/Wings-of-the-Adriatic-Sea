import * as T from 'three';

// Bedrock ridges, quay cuts and intertidal shelves survive longer than flat ground.
// All levels index the original vertices, including their full-resolution normals.
const heightErrors=[0,.78,2.4];
export function terrainLevelIndex(grid:T.BufferGeometry,cells:number,tolerance:number){
 const vertex=grid.getAttribute('position'),stride=cells+1;
 const sizes=new Uint8Array(cells*cells),leaves:number[]=[],indices:number[]=[];
 function divide(x:number,z:number,size:number){
  if(size>1){
   const start=z*stride+x,h=vertex.getY(start),dx=(vertex.getY(start+size)-h)/size,dz=(vertex.getY(start+size*stride)-h)/size;
   let lo=0,hi=0,low=h,high=h,split=false;
   // Relative to one plane, both the original and the new triangles are convex
   // combinations of these residuals. Their vertical difference is bounded by hi-lo.
   for(let j=0;j<=size&&!split;j++)for(let i=0;i<=size;i++){
    const y=vertex.getY(start+j*stride+i),e=y-(h+i*dx+j*dz);
    lo=Math.min(lo,e);hi=Math.max(hi,e);low=Math.min(low,y);high=Math.max(high,y);
    const limit=low<2&&high>-.7?Math.min(.34,tolerance):tolerance;
    if(hi-lo>limit){split=true;break;}
   }
   if(split){
    const half=size/2;
    divide(x,z,half);divide(x+half,z,half);divide(x,z+half,half);divide(x+half,z+half,half);return;
   }
  }
  leaves.push(x,z,size);
  for(let j=z;j<z+size;j++)sizes.fill(size,j*cells+x,j*cells+x+size);
 }
 let tile=8;while(cells%tile!==0)tile/=2;
 for(let z=0;z<cells;z+=tile)for(let x=0;x<cells;x+=tile)divide(x,z,tile);
 const edge:number[]=[];
 for(let i=0;i<leaves.length;i+=3){
  const x=leaves[i],z=leaves[i+1],s=leaves[i+2],a=z*stride+x,b=a+s*stride,c=b+s,d=a+s;
  if(s===1){indices.push(a,b,d,b,c,d);continue;}
  // Follow the adjacent leaf lengths along each edge. Both sides of a change
  // in resolution meet at precisely the same vertices with no skirts or gaps.
  edge.length=0;
  for(let t=0;t<s;t+=x>0?Math.min(s,sizes[(z+t)*cells+x-1]):s)edge.push(a+t*stride);
  for(let t=0;t<s;t+=z+s<cells?Math.min(s,sizes[(z+s)*cells+x+t]):s)edge.push(b+t);
  for(let t=0;t<s;t+=x+s<cells?Math.min(s,sizes[(z+s-1-t)*cells+x+s]):s)edge.push(c-t*stride);
  for(let t=0;t<s;t+=z>0?Math.min(s,sizes[(z-1)*cells+x+s-1-t]):s)edge.push(d-t);
  if(edge.length===4){indices.push(a,b,d,b,c,d);continue;}
  const centre=a+(s/2)*(stride+1);
  for(let j=0;j<edge.length;j++)indices.push(centre,edge[j],edge[(j+1)%edge.length]);
 }
 return vertex.count>65535?new T.Uint32BufferAttribute(indices,1):new T.Uint16BufferAttribute(indices,1);
}

export class TerrainMeshLod{
 private levels:T.BufferGeometry[];
 private bounds:T.Box3;
 private level=0;
 private mesh:T.Mesh<T.BufferGeometry>;
 constructor(mesh:T.Mesh<T.BufferGeometry>,cells:number){
  this.mesh=mesh;
  const original=mesh.geometry;original.computeBoundingBox();original.computeBoundingSphere();
  mesh.updateWorldMatrix(true,false);this.bounds=original.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
  this.levels=[original,...heightErrors.slice(1).map(tolerance=>{
   const coarse=new T.BufferGeometry();
   for(const [key,attribute] of Object.entries(original.attributes))coarse.setAttribute(key,attribute);
   coarse.setIndex(terrainLevelIndex(original,cells,tolerance));
   coarse.boundingBox=original.boundingBox;coarse.boundingSphere=original.boundingSphere;return coarse;
  })];
 }
 update(eye:T.Vector3,metresPerPixelAtUnitDistance:number){
  const allowed=this.bounds.distanceToPoint(eye)*metresPerPixelAtUnitDistance*.82;
  let next=this.level;
  while(next<2&&allowed>heightErrors[next+1]*1.12)next++;
  while(next>0&&allowed<heightErrors[next])next--;
  if(next!==this.level){this.level=next;this.mesh.geometry=this.levels[next];}
 }
 disposeInactive(){for(const geometry of this.levels)if(geometry!==this.mesh.geometry)geometry.dispose();}
}
