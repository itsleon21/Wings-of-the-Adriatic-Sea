import {islandDay} from './IslandDay.ts';
import {addPineCliffs} from './PineCliffs.ts';
import {addPineRuins,pineRuinClearance} from './PineRuins.ts';
import type {PropellerLight} from '../aircraft/PropellerDisc.ts';
import {aircraftReflectionStrength} from '../rendering/AircraftSurface.ts';
import {TrafficWake} from './TrafficWake.ts';
import {TouringAircraft} from './TouringAircraft.ts';
import {buildLighthouseTrail,lighthouseTrail,lighthouseTrailClearance,lighthouseCottageOffset} from './LighthouseTrail.ts';
import {addNorthernHinterland,addNorthCoastDetails} from './NorthCoastDetails.ts';
import {harborPoint} from './WorldConfig.ts';
import {CoastalLandmarks} from './CoastalLandmarks.ts';
import {coastalLandmarkOccupied} from './CoastalLandmarkSites.ts';
import {lighthouseArchitecture,lighthouseCottageFoundation} from './LighthouseArchitecture.ts';
import {CoralBonfire,inCoralClearing} from './CoralBonfire.ts';
import {CoveCamp} from './CoveCamp.ts';
import {GardenHotel} from './GardenHotel.ts';
import {TownHarborLights} from './TownHarborLights.ts';
import {inTownHarborApproach} from './IslandDetails.ts';
import {IslandIdentity} from './IslandIdentity.ts';
import {offshoreVesselScale,setVesselPose} from './VesselModel.ts';
import {distantIslandGeometry} from './SmallIslands.ts';
import {SeaTraffic} from './SeaTraffic.ts';
import * as T from 'three';
import {Church} from './Church.ts';
import {churchSite} from './ChurchSite.ts';
import {Moorings,mooringSites,inCoralReefApproach} from './Moorings.ts';
import {LighthouseBeacon} from './LighthouseBeacon.ts';
import {CoastalDetail} from './CoastalDetail.ts';
import {Seabirds} from './Seabirds.ts';
import { islands,northCoast,allLandforms,terrainHeight,random,terrainRadii,townLocal,townPoint,covePoint,terrainSegments,pineGrove } from './WorldConfig.ts';
import type { IslandDefinition } from './WorldConfig.ts';
import {buildCoveArch,insideCoveArch,addCoveLandmarks} from './CoveIsland.ts';
import {addCoralBiome,addCoralReefLinks,addOutpostIslands} from './ArchipelagoDetails.ts';
import {groveShade,valleyShade} from '../rendering/GroveShade.ts';
import {foliageTime} from './FoliageDetail.ts';
import {addMediterraneanPlants} from './MediterraneanPlants.ts';
import {WaterInteraction} from './WaterInteraction.ts';
import type {WaterMotion} from './WaterInteraction.ts';
import { Ocean } from './Ocean.ts';
import {loadEnvironmentKit} from './EnvironmentKit.ts';
import {addIslandDetails,waterfrontPoint,inTakeoffChannel} from './IslandDetails.ts';
import {buildSettlementLayout,layoutOccupied} from './SettlementLayout.ts';
import {SettlementRenderer} from './SettlementRenderer.ts';
import {terrainSurfaceHeight} from './TerrainSurface.ts';
import {TerrainMeshLod} from './TerrainMeshLod.ts';
import {HarborObstacles} from './HarborObstacles.ts';
import {harborGroundCover,townGroundCover} from './HarborRelief.ts';
import {HarborWindsock} from './HarborWindsock.ts';
export class World {
 get hotelFerry(){return this.traffic.root.getObjectByName('harbor ↔ hotel / ferry');}
 nearbyHarborHorn(position:T.Vector3){
  let nearest:T.Object3D|undefined,best=650**2;
  for(const boat of [...this.traffic.root.children,...this.boats]){
   if(!boat.visible||boat.userData.vesselKind==='sailing')continue;
   const distance=boat.position.distanceToSquared(position);
   if(distance>=best)continue;
   if(!mooringSites.some(site=>site.id!=='cove'&&Math.hypot(boat.position.x-site.x,boat.position.z-site.z)<460))continue;
   nearest=boat;best=distance;
  }
  let source=nearest&&{position:nearest.position,ferry:nearest.userData.vesselKind==='ferry'};
  for(const berth of this.hotel.activeVisitorBerths){
   const distance=berth.distanceToSquared(position);
   if(distance<best){best=distance;source={position:berth,ferry:false};}
  }
  return source;
 }
 get touringAircraftOnChart(){return this.touring.chart;}
 get escortService(){return this.touring.escortService;}
 get escortBoat(){return this.touring.escortBoat;}
 setAircraftLight(night:number,celestialLight:number,rain:number,light:PropellerLight){
  for(const [index,lamp] of this.townHarborLights.activeLights.entries()){
   const {x,y,z}=lamp.position;
   light.lamps[index].set(x,y,z,Math.min(.75,lamp.intensity/64));
  }
  const beacon=this.beacon.root.position;
  light.beacon.set(beacon.x,beacon.y,beacon.z,T.MathUtils.smoothstep(night,.15,.75)*.85);
  light.beam.copy(this.beacon.beamDirection);
  this.touring.tailNight.value=T.MathUtils.smoothstep(night,.035,.79);
  this.touring.skySpecular.value=aircraftReflectionStrength(night,celestialLight,rain);
  this.touring.setPropellerLight(light);
  this.hotel.mooredAircraft.setPropellerLight(light);
  this.hotel.mooredAircraft.setNightness(night,celestialLight,rain);
 }
 private landmarks:CoastalLandmarks;private camp=new CoveCamp();private coralFire=new CoralBonfire();private hotel:GardenHotel;private townHarborLights=new TownHarborLights();private traffic:SeaTraffic;private touring=new TouringAircraft();private outpostWindows:T.MeshStandardMaterial[]=[];readonly moorings:Moorings;private churches:Church[]=[];private beacon=new LighthouseBeacon();
 readonly root=new T.Group(); readonly ocean=new Ocean();private trafficWake=new TrafficWake(this.ocean);private waterInteraction=new WaterInteraction(this.ocean);
 private settlements:SettlementRenderer[]=[];private coastalDetail:CoastalDetail;private birds=new Seabirds();
 private shades=new Map(islands.map(d=>[d.id,groveShade(d)]));
 private terrainLevels:TerrainMeshLod[]=[];
 private coralLeaves?:(eye:T.Vector3)=>void;
 private updateCanopy?:(position:T.Vector3,scale?:number)=>void;
 private layouts=new Map(islands.map(d=>[d.id,buildSettlementLayout(d)]));
 private churchSites=islands.filter(d=>d.id==='harbor'||d.id==='town').map(churchSite);
 private lighthouseIsland=islands.find(d=>d.id==='lighthouse')!;
 private lighthouseJetty=mooringSites.find(m=>m.id==='lighthouse')!;
 private lighthousePath=lighthouseTrail(this.lighthouseIsland,this.lighthouseJetty);
 private pineIsland=islands.find(d=>d.id==='pine')!;
 private occupied=(x:number,z:number,padding=0)=>pineRuinClearance(this.pineIsland,x,z,padding)||inCoralClearing(x,z,padding)||lighthouseTrailClearance(this.lighthouseIsland,this.lighthousePath,x,z,padding)||coastalLandmarkOccupied(x,z,padding)||[...this.layouts.values()].some(layout=>layoutOccupied(layout,x,z,padding))||this.churchSites.some(p=>Math.hypot(x-p.x,z-p.z)<36+padding);
 private channelMarkers:T.Mesh[]=[];private rocks:T.InstancedMesh[]=[];private boats:T.Group[]=[];assetStatus='程序场景';
 private boatClock?:number;private boatDayOffset=0;
 private trafficHour=12;
 private millTime=0;
 private sailingBoat?:T.Group;private sailingBounds=new T.Box3();private sailingLocalBounds=new T.Box3();
 private obstacles:HarborObstacles;
 private collisionDirection=new T.Vector3();private collisionRay=new T.Ray();
 private blockers:T.Box3[]=[]; private time=0;
 private windsock=new HarborWindsock(this.blockers);
 setFront(cell:import('../rendering/WeatherConfig.ts').RainCell|undefined,escort:boolean,bands:readonly import('../rendering/WeatherConfig.ts').RainCell[]=[]){
  this.traffic.bands=this.touring.bands=bands;
  this.traffic.front=cell;
  this.touring.front=cell;
  this.touring.escortActive=escort;
 }
 updateWind(dt:number,speed:number){this.windsock.update(dt,speed);this.traffic.setWind(speed);}
 constructor(raceIslands:readonly IslandDefinition[]=[]){
  this.traffic=new SeaTraffic(raceIslands.length>0);
  this.traffic.addRaceSpectators(raceIslands);
  this.landmarks=new CoastalLandmarks(this.blockers);this.root.add(this.landmarks.root);this.hotel=new GardenHotel(this.blockers);this.traffic.reserveBerths(this.hotel.visitorBerths);this.root.add(this.hotel.root,this.camp.root,this.coralFire.root);
  this.ocean.excludeFromReflection(this.waterInteraction.root);
  this.root.add(this.ocean.mesh,this.trafficWake.mesh,this.waterInteraction.root,this.traffic.root,this.touring.root);this.blockers.push(...this.traffic.bounds);
  this.root.add(this.windsock.root);
  for(const d of islands){this.terrain(d);this.vegetation(d);if(d.id==='harbor'||d.id==='town')this.settlement(d);if(d.id==='lighthouse')this.lighthouse(d);}
  const pine=islands.find(d=>d.id==='pine')!;
  addPineRuins(this.root,pine,this.blockers);
  addPineCliffs(this.root,pine,this.blockers);
  this.terrain(northCoast);addNorthernHinterland(this.root);addNorthCoastDetails(this.root);
  addOutpostIslands(this.root,this.blockers);addMediterraneanPlants(this.root,this.occupied,update=>this.updateCanopy=update,(close,far)=>this.ocean.registerGrove(close,far),(id,x,z,r,tall)=>this.shades.get(id)?.stamp(x,z,r,tall),this.layouts);this.arch();this.buoys();this.distantIslands();addIslandDetails(this.root,this.blockers,this.occupied);this.coastalDetail=new CoastalDetail(this.blockers,this.occupied);this.root.add(this.coastalDetail.root,this.birds.mesh);
  const boat=this.traffic.buildOffshoreFishingBoat();
  boat.name='Harbor / offshore fishing boat';
  boat.userData.waterline=0;
  this.sailingLocalBounds.setFromObject(boat);
  boat.scale.setScalar(1.05*offshoreVesselScale);
  this.root.add(boat);this.boats.push(boat);this.sailingBoat=boat;
  this.blockers.push(this.sailingBounds);this.updateSailingBoat();
  const townPier=mooringSites.find(site=>site.id==='town')!;
  this.ocean.setTownPier(townPier.shoreX,townPier.shoreZ,townPier.dx,townPier.dz,townPier.length);
  this.moorings=new Moorings(this.blockers);this.blockers.push(...this.townHarborLights.bounds);this.ocean.setHarborLights(this.townHarborLights.waterLights,this.moorings.waterLights);this.root.add(this.townHarborLights.root,this.moorings.root,this.beacon.root,new IslandIdentity().root);this.root.traverse(o=>{if(o instanceof T.Mesh&&o.userData.nightWindow)this.outpostWindows.push(o.material as T.MeshStandardMaterial);});

  this.obstacles=new HarborObstacles(this.blockers,[...this.traffic.bounds,this.sailingBounds]);
 }
 private terrain(d:IslandDefinition){
  const {rx,rz}=terrainRadii(d),sizeX=rx*2.25,sizeZ=rz*2.25,n=terrainSegments(d),geo=new T.PlaneGeometry(sizeX,sizeZ,n,n);geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){const x=pos.getX(i)+d.x,z=pos.getZ(i)+d.z;pos.setY(i,terrainHeight(d,x,z));}
  if(d.id==='harbor'||d.id==='town'||d.id==='pine'){
   const cover=new Float32Array(pos.count*3);
   for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    const local=d.id==='town'?townLocal(d,x+d.x,z+d.z):undefined;
    const zone=d.id==='pine'?{grove:pineGrove(z,-x),limestone:Math.max(.25,.92-pineGrove(z,-x)*.7),orchard:0}:local?townGroundCover(d.x-local.x,d.z-local.z):harborGroundCover(z,-x);
    cover.set([zone.grove,zone.limestone,zone.orchard],i*3);
   }
   geo.setAttribute('groundCover',new T.BufferAttribute(cover,3));
  }
  geo.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:false});
  geo.setAttribute('valleyLight',valleyShade(pos,n));
  const shade=this.shades.get(d.id);
  if(shade){
   material.userData.grove=shade;
   material.addEventListener('dispose',()=>shade.texture.dispose());
  }
  material.userData.terrainBiome=d.id==='lighthouse'?'headland':d.id==='north-coast'?'north-coast':d.id==='coral'?'sand':d.id==='pine'?'pine':geo.hasAttribute('groundCover')?'harbor':'limestone';
  const mesh=new T.Mesh(geo,material);mesh.position.set(d.x,0,d.z);mesh.name=`${d.name} / continuous limestone terrain`;mesh.receiveShadow=mesh.castShadow=true;this.root.add(mesh);
  this.terrainLevels.push(new TerrainMeshLod(mesh,n));
 }
 private vegetation(d:IslandDefinition){
  if(d.id==='coral'){this.coralLeaves=addCoralBiome(this.root,d);addCoralReefLinks(this.root,d,this.blockers);}
  this.coastalRocks(d);
 }
 private coastalRocks(d:IslandDefinition){
  const rng=random(d.seed+57),dummy=new T.Object3D();
  const rockCount=d.id==='harbor'?36:d.id==='pine'?36:d.id==='lighthouse'?46:d.id==='coral'?100:110,rocks=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({color:0xaaa58f,flatShading:true,roughness:.95}),rockCount);
  let rockPlaced=0;
  // Broken limestone fingers at the shore. Keep clear gaps between groups
  // and leave the hotel, navigation approaches and dock exclusions alone.
  const outcrops=Array.from({length:d.id==='coral'?14:d.id==='lighthouse'?8:21},
   ()=>({angle:rng()*Math.PI*2,span:.02+rng()*.115,dip:rng()*.8,scale:.7+rng()*.55}));
  for(let attempt=0;rockPlaced<rockCount&&attempt<rockCount*8;attempt++){
   const spur=outcrops[attempt%outcrops.length],offset=rng()-.5;
   const a=spur.angle+offset*spur.span*2;
   const r=d.id==='coral'?.64+spur.dip*.42+rng()*.12:.948+Math.abs(offset)*.13+rng()*.073;
   const x=d.x+Math.cos(a)*d.rx*r,z=d.z+Math.sin(a)*d.rz*r;
   const p=d.id==='town'?townPoint(d,x,z):d.id==='cove'?covePoint(d,x,z):{x,z},h=terrainHeight(d,p.x,p.z);
   if(d.id==='pine'&&(Math.cos(a*2+.67)<.43||z>d.z&&Math.abs(x-d.x)<180))continue;
   if(d.id==='harbor'&&harborGroundCover(z-d.z,d.x-x).limestone<.45)continue;
   if(d.id==='coral'&&(inCoralReefApproach(x,z)||inCoralClearing(x,z,6)))continue;
   if(d.id==='lighthouse'&&lighthouseTrailClearance(d,this.lighthousePath,p.x,p.z,18)||inTownHarborApproach(d,p.x,p.z,25)||inTakeoffChannel(d,x,z,45)||(d.id==='cove'&&x>d.x+130&&Math.abs(z-d.z+55)<85)||h>-.5)continue;
   const small=d.id==='coral',sx=(small?2:3)+rng()*(small?5:9),sy=(small?2:3)+rng()*(small?6:11),sz=(small?2:3)+rng()*(small?5:9);
   const factor=Math.min(1,spur.scale*(1.-Math.abs(offset)*.84));
   dummy.position.set(p.x,Math.max(-2,h-1),p.z);
   dummy.rotation.set(spur.dip*.47,spur.angle+offset*.55,offset*.32);
   dummy.scale.set(sx*factor,sy*factor,sz*factor);dummy.updateMatrix();rocks.setMatrixAt(rockPlaced,dummy.matrix);
   rocks.setColorAt(rockPlaced,new T.Color().setRGB(1,.966,.92).multiplyScalar(.76+rng()*.37));
   this.blockers.push(new T.Box3(new T.Vector3(p.x-sx*factor*.72,dummy.position.y-sy*factor*.65,p.z-sz*factor*.72),new T.Vector3(p.x+sx*factor*.72,dummy.position.y+sy*factor*.75,p.z+sz*factor*.72)));rockPlaced++;
  }
  rocks.count=rockPlaced;rocks.name=`${d.name} / exposed coastal rocks`;rocks.receiveShadow=true;this.root.add(rocks);this.rocks.push(rocks);
 }
 private mesh(geo:T.BufferGeometry,color:number,x:number,y:number,z:number){const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.85}));mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;this.root.add(mesh);return mesh;}
 private settlement(d:IslandDefinition){
  const settlement=new SettlementRenderer(d,this.layouts.get(d.id)!,this.blockers);this.settlements.push(settlement);this.root.add(settlement.root);this.ocean.registerSettlement(settlement.root);
  const church=new Church(d,this.blockers);this.churches.push(church);this.root.add(church.root);
  // Three basin vessels per public harbour are managed by SeaTraffic.

 }
 private lighthouse(d:IslandDefinition){
  this.root.add(lighthouseArchitecture(d),buildLighthouseTrail(d,this.lighthousePath,this.lighthouseJetty));
  const h=terrainHeight(d,d.x,d.z);
  this.blockers.push(new T.Box3(new T.Vector3(d.x-12,h,d.z-12),new T.Vector3(d.x+12,h+79,d.z+12)));
  const x=d.x+lighthouseCottageOffset.x,z=d.z+lighthouseCottageOffset.z,{floor,bottom}=lighthouseCottageFoundation(d);
  this.blockers.push(new T.Box3(new T.Vector3(x-12,bottom,z-10),new T.Vector3(x+12,floor+21,z+10)));
 }
 private arch(){this.root.add(buildCoveArch(islands[3]));addCoveLandmarks(this.root,islands[3],this.blockers);}
 private buoys(){const d=islands[0];for(let i=0;i<8;i++){const {x,z}=harborPoint(d,d.x+i*54,d.z+610);this.channelMarkers.push(this.mesh(new T.ConeGeometry(1.8,3.5,8),i%2?0xd6bb69:0xb44e36,x,1.5,z));}}
 private distantIslands(){const rng=random(8921);for(let i=0;i<12;i++){let x=0,z=0;while(Math.hypot(x,z)<8500){x=(rng()-.5)*28000;z=(rng()-.5)*28000;}const m=this.mesh(distantIslandGeometry(8921+i*67),0x71928b,x,-25,z);m.scale.set(240+rng()*400,45+rng()*55,180+rng()*240);m.rotation.y=rng()*Math.PI;}}
 async loadAssets(){
  const aircraftAssets=Promise.all([
   this.touring.load().catch(error=>console.error("Touring aircraft assets",error)),
   this.hotel.mooredAircraft.load(),
  ]);
  try{const kit=await loadEnvironmentKit(),material=new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
   const buildings=material.clone();
   buildings.name='Limestone, plaster, joinery and terracotta';
   Object.assign(buildings.userData,{architecture:true,architectureAO:true,buildingSurface:true});
   for(const settlement of this.settlements)settlement.loadKit(kit,buildings);
   const rock=kit.get('CoastalRock');if(rock)for(const mesh of this.rocks){mesh.geometry=rock;const stone=material.clone();stone.userData.coastalRock=true;mesh.material=stone;mesh.computeBoundingSphere();}

   const warehouse=kit.get('Warehouse');if(warehouse)for(const d of islands.slice(0,2))for(const side of [-1,1]){const p=waterfrontPoint(d,side<0?-2.80:-.34,40),x=p.x,z=p.z,h=terrainHeight(d,x,z),mesh=new T.Mesh(warehouse,buildings);mesh.position.set(x,h,z);mesh.rotation.y=Math.atan2(-p.nx,-p.nz);mesh.castShadow=mesh.receiveShadow=true;this.root.add(mesh);this.blockers.push(new T.Box3(new T.Vector3(x-13,h,z-8),new T.Vector3(x+13,h+15,z+8)));}
   this.assetStatus='石灰岩海岸 · 曲线港镇 · Blender 模块';
  }catch{this.assetStatus='程序场景（精细资产未加载）';}
  await aircraftAssets;
 }
 streetView(id:string,churchView=false){if(churchView){const church=this.churches.find(c=>c.root.name.startsWith(id+' /'));if(church){const root=church.root;return{position:new T.Vector3(-42,25,65).applyQuaternion(root.quaternion).add(root.position),target:root.position.clone().add(new T.Vector3(0,15,0))};}}const p=this.layouts.get(id)?.houses.find(p=>p.district==='waterfront'&&p.kind==='HouseArcade')??this.layouts.get(id)?.houses.find(p=>p.district==='waterfront');if(!p)return;
  const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=-18,dz=p.depth*.53+27;
  return{position:new T.Vector3(p.x+dx*c+dz*s,p.ground+7,p.z-dx*s+dz*c),target:new T.Vector3(p.x,p.ground+5,p.z)};
 }
 private updateSailingBoat(){
  const boat=this.sailingBoat;if(!boat)return;
  const previous=this.boatClock,dt=previous===undefined?0:this.time-previous;
  if(previous!==undefined&&dt===0)return;
  const spawn=previous===undefined||dt<0;
  if(spawn)this.boatDayOffset=0;
  this.boatClock=this.time;
  const turnTime=spawn?undefined:dt;
  const initialNight=this.time<1;
  const overnight=this.traffic.nightPosition(boat,turnTime??0,4,spawn||initialNight);
  let point,bearing;
  if(overnight){
   this.boatDayOffset-=turnTime??0;
   point=overnight.point;
   bearing=Math.atan2(-overnight.heading.x,-overnight.heading.z);
  }else{
   const a=(this.time+this.boatDayOffset)*.019;
   point=new T.Vector3(islands[0].x-1000-Math.sin(a)*85,0,islands[0].z-700+Math.cos(a)*130);
   if(!spawn){
    const previous=boat.position.clone().setY(0);
    point.sub(previous).clampLength(0,4*dt).add(previous);
   }
   bearing=Math.atan2(Math.cos(a)*85,Math.sin(a)*130);
  }
  setVesselPose(boat,point,this.waterSurface(point.x,point.z),bearing,overnight&&initialNight?undefined:turnTime);
  boat.updateWorldMatrix(true,false);
  this.sailingBounds.copy(this.sailingLocalBounds).applyMatrix4(boat.matrixWorld);
 }

 get surfaceOccluders(){return [...this.layouts.values()].flatMap(layout=>layout.houses);}
 get nightWindowSites(){return this.settlements.flatMap(s=>s.nightWindowSites);}
 get nightLampSites(){return this.settlements.flatMap(s=>s.nightLampSites);}
 get lightStatus(){return this.settlements.map(s=>s.lightStatus);}
 private readonly waterSurface=(x:number,z:number)=>this.ocean.surfaceAt(x,z);
 private readonly touringWaveHeight=(x:number,z:number,secondsBehind:number)=>this.ocean.surfaceAt(x,z,this.time-secondsBehind).height;
 setTimeOfDay(dt:number,nightness:number,hour=12,humidity=.25){this.trafficHour=hour;const routine=islandDay(hour);this.camp.setNightness(nightness,dt);this.coralFire.update(nightness,dt,routine.embers);this.hotel.setNightness(nightness,dt,hour,humidity);this.waterInteraction.setNightness(nightness);this.townHarborLights.setNightness(nightness);this.traffic.setNightness(nightness,hour);for(const material of this.outpostWindows){material.emissiveIntensity=T.MathUtils.smoothstep(nightness,.25,.8)*1.4;}for(const settlement of this.settlements)settlement.setNightness(nightness,routine.windows);this.beacon.update(dt,nightness,humidity);this.ocean.setBeacon(this.beacon.root.position,this.beacon.beamDirection,T.MathUtils.smoothstep(nightness,.15,.75));this.moorings.setNightness(nightness);for(const church of this.churches)church.setNightness(nightness);}
 warmBuildingLOD(detail:boolean){this.waterInteraction.warmup(true);this.hotel.setDetail(detail);this.touring.warmLOD(detail);this.landmarks.warmView();for(const settlement of this.settlements)settlement.warmLOD(detail);}
 endBuildingWarmup(){this.waterInteraction.warmup(false);this.touring.endWarmup();for(const settlement of this.settlements)settlement.endWarmup();}
 updateView(position:T.Vector3,fov=58,viewportHeight=720){
  this.hotel.mooredAircraft.updateDetail(position);this.touring.view(position);this.moorings.updateView(position);this.townHarborLights.updateView(position,this.moorings.waterLights);this.landmarks.updateView(position);this.coastalDetail.updateView(position);
  const halfAngle=Math.tan(Math.PI*fov/360),projectionScale=Math.tan(Math.PI*58/360)/halfAngle;
  this.hotel.updateView(position,projectionScale);this.updateCanopy?.(position,projectionScale);this.coralLeaves?.(position);
  for(const settlement of this.settlements)settlement.updateLOD(position,projectionScale);
  const pixelSize=2*halfAngle/Math.max(1,viewportHeight);
  for(const terrain of this.terrainLevels)terrain.update(position,pixelSize);
 }
 disposeInactiveTerrain(){for(const terrain of this.terrainLevels)terrain.disposeInactive();}
 heightAt(x:number,z:number){let h=-20;for(const d of allLandforms)h=Math.max(h,terrainSurfaceHeight(d,x,z));return h;}
 collides(from:T.Vector3,to:T.Vector3){
  const distance=from.distanceTo(to),samples=Math.max(1,Math.ceil(distance/3));
  for(let i=0;i<=samples;i++){const t=i/samples,x=T.MathUtils.lerp(from.x,to.x,t),z=T.MathUtils.lerp(from.z,to.z,t),y=T.MathUtils.lerp(from.y,to.y,t);
   if(this.heightAt(x,z)>y-1.0||insideCoveArch(islands[3],x,y,z,1))return true;
  }
  const direction=this.collisionDirection.subVectors(to,from),length=direction.length();
  const ray=this.collisionRay.set(from,direction.normalize());
  return this.obstacles.intersects(ray,length>0?length+1:0);
 }
 landingClearAt(x:number,z:number){
  return this.heightAt(x,z)<-3&&!this.obstacles.waterOccupied(x,z);
 }
 landingWaterAt(position:T.Vector3,heading:number,speed:number){
  const overWater=this.heightAt(position.x,position.z)<-2,distance=Math.max(80,Math.min(240,speed*5)),dx=-Math.sin(heading),dz=-Math.cos(heading);
  let clearAhead=overWater;for(const t of[.3,.65,1])if(this.heightAt(position.x+dx*distance*t,position.z+dz*distance*t)>-2)clearAhead=false;
  if(clearAhead){const ray=this.collisionRay;ray.origin.set(position.x,1.2,position.z);ray.direction.set(dx,0,dz);clearAhead=!this.obstacles.intersects(ray,distance);}
  return{overWater,clearAhead};
 }
 clearWake(){this.waterInteraction.reset();}
 resetWater(){this.ocean.localWaves.reset();this.time=0;this.ocean.update(0);this.waterInteraction.reset();}
 update(dt:number,position:T.Vector3,heading:number,speed:number,onWater:boolean,sceneTime?:number,impact=0,aircraft='redwing',motion?:WaterMotion){
  const day=islandDay(this.trafficHour);
  const previousTime=this.time,nextTime=sceneTime??previousTime+dt;
  // Pausing clears the render interpolation accumulator and can repeat the last fixed step.
  this.time=nextTime<previousTime-1/60-1e-8?nextTime:Math.max(previousTime,nextTime);
  foliageTime.value=this.time;this.ocean.update(this.time);
  const elapsed=Math.max(0,this.time-previousTime);
  this.birds.update(elapsed,day.gulls,day.feeding);
  this.millTime+=elapsed*day.mills;
  for(const settlement of this.settlements)settlement.updateTime(this.millTime);
  this.landmarks.update(this.millTime,.35,this.waterSurface);
  this.traffic.update(this.time,this.waterSurface,{position,speed,onWater});
  this.updateSailingBoat();
  this.touring.update(Math.max(0,this.time-previousTime),this.trafficHour,this.touringWaveHeight,dt);
  const traffic=[this.traffic.root.children,this.touring.root.children,this.boats];
  const floatSpan=aircraft==='redwing'||aircraft==='m5'?0:motion?.tuning?.floatHalfSpan??1.26;
  this.waterInteraction.update(dt,position,heading,speed,onWater,impact,aircraft,motion);
  const pressure=this.waterInteraction.pressure;
  this.ocean.localWaves.update(this.time-previousTime,position,traffic,heading,speed,pressure.wet,floatSpan,
   pressure.left,pressure.right,pressure.impact,pressure.fore,motion?.planing);
  this.trafficWake.update(this.time,position,traffic);

  for(const marker of this.channelMarkers)marker.position.y=1.5+this.ocean.heightAt(marker.position.x,marker.position.z);
 }
}
