import * as T from 'three';

// Bake local sky obstruction and neighbouring diffuse colour once in hotel
// space. Store dimensionless transfer, not irradiance at a fixed time of day.
export function courtyardBake(batches:Map<T.Material,T.BufferGeometry[]>,surfaces:T.MeshStandardMaterial[]){
 const cell=2.5,grid=new Map<number,T.Color>(),box=new T.Box3(),size=new T.Vector3();
 const address=(x:number,y:number,z:number)=>x+512*(y+512*z);
 for(const m of surfaces)for(const part of batches.get(m)??[]){
  part.computeBoundingBox();box.copy(part.boundingBox!);box.getSize(size);
  // Exclude thin mouldings, the island foundation and open wire frames.
  if(!Number.isFinite(size.x+size.y+size.z)||Math.max(size.x,size.z)>180||size.x*size.y*size.z<1.6)continue;
  const a=box.min.divideScalar(cell).floor(),b=box.max.divideScalar(cell).floor();
  for(let x=a.x;x<=b.x;x++)for(let y=a.y;y<=b.y;y++)for(let z=a.z;z<=b.z;z++)grid.set(address(x,y,z),m.color);
 }
 const dirs=Array.from({length:12},(_,i)=>{
  const y=(i+.5)/6-1,r=Math.sqrt(1-y*y),a=i*2.39996;
  return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);
 });
 const cache=new Map<number,number[]>(),p=new T.Vector3(),n=new T.Vector3();
 return (g:T.BufferGeometry,m:T.MeshStandardMaterial)=>{
  if(!surfaces.includes(m))return;
  const pos=g.attributes.position,normal=g.attributes.normal,transfer=new Uint8Array(pos.count*4);
  for(let i=0;i<pos.count;i++){
   n.fromBufferAttribute(normal,i);
   p.fromBufferAttribute(pos,i).divideScalar(cell).addScaledVector(n,.67).floor();
   const key=address(p.x,p.y,p.z)*125+Math.round(n.x*2)+5*Math.round(n.y*2)+25*Math.round(n.z*2);
   let values=cache.get(key);
   if(!values){
    let obstruction=0,r=0,b=0,green=0;
    for(const dir of dirs){
     const cosine=n.dot(dir);if(cosine<.06)continue;
     for(let j=1;j<=6;j++){
      const surface=grid.get(address(p.x+Math.round(dir.x*j),p.y+Math.round(dir.y*j),p.z+Math.round(dir.z*j)));
      if(!surface)continue;
      const w=cosine*(7-j)/20;
      obstruction+=w;r+=w*surface.r;green+=w*surface.g;b+=w*surface.b;
      break;
     }
    }
    values=[r,green,b,obstruction].map(x=>Math.round(Math.min(1,x)*255));cache.set(key,values);
   }
   transfer.set(values,i*4);
  }
  g.setAttribute('courtTransfer',new T.Uint8BufferAttribute(transfer,4,true));
  const previous=m.onBeforeCompile,key=m.customProgramCacheKey();
  m.onBeforeCompile=(s,renderer)=>{
   previous.call(m,s,renderer);
   s.vertexShader='attribute vec4 courtTransfer; varying vec4 vCourt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCourt=courtTransfer;');
   s.fragmentShader='varying vec4 vCourt;\n'+s.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
    reflectedLight.indirectDiffuse*=vec3(1.)-vCourt.a*vec3(.46,.43,.39)+.37*vCourt.rgb;
    reflectedLight.indirectSpecular*=1.-.32*vCourt.a;`);
  };
  m.customProgramCacheKey=()=>key+'|court-transport';
 };
}
