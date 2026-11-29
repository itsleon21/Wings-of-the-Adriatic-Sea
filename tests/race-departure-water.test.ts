import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SeaTraffic} from '../src/world/SeaTraffic.ts';
import {inRaceDeparture,raceStops,raceLaunch} from '../src/race/RaceManager.ts';

test('race start, first climb and restart stay clear of moving and anchored boats',()=>{
 const traffic=new SeaTraffic(true);
 traffic.addRaceSpectators(raceStops);
 assert.ok(inRaceDeparture(raceLaunch.x,raceLaunch.z));
 assert.ok(traffic.root.children.length>10);
 const water=()=>({height:0,dx:0,dz:0});
 for(const time of [...Array.from({length:121},(_,i)=>i),400,900,0,1]){
  traffic.update(time,water);
  for(const vessel of traffic.root.children){
   const {x,z}=vessel.position;
   assert.ok(!inRaceDeparture(x,z,25),vessel.name+' at '+time);
  }
 }
});
