import {fitTailLight} from '../src/rendering/RedwingFinish.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createCloudLayout,cloudImmersionAt} from '../src/rendering/CloudLayout.ts';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFileSync} from 'node:fs';
import {fleetFittings} from '../src/rendering/FleetFittings.ts';
for(const path of ['aircraft','m5','mc72','race/gloster6','race/s6','race/m67','traffic/s56','traffic/fba17','traffic/parasol'])test('Surface-mounted fittings / '+path,async()=>{
 const file=readFileSync('public/models/'+path+'.glb');
 const end=20+file.readUInt32LE(12),data=JSON.parse(file.toString('utf8',20,end));
 data.materials=data.materials.map(({name})=>({name}));
 const meta=Buffer.from(JSON.stringify(data));const len=(meta.length+3)&~3;
 const glb=Buffer.concat([file.subarray(0,20),meta,Buffer.alloc(len-meta.length,32),file.subarray(end)]);
 glb.writeUInt32LE(glb.length,8);glb.writeUInt32LE(len,12);
 const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'');
 fitTailLight(scene,{value:1});
 const lamps=scene.getObjectsByProperty('name','Single tail lamp');
 assert.equal(lamps.length,1);
 const pos=lamps[0].children[0].getWorldPosition(new Vector3());
 assert.ok(pos.z>2&&Math.abs(pos.x)<.15);
 if(path==='aircraft')return;
 const m=fleetFittings(scene,path.split('/').at(-1));
 assert.equal(m?.userData.wingSeats,2,path);
 if(['mc72','race/s6','race/gloster6'].includes(path))assert.equal(m.userData.floatSeats,2,path);
 assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
 assert.ok(m.geometry.attributes.position.count<5000);
});

test('Sunny transit through a drifting cloud uses the rendered volume',()=>{
 const atlas=readFileSync('public/textures/marine-clouds-v1.r8');
 const routes=createCloudLayout(497,'sunny').filter(c=>c.layer==='cruising');
 assert.ok(routes.length>=6);
 const drift=new Vector3(200,0,-150);
 for(const c of routes.slice(0,6)){
  const samples=Array.from({length:501},(_,i)=>{
   const p=new Vector3(c.x+drift.x+c.width*(i-250)/100,c.y+.4*c.height,c.z+drift.z);
   return cloudImmersionAt(p,[c],drift,1,atlas);
  });
  assert.equal(samples[0]+samples.at(-1),0);
  assert.ok(Math.max(...samples)>.5,c.shape);
  assert.ok(samples.some(v=>v>.1&&v<.4));
 }
});

import {panelLayout} from '../src/aircraft/CockpitInstruments.ts';
import {getAircraft} from '../src/aircraft/AircraftCatalog.ts';
for(const id of ['redwing','m5','mc72','gloster6','s6'] as const)test('Cockpit dial clearances / '+id,()=>{
 const {z,dials}=panelLayout(id),aircraft=getAircraft(id);
 assert.ok(aircraft.cockpitEye[2]-z>.08);
 assert.ok(dials[0].maximum>=aircraft.tuning.maxSpeed*3.6);
 assert.equal(dials.length,id==='gloster6'||id==='s6'?5:3);
 for(const [i,d] of dials.entries()){
  for(const other of dials.slice(i+1))assert.ok(Math.hypot(d.x-other.x,d.y-other.y)>(d.radius+other.radius)*.94);
 }
});
