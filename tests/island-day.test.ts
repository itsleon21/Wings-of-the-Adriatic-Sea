import test from 'node:test';
import assert from 'node:assert/strict';
import {islandDay} from '../src/world/IslandDay.ts';
import {Observation,islandNotes,available} from '../src/journey/IslandNotes.ts';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
import {readArchive,exportArchive} from '../src/journey/SaveArchive.ts';
import {mooringSites} from '../src/world/Moorings.ts';
import {ChartCourse} from '../src/ui/ChartCourse.ts';

test('overnight watches cross midnight and daily routines change smoothly',()=>{
 const watch=islandNotes.find(n=>n.island==='lighthouse'&&n.from===20)!;
 assert.ok(available(watch,20)&&available(watch,0)&&!available(watch,5));
 assert.ok(islandDay(8).mills>islandDay(13).mills&&islandDay(21).mills===0);
 assert.ok(islandDay(8).fishing>islandDay(12).fishing);
 assert.ok(islandDay(2).windows<islandDay(20).windows&&islandDay(2).gulls===0);
 assert.deepEqual(islandDay(0),islandDay(24));
});
test('all fourteen observations are reachable and survive a backup without duplicate entries',()=>{
 const db=new Map<string,string>(),store={getItem:(k:string)=>db.get(k)??null,setItem:(k:string,v:string)=>db.set(k,v)};
 const journal=new FlightJournal(store),obs=new Observation();
 assert.equal(islandNotes.length,14);
 for(const n of islandNotes){
  const air=n.action==='level'||n.action==='pass',p={x:n.x,z:n.z,y:(n.min+n.max)/2};
  if(!air)assert.equal(mooringSites.find(s=>s.id===n.island)!.berth.x,p.x);
  const tick=()=>obs.update(.05,n.from+.1,p,air,0,air?135:0,n.action==='berth'?n.island:undefined,journal.data.islandNotes??[]);
  for(let i=1;i<n.seconds*20;i++)assert.equal(tick(),undefined);
  assert.equal(tick(),n);
  journal.logObservation(n);journal.logObservation(n);
  assert.equal(tick(),undefined);
 }
 assert.equal(journal.data.entries.length,14);
 assert.equal(readArchive(exportArchive(store)).data.islandNotes?.length,14);
});
test('a bank breaks a sustained observation and a note never replaces a mission course',()=>{
 const n=islandNotes.find(n=>n.action==='level')!,obs=new Observation(),c=new ChartCourse();
 const p={x:n.x,z:n.z,y:n.max};
 for(let i=0;i<24;i++)obs.update(.1,n.from,p,true,0,150,undefined,[]);
 obs.update(.1,n.from,p,true,.4,150,undefined,[]);
 assert.equal(obs.elapsed,0);
 c.locked=true;c.addPin(n);assert.equal(c.pins.length,0);
 c.locked=false;c.addPin(n);assert.equal(c.pins[0].x,n.x);
});

test('free-flight tips respect the time and visited notes, with no repeating approach popups',()=>{
 const n=islandNotes[0],obs=new Observation(),p={...n,y:310};
 assert.equal(obs.nearby(1,12,p,[]),undefined);
 assert.equal(obs.nearby(1,8,p,[n.key]),undefined);
 assert.equal(obs.nearby(1,8,p,[]),n);
 assert.equal(obs.nearby(50,8,p,[]),undefined);
});
