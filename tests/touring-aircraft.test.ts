import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TouringAircraft} from '../src/world/TouringAircraft.ts';
import {allLandforms} from '../src/world/WorldConfig.ts';
import {terrainSurfaceHeight} from '../src/world/TerrainSurface.ts';

test('each shuttle follows its scheduled ports and parks at the base before 19:00',()=>{
 const traffic=new TouringAircraft();
 const planes=traffic.root.children;
 assert.deepEqual(planes.map(plane=>plane.name),['s56','fba17','parasol']);
 assert.ok(planes[0].scale.x<planes[2].scale.x&&planes[2].scale.x<planes[1].scale.x);
 assert.equal(traffic.chart.routes.length,5);
 const berths=planes.map(plane=>plane.position.clone());
 const visited=planes.map(()=>new Set<string>());
 let pineSeconds=0;
 const previous=planes[1].position.clone();
 for(let elapsed=0;elapsed<=790;elapsed+=.25){
  traffic.update(.25,6+elapsed/60);
  planes.forEach((plane,index)=>{
   const {x,y,z}=plane.position;
   for(const island of allLandforms){
    assert.ok(y-terrainSurfaceHeight(island,x,z)>0,plane.name+' '+island.id);
    if(y<2&&Math.hypot(x-island.x,z-island.z)<650)visited[index].add(island.id);
   }
   if(index===1){
    if(y<2&&Math.hypot(x-2450,z-2910)<50&&plane.position.equals(previous))pineSeconds+=.25;
    previous.copy(plane.position);
   }
  });
  if(elapsed===779)assert.ok(planes.every((plane,index)=>plane.position.equals(berths[index])));
 }
 assert.deepEqual(visited.map(ports=>[...ports].sort()),[
  ['harbor','hotel'],['coral','harbor','pine'],['harbor','town'],
 ]);
 assert.ok(pineSeconds>=120&&pineSeconds<121);
 assert.ok(planes.every((plane,index)=>plane.position.equals(berths[index])));
 traffic.update(10,23);
 assert.ok(planes.every((plane,index)=>plane.position.equals(berths[index])));
 assert.equal(traffic.chart.aircraft.length,3);
});
test('starting the game at eight shows a Coral service already underway',()=>{
 const traffic=new TouringAircraft();
 const coral=traffic.root.children[1],parked=coral.position.clone();
 traffic.update(1/60,8);
 assert.ok(coral.position.distanceTo(parked)>1000);
});
test('each excursion aircraft includes separate near and distant meshes and an animated propeller pivot',()=>{
 for(const id of ['s56','fba17','parasol']){
  const b=readFileSync(new URL('../public/models/traffic/'+id+'.glb',import.meta.url));
  const g=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  for(const name of ['AirframeNear','AirframeFar','PropellerNear','PropellerFar','CloseFittings'])assert.ok(g.nodes.some((n:{name:string})=>n.name===name));
  assert.ok(b.length<3*1024*1024);
 }
});
