// LOOK STUDIO (admins)
// A panel beside the real app: every change shows on the page at once, on this device only,
// until Publish. The published look is `was`; the one being made is `now`.
const LOOKS=[
  ['Ridge','Navy night, amber',{}],
  ['Mint','Ink and mint',{accent:'#2fd6a0',dark:{bg:'#0a100f',card:'#121a18',text:'#ecf3f0'},light:{bg:'#f2f7f5',card:'#ffffff',text:'#0f1a17'}}],
  ['Lagoon','Deep blue, sky',{accent:'#4aa8ff',dark:{bg:'#07101c',card:'#0f1b2b',text:'#eaf1fa'},light:{bg:'#f1f6fc',card:'#ffffff',text:'#0e1a29'}}],
  ['Rose','Plum and rose',{accent:'#ff6f91',dark:{bg:'#120c12',card:'#1c141c',text:'#f5edf2'},light:{bg:'#fbf4f6',card:'#ffffff',text:'#201319'}}],
  ['Violet','Dusk violet',{accent:'#9d8cff',dark:{bg:'#0d0c16',card:'#161523',text:'#efeef8'},light:{bg:'#f5f4fb',card:'#ffffff',text:'#171528'}}],
  ['Forest','Pine and lime',{accent:'#a6d94a',dark:{bg:'#0c100b',card:'#151b13',text:'#eff3ea'},light:{bg:'#f4f7ef',card:'#ffffff',text:'#161c11'}}],
  ['Black','True black, saves battery',{dark:{bg:'#000000',card:'#0e0f11',text:'#f2f2f3'},light:{bg:'#ffffff',card:'#ffffff',text:'#000000'}}],
  ['Paper','Grey, one red mark',{accent:'#e5533d',dark:{bg:'#101112',card:'#191a1c',text:'#efefee'},light:{bg:'#ededec',card:'#fafafa',text:'#161616'},r:.4}]];
const ST_TABS=[['looks','Looks'],['colour','Colour'],['size','Size'],['motion','Motion'],['pages','Pages'],['words','Words'],['more','More']];
const ST_NAMES={dash:'Home',assets:'Assets',spend:'Spending',debts:'Debts',plan:'Plan',analytics:'Reports',settings:'Settings'};
const ST_HOME={needs:'Needs you',alloc:'Where it sits',facts:'At a glance',pnl:'Daily profit and loss',movers:'Biggest movers',recent:'Recent activity'};
const ST_PARTS=[['Top bar',[['folio','Ask Folio'],['search','Search'],['eye','Hide balances'],['theme','Dark and light switch'],['live','Live price dot']]],
  ['Home',[['ranges','Time range buttons'],['sum','Assets, owed and owe line']]],
  ['Spending',[['flow','Money in and out'],['past','Month by month'],['bills','Upcoming bills']]],['Plan',[['habits','Habits'],['recur','Recurring']]],
  ['Reports',[['perf','Performance'],['hindsight','Selling, in hindsight'],['own','What you own'],['target','Targets'],['lent','Money lent'],['ahead','Looking ahead']]],
  ['Settings and account',[['circle','Friends'],['tour','App tour'],['install','Install the app']]]];
const ST_TYPES={liquidity:'Bank and cash',crypto:'Crypto',stock:'Stocks',commodity:'Gold and metals',property:'Property',other:'Other'};
const ST_HOME_ORDER=['needs','alloc','facts','pnl','movers','recent'];
let stu={was:{},now:{},tab:'looks',past:[],key:'',looks:null,pick:false,word:null};
const lookCopy=l=>JSON.parse(JSON.stringify(l||{}));
const stuSame=()=>JSON.stringify(stu.now)===JSON.stringify(stu.was);

