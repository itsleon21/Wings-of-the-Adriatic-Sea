import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** Small asymmetric canopy for instancing. Rounded lobes have distinct
 * openings and tapered edges instead of the outline of a scaled sphere. */
export function foliateCrown(style:number,resolution=10){
 const pieces:T.BufferGeometry[]=[];
 const lobes=3+style%3;
 for(let k=0;k<=lobes;k++){
  const crown=new T.SphereGeometry(1,Math.max(5,resolution-4),Math.max(3,Math.floor(resolution*.43))),points=crown.attributes.position;
  const angle=k*2.39996+style*.91,outer=k>0;
  const radius=outer?.46+.10*Math.cos(angle):.64;
  const reach=outer?.47+.13*Math.sin(k*1.9+style):0;
  const lift=outer?.27*Math.sin(angle*1.6):.12;
  for(let i=0;i<points.count;i++){
   const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
   const tip=1+.17*Math.sin(x*4+y*3+angle)*Math.cos(z*4-y*2);
   points.setXYZ(i,reach*Math.cos(angle)+x*radius*tip+.10*y,
    lift+y*radius*(style===3?.75:1.08)*tip,reach*Math.sin(angle)+z*radius*tip);
  }
  crown.computeVertexNormals();pieces.push(crown);
 }
 const geometry=mergeGeometries(pieces,false)!;pieces.forEach(piece=>piece.dispose());
 return geometry;
}

/** One branch pad of a stone pine: scalloped rim, vaulted top and open underside. */
export function stonePinePad(){
 const geometry=new T.SphereGeometry(1,16,6),positions=geometry.attributes.position;
 for(let i=0;i<positions.count;i++){
  const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
  const angle=Math.atan2(z,x),rim=Math.hypot(x,z);
  const scallop=1+rim*(.16*Math.cos(5*angle+.4)+.08*Math.sin(3*angle));
  const underside=y<0?y*(.34+.16*Math.cos(3*angle)*rim):y;
  positions.setXYZ(i,x*scallop+.12*y,underside+.12*x,z*scallop);
 }
 geometry.computeVertexNormals();
 // Broken spreading fans instead of a single disc. All are part of the same instance.
 const pads:T.BufferGeometry[]=[geometry];
 for(let i=0;i<7;i++){
  const a=i*2.39996,r=.72+.10*Math.sin(7*a);
  const fan=new T.IcosahedronGeometry(1,0);
  fan.scale(.42+.09*Math.cos(i),.46+.19*Math.sin(i*4),.35);
  fan.rotateY(-a).translate(r*Math.cos(a),.26+.29*Math.sin(i*3.8),r*Math.sin(a));
  pads.push(fan);
 }
 const indexed=pads.map(g=>g.index?g.toNonIndexed():g);
 const merged=mergeGeometries(indexed,false)!;
 geometry.dispose();indexed.forEach(g=>g.dispose());
 return merged;
}

/** Rooted at y=0; longitudinal sprays taper into one slightly leaning leader. */
export function cypressCrown(segments=14){
 const profile=[[0,0],[.43,.035],[.76,.12],[.71,.15],[.97,.24],[.87,.28],[1,.38],[.86,.42],[.95,.49],[.77,.55],[.85,.62],[.67,.68],[.69,.74],[.48,.80],[.49,.85],[.29,.89],[.32,.92],[.12,.97],[0,1]];
 const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),segments),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x);
  const fold=1+.16*Math.sin(a*5+y*8)+.11*Math.cos(a*3-y*15)+.06*Math.sin(a*7+y*22);
  const tier=.023*Math.sin(a*3+y*13)*Math.sin(y*Math.PI);
  p.setXYZ(i,x*fold+.16*y*y,y+tier,z*fold-.05*y);
 }
 g.computeVertexNormals();
 const sprays:T.BufferGeometry[]=[g];
 for(let j=0;j<19;j++){
  const y=.12+j*.041,a=j*2.4;
  const radius=Math.min(.83,.23+2.45*y,(1-y)*1.27);
  const spray=new T.SphereGeometry(1,5,3);
  spray.scale(.34*radius,.105,.42*radius).rotateZ(-.045).rotateY(-a);
  spray.translate(.86*radius*Math.cos(a)+.16*y*y,y,.86*radius*Math.sin(a));
  sprays.push(spray);
 }
 const merged=mergeGeometries(sprays,false)!;
 sprays.forEach(piece=>piece.dispose());
 return merged;
}
