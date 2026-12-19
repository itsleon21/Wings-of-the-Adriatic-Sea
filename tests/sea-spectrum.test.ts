import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {Ocean} from '../src/world/Ocean.ts';
import {TrafficWake} from '../src/world/TrafficWake.ts';
import {sampleOceanWaves} from '../src/world/OceanWaves.ts';
import {addWindSea,seaSpectrumFrames,seaSpectrumPeriod,seaSpectrumSize,spectrumTexture} from '../src/world/SeaSpectrum.ts';

const data=readFileSync(new URL('../public/textures/sea-spectrum-v1.rgba',import.meta.url));
const patch=51.7,period=seaSpectrumPeriod*Math.sqrt(patch/16);
function sample(x:number,z:number,t:number,wind=.25,exposure=1){
 const out={height:0,velocity:0,dx:0,dz:0};
 addWindSea(out,data,x,z,t,wind,exposure);
 return out;
}
test('wind sea atlas preserves separate time layers and a neutral mip average',()=>{
 assert.equal(data.length,seaSpectrumSize**2*seaSpectrumFrames*4);
 const map=spectrumTexture(data);
 assert.equal(map.image.depth,seaSpectrumFrames);
 assert.equal(map.wrapS,T.RepeatWrapping);
 assert.equal(map.minFilter,T.LinearMipmapLinearFilter);
 assert.ok(map.generateMipmaps);
 assert.throws(()=>spectrumTexture(new Uint8Array(13)),/length/);
 for(let i=0;i<seaSpectrumFrames;i++){
  let dx=0,dz=0,h=0,light=0;const count=seaSpectrumSize**2;
  for(let j=i*count*4;j<(i+1)*count*4;j+=4){
   dx+=data[j];dz+=data[j+1];h+=data[j+2];light+=2**(3*data[j+3]/255)-1;
  }
  for(const sum of [dx,dz,h])assert.ok(Math.abs(sum/count-127.5)<.17);
  assert.ok(Math.abs(light/count-1)<.016);
 }
 map.dispose();
});

test('phase, height, velocity and slopes cross the space and time seams continuously',()=>{
 const h=1e-5;
 for(const t of [0,5.73,period,period*12,period*9/seaSpectrumFrames,-.121]){
  for(const [x,z] of [[0,0],[-3759.47,171.23],[3103,314]]){
   const q=sample(x,z,t);
   const displacement=(sample(x,z,t+h).height-sample(x,z,t-h).height)/(2*h);
   assert.ok(Math.abs(q.velocity-displacement)<1e-5);
   for(const other of [sample(x,z,t+period),sample(x+patch*Math.sqrt(.75),z-.5*patch,t),sample(x+.5*patch,z+patch*Math.sqrt(.75),t)]){
    for(const key of ['height','dx','dz','velocity'] as const)assert.ok(Math.abs(q[key]-other[key])<1e-8,key);
   }
   assert.ok(Math.abs(sample(x,z,t,.25,.5).height-q.height*.5)<1e-9);
  }
 }
});
test('surface, flight contact and traffic wake share the same spectral clock and wave texture',()=>{
 const sea=new Ocean(),wake=new TrafficWake(sea);
 const shader=(sea.mesh.material as T.ShaderMaterial);
 assert.equal(wake.mesh.material.uniforms.waveAtlas,shader.uniforms.waveAtlas);
 assert.equal(wake.mesh.material.uniforms.time,shader.uniforms.time);
 const original=shader.uniforms.waveAtlas.value;
 const x=930,z=507,t=7.19,wind=.25;
 sea.update(t);
 const macro=sampleOceanWaves(x,z,t,wind);
 assert.equal(sea.heightAt(x,z),macro.height);
 shader.uniforms.waveAtlas.value=spectrumTexture(data);
 const combined=sea.surfaceAt(x,z);
 const extra=sample(x,z,t,wind,macro.exposure);
 for(const k of ['height','dx','dz','velocity'] as const)assert.ok(Math.abs(combined[k]-macro[k]-extra[k])<1e-8,k);
 sea.update(t);
 assert.equal(sea.heightAt(x,z),combined.height);
 const redwing=new T.Vector4(1,1,1,0);
 sea.reflectFlyingBoat(new T.Group(),redwing);
 assert.equal(sea.boatContact,redwing);
 sea.reflectFlyingBoat(new T.Group());
 assert.equal(sea.boatContact,undefined);
 assert.equal(shader.uniforms.boatContact.value.length(),0);
 assert.equal(shader.uniforms.mirrorDepth.value,sea.mesh.getRenderTarget().depthTexture);
 assert.ok(shader.uniforms.mirrorDepth.value.isDepthTexture);
 original.dispose();wake.mesh.geometry.dispose();wake.mesh.material.dispose();sea.dispose();sea.mesh.geometry.dispose();shader.dispose();
});
