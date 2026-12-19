// Shared Chrome and Electron acceptance flight. Run in a temporary profile.
// This harness has no access to the simulation; controls and readings use the HUD.
(async () => {
 const next=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(performance.now())));
 // The coast atlas can finish loading after did-finish-load.
 let viewport;
 const key=(code,down=true)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code}));
 const tap=code=>{key(code);key(code,false);};
 const read=id=>Number(document.getElementById(id).textContent);
 const round=x=>Number(x.toFixed(2));
 const report={runs:[]};
 while(!(viewport=document.querySelector('#viewport'))?.dataset.model?.includes('GLB')||!Number(viewport.dataset.frameSamples)){
  if(await next()>150000)throw Error('Flight did not start');
 }
 report.readyWithWarmupMs=round(performance.now());
 const canvas=viewport.querySelector('canvas');
 report.size=[canvas.width,canvas.height];report.quality=viewport.dataset.quality;
 for(let i=0;i<3;i++){
  if(i)tap('KeyR');
  const start=await next();
  while((await next())-start<2000){}
  tap('KeyF');key('ShiftLeft');
  const t0=await next(),frames=[],stalls=[];
  let last=t0,pitch=false,lifted=false,maxAlt=0;
  while(last-t0<17500){
   const now=await next(),dt=now-last;
   const speed=read('speed'),alt=read('altitude');
   if(!pitch&&speed>=60){key('KeyW');pitch=true;}
   if(!lifted&&alt>=45){key('KeyW',false);lifted=true;}
   maxAlt=Math.max(maxAlt,alt);
   if(dt>100)stalls.push({ms:round(dt),t:round((now-t0)/1000),speed,alt});
   frames.push(dt);last=now;
  }
  key('KeyW',false);key('ShiftLeft',false);
  const mean=(last-t0)/frames.length;
  frames.sort((a,b)=>a-b);
  report.runs.push({maxAlt,count:frames.length,fps:round(1000/mean),ms:round(mean),
   p99:round(frames[Math.ceil(frames.length*.99)-1]),max:round(frames.at(-1)),stalls});
 }
 return report;
})()
