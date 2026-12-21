// Run with node --experimental-strip-types. Geometry only, without decoding textures.
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AirframeLOD,lodReady} from '../src/rendering/AirframeLOD.ts';
import assert from 'node:assert/strict';
await lodReady;
for(const id of ['aircraft','m5','mc72','race/s6','race/gloster6','traffic/fba17','traffic/s56','traffic/parasol']){
 const bytes=await readFile('public/models/'+id+'.glb');
 const loader=new GLTFLoader();
 loader.register(()=>({name:'no-images',loadTexture:async()=>null}));
 const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
 const lod=new AirframeLOD(),npc=id.includes('traffic/');
 const totals=[];
 function tally(){
  let tris=0;
  scene.traverse(m=>{
   if(!m.isMesh||npc&&/Far/.test(m.name+' '+m.parent.name))return;
   const g=m.geometry;
   for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
   tris+=(g.index?.count??g.attributes.position.count)/3;
  });
  totals.push(tris);
 }
 lod.build(scene,npc);tally();lod.update(80**2);tally();lod.update(500**2);tally();
 console.log(id,...totals);
 assert.ok(totals[0]>totals[1]);if(!npc)assert.ok(totals[2]<totals[1]);
 lod.clear();
}
