import {islandNotes,type Note} from './IslandNotes.ts';
import {editions,type Edition} from './PhotoFlights.ts';
import {commitProgress,journalKey,progressStorage,workshopKey} from './ProgressStorage.ts';
import {coastalCheckpoint,observationCheckpoint} from '../missions/GeographicCheckpoints.ts';
import {canTalkToPirateCrew,pirateBoatStop} from './AirPirate.ts';
import {coveCampSite} from '../world/CoveCamp.ts';
import {landingProfile} from '../aircraft/LandingGuidance.ts';
import {resolveAircraftId} from '../aircraft/AircraftCatalog.ts';
import {mooringSites} from '../world/Moorings.ts';
import {storyJobs,storyJob,storyStepTarget,escortLimits,airPirateJobId,lighthouseSearchId,lighthouseReturnId,rescueWaterDeparture} from './StoryMissions.ts';
import {FlightAssessment,reputationContracts} from './FlightAssessment.ts';
import type {Settlement} from './FlightAssessment.ts';
import type {Role} from '../upgrades/Workshop.ts';
import {Workshop} from '../upgrades/Workshop.ts';
import {aircraftJobs,clubActivities,jobWaypoint} from './AircraftJobs.ts';
import type {AviationJob} from './AircraftJobs.ts';
import {islands as coreIslands,hotelIsland} from '../world/WorldConfig.ts';
const islands=[...coreIslands,hotelIsland];
export const commissions=[
 {id:'hotel-arrival',from:'harbor',to:'hotel',title:'花园酒店的留声机',detail:'从港口飞往花园酒店岛，在栈桥外海平稳着水，减速至18 km/h以下，按 F 靠泊。着水停靠后可听到酒店留声机播放的音乐。'},
 {id:'post',from:'harbor',to:'town',title:'跨海邮袋',detail:'首次邮航练习。按 F 解缆，离开栈桥后加速起飞，循罗盘飞往小镇。进入进近阶段后若坠机，可选重飞再次练习。'},
 {id:'return-post',from:'town',to:'harbor',title:'给基地的回信',detail:'邮务员把回执交给你。带回基地完成第二段邮航，积攒首次改装的酬金。'},
 {id:'tour',from:'town',to:'lighthouse',title:'钟楼到灯塔',detail:'带访客沿海飞往灯塔岛，完成观光后靠泊灯塔栈桥。'},
 {id:'navigation',from:'lighthouse',to:'harbor',via:'lighthouse',title:'守灯人的导航课',detail:'先飞过灯塔岛外海观察点（海拔60–250米），再返回港口靠泊。'},
 {id:'supplies',from:'pine',to:'harbor',title:'军港巡护回执',detail:'从巡护站带回旧港巡查记录，靠泊港口交给补给员。'},
 {id:'survey',from:'coral',to:'pine',via:'coral',title:'浅海观察笔记',detail:'低空经过珊瑚岛外海观察点（海拔60–250米），把记录送到军港巡护站。'},

];
export interface MailProgress {phase:'departure'|'cruise'|'approach';event:'unseen'|'offered'|'accepted'|'declined'|'completed'}
export interface JournalSave {version:1;islandNotes?:string[];photoFlights?:Record<string,1|2>;bestScores?:Record<string,number>;replays?:string[];storyEvents?:Record<string,'accepted'|'declined'|'completed'>;discoveries?:string[];mail?:Record<string,MailProgress>;storyProgress?:Record<string,number>;visited:string[];docked:string[];completed:string[];entries:string[];airSeconds:number;distance:number;photos:number;raceWinner:boolean;recordCommissions?:string[];livery:'original'|'azure'|'ivory'}
const empty=():JournalSave=>({version:1,visited:[],docked:[],completed:[],entries:[],airSeconds:0,distance:0,photos:0,raceWinner:false,livery:'original'});
export class FlightJournal {
 readonly workshop:Workshop;readonly assessment=new FlightAssessment();pendingSettlement?:Settlement;private scoreReplay=false;lastSettlement?:Settlement;
 private settle(title:string,role:Role,place=0){
  const records=this.data.recordCommissions;
  if(!place&&this.active&&records&&!records.includes(this.active.id))records.push(this.active.id);
  const r=this.assessment.result(role,place),extra=this.story&&this.data.storyEvents?.[this.story.id]==='completed'?40:0;
  if(extra)r.reputation=Math.min(15,r.reputation+2);
  const id=place?undefined:this.active?.id;
  if(id){
   this.data.bestScores??={};
   this.data.bestScores[id]=Math.max(this.data.bestScores[id]??0,r.score);
  }
  if(id&&this.data.replays)this.data.replays=this.data.replays.filter(task=>task!==id);
  const earnsReward=place>0||!this.scoreReplay;
  const base=earnsReward?250+extra:0,bonus=earnsReward?r.bonus:0,reputation=earnsReward?r.reputation:0;
  if(earnsReward)this.workshop.reward(role,bonus,reputation,extra,false);
  try{if(this.storage)commitProgress(this.storage,{[journalKey]:JSON.stringify(this.data),[workshopKey]:JSON.stringify(this.workshop.snapshot())});}catch{}
  this.lastSettlement=this.pendingSettlement={title,role,...r,base,bonus,reputation,total:base+bonus,balance:this.workshop.credits,
   bestScore:id?this.data.bestScores?.[id]:undefined,scoreReplay:!earnsReward};

 }

