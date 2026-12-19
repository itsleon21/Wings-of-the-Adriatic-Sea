/** Keep the underlying game frame untouched. The optional proof adds a paper
 * margin, route, aircraft and a clock imprint outside the picture area. */
export interface PrintInfo {subject:string;aircraft:string;time:string;altitude:number;edition?:string}
export function flightPrint(frame:HTMLCanvasElement,info:PrintInfo){
 const page=document.createElement('canvas'),w=frame.width,h=frame.height;
 const edge=Math.round(w*.022),footer=Math.round(w*.092);
 page.width=w+edge*2;page.height=h+edge+footer;
 const ctx=page.getContext('2d')!;
 ctx.fillStyle='#f7efd9';ctx.fillRect(0,0,page.width,page.height);
 ctx.drawImage(frame,edge,edge);
 ctx.save();ctx.translate(edge,edge+h);ctx.scale(w/1200,w/1200);
 ctx.fillStyle='#183b40';ctx.font='bold 34px "Songti SC", Georgia, serif';
 ctx.fillText(info.subject,3,52,570);
 ctx.fillStyle='#856342';ctx.font='16px Georgia, serif';
 ctx.fillText('W I N G S   O F   T H E   A D R I A T I C',5,85);
 ctx.textAlign='right';ctx.fillStyle='#163c42';ctx.font='23px Georgia, serif';
 ctx.fillText(info.aircraft+'   /   '+Math.round(info.altitude)+' m',1070,50);
 ctx.fillStyle='#856342';ctx.font='16px Georgia, serif';ctx.fillText('AERO CLUB    ·    '+(info.edition??'ADRIATIC').toUpperCase(),1070,82);
 ctx.translate(1141,54);ctx.rotate(-.15);ctx.strokeStyle=ctx.fillStyle='#ac452b';
 ctx.lineWidth=1.6;
 for(const radius of [40,45]){ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.stroke();}
 ctx.textAlign='center';ctx.font='12px Georgia';ctx.fillText('VIA',0,-18);ctx.fillText('AEREA',0,29);
 ctx.font='bold 20px Georgia';ctx.fillText(info.time,0,8);
 ctx.restore();
 return page;
}
