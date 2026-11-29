import * as T from 'three';
import {profile, d, stationZ, lineY, breadth, mc72FloatHalfSpan} from './MC72Dimensions.ts';

type Point = [number, number, number];
function patch(rows: Point[][], material: T.Material, reverse=false) {
  const geometry = new T.BufferGeometry(), triangles: number[] = [];
  const count = rows[0].length;
  for (let r=1; r<rows.length; r++) for (let c=1; c<count; c++) {
    const a=(r-1)*count+c-1, b=a+count, e=b+1, f=a+1;
    triangles.push(...(reverse ? [a,e,b,a,f,e] : [a,b,e,a,e,f]));
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return new T.Mesh(geometry,material);
}

// Lower-detail/loading silhouette uses the same measured stations as the GLB.
export function mc72Preview(paint: T.Material, underside: T.Material, dark: T.Material) {
  const group = new T.Group();
  const angles = Array.from({length:25},(_,i) => i*Math.PI/12);
  const shell = profile.stations.map(([s,crown,keel,w,shoulder,spine,cut,sill]) => {
    const front = T.MathUtils.clamp((825-s)/165,0,1), power = 1-.26*front;
    const opening = Math.asin((cut/w)**(1/power));
    const upper = (c:number) => lineY(shoulder)+(lineY(crown+spine)-lineY(shoulder))*c**(.93-.27*front)+spine*d.heightScale*c**10;
    const correction = cut ? lineY(sill)-upper(Math.cos(opening)) : 0;
    return angles.map(a => {
      const t = opening+a*(1-opening/Math.PI), c=Math.cos(t), sn=Math.sin(t);
      const h=c>=0 ? upper(c)+correction*(c/Math.cos(opening))**3 : lineY(shoulder)-(lineY(shoulder)-lineY(keel))*(-c)**1.04;
      return [breadth(w)*Math.sign(sn)*Math.abs(sn)**power,h,stationZ(s)] as Point;
    });
  });
  group.add(patch(shell,paint));
  const well = new T.Mesh(new T.SphereGeometry(1,16,8),dark);
  well.scale.set(.21,.075,.24);well.position.set(0,.24,stationZ(780));group.add(well);
  for (const side of [-1,1]) {
    for (const [plan,level,thickness] of [[profile.wingPlan,313,.055],[profile.tailPlan,226,.033]] as const) {
      const rows=plan.map(([span,front,aft]) => angles.map(a => {
        const chord=(1-Math.cos(a))*.5;
        return [side*breadth(span),lineY(level)+Math.sin(a)*thickness*(stationZ(aft)-stationZ(front)),stationZ(front+chord*(aft-front))] as Point;
      }));
      group.add(patch(rows,paint,side>0));
    }
    group.add(patch(profile.finSide.map(([line,front,aft]) => [
      [side*.013,lineY(line),stationZ(front)], [side*.013,lineY(line),stationZ(aft)]
    ]),paint,side>0));
    const hull=profile.floatStations.map(([s,w,deck,chine,keel]) => {
      const zz=-4.74+(s-20)*(stationZ(1034)+4.74)/1014;
      const yw=(line:number) => -1.14+(454-line)*.00498;
      const xx=side*mc72FloatHalfSpan;
      return [[xx,yw(deck),zz],[xx+breadth(w)*.85,yw(deck)*.83+yw(chine)*.17,zz],
        [xx+breadth(w)*.92,yw(chine),zz],[xx,yw(keel),zz],[xx-breadth(w)*.92,yw(chine),zz],
        [xx-breadth(w)*.85,yw(deck)*.83+yw(chine)*.17,zz],[xx,yw(deck),zz]] as Point[];
    });
    group.add(patch(hull.map(row=>row.slice(2,5)),underside),
              patch(hull.map(row=>[...row.slice(4,6),...row.slice(0,3)]),paint));
    for (const [foot,root] of [[-2.68,372],[stationZ(633),628]]) {
      group.add(patch([[side*mc72FloatHalfSpan,-1.14,foot],[side*.23,lineY(299),stationZ(root)]].map(([x,h,zz]) =>
        angles.map(a => [x+.036*Math.sin(a),h,zz+.165*Math.cos(a)] as Point)),paint,true));
    }
  }
  const props = [136,168].map((s,i) => {
    const pivot=new T.Group();
    pivot.position.set(0,d.shaftY,stationZ(s));
    pivot.userData.rotation_direction=i===0?1:-1;
    const blade=new T.Mesh(new T.SphereGeometry(1,10,8),dark);
    blade.scale.set(.071,1.25,.019);
    blade.rotation.z=T.MathUtils.degToRad(i===0?-7:14);
    pivot.add(blade);group.add(pivot);
    return pivot;
  });
  const spinner = patch([[82,.002],[108,.105],[138,.155],[167,.203],[179,.229]].map(([s,r]) =>
    angles.map(a => [r*Math.sin(a),d.shaftY+r*Math.cos(a),stationZ(s)] as Point)),underside);
  group.add(spinner);
  return {group,props};
}
