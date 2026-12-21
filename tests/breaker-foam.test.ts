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

test('backwash draws from shallower neighbours and a time reset clears old bubbles',()=>{
 const domain={island:allLandforms[0],rx:60,rz:60};
 const bed=new Uint8Array(96*96);
 for(let i=0;i<bed.length;i++)bed[i]=125-Math.floor((i%96)*.5);
 const foam=new BreakerFoam([domain],bed,96);
 const isolated=new BreakerFoam([domain],bed,96);
 try{
  for(let i=0;i<75;i++)foam.update(i*.15,.87);
  const pixels=foam.texture.image.data;
  isolated.update(11.1,.87);
  assert.ok(pixels.some((v,i)=>v>isolated.texture.image.data[i]+10));
  foam.update(1,.87);
  isolated.update(1,.87);
  assert.deepEqual(pixels,isolated.texture.image.data);
 }finally{foam.texture.dispose();isolated.texture.dispose();}
});

test('a wet sandbar feeds foam downslope but a dry neighbour cannot',()=>{
 const domain={island:allLandforms[0],rx:60,rz:60};
 const make=(value:number)=>{
  const bed=new Uint8Array(96*96).fill(103);
  for(let j=0;j<96;j++)bed[96*j+40]=value;
  return new BreakerFoam([domain],bed,96);
 };
 const flat=make(103),dry=make(255),bar=make(121);
 try{
  let transported=false;
  for(let i=0;i<60;i++){
   for(const f of [flat,dry,bar])f.update(i*.15,.88);
   for(let j=0;j<96;j++){
    const k=96*j+41;
    assert.equal(dry.texture.image.data[k],flat.texture.image.data[k]);
    if(bar.texture.image.data[k]>flat.texture.image.data[k]+5)transported=true;
   }
  }
  assert.ok(transported);
 }finally{for(const f of [flat,dry,bar])f.texture.dispose();}
});
