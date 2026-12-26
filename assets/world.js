// Live 3D hero: me at the desk on a small planet. Drag spins the planet, wheel or pinch comes closer,
// a click on a thing flies to it. No post-processing, quality follows the graphics card, nothing runs off screen.
import * as T from 'three';
import {GLTFLoader} from './lib/three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from './lib/three/addons/loaders/DRACOLoader.js';

const hero=document.querySelector('.hero'),canvas=document.querySelector('.world-c');
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)').matches;
const qs=new URLSearchParams(location.search),DBG=qs.has('dbg');
const V=(x,y,z)=>new T.Vector3(x,y,z),B=(x,y,z)=>new T.Vector3(x,z,-y);      // B: Blender coordinates
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,sm=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const R=3.3,CUT=1.06,CAP=R-Math.sqrt(R*R-CUT*CUT),BASE=new URL('./world/',import.meta.url).href,DPR=Math.min(devicePixelRatio||1,coarse?2:2.5);
let gl;const mark=n=>{if(DBG)(window.__m=window.__m||[]).push([n,performance.now()|0]);};
try{gl=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});}catch(e){flat();}
if(gl)start().catch(e=>{console.error(e);flat();});
function flat(){document.documentElement.classList.add('no3d');hero.classList.add('no3d');window.PLANETS&&window.PLANETS.start();}

async function start(){
mark('start');
gl.outputColorSpace=T.SRGBColorSpace;gl.toneMapping=T.AgXToneMapping;gl.toneMappingExposure=1.28;
gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;
const scene=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.05,400),world=new T.Group();scene.add(world);
const lite=coarse||gl.capabilities.maxTextureSize<8192;

// ---------- loading
const man=new T.LoadingManager(),bar=document.querySelector('.world-load i');
man.onProgress=(u,a,b)=>{if(bar)bar.style.transform=`scaleX(${a/b})`;};
const aniso=Math.min(8,gl.capabilities.getMaxAnisotropy());
const srcs={},texP=[];
const tex=(n,srgb,rx=1,ry=rx)=>{const t=new T.Texture();t.flipY=false;let e=srcs[n];if(!e){e=srcs[n]={s:new T.Source(null),l:[]};man.itemStart(n);texP.push(fetch(BASE+n+'.webp').then(r=>r.blob()).then(b=>createImageBitmap(b,{imageOrientation:n==='hair'?'none':'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})).then(i=>{e.s.data=i;e.l.forEach(q=>{q.needsUpdate=true;});}).catch(()=>{}).finally(()=>man.itemEnd(n)));}t.source=e.s;e.l.push(t);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=aniso;if(srgb)t.colorSpace=T.SRGBColorSpace;return t;};
const draco=new DRACOLoader(man).setDecoderPath(new URL('./lib/three/draco/',import.meta.url).href);draco.preload();
const gltfP=new GLTFLoader(man).setDRACOLoader(draco).loadAsync(BASE+'me.glb'+new URL(import.meta.url).search);
const hP=fetch(BASE+'planet-height.bin').then(r=>r.arrayBuffer()),eP=fetch(BASE+'env.bin').then(r=>r.arrayBuffer());

// ---------- light room for reflections
{const t=new T.DataTexture(new Uint32Array(await eP),384,512,T.RGBFormat,T.UnsignedInt5999Type);t.mapping=T.CubeUVReflectionMapping;t.magFilter=t.minFilter=T.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;scene.environment=t;scene.environmentIntensity=.8;}      // work/web/bake-env.js
const key=new T.DirectionalLight(0xfff0de,3.5);key.castShadow=true;key.shadow.mapSize.setScalar(lite?1024:2048);Object.assign(key.shadow.camera,{left:-1.6,right:1.6,top:1.6,bottom:-1.6,near:1,far:12});key.shadow.bias=-.0004;key.shadow.normalBias=.010;key.shadow.radius=3.2;
const rim=new T.DirectionalLight(0xa9b2ff,1.7),fill=new T.DirectionalLight(0xffdcc6,.95);scene.add(key,key.target,rim,rim.target,fill,fill.target);
const KD=V(-.62,.66,.62).normalize(),RD=V(.75,.28,-.85).normalize(),FD=V(.7,.15,.7).normalize();
const scrL=new T.PointLight(0xcfd8ff,0,2.2,2);scrL.position.copy(B(0,.72,1.17));const pcL=new T.PointLight(0xff62b4,.5,1.1,2);pcL.position.copy(B(.42,.62,1.02));
const barL=new T.SpotLight(0xffdcae,2.2,1.3,.95,.8,2);barL.position.copy(B(0,.84,1.37));barL.target.position.copy(B(0,.5,.75));world.add(scrL,pcL,barL,barL.target);

// ---------- sky
const sky=new T.Group();scene.add(sky);
{const t=tex('sky');t.wrapT=T.ClampToEdgeWrapping;const m=new T.MeshBasicMaterial({map:t,side:T.BackSide,depthWrite:false,fog:false,toneMapped:false,dithering:true});m.onBeforeCompile=q=>{q.fragmentShader=q.fragmentShader.replace('#include <map_fragment>','vec3 sk=texture2D(map,vMapUv).rgb;diffuseColor.rgb*=sk*sk*.25;');};      // work/web/bake-sky.js
 m.toneMapped=true;sky.add(new T.Mesh(new T.SphereGeometry(190,48,24),m));
 const N=lite?2600:5200,p=new Float32Array(N*3),c=new Float32Array(N*3),z=new Float32Array(N*2);let r=9;const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
 for(let i=0;i<N;i++){const y=rnd()*2-1,a=rnd()*6.283,q2=Math.sqrt(1-y*y);p.set([Math.cos(a)*q2*180,y*180,Math.sin(a)*q2*180],i*3);const m=Math.pow(rnd(),7),t=rnd();c.set(t<.7?[1,1,1]:t<.86?[.72,.82,1]:[1,.82,.66],i*3);z.set([.9+m*3.4,rnd()*6.28],i*2);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('color',new T.BufferAttribute(c,3));g.setAttribute('z',new T.BufferAttribute(z,2));
 sky.stars=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0},d:{value:1}},vertexShader:'attribute vec3 color;attribute vec2 z;uniform float t,d;varying vec3 c;varying float a;void main(){c=color;a=(.55+.45*sin(t*(.6+fract(z.y)*1.8)+z.y))*min(1.,z.x*.55);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=z.x*d*1.15;}',fragmentShader:'varying vec3 c;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*a*pow(max(0.,1.-r),1.6)*1.7,1.);}'}));sky.add(sky.stars);}
// a ringed giant far behind
let RINGT=null;
{const cv=document.createElement('canvas');cv.width=8;cv.height=256;const x=cv.getContext('2d');let v=.5;for(let i=0;i<256;i++){v=clamp(v+(Math.sin(i*.9)+Math.sin(i*.37+2)+Math.sin(i*2.3))*.035,.2,.8);x.fillStyle=`rgb(${120+v*95|0},${92+v*80|0},${88+v*62|0})`;x.fillRect(0,i,8,1);}
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;const g=new T.Group();g.add(new T.Mesh(new T.SphereGeometry(11,64,40),new T.MeshStandardMaterial({map:t,roughness:1,envMapIntensity:.1})));
 const rc=document.createElement('canvas');rc.width=512;rc.height=4;const y=rc.getContext('2d');for(let i=0;i<512;i++){const u=i/511,a=clamp((.55+.35*Math.sin(u*38)+.2*Math.sin(u*97+1))*(u>.62&&u<.68?.06:1)*Math.min(1,u*8)*Math.min(1,(1-u)*7),0,1);y.fillStyle=`rgba(214,190,176,${a*.75})`;y.fillRect(i,0,1,4);}
 const rg=new T.RingGeometry(14,25,160,1),uv=rg.attributes.uv,ps=rg.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,(Math.hypot(ps.getX(i),ps.getY(i))-14)/11,.5);const rt=new T.CanvasTexture(rc);rt.colorSpace=T.SRGBColorSpace;RINGT=rt;
 const ring=new T.Mesh(rg,new T.MeshBasicMaterial({map:rt,transparent:true,side:T.DoubleSide,depthWrite:false,color:0x8d86a0}));ring.rotation.x=-1.32;g.add(ring);g.rotation.set(.25,0,.42);g.position.set(72,34,-118);sky.add(g);sky.giant=g;}
// meteors
const mets=[];for(let i=0;i<3;i++){const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([0,0,0,-1,0,0]),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array([1,.95,.9,0,0,0]),3));const m=new T.Line(g,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));m.visible=false;m.u=1;scene.add(m);mets.push(m);}
let nextMet=2;

// ---------- materials; their shaders start compiling right away, while the model is still on its way
const vid=document.createElement('video');Object.assign(vid,{muted:true,loop:true,playsInline:true,preload:'auto'});const vt=new T.VideoTexture(vid);vt.colorSpace=T.SRGBColorSpace;vt.anisotropy=aniso;vt.generateMipmaps=true;vt.minFilter=T.LinearMipmapLinearFilter;vt.flipY=false;
const eyeT=(()=>{const n=512,c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d'),C=n/2,k=n/2/(.62*180);const rr=d=>d*k*1;x.fillStyle='#cdbfb8';x.fillRect(0,0,n,n);
 let q=x.createRadialGradient(C,C,rr(30),C,C,n/2);q.addColorStop(0,'rgba(255,255,255,0)');q.addColorStop(.55,'rgba(214,150,140,.25)');q.addColorStop(1,'rgba(170,80,72,.75)');x.fillStyle=q;x.fillRect(0,0,n,n);
 for(let i=0;i<46;i++){const a=Math.random()*6.28;x.strokeStyle=`rgba(180,60,55,${.05+Math.random()*.16})`;x.lineWidth=.8;x.beginPath();let r=n*.47;x.moveTo(C+Math.cos(a)*r,C+Math.sin(a)*r);for(let j=0;j<6;j++){r-=n*.028;const b=a+(Math.random()-.5)*.16;x.lineTo(C+Math.cos(b)*r,C+Math.sin(b)*r);}x.stroke();}
 const I=rr(29.5);x.save();x.beginPath();x.arc(C,C,I,0,6.3);x.clip();q=x.createRadialGradient(C,C,0,C,C,I);q.addColorStop(0,'#6b4524');q.addColorStop(.55,'#4a2c17');q.addColorStop(.86,'#2c190e');q.addColorStop(1,'#120a07');x.fillStyle=q;x.fillRect(0,0,n,n);
 for(let i=0;i<220;i++){const a=Math.random()*6.28,l=.35+Math.random()*.55;x.strokeStyle=Math.random()<.5?`rgba(158,104,56,${Math.random()*.5})`:`rgba(24,12,6,${Math.random()*.4})`;x.lineWidth=.6+Math.random();x.beginPath();x.moveTo(C+Math.cos(a)*I*.3,C+Math.sin(a)*I*.3);x.lineTo(C+Math.cos(a+.05)*I*l,C+Math.sin(a+.05)*I*l);x.stroke();}
 x.restore();x.strokeStyle='rgba(20,12,10,.55)';x.lineWidth=5;x.filter='blur(2px)';x.beginPath();x.arc(C,C,I,0,6.3);x.stroke();x.fillStyle='#040303';x.beginPath();x.arc(C,C,I*.40,0,6.3);x.fill();const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;return t;})();
