import * as T from 'three';

/** Translucent exposure of the blade sweep, with the hub left unobscured. */
export function createPropellerDisc(radius:number,tint:number){
 const disc=new T.Mesh(new T.RingGeometry(.14,radius,64),new T.ShaderMaterial({
  uniforms:{amount:{value:0},tint:{value:new T.Color(tint)}},
  vertexShader:`varying vec2 discUV;
   #include <common>
   #include <logdepthbuf_pars_vertex>
   void main(){
    discUV=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    #include <logdepthbuf_vertex>
   }`,
  fragmentShader:`varying vec2 discUV;
   uniform float amount;uniform vec3 tint;
   #include <logdepthbuf_pars_fragment>
   void main(){
    #include <logdepthbuf_fragment>
    float radius=length(discUV-.5)*2.;
    float bladeSweep=smoothstep(.13,.42,radius)*(1.-smoothstep(.86,1.,radius));
    float tipSweep=smoothstep(.78,.90,radius)*(1.-smoothstep(.91,1.,radius));
    float profile=bladeSweep*(.74+.26*tipSweep);
    gl_FragColor=vec4(tint,amount*profile);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
 }));
 disc.name='Propeller sweep';
 disc.visible=false;
 return disc;
}
