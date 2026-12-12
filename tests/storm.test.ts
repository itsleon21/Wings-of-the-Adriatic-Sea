import {test} from 'node:test';import assert from 'node:assert/strict';import {StormState} from '../src/rendering/NightStorm.ts';
test('night rain produces intermittent lightning, stops while paused and clears outside rain',()=>{
 const s=new StormState();
 let strikes=0;
 for(let i=0;i<60*65;i++){
  s.update(1/60,1,1);
  if(s.strike)strikes++;
  assert.ok(s.flash>=0&&s.flash<1.01);
 }
 assert.ok(strikes>=2&&strikes<=5);
 const before=s.flash;
 s.update(0,1,1);
 assert.equal(s.flash,before);
 s.update(.1,0,1);
 assert.equal(s.flash,0);
 s.update(.1,1,0);
 assert.equal(s.flash,0);
});
