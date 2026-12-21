import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shelfTree} from '../src/rendering/ShelfLookup.ts';
import {shoreDomains} from '../src/world/CoastalAtlas.ts';

function choose(x:number,z:number){
 let node=shelfTree;
 while(typeof node!=='number')node=(node.axis==='x'?x:z)<Math.fround(node.cut)?node.left:node.right;
 return node;
}
test('every shore, foam and tint footprint stays in a single spatial leaf',()=>{
 // All splits are axis-aligned so checking the four corners covers the interior.
 for(const [i,{island,rx,rz}] of shoreDomains.entries()){
  for(const x of [-1.51,1.51])for(const z of [-1.51,1.51])
   assert.equal(choose(island.x+x*rx,island.z+z*rz),i,island.id);
 }
});
test('accelerated bathymetry finds the same active tiles as exhaustive evaluation',()=>{
 for(let x=-10000;x<=12000;x+=53)for(let z=-7800;z<=6500;z+=59){
  const id=choose(x,z);
  for(const [i,{island,rx,rz}] of shoreDomains.entries()){
   const u=Math.abs(x-island.x)/rx,v=Math.abs(z-island.z)/rz;
   if((u<1.2&&v<1.2)||u*u+v*v<2.26)assert.equal(id,i);
  }
 }
});
