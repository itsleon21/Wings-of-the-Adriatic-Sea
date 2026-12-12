import {test} from 'node:test';
import assert from 'node:assert/strict';
import {islands,terrainHeight} from '../src/world/WorldConfig.ts';
import {harborRoutePoint,mooringSites} from '../src/world/Moorings.ts';
import {seaShelter} from '../src/world/OceanWaves.ts';
import {pineDawnHorizon} from '../src/world/PineDawn.ts';

const pine=islands.find(island=>island.id==='pine')!;

test('Pine Island inlet shelters small waves and keeps the southbound approach clear',()=>{
 const quay=mooringSites.find(site=>site.id==='pine')!;
 assert.ok(quay.length<=20);
 assert.equal(quay.dx,0);assert.equal(quay.dz,1);
 assert.ok(harborRoutePoint('pine',0,500).z>quay.berth.z+480);
 assert.ok(seaShelter(pine.x-pine.rz*.03,pine.z+pine.rx*.5).value<.48);
 assert.ok(seaShelter(pine.x,pine.z+pine.rx*1.35).value>.95);
 for(let distance=0;distance<=500;distance+=8){
  const p=harborRoutePoint('pine',0,distance);
  for(const dx of [-12,0,12])assert.ok(terrainHeight(pine,p.x+dx,p.z)<-3);
 }
});

test('Pine Island dawn mask distinguishes open water from water behind the headlands',()=>{
 const {texture,domain}=pineDawnHorizon(pine);
 const {width,height,data}=texture.image;
 let shadowed=0,clear=0;
 for(let j=0;j<height;j++)for(let i=0;i<width;i++){
  const x=domain.x+((i+.5)/width-.5)*domain.z,z=domain.y+((j+.5)/height-.5)*domain.w;
  if(z<pine.z||terrainHeight(pine,x,z)>-3)continue;
  const slope=data[j*width+i];
  if(slope>24)shadowed++;
  if(slope===0)clear++;
 }
 assert.ok(shadowed>40&&clear>100, `shadowed=${shadowed}, clear=${clear}`);
 texture.dispose();
});
