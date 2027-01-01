// WELCOME AND GUIDED TOUR. The tour lights up real parts of the app, one at a time. `play` steps
// let you use what is lit; `tab` steps point at a tab and show the top of its page as well.
const TOUR=[
  {at:'#nwAmount',play:true,title:'Your net worth',text:'What you own minus what you owe. Press the amount to hide it.'},
  {at:'#ridge',play:true,title:'The line is your history',text:'Drag along it to read any day.'},
  {at:'.sum',title:'How it adds up',text:'These three make the number above. Press one to see what is in it.'},
  {at:'#needsCard',title:'What needs you',text:'Debts due, bills to pay and habits to tick wait here.'},
  {at:'#nav-assets',tab:'assets',title:'What you own',text:'Crypto, NEPSE, US stocks and metals follow live prices. The rest keeps the price you give it.'},
  {at:'#nav-spend',tab:'spend',title:'Where it goes',text:'Write what you bought and the category picks itself.'},
  {at:'#nav-debts',tab:'debts',title:'Money between people',text:'What you lent and what you borrowed, with due dates and interest.'},
  {at:'#nav-plan',tab:'plan',title:'Goals and habits',text:'Set a target and see if you get there in time.'},
  {at:'#aiBubble,#aiHdrBtn',title:'Ask Folio',text:'It answers from your own records, and can add entries for you.'},
  {at:'#acctBtn',title:'Keep it safe',text:'Sign in to have the same records on every device. It all works without an account too.'},
];
let _tourOn=false,tourStep=-1,tourSteps=[],_tourRaf=0,_tourAt='',_tourHold=0;

