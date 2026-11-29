import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {random} from './WorldConfig.ts';

/** Two metres across the boards and 4 m along the grain. Bake once, then use mipmaps at distance. */
export function pierDeckMaterial(){
 const size=256,albedo=new Uint8Array(size*size*4),height=new Uint8Array(size*size);
 const rng=random(1897),boards=Array.from({length:10},()=>({
  joint:Math.floor(rng()*size),tone:Math.round(rng()*17),phase:rng()*6.28,
 }));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const board=boards[Math.floor(y*boards.length/size)],across=y*boards.length/size%1;
  const joint=(x-board.joint+size)%size;
  const edge=Math.min(across,1-across)*size/boards.length;
  const groove=Math.min(1,edge,Math.min(joint,size-joint));
  const angle=2*Math.PI*x/size;
  const grain=Math.sin(across*46+Math.sin(angle+board.phase)*.9+Math.sin(angle*3)*.26);
  const nail=(joint===3||joint===size-3)&&(Math.abs(across-.2)<.055||Math.abs(across-.8)<.055);
  const tint=board.tone+grain*3.5+(rng()-.5)*6-(1-groove)*33-(nail?36:0);
  const i=y*size+x;
  albedo.set([137+tint,115+tint,88+tint,255],i*4);
  height[i]=Math.round(116+grain*4+groove*65-(nail?25:0));
 }
 const prepare=(pixels:Uint8Array,format:T.PixelFormat)=>{
  const tex=new T.DataTexture(pixels,size,size,format);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;return tex;
 };
 const map=prepare(albedo,T.RGBAFormat);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshStandardMaterial({map,bumpMap:prepare(height,T.RedFormat),bumpScale:.014,roughness:.86});
}

export function deckGeometry(width:number,length:number,start:number){
 const geo=new T.BoxGeometry(width,.6,length);
 const {uv,position,normal}=geo.attributes;
 for(let i=0;i<uv.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i)+start;
  if(Math.abs(normal.getY(i))>.5)uv.setXY(i,x/4,z/2);
  else uv.setXY(i,(Math.abs(normal.getX(i))>.5?z:x)/4,y/2);
 }
 return geo;
}

/** Keep small fittings inside the existing jetty footprint. One batch for a nearby pier. */
export function pierHardware(length:number){
 const parts:T.BufferGeometry[]=[];
 const add=(geometry:T.BufferGeometry,color:number,x:number,y:number,z:number)=>{
  geometry.translate(x,y,z);geometry.deleteAttribute('uv');
  const geo=geometry.index?geometry.toNonIndexed():geometry;
  if(geo!==geometry)geometry.dispose();
  const c=new T.Color(color),rgb=new Float32Array(geo.attributes.position.count*3);
  for(let i=0;i<rgb.length;i+=3){rgb[i]=c.r;rgb[i+1]=c.g;rgb[i+2]=c.b;}
  geo.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(geo);
 };
 const iron=0x495250,rope=0x9c8663;
 for(const side of [-1,1]){
  const x=side*4.9,z=length-5.8;
  add(new T.BoxGeometry(.52,.09,1.18),iron,x,3.34,z);
  for(const offset of [-.29,.29])add(new T.CylinderGeometry(.11,.15,.28,8),iron,x,3.51,z+offset);
  add(new T.CapsuleGeometry(.105,1.06,3,8).rotateX(Math.PI/2),iron,x,3.68,z);
  for(let ring=0;ring<4;ring++)add(new T.TorusGeometry(.28+ring*.072,.041,6,24).rotateX(Math.PI/2),rope,x-side*.9,3.34,z);
  // Rope-wrapped timber fenders, hung against the side of the landing head.
  for(const offset of [2,6]){
   const fx=side*7.38,fz=length-offset;
   add(new T.CapsuleGeometry(.21,1.0,4,10),0x655541,fx,2.12,fz);
   for(const y of [1.79,2.04,2.38,2.66])add(new T.TorusGeometry(.20,.046,5,12).rotateX(Math.PI/2),rope,fx,y,fz);
   add(new T.CylinderGeometry(.043,.043,.69,7),rope,fx,2.99,fz);
  }
  add(new T.ConeGeometry(.39,.23,12),iron,side*6,7.44,length-3);
  for(let j=0;j<4;j++){
   const a=j*Math.PI/2;
   add(new T.CylinderGeometry(.026,.026,.50,6),iron,side*6+.25*Math.cos(a),7.10,length-3+.25*Math.sin(a));
  }
  add(new T.CylinderGeometry(.32,.26,.10,12),iron,side*6,6.86,length-3);
 }
 const mesh=new T.Mesh(mergeGeometries(parts)!,new T.MeshStandardMaterial({vertexColors:true,roughness:.77}));
 for(const p of parts)p.dispose();
 mesh.name='Pier / mooring cleats, coils, fenders and lamp cages';mesh.receiveShadow=true;
 return mesh;
}
