import {WorldBounds,allLandforms} from '../world/WorldConfig.ts';
import {navigationDistance,type NavigationTarget} from './NavigationReadout.ts';

export interface Fix {x:number;z:number}
interface Pin extends Fix {name:string}
const distance=(a:Fix,b:Fix)=>Math.hypot(a.x-b.x,a.z-b.z);
const reach=150;

export function chartFix(u:number,v:number):Pin|undefined{
 if(!Number.isFinite(u+v)||u<0||v<0||u>1||v>1)return;
 const x=WorldBounds.minX+u*WorldBounds.size,z=WorldBounds.minZ+v*WorldBounds.size;
 const island=allLandforms.find(i=>i.id!=='north-coast'&&Math.hypot(i.x-x,i.z-z)<=190);
 return island?{x:island.x,z:island.z,name:island.name}:{x,z,name:'海上航点'};
}

/** Free navigation uses ground distance. A high pass and a water approach
 * both count. Never advance a hidden route while flying an assignment. */
export class ChartCourse{
 readonly pins:Pin[]=[];
 readonly trail:Fix[]=[];
 private passed=0;
 locked=false;
 forward:readonly Fix[]=[];
 add(u:number,v:number){
  const point=chartFix(u,v);
  if(this.locked||!point)return;
  return this.addPin(point);
 }
 addPin(point:Pin){
  if(this.locked)return '任务导航中';
  if(this.pins.length>=5)return '最多设置五个航点';
  if(this.pins.length&&distance(point,this.pins.at(-1)!)<reach*2)return '请拉开相邻航点的距离';
  if(!this.pins.length)this.passed=0;
  this.pins.push(point);
 }
 undo(){if(!this.locked)this.pins.pop();}
 clear(){this.pins.length=0;this.passed=0;}
 reset(){this.clear();this.trail.length=0;}
 update(position:Fix){
  const prior=this.trail.at(-1);
  if(prior&&distance(prior,position)>400)this.trail.length=0;
  if(!prior||distance(prior,position)>45){
   this.trail.push({x:position.x,z:position.z});
   if(this.trail.length>180)this.trail.shift();
  }
  if(this.locked||!this.pins.length||distance(position,this.pins[0])>reach)return;
  this.pins.shift();this.passed++;
  return this.pins.length?'已到达航点 · 继续飞往'+this.pins[0].name:'自定航线完成';
 }
 target(height:number):NavigationTarget|undefined{
  const pin=this.pins[0];
  if(this.locked||!pin)return;
  return {kind:'custom',name:(this.passed+1)+'/'+(this.passed+this.pins.length)+' · '+pin.name,
   position:{x:pin.x,y:height,z:pin.z}};
 }
 status(f:Fix,speed:number){
  if(this.locked&&!this.forward.length)return '任务导航中';
  const route=this.locked?this.forward:this.pins;
  if(!route.length)return '点击航图添加航点';
  let meters=0;
  for(let i=0;i<route.length;i++)meters+=distance(route[i-1]??f,route[i]);
  const sec=Math.round(meters/speed);
  const eta=speed>5?' · '+Math.floor(sec/60)+'′'+String(sec%60).padStart(2,'0')+'″':'';
  return (this.locked?'画报':'剩余')+' '+navigationDistance(meters)+eta;
 }
 draw(c:CanvasRenderingContext2D,f:Fix,convert:(x:number,z:number)=>number[]){
  const line=(p:Fix)=>{const [x,y]=convert(p.x,p.z);c.lineTo(x,y);};
  c.save();
  c.beginPath();this.trail.forEach(line);line(f);
  c.strokeStyle='#86412599';c.lineWidth=1.7;c.stroke();
  const route=this.locked?this.forward:this.pins;
  if(route.length){
   c.beginPath();line(f);route.forEach(line);
   c.strokeStyle='#84391fe6';c.setLineDash([8,4]);c.lineWidth=2;c.stroke();c.setLineDash([]);
   c.textAlign='center';c.textBaseline='middle';c.font='bold 14px Georgia';
   route.forEach((p,i)=>{
    const [x,y]=convert(p.x,p.z);
    c.beginPath();c.arc(x,y,10,0,Math.PI*2);
    c.fillStyle=i?'#254f52':'#a33922';c.fill();c.strokeStyle='#fcf2d3';c.stroke();
    c.fillStyle='#fff5d5';c.fillText(String(i+(this.locked?3-route.length:this.passed+1)),x,y+.5);
   });
  }
  c.restore();
 }
}
