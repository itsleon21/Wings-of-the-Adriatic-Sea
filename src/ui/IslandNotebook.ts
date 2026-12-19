import {available,islandNotes,requirement,type Observation} from '../journey/IslandNotes.ts';
import type {ChartCourse} from './ChartCourse.ts';

const locations=islandNotes.filter((n,i)=>islandNotes.findIndex(other=>other.island===n.island)===i);
const hh=(hour:number)=>String(hour).padStart(2,'0');

export class IslandNotebook{
 private selected='';
 private signature='';
 private panel:HTMLElement;
 private button:HTMLButtonElement;
 constructor(private chart:HTMLElement,private course:ChartCourse,notify:(msg:string)=>void){
  this.button=document.createElement('button');
  this.button.className='field-toggle';
  this.button.textContent='岛屿见闻';
  this.button.setAttribute('aria-expanded','false');
  chart.querySelector('header')!.insertBefore(this.button,chart.querySelector('#chart-close'));
  this.panel=document.createElement('section');
  this.panel.className='field-book';
  this.panel.hidden=true;
  chart.append(this.panel);
  this.button.onclick=()=>this.toggle();
  this.panel.onclick=e=>{
   const b=(e.target as HTMLElement).closest('button');
   if(b?.dataset.island){this.selected=b.dataset.island;this.signature='';}
   if(!b?.dataset.pin)return;
   const n=islandNotes.find(n=>n.key===b.dataset.pin)!;
   const error=course.addPin({name:n.name,x:n.x,z:n.z});
   if(error)return notify(error);
   this.toggle();
  };
 }
 private toggle(){
  this.panel.hidden=!this.panel.hidden;
  this.chart.classList.toggle('reading',!this.panel.hidden);
  this.button.setAttribute('aria-expanded',String(!this.panel.hidden));
  this.button.textContent=this.panel.hidden?'岛屿见闻':'返回航图';
  this.signature='';
 }
 update(hour:number,seen:readonly string[],observation:Observation,position:{x:number;z:number}){
  if(this.chart.hidden||this.panel.hidden)return;
  if(!this.selected){
   const distance=(n:typeof locations[number])=>Math.hypot(n.x-position.x,n.z-position.z);
   this.selected=[...locations].sort((a,b)=>distance(a)-distance(b))[0].island;
  }
  const key=[this.selected,Math.floor(hour),seen.join(','),this.course.locked,document.documentElement.lang].join('/');
  if(key!==this.signature){
   this.signature=key;
   const items=locations.map(n=>{
    const pair=islandNotes.filter(t=>t.island===n.island);
    const ready=pair.some(t=>available(t,hour)&&!seen.includes(t.key));
    const done=pair.every(t=>seen.includes(t.key));
    return '<button data-island="'+n.island+'" aria-pressed="'+(this.selected===n.island)+'">'+(done?'✓ ':ready?'● ':'')+n.name.replace('酒店岛','酒店')+'</button>';
   });
   const cards=islandNotes.filter(n=>n.island===this.selected).map(n=>{
    const done=seen.includes(n.key),active=available(n,hour);
    return '<article class="'+(active?'in-season':'')+'"><div><strong>'+(done?'✓ ':'')+n.title+'</strong><time>'+hh(n.from)+'–'+hh(n.until)+' h</time></div>'+
     '<div><span>'+requirement(n)+'</span>'+(this.course.locked?'':'<button data-pin="'+n.key+'">＋ 航点</button>')+'</div>'+
     (done?'<p>'+n.text+'</p>':'')+'</article>';
   });
   this.panel.innerHTML='<div class="field-meta"><b>LOG &nbsp; '+seen.length+' / '+islandNotes.length+'</b><span>● 当下可探索</span><time></time></div><nav>'+items.join('')+'</nav>'+cards.join('')+
    '<small>自由飞行记录 · 平飞坡度 ≤15° · 海拔高度</small><progress max="1" value="0"></progress>';
  }
  const clock=this.panel.querySelector('.field-meta time')!,time=hh(Math.floor(hour))+':'+hh(Math.floor(hour*60)%60);
  if(clock.textContent!==time)clock.textContent=time;
  const progress=this.panel.querySelector('progress')!;
  const value=observation.current?.island===this.selected?observation.elapsed/observation.current.seconds:0;
  if(progress.value!==value)progress.value=value;
 }
}
