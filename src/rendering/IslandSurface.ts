import {terraceLight} from './TerraceShade.ts';
import {hotelIsland} from '../world/WorldConfig.ts';
import {createSettlementOcclusion,settlementContactAO} from './SettlementOcclusion.ts';
import {shadeGround} from './GroveShade.ts';
import {karstGrain} from './KarstGrain.ts';
import type {HousePlot} from '../world/SettlementLayout.ts';
import {createSettlementLightMap} from './SettlementLightMap.ts';
import * as T from 'three';
import {TerrainMaterial,terrainScanFunctions,terrainScanColor,terrainScanNormal,terrainScanRoughness,rockScanColor,rockScanNormal,rockScanRoughness} from './TerrainMaterial.ts';

/** World-space grain works across terrain, rotated houses and reusable rock instances. */
export class IslandSurface {
 readonly sun=new T.Vector3(0,1,0);
 private contact=createSettlementOcclusion([]);private scans=new TerrainMaterial();readonly ready=this.scans.ready;
 private night={value:0};private district=createSettlementLightMap([]);
 private wetness={value:0};private texture=karstGrain();private prepared=new WeakSet<T.Material>();
 prepare(root:T.Object3D){root.traverse(object=>{if(!(object instanceof T.Mesh))return;for(const material of Array.isArray(object.material)?object.material:[object.material]){
  if(!(material instanceof T.MeshStandardMaterial)||material.userData.aircraftSurface||this.prepared.has(material))continue;this.prepared.add(material);
  const previousCompile=material.onBeforeCompile,previousKey=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{previousCompile.call(material,shader,renderer);
   shader.uniforms.surfaceSun={value:this.sun};shader.uniforms.islandGrain={value:this.texture};shader.uniforms.islandWetness=this.wetness;shader.uniforms.districtNight=this.night;shader.uniforms.districtMap={value:this.district.texture};shader.uniforms.districtAreas={value:this.district.areas};
   const architecture=Boolean(material.userData.architecture);
   const classified=Boolean(material.userData.buildingSurface);
   const bakedAO=Boolean(material.userData.architectureAO);
   if(bakedAO){
    shader.vertexShader='attribute float surfaceAO; varying float vSurfaceAO;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSurfaceAO=surfaceAO;');
    shader.fragmentShader='varying float vSurfaceAO;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
     float localVisibility=clamp(vSurfaceAO,.36,1.);
     reflectedLight.indirectDiffuse*=localVisibility;
     reflectedLight.indirectSpecular*=mix(1.,localVisibility,.45);`);
   }
   if(classified){
    shader.vertexShader='attribute float buildingSurface; flat varying float vBuildingSurface; varying vec2 vBuildingUV;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBuildingSurface=buildingSurface; vBuildingUV=uv;');
    shader.fragmentShader='flat varying float vBuildingSurface; varying vec2 vBuildingUV;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor = vBuildingSurface == 4. ? .55 : 0.;');
   }
   shader.fragmentShader='uniform float districtNight;uniform sampler2D districtMap;uniform vec4 districtAreas[2];\n'+shader.fragmentShader;
   const {grove,leafy,trail,hullPaint,vesselSurface}=material.userData;
   if(material.userData.terrace){
    const {area,texture}=material.userData.terrace;
    Object.assign(shader.uniforms,{terraceMap:{value:texture},terraceArea:{value:area},terraceSun:{value:this.sun},terraceLevel:{value:hotelIsland.height}});
    shader.fragmentShader='uniform sampler2D terraceMap; uniform vec4 terraceArea; uniform vec3 terraceSun; uniform float terraceLevel;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+terraceLight);
   }
   const rockAsset=Boolean(material.userData.coastalRock);
   const terrain=Boolean(material.userData.terrainBiome),sand=material.userData.terrainBiome==='sand';
   const pine=material.userData.terrainBiome==='pine',headland=material.userData.terrainBiome==='headland';
   const harbor=pine||material.userData.terrainBiome==='harbor',northCoast=material.userData.terrainBiome==='north-coast';
   if(terrain){
    shader.vertexShader='attribute float valleyLight; varying float vValley;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvValley=valleyLight;');
    shader.fragmentShader='varying float vValley;\n'+shader.fragmentShader;
    if(grove){
     shader.uniforms.groveArea={value:grove.region};shader.uniforms.groveMap={value:grove.texture};shader.uniforms.groveSun={value:this.sun};
     shader.fragmentShader='uniform vec4 groveArea; uniform vec3 groveSun; uniform sampler2D groveMap;\n'+shader.fragmentShader;
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
     reflectedLight.indirectDiffuse*=vValley*mix(vec3(.78,.855,.945),vec3(1.),smoothstep(.53,.98,vValley));
     ${grove?shadeGround:''}`);
   }
   if(harbor){
    shader.vertexShader='attribute vec3 groundCover; varying vec3 vGroundCover;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGroundCover=groundCover;');
    shader.fragmentShader='varying vec3 vGroundCover;\n'+shader.fragmentShader;
   }
   if(terrain||architecture){shader.uniforms.settlementOcclusion={value:this.contact.texture};shader.fragmentShader='uniform sampler2D settlementOcclusion;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+settlementContactAO);}
   if(terrain||rockAsset){Object.assign(shader.uniforms,this.scans.uniforms);shader.fragmentShader=shader.fragmentShader.replace('void main() {',terrainScanFunctions+'\nvoid main() {');}
   shader.vertexShader=(architecture?'varying vec3 vBuildingPoint;varying vec3 vBuildingNormal;\n':'')+'varying vec3 vIslandSurface;varying vec3 vIslandNormal;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <defaultnormal_vertex>','#include <defaultnormal_vertex>\nvIslandNormal=inverseTransformDirection(normalize(transformedNormal),viewMatrix);');
   shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
    vec4 islandSurface=vec4(transformed,1.);
    #ifdef USE_INSTANCING
     islandSurface=instanceMatrix*islandSurface;
    #endif
    vIslandSurface=${vesselSurface?'transformed':'(modelMatrix*islandSurface).xyz'};
    ${architecture?`vec3 buildingScale=vec3(1.);
    #ifdef USE_INSTANCING
    buildingScale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    #endif
    vBuildingPoint=transformed*buildingScale;vBuildingNormal=normal;`:''}`);
   shader.fragmentShader=(architecture?'varying vec3 vBuildingPoint;varying vec3 vBuildingNormal;\n':'')+'varying vec3 vIslandSurface;varying vec3 vIslandNormal;uniform vec3 surfaceSun;uniform sampler2D islandGrain;uniform float islandWetness;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec3 surfaceNormal=normalize(vIslandNormal);vec3 islandNormal=abs(surfaceNormal);
    islandNormal=pow(islandNormal,vec3(4.));islandNormal/=max(.001,islandNormal.x+islandNormal.y+islandNormal.z);
    float grain=dot(vec3(texture2D(islandGrain,vIslandSurface.yz*.07).r,texture2D(islandGrain,vIslandSurface.xz*.07).r,texture2D(islandGrain,vIslandSurface.xy*.07).r),islandNormal);
    float mottling=texture2D(islandGrain,vIslandSurface.xz*.0031).r;
    ${material.userData.terrace?`
    // Limestone rain tracks below the coping and broken salt deposits at the waterline.
    float quayFace=(1.-smoothstep(terraceLevel-.36,terraceLevel,vIslandSurface.y))*(1.-abs(surfaceNormal.y));
    vec2 stoneUVLocal=vec2(vIslandSurface.x+vIslandSurface.z,vIslandSurface.y);
    float runnel=texture2D(islandGrain,stoneUVLocal*vec2(.063,.007)+.016*(grain-.5)).r;
    float rainTrack=smoothstep(.44,.69,runnel+.13*(grain-.5))*smoothstep(4.,16.,vIslandSurface.y);
    float algae=1.-smoothstep(1.3,4.7,vIslandSurface.y+(runnel-.5)*3.6+grain);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.54,.61,.52),quayFace*max(rainTrack*.76,algae));
    float tideEdge=1.-smoothstep(.42,2.15,vIslandSurface.y+(grain-.5)*.87);
    float saltBand=1.-smoothstep(.4,4.6,vIslandSurface.y+(grain-.5)*1.8);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.71,.76,.72),saltBand);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.37,.49,.46),tideEdge);
    diffuseColor.rgb*=1.+(grain-.5)*.17;
    ${material.userData.turf?'diffuseColor.rgb*=mix(vec3(.46,.61,.39),vec3(1.13,1.09,.89),smoothstep(.29,.72,grain*.64+.36*mottling));':''}`:''}
    ${leafy?`float leafSun=smoothstep(-.45,.9,surfaceNormal.y);
    float rimLight=pow(max(0.,dot(normalize(vIslandSurface-cameraPosition),surfaceSun)),5.);
    float translucence=rimLight*smoothstep(-.02,.18,surfaceSun.y)*(1.-abs(dot(surfaceNormal,surfaceSun)));
    diffuseColor.rgb*=1.+translucence*vec3(.48,.34,.08);
    diffuseColor.rgb*=mix(vec3(.56,.65,.68),vec3(1.21,1.14,.92),leafSun);
    float crownLight=smoothstep(.25,.74,grain*.69+.31*mottling);
    diffuseColor.rgb*=mix(vec3(.65,.74,.78),vec3(1.33,1.23,1.07),crownLight);`:''}
    ${trail?`float gravel=texture2D(islandGrain,vIslandSurface.xz*.18).r;
    diffuseColor.rgb*=vec3(.92,.945,.96)*(.69+.43*grain+.23*gravel);`:''}
    ${hullPaint?`float boot=1.-smoothstep(.12,.19,vIslandSurface.y);
    float stripe=1.-smoothstep(.018,.018+max(.008,fwidth(vIslandSurface.y)),abs(vIslandSurface.y-.24));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.065,.026,.016),boot);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.63,.46),stripe*.86*(1.-smoothstep(.06,.19,fwidth(vIslandSurface.y))));
    diffuseColor.rgb*=1.-.26*(1.-smoothstep(.24,.95,vIslandSurface.y))*(.45+grain);`:''}
    ${terrain?`float cliff=smoothstep(.12,.48,1.-surfaceNormal.y);
    vec2 regionalUV=vec2(dot(vIslandSurface.xz,vec2(.86,.50)),dot(vIslandSurface.xz,vec2(-.50,.86)));
    float districtRock=texture2D(islandGrain,regionalUV*vec2(.00042,.00083)).r;
    float mineral=smoothstep(.37,.65,districtRock+.16*(grain-.5));
    vec3 rock=mix(vec3(.25,.253,.231),vec3(.62,.56,.445),mineral);
    float strataPhase=${pine?'(vIslandSurface.y-.105*vIslandSurface.x-.053*vIslandSurface.z)*.54+mottling*1.4':'(vIslandSurface.y-.092*vIslandSurface.x+.047*vIslandSurface.z)*.34+mottling*2.'}+grain*.45;
    float strataAA=max(.03,fwidth(strataPhase));
    float strata=sin(strataPhase)/(1.+strataAA*strataAA*4.);
    vec2 cliffUV=vec2((regionalUV.x*.68+regionalUV.y*.45)/141.,(vIslandSurface.y-.12*regionalUV.y)/103.);
    vec4 karst=texture2D(islandGrain,cliffUV+.07*vec2(mottling,districtRock));
    float weathering=karst.b;
    float bedTrace=smoothstep(.48,.72,karst.a);
    rock*=.86+.13*weathering+.13*karst.a+.031*strata*bedTrace;
    ${!sand?`rock*=1.-.43*karst.g;
    rock=mix(rock,rock*vec3(.64,.71,.66),smoothstep(.48,.77,weathering)*.64);`:''}
    float waterline=1.-smoothstep(.3,4.2,vIslandSurface.y+grain*.7);
    rock*=mix(vec3(1.),vec3(.57,.62,.60),waterline);
    rock=mix(rock,rock*vec3(.76,.79,.74),smoothstep(.57,.68,weathering)*.45);
    vec3 grass=mix(vec3(.062,.113,.047),vec3(.225,.244,.111),smoothstep(.36,.65,districtRock*.72+mottling*.28));
    vec3 beach=mix(vec3(.49,.45,.34),vec3(.83,.74,.56),smoothstep(.6,3.8,vIslandSurface.y+grain*.8));
    float grassBreak=texture2D(islandGrain,vIslandSurface.xz*.018).r;
    float exposed=smoothstep(.57,.7,grassBreak)*smoothstep(10.,35.,vIslandSurface.y)*.34;
    ${headland?`float seaward=surfaceNormal.x*.84+surfaceNormal.z*.54;
    float weatherFace=smoothstep(.12,.52,seaward)*smoothstep(.028,.22,1.-surfaceNormal.y);
    float shelf=smoothstep(.30,.65,karst.a+.16*(mineral-.5)-.23*karst.g);
    exposed=max(exposed,weatherFace*(.42+.58*shelf));
    grass=mix(grass,grass*vec3(.59,.70,.66),smoothstep(.26,.76,-seaward)*.69);`:''}
    ${harbor?`grass=mix(grass*.83,grass*vec3(.53,.60,.59),vGroundCover.x*.86);
    grass=mix(grass,vec3(.29,.31,.13),vGroundCover.z*.54);
    rock*=mix(.78,1.,vGroundCover.y);
    float ledge=smoothstep(.13,.40,1.-surfaceNormal.y)*vGroundCover.y;
    exposed=max(exposed,ledge*.95);`:''}
    ${northCoast?`float scrub=1.-smoothstep(.028,.19,1.-surfaceNormal.y);
    scrub*=1.-.58*smoothstep(27.,71.,vIslandSurface.y);
    grass=mix(vec3(.11,.17,.065),vec3(.29,.32,.15),scrub);
    rock=mix(rock,vec3(.70,.68,.59),.59);
    exposed=max(exposed,(1.-scrub)*smoothstep(12.,64.,vIslandSurface.y)*.72);
    beach=mix(vec3(.44,.43,.39),vec3(.76,.74,.65),smoothstep(.23,.78,grain+weathering*.18));`:''}
    float wetBeach=1.-smoothstep(.17,1.08,vIslandSurface.y+.46*(grain-.5)+.51*(grassBreak-.5));
    beach*=mix(vec3(1.),vec3(.53,.61,.69),wetBeach);
    float grassPatch=smoothstep(.26,.72,grassBreak*.64+mottling*.36);
    grass*=mix(vec3(.64,.76,.74),vec3(1.32,1.15,.92),grassPatch);
    float brokenEdge=(grain-.5)*.18+(grassBreak-.5)*.31;
    float mineralExposure=smoothstep(.04,.95,max(cliff,exposed)+brokenEdge);
    float scrubMargin=4.*mineralExposure*(1.-mineralExposure);
    grass=mix(grass,grass*vec3(.62,.72,.55),scrubMargin);
    // Tilted beds with uneven joints. Suppress narrow seams at distance.
    float bed=dot(vIslandSurface,vec3(.052,.47,-.023))+.28*grain+.31*sin(vIslandSurface.z*.067);
    float joint=abs(fract(bed)-.5);
    float bedWear=cliff*(1.-smoothstep(.045,.35,fwidth(bed)));
    float cut=(1.-smoothstep(.012,.105,joint))*bedWear;
    rock*=1.+.074*bedWear*sin(6.283*bed)-.29*cut;
    float splashZone=(1.-smoothstep(.18,2.48,vIslandSurface.y+.94*grain))*cliff;
    rock*=mix(vec3(1.),vec3(.56,.69,.65),splashZone);
    vec3 inland=mix(grass,rock,mineralExposure);
    diffuseColor.rgb=mix(beach,inland,smoothstep(${sand?'4.,18.':'3.,12.'},vIslandSurface.y+(grassBreak-.5)*4.+(mottling-.5)*5.));
    diffuseColor.rgb=mix(diffuseColor.rgb,rock,mineralExposure*(1.-smoothstep(3.,12.,vIslandSurface.y)));
    ${harbor?`float bareCoast=vGroundCover.y*smoothstep(.07,.29,1.-surfaceNormal.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,rock,bareCoast*.96);`:''}`:''}
    ${rockAsset?`vec3 mineral=mix(vec3(.72,.70,.63),vec3(1.06,1.02,.91),smoothstep(.30,.72,mottling));
    float bedding=dot(vIslandSurface,vec3(.052,.47,-.023))+.28*grain+.31*sin(vIslandSurface.z*.067);
    float fissures=(1.-smoothstep(.015,.16,abs(fract(bedding)-.5)))*(1.-smoothstep(.04,.4,fwidth(bedding)));
    diffuseColor.rgb*=mineral*(1.-.28*fissures*(1.-islandNormal.y));
    float tideLine=1.-smoothstep(.5,3.5,vIslandSurface.y+grain*.5);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.56,.54),tideLine);`:''}
    ${architecture?`// Tile seams are filtered over the pixel footprint and fade before becoming subpixel.
    float roof=${classified?'(vBuildingSurface == 1. ? 1. : 0.)':'step(diffuseColor.g*1.7,diffuseColor.r)*step(diffuseColor.b*2.,diffuseColor.r)'}*smoothstep(.03,.25,surfaceNormal.y);
    float limewash=(mottling-.5)*.22+(grain-.5)*.10;
    float wallDetail=1.-smoothstep(100.,320.,distance(cameraPosition,vIslandSurface));
    float verticalGrain=texture2D(islandGrain,vec2((vBuildingPoint.x+vBuildingPoint.z)*.23,vBuildingPoint.y*.012)).r;
    float rainStain=smoothstep(.52,.72,verticalGrain)*(.40+.60*grain);
    float paleWall=smoothstep(.12,.32,dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)))*(1.-roof)*(1.-abs(surfaceNormal.y));
    ${classified?`float joinery=vBuildingSurface==3.?1.:0.;
    float nearGrain=texture2D(islandGrain,vBuildingUV*vec2(.9,.36)).r;
    diffuseColor.rgb*=1.+(nearGrain-.5)*.20*joinery*wallDetail;
    float stone=vBuildingSurface==5.?1.:0.;
    vec2 masonry=vec2((vBuildingPoint.x+vBuildingPoint.z)/.68,vBuildingPoint.y/.31);
    masonry.x+=mod(floor(masonry.y),2.)*.5+(grain-.5)*.12;
    vec2 mortarEdge=min(fract(masonry),1.-fract(masonry));
    float joint=(1.-smoothstep(.025,.12,min(mortarEdge.x,mortarEdge.y)))*(1.-smoothstep(.25,.85,max(fwidth(masonry.x),fwidth(masonry.y))));
    diffuseColor.rgb*=1.+stone*wallDetail*((mottling-.5)*.18-joint*.22);
    diffuseColor.rgb*=1.-stone*.23*(1.-smoothstep(.6,3.1,vIslandSurface.y));`:''}
    float footDamp=1.-smoothstep(.4,4.,vIslandSurface.y+(grain-.5));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.63,.69,.62),footDamp*paleWall);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.81,.77),rainStain*paleWall*wallDetail);
    diffuseColor.rgb*=mix(vec3(1.+limewash,1.+limewash*.87,1.+limewash*.68),vec3(1.),roof);
    vec3 roofNormal=normalize(vBuildingNormal);
    vec2 across=normalize(vec2(roofNormal.z,-roofNormal.x)+vec2(.0001));
    float ridgeAxis=dot(vBuildingPoint.xz,across);
    vec2 tile=vec2(ridgeAxis/.34,vBuildingPoint.y/.21);
    vec2 aa=max(fwidth(tile),vec2(.025)),edge=min(fract(tile),1.-fract(tile));
    float seam=1.-smoothstep(.035,.035+aa.x,edge.x)*smoothstep(.05,.05+aa.y,edge.y);
    float cell=fract(sin(dot(floor(tile),vec2(12.9898,78.233)))*43758.5453);
    float tileDetail=(1.-smoothstep(.5,1.6,max(aa.x,aa.y)))*(1.-smoothstep(150.,280.,distance(cameraPosition,vIslandSurface)));
    diffuseColor.rgb*=mix(1.,mix(.85,1.12,cell)*(1.-seam*.18),roof*tileDetail);
    // Rounded pantiles catch the sun on alternate shoulders as the light moves.
    // Fired clay varies by kiln batch. Keep the broad variation at altitude.
    float firing=smoothstep(.27,.70,mottling*.62+grain*.38);
    diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.76,.69,.66),vec3(1.14,1.18,1.09),firing),roof);
    float tileRelief=.018*cos(6.283185*tile.x)*roof*tileDetail+(grain-.5)*.022*paleWall*wallDetail;`:''}
    diffuseColor.rgb*=mix(.92,1.06,grain)*mix(.96,1.03,mottling);
    diffuseColor.rgb*=1.-islandWetness*.13;
    diffuseColor.rgb*=mix(.83,1.,smoothstep(-.5,6.,vIslandSurface.y));
    ${terrain?(northCoast?terrainScanColor.replace('coastScansReady*.30*(1.-scanBeach)','coastScansReady*.08*scanDetail*(1.-scanBeach)'):terrainScanColor):rockAsset?rockScanColor:''}`);
   if(architecture)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 tileDx=dFdx(-vViewPosition),tileDy=dFdy(-vViewPosition);
    vec3 tileU=cross(tileDy,normal),tileV=cross(normal,tileDx);
    float tileDet=dot(tileDx,tileU);
    vec3 tileGrad=dFdx(tileRelief)*tileU+dFdy(tileRelief)*tileV;
    if(abs(tileDet)>1e-8)normal=normalize(abs(tileDet)*normal-sign(tileDet)*tileGrad);`);
   if(architecture||terrain)shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    if(districtNight>.001){float districtGlow=0.,roomBounce=0.;for(int i=0;i<2;i++){vec2 uv=(vIslandSurface.xz-districtAreas[i].xy)/districtAreas[i].zw+.5;if(all(greaterThan(uv,vec2(.002)))&&all(lessThan(uv,vec2(.998)))){uv.x=(uv.x+float(i))*.5;vec4 bounce=texture2D(districtMap,uv);roomBounce=max(roomBounce,bounce.b*exp(-abs(vIslandSurface.y-bounce.a*300.)/5.));districtGlow=max(districtGlow,bounce.r*exp(-abs(vIslandSurface.y-bounce.g*300.)/14.));}}
    totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.40,.20,.075)*districtGlow+vec3(.26,.145,.063)*roomBounce)*districtNight*${architecture?'1.':'.30'};}`);
   if(architecture)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    // Fired terracotta has broad, restrained sun reflections; plaster stays matte.
    float tileRoughness=mix(.49,.34,islandWetness)+(grain-.5)*.11*tileDetail;
    roughnessFactor=mix(roughnessFactor,tileRoughness,roof);
    ${classified?`if(vBuildingSurface==2.)roughnessFactor=.19;
    if(vBuildingSurface==3.)roughnessFactor=mix(.68,.50,islandWetness);
    if(vBuildingSurface==4.)roughnessFactor=.47;
    if(vBuildingSurface==5.)roughnessFactor=mix(.89,.60,islandWetness);`:''}
   `);
   // Keep contact shadows and window lighting while grouping sunlit and shaded planes.
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',` 
    #if NUM_DIR_LIGHTS > 0
     float sunlightBand=dot(normal,directionalLights[0].direction);
     float summerLight=(1.-districtNight)*(1.-islandWetness)*smoothstep(.32,1.6,directionalLights[0].color.r);
     ${leafy?`// Broad forward transmission through thin sunlit leaves, limited to daylight.
     float sunThrough=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),4.);
     float translucency=(.14+.86*sunThrough)*(.36+.64*crownLight)*smoothstep(-.14,.86,-sunlightBand);
     outgoingLight+=diffuseColor.rgb*vec3(1.22,1.08,.47)*directionalLights[0].color*summerLight*translucency*.24;`:''}
     ${terrain||architecture||rockAsset||material.userData.terrace?`
     // Cool reflected skylight beneath warm shore-facing surfaces.
     float seaFill=(1.-smoothstep(1.,14.,vIslandSurface.y))*(1.-abs(surfaceNormal.y));
     outgoingLight+=diffuseColor.rgb*vec3(.021,.083,.097)*seaFill*summerLight*(1.-smoothstep(.05,.74,sunlightBand));`:''}
     ${material.userData.terrace?`
     float gardenBounce=exp(-abs(vIslandSurface.y-terraceLevel)*.17)*(1.-abs(surfaceNormal.y));
     outgoingLight+=diffuseColor.rgb*vec3(.135,.11,.069)*gardenBounce*summerLight*(1.-smoothstep(.01,.64,sunlightBand));`:''}
     // Warm sun-facing planes without filling occluded areas with flat albedo.
     vec3 sunGrade=mix(vec3(.91,.96,1.04),vec3(1.065,1.025,.976),smoothstep(-.18,.72,sunlightBand));
     outgoingLight*=mix(vec3(1.),sunGrade,summerLight*(1.-metalnessFactor));
    #endif
    #include <opaque_fragment>`);
   // An extra shallow veil gives distant headlands soft bases while ridges stay legible.
   shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`#include <fog_fragment>
    #ifdef USE_FOG
     float marineDistance=${vesselSurface?'length(vViewPosition)':'length(cameraPosition.xz-vIslandSurface.xz)'};
     float marineLayer=1.-smoothstep(12.,170.,vIslandSurface.y);
     float marineVeil=smoothstep(900.,4650.,marineDistance)*mix(.27,.15,districtNight)*marineLayer;
     gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,marineVeil);
    #endif`);
   if(rockAsset)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float wetStone=1.-smoothstep(.4,3.2,vIslandSurface.y);
    roughnessFactor=mix(roughnessFactor,.48,wetStone*.8);`);
   if(rockAsset){shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+rockScanNormal);shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rockScanRoughness);}
   if(terrain){
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+terrainScanNormal);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+terrainScanRoughness+`
     float thinFilm=1.-smoothstep(.11,.68,abs(vIslandSurface.y));
     roughnessFactor=mix(roughnessFactor,.28,.84*thinFilm);`);
   }
  };
  material.customProgramCacheKey=()=> `island-scanned-v17-${[material.userData.turf,material.userData.terrace,material.userData.grove,material.userData.leafy,material.userData.trail,material.userData.hullPaint,material.userData.vesselSurface].map(flag=>flag?1:0).join('')}-${previousKey}-${material.userData.terrainBiome??'asset'}-${Boolean(material.userData.architecture)}-${Boolean(material.userData.coastalRock)}-${Boolean(material.userData.architectureAO)}-${Boolean(material.userData.buildingSurface)}`;material.needsUpdate=true;
 }});}
 setContactOccluders(plots:readonly HousePlot[]){this.contact.texture.dispose();this.contact=createSettlementOcclusion(plots);}
 setNightLightSources(sites:readonly {x:number;y:number;z:number}[],windows:readonly T.Vector3[]=[]){this.district.texture.dispose();this.district=createSettlementLightMap(sites,windows);}
 setNightness(value:number){this.night.value=T.MathUtils.clamp(value,0,1);}
 setWetness(value:number){this.wetness.value=T.MathUtils.clamp(value,0,1);}
 dispose(){this.contact.texture.dispose();this.scans.dispose();this.district.texture.dispose();this.texture.dispose();}
}
