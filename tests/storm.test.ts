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

import * as T from 'three';
import {NightStorm} from '../src/rendering/NightStorm.ts';
import {TouringAircraft} from '../src/world/TouringAircraft.ts';
import {WeatherController} from '../src/rendering/WeatherConfig.ts';

test('a remote daytime discharge has a propagation delay and does not follow the camera',()=>{
 const scene=new T.Scene(),storm=new NightStorm(scene),cam=new T.PerspectiveCamera();
 const front={x:1715,z:0,radius:1900,strength:.96,electric:true};
 cam.position.y=830;
 for(let i=0;i<100&&!storm.state.strike;i++)storm.update(.1,0,0,cam,front);
 assert.ok(storm.state.strike);
 const bolt=scene.children.find(o=>o instanceof T.LineSegments) as T.LineSegments;
 assert.equal(bolt.geometry.attributes.position.getX(0),1715);
 cam.position.x=1715;
 for(let i=0;i<49;i++){storm.update(.1,0,0,cam);assert.ok(!storm.thunder);}
 storm.update(.11,0,0,cam);assert.ok(storm.thunder);
 storm.update(.1,0,0,cam);assert.ok(!storm.thunder);storm.dispose();
});
test('departure waits out heavy rain at base and can resume without relocating',()=>{
 const traffic=new TouringAircraft();
 traffic.update(.1,5.99);
 const plane=traffic.root.children[0],initial=plane.position.clone();
 traffic.front={x:initial.x,z:initial.z,radius:2000,strength:.8};
 for(let i=0;i<200;i++)traffic.update(.1,6.1);
 assert.ok(initial.distanceTo(plane.position)<2);
 traffic.front=undefined;
 for(let i=0;i<200;i++)traffic.update(.1,6.4);
 assert.ok(initial.distanceTo(plane.position)>5);
});
test('automatic clearing retains wetness and fades back to the dry daylight level',()=>{
 const w=new WeatherController('rain',42);
 for(let i=0;i<3600&&!w.clearing;i++)w.update(.1,true,12);
 assert.ok(w.clearing>0);
 for(let i=0;i<80;i++)w.update(.1,true,12);
 assert.equal(w.current.rain,0);assert.ok(w.current.wetness>.4);
 const peak=w.clearing;
 for(let i=0;i<450;i++)w.update(.1,true,12);
 assert.ok(w.clearing<peak*.5);
});

test('secondary rain delays the base departure but not the designated escort',()=>{
 const fleet=new TouringAircraft();
 fleet.update(.1,5.99);
 const start=fleet.root.children.map(p=>p.position.clone());
 fleet.bands=[{x:start[0].x,z:start[0].z,radius:1800,strength:.8}];
 fleet.escortActive=true;
 for(let i=0;i<200;i++)fleet.update(.1,6.4);
 assert.ok(fleet.root.children[0].position.distanceTo(start[0])>5);
 assert.ok(fleet.root.children[1].position.distanceTo(start[1])<2);
});
