import {random} from '../world/WorldConfig.ts';
export const cloudShapes=['cumulus','tower','streak','broken','anvil','bank','humilis'] as const;
export type CloudShape=typeof cloudShapes[number];
type Lobe=[number,number,number,number,number,number];
/** Continuous shape fields shared by density baking and local cloud immersion. */
export function createCloudField(shape:CloudShape,seed:number){
 const rng=random(seed),lobes:Lobe[]=[];
 const add=(x:number,y:number,z:number,rx:number,ry:number,rz:number)=>lobes.push([x+(rng()-.5)*.12,y+(rng()-.5)*.09,z,rx*(.9+rng()*.2),ry*(.9+rng()*.2),rz]);
 const isConvective=shape==='cumulus'||shape==='humilis'||shape==='tower';
 const lean=rng()<.5?-1:1;
 if(shape==='cumulus'){
  add(-.19*lean,-.10,0,.96,.49,.62);
  add(-.29*lean,.38,-.08,.60,.62,.49);
  add(.42*lean,.22,.13,.53,.48,.43);
  add(-.51*lean,.65,.05,.31,.36,.32);
  add(.89*lean,-.05,-.10,.43,.26,.34);
 }else if(shape==='humilis'){
  add(-.18*lean,-.12,0,.94,.39,.51);
  add(-.39*lean,.25,.02,.49,.36,.40);
  add(.18*lean,.19,-.14,.48,.31,.40);
  add(.70*lean,-.01,.06,.54,.25,.32);
 }else if(shape==='tower'){
  add(-.13*lean,-.21,0,.81,.42,.62);
  add(-.22*lean,.25,0,.55,.59,.51);
  add(.08*lean,.66,-.04,.55,.61,.49);
  add(.22*lean,1.02,-.02,.35,.40,.36);
  add(.61*lean,.09,.12,.36,.32,.34);
 }else if(shape==='streak'){
  for(let i=0;i<7;i++)add(-1.05+i*.34,Math.sin(i*.8)*.20+(rng()-.5)*.16,(rng()-.5)*.25,.32+rng()*.17,.32+rng()*.23,.32+rng()*.16);
 }else if(shape==='broken'){
  add(-.91,-.1,0,.42,.32,.42);add(-.73,.18,.05,.28,.33,.31);add(.15,.1,.15,.49,.42,.49);add(.4,.37,.10,.32,.35,.35);add(1.12,-.12,-.2,.30,.23,.31);
 }else if(shape==='anvil'){
  add(-.15,-.35,0,.80,.48,.61);add(-.25,.15,0,.65,.65,.53);add(-.60,.49,0,.56,.50,.46);add(.04,.68,.02,.63,.56,.57);add(.66,.47,.04,.58,.43,.46);add(.98,.29,.03,.37,.29,.36);
 }else{
  for(let i=0;i<8;i++){const a=i*2.4;add(Math.cos(a)*(.4+rng()*.45),-.05+rng()*.30,Math.sin(a)*.5,.58+rng()*.22,.30+rng()*.15,.52);}
 }
 const field=(x:number,y:number,z:number)=>{
  let d=10;
  for(const [px,py,pz,rx,ry,rz] of lobes){const v=(Math.hypot((x-px)/rx,(y-py)/ry,(z-pz)/rz)-1)*Math.min(rx,ry,rz),h=Math.max(.14-Math.abs(d-v),0)/.14;d=Math.min(d,v)-h*h*.035;}
  const warp=Math.sin(x*4.1+seed+z*2)*Math.sin(y*4.7-z*4)*.038;
  const edge=Math.sin(x*11+seed)*Math.sin(y*13+z*4)*Math.sin(z*12-x*4)*.012;
  // Weak lift and undulation along the condensation level keep the base readable.
  const base=-.41+.055*Math.sin(x*2.7+seed)*Math.cos(z*3.1)+.085*(x*x+z*z);
  return isConvective?Math.max(d+warp+edge,base-y):d+edge;
 };
 return field;
}
