import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Group,Line3,Mesh,MeshStandardMaterial,Object3D,ShaderMaterial,Vector3} from 'three';
import {readFileSync} from 'node:fs';
import {dayCycleSeconds} from '../src/rendering/TimeOfDay.ts';
import {TouringAircraft} from '../src/world/TouringAircraft.ts';
import {mooringSites} from '../src/world/Moorings.ts';
import {allLandforms} from '../src/world/WorldConfig.ts';
import {terrainSurfaceHeight} from '../src/world/TerrainSurface.ts';

const secondsPerHour=dayCycleSeconds/24;

test('each shuttle follows its scheduled ports and parks at the base before 19:00',()=>{
 const traffic=new TouringAircraft();
 const planes=traffic.root.children;
 assert.deepEqual(planes.map(plane=>plane.name),['s56','fba17','parasol']);
 assert.ok(planes[0].scale.x<planes[2].scale.x&&planes[2].scale.x<planes[1].scale.x);
 assert.equal(traffic.chart.routes.length,5);
 const berths=planes.map(plane=>plane.position.clone());
 const visited=planes.map(()=>new Set<string>());
 const pine=mooringSites.find(site=>site.id==='pine')!;
 const pier=new Line3(new Vector3(pine.shoreX,0,pine.shoreZ),new Vector3(pine.x,0,pine.z));
 let pineSeconds=0;
 const previous=planes[1].position.clone();
 for(let elapsed=0;elapsed<=13*secondsPerHour+10;elapsed+=.25){
  traffic.update(.25,6+elapsed/secondsPerHour);
  planes.forEach((plane,index)=>{
   const {x,y,z}=plane.position;
   for(const island of allLandforms){
    assert.ok(y-terrainSurfaceHeight(island,x,z)>0,plane.name+' '+island.id);
    if(y<2&&Math.hypot(x-island.x,z-island.z)<650)visited[index].add(island.id);
   }
   if(index===1){
    if(y<3&&Math.hypot(x-pine.x,z-pine.z)<260){
     const point=new Vector3(x,0,z);
     assert.ok(pier.closestPointToPoint(point,true,new Vector3()).distanceTo(point)>16);
     assert.ok(point.distanceTo(pine.berth)>35);
    }
    if(y<2&&Math.hypot(x-pine.x,z-pine.z)<40&&Math.hypot(x-pine.berth.x,z-pine.berth.z)>45&&plane.position.equals(previous))pineSeconds+=.25;
    previous.copy(plane.position);
   }
  });
  if(elapsed===13*secondsPerHour-.25)assert.ok(planes.every((plane,index)=>plane.position.equals(berths[index])));
 }
 assert.deepEqual(visited.map(ports=>[...ports].sort()),[
  ['harbor','hotel'],['coral','harbor','pine'],['harbor','town'],
 ]);
 // Comparing adjacent quarter-second samples can miss one interval at the pier.
 assert.ok(Math.abs(pineSeconds-secondsPerHour/2)<=.25);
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
test('close formation flight keeps the same pose under irregular render intervals',()=>{
 const steady=new TouringAircraft(),uneven=new TouringAircraft();
 const comparePose=()=>{
  uneven.root.children.forEach((plane,index)=>{
   const reference=steady.root.children[index];
   uneven.view(plane.position.clone().add(new Vector3(30,5,-12)));
   assert.ok(plane.visible);
   assert.ok(plane.position.distanceTo(reference.position)<1e-6,plane.name+' position');
   assert.ok(plane.quaternion.angleTo(reference.quaternion)<1e-6,plane.name+' attitude');
  });
 };
 steady.update(1/30,8);
 uneven.update(1/30,8);
 const previous=uneven.root.children[1].position.clone();
 let time=0;
 for(const milliseconds of [8,41,12,29,4,55,17,8,24,5,48,9,36,7,26,12]){
  for(let i=0;i<milliseconds;i++){
   time+=.001;
   steady.update(.001,8+time/secondsPerHour);
  }
  uneven.update(milliseconds/1000,8+time/secondsPerHour);
  comparePose();
  const plane=uneven.root.children[1];
  assert.ok(plane.position.distanceTo(previous)>milliseconds*.005);
  previous.copy(plane.position);
 }
});
test('each excursion aircraft includes separate near and distant meshes and an animated propeller pivot',()=>{
 for(const id of ['s56','fba17','parasol']){
  const b=readFileSync(new URL('../public/models/traffic/'+id+'.glb',import.meta.url));
  const g=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  for(const name of ['AirframeNear','AirframeFar','PropellerNear','PropellerFar','CloseFittings'])assert.ok(g.nodes.some((n:{name:string})=>n.name===name));
  assert.ok(b.length<3*1024*1024);
 }
});

test('NPC aircraft detail is prewarmed and stays stable around the viewing threshold',()=>{
 const traffic=new TouringAircraft();
 const [plane]=(traffic as unknown as {planes:{group:Object3D;near:Object3D[];far:Object3D[];fittings?:Object3D}[]}).planes;
 const {group,near,far}=plane;
 const closeModel=new Object3D(),distantModel=new Object3D();
 near.push(closeModel);far.push(distantModel);
 const fittings=plane.fittings=new Object3D();
 const view=(distance:number)=>traffic.view(group.position.clone().add(new Vector3(distance*group.scale.x,0,0)));
 traffic.warmLOD(true);
 view(5000);
 assert.equal(group.visible,true);
 assert.equal(closeModel.visible,true);
 assert.equal(fittings.visible,true);
 traffic.warmLOD(false);
 view(0);
 assert.equal(distantModel.visible,true);
 traffic.endWarmup();
 view(310);
 assert.equal(closeModel.visible,true);
 assert.equal(fittings.visible,false);
 view(105);
 assert.equal(fittings.visible,true);
 view(135);
 assert.equal(fittings.visible,true);
 view(165);
 assert.equal(fittings.visible,false);
 view(350);
 assert.equal(closeModel.visible,true);
 view(425);
 assert.equal(distantModel.visible,true);
 view(350);
 assert.equal(distantModel.visible,true);
});

test('touring rotor uses one shaft rotation, keeps its hub and wooden fittings, and blends at high RPM',()=>{
 const traffic=new TouringAircraft(),plane=traffic.root.children[0],scene=new Group();
 const wood=new MeshStandardMaterial({name:'Spruce and laminated propeller'});
 const fixedFitting=new Mesh(new BoxGeometry(),wood);
 scene.add(fixedFitting);
 const makeRotor=(name:string)=>{
  const shaft=new Group();shaft.name=name;
  const blades=new Mesh(new BoxGeometry(),wood);blades.name=name+'_1';
  const hub=new Mesh(new BoxGeometry(),new MeshStandardMaterial());hub.name=name+'_2';
  shaft.add(blades,hub);scene.add(shaft);
  return {shaft,blades,hub};
 };
 const near=makeRotor('PropellerNear'),far=makeRotor('PropellerFar');
 const fixture=traffic as unknown as {planes:unknown[];installModel(plane:unknown,scene:Group):void};
 fixture.installModel(fixture.planes[0],scene);
 const disc=near.shaft.getObjectByName('Propeller sweep') as Mesh<BoxGeometry,ShaderMaterial>;
 assert.ok(disc);
 traffic.view(plane.position);
 assert.equal(near.blades.visible,true);
 assert.equal(near.blades.material.opacity,1);
 assert.equal(disc.visible,false);

 traffic.update(1/120,8);
 const position=plane.position.clone();
 traffic.update(0,8);
 assert.ok(plane.position.equals(position));
 traffic.view(plane.position);
 assert.ok(near.shaft.rotation.z!==0);
 assert.equal(near.shaft.rotation.z,far.shaft.rotation.z);
 assert.equal(near.blades.rotation.z,0);
 assert.equal(near.hub.rotation.z,0);
 assert.equal(near.hub.visible,true);
 assert.equal(fixedFitting.material.opacity,1);
 assert.equal(fixedFitting.material.transparent,false);
 assert.equal(disc.visible,true);
 assert.ok(disc.material.uniforms.amount.value>.2);
 assert.equal(near.blades.visible,true);
 assert.equal(near.blades.material.opacity,1);
 traffic.view(plane.position.clone().add(new Vector3(700,0,0)));
 assert.equal(near.shaft.visible,false);
 assert.equal(far.shaft.visible,true);
 assert.ok(far.shaft.getObjectByName('Propeller sweep')!.visible);
});
