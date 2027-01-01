// BAR READ-OUT: every coloured bar says in words what a piece of it is, on tap, hold or hover.
// A bar carries `data-bar` and its pieces `data-t` (what), `data-v` (how much) and `data-n` (of what).
const barPart=(t,v,n)=>` data-t="${esc(t)}" data-v="${esc(v)}"${n?` data-n="${esc(n)}"`:''}`;
const sharePct=(v,all)=>{const p=all>0?v/all*100:0;return (p>0&&p<1?'under 1':Math.round(p))+'%';};
(()=>{
  const SLOP=14;   // the bars are thin, so a near miss counts
  let box=null,bar=null,part=null,timer=0,eat=false,touching=false;
  function find(e,slop){
    const host=e.target.closest&&e.target.closest('[data-bars]');if(!host)return null;
    for(const b of host.querySelectorAll('[data-bar]')){
      const r=b.getBoundingClientRect();
      if(e.clientY<r.top-slop||e.clientY>r.bottom+slop||e.clientX<r.left-slop||e.clientX>r.right+slop)continue;
      // The last piece drawn is on top. Between two pieces the nearest one counts.
      let best=null,far=1e9;
      [...b.querySelectorAll('[data-t]')].reverse().forEach(n=>{const q=n.getBoundingClientRect(),d=Math.max(q.left-e.clientX,e.clientX-q.right,0);if(d<far){far=d;best=n;}});
      return best&&{bar:b,part:best,rect:r};
    }
    return null;
  }
  function hide(){
    clearTimeout(timer);if(!bar)return;
    bar.classList.remove('reading');part.classList.remove('on');box.classList.remove('show');bar=part=null;
  }
  function show(hit){
    clearTimeout(timer);if(hit.part===part)return;
    if(bar){bar.classList.remove('reading');part.classList.remove('on');}
    bar=hit.bar;part=hit.part;bar.classList.add('reading');part.classList.add('on');
    if(!box){box=document.createElement('div');box.className='chart-tooltip bar-tip';box.setAttribute('role','status');document.body.append(box);}
    const d=part.dataset,c=getComputedStyle(part).backgroundColor;
    box.innerHTML=`<div class="tip-date">${/, 0\)$/.test(c)?'':`<i style="background:${c}"></i>`}${esc(d.t)}</div><div class="tip-val">${esc(d.v)}</div>${d.n?`<div class="tip-date">${esc(d.n)}</div>`:''}`;
    const p=part.getBoundingClientRect(),w=box.offsetWidth,h=box.offsetHeight,x=(Math.max(p.left,hit.rect.left)+Math.min(p.right,hit.rect.right))/2;
    box.style.left=Math.max(8,Math.min(innerWidth-w-8,x-w/2))+'px';
    box.style.top=(hit.rect.top-h-10<el('hdr').offsetHeight?hit.rect.bottom+10:hit.rect.top-h-10)+'px';
    box.classList.add('show');
    try{localStorage.setItem('paisafolio_bar_tapped','1');}catch(e){}
  }
  document.addEventListener('pointerdown',e=>{
    eat=false;if(e.pointerType==='mouse')return;
    const hit=find(e,SLOP);if(!hit){hide();return;}
    touching=eat=true;if(hit.part!==part)haptic('tap');show(hit);
  },true);
  document.addEventListener('pointermove',e=>{
    if(e.pointerType==='mouse'){const hit=find(e,4);hit?show(hit):hide();return;}
    if(touching){const hit=find(e,40);if(hit)show(hit);}
  },{passive:true});
  const lift=()=>{if(!touching)return;touching=false;clearTimeout(timer);timer=setTimeout(hide,3200);};
  document.addEventListener('pointerup',lift);
  // The page scrolls instead: the finger was not reading the bar.
  document.addEventListener('pointercancel',()=>{if(touching){touching=eat=false;hide();}});
  addEventListener('scroll',()=>{if(!touching)hide();},{passive:true,capture:true});
  // A tap on the bar reads it and does not also press the row it is in.
  document.addEventListener('click',e=>{if(eat){eat=false;e.preventDefault();e.stopPropagation();}},true);
})();
