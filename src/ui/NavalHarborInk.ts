import {terrainHeight,terrainRadii,type IslandDefinition} from '../world/WorldConfig';

/** Project the live terrain waterline into the chart, including the south-facing cut. */
export function navalHarborInk(island:IslandDefinition,project:(x:number,z:number)=>number[]){
 const land=new Path2D(),coast=new Path2D(),{rx,rz}=terrainRadii(island),n=48;
 const vertices=Array.from({length:(n+1)**2},(_,i)=>{
  const x=island.x+(i%(n+1)/n-.5)*rx*2.25,z=island.z+(Math.floor(i/(n+1))/n-.5)*rz*2.25;
  const [px,py]=project(x,z);return{x:px,y:py,h:terrainHeight(island,x,z)};
 });
 for(let row=0;row<n;row++)for(let col=0;col<n;col++){
  const i=row*(n+1)+col,a=vertices[i],b=vertices[i+1],c=vertices[i+n+1],d=vertices[i+n+2];
  for(const tri of [[a,b,c],[b,d,c]]){
   const fill:{x:number;y:number}[]=[],edge:{x:number;y:number}[]=[];
   for(let j=0;j<3;j++){
    const p=tri[j],q=tri[(j+1)%3];
    if(p.h>0)fill.push(p);
    if((p.h>0)!==(q.h>0)){
     const t=p.h/(p.h-q.h),crossing={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};
     fill.push(crossing);edge.push(crossing);
    }
   }
   if(fill.length){land.moveTo(fill[0].x,fill[0].y);for(const p of fill.slice(1))land.lineTo(p.x,p.y);land.closePath();}
   if(edge.length===2){coast.moveTo(edge[0].x,edge[0].y);coast.lineTo(edge[1].x,edge[1].y);}
  }
 }
 return {land,coast};
}
