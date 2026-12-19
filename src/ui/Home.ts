export const homeMenu=(id:string)=>`<section class="intro" id="intro" aria-label="主菜单"><span class="intro-index">AERO CLUB / ADRIATIC • 1930</span><h1>亚德里亚海<br><em>之翼</em></h1><div class="home-subtitle">WINGS OF THE ADRIATIC</div><p>把海面当作跑道，向阳光中的群岛出发。</p><nav class="home-menu" aria-label="出发菜单"><button id="start" disabled><small>01</small><strong>开始飞行</strong><span>↗</span></button><button id="photo-flights"><small>02</small><strong>空中画报与群岛图鉴</strong><span>↗</span></button><a href="./aircraft.html?aircraft=${id}"><small>03</small><strong>进入机库</strong><span>→</span></a><button id="intro-help"><small>04</small><strong>飞行指南</strong><span>＋</span></button></nav><div class="home-edition"><span>海风、群岛与自由。</span><small>THE SEA IS YOUR RUNWAY.</small></div></section>`;

export function loading(percent:number,stage:string){
 const box=document.getElementById('loading');
 if(!box)return;
 const bar=box.querySelector('progress')!;
 percent=Math.max(bar.value,Math.min(100,Math.round(percent)));
 bar.value=percent;
 box.style.setProperty('--loaded',percent+'%');
 box.querySelector('span')!.textContent=stage;
 box.querySelector('b')!.textContent=percent+'%';
 if(percent===100)setTimeout(()=>box.remove(),380);
}
export function loadingFailed(error:unknown){
 console.error(error);
 const box=document.getElementById('loading');
 if(box)box.innerHTML='<a href="">准备失败 · 重新加载 ↻</a>';
}
