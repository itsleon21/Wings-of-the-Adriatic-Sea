import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Ray,Vector3} from 'three';
import {HarborObstacles} from '../src/world/HarborObstacles.ts';

test('swept harbor queries agree with the full set as vessels move and buildings load',()=>{
 const bounds=(x:number,z:number,w:number)=>new Box3(new Vector3(x,-1,z),new Vector3(x+w,10,z+w));
 const vessel=bounds(-108,14,9),boxes=[vessel,bounds(-53,-13,24),bounds(80,-98,38)];
 const world=new HarborObstacles(boxes,[vessel]),point=new Vector3();
 assert.equal(world.waterOccupied(-110,13),true);
 vessel.translate(new Vector3(221,0,20));assert.equal(world.waterOccupied(-110,13),false);
 assert.equal(world.waterOccupied(111,33),true);
 boxes.push(bounds(-10,18,8));assert.equal(world.waterOccupied(-4,23),true);
 for(let i=0;i<160;i++){
  const ray=new Ray(new Vector3(161*Math.cos(i),3+i%11,113*Math.sin(i*.5)),
   new Vector3(Math.cos(i*.7),.05,Math.sin(i*.7)).normalize()),reach=20+(i%7)*30;
  const brute=boxes.some(b=>b.containsPoint(ray.origin)||(ray.intersectBox(b,point)&&ray.origin.distanceTo(point)<=reach));
  assert.equal(world.intersects(ray,reach),brute);
 }
});
