import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {terrainLevelIndex,TerrainMeshLod} from '../src/world/TerrainMeshLod.ts';

test('distant terrain retains a sharp headland, subpixel height errors and closed interior edges',()=>{
 const cells=32,n=cells+1,geo=new T.PlaneGeometry(32,32,cells,cells).rotateX(-Math.PI/2);
 const pos=geo.getAttribute('position'),height=(i:number)=>pos.getY(i);
 for(let i=0;i<pos.count;i++){
  const x=i%n,z=Math.floor(i/n);
  pos.setY(i,.25*x-.17*z+9*Math.exp(-((x-13)**2+(z-17)**2)/8));
 }
 for(const tolerance of [.78,2.4]){
  const index=terrainLevelIndex(geo,cells,tolerance),edges=new Map<number,number>();
  assert.ok(index.count<geo.index!.count*.35);
  const pair=(a:number,b:number)=>{const key=Math.min(a,b)*pos.count+Math.max(a,b);edges.set(key,(edges.get(key)??0)+1);};
  let area=0;
  for(let i=0;i<index.count;i+=3){
   const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);pair(a,b);pair(b,c);pair(c,a);
   const ax=a%n,az=Math.floor(a/n),bx=b%n,bz=Math.floor(b/n),cx=c%n,cz=Math.floor(c/n);
   const cross=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);assert.ok(cross<0);area-=cross;
   for(let z=Math.min(az,bz,cz);z<=Math.max(az,bz,cz);z++)for(let x=Math.min(ax,bx,cx);x<=Math.max(ax,bx,cx);x++){
    const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/cross,v=((bx-ax)*(z-az)-(bz-az)*(x-ax))/cross;
    if(u<0||v<0||u+v>1)continue;
    const rendered=height(a)*(1-u-v)+height(b)*u+height(c)*v;
    assert.ok(Math.abs(rendered-height(z*n+x))<=tolerance+1e-5);
   }
  }
  assert.equal(area,2*cells*cells);
  for(const [key,count] of edges){
   const a=Math.floor(key/pos.count),b=key%pos.count;
   const external=(a%n===0&&b%n===0)||(a%n===cells&&b%n===cells)||(a<n&&b<n)||(a>=cells*n&&b>=cells*n);
   assert.equal(count,external?1:2,'open interior seam between '+a+' and '+b);
  }
 }
 const mesh=new T.Mesh(geo),lod=new TerrainMeshLod(mesh,cells);
 lod.update(new T.Vector3(0,100,4000),.0015);
 assert.notEqual(mesh.geometry,geo);assert.equal(mesh.geometry.attributes.normal,geo.attributes.normal);
 lod.update(new T.Vector3(0,6,0),.0015);assert.equal(mesh.geometry,geo);
 lod.disposeInactive();geo.dispose();mesh.material.dispose();
});
