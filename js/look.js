// THE SITE LOOK
// The admin publishes a look; every visitor gets it. Almost all of it becomes one block of
// css over the tokens in css/base.css. Words, page order and hidden pages need a little js.
const LOOK_KEY='paisafolio_look';
const LOOK_HIDE={folio:'#aiHdrBtn,#aiBubble',search:'.hdr-search',eye:'#privacyBtn',theme:'#themeToggle',live:'.live-dot',ranges:'#rangeRow',sum:'.sum',
  needs:'.h-needs',alloc:'.h-alloc',facts:'.h-facts',pnl:'.h-pnl',movers:'.h-movers',recent:'.h-recent',
  bills:'.sp-bills',past:'.sp-past',flow:'.sp-flow',habits:'.p-habits',recur:'.p-recur',
  perf:'#repPerf,[data-sec=repPerf]',own:'#repOwn,[data-sec=repOwn]',lent:'#repLent,[data-sec=repLent]',ahead:'#repAhead,[data-sec=repAhead]',
  hindsight:'#figHindsight',target:'#figTarget',forecast:'#figForecast',
  tour:'button[onclick="rerunTour()"]',install:'#installItem',circle:'button[onclick="openCircle()"]'};
let siteLook={};

// COLOUR HELPERS. Hex in, hex out.
const hexRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const rgbHex=a=>'#'+a.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
const mixHex=(a,b,k)=>{const x=hexRgb(a),y=hexRgb(b);return rgbHex(x.map((v,i)=>v+(y[i]-v)*k));};
const lumOf=h=>{const [r,g,b]=hexRgb(h).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
const contrastOf=(a,b)=>{const x=lumOf(a),y=lumOf(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
// Moves `c` toward black or white until it reads on `bg`.
function readableOn(c,bg,min=4.5){
  const to=lumOf(bg)>.3?'#000000':'#ffffff';let out=c;
  for(let k=0;k<=1&&contrastOf(out,bg)<min;k+=.05)out=mixHex(c,to,k);
  return out;
}
const LOOK_BASE={dark:{bg:'#0b0d12',card:'#13161d',text:'#eef0f4'},light:{bg:'#f4f6f9',card:'#ffffff',text:'#10141c'}};
// The other surfaces and the two quieter text colours follow from the three that are picked.
function paletteCss(mode,p){
  const c={...LOOK_BASE[mode],...p},dark=lumOf(c.bg)<.3,quiet=k=>readableOn(mixHex(c.text,c.card,k),c.card);
  return `--bg:${c.bg};--card:${c.card};--text:${c.text};--side:${mixHex(c.bg,dark?'#000000':c.card,dark?.18:.5)};--raised:${mixHex(c.card,c.text,dark?.05:.065)};--sunk:${mixHex(c.card,c.bg,dark?.5:.9)};--pop:${dark?mixHex(c.card,c.text,.035):c.card};`
    +`--text2:${quiet(.3)};--text3:${quiet(.46)};--line:${c.text}${dark?'15':'18'};--line2:${c.text}${dark?'28':'2c'};`;
}
function lookCss(l){
  let root='',dark='',light='',out='';
  for(const k of ['d','ts','r','mo','num'])if(l[k])root+=`--${k}:${l[k]};`;
  const bgOf=m=>({...LOOK_BASE[m],...l[m]}).card;
  if(l.dark)dark+=paletteCss('dark',l.dark);
  if(l.light)light+=paletteCss('light',l.light);
  if(l.accent){
    root+=`--accent-fill:${l.accent};--accent-ink:${contrastOf(l.accent,'#ffffff')>4.5?'#ffffff':mixHex(l.accent,'#000000',.86)};`;
    dark+=`--accent:${readableOn(l.accent,bgOf('dark'))};--accent-line:${readableOn(l.accent,bgOf('dark'),3)};--accent-soft:${l.accent}22;`;
    light+=`--accent:${readableOn(l.accent,bgOf('light'))};--accent-line:${readableOn(l.accent,bgOf('light'),3)};--accent-soft:${l.accent}2b;`;
  }
  [['up','green'],['down','red']].forEach(([k,v])=>{if(!l[k])return;
    [['dark',s=>dark+=s],['light',s=>light+=s]].forEach(([m,add])=>{const c=readableOn(l[k],bgOf(m));add(`--${v}:${c};--${v}-soft:${c}20;`);});});
  for(const [k,v] of Object.entries(l.types||{}))root+=`--c-${k}:${v};`;
  if(root)out+=`html:root{${root}}`;
  if(dark)out+=`html:root[data-theme=dark]{${dark}}`;
  if(light)out+=`html:root[data-theme=light]{${light}}`;
  const gone=(l.hide||[]).map(k=>LOOK_HIDE[k]).filter(Boolean).concat((l.off||[]).map(p=>'#nav-'+p));
  if(gone.length)out+=gone.join(',')+'{display:none!important}';
  if(l.sky==='none')out+='.hero .scene{display:none!important}';
  if(l.order)out+=l.order.map((p,i)=>`#nav-${p}{order:${i+1}}`).join('');
  if(l.home)out+=l.home.map((s,i)=>`.home-grid .h-${s}{order:${i+1}}`).join('');
  if(l.nav==='icons')out+='@media(max-width:959px){.nav-item span{display:none}.nav-item svg{width:24px;height:24px}}';
  return out+(l.css||'');
}

// WORDS. Exact pieces of text in the app, swapped wherever they appear.
const PAGES_ALL=PAGES.slice();
let _wordWatch=null,_wordBack=new WeakMap();
const WORD_SKIP='script,style,textarea,#studio,[contenteditable]';
const swapWord=s=>{const k=s.trim(),w=siteLook.words&&Object.hasOwn(siteLook.words,k)?siteLook.words[k]:null;return w===null?null:s.replace(k,()=>w);};
function wordNode(n){
  const was=_wordBack.get(n),src=was&&was.now===n.data?was.src:n.data,to=swapWord(src),now=to===null?src:to;
  if(n.data!==now)n.data=now;
  if(to===null)_wordBack.delete(n);else _wordBack.set(n,{src,now});
}
function wordsIn(root){
  if(root.nodeType===3){if(root.parentElement&&!root.parentElement.closest(WORD_SKIP))wordNode(root);return;}
  if(root.nodeType!==1||root.closest(WORD_SKIP))return;
  const w=document.createTreeWalker(root,4);let n;while(n=w.nextNode())if(n.data.trim()&&!n.parentElement.closest(WORD_SKIP))wordNode(n);
  root.querySelectorAll('[placeholder]').forEach(e=>{const src=e._ph||e.placeholder,to=swapWord(src);if(to!==null)e._ph=src;if(to!==null||e._ph)e.placeholder=to===null?src:to;});
}
function watchWords(){
  const any=!!Object.keys(siteLook.words||{}).length;
  if(any&&!_wordWatch)_wordWatch=new MutationObserver(l=>l.forEach(m=>m.type==='characterData'?wordsIn(m.target):m.addedNodes.forEach(wordsIn)));
  if(_wordWatch){_wordWatch.disconnect();wordsIn(document.body);if(any)_wordWatch.observe(document.body,{childList:true,subtree:true,characterData:true});}
}
// What the page said before a swap; the studio edits that.
const wordBefore=n=>{const b=_wordBack.get(n);return (b&&b.now===n.data?b.src:n.data).trim();};

function applyLook(l){
  siteLook=l||{};
  let s=el('lookCss');if(!s){s=document.createElement('style');s.id='lookCss';}
  const css=lookCss(siteLook);if(s.textContent!==css)s.textContent=css;
  document.head.append(s);
  _cssVarCache={};
  const order=(siteLook.order||PAGES_ALL).filter(p=>!(siteLook.off||[]).includes(p));
  PAGES.splice(0,PAGES.length,...order);
  if(!PAGES.includes(currentPage))currentPage==='dash'||goPage('dash');
  // A first-time visitor starts in the look's theme; after that it is theirs.
  const st=state.settings;
  if(siteLook.theme&&!st.onboarded&&!st.themePicked&&!window.studioOpen&&!supabaseUser&&st.theme!==siteLook.theme){st.theme=siteLook.theme;applyTheme(st.theme);}
  applyFonts();syncSky();watchWords();syncLive();
  document.body.classList.toggle('no-anim',motionOff());
  requestAnimationFrame(()=>{positionNavIndicator();syncBarColor();});
  return css;
}
function keepLook(id,l){
  try{
    localStorage.setItem(LOOK_KEY,JSON.stringify({id,look:l}));localStorage.setItem('paisafolio_look_css',lookCss(l));
    if(l.theme)localStorage.setItem('paisafolio_look_theme',l.theme);else localStorage.removeItem('paisafolio_look_theme');
  }catch(e){}
}
let _lookId=0,_lookAt=0;
// The saved look is on screen before the first paint; this asks if there is a newer one.
async function fetchLook(fresh){
  if(window.studioOpen||Date.now()-_lookAt<6e4)return;_lookAt=Date.now();
  try{
    const r=await fetch('/api/look'+(fresh?'?at='+fresh:''));if(!r.ok)return;const j=await r.json();
    if(!j||!(j.id>_lookId)||window.studioOpen)return;   // an old copy from the edge is ignored
    _lookId=j.id;keepLook(j.id,j.look);applyLook(j.look);invalidateCharts();renderAll();
  }catch(e){}
}
function startLook(){
  try{const s=JSON.parse(localStorage.getItem(LOOK_KEY)||'null');if(s&&s.look){_lookId=s.id;applyLook(s.look);}}catch(e){}
  setTimeout(fetchLook,400);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)fetchLook();});
}
// The studio is for admins, so its code only loads when one opens it.
function openStudio(){
  if(window.drawStudio)return drawStudio();
  const c=document.createElement('link'),s=document.createElement('script'),got=n=>new Promise((ok,no)=>{n.onload=ok;n.onerror=no;});
  c.rel='stylesheet';c.href='css/studio.css';s.src='js/studio.js';
  Promise.all([got(c),got(s)]).then(()=>drawStudio(),()=>{c.remove();s.remove();toast('Could not open the studio. Check your connection.','error');});
  document.head.append(c,s);
}
