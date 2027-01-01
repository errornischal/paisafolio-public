// HABITS
// Kept in state.settings, so they sync with it:
//   habits    [{id,name,color,goal|target}]   goal = days a month, target = days a week, neither = every day
//   habitLog  {habitId:{'YYYY-MM-DD':1}}
const HABIT_COLORS=['#f5a623','#16d6a4','#4a9eff','#a78bfa','#ff7b3a','#ff5b75','#ffd700','#00d4c8'];
const HABIT_BACKFILL_DAYS=7;   // older days are locked
let habitMonth=null;
function habits(){return state.settings.habits||(state.settings.habits=[]);}
function habitLog(){return state.settings.habitLog||(state.settings.habitLog={});}
function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function habitDone(id,key){const l=habitLog()[id];return !!(l&&l[key]);}
const habitColor=h=>/^#[0-9a-f]{3,8}$/i.test(h.color)?h.color:HABIT_COLORS[0];
const habitDays=a=>new Date(a.getFullYear(),a.getMonth()+1,0).getDate();
const habitShift=(a,n)=>new Date(a.getFullYear(),a.getMonth()+n,1);
function habitMonthAnchor(){return habitMonth||(habitMonth=habitShift(new Date(),0));}
// Nothing past the current month.
// A habit starts the day it was made, or at its first tick if that came earlier.
function habitStart(h){
  const d=new Date(h.createdAt||NaN),l=habitLog()[h.id]||{};
  return Object.keys(l).reduce((m,k)=>l[k]&&(!m||k<m)?k:m,isNaN(d)?'':dayKey(d));
}
const habitBegan=(h,key)=>habitStart(h)<=key;
const formatDayMonth=(key,year)=>parseDay(key).toLocaleDateString(dfLocale(),{day:'numeric',month:'short',...(year&&{year:'numeric'})});
function habitStartText(h){const k=habitStart(h);return k&&formatDayMonth(k,k.slice(0,4)!==todayStr().slice(0,4));}
// Back to the month the first habit began, or the days that can still be ticked.
function habitFirstMonth(){const d=parseDay(todayStr());d.setDate(d.getDate()-HABIT_BACKFILL_DAYS);return habitShift(parseDay(habits().map(habitStart).concat(dayKey(d)).sort().find(Boolean)),0);}
const habitCanGo=(a,dir)=>dir<0?a>habitFirstMonth():a<habitShift(new Date(),0);
function habitMonthName(a){return a.toLocaleDateString(dfLocale(),a.getFullYear()===new Date().getFullYear()?{month:'long'}:{month:'short',year:'numeric'});}
function habitGoal(h,days){
  const g=h.goal!=null?h.goal:h.target!=null?Math.round(h.target/7*days):days;
  return Math.max(1,Math.min(days,g));
}
// What is left of the month once the habit has begun, and the goal for that part.
function habitMonthDays(h,a){const s=parseDay(habitStart(h)),n=habitDays(a);return isNaN(s)||habitShift(s,0)<a?n:+habitShift(s,0)===+a?n-s.getDate()+1:0;}
function habitMonthGoal(h,a){const n=habitDays(a),d=habitMonthDays(h,a);return d?Math.max(1,Math.round(habitGoal(h,n)*d/n)):0;}
function habitDayAge(key){const d=parseDay(key),t=parseDay(todayStr());return isNaN(d)?0:Math.round((t-d)/864e5);}
function habitEditable(key){const age=habitDayAge(key);return age>=0&&age<=HABIT_BACKFILL_DAYS;}
function habitStreak(id){
  const log=habitLog()[id]||{},d=parseDay(todayStr());let n=0;
  // Today still counts as open.
  if(!log[dayKey(d)])d.setDate(d.getDate()-1);
  while(log[dayKey(d)]){n++;d.setDate(d.getDate()-1);}
  return n;
}
function habitMonthCount(id,a){const l=habitLog()[id]||{},m=dayKey(a).slice(0,8);return Object.keys(l).filter(k=>l[k]&&k.startsWith(m)).length;}
// A month in numbers. Days still to come do not count against you.
function habitStats(){
  const list=habits(),a=habitMonthAnchor(),dim=habitDays(a),now=habitShift(new Date(),0),current=+a===+now;
  const elapsed=current?new Date().getDate():a>now?0:dim;
  const keys=Array.from({length:dim},(_,i)=>dayKey(new Date(a.getFullYear(),a.getMonth(),i+1)));
  const perDay=keys.map(k=>list.filter(h=>habitDone(h.id,k)).length),could=keys.map(k=>list.filter(h=>habitBegan(h,k)).length);
  const sum=v=>v.reduce((s,n)=>s+n,0),part=(x,y)=>y?x/y:0,late=v=>sum(v.slice(Math.max(0,elapsed-3),elapsed));
  const done=sum(perDay),goal=list.reduce((s,h)=>s+habitMonthGoal(h,a),0);
  const expected=list.reduce((s,h)=>{const d=habitMonthDays(h,a);return s+part(habitMonthGoal(h,a)*Math.max(0,elapsed-dim+d),d);},0);
  return {list,a,dim,current,elapsed,perDay,could,done,goal,expected,
    kept:part(done,sum(could.slice(0,elapsed))),recent:part(late(perDay),late(could)),
    streak:list.reduce((b,h)=>Math.max(b,habitStreak(h.id)),0)};
}

