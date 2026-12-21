import {lensExposure} from '../rendering/LocalIrradiance.ts';
import {adaptExposure} from '../rendering/ArchipelagoLight.ts';
import {Observation,requirement} from '../journey/IslandNotes.ts';
import {IslandNotebook} from '../ui/IslandNotebook.ts';
import {loading,loadingFailed} from '../ui/Home';
import {progressStorage} from '../journey/ProgressStorage.ts';
import {rescueWaterDeparture} from '../journey/StoryMissions';
import {festivalCheckpoints,nearTourOrigin} from '../missions/GeographicCheckpoints';
import {createPropellerLight} from '../aircraft/PropellerDisc';
import {desktopGame,readGraphics,saveGraphics} from '../rendering/DesktopGraphics';
import {GraphicsBenchmark} from './GraphicsBenchmark';
import {AirPirateScene,pirateBoatPosition,pirateBoatStop} from '../journey/AirPirate';
import {airPirateJobId} from '../journey/StoryMissions';
import {planLandingRetry,type LandingDestination} from '../aircraft/LandingDirector';
import {SunGlarePass} from '../rendering/SunGlarePass';
import {WingtipTrails,CondensationController} from '../rendering/WingtipTrails';
import {TrialTelemetry} from '../upgrades/TrialTelemetry';
import {installedAppearance} from '../upgrades/InstalledAppearance';
import {configuredParts,applyParts,trialStorage} from '../upgrades/Workshop';
import {NavigationBeacon} from '../missions/NavigationBeacon';
import {RescueBoat} from '../journey/RescueBoat';
import type {NavigationTarget} from '../ui/NavigationReadout';
import {FlightJournal} from '../journey/FlightJournal';
import {JournalUI} from '../journey/JournalUI';
import {PhotoDispatch} from '../ui/PhotoDispatch';
import {PhotoFlight,flightStart,checkFrame,type Edition,type FrameCheck} from '../journey/PhotoFlights';
import {PhotoStudio,type Exposure} from '../camera/PhotoStudio';
import {TemporalResolve} from '../rendering/TemporalResolve';
import type {CloudPass} from '../rendering/CloudPass';
import {DynamicResolution} from '../rendering/DynamicResolution';
import {NightStorm} from '../rendering/NightStorm';
import {RaceField} from '../race/RaceField';
import {RaceControls} from '../race/RaceControls';
import {RaceGhost} from '../race/RaceGhost';
import {RaceManager,raceLaunch,raceHeading,raceCourse,raceStops} from '../race/RaceManager.ts';
import {raceLine} from '../race/RaceCourse.ts';
import {getRaceAircraft} from '../race/RaceAircraft.ts';
import {resolveRaceDifficulty} from '../race/RacePilot.ts';
import {marineWindDirection,marineWindSpeed} from '../world/MarineWind.ts';
import {RaceVisual,RaceFireworks} from '../race/RaceVisual.ts';
import {RaceUI} from '../race/RaceUI.ts';
import {isAircraftId} from '../aircraft/AircraftCatalog.ts';
import * as T from 'three';
import {TimeOfDay,resolveTime} from '../rendering/TimeOfDay';
import {mooringSites} from '../world/Moorings';
import type {MooringSite} from '../world/Moorings';
import {CockpitLook} from '../camera/CockpitLook';
import {FrameMetrics} from './FrameMetrics';
import {setSkinQuality} from '../rendering/SkinGrain.ts';
import {foliageRange} from '../world/FoliageDetail.ts';
import {qualityPresets,resolveQuality} from '../rendering/QualityConfig';
import type {QualityId} from '../rendering/QualityConfig';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {adriaticFXAA} from '../rendering/AdriaticLook';
import WebGL from 'three/addons/capabilities/WebGL.js';
import {WeatherController,resolveWeather} from '../rendering/WeatherConfig';
import {WeatherEffects} from '../rendering/WeatherEffects';
import {Daylight} from '../rendering/Daylight';
import {harbor,allLandforms,terrainHeight,northFlightLimit,WorldBounds,townPoint,hotelPoint,covePoint} from '../world/WorldConfig';
import {IslandSurface} from '../rendering/IslandSurface';
import {getAircraft,selectedAircraftId,saveAircraftSelection} from '../aircraft/AircraftCatalog';
import {GameLoop} from './GameLoop';import {FlightController} from '../aircraft/FlightController';import {AircraftModel} from '../aircraft/AircraftModel';import {Input} from '../aircraft/Input';import {ChaseCamera} from '../camera/ChaseCamera';import {World} from '../world/World';import {HUD} from '../ui/HUD';import {MissionManager} from '../missions/MissionManager';import {RouteVisual} from '../missions/RouteVisual';import {AudioManager} from '../audio/AudioManager';

const frameNotes:Record<FrameCheck,string>={
 nearer:'再飞近一点',turn:'转动镜头，将地标移入画面',blocked:'地形遮挡，请调整视角',ready:'入镜 · 回车保存'
};

export class Game{
 private observation=new Observation();
 private notebook:IslandNotebook;
 // The title poster is opaque. Warm the HDR pipeline once under it, then
 // stop submitting a complete world and mirror while the player reads the menu.
 private posterFrame=false;
 private readonly propellerLight=createPropellerLight();
 private taskLandingActive=false;
 private trialMeter?:TrialTelemetry;private menuRenderTime=0;private wasInMenu=false;
 private trial=new URLSearchParams(location.search).has('trial')&&new URLSearchParams(location.search).get('race')!=='1';private journal=new FlightJournal(this.trial?trialStorage({getItem:key=>{try{return progressStorage()?.getItem(key)??null;}catch{return null;}},setItem:()=>{}}):undefined);private journalUI!:JournalUI;private photo!:PhotoStudio;
 private dispatch:PhotoDispatch;
 private feature?:PhotoFlight;
 private graphics=readGraphics();private benchmark=new GraphicsBenchmark();
 private qualityRequest=new URLSearchParams(location.search).get('quality')??this.graphics.quality;
 private resolution=new DynamicResolution();private autoQuality=this.qualityRequest==='auto'&&!this.benchmark.active;private ghost?:RaceGhost;private cloudPass:CloudPass;private cockpitLook:CockpitLook;private metrics=new FrameMetrics();private qualityId:QualityId=resolveQuality(this.qualityRequest==='auto'?'balanced':this.qualityRequest);
 private antiAliasing=new URLSearchParams(location.search).get('aa')??this.graphics.aa;private renderScale=1;private temporal?:TemporalResolve;
 private accelerationBlur=0;
 private glare=new SunGlarePass();private composer:EffectComposer;private fxaa:ShaderPass;private renderer:T.WebGLRenderer;private scene=new T.Scene();private camera=new T.PerspectiveCamera(55,1,.4,26000);private daylight:Daylight;private islandSurface=new IslandSurface();private churchView=new URLSearchParams(location.search).get('church')==='1';private streetView=new URLSearchParams(location.search).get('street')==='1';private shorelineView=new URLSearchParams(location.search).get('shore')==='1';private overviewIsland=allLandforms.find(d=>d.id===new URLSearchParams(location.search).get('view'));private overviewFocus=new T.Vector3(harbor.x,40,harbor.z);

