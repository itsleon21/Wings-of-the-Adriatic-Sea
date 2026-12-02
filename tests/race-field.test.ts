import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from 'three';
import {RaceField} from '../src/race/RaceField.ts';
import {RaceManager,raceLaunch,raceHeading,raceCourse} from '../src/race/RaceManager.ts';
import {RaceControls} from '../src/race/RaceControls.ts';
import {RaceGhost} from '../src/race/RaceGhost.ts';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
import {FlightController} from '../src/aircraft/FlightController.ts';
import {raceAircraftCatalog} from '../src/race/RaceAircraft.ts';
import {RacePilot} from '../src/race/RacePilot.ts';
import type {RaceDifficulty} from '../src/race/RacePilot.ts';
import {sampleOceanWaves} from '../src/world/OceanWaves.ts';
import {terrainHeight,allLandforms} from '../src/world/WorldConfig.ts';
import type {Vector3} from 'three';

const terrainCollision=(a:Vector3,b:Vector3)=>allLandforms.some(d=>b.y<=terrainHeight(d,b.x,b.z)+1||a.y<=terrainHeight(d,a.x,a.z)+1);

test('opponents can finish while the player stays on the water, then the player can still record a finish',async()=>{
 const scene=new Scene(),field=new RaceField(scene,'s6');
 const aircraft=raceAircraftCatalog.find(aircraft=>aircraft.id==='s6')!;
 const flight=new FlightController(false,aircraft.tuning),race=new RaceManager();
 const controls=new RaceControls(),ghost=new RaceGhost('s6-test');
 flight.moorAt(raceLaunch.x,raceLaunch.z,raceHeading);
 await field.ready;
 assert.deepEqual(field.rivals.map(rival=>rival.id),['gloster6','mc72']);

 let winner='';
 for(let i=0;i<60*700&&!field.rivals.every(rival=>rival.race.state==='COMPLETED');i++){
  race.update(1/60,flight.position,flight.position);
  field.update(1/60,flight,race,terrainCollision);
  if(field.winner&&!winner){
   winner=field.winner;
   assert.equal(field.rivals.filter(rival=>rival.race.state==='COMPLETED').length,1);
   assert.ok(field.rivals.some(rival=>rival.race.state==='RUNNING'));
  }
 }
 assert.ok(winner);
 assert.ok(field.rivals.every(rival=>rival.race.state==='COMPLETED'));
 assert.equal(field.ended,false);
 assert.equal(race.state,'RUNNING');
 assert.equal(race.lap,0);
 assert.equal(race.sectors.length,0);
 assert.equal(ghost.bestTime,undefined);

 ghost.record(0,flight.position,flight.orientation,false,[]);
 const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
 for(let i=0;i<60*700&&!field.ended;i++){
  const gate=race.current!;
  let input={pitch:1,roll:0,yaw:0,throttle:1};
  if(flight.state==='AIRBORNE'){
   const desired=Math.atan2(flight.position.x-gate.position.x,flight.position.z-gate.position.z);
   const error=Math.atan2(Math.sin(desired-flight.heading),Math.cos(desired-flight.heading));
   input={pitch:clamp((gate.position.y-flight.position.y)*.018-flight.velocity.y*.13,-.18,.20)/flight.tuning.maxPitch,roll:clamp(-error*2,-1,1),yaw:0,throttle:clamp((.72-flight.throttle)*5,-1,1)};
  }
  flight.update(1/60,controls.update(1/60,input,flight));
  assert.equal(terrainCollision(flight.previousPosition,flight.position),false);
  race.update(1/60,flight.previousPosition,flight.position);
  field.update(1/60,flight,race,terrainCollision);
  ghost.record(race.elapsed,flight.position,flight.orientation,race.lap===1,race.sectors);
 }
 assert.equal(field.ended,true);
 assert.equal(field.winner,winner);
 assert.equal(field.place,3);
 assert.equal(race.state,'COMPLETED');
 assert.deepEqual(ghost.best?.sectors,race.sectors);
 assert.equal(ghost.bestTime,race.elapsed);

 race.reset();
 field.reset();
 ghost.reset();
 assert.equal(field.ended,false);
 assert.equal(field.winner,'');
 assert.ok(field.rivals.every(rival=>rival.race.state==='COUNTDOWN'&&rival.flight.airspeed===0));
 assert.ok(ghost.bestTime);
 ghost.dispose();
 field.dispose();
 assert.equal(scene.children.length,0);
});

