import {coastalCheckpoint} from '../missions/GeographicCheckpoints.ts';
import {islands,harborPoint} from '../world/WorldConfig.ts';
import {pirateBoatStop,pirateDeparture,pirateWreck} from './AirPirate.ts';
import {coralFireSite} from '../world/CoralBonfire.ts';
import {mooringSites} from '../world/Moorings.ts';
import {rescueBoatPosition} from './RescueBoat.ts';
import type {AviationJob} from './AircraftJobs.ts';
export interface StoryStep{kind:'takeoff'|'flyover'|'dock'|'rescue'|'crew'|'escort';island:string;title:string;message:string;altitude?:number;maxKmh?:number;minKmh?:number;photoSeconds?:number;escortSeconds?:number;target?:{x:number;y:number;z:number};radius?:number;requiresBonfire?:boolean;brief?:string}
export interface StoryJob extends AviationJob{arc:string;chapter:number;previous?:string;departureLabel?:string;steps:StoryStep[]}
const depart=(island:string,message:string):StoryStep=>({kind:'takeoff',island,title:'解缆起飞',message});
const fly=(island:string,title:string,message:string,altitude=150,maxKmh?:number,minKmh?:number):StoryStep=>({kind:'flyover',island,title,message,altitude,maxKmh,minKmh});
const dock=(island:string,title:string,message:string):StoryStep=>({kind:'dock',island,title,message});
export const lighthouseSearchId='redwing-lighthouse-search';
export const lighthouseReturnId='redwing-lighthouse-return';
export const rescueWaterDeparture='lighthouse-rescue-water';
const distress=rescueBoatPosition();
export const escortLimits={minDistance:100,maxDistance:300,maxHeightDifference:100} as const;
const escort=(island:string,title:string,message:string,escortSeconds:number):StoryStep=>({
 kind:'escort',island,title,message,escortSeconds,altitude:82,
 brief:`白天循航标找到 S.56；连续伴飞 ${escortSeconds} 秒。水平距离 ${escortLimits.minDistance}–${escortLimits.maxDistance} 米，高度差不超过 ${escortLimits.maxHeightDifference} 米。`
});
export const airPirateJobId='vanished-air-pirate';
export const airPirateLetter='旧信：我会回隐秘岛熄掉篝火。要是我没回来，把邮袋交给小镇，别让他们忘记那些已经签收的人。';
const pine=islands.find(d=>d.id==='pine')!;
const pineObservation=(u:number,v:number,y:number,offsetX:number,offsetZ:number)=>{
 const landmark=harborPoint(pine,pine.x+u*pine.rx,pine.z+v*pine.rz);
 return {x:landmark.x+offsetX,y,z:landmark.z+offsetZ};
};
export const storyJobs:StoryJob[]=[
 {id:airPirateJobId,arc:'消失的空贼',chapter:1,from:'cove',to:'town',title:'隐藏委托 · 消失的空贼',
  detail:'十七年前，报纸上的「空贼」在雾夜失踪。一张未寄出的药品运单将两座岛的篝火连在一起。',
  steps:[
   {...depart('cove','旧飞行日志：这里的火留给返航的人。到珊瑚群岛等第二堆火，蓝帆船会在火光外侧等你。'),brief:'从营地篝火旁的栈桥解缆起飞。桌上的日志说，珊瑚群岛还有第二堆火。'},
   {...fly('coral','找到第二堆篝火','珊瑚群岛的篝火亮了。浅滩外出现一艘蓝帆船，船尾挂着两盏灯。',115),
    target:{x:coralFireSite.x,y:115,z:coralFireSite.z-250},requiresBonfire:true,radius:460,brief:'傍晚飞过珊瑚群岛，确认沙滩篝火。可从航行手册等到傍晚。'},
   {kind:'crew',island:'coral',title:'着水向蓝帆船员打听',target:pirateBoatStop,
    brief:'沿引导在浅滩外着水，滑行到船侧标记。速度降至 5 km/h 以下，按 F 交谈。',
    message:'船员递来半张药品运单：药本来就该送去疫区。珊瑚岛那晚点火报平安，他还要把最后一袋药送往北边。返航时，隐秘岛留着一堆火。'},
   {...depart('coral','飞机重新离水。船员在身后喊：退潮时，隐秘岛的海蚀拱门外能看见旧浮筒。'),
    title:'离船后重新起飞',target:pirateDeparture,brief:'向南滑离渔船，在开阔海面加速起飞。'},
   {...fly('cove','辨认拱门外的旧浮筒','旧浮筒证明飞行员曾抵达湾口。浮筒旁有一条通往栈桥的旧绳索。',85),
    target:{x:pirateWreck.x,y:85,z:pirateWreck.z},radius:190,brief:'从海蚀拱门外侧低空搜索旧浮筒。'},
   {...dock('cove','靠泊后取回邮袋','你在栈桥旁取回密封邮袋。里面是药品签收单和一封未寄出的信。'),brief:'在洞外海面着水，穿过岩洞滑入内湾，按 F 靠泊取回邮袋。'},
   {...dock('town','交付迟到的签收单','档案员核实药品已经送达，并把旧航线和最后一封信归档。'+airPirateLetter),brief:'将邮袋送到风车小镇栈桥。'},
  ]},
 {id:'pine-fort-return',arc:'松岬旧航线',chapter:1,from:'harbor',to:'pine',title:'断墙下的归航',
  detail:'为恢复旧航线的飞行艇补绘进港图。从外海辨认炮台，从南侧进湾，将航图送到旧军港。',
  steps:[depart('harbor','测绘员展开旧航图：先找岩岬上的半圆炮位。'),
   {...fly('pine','辨认松岬炮台','两座旧炮位还在。绕到东南外海，远眺林谷中的旧军营围墙。',145),target:pineObservation(-.69,.16,145,-570,100),radius:125},
   {...fly('pine','标记旧军营','旧军营的围墙已经辨明。从南侧进湾，先在开阔水面着水。',125),target:pineObservation(-.24,-.12,125,690,540),radius:115},
   dock('pine','交付进港图','你在旧军港系好飞机。巡护员把新的进港图收进下一班飞行艇的邮袋。')]},
 {id:lighthouseSearchId,aircraft:'redwing',arc:'灯塔北面的求救信号',chapter:1,from:'lighthouse',to:'lighthouse',title:'灯塔救援 · 第一章：北海寻船',
  detail:'从灯塔岛起飞，在岛外巡航，沿最后一次电报的方位搜索北侧海域。找到故障船后着水，把船员接上飞机。',
  steps:[depart('lighthouse','守灯人：上一封电报只说到发动机故障。先绕到灯塔北侧，看看海面。'),
   {...fly('lighthouse','灯塔外海巡航','海面上有一条断掉的航迹。沿它转向北面的搜索区。',150),target:{x:distress.x+400,y:150,z:distress.z+2200},radius:180},
   {...fly('lighthouse','搜索灯塔北侧海域','找到故障船了。船员在甲板上挥手，请绕开船体，在附近开阔水面着水。',105),target:{x:distress.x+550,y:105,z:distress.z+560},radius:200},
   {kind:'rescue',island:'lighthouse',title:'着水救援船员',target:distress,brief:'循闪烁标记在附近着水。保持在船旁35米内、速度不超过2 km/h，连续5秒。',message:'船员已登机，故障船暂时留在原处。直接从这片水域起飞，把他们送回港口基地。'}]},
 {id:lighthouseReturnId,aircraft:'redwing',arc:'灯塔北面的求救信号',chapter:2,previous:lighthouseSearchId,from:'lighthouse',to:'harbor',departureLabel:'灯塔岛北侧救援海域',title:'灯塔救援 · 第二章：送船员回港',
  detail:'从救援海域重新起飞，把获救船员送往港口基地。若中途退出，可在灯塔岛泊位重新接续。',
  steps:[{...depart('lighthouse','船员都坐稳了。留足水面滑跑距离，再飞向基地。'),title:'从救援海域起飞',brief:'避开故障船，在开阔水面重新起飞。'},
   fly('harbor','联系港口基地','基地已收到电报，接应人员正在湾内码头等候。',165),
   dock('harbor','靠泊交接获救船员','港务员接走船员。守灯人发来回电：北方海域的那束灯，今晚为你亮着。')]},
 {id:'redwing-ambassador-1',aircraft:'redwing',arc:'群岛的红翼',chapter:1,from:'harbor',to:'hotel',title:'群岛的红翼 · 第一章：与班机同行',
  detail:'航空俱乐部邀请红翼一号担任群岛飞行代言。与基地—花园酒店航线的 S.56 同向伴飞，再去酒店见宣传组。',
  steps:[depart('harbor','宣传组：旅客认得你的红翼。今天请让他们从舷窗看见你。'),
   escort('harbor','与 S.56 首次编队','S.56 的旅客在舷窗后向你挥手。脱离编队后，从酒店东南外海掠过，让宣传组看一眼红翼。',12),
   {...fly('hotel','飞临花园酒店','露台上的摄影师拍到了红翼掠过海面的照片。',145,195),target:coastalCheckpoint('hotel',145,880,-850)},
   dock('hotel','与宣传组会合','照片定下了下一期群岛航班宣传封面的样子。明天，红翼还要陪他们飞一段。')]},
 {id:'redwing-ambassador-2',aircraft:'redwing',arc:'群岛的红翼',chapter:2,previous:'redwing-ambassador-1',from:'hotel',to:'harbor',title:'群岛的红翼 · 第二章：属于群岛的封面',
  detail:'再与 S.56 完成一次更长的编队飞行，并按指定高度平稳掠过基地外海，为航班宣传片留下最后一段画面。',
  steps:[depart('hotel','摄影师：这一段拍红翼，也拍每天往返海湾的班机。'),
   escort('hotel','完成宣传片伴飞','最后一段编队画面已经拍到。脱离编队后到基地西北外海，再给摄影师一次平飞取景。',16),
   {...fly('harbor','基地外海平飞取景','摄影师合上摄影机：红翼和群岛都入镜了。',130,185),photoSeconds:3,target:coastalCheckpoint('harbor',130,880,-850)},
   dock('harbor','交付宣传片','港务员把新海报贴在候机厅。过往旅客抬起头，认出了那架红色飞行艇。')]},
 {id:'story-m5-1',aircraft:'m5',arc:'一张海上明信片',chapter:1,from:'harbor',to:'hotel',title:'海上明信片 · 第一章：初到群岛',detail:'摄影师莉娜带着行李来到基地。她想乘慢速飞艇认识群岛，第一站是花园酒店。',steps:[depart('harbor','莉娜：我第一次坐水上飞机，能飞得平稳一点吗？'),fly('town','第一张海岸照片','莉娜：红瓦和白墙正好落在海湾里。保持平稳让我拍一张。',150,150),{...fly('hotel','花园酒店海上取景','莉娜：在酒店外海保持机翼水平3秒，我想拍下屋顶和花园。',120,145),photoSeconds:3},dock('hotel','送客入住酒店','酒店老板接过行李，邀你明天带莉娜去小镇寻找旧相片。')]},
 {id:'story-m5-2',aircraft:'m5',arc:'一张海上明信片',chapter:2,previous:'story-m5-1',from:'hotel',to:'town',title:'海上明信片 · 第二章：相片里的灯塔',detail:'莉娜找到一张旧照片。带她绕过灯塔，再到小镇寻找照片背面的地址。',steps:[depart('hotel','莉娜：照片里的灯塔，好像就在东边。'),fly('lighthouse','重拍旧照片','莉娜：就是这个角度！让机翼保持水平。',170,150),fly('town','俯瞰钟楼街巷','莉娜认出了照片上的钟楼，地址就在港边。',160,150),dock('town','找到明信片的收件人','钟表匠认出了年轻时的酒店老板，并写下一段往事。')]},
 {id:'story-m5-3',aircraft:'m5',arc:'一张海上明信片',chapter:3,previous:'story-m5-2',from:'town',to:'hotel',title:'海上明信片 · 第三章：寄给明天',detail:'带着旧相片与回信游览旧军港和隐湾，最后回到酒店，为这一段旅途留下新的明信片。',steps:[depart('town','莉娜：最后两张照片，我想留给旧堡和隐湾。'),fly('pine','旧军港留影','莉娜：这里的树和海风，好像从未改变。',180,145),fly('cove','隐湾的最后一张照片','营地升起一缕轻烟。莉娜收起相机，准备返航。',140,145),dock('hotel','交付新旧明信片','酒店老板把旧相片放在新照片旁：欢迎下次再来。')]},
 {id:'m5-slow-1',aircraft:'m5',arc:'给慢一点的旅客',chapter:1,from:'hotel',to:'pine',title:'给慢一点的旅客 · 第一章：旧港来客',
  detail:'一位老港务员想从空中重看军港。他请 M5 低速沿海飞行，让他认出旧岸壁和营区。',
  steps:[depart('hotel','老港务员：以前每天从海面看它，今天想知道它从天上是什么样。'),
   {...fly('pine','平飞辨认旧军港','他认出了南口和岸壁，指着旧营区讲起年轻时的故事。',155,145),photoSeconds:3},
   dock('pine','在旧港稍作停留','他在岸壁上等了一会儿，请你下次带他绕经隐湾再回酒店。')]},
 {id:'m5-slow-2',aircraft:'m5',arc:'给慢一点的旅客',chapter:2,previous:'m5-slow-1',from:'pine',to:'hotel',title:'给慢一点的旅客 · 第二章：把海湾带回去',
  detail:'带老港务员绕过隐秘海湾，从空中看清海蚀拱门，最后送他回花园酒店。',
  steps:[depart('pine','老港务员：慢一点飞，想把今天看到的海岸记下来。'),
   fly('cove','隐湾缓速观景','拱门和沙滩都看清了。他想把这段航程写进回信。',130,140),
   {...fly('hotel','酒店外海最后一张相片','他收起相片，说下次还想坐这架慢飞机。',120,140),photoSeconds:3},
   dock('hotel','送旅客回酒店','老港务员在露台寄出回信。信封里夹着南口岸壁的相片。')]},
 {id:'story-mc-1',aircraft:'mc72',arc:'向海风要速度',chapter:1,from:'harbor',to:'coral',title:'向海风要速度 · 第一章：试飞员报到',detail:'机械师准备好竞速机，请你先完成离港、航向和高速检查，再前往珊瑚岛报到。',steps:[depart('harbor','机械师：先稳稳离水，出了港再全速。'),fly('pine','航向稳定检查','机械师无线电：保持航向，确认飞机在加速后仍能平稳转向。',200),fly('coral','首次高速检查','裁判：进入外海检查段，空速至少280km/h。',180,undefined,280),dock('coral','向赛务员报到','赛务员记录试飞成绩，安排你参加灯塔航段训练。')]},
 {id:'story-mc-2',aircraft:'mc72',arc:'向海风要速度',chapter:2,previous:'story-mc-1',from:'coral',to:'lighthouse',title:'向海风要速度 · 第二章：灯塔航段',detail:'赛务员要求你练习出弯加速与高度控制，通过三个检查点，再到灯塔交付记录。',steps:[depart('coral','赛务员：进弯前留余量，出弯后再把速度找回来。'),fly('town','转向航段','无线电：完成转向后再加油门。',220),fly('pine','出弯加速','无线电：保持平飞，通过加速检查。',230,undefined,300),fly('lighthouse','终段高度控制','守灯人：沿外海保持180米，接近检查点。',180,undefined,280),dock('lighthouse','交付航段记录','守灯人签下记录：你已经掌握了海风，下一站是返航考核。')]},
 {id:'story-mc-3',aircraft:'mc72',arc:'向海风要速度',chapter:3,previous:'story-mc-2',from:'lighthouse',to:'coral',title:'向海风要速度 · 第三章：起跑线之前',detail:'完成最后一次高度转换与加速检查，返回珊瑚岛领取参赛许可。随后可继续参加施耐德纪念赛。',steps:[depart('lighthouse','守灯人：飞得快，也要记得平安回来。'),fly('pine','高空航段','无线电：爬升到320米，保持平稳。',320),fly('coral','返航冲刺','裁判：最后一个高速检查，至少300km/h。',170,undefined,300),dock('coral','领取参赛许可','赛务员：欢迎来到起跑线。施耐德纪念赛随时为你开放。')]},
 {id:'mc-trial-1',aircraft:'mc72',arc:'两张校准表',chapter:1,from:'coral',to:'pine',title:'两张校准表 · 第一章：直线数据',
  detail:'机械师需要一张改装前的测速记录。离开珊瑚群岛水域后加速，在军港岛外海完成第二次测速。',
  steps:[depart('coral','机械师：今天测直线。正式记录从离水后开始。'),
   {...fly('coral','离港加速读数','第一组读数已记下。接着沿海飞向军港岛。',220,undefined,275),target:coastalCheckpoint('coral',220,1000,360)},
   fly('pine','军港外海高速读数','第二组读数正常。出测速点后减速，进旧军港。',255,undefined,300),
   dock('pine','交付第一张校准表','机械师核对完读数，请你加做一次由高到低的返航测试。')]},
 {id:'mc-trial-2',aircraft:'mc72',arc:'两张校准表',chapter:2,previous:'mc-trial-1',from:'pine',to:'harbor',title:'两张校准表 · 第二章：返航复测',
  detail:'从军港出发，在灯塔外海完成高空读数，降低高度后在基地外复测，再返回基地交表。',
  steps:[depart('pine','机械师：先爬升，等第一组读数传回，再下降。'),
   fly('lighthouse','灯塔外海高空读数','高空数据已收到。下一组在基地外海较低的一层。',395,undefined,275),
   fly('harbor','基地外海低位复测','读数吻合。离开测速区后减速着水。',180,undefined,275),
   dock('harbor','交付完整校准表','机械师把两张表夹在一起，下次调机有了可以比较的记录。')]}

];
export const storyJob=(id:string)=>storyJobs.find(j=>j.id===id);
export function storyStepTarget(step:StoryStep){if(step.target)return{name:step.title,position:step.target};if(step.kind==='dock'){const site=mooringSites.find(s=>s.id===step.island)!;return{name:step.title,position:site.berth.clone()};}
 return{name:step.title,position:coastalCheckpoint(step.island,step.altitude??(step.kind==='takeoff'?35:120),step.kind==='takeoff'?290:880)};}