const S=(c,r,m=0,x={})=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,vertexColors:true,...x}),E=(c,k)=>{const m=new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),toneMapped:true});m.base=m.color.clone();return m;};
const ns=k=>new T.Vector2(k,k);
const blink={eL:{value:V()},eR:{value:V()},b:{value:0},j:{value:0},mC:{value:V(0,1.1995,-.158)},jp:{value:new T.Vector4(.007,.0185,.0034,-.0030)},lk:{value:0}};      // mC: mouth line in bind space (found from the lip tint)
const lid=m=>{m.onBeforeCompile=q=>{Object.assign(q.uniforms,{eL:blink.eL,eR:blink.eR,bk:blink.b,jy:blink.j,mC:blink.mC,jp:blink.jp,lk:blink.lk});q.vertexShader=q.vertexShader.replace('#include <common>',`#include <common>
 uniform vec3 eL,eR;uniform float bk,lk;vec3 lidm(vec3 p){vec3 e=distance(p,eL)<distance(p,eR)?eL:eR;vec3 d=p-e;float r=length(d);if(r>.0235||d.z>-.002)return p;float a=atan(d.y,-d.z);float w=smoothstep(-.06,.10,a)*(1.-smoothstep(.42,1.05,a))*(1.-smoothstep(.0150,.0235,r))*(1.-smoothstep(.0118,.0165,abs(d.x)));float w2=smoothstep(.02,-.14,a)*(1.-smoothstep(.40,.95,-a))*(1.-smoothstep(.0150,.0235,r))*(1.-smoothstep(.0118,.0165,abs(d.x)));float t=-bk*w*max(0.,.62-abs(d.x)*14.)+lk*w2*max(0.,1.-abs(d.x)*(60.-90.*lk));float c=cos(t),s=sin(t);float fy=-d.z*s+d.y*c,fz=-d.z*c-d.y*s;return e+vec3(d.x,fy,-fz-.0007*bk*w);}
 uniform float jy;uniform vec3 mC;uniform vec4 jp;attribute float mi;varying float vMi;
 vec3 joym(vec3 p){if(jy<.001)return p;vec3 d=p-mC;if(abs(d.y)>.07||abs(d.x)>.075||d.z>.03)return p;float ax=abs(d.x),sx=sign(d.x);
  float wm=exp(-(d.x*d.x/.0009+d.y*d.y/.0004)),wc=exp(-((ax-.024)*(ax-.024)/.00014+(d.y+.001)*(d.y+.001)/.0002)),wl=(1.-smoothstep(jp.x,jp.y,ax))*exp(-d.y*d.y/.00008),wk=exp(-((ax-.036)*(ax-.036)/.00026+(d.y-.03)*(d.y-.03)/.00026));
  float cu=min(ax/.025,1.15);cu*=cu;float wb=exp(-d.y*d.y/.00022)*(1.-smoothstep(.026,.036,ax));
  vec3 o=vec3(d.x*.24*wm+sx*.0040*wc,.0060*wc+.0075*cu*wb+.0048*wk+wl*(d.y>.0004?jp.z:jp.w)*smoothstep(0.,.0007,abs(d.y-.0004)),.0045*wc+.0030*cu*wb-.0024*wk);return p+o*jy*mix(1.,1.-smoothstep(.016,.030,d.z),mi);}`).replace('#include <begin_vertex>','#include <begin_vertex>\nvMi=mi;transformed=joym(lidm(transformed));');
 // the inside of the mouth is dark and wet, not skin
 q.fragmentShader=q.fragmentShader.replace('#include <common>','#include <common>\nvarying float vMi;').replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.042,.036),smoothstep(.15,.9,vMi));').replace('#include <opaque_fragment>','outgoingLight*=mix(1.,.62,smoothstep(.15,.9,vMi));\n#include <opaque_fragment>');};return m;};