 reputationNeeded(id:string){return id.startsWith('veteran-')?30:0;}
 reputationRole(id:string):Role{return id.endsWith('tourism')?'tourism':id.endsWith('racing')?'racing':'rescue';}
 isRevealed(id:string){return id!==airPirateJobId||this.data.discoveries?.includes('cove-logbook')===true||this.data.completed.includes('secret')||this.data.completed.includes(airPirateJobId);}
 private storyRequestState:'unseen'|'offered'|'accepted'='unseen';private storySteady=0;
 get storyRequest(){
  if(!this.story||[airPirateJobId,lighthouseSearchId,lighthouseReturnId].includes(this.story.id)||this.story.id.startsWith('redwing-ambassador-'))return undefined;
  return this.data.storyEvents?.[this.story.id]??this.storyRequestState;
 }
 get routeChoice(){
  if(this.stopIndex!==1)return;
  if(this.story?.id==='story-m5-1')return {island:'lighthouse',height:145,name:'灯塔外海合影',prompt:'莉娜想选明信片的封面。沿原线拍小镇红瓦，或改飞灯塔外海，平稳取景三秒。两线都接续花园酒店。',accept:'改飞灯塔',direct:'拍小镇红瓦'};
  if(this.story?.id==='story-mc-1')return {island:'town',height:220,name:'小镇外海高速校验',prompt:'机械师给出两条试飞线。走军港完成航向检查，或改飞小镇外海，以至少280 km/h平飞三秒。两线都接续珊瑚岛测速。',accept:'飞高速校验线',direct:'走军港航线'};
 }
 get storyRequestTarget(){
  const s=this.storyStage;if(!s)return undefined;
  const choice=this.routeChoice;
   if(choice)return {name:choice.name,position:coastalCheckpoint(choice.island,choice.height,880)};
  const altitude=this.aircraft==='mc72'?250:150;
  const main=storyStepTarget(s).position;
  const left=coastalCheckpoint(s.island,altitude,960,-800);
  const right=coastalCheckpoint(s.island,altitude,960,800);
  const clearance=(point:typeof left)=>Math.hypot(point.x-main.x,point.z-main.z);
  return{name:this.aircraft==='m5'?'乘客加拍海岸全景':this.aircraft==='mc72'?'机械师追加平飞检查':'巡护员追加沿岸侦察',
   position:clearance(left)>=clearance(right)?left:right};
 }
 chooseStoryRequest(accept:boolean){
  if(!this.story||!['offered','accepted'].includes(this.storyRequest??''))return;
  if(accept){this.data.storyEvents??={};this.data.storyEvents[this.story.id]='accepted';this.storySteady=0;this.persist();}
  else{this.data.storyEvents??={};this.data.storyEvents[this.story.id]='declined';this.persist();}
 }
 get guidedMail(){return this.active?.id==='post'||this.active?.id==='return-post';}
 get mailProgress(){return this.guidedMail?this.data.mail?.[this.active!.id]:undefined;}
 get mailDestination(){return this.guidedMail?mooringSites.find(s=>s.id===this.activeJob?.to):undefined;}
 get mailPhotoTarget(){return {name:'小镇海岸明信片 · 80–220米',position:coastalCheckpoint('town',150,880,250)};}
 chooseMailEvent(accept:boolean){
  if(this.mailProgress?.event!=='offered'&&!(this.mailProgress?.event==='accepted'&&!accept))return;
  this.mailProgress.event=accept?'accepted':'declined';
  this.note(accept?'邮务员：沿罗盘去海岸取景，80–220米平稳掠过即可。':'邮务员：先把邮袋送到，照片下次再拍。');
 }
 mailHint='';
 mailApproach=false;
 private steadyPhotoSeconds=0;
 aircraft='redwing';
 get story(){return this.active?storyJob(this.active.id):undefined;}
 get storyStage(){return this.story?.steps[this.stopIndex];}
 get storyIndex(){return this.stopIndex;}
 get nextStory(){return storyJobs.find(j=>j.aircraft===this.aircraft&&!this.data.completed.includes(j.id)&&(!j.previous||this.data.completed.includes(j.previous)));}
 storyLocked(id:string){const j=storyJob(id);return !!j?.previous&&!this.data.completed.includes(j.previous);}
 canBoard(id:string,berth?:string){if(berth===rescueWaterDeparture)return id===lighthouseReturnId&&!this.storyLocked(id);const j=storyJob(id);return !!berth&&((['post','return-post'].includes(id)&&(!this.data.completed.includes(id)||this.data.replays?.includes(id))&&!!this.data.mail?.[id])||berth===this.jobs.find(c=>c.id===id)?.from||!!j&&(this.data.storyProgress?.[id]??0)>0);}
 private advanceStory(alternateTitle?:string){
  const chapter=this.story;if(!chapter)return;
  const step=chapter.steps[this.stopIndex++];
  this.data.storyProgress??={};
  if(this.stopIndex<chapter.steps.length){
   this.data.storyProgress[chapter.id]=this.stopIndex;
   this.note('故事进展 · '+(alternateTitle??step.title+' · '+step.message));
   return;
  }
  delete this.data.storyProgress[chapter.id];
  if(!this.data.completed.includes(chapter.id))this.data.completed.push(chapter.id);
  this.settle(chapter.title,this.aircraft==='m5'?'tourism':this.aircraft==='mc72'?'racing':'rescue');
  this.active=undefined;
  this.note('章节完成 · '+chapter.title);
 }
 private pirateDepartureReady=false;
 get pirateBoatVisible(){return this.active?.id===airPirateJobId&&this.stopIndex>=2;}
 get pirateWreckVisible(){return this.active?.id===airPirateJobId&&this.stopIndex>=4;}
 get pirateRendezvous(){return this.active?.id===airPirateJobId&&this.storyStage?.kind==='crew';}
 talkToPirateCrew(position:{x:number;z:number},onWater:boolean,speedKmh:number){
  if(!this.pirateRendezvous||!canTalkToPirateCrew(position,onWater,speedKmh))return;
  const reply=this.storyStage!.message;
  this.pirateDepartureReady=true;
  this.advanceStory();
  return reply;
 }
 private stopIndex=0;
 departurePending=false;
 get activeJob(){return this.jobs.find(c=>c.id===this.active?.id);}
 activityTarget?:ReturnType<typeof jobWaypoint>;
 festivalStage=0;
 activitySeconds=0;
 recordPhotoFlight(edition:Edition,leg:number){
  const progress=this.data.photoFlights??={};
  const previous=progress[edition.id]??0;
  if(previous===2||leg!==previous+1)return false;
  if(leg===1){progress[edition.id]=1;this.note('空中画报 · '+edition.title+' · 首张已收录');return false;}
  progress[edition.id]=2;
  this.workshop.reward('tourism',0,10,0,false);
  // Store the two-shot issue and first-publication fee in a single desktop snapshot.
  try{if(this.storage)commitProgress(this.storage,{[journalKey]:JSON.stringify(this.data),[workshopKey]:JSON.stringify(this.workshop.snapshot())});}catch{}
  this.note('空中画报 · '+edition.title+' · 稿酬 250 航空币');
  return true;
 }
 recordActivityPhoto(framed:boolean,companion:boolean){
  this.photo();
  if(this.active?.id!=='sunset-card'||this.active.observed)return;
  if(!framed)return '请在17至20时靠近酒店，将酒店放进取景框';
  this.active.observed=true;const title=companion?'双翼与晚霞':'酒店的晚霞';this.note(title);return title+' · 请靠泊酒店交片';
 }
 get scenicStop(){if(this.active&&!this.active.observed&&this.activityTarget)return this.activityTarget;if(this.storyRequest==='accepted')return this.storyRequestTarget;if(this.active?.id==='hotel-scenic'&&this.tourRequest==='accepted')return this.tourPhotoTarget;if(this.mailProgress?.event==='accepted')return this.mailPhotoTarget;if(this.storyStage){const stage=this.storyStage;return stage.kind==='takeoff'&&!stage.target?undefined:storyStepTarget(stage);}const c=this.activeJob;return c?.stops?.[this.stopIndex]?jobWaypoint(c.stops[this.stopIndex]):undefined;}
 get observationTarget(){
  const via=this.activeJob?.via;
  return via&&this.active&&!this.active.observed?observationCheckpoint(via):undefined;
 }
 get stepCount(){if(this.story)return this.story.steps.length;return this.activeJob?.stops?.length??6;}
 get rescueRemaining(){return Math.max(0,5-this.rescueSeconds);}
 private rescueSeconds=0;private jobSeconds=0;
 get taskHint(){if(this.storyRequest==='accepted')return '临时委托 · 海拔 '+this.storyRequestTarget!.position.y+'±45米 · '+(this.aircraft==='mc72'?'空速≥280':this.aircraft==='m5'?'空速≤150':'空速≤230')+'km/h · 坡度<10° · 平飞 '+this.storySteady.toFixed(1)+'/3秒';if(this.active?.id==='hotel-scenic'){
 const comfort=this.assessment.seconds?Math.round(100*(1-this.assessment.roughSeconds/this.assessment.seconds)):100;
 return ' · 乘客平稳度 '+comfort+'%'+(this.tourRequest==='accepted'?' · 取景 '+this.tourPhotoSeconds.toFixed(1)+'/3秒 · 80–160米、≤145km/h、坡度≤8°':' · 轻柔转弯，保持低速观光');
 }if(this.guidedMail)return ' · '+this.mailHint;if(this.storyStage){const s=this.storyStage;return ` · 阶段 ${this.stopIndex+1}/${this.stepCount} · ${s.brief??s.message}`+(s.minKmh?' · 至少'+s.minKmh+' km/h':'')+(s.maxKmh?' · 不超过'+s.maxKmh+' km/h':'');}const c=this.activeJob,step=c?.stops?.[this.stopIndex];return (this.aircraft==='m5'&&this.active?' · 乘客平稳度 '+Math.round(this.assessment.seconds>0?100*(1-this.assessment.roughSeconds/this.assessment.seconds):100)+'% · 避免急转与超速 ':'')+(step?[(step.minKmh?'至少'+step.minKmh+' km/h':''),(step.maxKmh?'不超过'+step.maxKmh+' km/h':'')].filter(Boolean).join(' · '):'')+(c?.limit?' · 空中剩余 '+Math.ceil(Math.max(0,c.limit-this.jobSeconds))+' 秒':'');}
 rescueUpdate(dt:number,onWater:boolean,speed:number,distance:number){
  if(this.storyStage?.kind!=='rescue'||!Number.isFinite(dt)||dt<=0||dt>.2)return false;
  if(distance<100&&speed>5)this.assessment.rescueApproach+=dt;
  this.rescueSeconds=onWater&&speed<=2/3.6&&distance<=35?this.rescueSeconds+dt:0;
  if(this.rescueSeconds<5-1e-7)return false;
  this.advanceStory();this.rescueSeconds=0;return true;
 }
 escortUpdate(dt:number,airborne:boolean,distance:number,heightDifference:number){
  const required=this.storyStage?.escortSeconds;
  if(!required||!Number.isFinite(dt)||dt<=0||dt>.2)return false;
  const formation=airborne&&distance>=escortLimits.minDistance&&distance<=escortLimits.maxDistance&&Math.abs(heightDifference)<=escortLimits.maxHeightDifference;
  this.activitySeconds=formation?this.activitySeconds+dt:0;
  if(this.activitySeconds<required-1e-7)return false;
  this.activitySeconds=0;this.activityTarget=undefined;this.advanceStory();return true;
 }
 allowed(id:string){if(!this.isRevealed(id))return false;if(id==='return-post'&&!this.data.completed.includes('post'))return false;if(this.storyLocked(id))return false;if(this.workshop.reputation[this.reputationRole(id)]<this.reputationNeeded(id))return false;const c=this.jobs.find(c=>c.id===id);return !!c&&(!c.aircraft||c.aircraft===this.aircraft);}
 docking(speed:number,distance:number){this.assessment.docking(speed,distance);const grade=speed<2&&distance<15?'精准靠泊':speed<3.5?'平稳靠泊':'安全靠泊';const text=grade+' · '+Math.round(speed*3.6)+' km/h · 距泊位 '+Math.round(distance)+' m';this.note(text);return text;}
 private charter=this.drawCharter();
 private drawCharter(previous?:string){const ports=islands.filter(i=>i.id!=='hotel'&&i.id!==previous&&i.id!=='cove');const dest=ports[Math.floor(Math.random()*ports.length)];return {id:'charter',from:'hotel',to:dest.id,title:'酒店水上出租机',detail:'接上旅客，飞往'+dest.name+'栈桥。交付后酒店将收到新的预约。'};}
 tourRequest:'unseen'|'offered'|'accepted'|'declined'|'completed'='unseen';
 tourPhotoSeconds=0;
 get tourPhotoTarget(){return {name:'酒店留影 · 80–160米，平飞3秒',position:coastalCheckpoint('hotel',110,1000,-640)};}
 chooseTourRequest(accept:boolean){
  if(this.tourRequest!=='offered'&&!(this.tourRequest==='accepted'&&!accept))return;
  this.tourRequest=accept?'accepted':'declined';this.tourPhotoSeconds=0;
  this.note(accept?'乘客：谢谢！想从海上拍下酒店，请按罗盘去取景。':'乘客：好的，按原航线返回酒店。');
 }
 readonly jobs:AviationJob[]=[{id:'hotel-scenic',aircraft:'m5',from:'hotel',to:'hotel',title:'酒店晨风观光',detail:'在花园酒店接客，低速飞临珊瑚浅海，再返回酒店。乘客可能提出取景请求，可接受或跳过；保持平稳能获得更高评价。',stops:[{island:'coral',name:'珊瑚浅海观景',altitude:120,maxKmh:145},{island:'hotel',name:'酒店返航观景',altitude:110,maxKmh:145}]}, ...clubActivities,...commissions,...storyJobs,...aircraftJobs,...reputationContracts,this.charter];
 landing(sink:number,bank:number){this.assessment.landing(sink,bank);const angle=Math.abs(bank)*180/Math.PI;const grade=sink<1&&angle<4?'轻柔着水':sink<2&&angle<8?'平稳着水':'着水成功';const text=grade+' · 下沉 '+sink.toFixed(1)+' m/s · 坡度 '+Math.round(angle)+'°';this.note(text);return text;}
 data=empty();active?:{id:string;observed:boolean};private saveTime=0;private previous?:{x:number;z:number};private storage?:Pick<Storage,'getItem'|'setItem'>;
 constructor(storage?:Pick<Storage,'getItem'|'setItem'>){this.workshop=new Workshop(storage);try{this.storage=storage??progressStorage();const v=JSON.parse(this.storage?.getItem(journalKey)??'null');if(v?.version===1){
  if(Array.isArray(v.islandNotes))this.data.islandNotes=islandNotes.filter(n=>v.islandNotes.includes(n.key)).map(n=>n.key);
  this.data.photoFlights={};
  for(const {id} of editions){
   const leg=v.photoFlights?.[id];
   if(leg===1||leg===2)this.data.photoFlights[id]=leg;
  }
  this.data.discoveries=Array.isArray(v.discoveries)&&v.discoveries.includes('cove-logbook')?['cove-logbook']:[];this.data.mail={};for(const id of ['post','return-post']){const m=v.mail?.[id];if(m&&['departure','cruise','approach'].includes(m.phase)&&['unseen','offered','accepted','declined','completed'].includes(m.event))this.data.mail[id]={phase:m.phase,event:m.event};}this.data.storyEvents={};for(const j of storyJobs){const state=v.storyEvents?.[j.id];if(state==='accepted'||state==='declined'||state==='completed')this.data.storyEvents[j.id]=state;}this.data.storyProgress={};for(const j of storyJobs){const n=v.storyProgress?.[j.id];if(Number.isInteger(n)&&n>=0&&n<j.steps.length)this.data.storyProgress[j.id]=n;}const ids=islands.map(d=>d.id);for(const key of ['visited','docked','completed'] as const)this.data[key]=Array.isArray(v[key])?[...new Set<string>(v[key].filter((s:unknown)=>typeof s==='string'&&(key==='completed'?[...this.jobs.map(c=>c.id),'secret','rescue','passengers','escort-flyingboat','m5-garden','story-rw-1','story-rw-2','story-rw-3']:ids).includes(s)))]:[];this.data.entries=Array.isArray(v.entries)?v.entries.filter((s:unknown)=>typeof s==='string'&&s.length<180).slice(-40):[];for(const key of ['airSeconds','distance','photos'] as const)this.data[key]=Number.isFinite(v[key])?Math.max(0,Math.min(1e8,v[key])):0;if(Array.isArray(v.recordCommissions))this.data.recordCommissions=this.data.completed.filter(id=>v.recordCommissions.includes(id));this.data.replays=Array.isArray(v.replays)?this.data.completed.filter(id=>v.replays.includes(id)):[];this.data.bestScores={};for(const job of this.jobs){const score=v.bestScores?.[job.id];if(Number.isInteger(score)&&score>=0&&score<=100)this.data.bestScores[job.id]=score;}this.data.raceWinner=v.raceWinner===true;this.data.livery=v.livery==='azure'||v.livery==='ivory'?v.livery:'original';if(!this.unlocked(this.data.livery))this.data.livery='original';}}catch{}}
 logObservation(n:Note){
  const records=this.data.islandNotes??=[];
  if(records.includes(n.key))return;
  records.push(n.key);
  this.note(n.name+' · '+n.title);this.persist();
 }
 persist(){try{this.storage?.setItem(journalKey,JSON.stringify(this.data));}catch{}}
 private note(text:string){this.data.entries.push(new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date())+' · '+text);this.data.entries=this.data.entries.slice(-40);this.persist();}
 unlocked(id:string){return id==='original'||id==='azure'&&this.data.visited.length>=3||id==='ivory'&&((this.data.recordCommissions??this.data.completed).length>=2||this.data.raceWinner);}
 selectLivery(id:string){if(!this.unlocked(id)||!['original','azure','ivory'].includes(id))return false;this.data.livery=id as JournalSave['livery'];this.persist();return true;}
 replay(id:string,berth?:string){return this.data.completed.includes(id)&&this.accept(id,berth,true);}
 accept(id:string,berth?:string,replay=false){const c=this.jobs.find(c=>c.id===id);if(!this.allowed(id)||!c||this.active||!this.canBoard(id,berth)||(!replay&&!['charter','hotel-scenic'].includes(id)&&this.data.completed.includes(id)))return false;
 this.scoreReplay=replay&&!['charter','hotel-scenic'].includes(id);
 if(replay&&!this.data.replays?.includes(id)){
  this.data.replays??=[];this.data.replays.push(id);
  delete this.data.storyProgress?.[id];delete this.data.storyEvents?.[id];delete this.data.mail?.[id];
 }
 this.departurePending=berth==='harbor';this.storyRequestState='unseen';this.storySteady=0;this.pirateDepartureReady=false;this.tourRequest='unseen';this.tourPhotoSeconds=0;this.mailHint='按 F 解缆，离开栈桥后加速起飞';this.mailApproach=false;this.assessment.reset();this.steadyPhotoSeconds=0;this.stopIndex=storyJob(id)?this.data.storyProgress?.[id]??0:0;this.rescueSeconds=0;this.jobSeconds=0;if(['post','return-post'].includes(id)){this.data.mail??={};this.data.mail[id]??={phase:'departure',event:'unseen'};this.mailApproach=this.data.mail[id].phase==='approach';}this.activityTarget=undefined;this.activitySeconds=0;this.festivalStage=0;this.active={id,observed:!['sunset-card','bay-festival'].includes(id)&&!c.stops?.length&&!c.via};this.note('接取委托 · '+c.title);return true;}
 cancel(){if(this.active){this.note('取消委托 · '+this.jobs.find(c=>c.id===this.active!.id)!.title);this.active=undefined;}}
 interruptForRecovery(){
  this.previous=undefined;
  this.rescueSeconds=this.steadyPhotoSeconds=this.storySteady=this.tourPhotoSeconds=0;
  if(this.storyStage?.kind==='escort')this.activitySeconds=0;
  this.pirateDepartureReady=false;
 }
 resetFlight(){this.interruptForRecovery();this.cancel();this.persist();}
 update(dt:number,p:{x:number;y:number;z:number},airborne:boolean,berth?:string,speedKmh=0,bank=0,coralSignal=false,recordVisit=true,seaMail=false){
  if(!Number.isFinite(dt)||dt<=0||dt>.2||![p.x,p.y,p.z].every(Number.isFinite))return [];
  if(airborne&&p.y>=30)this.departurePending=false;
  this.saveTime+=dt;if(this.saveTime>=30){this.saveTime=0;this.persist();}
  const messages:string[]=[];
  if(!this.isRevealed(airPirateJobId)&&(berth==='cove'||p.y<80&&Math.hypot(p.x-coveCampSite.x,p.z-coveCampSite.z)<180)){
   this.data.discoveries??=[];this.data.discoveries.push('cove-logbook');const text='发现隐藏委托 · 篝火旁的旧飞行日志 · 靠泊隐湾后按 J 查看共享任务';this.note(text);messages.push(text);this.persist();
  }
  if(airborne){this.data.airSeconds+=dt;if(this.previous){const d=Math.hypot(p.x-this.previous.x,p.z-this.previous.z);if(d<200)this.data.distance+=d;}}this.previous={x:p.x,z:p.z};
  if(recordVisit)for(const island of islands){if(p.y<450&&Math.hypot((p.x-island.x)/island.rx,(p.z-island.z)/island.rz)<1.25&&!this.data.visited.includes(island.id)){this.data.visited.push(island.id);}}
  if(recordVisit&&berth&&islands.some(island=>island.id===berth)&&!this.data.docked.includes(berth)){this.data.docked.push(berth);if(!this.data.visited.includes(berth))this.data.visited.push(berth);}
  if(this.guidedMail){
   const progress=this.mailProgress!,destination=this.mailDestination!;
   const distance=Math.hypot(p.x-destination.berth.x,p.z-destination.berth.z);
   const before=progress.phase+progress.event;
   if(airborne&&p.y>25&&progress.phase==='departure')progress.phase='cruise';
   if(this.active!.id==='post'&&airborne&&progress.event==='unseen'&&distance<2400)progress.event='offered';
   if(progress.event==='accepted'){
    const target=this.mailPhotoTarget.position;
    if(airborne&&p.y>=80&&p.y<=220&&Math.abs(bank)<.18&&Math.hypot(p.x-target.x,p.z-target.z)<260){
     progress.event='completed';this.photo();messages.push('明信片已拍摄 · 邮务员：谢谢！现在去小镇栈桥交付。');
    }
   }
   if(airborne&&distance<1400&&progress.event!=='accepted')progress.phase='approach';
   this.mailApproach=progress.phase==='approach';
   const profile=landingProfile(resolveAircraftId('?aircraft='+this.aircraft,null));
   this.mailHint=progress.event==='accepted'?'支线取景 · 80–220米，机翼放平，接近金色航标':progress.phase==='departure'?'阶段1/4 · F解缆，轻加油驶离栈桥；Shift加速，达到起飞速度后抬头':progress.phase==='cruise'?'阶段2/4 · 循罗盘巡航，建议海拔120–250米':airborne?'阶段3/4 · 开阔水面进近，空速 '+profile.minKmh+'–'+profile.maxKmh+' km/h；接水前下降率≤'+profile.maxTouchdownSink+' m/s':'阶段4/4 · 收油滑行，35米内且低于18 km/h按F靠泊';
   if(before!==progress.phase+progress.event)this.persist();
  }
  const job=this.activeJob;if(job&&airborne)this.jobSeconds+=dt;
  if(job?.limit&&this.jobSeconds>job.limit){this.note('任务超时 · '+job.title);this.active=undefined;messages.push('任务超时 · 可回出发栈桥重新接取');return messages;}
  if(this.story&&this.stopIndex>=1&&this.storyRequest==='unseen')this.storyRequestState='offered';
  if(this.storyRequest==='accepted'){
   const target=this.storyRequestTarget!;
   const speedOK=this.aircraft==='mc72'?speedKmh>=280:speedKmh<=(this.aircraft==='m5'?150:230);
   const steady=airborne&&speedOK&&Math.abs(bank)<Math.PI/18&&Math.abs(p.y-target.position.y)<45&&Math.hypot(p.x-target.position.x,p.z-target.position.z)<300;
   this.storySteady=steady?this.storySteady+dt:0;
   if(this.storySteady>=3-1e-7){
    const alternate=this.routeChoice;
    this.data.storyEvents??={};this.data.storyEvents[this.story!.id]='completed';if(this.aircraft==='m5')this.photo();this.persist();
    if(alternate)this.advanceStory(alternate.name+'完成');
    messages.push('临时委托完成 · 本章结算额外40航空币，最多增加2点声望 · 继续原航程');
   }
   return messages;
  }
  if(this.storyStage){const s=this.storyStage;let passed=false;
   if(s.kind==='takeoff'){
    const fromPirateBoat=this.story?.id===airPirateJobId&&!!s.target;
    if(fromPirateBoat&&!airborne&&Math.hypot(p.x-pirateBoatStop.x,p.z-pirateBoatStop.z)<450&&!berth)this.pirateDepartureReady=true;
    passed=airborne&&p.y>=30&&(!fromPirateBoat||this.pirateDepartureReady);
   }
   else if(s.kind==='dock')passed=!airborne&&berth===s.island;
   else if(s.kind==='flyover'){const target=storyStepTarget(s);passed=(!s.requiresBonfire||coralSignal)&&airborne&&Math.abs(p.y-(s.altitude??150))<65&&speedKmh>=(s.minKmh??0)&&speedKmh<=(s.maxKmh??Infinity)&&Math.hypot(p.x-target.position.x,p.z-target.position.z)<(s.radius??240);}
   if(s.photoSeconds){
    this.steadyPhotoSeconds=passed&&Math.abs(bank)<=Math.PI/18?this.steadyPhotoSeconds+dt:0;
    passed=this.steadyPhotoSeconds>=s.photoSeconds-1e-7;
    if(passed){this.photo();this.steadyPhotoSeconds=0;}
   }
   if(passed){if(this.routeChoice){this.data.storyEvents??={};this.data.storyEvents[this.story!.id]='declined';}const title=s.title;this.advanceStory();messages.push(s.brief?s.message:'故事进展 · '+title+(this.active?' · '+this.storyStage?.title:' · 本章完成'));}return messages;
  }
  if(this.active?.id==='hotel-scenic'){
   if(this.stopIndex>=1&&this.tourRequest==='unseen')this.tourRequest='offered';
   if(this.tourRequest==='accepted'){
    const target=this.tourPhotoTarget.position;
    const steady=airborne&&p.y>=80&&p.y<=160&&speedKmh<=145&&Math.abs(bank)<=8*Math.PI/180&&Math.hypot(p.x-target.x,p.z-target.z)<260;
    this.tourPhotoSeconds=steady?this.tourPhotoSeconds+dt:0;
    if(this.tourPhotoSeconds>=3-1e-7){this.tourRequest='completed';this.photo();messages.push('乘客：拍到了！谢谢你的平稳驾驶，现在回酒店吧。');}
    else return messages;
   }
  }
  const stop=this.scenicStop,step=job?.stops?.[this.stopIndex];
  const altitudeOK=step?Math.abs(p.y-stop!.position.y)<75:p.y>=40&&p.y<=350;
  if(!this.activityTarget&&!this.guidedMail&&stop&&airborne&&altitudeOK&&speedKmh>=(step?.minKmh??0)&&speedKmh<=(step?.maxKmh??Infinity)&&Math.hypot(p.x-stop.position.x,p.z-stop.position.z)<260){this.stopIndex++;messages.push('航程打卡 · '+stop.name+' '+this.stopIndex+'/'+this.stepCount);if(!this.scenicStop)this.active!.observed=true;}
  const c=this.jobs.find(c=>c.id===this.active?.id);if(c&&this.active){const target=this.observationTarget?.position;if(target&&airborne&&p.y>=60&&p.y<=250&&Math.hypot(p.x-target.x,p.z-target.z)<220){this.active.observed=true;}if(c.id==='packet-ferry'&&(seaMail||berth==='hotel'))this.note(seaMail?'邮戳 · 海上交邮':'邮戳 · 码头交邮');if((berth===c.to||seaMail&&c.id==='packet-ferry')&&this.active.observed){if(!this.data.completed.includes(c.id))this.data.completed.push(c.id);if(c.id==='charter'){this.charter=this.drawCharter(c.to);this.jobs[this.jobs.indexOf(c)]=this.charter;}this.settle(c.title,this.aircraft==='m5'?'tourism':this.aircraft==='mc72'?'racing':'rescue');this.active=undefined;this.note('完成委托 · '+c.title);messages.push('委托完成 · '+c.title);}}
  return messages;
 }
 photo(){this.data.photos++;this.note('摄影留念 · 第'+this.data.photos+'张');}
 raceFinished(place:number){this.settle('施耐德纪念赛','racing',place);if(place===1)this.raceWon();}
 raceWon(){if(!this.data.raceWinner){this.data.raceWinner=true;this.note('施耐德纪念赛 · 首次完赛');}}
}
