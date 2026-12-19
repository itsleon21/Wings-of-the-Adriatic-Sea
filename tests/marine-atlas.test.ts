import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {bakeShore,charts} from '../src/world/CoastalAtlas.ts';
import {allLandforms} from '../src/world/WorldConfig.ts';
import {pineDawnHorizon} from '../src/world/PineDawn.ts';
import {bakeCoastLight} from '../src/rendering/CoastLight.ts';
import {cirrusVeil} from '../src/rendering/CirrusVeil.ts';
import {bankTexture} from '../src/rendering/MarineBank.ts';
import {cloudShapes} from '../src/rendering/CloudShapes.ts';

const read=(name:string)=>readFileSync(new URL('../public/textures/'+name,import.meta.url));
test('precomputed coastal depths, sunlight and dawn horizon match terrain samplers',()=>{
 const raw=gunzipSync(read('coast-v1.bin'));
 assert.throws(()=>charts(raw.subarray(1)));
 const maps=charts(raw);
 const pine=allLandforms.find(island=>island.id==='pine')!;
 const check=(bytes:Uint8Array,live:Uint8Array)=>assert.equal(Buffer.compare(bytes,live),0,'Regenerate with art/tools/coast.mjs');
 check(maps.shore,bakeShore());
 check(maps.coast,bakeCoastLight().image.data);
 check(maps.dawn,pineDawnHorizon(pine).texture.image.data);
});
test('cloud transfer is directional, translucent and continuous through north',()=>{
 const bytes=read('marine-bank-v1.rgba');
 assert.throws(()=>bankTexture(bytes.subarray(4)));
 const tex=bankTexture(bytes),{width,height}=tex.image;
 let seam=0,thin=0,lit=0;
 for(let y=0;y<height;y++){
  const row=y*width*4;
  seam+=Math.abs(bytes[row+3]-bytes[row+width*4-1]);
  for(let i=row;i<row+width*4;i+=4){
   if(bytes[i+3]>15&&bytes[i+3]<225)thin++;
   if(bytes[i+3]>96&&Math.abs(bytes[i]-bytes[i+2])>12)lit++;
  }
 }
 assert.ok(seam/height<10);
 assert.ok(thin>1000 && lit>1000);
 tex.dispose();
 const atlas=read('marine-clouds-v1.r8'),stride=64**3;
 assert.equal(atlas.length,stride*cloudShapes.length*2);
 for(let i=0;i<atlas.length;i+=stride){
  const field=atlas.subarray(i,i+stride);
  assert.ok(field.includes(0)&&field.some(x=>x>100));
 }
});

test('upper cloud layer has independent wisps and overcast density, with continuous tile edges',()=>{
 const veil=cirrusVeil();
 const {width,height,data}=veil.image;
 assert.equal(data.length,width*height*2);
 let max=0,min=255,wrap=0,interior=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*2;
  const mass=data[i+1];
  min=Math.min(min,mass);max=Math.max(max,mass);
  const dx=Math.abs(mass-data[2*(y*width+(x+1)%width)+1]);
  const dy=Math.abs(mass-data[2*(((y+1)%height)*width+x)+1]);
  if(x<width-1)interior+=dx;
  if(y<height-1)interior+=dy;
  if(x===width-1)wrap+=dx;
  if(y===height-1)wrap+=dy;
 }
 assert.ok(min>0&&max<255&&max-min>96);
 assert.ok(wrap>0&&wrap/(width+height)<2*interior/(2*width*height-width-height));
 const repeat=cirrusVeil();
 assert.deepEqual(data,repeat.image.data);
 repeat.dispose();veil.dispose();
});

test('distant cloud groups have air gaps and staggered bases around the horizon',()=>{
 const data=read('marine-bank-v1.rgba'),bases:number[]=[];
 for(let x=0;x<4096;x++)for(let y=0;y<352;y++){
  if(data[(4096*y+x)*4+3]>115){bases.push(y);break;}
 }
 bases.sort((a,b)=>a-b);
 const percentile=(q:number)=>bases[Math.floor(q*bases.length)];
 assert.ok(bases.length>2100&&bases.length<3700);
 assert.ok(percentile(.9)-percentile(.1)>35);
});