const hairV={value:V()};
const MATS={
 skin:lid(S(0xffffff,.56,0,{normalMap:tex('skin-n',false,26),normalScale:ns(.06),envMapIntensity:.8})),
 brow:lid(new T.MeshStandardMaterial({color:0x130b07,roughness:.7,side:T.DoubleSide})),
 eye:new T.MeshStandardMaterial({map:eyeT,roughness:.07,envMapIntensity:1.5}),
 hair:(()=>{const t=tex('hair',true);const m=new T.MeshStandardMaterial({map:t,color:0x2b1a11,vertexColors:true,roughness:.42,alphaTest:.4,alphaToCoverage:true,side:T.DoubleSide,envMapIntensity:.7});m.onBeforeCompile=q=>{q.uniforms.hv=hairV;q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nuniform vec3 hv;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=hv*uv.y*sqrt(max(uv.y,0.));');q.fragmentShader=q.fragmentShader
  // every card is split into round strands: own shade, own length, own highlight
  .replace('#include <map_fragment>',`#include <map_fragment>
   float cd=floor(vMapUv.x),hu=fract(vMapUv.x)*11.+sin(vMapUv.y*7.+cd*2.3)*.4,hi=floor(hu),hs=fract(hu)*2.-1.,hh=fract(sin(hi*12.99+cd*3.1)*43758.5),hk=1.-smoothstep(.35,1.1,fwidth(vMapUv.x)*11.);
   diffuseColor.rgb*=mix(1.,(.55+.75*hh)*(1.-.55*hs*hs),hk);
   diffuseColor.a*=mix(1.,(1.-smoothstep(.72,1.,abs(hs)))*step(vMapUv.y,.62+.5*hh)*1.35,hk*.9);`)
  .replace('#include <normal_fragment_begin>',`vec3 normal=normalize(vNormal);
   {vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);vec2 ux=dFdx(vMapUv),uy=dFdy(vMapUv);vec3 b=dx*uy.y-dy*ux.y;float l=dot(b,b);if(l>0.)normal=normalize(normal+b*inversesqrt(l)*hs*.75*hk);}
   vec3 nonPerturbedNormal=normal;`)
  .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n material.specularColor*=vec3(.80,.56,.42);material.specularF90=.22;');};return m;})(),
 scalp:S(0x120b07,1,0,{envMapIntensity:.15}),
 shirt:(()=>{const m=S(0xffffff,.92,0,{normalMap:tex('weave-n',false,34),normalScale:ns(.28),side:T.DoubleSide,envMapIntensity:.75});m.onBeforeCompile=q=>{
  q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 uv1;attribute vec2 uv2;varying vec2 sA;varying vec2 sB;').replace('#include <begin_vertex>','#include <begin_vertex>\nsA=uv1;sB=uv2;');
  // glTF flips v, the coordinates were written as (body, sleeve) and (sleeve weight, neck band)
  q.fragmentShader=q.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 sA;varying vec2 sB;').replace('#include <map_fragment>',`float sl=step(.5,sB.x),sc=mix(sA.x,1.-sA.y,sl)/.029,fw=fwidth(mix(sA.x,1.-sA.y,sl)/.029);if(fw>.8)fw=.12;float tr=abs(fract(sc)-.5)*2.,bk=smoothstep(.52+fw,.52-fw,tr);bk=mix(bk,.48,smoothstep(.45,1.1,fw));
   float nb=smoothstep(.4,.6,1.-sB.y);bk*=1.-nb;diffuseColor.rgb*=mix(vec3(.83,.82,.80),vec3(.013,.013,.016),bk);diffuseColor.rgb*=1.-.35*smoothstep(.06,.0,abs(sB.x-.5))*(1.-nb);`).replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n material.specularColor*=.25;material.specularF90=.25;');};return m;})(),
 heart:(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#b8000c';x.beginPath();x.moveTo(128,236);x.bezierCurveTo(70,186,20,140,22,84);x.bezierCurveTo(24,34,96,14,128,72);x.bezierCurveTo(160,14,232,34,234,84);x.bezierCurveTo(236,140,186,186,128,236);x.fill();
  for(const k of [-1,1]){x.save();x.translate(128+k*44,112);x.rotate(k*.22);x.fillStyle='#f6f2ec';x.beginPath();x.ellipse(0,0,31,17,0,0,7);x.fill();x.strokeStyle='#0d0b0d';x.lineWidth=5;x.stroke();x.fillStyle='#0d0b0d';x.beginPath();x.arc(k*-5,1,12,0,7);x.fill();x.restore();}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;t.flipY=false;return new T.MeshStandardMaterial({map:t,color:0xc8a8a8,envMapIntensity:.5,alphaTest:.5,alphaToCoverage:true,roughness:.85,normalMap:tex('weave-n',false,10),normalScale:ns(.5),polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});})(),
 camo:(()=>{const m=S(0xffffff,.92,0,{normalMap:tex('denim-n',false,8),normalScale:ns(.55),side:T.DoubleSide,envMapIntensity:.6});m.onBeforeCompile=q=>{q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;');
  q.fragmentShader=q.fragmentShader.replace('#include <common>',`#include <common>
   varying vec3 vO;float ch(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
   float cn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(ch(i),ch(i+vec3(1,0,0)),f.x),mix(ch(i+vec3(0,1,0)),ch(i+vec3(1,1,0)),f.x),f.y),mix(mix(ch(i+vec3(0,0,1)),ch(i+vec3(1,0,1)),f.x),mix(ch(i+vec3(0,1,1)),ch(i+vec3(1,1,1)),f.x),f.y),f.z);}
   float cb(vec3 p){return cn(p)*.62+cn(p*2.3+5.)*.27+cn(p*5.1+9.)*.11;}`).replace('#include <map_fragment>',`vec3 cp=vO*vec3(13.,15.,13.);float a1=cb(cp),a2=cb(cp*1.1+21.),a3=cb(cp*1.25+47.),e1=fwidth(a1)+.006,e2=fwidth(a2)+.006,e3=fwidth(a3)+.006;
   vec3 cc=vec3(.205,.190,.105);cc=mix(cc,vec3(.062,.083,.035),smoothstep(.50-e1,.50+e1,a1));cc=mix(cc,vec3(.088,.050,.026),smoothstep(.565-e2,.565+e2,a2));cc=mix(cc,vec3(.013,.014,.012),smoothstep(.615-e3,.615+e3,a3));diffuseColor.rgb*=cc;`);};return m;})(),
 sock:S(0xe4e2de,.95,0,{normalMap:tex('weave-n',false,20),normalScale:ns(.8)}),
 silver:S(0xe3e4ea,.2,1),icemetal:S(0xf0f1f6,.1,1),diamond:S(0xeef2fb,.05,.86,{envMapIntensity:3,flatShading:true}),dial:S(0x0b1020,.2,.4),
 apmalu:S(0x5d5e64,.34,.85),knit:S(0x2c2c31,.95,0,{normalMap:tex('weave-n',false,26),normalScale:ns(.9)}),
 walnut:S(0xffffff,.38,0,{map:tex('wood-c',true,.625,1.25)}),
 black:S(0x1b1b1f,.42,.35),plastic:S(0x232327,.44),polished:S(0xd9dade,.17,1),chrome:S(0xe8e9ee,.09,1),pu:S(0x202023,.5,0,{normalMap:tex('leather-n',false,10),normalScale:ns(.3)}),tyre:S(0x17171a,.62),
 chairfab:S(0x2b2a31,.92,0,{normalMap:tex('weave-n',false,16),normalScale:ns(1)}),meshback:S(0x26262b,.7,0,{alphaMap:tex('mesh-a',false,7),alphaTest:.35,alphaToCoverage:true,side:T.DoubleSide}),
 kbcase:S(0x3a3a40,.36,.6),keycap:S(0x222226,.6),keycapA:S(0x6d6b7a,.6),clothpad:S(0x1a1a20,.95,0,{normalMap:tex('weave-n',false,20),normalScale:ns(.6)}),stitch:S(0x45434f,.85),
 grille:S(0x55555c,.45,.8,{normalMap:tex('weave-n',false,26),normalScale:ns(1.4)}),alu:S(0xb4b7be,.3,1),pcb:S(0x12181a,.5,.2),sleeve:S(0x1a1a1e,.7),ceramic:S(0xf2ece4,.16),coffee:S(0x1d0d06,.05),
 glass:S(0x0c0c12,.03,0,{transparent:true,opacity:.2,envMapIntensity:2.2,depthWrite:false}),frontmesh:S(0x19191d,.6,.3,{transparent:true,opacity:.62,depthWrite:false}),
 screen:new T.MeshBasicMaterial({map:vt,color:0x000000}),rgb:E(0xff3f9f,2.1),rgb2:E(0x5b8cff,2.1),ramrgb:E(0xff58b4,2),gpurgb:E(0x66a0ff,2),strip:E(0xff4faa,1.7),micring:E(0x6aa0ff,2),lightbar:E(0xffdfb4,2.4)};
{const d=new T.Group(),q=new T.BoxGeometry(.01,.01,.01),n=q.attributes.position.count,A=(k,c)=>q.setAttribute(k,new T.BufferAttribute(new Float32Array(n*c),c));A('color',4);A('skinIndex',4);A('skinWeight',4);A('uv1',2);A('uv2',2);
 const sk=new T.Skeleton([new T.Bone()]),own=['skin','eye','shirt','camo','sock','silver','icemetal','diamond'];for(const k in MATS){const o=own.includes(k)?new T.SkinnedMesh(q,MATS[k]):new T.Mesh(q,MATS[k]);if(o.isSkinnedMesh)o.bind(sk);o.receiveShadow=true;d.add(o);}gl.compileAsync(d,cam,scene).catch(()=>{});}
mark('sky');
// ---------- planet
const planet=new T.Group();planet.position.set(0,-(R-CAP),-.45);world.add(planet);
const hv=new DataView(await hP);mark('height');const hv_=0,HW=512,HH=256;
const hAt=(c,r)=>(hv.getUint16((clamp(r,0,HH-1)*HW+((c%HW)+HW)%HW)*2,true)-32768)/20000;
const hs=(u,v)=>{const x=u*HW-.5,y=v*HH-.5,i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j;return lerp(lerp(hAt(i,j),hAt(i+1,j),f),lerp(hAt(i,j+1),hAt(i+1,j+1),f),g);};
const dirUV=(u,v)=>{const a=u*Math.PI*2,b=(v-.5)*Math.PI,c=Math.cos(b);return B(Math.sin(b),c*Math.sin(a),-c*Math.cos(a));};
// a flat clearing under the desk: everything stands on level ground, further out the round planet comes back
const PZ=-.45,ss=(a,b,x)=>sm((x-a)/(b-a));
function plat(v,relief){const g=R-CAP+(relief||0);if(v.y>g-.05){const h=clamp(.5+.5*(g-v.y)/.03,0,1);v.y=lerp(g,v.y,h)-.03*h*(1-h);}return v;}
{const W=lite?192:320,H=lite?96:160,p=[],n=[],u=[],ix=[];
 for(let j=0;j<=H;j++)for(let i=0;i<=W;i++){const a=i/W,b=j/H,d=dirUV(a,b),h0=hs(a,b),q=plat(d.clone().multiplyScalar(R+h0),Math.min(0,h0*.06)-.0005);p.push(q.x,q.y,q.z);const e1=d.x*d.x+d.y*d.y>1e-6?V(d.y,-d.x,0).normalize():V(1,0,0),e2=d.clone().cross(e1),P2=e=>plat(d.clone().addScaledVector(e,.02).normalize().multiplyScalar(R)),n0=d.y>.05?P2(e1).sub(P2(e1.clone().negate())).cross(P2(e2).sub(P2(e2.clone().negate()))).normalize():d.clone();if(n0.dot(d)<0)n0.negate();n.push(n0.x,n0.y,n0.z);u.push(a,b);}
 for(let j=0;j<H;j++)for(let i=0;i<W;i++){const a=j*(W+1)+i,b=a+1,c=a+W+1,d=c+1;ix.push(a,b,d,a,d,c);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);
 {const a=dirUV(.5,.5),e=V(p[3]-p[0],p[4]-p[1],p[5]-p[2]);const i0=((H/2|0)*(W+1)+(W/2|0)),P=k=>V(p[k*3],p[k*3+1],p[k*3+2]),A=P(i0),fn=P(i0+1).sub(A).cross(P(i0+W+2).sub(A));if(fn.dot(A)<0)for(let k=0;k<ix.length;k+=3){const q=ix[k+1];ix[k+1]=ix[k+2];ix[k+2]=q;}g.setIndex(ix);}
 const s=lite?'-2k':'',m=new T.MeshStandardMaterial({map:tex('planet-color'+s,true),normalMap:tex('planet-normal'+s),roughness:.96,metalness:0,envMapIntensity:.35,normalScale:new T.Vector2(1.15,1.15)});const dt=tex('skin-n');
 m.onBeforeCompile=q=>{q.uniforms.dt={value:dt};q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>','#include <begin_vertex>\nvO=position;');q.fragmentShader=q.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D dt;uniform mat3 normalMatrix;varying vec3 vO;').replace('#include <map_fragment>',`vec2 gX=dFdx(vMapUv),gY=dFdy(vMapUv);float cL=max(.004,sin(vMapUv.y*3.14159265));gX.x*=cL;gY.x*=cL;diffuseColor*=textureGrad(map,vMapUv,gX,gY);
  float nearK=smoothstep(8.,1.6,length(vViewPosition));vec3 tw=pow(abs(normalize(vO)),vec3(4.));tw/=tw.x+tw.y+tw.z;vec3 dg=vec3(0.);float dl=0.;
  if(nearK>.01){for(int i=0;i<2;i++){float w=i==0?1.:.8;vec2 b=texture2D(dt,vO.xz*(i==0?7.:1.7)+.37).xy-.5;dg+=w*vec3(b.x,0.,b.y)*tw.y;dl+=w*b.y*tw.y;}}
  diffuseColor.rgb*=1.+dl*.9*nearK;`)
  .replace('#include <normal_fragment_maps>',`vec3 mapN=textureGrad(normalMap,vMapUv,gX,gY).xyz*2.-1.;mapN.xy*=normalScale;normal=normalize(tbn*mapN);
  normal=normalize(normal+normalMatrix*dg*1.5*nearK);`);};
 const b=new T.Mesh(g,m);b.receiveShadow=true;planet.add(b);planet.body=b;
 // rocks and pebbles, instanced
 const rock=q=>{const rg=new T.IcosahedronGeometry(1,q),rp=rg.attributes.position;for(let i=0;i<rp.count;i++){const a=V(rp.getX(i),rp.getY(i),rp.getZ(i)),k=1+.22*Math.sin(a.x*4+1)*Math.cos(a.y*3.1)+.14*Math.sin(a.z*7+a.x*5);a.multiplyScalar(k);a.y*=.68;rp.setXYZ(i,a.x,a.y,a.z);}rg.computeVertexNormals();return rg;};
 let r=77;const rnd=()=>(r=(r*16807)%2147483647)/2147483647;const N=lite?420:900,im=new T.InstancedMesh(rock(1),new T.MeshStandardMaterial({color:0x8f8692,roughness:.95,envMapIntensity:.4,normalMap:tex('skin-n',false,2)}),N),o=new T.Object3D(),c=new T.Color();
 for(let i=0;i<N;i++){let a,b2,d;do{a=rnd();b2=Math.asin(rnd()*2-1)/Math.PI+.5;d=dirUV(a,b2);}while(d.y>0&&Math.hypot(d.x*R,d.z*R)<1.32);const s2=.008+.075*Math.pow(rnd(),5);plat(o.position.copy(d).multiplyScalar(R+hs(a,b2)+s2*.18),s2*.18);o.quaternion.setFromUnitVectors(V(0,1,0),d).multiply(new T.Quaternion().setFromAxisAngle(V(0,1,0),rnd()*6.28));o.scale.set(s2*(.8+rnd()*.6),s2*(.7+rnd()*.5),s2);o.updateMatrix();im.setMatrixAt(i,o.matrix);const k=.55+rnd()*.7;im.setColorAt(i,c.setRGB(k,k*.97,k*1.02));}
 im.receiveShadow=true;planet.add(im);
 const at=new T.Mesh(new T.SphereGeometry(R*1.075,96,64),new T.ShaderMaterial({side:T.BackSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{k:{value:1},l:{value:KD.clone()}},vertexShader:'varying vec3 n,p;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'varying vec3 n,p;uniform float k;uniform vec3 l;void main(){float f=max(0.,dot(normalize(p-cameraPosition),normalize(n)));float a=pow(f*2.55,3.2);gl_FragColor=vec4(mix(vec3(.30,.20,.85),vec3(.75,.55,.95),max(0.,dot(normalize(n),l)))*a*(.18+.5*max(0.,dot(normalize(n),l)+.35))*k,1.);}'}));planet.add(at);planet.air=at;}
// floating dust around the desk
const dust=(()=>{const N=lite?120:260,p=new Float32Array(N*3),s=new Float32Array(N);for(let i=0;i<N;i++){p.set([(Math.random()-.5)*4.4,Math.random()*2.4,(Math.random()-.5)*4.4],i*3);s[i]=Math.random()*6.28;}const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('s',new T.BufferAttribute(s,1));const m=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{t:{value:0},h:{value:900}},vertexShader:'attribute float s;uniform float t,h;varying float a;void main(){vec3 p=position+vec3(sin(t*.13+s*3.),sin(t*.1+s*5.),cos(t*.11+s*2.))*.22;vec4 m=modelViewMatrix*vec4(p,1.);a=(.35+.35*sin(t*.7+s))*smoothstep(.15,.6,-m.z)*smoothstep(7.,3.,-m.z);gl_Position=projectionMatrix*m;gl_PointSize=min(9.,h*.0042/-m.z);}',fragmentShader:'varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.86,.8)*a*pow(max(0.,1.-r),2.),1.);}'}));m.frustumCulled=false;world.add(m);return m;})();

// ---------- me and the set
const g=(await gltfP).scene;world.add(g);const NM={};g.traverse(o=>{NM[o.name]=o;});
const human=[],spins=[];let armature=null;
// whole-number bone indices make Direct3D rebuild every skinned shader at the first draw (2 s on a cold start): plain floats do not
{const done=new Set();g.traverse(o=>{if(!o.isSkinnedMesh)return;const q=o.geometry;if(done.has(q))return;done.add(q);for(const k of ['skinIndex','skinWeight']){const b=q.attributes[k];if(b.array instanceof Float32Array)continue;const w=new Float32Array(b.count*4);for(let i=0;i<b.count;i++){w[i*4]=b.getX(i);w[i*4+1]=b.getY(i);w[i*4+2]=b.getZ(i);w[i*4+3]=b.getW(i);}q.setAttribute(k,new T.BufferAttribute(w,4));}});}
g.traverse(o=>{if(!o.isMesh)return;const [gr,m]=(o.name.includes('__')?o.name:o.parent.name).split('__'),mt=MATS[m];if(!mt){DBG&&console.warn('mat',o.name);}else{if(mt.isMeshBasicMaterial||mt===MATS.eye||mt===MATS.brow)mt.vertexColors=false;o.material=mt;}
 o.castShadow=!['glass','frontmesh','screen','eye','brow','lightbar','coffee'].includes(m);o.receiveShadow=true;if(o.isSkinnedMesh){o.frustumCulled=false;human.push(o);armature=o;}});
const lods=[];let hairPre=null;
if(DBG)window.W={T,scene,world,cam,g,NM,MATS,gl};
const find=(re)=>{const r=[];g.traverse(o=>{if(re.test(o.name)&&!(o.parent&&re.test(o.parent.name)))r.push(o);});return r;};
const partOf=re=>{const p=new T.Group();world.add(p);find(re).forEach(o=>p.add(o));return p;};
const chair=partOf(/^(chairUp__|BackSpine)/),mouse=partOf(/^mouse__/);find(/FanSpin/).forEach(o=>spins.push(o));spins.forEach(o=>{o.q0=o.quaternion.clone();});
// me: skeleton and meshes under one group that can turn with the chair
const bones={};g.traverse(o=>{if(o.isBone)bones[o.name]=o;});
const me=new T.Group();world.add(me);{const top=armature.skeleton.bones[0];let r=top;while(r.parent&&r.parent!==g)r=r.parent;me.add(r);human.forEach(h=>{let q=h;while(q.parent&&q.parent!==g&&q.parent!==me&&q.parent!==r)q=q.parent;if(q!==r&&q.parent===g)me.add(q);});}
world.updateMatrixWorld(true);
const inv=new T.Matrix4().copy(me.matrixWorld).invert(),rest={};
for(const n in bones){const b=bones[n],m=new T.Matrix4().multiplyMatrices(inv,b.matrixWorld),p=V(),q=new T.Quaternion(),s=V();m.decompose(p,q,s);rest[n]={p,q,lq:b.quaternion.clone(),lp:b.position.clone()};}
blink.eL.value.copy(rest.eyeL.p);blink.eR.value.copy(rest.eyeR.p);
// the head has a real mouth cavity: mark its inside (for its colour) and stand real teeth in it, behind the lips, so the lips cover them from any side
let teeth=null;{const sk=human.find(h=>h.name==='human__skin');if(sk&&bones.head){const hi=sk.skeleton.bones.indexOf(bones.head),M=blink.mC.value,P=sk.geometry.attributes.position,ix=sk.geometry.index;
 {const n=P.count,rp=new Int32Array(n).fill(-1),D=i=>[(P.getX(i)-M.x)*1e3,(P.getY(i)-M.y)*1e3,(P.getZ(i)-M.z)*1e3],hash=new Map(),adj=new Map();let seed=-1,bd=1e9;
  for(let i=0;i<n;i++){const d=D(i);if(Math.abs(d[0])>42||d[1]<-26||d[1]>46||d[2]>98||d[2]<-19)continue;const k=(Math.round((d[0]+50)*100)*1e4+Math.round((d[1]+50)*100))*12000+Math.round((d[2]+20)*100);const h=hash.get(k);if(h===undefined){hash.set(k,i);rp[i]=i;const q=Math.hypot(d[0],d[1]-6.1,d[2]-3.2);if(q<bd){bd=q;seed=i;}}else rp[i]=h;}
  const add=(a,b)=>{const q=adj.get(a);if(q)q.push(b);else adj.set(a,[b]);};
  for(let t=0;t<ix.count;t+=3){const a=rp[ix.getX(t)],b=rp[ix.getX(t+1)],c=rp[ix.getX(t+2)];if(a<0||b<0||c<0)continue;add(a,b);add(b,a);add(b,c);add(c,b);add(a,c);add(c,a);}
  const seen=new Set([seed]),st=[seed];while(st.length&&seen.size<3000){for(const b of adj.get(st.pop())||[]){if(seen.has(b))continue;const d=D(b),ax=Math.abs(d[0]);if(Math.abs(d[1])<4&&d[2]<2.5+.0265*ax*ax*(ax>10?.95:.25))continue;seen.add(b);st.push(b);}}
  const mi=new Float32Array(n);if(seen.size<3000)for(let i=0;i<n;i++)if(rp[i]>=0&&seen.has(rp[i]))mi[i]=1;sk.geometry.setAttribute('mi',new T.BufferAttribute(mi,1));if(DBG)W.mouthN=seen.size;}
 const pos=[],col=[],idx=[],N=8,zc=(x,z0)=>z0+.0135*x*x+.00004*x**4+(z0>8?6*Math.exp(-((x-24)**2)/140):5.4*Math.exp(-((x-28)**2)/90));
 const row=(ws,up,z0,edge,root,lift)=>{for(const sd of [-1,1]){let x=0;for(let t=0;t<ws.length;t++){const w=ws[t],sl=Math.hypot(1,.027*x+.00016*x**3),x1=x+w/sl,cx=(x+x1)/2,hw=(x1-x)/2*.99;x=x1;const b=pos.length/3;
   for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const u=i/N*2-1,v=j/N,au=Math.abs(u),px=cx+u*hw*(1-.10*v*v),rnd=(t<2?.55:1.1)*au**5*(1-v)**3,y=edge[t]+(root-edge[t])*v,lf=lift*(px/25)**2;
    pos.push(M.x+sd*px*1e-3,M.y+(y+(up?rnd:-rnd)+lf)*1e-3,M.z+(zc(px,z0)-.7*(1-au**3)*Math.sin(.5+v*2.1)+1.1*au**8)*1e-3);
    const k=(1-.34*au**10)*(1-.45*Math.min(1,(px/26)**2))*(v<.12?.93+v*.6:1),g=v*v*.16;col.push(.93*k,(.90-g*.5)*k,(.83-g)*k);
    if(i<N&&j<N){const a=b+j*(N+1)+i,c=a+N+1;(sd>0)===up?idx.push(a,c,a+1,a+1,c,c+1):idx.push(a,a+1,c,a+1,c+1,c);}}}}};
 row([8.4,6.5,7.4,6.8,6.6],true,5.0,[-2.3,-1.7,-2.1,-1.3,-1],12,7);row([5.3,5.7,6.6,6.6],false,11.6,[-2.7,-2.7,-2.6,-2.9],-5.5,9);
 const geo=new T.BufferGeometry(),n=pos.length/3;geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));geo.setIndex(idx);geo.computeVertexNormals();
 {const nn=geo.attributes.normal;let s=0;for(let i=0;i<n;i++)s+=nn.getZ(i);if(DBG)W.toothNz=s/n;}
 geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Array(n*4).fill(0).map((_,i)=>i%4?0:hi),4));geo.setAttribute('skinWeight',new T.Float32BufferAttribute(new Array(n*4).fill(0).map((_,i)=>i%4?0:1),4));
 const mt=new T.MeshStandardMaterial({vertexColors:true,roughness:.28,side:T.DoubleSide,envMapIntensity:.8});
 teeth=new T.SkinnedMesh(geo,mt);teeth.frustumCulled=false;teeth.visible=false;teeth.position.copy(sk.position);teeth.quaternion.copy(sk.quaternion);teeth.scale.copy(sk.scale);sk.parent.add(teeth);teeth.bind(sk.skeleton,sk.bindMatrix);}}
const QT=()=>new T.Quaternion(),tmpQ=QT(),tmpQ2=QT(),mW=new T.Matrix4(),X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const mPos=(b,o)=>{mW.copy(me.matrixWorld).invert();return o.setFromMatrixPosition(b.matrixWorld).applyMatrix4(mW);};
const mQuat=(b,o)=>{b.getWorldQuaternion(o);me.getWorldQuaternion(tmpQ2);return o.premultiply(tmpQ2.invert());};
const setModelQ=(n,q)=>{const b=bones[n],p=mQuat(b.parent,QT());b.quaternion.copy(p.invert().multiply(q));b.updateMatrixWorld(true);};
const turn=(n,axis,a)=>{const r=rest[n],l=axis.clone().applyQuaternion(tmpQ.copy(r.q).invert());bones[n].quaternion.multiply(tmpQ.setFromAxisAngle(l,a));};      // axis in model space at rest
const ARM={};for(const s of ['L','R']){const a=rest['uparm'+s].p,b=rest['farm'+s].p,c=rest['hand'+s].p;ARM[s]={l1:a.distanceTo(b),l2:b.distanceTo(c),d1:b.clone().sub(a).normalize(),d2:c.clone().sub(b).normalize(),w:c.clone(),pole:b.clone().sub(a.clone().lerp(c,.5)).normalize()};
 ARM[s].f=['f1','f2','f3','f4','th'].map(f=>[0,1,2].map(k=>{const n=f+k+s,e=rest[f+Math.min(2,k+1)+s].p,h=rest[n].p,d=(k<2?e.clone().sub(h):h.clone().sub(rest[f+'1'+s].p)).normalize();return{n,ax:d.clone().cross(Y).normalize()};}));}
{const sk=human.find(h=>h.name==='human__skin');if(sk){const a=sk.geometry.attributes,P=a.position,I=a.skinIndex,Wt=a.skinWeight,bs=sk.skeleton.bones,hi=bs.indexOf(bones.head),ni=bs.indexOf(bones.neck);
 for(let i=0;i<P.count;i++){const y=P.getY(i),z=P.getZ(i);if(z>.02||y<1.1)continue;const t=clamp((y-(1.135+(z+.13)*.6)+.005)/.025,0,1),k=t*t*(3-2*t);if(!k)continue;
  // the lips and cheeks also hung a little on the collarbones: when the head turned, the mouth slid sideways off the teeth
  let hs=-1,lo=0;for(let j=0;j<4;j++){if(I.getComponent(i,j)===hi&&Wt.getComponent(i,j)>0)hs=j;if(Wt.getComponent(i,j)<Wt.getComponent(i,lo))lo=j;}
  if(hs<0){I.setComponent(i,lo,hi);Wt.setComponent(i,lo,0);hs=lo;}
  let o=0;for(let j=0;j<4;j++)if(j!==hs){const w=Wt.getComponent(i,j)*(1-k);Wt.setComponent(i,j,w);o+=w;}Wt.setComponent(i,hs,1-o);}
 I.needsUpdate=Wt.needsUpdate=true;}}
const sA=V(),v1=V(),v2=V(),v3=V();
function reach(s,t,pole,hq){const A=ARM[s],n1='uparm'+s,n2='farm'+s;mPos(bones[n1],sA);v1.copy(t).sub(sA);const r=Math.min(v1.length(),(A.l1+A.l2)*.998);v1.normalize();const x=(r*r+A.l1*A.l1-A.l2*A.l2)/(2*r),h=Math.sqrt(Math.max(0,A.l1*A.l1-x*x));v2.copy(pole).addScaledVector(v1,-pole.dot(v1)).normalize();
 v3.copy(v1).multiplyScalar(x).addScaledVector(v2,h);const e=v3.clone().add(sA);const w=sA.clone().addScaledVector(v1,r);
 setModelQ(n1,QT().setFromUnitVectors(A.d1,v3.normalize()).multiply(rest[n1].q));setModelQ(n2,QT().setFromUnitVectors(A.d2,w.sub(e).normalize()).multiply(rest[n2].q));setModelQ('hand'+s,(hq?hq.clone():QT()).multiply(rest['hand'+s].q));}
const reset=()=>{for(const n in rest){bones[n].quaternion.copy(rest[n].lq);bones[n].position.copy(rest[n].lp);}};

// hair is many layers of cards: first only their depth, then every pixel is shaded once instead of ten times
{// what hangs on one bone only (hair, headphones, brows) needs no skinning at all
 for(const o of [...human]){if(o.material===MATS.diamond||o.material===MATS.icemetal)continue;const a=o.geometry.attributes,W4=a.skinWeight.array,I4=a.skinIndex.array;let bone=-1,ok=true;for(let i=0;i<W4.length&&ok;i++)if(W4[i]>.004){if(bone<0)bone=I4[i];else if(I4[i]!==bone)ok=false;}if(!ok||bone<0)continue;
  const n=new T.Mesh(o.geometry,o.material);n.name=o.name;n.castShadow=o.castShadow;n.receiveShadow=true;n.frustumCulled=false;n.matrixAutoUpdate=false;n.matrix.multiplyMatrices(o.skeleton.boneInverses[bone],o.bindMatrix);o.skeleton.bones[bone].add(n);o.parent.remove(o);human[human.indexOf(o)]=n;if(DBG)(W.rigid=W.rigid||[]).push(o.name);}
 const h=human.find(o=>o.material===MATS.hair),m=new T.MeshBasicMaterial({map:MATS.hair.map,alphaTest:.4,alphaToCoverage:true,side:T.DoubleSide,colorWrite:false});
 m.onBeforeCompile=q=>{q.uniforms.hv=hairV;q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nuniform vec3 hv;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=hv*uv.y*sqrt(max(uv.y,0.));');q.fragmentShader=q.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  float cd=floor(vMapUv.x),hu=fract(vMapUv.x)*11.+sin(vMapUv.y*7.+cd*2.3)*.4,hi=floor(hu),hs=fract(hu)*2.-1.,hh=fract(sin(hi*12.99+cd*3.1)*43758.5),hk=1.-smoothstep(.35,1.1,fwidth(vMapUv.x)*11.);
  diffuseColor.a*=mix(1.,(1.-smoothstep(.72,1.,abs(hs)))*step(vMapUv.y,.62+.5*hh)*1.35,hk*.9);`);};
 hairPre=new T.Mesh(h.geometry,m);hairPre.frustumCulled=false;hairPre.renderOrder=-1;hairPre.matrixAutoUpdate=false;hairPre.matrix.copy(h.matrix);h.parent.add(hairPre);
 MATS.hair.polygonOffset=true;MATS.hair.polygonOffsetFactor=-1;MATS.hair.polygonOffsetUnits=-2;}
// from afar I am a few dozen pixels tall: the same meshes get a short index with merged vertices (built in idle time)
function shorten(o){const g=o.geometry,ix=g.index;if(!ix||ix.count<900)return;const I=ix.array,n=I.length;let out;
 if(o.material===MATS.hair){const uv=g.attributes.uv,l=[];for(let i=0;i<n;i+=3)if(Math.floor(uv.getX(I[i])+1e-4)%3===0)l.push(I[i],I[i+1],I[i+2]);out=l;}
 else{const p=g.attributes.position,nr=g.attributes.normal,q=1/(.013/Math.max(1e-6,o.getWorldScale(v1).x)),c=p.count,rep=new Uint32Array(c),m=new Map();for(let i=0;i<c;i++){const k=((Math.round(p.getX(i)*q)+512)*1048576+(Math.round(p.getY(i)*q)+512)*1024+(Math.round(p.getZ(i)*q)+512))*8+(nr.getX(i)>0?1:0)+(nr.getY(i)>0?2:0)+(nr.getZ(i)>0?4:0);let r=m.get(k);if(r===undefined){r=i;m.set(k,i);}rep[i]=r;}
  const l=[];for(let i=0;i<n;i+=3){const a=rep[I[i]],b=rep[I[i+1]],d=rep[I[i+2]];if(a!==b&&b!==d&&a!==d)l.push(a,b,d);}out=l;}
 if(out.length<n*.8&&out.length)lods.push({g,hi:ix,lo:new T.BufferAttribute(g.attributes.position.count>65535?new Uint32Array(out):new Uint16Array(out),1)});}
let lodFar=null;function setLod(f){if(f===lodFar)return;lodFar=f;for(const l of lods)l.g.setIndex(f?l.lo:l.hi);hairPre.visible=!f;MATS.hair.depthWrite=f;}

// ---------- glints on the ice
const glint=(()=>{const src=[];human.filter(h=>/diamond/.test(h.name)||/diamond/.test(h.parent.name)).forEach(h=>{const p=h.geometry.attributes.position,si=h.geometry.attributes.skinIndex;for(let i=0;i<p.count;i+=37){const b=h.skeleton.bones[si.getX(i)];src.push([V().fromBufferAttribute(p,i),b,h]);}});
 const N=Math.min(26,src.length),g=new T.BufferGeometry(),pos=new Float32Array(N*3),a=new Float32Array(N);g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('a',new T.BufferAttribute(a,1));
 const m=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{h:{value:900}},vertexShader:'attribute float a;uniform float h;varying float k;void main(){k=a;vec4 m=viewMatrix*vec4(position,1.);m.z+=.02;gl_Position=projectionMatrix*m;gl_PointSize=a*min(70.,h*.055/-m.z);}',fragmentShader:'varying float k;void main(){vec2 p=abs(gl_PointCoord-.5)*2.;float s=max(0.,1.-p.x*16.*(.12+p.y))*max(0.,1.-p.y)+max(0.,1.-p.y*16.*(.12+p.x))*max(0.,1.-p.x);float c=pow(max(0.,1.-length(p)*2.4),2.);gl_FragColor=vec4(vec3(.92,.96,1.)*(s*.75+c*1.6)*k,1.);}'}));m.frustumCulled=false;scene.add(m);
 const st=Array.from({length:N},()=>({i:0,t:9,d:1,w:Math.random()*4}));return{tick(dt){for(let i=0;i<N;i++){const s=st[i];s.t+=dt;if(s.t>s.d+s.w){s.t=0;s.d=.25+Math.random()*.4;s.w=.4+Math.random()*3;s.i=Math.random()*src.length|0;}const u=s.t/s.d;a[i]=u<1?Math.sin(u*Math.PI)*(.5+.5*((i*7)%5)/4):0;if(u<1){const q=src[s.i];v1.copy(q[0]);q[2].applyBoneTransform&&0;const bi=q[2].skeleton.bones.indexOf(q[1]);mW.multiplyMatrices(q[1].matrixWorld,q[2].skeleton.boneInverses[bi]);v1.applyMatrix4(q[2].bindMatrix).applyMatrix4(mW);pos.set([v1.x,v1.y,v1.z],i*3);}}g.attributes.position.needsUpdate=g.attributes.a.needsUpdate=true;},m};})();
