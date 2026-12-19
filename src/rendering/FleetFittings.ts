import * as T from 'three';

// Airframe coordinates in metres. Measure the actual skin, including dihedral
// and camber, instead of seating fittings on a plane at a fixed height.
const wings:Record<string,[number,number,number,number]>={
 // span station, leading-edge search Z, outboard Z, inspection cover radius
 m5:[4.91,-.71,-.42,.084],s56:[4.38,-1.15,-.82,.085],
 parasol:[4.98,-.73,-.47,.09],fba17:[5.49,-.73,-.48,.105],
 mc72:[3.55,-1.84,-1.52,.067],s6:[3.95,-1.01,-.69,.078],
 gloster6:[3.65,-1.01,-.71,.081],m67:[3.44,-.85,-.79,.071],
};
const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
export function fleetFittings(root:T.Object3D,id:string){
 const profile=wings[id];
 if(!profile)return;
 const [span,z1,,r]=profile;
 const airframe=root.getObjectByName('AirframeNear')??root.getObjectByName('AircraftBody');
 if(!airframe)return;
 const lenses:T.Mesh[]=[],panels:T.Mesh[]=[];
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!(o instanceof T.Mesh)||!(o.material instanceof T.MeshStandardMaterial))return;
  if(/windscreen|glass/i.test(o.material.name))lenses.push(o);
 });
 airframe.traverse(o=>{
  if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&
     /m67 enamel|linen|light grey fabric|lacquer|alloy|metallic skin|cooling skin|radiator|manufactured skin/i.test(o.material.name))panels.push(o);
 });
 const positions:number[]=[],colors:number[]=[],indices:number[]=[];
 const brass=id==='gloster6'||id==='m5'||id==='s56';
 const metal=brass?0xc99b59:0xa4a9aa,edge=0x373836;
 // Sweep a circular section between two fitted points. All parts share a draw.
 function rod(a:T.Vector3,b:T.Vector3,radius:number,color:number,sides=7){
  const dir=b.clone().sub(a).normalize();
  if(!dir.lengthSq())return;
  const u=dir.clone().cross(Math.abs(dir.y)>.91?v(1,0,0):v(0,1,0)).normalize();
  const w=dir.clone().cross(u),c=new T.Color(color);
  const first=positions.length/3;
  for(let i=0;i<sides;i++){
   const angle=i*2*Math.PI/sides;
   for(const p of [a,b]){
    const q=p.clone().addScaledVector(u,radius*Math.cos(angle)).addScaledVector(w,radius*Math.sin(angle));
    positions.push(q.x,q.y,q.z);colors.push(c.r,c.g,c.b);
   }
   const j=first+i*2,k=first+(i+1)%sides*2;
   indices.push(j,k,j+1,j+1,k,k+1);
   if(i>0&&i<sides-1)indices.push(first,k,j,first+1,j+1,k+1);
  }
 }
 // A dark rubber channel under a narrower rolled metal windscreen rim.
 for(const glass of lenses){
  const contour=new T.EdgesGeometry(glass.geometry,58),p=contour.attributes.position;
  for(let i=0;i<p.count;i+=2){
   const a=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(glass.matrixWorld);
   const b=new T.Vector3().fromBufferAttribute(p,i+1).applyMatrix4(glass.matrixWorld);
   if(a.distanceToSquared(b)<.000009)continue;
   rod(a,b,.009,edge);
   const offset=v(0,.005,-.005);
   rod(a.add(offset),b.add(offset),.005,metal);
  }
  contour.dispose();
 }
 const ray=new T.Raycaster();
 const hit=(x:number,z:number)=>{
  ray.set(v(x,4,z),v(0,-1,0));
  return ray.intersectObjects(panels,false)[0]?.point;
 };
 let fitted=0;
 for(const side of [-1,1]){
  const x=side*span;
  const pt=hit(x,z1),fore=hit(x,z1-r),aft=hit(x,z1+r),outer=hit(x+r,z1);
  if(pt&&fore&&aft&&outer){
   const n=v((pt.y-outer.y)/r,1,(fore.y-aft.y)/(2*r)).normalize();
   const at=(height:number)=>pt.clone().addScaledVector(n,height);
   rod(at(-.012),at(.006),r,edge,28);
   rod(at(.005),at(.009),r*.91,metal,28);
   const right=v(1,0,0).addScaledVector(n,-n.x).normalize(),along=right.clone().cross(n);
   for(let i=0;i<6;i++){
    const angle=i*Math.PI/3;
    const centre=at(.008).addScaledVector(right,.72*r*Math.cos(angle)).addScaledVector(along,.72*r*Math.sin(angle));
    rod(centre,centre.clone().addScaledVector(n,.004),.0065,edge);
   }
   rod(at(.011).addScaledVector(right,-.026),at(.011).addScaledVector(right,.026),.004,edge);
   fitted++;
  }

 }
 // Use the same near-detail batch for the radiator, ignition and float fittings.
 const nickel=0xb1b6b4,copper=0xa26037,steel=0x4a5151;
 function pipe(points:T.Vector3[],radius:number,color:number){
  for(let i=1;i<points.length;i++)rod(points[i-1],points[i],radius,color);
 }
 if(id==='m5'){
  for(const x of [-.213,.213])for(const y of [.092,.235]){
   rod(v(x,y,-2.29),v(x,y,-2.265),.009,metal,12);
   rod(v(x-.004,y,-2.265),v(x+.004,y,-2.265),.0014,edge);
  }
  // Horizontal stays crossing the existing vertical radiator matrix.
  for(let j=-4;j<=4;j++){
   const y=1.47+j*.072;
   rod(v(-.235,y,-.78),v(.235,y,-.78),j%2?.003:.005,j%2?steel:0x997955);
  }
  for(const side of [-1,1]){
   const x=side*.252;
   for(let j=-3;j<=3;j++){
    const y=1.47+j*.106;
    rod(v(x,y,-.748),v(x,y,-.784),.012,metal,6);
    rod(v(x-.007,y,-.784),v(x+.007,y,-.784),.002,edge);
   }
   // Return lines run aft from the bottom tank, with compression unions.
   pipe([v(x,1.155,-.743),v(side*.296,1.132,-.65),v(side*.296,1.132,-.29),v(side*.136,1.34,-.19)],.018,copper);
   for(const z of [-.61,-.34])rod(v(side*.296,1.132,z),v(side*.296,1.132,z+.034),.027,metal,6);
  }
 }
 if(id==='s56'||id==='parasol'){
  const centre=v(0,1.97,-1.63);
  for(let j=0;j<5;j++){
   const a=j*Math.PI*.4;
   const at=(r:number,x:number,z:number)=>centre.clone().add(v(r*Math.sin(a)+x*Math.cos(a),r*Math.cos(a)-x*Math.sin(a),z));
   // Insulators and high-tension leads stay behind the propeller plane.
   rod(at(.429,0,-.094),at(.429,0,-.148),.02,0xe6d3af);
   rod(at(.429,0,-.119),at(.429,0,-.14),.026,metal,6);
   pipe([at(.429,0,-.143),at(.403,.018,-.172),at(.31,.035,-.197),at(.134,.048,-.19)],.008,edge);
   rod(at(.134,.048,-.21),at(.134,.048,-.17),.016,copper);
  }
 }
 if(id==='fba17'){
  // Paired coolant rails and individual cylinder unions.
  for(const side of [-1,1]){
   const x=side*.335;
   pipe([v(side*.2,2.08,-.48),v(x,2.12,-.36),v(x,2.155,-.30),v(x,2.155,.38)],.014,copper);
   for(let j=0;j<4;j++){
    const z=-.25+j*.19;
    rod(v(x,2.155,z),v(side*.283,2.118,z),.016,steel);
    rod(v(x,2.155,z-.012),v(x,2.155,z+.012),.022,nickel,6);
   }
  }
 }
 const beam={mc72:1.26358,gloster6:1.16,s6:1.40}[id];
 // Axle ends on the retracted amphibious wheels. The parasol has no wheels.
 if(id==='fba17'||id==='s56'){
  for(const side of [-1,1]){
   const z=id==='fba17'?-1.14:-1.09;
   const hub=(offset:number)=>v(side*(.89+offset),.32,z);
   rod(hub(.054),hub(.075),.076,steel,20);
   rod(hub(.074),hub(.093),.045,nickel,12);
   rod(hub(.092),hub(.101),.026,edge,6);
   // Rolled rim at the ends of the original crossed spokes.
   const radius=(id==='fba17'?.342:.309)-.106;
   const rim=Array.from({length:29},(_,i)=>v(side*.89,.32+radius*Math.sin(i*Math.PI/14),z+radius*Math.cos(i*Math.PI/14)));
   pipe(rim,.012,nickel);
  }
 }
 // Streamlined adjusters follow the bracing lines of each British float bay.
 if(beam&&(id==='s6'||id==='gloster6')){
  const s6=id==='s6',fore=s6?-1.65:-1.53,aft=s6?-.41:-.52;
  for(const side of [-1,1]){
   const front=v(side*beam,-1.086,fore-.38),rear=v(side*beam,-1.086,aft+.65);
   const wingX=s6?4.85*3.24/4.57:4.50*2.99/3.96;
   const stays=[[front,v(side*.27,-.008,aft)],[rear,v(side*.26,-.009,fore)],[front,v(side*wingX,.008,-.87)]];
   for(const [base,anchor] of stays){
    const axis=anchor.clone().sub(base).normalize();
    const along=(d:number)=>base.clone().addScaledVector(axis,d);
    rod(along(.12),along(.245),.016,steel,8);
    for(const d of [.124,.217])rod(along(d),along(d+.021),.02,nickel,6);
   }
  }
 }
 let floatSeats=0;
 if(beam){
  // Probe only the float shells. In particular the MC.72 has a local
  // translation per float while the British exports use airframe coordinates.
  const shells:T.Mesh[]=[];
  root.traverse(o=>{
   if(/stepped.*float/i.test(o.name))o.traverse(child=>{
    if(child instanceof T.Mesh && !shells.includes(child))shells.push(child);
   });
  });
  const deck=(x:number,z:number)=>{
   ray.set(v(x,-.82,z),v(0,-1,0));
   return ray.intersectObjects(shells,false)[0]?.point;
  };
  for(const side of [-1,1]){
   const x=side*beam,z=id==='mc72'?-3.97:id==='s6'?-3.2875:-3.5295;
   const half=id==='mc72'?.068:.071;
   const a=deck(x,z-half),b=deck(x,z+half);
   if(!a||!b)continue;
   // Recessed bow mooring shoe with a raised longitudinal eye.
   for(const foot of [a,b]){
    rod(foot.clone().add(v(0,-.018,0)),foot.clone().add(v(0,.008,0)),.043,steel,14);
    if(id==='mc72')rod(foot,foot.clone().add(v(0,.046,0)),.013,nickel);
   }
   // British models already have a curved eye between the two shoes.
   if(id==='mc72')rod(a.clone().add(v(0,.046,0)),b.clone().add(v(0,.046,0)),.013,nickel);
   floatSeats++;
   // A curved service band wraps around the deck shoulders aft of the struts.
   const bandZ=id==='mc72'?.94:.76;
   const band:T.Vector3[]=[];
   for(let i=-8;i<=8;i++){
    const p=deck(x+.031*i,bandZ);
    if(!p)continue;
    band.push(p);
    if(i%4===0)rod(p.clone().add(v(0,-.009,0)),p.clone().add(v(0,.012,0)),.012,nickel,6);
   }
   pipe(band,.008,steel);
  }
 }
 if(!positions.length)return;
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 g.setIndex(indices);g.computeVertexNormals();
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:.64,roughness:.36}));
 mesh.name='Fitted rim and wing hardware';mesh.userData.wingSeats=fitted;mesh.userData.floatSeats=floatSeats;
 mesh.receiveShadow=true;
 (root.getObjectByName('CloseFittings')??root.getObjectByName('Fitted_airframe_surfaces')??root).add(mesh);
 return mesh;
}
