import * as T from 'three';
import type {HousePlot} from './SettlementLayout.ts';

// Keep the silhouette above the eaves in both street and aerial LODs.
// Coordinates are normalised to the plot, with y = 0 at the foundation.
export function roofscape(plots:readonly HousePlot[],blockers:T.Box3[]){
 const vertices:number[]=[],colors:number[]=[];
 const point=new T.Vector3(),tint=new T.Color();
 const cube=new T.BoxGeometry().toNonIndexed(),hip=new T.CylinderGeometry(.12,.71,1,4).rotateY(Math.PI/4).toNonIndexed();
 for(const p of plots){
  if(p.kind.startsWith('HouseMill'))continue;
  const start=vertices.length;
  const c=Math.cos(p.angle),s=Math.sin(p.angle);
  const seed=Math.abs(Math.round(p.x*71+p.z*17)),side=seed%2?1:-1;
  const stucco=[0xeadabc,0xdcb689,0xc99876,0xe4cc9f][seed%4];
  const tile=[0xa95030,0x89452f,0xb9653b][seed%3],stone=0xe1d5b8,glass=0x324647;
  function add(x:number,y:number,z:number,w:number,h:number,d:number,color:number,form=cube){
   tint.setHex(color);
   const pos=form.attributes.position;
   for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i);
    const u=(x+point.x*w)*p.width,v=(z+point.z*d)*p.depth;
    vertices.push(p.x+u*c+v*s,p.ground+(y+point.y*h)*p.height,p.z+v*c-u*s);
    colors.push(tint.r,tint.g,tint.b);
   }
  }
  const chimney=(x:number,z:number,top:number)=>{
   add(x,(top+.88)/2,z,.088,top-.88,.10,stucco);
   add(x,top,z,.115,.042,.129,tile);
   add(x,top+.023,z,.06,.01,.072,0x513d34);
  };
  if(p.kind==='HouseVilla'||p.kind==='HousePalazzo'||p.kind==='HouseArcade'&&seed%2){
   // Raised belvedere with four glazed sides and a low pavilion roof.
   const x=.21*side,z=seed%3?.16:-.16;
   add(x,1.30,z,.34,.78,.34,stucco);
   for(const sign of [-1,1]){
    add(x,1.585,z+.17*sign,.21,.13,.012,glass);
    add(x+.17*sign,1.585,z,.012,.13,.21,glass);
   }
   add(x,1.69,z,.40,.046,.40,stone);
   add(x,1.78,z,.46,.16,.46,tile,hip);
  }else if(['HouseBoatyard','HouseWorkshop','HouseGranary','HouseMarketHall'].includes(p.kind)){
   // Long glazed ridge monitor above the work floor.
   const height=p.kind==='HouseWorkshop'?1.22:p.kind==='HouseMarketHall'?1.34:1.42;
   add(0,(height+.88)/2,0,.26,height-.88,.69,0xb2926a);
   for(const sign of [-1,1])for(let j=-2;j<=2;j++)
    add(.13*sign,height-.076,j*.13,.012,.098,.104,glass);
   for(const sign of [-1,1]){
    add(0,height-.09,.345*sign,.18,.107,.012,glass);
    add(0,height-.16,.35*sign,.29,.022,.038,stone);
   }
   add(0,height+.035,0,.37,.115,.79,tile,hip);
   if(p.kind==='HouseWorkshop')chimney(-.32,.26,1.62);
  }else if(p.kind==='HouseFisher'||p.kind==='HouseLoggia'){
   chimney(.27*side,.26,1.45+(seed%4)*.055);
   if(seed%3===0)chimney(.27*side,.11,1.48);
  }else{
   // Paired dormers facing opposite slopes; vary the ridge line street by street.
   for(const sign of [-1,1]){
    const x=.26*sign,z=side*.18*sign;
    add(x,1.215,z,.30,.47,.24,stucco);
    add(x+.15*sign,1.354,z,.014,.13,.138,glass);
    add(x,1.49,z,.36,.13,.32,tile,hip);
   }
   if(seed%2)chimney(.16,-.32,1.64);
  }
  const bounds=new T.Box3();
  for(let i=start;i<vertices.length;i+=3)bounds.expandByPoint(point.fromArray(vertices,i));
  if(!bounds.isEmpty())blockers.push(bounds);
 }
 cube.dispose();hip.dispose();
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.81});
 material.userData.architecture=true;
 const mesh=new T.Mesh(geo,material);
 mesh.name='Belvederes, dormers, kiln stacks and glazed ridge monitors';
 mesh.castShadow=mesh.receiveShadow=true;
 return mesh;
}
