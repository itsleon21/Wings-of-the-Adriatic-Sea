import test from 'node:test';
import assert from 'node:assert/strict';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
import {storyJobs,storyStepTarget,lighthouseSearchId,lighthouseReturnId,rescueWaterDeparture} from '../src/journey/StoryMissions.ts';
import type {StoryJob} from '../src/journey/StoryMissions.ts';
const storage=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);}};};
function finishStage(j:FlightJournal){
 const step=j.storyStage!;
 if(step.kind==='rescue'){for(let i=0;i<50;i++)j.rescueUpdate(.1,true,0,20);return;}
 if(step.kind==='escort'){for(let i=0;i<step.escortSeconds!*10;i++)j.escortUpdate(.1,true,110,0);return;}
 const target=storyStepTarget(step);
 for(let i=0;i<Math.ceil((step.photoSeconds??.1)*10);i++)j.update(.1,{...target.position,y:step.kind==='takeoff'?60:target.position.y},step.kind!=='dock',step.kind==='dock'?step.island:undefined,step.minKmh??(step.maxKmh?120:200));
}
function finishChapter(j:FlightJournal,chapter:StoryJob){
 let guard=0;while(j.active&&guard++<8)finishStage(j);
 assert(!j.active);assert(j.data.completed.includes(chapter.id));assert.equal(j.lastSettlement?.title,chapter.title);
}
test('each free-flight aircraft has two complete story arcs and four stand-alone assignments',()=>{
 for(const aircraft of ['redwing','m5','mc72']){
  const j=new FlightJournal(storage());j.aircraft=aircraft;
  const chapters=storyJobs.filter(job=>job.aircraft===aircraft);
  assert.equal(new Set(chapters.map(chapter=>chapter.arc)).size,2);
  assert.equal(j.jobs.filter(job=>job.aircraft===aircraft&&!chapters.some(c=>c.id===job.id)).length,4);
  for(const chapter of chapters){
   assert.ok(chapter.steps.length>=3&&chapter.steps.length<=6);
   assert.equal(chapter.steps[0].kind,'takeoff');
   assert.equal(chapter.steps.at(-1)!.kind,chapter.id===lighthouseSearchId?'rescue':'dock');
   if(chapter.previous){
    const previous=chapters.find(c=>c.id===chapter.previous)!;
    assert.equal(chapter.arc,previous.arc);assert.equal(chapter.from,previous.to);
    assert.equal(j.accept(chapter.id,chapter.from),false);
   }
  }
  for(const chapter of chapters){
   assert(j.accept(chapter.id,chapter.id===lighthouseReturnId?rescueWaterDeparture:chapter.from));
   finishChapter(j,chapter);
   const credits=j.workshop.credits;assert.equal(j.accept(chapter.id,chapter.from),false);assert.equal(j.workshop.credits,credits);
  }
  assert.equal(j.nextStory,undefined);
 }
});
test('cancel, reload and reset keep checkpoints; wrong altitude and speed cannot skip stages',()=>{const store=storage(),j=new FlightJournal(store);j.aircraft='m5';assert(j.accept('story-m5-1','harbor'));finishStage(j);const s=j.storyStage!,t=storyStepTarget(s).position;j.update(.1,{...t,y:600},true,undefined,120);assert.equal(j.storyIndex,1);j.update(.1,t,true,undefined,200);assert.equal(j.storyIndex,1);j.resetFlight();const loaded=new FlightJournal(store);loaded.aircraft='m5';assert(loaded.accept('story-m5-1','pine'));assert.equal(loaded.storyIndex,1);finishStage(loaded);assert.equal(loaded.storyIndex,2);assert.equal(loaded.workshop.credits,0);});

test('Red Wing rescues in chapter one and continues from the water to the base',()=>{
 const j=new FlightJournal(storage());
 assert(!j.accept('rescue','harbor'));
 assert(!j.accept(lighthouseReturnId,rescueWaterDeparture));
 assert(j.accept(lighthouseSearchId,'lighthouse'));
 for(let i=0;i<3;i++)finishStage(j);
 assert.equal(j.storyStage!.kind,'rescue');
 for(let i=0;i<49;i++)assert(!j.rescueUpdate(.1,true,0,20));
 assert(!j.rescueUpdate(.1,true,1,20));assert.equal(j.rescueRemaining,5);
 finishStage(j);assert(j.data.completed.includes(lighthouseSearchId));
 assert(j.accept(lighthouseReturnId,rescueWaterDeparture));
 finishStage(j);finishStage(j);
 const p=storyStepTarget(j.storyStage!).position;
 j.update(.1,p,false,'lighthouse');assert(j.active);
 j.update(.1,p,false,'harbor');assert(j.data.completed.includes(lighthouseReturnId));
});
test('Red Wing must hold formation with the NPC continuously',()=>{
 const j=new FlightJournal(storage());assert(j.accept('redwing-ambassador-1','harbor'));finishStage(j);
 assert.equal(j.storyStage?.kind,'escort');
 for(let i=0;i<119;i++)assert(!j.escortUpdate(.1,true,100,100));
 for(const [distance,height] of [[99,0],[301,0],[200,101],[200,-101]]){
  assert(!j.escortUpdate(.1,true,distance,height));
  assert.equal(j.activitySeconds,0);
 }
 assert(!j.escortUpdate(.1,false,200,0));
 assert.equal(j.activitySeconds,0);
 for(let i=0;i<119;i++)assert(!j.escortUpdate(.1,true,300,-100));
 assert(j.escortUpdate(.1,true,300,-100));
 assert.equal(j.storyStage?.kind,'flyover');
});
