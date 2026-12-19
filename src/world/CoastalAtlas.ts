import {allLandforms,terrainHeight,terrainRadii} from './WorldConfig.ts';

export const shoreResolution=256;
export const shoreDomains=allLandforms.map(island=>({island,...terrainRadii(island)}));
export const shoreBytes=shoreResolution**2*shoreDomains.length;
export const coastBytes=640*2*576*4;
export const dawnBytes=96*96;
export function bakeShore(){
 const n=shoreResolution,shore=new Uint8Array(shoreBytes);
 for(let k=0;k<shoreDomains.length;k++){
  const {island:d,rx,rz}=shoreDomains[k];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const h=terrainHeight(d,d.x+(x/(n-1)-.5)*rx*2.4,d.z+(y/(n-1)-.5)*rz*2.4);
   shore[(y*shoreDomains.length+k)*n+x]=Math.round(Math.max(0,Math.min(1,(h+20)/40))*255);
  }
 }
 return shore;
}

export function charts(bytes:Uint8Array){
 if(bytes.length!==shoreBytes+coastBytes+dawnBytes)throw Error('Unexpected coastal atlas length');
 const split=shoreBytes+coastBytes;
 return {shore:bytes.subarray(0,shoreBytes),coast:bytes.subarray(shoreBytes,split),dawn:bytes.subarray(split)};
}
export let coastAtlas:ReturnType<typeof charts>|undefined;
export async function loadCoastAtlas(){
 if(typeof DecompressionStream==='undefined')return;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),1600);
 try{
  const response=await fetch(import.meta.env.BASE_URL+'textures/coast-v1.bin',{signal:controller.signal});
  if(!response.ok||!response.body)throw Error(String(response.status));
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
  coastAtlas=charts(new Uint8Array(await new Response(stream).arrayBuffer()));
 }catch{ /* Offline or older browser: use the same terrain samplers at startup. */ }
 finally{clearTimeout(timeout);}
}
