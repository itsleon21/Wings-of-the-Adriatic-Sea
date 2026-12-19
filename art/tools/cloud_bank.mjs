// node art/tools/cloud_bank.mjs
// Optical transfer data for the distant marine boundary layer, not sky colours.
// 360 degrees horizontally. Integrate one 3D density volume from the camera
// and three incident directions. RGB stores single scatter, A total extinction.
import {writeFileSync} from 'node:fs';
const W=4096,H=352,D=72,N=W*H;
const waterVapour=new Uint8Array(N*D);
const out=new Uint8Array(4*N);
let seed=493177;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const lattice=Float32Array.from({length:128**3},()=>random()-.5);
function fade(t){return t*t*(3-2*t)}
function sat(t){return Math.min(1,Math.max(0,t))}
function noise(x,y,z,mask=127){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),a=i&mask,b=(i+1)&mask;
 const t=fade(x-i),u=fade(y-j),v=fade(z-k);
 const l=(k&127)<<14,r=((k+1)&127)<<14,p=(j&127)<<7,q=((j+1)&127)<<7;
 return (1-v)*((1-u)*((1-t)*lattice[l+p+a]+t*lattice[l+p+b])+u*((1-t)*lattice[l+q+a]+t*lattice[l+q+b]))
        +v*((1-u)*((1-t)*lattice[r+p+a]+t*lattice[r+p+b])+u*((1-t)*lattice[r+q+a]+t*lattice[r+q+b]));
}
const level=new Float32Array(W),lift=new Float32Array(W);
for(let x=0;x<W;x++){
 // Unequal range to each cloud group changes its angular base. Keep all
 // octaves periodic across north, including the shear through the volume.
 level[x]=.182+.19*noise(x/256,2,4,15)+.104*noise(x/128,2,2,31)+.036*noise(x/64,7,9,63);
 lift[x]=.166+.69*noise(x/256,8.3,19,15)+.43*noise(x/128,2.2,7,31)+.30*noise(x/64,4,3,63);
}
for(let z=0;z<D;z++){
 const depth=z/D;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const h=y/H-level[x]+.086*depth+.075*noise(x/64,depth*2,12,63);
  if(h<-.045||h>.94)continue;
  const X=x/32-h*1.14+.49*depth,Y=y/38,Z=z/51;
  const f=noise(X*2+Y*.56,Y*2,Z*2);
  const g=noise(X*4,Y*4-Z,Z*4+7);
  const b=noise(X+f*.39,Y+g*.25,Z,127);
  const v=noise(X*.5+.14*b,Y*.47,Z*.51,63);
  const w=lift[x]+.43*v+.36*b+.238*f+.15*g+.096*noise(X*8,Y*8,Z*7);
  const s=h+.054*f+.073*b+.028*g;
  const base=fade(sat((s+.038)/.093));
  const d=(w-.127-h*(1.08+depth*.57))*.98;
  const fringe=fade(sat((w-.047-h*.72)*5.5));
  waterVapour[(z*H+y)*W+x]=Math.round(255*base*sat(d*6.8)*fringe);
 }
}
const flux=new Float32Array(N*3),trans=new Float32Array(N).fill(1);
const lights=[-1,0,1].map(()=>new Float32Array(N).fill(1));
const atten=Float32Array.from({length:256},(_,d)=>Math.exp(-d*.092/255));
const sunlight=Float32Array.from({length:256},(_,d)=>Math.exp(-d*.187/255));
for(let z=0;z<D;z++){
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,d=waterVapour[z*N+i],ext=atten[d],a=trans[i]*(1-ext);
  trans[i]*=ext;
  for(let l=0;l<3;l++){
   const sun=lights[l],row=y+(l===1?3:2),dx=(l-1)*4;
   const col=(x+dx)&(W-1),j=row*W+col;
   const pass=row>=H?1:sun[j]*.64+.18*sun[row*W+((col-1)&(W-1))]+.18*sun[row*W+((col+1)&(W-1))];
   sun[i]=pass*sunlight[d];
   flux[i*3+l]+=a*pass;
  }
 }
}
for(let i=0;i<N;i++){
 const opacity=1-trans[i];
 for(let l=0;l<3;l++)out[4*i+l]=Math.round(255*sat(flux[i*3+l]/Math.max(.001,opacity)));
 out[4*i+3]=Math.round(255*opacity);
}
writeFileSync(new URL('../../public/textures/marine-bank-v1.rgba',import.meta.url),out);
