import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';
/** Finishing grade shares the existing antialiasing pass: no extra render target or draw. */
export function adriaticFXAA(){return{
 ...FXAAShader,uniforms:{...FXAAShader.uniforms,adriaticDay:{value:1},stormFlash:{value:0},flightMotion:{value:0},filmTime:{value:0},printStock:{value:0}},
 fragmentShader:'uniform float printStock;uniform float flightMotion;uniform float stormFlash;uniform float adriaticDay;uniform float filmTime;\n'+FXAAShader.fragmentShader
 .replace('return Sample( tex2D, uv );',`
    // Reuse the existing neighbourhood only on non-edge pixels. Protect
    // silhouettes, dim night water, isolated glints and acceleration blur.
    vec4 base=Sample(tex2D,uv);
    float mean=.25*(luminance.n+luminance.s+luminance.w+luminance.e);
    float gain=.42*adriaticDay*(1.-flightMotion)*smoothstep(.07,.26,mean)
        *(1.-smoothstep(.71,.93,mean))*(1.-smoothstep(.028,.067,luminance.contrast));
    float delta=clamp(gain*(luminance.m-mean),-.009,.009);
    base.rgb*=1.+delta/max(.08,luminance.m);
    return base;`)
 .replace('gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );',`gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );
 // Screen-space shutter blur grows radially from a completely clear central window.
 // The clear oval follows the viewport so all four edges respond on wide displays.
 vec2 radial=vUv-vec2(.5);
 float radius=length(radial);
 float edge=smoothstep(.205,.53,radius);
 float strength=flightMotion*edge;
 if(strength>.012){
  vec2 offset=radial*strength*.082;
  vec3 streak=gl_FragColor.rgb*.18;
  for(int i=1;i<=8;i++){
   float t=float(i)/8.;
   vec2 sampleUV=clamp(vUv-offset*t,vec2(0.),vec2(1.));
   streak+=texture2D(tDiffuse,sampleUV).rgb*.1025;
  }
  gl_FragColor.rgb=mix(gl_FragColor.rgb,streak,smoothstep(.0,.65,strength));
 }
 vec3 c=gl_FragColor.rgb;float luma=dot(c,vec3(.2126,.7152,.0722));
 // Tiny pigment separation and warm highlights; white remains white and night stays legible.
 // Gentle S curve, with a blue toe and a neutral shoulder.
 vec3 graded=mix(vec3(luma),c,1.038);
 // Lift the shaded side of the subject without lifting black or washing out whites.
 float mid=smoothstep(.045,.27,luma)*(1.-smoothstep(.48,.85,luma));
 graded+=.135*(c*c*(3.-2.*c)-c)+mid*vec3(.009,.014,.018);
 graded=mix(graded,vec3(luma),.18*smoothstep(.80,1.,luma));
 graded+=vec3(-.009,.001,.008)*(1.-smoothstep(.09,.59,luma));
 graded+=(graded-.5)*.015*(1.-abs(luma*2.-1.));
 graded+=vec3(.010,.004,-.006)*smoothstep(.35,.85,luma)*(1.-smoothstep(.92,1.,luma));
 gl_FragColor.rgb=mix(c,clamp(graded,0.,1.),clamp(adriaticDay,0.,1.));
 vec2 grainPixel=floor(gl_FragCoord.xy)+floor(filmTime*12.)*vec2(19.,37.);
 float grain=fract(52.9829189*fract(dot(grainPixel,vec2(.06711056,.00583715))))-.5;
 float edgeFalloff=dot(radial*vec2(1.,.8),radial*vec2(1.,.8));
 gl_FragColor.rgb=clamp(gl_FragColor.rgb*(1.-edgeFalloff*.055)+grain*.011*(1.-adriaticDay)*smoothstep(.028,.19,luma)*(1.-smoothstep(.64,1.,luma)),0.,1.);
 // Dark adaptation lifts low mid-tones only. Lamps and deep sky retain contrast.
 float signalLuma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
 float adapt=(1.-smoothstep(.02,.37,adriaticDay))*smoothstep(.009,.085,signalLuma)
   *(1.-smoothstep(.12,.47,signalLuma));
 gl_FragColor.rgb+=adapt*(.22*gl_FragColor.rgb+vec3(.017,.023,.038));
 // Volumetric cloud integration handles obscuration; no flat screen-wide mist overlay.
 gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.78,.85,1.),stormFlash*.18);
 if(printStock>.5){
  vec3 stock=gl_FragColor.rgb;
  float density=dot(stock,vec3(.30,.58,.12));
  if(printStock>1.5){
   float silver=pow(max(0.,density),1.08);
   stock=mix(vec3(.043,.045,.051),vec3(1.,.98,.933),smoothstep(-.1,1.08,silver));
  }else{
   stock=mix(vec3(density),stock,.81)*vec3(1.09,1.015,.885)+vec3(.023,.014,.024);
  }
  gl_FragColor.rgb=clamp(stock+grain*.035,0.,1.);
 }`),
};}