// steam over the mug
const steam=(()=>{const m=new T.Mesh(new T.PlaneGeometry(.09,.24,1,12),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{t:{value:0},k:{value:1}},vertexShader:'uniform float t;varying vec2 u;void main(){u=uv;vec3 p=position;p.x+=sin(t*1.1+uv.y*5.)*.014*uv.y;gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,p.y,0.,1.)+vec4(p.x,0.,0.,0.));}',fragmentShader:'uniform float t,k;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float s=n(vec2(u.x*4.,u.y*4.-t*.7))*n(vec2(u.x*7.+3.,u.y*6.-t*1.1));float e=smoothstep(0.,.35,u.x)*smoothstep(1.,.65,u.x)*smoothstep(0.,.12,u.y)*smoothstep(1.,.3,u.y);gl_FragColor=vec4(vec3(.9,.88,1.),s*e*.42*k);}'}));m.position.copy(B(-.55,.62,.965));m.renderOrder=5;world.add(m);return m;})();

// ---------- things to look at
const WR=rest.handR.p,HD=rest.eyeL.p.clone().lerp(rest.eyeR.p,.5);
const SPOTS={
 planet:{t:'Планета'},
 me:{t:'Я',s:'Клик по мне: помашу',c:V(0,HD.y-.24,.02),r:.27,f:V(0,HD.y-.12,-.05),d:1.7,yaw:2.25,pit:.12,hit:()=>{A.wave=0;}},
 screen:{t:'Монитор',s:'Тут мои программы',c:B(0,.93,1.17),r:.33,f:B(0,.92,1.165),d:1.05,yaw:.42,pit:.10},
 keys:{t:'Клавиатура',s:'Madlions 68',c:B(-.06,.44,.77),r:.15,f:B(-.04,.45,.775),d:.66,yaw:1.95,pit:.78,hit:()=>{A.type=3;}},
 mouse:{t:'Мышка',s:'Pulsar X2 CrazyLight',c:B(.29,.42,.775),r:.085,f:B(.27,.40,.78),d:.55,yaw:-1.35,pit:.66,hit:()=>{A.click=.6;}},
 mic:{t:'Микрофон',s:'Maono PD300X',c:B(.15,.25,1.17),r:.085,f:B(.15,.25,1.18),d:.75,yaw:2.62,pit:.06},
 phones:{t:'Наушники',s:'AirPods Max · клик: другой трек',c:V(0,HD.y+.09,HD.z+.09),r:.13,f:V(0,HD.y+.0,HD.z+.08),d:.85,yaw:1.3,pit:.14,hit:()=>{window.SH&&SH.next();}},
 pc:{t:'Компьютер',s:'Клик: другой цвет',c:B(.58,.84,.98),r:.25,f:B(.56,.82,.98),d:.85,yaw:.22,pit:.42,hit:()=>{A.hue=(A.hue+1)%PAL.length;}},
 chain:{t:'Цепь',c:V(0,1.04,-.13),r:.085,f:V(0,1.03,-.12),d:.62,yaw:2.6,pit:.14},
 watch:{t:'Часы',c:WR.clone().add(V(0,.02,.03)),r:.05,f:WR.clone().add(V(0,.02,.02)),d:.40,yaw:-1.3,pit:.8},
 chair:{t:'Стул',s:'Клик: прокачусь',c:V(0,.6,.3),r:.26,f:V(0,.62,.12),d:2.1,yaw:.55,pit:.16,hit:()=>{A.spin=0;}},
 mug:{t:'Кофе',c:B(-.55,.62,.81),r:.075,f:B(-.55,.62,.83),d:.6,yaw:1.3,pit:.42}};
