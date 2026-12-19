import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {groveShade,valleyShade} from '../src/rendering/GroveShade.ts';
import {createSettlementLightMap} from '../src/rendering/SettlementLightMap.ts';
import {islands} from '../src/world/WorldConfig.ts';
import {shoreMix} from '../src/audio/CoastalSound.ts';

test('grove layers overlap independently, outside stamps do not wrap',()=>{
 const d=islands[0],g=groveShade(d),data=g.texture.image.data;
 g.stamp(d.x+5000,d.z,7,true);
 assert.ok(!data.some(Boolean));
 g.stamp(d.x,d.z,10,true);
 const k=(256*512+256)*2;
 assert.ok(data[k+1]>220 && !data[k]);
 g.stamp(d.x,d.z,10,false);
 assert.equal(data[k],data[k+1]);
 g.texture.dispose();
});
test('a uniform slope stays open and a hollow shades',()=>{
 const geo=new T.PlaneGeometry(8,8,8,8);geo.rotateX(-Math.PI/2);
 const p=geo.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,p.getX(i)*.5);
 assert.equal(valleyShade(p,8).getX(40),1);
 p.setY(40,-2);
 assert.ok(valleyShade(p,8).getX(40)<.8);
 geo.dispose();
});
test('windows and streetlights keep independent heights',()=>{
 const d=islands[0],b=createSettlementLightMap([{...d,y:4.8}],[{...d,y:100}]);
 const k=(128*512+128)*4,data=b.texture.image.data;
 assert.ok(data[k]>220 && data[k+2]>180);
 assert.equal(data[k+1],0);assert.equal(data[k+3],85);
 b.texture.dispose();
});
test('shore wash persists after dark while calls recede',()=>{
 const day=shoreMix(3,0,0,1),night=shoreMix(3,1,0,1);
 assert.equal(day.surf,night.surf);assert.ok(night.birds<.1);
 assert.ok(shoreMix(3,0,1,9).surf>day.surf);
});
