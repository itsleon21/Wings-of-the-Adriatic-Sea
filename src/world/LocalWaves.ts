import * as T from 'three';
import type {WaterSample} from '../aircraft/WaterContact.ts';

// One metre cells in world space. Scroll by whole cells to keep old crests stationary.
const size=144, step=1/30;
export const localWavesGLSL=`
 uniform sampler2D localWaves;
 uniform vec2 waveOrigin;
 vec4 localSurface(vec2 p){
  vec2 uv=(p-waveOrigin+.5)/144.;
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
  vec4 sampleWater=texture2D(localWaves,uv);
  return vec4((sampleWater.rgb*255.-128.)/600.,sampleWater.a);
 }
`;

export class LocalWaves{
 readonly origin=new T.Vector2();
 private data=new Uint8Array(size*size*4).fill(128);
 readonly texture=new T.DataTexture(this.data,size,size);
 private height=new Float32Array(size*size);
 private velocity=new Float32Array(size*size);
 private scratch=new Float32Array(size*size);
 // Entrained air remains at the point of displacement, even after rotation.
 private air=new Float32Array(size*size);
 private lastWet=false;
 private lastX=0;
 private lastZ=0;
 private pendingImpact=0;
 private elapsed=0;
 private remaining=0;
 private previous=new WeakMap<T.Object3D,T.Vector2>();
 constructor(){
  this.reset();
  this.texture.magFilter=this.texture.minFilter=T.LinearFilter;
  this.texture.needsUpdate=true;
 }
 reset(){
  this.height.fill(0);this.velocity.fill(0);this.data.fill(128);
  this.remaining=this.elapsed=this.pendingImpact=0;
  this.air.fill(0);this.lastWet=false;
  for(let i=3;i<this.data.length;i+=4)this.data[i]=0;
  this.previous=new WeakMap();
  this.texture.needsUpdate=true;
 }
 private scroll(field:Float32Array,dx:number,dz:number){
  this.scratch.fill(0);
  const begin=Math.max(1,1-dx),end=Math.min(size-1,size-1-dx);
  if(begin<end)for(let z=Math.max(1,1-dz);z<Math.min(size-1,size-1-dz);z++){
   const source=(z+dz)*size+dx;
   this.scratch.set(field.subarray(source+begin,source+end),z*size+begin);
  }
  field.set(this.scratch);
 }
 private push(x:number,z:number,radius:number,force:number,aeration=0){
  x-=this.origin.x;z-=this.origin.y;
  if(force<=.001||x<6||z<6||x>=size-6||z>=size-6)return;
  this.remaining=7;
  // A depressed keel and displaced shoulders with approximately zero net volume.
  for(let j=Math.ceil(z-radius);j<=z+radius;j++)for(let i=Math.ceil(x-radius);i<=x+radius;i++){
   const r=((i-x)**2+(j-z)**2)/(radius*radius);
   if(r>=1)continue;
   const index=j*size+i;
   this.velocity[index]+=force*(1-r)*(3*r-1);
   const bubbles=Math.min(1,aeration*(1-r)*(1+2*r));
   this.air[index]+=(1-this.air[index])*bubbles;
  }
 }
 update(dt:number,position:T.Vector3,groups:readonly (readonly T.Object3D[])[],heading:number,speed:number,wet:boolean,span:number,left:number,right:number,impact:number,fore=0,planing=0){
  if(dt<0||dt>.5){this.reset();return;}
  if(!wet)this.lastWet=false;
  if(wet)this.pendingImpact=Math.max(this.pendingImpact,impact);
  this.elapsed+=dt;
  if(this.elapsed<step)return;
  const ticks=Math.floor(this.elapsed/step);
  const duration=step*ticks;
  this.elapsed-=duration;
  const ox=Math.round(position.x)-size/2,oz=Math.round(position.z)-size/2;
  const dx=ox-this.origin.x,dz=oz-this.origin.y;
  if(this.remaining>0&&(dx||dz)){
   this.scroll(this.height,dx,dz);
   this.scroll(this.velocity,dx,dz);this.scroll(this.air,dx,dz);
  }
  this.origin.set(ox,oz);
  for(const group of groups)for(const boat of group){
   const hull=boat.userData.hullContact;
   if(!hull)continue;
   const {x,z}=boat.position;
   const prior=this.previous.get(boat);
   if(!prior){this.previous.set(boat,new T.Vector2(x,z));continue;}
   const travel=Math.hypot(x-prior.x,z-prior.y);
   prior.set(x,z);
   if(!boat.visible||travel<duration*.35||travel>duration*45)continue;
   const radius=Math.min(5,1.9+.29*hull.beam*boat.scale.x);
   const force=Math.min(.19*ticks,travel*1.2)*(boat.userData.wetContact??1);
   this.push(x,z,radius,force);
  }
  const c=Math.cos(heading),s=Math.sin(heading);
  const px=position.x-s*fore,pz=position.z-c*fore;
  const moving=wet&&(speed>1||this.pendingImpact>.01);
  const distance=Math.hypot(px-this.lastX,pz-this.lastZ);
  const joined=moving&&this.lastWet&&distance<speed*duration+3;
  const dxRun=joined?px-this.lastX:0,dzRun=joined?pz-this.lastZ:0;
  this.lastWet=moving;this.lastX=px;this.lastZ=pz;
  const slam=this.pendingImpact;this.pendingImpact=0;
  if(moving)this.remaining=7;
  if(this.remaining<=0)return;
  this.remaining-=duration;
  if(this.remaining<=0){this.reset();return;}
  const h=this.height,v=this.velocity;
  // Sweep the wet keel through sub-cell intervals. Split the impulse, so a
  // slow frame or a long stride does not change the energy of a crossing.
  const count=Math.max(1,Math.ceil(Math.hypot(dxRun,dzRun)/ticks/.55));
  const pressure=Math.min(.57,speed*.017)*(1-.27*planing);
  // At speed most of the air is entrained at the chines. The centre
  // clears as the hull rises onto the step.
  const churn=T.MathUtils.smoothstep(speed,1,16)*(.117+.065*planing);
  for(let t=0;t<ticks;t++){
   if(moving)for(let n=0;n<count;n++){
    const u=1-(t+(n+.5)/count)/ticks;
    const x=px-u*dxRun,z=pz-u*dzRun;
    const hit=t===0?Math.min(1.3,slam*.84):0;
    const force=(pressure+hit)/count,bubbles=(churn+hit)/count;
    if(span>0){
     this.push(x-c*span,z+s*span,1.69,force*left,bubbles*left);
     this.push(x+c*span,z-s*span,1.69,force*right,bubbles*right);
    }else{
     this.push(x,z,2.28,force,bubbles*.28);
     const arm=.74+.24*planing;
     this.push(x-c*arm,z+s*arm,1.24,force*.14,bubbles);
     this.push(x+c*arm,z-s*arm,1.24,force*.14,bubbles);
    }
   }
   for(let z=1;z<size-1;z++)for(let x=1;x<size-1;x++){
    const i=z*size+x;
    const laplace=h[i-1]+h[i+1]+h[i-size]+h[i+size]-4*h[i];
    const edge=Math.min(x,z,size-1-x,size-1-z);
    // Steep rising shoulders entrain bubbles. Broken crests outlive the forcing.
    const breaking=Math.max(0,-laplace-.072)*Math.max(0,v[i]);
    this.air[i]=Math.min(1,this.air[i]*.981+breaking*.22)*(edge<7?.87:1);
    v[i]=(v[i]+step*(36*laplace-.64*h[i]))*(edge<9?.77+.023*edge:.977);
   }
   for(let i=0;i<h.length;i++)h[i]=Math.max(-.18,Math.min(.18,h[i]+v[i]*step));
  }
  // reset() leaves the boundary at [128,128,128,0]. Filling all four
  // channels with 128 paints a travelling half-opaque foam line at ±72 m.
  for(let z=1;z<size-1;z++)for(let x=1;x<size-1;x++){
   const i=z*size+x;
   this.data[4*i+3]=Math.round(this.air[i]*255);
   this.data[4*i]=128+Math.round(600*h[i]);
   this.data[4*i+1]=128+Math.round(300*(h[i+1]-h[i-1]));
   this.data[4*i+2]=128+Math.round(300*(h[i+size]-h[i-size]));
  }
  this.texture.needsUpdate=true;
 }
 apply(wave:WaterSample,x:number,z:number){
  x-=this.origin.x;z-=this.origin.y;
  if(this.remaining<=0||x<1||z<1||x>=size-2||z>=size-2)return;
  const i=Math.floor(x)+size*Math.floor(z),u=x%1,w=z%1;
  for(let j=0;j<4;j++){
   const k=i+(j&1)+(j>>1)*size,weight=(j&1?u:1-u)*(j<2?1-w:w);
   wave.height+=this.height[k]*weight;
   wave.dx+=(this.height[k+1]-this.height[k-1])*.5*weight;
   wave.dz+=(this.height[k+size]-this.height[k-size])*.5*weight;
   wave.velocity=(wave.velocity??0)+T.MathUtils.clamp(this.velocity[k],-.65,.65)*weight;
  }
 }
}