const ray=new T.Raycaster();
const BODY=[{c:V(0,HD.y+.03,.06),r:.27},{c:V(0,1.0,0),r:.30},{c:V(0,.75,0),r:.30},{c:V(0,1.0,.2),r:.24}];
const bx=(x0,x1,y0,y1,z0,z1)=>new T.Box3(V(x0,z0,-y1),V(x1,z1,-y0)),SOLID=[bx(-.48,.48,.84,1.12,.78,1.45),bx(.40,.80,.52,1.10,.74,1.24),bx(-.80,.80,.30,1.08,.68,.77),bx(-.27,.27,-.40,-.17,.46,1.10)];
const MP=B(.283,.425,.001),RL=V(0,.020,.004);
const PAL=[[0xff3f9f,0x5b8cff],[0xff8a2b,0xff3d3d],[0x35ffb0,0x36b6ff],[0xb06bff,0xff5fd0],[0xffffff,0xbfd4ff]];
const A={hue:0,type:0,click:0,wave:9,spin:9,fall:reduce.matches||qs.has('nofall')?9:-.35};

// ---------- camera: the world turns, the light stays
const C={yaw:1.2,pit:.20,z:0,ty:1.2,tp:.20,tz:0,vy:0,vp:0,focus:'me',f:SPOTS.me.f.clone(),ft:SPOTS.me.f.clone(),dn:1.75,dt:1.75,idle:0,drag:false,at:0,dir:0,gp:.9,gv:0,gt:0,fly:null};
if(qs.has('y')){C.yaw=C.ty=+qs.get('y');}if(qs.has('p')){C.pit=C.tp=+qs.get('p');}if(qs.has('z')){C.z=C.tz=+qs.get('z');}
let far=16,W0=1,H0=1,scale=1,nearMin=.45;
const PC=V(0,-R+CAP+.72,PZ),near=()=>C.tz>.02;
function goTo(id){const s=SPOTS[id];if(!s)return;C.idle=0;C.vy=C.vp=0;C.dir=1;C.at=performance.now();if(id==='planet'){C.tz=0;C.tp=.2;C.focus='me';}else{C.focus=id;C.ft.copy(s.f);C.dt=s.d*(W0<H0?1.5:1);C.tz=1;C.tp=s.pit;const d=s.yaw-C.yaw;C.ty=C.yaw+Math.atan2(Math.sin(d),Math.cos(d));}ui(id);wake();}
const label=document.querySelector('.world-tip'),hint=document.querySelector('.world-hint');
const HINT=['Крути планету. Приблизь, и увидишь, что я делаю. Отдали, и увидишь проекты','Нажми на планету, чтобы открыть проект'];
function ui(){const gx=C.tz<=-.5;hero.classList.toggle('near',near());hero.classList.toggle('galaxy',gx);if(hint&&hint.g!==gx){hint.g=gx;hint.textContent=HINT[+gx];}canvas.style.touchAction=near()?'none':'pan-y';}
document.querySelector('.world-in').addEventListener('click',()=>C.tz<0?goTo('planet'):zoom(.34));document.querySelector('.world-out').addEventListener('click',()=>C.tz<=0?toGalaxy():zoom(-.34));
function toGalaxy(){C.idle=0;C.tz=-1;C.dir=-1;C.at=performance.now();C.vy=C.vp=0;ui();wake();}
function zoom(d){C.idle=0;const b=C.tz;C.dir=Math.sign(d);let z=b+d;if(b>0&&z<.03)z=0;else if(b<0&&z>0)z=0;z=clamp(z,-1,1.32);if((z===0||z===-1)&&z!==b)C.at=performance.now();C.tz=z;
 if(b<=.02&&near()&&C.focus==='me'){C.ft.copy(SPOTS.me.f);C.dt=SPOTS.me.d*(W0<H0?1.5:1);if(b<=.02){const y=SPOTS.me.yaw-C.yaw;C.ty=C.yaw+Math.atan2(Math.sin(y),Math.cos(y));C.tp=SPOTS.me.pit;C.vy=C.vp=0;}}if(!near()){if(b>0)C.tp=clamp(C.tp,.05,.6);C.focus='me';}ui();wake();}
// the wheel first uses up the zoom (close, planet, galaxy), then the page scrolls; a short rest at each stop
hero.addEventListener('wheel',e=>{if(e.ctrlKey){e.preventDefault();zoom(-e.deltaY*.006);return;}if(scrollY>=4)return;const out=e.deltaY>0;if(out&&C.tz<=-1&&performance.now()-C.at>700)return;e.preventDefault();if((C.tz===0||C.tz===-1)&&performance.now()-C.at<420)return;zoom(-Math.sign(e.deltaY)*Math.min(120,Math.abs(e.deltaY))*.0018);},{passive:false});
document.querySelectorAll('a[href$="#programs"]').forEach(a=>a.addEventListener('click',e=>{if(!ready)return;e.preventDefault();scrollTo({top:0,behavior:'smooth'});toGalaxy();}));
const pts=new Map();let pd=0,mv=0,lastT=0;const cur={x:0,y:0,on:false};
canvas.addEventListener('pointerdown',e=>{pts.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);mv=0;C.vy=C.vp=0;C.drag=true;C.idle=0;C.ty=C.yaw;C.tp=C.pit;pd=0;canvas.classList.add('grab');wake();});
canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect();cur.x=(e.clientX-r.left)/r.width*2-1;cur.y=-((e.clientY-r.top)/r.height*2-1);cur.on=e.pointerType!=='touch';
 const p=pts.get(e.pointerId);if(!p){wake();return;}const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;mv+=Math.abs(dx)+Math.abs(dy);
 if(pts.size===2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pd)zoom((d-pd)*.0042);pd=d;}else{const k=lerp(.0052,.0068,clamp(C.z,0,1));C.ty+=dx*k;C.tp+=dy*k*.8;const nt=performance.now(),q=1000/clamp(nt-lastT,8,60);if(C.tz<-.5){C.ty-=dx*k;C.tp-=dy*k*.8;C.gp-=dx*.0042;C.gt=clamp(C.gt+dy*.003,-.22,.5);C.gv=clamp(-dx*.0042*q*.6+C.gv*.4,-2.5,2.5);lastT=nt;}else{C.vy=clamp(dx*k*q*.5+C.vy*.5,-3.2,3.2);C.vp=clamp(dy*k*q*.4+C.vp*.5,-2,2);lastT=nt;}}C.idle=0;wake();});
const up=e=>{if(!pts.delete(e.pointerId))return;pd=0;if(pts.size)return;C.drag=false;canvas.classList.remove('grab');if(performance.now()-lastT>70)C.vy=C.vp=0;if(mv<6&&e.type==='pointerup'&&C.tz>-.1){const h=pick();if(h){const again=near()&&C.focus===h;goTo(h);if(SPOTS[h].hit&&(again||h!=='phones'))SPOTS[h].hit();}else if(!near()){const q=pickPlanet();if(q)puff(q);}}};
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('pointerleave',()=>{cur.on=false;});
canvas.addEventListener('dblclick',()=>goTo(near()||C.tz<0?'planet':'me'));
canvas.addEventListener('keydown',e=>{const k={ArrowLeft:[-.25,0],ArrowRight:[.25,0],ArrowUp:[0,.15],ArrowDown:[0,-.15]}[e.key];if(k){e.preventDefault();C.ty+=k[0];C.tp+=k[1];C.idle=0;wake();}else if(e.key==='+'||e.key==='=')C.tz<0?goTo('planet'):zoom(.25);else if(e.key==='-')C.tz<=0?toGalaxy():zoom(-.25);else if(e.key==='Escape')goTo('planet');});
const _r=0,sph=new T.Sphere(),hitv=V();
function pick(){if(C.z<-.05)return null;ray.setFromCamera(cur,cam);let best=null,bd=1e9;for(const id in SPOTS){const s=SPOTS[id];if(!s.c)continue;sph.center.copy(s.c).applyMatrix4(world.matrixWorld);sph.radius=s.r*(near()?1:1.25);if(ray.ray.intersectSphere(sph,hitv)){const d=hitv.distanceTo(ray.ray.origin)+(s.r>.2?.12:0);if(d<bd){bd=d;best=id;}}}
 if(best){sph.center.copy(planet.getWorldPosition(v1));sph.radius=R*.99;if(ray.ray.intersectSphere(sph,hitv)&&hitv.distanceTo(ray.ray.origin)<bd-.2)best=null;if(best&&!near()&&best!=='planet')best='me';}return best;}
function pickPlanet(){ray.setFromCamera(cur,cam);sph.center.copy(planet.getWorldPosition(v1));sph.radius=R;return ray.ray.intersectSphere(sph,hitv)?planet.worldToLocal(hitv.clone()):null;}
// a puff of dust: on landing and where the planet is tapped
const puffs=(()=>{const N=150,p=new Float32Array(N*3),v=new Float32Array(N*3),a=new Float32Array(N).fill(9),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('a',new T.BufferAttribute(a,1));const m=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:900}},vertexShader:'attribute float a;uniform float h;varying float k;void main(){k=a;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=a>1.?0.:h*(.10+.34*a)/-m.z;}',fragmentShader:'varying float k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.62,.56,.60,max(0.,1.-r)*max(0.,1.-k)*.22);}'}));m.frustumCulled=false;planet.add(m);let i=0;
 return{m,add(c,n,sp,ring){const up=c.clone().normalize();for(let k=0;k<n;k++){const j=i++%N;v1.set(Math.random()-.5,Math.random()-.5,Math.random()-.5);v1.addScaledVector(up,-v1.dot(up)).normalize();const o=c.clone().addScaledVector(v1,ring);p.set([o.x,o.y,o.z],j*3);const s=sp*(.4+Math.random());v.set([v1.x*s+up.x*s*.35,v1.y*s+up.y*s*.35,v1.z*s+up.z*s*.35],j*3);a[j]=Math.random()*.15;}},tick(dt){let on=false;for(let j=0;j<N;j++){if(a[j]>1)continue;on=true;a[j]+=dt*.75;const f=Math.exp(-dt*2.2);for(let q=0;q<3;q++){p[j*3+q]+=v[j*3+q]*dt;v[j*3+q]*=f;}}if(on)g.attributes.position.needsUpdate=g.attributes.a.needsUpdate=true;}};})();
