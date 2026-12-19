import {editions,subject,type Edition} from '../journey/PhotoFlights.ts';
import type {FlightJournal} from '../journey/FlightJournal.ts';
import {daylightAt} from '../rendering/TimeOfDay.ts';

const notes=[
 '迎着晨光掠过灯塔。向东南转弯，把港口初醒的船队拍进第二张照片。',
 '从浅滩上空拍下三座沙洲。向东北飞，寻找山巅最高的风车。',
 '拍下夕阳里的酒店钟楼，随后向南寻找藏在岬角后的海湾。',
 '从南面飞近旧军港。拍下废墟后继续向北，寻找亮着灯的港口。'
];

export class PhotoDispatch {
 private dialog:HTMLDialogElement;
 private launch:HTMLButtonElement;
 private selected=0;
 private ready=false;
 private readonly onTour:()=>boolean;
 private journal:FlightJournal;
 private current?:Edition;
 constructor(app:HTMLElement,journal:FlightJournal,fly:(e:Edition)=>void,enabled:boolean,onTour:()=>boolean){
  this.onTour=onTour;
  this.journal=journal;
  const dialog=this.dialog=document.createElement('dialog');
  dialog.className='dispatch';dialog.setAttribute('aria-labelledby','dispatch-title');
  dialog.innerHTML=`<header><div><small>AERO CLUB &nbsp; / &nbsp; FOTOGRAFIA &nbsp; · &nbsp; 1930</small><h2 id="dispatch-title">空中画报与群岛图鉴</h2></div>
   <button type="button" aria-label="关闭" class="dispatch-close">×</button></header>
   <section><div class="dispatch-list">${editions.map((e,i)=>`<button type="button" data-issue="${e.id}">
    <small>0${i+1}</small><span><strong>${e.title}</strong><em>${e.en.toUpperCase()}</em></span>
    <span class="issue-score"></span></button>`).join('')}</div>
    <article><div class="dispatch-frame"><span></span></div>
    <div class="dispatch-brief"><h3></h3><p></p><nav class="issue-atlas" aria-label="群岛图鉴"></nav></div></article></section>
   <footer><div><b>空中出发 · 按 P 取景并保存两张照片</b>
    <span>每期首次交稿可得 250 航空币和 10 点观光声望</span></div>
    <button class="dispatch-fly" disabled></button></footer>`;
  app.append(dialog);
  this.launch=dialog.querySelector('.dispatch-fly')!;
  this.launch.onclick=()=>{if(this.ready&&dialog.open){dialog.close();fly(editions[this.selected]);}};
  dialog.querySelector<HTMLButtonElement>('.dispatch-close')!.onclick=()=>dialog.close();
  dialog.querySelectorAll<HTMLButtonElement>('[data-issue]').forEach((b,i)=>b.onclick=()=>this.select(i));
  const home=app.querySelector<HTMLButtonElement>('#photo-flights')!;
  const pause=app.querySelector<HTMLButtonElement>('#pause-flights')!;
  home.hidden=pause.hidden=!enabled;
  if(enabled){
   this.selected=Math.max(0,editions.findIndex(e=>journal.data.photoFlights?.[e.id]!==2));
   if(new URLSearchParams(location.search).has('album')){
    const index=editions.findIndex(e=>e.id===location.hash.slice(1));
    if(index>=0)this.selected=index;
    queueMicrotask(()=>home.click());
   }
   home.onclick=pause.onclick=()=>{
    this.select(this.selected);dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
   };
  }
 }
 setCurrent(edition?:Edition){this.current=edition;}
 get open(){return this.dialog.open;}
 enable(){this.ready=true;if(this.open)this.select(this.selected);}
 close(){this.dialog.close();}
 private select(index:number){
  const current=editions[this.selected=index],progress=this.journal.data.photoFlights??{};
  const frame=this.dialog.querySelector<HTMLElement>('.dispatch-frame')!;
  frame.style.backgroundImage=`url("${import.meta.env.BASE_URL}images/issue-${current.id}.jpg")`;
  frame.querySelector('span')!.textContent='Nº 0'+(index+1)+'   /   '+daylightAt(current.hour).label;
  this.dialog.querySelector('h3')!.textContent=current.subjects.map(id=>subject(id).name).join('   →   ');
  this.dialog.querySelector('article p')!.textContent=notes[index];
  const atlas=this.dialog.querySelector<HTMLElement>('.issue-atlas')!;
  const sites=[...current.subjects,'north-coast'];
  const captions:Record<string,string>={harbor:'避风海湾与飞行艇码头',town:'山顶磨坊、石拱与港口市集',hotel:'石砌海墙与钟楼花园',pine:'旧炮台、观察站与废弃军港',lighthouse:'海岬上的红白灯塔',coral:'三座沙洲与浅水礁链',cove:'海蚀拱门与沙滩营地','north-coast':'意大利海岸的低岬与疏林'};
  atlas.replaceChildren(...sites.map(id=>{
   const link=document.createElement('a');
   link.textContent=subject(id).name+' ↗';
   link.href='./?view='+id+'&issue='+current.id;
   if(document.body.classList.contains('is-playing')){
    link.textContent=subject(id).name;
    link.onclick=event=>{
     event.preventDefault();
     this.dialog.querySelector('article p')!.textContent=subject(id).name+' · '+captions[id];
    };
   }
   return link;
  }));
  this.dialog.querySelectorAll<HTMLButtonElement>('[data-issue]').forEach((b,i)=>{
   const score=progress[editions[i].id]??0;
   b.setAttribute('aria-pressed',String(i===index));
   b.querySelector('.issue-score')!.textContent=score===2?'✓':score+' / 2';
  });
  const busy=!!this.journal.active||this.onTour();
  this.launch.disabled=!this.ready||busy;
  this.launch.textContent=busy?'请先结束委托':!this.ready?'正在准备飞机与群岛…':this.current===current?'继续本期飞行 ↗':progress[current.id]===1?'继续第二站 ↗':progress[current.id]===2?'重拍本期 ↗':'开始航拍 ↗';
 }
 dispose(){this.dialog.remove();}
}