 private fleetStudy=new URLSearchParams(location.search).has('fleet');private fleetIndex=Math.max(0,Math.min(3,Number(new URLSearchParams(location.search).get('fleet'))||0));
 private fireworksPreview=new URLSearchParams(location.search).get('fireworks')==='1';
 private storm!:NightStorm;private raceField?:RaceField;private raceControls=new RaceControls();private racing=new URLSearchParams(location.search).get('race')==='1';private race=new RaceManager();private raceVisual=new RaceVisual();private fireworks=new RaceFireworks();private raceUI:RaceUI;
 private clock=new TimeOfDay(resolveTime(new URLSearchParams(location.search).get('time')));private moored?:MooringSite;private spawnedMoored=false;
 private raceDifficulty=resolveRaceDifficulty(new URLSearchParams(location.search).get('difficulty'));
 private baseAircraft=this.racing?getRaceAircraft(selectedAircraftId()):getAircraft(selectedAircraftId());
 private installed=configuredParts(this.journal.workshop,this.baseAircraft.id,location.search);private aircraft={...this.baseAircraft,tuning:applyParts(this.baseAircraft.tuning,this.installed)};
 private loop:GameLoop;private input:Input;private flight=new FlightController(false,this.aircraft.tuning,!this.racing&&this.graphics.handling==='realistic');private model=new AircraftModel(this.aircraft.id);private chase=new ChaseCamera(this.camera);private world=new World(this.racing?raceStops:[]);private hud:HUD;private disposed=false;private lensAxis=new T.Vector3();private compassForward=new T.Vector3();
 private weather=new WeatherController(resolveWeather(new URLSearchParams(location.search).get('weather')));private weatherEffects:WeatherEffects;
 private condensation=new CondensationController();private trailVelocity?:T.Vector3;private trailLoad=1;private wingtipTrails=new WingtipTrails();private beacon=new NavigationBeacon();private mission=new MissionManager();private route=new RouteVisual();private audio=new AudioManager();private paused=false;private started=false;private elapsed=0;private hudTime=0;
 constructor(app:HTMLElement){
  if(!WebGL.isWebGL2Available())throw new Error('当前浏览器无法使用 WebGL 2，请启用硬件加速或更换桌面浏览器。');

  this.scene.add(this.beacon.root,this.wingtipTrails.root);saveAircraftSelection(this.aircraft.id);this.journal.aircraft=this.aircraft.id;
  if(new URLSearchParams(location.search).has('time'))this.clock.setAutomatic(false);
  this.hud=new HUD(app,{invertPitch:enabled=>this.invertPitch(enabled),time:id=>this.clock.select(id,this.paused||this.hud.helpOpen()||!this.started),automaticTime:enabled=>this.clock.setAutomatic(enabled),camera:()=>this.cycleCamera(),weather:id=>{this.weather.setAutomatic(false);this.weather.select(id);},automaticWeather:enabled=>this.weather.setAutomatic(enabled),start:()=>this.start(),pause:()=>this.togglePause(),reset:()=>this.reset(),recover:()=>this.recover(),challenge:()=>this.challenge(),sound:()=>this.hud.sound(this.audio.toggle()),quality:id=>{this.autoQuality=(id as string)==='auto';this.resolution.reset();this.quality(this.autoQuality?'balanced':id);},comfort:enabled=>this.chase.setMovement(enabled),volume:value=>this.audio.setVolume(value),musicVolume:value=>this.audio.setMusicVolume(value)},this.aircraft,()=>this.world.touringAircraftOnChart);
  this.notebook=new IslandNotebook(this.hud.get('chart'),this.hud.course,msg=>this.hud.toast(msg));
  const returnId=new URLSearchParams(location.search).get('returnAircraft');this.raceUI=new RaceUI(app,isAircraftId(returnId)?returnId:this.racing?'redwing':this.aircraft.id);
  if(this.racing){for(const anchor of app.querySelectorAll<HTMLAnchorElement>('.top-hangar,.pause-hangar'))anchor.href=`./aircraft.html?race=1&aircraft=${this.aircraft.id}&returnAircraft=${this.raceUI.returnAircraft}&difficulty=${this.raceDifficulty}`;this.clock.setAutomatic(false);this.weather.select('sunny',true);this.weather.setAutomatic(false);for(const id of ['weather','time-of-day','weather-auto','time-auto'])(this.hud.get(id) as HTMLInputElement).disabled=true;}
  if(this.racing)this.ghost=new RaceGhost(this.aircraft.id+(new URLSearchParams(location.search).get('configuration')==='modified'?'.modified':''));this.scene.add(this.raceVisual.root,this.fireworks.points);this.raceVisual.root.visible=this.racing;this.route.root.visible=false;
  if(this.fireworksPreview){document.body.classList.add('island-preview');this.previewFireworks();app.insertAdjacentHTML('beforeend','<aside class="island-preview-caption"><small>CELEBRATION / EFFECT PREVIEW</small><h1>完赛烟花 · 效果预览</h1><p>这是烟花效果检查，不记录比赛成绩。</p><a href="?fireworks=1&time=dusk">重新播放 ↗</a><a href="./">返回游戏</a></aside>');}
  if(this.fleetStudy){document.body.classList.add('island-preview');app.insertAdjacentHTML('beforeend',`<aside class="island-preview-caption"><small>ADRIATIC MARINE / VESSEL STUDY</small><h1>${['沿岸客船','渔船','橙帆游艇','金帆游艇'][this.fleetIndex]}</h1><p>木甲板 · 舷窗 · 护栏 · 帆具</p><nav><a href="?fleet=0">沿岸客船</a><a href="?fleet=1">渔船</a><a href="?fleet=2">帆船</a><a href="./">返回游戏</a></nav></aside>`);}
  if(this.overviewIsland){const d=this.overviewIsland;document.body.classList.add('island-preview');app.insertAdjacentHTML('beforeend',`<aside class="island-preview-caption"><small>ISLAND STUDY / ${Math.round(d.rx*2)} × ${Math.round(d.rz*2)} M</small><h1>${d.name}</h1><p>${d.id==='north-coast'?'意大利亚得里亚海沿岸风貌 · 低海岬 · 沙滩与疏林':d.id==='hotel'?'临海酒店 · 石砌护岸 · 四季花园':d.id==='coral'?'三座沙洲 · 浅滩礁链 · 椰林':d.id==='pine'?'石灰岩岬角 · 松岬旧堡 · 废弃军港':d.id==='lighthouse'?'石灰岩高台 · 灯塔 · 守塔人步道':d.id==='cove'?'石灰岩高地 · 环抱沙滩 · 海蚀拱门':d.id==='town'?'山顶风车与残拱 · 台地磨坊 · 海港市集':'避风港湾 · 基地码头 · 层叠林地'}</p><nav>${allLandforms.map(i=>`<a href="?view=${i.id}" ${i.id===d.id?'aria-current="page"':''}>${i.name}</a>`).join('')}</nav><a href="?view=${d.id}${this.shorelineView?'':'&shore=1'}&weather=${this.weather.localWeather}">${this.shorelineView?'返回全岛视角':'近岸细看材质'} ↗</a>${d.id==='harbor'||d.id==='town'?`<a href="?view=${d.id}&street=1">临海街区细看 ↗</a><a href="?view=${d.id}&church=1">教堂近景 ↗</a><a href="?view=${d.id}&harbor=1&time=night&weather=sunny">港湾夜景 ↗</a>`:''}${d.id==='pine'?'<nav><a href="?view=pine&time=morning&weather=sunny">日出俯瞰</a><a href="?view=pine&shore=1&time=morning&weather=sunny">低空看崖</a><a href="?view=pine&elevation=quay&time=morning&weather=sunny">贴水看港</a></nav>':''}<a href="./?album=1#${encodeURIComponent(new URLSearchParams(location.search).get('issue')??'')}">返回空中画报 ↗</a><a href="./">主菜单 ↗</a></aside>`);}
  // The swap chain receives only a fullscreen triangle. MSAA belongs on
  // the actual scene targets below, before the HDR and temporal passes.
  this.renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance',logarithmicDepthBuffer:true});this.renderer.setPixelRatio(1);this.renderer.setClearColor(0xaecaca);this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.82;
  this.renderer.shadowMap.enabled=false;this.hud.get('viewport').append(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','群岛飞行场景');
  this.composer=new EffectComposer(this.renderer);
  if(this.antiAliasing==='msaa'){
   const samples=Math.min(2,this.renderer.capabilities.maxSamples);
   for(const target of[this.composer.renderTarget1,this.composer.renderTarget2])target.samples=samples;
  }
  for(const target of[this.composer.renderTarget1,this.composer.renderTarget2])target.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);
  this.composer.addPass(new RenderPass(this.scene,this.camera));this.composer.addPass(this.glare);const output=new OutputPass();this.composer.addPass(output);this.fxaa=new ShaderPass(adriaticFXAA());this.composer.addPass(this.fxaa);this.renderer.info.autoReset=false;
  this.storm=new NightStorm(this.scene);this.daylight=new Daylight(this.renderer,this.scene,this.camera);this.daylight.bindBerthLamps(this.world.moorings.waterLights);this.daylight.bindCoastLight(this.world.ocean.coastLightUniforms);this.world.ocean.bindCloudShadows(this.daylight.seaCloudUniforms);this.daylight.setShadows(new URLSearchParams(location.search).get('shadows')!=='off');if(this.racing)this.raceField=new RaceField(this.scene,this.aircraft.id,this.renderer,this.raceDifficulty);this.weatherEffects=new WeatherEffects(this.scene,this.benchmark.active?this.benchmark.cloudSeed:undefined);this.weatherEffects.bindPineDawn(this.world.ocean.pineDawnUniforms);this.cloudPass=this.weatherEffects.createCloudPass(this.camera);this.cloudPass.bindCloudShadows(this.daylight.seaCloudUniforms);this.cloudPass.bindCoastLight(this.world.ocean.coastLightUniforms);this.composer.insertPass(this.cloudPass,1);
  if(this.antiAliasing==='taa'||this.antiAliasing==='taau'){
   const upsample=this.antiAliasing==='taau';
   this.temporal=new TemporalResolve(this.camera,()=>this.cloudPass.sceneDepth,upsample);
   if(upsample){
    this.preserveSceneDepth(output);
    this.preserveSceneDepth(this.fxaa);
    this.composer.addPass(this.temporal);
   }
   else this.composer.insertPass(this.temporal,2);
  }
  if(new URLSearchParams(location.search).has('weather'))this.weather.setAutomatic(false);
  this.flight.setWaterSurface((x,z,time)=>this.world.ocean.surfaceAt(x,z,time));this.raceField?.rivals.forEach(r=>r.flight.setWaterSurface((x,z,time)=>this.world.ocean.surfaceAt(x,z,time)));
  this.scene.add(this.world.root,this.model.root,this.route.root);
  this.world.ocean.reflectFlyingBoat(this.model.root,this.aircraft.id==='redwing'?this.model.film.contact:undefined);
  this.world.ocean.excludeFromReflection(this.daylight.starField);this.world.ocean.setQuality(new URLSearchParams(location.search).get('reflection')==='off');this.route.update(this.mission,0);this.chase.reset(this.flight);
  this.islandSurface.setContactOccluders(this.world.surfaceOccluders);this.islandSurface.setNightLightSources(this.world.nightLampSites,this.world.nightWindowSites);this.islandSurface.prepare(this.world.root);this.daylight.prepare(this.world.root);this.daylight.setAircraft(this.model.root);this.daylight.prepare(this.model.root);
  loading(22,'准备飞机与海面');
  let completed=0;
  const ready=Promise.all([this.model.load(this.renderer),this.world.loadAssets(),this.world.ocean.ready,this.weatherEffects.ready,this.islandSurface.ready,this.raceField?.ready,this.daylight.warmEnvironment()].map(async asset=>{
   await asset;
   loading(22+8*++completed,'加载场景资源');
  })).then(async()=>{if(!this.disposed){installedAppearance(this.model.root,this.installed);this.metrics.reset();this.islandSurface.prepare(this.world.root);this.daylight.prepare(this.world.root);this.daylight.setAircraft(this.model.root);this.daylight.prepare(this.model.root);this.raceField?.rivals.forEach(r=>this.daylight.prepare(r.model.root));await this.warmFlightScene();loading(100,"准备就绪");this.metrics.reset();}});
  if(this.trial){this.clock.setAutomatic(false);this.weather.select('sunny',true);this.weather.setAutomatic(false);const badge=document.createElement('aside');badge.className='trial-banner';badge.innerHTML='<strong>改装试飞 · 不保存收益与任务进度</strong><a href="./?aircraft='+this.aircraft.id+'&workshop=1">结束试飞，返回工坊 ↗</a>';app.append(badge);this.trialMeter=new TrialTelemetry(this.installed.length?'改装配置':'基础配置',this.aircraft.id,this.installed.map(p=>p.id).sort().join('+')||'stock');}
  this.dispatch=new PhotoDispatch(app,this.journal,e=>{if(e===this.feature?.edition)this.setPaused(false);else this.startFeature(e);},!this.racing&&!this.trial,()=>this.mission.state==='RUNNING');
  this.input=new Input(key=>{if(this.dispatch.open){if(key==='Escape')this.dispatch.close();return;}if(this.hud.helpOpen()){if(key==='Escape'||key==='KeyH'){this.hud.toggleHelp();this.input.clear();this.loop.clearAccumulator();}return;}if(this.photo?.active){if(key==='KeyP'||key==='Escape'){this.photo.exit();this.input.clear();this.loop.clearAccumulator();}return;}if(this.journalUI?.open){if(key==='KeyJ'||key==='Escape')this.journalUI.close();return;}if(key==='KeyJ'&&!this.hud.helpOpen()&&!this.raceUI.blocking){this.input.clear();this.journalUI.toggle();return;}if(key==='KeyP'){this.togglePhoto();return;}if(this.raceUI.blocking){if(key==='Escape')this.raceUI.close();return;}if(key==='KeyU'&&this.started&&!this.paused&&!this.hud.helpOpen())this.hud.toggleInterface();if(this.started)void this.audio.unlock();if(key==='KeyI')this.invertPitch(!this.input.preferences.inverted);if((key==='KeyX'||key==='KeyZ')&&this.started&&!this.paused&&!this.hud.helpOpen())this.hud.toast(this.flight.requestManeuver(key==='KeyX'?'loop':'immelmann'));if((key==='KeyR'||key==='Enter'&&this.racing&&['COMPLETED','FAILED'].includes(this.race.state))&&this.started)this.reset();if(key==='Escape'&&!this.hud.helpOpen()){if(this.hud.mapOpen())this.hud.toggleMap();else if(this.started)this.togglePause();}if(key==='KeyH')this.hud.toggleHelp(true);if(key==='KeyM')this.hud.toggleMap();if(key==='KeyC')this.cycleCamera();if(key==='KeyV')this.chase.recenter();if(key==='KeyF'&&!this.talkToPirateCrew())this.toggleMooring();if(key==='KeyL'&&this.started&&!this.hud.helpOpen())this.hud.toggleLanding();},()=>{if(this.started)this.setPaused(true);});
  this.hud.controls(this.input.preferences.inverted);
  this.cockpitLook=new CockpitLook(this.renderer.domElement,this.chase,()=>this.started&&!this.paused&&!this.hud.helpOpen()&&!this.photo.active&&!this.journalUI.open);this.photo=new PhotoStudio(app,this.camera,this.renderer.domElement,()=>this.capturePostcard(),()=>this.feature?.subject,()=>{this.input.clear();this.loop.clearAccumulator();});this.journalUI=new JournalUI(app,this.journal,()=>this.taskBoardingPoint(),()=>this.togglePhoto(),()=>this.clock.waitUntil(19),()=>this.waitForEscort());this.scene.add(this.pirateScene.root);this.quality(this.autoQuality?'balanced':this.qualityId);this.installDesktopGraphics();document.addEventListener('visibilitychange',this.visibility);
  this.loop=new GameLoop(dt=>this.update(dt),(alpha,dt)=>this.render(alpha,dt));window.addEventListener('resize',this.resize);this.resize();this.hud.update(this.flight,this.mission,this.paused,this.started,!this.racing&&(!!this.journal.active||!!this.feature||this.mission.state==='RUNNING'));this.loop.start();if(new URLSearchParams(location.search).get('workshop')==='1')this.journalUI.openWorkshop();
  const startButton=this.hud.get('start') as HTMLButtonElement,startLabel=startButton.querySelector('strong')??startButton;startButton.disabled=true;startLabel.textContent='准备飞行';
  void ready.then(()=>{if(!this.disposed){this.dispatch.enable();startButton.disabled=false;startLabel.textContent='开始飞行';this.benchmark.begin(app);}}).catch(loadingFailed);
  if(new URLSearchParams(location.search).get('launch')==='1'){
   void ready.then(()=>{if(this.disposed)return;this.start();this.hud.toast(this.moored?`${this.moored.name} · 按 F 解缆` : this.model.assetStatus.includes('未加载')?this.model.assetStatus:`${this.aircraft.name}已就绪 · 按住 Shift 滑跑起飞`);}).catch(loadingFailed);
  }
 }
 private async warmFlightScene(){
  // Prepare shaders and upload both building LODs before allowing takeoff.
  // A tiny top-down render sees all islands, including assets beyond the menu camera.
  const camera=new T.PerspectiveCamera(90,1,1,30000);camera.position.set(0,13000,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  // Match the actual HDR attachment formats and sample count. Metal caches
  // a different pipeline for the default RGBA8 target and would stall again
  // on the first spray fan in the flight composer.
  const target=this.composer.renderTarget1.clone(),previous=this.renderer.getRenderTarget();
  target.setSize(16,16);
  try{
   for(const detail of[false,true]){
    this.world.warmBuildingLOD(detail);await this.renderer.compileAsync(this.scene,camera);
    if(this.disposed)return;
    this.world.warmBuildingLOD(detail);
    this.renderer.setRenderTarget(target);this.renderer.render(this.scene,camera);this.renderer.setRenderTarget(previous);
    loading(detail?96:87,"预热光影");
   }
  }finally{this.renderer.setRenderTarget(previous);target.dispose();this.world.endBuildingWarmup();this.world.updateView(this.camera.position,this.camera.fov,this.renderer.domElement.height);}
 }
 private rescueBoat=new RescueBoat();
 private pirateScene=new AirPirateScene();
 private rescuePosition(){return this.rescueBoat.root.position.clone();}
 private taskBoardingPoint(){
  if(this.racing)return;
  if(this.moored)return this.moored.id;
  const f=this.flight,boat=this.rescueBoat.root.position;
  if((f.state==='ON_WATER'||f.state==='LANDING')&&Math.hypot(f.position.x-boat.x,f.position.z-boat.z)<=100&&f.groundSpeed<=2)return rescueWaterDeparture;
 }
 private waitForEscort(){
  if(this.clock.hour<6||this.clock.hour>=19)this.clock.waitUntil(8);
 }
 private updateRescue(dt:number){
  if(!this.rescueBoat.root.parent)this.scene.add(this.rescueBoat.root);
  this.rescueBoat.update(dt,this.journal.storyStage?.kind==='rescue',this.camera);
  const d=Math.hypot(this.flight.position.x-this.rescueBoat.root.position.x,this.flight.position.z-this.rescueBoat.root.position.z);
  if(this.journal.rescueUpdate(dt,['LANDING','ON_WATER'].includes(this.flight.state),Math.hypot(this.flight.velocity.x,this.flight.velocity.z),d)){this.hud.toast('救援完成 · 船员已安全登机');this.audio.cue('complete');}
 }
 private startFeature(edition:Edition){
  if(this.racing||this.trial||this.journal.active||this.mission.state==='RUNNING')return;
  this.start();
  this.setPaused(false);
  this.hud.showInterface();
  if(this.hud.mapOpen())this.hud.toggleMap();
  const leg=this.journal.data.photoFlights?.[edition.id]===1?1:0;
  const {position,heading}=flightStart(edition,leg);
  this.feature=new PhotoFlight(edition,leg);this.hud.course.trail.length=0;
  this.moored=undefined;this.spawnedMoored=false;
  this.journal.interruptForRecovery();this.mission.reset();this.route.reset();
  this.clock.waitUntil(edition.hour);this.clock.setAutomatic(true);
  this.weather.select('sunny',true);this.weather.setAutomatic(true);
  this.world.resetWater();this.condensation.clear();this.wingtipTrails.clear();this.trailVelocity=undefined;
  this.accelerationBlur=0;this.trailLoad=1;
  this.flight.recoverAt(position,heading);
  this.chase.reset(this.flight);
  this.hud.camera(this.chase.view.name);this.hud.resetLanding();
  this.hud.toast(edition.title+' · 飞近'+this.feature.subject.name+'，按 P 取景，回车保存',6000);
  this.metrics.reset();void this.audio.unlock();
 }
 private checkPhoto():FrameCheck{
  if(!this.feature)return 'turn';
  return checkFrame(this.feature.subject,this.flight.position,this.camera,(x,z)=>this.world.heightAt(x,z));
 }
 private capturePostcard():Exposure{
  this.audio.shutter();
  const hotel=allLandforms.find(i=>i.id==='hotel')!;
  const inFrame=(p:T.Vector3)=>{const v=p.clone().project(this.camera);return Math.abs(v.x)<.92&&Math.abs(v.y)<.92&&v.z>=-1&&v.z<=1;};
  const target=new T.Vector3(hotel.x,20,hotel.z),boat=this.world.escortBoat,hour=this.clock.hour;
  const framed=hour>=17&&hour<20&&this.camera.position.distanceTo(target)<1500&&inFrame(target);
  const companion=!!boat&&boat.position.distanceTo(this.camera.position)<1200&&inFrame(boat.position);
  const issue=this.feature,leg=issue?.leg??0,check=this.checkPhoto(),active=this.journal.active;
  const {x,z}=this.camera.position;
  let name='亚德里亚海',nearest=1200;
  for(const island of allLandforms){
   const d=Math.hypot(island.x-x,island.z-z);
   if(d<nearest){nearest=d;name=island.name;}
  }
  return {info:{subject:issue&&check==='ready'?issue.subject.name:name,aircraft:this.aircraft.name,
   time:this.clock.current.label,altitude:this.flight.altitude,edition:issue?.edition.en},
   develop:()=>{
    if(this.disposed||active!==this.journal.active)return;
    const hint=this.journal.recordActivityPhoto(framed,companion);
    if(hint)this.hud.toast(hint);
    if(!issue||issue!==this.feature)return hint;
    if(!issue.expose(leg,check))return '已保存照片 · 本期地标未入镜';
    const paid=this.journal.recordPhotoFlight(issue.edition,issue.leg);
    if(issue.done){
     this.feature=undefined;
     const message=paid?'本期刊发 · +250 航空币 · +10 观光声望':'本期重拍完成';
     this.hud.toast(message);this.audio.cue('complete');return message;
    }
    this.audio.cue('checkpoint');
    return '首张已收录 · 按 P 继续飞往'+issue.subject.name;
   }};
 }
 private updateClubActivity(dt:number){
  const j=this.journal,a=j.active,f=this.flight;j.activityTarget=undefined;
  if(!a)return;
  const water=f.state==='ON_WATER',air=f.state==='AIRBORNE';
  const guide=(name:string,p:{x:number;y:number;z:number})=>{j.activityTarget={name,position:p};return Math.hypot(p.x-f.position.x,p.y-f.position.y,p.z-f.position.z);};
  if(j.storyStage?.kind==='escort'){
   const service=this.world.escortService,plane=service.group;
   const day=this.clock.hour>=6&&this.clock.hour<19;
   const title=!day?'S.56 已停航 · 按 J 等到早班':!service.airborne?'S.56 准备起飞 · 等待班机离水':
    'S.56 编队 · '+Math.floor(j.activitySeconds)+'/'+j.storyStage.escortSeconds+' 秒';
   guide(title,plane.position);
   const distance=Math.hypot(f.position.x-plane.position.x,f.position.z-plane.position.z);
   if(j.escortUpdate(dt,air&&day&&service.airborne,distance,f.position.y-plane.position.y)){
    this.hud.toast('编队完成 · '+j.storyStage?.title);this.audio.cue('checkpoint');
   }
  }else if(a.id==='packet-ferry'){
   const ferry=this.world.hotelFerry;if(!ferry)return;
   const d=guide('酒店班船 · 或直接在酒店交邮',ferry.position);
   if(water&&!this.moored&&d<80&&f.groundSpeed*3.6<=32){
    return '海上交邮';
   }
  }else if(a.id==='bay-festival'&&!a.observed){
   const {name,point}=festivalCheckpoints[j.festivalStage],airGate=point.y>0;
   if(j.festivalStage===4)j.activitySeconds+=dt;
   const d=guide(j.festivalStage===4?name+' · '+Math.floor(j.activitySeconds)+' 秒 · ≥95 km/h':name,point);
   if(d<(airGate?125:85)&&(airGate?air:water)&&(j.festivalStage!==4||f.airspeed*3.6>=95)){
    j.festivalStage++;this.hud.toast(name+' · 完成');a.observed=j.festivalStage===festivalCheckpoints.length;if(a.observed)this.hud.toast('冲刺用时 '+j.activitySeconds.toFixed(1)+' 秒 · 回小镇领取纪念');
   }
  }else if(a.id==='sunset-card'&&!a.observed){const hotel=allLandforms.find(i=>i.id==='hotel')!;guide('酒店明信片 · 17–20时按 P 取景',{x:hotel.x,y:30,z:hotel.z});}
 }
 private togglePhoto(){if(!this.started||this.hud.helpOpen()||this.journalUI.open||this.raceUI.blocking)return;this.input.clear();this.loop.clearAccumulator();(document.activeElement as HTMLElement)?.blur();this.photo.enter(this.model.root.position,!!this.feature);}
 private previewFireworks(){this.fireworks.start(raceCourse.at(-1)!.position,new T.Vector3(0,0,-1));}
 private resetRace(){this.accelerationBlur=0;this.raceField?.reset();this.raceControls.reset();this.moored=undefined;this.world.resetWater();this.flight.reset();this.flight.moorAt(raceLaunch.x,raceLaunch.z,raceHeading);this.race.reset();this.raceVisual.reset();this.route.reset();this.ghost?.reset();this.fireworks.reset();this.mission.reset();this.hud.resetLanding();this.input.clear();this.chase.reset(this.flight);this.hud.camera(this.chase.view.name);this.hud.get('viewport').dataset.camera=this.chase.view.id;this.paused=false;this.loop.clearAccumulator();this.hud.toast('花园酒店外海起跑 · 三秒后同时出发');}
 private invertPitch(enabled:boolean){this.input.preferences.setInverted(enabled);this.input.clear();this.hud.controls(enabled);this.hud.toast(enabled?'俯仰已反转 · S 抬头 / W 低头':'标准俯仰 · W 抬头 / S 低头');}
 private start(){if(this.started)return;this.started=true;this.metrics.reset();this.paused=false;this.hud.start();if(this.racing){this.resetRace();void this.audio.unlock();return;}const requestedBerth=this.trial?'harbor':new URLSearchParams(location.search).get('berth');const berth=this.trial&&!requestedBerth?undefined:mooringSites.find(s=>s.id===(requestedBerth??'harbor'));if(berth){this.flight.moorAt(berth.berth.x,berth.berth.z,berth.heading);this.moored=berth;this.spawnedMoored=true;}this.input.clear();this.chase.reset(this.flight);this.loop.clearAccumulator();void this.audio.unlock();}
 private cycleCamera(){if(!this.started||this.hud.helpOpen())return;const view=this.chase.cycle(this.flight);this.hud.camera(view.name);this.hud.get('viewport').dataset.camera=view.id;this.hud.toast(view.id==='cockpit'?'驾驶舱 · 鼠标拖动观察 · V 回正':`摄像机 · ${view.name}`,2400);}
 private setPaused(value:boolean){this.paused=value;if(value)this.hud.showInterface();this.input.clear();this.raceControls.reset();this.loop.clearAccumulator();}
 private landingWaterClear(x:number,z:number){
  return x>WorldBounds.minX+100&&x<WorldBounds.maxX-100&&z>WorldBounds.minZ+100&&z<WorldBounds.maxZ-100
   &&this.world.landingClearAt(x,z)&&this.pirateScene.clear(x,z);
 }
 private recover(landingTarget?:LandingDestination,automatic=false){
  if(this.flight.state!=='CRASHED')return;
  const target=landingTarget??this.taskLandingTarget();
  const candidate=target&&planLandingRetry(target,(x,z)=>this.landingWaterClear(x,z));
  const retry=candidate&&!this.world.collides(candidate.position,candidate.position.clone().add(
   new T.Vector3(-Math.sin(candidate.heading),0,-Math.cos(candidate.heading)).multiplyScalar(400),
  ))?candidate:undefined;
  const heading=retry?.heading??this.flight.heading;
  const position=retry?.position??this.flight.position.clone();
  if(!retry){
   position.y=Math.max(130,position.y+80);
   // Maintain clearance along the rebased flight path before handing control back.
   for(let step=0;step<=10;step++){
    const x=position.x-Math.sin(heading)*step*100,z=position.z-Math.cos(heading)*step*100;
    position.y=Math.max(position.y,this.world.heightAt(x,z)+130);
   }
  }
  this.accelerationBlur=0;this.wingtipTrails.clear();this.trailVelocity=undefined;this.trailLoad=1;this.condensation.clear();
  this.journal.interruptForRecovery();this.flight.recoverAt(position,heading);
  this.moored=undefined;this.paused=false;this.world.clearWake();this.input.clear();this.hud.resetLanding();this.chase.reset(this.flight);this.loop.clearAccumulator();
  const message=retry?'已复飞 · 任务进度已保留，重新进近':automatic?'着水失败 · 已复飞，继续当前任务':this.feature||this.journal.active||this.mission.state==='RUNNING'?'已重飞 · 继续当前任务':'已重飞 · 保持原航向继续飞行';
  this.hud.toast(message,3000);
 }
 private togglePause(){if(this.flight.state==='CRASHED')return;this.setPaused(!this.paused);if(!this.paused)void this.audio.unlock();}
 private reset(){this.observation.reset();this.model.film.reset();this.feature=undefined;this.hud.course.reset();this.accelerationBlur=0;this.wingtipTrails.clear();this.trailVelocity=undefined;this.trailLoad=1;this.condensation.clear();this.trialMeter?.reset();this.journal.resetFlight();if(this.racing){this.resetRace();return;}this.moored=undefined;this.flight.reset();if(!this.trial){const home=mooringSites.find(s=>s.id==='harbor')!;this.flight.moorAt(home.berth.x,home.berth.z,home.heading);this.moored=home;this.spawnedMoored=true;}this.world.resetWater();this.hud.resetLanding();this.mission.reset();this.route.reset();this.input.clear();this.chase.reset(this.flight);this.hud.camera(this.chase.view.name);this.hud.get('viewport').dataset.camera=this.chase.view.id;this.paused=false;this.loop.clearAccumulator();this.hud.toast('已返回港口，准备下一段航程');}
 private challenge(){if(this.racing)return;if(this.mission.state==='IDLE'&&!nearTourOrigin(this.flight.position.x,this.flight.position.z))return;this.reset();this.mission.start();this.hud.toast('全岛游览已开始 · 自行离港起飞，随后循黄色箭头逐岛打卡');void this.audio.unlock();}
 private talkToPirateCrew(){
  if(!this.started||this.paused||!this.journal.pirateRendezvous||this.moored)return false;
  const f=this.flight,reply=this.journal.talkToPirateCrew(f.position,f.state==='ON_WATER'||f.state==='LANDING',f.groundSpeed*3.6);
  if(reply){this.hud.toast(reply,10500);this.audio.cue('checkpoint');return true;}
  if(Math.hypot(f.position.x-pirateBoatStop.x,f.position.z-pirateBoatStop.z)<150){
   this.hud.toast('在船侧标记着水并减速至 5 km/h，再按 F 交谈');return true;
  }
  return false;
 }
 private toggleMooring(){if(this.racing&&this.race.state!=='COMPLETED'){this.hud.toast('比赛期间请沿航门飞行；完赛后可以着水靠泊');return;}if(!this.started||this.paused||this.hud.helpOpen()||this.flight.state==='CRASHED')return;if(this.moored){this.moored=undefined;this.spawnedMoored=false;this.hud.toast('已解缆 · 轻加油门驶离栈桥');return;}const site=this.world.moorings.nearest(this.flight.position),distance=Math.hypot(this.flight.position.x-site.berth.x,this.flight.position.z-site.berth.z);if(distance>35||this.flight.groundSpeed>=5||this.flight.state==='AIRBORNE'){this.hud.toast('靠近航图中的栈桥外侧，着水并减速至18 km/h以下，再按 F');return;}const assessment=this.journal.docking(this.flight.groundSpeed,distance);this.flight.moorAt(site.berth.x,site.berth.z,site.heading);this.moored=site;this.spawnedMoored=false;this.input.clear();this.hud.toast(`${site.name} · ${assessment} · F 离泊`);}
 private quality(id:QualityId){this.qualityId=id;
  this.cloudPass.screenQuality.value=id==='cinema'?15:id==='ultra'?13:id==='high'?7:0;
  setSkinQuality(id);
  foliageRange.value={performance:.4,balanced:.68,high:1,ultra:1.18,cinema:1.3}[id];
  this.world.ocean.setScreenLight(this.cloudPass.screenQuality.value>0,id==='cinema'?1536:id==='ultra'?1152:id==='balanced'?480:768);
  this.glare.enabled=id==='high'||id==='ultra'||id==='cinema';this.daylight.setShadowResolution(id==='cinema'||id==='ultra'?4096:2048);const p=qualityPresets[id];const scale=this.graphics.height!=='window'&&!this.autoQuality?1:p.resolution;this.resolution.reset(scale);this.setRenderScale(scale);this.daylight.setShadows(p.shadows&&new URLSearchParams(location.search).get('shadows')!=='off');this.world.ocean.setQuality(new URLSearchParams(location.search).get('reflection')==='off'||(this.graphics.reflection==='preset'?!p.reflection:this.graphics.reflection==='off'));this.cloudPass.setResolution(this.cloudScale());(this.hud.get('quality') as HTMLInputElement).value=this.autoQuality?'auto':id;
  for(const option of this.hud.get('guide').querySelectorAll<HTMLInputElement>('input[name="pilot-quality"]'))option.checked=option.value===(this.autoQuality?'auto':id);this.metrics.reset();this.resize();}
 private cloudScale(){return this.graphics.clouds==='high'?.45:this.graphics.clouds==='low'?.20:qualityPresets[this.qualityId].cloudScale;}
 private installDesktopGraphics(){
  if(!desktopGame)return;
  const select=(id:string)=>this.hud.get('desktop-'+id) as HTMLSelectElement;
  for(const key of ['height','aa','clouds','reflection','handling'] as const)select(key).value=this.graphics[key];
  this.hud.get('desktop-apply').addEventListener('click',()=>{
   const settings={...this.graphics,quality:this.autoQuality?'auto':this.qualityId};
   for(const key of ['height','aa','clouds','reflection','handling'] as const)settings[key]=select(key).value;
   saveGraphics(settings);
   const url=new URL(location.href);
   for(const key of ['quality','aa','reflection','shadows'])url.searchParams.delete(key);
   location.replace(url.href);
  });
 }
 private visibility=()=>{this.metrics.reset();};
 private update(dt:number){
  if(!this.started||this.paused||this.hud.helpOpen()||this.raceUI.blocking||this.journalUI.open||this.photo.active)return;
  const previousState=this.flight.state,bank=this.flight.bank;
  if(previousState==='CRASHED'){this.observation.reset();return;}
  this.storm.update(dt,this.clock.current.nightness,this.weather.current.rain,this.camera,this.weather.cell);
  if(this.storm.thunder)this.audio.thunder(this.storm.distance);
  // Keep the established time-trial conditions repeatable for saved ghosts.
  const wind=this.racing?0:marineWindSpeed(this.weather.current.wind);
  this.flight.setWind(marineWindDirection.x*wind,marineWindDirection.z*wind);

  if(this.racing&&this.race.state==='COUNTDOWN')this.flight.moorAt(raceLaunch.x,raceLaunch.z,raceHeading);
  const raw=this.input.read(this.flight.throttle),controls=this.racing?this.raceControls.update(dt,raw,this.flight):raw;
  // Compare the same speed measure on either side of a physics tick. Sampling
  // once per render would produce false jolts on frames with no physics step.
  const wasFlying=previousState==='AIRBORNE',wasDescending=this.flight.velocity.y<0;
  const entrySpeed=wasFlying?this.flight.airspeed:this.flight.groundSpeed;
  this.flight.update(dt,(this.moored||this.racing&&this.race.state==='COUNTDOWN')?{pitch:0,roll:0,yaw:0,throttle:0}:controls);
  if(this.flight.position.z<northFlightLimit){
   const justReached=this.flight.previousPosition.z>northFlightLimit;
   this.flight.position.z=northFlightLimit;
   this.flight.velocity.z=Math.max(0,this.flight.velocity.z);
   if(justReached)this.hud.toast('已到达北部飞行边界 · 请向南折返');
  }
  if(this.world.collides(this.flight.previousPosition,this.flight.position)||!this.racing&&this.pirateScene.blocks(this.flight.previousPosition,this.flight.position))this.flight.crash('与岛屿或建筑发生碰撞，请返回港口重新出发');
  const exitSpeed=wasFlying?this.flight.airspeed:this.flight.groundSpeed;
  const acceleration=(exitSpeed-entrySpeed)/dt;
  const tuning=this.flight.tuning;
  const speedWeight=T.MathUtils.smoothstep(exitSpeed,tuning.takeoffSpeed*.08,tuning.takeoffSpeed*.58);
  const push=T.MathUtils.smoothstep(acceleration/tuning.thrust,.035,.55);
  const target=previousState===this.flight.state||this.flight.state==='AIRBORNE'?push*speedWeight:0;
  this.accelerationBlur=T.MathUtils.damp(this.accelerationBlur,target,target>this.accelerationBlur?6:3,dt);
  const touchdown=previousState==='AIRBORNE'&&this.flight.state==='LANDING'?this.flight.lastTouchdown:undefined;
  const airborne=this.flight.state==='AIRBORNE';
  this.trialMeter?.update(dt,this.flight.position,airborne,airborne?this.flight.airspeed:this.flight.groundSpeed,touchdown?.sink??this.flight.velocity.y);
  if(touchdown){this.audio.touchdown(touchdown.impact,this.flight.groundSpeed,this.aircraft.id);if(!this.racing)this.hud.toast(this.journal.landing(touchdown.sink,bank),3000);}
  if(this.flight.state==='CRASHED'){
   const target=this.taskLandingTarget();
   const nearTarget=target&&this.flight.position.distanceTo(target.position)<1800;
   const lowApproach=nearTarget&&(previousState==='LANDING'||previousState==='ON_WATER'||wasFlying&&wasDescending&&this.flight.previousPosition.y<55);
   const missionRunning=!!this.feature||!!this.journal.active||this.mission.state==='RUNNING';
   if(!this.racing&&missionRunning&&(this.flight.hardLanding||lowApproach)){
    this.recover(target,true);return;
   }
   this.audio.cue('crash');
   this.journal.interruptForRecovery();
   if(this.racing)this.race.fail();
   return;
  }
  if(this.racing){
   const crossedIndex=this.race.index,wasFinished=this.race.state==='COMPLETED';
   const elapsedBefore=this.race.elapsed;
   const crossed=this.race.update(dt,this.flight.previousPosition,this.flight.position,this.flight);
   this.raceField?.update(dt,this.flight,this.race,(a,b)=>this.world.collides(a,b));
   const finished=crossed&&this.race.state==='COMPLETED';
   if(this.race.state==='RUNNING'){
    this.ghost?.record(this.race.elapsed,this.flight.position,this.flight.orientation,false,this.race.sectors);
   }
   if(crossed){
    this.raceVisual.pass(crossedIndex);
    this.audio.cue('checkpoint');
   }
   if(finished&&!wasFinished){
    const fraction=T.MathUtils.clamp((this.race.elapsed-elapsedBefore)/dt,0,1);
    const position=this.flight.previousPosition.clone().lerp(this.flight.position,fraction);
    const orientation=this.flight.previousOrientation.clone().slerp(this.flight.orientation,fraction);
    this.ghost?.record(this.race.elapsed,position,orientation,true,this.race.sectors);
    this.journal.raceFinished(this.raceField?.place??1);
    this.fireworks.start(position,this.flight.velocity);
    this.audio.cue('complete');
   }
   return;
  }
  if(this.journal.active)this.journal.assessment.sample(dt,this.flight.bank,this.flight.velocity.y,this.flight.airspeed*3.6,this.flight.state==='AIRBORNE');this.updateRescue(dt);const seaMail=this.updateClubActivity(dt);const journalMessages=this.journal.update(dt,this.flight.position,this.flight.state==='AIRBORNE',this.moored?.id,(this.flight.state==='AIRBORNE'?this.flight.airspeed:this.flight.groundSpeed)*3.6,this.flight.bank,this.clock.current.nightness>.40,!this.spawnedMoored||!this.moored,!!seaMail);if(journalMessages.length)this.hud.toast(journalMessages.join(' · '),this.journal.active?.id===airPirateJobId?8500:3000);this.journalUI.updateHint();if(this.journal.pendingSettlement)this.journalUI.showSettlement();
  if(this.trial||this.feature||this.journal.active||this.mission.state==='RUNNING'||this.spawnedMoored&&this.moored){
   this.observation.reset();
  }else{
   const n=this.observation.update(dt,this.clock.hour,this.flight.position,this.flight.state==='AIRBORNE',
    this.flight.bank,this.flight.groundSpeed*3.6,this.moored?.id,this.journal.data.islandNotes??[]);
   if(n){
    this.journal.logObservation(n);
    this.audio.cue('checkpoint');
    this.hud.toast('岛屿见闻 · '+n.title+' · M 查看',4500);
   }else if(!this.observation.current&&this.flight.state==='AIRBORNE'&&!this.hud.mapOpen()
    &&!this.hud.get('toast').classList.contains('visible')){
    const tip=this.observation.nearby(dt,this.clock.hour,this.flight.position,this.journal.data.islandNotes??[]);
    if(tip)this.hud.toast(tip.title+' · '+requirement(tip)+' · M',4200);
   }
  }
  const crossedIndex=this.mission.index;if(this.mission.update(dt,this.flight.previousPosition,this.flight.position)){this.route.pass(crossedIndex);this.audio.cue(this.mission.state==='COMPLETED'?'complete':'checkpoint');this.hud.toast(this.mission.state==='COMPLETED'?'环岛航线已完成！':`打卡完成 · 下一个：${this.mission.current?.name}`);}
 }
 private render(alpha:number,dt:number){
  if(document.hidden&&!this.benchmark.active)return;
  if(!this.started&&!this.benchmark.active&&!this.overviewIsland&&!this.fleetStudy&&!this.fireworksPreview){
   if(this.posterFrame)return;
   this.posterFrame=true;
  }
  if(this.journalUI.open){this.wasInMenu=true;this.menuRenderTime+=dt;if(this.menuRenderTime<.2)return;this.menuRenderTime=0;}else if(this.wasInMenu){this.wasInMenu=false;this.menuRenderTime=0;this.metrics.reset();}
  this.renderer.info.reset();
  const frozen=this.paused||this.hud.helpOpen()||this.raceUI.blocking||this.journalUI.open||this.photo.active;if(!frozen)this.elapsed+=dt;
  const interpolation=frozen||this.flight.state==='CRASHED'?1:alpha;this.model.root.position.lerpVectors(this.flight.previousPosition,this.flight.position,interpolation);this.model.root.quaternion.slerpQuaternions(this.flight.previousOrientation,this.flight.orientation,interpolation);
  this.clock.update(dt,this.started&&!frozen);
  const clock=this.clock.current;
  this.notebook.update(clock.hour,this.journal.data.islandNotes??[],this.observation,this.flight.position);
  this.weather.update(this.started&&frozen?0:dt,this.started&&!frozen,clock.hour,this.mission.state==='RUNNING'||!!this.journal.active&&this.aircraft.id==='m5',this.flight.position);
  this.weatherEffects.setFront(this.weather.cell,this.storm.state.flash,this.weather.bands);
  this.world.setFront(this.weather.cell,this.journal.storyStage?.kind==='escort',this.weather.bands);
  this.world.ocean.setFront(this.weather.cell,this.weather.bands);
  const weather=this.weather.current,humidity=1-T.MathUtils.smoothstep(weather.fogFar,2200,14500);
  this.world.setTimeOfDay(frozen?0:dt,clock.nightness,clock.hour,humidity);
  this.world.ocean.setHull(this.model.root.position,this.flight.heading,this.aircraft.tuning,this.started,this.flight.groundSpeed);
  this.daylight.setWeather(weather,clock);
  const light=this.daylight.light;
  this.world.ocean.setWeather(this.weather.backgroundWind,weather.rain,3.1*light.sun,weather.fogNear,weather.fogFar);
  this.world.updateWind(frozen?0:dt,marineWindSpeed(this.weather.backgroundWind));
  if(!frozen){
   const input=this.flight.surfaceInput,airborne=this.flight.state==='AIRBORNE',crashed=this.flight.state==='CRASHED';
   this.model.update(dt,this.flight.shaftPower,input.roll,input.pitch,input.yaw,this.flight.airspeed,airborne,!!this.moored||crashed);
   // Render ocean traffic on the same interpolated timeline as the player's plane.
   const sceneTime=Math.max(0,this.flight.simulationTime-(1-interpolation)*this.loop.step);
   if(this.started&&this.aircraft.id==='redwing')this.model.film.update(dt,this.model.root,this.world.ocean,this.flight.groundSpeed,weather.rain,sceneTime);
   this.world.update(dt,this.model.root.position,this.flight.heading,this.flight.groundSpeed,this.started&&!airborne&&!crashed,this.started?sceneTime:undefined,this.flight.waterImpact,this.aircraft.id,this.flight);
  }

  if(this.benchmark.active){document.body.classList.add('benchmark-running');this.benchmark.pose(this.camera,this.overviewFocus);}
  else if(this.photo.active)this.photo.update(dt,(x,z)=>this.world.heightAt(x,z));
  else if(this.started){this.chase.panelHeld=this.input.panelHeld;this.chase.update(this.flight,dt,false,this.model.root,this.racing && this.race.state==='RUNNING');if(this.chase.view.id!=='cockpit')this.chase.keepAbove(this.world.heightAt(this.camera.position.x,this.camera.position.z)+5);}
  else if(this.fireworksPreview){const origin=raceCourse[raceCourse.length-1].position;this.camera.position.copy(origin).add(new T.Vector3(0,15,65));this.camera.lookAt(origin.x,origin.y+40,origin.z-240);this.overviewFocus.copy(origin);this.camera.fov=55;this.camera.updateProjectionMatrix();}
  else if(this.fleetStudy){const vessel=this.world.root.getObjectByName('Inter-island ferries / secret cove excluded')?.children[this.fleetIndex];if(vessel){this.camera.position.copy(vessel.position).add(new T.Vector3(36,24,-40).applyQuaternion(vessel.quaternion));this.camera.lookAt(vessel.position.clone().add(new T.Vector3(0,9,0)));this.overviewFocus.copy(vessel.position);this.camera.fov=43;this.camera.updateProjectionMatrix();}}
  else if(this.overviewIsland){const d=this.overviewIsland,s=Math.max(d.rx,d.rz);const street=this.streetView||this.churchView?this.world.streetView(d.id,this.churchView):undefined;const elevation=new URLSearchParams(location.search).get('elevation');if(new URLSearchParams(location.search).has('harbor')&&(d.id==='town'||d.id==='harbor')){if(d.id==='harbor')this.camera.position.set(d.x-d.rz*1.85,32,d.z+d.rx*.20);else{const p=townPoint(d,d.x-d.rx*.20,d.z+d.rz*1.85);this.camera.position.set(p.x,32,p.z);}this.camera.lookAt(d.x,Math.max(55,d.height*.32),d.z);}else if(d.id==='hotel'&&elevation){const cx=d.x,cz=d.z;this.camera.up.set(0,1,0);if(elevation==='front'){this.camera.position.set(cx+221,37,cz);this.camera.lookAt(cx+44,32,cz);}
   else if(elevation==='side'){this.camera.position.set(cx+6,48,cz-274);this.camera.lookAt(cx,29,cz);}
   else if(elevation==='rear'){this.camera.position.set(cx-194,95,cz+156);this.camera.lookAt(cx+5,24,cz);}
   else {this.camera.position.set(cx+29,Math.max(213,346/this.camera.aspect),cz-17);this.camera.up.set(0,0,1);this.camera.lookAt(cx+29,0,cz-17);}
  }else if(d.id==='hotel'){const p=hotelPoint(this.shorelineView?42:410,this.shorelineView?448:910);this.camera.position.set(p.x,this.shorelineView?19:210,p.z);this.camera.lookAt(d.x,32,d.z);
  }else if(d.id==='north-coast'){
   this.camera.position.set(d.x-(this.shorelineView?410:950),this.shorelineView?24:217,d.z+(this.shorelineView?1120:1940));
   this.camera.lookAt(d.x+155,20,d.z+258);
  }else if(d.id==='pine'){
   const quay=mooringSites.find(site=>site.id==='pine')!;
   if(elevation==='quay'){this.camera.position.set(quay.x+44,4.4,quay.z+106);this.camera.lookAt(quay.x-15,14,quay.z-6);}
   else if(this.shorelineView){this.camera.position.set(d.x-d.rz*.11,29,d.z+d.rx*.87);this.camera.lookAt(d.x-d.rz*.42,26,d.z+d.rx*.44);}
   else{this.camera.position.set(d.x-300,440,d.z+625);this.camera.lookAt(d.x+27,17,d.z);}
  }else if(this.shorelineView&&d.id==='lighthouse'){const pier=mooringSites.find(m=>m.id==='lighthouse')!;this.camera.position.set(pier.x+260*pier.dx,48,pier.z+260*pier.dz);this.camera.lookAt(d.x,terrainHeight(d,d.x,d.z)*.60,d.z);}else if(street){this.camera.position.copy(street.position);this.camera.lookAt(street.target);}else if(this.shorelineView&&d.id==='town'){const p=townPoint(d,d.x-20,d.z+d.rz*.85);this.camera.position.set(p.x,26,p.z);this.camera.lookAt(d.x,32,d.z);}else if(this.shorelineView&&d.id==='cove'){const p=covePoint(d,d.x+20,d.z+25),target=covePoint(d,d.x-50,d.z-170);this.camera.position.set(p.x,11,p.z);this.camera.lookAt(target.x,32,target.z);}else if(this.shorelineView){if(d.id==='harbor')this.camera.position.set(d.x-d.rz*.62,11,d.z+20);else this.camera.position.set(d.x+20,11,d.z+(d.id==='cove'?25:d.bay?-d.rz*.72:d.rz*1.12));this.camera.lookAt(d.x-50,32,d.z-(d.id==='cove'?170:d.rz*.10));}else if(d.id==='town'){const p=townPoint(d,d.x-190,d.z+1830);this.camera.position.set(p.x,480,p.z);this.camera.lookAt(d.x+40,54,d.z);}else{this.camera.position.set(d.x-s*1.65*(d.id==='town'?-1:1),d.height+s*1.30,d.z+s*1.95*(d.id==='town'?-1:1));this.camera.lookAt(d.x,d.height*.22,d.z);}this.camera.fov=this.streetView||this.churchView?53:this.shorelineView?58:43;this.camera.updateProjectionMatrix();if(street)this.overviewFocus.copy(street.target);else this.overviewFocus.set(d.x,d.height*.3,d.z);}
  else{const hotel=allLandforms.find(d=>d.id==='hotel')!;this.camera.position.set(hotel.x+390,42,hotel.z);this.camera.up.set(0,1,0);this.camera.lookAt(hotel.x,42,hotel.z+65);this.overviewFocus.set(hotel.x,35,hotel.z);this.camera.fov=43;this.camera.updateProjectionMatrix();}
  const landingTarget=this.taskLandingTarget(),landingDistance=landingTarget?this.flight.position.distanceTo(landingTarget.position):Infinity;
  this.taskLandingActive=!!landingTarget&&this.hud.landingAutoAllowed&&(this.flight.state==='AIRBORNE'?landingDistance<3000&&this.flight.altitude<350:landingDistance<1000);

  const trailAirborne=this.flight.state==='AIRBORNE';if(!frozen){if(this.trailVelocity&&trailAirborne&&dt>0&&dt<.1){const up=new T.Vector3(0,1,0).applyQuaternion(this.model.root.quaternion),force=this.flight.velocity.clone().sub(this.trailVelocity).multiplyScalar(1/dt).add(new T.Vector3(0,9.81,0)),load=Math.min(6,Math.abs(force.dot(up))/9.81);this.trailLoad+=(load-this.trailLoad)*(1-Math.exp(-dt*5));}else this.trailLoad=1;this.trailVelocity=this.flight.velocity.clone();}
  const cloudMass=this.weatherEffects.cloudImmersionAt(this.flight.position);
  const moisture=Math.min(.99,(this.weather.localWeather==='rain'?.96:this.weather.localWeather==='fog'?.99:this.weather.localWeather==='cloudy'?.79:.60)+cloudMass*.35);
  this.wingtipTrails.update(frozen?0:dt,this.model.root,this.camera,this.aircraft.id,this.aircraft.span,this.condensation.update(frozen?0:dt,{id:this.aircraft.id,speed:this.flight.airspeed,liftSpeed:this.aircraft.tuning.liftSpeed,airborne:trailAirborne,performingStunt:this.flight.rolling||!!this.flight.maneuver,loadFactor:this.trailLoad,moisture}));
  if(this.journal.active||this.mission.state==='RUNNING')this.feature=undefined;
  const course=this.hud.course;
  course.locked=!!(this.racing||this.trial||this.feature||this.journal.active||this.mission.state==='RUNNING');
  if(this.hud.mapOpen())course.forward=this.feature?.points??[];
  if(this.started&&!frozen&&this.flight.state!=='CRASHED'){
   const passed=course.update(this.flight.position);
   if(passed){this.audio.cue('checkpoint');this.hud.toast(passed);}
  }
  const target=this.started&&!this.photo.active?this.navigationTarget():undefined;
  const compassForward=this.compassForward.set(0,0,-1).applyQuaternion(this.model.root.quaternion);const compassHeading=Math.hypot(compassForward.x,compassForward.z)>.08?-Math.atan2(compassForward.x,-compassForward.z):this.flight.heading;this.beacon.update(target?.kind==='photo'||target?.kind==='custom'?undefined:target,this.camera,this.elapsed);this.hud.navigation(compassHeading,this.flight.position.x,this.flight.position.z,target,this.flight.position.y);
  this.model.updateDetail(this.camera.position,this.qualityId==='high'||this.qualityId==='ultra'||this.qualityId==='cinema');
  this.model.updateInstruments(frozen?0:dt,this.flight.airspeed,this.flight.altitude,this.chase.view.id==='cockpit',this.flight.throttle,this.flight.velocity.y,this.flight.engineHeat,this.flight.surfaceInput.pitch,this.flight.surfaceInput.roll,this.flight.surfaceInput.yaw);this.raceField?.render(interpolation,frozen?0:dt);this.world.updateView(this.camera.position,this.camera.fov,this.renderer.domElement.height);
  const metered=lensExposure(light,this.camera.position,this.camera.getWorldDirection(this.lensAxis),this.weatherEffects.cloudImmersionAt(this.camera.position));
  this.renderer.toneMappingExposure=adaptExposure(this.renderer.toneMappingExposure,metered,dt);
  this.fxaa.uniforms.filmTime.value=this.elapsed;this.fxaa.uniforms.stormFlash.value=this.storm.localFlash;this.fxaa.uniforms.adriaticDay.value=clock.day;this.pirateScene.update(this.elapsed,this.journal.pirateBoatVisible,this.journal.pirateWreckVisible,this.world.ocean.heightAt(pirateBoatPosition.x,pirateBoatPosition.z),clock.nightness);
  this.cloudPass.setAirLight(light.solar,this.daylight.sunColor,clock.solarElevation,weather.coverage,weather.rain,clock.hour,this.weather.clearing);
  const celestialLight=this.daylight.celestialReflection;
  const propLight=this.propellerLight;
  propLight.ambient=light.ambient;
  propLight.sun.set(light.solar.x,light.solar.y,light.solar.z,light.sun);
  propLight.moon.set(...clock.moonDirection,light.moon*.85);
  this.model.setPropellerLight(propLight);
  this.model.setNightness(clock.nightness,celestialLight*(1-.74*cloudMass),weather.rain);
  this.world.setAircraftLight(clock.nightness,celestialLight,weather.rain,propLight);
  if(this.raceField)for(const rival of this.raceField.rivals){
   rival.model.setPropellerLight(propLight);
   rival.model.setNightness(clock.nightness,celestialLight,weather.rain);
   rival.model.updateDetail(this.camera.position,this.qualityId==='high'||this.qualityId==='ultra'||this.qualityId==='cinema');
  }
  this.glare.setAtmosphere(clock.warm,clock.nightness,weather.rain,celestialLight);this.islandSurface.sun.copy(this.daylight.sunDirection);this.islandSurface.setNightness(clock.nightness);this.islandSurface.setWetness(weather.wetness);this.weatherEffects.update(frozen?0:dt,this.camera,weather.rain,weather.wind,this.weather.cell?'cloudy':this.weather.localWeather,weather.fogFar,this.started?this.flight.velocity:undefined,this.chase.view.id==='overhead',clock.hour);this.daylight.setCloudLayout(this.weatherEffects.cloudLayout);
  // Cloud optical depth is integrated per view ray, preserving height and distance layers.
  this.weatherEffects.setLighting(light.solar,light.keyColor,clock.day,light.sun,clock);const lightFocus=this.started?this.flight.position:this.overviewFocus;this.daylight.update(lightFocus,this.camera,this.started&&!frozen,frozen?0:dt);this.world.ocean.deferMirror=this.daylight.updatedTerrainShadows;this.world.ocean.setLighting(this.daylight.sunDirection,this.daylight.sunColor,this.daylight.fogColor,lightFocus,clock.day,clock.moonDirection,clock.solarDirection,this.daylight.moonlight);this.route.update(this.mission,this.elapsed);this.route.root.visible=false;this.raceVisual.update(this.race,this.elapsed,this.camera);this.fireworks.update(frozen?0:dt,this.fireworksPreview?undefined:this.flight.position);if(this.fireworksPreview&&!this.fireworks.points.visible)this.previewFireworks();
  this.audio.backgroundMusic(this.flight.position,frozen||!this.started||this.flight.state==='CRASHED');
  this.audio.hotelMusic(this.flight.position,this.flight.state!=='AIRBORNE'&&this.flight.state!=='CRASHED',frozen||!this.started||this.flight.state==='CRASHED');
  this.audio.harborHorn(frozen||!this.started||this.flight.state==='CRASHED'?0:dt,this.flight.position,this.flight.heading,()=>this.world.nearbyHarborHorn(this.flight.position));
  this.audio.ambience(frozen||!this.started?0:dt,this.flight.position,!!this.moored,clock.nightness,weather.rain,weather.wind,clock.hour);
  this.audio.update(this.flight.shaftPower,this.flight.airspeed,this.flight.state!=='AIRBORNE',frozen||!this.started||this.flight.state==='CRASHED',weather.rain,weather.wind,this.aircraft.id,this.installed.some(p=>p.kind==='engine')?1.09:this.installed.some(p=>p.kind==='propeller')?.95:1,!!this.moored,{buffet:this.flight.buffet,rpm:this.model.rotor.angularSpeed*60/(Math.PI*2),cockpit:this.chase.view.id==='cockpit',groundSpeed:this.flight.groundSpeed,planing:this.flight.planing});
  if(this.ghost&&this.started&&this.model.assetStatus.includes('GLB')){this.ghost.attach(this.model.root,this.scene);this.ghost.show(this.race.elapsed,this.race.state==='RUNNING');}

  const lensActive=this.started&&!frozen&&!this.moored&&this.flight.state!=='CRASHED'
   &&this.chase.view.id!=='overhead'&&(!this.racing||this.raceControls.motionBlur);
  if(!lensActive)this.accelerationBlur=0;
  const raceSpeed=this.racing?T.MathUtils.smoothstep(this.flight.airspeed,35,120):0;
  // Keep the wake readable through the takeoff run. Return to full shutter at speed.
  const shutter=.22+.78*T.MathUtils.smoothstep(this.flight.altitude,0,8);
  this.fxaa.uniforms.flightMotion.value=lensActive?Math.max(this.accelerationBlur,raceSpeed)*shutter:0;
  this.cloudPass.focus.value=this.photo.focusDistance;
  this.fxaa.uniforms.printStock.value=this.photo.active?this.photo.film:0;
  if(this.photo.active){
   const ev=this.renderer.toneMappingExposure;
   this.renderer.toneMappingExposure=ev*2**this.photo.exposure;
   this.renderScene(dt);
   this.renderer.toneMappingExposure=ev;
   const issue=this.feature,check=this.checkPhoto();
   this.photo.presented(issue?issue.subject.name+' · '+frameNotes[check]:'',check==='ready');
  }else this.renderScene(dt);
  this.metrics.frame(performance.now());this.benchmark.sample(performance.now(),this.composer.renderTarget1.width,this.composer.renderTarget1.height);

  this.hudTime+=dt;if(this.hudTime>.1){const metrics=this.metrics.snapshot;if(this.autoQuality&&!frozen&&this.started){const next=this.resolution.update(this.hudTime,metrics.mean,metrics.samples);if(next!==undefined&&this.setRenderScale(next)){this.cloudPass.setResolution(this.cloudScale()*Math.min(1,this.renderScale/.85));this.resizeRenderTargets();this.metrics.reset();}}this.hudTime=0;
   this.dispatch.setCurrent(this.feature?.edition);
   this.hud.get('pause-flights').hidden=this.racing||this.trial||!!this.journal.active||this.mission.state==='RUNNING'||this.flight.state==='CRASHED';
   this.hud.update(this.flight,this.mission,this.paused,this.started,!this.racing&&(!!this.journal.active||!!this.feature||this.mission.state==='RUNNING'));this.hud.landing(this.flight,this.world.landingWaterAt(this.flight.position,this.flight.groundTrack,this.flight.groundSpeed),this.started,this.taskLandingActive);this.hud.weather(this.weather.localWeather,this.weather.automatic);this.hud.clock(clock,this.clock.automatic,this.clock.selection);const berth=this.world.moorings.nearest(this.flight.position);this.hud.docking(berth.name,Math.hypot(this.flight.position.x-berth.berth.x,this.flight.position.z-berth.berth.z),this.flight.state!=='AIRBORNE'&&this.flight.state!=='CRASHED',this.flight.groundSpeed,!!this.moored);this.hud.get('viewport').dataset.hour=clock.hour.toFixed(3);this.hud.get('viewport').dataset.timeOfDay=clock.phase;this.hud.get('viewport').dataset.stars=this.daylight.starStrength.toFixed(3);this.hud.get('viewport').dataset.nightLights=JSON.stringify(this.world.lightStatus);this.hud.get('viewport').dataset.weather=this.weather.localWeather;this.hud.get('viewport').dataset.rain=weather.rain.toFixed(3);if(this.overviewIsland&&!this.started)this.hud.get('location').textContent=`${this.overviewIsland.name} · 地形预览`;this.hud.get('viewport').dataset.fps=metrics.fps.toFixed(1);this.hud.get('viewport').dataset.frameMean=metrics.mean.toFixed(2);this.hud.get('viewport').dataset.frameP95=metrics.p95.toFixed(2);this.hud.get('viewport').dataset.frameMax=metrics.max.toFixed(2);this.hud.get('viewport').dataset.frameHitches=String(metrics.hitches);this.hud.get('viewport').dataset.frameSamples=String(metrics.samples);this.hud.get('viewport').dataset.quality=this.qualityId;this.hud.get('viewport').dataset.renderScale=this.renderScale.toFixed(3);this.hud.get('performance-readout').textContent=metrics.samples?`${this.autoQuality?'自动 · '+qualityPresets[this.qualityId].name+' · ':''}${metrics.fps.toFixed(0)} FPS · 平均 ${metrics.mean.toFixed(1)} ms · P95 ${metrics.p95.toFixed(1)} ms`:'正在采样帧时间…';this.hud.get('viewport').dataset.drawCalls=String(this.renderer.info.render.calls);this.hud.get('viewport').dataset.triangles=String(this.renderer.info.render.triangles);this.hud.get('viewport').dataset.model=this.model.assetStatus;this.hud.get('viewport').dataset.aircraft=this.aircraft.id;this.hud.get('viewport').dataset.camera=this.chase.view.id;this.hud.rpm(this.model.rotor.angularSpeed*60/(Math.PI*2),this.flight.engineHeat);this.hud.get('viewport').dataset.propellerRpm=String(Math.round(this.model.rotor.angularSpeed*60/(Math.PI*2)));this.hud.get('viewport').dataset.bank=this.flight.bank.toFixed(4);this.hud.get('viewport').dataset.maneuver=this.flight.maneuver??'none';this.hud.get('viewport').dataset.environment=this.world.assetStatus;
   if(this.racing&&this.started){this.raceUI.update(this.race,this.aircraft.id,()=>this.resetRace(),this.ghost,this.raceControls,this.flight,this.raceField,this.fireworks.celebrating,this.journal.lastSettlement);this.hud.setRaceMap(raceCourse,this.race.index,raceLaunch,raceLine);this.hud.get('reset').innerHTML='重新比赛 <kbd>R</kbd>';this.hud.get('viewport').dataset.race=this.race.state;this.hud.get('viewport').dataset.raceLap=String(this.race.lap);}
  }
 }
 private taskLandingTarget():LandingDestination|undefined{
  const job=this.journal.activeJob,active=this.journal.active,stage=this.journal.storyStage;
  if(this.racing||!job||!active||this.journal.departurePending||this.journal.storyRequest==='accepted')return;
  if(stage?.kind==='rescue')return{name:'求救渔船 · 静止接人',position:this.rescuePosition().clone(),rescue:true};
  if(stage?.kind==='crew')return{name:'蓝帆船 · 船侧会合点',position:pirateBoatStop,outward:new T.Vector3(0,0,1),crew:true};
  if(stage&&stage.kind!=='dock')return;
  if(!stage&&(!active.observed||this.journal.scenicStop))return;
  const site=mooringSites.find(s=>s.id===(stage?.island??job.to));
  if(!site)return;
  return{name:site.name,position:site.berth.clone(),outward:new T.Vector3(site.dx,0,site.dz)};
 }
 private navigationTarget():NavigationTarget|undefined{
  if(this.flight.state==='CRASHED')return;
  if(this.racing){const target=this.race.current;return target?this.race.recovering?{name:'返回进门侧',position:target.position.clone().addScaledVector(target.normal,-350),kind:'race'}:{...target,kind:'race'}:undefined;}
  if(this.mission.current)return this.mission.index===0&&this.flight.position.y<30?undefined:{...this.mission.current,kind:'mission'};
  const active=this.journal.active,c=this.journal.jobs.find(c=>c.id===active?.id);
  if(!active)return this.feature?.target(this.flight.position)??this.hud.course.target(this.flight.position.y);
  if(!c||this.journal.departurePending)return;
  if(this.journal.activityTarget)return{...this.journal.activityTarget,kind:'commission'};if(this.journal.storyStage?.kind==='rescue')return{name:'求救渔船 · 静止接人',position:this.rescuePosition(),kind:'commission'};if(this.journal.scenicStop)return{...this.journal.scenicStop,kind:'commission'};
  if(this.journal.storyStage?.kind==='takeoff')return;
  if(this.journal.observationTarget)return{...this.journal.observationTarget,kind:'commission'};
  const site=mooringSites.find(i=>i.id===c.to)!;return{name:site.name,position:site.berth,kind:'commission'};
 }
 private preserveSceneDepth(pass:OutputPass|ShaderPass){
  // TAAU reads the original depth after these colour-only passes recycle the composer buffers.
  pass.material.depthWrite=false;pass.material.depthTest=false;
  const render=pass.render.bind(pass);
  pass.render=(renderer,write,read,deltaTime,maskActive)=>{
   const clearDepth=renderer.autoClearDepth;
   renderer.autoClearDepth=false;
   try{render(renderer,write,read,deltaTime,maskActive);}finally{renderer.autoClearDepth=clearDepth;}
  };
 }
 private setRenderScale(scale:number){
  const next=this.antiAliasing==='taau'?Math.min(.85,scale):scale;
  if(this.renderScale===next)return false;
  this.renderScale=next;return true;
 }
 private renderScene(dt:number){
  this.model.motionTag.value=this.antiAliasing==='taa'?1:0;
  this.temporal?.setRigidPose(this.model.root);
  const render=()=>this.composer.render(dt);if(this.temporal)this.temporal.withJitter(render);else render();}
 private basePixelRatio(){
  const requested=Number(this.graphics.height)/innerHeight;
  return Math.min(this.renderer.capabilities.maxTextureSize/Math.max(innerWidth,innerHeight),Number.isFinite(requested)?requested:1);
 }
 // An adaptive resolution step only reallocates offscreen targets. Changing
 // the displayed canvas width/height clears the frame already presented.
 private resizeRenderTargets(base=this.basePixelRatio()){
  const ratio=base*this.renderScale;
  this.composer.setPixelRatio(ratio);
  this.fxaa.uniforms.resolution.value.set(1/Math.max(1,Math.floor(innerWidth*ratio)),1/Math.max(1,Math.floor(innerHeight*ratio)));
 }
 private resize=()=>{
  this.camera.aspect=innerWidth/innerHeight;this.camera.updateProjectionMatrix();
  const base=this.basePixelRatio();
  const ratio=base*(this.autoQuality||this.antiAliasing==='taau'?1:this.renderScale);
  const canvas=this.renderer.domElement;
  if(this.renderer.getPixelRatio()!==ratio)this.renderer.setPixelRatio(ratio);
  if(canvas.width!==Math.floor(innerWidth*ratio)||canvas.height!==Math.floor(innerHeight*ratio)
   ||canvas.style.width!==innerWidth+'px'||canvas.style.height!==innerHeight+'px')this.renderer.setSize(innerWidth,innerHeight);
  this.composer.setSize(innerWidth,innerHeight);
  this.resizeRenderTargets(base);
  this.temporal?.setOutputSize(canvas.width,canvas.height);
 };
 dispose(){this.journal.resetFlight();this.dispatch.dispose();this.photo.dispose();this.journalUI.dispose();this.disposed=true;this.loop.stop();this.input.dispose();this.cockpitLook.dispose();document.removeEventListener('visibilitychange',this.visibility);this.audio.dispose();window.removeEventListener('resize',this.resize);this.scene.remove(this.model.root);this.model.dispose();this.scene.remove(this.beacon.root);this.beacon.dispose();this.wingtipTrails.dispose();this.world.disposeInactiveTerrain();this.scene.traverse(obj=>{if(obj instanceof T.Points&&obj.material instanceof T.PointsMaterial){obj.material.map?.dispose();obj.geometry.dispose();obj.material.dispose();}if(obj instanceof T.Mesh){obj.geometry.dispose();for(const m of Array.isArray(obj.material)?obj.material:[obj.material])m.dispose();}});this.storm.dispose();this.raceField?.dispose();this.ghost?.dispose();this.fireworks.dispose();this.raceUI.offer.remove();this.weatherEffects.dispose();this.world.ocean.dispose();this.islandSurface.dispose();this.daylight.dispose();for(const pass of this.composer.passes)pass.dispose();this.composer.dispose();this.renderer.dispose();}
}