test('second place is locked at a valid finish while the other rival is still racing',async()=>{
 const field=new RaceField(new Scene(),'s6'),race=new RaceManager();
 const flight=new FlightController(false,raceAircraftCatalog.find(aircraft=>aircraft.id==='s6')!.tuning);
 await field.ready;
 const [leader,trailing]=field.rivals;
 const throughCourse=(run:RaceManager,sectionTime:number)=>{
  run.update(3,raceLaunch,raceLaunch);
  for(const gate of raceCourse){
   run.update(sectionTime,gate.position.clone().addScaledVector(gate.normal,-10),gate.position.clone().addScaledVector(gate.normal,10));
  }
 };
 throughCourse(leader.race,9);
 field.update(1/60,flight,race,()=>false);
 assert.equal(field.winner,leader.name);
 assert.equal(field.ended,false);

 throughCourse(race,11);
 field.update(1/60,flight,race,()=>false);
 assert.equal(race.sectors.length,raceCourse.length);
 assert.equal(field.place,2);
 assert.equal(field.ended,false);
 throughCourse(trailing.race,12);
 field.update(1/60,flight,race,()=>false);
 assert.equal(field.ended,true);
 assert.equal(field.place,2);
 assert.equal(field.winner,leader.name);

 const values=new Map<string,string>();
 const journal=new FlightJournal({getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value);}});
 assert.equal(journal.workshop.credits,0);
 journal.raceFinished(field.place);
 assert.equal(journal.workshop.credits,320);
 assert.equal(journal.data.raceWinner,false);
 field.dispose();
});

test('same-gate comparisons use the leading rival and the crossing instant',async()=>{
 const race=new RaceManager(),field=new RaceField(new Scene(),'gloster6');
 await field.ready;
 const gate=raceCourse[0],pass=(manager:RaceManager,elapsed:number)=>{
  manager.update(3,raceLaunch,raceLaunch);
  manager.update(elapsed,raceLaunch,raceLaunch);
  manager.update(.25,gate.position.clone().addScaledVector(gate.normal,-1),
   gate.position.clone().addScaledVector(gate.normal,4),{state:'AIRBORNE',airspeed:101});
 };
 pass(race,17);
 assert.equal(field.splitGap(race),undefined);
 pass(field.rivals[0].race,16);pass(field.rivals[1].race,18);
 const gap=field.splitGap(race)!;
 assert.ok(Math.abs(gap.at-17.05)<1e-9);
 assert.equal(gap.delta,1);
 assert.equal(gap.rival,'Supermarine S.6');
 assert.equal(race.gateSpeeds[0],101);
 assert.ok(race.takeoffTime!==undefined);
 race.reset();assert.equal(race.takeoffTime,undefined);assert.equal(race.gateSpeeds.length,0);
 field.dispose();
});

test('the new course is balanced across grid slots with open turn selection',()=>{
 const dt=1/60;
 const run=(a:typeof raceAircraftCatalog[number],lane:number,difficulty:RaceDifficulty)=>{
  const f=new FlightController(false,a.tuning),r=new RaceManager(),controls=new RaceControls();
  const pilot=new RacePilot(a.tuning,difficulty,lane);
  f.setWaterSurface((x,z,t)=>sampleOceanWaves(x,z,t,.25));
  f.moorAt(raceLaunch.x+Math.cos(raceHeading)*lane,raceLaunch.z-Math.sin(raceHeading)*lane,raceHeading);
  r.update(3,f.position,f.position);
  for(let i=0;i<60*260&&r.current;i++){
   f.update(dt,controls.update(dt,pilot.input(dt,f,r),f));
   r.update(dt,f.previousPosition,f.position,f);
   assert.equal(terrainCollision(f.previousPosition,f.position),false);
   assert.equal(r.recovering,false,a.id+' '+r.index);
  }
  assert.equal(r.state,'COMPLETED',a.id);
  return r;
 };
 const results=raceAircraftCatalog.map(a=>[-18,0,18].map(lane=>run(a,lane,'standard')));
 const medians=results.map(runs=>runs.map(r=>r.elapsed).sort((a,b)=>a-b)[1]);
 assert.ok(Math.max(...medians)/Math.min(...medians)<1.02,medians.toString());
 const [s6,gloster,mc72]=results.map(runs=>runs[1]);
 assert.ok(mc72.gateSpeeds.at(-1)!>Math.max(s6.gateSpeeds.at(-1)!,gloster.gateSpeeds.at(-1)!));
 assert.ok(gloster.takeoffTime!+2<mc72.takeoffTime!);
 const practice=run(raceAircraftCatalog[0],0,'practice'),expert=run(raceAircraftCatalog[0],0,'expert');
 assert.ok(expert.elapsed<s6.elapsed-3&&s6.elapsed<practice.elapsed-8);
});
