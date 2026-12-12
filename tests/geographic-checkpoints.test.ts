import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
import {allLandforms,terrainHeight} from '../src/world/WorldConfig.ts';
import {mooringSites} from '../src/world/Moorings.ts';
import {festivalCheckpoints,nearTourOrigin} from '../src/missions/GeographicCheckpoints.ts';
import {storyJobs,storyStepTarget,lighthouseReturnId} from '../src/journey/StoryMissions.ts';
import {aircraftJobs,jobWaypoint} from '../src/journey/AircraftJobs.ts';
import {reputationContracts} from '../src/journey/FlightAssessment.ts';
import {raceCourse} from '../src/race/RaceCourse.ts';
import {route} from '../src/missions/MissionManager.ts';

test('shared observation credits only the displayed offshore waypoint in flight',()=>{
 const journal=new FlightJournal();
 assert.ok(journal.accept('navigation','lighthouse'));
 const point=journal.observationTarget!.position;
 const lighthouse=allLandforms.find(d=>d.id==='lighthouse')!;
 journal.update(.1,{x:lighthouse.x+lighthouse.rx+350,y:120,z:lighthouse.z},true,undefined,140);
 assert.equal(journal.active?.observed,false);
 journal.update(.1,point,false,undefined,0);
 assert.equal(journal.active?.observed,false);
 journal.update(.1,point,true,undefined,140);
 assert.equal(journal.active?.observed,true);
 assert.equal(journal.observationTarget,undefined);
});

test('tour starts at the current base and bypasses the old side of the military harbor',()=>{
 const home=mooringSites.find(s=>s.id==='harbor')!;
 assert.ok(nearTourOrigin(home.berth.x,home.berth.z));
 const naval=mooringSites.find(s=>s.id==='pine')!;
 const point=route.find(p=>p.islandId==='pine')!.position;
 assert.ok(point.z>naval.berth.z+250);
 for(const gate of route)for(const land of allLandforms)assert.ok(terrainHeight(land,gate.position.x,gate.position.z)<0);
});

test('festival water stages are separate and remain clear of terrain',()=>{
 const waterPoints=festivalCheckpoints.filter(s=>s.point.y===0).map(s=>s.point);
 for(const [i,p] of waterPoints.entries()){
  assert.ok(waterPoints.slice(i+1).every(q=>Math.hypot(p.x-q.x,p.z-q.z)>85));
  for(const land of allLandforms)assert.ok(terrainHeight(land,p.x,p.z)<-3,land.id);
 }
});


const gap=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z);
const berth=(id:string)=>mooringSites.find(site=>site.id===id)!.berth;
test('base departure advances on climb without a waypoint; the first tour checkpoint is offshore',()=>{
 const j=new FlightJournal();
 assert.ok(j.accept('redwing-ambassador-1','harbor'));
 assert.equal(j.departurePending,true);
 assert.equal(j.scenicStop,undefined);
 const base=berth('harbor');
 j.update(.1,{...base,y:29},true,undefined,140);
 assert.equal(j.storyStage?.kind,'takeoff');
 assert.equal(j.departurePending,true);
 j.update(.1,{...base,y:30},true,undefined,140);
 assert.equal(j.storyStage?.kind,'escort');
 assert.equal(j.departurePending,false);
 j.cancel();
 assert.ok(j.accept('post','harbor'));
 assert.equal(j.departurePending,true);
 j.update(.1,{...base,y:31},true,undefined,140);
 assert.equal(j.departurePending,false);
 assert.equal(route[0].islandId,'lighthouse');
 assert.ok(gap(base,route[0].position)>2000);
});
test('fixed flight objectives leave a distinct leg before the next checkpoint or arrival',()=>{
 for(const job of storyJobs){
  // Departures use liftoff, while escort follows an aircraft rather than a fixed coordinate.
  const fixed=job.steps.filter(step=>step.kind!=='escort'&&(step.kind!=='takeoff'||step.target));
  const start=job.id===lighthouseReturnId?storyStepTarget(
    storyJobs.find(chapter=>chapter.id===job.previous)!.steps.at(-1)!,
  ).position:berth(job.from);
  const points=[start,...fixed.map(step=>storyStepTarget(step).position)];
  for(let i=1;i<points.length;i++){
   const step=fixed[i-1],point=points[i];
   if(step.kind!=='takeoff')assert.ok(gap(points[i-1],point)>=650,job.id+' '+step.title);
   if(step.kind==='flyover')assert.ok(allLandforms.every(land=>point.y-terrainHeight(land,point.x,point.z)>=100),step.title);
  }
 }
 for(const job of [...aircraftJobs,...reputationContracts]){
  const points=[berth(job.from),...job.stops!.map(stop=>jobWaypoint(stop).position),berth(job.to)];
  for(let i=1;i<points.length;i++)assert.ok(gap(points[i-1],points[i])>=850,job.id);
 }
 for(const gates of [route,raceCourse]){
  for(let i=1;i<gates.length;i++)assert.ok(gap(gates[i-1].position,gates[i].position)>=1500);
 }
 for(let i=1;i<festivalCheckpoints.length;i++){
  const a=festivalCheckpoints[i-1].point,b=festivalCheckpoints[i].point;
  assert.ok(gap(a,b)>=300);
  if(a.y===0&&b.y===0)for(let t=0;t<=1;t+=.1){
   assert.ok(allLandforms.every(land=>terrainHeight(land,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)<-3));
  }
 }
});