const puff=p=>puffs.add(p,22,.5,.03);

// ---------- the galaxy: further out than my planet; every project is a planet around the sun
const GAL=(()=>{
 const g=new T.Group();g.visible=false;scene.add(g);const LK=(window.PLANETS||{}).LOOKS||{},list=window.PROJECTS||[],SZ={jupiter:5.4,saturn:4.1,neptune:2.9,uranus:2.7,venus:2.0,mars:1.9,mercury:1.4,earth:2.3};
 const host=document.createElement('div');host.className='gal';hero.append(host);
 const used=new Set(list.map(p=>p.planet)),free=k=>!used.has(k),P=[];
 const outer=[],dec=['neptune','uranus'].filter(free);list.forEach((p,i)=>{outer.push({k:p.planet,p});if(dec[i])outer.push({k:dec[i]});});for(let i=list.length;i<dec.length;i++)outer.push({k:dec[i]});
 const put=(a,r,off)=>a.forEach((o,i)=>P.push({...o,r,a:off+i/a.length*Math.PI*2}));
 const RO=Math.max(33,outer.length*7.2);put(outer,RO,0);put([{me:true},...['mars','earth'].filter(free).map(k=>({k}))],21,Math.PI/Math.max(2,list.length));put(['venus','mercury'].filter(free).map(k=>({k})),12.2,.6);
 const sunP=V(),me0=P.find(o=>o.me),geo=new T.SphereGeometry(1,lite?40:64,lite?24:40);
 const mat=(look)=>new T.ShaderMaterial({uniforms:{m:{value:null},s:{value:sunP},c:{value:new T.Color(look.atm||'#ffffff')},on:{value:0},hv:{value:0}},vertexShader:'varying vec2 u;varying vec3 n,p;void main(){u=uv;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
  fragmentShader:'uniform sampler2D m;uniform vec3 s,c;uniform float on,hv;varying vec2 u;varying vec3 n,p;void main(){vec3 N=normalize(n),L=normalize(s-p),E=normalize(cameraPosition-p);float d=dot(N,L),l=smoothstep(-.18,.9,d);vec3 a=mix(vec3(.25),texture2D(m,u).rgb,on);float r=pow(1.-max(0.,dot(N,E)),3.);vec3 k=a*(l*2.2+.20+hv*.25)+c*r*(smoothstep(-.35,.6,d)*.9+.05+hv*.5);gl_FragColor=vec4(k,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
 const line=[...new Set(P.map(o=>o.r))].map(r=>{const q=new Float32Array(181*3);for(let i=0;i<=180;i++)q.set([Math.cos(i/90*Math.PI)*r,0,Math.sin(i/90*Math.PI)*r],i*3);const b=new T.BufferGeometry();b.setAttribute('position',new T.BufferAttribute(q,3));const l=new T.Line(b,new T.LineBasicMaterial({color:0x9d92c4,transparent:true,opacity:.16,depthWrite:false}));g.add(l);return l;});
 const sun=new T.Mesh(geo,new T.ShaderMaterial({uniforms:{t:{value:0}},vertexShader:'varying vec3 o,n,p;void main(){o=position;n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:'uniform float t;varying vec3 o,n,p;float h(vec3 q){q=fract(q*.3183+.1);q*=17.;return fract(q.x*q.y*q.z*(q.x+q.y+q.z));}float N(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}void main(){float a=N(o*5.+t*.12)*.6+N(o*13.-t*.18)*.3+N(o*29.)*.1,e=max(0.,dot(normalize(n),normalize(cameraPosition-p)));vec3 c=mix(vec3(1.25,.26,.03),vec3(2.1,.95,.22),smoothstep(.25,.75,a))*(.45+.75*pow(e,.6));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));sun.scale.setScalar(4.3);g.add(sun);
 const glow=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{k:{value:1}},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);c.xy+=position.xy*46.;gl_Position=projectionMatrix*c;}',fragmentShader:'uniform float k;varying vec2 u;void main(){float r=length(u);float a=pow(max(0.,1.-r),3.2)*.85;gl_FragColor=vec4(vec3(1.,.50,.20)*a*k,1.);}'}));glow.frustumCulled=false;glow.renderOrder=3;g.add(glow);
 {const N=lite?500:1100,q=new Float32Array(N*3),z=new Float32Array(N);for(let i=0;i<N;i++){const a=Math.random()*6.283,r=26.6+(Math.random()+Math.random()-1)*1.9;q.set([Math.cos(a)*r,(Math.random()-.5)*.8,Math.sin(a)*r],i*3);z[i]=.5+Math.random()*Math.random()*1.7;}const b=new T.BufferGeometry();b.setAttribute('position',new T.BufferAttribute(q,3));b.setAttribute('z',new T.BufferAttribute(z,1));const m=new T.Points(b,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{h:{value:900}},vertexShader:'attribute float z;uniform float h;varying float a;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.,h*.19*z/-m.z);a=.25+.35*fract(z*7.);}',fragmentShader:'varying float a;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(.50,.42,.38,a*.8);}'}));g.add(m);g.belt=m;}
 for(const o of P){if(o.me)continue;const look=LK[o.k]||{};o.s=SZ[o.k]||2.2;o.m=new T.Mesh(geo,mat(look));o.m.scale.setScalar(o.s);o.m.rotation.z=look.ring?.42:.16;o.w=.10+.05*Math.random();g.add(o.m);
  if(look.ring){const rg=new T.RingGeometry(1.32,2.3,128,1),uv=rg.attributes.uv,ps=rg.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,(Math.hypot(ps.getX(i),ps.getY(i))-1.32)/.98,.5);o.ring=new T.Mesh(rg,new T.MeshBasicMaterial({map:RINGT,transparent:true,side:T.DoubleSide,depthWrite:false,color:0xcdbb98}));o.ring.rotation.x=-Math.PI/2;o.ring.renderOrder=2;o.m.add(o.ring);}}
 for(const o of P){if(!o.p&&!o.me)continue;const e=document.createElement(o.me?'button':'a');e.className='gp'+(o.me?' mine':'');if(o.me)e.type='button';else{e.href=o.p.href||'#';e.draggable=false;e.setAttribute('aria-label',o.p.name+': '+(o.p.text||''));}
  const b=document.createElement('b'),sm_=document.createElement('small');b.textContent=o.me?'Моя планета':o.p.name;sm_.textContent=o.me?'Тут я сижу':(o.p.tag||'');const l=document.createElement('span');l.append(b,sm_);e.append(l);host.append(e);o.el=e;
  for(const t of ['pointerenter','focus'])e.addEventListener(t,()=>{o.hv=1;C.hold=1;wake();});for(const t of ['pointerleave','blur'])e.addEventListener(t,()=>{o.hv=0;C.hold=0;});
  e.addEventListener('click',v=>{if(v.metaKey||v.ctrlKey||v.shiftKey||v.button)return;v.preventDefault();if(o.me){goTo('planet');return;}if(!C.fly){C.fly={o,t:0};wake();}});}
 addEventListener('pageshow',()=>{C.fly=null;});
 const p1=V(),t1=V(),p2=V(),S0=V(),up=V(0,1,0),sunD=KD.clone(),q0=V();let load=false,D=100;
 const api={g,P,sun:sunD,k:0,ready(){if(load)return;load=true;for(const o of P)if(o.m)fetch(BASE+'p-'+(LK[o.k]?o.k:'mars')+'.webp').then(r=>r.blob()).then(b=>createImageBitmap(b,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})).then(i=>{const t=new T.Texture(i);t.flipY=false;t.needsUpdate=true;t.colorSpace=T.SRGBColorSpace;t.anisotropy=aniso;t.wrapS=T.RepeatWrapping;gl.initTexture(t);o.m.material.uniforms.m.value=t;o.m.material.uniforms.on.value=1;wake();}).catch(()=>{});},
 step(dt){const k=api.k=clamp(-C.z,0,1),on=k>.002;g.visible=on;host.classList.toggle('on',k>.72);sky.giant.visible=k<.5;sky.giant.scale.setScalar(1-sm(k*2));
  if(!on){sunD.copy(KD);sky.position.set(0,0,0);planet.air.material.uniforms.l.value.copy(KD);if(cam.far!==400){cam.far=400;}return;}
  const tall=W0<H0,q=tall?.64:1,sz=tall?.86:1;C.hs=(C.hs||0)+((C.hold||C.fly?0:1)-(C.hs||0))*Math.min(1,dt*5);if(!C.drag){C.gp+=C.gv*dt;C.gv*=Math.exp(-dt*2.4);if(!reduce.matches)C.gp+=dt*.045*C.hs*sm(k*1.5);}
  const am=C.gp+me0.a;S0.set(-Math.cos(am)*me0.r*q,0,-Math.sin(am)*me0.r*q);sunP.copy(S0);g.position.copy(S0);
  const th=clamp((tall?.86:.44)+C.gt,.14,1.3),tn=Math.tan(cam.fov*Math.PI/360),ext=(RO+8)*q;D=Math.max(ext/(tn*cam.aspect),(ext*Math.sin(th)+(tall?6:12))/tn*(tall?.8:.98));
  for(const l of line){l.scale.setScalar(q);l.material.opacity=.17*sm(k*1.6-.4);}sun.material.uniforms.t.value=time;glow.material.uniforms.k.value=sm(k*1.4);g.belt.scale.setScalar(q);g.belt.rotation.y=-C.gp*1.0;g.belt.material.uniforms.h.value=gl.domElement.height;
  for(const o of P){const a=C.gp+o.a;o.x=Math.cos(a)*o.r*q;o.z=Math.sin(a)*o.r*q;if(!o.m)continue;o.h=(o.h||0)+((o.hv?1:0)-(o.h||0))*Math.min(1,dt*9);o.m.position.set(o.x,0,o.z);o.m.scale.setScalar(o.s*sz*(1+o.h*.07)*sm(k*3));o.m.rotation.y=time*o.w;o.m.material.uniforms.hv.value=o.h;}
  // camera: from my planet back and up until the whole system fits
  const u=sm(k)*lerp(k,1,.35);p1.set(0,Math.sin(th),Math.cos(th)).multiplyScalar(D).add(S0);t1.copy(S0);t1.y-=tall?0:3.6;q0.copy(cam.position);cam.position.lerp(p1,u);t1.multiplyScalar(sm(k*1.25));
  if(C.fly){const f=C.fly;f.t+=dt;const w=sm(f.t/.85),r=f.o.s*sz;p2.set(f.o.x,0,f.o.z).add(S0);t1.lerp(p2,sm(f.t/.45));v1.copy(cam.position).sub(p2).normalize().multiplyScalar(r*1.6).add(p2);cam.position.lerp(v1,w*w);hero.style.setProperty('--fly',sm((f.t-.5)/.35));if(f.t>.85&&!f.go){f.go=true;location.href=f.o.p.href;}}else hero.style.setProperty('--fly',0);
  cam.up.copy(up);cam.lookAt(t1);cam.near=lerp(.4,1,k);cam.far=700;cam.updateProjectionMatrix();cam.updateMatrixWorld();sky.position.copy(cam.position).sub(q0).multiplyScalar(1);
  sunD.copy(S0).normalize();sunD.y+=.22;sunD.normalize();v1.copy(KD).lerp(sunD,sm(k));sunD.copy(v1.normalize());planet.air.material.uniforms.l.value.copy(sunD);
  // links sit exactly on the planets
  if(k>.5)for(const o of P){if(!o.el)continue;const mine=o.me,r=mine?R*1.05:o.s*sz;v1.set(mine?0:S0.x+o.x,0,mine?0:S0.z+o.z);v2.copy(v1).applyMatrix4(cam.matrixWorldInverse);const px=r/(-v2.z*tn)*H0/2;v1.project(cam);const w=Math.max(28,px+6);o.el.style.width=o.el.style.height=(w*2).toFixed(1)+'px';o.el.style.transform='translate('+((v1.x+1)/2*W0-w).toFixed(1)+'px,'+((1-v1.y)/2*H0-w).toFixed(1)+'px)';o.el.style.zIndex=1000-Math.round(-v2.z);if(!o.lw)o.lw=o.el.firstChild.offsetWidth/2+10;const cx=(v1.x+1)/2*W0;o.el.style.setProperty('--dx',(cx<o.lw?o.lw-cx:cx>W0-o.lw?W0-o.lw-cx:0).toFixed(1)+'px');}
 }};return api;})();

