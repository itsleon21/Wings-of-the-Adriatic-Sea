"""Build a standalone comparison from the two light-review.py runs."""
from pathlib import Path
import base64,json,sys
first,last,out,title=sys.argv[1:5] or ("before61","after61","light61","光照对照")
root=Path('../desktop-release/light61')
a,b=[json.loads((root/(k+'.json')).read_text()) for k in (first,last)]
labels=['酒店泊位 · 上午','水面滑行姿态','20 米低空','300 米环岛','1000 米俯视','黄昏逆光','雨中进近','夜间返航']
rows=[]
for i,key in enumerate(a):
 assert a[key][2:]==b[key][2:]
 images=[base64.b64encode((root/(k+'-'+key+'.jpg')).read_bytes()).decode() for k in (first,last)]
 rows.append([labels[i],a[key],b[key],*images])
html="""<!doctype html><html lang=zh-CN><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>花园酒店 · 光照对照</title>
<style>
body{margin:auto;padding:3vw;max-width:1080px;background:#0c2129;color:#f8f0da;font:16px/1.6 system-ui}header{color:#d6b475;font:14px Georgia;letter-spacing:.18em}h1{font:normal clamp(24px,4vw,36px) Georgia,serif}button{background:none;color:inherit;border:1px solid #54747e;padding:9px;margin:0 5px 6px 0;cursor:pointer}button.active{background:#f2d69b;color:#09242e}figure{position:relative;margin:14px 0 0}img{display:block;width:100%}#right{position:absolute;inset:0}#edge{position:absolute;top:0;bottom:0;width:2px;background:#f6e0b5}input{width:100%;accent-color:#eac583;margin:12px 0;cursor:ew-resize}.stats{display:flex;justify-content:space-between;gap:12px;font-variant-numeric:tabular-nums}p{color:#acbfc3;font-size:14px}</style>
<header>WINGS OF THE ADRIATIC　/　01</header><h1>花园酒店 · 红翼一号</h1>
<nav></nav><figure><img id=left alt="改动前"><img id=right alt="改动后"><div id=edge></div></figure>
<input type=range min=0 max=100 value=50 aria-label="前后画面对比"><div class=stats><span id=before></span><span id=after></span></div>
<p>拖动分界线查看同机位画面。左侧为原版，右侧为新版。Chrome 实机渲染，1050 × 680，每镜头取 40 个浏览器帧间隔。P95 为第 95 百分位帧耗时，越低越稳定。短样本有波动，无法代表持续飞行性能。</p>
<p>固定飞机位置、镜头、时刻及天气预设，云层、海浪、船只和光照适应仍在更新。滑行与进近仅作光照取样，未验证连续起降物理。雨景为正在降雨，未模拟雨后残留水膜。</p>
<script>const rows=DATA,q=s=>document.querySelector(s),slider=q('input');
function clip(){q('#right').style.clipPath='inset(0 0 0 '+slider.value+'%)';q('#edge').style.left=slider.value+'%'}
slider.oninput=clip;clip();
rows.forEach(([label,a,b,l,r],i)=>{let btn=document.createElement('button');btn.textContent=label;q('nav').append(btn);btn.onclick=()=>{document.querySelectorAll('button').forEach(k=>k.classList.toggle('active',k===btn));q('#left').src='data:image/jpeg;base64,'+l;q('#right').src='data:image/jpeg;base64,'+r;const stats=x=>x[0]+' FPS　P95 '+x[1]+' ms';q('#before').textContent='原版　'+stats(a);q('#after').textContent='新版　'+stats(b)};if(!i)btn.click()})</script></html>"""
target=root.parent/out
target.mkdir(exist_ok=True)
if (target/'shoreNew3.jpg').exists():
 baseline=Path(sys.argv[5]) if len(sys.argv)>5 else None
 shore=[]
 caption='左为上轮，右为本轮。上下四行依次采样，两次运行的浪相不完全同步。' if baseline else '新版同一机位的四次连续采样，按从左到右、从上到下排列。' 
 for i in range(4):
  if baseline:
   prev=base64.b64encode((baseline/f'shoreFinal{i}.jpg').read_bytes()).decode()
   shore.append(f'<img alt="上轮浅滩 {i+1}" src="data:image/jpeg;base64,{prev}">')
  img=base64.b64encode((target/f'shoreNew{i}.jpg').read_bytes()).decode()
  shore.append(f'<img alt="珊瑚浅滩 {i+1}" src="data:image/jpeg;base64,{img}">')
 html=html.replace('<script>', '<h2>珊瑚群岛 · 浪线与湿沙</h2><p>'+caption+'</p><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">'+''.join(shore)+'</div><script>')
(target/'index.html').write_text(html.replace('光照对照',title).replace('· 红翼一号','· 红翼一号 · '+title).replace('作光照取样','作画面取样').replace('　/　01','　/　02' if out!='light61' else '　/　01').replace('const rows=DATA,','const rows='+json.dumps(rows)+','))
