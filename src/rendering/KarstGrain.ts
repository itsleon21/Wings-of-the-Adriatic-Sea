import * as T from 'three';

/** Red supplies fine grain to the existing material library. The other channels
 * describe fractured, stained limestone over a much larger surface footprint. */
export function karstGrain(){
 const size=256,data=new Uint8Array(size*size*4),lattice=new Float32Array(64*64);
 let state=71019;
 for(let i=0;i<lattice.length;i++){
  state=(Math.imul(state,1664525)+1013904223)>>>0;lattice[i]=state/4294967296;
 }
 const wrap=(n:number,span:number)=>((n%span)+span)%span;
 const seed=(i:number,j:number,k=0)=>lattice[wrap(j+19*k,64)*64+wrap(i+23*k,64)];
 const fade=(x:number)=>x*x*(3-2*x);
 function field(u:number,v:number,sx:number,sy:number,k=0){
  const x=u*sx,y=v*sy,i=Math.floor(x),j=Math.floor(y),a=fade(x-i),b=fade(y-j);
  const c=seed(wrap(i,sx),wrap(j,sy),k),e=seed(wrap(i, sx),wrap(j+1,sy),k);
  const low=c+a*(seed(wrap(i+1,sx),wrap(j,sy),k)-c),high=e+a*(seed(wrap(i+1,sx),wrap(j+1,sy),k)-e);
  return low+(high-low)*b;
 }
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const u=(i+.5)/size,v=(j+.5)/size;
  const fold=field(u,v,3,4),fines=field(u,v,29,33,2);
  const x=(u+.085*(fold-.5)+.017*(fines-.5))*9;
  const y=(v+.07*(field(u,v,4,3,1)-.5))*4;
  let nearest=Infinity,second=Infinity;
  const ix=Math.floor(x),iy=Math.floor(y);
  for(let by=iy-1;by<=iy+1;by++)for(let bx=ix-1;bx<=ix+1;bx++){
   const wx=wrap(bx,9),wy=wrap(by,4);
   const dx=x-bx-.14-.72*seed(wx,wy,3),dy=y-by-.12-.76*seed(wx,wy,4);
   const d=dx*dx+dy*dy;
   if(d<nearest){second=nearest;nearest=d;}else if(d<second)second=d;
  }
  const divide=Math.sqrt(second)-Math.sqrt(nearest);
  const fissure=(1-T.MathUtils.smoothstep(divide,.012,.12))*T.MathUtils.smoothstep(fold*.60+fines*.40,.27,.62);
  const patina=.54*field(u+.07*fold,v,16,3,1)+.32*field(u,v,6,7,4)+.14*fines;
  const brokenBed=field(u+.11*fold,v+.097*fold,4,13,3);
  const k=(j*size+i)*4;
  data[k]=Math.round(255*(.14+.22*fines+.19*field(u,v,11,14)+.17*field(u,v,5,5,3)+.15*seed(i,j)));
  data[k+1]=Math.round(255*fissure);
  data[k+2]=Math.round(255*patina);
  data[k+3]=Math.round(255*brokenBed);
 }
 const texture=new T.DataTexture(data,size,size,T.RGBAFormat);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;
 texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
 return texture;
}
