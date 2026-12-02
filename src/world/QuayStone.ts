import * as T from 'three';
import {random} from './WorldConfig.ts';

export function quayStoneMaterial(){
 const size=128,rng=random(4173);
 const pixels=new Uint8Array(size*size*4),relief=new Uint8Array(size*size);
 const courses=[.18,.16,.14,.20,.15,.17];
 const blocks=courses.map((_,i)=>Array.from({length:6},(_,j)=>({
  edge:(j+(i%2?.48:0))/6+(rng()-.5)*.056,
  tone:rng()*36-14,
 })));
 for(let y=0;y<size;y++){
  const row=y/size;
  let course=0,base=0;
  while(course<courses.length-1&&row>=base+courses[course])base+=courses[course++];
  const jointY=Math.min(row-base,base+courses[course]-row)*size;
  for(let x=0;x<size;x++){
   const u=x/size;
   let jointX=Infinity,tone=0,nearestJoint=Infinity;
   for(const block of blocks[course]){
    const delta=u-block.edge;
    jointX=Math.min(jointX,Math.abs(delta-Math.round(delta))*size);
    const along=delta-Math.floor(delta);
    if(along<nearestJoint){nearestJoint=along;tone=block.tone;}
   }
   const joint=T.MathUtils.smoothstep(Math.min(jointX,jointY),.2,1.4);
   const grain=(rng()-.5)*12+Math.sin(x*.47+y*.71)*3+Math.sin(x*.18-y*.29)*4;
   const stone=joint*(tone+grain)-(1-joint)*44;
   const i=y*size+x;
   pixels.set([190+stone,179+stone,156+stone,255],i*4);
   relief[i]=84+joint*(77+grain*2);
  }
 }
 const texture=(data:Uint8Array,format:T.PixelFormat)=>{
  const map=new T.DataTexture(data,size,size,format);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
 };
 const map=texture(pixels,T.RGBAFormat);
 map.colorSpace=T.SRGBColorSpace;
 return new T.MeshStandardMaterial({map,bumpMap:texture(relief,T.RedFormat),bumpScale:.055,vertexColors:true,roughness:.93});
}

export function quayStoneBlock(width:number,height:number,length:number,y:number,angle:number,x:number,z:number){
 const geometry=new T.BoxGeometry(width,height,length,Math.ceil(width/3),Math.ceil(height/.65),Math.ceil(length/3));
 const {position,normal,uv}=geometry.attributes;
 const colors=new Float32Array(position.count*3);
 for(let i=0;i<position.count;i++){
  const px=position.getX(i),py=position.getY(i),pz=position.getZ(i),worldY=y+py;
  const top=Math.abs(normal.getY(i))>.5;
  const along=Math.abs(normal.getX(i))>.5?pz:px;
  uv.setXY(i,along/8.2+(x+z)*.073,(top?pz/5.4:worldY/3.8)+.09*Math.sin(x*.19));
  const tide=(1-T.MathUtils.smoothstep(worldY,.25,1.95+.48*Math.sin(along*.69+x*.21)))*(top?.12:1);
  const deposit=(.5+.5*Math.sin(along*1.23+z*.16))*tide;
  colors.set([1-.40*tide,1-.27*tide-.10*deposit,1-.35*tide-.18*deposit],i*3);
 }
 geometry.setAttribute('color',new T.BufferAttribute(colors,3));
 const block=geometry.rotateY(angle).translate(x,y,z).toNonIndexed();
 geometry.dispose();
 return block;
}

interface QuaySection {
 inland:T.Vector3;
 edge:T.Vector3;
}

/** Continuous masonry face and paving, with UVs measured in metres along the quay. */
export function quayPromenade(sections:readonly QuaySection[]){
 const positions:number[]=[],colors:number[]=[],uvs:number[]=[];
 const courses=[-2,0,.9,1.8,3,4,Infinity];
 let distance=0;
 for(let i=1;i<sections.length;i++){
  const a=sections[i-1],b=sections[i];
  const next=distance+a.edge.distanceTo(b.edge);
  for(let row=1;row<courses.length;row++){
   const point=(edge:T.Vector3,j:number)=>edge.clone().setY(Math.min(courses[j],edge.y));
   const lowA=point(a.edge,row-1),lowB=point(b.edge,row-1),highA=point(a.edge,row),highB=point(b.edge,row);
   for(const [vertex,u] of [[lowA,distance],[lowB,next],[highB,next],[lowA,distance],[highB,next],[highA,distance]] as const){
    positions.push(vertex.x,vertex.y,vertex.z);
    uvs.push(u/8.2,vertex.y/3.8);
    const tide=T.MathUtils.smoothstep(vertex.y,.15,2.1+.48*Math.sin(u*.31));
    colors.push(.56+.44*tide,.63+.37*tide,.55+.45*tide);
   }
  }
  const widthA=a.edge.distanceTo(a.inland),widthB=b.edge.distanceTo(b.inland);
  for(const [vertex,u,v] of [
   [a.edge,distance,0],[b.edge,next,0],[b.inland,next,widthB],
   [a.edge,distance,0],[b.inland,next,widthB],[a.inland,distance,widthA],
  ] as const){
   positions.push(vertex.x,vertex.y,vertex.z);
   uvs.push(u/8.2,v/3.8);
   colors.push(1.06,1.02,.97);
  }
  distance=next;
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
 geometry.computeVertexNormals();
 return geometry;
}
