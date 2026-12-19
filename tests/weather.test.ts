import {dayCycleSeconds} from "../src/rendering/TimeOfDay.ts";
import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {WeatherController,weatherIds,weatherPresets,resolveWeather} from '../src/rendering/WeatherConfig.ts';
import {createRainStreaks} from '../src/rendering/WeatherEffects.ts';
import {createArchipelago,islands,SeaSeed,WorldBounds} from '../src/world/WorldConfig.ts';
import {addMediterraneanPlants,plantSpecies} from '../src/world/MediterraneanPlants.ts';
import {World} from '../src/world/World.ts';

test('four weather presets transition smoothly and exactly at 30, 60 and 120 FPS',()=>{
 assert.equal(weatherIds.length,4);assert.equal(resolveWeather('invalid'),'sunny');assert.equal(resolveWeather('overcast'),'cloudy');assert.equal(weatherIds.includes('overcast' as never),false);
 for(const fps of[30,60,120])for(const id of weatherIds){const w=new WeatherController();w.setAutomatic(false);w.select(id);
  for(let i=0;i<fps*8;i++){w.update(1/fps);for(const [key,value] of Object.entries(w.current)){if(key!=='tint')assert.ok(Number.isFinite(value));}assert.ok(w.current.fogNear<w.current.fogFar);assert.ok(w.current.rain>=0&&w.current.rain<=1);}
  for(const key of['rain','fogFar','coverage','sun'] as const)assert.ok(Math.abs(w.current[key]-weatherPresets[id][key])<1e-7);assert.equal(w.settled,true);
 }
});
test('automatic weather changes after its interval and its clock stops while paused',()=>{
 const w=new WeatherController('sunny',42);for(let i=0;i<240*10;i++)w.update(.1,false);assert.equal(w.target,'sunny');
 for(let i=0;i<131*10;i++)w.update(.1);assert.equal(w.target,'cloudy');
 w.setAutomatic(false);w.select('fog',true);for(let i=0;i<500*10;i++)w.update(.1);assert.equal(w.target,'fog');assert.equal(w.current.fogFar,2400);
 w.select('rain');w.update(.1);const before=w.current.rain;w.select('sunny');w.update(.01);assert.ok(Math.abs(w.current.rain-before)<.001);
});
test('rain material includes native fog uniforms and lines retain paired endpoints across wrapping',()=>{
 const rain=createRainStreaks(),m=rain.material as T.ShaderMaterial,p=rain.geometry.attributes.position,tip=rain.geometry.attributes.tip;
 assert.equal(m.fog,true);for(const key of['fogColor','fogNear','fogFar','rainOpacity','rainTime','windStrength'])assert.ok(m.uniforms[key]);assert.equal(m.depthWrite,false);
 const mod=(a:number,b:number)=>((a%b)+b)%b;
 for(let i=0;i<p.count;i+=2)for(const t of[0,.01,1.99,47.3]){const a=mod(p.getY(i)-tip.getX(i)*1.7-t*32,65)-20+tip.getX(i)*1.7,b=mod(p.getY(i+1)-tip.getX(i+1)*1.7-t*32,65)-20+tip.getX(i+1)*1.7;assert.ok(Math.abs(b-a-1.7)<.00001);}
 rain.geometry.dispose();m.dispose();
});
test('seeded island scatter is reproducible, changes with seed, and preserves safe spacing',()=>{
 assert.deepEqual(createArchipelago(SeaSeed),islands);assert.notDeepEqual(createArchipelago(8418),islands);
 for(const seed of[12,81,8417,8418]){const layout=createArchipelago(seed);assert.deepEqual(layout[0],islands[0]);
  for(const d of layout)assert.ok(Math.abs(d.x)+d.rx*1.12<WorldBounds.maxX&&Math.abs(d.z)+d.rz*1.12<WorldBounds.maxZ);
  for(let i=0;i<layout.length;i++)for(let j=i+1;j<layout.length;j++)assert.ok(Math.hypot(layout[i].x-layout[j].x,layout[i].z-layout[j].z)-Math.max(layout[i].rx,layout[i].rz)*1.12-Math.max(layout[j].rx,layout[j].rz)*1.12>=1450);
 }
 assert.ok(new Set(islands.map(d=>d.x)).size===6&&new Set(islands.map(d=>d.z)).size===6);
});
test('Mediterranean biomes contain thirteen added species and avoid planted trees on coral cay',()=>{
 const root=new T.Group(),counts=addMediterraneanPlants(root,()=>false);
 for(const species of plantSpecies){assert.ok(root.getObjectByName(`Mediterranean vegetation / ${species}`));assert.ok(Object.values(counts).reduce((sum,c)=>sum+(c[species]??0),0)>0);}
 for(const species of['cypress','olive','holm-oak'] as const)assert.equal(counts.coral[species],0);
 assert.ok((counts.coral.tamarisk??0)>0);root.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose();}});
});
test('all heightfield islands use smooth finite normals and continuous surface materials',()=>{
 const world=new World();let found=0;
 world.root.traverse(o=>{if(!(o instanceof T.Mesh)||!o.name.endsWith('/ continuous limestone terrain'))return;found++;const m=o.material as T.MeshStandardMaterial;assert.equal(m.flatShading,false);assert.equal(m.vertexColors,false);const n=o.geometry.attributes.normal;for(const v of n.array)assert.ok(Number.isFinite(v));});assert.equal(found,7);
});