// THE GRID: names stay put on the left, days scroll beside them.
function habitSig(){
  const a=habitMonthAnchor(),m=dayKey(a).slice(0,8);
  return JSON.stringify([m,todayStr(),dfLocale(),habits().map(h=>[h.id,h.name,h.color,habitStart(h),h.goal,h.target,habitStreak(h.id),Object.keys(habitLog()[h.id]||{}).filter(k=>k.startsWith(m))])]);
}
function renderHabits(){
  const wrap=el('habitBody'),sc=el('habitScroll');if(!wrap||_hbDrag)return;
  const list=habits(),a=habitMonthAnchor(),sig=habitSig();
  const month=dayKey(a),same=wrap.dataset.month===month&&!_animateEnter,left=sc.scrollLeft;
  el('habitMonthLbl').textContent=habitMonthName(a);
  el('habitNextBtn').disabled=!habitCanGo(a,1);el('habitPrevBtn').disabled=!habitCanGo(a,-1);
  if(wrap._sig!==sig){
    wrap._sig=sig;
    const f=document.activeElement,held=wrap.contains(f)&&f.dataset.key?[f.dataset.habit,f.dataset.key]:null;
    el('habitTop').hidden=el('habitHint').hidden=el('habitCalBtn').hidden=!list.length;
    el('habitHint').textContent=(list.length>1?'Hold a name to move it. ':'')+`Days lock after ${HABIT_BACKFILL_DAYS} days, so the record stays honest.`;
    sc.classList.toggle('empty',!list.length);
    wrap.innerHTML=list.length?habitGrid(list,a):'<div class="empty-state"><h3>No habits yet</h3><p>A walk, a page a day, no food from outside. Tap a day each time you keep it up and watch the run grow.</p><button class="pill-btn" onclick="openAddHabit()">Add the first one</button></div>';
    if(list.length){list.forEach(paintHabitRow);paintHabitTotals();}
    if(held){const c=habitCell(...held);if(c)c.focus({preventScroll:true});}
  }
  wrap.dataset.month=month;paintHabitSummary();
  if(!list.length)return;
  if(same)sc.scrollLeft=left;else scrollHabitsToToday();
  bindHabitGrid();
}
const HABIT_FLAG='<svg class="hb-flag" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0h9.5L7.6 3.4l1.9 3.4h-8V12H0z"/></svg>';
function habitGrid(list,a){
  const today=todayStr(),days=Array.from({length:habitDays(a)},(_,i)=>new Date(a.getFullYear(),a.getMonth(),i+1));
  const keys=days.map(dayKey),stop=keys.includes(today)?today:keys[keys.length-1],at=keys.indexOf(today);
  const tone=(k,d)=>(k===today?' today':'')+(k>today?' future':'')+(d.getDay()%6?'':' rest');
  const head=days.map((d,i)=>`<button class="hb-dh${tone(keys[i],d)}" tabindex="-1" ${keys[i]>today?'disabled':''} onclick="openHabitCalendar('all','${keys[i]}')" aria-label="${esc(formatDate(d))}, open this day"><span>${d.toLocaleDateString('en',{weekday:'narrow'})}</span><b>${i+1}</b></button>`).join('');
  const row=h=>{const began=habitStart(h);return `<div class="hb-row" data-hid="${esc(h.id)}" style="--c:${habitColor(h)}">
    <button class="hb-name" onclick="openHabitMenu('${jsAttr(h.id)}')" onkeydown="habitNameKey(event,'${jsAttr(h.id)}')" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"><span>${esc(h.name)}</span><small></small></button>
    <div class="hb-days">${days.map((d,i)=>{const k=keys[i],on=habitDone(h.id,k),shut=k<=today&&!habitEditable(k),none=k<began&&shut;
      return `<button class="hb-cell${on?' on':''}${tone(k,d)}${shut?' locked':''}${none?' none':''}${k===began?' began':''}" ${k>today||none?'disabled':''} tabindex="${k===stop?0:-1}" data-habit="${esc(h.id)}" data-key="${k}" aria-pressed="${on}" aria-label="${esc(h.name)}, ${esc(formatDate(d))}${none?', not started yet':k===began?', started this day':''}"><i></i>${k===began?HABIT_FLAG:''}</button>`;}).join('')}</div></div>`;};
  return (at>=0?`<div class="hb-now" style="--at:${at};--n:${days.length}"></div>`:'')
    +`<div class="hb-row hb-head"><div class="hb-name"></div><div class="hb-days">${head}</div></div>`+list.map(row).join('')
    // With one habit, its own row already says it.
    +(list.length>1?`<div class="hb-row hb-total"><div class="hb-name"><span>Each day</span><small>of ${list.length}</small></div><div class="hb-days"><svg viewBox="0 0 ${days.length*100} 100" preserveAspectRatio="none" aria-hidden="true"><path class="fill"/><path class="line"/></svg>${days.map((d,i)=>`<span class="${tone(keys[i],d)}"></span>`).join('')}</div></div>`:'');
}
const habitCell=(id,key)=>el('habitBody').querySelector(`.hb-cell[data-habit="${CSS.escape(id)}"][data-key="${key}"]`);
function paintHabitRow(h){
  const n=el('habitBody').querySelector(`.hb-row[data-hid="${CSS.escape(h.id)}"] small`);if(!n)return;
  const a=habitMonthAnchor(),goal=habitMonthGoal(h,a),done=habitMonthCount(h.id,a),run=habitStreak(h.id),now=+a===+habitShift(new Date(),0);
  const first=habitStart(h).startsWith(dayKey(a).slice(0,8)),from=habitStartText(h);
  if(!goal){n.innerHTML=`<span>From ${esc(from)}</span>`;n.parentElement.title='Started '+from+'. Hold to move';return;}
  n.innerHTML=`<b${done>=goal?' class="met"':''}>${done}/${goal}</b>${first&&!(now&&run>1)?`<span>from ${esc(formatDayMonth(habitStart(h)))}</span>`:run>1?`<span>${run} in a row</span>`:''}`;
  n.parentElement.title=`${done} of ${goal} days this month${run?', '+run+' in a row now':''}. Hold to move`;
}
// The daily total is a small ridge under the grid; its top is every habit kept.
function paintHabitTotals(){
  const row=el('habitBody').querySelector('.hb-total');if(!row)return;
  const S=habitStats(),pts=S.perDay.slice(0,S.elapsed).map((v,i)=>[i*100+50,90-v/S.list.length*78]);
  const d=pts.length>1?ridgePath(pts):'';
  row.querySelector('.line').setAttribute('d',d);
  row.querySelector('.fill').setAttribute('d',d?`${d}V100H50Z`:'');
  row.querySelectorAll('.hb-days>span').forEach((n,i)=>{n.textContent=i<S.elapsed&&S.could[i]?S.perDay[i]:'';n.classList.toggle('all',S.could[i]>0&&S.perDay[i]>=S.could[i]);});
}
function paintHabitSummary(){
  const box=el('habitSummary'),S=habitStats();if(!S.list.length){box.innerHTML='';return;}
  
  if(!S.goal){box.innerHTML=`<p>Nothing started yet in ${esc(habitMonthName(S.a))}.</p>`;return;}
  const diff=Math.round(S.done-S.expected),pc=v=>Math.round(v*100)+'%';
  const pace=S.done>=S.goal?'Goal met':!S.current?S.goal-S.done+' short of the goal':!diff?'On pace':Math.abs(diff)+(diff>0?' ahead of pace':' behind pace');
  box.innerHTML=`<div class="hb-kept"><b>${pc(S.kept)}</b><span>kept ${S.current?'so far':'that month'}</span></div>
    <div class="hb-meter" role="img" aria-label="${S.done} of ${S.goal} ticks, ${pace}" data-bar><em${barPart("Done",plural(S.done,"tick"),sharePct(S.done,S.goal)+" of the goal")} style="width:${S.goal?Math.min(100,S.done/S.goal*100).toFixed(1):0}%"></em><em${barPart("To go",plural(Math.max(0,S.goal-S.done),"tick"),S.current?"The line is where you would be by now":"Missed that month")} style="flex:1"></em><i style="transform:scaleX(${S.goal?Math.min(1,S.done/S.goal).toFixed(4):0})"></i>${S.current&&S.elapsed<S.dim?`<u style="left:${(S.expected/S.goal*100).toFixed(1)}%"></u>`:''}</div>
    <p><b>${S.done} of ${S.goal}</b> ticks, ${pace.toLowerCase()}. ${pc(S.recent)} in the last 3 days${S.streak>1?`, longest run now ${plural(S.streak,'day')}`:''}.</p>`;
}
// Today sits near the right edge, with the days you can still change beside it.
function scrollHabitsToToday(){
  const sc=el('habitScroll'),c=sc.querySelector('.hb-dh.today');
  if(!c){sc.scrollLeft=+habitMonthAnchor()<Date.now()?sc.scrollWidth:0;return;}
  sc.scrollLeft=c.offsetLeft+c.parentElement.offsetLeft+c.offsetWidth*1.3-sc.clientWidth;
}
// Tick in place, so the page keeps its scroll, its focus and the motion.
function toggleHabit(id,key){
  if(!habitEditable(key)){
    toast(habitDayAge(key)<0?'That day has not happened yet':'Locked after '+HABIT_BACKFILL_DAYS+' days, so the record stays honest','error');
    haptic('error');return;
  }
  const log=habitLog(),days=log[id]||(log[id]={}),on=!days[key],cell=habitCell(id,key),h=habits().find(x=>x.id===id),began=h&&habitStart(h);
  if(on)days[key]=1;else delete days[key];
  saveState();haptic(on?'success':'tap');
  if(cell){cell.classList.toggle('on',on);cell.setAttribute('aria-pressed',on);habitPop(cell.firstChild,on);}
  if(h)paintHabitRow(h);
  // Ticking a day before the start moves the flag.
  if(h&&habitStart(h)!==began)renderHabits();
  else{paintHabitTotals();paintHabitSummary();el('habitBody')._sig=habitSig();}
  const then=habits().filter(x=>habitBegan(x,key));
  if(on&&then.length>1&&then.every(x=>habitDone(x.id,key)))habitDayFull(key);
}
const HB_EASE='cubic-bezier(.22,1,.36,1)';
function habitPop(n,on,delay){
  if(motionOff())return;
  n.animate([{transform:on?'scale(.72)':'scale(1.1)'},{transform:on?'scale(1.18)':'scale(.94)',offset:.45},{transform:'none'}],{duration:on?320:200,easing:HB_EASE,delay:delay||0});
  if(on)n.animate([{transform:'scale(.9)',opacity:.7},{transform:'scale(1.9)',opacity:0}],{duration:460,easing:'ease-out',delay:delay||0,pseudoElement:'::before'});
}
// Every habit kept: the column answers from top to bottom.
function habitDayFull(key){
  haptic('success');
  el('habitBody').querySelectorAll(`.hb-cell[data-key="${key}"]`).forEach((c,i)=>habitPop(c.firstChild,true,120+i*55));
}
let _hbBound=false;
function bindHabitGrid(){
  if(_hbBound)return;_hbBound=true;
  const wrap=el('habitBody'),sc=el('habitScroll');
  wrap.addEventListener('click',e=>{const c=e.target.closest('.hb-cell');if(c&&!c.disabled)toggleHabit(c.dataset.habit,c.dataset.key);});
  // Arrow keys walk the grid.
  wrap.addEventListener('keydown',e=>{
    const c=e.target.closest('.hb-cell'),step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!c||!step)return;
    e.preventDefault();
    const rows=[...wrap.querySelectorAll('.hb-row[data-hid]')],cells=[...c.parentElement.children];
    const row=rows[rows.indexOf(c.closest('.hb-row'))+step[1]],to=row&&row.querySelectorAll('.hb-cell')[cells.indexOf(c)+step[0]];
    if(to&&!to.disabled){cells.forEach(n=>{n.tabIndex=-1;});to.tabIndex=0;to.focus();}
  });
  bindHabitReorder(wrap);
  const slack=()=>sc.scrollWidth-sc.clientWidth;
  bindMonthPull(sc,{strips:()=>[...sc.querySelectorAll('.hb-days')],free:dx=>dx>0?sc.scrollLeft<=0:sc.scrollLeft>=slack()-1,
    can:dir=>habitCanGo(habitMonthAnchor(),dir),go:habitMonthStep,peek:dir=>{el('habitMonthLbl').textContent=habitMonthName(habitShift(habitMonthAnchor(),dir));}});
}

