import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {getRaceAircraft} from '../src/race/RaceAircraft.ts';
import {RacePilot} from '../src/race/RacePilot.ts';
import {RaceControls} from '../src/race/RaceControls.ts';import {raceGuidance} from '../src/race/RaceGuidance.ts';
import {RaceManager,raceCourse} from '../src/race/RaceManager.ts';import {FlightController,neutralInput} from '../src/aircraft/FlightController.ts';import {raceAircraftCatalog} from '../src/race/RaceAircraft.ts';
const airborne=()=>{const f=new FlightController(false,raceAircraftCatalog[0].tuning);f.state='AIRBORNE';f.position.y=140;f.velocity.set(0,0,-100);return f;};
test('race keyboard onset is progressive, release is quick, and water/manual controls remain direct',()=>{
 const f=airborne(),controls=new RaceControls(),raw={pitch:1,roll:1,yaw:0,throttle:1},first=controls.update(1/60,raw,f);assert.ok(first.pitch>0&&first.pitch<.3);assert.ok(first.roll>0&&first.roll<.3);assert.equal(first.throttle,1);assert.equal(raw.roll,1);
 let held=first;for(let i=0;i<30;i++)held=controls.update(1/60,raw,f);assert.ok(held.roll>.99);
 for(let i=0;i<10;i++)held=controls.update(1/60,neutralInput(),f);assert.ok(Math.abs(held.roll)<.03);
 controls.enabled=false;assert.deepEqual(controls.update(1/60,raw,f),raw);controls.enabled=true;f.state='ON_WATER';assert.deepEqual(controls.update(1/60,raw,f),raw);
});
test('race assistance supports banked level flight while preserving explicit pitch and yaw control',()=>{
 const f=airborne(),controls=new RaceControls();f.bank=.5;
 const supported=controls.update(1/60,neutralInput(),f);assert.ok(supported.pitch>0&&supported.pitch<=.22);
 controls.reset();const descending=controls.update(1/60,{...neutralInput(),pitch:-1,yaw:-1},f);assert.ok(descending.pitch<0);assert.ok(descending.yaw<0);
 controls.reset();f.position.y=30;assert.equal(controls.update(1/60,neutralInput(),f).pitch,0);
});
test('missed gate recovery points the player back to entry without awarding a wrong-way pass',()=>{
 const r=new RaceManager(),start=raceCourse[0];r.update(3,start.position,start.position);r.update(.1,start.position.clone().addScaledVector(start.normal,-200),start.position.clone().addScaledVector(start.normal,200));
 const finish=raceCourse.length-1;r.index=finish;
 const gate=r.current!,side=new T.Vector3(-gate.normal.z,0,gate.normal.x).multiplyScalar(gate.radius*2);
 r.update(.1,gate.position.clone().add(side).addScaledVector(gate.normal,-200),gate.position.clone().add(side).addScaledVector(gate.normal,200));assert.equal(r.index,finish);assert.equal(r.recovering,true);
 const f=airborne();assert.match(raceGuidance(r,f).message,/漏过航门/);
 r.update(.1,gate.position.clone().add(side).addScaledVector(gate.normal,200),gate.position.clone().add(side).addScaledVector(gate.normal,-200));assert.equal(r.recovering,false);assert.equal(r.index,finish);
 r.update(.1,gate.position.clone().addScaledVector(gate.normal,-200),gate.position.clone().addScaledVector(gate.normal,200));assert.equal(r.state,'COMPLETED');r.reset();assert.equal(r.recovering,false);
});
test('race guidance leaves turns to the pilot and warns at low altitude',()=>{
 const r=new RaceManager();r.state='RUNNING';r.index=1;
 for(const a of raceAircraftCatalog){const f=new FlightController(false,a.tuning);f.state='AIRBORNE';f.position.copy(r.current!.position).addScaledVector(r.current!.normal,-200);f.velocity.set(0,0,-a.tuning.maxSpeed);const guide=raceGuidance(r,f);assert.match(guide.message,/自行选择转弯时机/);assert.equal(guide.warning,false);f.position.y=20;assert.match(raceGuidance(r,f).message,/高度偏低/);}
});

test('each model changes bank in its intended time at the same initial airspeed and assistance',()=>{
 const dt=1/60,limit=25*Math.PI/180;
 const targets={mc72:1.10,s6:.85,gloster6:.60};
 for(const a of raceAircraftCatalog){
  const f=new FlightController(true,a.tuning),controls=new RaceControls();
  f.recoverAt(new T.Vector3(0,360,0),0);f.velocity.set(0,0,-100);f.throttle=.77;f.bank=-limit;
  let time=0;
  while(f.bank<limit&&time<2){
   f.update(dt,controls.update(dt,{pitch:0,roll:-1,yaw:0,throttle:0},f));
   time+=dt;
  }
  assert.ok(Math.abs(time-targets[a.id as keyof typeof targets])<.045,a.id+' '+time);
 }
});

test('a faster rival changes its lateral line to pass a plane ahead on the final straight',()=>{
 const race=new RaceManager(),plane=getRaceAircraft('mc72'),f=new FlightController(true,plane.tuning);
 const leader=new FlightController(true,getRaceAircraft('s6').tuning);
 race.state='RUNNING';race.index=raceCourse.length-1;
 const gate=race.current!,heading=Math.atan2(-gate.normal.x,-gate.normal.z);
 f.recoverAt(gate.position.clone().addScaledVector(gate.normal,-2000),heading);
 f.velocity.copy(gate.normal).multiplyScalar(137);
 leader.recoverAt(f.position.clone().addScaledVector(gate.normal,90),heading);
 leader.velocity.copy(gate.normal).multiplyScalar(126);
 const racing=new RacePilot(f.tuning,'standard'),solo=new RacePilot(f.tuning,'standard');
 let difference=0;
 for(let i=0;i<60;i++)difference=racing.input(1/60,f,race,[leader]).roll-solo.input(1/60,f,race).roll;
 assert.ok(Math.abs(difference)>.25);
});