// ---------- size and quality
function size(){W0=hero.clientWidth;H0=hero.clientHeight;gl.setPixelRatio(Math.max(.75,DPR*scale));gl.setSize(W0,H0,false);cam.aspect=W0/H0;const p=Math.tan(cam.fov*Math.PI/360);far=Math.max((R+1.32)/p,(R*1.16)/(p*cam.aspect));cam.updateProjectionMatrix();const h=gl.domElement.height;sky.stars.material.uniforms.d.value=Math.max(1,h/900);dust.material.uniforms.h.value=h;glint.m.material.uniforms.h.value=h;puffs.m.material.uniforms.h.value=h;wake();}
new ResizeObserver(size).observe(hero);
// slow frames lower the resolution step by step; after a calm while it tries to go back up, but not into the same wall
let acc=0,cnt=0,calmN=0,top=1,retry=0;
let skip=0;
function adapt(ms){if(DBG&&qs.has('noadapt'))return;if(ms>120){acc=cnt=0;skip=8;return;}if(skip>0){skip--;return;}      // the browser slowed a background tab: not the card's fault
 acc+=ms;if(++cnt<40)return;const m=acc/cnt;acc=cnt=0;
 if(m>19.5&&scale>.5){top=Math.min(top,scale*.97);retry=0;calmN=0;scale=Math.max(.5,scale*(m>30?.72:.86));size();}
 else if(m<17.6){if(++retry>60){retry=0;top=1;}if(scale<top&&++calmN>5){calmN=0;scale=Math.min(top,scale*1.1);size();}}else calmN=0;}

// ---------- every frame
const colA=new T.Color(),head=QT(),ptr=V(),mPt=V(),mOff=V(),qY=QT(),qX=QT(),look={y:0,p:0,ey:0,ep:0},sac={y:0,p:0,t:0},gzP=V(),gzG=V(),gzD=V(),gzQ=QT(),gzA=QT(),gzB=QT(),gzI=QT();let seeW=0;const LID={rest:.03,smile:.05,low:.07,lowS:.08,shut:.38};if(DBG)Object.assign(W,{LID,blink});const GEST={c:-1.4,s:-.6,m:.11,t:0,ts:-.7,st:[.16,.26,.18]};if(DBG)W.GEST=GEST;let time=0,blinkT=2,beat=0,tap=[0,0,0,0,0],tapN=0,landed=A.fall>2,frame=0,wk=0;
// critically damped: starts softly, stops softly, no jerk when the target jumps
const damp=(o,k,to,st,dt)=>{const w=2/st,x=w*dt,e=1/(1+x+.48*x*x+.235*x*x*x),c=o[k]-to,vk='_'+k,t=((o[vk]||0)+w*c)*dt;o[vk]=((o[vk]||0)-w*t)*e;o[k]=to+(c+t)*e;};
const hp=V(),hl=V(),hlv=V(),hq0=QT();let hairOn=false,lean=0,leanT=0,leanN=3,side=1,lastM=0,foot=0,hx=0,hxT=0,shake=0,hello=false;
function step(dt){
 time+=dt;const calm=reduce.matches;C.idle+=dt;
 // view
 if(!C.drag){C.ty+=C.vy*dt;C.tp+=C.vp*dt;const f=Math.exp(-dt*2.6);C.vy*=f;C.vp*=f;if(!calm&&!near()&&C.idle>1.2)C.ty+=dt*.085*Math.min(1,(C.idle-1.2)/2);
  if(!near()&&C.idle>4.5&&Math.abs(C.vp)<.05){const t=.2+Math.round((C.tp-.2)/6.2832)*6.2832;C.tp+=(t-C.tp)*(1-Math.exp(-dt*1.1));}}
 if(near()){C.tp=clamp(C.tp,-.12,1.35);}
 if(!C.drag&&C.tz<0&&C.tz>-1&&C.idle>.16){C.tz=C.dir<0?-1:0;C.at=performance.now();ui();}
 const st=C.drag?.055:.34,sz=C.z<-.01||C.tz<0?.72:.46;damp(C,'yaw',C.ty,st,dt);damp(C,'pit',C.tp,st,dt);damp(C,'z',C.tz,sz,dt);damp(C.f,'x',C.ft.x,sz,dt);damp(C.f,'y',C.ft.y,sz,dt);damp(C.f,'z',C.ft.z,sz,dt);damp(C,'dn',C.dt,sz,dt);if(!hello&&C.focus==='me'&&C.z>.97&&C.tz>.9&&A.fall>2.6){hello=true;if(!calm&&A.wave>4)A.wave=0;}
 const k=clamp(C.z,0,1),kk=sm(k);let d=Math.exp(lerp(Math.log(far),Math.log(C.dn),k));if(C.z>1)d*=Math.exp(-(C.z-1)*2.1);d=Math.max(.3,d);
 world.quaternion.copy(qX.setFromAxisAngle(X,C.pit)).multiply(qY.setFromAxisAngle(Y,C.yaw));
 v1.copy(PC).lerp(C.f,1-Math.pow(1-kk,2.2)).applyQuaternion(world.quaternion);world.position.copy(v1).negate();
 world.updateMatrixWorld(true);if(k>.3)for(let i=0;i<14;i++){let bad=false;for(const b of BODY){sph.center.copy(b.c).applyMatrix4(world.matrixWorld);if(Math.hypot(sph.center.x,sph.center.y,sph.center.z-d)<b.r){bad=true;break;}}if(!bad)break;d+=.07;}
 if(k>.55){mW.copy(world.matrixWorld).invert();const o=v2.set(0,0,0).applyMatrix4(mW),dr=v3.set(0,0,1).transformDirection(mW),rr=ray.ray;rr.origin.copy(o);rr.direction.copy(dr);
  for(const b of SOLID){if(b.distanceToPoint(o)<.07)continue;if(rr.intersectBox(b,hitv)){const h=hitv.distanceTo(o);if(h<d+.10)d=h>.42?Math.min(d,h-.10):d;}}
  if(dr.y<0){const m=(o.y-.10)/-dr.y;if(m<d)d=Math.max(.3,m);}}
 C.d=C.d?lerp(C.d,d,k>.98?1-Math.exp(-dt*9):1):d;d=C.d;cam.position.set(0,0,d);cam.rotation.set(0,0,0);if(!calm){cam.position.x+=Math.sin(time*.31)*.004*d;cam.position.y+=Math.sin(time*.43+1)*.003*d+shake*Math.sin(time*46)*.0035*d;shake=shake<.01?0:shake*Math.exp(-dt*6);}setLod(d>8.5||C.z<-.02);cam.lookAt(0,0,0);cam.near=clamp(d*.04,.02,.4);cam.updateProjectionMatrix();
 GAL.step(dt);world.updateMatrixWorld(true);
 const mp=v1.set(0,.72,-.22).applyMatrix4(world.matrixWorld);key.target.position.copy(mp);key.position.copy(mp).addScaledVector(GAL.sun,6);rim.target.position.copy(mp);rim.position.copy(mp).addScaledVector(RD,6);fill.target.position.copy(mp);fill.position.copy(mp).addScaledVector(FD,6);
 sky.rotation.set(C.pit*.22,C.yaw*.16,0);sky.stars.material.uniforms.t.value=time;sky.giant.children[0].rotation.y=time*.02;dust.material.uniforms.t.value=time;steam.material.uniforms.t.value=time;planet.air.material.uniforms.k.value=1-kk*.75;dust.visible=k>.25;steam.visible=k>.3;
 // fall
 let fy=0,ff=0;if(A.fall<2.6){A.fall+=dt;const t=A.fall;if(t<.95){const u=clamp(t/.95,0,1);fy=5.2*(1-u*u);ff=1;}else{const x=t-.95;fy=-.045*Math.exp(-6.5*x)*Math.cos(13*x);ff=1-sm(x/.55);if(!landed){landed=true;puffs.add(V(0,R-CAP,-PZ),70,1.5,.32);shake=1;}}me.visible=t>-.3;}
 let sp=0;if(A.spin<3.2){A.spin+=dt;const u=clamp(A.spin/3,0,1);sp=(1-Math.pow(1-u,3))*Math.PI*2*(u<1?1:0);}
 const lift=A.spin<3.1?sm(Math.min(A.spin/.25,(3.1-A.spin)/.45)):0;
 me.position.y=Math.max(fy,-.06);me.rotation.y=sp+(fy>0?fy*.12:0);chair.position.y=Math.min(0,fy);chair.rotation.y=sp;
 // body
 const M=window.SH&&SH.on()?SH.phase():null;let nod=0;if(M!==null&&!calm){nod=Math.pow((1+Math.cos(2*Math.PI*(M-.03)))/2,2.2);beat+=(1-beat)*Math.min(1,dt*2);}else beat+=(0-beat)*Math.min(1,dt*3);
 if(M!==null){if(M<lastM-.5)side=-side;lastM=M;}leanN-=dt;if(leanN<0){leanN=4+Math.random()*6;leanT=Math.random()<.35?0:(Math.random()-.42)*.11;}lean+=((calm?0:leanT)-lean)*(1-Math.exp(-dt*1.1));
 const grv=calm?0:beat*Math.sin((M===null?0:M)*Math.PI)*side,la0=lean*(1-ff);
 reset();const br=calm?0:Math.sin(time*1.55);turn('spine',X,br*.007+la0);turn('spine',Z,grv*.012+(calm?0:Math.sin(time*.23)*.010));turn('chest',X,br*.011-nod*beat*.026);turn('chest',Y,grv*.018);turn('clavL',Z,br*.012);turn('clavR',Z,-br*.012);
 {const u=M===null?0:Math.pow(Math.max(0,Math.sin(M*Math.PI*2)),1.4);foot+=((calm||ff?0:u*beat*.17)-foot)*(1-Math.exp(-dt*22));turn('footR',X,foot);}
 if(ff)turn('spine',X,ff*.18);
 // gaze: the monitor, sometimes the keys; the visitor when they come close to my face
 v2.set(0,0,cam.position.z).applyMatrix4(mW.copy(me.matrixWorld).invert());v3.copy(v2).sub(HD);const dist=v3.length(),ang=Math.atan2(-v3.x,-v3.z),el=Math.atan2(v3.y,Math.hypot(v3.x,v3.z));
 const see=dist<3.1&&Math.abs(ang)<1.35&&(C.focus==='me'||C.focus==='chain'||C.focus==='phones')&&k>.6&&(A.wave<4||(time%11)<6.5);
 sac.t-=dt;if(sac.t<0){sac.t=.5+Math.random()*2.2;sac.y=(Math.random()-.5)*.34;sac.p=(Math.random()-.5)*.16;if(Math.random()<.22)sac.p=-.42;}
 const gy=see?clamp(ang,-1,1):sac.y*.35,gp=see?clamp(el,-.35,.45):-.10+sac.p*.3,le=1-Math.exp(-dt*(see?4.2:3));look.y+=(gy*.82-look.y)*le;look.p+=(gp*.7-look.p)*le;const ee=1-Math.exp(-dt*26);look.ey+=((see?ang-look.y:sac.y)-look.ey)*ee;look.ep+=((see?el-look.p:sac.p-.05)-look.ep)*ee;
 const ny=look.y,np=look.p-nod*beat*.20-ff*.1;turn('neck',Y,ny*.4);turn('neck',X,np*.4);turn('head',Y,ny*.6);turn('head',X,np*.6+Math.sin(time*.5)*.012-la0*.75);turn('head',Z,Math.sin(time*.37)*.006+grv*.034);
 for(const q of ['eyeL','eyeR']){turn(q,Y,clamp(look.ey,-.55,.55));turn(q,X,clamp(look.ep,-.35,.3));}
 // hello: an even smile with open eyes, the head tipped a little
 const jy=A.wave<2.9&&!calm?sm(Math.min(A.wave/.3,(2.9-A.wave)/.55)):0;blink.j.value=jy;if(teeth)teeth.visible=jy>.05;if(jy){turn('head',Z,jy*.07);turn('head',X,-jy*.04);}
 blinkT-=dt;if(blinkT<-.17)blinkT=1.6+Math.random()*3.6;{const rl=LID.rest+jy*LID.smile;const bn=blinkT<0&&!calm?Math.sin(clamp(-blinkT/.17,0,1)*Math.PI):0;blink.lk.value=LID.low+jy*LID.lowS*(1-bn)+LID.shut*bn;blink.b.value=rl+(1-rl)*bn;}if(DBG&&W.noBlink)blinkT=1;
 me.updateMatrixWorld(true);
 // looking at the visitor: each eye aims at the camera itself, so the two meet on it instead of staring past
 seeW+=((see?1:0)-seeW)*(1-Math.exp(-dt*6));
 if(seeW>.01){cam.updateMatrixWorld();cam.getWorldPosition(gzD);for(const q of ['eyeL','eyeR']){const b=bones[q];b.getWorldPosition(gzP);b.getWorldQuaternion(gzQ);gzG.set(0,1,0).applyQuaternion(gzQ);const tgt=gzP.clone().sub(gzD).negate().normalize(),a=gzG.angleTo(tgt);gzA.setFromUnitVectors(gzG,tgt);if(a>.6)gzA.slerp(gzI,1-.6/a);gzA.slerp(gzI,1-seeW);b.parent.getWorldQuaternion(gzB).invert();b.quaternion.copy(gzB.multiply(gzA).multiply(gzQ));b.updateMatrixWorld();}}
 // right hand rides the mouse: it follows the visitor's pointer, or wanders on its own
 if(cur.on&&!C.drag)ptr.set(clamp(cur.x,-1,1)*.045,0,-clamp(cur.y,-1,1)*.03);else ptr.set((Math.sin(time*.9)*.55+Math.sin(time*1.9+1)*.35)*.022,0,(Math.sin(time*1.3+.4)*.6)*.016);if(calm)ptr.set(0,0,0);mPt.lerp(ptr,1-Math.exp(-dt*7));mOff.copy(mPt);mouse.position.copy(MP).add(mOff);
 const L=ARM.L,Rr=ARM.R,la=Math.max(ff,lift);
 const tR=Rr.w.clone().add(mOff).addScaledVector(RL,1-la),tL=L.w.clone();
 if(la>0){tR.lerp(V(.46,1.25+ff*.12,-.12),ff).lerp(V(.2,.92,-.24),lift*(1-ff));tL.lerp(V(-.46,1.28+ff*.1,-.08),ff).lerp(V(-.2,.92,-.24),lift*(1-ff));}
 // wave
 let hqL=null;if(A.wave<2.9){A.wave+=dt;const w=sm(Math.min(A.wave/.45,(2.9-A.wave)/.5));tL.lerp(V(-.40+Math.sin(A.wave*7)*.006,1.23,-.17),w);hqL=QT().setFromEuler(new T.Euler(1.35*w,.2*w,(Math.sin(A.wave*7)*.05+.12)*w,'YXZ'));}
 // typing
 A.type=Math.max(0,A.type-dt);tapN-=dt;if(tapN<0&&!calm){const busy=A.type>0||(time%7)<4.2;tapN=busy?.07+Math.random()*(A.type>0?.07:.2):.5;if(busy){tap[Math.random()*4|0]=1;hxT=(Math.random()-.5)*.030;}else hxT=0;}hx+=(hxT*(1-la)-hx)*(1-Math.exp(-dt*9));
 for(let i=0;i<4;i++)tap[i]=Math.max(0,tap[i]-dt*7.5);
 tL.y+=Math.sin(time*2.1)*.0015;tL.x+=hx+Math.sin(time*.8)*.006*(1-la);tL.z+=hx*.35;tL.y-=Math.max(tap[0],tap[1],tap[2],tap[3])*.0022*(1-la);
 reach('L',tL,L.pole,hqL);reach('R',tR,Rr.pole,null);
 const open=Math.max(ff,A.wave<2.9?1:0);L.f.forEach((f,i)=>f.forEach((q,j)=>{turn(q.n,q.ax,i<4?-(tap[i]*[.26,.10,.06][j])+open*[.2,.32,.24][j]:0);}));
 // hello sign: index and middle up and apart, ring and pinky tucked, thumb out
 if(jy){const G=GEST;L.f.forEach((f,i)=>f.forEach((q,j)=>{if(i===2||i===3)turn(q.n,q.ax,jy*G.c*[1.1,1.5,1.1][j]);if(i===4)turn(q.n,q.ax,jy*G.t*[1,.6,.4][j]);if(i<2)turn(q.n,q.ax,jy*G.st[j]);}));turn(L.f[0][0].n,Y,jy*G.s);turn(L.f[1][0].n,Y,jy*G.m);turn(L.f[4][0].n,Y,jy*G.ts);turn(L.f[3][0].n,Y,-jy*G.s*.5);}
 A.click=Math.max(0,A.click-dt);if(!calm&&Math.random()<dt*.35)A.click=Math.max(A.click,.14);const ck=A.click>0?Math.abs(Math.sin(A.click*22)):0;turn('f11R',Rr.f[0][1].ax,-ck*.09);if(la<.5)Rr.f.forEach((f,i)=>i<4&&f.forEach((q,j)=>turn(q.n,q.ax,(1-la)*[.10,.26,.20][j])));if(ff)Rr.f.forEach((f,i)=>i<4&&f.forEach((q,j)=>turn(q.n,q.ax,ff*[.15,.25,.2][j])));
 if(ff)for(const s of ['L','R']){turn('thigh'+s,X,ff*-.35);turn('shin'+s,X,ff*.5+Math.sin(time*7+(s==='L'?0:2))*.12*ff);}
 me.updateMatrixWorld(true);
 // hair lags behind the head and swings back
 if(k>.02||A.fall<4||A.spin<3.3){hp.set(0,.17,0).applyQuaternion(bones.head.getWorldQuaternion(hq0));hp.add(v1.setFromMatrixPosition(bones.head.matrixWorld));world.worldToLocal(hp);if(!hairOn){hl.copy(hp);hlv.set(0,0,0);hairOn=true;}
  for(let i=0,n=Math.max(1,Math.ceil(dt/.009)),q=dt/n;i<n;i++){v1.copy(hp).sub(hl).multiplyScalar(210).addScaledVector(hlv,-11);hlv.addScaledVector(v1,q);hl.addScaledVector(hlv,q);}
  v1.copy(hl).sub(hp);const m=v1.length();if(m>.034){v1.multiplyScalar(.034/m);hl.copy(hp).add(v1);hlv.multiplyScalar(.9);}
  v1.applyQuaternion(tmpQ.setFromAxisAngle(Y,-me.rotation.y));v1.applyQuaternion(mQuat(bones.head,QT()).multiply(tmpQ2.copy(rest.head.q).invert()).invert());hairV.value.copy(v1).multiplyScalar(calm?0:1.15);hairV.value.x+=calm?0:Math.sin(time*1.1)*.0016;}
 // machines
 const PA=PAL[A.hue],le2=1-Math.exp(-dt*5),pulse=1+(nod*beat)*.55;MATS.rgb.base.lerp(colA.set(PA[0]).multiplyScalar(2.1),le2);MATS.rgb2.base.lerp(colA.set(PA[1]).multiplyScalar(2.1),le2);MATS.ramrgb.base.copy(MATS.rgb.base);MATS.gpurgb.base.copy(MATS.rgb2.base);MATS.strip.base.copy(MATS.rgb.base).multiplyScalar(.8);for(const n of ['rgb','rgb2','ramrgb','gpurgb','strip'])MATS[n].color.copy(MATS[n].base).multiplyScalar(pulse);pcL.color.lerp(colA.set(PA[0]),le2);pcL.intensity=.5*pulse;
 if(!calm)spins.forEach((o,i)=>{o.quaternion.copy(o.q0).multiply(tmpQ.setFromAxisAngle(Y,time*(5+i%2*2)));});
 wk=clamp(wk+(A.fall>1.4?dt*1.2:0),0,1);MATS.screen.color.setScalar(sm(wk)*1.15);scrL.intensity=.85*sm(wk)*(1+.08*Math.sin(time*1.7));
 if(!calm){glint.tick(dt);nextMet-=dt;if(nextMet<0){nextMet=2.2+Math.random()*4;const m=mets.find(q=>q.u>=1);if(m){m.u=0;m.a=V((Math.random()-.3)*90,30+Math.random()*30,-110);m.d=V(-.8-Math.random()*.5,-.45-Math.random()*.3,0).normalize();m.l=9+Math.random()*12;m.s=.55+Math.random()*.5;}}
  for(const m of mets){if(m.u>=1){m.visible=false;continue;}m.u+=dt/m.s;m.visible=true;m.position.copy(m.a).addScaledVector(m.d,m.u*46);m.scale.setScalar(m.l*Math.sin(Math.min(1,m.u)*Math.PI));m.quaternion.setFromUnitVectors(X,m.d);m.material.opacity=Math.sin(Math.min(1,m.u)*Math.PI);}}
 puffs.tick(dt);
 // label under the pointer
 if(label){let id=null;if(cur.on&&!C.drag&&frame%3===0){id=pick();if(id!==label.id_){label.id_=id;if(id){label.innerHTML='<b></b><span></span>';label.children[0].textContent=near()?SPOTS[id].t:'Приблизиться';label.children[1].textContent=near()?(SPOTS[id].s||''):'';}label.classList.toggle('on',!!id);canvas.classList.toggle('hot',!!id);}}else if(!cur.on&&label.id_){label.id_=null;label.classList.remove('on');}
  if(label.id_)label.style.transform=`translate(${((cur.x+1)/2*W0+16).toFixed(0)}px,${((1-cur.y)/2*H0+16).toFixed(0)}px)`;}
 if(frame%(scale<.6?5:lite||scale<.8||C.idle>1?3:2)===0)gl.shadowMap.needsUpdate=GAL.k<.35;frame++;
 gl.render(scene,cam);
}
// ---------- run only when needed
let vis=true,raf=0,last=0,still=0;
let busy=false;      // a call from inside a frame must not start a second loop next to the first one
function wake(){still=0;if(!raf&&!busy&&vis&&!document.hidden&&ready){last=tick=performance.now();raf=requestAnimationFrame(loop);}}
let ready=false,tick=0,per=16.7,par=0;
// full refresh rate while something moves fast, an even half when it is calm; never an uneven skip
function loop(now){raf=0;const gap=now-tick;tick=now;if(gap>3&&gap<40)per+=(Math.min(per*1.6,gap)-per)*(gap<per?.25:.02);
 const fast=C.drag||C.fly||Math.abs(C.tz-C.z)>.004||Math.abs(C.ty-C.yaw)>.06||Math.abs(C.tp-C.pit)>.02||Math.abs(C.dt-C.dn)>.01||A.fall<2.6||A.spin<3.2||A.wave<2.9,n=Math.max(1,Math.floor(1000/per/(fast?105:75)+.12));
 if(++par<n){raf=requestAnimationFrame(loop);return;}par=0;const ms=now-last;last=now;busy=true;try{adapt(ms-(n-1)*per);step(Math.min(.05,ms/1000));}finally{busy=false;}if(!vis||document.hidden){vid.pause();return;}if(reduce.matches&&++still>90)return;raf=requestAnimationFrame(loop);}
