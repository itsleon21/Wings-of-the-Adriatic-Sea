// node --experimental-strip-types art/tools/cloud_volume.mjs
// Signed-distance lobes are shared with cockpit immersion. Add advected
// multiscale turbulence at bake time to avoid doing it per light ray.
import {cloudShapes,createCloudField} from '../../src/rendering/CloudShapes.ts';
import {random} from '../../src/world/WorldConfig.ts';
import {writeFileSync} from 'node:fs';
const size=64, samples=new Uint8Array(size**3*cloudShapes.length*2);
const grid=Float32Array.from({length:32**3},random(231417)).map(v=>v-.5);
const fade=t=>t*t*(3-2*t);
const clamp=t=>Math.min(1,Math.max(0,t));
function noise(x,y,z){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=i&31,b=(i+1)&31;
 const t=fade(x-i),u=fade(y-j),v=fade(z-k);
 const l=(k&31)<<10,r=((k+1)&31)<<10,p=(j&31)<<5,q=((j+1)&31)<<5;
 return (1-v)*((1-u)*((1-t)*grid[l+p+a]+t*grid[l+p+b])+u*((1-t)*grid[l+q+a]+t*grid[l+q+b]))
       +v*((1-u)*((1-t)*grid[r+p+a]+t*grid[r+p+b])+u*((1-t)*grid[r+q+a]+t*grid[r+q+b]));
}
for(let kind=0;kind<cloudShapes.length*2;kind++){
 const field=createCloudField(cloudShapes[kind>>1],57+(kind%2)*83);
 for(let z=1;z<size-1;z++)for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
  const u=(x/(size-1)*2-1)*1.8,v=(y/(size-1)*2-1)*1.5+.4,w=(z/(size-1)*2-1)*1.3;
  const p=2.34*u+kind*3.34-v*.58,q=2.04*v,r=w*2.29;
  const lift=noise(p,q,r),curl=noise(q,r,p+6),drift=noise(r,p,q+4);
  const d=field(u+.23*curl,v+.25*lift,w+.24*drift);
  if(d>.30)continue;
  const f=noise(2*p+lift,2*q+drift,2*r+curl),g=noise(4*p+f,4*q+curl,4*r+lift),h=noise(8*p,8*q+f,8*r);
  const wisps=.22*f+.14*g+.08*h+.07*lift;
  const cloud=fade(clamp((.133-d+wisps)/.315));
  samples[((kind*size+z)*size+y)*size+x]=Math.round(255*cloud*clamp(.81+.42*f+.26*g+.18*h));
 }
}
writeFileSync(new URL('../../public/textures/marine-clouds-v1.r8',import.meta.url),samples);
