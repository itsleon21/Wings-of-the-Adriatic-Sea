import test from 'node:test';
import assert from 'node:assert/strict';
import {ArchipelagoLight,adaptExposure} from '../src/rendering/ArchipelagoLight.ts';
import {daylightAt} from '../src/rendering/TimeOfDay.ts';
import {weatherPresets as skies} from '../src/rendering/WeatherConfig.ts';

test('sun and moon never illuminate from below the sea, including across midnight',()=>{
 const rig=new ArchipelagoLight();
 for(const weather of Object.values(skies)){
  let last=rig.update(daylightAt(0),weather,.78).key;
  for(let i=0;i<=1440;i++){
   const c=daylightAt(i/60),f=rig.update(c,weather,.78);
   assert.ok(Math.abs(f.direction.length()-1)<1e-6&&f.direction.y>=-1e-7);
   assert.ok(f.sun*f.moon===0);
   if(c.solarElevation<0)assert.equal(f.sun,0);
   if(c.moonDirection[1]<0)assert.equal(f.moon,0);
   assert.ok(Math.abs(f.key-last)<.2);
   assert.ok(f.exposure>0&&f.skyGain>0&&f.environment>0);
   last=f.key;
  }
 }
});
test('cloud and spray attenuate specular light while sky fill survives',()=>{
 const at=(h:number,w:typeof skies.sunny,phase=1)=>new ArchipelagoLight().update(daylightAt(h),w,phase);
 const sun=at(12,skies.sunny),cloud=at(12,skies.cloudy),rain=at(12,skies.rain);
 assert.ok(sun.sun>cloud.sun&&cloud.sun>rain.sun&&rain.sun<.04);
 assert.ok(rain.skyGain>cloud.skyGain&&cloud.skyGain>sun.skyGain);
 assert.ok(at(23,skies.rain).moon<.02);
 assert.equal(at(23,skies.sunny,0).key,0);
 assert.ok(at(23,skies.sunny,0).skyGain>.3);
 const twilight=at(18.06,skies.sunny);
 assert.equal(twilight.sun,0);
 assert.ok(twilight.horizon.r>twilight.horizon.b);
});
test('adaptation is monotonic and independent of frame subdivision',()=>{
 for(const [from,to] of [[.9,1.24],[1.24,.9]]){
  const step=adaptExposure(from,to,1);
  let value=from;
  for(let i=0;i<60;i++)value=adaptExposure(value,to,1/60);
  assert.ok(Math.abs(step-value)<1e-10);
  assert.ok(step>Math.min(from,to)&&step<Math.max(from,to));
  assert.equal(adaptExposure(from,to,0),from);
 }
});
