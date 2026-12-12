import * as T from 'three';
import {islands,random,terrainHeight,covePoint} from './WorldConfig.ts';
import {inTakeoffChannel} from './IslandDetails.ts';
import {limestoneGeometry} from './LimestoneGeometry.ts';
/** Coarse silhouette chips sit partly embedded in the cliff; never a second terrain sheet. */
export class CoastalDetail{
 readonly root=new T.Group();private batches:{mesh:T.InstancedMesh;x:number;z:number}[]=[];
 constructor(blockers:T.Box3[],occupied:(x:number,z:number,padding:number)=>boolean){
  const geometry=limestoneGeometry(),distantGeometry=limestoneGeometry(7231,true),material=new T.MeshStandardMaterial({color:0xffffff,roughness:.93}),dummy=new T.Object3D(),tint=new T.Color();material.userData.coastalRock=true;
  for(const d of islands){
   if(d.id==='coral')continue;const mesh=new T.InstancedMesh(d.id==='harbor'?geometry:distantGeometry,material,150),rng=random(d.seed+1901);let count=0;
   for(let attempt=0;attempt<6000&&count<150;attempt++){
    const px=d.x+(rng()-.5)*d.rx*2.1,pz=d.z+(rng()-.5)*d.rz*2.1;
    const {x,z}=d.id==='cove'?covePoint(d,px,pz):{x:px,z:pz},h=terrainHeight(d,x,z);
    if((d.id==='cove'&&px>d.x+100&&Math.abs(pz-d.z+55)<90)||h<2||h>d.height*.85||inTakeoffChannel(d,x,z,35)||occupied(x,z,7))continue;
    const dx=(terrainHeight(d,x+2,z)-terrainHeight(d,x-2,z))/4,dz=(terrainHeight(d,x,z+2)-terrainHeight(d,x,z-2))/4;
    const slope=Math.hypot(dx,dz);
    if(slope<.5||slope>4)continue;
    const radius=d.id==='lighthouse'?3.6+rng()**2*9:d.id==='harbor'?4+rng()*8:1+rng()*2.8,vertical=radius*(.34+rng()*.38);
    if(inTakeoffChannel(d,x,z,radius+35)||occupied(x,z,radius+3))continue;
    dummy.position.set(x,h-vertical*(.45+.09*Math.min(2,slope)),z);
    dummy.rotation.set(-Math.atan(slope)*.65+(rng()-.5)*.16,Math.atan2(dx,dz)+(rng()-.5)*.59,(rng()-.5)*.16,'YXZ');
    dummy.scale.set(radius,vertical,radius*(.45+rng()*.34));dummy.updateMatrix();mesh.setMatrixAt(count,dummy.matrix);
    tint.setHSL(.12+rng()*.022,.055+rng()*.085,.22+rng()*.14);mesh.setColorAt(count++,tint);
    blockers.push((mesh.geometry.boundingBox??(mesh.geometry.computeBoundingBox(),mesh.geometry.boundingBox!)).clone().applyMatrix4(dummy.matrix));
   }
   mesh.count=count;mesh.name=`${d.id} / embedded limestone talus`;mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();this.root.add(mesh);this.batches.push({mesh,x:d.x,z:d.z});
  }
 }
 updateView(p:T.Vector3){for(const b of this.batches)b.mesh.visible=Math.hypot(p.x-b.x,p.z-b.z)<1800;}
}
