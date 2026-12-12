import * as T from 'three';

/** Buildings and piers occupy permanent cells. Vessel boxes follow the rendered
 * hulls and are read live, including on the frame they cross a cell boundary. */
export class HarborObstacles{
 private cells=new Map<number,T.Box3[]>();
 private moving:Set<T.Box3>;
 private all:readonly T.Box3[];
 private indexed=0;
 private hit=new T.Vector3();
 constructor(all:readonly T.Box3[],moving:readonly T.Box3[]){
  this.all=all;this.moving=new Set(moving);
 }
 private nearby(minX:number,maxX:number,minZ:number,maxZ:number,matches:(box:T.Box3)=>boolean){
  // Environment kits can append warehouse bounds after the initial world loads.
  for(;this.indexed<this.all.length;this.indexed++){
   const b=this.all[this.indexed];
   if(this.moving.has(b)||b.isEmpty())continue;
   for(let z=Math.floor(b.min.z/96);z<=Math.floor(b.max.z/96);z++)for(let x=Math.floor(b.min.x/96);x<=Math.floor(b.max.x/96);x++){
    const key=z*65536+x,group=this.cells.get(key);if(group)group.push(b);else this.cells.set(key,[b]);
   }
  }
  for(let z=Math.floor(minZ/96);z<=Math.floor(maxZ/96);z++)for(let x=Math.floor(minX/96);x<=Math.floor(maxX/96);x++){
   if(this.cells.get(z*65536+x)?.some(matches))return true;
  }
  for(const box of this.moving)if(!box.isEmpty()&&matches(box))return true;
  return false;
 }
 intersects(ray:T.Ray,reach:number){
  const {origin,direction}=ray,x=origin.x+direction.x*reach,z=origin.z+direction.z*reach;
  return this.nearby(Math.min(origin.x,x),Math.max(origin.x,x),Math.min(origin.z,z),Math.max(origin.z,z),
   box=>box.containsPoint(origin)||(reach>0&&ray.intersectBox(box,this.hit)!==null&&this.hit.distanceToSquared(origin)<=reach*reach));
 }
 waterOccupied(x:number,z:number){
  return this.nearby(x-3,x+3,z-3,z+3,box=>box.min.y<=3&&box.max.y>=0&&x>=box.min.x-3&&x<=box.max.x+3&&z>=box.min.z-3&&z<=box.max.z+3);
 }
}