// CHANGING MONTH: the arrows, or a pull past either end.
let _hbSwapping=false;
function swapMonth(strips,dir,change){
  if(motionOff()||_hbSwapping){change();return;}
  _hbSwapping=true;const out=dir<0?48:-48;
  Promise.allSettled(strips().map(n=>n.animate([{transform:n.style.transform||'none',opacity:1},{transform:`translateX(${out}px)`,opacity:0}],{duration:120,easing:'ease-out',fill:'forwards'}).finished)).then(()=>{
    change();
    strips().forEach(n=>{n.getAnimations().forEach(x=>x.cancel());n.style.transform='';n.animate([{transform:`translateX(${-out}px)`,opacity:0},{transform:'none',opacity:1}],{duration:280,easing:HB_EASE});});
    _hbSwapping=false;
  });
}
function habitMonthStep(dir){
  if(!habitCanGo(habitMonthAnchor(),dir))return;
  haptic('tap');
  swapMonth(()=>[...el('habitScroll').querySelectorAll('.hb-days')],dir,()=>{
    habitMonth=habitShift(habitMonthAnchor(),dir);renderHabits();
    // Arrive at the edge you came from.
    if(dir>0&&!el('habitBody').querySelector('.today'))el('habitScroll').scrollLeft=0;
  });
}
// The days follow the finger, stiffer the further they go, then change or spring back.
const HB_COMMIT=84;
function bindMonthPull(host,o){
  let x0=null,y0=0,dx=0,axis='',pin={},vx=0,lx=0,lt=0;
  const paint=()=>{
    const dir=dx>0?-1:1,x=Math.sign(dx)*160*(1-Math.exp(-Math.abs(dx)/160))*(o.can(dir)?1:.25);
    o.strips().forEach(n=>{n.style.transform=dx?`translateX(${x.toFixed(1)}px)`:'';});
    o.peek(Math.abs(dx)>=HB_COMMIT&&o.can(dir)?dir:0);
  };
  host.addEventListener('touchstart',e=>{
    if(e.touches.length>1||_hbDrag||_hbSwapping){x0=null;return;}
    const t=e.touches[0];x0=lx=t.clientX;y0=t.clientY;lt=e.timeStamp;dx=vx=0;axis='';pin={past:o.free(1),next:o.free(-1)};
  },{passive:true});
  host.addEventListener('touchmove',e=>{
    if(x0===null||_hbDrag)return;
    const t=e.touches[0],x=t.clientX-x0,y=t.clientY-y0;
    if(!axis){if(Math.hypot(x,y)<6)return;axis=Math.abs(x)>Math.abs(y)*1.2?'x':'y';}
    if(axis!=='x')return;
    dx=(x>0?pin.past:pin.next)?x:0;
    if(dx&&e.cancelable)e.preventDefault();
    if(e.timeStamp>lt)vx=(t.clientX-lx)/(e.timeStamp-lt);lx=t.clientX;lt=e.timeStamp;
    paint();
  },{passive:false});
  const end=()=>{
    if(x0===null)return;x0=null;if(!dx)return;
    const dir=dx>0?-1:1,far=Math.abs(dx)>=HB_COMMIT||(Math.abs(dx)>28&&vx*dx>0&&Math.abs(vx)>.5);dx=0;
    if(far&&o.can(dir)){o.go(dir);return;}
    o.peek(0);
    o.strips().forEach(n=>{if(!motionOff())n.animate([{transform:n.style.transform},{transform:'none'}],{duration:260,easing:HB_EASE});n.style.transform='';});
  };
  host.addEventListener('touchend',end,{passive:true});host.addEventListener('touchcancel',end,{passive:true});
  // A trackpad pushes the same way; one push is one month.
  let sum=0,spent=false,idle=0;
  host.addEventListener('wheel',e=>{
    if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
    clearTimeout(idle);idle=setTimeout(()=>{sum=0;spent=false;},180);
    const dir=e.deltaX<0?-1:1;
    if(spent||!o.free(-dir)||!o.can(dir))return;
    sum+=e.deltaX;if(Math.abs(sum)>180){spent=true;o.go(dir);}
  },{passive:true});
}

