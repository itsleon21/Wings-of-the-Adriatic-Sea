import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
import {storyStepTarget} from '../src/journey/StoryMissions.ts';
const storage=()=>{const m=new Map<string,string>();return{getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};};
test('optional chapter detours can be completed, persist on resume and never advance the main stage',()=>{
 const saved=storage(),j=new FlightJournal(saved);j.data.completed.push('story-m5-1');j.aircraft='m5';assert(j.accept('story-m5-2','hotel'));
 j.update(.1,{x:0,y:60,z:0},true,undefined,130);
 j.update(.1,{x:0,y:150,z:0},true,undefined,130);
 assert.equal(j.storyRequest,'offered');const step=j.storyStage!.title;
 j.chooseStoryRequest(true);const target=j.storyRequestTarget!.position;
 for(let i=0;i<30;i++)j.update(.1,target,true,undefined,130,0);
 assert.equal(j.storyRequest,'completed');assert.equal(j.storyStage!.title,step);
 assert.equal(j.workshop.credits,0);
 j.resetFlight();const resumed=new FlightJournal(saved);resumed.aircraft='m5';assert(resumed.accept('story-m5-2','hotel'));assert.equal(resumed.storyRequest,'completed');
 let guard=0;while(resumed.storyStage&&guard++<8){const s=resumed.storyStage,t=storyStepTarget(s);resumed.update(.1,t.position,s.kind!=='dock',s.kind==='dock'?s.island:undefined,130);}
 assert(!resumed.active);assert(resumed.lastSettlement);assert(resumed.workshop.credits>=290);
});
test('declining a chapter detour persists and leaves the main navigation active',()=>{
 const saved=storage(),j=new FlightJournal(saved);j.aircraft='m5';j.accept('story-m5-1','harbor');
 j.update(.1,{x:0,y:60,z:0},true);j.update(.1,{x:0,y:150,z:0},true);
 j.chooseStoryRequest(false);assert.equal(j.storyRequest,'declined');
 assert.equal(j.scenicStop!.name,j.storyStage!.title);
 j.resetFlight();const resumed=new FlightJournal(saved);resumed.aircraft='m5';resumed.accept('story-m5-1','harbor');assert.equal(resumed.storyRequest,'declined');
});
test('alternate photo and speed routes survive resuming and replace one main waypoint',()=>{
 for(const [id,plane,speed] of [['story-m5-1','m5',120],['story-mc-1','mc72',300]] as const){
  const saved=storage(),j=new FlightJournal(saved);j.aircraft=plane;assert(j.accept(id,'harbor'));
  j.update(.1,{x:0,y:80,z:0},true);j.update(.1,{x:0,y:80,z:0},true);
  assert(j.routeChoice);j.chooseStoryRequest(true);j.resetFlight();
  const resumed=new FlightJournal(saved);resumed.aircraft=plane;assert(resumed.accept(id,'harbor'));
  assert.equal(resumed.storyRequest,'accepted');
  const aim=resumed.storyRequestTarget!.position;
  for(let i=0;i<31;i++)resumed.update(.1,aim,true,undefined,speed,0);
  assert.equal(resumed.storyIndex,2);assert.equal(resumed.storyRequest,'completed');
 }
});