const media=()=>{if(vis&&!document.hidden&&!reduce.matches)vid.play().catch(()=>{});else vid.pause();};
new IntersectionObserver(e=>{vis=e[0].isIntersecting;media();if(vis)wake();},{threshold:.02}).observe(hero);document.addEventListener('visibilitychange',()=>{media();wake();});reduce.addEventListener('change',()=>{media();wake();});
await Promise.all(texP);
mark('textures');size();ui();cam.updateMatrixWorld();
scene.traverse(o=>{const m=o.material;if(m)for(const k of ['map','normalMap'])if(m[k]&&m[k].image&&!m[k].isVideoTexture&&!m[k].isRenderTargetTexture)gl.initTexture(m[k]);});      // upload before the first frame: no hitch later
mark('upload');if(DBG)W.key=key;await gl.compileAsync(scene,cam);mark('compiled');step(.001);mark('first');{GAL.g.visible=true;const l=[];GAL.g.traverse(o=>{l.push([o,o.frustumCulled]);o.frustumCulled=false;});gl.render(scene,cam);l.forEach(([o,c])=>o.frustumCulled=c);GAL.g.visible=false;gl.render(scene,cam);}
{const c=gl.getContext(),px=new Uint8Array(4);let b=1e9;for(let i=0;i<3;i++){const t=performance.now();gl.render(scene,cam);c.readPixels(0,0,1,1,c.RGBA,c.UNSIGNED_BYTE,px);b=Math.min(b,performance.now()-t);}if(b>12&&!(DBG&&qs.has('noadapt'))){scale=clamp(Math.sqrt(11/b),.55,1);top=Math.min(1,scale*1.15);size();}mark('probe '+b.toFixed(1));}      // the galaxy is on the card before anyone asks for it
mark('galaxy');vid.src=BASE+'screen.mp4';media();
if(location.hash==='#programs'){C.z=C.tz=-1;A.fall=9;ui();}
{const q=human.concat(human.length?[]:[]);g.traverse(o=>{if(o.isMesh&&!q.includes(o))q.push(o);});const idle=window.requestIdleCallback||(f=>setTimeout(f,60)),nx=()=>{const o=q.shift();if(!o){const f=lodFar;lodFar=null;setLod(f);if(DBG)W.lods=lods;return;}if(o!==hairPre)shorten(o);idle(nx);};lodFar=C.tz<=0;hairPre.visible=!lodFar;MATS.hair.depthWrite=lodFar;setTimeout(()=>idle(nx),500);}
hero.classList.add('live');setTimeout(GAL.ready,900);hero.dispatchEvent(new Event('worldready'));ready=true;last=performance.now();wake();
mouse.children.forEach(o=>{if(/tyre/.test(o.name))o.position.y-=.0205;if(/black/.test(o.name)){o.position.y-=.0145;o.position.z+=.016;}});
if(DBG)Object.assign(window.W,{GAL,toGalaxy,zoom,MP,RL,C,A,step,SPOTS,goTo,rest,bones,info:gl.info,q:()=>({scale,dpr:gl.getPixelRatio(),w:gl.domElement.width,h:gl.domElement.height}),stop:()=>{vis=false;}});
}
