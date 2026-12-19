import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {WakeField,type WakePoint} from '../src/world/WakeField.ts';
import {Ocean} from '../src/world/Ocean.ts';
import {WaterInteraction} from '../src/world/WaterInteraction.ts';

const point=(x:number,z:number,age:number,segment=1):WakePoint=>({
 x,z,age,segment,sideX:1,sideZ:0,strength:.6,left:1,right:.25
});
function pixel(field:WakeField,x:number,z:number){
 const {data,width}=field.texture.image;
 const i=4*(Math.floor((x-field.area.x)/.6)+width*Math.floor((z-field.area.y)/.6));
 return [...data.slice(i,i+4)];
}
test('twin tracks encode separate float loads and keep the bend in world coordinates',()=>{
 const field=new WakeField();
 const points=[point(0,0,0),point(0,9,1),point(8,15,2)];
 field.update(points,true,1.4,false);
 assert.equal(field.area.w,1.4);
 assert.equal(pixel(field,-1.4,5)[3],255);
 assert.equal(pixel(field,1.4,5)[3],64);
 const bend=pixel(field,6,13.5);
 assert.ok(Math.abs(bend[0]-128)<5&&Math.abs(bend[1]-128)<5&&bend[2]>31);
 const upload=field.texture.version;
 for(const p of points)p.age+=.7;
 field.update(points,true,1.4,false);
 assert.equal(field.texture.version,upload);
 assert.equal(field.area.z,.7);
 assert.deepEqual(pixel(field,6,13.5),bend);
 field.dispose();
});
test('separate water runs never paint a connecting line, even after a short hop',()=>{
 const f=new WakeField();
 f.update([point(0,0,0,2),point(0,10,1)],false,0,false);
 assert.equal(pixel(f,0,5)[3],0);
 f.update([point(0,0,0),point(0,10,1)],false,0,false);
 assert.ok(pixel(f,0,5)[3]>0);
 f.reset();
 assert.equal(f.area.w,0);
 f.dispose();
});
test('wet run persists at sea after liftoff, then expires without following the aircraft',()=>{
 const sea=new Ocean(),fx=new WaterInteraction(sea),p=new T.Vector3(900,1,450);
 for(let i=0;i<60;i++){p.z-=.5;fx.update(1/30,p,0,15,true,0,'m5');}
 const origin=sea.wash.area.clone();
 assert.notEqual(origin.w,0);
 for(let i=0;i<80;i++){p.x+=1;p.y+=.1;fx.update(1/30,p,0,30,false,0,'m5');}
 assert.equal(sea.wash.area.x,origin.x);
 assert.equal(sea.wash.area.y,origin.y);
 assert.ok(sea.wash.area.z>2);
 for(let i=0;i<310;i++)fx.update(1/30,p,0,0,false,0,'m5');
 assert.equal(sea.wash.area.w,0);
 sea.dispose();
});

test('the fan has the complete vertex layout before moving and needs no new geometry at planing speed',()=>{
 const sea=new Ocean(),fx=new WaterInteraction(sea);
 fx.warmup(true);
 const fan=fx.root.getObjectByName('Aerated water thrown from the chines') as T.Mesh;
 assert.ok(fan.visible);
 const normals=fan.geometry.getAttribute('normal');
 assert.equal(normals.count,fan.geometry.getAttribute('position').count);
 fx.warmup(false);
 assert.equal(fan.visible,false);
 for(let i=0;i<8;i++)fx.update(1/30,new T.Vector3(3150,.3,310-i*.6),0,18,true,0,'redwing');
 assert.ok(fan.visible);
 assert.equal(fan.geometry.getAttribute('normal'),normals);
 sea.dispose();
});
