import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FlightController,neutralInput} from '../src/aircraft/FlightController.ts';
import {MC72FlightConfig} from '../src/aircraft/FlightConfig.ts';

test('the floatplane rides nose-high during acceleration and settles onto the step',()=>{
 const tuning=MC72FlightConfig;
 function trim(speedRatio:number){
  const flight=new FlightController(false,tuning);
  flight.setWaterSurface(()=>({height:0,dx:0,dz:0}));
  const speed=tuning.takeoffSpeed*speedRatio;
  for(let i=0;i<120;i++){
   flight.velocity.set(-Math.sin(flight.heading)*speed,flight.velocity.y,-Math.cos(flight.heading)*speed);
   flight.update(1/60,neutralInput());
  }
  return -flight.orientation.x*Math.cos(flight.heading/2)-flight.orientation.z*Math.sin(flight.heading/2);
 }
 const idle=Math.abs(trim(.1)),hump=Math.abs(trim(.62)),step=Math.abs(trim(.98));
 assert.ok(idle<.005);
 assert.ok(hump>step*1.5&&step>.018);
});
