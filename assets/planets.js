// Projects as planets: each entry of window.PROJECTS becomes a slowly turning planet with its text beside it.
(function(){
'use strict';
const list=window.PROJECTS||[];
const host=document.querySelector('#system-list');
if(!host||!list.length)return;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');

// ---------- looks ----------
const LOOKS={
  jupiter:{kind:'gas',size:1,turb:.32,bands:9,pal:['#e7d8bd','#c09062','#efe4cf','#a9744c','#d8bc96','#8f5d3d','#e9dcc3','#b98a5f'],spot:'#c4673f',atm:'#f1d9b0',speed:.035},
  saturn:{kind:'gas',size:.95,turb:.1,bands:11,pal:['#ecdcb0','#d6bb84','#f2e6c4','#c9a56d','#e6d09e','#bf9b62'],ring:true,atm:'#f5e3b8',speed:.045},
  neptune:{kind:'gas',size:.62,turb:.18,bands:7,pal:['#3d6fd6','#2f58b8','#5a8cf0','#2a4ea4','#4a7be0'],spot:'#1d3a86',atm:'#8fb4ff',speed:.06},
  uranus:{kind:'gas',size:.6,turb:.05,bands:5,pal:['#a6e3ea','#93d4de','#b6ecf1','#8acbd6'],atm:'#c8f6ff',speed:.05,tilt:-1.2},
  venus:{kind:'gas',size:.55,turb:.45,bands:4,pal:['#f0d9a8','#e3c48a','#f7e7c2','#d9b577'],atm:'#ffe7b8',speed:.02},
  mars:{kind:'rock',size:.5,a:'#b5532f',b:'#7e3420',c:'#d8814f',atm:'#ffad86',speed:.05},
  mercury:{kind:'rock',size:.42,a:'#8f8b88',b:'#5f5b59',c:'#b3aeaa',atm:'#d6d1cc',speed:.04},
  earth:{kind:'earth',size:.55,atm:'#9cc8ff',speed:.05}
};

// ---------- noise that wraps around the planet, so the turn never shows a seam ----------
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function makeNoise(seed){
  const r=rng(seed),N=256,p=new Float32Array(N*N);for(let i=0;i<N*N;i++)p[i]=r();
  const at=(x,y,px)=>p[((y%N+N)%N)*N+((x%px+px)%px)%N];
  const sm=t=>t*t*(3-2*t);
  const n=(x,y,px)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=sm(x-xi),yf=sm(y-yi);
    const a=at(xi,yi,px),b=at(xi+1,yi,px),c=at(xi,yi+1,px),d=at(xi+1,yi+1,px);
    return a+(b-a)*xf+(c-a)*yf+(a-b-c+d)*xf*yf;};
  return(u,v,f,oct)=>{let s=0,w=.5,t=0;for(let o=0;o<oct;o++){const px=Math.round(f*(1<<o));s+=w*n(u*px,v*px,px);t+=w;w*=.5;}return s/t;};
}
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

function texture(look,seed){
  const W=512,H=256,tex=new Float32Array(W*H*3),fb=makeNoise(seed),fb2=makeNoise(seed+9);
  const pal=(look.pal||[]).map(hex);
  for(let y=0;y<H;y++){const v=y/H;
    for(let x=0;x<W;x++){const u=x/W;let c;
      if(look.kind==='gas'){
        const warp=(fb(u,v,4,4)-.5)*look.turb;
        let t=(v+warp*.35)*look.bands; t=((t%pal.length)+pal.length)%pal.length;
        const i=Math.floor(t),f=t-i,ff=f*f*(3-2*f);
        c=mix(pal[i],pal[(i+1)%pal.length],ff);
        const streak=(fb2(u,v*6,24,3)-.5)*.16; c=c.map(k=>k*(1+streak));
        if(look.spot){const du=Math.min(Math.abs(u-.3),1-Math.abs(u-.3))*2.2,dv=(v-.63)*6.5,d=du*du+dv*dv;
          if(d<1){const k=(1-d)**1.5;c=mix(c,hex(look.spot),k*.85);}}
      }else if(look.kind==='rock'){
        const n=fb(u,v,6,5),m=fb2(u,v,16,4);
        c=mix(hex(look.b),hex(look.a),Math.min(1,Math.max(0,(n-.3)*2.2)));
        c=mix(c,hex(look.c),Math.max(0,m-.6)*1.6);
        const cr=fb2(u+.37,v,40,2); if(cr>.72)c=c.map(k=>k*.78);
        if(v<.07||v>.93)c=mix(c,[236,228,220],look.a==='#b5532f'?.85:0);
      }else{
        const n=fb(u,v,5,6),cl=fb2(u,v,8,5);
        c=n>.54?mix([62,110,52],[150,128,84],Math.min(1,(n-.54)*5)):mix([12,40,98],[24,74,150],n*1.4);
        if(v<.08||v>.92)c=[236,240,246];
        c=mix(c,[245,247,250],Math.max(0,cl-.55)*2.2);
      }
      const o=(y*W+x)*3;tex[o]=c[0];tex[o+1]=c[1];tex[o+2]=c[2];
    }}
  return{tex,W,H};
}

// ---------- one planet ----------
function Planet(canvas,look,seed){
  const ring=!!look.ring,tilt=look.tilt!==undefined?look.tilt:(ring?-.32:-.12);
  const {tex,W,H}=texture(look,seed);
  const ctx=canvas.getContext('2d');
  const off=document.createElement('canvas'),octx=off.getContext('2d');
  let R=0,cx=0,cy=0,img=null,map=null,back=null,front=null,rot=Math.random()*W,boost=0,want=0;
  const L=(()=>{const v=[-.55,-.4,.73],l=Math.hypot(...v);return v.map(k=>k/l);})();
  const atm=hex(look.atm||'#ffffff');
  function layout(){
    const dpr=Math.min(devicePixelRatio||1,2),cw=canvas.clientWidth,ch=canvas.clientHeight;
    canvas.width=Math.round(cw*dpr);canvas.height=Math.round(ch*dpr);
    const diam=ring?Math.min(canvas.width/2.4,canvas.height*.92):Math.min(canvas.height,canvas.width)*.84;
    R=Math.max(8,Math.floor(Math.min(diam,560)/2));cx=canvas.width/2;cy=canvas.height/2;
    const D=R*2;off.width=off.height=D;img=octx.createImageData(D,D);
    const ct=Math.cos(tilt),st=Math.sin(tilt),m=[];
    for(let y=0;y<D;y++)for(let x=0;x<D;x++){
      const nx=(x+.5-R)/R,ny=(y+.5-R)/R,q=nx*nx+ny*ny;if(q>=1)continue;
      const nz=Math.sqrt(1-q),edge=Math.min(1,(1-Math.sqrt(q))*R*.9);
      const rx=nx*ct+ny*st,ry=-nx*st+ny*ct;
      const lat=Math.asin(Math.max(-1,Math.min(1,ry))),lon=Math.atan2(rx,nz);
      const d=nx*L[0]+ny*L[1]+nz*L[2];
      const lit=Math.max(0,Math.min(1,(d+.08)/.5))**1.15*(.55+.55*Math.max(0,d))+.025;
      const rim=Math.pow(1-nz,3)*Math.max(0,d+.25)*.9;
      const row=Math.min(H-1,Math.floor((lat/Math.PI+.5)*H));
      m.push(y*D+x,row*W,(lon/(2*Math.PI)+.5)*W,lit,rim,edge);
    }
    map=new Float32Array(m);
    if(ring)buildRing();
  }
  function buildRing(){
    const mk=()=>{const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;return c;};
    back=mk();front=mk();
    const fn=makeNoise(seed+3),ri=R*1.28,ro=R*(look.ringFaint?1.75:2.25),flat=.24,steps=Math.round((ro-ri)*1.2);
    for(const [c,isFront] of [[back,false],[front,true]]){
      const g=c.getContext('2d');g.save();g.translate(cx,cy);g.rotate(tilt);
      g.beginPath();if(isFront)g.rect(-ro-4,0,2*ro+8,ro+4);else g.rect(-ro-4,-ro-4,2*ro+8,ro+4);g.clip();
      g.scale(1,flat);
      for(let i=0;i<steps;i++){const t=i/steps,r=ri+(ro-ri)*t;
        let a=(fn(t,.5,48,3)-.35)*1.4;a*=Math.min(1,t*8)*Math.min(1,(1-t)*6);
        if(t>.62&&t<.67)a*=.08;                                  // the dark gap
        a=Math.max(0,Math.min(.85,a))*(look.ringFaint?.35:1);
        const k=.75+.35*fn(t,.2,16,2);
        g.strokeStyle=`rgba(${(214*k)|0},${(192*k)|0},${(150*k)|0},${a})`;g.lineWidth=(ro-ri)/steps*1.6;
        g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();}
      g.restore();
    }
  }
  function draw(){
    if(!map)return;
    const d=img.data,D=R*2,off_=rot%W;
    for(let i=0;i<map.length;i+=6){
      const p=map[i]*4,u=((map[i+2]+off_)|0)%W,o=(map[i+1]+u)*3,lit=map[i+3],rim=map[i+4],e=map[i+5];
      d[p]=tex[o]*lit+atm[0]*rim;d[p+1]=tex[o+1]*lit+atm[1]*rim;d[p+2]=tex[o+2]*lit+atm[2]*rim;d[p+3]=255*e;
    }
    octx.putImageData(img,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // soft glow of the lit edge
    const gl=ctx.createRadialGradient(cx,cy,R*.95,cx,cy,R*1.18);
    gl.addColorStop(0,`rgba(${atm[0]},${atm[1]},${atm[2]},.16)`);gl.addColorStop(1,`rgba(${atm[0]},${atm[1]},${atm[2]},0)`);
    ctx.fillStyle=gl;ctx.beginPath();ctx.arc(cx,cy,R*1.18,0,Math.PI*2);ctx.fill();
    if(back)ctx.drawImage(back,0,0);
    ctx.drawImage(off,cx-R,cy-R);
    if(front)ctx.drawImage(front,0,0);
  }
  function step(dt){boost+=(want-boost)*Math.min(1,dt*4);rot+=W*look.speed*(1+boost*3)*dt*.25;draw();}
  return{layout,draw,step,hover(v){want=v?1:0;}};
}

window.PLANETS={LOOKS,start};
let started=false;
function start(){if(started)return;started=true;
// ---------- the system: every planet flies around one orbit, the far side smaller and darker ----------
const DECOR=['mars','neptune','venus','uranus','mercury','earth'];
const SIZE={jupiter:.17,saturn:.12,neptune:.075,uranus:.07,venus:.065,mars:.06,mercury:.05,earth:.065};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const used=new Set(list.map(p=>p.planet));
const items=list.map(p=>({p,kind:p.planet}));
DECOR.filter(k=>!used.has(k)).forEach(k=>items.push({kind:k}));
const total=Math.max(7,items.length);
// spread the projects apart on the orbit, decor planets fill the gaps
const order=new Array(total).fill(null);
const step_=Math.floor(total/Math.max(1,list.length));
items.filter(x=>x.p).forEach((x,i)=>{order[(i*step_+ (i?1:0))%total]=x;});
let k_=0;for(let i=0;i<total;i++)if(!order[i]){while(k_<items.length&&(items[k_].p||items[k_].placed))k_++;if(k_<items.length){order[i]=items[k_];items[k_].placed=true;}}

host.innerHTML='<canvas class="sky" aria-hidden="true"></canvas><div class="orbit-line" aria-hidden="true"></div><div class="sun" aria-hidden="true"></div>';
const planets=[];
order.forEach((it,i)=>{
  if(!it)return;
  const look=LOOKS[it.kind]||LOOKS.mars,p=it.p;
  const el=document.createElement(p?'a':'div');
  el.className='world'+(p?' project':' decor')+(look.ring?' ringed':'');
  el.style.setProperty('--d',SIZE[it.kind]||.06);
  if(p){
    el.href=p.href||'#';if(/^https?:/.test(p.href||''))el.rel='noopener';
    el.setAttribute('aria-label',`${p.name}: ${p.text||''}`);
    el.innerHTML=`<span class="body"><canvas aria-hidden="true"></canvas></span><span class="label"><b>${esc(p.name)}</b><small>${esc(p.tag||'')}</small></span>`;
  }else{el.setAttribute('aria-hidden','true');el.innerHTML='<span class="body"><canvas></canvas></span>';}
  host.appendChild(el);
  const pl=Planet(el.querySelector('canvas'),look,i*101+7);
  const rec={el,pl,a0:i/total*Math.PI*2+.35,on:true,project:!!p};
  if(p){
    const on=()=>{pl.hover(true);hold++;},off=()=>{pl.hover(false);hold=Math.max(0,hold-1);};
    el.addEventListener('pointerenter',on);el.addEventListener('pointerleave',off);
    el.addEventListener('focus',on);el.addEventListener('blur',off);
  }
  planets.push(rec);
});

let hold=0,spin=0,orbit=0,visible=true;
const phone=matchMedia('(max-width:700px)');
function place(){
  const rx=phone.matches?30:39,ry=phone.matches?31:31;
  for(const r of planets){
    const a=r.a0+orbit,depth=(Math.sin(a)+1)/2;            // 0 far (top), 1 near (bottom)
    const s=.62+.5*depth;
    r.el.style.left=(50+rx*Math.cos(a))+'%';r.el.style.top=(50+ry*Math.sin(a))+'%';
    r.el.style.setProperty('--s',s.toFixed(3));r.el.style.setProperty('--dim',(.55+.45*depth).toFixed(3));
    r.el.style.zIndex=10+Math.round(depth*100);
  }
}

// ---------- sky: twinkling stars and the odd falling star ----------
const sky=host.querySelector('.sky'),sx=sky.getContext('2d');
let stars=[],meteors=[],nextMeteor=1.5;
function skyLayout(){
  const dpr=Math.min(devicePixelRatio||1,2);sky.width=sky.clientWidth*dpr;sky.height=sky.clientHeight*dpr;
  const r=rng(42);stars=[];const n=Math.round(sky.width*sky.height/5000);
  for(let i=0;i<n;i++)stars.push({x:r()*sky.width,y:r()*sky.height,z:r()**3*1.6*dpr+.4*dpr,ph:r()*6.28,sp:.4+r()*1.4,c:r()<.15?[255,214,170]:r()<.3?[180,200,255]:[255,255,255]});
}
function drawSky(dt,t){
  sx.clearRect(0,0,sky.width,sky.height);
  for(const s of stars){const tw=.55+.45*Math.sin(t*s.sp+s.ph);sx.fillStyle=`rgba(${s.c[0]},${s.c[1]},${s.c[2]},${(.25+.6*tw)*Math.min(1,s.z)})`;sx.beginPath();sx.arc(s.x,s.y,s.z*.6,0,6.283);sx.fill();}
  nextMeteor-=dt;
  if(nextMeteor<=0&&!reduce.matches){nextMeteor=1.8+Math.random()*3.5;
    const W=sky.width,H=sky.height,ang=Math.PI*(.15+Math.random()*.12)*(Math.random()<.5?1:-1)+(Math.random()<.5?0:0);
    const dir=Math.random()<.5?1:-1;
    meteors.push({x:dir>0?Math.random()*W*.6:W*.4+Math.random()*W*.6,y:Math.random()*H*.45,vx:Math.cos(Math.abs(ang))*dir,vy:Math.sin(Math.abs(ang)),sp:W*(.55+Math.random()*.4),life:0,max:.9+Math.random()*.6,len:W*(.08+Math.random()*.08)});}
  for(const m of meteors){m.life+=dt;m.x+=m.vx*m.sp*dt;m.y+=m.vy*m.sp*dt;
    const f=Math.sin(Math.min(1,m.life/m.max)*Math.PI);
    const g=sx.createLinearGradient(m.x,m.y,m.x-m.vx*m.len,m.y-m.vy*m.len);
    g.addColorStop(0,`rgba(255,255,255,${.9*f})`);g.addColorStop(.3,`rgba(190,210,255,${.35*f})`);g.addColorStop(1,'rgba(150,170,255,0)');
    sx.strokeStyle=g;sx.lineWidth=1.6*(devicePixelRatio>1?2:1);sx.lineCap='round';sx.beginPath();sx.moveTo(m.x,m.y);sx.lineTo(m.x-m.vx*m.len,m.y-m.vy*m.len);sx.stroke();}
  meteors=meteors.filter(m=>m.life<m.max);
}

// ---------- run: only while on screen; reduced motion keeps everything still ----------
const relayout=()=>{skyLayout();planets.forEach(x=>{x.pl.layout();x.pl.draw();});place();drawSky(0,0);};
relayout();
let rt=0;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(relayout,150);});
new IntersectionObserver(es=>{visible=es[0].isIntersecting;},{rootMargin:'100px'}).observe(host);
let last=0;
function frame(t){
  const dt=Math.min(.1,(t-last)/1000||0);last=t;
  if(visible&&!reduce.matches&&!document.hidden){
    spin+=((hold?0:1)-spin)*Math.min(1,dt*3);
    orbit+=dt*.085*spin;place();
    planets.forEach(x=>x.pl.step(dt));
    drawSky(dt,t/1000);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}
})();