// ORDER: hold a name, then drag. Alt with the arrow keys does the same.
const HB_HOLD_MS=340;
let _hbDrag=false,_hbDragged=false;
function habitMove(from,to){
  const list=habits(),[h]=list.splice(from,1);list.splice(to,0,h);
  saveState();renderHabits();return h;
}
function habitNameKey(e,id){
  if(!e.altKey||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;
  e.preventDefault();e.stopPropagation();
  const list=habits(),i=list.findIndex(h=>h.id===id),j=i+(e.key==='ArrowUp'?-1:1);
  if(i<0||j<0||j>=list.length)return;
  habitMove(i,j);haptic('tap');announce(`${list[j].name} is now ${j+1} of ${list.length}`);
  el('habitBody').querySelector(`.hb-row[data-hid="${CSS.escape(id)}"] .hb-name`).focus();
}
function bindHabitReorder(wrap){
  // Still cancellable, because the finger did not move during the hold.
  wrap.addEventListener('touchmove',e=>{if(_hbDrag&&e.cancelable)e.preventDefault();},{passive:false});
  wrap.addEventListener('contextmenu',e=>{if(e.target.closest('.hb-name'))e.preventDefault();});
  wrap.addEventListener('pointerdown',e=>{
    const row=e.target.closest('.hb-name')&&e.target.closest('.hb-row[data-hid]');
    if(!row||e.button||_hbDrag||habits().length<2)return;
    const rows=[...wrap.querySelectorAll('.hb-row[data-hid]')],from=rows.indexOf(row),h=row.offsetHeight,x0=e.clientX,y0=e.clientY;
    let to=from,lifted=false;
    const slide=(n,y)=>{n.style.transform=y?`translateY(${y.toFixed(1)}px)`:'';};
    const timer=setTimeout(()=>{lifted=_hbDrag=true;haptic('success');wrap.classList.add('sorting');row.classList.add('lifted');},HB_HOLD_MS);
    const move=ev=>{
      if(ev.pointerId!==e.pointerId)return;
      const dy=ev.clientY-y0;
      // Moved before the hold was over: it was a scroll.
      if(!lifted){if(Math.hypot(ev.clientX-x0,dy)>9)end();return;}
      const lo=-from*h,hi=(rows.length-1-from)*h,y=dy<lo?lo+(dy-lo)*.2:dy>hi?hi+(dy-hi)*.2:dy;
      slide(row,y);
      const next=Math.max(0,Math.min(rows.length-1,from+Math.round(dy/h)));
      if(next!==to){to=next;haptic('tap');}
      rows.forEach((r,i)=>{if(r!==row)slide(r,i>from&&i<=to?-h:i<from&&i>=to?h:0);});
    };
    const end=()=>{
      clearTimeout(timer);
      removeEventListener('pointermove',move);removeEventListener('pointerup',end);removeEventListener('pointercancel',end);
      if(!lifted)return;
      // Swallow the click that ends the drag, settle into the slot, then make it so.
      _hbDragged=true;setTimeout(()=>{_hbDragged=false;},280);
      row.classList.add('settle');slide(row,(to-from)*h);
      setTimeout(()=>{
        _hbDrag=false;wrap.classList.remove('sorting');row.classList.remove('lifted','settle');rows.forEach(r=>slide(r,0));
        if(to!==from){habitMove(from,to);haptic('success');}
      },motionOff()?0:190);
    };
    addEventListener('pointermove',move);addEventListener('pointerup',end);addEventListener('pointercancel',end);
  });
}

// CALENDAR SHEET: the same record as a month, for one habit or all of them.
let hcalMonth=null,hcalFocus='all',hcalPicked=null;
function openHabitCalendar(focus,key){
  const list=habits(),day=key||null;
  hcalFocus=list.some(h=>h.id===focus)?focus:'all';
  hcalMonth=day?habitShift(parseDay(day),0):habitMonthAnchor();
  hcalPicked=day||(+hcalMonth===+habitShift(new Date(),0)?todayStr():null);
  renderHabitCalendar();openModal('habitCalModal');showHcalChip();
  const g=el('hcalGrid');if(g._pull)return;g._pull=true;
  bindMonthPull(g,{strips:hcalStrips,free:()=>true,can:dir=>habitCanGo(hcalMonth,dir),go:hcalSwap,peek:dir=>{el('hcalMonthLbl').textContent=habitMonthName(habitShift(hcalMonth,dir));}});
}
const hcalStrips=()=>[...el('hcalGrid').querySelectorAll('.hcal-days')];
function hcalSwap(dir){
  if(!habitCanGo(hcalMonth,dir))return;
  haptic('tap');swapMonth(hcalStrips,dir,()=>{hcalMonth=habitShift(hcalMonth,dir);hcalPicked=null;renderHabitCalendar();});
}
function hcalToStart(){const h=habits().find(x=>x.id===hcalFocus);if(!h)return;hcalPicked=habitStart(h);hcalMonth=habitShift(parseDay(hcalPicked),0);haptic('tap');renderHabitCalendar();}
function setHcalFocus(id){hcalFocus=id;haptic('tap');renderHabitCalendar();showHcalChip();}
function showHcalChip(){const b=el('hcalFilter'),c=b.querySelector('.active');b.scrollTo({left:c.offsetLeft-(b.clientWidth-c.offsetWidth)/2,behavior:motionOff()?'auto':'smooth'});}
function pickHcalDay(key){hcalPicked=hcalPicked===key?null:key;haptic('tap');renderHabitCalendar();}
function toggleHabitFromCal(id,key){
  toggleHabit(id,key);renderHabitCalendar();
  const n=el('hcalDay').querySelector(`[data-hid="${CSS.escape(id)}"]`);
  if(n){n.focus({preventScroll:true});habitPop(n.querySelector('i'),habitDone(id,key));}
}
function renderHabitCalendar(){
  const list=habits(),a=hcalMonth,dim=habitDays(a),today=todayStr(),focus=list.find(h=>h.id===hcalFocus),shown=focus?[focus]:list;
  const c=focus?habitColor(focus):'var(--text)',few=list.length>1&&list.length<=8;
  el('hcalMonthLbl').textContent=habitMonthName(a);
  el('hcalNextBtn').disabled=!habitCanGo(a,1);el('hcalPrevBtn').disabled=!habitCanGo(a,-1);
  el('hcalFilter').innerHTML=[{id:'all',name:'All habits'},...list].map(h=>`<button class="freq-btn${hcalFocus===h.id?' active':''}" aria-pressed="${hcalFocus===h.id}" onclick="setHcalFocus('${jsAttr(h.id)}')">${h.color?`<i style="background:${habitColor(h)}"></i>`:''}${esc(h.name)}</button>`).join('');
  let done=0,possible=0,full=0,days='';const began=focus?habitStart(focus):'';
  // With all habits shown, each keeps its own place in the day. Too many for dots: a count.
  const marks=(key,n,could)=>focus||list.length<2?'':few?`<span class="hcal-dots">${list.map(h=>`<i${habitDone(h.id,key)?` style="background:${habitColor(h)}"`:''}></i>`).join('')}</span>`:`<small>${n}/${could}</small>`;
  for(let d=1;d<=dim;d++){
    const key=dayKey(new Date(a.getFullYear(),a.getMonth(),d)),future=key>today,n=shown.filter(h=>habitDone(h.id,key)).length,could=shown.filter(h=>habitBegan(h,key)).length,all=n===could&&n>0;
    if(!future){done+=n;possible+=could;if(all)full++;}
    const cls=(future?' future':'')+(key===today?' today':'')+(key===hcalPicked?' picked':'')+(n&&!future?' has':'')+(!future&&!could?' none':'');
    days+=`<button class="hcal-day${cls}" style="--c:${c};--fill:${(n/(shown.length||1)*(focus?1.2:.3)).toFixed(2)}" ${future?'disabled':''} aria-pressed="${key===hcalPicked}" onclick="pickHcalDay('${key}')" aria-label="${esc(formatDate(parseDay(key)))}, ${future?'not yet':!could?'not started yet':focus?(n?'done':'not done'):`${n} of ${plural(could,'habit')}`}${key===began?', started this day':''}"><span class="hcal-n">${d}</span>${key===began?HABIT_FLAG:''}${future||!could?'':marks(key,n,could)}</button>`;
  }
  el('hcalGrid').innerHTML=`<div class="hcal-dow" aria-hidden="true">${['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=>`<span>${d}</span>`).join('')}</div><div class="hcal-days">${'<span></span>'.repeat(a.getDay())}${days}</div>`;
  const run=focus?habitStreak(focus.id):0;
  el('hcalLegend').innerHTML=`<b>${possible?Math.round(done/possible*100):0}%</b><span>${done} of ${possible} ticks${focus?run>1?`, ${run} in a row now`:'':`, ${plural(full,'full day')}`}</span>${began?`<button class="link-btn" onclick="hcalToStart()">Started ${esc(habitStartText(focus))}</button>`:''}`;
  renderHcalDay(list);
}
function renderHcalDay(list){
  const box=el('hcalDay');
  if(!hcalPicked){box.innerHTML='<p class="hcal-hint">Tap a day to see it, or to tick it.</p>';return;}
  const open=habitEditable(hcalPicked),d=parseDay(hcalPicked);
  box.innerHTML=`<h3>${esc(d.toLocaleDateString(dfLocale(),{weekday:'long',day:'numeric',month:'long'}))}</h3>`
    +(open?'':`<p class="hcal-hint">Locked after ${HABIT_BACKFILL_DAYS} days, so the record stays honest.</p>`)
    +`<div class="hcal-list">${list.map(h=>{const on=habitDone(h.id,hcalPicked),none=!habitBegan(h,hcalPicked);
      return `<button class="hcal-row${on?' on':''}" style="--c:${habitColor(h)}" data-hid="${esc(h.id)}" aria-pressed="${on}" ${open?`onclick="toggleHabitFromCal('${jsAttr(h.id)}','${hcalPicked}')"`:'disabled'}><i>${ICONS.check}</i><span>${esc(h.name)}</span>${open?'':`<small>${on?'Done':none?'Not started':'Not done'}</small>`}</button>`;}).join('')}</div>`;
}

// HABIT SHEET
let editingHabitId=null,pickedHabitColor=HABIT_COLORS[0];
function openHabitSheet(h){
  const days=habitDays(habitMonthAnchor()),inp=el('habitGoalInput'),name=el('habitNameInput');
  editingHabitId=h?h.id:null;pickedHabitColor=h?habitColor(h):HABIT_COLORS[habits().length%HABIT_COLORS.length];
  el('habitModalTitle').textContent=h?'Edit habit':'New habit';el('habitSaveBtn').textContent=h?'Save changes':'Add habit';
  name.value=h?h.name:'';habitNums={week:h&&h.target||3,month:h&&h.goal&&h.goal<days?h.goal:12};
  habitOften=!h||h.goal==null&&h.target==null?'day':h.goal==null?(h.target<7?'week':'day'):h.goal>=habitMadeDays(h)?'day':'month';
  el('habitDeleteBtn').hidden=el('habitCalRow').hidden=!h;
  if(h){const run=habitStreak(h.id),n=Object.keys(habitLog()[h.id]||{}).length;el('habitCalSub').textContent=`${habitStart(h)?`Started ${habitStartText(h)}, `:''}${plural(n,'day')} kept${run>1?`, ${run} in a row now`:''}`;}
  renderHabitColors();drawHabitOften();clearFieldErr('habitNameErr',name);openModal('habitModal');
  if(!h)setTimeout(()=>name.focus(),280);
}
function openAddHabit(){openHabitSheet(null);}
function openHabitMenu(id){const h=habits().find(x=>x.id===id);if(h&&!_hbDragged)openHabitSheet(h);}
function openHabitCalendarFor(){const id=editingHabitId;closeModal('habitModal');openHabitCalendar(id);}
function habitPickColor(c){pickedHabitColor=c;haptic('tap');renderHabitColors();}
function renderHabitColors(){
  const names=['Amber','Green','Blue','Violet','Orange','Pink','Yellow','Teal'];
  el('habitColorRow').innerHTML=HABIT_COLORS.map((c,i)=>`<button type="button" class="color-opt${c===pickedHabitColor?' sel':''}" style="background:${c}" onclick="habitPickColor('${c}')" aria-label="${names[i]}" aria-pressed="${c===pickedHabitColor}"></button>`).join('');
}
// HOW OFTEN: every day (neither field), `target` days a week, or `goal` days a month.
let habitOften='day',habitNums={week:3,month:12};
// Until 2027 "every day" was stored as the length of the month it was made in.
const habitMadeDays=h=>{const d=new Date(h.createdAt||Date.now());return Math.min(habitDays(habitMonthAnchor()),isNaN(d)?31:habitDays(habitShift(d,0)));};
function setHabitOften(o){habitOften=o;haptic('tap');drawHabitOften();}
function drawHabitOften(){
  el('habitOften').querySelectorAll('button').forEach(b=>{const on=b.dataset.o===habitOften;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  const inp=el('habitGoalInput');el('habitStepper').hidden=habitOften==='day';
  if(habitOften!=='day'){inp.max=habitOften==='week'?6:habitDays(habitMonthAnchor())-1;inp.value=habitNums[habitOften];}
  syncHabitGoalHint();
}
function habitGoalValue(){const inp=el('habitGoalInput');return Math.min(+inp.max,Math.max(1,parseInt(inp.value,10)||1));}
function habitGoalStep(n){const inp=el('habitGoalInput');inp.value=Math.min(+inp.max,Math.max(1,habitGoalValue()+n));haptic('tap');syncHabitGoalHint();}
function syncHabitGoalHint(){
  const a=habitMonthAnchor(),n=habitGoalValue();
  if(habitOften!=='day')habitNums[habitOften]=n;
  el('habitGoalHint').textContent=habitOften==='day'?'Tick it each day. Missing one breaks the run.'
    :habitOften==='week'?`Any ${plural(n,'day')} a week will do. That is about ${habitGoal({target:n},habitDays(a))} in a full month.`:`Any ${plural(n,'day')} will do. ${n===1?'One tick':n+' ticks'} fills a full month.`;
}
function saveHabit(){
  const inp=el('habitNameInput'),name=inp.value.trim();
  if(!name){showFieldErr('habitNameErr','Give the habit a name',inp);haptic('error');inp.focus();return;}
  const h=habits().find(x=>x.id===editingHabitId),often=x=>{delete x.goal;delete x.target;if(habitOften!=='day')x[habitOften==='week'?'target':'goal']=habitGoalValue();return x;};
  if(h){h.name=name;h.color=pickedHabitColor;often(h);}
  else habits().push(often({id:uid(),name,color:pickedHabitColor,createdAt:new Date().toISOString()}));
  saveState();closeModal('habitModal');renderAll();haptic('success');toast(h?'Habit updated':'Habit added','success');
}
async function deleteHabit(){
  const id=editingHabitId,h=habits().find(x=>x.id===id);if(!h)return;
  if(!await askConfirm({title:'Delete habit?',message:'“'+h.name+'” and its whole check-in history will be removed.',confirmText:'Delete habit'}))return;
  const kept={...h},log=habitLog()[id]||{},i=habits().indexOf(h);
  habits().splice(i,1);delete habitLog()[id];
  saveState();closeModal('habitModal');renderAll();haptic('tap');
  // Habits live in settings, not in a diffed list, so undo puts them back by hand.
  const undoId=++_undoSeq;
  _undoStack.push({id:undoId,keys:[],diff:{},timer:setTimeout(()=>removeUndoEntry(undoId),UNDO_WINDOW_MS),
    restore:()=>{habits().splice(Math.min(i,habits().length),0,kept);habitLog()[id]=log;saveState();renderAll();}});
  toastWithUndo(undoId,h.name+' deleted');
}
