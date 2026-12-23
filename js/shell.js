// PAGES AND THE FRAME AROUND THEM
// Tab order; it also sets which way a page slides in.
const PAGES=['dash','assets','spend','debts','plan','analytics','settings'];
let currentPage='dash';
const PAGE_RENDER={dash:()=>renderDashboard(),assets:()=>renderAssets(),spend:()=>renderSpend(),debts:()=>renderDebts(),
  plan:()=>renderPlan(),analytics:()=>renderAnalytics(),settings:()=>renderSettings()};
function navPageLabel(p){const s=document.querySelector('#nav-'+p+' span');return s?s.textContent:p;}
// The peak on the tab bar moves to the current tab.
function positionNavIndicator(){
  const ind=el('navInd'),btn=el('nav-'+currentPage);
  if(ind&&btn&&ind.getBoundingClientRect().width)ind.style.setProperty('--ind-x',(btn.offsetLeft+btn.offsetWidth/2-17).toFixed(1)+'px');
}
function toTop(){window.scrollTo({top:0,behavior:motionOff()?'auto':'smooth'});}
// Logo: Home, at the top, with every sheet closed.
function goHome(){
  while(modalStack.length)closeModal(modalStack[modalStack.length-1]);
  haptic('tap');
  if(currentPage==='dash')toTop();else goPage('dash');
}
function showPage(p){
  document.querySelectorAll('.page').forEach(n=>n.classList.toggle('active',n.id==='page-'+p));
  document.querySelectorAll('.nav-item').forEach(n=>{const on=n.id==='nav-'+p;n.classList.toggle('active',on);n.setAttribute('aria-selected',on);});
  currentPage=p;document.body.dataset.page=p;
  requestAnimationFrame(()=>{positionNavIndicator();syncHeader();});
}
// dir comes from a swipe; otherwise the tab order decides.
function goPage(p,dir){
  if(p===currentPage){toTop();return;}
  const np=el('page-'+p);if(!np||!PAGE_RENDER[p])return;
  haptic('tap');
  const right=dir?dir==='left':PAGES.indexOf(p)>PAGES.indexOf(currentPage);
  np.style.setProperty('--page-dx',(right?18:-18)+'px');
  cancelAnimationFrame(_pageRaf);_pageRaf=0;window.scrollTo(0,0);showPage(p);
  // This device only; a full save here would push to the cloud on every tab tap.
  state.settings.lastPage=p;try{localStorage.setItem('paisafolio_lastpage',p);}catch(e){}
  // The tab answers in this frame and the page draws in the next. One that is still true is kept.
  if(_drawn[p]===pageKey())return;
  _pageRaf=requestAnimationFrame(()=>requestAnimationFrame(flushPage));
}
// What a drawn page depends on. saveState and renderAll move the revision.
// The width is kept, because asking the window for it mid-change forces a layout.
let _stateRev=0,_pageRaf=0,_winW=innerWidth;const _drawn={};
addEventListener('resize',()=>{_winW=innerWidth;});
const pageKey=()=>[_stateRev,_winW,document.documentElement.dataset.theme,currentCurrency.code,Math.floor(Date.now()/12e4)].join();
// Draws a page that is waiting for its frame. Call it before reading a page just opened.
function flushPage(){
  if(!_pageRaf)return;cancelAnimationFrame(_pageRaf);_pageRaf=0;
  const p=currentPage,k=pageKey();renderAnimated(PAGE_RENDER[p]);_drawn[p]=k;
}
function restorePage(){
  let p;try{p=localStorage.getItem('paisafolio_lastpage');}catch(e){}
  p=p||state.settings.lastPage;
  showPage(PAGE_RENDER[p]?p:'dash');
}
// HEADER
// Clear over the Home sky, solid once the page moves. When the page title (net worth on
// Home) has scrolled off, it takes the place of the app name.
function syncHeader(){
  const h=el('hdr');if(!h)return;
  const dash=currentPage==='dash',ref=dash?el('nwAmount'):document.querySelector('.page.active .page-ttl');
  const solid=scrollY>(dash?24:4);
  if(solid!==h.classList.contains('solid')){h.classList.toggle('solid',solid);syncBarColor();}
  const gone=!!ref&&ref.getBoundingClientRect().bottom<h.offsetHeight-6;
  if(gone)el('hdrTitle').textContent=dash?fmt(calcNetWorth()):ref.textContent;
  h.classList.toggle('titled',gone);
}
// The phone's status bar continues whatever is at the top of the page.
function syncBarColor(){
  const m=el('metaTheme');if(!m)return;
  const sky=currentPage==='dash'&&!el('hdr').classList.contains('solid');
  m.content=getComputedStyle(document.documentElement).getPropertyValue(sky?'--sky1':'--bg').trim();
  syncNativeBars();
}
let _hdrRaf=0;
addEventListener('scroll',()=>{if(!_hdrRaf)_hdrRaf=requestAnimationFrame(()=>{_hdrRaf=0;syncHeader();});},{passive:true});
addEventListener('resize',()=>positionNavIndicator(),{passive:true});

// RENDERING
// Only the visible page renders; goPage renders the others on arrival. Settings redraws
// itself when something in it changes.
function renderAllNow(){
  if(currentPage==='settings')delete _drawn.settings;else{PAGE_RENDER[currentPage]();_drawn[currentPage]=pageKey();}
  syncChartFallbacks();bindScrollHints();}
let _renderRaf=null;
// Any number of calls in a frame draw once.
function renderAll(){
  _stateRev++;
  if(document.hidden||_renderRaf)return;
  _renderRaf=requestAnimationFrame(()=>{_renderRaf=null;renderAllNow();});
}
// Entrances play on arrival at a page, not on every redraw.
let _animateEnter=true;
function enterCls(){return _animateEnter?' enter':'';}
function renderAnimated(fn){
  _animateEnter=true;
  try{fn();}finally{requestAnimationFrame(()=>{_animateEnter=false;try{bindScrollHints();}catch(e){}});}
}
// Chart.js did not load (offline on a first visit): say so where a chart would be.
const CHART_CANVAS_IDS=['pnlCalBarChart','pnlChart','catBarChart','assetBarChart','monthlyChart','forecastChart','compositionChart','debtTimeChart'];
function syncChartFallbacks(){
  const missing=!window.Chart;
  CHART_CANVAS_IDS.forEach(id=>{
    const c=el(id),box=c&&c.parentElement;if(!box)return;
    const note=box.querySelector(':scope > .chart-na');
    if(missing){
      c.style.display='none';
      if(!note)box.insertAdjacentHTML('beforeend','<div class="chart-na">Chart unavailable offline</div>');
    }else if(note){note.remove();c.style.display='';}
  });
}
// Typing: the tab bar must not slide while the keyboard moves the page.
['focusin','focusout'].forEach(e=>document.addEventListener(e,()=>document.documentElement.classList.toggle('typing',/^(INPUT|TEXTAREA)$/.test((document.activeElement||{}).tagName))));
