import * as T from 'three';

export interface WakePoint {
 x:number;z:number;age:number;strength:number;segment:number;
 left:number;right:number;sideX:number;sideZ:number;
}

// An Eulerian footprint in metres. The patch follows the last wet sample,
// never the camera. RG is the vector to the closest point on the wake,
// B its age and A its local load. Regenerate only when a segment is added
// or expires. Age between updates is integrated continuously by the shader.
const size=320, cell=.6, radius=12;
export class WakeField {
 private data=new Uint8Array(size*size*4);
 private distance=new Float32Array(size*size);
 readonly texture=new T.DataTexture(this.data,size,size,T.RGBAFormat);
 readonly area=new T.Vector4(0,0,0,0);
 private head?:WakePoint;
 private count=0;
 constructor(){
  this.texture.name='Waterline • world-space wake history';
  this.texture.minFilter=this.texture.magFilter=T.LinearFilter;
  this.texture.needsUpdate=true;
 }
 reset(){this.head=undefined;this.count=0;this.area.set(0,0,0,0);}
 update(points:readonly WakePoint[],twin:boolean,span:number,tips:boolean){
  if(points.length<2){this.reset();return;}
  if(this.head===points[0]&&points.length===this.count){
   this.area.z=points[0].age;
   return;
  }
  const head=this.head=points[0];this.count=points.length;
  // Leave more room behind the aircraft. Snap only the texture origin.
  const ox=Math.floor((head.x-49*head.sideZ)/cell)-size/2;
  const oz=Math.floor((head.z+49*head.sideX)/cell)-size/2;
  this.area.set(ox*cell,oz*cell,head.age,twin?span:-1);
  const pixels=this.data,nearest=this.distance;
  pixels.fill(0);nearest.fill(radius*radius);
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i];
   const dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
   if(a.segment!==b.segment||len2<.0001||len2>225)continue;
   const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-radius)/cell)-ox);
   const z0=Math.max(0,Math.floor((Math.min(a.z,b.z)-radius)/cell)-oz);
   const x1=Math.min(size-1,Math.ceil((Math.max(a.x,b.x)+radius)/cell)-ox);
   const z1=Math.min(size-1,Math.ceil((Math.max(a.z,b.z)+radius)/cell)-oz);
   for(let z=z0;z<=z1;z++){
    const pz=(oz+z+.5)*cell-a.z;
    for(let x=x0;x<=x1;x++){
     const px=(ox+x+.5)*cell-a.x;
     const u=T.MathUtils.clamp((px*dx+pz*dz)/len2,0,1);
     const rx=px-dx*u,rz=pz-dz*u,r2=rx*rx+rz*rz,k=z*size+x;
     if(r2>=nearest[k])continue;
     nearest[k]=r2;
     const side=rx*a.sideX+rz*a.sideZ;
     const load=side<0?a.left+(b.left-a.left)*u:a.right+(b.right-a.right)*u;
     const wet=twin?load:tips&&Math.abs(side)>3?.42+.58*load:1;
     const weight=Math.min(1,(a.strength+(b.strength-a.strength)*u)*1.85);
     pixels[4*k]=Math.round(128+rx*10);
     pixels[4*k+1]=Math.round(128+rz*10);
     pixels[4*k+2]=Math.round(Math.max(0,a.age+(b.age-a.age)*u-head.age)*20);
     pixels[4*k+3]=Math.round(255*weight*wet*(1-T.MathUtils.smoothstep(r2,100,140)));
    }
   }
  }
  this.texture.needsUpdate=true;
 }
 dispose(){this.texture.dispose();}
}

export const wakeFieldGLSL=`
 uniform sampler2D wakeField;
 uniform vec4 wakeArea;
 // x = wave damping, y = suspended bubbles. The two decay independently.
 vec2 disturbWater(vec2 p,vec2 turbulence,float pixelWidth,inout vec2 slope){
  if(wakeArea.w==0.||pixelWidth>.7)return vec2(0.);
  vec2 uv=(p-wakeArea.xy)/${(size*cell).toFixed(1)};
  if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))return vec2(0.);
  vec4 sampleData=textureLod(wakeField,uv,0.);
  if(sampleData.a<.01)return vec2(0.);
  vec2 radius=(sampleData.rg*255.-128.)*.1;
  float r=length(radius);
  float age=sampleData.b*12.75+wakeArea.z;
  float fade=sampleData.a*(1.-smoothstep(5.,10.6,age))*(1.-smoothstep(8.,11.,r))
             *smoothstep(.0,.29,age)*(1.-smoothstep(.16,.7,pixelWidth));
  vec2 border=min(uv,1.-uv);
  fade*=smoothstep(.003,.071,min(border.x,border.y));
  float d=r-max(0.,wakeArea.w);
  float ripple=d+turbulence.x*(.26+.08*age);
  // A pair of divergent breaking fronts runs out of the compressed
  // keel. Small eddies interrupt it instead of a solid white centre stripe.
  float pathNoise=noise(p*.97+vec2(age*.45,-age*.29),pixelWidth);
  float fringe=noise(p*5.3+vec2(0.,age),pixelWidth*5.3);
  float edge=ripple-.74-2.92*age-(pathNoise-.5)*(.87+.4*age);
  float channel=1.-smoothstep(.15,.95+.51*age,abs(ripple));
  float roll=sin(edge*4.7+.68*sin(3.2*age+1.7*float(turbulence.y)));
  float wave=exp(-edge*edge/(.46+.53*age))*roll;
  float curl=sin(ripple*2.8+age*4.8+2.4*turbulence.y);
  float calm=fade*channel*exp(-age*.21);
  slope=slope*(1.-.78*calm)+radius/max(.21,r)*fade*
    (.17*wave+.075*curl*channel)*exp(-.24*age);
  float shoulder=exp(-edge*edge/(.23+.83*age));
  float froth=smoothstep(.28,.76,.47*pathNoise+.53*fringe+.12*curl);
  // A broken secondary crest trails the leading wave as the channel closes.
  float returnEdge=edge+1.1+.83*age+.66*curl;
  float secondary=exp(-returnEdge*returnEdge/(.4+.47*age))*smoothstep(.14,.52,age);
  float breakers=shoulder*(.61+.32*roll)+.25*secondary+.16*channel;
  return vec2(calm,fade*exp(-age*.43)*breakers*froth);
 }
`;
