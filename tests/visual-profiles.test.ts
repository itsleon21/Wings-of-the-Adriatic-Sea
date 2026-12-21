import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {qualityPresets,resolveQuality} from '../src/rendering/QualityConfig.ts';
import {tintGlass} from '../src/world/WindowLight.ts';

test('five visual presets round-trip and unknown settings stay at native scale',()=>{
 const ids=Object.keys(qualityPresets);
 assert.deepEqual(ids.map(resolveQuality),ids);
 assert.deepEqual(ids.map(id=>qualityPresets[resolveQuality(id)].resolution),[1.25,1,1,.8,.65]);
 for(const unknown of [null,'','Auto','constructor']) assert.equal(resolveQuality(unknown),'high');
});
test('guest-room coordinates survive translation and both facade orientations',()=>{
 for(const alongX of [true,false]){
  const pane=new T.BoxGeometry(alongX?2:.1,4,alongX?.1:2).translate(30,5,-6);
  tintGlass(pane,134,true);
  const uv=pane.getAttribute('roomPane'),p=pane.getAttribute('position');
  for(let i=0;i<p.count;i++){
   assert.equal(uv.getX(i),alongX?(p.getX(i)-29)/2:(p.getZ(i)+7)/2);
   assert.equal(uv.getY(i),(p.getY(i)-3)/4);
   assert.equal(uv.getZ(i),uv.getZ(0));
  }
  pane.dispose();
 }
});
