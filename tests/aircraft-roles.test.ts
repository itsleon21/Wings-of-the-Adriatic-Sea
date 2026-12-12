import test from 'node:test';import assert from 'node:assert/strict';
import {lighthouseSearchId} from '../src/journey/StoryMissions.ts';
import {FlightJournal} from '../src/journey/FlightJournal.ts';
test('fleet shares deliveries and docking reports; rescue belongs to Red Wing',()=>{
 for(const id of ['redwing','m5','mc72']){const j=new FlightJournal();j.aircraft=id;assert(j.accept('post','harbor'));j.cancel();assert.equal(j.accept(lighthouseSearchId,'lighthouse'),id==='redwing');assert.match(j.docking(1,8),/精准靠泊/);assert.match(j.data.entries.at(-1)!,/8 m/);}
});
