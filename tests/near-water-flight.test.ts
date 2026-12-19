import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {LocalWaves} from '../src/world/LocalWaves.ts';
import {FlightController,neutralInput} from '../src/aircraft/FlightController.ts';

test('a passing vessel sends a bounded crest and trough beyond its beam, then the sea settles',()=>{
 const waves=new LocalWaves(),boat=new Group(),eye=new Vector3();
 boat.userData.hullContact={beam:5};
 let high=0,low=0;
 const sample=()=>{
  const water={height:0,dx:0,dz:0,velocity:0};
  waves.apply(water,6,0);
  return water.height;
 };
 for(let i=0;i<240;i++){
  boat.position.z=i/6-15;
  eye.x=Math.round(i/20);
  waves.update(1/30,eye,[[boat]],0,0,false,0,0,0,0);
  high=Math.max(high,sample());low=Math.min(low,sample());
 }
 assert.ok(high>.01&&high<.18&&low<-.005);
 for(let i=0;i<240;i++)waves.update(1/30,eye,[],0,0,false,0,0,0,0);
 assert.equal(sample(),0);
 waves.texture.dispose();
});

test('a low level pass retains more speed than the same glide at altitude',()=>{
 const pass=(height:number)=>{
  const flight=new FlightController(true);
  flight.position.y=height;
  flight.throttle=0;
  for(let i=0;i<120;i++)flight.update(1/60,neutralInput());
  return flight.airspeed;
 };
 assert.ok(pass(2)>pass(100));
});

test('sustained full throttle builds heat and a cruise setting cools it',()=>{
 const f=new FlightController(true);
 f.throttle=1;
 for(let i=0;i<140*60;i++)f.update(1/60,neutralInput());
 assert.ok(f.engineHeat>1);
 f.throttle=.85;
 for(let i=0;i<16*60;i++)f.update(1/60,neutralInput());
 assert.ok(f.engineHeat<.85);
});

test('pressure path stays continuous, asymmetric and independent of display rate',()=>{
 const run=(fps:number)=>{
  const waves=new LocalWaves(),p=new Vector3();
  for(let i=1;i<=fps;i++){
   p.z=-60*i/fps;
   waves.update(1/fps,p,[],0,60,true,2,1,0,0,0,.75);
  }
  const air=(x:number,z:number)=>waves.texture.image.data[4*(x-waves.origin.x+144*(z-waves.origin.y))+3];
  const track=[];
  for(let z=-58;z<-5;z++){
   assert.ok(air(-2,z)>15);
   assert.ok(air(2,z)<air(-2,z));
   track.push(air(-2,z));
  }
  p.z=-70;
  waves.update(.1,p,[],0,60,false,2,0,0,0);
  assert.equal(air(-2,-67),0);
  assert.ok(air(-2,-40)>10);
  waves.texture.dispose();
  return track;
 };
 assert.deepEqual(run(30),run(60));
});

test('the scrolling wave texture never creates whitewater along its four borders',()=>{
 const waves=new LocalWaves(),p=new Vector3(3103,0,314);
 const {width,data}=waves.texture.image;
 for(let i=0;i<95;i++){
  p.x-=1.5;p.z+=.54;
  waves.update(1/30,p,[],0,45,i<60,0,1,1,0);
  for(let j=0;j<width;j++)for(const k of [j,width*(width-1)+j,width*j,width*j+width-1])
   assert.equal(data[4*k+3],0);
 }
 assert.ok(data.some((v,i)=>i%4===3&&v>0));
 waves.texture.dispose();
});
