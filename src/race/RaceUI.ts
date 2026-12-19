import type {RaceField} from './RaceField';
import type {RaceControls} from './RaceControls';
import type {FlightController} from '../aircraft/FlightController';
import type {RaceGhost} from './RaceGhost';
import type {AircraftId} from '../aircraft/FlightConfig';
import type {Settlement} from '../journey/FlightAssessment.ts';
import type {RaceManager} from './RaceManager.ts';
import {raceGuidance} from './RaceGuidance';
import {getRaceAircraft} from './RaceAircraft.ts';
import {raceDifficulties} from './RacePilot.ts';
import {formatTime} from '../missions/MissionManager.ts';
import {raceCourse,raceLine,raceStops} from './RaceCourse.ts';

const stages=raceStops.map((island,i)=>({
 name:i===0?'起点':island.name,
 end:raceCourse.findIndex((gate,index)=>gate.islandId===island.id&&raceCourse[index+1]?.islandId!==island.id),
}));
const raceDistance=(raceLine.at(-1)!.distance/1000).toFixed(1);
const gapLabel=(delta:number)=>Math.abs(delta)<.05?'并列':(delta<0?'领先 ':'落后 ')+Math.abs(delta).toFixed(1)+' 秒';
const signedGap=(delta:number)=>Math.abs(delta)<.05?'0.0':(delta<0?'−':'+')+Math.abs(delta).toFixed(1);
function stageTime(sectors:readonly number[],end:number,begin:number){
 const start=begin<0?0:sectors[begin];
 return sectors[end]===undefined||start===undefined?undefined:sectors[end]-start;
}

