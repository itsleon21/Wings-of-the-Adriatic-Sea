import * as T from 'three';
import {allLandforms,terrainHeight} from '../world/WorldConfig.ts';
import {buildHarborBoat} from '../world/VesselModel.ts';
/** Fixed open-water location 3–5 km north of the lighthouse, clear of all island collision terrain. */
export function rescueBoatPosition(){
 const d=allLandforms.find(i=>i.id==='lighthouse')!;
 for(const distance of [4000,3750,3500,3250,3000,4250,4500,4750,5000]){
  for(const dx of [0,90,-90,180,-180]){
   const x=d.x+dx,z=d.z-distance;
   const clear=allLandforms.every(land=>[-75,0,75].every(side=>[-160,0,160].every(along=>terrainHeight(land,x+side,z+along)<-3)));
   if(clear)return new T.Vector3(x,0,z);
  }
 }
 throw new Error('No safe rescue boat position 3–5 km north of lighthouse');
}
export class RescueBoat{
 readonly root=new T.Group();readonly boat=buildHarborBoat(2);
 readonly marker:T.Mesh<T.ShapeGeometry,T.MeshBasicMaterial>;
 private time=0;
 constructor(){
  this.root.name='Lighthouse rescue / persistent vessel';this.root.position.copy(rescueBoatPosition());
  this.boat.scale.setScalar(1.6*1.05);this.root.add(this.boat);
  const shape=new T.Shape();shape.moveTo(0,-4);shape.lineTo(3,2);shape.lineTo(-3,2);shape.closePath();
  this.marker=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({color:0xffdb38,transparent:true,opacity:1,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
  this.marker.name='Rescue / flashing triangle';this.marker.position.y=15;this.marker.visible=false;this.root.add(this.marker);
 }
 update(dt:number,searching:boolean,camera:T.Camera){this.time+=dt;this.boat.position.y=.105*Math.sin(this.time*.88);this.boat.rotation.z=.014*Math.sin(this.time*.74);
  this.marker.visible=searching;this.marker.position.y=15+Math.sin(this.time*2.7)*1.3;this.marker.quaternion.copy(camera.quaternion);this.marker.material.opacity=.35+.65*(.5+.5*Math.sin(this.time*6));
 }
}
