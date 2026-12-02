// Engraved ornaments are drawn in chart pixels, independent of the flight projection.
export function drawChartInk(c:CanvasRenderingContext2D,w:number){
 c.save();
 c.strokeStyle='#80634580';
 c.fillStyle='#806345';
 c.lineWidth=.8;
 c.strokeRect(6,6,w-12,w-12);
 c.strokeRect(9,9,w-18,w-18);
 c.font='9px Georgia';
 c.textAlign='center';
 for(let i=1;i<5;i++){
  const p=i*w/5;
  for(const y of [6,w-6]){
   c.beginPath();c.moveTo(p,y-3);c.lineTo(p,y+3);c.stroke();
  }
  c.fillText(String.fromCharCode(65+i),p,w-13);
 }
 c.translate(w-43,w-47);
 c.beginPath();c.arc(0,0,16,0,Math.PI*2);c.stroke();
 for(let i=0;i<8;i++){
  c.save();c.rotate(i*Math.PI/4);
  const long=i%2===0?24:12;
  c.beginPath();c.moveTo(0,-long);c.lineTo(-3,0);c.lineTo(0,3);c.lineTo(3,0);c.closePath();
  if(i%2===0)c.fill();else c.stroke();
  c.restore();
 }
 c.fillText('N',0,-28);
 c.restore();
}

export function drawChartAnchor(c:CanvasRenderingContext2D,x:number,y:number){
 c.save();c.translate(x,y);
 c.strokeStyle='#385b5a';c.lineWidth=1.15;
 c.beginPath();c.arc(0,-4,1.5,0,Math.PI*2);
 c.moveTo(0,-2.5);c.lineTo(0,5);
 c.moveTo(-3,0);c.lineTo(3,0);
 c.moveTo(-5,1);c.quadraticCurveTo(-4,5,0,5);c.quadraticCurveTo(4,5,5,1);
 c.stroke();c.restore();
}
