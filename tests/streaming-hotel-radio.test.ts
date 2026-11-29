import test from 'node:test';import assert from 'node:assert/strict';import {StreamingHotelRadio} from '../src/audio/StreamingHotelRadio.ts';
test('long recording streams one media source, pauses/resumes, resets on exit, and disposes',async()=>{let plays=0,sources=0,level=0,disconnected=0;const media={paused:true,duration:2553,currentTime:0,preload:'',loop:false,play(){plays++;this.paused=false;return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){},load(){}};const ctx={currentTime:0,state:'running',createMediaElementSource(){sources++;return {connect(){},disconnect(){disconnected++;}};},createGain(){return {gain:{value:0,setTargetAtTime(v:number){level=v;}},connect(){},disconnect(){disconnected++;}};}};const r=new StreamingHotelRadio(ctx as unknown as AudioContext,{} as AudioNode,'test',media as unknown as HTMLAudioElement);r.update(true,.14,false);await Promise.resolve();r.update(true,.14,false);assert.equal(plays,1);assert.equal(sources,1);assert.equal(level,.14);media.currentTime=17;r.update(true,.14,true);assert(media.paused);assert.equal(media.currentTime,17);assert.equal(level,0);r.update(true,.14,false);await Promise.resolve();assert.equal(media.currentTime,17);r.update(false,0,false);assert.equal(media.currentTime,0);r.dispose();assert.equal(disconnected,2);});

test('background fades out before pausing and keeps the same playback position',async()=>{
 const media={paused:true,duration:1800,currentTime:0,preload:'',loop:false,
  play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;}};
 let level=0;
 const context={currentTime:0,state:'running',
  createMediaElementSource(){return {connect(){}};},
  createGain(){return {gain:{value:0,setTargetAtTime(value:number){level=value;}},connect(){}};}};
 const player=new StreamingHotelRadio(context as unknown as AudioContext,{} as AudioNode,'test',media as unknown as HTMLAudioElement,1.4);
 player.update(true,.12,false);
 await new Promise<void>(resolve=>setImmediate(resolve));
 assert.equal(level,.12);
 assert.equal(media.paused,false);
 context.currentTime=2;
 player.update(true,.12,true);
 assert.equal(level,0);
 assert.equal(media.paused,false);
 context.currentTime=3.41;
 media.currentTime=3.41;
 player.update(true,.12,true);
 assert.equal(media.paused,true);
 player.update(true,.12,false);
 assert.equal(media.currentTime,3.41);
 assert.equal(level,.12);
 assert.equal(media.paused,false);
});
