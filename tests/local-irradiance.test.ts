import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {ArchipelagoLight,adaptExposure} from '../src/rendering/ArchipelagoLight.ts';
import {daylightAt} from '../src/rendering/TimeOfDay.ts';
import {weatherPresets} from '../src/rendering/WeatherConfig.ts';
import {lensExposure,shelterAt,quayFrame,timberFrame} from '../src/rendering/LocalIrradiance.ts';
import {islands,covePoint,coveCave} from '../src/world/WorldConfig.ts';
import {mooringSites} from '../src/world/Moorings.ts';

test('cave adaptation respects both portals, rotated island and altitude',()=>{
 const island=islands.find(i=>i.id==='cove')!;
 function at(x:number,y=3){
  const p=covePoint(island,island.x+x,island.z+coveCave.z);
  return shelterAt(new Vector3(p.x,y,p.z));
 }
 assert.equal(at(290),1);
 assert.equal(at(290,150),0);
 for(const edge of [coveCave.minX,coveCave.maxX]){
  assert.equal(at(edge),0);
  const mid=at(edge+Math.sign(290-edge)*15);
  assert.ok(mid>0&&mid<1);
 }
});
test('sun metering is directional, cloud limited and frame rate independent',()=>{
 const light=new ArchipelagoLight().update(daylightAt(9),weatherPresets.sunny,.5);
 const p=new Vector3(),front=light.solar,back=front.clone().negate();
 const target=lensExposure(light,p,front,0);
 assert.ok(target<lensExposure(light,p,back,0));
 assert.ok(target>.6*light.exposure);
 assert.ok(lensExposure(light,p,front,1)>target);
 const at=(fps:number)=>Array.from({length:fps}).reduce<number>(v=>adaptExposure(v,target,1/fps),1);
 assert.ok(Math.abs(at(30)-at(120))<1e-8);
});
test('reflectors follow the playable hotel pier',()=>{
 const m=mooringSites.find(s=>s.id==='hotel')!;
 assert.equal(timberFrame.x,m.shoreX);
 assert.equal(timberFrame.y,m.shoreZ);
 assert.equal(timberFrame.z,m.length);
 assert.ok(Math.abs(quayFrame.x-m.shoreX)<1);
});
