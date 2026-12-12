import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BreakerFoam} from '../src/world/BreakerFoam.ts';
import {allLandforms} from '../src/world/WorldConfig.ts';

test('shallow foam persists between crests, freezes on pause and excludes deep water',()=>{
 const island=allLandforms[0],domain={island,rx:100,rz:100};
 const foam=new BreakerFoam([domain,domain],new Uint8Array([110,0]),1);
 const pixels=foam.texture.image.data;
 try{
  foam.update(1,1);
  const before=pixels.slice();
  assert.ok(before.some(value=>value>0));
  foam.update(1,0);
  assert.deepEqual(pixels,before);
  foam.update(2,0);
  assert.ok(pixels.some((value,i)=>value>0&&value<before[i]));
  assert.ok(pixels.every((value,i)=>i%192<96||value===0));
 }finally{foam.texture.dispose();}
});
