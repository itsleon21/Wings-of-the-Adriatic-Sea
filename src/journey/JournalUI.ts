import {storyJobs,storyJob,airPirateJobId,airPirateLetter} from './StoryMissions';
import {mountArchive} from './SaveArchive';
import {WorkshopPanel} from '../upgrades/WorkshopPanel';
import {FlightJournal} from './FlightJournal';
import {islands as coreIslands,hotelIsland} from '../world/WorldConfig';
const islands=[...coreIslands,hotelIsland];
export class JournalUI{
 readonly dialog:HTMLDialogElement;private hint:HTMLElement;private journal:FlightJournal;private berth:()=>string|undefined;private taskSection='';private page='tasks';private viewer?:WorkshopPanel;private eventPanel:HTMLElement;private waitForCoral?:()=>void;private waitForEscort?:()=>void;
 constructor(app:HTMLElement,journal:FlightJournal,berth:()=>string|undefined,photo:()=>void,waitForCoral?:()=>void,waitForEscort?:()=>void){this.journal=journal;this.berth=berth;this.waitForCoral=waitForCoral;this.waitForEscort=waitForEscort;
 const tools=document.createElement('div');tools.className='journey-tools';tools.innerHTML='<button id="open-journal">航行手册 <kbd>J</kbd></button><button id="open-photo">摄影 <kbd>P</kbd></button>';(app.querySelector('.deck-shortcuts')??app).append(tools);tools.querySelector('#open-journal')!.addEventListener('click',()=>this.toggle());tools.querySelector('#open-photo')!.addEventListener('click',photo);
 this.hint=document.createElement('aside');this.hint.className='commission-hint';this.hint.hidden=true;app.append(this.hint);
 this.eventPanel=document.createElement('aside');this.eventPanel.className='mail-event play-ui';this.eventPanel.hidden=true;this.eventPanel.setAttribute('aria-label','途中电报');this.eventPanel.innerHTML='<small>POSTAL RADIO / 途中电报</small><p>小镇邮务员想要一张海岸明信片。愿意绕行取景吗？可随时放弃，继续送信。</p><button data-mail-choice="yes">绕行取景</button><button data-mail-choice="no">直接送信</button>';
 this.eventPanel.querySelector('[data-mail-choice=yes]')!.addEventListener('click',()=>{if(this.journal.story)this.journal.chooseStoryRequest(true);else if(this.journal.active?.id==='hotel-scenic')this.journal.chooseTourRequest(true);else this.journal.chooseMailEvent(true);this.updateHint();});
 this.eventPanel.querySelector('[data-mail-choice=no]')!.addEventListener('click',()=>{if(this.journal.story)this.journal.chooseStoryRequest(false);else if(this.journal.active?.id==='hotel-scenic')this.journal.chooseTourRequest(false);else this.journal.chooseMailEvent(false);this.updateHint();});
 app.append(this.eventPanel);
 this.dialog=document.createElement('dialog');this.dialog.className='journal-book';this.dialog.setAttribute('aria-label','群岛航行手册');this.dialog.innerHTML='<header class="journal-masthead"><div><h1>群岛航行手册</h1><p class="journal-summary"></p></div><button aria-label="关闭航行手册">关闭 ×</button></header><nav class="journal-pages" aria-label="手册栏目"><button data-page="tasks">飞行任务</button><button data-page="records">航程记录</button><button data-page="settlement">任务结算</button></nav><div class="journal-content"><section data-panel="tasks" aria-label="飞行任务"><details class="task-archive"><summary>存档管理</summary><section class="save-archive"></section></details><nav class="journal-task-nav" aria-label="任务分类"></nav><section class="journal-task-panel" aria-label="任务列表"></section></section><section data-panel="records" hidden><section class="flight-records"><h2>最近的航程</h2><ol class="journal-entries"></ol></section></section><section data-panel="settlement" hidden><div class="settlement-content"><p>完成委托或竞赛后，这里显示本次酬金与驾驶评价。</p></div></section><p class="journal-footnote">故事章节按顺序解锁，已完成阶段会保存；取消、坠毁或换机后，可在任一栈桥重新接取已开始的章节。普通委托仍需从出发港接取。</p></div>';app.append(this.dialog);this.dialog.querySelector('header button')!.addEventListener('click',()=>this.close());for(const button of this.dialog.querySelectorAll<HTMLButtonElement>('[data-page]'))button.onclick=()=>{this.page=button.dataset.page!;this.selectPage();};this.selectPage();mountArchive(this.dialog.querySelector('.save-archive')!,this.journal,()=>this.refresh());this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.close();});
 }
 private selectPage(){this.dialog.querySelector('.journal-content')!.scrollTop=0;this.dialog.querySelector('.journal-footnote')!.toggleAttribute('hidden',this.page!=='tasks');this.dialog.classList.toggle('workshop-open',this.taskSection==='workshop'&&this.page==='tasks');this.viewer?.dispose();this.viewer=undefined;if(this.page==='tasks')this.renderTasks();for(const panel of this.dialog.querySelectorAll<HTMLElement>('[data-panel]'))panel.hidden=panel.dataset.panel!==this.page;for(const b of this.dialog.querySelectorAll('[data-page]'))b.setAttribute('aria-pressed',String((b as HTMLElement).dataset.page===this.page));}
 openWorkshop(){this.dialog.classList.add('hangar-workshop');this.page='tasks';this.taskSection='workshop';this.refresh();this.selectPage();if(!this.open)this.dialog.showModal();}
 showSettlement(){const r=this.journal.pendingSettlement??this.journal.lastSettlement;if(!r)return;this.journal.pendingSettlement=undefined;const host=this.dialog.querySelector('.settlement-content')!;host.replaceChildren();const title=document.createElement('h2');title.textContent=r.title;const body=document.createElement('div');body.className='settlement-card';body.innerHTML=`<small>FLIGHT COMPLETED</small><h3>本次评价 ${r.score} / 100${r.bestScore===undefined?'':' · 最高 '+r.bestScore}</h3><p>${r.reason}</p>${r.scoreReplay?'<p>本次重飞已记录评分，首次通关酬金已结算。</p>':''}<dl><div><dt>基础酬金</dt><dd>${r.base}</dd></div><div><dt>驾驶表现奖励</dt><dd>+${r.bonus}</dd></div><div><dt>合计航空币</dt><dd>+${r.total}</dd></div><div><dt>${r.role==='tourism'?'观光':r.role==='rescue'?'救援':'竞速'}声望</dt><dd>+${r.reputation}</dd></div></dl><p>余额 ${r.balance} 航空币 · ${r.balance>=600?'已可购买入门部件':'距600币入门部件还差 '+(600-r.balance)+' 币'}</p><a href="./aircraft.html?aircraft=${this.journal.aircraft}">前往机库改装 ↗</a>`;const standards=document.createElement('section');standards.className='settlement-standards';const heading=document.createElement('h3');heading.textContent='评价标准';const rules=document.createElement('ol');for(const text of r.criteria){const li=document.createElement('li');li.textContent=text;rules.append(li);}standards.append(heading,rules);body.append(standards);const chapter=storyJobs.find(j=>j.title===r.title);if(chapter){const next=storyJobs.find(j=>j.previous===chapter.id);const section=document.createElement('section');section.className='story-next';const p=document.createElement('p');p.textContent=chapter.steps.at(-1)!.message;section.append(p);if(next){const button=document.createElement('button');button.textContent='继续下一章 · '+next.title;button.disabled=!!this.journal.active||!this.journal.canBoard(next.id,this.berth());button.onclick=()=>{if(this.journal.accept(next.id,this.berth())){this.close();this.updateHint();}};section.append(button);if(button.disabled){const note=document.createElement('p');note.textContent=next.departureLabel?'在救援海域停稳，或在灯塔岛靠泊后接取下一章。':'在'+islands.find(i=>i.id===next.from)!.name+'栈桥靠泊后接取下一章。';section.append(note);}}else{const p=document.createElement('p');p.textContent='这条故事线已完成，可继续探索或接取其他委托。';section.append(p);}body.prepend(section);}if(r.title==='跨海邮袋'){
 const continuation=document.createElement('button');continuation.textContent='接下一段 · 给基地的回信';continuation.disabled=!this.journal.canBoard('return-post',this.berth())||this.journal.data.completed.includes('return-post')||!!this.journal.active;continuation.onclick=()=>{if(this.journal.accept('return-post',this.berth())){this.close();this.updateHint();}};body.append(continuation);
 const message=document.createElement('p');message.textContent='邮务员：把这封回信带回基地吧。两段邮航后，到机库查看能负担的改装部件。';body.append(message);
 }
 if(r.title==='给基地的回信'){const p=document.createElement('p');p.textContent='首次往返邮航完成。进入机库的改装工坊，选择部件查看属性，再试飞比较操控变化。';body.append(p);}
 host.append(title,body);this.page='settlement';this.selectPage();if(!this.open)this.dialog.showModal();}
 get open(){return this.dialog.open;}
 close(){if(this.dialog.classList.contains('hangar-workshop')){location.href='./aircraft.html?aircraft='+this.journal.aircraft;return;}this.viewer?.dispose();this.viewer=undefined;this.dialog.close();(document.activeElement as HTMLElement)?.blur();}
 toggle(){if(this.open)this.close();else{this.refresh();this.dialog.showModal();}}
 updateHint(){const touring=this.journal.active?.id==='hotel-scenic';const event=this.journal.story?this.journal.storyRequest:touring?this.journal.tourRequest:this.journal.mailProgress?.event;
 this.eventPanel.querySelector('p')!.textContent=this.journal.story?(event==='accepted'?this.journal.taskHint:this.journal.routeChoice?.prompt??(this.journal.storyRequestTarget?.name??'途中临时委托')+'：愿意绕行完成一次3秒平飞检查吗？本章结算额外40航空币，最多增加2点声望。可以跳过。'):touring?(event==='accepted'?'乘客正在取景。保持80–160米、空速≤145km/h、坡度≤8°，在航标附近平飞3秒。':'乘客：能从海上拍一张酒店吗？愿意的话请绕行取景，也可以按原航线返航。'):'小镇邮务员想要一张海岸明信片。愿意绕行取景吗？可随时放弃，继续送信。';
 this.eventPanel.querySelector('[data-mail-choice=yes]')!.textContent=this.journal.story?(this.journal.routeChoice?.accept??'接受临时委托'):'绕行取景';this.eventPanel.querySelector('[data-mail-choice=no]')!.textContent=this.journal.story?(this.journal.routeChoice?.direct??'继续原航线'):touring?'继续原航线':'直接送信';this.eventPanel.hidden=event!=='offered'&&event!=='accepted';(this.eventPanel.querySelector('[data-mail-choice=yes]') as HTMLButtonElement).hidden=event==='accepted';if(this.journal.storyStage){const s=this.journal.storyStage;this.hint.hidden=false;this.hint.textContent=(this.journal.story?.title??'')+' · '+this.journal.taskHint+(s.kind==='rescue'?' · 船旁静止 '+this.journal.rescueRemaining.toFixed(1)+' / 5 秒':'');return;}const c=this.journal.jobs.find(c=>c.id===this.journal.active?.id);this.hint.hidden=!c;if(c){const destination=islands.find(i=>i.id===c.to)!.name,observation=this.journal.observationTarget?.position;if(this.journal.scenicStop){this.hint.textContent=c.title+' · '+this.journal.scenicStop.name+' · '+this.journal.scenicStop.position.y+' m '+this.journal.taskHint;return;}this.hint.textContent=c.title+' · '+(c.id==='rescue'&&!this.journal.active?.observed?'灯塔外海 · 35米内静止 '+this.journal.rescueRemaining.toFixed(1)+' 秒':observation?`观察点 X ${Math.round(observation.x)} / Z ${Math.round(observation.z)} · 60–250m`:`前往${destination}靠泊交付${this.journal.taskHint}`);}}
 refresh(){const d=this.journal.data;this.dialog.querySelector('.journal-summary')!.textContent=`委托 ${this.journal.jobs.filter(job=>d.completed.includes(job.id)).length}/${this.journal.jobs.length} · 航程 ${(d.distance/1000).toFixed(1)} km · 空中 ${Math.floor(d.airSeconds/60)} 分钟 · 照片 ${d.photos} 张`;
 this.renderTasks();
 const entries=this.dialog.querySelector('.journal-entries')!;entries.replaceChildren();
 const hasPirateRecord=(d.recordCommissions??d.completed).includes(airPirateJobId);
 if(hasPirateRecord){
  const letter=document.createElement('li');letter.textContent='《消失的空贼》 · '+airPirateLetter;
  const route=document.createElement('li');route.textContent='旧航线 · 隐秘海湾营地 → 珊瑚群岛篝火 → 蓝帆船 → 海蚀拱门 → 风车小镇档案馆';entries.append(letter,route);
 }for(const text of [...d.entries].reverse()){const li=document.createElement('li');li.textContent=text;entries.append(li);}if(!d.entries.length&&!hasPirateRecord)entries.textContent='第一段航程，从这里开始。';}
 private renderTasks(){
  this.viewer?.dispose();this.viewer=undefined;
  if(!this.taskSection&&!this.journal.data.completed.includes('return-post'))this.taskSection='first';
  if(!this.taskSection)this.taskSection=['redwing','m5','mc72'].includes(this.journal.aircraft)?this.journal.aircraft:'shared';
  const nav=this.dialog.querySelector('.journal-task-nav')!,panel=this.dialog.querySelector<HTMLElement>('.journal-task-panel')!;
  nav.replaceChildren();panel.replaceChildren();
  const labels=[['first','首航 · 邮袋与回信'],['redwing','红翼一号 · 救援与伴飞'],['m5','M5 · 观光'],['mc72','MC.72 · 竞速'],['shared','共享任务']];
  for(const [id,label] of labels){const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed',String(id===this.taskSection));b.onclick=()=>{this.taskSection=id;this.dialog.querySelector('.journal-content')!.scrollTop=0;this.renderTasks();(nav.querySelector('[aria-pressed=true]') as HTMLElement)?.focus();};nav.append(b);}
  this.dialog.classList.toggle('workshop-open',this.taskSection==='workshop'&&this.page==='tasks');
  if(this.taskSection==='workshop'){if(this.page==='tasks')this.viewer=new WorkshopPanel(panel,this.journal.workshop,this.journal.aircraft);return;}

  const intro=document.createElement('p');intro.className='task-section-note';
  intro.textContent=this.taskSection==='first'?'推荐首次体验。港口→小镇→港口，两段航程可积攒首次改装酬金。途中可选取景；进近失败选择重飞，任务进度会保留。':this.taskSection==='shared'?'三架飞机均可接取航空委托；着水与系泊时自动评价。':this.taskSection===this.journal.aircraft?'两条故事线，四项单线委托。每条故事线按章节解锁。':'可查看任务内容；请在机库换用对应飞机后执行。';panel.append(intro);if(this.taskSection!=='shared'&&this.taskSection!=='first'){const role=this.taskSection==='m5'?'tourism':this.taskSection==='mc72'?'racing':'rescue';const progress=document.createElement('p');progress.className='task-section-note';progress.textContent='声望 '+this.journal.workshop.reputation[role]+' / 30 · 达到30解锁专属进阶委托';panel.append(progress);}
  if(this.taskSection==='mc72'){
   const card=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p'),link=document.createElement('a');
   h.textContent='施耐德纪念赛';p.textContent='驾驶 MC.72 从花园酒店起飞，依次飞越军港岛、风车小镇与珊瑚群岛，率先抵达港口基地者获胜。';
   if(this.journal.aircraft==='mc72'&&!this.journal.active){
    link.href='./index.html?race=1&aircraft=mc72&launch=1&returnAircraft=mc72';link.textContent='开始竞速赛 ↗';
   }else if(this.journal.aircraft==='mc72'){
    link.textContent='请先完成或取消当前委托';link.setAttribute('aria-disabled','true');
   }else{link.href='./aircraft.html?aircraft=mc72';link.textContent='进入机库选择 MC.72';}
   card.append(h,p,link);if(this.journal.aircraft==='mc72'&&!this.journal.active){link.textContent='统一配置竞赛 ↗';link.href+='&configuration=stock';const modified=link.cloneNode(true) as HTMLAnchorElement;modified.textContent='改装配置竞赛 ↗';modified.href=link.href.replace('configuration=stock','configuration=modified');card.append(modified);}panel.append(card);
  }
  if(this.taskSection==='shared'&&this.journal.storyStage?.requiresBonfire&&this.waitForCoral){
   const wait=document.createElement('button');wait.textContent='等到傍晚 · 珊瑚篝火';
   wait.onclick=()=>{this.waitForCoral?.();this.close();};panel.append(wait);
  }
  const fleetSection=['redwing','m5','mc72'].includes(this.taskSection);
  if(this.taskSection==='redwing'&&this.journal.active?.id.startsWith('redwing-ambassador-')&&this.waitForEscort){
   const wait=document.createElement('button');wait.type='button';wait.textContent='停航时等到早班';
   wait.onclick=()=>{this.waitForEscort?.();this.close();};panel.append(wait);
  }
  const jobs=this.journal.jobs.filter(c=>this.journal.isRevealed(c.id)).filter(c=>this.taskSection==='first'?['post','return-post'].includes(c.id):this.taskSection==='shared'?!c.aircraft:c.aircraft===this.taskSection);
  if(fleetSection)jobs.sort((a,b)=>Number(!!storyJob(b.id))-Number(!!storyJob(a.id)));
  let group:string|undefined;
  for(const c of jobs){
   const chapter=storyJob(c.id);
   if(fleetSection){
    const label=chapter?.arc??'单线委托';
    if(label!==group){
     const heading=document.createElement('h2');heading.className='task-group-title';heading.textContent=label;panel.append(heading);group=label;
    }
   }
   const card=document.createElement('article'),h=document.createElement('h3'),p=document.createElement('p'),port=document.createElement('small'),b=document.createElement('button');
   h.textContent=c.title;p.textContent=c.detail;const from=islands.find(i=>i.id===c.from)!;const to=islands.find(i=>i.id===c.to)!;port.className='commission-route';port.textContent=chapter?.departureLabel?chapter.departureLabel+' → '+to.name:chapter?.steps.at(-1)?.kind==='rescue'?from.name+' → 北侧救援海域':from.id===to.id?from.name+'往返':from.name+' → '+to.name;
   const story=chapter;if(story){card.className='story-chapter';const label=document.createElement('small');label.textContent=story.arc+' · 第'+story.chapter+'章';card.prepend(label);const stages=document.createElement('ol');stages.className='story-stages';const progress=this.journal.active?.id===c.id?this.journal.storyIndex:this.journal.data.completed.includes(c.id)?story.steps.length:this.journal.data.storyProgress?.[c.id]??0;story.steps.forEach((s,i)=>{const li=document.createElement('li');li.textContent=(i<progress?'✓ ':i===progress?'→ ':'')+s.title+(i<=progress?' · '+s.message:'');li.dataset.state=i<progress?'done':i===progress?'active':'pending';stages.append(li);});card.append(stages);}
   const active=this.journal.active?.id===c.id,done=!['charter','hotel-scenic'].includes(c.id)&&this.journal.data.completed.includes(c.id),allowed=this.journal.allowed(c.id);
   b.textContent=active?(story?'暂存并暂停章节':'取消本次委托'):this.journal.storyLocked(c.id)?'完成上一章后解锁':this.journal.workshop.reputation[this.journal.reputationRole(c.id)]<this.journal.reputationNeeded(c.id)?'需要对应声望 '+this.journal.reputationNeeded(c.id):!allowed?(c.id==='return-post'?'先完成跨海邮袋':'请换用对应机型'):!this.journal.canBoard(c.id,this.berth())?chapter?.departureLabel?'请在救援水域停稳或靠泊灯塔岛':'请先靠泊'+from.name:this.journal.active?'请先完成或取消当前委托':done?(this.journal.data.replays?.includes(c.id)?'继续重飞':'重新执行'):story?(this.journal.data.storyProgress?.[c.id]?'继续未完成章节':'开始这一章'):'接取委托';
   card.dataset.status=active?'active':done?'complete':'ready';
   b.disabled=!active&&(!allowed||!this.journal.canBoard(c.id,this.berth())||!!this.journal.active);
   const reward=document.createElement('small');reward.className='commission-reward';const best=this.journal.data.bestScores?.[c.id];reward.textContent=done?'已完成 · '+(best===undefined?'暂无评分':'最高 '+best+' / 100')+' · 重飞更新评分':'酬金 250 航空币起';
   b.onclick=()=>{if(active)this.journal.cancel();else if((done?this.journal.replay(c.id,this.berth()):this.journal.accept(c.id,this.berth()))&&(['post','return-post'].includes(c.id)||!!chapter))this.close();this.refresh();this.updateHint();};if(story)card.prepend(port,h,p);else card.append(port,h,p);card.append(reward,b);panel.append(card);
  }
  if(this.taskSection==='shared'){const tour=document.createElement('article');tour.className='shared-island-tour';const title=document.createElement('h3');title.textContent='全岛环游';const note=document.createElement('p');note.textContent='从港口基地出发，依次飞临各岛，接近黄色箭头即可打卡。所有机型均可参加；请在港口基地接取。';const start=document.createElement('button');start.textContent='开始环岛游览 →';start.disabled=this.berth()!=='harbor';start.onclick=()=>{this.close();document.getElementById('challenge')?.click();};tour.append(title,note,start);panel.append(tour);}
  if(this.taskSection==='shared'){const card=document.createElement('article');const h=document.createElement('h3'),p=document.createElement('p');h.textContent='降落与停泊评分';p.textContent='所有三架飞机共享。成功着水后评价下降速度与机翼倾角；减速接近栈桥，按 F 系泊时评价进港速度与距离。评价记录在「最近的航程」，无需接取。';card.append(h,p);panel.append(card);}
 }
 dispose(){this.viewer?.dispose();this.dialog.remove();this.hint.remove();this.eventPanel.remove();}
}
