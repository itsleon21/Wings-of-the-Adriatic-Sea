import {islands,hotelIsland,harborPoint} from '../world/WorldConfig.ts';
import {mooringSites} from '../world/Moorings.ts';
import {coastalLandmarkSites} from '../world/CoastalLandmarkSites.ts';
import {coveCampSite} from '../world/CoveCamp.ts';

type Point={x:number;z:number};
type Visit='pass'|'level'|'berth'|'water';
export interface Note extends Point {
 key:string;island:string;name:string;title:string;from:number;until:number;
 action:Visit;min:number;max:number;radius:number;seconds:number;text:string;
}
const notes:Note[]=[];
const pine=islands.find(d=>d.id==='pine')!;
function entry(island:string,title:string,from:number,until:number,action:Visit,text:string,
 target?:Point,min=0,max=0,radius=0){
 const d=[...islands,hotelIsland].find(d=>d.id===island)!;
 const point=target??mooringSites.find(s=>s.id===island)!.berth;
 notes.push({key:island+'-'+from,island,name:d.name,title,from,until,action,text,
  x:point.x,z:point.z,min,max,radius,seconds:action==='level'?3:action==='berth'?4:2});
}
entry('harbor','第一班邮航',6,10,'pass','码头的第一批邮袋去了西边。跟着清晨的航线，能赶上山顶磨坊开工。',mooringSites.find(s=>s.id==='harbor')!.berth,65,240,550);
entry('harbor','熄灯后的机坪',21,5,'berth','三架观光艇都回来了。沿岸的窗子渐暗，值班灯却亮了一整夜。');
entry('town','山顶开磨',7,12,'level','磨坊沿坡排开，风帆一前一后地转起来。午间这里会静下来。',coastalLandmarkSites.find(s=>s.id==='town-hill-mill')!,185,330,490);
entry('town','午休的码头',12,14,'berth','吊钩停在鱼市旁。两点过后，岭上的帆叶又会快起来。');
entry('coral','鸥群觅食',6,10,'level','西礁的鸟群压低了翅膀。它们沿着浅水的边缘绕圈，黄昏还会回来。',islands.find(d=>d.id==='coral')!,70,155,570);
entry('coral','岸上的火光',20,24,'berth','火光映在系缆桩上。船夫说，往东南飞，另一个海湾里也能看到一堆火。');
entry('pine','旧炮位的轮廓',8,17,'pass','藤叶底下露出圆形的炮座。沿山脊往南，旧军港还留着卸货的地方。',harborPoint(pine,pine.x-.36*pine.rx,pine.z-.36*pine.rz),160,295,390);
entry('pine','旧军港听潮',17,22,'water','收小油门后，浪声在废弃码头下回响。守灯人当年就是从这里出发的。',mooringSites.find(s=>s.id==='pine')!.berth,0,0,240);
entry('lighthouse','巡灯人的晨路',6,12,'pass','顺着塔脚的盘山路看下去，路的尽头正好落在栈桥上。',islands.find(d=>d.id==='lighthouse')!,175,310,420);
entry('lighthouse','夜航的方位',20,5,'level','塔光掠过海岬。老飞行员说，夜里先找这束光，再找基地的港灯。',islands.find(d=>d.id==='lighthouse')!,175,310,580);
entry('hotel','东窗晨光',7,13,'level','朝东的窗子最早见到太阳。傍晚，乐声会顺着这面石墙传到水上。',{x:hotelIsland.x+180,z:hotelIsland.z},95,210,410);
entry('hotel','水上音乐厅',18,23,'berth','艇身贴稳栈桥，留声机的旋律从露台飘过来。入夜后，客船在灯下慢慢靠拢。');
entry('cove','烟从哪里来',8,17,'pass','白烟从岩壁里面升起。绕到海面，找一找能通往内湾的洞口。',coveCampSite,175,310,400);
entry('cove','避风处的余烬',20,5,'berth','火堆旁的旧日志已经卷了边。那条去珊瑚群岛的航线，被人用铅笔描了两次。');
export const islandNotes:readonly Note[]=notes;
export const available=(n:Note,h:number)=>n.from<n.until?h>=n.from&&h<n.until:h>=n.from||h<n.until;
export function requirement(n:Note){
 const what=n.action==='berth'?'靠泊':n.action==='water'?'水面 ≤18 km/h':(n.action==='level'?'平飞':'飞越')+' '+n.min+'–'+n.max+' m';
 return what+' · '+n.seconds+' 秒';
}
export class Observation{
 private hinted=new Set<string>();
 private nextCheck=0;
 nearby(dt:number,h:number,p:Point&{y:number},seen:readonly string[]){
  this.nextCheck-=dt;
  if(this.nextCheck>0)return;
  this.nextCheck=.5;
  const item=notes.find(n=>!seen.includes(n.key)&&!this.hinted.has(n.key)&&available(n,h)
   &&p.y<550&&Math.hypot(p.x-n.x,p.z-n.z)<Math.max(850,n.radius+430));
  if(!item)return;
  this.hinted.add(item.key);this.nextCheck=14;
  return item;
 }
 current?:Note;
 elapsed=0;
 reset(){this.current=undefined;this.elapsed=0;}
 update(dt:number,h:number,p:Point&{y:number},air:boolean,bank:number,kmh:number,berth:string|undefined,seen:readonly string[]){
  const n=notes.find(n=>available(n,h)&&!seen.includes(n.key)&&(
   n.action==='berth'?!air&&berth===n.island:
   Math.hypot(p.x-n.x,p.z-n.z)<=n.radius&&(n.action==='water'?!air&&kmh<=18:
    air&&p.y>=n.min&&p.y<=n.max&&(n.action!=='level'||Math.abs(bank)<=Math.PI/12))));
  if(this.current!==n)this.reset();
  if(!n)return;
  this.current=n;this.elapsed+=Math.min(.1,dt);
  if(this.elapsed+1e-6>=n.seconds){this.reset();return n;}
 }
}
