import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {terraceShade} from '../src/rendering/TerraceShade.ts';
import {createSettlementLightMap} from '../src/rendering/SettlementLightMap.ts';
import {createSettlementOcclusion} from '../src/rendering/SettlementOcclusion.ts';
import {hotelPoint,islands,terrainRadii} from '../src/world/WorldConfig.ts';

test('rotated terrace canopy and villa share coordinates without erasing each other',()=>{
 const {area,texture,plant,building}=terraceShade();
 const {width,height,data}=texture.image;
 const p=hotelPoint(25,-64);
 const u=Math.floor((.5+(area.y-p.z)/area.z)*width);
 const v=Math.floor((.5+(p.x-area.x)/area.w)*height);
 plant(25,-64,9,true);
 building(new T.Box3(new T.Vector3(20,34,-70),new T.Vector3(30,50,-58)));
 const k=4*(v*width+u);
 assert.ok(data[k]===0&&data[k+1]>235&&data[k+2]===255&&data[k+3]===255);
 assert.ok(data[k+40+2]>0&&data[k+40+3]===0);
 assert.equal(data[k+80+2],0);
 texture.dispose();
});

test('day contact and night lighting cover the same rotated settlement bounds',()=>{
 const a=createSettlementOcclusion([]),b=createSettlementLightMap([]);
 islands.filter(d=>d.id==='town'||d.id==='harbor').forEach((d,i)=>{
  const {rx,rz}=terrainRadii(d);
  assert.deepEqual(a.areas[i],b.areas[i]);
  assert.deepEqual(a.areas[i].toArray(),[d.x,d.z,rx*2.25,rz*2.25]);
 });
 a.texture.dispose();b.texture.dispose();
});
