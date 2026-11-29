import * as T from 'three';
import {islands,pineStreamX,pineGrove,random,terrainHeight,townPoint} from './WorldConfig.ts';
import {terrainSurfaceHeight} from './TerrainSurface.ts';
import {inTakeoffChannel} from './IslandDetails.ts';
import {marineWindDirection} from './MarineWind.ts';
import {addCanopyDetails} from './FoliageDetail.ts';
import {harborGroundCover,townGroundCover} from './HarborRelief.ts';
import {foliateCrown,cypressCrown,stonePinePad} from './PlantGeometry.ts';
export const plantSpecies=['cypress','olive','holm-oak','tamarisk','juniper','lavender','reed','stone-pine','aleppo-pine','carob','fig','oleander','rosemary','poplar','strawberry-tree','mastic','broom'] as const;
export type PlantSpecies=typeof plantSpecies[number];
const treeSpecies=new Set<PlantSpecies>(['cypress','olive','holm-oak','tamarisk','stone-pine','aleppo-pine','carob','fig','poplar','strawberry-tree']);
interface PlantInstance {x:number;y:number;z:number;sx:number;sy:number;sz:number;angle:number;color:number;axis?:T.Vector3}
/** Adriatic evergreen woodland, silver olive groves, salt-tolerant scrub and flowering verges. */
export function addMediterraneanPlants(root:T.Group,occupied:(x:number,z:number,padding?:number)=>boolean,onView?:(update:(position:T.Vector3)=>void)=>void){
 const batches=new Map<PlantSpecies|'trunk',PlantInstance[]>();for(const id of[...plantSpecies,'trunk'] as const)batches.set(id,[]);
 const counts:Record<string,Partial<Record<PlantSpecies,number>>>={};
 for(const d of islands){
  const rng=random(d.seed+1701);counts[d.id]={};
  for(const species of plantSpecies){
   const coral=d.id==='coral',forest=d.id==='pine',settled=d.id==='harbor'||d.id==='town';
   const targets:Record<PlantSpecies,number>={cypress:settled?42:forest?8:21,olive:settled?48:16,'holm-oak':settled?28:22,tamarisk:18,juniper:40,lavender:settled?65:35,reed:28,'stone-pine':settled?32:forest?75:21,'aleppo-pine':settled?30:forest?145:32,carob:settled?24:0,fig:settled?20:0,oleander:settled?48:8,rosemary:settled?60:18,poplar:settled?12:0,'strawberry-tree':settled?15:0,mastic:settled?17:0,broom:settled?20:0};
   const target=coral?(species==='tamarisk'?45:species==='juniper'?60:species==='reed'?68:species==='mastic'?38:0):Math.round(targets[species]*(settled?1.75:1));
   const tree=treeSpecies.has(species);
   let placed=0;
   for(let attempt=0;placed<target&&attempt<target*80;attempt++){
    const lx=(rng()-.5)*d.rx*2.03,lz=(rng()-.5)*d.rz*2.03;
    const {x,z}=d.id==='town'?townPoint(d,d.x+lx,d.z+lz):{x:d.x+lx,z:d.z+lz};
    const h=terrainHeight(d,x,z);
    const slope=Math.hypot(terrainHeight(d,x+3,z)-terrainHeight(d,x-3,z),terrainHeight(d,x,z+3)-terrainHeight(d,x,z-3))/6;
    if(h<(species==='reed'?.15:1.8)||h>(species==='reed'?2.2:species==='tamarisk'?25:d.height*.92)||slope>.65||inTakeoffChannel(d,x,z,30)||occupied(x,z,tree?11:3))continue;
    // Groves follow different terrain pockets instead of mixing every species uniformly.
    const pocket=Math.sin((x-d.x)*.017+species.length)*Math.cos((z-d.z)*.014+d.seed);
    if(settled&&tree&&pocket<-.40)continue;
    if(species==='poplar'&&(h>38||slope>.28))continue;
    const streamZ=(z-d.z)/d.rz;
    if(d.id==='pine'&&streamZ>=-.51&&streamZ<1&&Math.abs(x-d.x-pineStreamX(streamZ)*d.rx)<8)continue;
    if(forest&&tree&&rng()>.10+.83*pineGrove(x-d.x,z-d.z))continue;
    if(settled&&tree){
     const habitat=d.id==='harbor'?harborGroundCover(z-d.z,d.x-x):townGroundCover(-lx,-lz);
     const orchardTree=species==='olive'||species==='fig'||species==='poplar';
     const woodlandTree=species==='stone-pine'||species==='aleppo-pine'||species==='holm-oak'||species==='strawberry-tree';
     const density=orchardTree?.08+.45*habitat.grove+.34*habitat.orchard:woodlandTree?.03+.87*habitat.grove:.26+.62*habitat.grove;
     if(rng()>density+(d.id==='town'?.16:.06))continue;
    }
    const y=terrainSurfaceHeight(d,x,z),angle=rng()*Math.PI*2,batch=batches.get(species)!;
    if(species==='cypress'){
     const height=13+rng()*12,radius=1.5+rng()*1.2;
     batch.push({x,y:y+height*.13,z,sx:radius,sy:height*.87,sz:radius,angle,color:0x34513c});
     batches.get('trunk')!.push({x,y:y+height*.19,z,sx:.32,sy:height*.38,sz:.32,angle,color:0x77674f});
    }else if(species==='poplar'){
     const height=12+rng()*7;
     batches.get('trunk')!.push({x,y:y+height*.37,z,sx:.38,sy:height*.74,sz:.38,angle,color:0x807965});
     for(let tier=0;tier<3;tier++){
      const radius=(2.45-tier*.59)*(.88+rng()*.26);
      batch.push({x,y:y+height*(.51+tier*.18),z,sx:radius,sy:height*.23,sz:radius*.83,angle:angle+tier,color:0x789653});
     }
    }else if(tree){
     const olive=species==='olive',salt=species==='tamarisk',umbrella=species==='stone-pine',aleppo=species==='aleppo-pine',fig=species==='fig',carob=species==='carob',arbutus=species==='strawberry-tree',height=arbutus?5+rng()*3:salt?5+rng()*4:olive||fig?7+rng()*5:umbrella||aleppo?14+rng()*9:10+rng()*7,radius=arbutus?2.4+rng()*1.4:salt?3+rng()*2:olive?3.5+rng()*2:umbrella?7+rng()*4:carob?5+rng()*3:4+rng()*2.6;
     const trunk=batches.get('trunk')!,bark=olive?0x766e59:0x75634b;
     const foot=new T.Vector3(x,y-.14,z);
     const fork=new T.Vector3(x+Math.sin(angle)*height*.09,y+height*.64,z+Math.cos(angle)*height*.06);
     const exposure=umbrella&&forest?.3+.7*(1-T.MathUtils.smoothstep(h,8,52)):0;
     fork.x+=marineWindDirection.x*height*.15*exposure;
     fork.z+=marineWindDirection.z*height*.15*exposure;
     const limb=(base:T.Vector3,tip:T.Vector3,width:number)=>{
      const axis=tip.clone().sub(base),length=axis.length(),center=base.clone().lerp(tip,.5);
      trunk.push({x:center.x,y:center.y,z:center.z,sx:width,sy:length,sz:width,angle,color:bark,axis:axis.normalize()});
     };
     limb(foot,fork,olive?.48:height*.031);
     const lobes=umbrella?4+Math.floor(rng()*3):aleppo?5:4;
     for(let lobe=0;lobe<lobes;lobe++){
      const a=lobe*Math.PI*2/lobes+angle+(rng()-.5)*.55,reach=radius*(.32+rng()*.57);
      const tip=new T.Vector3(fork.x+Math.cos(a)*reach,y+height*(umbrella?.91:aleppo?.65+lobe*.064:.76)+(rng()-.5)*height*.11,fork.z+Math.sin(a)*reach);
      const canopyDepth=height*(umbrella?.13:aleppo?.19:fig?.23:olive?.23:.30);
      const branchBase=fork.clone().lerp(foot,(aleppo?.40:.22)*lobe/lobes);
      const joint=tip.clone().add(new T.Vector3(0,-canopyDepth*.19,0));
      if(umbrella){
       const elbow=branchBase.clone().lerp(joint,.63);
       elbow.y-=height*.11;
       limb(branchBase,elbow,height*.021);
       limb(elbow,joint,height*.013);
      }else limb(branchBase,joint,height*(.012+rng()*.005));
      batch.push({x:tip.x,y:tip.y,z:tip.z,sx:radius*(.46+rng()*.23),sy:canopyDepth,sz:radius*(.45+rng()*.22),angle:a,color:salt?0x698061:olive?0x78856a:umbrella?0x4c6943:aleppo?0x5f7854:carob?0x365b3c:fig?0x60814a:arbutus?0x48664a:0x405b37});
     }
    }else if(species==='juniper'){
     const size=1.5+rng()*2.5;batch.push({x,y:y+size*.35,z,sx:size,sy:size*.55,sz:size*.8,angle,color:0x5b7547});
    }else if(species==='oleander'){
     const size=1.6+rng()*1.7;batch.push({x,y:y+size*.65,z,sx:size,sy:size*.9,sz:size*.75,angle,color:0x506c3e});for(let lobe=0;lobe<3;lobe++)batch.push({x:x+(rng()-.5)*size,y:y+size*1.36,z:z+(rng()-.5)*size,sx:size*.36,sy:size*.21,sz:size*.32,angle,color:placed%3===0?0xe4d6c2:placed%3===1?0xc58491:0xb56b81});
    }else if(species==='rosemary'){
     const size=1+rng()*1.6;batch.push({x,y:y+.6,z,sx:size,sy:.65,sz:size*.7,angle,color:placed%5?0x6c8063:0x8b8aa3});
    }else if(species==='mastic'||species==='broom'){
     const size=1.2+rng()*2,bloom=species==='broom';
     batch.push({x,y:y+size*.32,z,sx:size,sy:size*(bloom?.70:.42),sz:size*.72,angle,color:bloom?0x75834a:0x395948});
     if(bloom)for(let spray=0;spray<3;spray++){
      const a=angle+spray*2.39;
      batch.push({x:x+Math.sin(a)*size*.48,y:y+size*(.69+rng()*.19),z:z+Math.cos(a)*size*.43,sx:size*.23,sy:size*.26,sz:size*.21,angle:a,color:spray%2?0xc6a044:0xe4bf57});
     }
    }else if(species==='lavender'){
     for(let lobe=0;lobe<3;lobe++)batch.push({x:x+(rng()-.5)*2,y:y+.6+rng()*.25,z:z+(rng()-.5)*2,sx:.65,sy:.6,sz:.65,angle,color:lobe%2?0x8c799c:0xa191ad});
    }else{
     for(let stem=0;stem<4;stem++)batch.push({x:x+(rng()-.5)*1.6,y,z:z+(rng()-.5)*1.6,sx:.12,sy:1.5+rng()*1.6,sz:.12,angle,color:0x7c9053});
    }
    placed++;
   }counts[d.id][species]=placed;
  }
 }
 const dummy=new T.Object3D(),tint=new T.Color(),detailedCrowns:T.InstancedMesh[]=[];
 for(const [species,instances] of batches){
  if(!instances.length)continue;
  let geo:T.BufferGeometry;
  if(species==='trunk')geo=new T.CylinderGeometry(.49,1,1,6);
  else if(species==='cypress')geo=cypressCrown();
  else if(species==='stone-pine')geo=stonePinePad();
  else if(species==='reed'){geo=new T.ConeGeometry(1,1,4);geo.translate(0,.5,0);}
  else {
   geo=foliateCrown(plantSpecies.indexOf(species)%6,9);
  }
  if(species!=='trunk'&&species!=='reed'){
   const vertices=geo.attributes.position,shades=new Float32Array(vertices.count*3);
   geo.computeBoundingBox();const bounds=geo.boundingBox!;
   for(let i=0;i<vertices.count;i++){
    const height=(vertices.getY(i)-bounds.min.y)/Math.max(.001,bounds.max.y-bounds.min.y);
    const shade=.70+.30*Math.sqrt(height);
    if(species==='stone-pine'){
     shades.set([.49+.57*height,.59+.44*height,.65+.24*height],i*3);
    }else shades.set([shade,shade,shade],i*3);
   }
   geo.setAttribute('color',new T.BufferAttribute(shades,3));
  }
  const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:0xffffff,roughness:1,vertexColors:!!geo.getAttribute('color')}),instances.length);
  const up=new T.Vector3(0,1,0);
  instances.forEach((v,i)=>{dummy.position.set(v.x,v.y,v.z);if(v.axis)dummy.quaternion.setFromUnitVectors(up,v.axis);else dummy.rotation.set(0,v.angle,0);dummy.scale.set(v.sx,v.sy,v.sz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);tint.setHex(v.color).multiplyScalar(.85+(i%9)*.035);mesh.setColorAt(i,tint);});
  mesh.name=`Mediterranean vegetation / ${species}`;mesh.castShadow=species!=='lavender'&&species!=='reed'&&species!=='broom';mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);
  if(species!=='trunk'&&species!=='cypress'&&treeSpecies.has(species))detailedCrowns.push(mesh);
 }
 const updateCanopy=addCanopyDetails(root,detailedCrowns);
 if(updateCanopy)onView?.(updateCanopy);
 return counts;
}
