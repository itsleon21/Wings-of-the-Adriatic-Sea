"""Compare captures from water-run.py in a standalone, offline viewer."""
from pathlib import Path
import json
root=Path('../desktop-release/light61')
out=root.parent/'surf63'
out.mkdir(exist_ok=True)
clips=[json.loads((root/(name+'.json')).read_text()) for name in ('runBefore','runAfter')]
for trace,frames in clips:
 assert len(trace)==len(frames)
 assert 'LANDING' in [f[1] for f in trace]
# Align on first actual contact, allowing a different wave phase on each run.
for trace,frames in clips:
 hit=next(i for i,f in enumerate(trace) if f[1]=='LANDING')
 del trace[70:hit-3]
 del frames[70:hit-3]
html="""<!doctype html><html lang=zh-CN><meta charset=utf-8>
<meta name=viewport content="width=device-width, initial-scale=1">
<title>红翼一号 · 水面试飞</title>
<style>
body{background:#0e222c;color:#fff2d7;margin:3vw auto;padding:0 3vw;max-width:1700px;font:16px/1.6 system-ui}
header{font:14px Georgia;letter-spacing:.15em;color:#eabf78}
h1{font:normal clamp(22px,3vw,37px) Georgia,serif}
section{display:grid;grid-template-columns:1fr 1fr;gap:1vw}
img{width:100%;display:block;aspect-ratio:1050/680}
figure{margin:0}figcaption{color:#eac58a;margin:6px 0}span{float:right;color:white;font-variant-numeric:tabular-nums}
button{border:1px solid #739099;color:inherit;background:transparent;padding:9px 18px;cursor:pointer;margin:0 5px 8px 0}
button:hover,button.active{background:#eac58a;color:#0e222c}
input{width:100%;accent-color:#eac58a;margin:20px 0}p{font-size:14px;color:#afc6c9}
@media(max-width:740px){section{grid-template-columns:1fr}}
</style>
<header>WINGS OF THE ADRIATIC　/　SEA TRIALS</header>
<h1>红翼一号 · 水面试飞</h1>
<button id=a>滑跑起飞</button><button id=b>进近着水</button>
<section><figure><figcaption>改动前<span></span></figcaption><img alt=原版></figure>
<figure><figcaption>改动后<span></span></figcaption><img alt=新版></figure></section>
<input type=range min=0 value=0 aria-label="回放进度">
<button id=play>播放</button><button id=prev>上一帧</button><button id=next>下一帧</button>
<label><input id=slow type=checkbox style="width:auto"> 慢放</label>
<p>花园酒店外海 · 每秒采样 10 张实机画面。两段分别从水面静止与低空进近开始，着水按首次接触浪面的时刻对齐，使用飞行控制器和固定操纵输入。天气与机位一致，浪相和远景可能不同。回放速度不代表游戏帧率。</p>
<script>
const clips=DATA,el=id=>document.getElementById(id),bar=document.querySelector('input'),imgs=document.querySelectorAll('img'),speed=document.querySelectorAll('span');
let start=0,timer=0;
const labels={AIRBORNE:'飞行',LANDING:'着水',ON_WATER:'水面',TAKEOFF_RUN:'滑跑'};
function show(i){bar.value=i;clips.forEach(([trace,images],n)=>{const j=start+Number(bar.value);imgs[n].src=images[j];speed[n].textContent=labels[trace[j][1]]+'　'+Math.round(trace[j][2]*3.6)+' km/h'})}
function stop(){clearInterval(timer);timer=0;el('play').textContent='播放'}
function run(){stop();el('play').textContent='暂停';timer=setInterval(()=>show((+bar.value+1)%(+bar.max+1)),el('slow').checked?300:100)}
function select(landing){stop();start=landing?70:0;bar.max=landing?Math.min(...clips.map(c=>c[0].length))-71:69;el('a').classList.toggle('active',!landing);el('b').classList.toggle('active',landing);show(landing?5:45)}
el('a').onclick=()=>select(false);el('b').onclick=()=>select(true);el('play').onclick=()=>timer?stop():run();el('slow').onchange=()=>{if(timer)run()};bar.oninput=()=>{stop();show(bar.value)};el('next').onclick=()=>{stop();show(+bar.value+1)};el('prev').onclick=()=>{stop();show(+bar.value-1)};select(true);
</script></html>"""
(out/'replay.html').write_text(html.replace('DATA',json.dumps(clips)))