export class RaceUI{
 readonly offer:HTMLDialogElement;
 private readonly panel:HTMLElement;
 private readonly signal:HTMLElement;
 private reportKey='';
 constructor(app:HTMLElement,readonly returnAircraft:string){
  app.insertAdjacentHTML('beforeend',`
   <dialog id="race-invitation" aria-labelledby="race-offer-title">
    <div class="eyebrow">GARDEN HOTEL / SCHNEIDER MEMORIAL</div>
    <h2 id="race-offer-title">来一场海上竞速？</h2>
    <p>从花园酒店外海同时起飞，经军港岛、风车小镇和珊瑚群岛，在港口基地冲线。</p>
    <p>参考航线 ${raceDistance} km · 5 道主航门 · 首门中心高 160 米</p>
    <div class="race-offer-actions">
     <a class="primary" href="./aircraft.html?race=1&aircraft=mc72&returnAircraft=${returnAircraft}">选择竞速机与难度 ↗</a>
     <button id="race-decline" class="text-button">继续飞行游览</button>
    </div>
   </dialog>
   <output id="race-signal" hidden aria-live="assertive"></output>
   <aside id="race-status" hidden aria-label="比赛进度">
    <small id="race-division">施耐德纪念赛 / 群岛竞速</small>
    <div id="race-aircraft"></div>
    <h2 id="race-phase"></h2>
    <b id="race-timer">00:00.0</b>
    <p id="race-next"></p>
    <p id="race-guidance" aria-live="polite"></p>
    <p id="race-gap" role="status"></p>
    <p id="race-sector"></p>
    <p id="race-best"></p>
    <p id="race-laps"></p>
    <div class="race-options">
     <label class="ghost-option"><input id="race-motion" type="checkbox" checked> 高速动态模糊</label>
     <label class="ghost-option" title="渐进键盘响应、自动协调转弯与轻微升力补偿"><input id="race-assist" type="checkbox" checked> 平稳转弯辅助</label>
     <label class="ghost-option"><input id="race-ghost" type="checkbox" checked> 个人最佳幽灵</label>
     <p id="race-ghost-note"></p>
    </div>
    <div id="race-finish" hidden>
     <p id="race-reward"></p>
     <details id="race-report" open>
      <summary>分段成绩</summary>
      <p id="race-liftoff"></p>
      <table aria-label="分段成绩">
       <thead><tr><th>航段</th><th>用时</th><th title="与该航段最快对手的用时差（秒）">段差</th><th title="分段空速（km/h）">出段</th></tr></thead>
       <tbody>${stages.map(stage=>`<tr><th scope="row">${stage.name}</th><td></td><td></td><td></td></tr>`).join('')}</tbody>
      </table>
     </details>
     <button id="race-retry">再赛一次 ↻</button>
    </div>
    <p class="race-shortcut">R 随时重赛 · 完赛后 Enter 再赛</p>
    <a class="race-exit" href="./?aircraft=${returnAircraft}&launch=1&berth=harbor">结束比赛，继续游览 ↗</a>
   </aside>`);
  this.signal=app.querySelector('#race-signal')!;
  this.offer=app.querySelector('#race-invitation')!;this.panel=app.querySelector('#race-status')!;
  app.querySelector('#race-decline')!.addEventListener('click',()=>this.close());
  this.offer.addEventListener('cancel',()=>this.close());
 }
 get blocking(){return this.offer.open;}
 invite(){this.offer.showModal();}
 close(){this.offer.close();}
 update(race:RaceManager,aircraft:AircraftId,retry:()=>void,ghost?:RaceGhost,controls?:RaceControls,flight?:FlightController,field?:RaceField,celebrating=false,settlement?:Settlement){
  const signal=race.state==='COUNTDOWN'?String(Math.ceil(race.countdown)):
   race.state==='RUNNING'&&race.elapsed<.85?'起飞':'';
  if(this.signal.textContent!==signal){
   this.signal.hidden=!signal;
   this.signal.textContent=signal;
   this.signal.dataset.launch=String(signal==='起飞');
  }
  this.panel.hidden=celebrating;
  document.body.classList.add('race-playing');
  if(celebrating)return;
  const get=(id:string)=>this.panel.querySelector<HTMLElement>('#'+id)!;
  const terminal=race.state==='COMPLETED'||race.state==='FAILED';
  this.panel.dataset.terminal=String(terminal);
  get('race-division').textContent='施耐德纪念赛 / '+raceDifficulties[field?.difficulty??'standard'].label;
  get('race-aircraft').textContent=getRaceAircraft(aircraft).name;
  get('race-phase').textContent=race.state==='COUNTDOWN'?'等待发令'
   :race.state==='READY'?'起飞，前往计时起点':race.state==='COMPLETED'?`第 ${field?.place??1} 名完赛`
   :race.state==='FAILED'?'比赛中断':`第 ${field?.place??1} / ${(field?.rivals.length??2)+1} 名`;
  get('race-timer').textContent=formatTime(race.elapsed);
  get('race-next').textContent=race.current?race.current.name:'';
  const guide=flight?raceGuidance(race,flight):{message:'',warning:false};
  const hints=get('race-guidance');
  if(hints.textContent!==guide.message)hints.textContent=guide.message;
  hints.dataset.warning=String(guide.warning);

  const sector=race.sectors.length,last=race.sectors[sector-1]??0,previous=race.sectors[sector-2]??0;
  const best=ghost?.best?.sectors[sector-1],delta=best===undefined?undefined:last-best;
  get('race-sector').textContent=terminal?'':sector
   ?`第 ${sector} 段 · ${formatTime(last-previous)}${delta===undefined?'':' / 对比个人最佳 '+signedGap(delta)+' 秒'}`
   :'绿灯同时起跑 · 依次穿过主航门';
  const gap=field?.splitGap(race),gapText=!terminal&&gap&&race.elapsed-gap.at<=5
   ?`同门 · ${gap.rival} · ${gapLabel(gap.delta)}`:'';
  const gapPanel=get('race-gap');
  if(gapPanel.textContent!==gapText)gapPanel.textContent=gapText;
  gapPanel.dataset.behind=String((gap?.delta??0)>.05);
  const standings=field?.rivals.map(r=>`${r.name} · ${r.race.state==='FAILED'?'退赛':r.race.state==='COMPLETED'?formatTime(r.race.elapsed):`${r.race.sectors.length}/${raceCourse.length} 赛段`}`)??[];
  if(field?.winner)standings.unshift(`冠军 · ${field.winner}`);
  get('race-laps').textContent=standings.join('\n');

  const motion=get('race-motion') as HTMLInputElement;
  motion.checked=controls?.motionBlur??true;
  motion.onchange=()=>{if(controls)controls.motionBlur=motion.checked;motion.blur();};
  const assist=get('race-assist') as HTMLInputElement;
  assist.checked=controls?.enabled??true;
  assist.onchange=()=>{if(controls){controls.enabled=assist.checked;controls.reset();}assist.blur();};
  const toggle=get('race-ghost') as HTMLInputElement;
  toggle.disabled=!ghost?.best;
  toggle.checked=ghost?.enabled??true;
  toggle.onchange=()=>{if(ghost)ghost.enabled=toggle.checked;toggle.blur();};
  get('race-ghost-note').textContent=ghost?.best?'淡青色线框 · 本机型最佳航迹':'首次完赛后解锁';
  get('race-best').textContent=ghost?.bestTime===undefined?'':`本机最佳 · ${formatTime(ghost.bestTime)}`;

  get('race-finish').hidden=!terminal;
  const completed=race.state==='COMPLETED';
  get('race-report').hidden=!completed;
  get('race-reward').textContent=completed&&settlement?`评价 ${settlement.score}/100 · +${settlement.total} 航空币 · +${settlement.reputation} 竞速声望`:'';
  (get('race-retry') as HTMLButtonElement).onclick=()=>{(document.activeElement as HTMLElement)?.blur();retry();};
  if(completed)this.updateReport(race,field);
  else this.reportKey='';
 }

 private updateReport(race:RaceManager,field?:RaceField){
  const key=race.elapsed+'|'+(field?.rivals.map(rival=>rival.race.sectors.length).join('/')??'');
  if(this.reportKey===key)return;
  this.reportKey=key;
  const liftoff=this.panel.querySelector('#race-liftoff')!;
  liftoff.textContent=race.takeoffTime===undefined?'':`离水用时 ${race.takeoffTime.toFixed(1)} 秒 · 分段空速 km/h`;
  const rows=this.panel.querySelectorAll<HTMLTableRowElement>('#race-report tbody tr');
  stages.forEach(({end},i)=>{
   const begin=stages[i-1]?.end??-1,time=stageTime(race.sectors,end,begin);
   const competitors=field?.rivals.flatMap(rival=>{
    const duration=stageTime(rival.race.sectors,end,begin);
    return duration===undefined?[]:[duration];
   })??[];
   const speed=race.gateSpeeds[end];
   const cells=rows[i].cells;
   cells[1].textContent=time===undefined?'—':formatTime(time);
   cells[2].textContent=time===undefined||!competitors.length?'—':signedGap(time-Math.min(...competitors));
   cells[3].textContent=speed===undefined?'—':String(Math.round(speed*3.6));
  });
 }
}
