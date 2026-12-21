import test from 'node:test';
import assert from 'node:assert/strict';
import {SprayFan} from '../src/world/SprayFan.ts';

test('chine spray rises above the surface, travels after liftoff and expires',()=>{
 const fan=new SprayFan();
 for(let i=0;i<12;i++)fan.update(1/30,0,-i,0,30,true,1.26,.3,.8,1,.4,()=>0);
 const p=fan.mesh.geometry.attributes.position;
 assert.ok(fan.mesh.visible&&fan.mesh.geometry.drawRange.count>0);
 assert.ok(p.getY(8)>p.getY(6));
 assert.ok(p.getY(8)>p.getY(11));
 const z=p.getZ(8);
 fan.update(1/30,0,-100,0,30,false,1.26,.3,0,0,0,()=>0);
 assert.ok(p.getZ(8)<z&&p.getZ(8)>-30);
 for(let i=0;i<20;i++)fan.update(1/30,0,-100,0,30,false,1.26,.3,0,0,0,()=>0);
 assert.equal(fan.mesh.visible,false);
});

test('port wave strike lifts the port spray without lifting the opposite side',()=>{
 const fan=new SprayFan();
 for(let i=0;i<8;i++)fan.update(1/30,0,-i,0,25,true,.56,.3,.12,1,1,()=>0,1,0);
 const positions=fan.mesh.geometry.attributes.position;
 assert.ok(positions.getY(32)>positions.getY(35)+.08);
 fan.reset();
 assert.equal(fan.mesh.visible,false);
});
