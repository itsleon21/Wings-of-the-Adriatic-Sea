import test from 'node:test';import assert from 'node:assert/strict';import {FlightController,neutralInput} from '../src/aircraft/FlightController.ts';import {FlightConfig,M5FlightConfig,MC72FlightConfig} from '../src/aircraft/FlightConfig.ts';import {airborneSpeed} from '../src/aircraft/AirborneEnergy.ts';import {PropellerDynamics,propellerBlur,propellerVisualAdvance} from '../src/aircraft/PropellerDynamics.ts';
test('same throttle trades speed for height and recovers speed in descent on all three planes',()=>{for(const c of [FlightConfig,M5FlightConfig,MC72FlightConfig]){const run=(pitch:number)=>{const f=new FlightController(true,c);f.position.y=1000;f.velocity.set(0,0,-c.cruiseSpeed);f.throttle=.7;for(let i=0;i<360;i++)f.update(1/60,{...neutralInput(),pitch});return f;};const level=run(0),climb=run(.4),down=run(-.4);assert(climb.position.y>level.position.y,c.id);assert(climb.airspeed<level.airspeed,c.id);assert(down.position.y<level.position.y,c.id);assert(down.airspeed>level.airspeed,c.id);const straight=airborneSpeed(c,c.cruiseSpeed,0,0,.7),turn=airborneSpeed(c,c.cruiseSpeed,0,.65,.7);assert(turn.inducedDrag>straight.inducedDrag,c.id);assert(turn.acceleration<straight.acceleration,c.id);}});
test('unpowered flight cannot produce net energy during pull-ups',()=>{const f=new FlightController(true);f.position.y=1000;f.throttle=0;const before=.5*f.airspeed**2+f.tuning.gravity*f.position.y;for(let i=0;i<240;i++)f.update(1/60,{...neutralInput(),pitch:.4});const after=.5*f.airspeed**2+f.tuning.gravity*f.position.y;assert(after<before);});
test('rotor spools with throttle, stops after docking and windmills only in moving air',()=>{for(const id of ['redwing','m5','mc72']){const r=new PropellerDynamics();assert.equal(r.update(1/60,0,0,false,false,id),0);for(let i=0;i<180;i++)r.update(1/60,.3,0,false,false,id);const low=r.angularSpeed;for(let i=0;i<180;i++)r.update(1/60,1,0,false,false,id);assert(r.angularSpeed>low*1.4);const fast=r.angularSpeed;r.update(1/60,0,0,false,true,id);assert(r.angularSpeed>0&&r.angularSpeed<fast);for(let i=0;i<240;i++)r.update(1/60,0,0,false,true,id);assert.equal(r.angularSpeed,0);for(let i=0;i<180;i++)r.update(1/60,0,60,true,false,id);assert(r.angularSpeed>0);const angle=r.angularSpeed;r.update(0,1);assert.equal(r.angularSpeed,angle);}});

test('propeller blur resolves slow blades and masks aliasing at high RPM across common frame rates',()=>{
 for(const fps of [30,60,120]){
  const dt=1/fps;
  assert.equal(propellerBlur(8,dt,2),0);
  assert.equal(propellerBlur(210,dt,2),1);
  assert.ok(propellerBlur(57,dt,3)>=propellerBlur(57,dt,2));
 }
 assert.ok(propellerBlur(52,1/60,2)>0&&propellerBlur(52,1/60,2)<1);
 const rotor=new PropellerDynamics();
 assert.ok(rotor.update(1,.0051)<4,'opening the throttle slightly must not jump to idle speed');
});


test('visible blade rotation accelerates, decelerates, and stays below the alias limit',()=>{
 for(const interval of [1/120,1/60,1/30,1/17,.1]){
  for(const blades of [2,3]){
   const step=(rpm:number)=>propellerVisualAdvance(rpm*2*Math.PI/60,interval,1/60,blades);
   const speeds=[0,300,800,1700,2300,1700,800,300,0].map(step);
   assert.equal(speeds[0],0);
   for(let i=1;i<=4;i++)assert.ok(speeds[i]>speeds[i-1]);
   for(let i=5;i<speeds.length;i++)assert.ok(speeds[i]<speeds[i-1]);
   assert.ok(speeds[4]<Math.PI/blades);
  }
 }
});
