import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spectrumTexture,addWindSea} from '../src/world/SeaSpectrum.ts';
import {sampleOceanWaves,waveComponents} from '../src/world/OceanWaves.ts';
import {waterRegions} from '../src/rendering/WaterRegions.ts';
import {allLandforms} from '../src/world/WorldConfig.ts';

test('offshore layers carry independent centred slopes without changing wind-sea contact samples',()=>{
 const local=readFileSync(new URL('../public/textures/sea-spectrum-v1.rgba',import.meta.url));
 const far=readFileSync(new URL('../public/textures/offshore-v1.rgba',import.meta.url));
 assert.equal(far.length,128*128*32*4*2);
 const atlas=Buffer.concat([local,far]),texture=spectrumTexture(atlas);
 assert.equal(texture.image.depth,128);
 const measure=(data:Buffer)=>{
  const out={height:0,velocity:0,dx:0,dz:0};
  addWindSea(out,data,303,-174,37.2,.8,.5);
  return out;
 };
 assert.deepEqual(measure(local),measure(atlas));
 let aa=0,bb=0,ab=0;
 for(let i=0;i<far.length/2;i+=4){
  const a=far[i]-127.5,b=far[i+far.length/2]-127.5;
  aa+=a*a;bb+=b*b;ab+=a*b;
 }
 assert.ok(aa>1e7&&bb>1e7&&Math.abs(ab/Math.sqrt(aa*bb))<.08);
 for(let i=0;i<64;i++){
  let h=0;
  for(let j=0;j<16384;j++)h+=far[4*(16384*i+j)+2];
  assert.ok(Math.abs(h/16384-127.5)<.35);
 }
 texture.dispose();
});
test('long swells retain continuous buoyancy velocity at berths and offshore',()=>{
 assert.ok(waveComponents.filter(c=>2*Math.PI/c.k>=128).length>=3);
 for(const island of allLandforms){
  assert.ok(island.id in waterRegions);
  const x=island.x+island.rx,z=island.z;
  const w=(t:number)=>sampleOceanWaves(x,z,t,.7);
  for(let t=0;t<60;t+=.5){
   const delta=(w(t+.0001).height-w(t-.0001).height)/.0002;
   assert.ok(Math.abs(delta-w(t).velocity)<1e-6);
  }
 }
});