test('rain has wind drift at rest and follows air velocity relative to the moving aircraft',async()=>{
 const {relativeRainVelocity}=await import('../src/rendering/WeatherEffects.ts');
 const still=relativeRainVelocity(.85),flying=relativeRainVelocity(.85,new T.Vector3(90,4,-35));
 assert.ok(still.x>0&&still.z>0&&still.y<0);assert.ok(flying.x<0&&flying.z>still.z&&flying.y<still.y);
 assert.ok(flying.clone().add(new T.Vector3(90,4,-35)).distanceTo(still)<1e-8);
 const fast=relativeRainVelocity(1,new T.Vector3(1000,-1000,-1000));assert.ok(fast.toArray().every(Number.isFinite));assert.ok(Math.abs(fast.x)<=155&&Math.abs(fast.z)<=155&&fast.y<0);
});

test('rain starts around the clock with an overnight bias, with the full fade inside four game hours',()=>{
 let night=0,other=0;const periods=new Set<number>();
 for(let seed=1;seed<=24;seed++){
  const w=new WeatherController('sunny',seed);
  let start=-1;
  for(let tick=0;tick<dayCycleSeconds*20;tick++){
   const hour=tick/(dayCycleSeconds*10/24)%24,previous=w.target;
   w.update(.1,true,hour);
   if(previous!=='rain'&&w.target==='rain'){
    periods.add(Math.floor(hour/4));if(hour<4)night++;else other++;
    start=tick;
   }
   if(start<0)continue;
   if(w.target!=='rain'&&w.current.rain===0){assert.ok(tick-start<=dayCycleSeconds*10/6);start=-1;}
   else assert.ok(tick-start<dayCycleSeconds*10/6);
  }
 }
 assert.ok(periods.size===6&&night>other/5&&night<other,`midnight starts ${night}, other starts ${other}`);
});

test('a shower travels independently of the pilot, leaves clear air above and respects manual selection',()=>{
 const a=new WeatherController('cloudy',8),b=new WeatherController('cloudy',8);
 const p={x:500,y:10,z:250};
 for(let i=0;i<100000&&!a.cell;i++){
  a.update(.1,true,14,false,p);b.update(.1,true,14,false,p);
 }
 assert.ok(a.cell);
 const start={...a.cell};
 for(let i=0;i<340;i++){
  const pilot={...p,x:a.cell.x,z:a.cell.z};
  a.update(.1,true,14,false,pilot);b.update(.1,true,14,false,{...pilot,y:1100});
 }
 assert.deepEqual(a.cell,b.cell);
 assert.ok(Math.hypot(start.x-a.cell.x,start.z-a.cell.z)>350);
 assert.ok(a.current.rain>.5);assert.equal(b.current.rain,0);
 const paused={...a.cell};a.update(0,false);assert.deepEqual(a.cell,paused);
 a.setAutomatic(false);a.select('rain',true);assert.equal(a.cell,undefined);assert.equal(a.current.rain,1);
});

test('secondary showers move independently, affect local weather and clear with manual selection',()=>{
 const w=new WeatherController('sunny',22);
 const position={x:3103,y:0,z:314};
 for(let i=0;i<100000&&!w.bands.length;i++)w.update(.1,true,12,false,position);
 assert.ok(w.cell&&w.bands.length>=1&&w.bands.length<=2);
 const b=w.bands[0],dx=b.x-w.cell.x,dz=b.z-w.cell.z;
 for(let i=0;i<3500&&b.strength<.35;i++)w.update(.1,true,12,false,position);
 assert.ok(b.strength>=.35);
 assert.ok(Math.hypot(b.x-w.cell.x-dx,b.z-w.cell.z-dz)>1);
 const observer={x:b.x,y:50,z:b.z};
 w.update(.1,true,12,false,observer);
 assert.ok(w.current.rain>=b.strength&&w.localWeather==='rain');
 const wind=w.backgroundWind;
 w.update(.1,true,12,false,{...observer,y:1200});
 assert.equal(w.current.rain,0);
 assert.equal(w.backgroundWind,wind);
 w.setAutomatic(false);w.select('sunny',true);
 assert.equal(w.bands.length,0);assert.equal(w.cell,undefined);
});