function tourTarget(step){return step.at.split(',').map(s=>document.querySelector(s)).find(n=>n&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden')||null;}
// `welcome` is the first run: the scene and three ways on, before any pointing.
function startTour(welcome){
  if(_tourOn)return;
  goPage('dash');
  _tourOn=true;tourSteps=TOUR.filter(tourTarget);tourStep=welcome===true?-1:0;
  const o=el('tourOverlay');
  o.classList.toggle('welcoming',tourStep<0);o.classList.add('open');o.setAttribute('aria-hidden','false');syncFront();
  [document.body,document.documentElement].forEach(n=>n.classList.add('tour-open'));el('app').inert=true;
  // Folio stays out while it may be pointed at.
  if(el('aiBubble')){clearTimeout(_aiTuckTimer);untuckBubble();}
  pushModalHistory();
  if(tourStep<0)setTimeout(()=>el('tourWelcome').querySelector('button').focus({preventScroll:true}),60);
  else paintTourStep();
}
function endTour(){
  if(!_tourOn)return;
  _tourOn=false;cancelAnimationFrame(_tourRaf);
  const o=el('tourOverlay');o.classList.remove('open');o.setAttribute('aria-hidden','true');
  [document.body,document.documentElement].forEach(n=>n.classList.remove('tour-open'));el('app').inert=false;
  state.settings.onboarded=true;saveState();
  popModalHistoryIfNeeded();syncBodyScrollLock();scheduleAiTuck();
}
function tourNext(){
  haptic('tap');
  if(tourStep<tourSteps.length-1){tourStep++;paintTourStep();return;}
  endTour();goPage('dash');toast('That is the tour. Settings can play it again.','success');
}
function tourPrev(){if(tourStep>0){haptic('tap');tourStep--;paintTourStep();}}
function welcomeSignIn(){endTour();setTimeout(()=>openAuthModal(false),80);}

function paintTourStep(){
  const s=tourSteps[tourStep],o=el('tourOverlay'),last=tourStep===tourSteps.length-1;
  o.classList.remove('welcoming');syncFront();o.classList.toggle('play',!!s.play);
  el('app').inert=!s.play;
  goPage(s.tab||'dash');
  el('tourTitle').textContent=s.title;el('tourText').textContent=s.text;
  el('tourCount').textContent=(tourStep+1)+' of '+tourSteps.length;
  el('tourPrev').hidden=!tourStep;el('tourNext').textContent=last?'Done':'Next';
  const t=el('tourCard').firstElementChild;t.style.animation='none';void t.offsetWidth;t.style.animation='';
  // The page may have to move; the light goes straight to where the target will be.
  const n=tourTarget(s),r=n&&n.getBoundingClientRect(),room=innerHeight-r.height;
  let dy=0;
  if(r&&!s.tab&&(r.top<90||r.bottom>innerHeight-90)&&!n.closest('.hdr,.ai-bubble')){
    const max=document.documentElement.scrollHeight-innerHeight;
    dy=Math.max(-scrollY,Math.min(max-scrollY,r.top-Math.max(90,room*.4)));
    window.scrollBy({top:dy,behavior:motionOff()?'instant':'smooth'});
  }
  _tourAt='';_tourHold=performance.now()+(dy?700:0);
  placeTour(dy);cancelAnimationFrame(_tourRaf);followTour();
  if(!o.contains(document.activeElement)||document.activeElement.hidden||!document.activeElement.offsetParent)el('tourNext').focus({preventScroll:true});
}
// Rotation, a late price or a sheet of type can move the target, so keep looking.
function followTour(){
  _tourRaf=requestAnimationFrame(t=>{if(!_tourOn)return;if(t>_tourHold)placeTour(0);followTour();});
}
// A rounded box as a path. Always the same commands, so one box can glide into the next.
function tourBox({x,y,w,h,r}){
  r=Math.max(.1,Math.min(r,w/2,h/2));const f=n=>n.toFixed(1),a=(dx,dy)=>`a${f(r)} ${f(r)} 0 0 1 ${f(dx)} ${f(dy)}`;
  return `M${f(x+r)} ${f(y)}h${f(w-2*r)}${a(r,r)}v${f(h-2*r)}${a(-r,r)}h${f(2*r-w)}${a(-r,-r)}v${f(2*r-h)}${a(r,-r)}Z`;
}
const tourGrow=(b,by)=>({x:b.x-by,y:b.y-by,w:b.w+by*2,h:b.h+by*2,r:b.r+by});
function tourHole(node,pad,dy){
  const r=node.getBoundingClientRect(),x=Math.max(5,r.left-pad),y=r.top-dy-pad,css=parseFloat(getComputedStyle(node).borderTopLeftRadius)||8;
  return {x,y,w:Math.min(innerWidth-5,r.right+pad)-x,h:r.height+pad*2,r:Math.min(css,r.height/2)+pad};
}
function placeTour(dy){
  const s=tourSteps[tourStep],n=tourTarget(s);if(!n)return;
  const W=innerWidth,H=innerHeight,main=tourHole(n,s.tab?1:6,dy),hdr=s.tab&&document.querySelector('.page.active .page-hdr');
  const also=hdr?tourHole(hdr,8,0):{x:main.x+main.w/2,y:main.y+main.h/2,w:.2,h:.2,r:.1};
  const sig=[W,H,...Object.values(main),...Object.values(also)].map(Math.round).join();
  if(sig===_tourAt)return;_tourAt=sig;
  el('tourScrim').style.clipPath=`path(evenodd,"M0 0H${W}V${H}H0Z${tourBox(main)}${tourBox(also)}")`;
  el('tourRing').style.clipPath=`path(evenodd,"${tourBox(tourGrow(main,2))}${tourBox(main)}")`;
  // The card takes the first side with room, clear of everything that is lit.
  const c=el('tourCard'),w=c.offsetWidth,h=c.offsetHeight,g=14,e=W<700?12:20;
  const cx=Math.max(e,Math.min(W-w-e,main.x+main.w/2-w/2)),cy=Math.max(e,Math.min(H-h-e,main.y+main.h/2-h/2));
  const below=[cx,main.y+main.h+g],above=[cx,main.y-h-g],right=[main.x+main.w+g,cy],left=[main.x-w-g,cy];
  const hits=([x,y],b)=>x<b.x+b.w&&x+w>b.x&&y<b.y+b.h&&y+h>b.y;
  const sides=W>=700&&main.w<W*.45?[right,below,above,left]:[below,above,right,left];
  const at=sides.find(p=>p[0]>=e-1&&p[1]>=e-1&&p[0]+w<=W-e+1&&p[1]+h<=H-e+1&&!hits(p,also))||[cx,H-h-e];
  c.style.transform=`translate(${Math.round(at[0])}px,${Math.round(at[1])}px)`;
}
// The tour owns the keyboard: arrows step, Escape leaves, Tab stays inside.
window.addEventListener('keydown',e=>{
  if(!_tourOn||el('lockScreen').classList.contains('open'))return;
  e.stopPropagation();
  const o=el('tourOverlay'),onBtn=document.activeElement.tagName==='BUTTON'&&o.contains(document.activeElement);
  if(e.key==='Tab')trapTab(tourStep<0?el('tourWelcome'):el('tourCard'),e);
  else if(e.key==='Escape')endTour();
  else if(e.key==='ArrowLeft')tourPrev();
  else if(e.key==='ArrowRight'&&tourStep>=0||e.key==='Enter'&&!onBtn){e.preventDefault();tourNext();}
},true);

// FIRST RUN. The welcome is up before the splash lifts, so Home does not flash past. boot.js asks
// again a moment later, for someone whose saved sign-in turned out to be gone.
const hasSavedSession=()=>{try{return Object.keys(localStorage).some(k=>/^sb-.+-auth-token$/.test(k));}catch(e){return false;}};
function startOnboarding(){if(!state.settings.onboarded&&!supabaseUser&&!el('authModal').classList.contains('open')&&!modalStack.length)startTour(true);}
document.addEventListener('DOMContentLoaded',()=>{if(!hasSavedSession()&&!/access_token|code=|type=/.test(location.hash+location.search))startOnboarding();});
function rerunTour(){startTour();}