function drawStudio(){
  if(el('studio'))return;
  while(modalStack.length)closeModal(modalStack[modalStack.length-1],true);
  let draft=null;try{draft=JSON.parse(localStorage.getItem('paisafolio_look_draft')||'null');}catch(e){}
  stu={was:lookCopy(siteLook),now:lookCopy(draft||siteLook),tab:'looks',past:[],key:'',looks:null,pick:false,word:null};
  window.studioOpen=true;document.documentElement.classList.add('studio');
  const n=document.createElement('aside');n.id='studio';n.setAttribute('aria-label','Look studio');
  n.innerHTML=`<header><div><h2>Look studio</h2><p id="stuState" role="status"></p></div>
      <button type="button" class="icon-btn" id="stuUndo" onclick="stuUndo()" aria-label="Undo">${stuIco('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3')}</button>
      <button type="button" class="icon-btn" id="stuPeek" aria-label="Hold to see the published look">${stuIco('M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z')}</button>
      <button type="button" class="icon-btn" onclick="stuTheme()" aria-label="See dark or light">${stuIco('M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18')}</button>
      <button type="button" class="icon-btn" onclick="closeStudio()" aria-label="Close the studio">${stuIco('M18 6 6 18M6 6l12 12')}</button></header>
    <nav class="stu-tabs" role="tablist">${ST_TABS.map(([k,l])=>`<button type="button" role="tab" data-t="${k}" onclick="stuTab('${k}')">${l}</button>`).join('')}</nav>
    <div class="stu-body" id="stuBody"></div>
    <footer><button type="button" class="ghost-btn" id="stuDrop" onclick="stuDrop()">Discard</button><button type="button" class="submit-btn" id="stuSave" onclick="stuPublish()">Publish to everyone</button></footer>`;
  document.body.append(n);
  const peek=el('stuPeek'),hold=on=>e=>{e.preventDefault();applyLook(on?stu.was:stu.now);n.classList.toggle('peek',on);};
  peek.addEventListener('pointerdown',hold(true));['pointerup','pointercancel','pointerleave'].forEach(t=>peek.addEventListener(t,e=>{if(n.classList.contains('peek'))hold(false)(e);}));
  n.addEventListener('input',stuInput);n.addEventListener('change',stuInput);
  document.addEventListener('click',stuPickClick,true);
  stuShow();stuTab('looks');haptic('tap');
}
const stuIco=d=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
async function closeStudio(){
  if(!stuSame()){try{localStorage.setItem('paisafolio_look_draft',JSON.stringify(stu.now));}catch(e){}toast('Your changes are kept as a draft. Only you can see it, in the studio.');}
  window.studioOpen=false;document.removeEventListener('click',stuPickClick,true);
  document.documentElement.classList.remove('studio','stu-pick');el('studio').remove();
  applyLook(stu.was);applyTheme(state.settings.theme||'dark');stuRedraw();haptic('tap');
}
// Changes. Dragging one slider is one step back, not fifty.
function stuSet(key,fn){
  if(key!==stu.key){stu.past.push(lookCopy(stu.now));if(stu.past.length>60)stu.past.shift();}
  stu.key=key;fn(stu.now);
  for(const k in stu.now){const v=stu.now[k];if(v==null||v===''||(typeof v==='object'&&!Object.keys(v).length))delete stu.now[k];}
  stuShow();
}
let _stuRaf=0,_stuDraw=0;
function stuShow(){
  if(!_stuRaf)_stuRaf=requestAnimationFrame(()=>{_stuRaf=0;applyLook(stu.now);});
  clearTimeout(_stuDraw);_stuDraw=setTimeout(stuRedraw,220);
  if(!el('stuState'))return;
  const same=stuSame();
  el('stuState').textContent=same?'This is the live look':'Not published yet';
  el('stuUndo').disabled=!stu.past.length;el('stuSave').disabled=el('stuDrop').disabled=same;
}
// Charts keep their colours on a canvas, so they are drawn again.
function stuRedraw(){_stateRev++;invalidateCharts();renderAllNow();}
function stuUndo(){if(!stu.past.length)return;stu.now=stu.past.pop();stu.key='';haptic('tap');stuShow();stuDraw();}
async function stuDrop(){
  if(!await askConfirm({title:'Discard your changes?',message:'The app goes back to the published look.',confirmText:'Discard'}))return;
  stuSet('drop',()=>{stu.now=lookCopy(stu.was);});try{localStorage.removeItem('paisafolio_look_draft');}catch(e){}stuDraw();
}
function stuTheme(){applyTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');stuRedraw();stuDraw();haptic('tap');}
async function stuPublish(){
  const b=el('stuSave');
  if(!await askConfirm({title:'Publish this look?',message:'Everyone who uses Paisafolio gets it within a minute. You can go back to an earlier look at any time.',confirmText:'Publish',danger:false}))return;
  b.disabled=true;b.textContent='Publishing';
  try{
    const r=await adminApi('saveLook',{look:stu.now});
    stu.was=lookCopy(r.look);stu.now=lookCopy(r.look);stu.past=[];stu.key='';stu.looks=null;_lookId=r.id;keepLook(r.id,r.look);
    localStorage.removeItem('paisafolio_look_draft');haptic('success');toast('Published','success');stuDraw();
  }catch(e){toast(e.message||'Could not publish. Try again.','error');haptic('error');}
  b.textContent='Publish to everyone';stuShow();
}

// THE TABS
function stuTab(t){stu.tab=t;stuStopPick();document.querySelectorAll('.stu-tabs button').forEach(b=>{const on=b.dataset.t===t;b.setAttribute('aria-selected',on);if(on)b.scrollIntoView({block:'nearest',inline:'center'});});stuDraw();el('stuBody').scrollTop=0;}
function stuDraw(){const b=el('stuBody');if(b)b.innerHTML=ST_DRAW[stu.tab]();}
const stuHead=(t,s)=>`<h3>${t}</h3>${s?`<p class="stu-note">${s}</p>`:''}`;
const stuRange=(k,l,lo,hi,step,say)=>{const v=stu.now[k]||1;return `<label class="stu-range"><span>${l}</span><output id="o-${k}">${say(v)}</output><input type="range" min="${lo}" max="${hi}" step="${step}" value="${v}" data-num="${k}"/></label>`;};
const stuPct=v=>Math.round(v*100)+'%';
const stuPicks=(k,opts,cur)=>`<div class="stu-picks" role="group">${opts.map(([v,l])=>`<button type="button" aria-pressed="${(cur||'')===v}" onclick="stuWord('${k}','${v}')">${l}</button>`).join('')}</div>`;
const stuColour=(path,l,v,own)=>`<label class="stu-colour"><input type="color" value="${v}" data-col="${path}"/><span>${l}</span><code>${v}</code>${own?`<button type="button" class="link-btn" onclick="event.preventDefault();stuUncolour('${path}')">Reset</button>`:''}</label>`;
const stuSwitch=(on,l,fn)=>`<button type="button" class="stu-switch" role="switch" aria-checked="${on}" onclick="${fn}"><span>${l}</span><i class="stu-tg${on?' on':''}"><i></i></i></button>`;
const ST_DRAW={
  looks(){
    const mode=document.documentElement.dataset.theme,sig=l=>JSON.stringify([l.accent,l.dark,l.light]),cur=sig(stu.now);
    return stuHead('Start from a look','Sizes, pages and words stay as you set them.')+`<div class="stu-looks">${LOOKS.map(([n,s,l],i)=>{const p={...LOOK_BASE[mode],...l[mode]};
      return `<button type="button" aria-pressed="${sig(l)===cur}" onclick="stuLook(${i})"><span class="stu-mini" style="background:${p.bg};color:${p.text}"><b style="background:${l.accent||'#f6a421'}"></b><i style="background:${p.card}"></i><i style="background:${p.card}"></i></span><strong>${n}</strong><small>${s}</small></button>`;}).join('')}</div>`
      +stuHead('New visitors start in')+stuPicks('theme',[['','Dark'],['light','Light'],['auto','Same as their phone']],stu.now.theme==='dark'?'':stu.now.theme);
  },
  colour(){
    const m=document.documentElement.dataset.theme,p={...LOOK_BASE[m],...stu.now[m]},own=stu.now[m]||{},css=getComputedStyle(document.documentElement),v=n=>css.getPropertyValue(n).trim();
    const low=contrastOf(p.text,p.card)<7;
    return stuHead('Accent','Buttons, links and the net worth line. Text on it is made readable by itself.')+stuColour('accent','Accent',stu.now.accent||'#f6a421',stu.now.accent)
      +stuHead(m==='dark'?'Dark mode':'Light mode','The half circle at the top shows the other mode.')
      +stuColour(m+'.bg','Page',p.bg,own.bg)+stuColour(m+'.card','Cards',p.card,own.card)+stuColour(m+'.text','Text',p.text,own.text)
      +(low?'<p class="stu-warn">Text is hard to read on these cards. Move the two further apart.</p>':'')
      +stuHead('Gain and loss')+stuColour('up','Gain',stu.now.up||v('--green'),stu.now.up)+stuColour('down','Loss',stu.now.down||v('--red'),stu.now.down)
      +stuHead('Kinds of asset')+Object.entries(ST_TYPES).map(([k,l])=>stuColour('types.'+k,l,(stu.now.types||{})[k]||v('--c-'+k),(stu.now.types||{})[k])).join('');
  },
  size(){
    const f=FONT_CHOICES.map(x=>[x.id==='anek'?'':x.id,x.label]);
    return stuHead('Spacing')+`<div class="stu-picks" role="group">${[[.85,'Tight'],[1,'Compact'],[1.18,'Roomy'],[1.35,'Large']].map(([v,l])=>`<button type="button" aria-pressed="${(stu.now.d||1)===v}" onclick="stuNum('d',${v})">${l}</button>`).join('')}</div>`
      +stuRange('d','Space between things',.8,1.5,.01,stuPct)+stuHead('Text')+stuRange('ts','All text',.85,1.35,.01,stuPct)+stuRange('num','Big figures',.7,1.3,.01,stuPct)
      +stuHead('Corners')+stuRange('r','Roundness',0,2,.05,stuPct)
      +stuHead('Typeface','Anyone who chose their own in Settings keeps it.')+stuPicks('font',f,stu.now.font)+stuHead('Typeface for figures')+stuPicks('numFont',[['','Same as text'],...f.filter(x=>x[0])],stu.now.numFont);
  },
  motion(){
    const off=stu.now.motion==='off';
    return stuHead('Movement')+stuPicks('motion',[['','On'],['off','Off']],stu.now.motion)+(off?'':stuRange('mo','Length of movements',.4,2,.05,v=>v===1?'Normal':v<1?'Quicker, '+stuPct(v):'Slower, '+stuPct(v)))
      +(off?'':'<button type="button" class="ghost-btn" onclick="stuTry()">Play them</button>')
      +stuHead('Sky on Home','It follows the time of day unless you choose one.')+stuPicks('sky',[['','Time of day'],['dawn','Dawn'],['day','Day'],['dusk','Dusk'],['night','Night'],['none','No scene']],stu.now.sky);
  },
  pages(){
    const order=stu.now.order||PAGES_ALL,off=stu.now.off||[],home=stu.now.home||ST_HOME_ORDER,hide=stu.now.hide||[];
    const row=(k,l,i,n,list,on,lock)=>`<li><span class="stu-move"><button type="button" onclick="stuMove('${list}',${i},-1)" ${i?'':'disabled'} aria-label="Move ${l} up">${stuIco('m6 15 6-6 6 6')}</button><button type="button" onclick="stuMove('${list}',${i},1)" ${i<n-1?'':'disabled'} aria-label="Move ${l} down">${stuIco('m6 9 6 6 6-6')}</button></span>`
      +(lock?`<span class="stu-fixed">${l}<small>Always shown</small></span>`:stuSwitch(on,l,`stuShowPart('${list}','${k}')`))+'</li>';
    return stuHead('Pages in the menu','The order here is the order of the tabs.')+`<ol class="stu-list">${order.map((p,i)=>row(p,stuPageName(p),i,order.length,'order',!off.includes(p),p==='dash'||p==='settings')).join('')}</ol>`
      +stuHead('Tab names on phones')+stuPicks('nav',[['','Icon and name'],['icons','Icon only']],stu.now.nav)
      +stuHead('Sections on Home')+`<ol class="stu-list">${home.map((s,i)=>row(s,ST_HOME[s],i,home.length,'home',!hide.includes(s))).join('')}</ol>`
      +ST_PARTS.map(([h,l])=>stuHead(h)+`<div class="stu-list">${l.map(([k,n])=>stuSwitch(!hide.includes(k),n,`stuShowPart('home','${k}')`)).join('')}</div>`).join('');
  },
  words(){
    const w=Object.entries(stu.now.words||{});
    return stuHead('Change any words','Tap the button, then tap words anywhere in the app. Money and names people typed stay theirs, so change labels, titles and buttons.')
      +`<button type="button" class="${stu.pick?'submit-btn':'ghost-btn'}" aria-pressed="${stu.pick}" onclick="stuPick()">${stu.pick?'Tap some words in the app':'Pick words in the app'}</button>`
      +(stu.word?`<form class="stu-word" novalidate onsubmit="stuSaveWord();return false"><label class="form-lbl" for="stuWordIn">Instead of “${esc(stu.word)}”</label><input class="form-input" id="stuWordIn" maxlength="200" value="${esc((stu.now.words||{})[stu.word]||stu.word)}"/><button type="submit" class="submit-btn">Use these words</button></form>`:'')
      +(w.length?stuHead(plural(w.length,'change'))+`<div class="stu-list">${w.map(([a,b])=>`<div class="stu-pair"><button type="button" onclick="stuEditWord('${jsAttr(a)}')"><small>${esc(a)}</small><span>${esc(b)}</span></button><button type="button" class="link-btn" onclick="stuDropWord('${jsAttr(a)}')" aria-label="Put back ${esc(a)}">Put back</button></div>`).join('')}</div>`:'');
  },
  more(){
    if(!stu.looks)stuLoad();
    return stuHead('Earlier looks','Each one you published. Bring one back, then publish it.')
      +`<div class="stu-list">${!stu.looks?'<p class="stu-note">Loading</p>':stu.looks.length?stu.looks.map((l,i)=>`<div class="stu-pair"><span><span>${i?'':'Live: '}${esc(formatDate(l.created_at))}, ${esc(new Date(l.created_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}</span><small>${esc(stuSays(l.look))}</small></span><button type="button" class="link-btn" onclick="stuBack(${i})">Bring back</button></div>`).join(''):'<p class="stu-note">Nothing published yet. People see the standard look.</p>'}</div>`
      +'<button type="button" class="ghost-btn" onclick="stuStandard()">Back to the standard look</button>'
      +stuHead('Live updates','Changes show on other devices and in people\u2019s circles at once. Off, they show when the app is opened or synced.')+stuPicks('live',[['','On'],['off','Off']],stu.now.live)
      +stuHead('Your own css','For anything the studio does not offer. It cannot load files.')
      +`<textarea class="form-input stu-css" id="stuCss" spellcheck="false" maxlength="8000" placeholder=".hero-amount { letter-spacing: 0; }" aria-label="Your own css">${esc(stu.now.css||'')}</textarea>`;
  }};
const stuPageName=p=>(stu.now.words||{})[ST_NAMES[p]]||ST_NAMES[p];
// A look in a few words, for the list.
function stuSays(l){
  const n=LOOKS.find(x=>JSON.stringify([x[2].accent,x[2].dark,x[2].light])===JSON.stringify([l.accent,l.dark,l.light])),a=[n?n[0]:'Own colours'];
  if(l.d)a.push('spacing '+stuPct(l.d));if(l.ts)a.push('text '+stuPct(l.ts));if(l.font)a.push(FONT_CHOICES.find(f=>f.id===l.font).label);
  if(l.off||l.hide)a.push(plural((l.off||[]).length+(l.hide||[]).length,'part')+' hidden');if(l.words)a.push(plural(Object.keys(l.words).length,'word change'));if(l.css)a.push('own css');
  return a.join(', ');
}

// WHAT THE CONTROLS DO
function stuInput(e){
  const t=e.target,k=t.dataset.num;
  if(k){const v=+t.value;stuSet('num'+k,n=>{if(Math.abs(v-1)<.004)delete n[k];else n[k]=v;});el('o-'+k).textContent=k==='mo'?(v===1?'Normal':v<1?'Quicker, '+stuPct(v):'Slower, '+stuPct(v)):stuPct(v);
    if(e.type==='change'){stu.key='';stuDraw();}return;}
  if(t.dataset.col){
    const [a,b]=t.dataset.col.split('.');
    stuSet('col'+t.dataset.col,n=>{if(b)(n[a]=n[a]||{})[b]=t.value;else n[a]=t.value;});
    t.parentElement.querySelector('code').textContent=t.value;if(e.type==='change'){stu.key='';stuDraw();}return;}
  if(t.id==='stuCss'&&e.type==='input'){stuSet('css',n=>{n.css=/[<\\]|@import|url\s*\(|image-set|src\s*\(/i.test(t.value)?n.css:t.value;});}
}
function stuNum(k,v){stuSet('n'+k+v,n=>{if(v===1)delete n[k];else n[k]=v;});haptic('tap');stuDraw();}
function stuWord(k,v){stuSet('w'+k+v,n=>{if(v)n[k]=v;else delete n[k];});haptic('tap');stuDraw();}
function stuUncolour(path){const [a,b]=path.split('.');stuSet('x'+path,n=>{if(b)delete n[a][b];else delete n[a];});stuDraw();}
function stuLook(i){
  const l=LOOKS[i][2];stuSet('look'+i,n=>{['accent','dark','light'].forEach(k=>{if(l[k])n[k]=lookCopy(l[k]);else delete n[k];});if(l.r)n.r=l.r;});
  haptic('tap');stuDraw();
}
function stuMove(list,i,by){
  stuSet('move'+list+i+by+Date.now(),n=>{const a=(n[list]||(list==='order'?PAGES_ALL:ST_HOME_ORDER)).slice();[a[i],a[i+by]]=[a[i+by],a[i]];n[list]=a;});
  haptic('tap');stuDraw();
  const b=el('stuBody').querySelectorAll('.stu-list')[list==='order'?0:1].children[i+by].querySelectorAll('.stu-move button')[by>0?1:0];if(b)b.focus({preventScroll:true});
}
function stuShowPart(list,k){
  const key=list==='order'?'off':'hide';
  stuSet('part'+k+Date.now(),n=>{const a=(n[key]||[]).slice(),i=a.indexOf(k);if(i<0)a.push(k);else a.splice(i,1);n[key]=a;});
  haptic('tap');stuDraw();
}
function stuTry(){const p=currentPage;delete _drawn[p];goPage(p==='dash'?'assets':'dash');setTimeout(()=>{delete _drawn[p];goPage(p);},900);}
async function stuLoad(){try{stu.looks=(await adminApi('looks')).looks;}catch(e){stu.looks=[];toast(e.message,'error');}if(stu.tab==='more'&&document.activeElement!==el('stuCss'))stuDraw();}
function stuBack(i){stuSet('back'+i,()=>{stu.now=lookCopy(stu.looks[i].look);});haptic('tap');toast('Brought back. Publish it to make it live.');stuDraw();}
function stuStandard(){stuSet('standard',()=>{stu.now={};});haptic('tap');stuDraw();}

// PICKING WORDS ON THE PAGE
function stuPick(){stu.pick=!stu.pick;stu.word=null;document.documentElement.classList.toggle('stu-pick',stu.pick);haptic('tap');stuDraw();}
function stuStopPick(){stu.pick=false;stu.word=null;document.documentElement.classList.remove('stu-pick');}
function stuPickClick(e){
  if(!stu.pick||e.target.closest('#studio,.confirm-overlay,#confirmModal'))return;
  // The tabs still change the page: hold on to that while picking.
  e.preventDefault();e.stopPropagation();
  let n=null;const at=document.caretRangeFromPoint?document.caretRangeFromPoint(e.clientX,e.clientY):null;
  if(at&&at.startContainer.nodeType===3&&e.target.contains(at.startContainer))n=at.startContainer;
  if(!n){const w=document.createTreeWalker(e.target,4);while(!n&&w.nextNode())if(w.currentNode.data.trim())n=w.currentNode;}
  if(!n){const l=e.target.closest('input[placeholder]');if(l)stu.word=l._ph||l.placeholder;else{toast('No words there. Tap a label, a title or a button.');return;}}
  else stu.word=wordBefore(n);
  if(/^[\s\d.,%+−-]*$/.test(stu.word)||/^[+−-]?(Rs\.?|\$|₹|€|£)/.test(stu.word)){stu.word=null;toast('That is a figure, not words.');return;}
  stu.pick=false;document.documentElement.classList.remove('stu-pick');haptic('tap');stuDraw();el('stuWordIn').focus();el('stuWordIn').select();
}
function stuEditWord(w){stuStopPick();stu.word=w;stuDraw();el('stuWordIn').focus();}
function stuSaveWord(){
  const from=stu.word,to=el('stuWordIn').value.replace(/[<>]/g,'').trim();if(!from)return;
  stuSet('word'+from,n=>{const w=n.words=n.words||{};if(!to||to===from)delete w[from];else w[from]=to;});
  stu.word=null;stu.key='';haptic('success');stuDraw();
}
function stuDropWord(w){stuSet('unword'+w,n=>{delete n.words[w];});haptic('tap');stuDraw();}
