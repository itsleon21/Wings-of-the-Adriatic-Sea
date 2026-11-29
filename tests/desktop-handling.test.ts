import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FlightController,neutralInput} from '../src/aircraft/FlightController.ts';
import {FlightConfig,M5FlightConfig,MC72FlightConfig} from '../src/aircraft/FlightConfig.ts';

for(const tuning of [FlightConfig,M5FlightConfig,MC72FlightConfig]){
 test(tuning.id+' has steerage with way on and a wider high-speed turn',()=>{
  const f=new FlightController(false,tuning,true),rudder={...neutralInput(),yaw:1};
  f.moorAt(0,0,0);
  for(let i=0;i<90;i++)f.update(1/60,rudder);
  assert.equal(f.heading,0);
  f.velocity.z=-8;
  for(let i=0;i<30;i++)f.update(1/60,rudder);
  assert.ok(f.heading<-.01);
  function banked(speed:number){
   f.recoverAt(f.position.set(0,900,0),0);
   f.velocity.set(0,0,-speed);f.bank=-tuning.maxBank;
   for(let i=0;i<30;i++)f.update(1/60,{...neutralInput(),roll:1});
   return Math.abs(f.heading);
  }
  assert.ok(banked(tuning.liftSpeed*1.2)>banked(tuning.cruiseSpeed)*1.15);
  f.moorAt(0,0,0);
  for(let i=0;i<1800&&f.state!=='AIRBORNE';i++)f.update(1/60,{...neutralInput(),throttle:1,pitch:1});
  assert.equal(f.state,'AIRBORNE');
 });
}
