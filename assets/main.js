(function(){
'use strict';
const reduce=matchMedia('(prefers-reduced-motion: reduce)');

// Card previews play muted only while on screen, never under reduced motion.
const io=new IntersectionObserver(es=>es.forEach(e=>{
  const v=e.target;
  if(e.isIntersecting&&!reduce.matches)v.play().catch(()=>{});else v.pause();
}),{threshold:.3});
document.querySelectorAll('video[data-auto]').forEach(v=>io.observe(v));

// Films open in a player with sound.
const dlg=document.querySelector('.player');
if(dlg){
  const pv=dlg.querySelector('video');
  let opener=null;
  const close=()=>{
    if(!dlg.open)return;
    pv.pause();
    dlg.classList.add('closing');
    setTimeout(()=>{dlg.classList.remove('closing');dlg.close();pv.removeAttribute('src');pv.load();if(opener)opener.focus();},reduce.matches?0:200);
  };
  document.querySelectorAll('.film').forEach(b=>b.addEventListener('click',()=>{
    opener=b;
    pv.poster=b.dataset.poster;pv.src=b.dataset.src;
    dlg.setAttribute('aria-label',b.dataset.title||'Ролик');
    dlg.showModal();
    pv.play().catch(()=>{});
  }));
  dlg.querySelector('.player-x').addEventListener('click',close);
  dlg.addEventListener('cancel',e=>{e.preventDefault();close();});
  dlg.addEventListener('click',e=>{if(e.target===dlg)close();});
}
// Music: a random track plays quietly in the background (a new one each visit and after each track).
// It tries to start at once; where the browser refuses sound before the first click, tap or key, it starts exactly then.
// Every track is levelled to the same quiet loudness (lufs in tracks.js). The small button mutes it.
// window.SH tells the 3D scene where the beat is, so my head nods with it.
const TR=window.TRACKS||[];
const au=document.querySelector('.bg-audio'),snd=document.querySelector('.snd');
if(au&&snd&&TR.length){
  let i=-1,muted=localStorage.getItem('shurupov-muted')==='1';
  const LOUD=-32;let ramp=0;      // quiet background
  au.volume=0;au.preload='auto';
  const fade=()=>{clearInterval(ramp);const v=Math.min(.05,Math.pow(10,(LOUD-(TR[i].lufs??-9))/20));ramp=setInterval(()=>{au.volume=Math.min(v,au.volume+v/24);if(au.volume>=v)clearInterval(ramp);},50);};
  const pick=()=>{
    const last=+(localStorage.getItem('shurupov-last')??-1);
    let k;do{k=Math.floor(Math.random()*TR.length);}while(TR.length>1&&(k===last||k===i));
    au.volume=0;i=k;localStorage.setItem('shurupov-last',k);au.src=TR[k].src;
  };
  const play=()=>{if(muted||document.hidden)return Promise.resolve(false);return au.play().then(()=>{fade();return true;},()=>false);};
  const show=()=>{const off=muted||au.paused;snd.classList.toggle('off',off);snd.setAttribute('aria-pressed',String(off));snd.setAttribute('aria-label',off?'Включить музыку':'Выключить музыку');};
  pick();show();
  for(const t of ['play','pause'])au.addEventListener(t,show);
  const EV=['pointerdown','pointerup','mousedown','touchend','keydown','click'],stop=()=>EV.forEach(t=>removeEventListener(t,first,true));
  const first=e=>{if(!au.paused||muted){stop();return;}if(e.target.closest&&e.target.closest('.snd,.film'))return;play().then(ok=>{if(ok)stop();});};
  play().then(ok=>{if(!ok)EV.forEach(t=>addEventListener(t,first,true));});
  snd.addEventListener('click',()=>{muted=!au.paused;localStorage.setItem('shurupov-muted',muted?'1':'0');show();if(muted)au.pause();else play();});
  au.addEventListener('ended',()=>{pick();play();});
  let bad=0;au.addEventListener('error',()=>{if(++bad<TR.length){pick();play();}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)au.pause();else if(!(dlg&&dlg.open))play();});
  if(dlg){let was=false;new MutationObserver(()=>{if(dlg.open){was=!au.paused;au.pause();}else if(was)play();}).observe(dlg,{attributes:true,attributeFilter:['open']});}      // films have their own sound
  window.SH={on:()=>!au.paused,phase:()=>{const t=TR[i];const p=(au.currentTime-t.beat)*t.nod/60;return p-Math.floor(p);},next:()=>{pick();if(!muted)play();}};
}
})();
