// PLAN: goals and recurring entries. Habits are in js/habits.js.
function renderPlan(){syncLinkedGoals();renderGoals();renderRecurs();renderHabits();}

// GOALS
function goalLinkedIds(g){return g.linkedAssetIds&&g.linkedAssetIds.length?g.linkedAssetIds:g.linkedAssetId?[g.linkedAssetId]:[];}
// A linked goal always holds the live balance of its accounts.
function syncLinkedGoals(){
  let changed=false;
  state.goals.forEach(g=>{
    const ids=goalLinkedIds(g);if(!ids.length)return;
    const live=ids.map(id=>state.assets.find(a=>a.id===id)).filter(Boolean);
    if(live.length!==ids.length){g.linkedAssetIds=live.map(a=>a.id);g.linkedAssetId=g.linkedAssetIds[0]||null;changed=true;}
    const saved=live.reduce((s,a)=>s+getAssetCurrentValue(a),0);
    if(Math.abs(num(g.saved)-saved)>.005){g.saved=saved;changed=true;}
  });
  if(changed)saveState();
}
const goalPct=g=>num(g.target)>0?Math.min(100,num(g.saved)/num(g.target)*100):0;
const goalDone=g=>num(g.target)>0&&num(g.saved)>=num(g.target);
const goalHex=g=>(GOAL_COLORS.find(c=>c.name===g.colorTheme)||GOAL_COLORS[0]).hex;
// 71.8%, 81%; never 100% before it is reached.
function goalPctText(g){const p=goalPct(g);return (goalDone(g)?100:Math.min(99.9,p)).toFixed(1).replace(/\.0$/,'')+'%';}
function goalOrder(list){
  const by={target:(a,b)=>num(b.target)-num(a.target),saved:(a,b)=>num(b.saved)-num(a.saved),name:(a,b)=>a.name.localeCompare(b.name),
    deadline:(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')}[goalSort]||((a,b)=>goalPct(b)-goalPct(a));
  // Reached goals rest at the end, whatever the order.
  return list.slice().sort((a,b)=>goalDone(a)-goalDone(b)||by(a,b));
}
// Where a goal stands, in words: a headline, a line that explains it, and both in one for a row.
function goalStanding(g){
  if(goalDone(g))return {tone:'done',head:'Peak reached',sub:g.date?(g.date>=todayStr()?'Ahead of its date, ':'Its date was ')+formatDate(g.date):'The whole amount is saved',row:'Peak reached'};
  const p=goalProjection(g.target,g.saved,g.monthly,g.date);
  if(!p)return {tone:'',head:'No date or plan yet',sub:'Set a date or a monthly amount to see the way up',row:'No date or plan yet'};
  const left=fmt(p.remaining)+' to go',by=p.due?formatDate(g.date):'';
  if(p.overdue)return {tone:'off',head:'Past its date',sub:`It was due ${by}, with ${left}`,row:'Past its date, '+left};
  if(p.onTrack){
    const early=p.monthsEarly?`, ${plural(p.monthsEarly,'month')} early`:'';
    return {tone:'on',head:'On track'+early,sub:`At ${fmt(p.monthly)} a month you are there in ${fmtMonthYear(p.reachDate)}`,row:'On track'+early};
  }
  if(p.onTrack===false){
    const now=p.monthsLeft<1,need=now?`Put in ${fmt(p.remaining)} before ${by}`:`${fmt(p.needPerMonth)} a month gets you there, you put in ${fmt(p.monthly)}`;
    return {tone:'off',head:fmt(p.shortfall)+' short',sub:need,row:`${fmt(p.shortfall)} short, needs ${fmt(p.needPerMonth)}${now?' now':' a month'}`};
  }
  if(p.needPerMonth!=null)return {tone:'',head:`Needs ${fmt(p.needPerMonth)}${p.monthsLeft<1?' now':' a month'}`,sub:'to get there by '+by,row:`Needs ${fmt(p.needPerMonth)}${p.monthsLeft<1?' now':' a month'}`};
  return {tone:'',head:'There in '+fmtMonthYear(p.reachDate),sub:`At ${fmt(p.monthly)} a month, ${left}`,row:`There in ${fmtMonthYear(p.reachDate)} at ${fmt(p.monthly)} a month`};
}
const GOAL_MARKS={on:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',off:'<path d="M12 5v14M6 13l6 6 6-6"/>'};
const PEAK_MARK='<svg class="peak" viewBox="0 0 12 8" width="14" height="10" aria-hidden="true"><path d="M0 8 4.5 1.5l2 2.5L8 2.5 12 8Z" fill="currentColor"/></svg>';
function goalMark(tone){return tone==='done'?PEAK_MARK:GOAL_MARKS[tone]?`<svg class="${tone}" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" aria-hidden="true">${GOAL_MARKS[tone]}</svg>`:'';}

// The way up, in a 1000 by 1000 box: height is money, so the dot is always at its true height.
const CLIMB=[[0,952],[52,944],[98,926],[134,898],[184,884],[222,876],[256,846],[288,806],[330,776],[366,766],[394,730],[414,682],[444,650],[484,640],[512,606],[548,588],[572,530],[596,482],[632,466],[656,412],[684,352],[708,304],[742,284],[762,236],[784,186],[800,150]];
const CLIMB_TOP=CLIMB[CLIMB.length-1],CLIMB_WAY='M'+CLIMB.map(p=>p.join(' ')).join('L');
const CLIMB_SIDE='L812 190L826 208L838 262L860 288L878 352L904 392L932 414L958 480L1000 536';
const CLIMB_ART=[['land',CLIMB_WAY+CLIMB_SIDE+'V1000H0Z'],
  ['rib','M548 588L560 672L542 752L572 858L560 1000H668L640 868L652 770L612 664L604 560L596 482L572 530ZM330 776L340 852L322 922L346 1000H424L398 920L404 836L388 772L366 766ZM742 284L736 372L752 452L728 556L750 648L736 1000H806L800 640L786 540L800 440L784 330L790 232L762 236Z'],
  ['lit','M800 150L790 232L808 306L790 392L814 470L798 566L832 664L820 772L858 872L850 1000H1000V536L958 480L932 414L904 392L878 352L860 288L838 262L826 208L812 190Z'],
  ['snow','M800 150L784 186L762 236L742 284L748 336L762 304L770 366L782 322L790 232L808 306L798 356L818 322L830 392L846 334L862 372L860 288L838 262L826 208L812 190Z']];
// Small, for a row: the same way up on a peak with both sides.
const MINI_LAND=CLIMB_WAY+'L838 268L866 312L906 520L936 590L1000 952Z';
// Point on the way at a share (0 to 1) of the height, and back.
function climbPoint(f){
  const y=CLIMB[0][1]+(CLIMB_TOP[1]-CLIMB[0][1])*Math.max(0,Math.min(1,f));
  let i=1;while(i<CLIMB.length-1&&CLIMB[i][1]>y)i++;
  const [ax,ay]=CLIMB[i-1],[bx,by]=CLIMB[i];
  return [ax+(bx-ax)*(ay-y)/(ay-by),y];
}
function climbShare(x){
  let i=1;while(i<CLIMB.length-1&&CLIMB[i][0]<x)i++;
  const [ax,ay]=CLIMB[i-1],[bx,by]=CLIMB[i],y=ay+(by-ay)*Math.max(0,Math.min(1,(x-ax)/(bx-ax)));
  return (CLIMB[0][1]-y)/(CLIMB[0][1]-CLIMB_TOP[1]);
}
// A layer as large as the map, moved by its own size, keeps a mark in place at any width.
const climbAt=([x,y])=>`translate(${(x/10).toFixed(2)}%,${(y/10).toFixed(2)}%)`;
const climbSvg=(cls,body)=>`<svg class="${cls}" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
const climbCut=(from,to)=>`inset(0 ${(100-climbPoint(to)[0]/10).toFixed(2)}% 0 ${from?(climbPoint(from)[0]/10).toFixed(2):-5}%)`;
function miniClimb(g){
  const f=goalPct(g)/100;
  return `<span class="mini" aria-hidden="true">${climbSvg('',`<path class="land" d="${MINI_LAND}"/><path d="${CLIMB_WAY}"/>`)}<span style="clip-path:${climbCut(0,f)}">${climbSvg('gone',`<path d="${CLIMB_WAY}"/>`)}</span><span style="transform:${climbAt(climbPoint(f))}"><i></i></span></span>`;
}
const climb={id:null,f:0,raf:0};
function climbPaint(f,plan){
  climb.f=f;const at=Math.max(.012,f);
  el('climbLit').style.clipPath=climbCut(0,at);
  el('climbDot').style.transform=climbAt(climbPoint(at));
  el('climbPlan').style.clipPath=climbCut(f,Math.max(f,plan));
  el('climbRest').style.clipPath=climbCut(Math.max(f,plan),1);
}
// Walk from where the dot stands to where the money is now.
function climbTo(f,plan){
  cancelAnimationFrame(climb.raf);
  const from=climb.f,box=el('climb');
  const land=()=>{climbPaint(f,plan);box.classList.toggle('reached',f>=1);};
  if(motionOff()||Math.abs(f-from)<.0005){land();return;}
  const ms=500+700*Math.abs(f-from),t0=performance.now();
  const step=t=>{const k=Math.min(1,(t-t0)/ms),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
    if(k>=1){land();return;}
    climbPaint(from+(f-from)*e,0);climb.raf=requestAnimationFrame(step);};
  climb.raf=requestAnimationFrame(step);
}
const climbRange=()=>`<svg class="climb-range" viewBox="0 0 1200 320" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><path d="${RIDGES.far.sil}"/><path d="${RIDGES.far.lit}"/></svg>`;
const climbLand=()=>climbSvg('art','<defs><linearGradient id="climbFade" x1="0" x2="0" y1="0" y2="1"><stop offset=".3" stop-color="#fff"/><stop offset="1"/></linearGradient><mask id="climbMask"><path fill="url(#climbFade)" d="M0 0H1000V1000H0Z"/></mask></defs>'
  +`<path class="base" d="${CLIMB_ART[0][1]}"/><g mask="url(#climbMask)">${CLIMB_ART.map(([c,d])=>`<path class="${c}" d="${d}"/>`).join('')}</g>`);
const CLIMB_FLAG='<svg class="flag" viewBox="0 0 22 30" aria-hidden="true"><path class="pole" d="M2 30V2"/><path class="cloth" d="M2 2.5 19 8 2 14Z"/></svg>';
function climbSkeleton(){
  return `<article class="climb panel" id="climb">
    ${climbRange()}
    <button class="climb-copy" id="climbCopy" onclick="openGoalDetail(climb.id)"></button>
    <div class="climb-map" id="climbMap">
      ${climbLand()}
      <div class="climb-layer" id="climbRest">${climbSvg('',`<path class="way" d="${CLIMB_WAY}"/>`)}</div>
      <div class="climb-layer" id="climbPlan">${climbSvg('going',`<path class="way" d="${CLIMB_WAY}"/>`)}</div>
      <div class="climb-layer" id="climbLit">${climbSvg('gone',`<path class="way" d="${CLIMB_WAY}"/>`)}</div>
      <span class="climb-mark climb-goal" style="transform:${climbAt(CLIMB_TOP)}">${CLIMB_FLAG}<span id="climbGoal"></span></span>
      <span class="climb-mark climb-end" id="climbEnd"><i></i><b></b></span>
      <span class="climb-mark climb-dot" id="climbDot"><i></i><b></b></span>
      <span class="climb-mark climb-read" id="climbRead" hidden><i></i></span>
      <div class="chart-tooltip" id="climbTip"></div>
    </div>
    <div class="climb-foot" id="climbFoot"></div>
  </article>`;
}
function renderClimb(g){
  const box=el('goalClimb');
  if(!g){climb.id=null;climb.f=0;box.innerHTML=climbEmpty();return;}
  if(!el('climb')){box.innerHTML=climbSkeleton();climb.f=0;climb.id=null;bindClimbRead();}
  const s=goalStanding(g),p=goalProjection(g.target,g.saved,g.monthly,g.date),f=goalPct(g)/100;
  const linked=goalLinkedIds(g).length,done=goalDone(g),over=num(g.saved)-num(g.target);
  // Where the monthly amount leads by the date, drawn as the dashed part of the way.
  const plan=done||!p||!p.monthly||p.overdue?f:p.projectedByDue!=null?Math.min(1,p.projectedByDue/p.target):1;
  climb.id=g.id;el('climbTip').textContent='';
  el('climbCopy').innerHTML=`<span class="climb-name"><span class="ico" style="--c:${goalHex(g)}">${svgIcon(g.icon||'target',20)}</span><span>${esc(g.name)}</span></span>`
    +`<span class="climb-amt">${esc(fmt(g.saved))}</span><span class="climb-of">saved${done?over>0?`, ${esc(fmt(over))} over`:'':`, ${esc(fmt(-over))} to go`}${isPendingSync('goals',g.id)?pendingBadge():''}</span>`;
  el('climbGoal').innerHTML=`<b>${esc(fmt(g.target))}</b>${esc(g.date?formatDate(g.date):'No date')}`;
  const dot=el('climbDot'),end=el('climbEnd'),short=plan>f+.02&&plan<.995;
  dot.lastChild.textContent=goalPctText(g);
  dot.classList.toggle('under',f>.62);dot.classList.toggle('low',f<.24);
  end.hidden=!short;end.style.transform=climbAt(climbPoint(plan));
  // Too close to the dot, the two labels would collide.
  end.lastChild.textContent=short&&(f<=.62||plan-f>.2)?fmt(p.projectedByDue):'';
  el('climbFoot').innerHTML=`<div class="climb-words"><b>${goalMark(s.tone)}${esc(s.head)}</b><span>${esc(s.sub)}</span></div>`
    +(linked?goalAccountPill(g):done?'':'<button class="pill-btn" onclick="openGoalAdd(climb.id)">Add money</button>');
  climbTo(f,plan);
}
// A goal that follows accounts: name the one, or count them.
function goalAccountPill(g){
  const ids=goalLinkedIds(g),a=ids.length===1&&state.assets.find(x=>x.id===ids[0]);
  return `<button class="pill-btn" aria-label="Follows ${a?esc(a.name):plural(ids.length,'account')}" onclick="${a?`openAssetDetail('${jsAttr(a.id)}')`:'openGoalDetail(climb.id)'}">${GOAL_LINK}<span>${a?esc(stripParens(a.name)):plural(ids.length,'account')}</span></button>`;
}
// Drag or hover the way up: how much that height is, and when this pace gets there.
function bindClimbRead(){
  const map=el('climbMap'),tip=el('climbTip'),mark=el('climbRead');let x0=0,moved=false,down=false;
  const off=()=>{down=false;mark.hidden=true;tip.classList.remove('show');};
  const read=e=>{
    const g=state.goals.find(x=>x.id===climb.id);if(!g)return;
    const r=map.getBoundingClientRect(),f=climbShare(Math.min(CLIMB_TOP[0],(e.clientX-r.left)/r.width*1000)),pt=climbPoint(f),at=num(g.target)*f;
    const p=goalProjection(g.target,g.saved,g.monthly,null),m=p&&p.monthly?Math.ceil((at-num(g.saved))/p.monthly):0,d=new Date();
    const when=at<=num(g.saved)?'Already climbed':m?`${fmtMonthYear(new Date(d.getFullYear(),d.getMonth()+m,1))}, in ${plural(m,'month')}`:fmt(at-num(g.saved))+' from here';
    mark.hidden=false;mark.style.transform=climbAt(pt);
    tip.innerHTML=`<div class="tip-val">${esc(fmt(at))}</div><div class="tip-date">${esc(when)}</div>`;
    const w=tip.offsetWidth/2+8;
    tip.style.left=Math.max(w,Math.min(r.width-w,pt[0]/1000*r.width))+'px';tip.style.top=Math.max(-40,pt[1]/1000*r.height-74)+'px';
    tip.classList.add('show');
  };
  map.addEventListener('pointerdown',e=>{down=true;moved=false;x0=e.clientX;});
  map.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'&&!down)return;
    if(down&&Math.abs(e.clientX-x0)>6)moved=true;
    if(moved||e.pointerType==='mouse')read(e);
  });
  ['pointerup','pointercancel','pointerleave'].forEach(n=>map.addEventListener(n,e=>{if(n!=='pointerup'||e.pointerType!=='mouse')off();else down=false;}));
  // A drag along the slope is not a page swipe.
  map.addEventListener('touchend',e=>{if(moved)e.stopPropagation();},{passive:true});
  map.addEventListener('click',()=>{if(!moved)openGoalDetail(climb.id);});
}
function climbEmpty(){
  return `<article class="climb panel empty">
    ${climbRange()}
    <div class="climb-copy"><h2>Pick something to save for</h2><p>A trip, a laptop, an emergency fund. Give it a target and a date, and this shows how far up you are and whether you get there.</p>
    <button class="empty-cta" onclick="openAddGoal()">Add a goal</button></div>
    <div class="climb-map">${climbLand()}${climbSvg('going',`<path class="way" d="${CLIMB_WAY}"/>`)}
      <span class="climb-mark" style="transform:${climbAt(CLIMB_TOP)}">${CLIMB_FLAG}</span></div>
  </article>`;
}
const GOAL_LINK='<svg class="linked" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" role="img" aria-label="Follows a savings account"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>';
function renderGoals(){
  const all=state.goals,ordered=goalOrder(all),sum=k=>all.reduce((s,g)=>s+num(g[k]),0);
  const left=all.reduce((s,g)=>s+Math.max(0,num(g.target)-num(g.saved)),0);
  el('goalAddBtn').hidden=!all.length;
  el('goalSum').hidden=all.length<2;
  el('goalSum').innerHTML=`<b class="num">${esc(fmt(sum('saved')))}</b> saved of ${esc(fmt(sum('target')))}, ${esc(fmt(left))} to go`;
  el('goalListCard').hidden=all.length<2;
  el('planGrid').classList.toggle('solo',all.length<2);el('planGrid').classList.toggle('fresh',all.length<2&&!habits().length);
  renderClimb(ordered[0]);
  if(all.length<2)return;
  const list=el('goalsList'),rows=goalQuery?ordered.filter(g=>g.name.toLowerCase().includes(goalQuery)):ordered.slice(1);
  el('goalListTitle').textContent=goalQuery?plural(rows.length,'match','matches'):'Other goals';
  list.innerHTML=rows.length?rows.map(goalRow).join(''):`<div class="empty-state"><p>No goal is called “${esc(goalQuery)}”.</p></div>`;
  attachContextMenu(list,'.goal-row',openGoalContextMenu);
}
function goalRow(g){
  const s=goalStanding(g);
  return `<div class="goal-row${goalDone(g)?' done':''}" role="button" tabindex="0" data-goal-id="${esc(g.id)}" style="--c:${goalHex(g)}" onclick="openGoalDetail('${jsAttr(g.id)}')">
    <span class="ico">${svgIcon(g.icon||'target',20)}</span>
    <span class="goal-main"><span class="goal-name"><span>${esc(g.name)}</span>${goalLinkedIds(g).length?GOAL_LINK:''}</span><span class="goal-sub">${esc(g.date?formatDate(g.date):'No date')}${isPendingSync('goals',g.id)?pendingBadge():''}</span></span>
    <span class="goal-way"><span>${miniClimb(g)}<b>${goalPctText(g)}</b></span><span class="goal-sub num">${esc(fmt(g.saved))} of ${esc(fmt(g.target))}</span></span>
    <span class="goal-word">${goalMark(s.tone)}<span>${esc(s.row)}</span></span></div>`;
}
function onGoalSearch(){goalQuery=el('goalSearch').value.trim().toLowerCase();renderGoals();}
function toggleGoalSearch(){
  const row=el('goalFindRow'),open=row.hidden,btn=el('goalFindBtn');row.hidden=!open;
  btn.setAttribute('aria-expanded',open);haptic('tap');
  if(open)el('goalSearch').focus();else if(goalQuery){el('goalSearch').value='';onGoalSearch();}
}
function cycleGoalSort(){
  goalSort=GOAL_SORTS[(GOAL_SORTS.indexOf(goalSort)+1)%GOAL_SORTS.length];
  state.settings.goalSort=goalSort;saveState();el('goalSortLbl').textContent=GOAL_SORT_LBL[goalSort];haptic('tap');renderGoals();
}

// ACTION MENU for a held or right-clicked row. A deleting row waits for the sheet to leave.
const PLAN_ICONS={edit:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',add:'<path d="M12 5v14M5 12h14"/>',run:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  pause:'<path d="M9 5v14M15 5v14"/>',play:'<path d="M7 4.5v15l12-7.5z"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>'};
const planIcon=(k,n)=>`<svg viewBox="0 0 24 24" width="${n||20}" height="${n||20}" fill="none" stroke="currentColor" aria-hidden="true">${PLAN_ICONS[k]}</svg>`;
function openPlanMenu(icon,color,name,sub,rows){
  el('ctxHeader').innerHTML=`<span class="ico" style="--c:${esc(color)}">${icon}</span><div class="ctx-header-text"><div class="ctx-header-name">${esc(name)}</div><div class="ctx-header-sub">${esc(sub)}</div></div>`;
  el('ctxList').innerHTML=rows.map(r=>`<button class="ctx-item${r.danger?' danger':''}">${planIcon(r.ico)}<span>${r.label}</span></button>`).join('');
  el('ctxList').querySelectorAll('.ctx-item').forEach((b,i)=>b.addEventListener('click',()=>{const r=rows[i];closeModal('assetCtxModal',!r.danger);setTimeout(r.go,r.danger?200:0);}));
  openModal('assetCtxModal');
}
function openGoalContextMenu(row){
  const id=row.dataset.goalId,g=state.goals.find(x=>x.id===id);if(!g)return;
  const rows=[{ico:'edit',label:'Edit goal',go:()=>openGoalDetail(id)},{ico:'trash',label:'Delete goal',danger:true,go:()=>removeGoal(id)}];
  if(!goalLinkedIds(g).length)rows.unshift({ico:'add',label:'Add money',go:()=>openGoalAdd(id)});
  openPlanMenu(svgIcon(g.icon||'target',20),goalHex(g),g.name,`${goalPctText(g)}, ${fmt(g.saved)} of ${fmt(g.target)}`,rows);
}
async function removeGoal(id){
  const g=state.goals.find(x=>x.id===id);if(!g)return false;
  if(!await askConfirm({title:'Delete goal?',message:'“'+g.name+'” will be removed. Any linked accounts stay exactly as they are.',confirmText:'Delete goal'}))return false;
  withUndo(stripParens(g.name)+' deleted',['goals'],()=>{state.goals=state.goals.filter(x=>x.id!==id);});
  saveState();renderAll();haptic('tap');return true;
}
async function deleteGoal(){if(editingGoalId&&await removeGoal(editingGoalId))closeModal('addGoalModal');}

// GOAL SHEET
const GOAL_MONEY=['goalTarget','goalSaved','goalMonthly'];
function setGoalDate(months){el('goalDate').value=monthsAheadISO(months);syncGoalQuickBtns();renderGoalProjection();haptic('tap');}
function syncGoalQuickBtns(){
  const v=el('goalDate').value;
  Object.keys(GOAL_QUICK).forEach(m=>{const on=!!v&&v===monthsAheadISO(+m),b=el(GOAL_QUICK[m]);b.classList.toggle('active',on);b.setAttribute('aria-pressed',on);});
}
function goalSheetMode(adding){el('goalForm').hidden=adding;el('goalAdd').hidden=!adding;el('goalForm').closest('.modal-sheet').classList.toggle('goal-wide',!adding);}
function openGoalSheet(g){
  goalSheetMode(false);
  editingGoalId=g?g.id:null;selectedGoalIcon=g&&g.icon||'target';selGoalColor=g&&g.colorTheme||'acc';goalLinkedAssetIds=g?goalLinkedIds(g).slice():[];
  el('addGoalTitle').textContent=g?'Edit goal':'New goal';el('saveGoalBtn').textContent=g?'Save changes':'Add goal';el('deleteGoalBtn').hidden=!g;
  resetMoneyCcy(GOAL_MONEY);GOAL_MONEY.forEach(id=>bindMoneyCcy(id,id+'CcyWrap',renderGoalProjection));
  el('goalName').value=g?g.name:'';el('goalDate').value=g&&g.date||'';
  setMoneyField('goalTarget',g?g.target:0);setMoneyField('goalSaved',g?g.saved:0);setMoneyField('goalMonthly',g?g.monthly:0);
  syncGoalQuickBtns();updateCurrLabels();renderGoalIconGrid();renderGoalColors();syncGoalLinkUI();renderGoalProjection();openModal('addGoalModal');
}
function openAddGoal(){openGoalSheet(null);}
function openGoalDetail(id){const g=state.goals.find(x=>x.id===id);if(g)openGoalSheet(g);}
// Adding money: one amount, and where it puts you.
function openGoalAdd(id){
  const g=state.goals.find(x=>x.id===id);if(!g)return;
  editingGoalId=id;goalSheetMode(true);el('addGoalTitle').textContent='Add money';
  el('goalAddHead').innerHTML=`<span class="ico" style="--c:${goalHex(g)}">${svgIcon(g.icon||'target',20)}</span><span class="pick-txt"><span class="pick-name">${esc(g.name)}</span><span class="opt-sub">${esc(fmt(g.saved))} of ${esc(fmt(g.target))}</span></span>`;
  resetMoneyCcy(['goalAddAmt']);bindMoneyCcy('goalAddAmt','goalAddAmtCcyWrap',syncGoalAdd);setMoneyField('goalAddAmt',0);
  const left=num(g.target)-num(g.saved),m=num(g.monthly);
  el('goalAddChips').innerHTML=(m>0&&m<left?`<button type="button" class="preset-btn" onclick="setGoalAdd(${m})">This month, ${esc(fmt(m))}</button>`:'')
    +[1000,5000,10000,50000].map(n=>`<button type="button" class="preset-btn" onclick="setGoalAdd((moneyBase('goalAddAmt')||0)+${n})">+${n/1000}K</button>`).join('')
    +(left>0?`<button type="button" class="preset-btn" onclick="setGoalAdd(${left})">All that is left</button>`:'');
  syncGoalAdd();openModal('addGoalModal');setTimeout(()=>el('goalAddAmt').focus({preventScroll:true}),280);
}
function setGoalAdd(v){setMoneyField('goalAddAmt',v);haptic('tap');syncGoalAdd();}
function syncGoalAdd(){
  const g=state.goals.find(x=>x.id===editingGoalId);if(!g)return;
  const add=Math.max(0,moneyBase('goalAddAmt')||0),after={...g,saved:num(g.saved)+add},left=num(g.target)-after.saved;
  el('goalAddLine').innerHTML=`<span class="gone" style="transform:scaleX(${(goalPct(g)/100).toFixed(4)})"></span><span class="more" style="transform:scaleX(${(goalPct(after)/100).toFixed(4)})"></span>`;
  el('goalAddWords').innerHTML=goalDone(after)?goalMark('done')+'That reaches the peak':esc(`${add?'That makes ':''}${goalPctText(after)}${add?'':' so far'}, ${fmt(left)} to go`);
}
function saveGoalAdd(){
  const g=state.goals.find(x=>x.id===editingGoalId),add=moneyBase('goalAddAmt');if(!g)return;
  if(!(Math.round(add*100)>0)){scrollToAndPulse('goalAddAmt','goalAddAmt');toast(add<0?'Amount cannot be negative':'Enter an amount','error');return;}
  closeModal('addGoalModal');
  withUndo(`${fmt(add)} added to ${stripParens(g.name)}`,['goals'],()=>{state.goals=state.goals.map(x=>x===g?{...g,saved:num(g.saved)+add}:x);});
  const reached=goalDone(state.goals.find(x=>x.id===g.id))&&!completedGoals.has(g.id);
  if(reached){completedGoals.add(g.id);fireConfetti();}
  saveState();renderAll();haptic('success');
}
function liquidityAssetOptions(){return state.assets.filter(a=>a.category==='liquidity').map(a=>({value:a.id,label:a.name,sub:fmt(getAssetCurrentValue(a))}));}
function syncGoalLinkUI(){
  const opts=liquidityAssetOptions();
  goalLinkedAssetIds=goalLinkedAssetIds.filter(id=>opts.some(o=>o.value===id));
  const on=goalLinkedAssetIds.length>0,t=el('goalLinkToggle');
  t.classList.toggle('on',on);t.setAttribute('aria-checked',on);
  el('goalSaved').readOnly=on;el('goalPresetsRow').hidden=on;el('goalLinkPicker').hidden=!on;
  el('goalLinkHint').textContent=!opts.length?'Add a bank, wallet or cash asset first, then a goal can follow its balance':on?'Saved is the total of the ticked accounts and updates by itself':'Saved then follows that balance by itself';
  el('goalLinkPicker').innerHTML=opts.map(o=>`<label class="opt-pick"><input type="checkbox" ${goalLinkedAssetIds.includes(o.value)?'checked':''} onchange="toggleGoalAsset('${jsAttr(o.value)}',this.checked)"/><span>${esc(o.label)}</span><span class="num">${esc(o.sub)}</span></label>`).join('');
  if(on)setMoneyField('goalSaved',goalLinkedAssetIds.reduce((s,id)=>s+getAssetCurrentValue(state.assets.find(a=>a.id===id)),0));
}
function toggleGoalAsset(id,on){
  goalLinkedAssetIds=goalLinkedAssetIds.filter(x=>x!==id);if(on)goalLinkedAssetIds.push(id);
  haptic('tap');syncGoalLinkUI();renderGoalProjection();
}
function toggleGoalLink(){
  const opts=liquidityAssetOptions();
  if(!opts.length){toast('Add a bank, wallet or cash asset first','error');return;}
  goalLinkedAssetIds=goalLinkedAssetIds.length?[]:[opts[0].value];
  haptic('tap');syncGoalLinkUI();renderGoalProjection();
}
async function saveGoal(){
  const bad=(id,msg)=>{scrollToAndPulse(id,id);toast(msg,'error');};
  const name=el('goalName').value.trim();if(!name){bad('goalName','Enter a goal name');return;}
  const target=moneyBase('goalTarget')||0,saved=moneyBase('goalSaved')||0,monthly=moneyBase('goalMonthly');
  if(target<0||saved<0){bad(target<0?'goalTarget':'goalSaved','Negative values are not allowed');return;}
  if(Math.round(target*100)<=0){bad('goalTarget','Enter a target amount');return;}
  if(!editingGoalId&&state.goals.some(g=>g.name.toLowerCase()===name.toLowerCase())
    &&!await askConfirm({title:'Goal name already used',message:'You already have a goal called “'+name+'”. Create a second one with the same name?',confirmText:'Create anyway',danger:false}))return;
  const goal={id:editingGoalId||uid(),name,icon:selectedGoalIcon,colorTheme:selGoalColor,target,saved,date:el('goalDate').value||null,
    monthly:monthly>0?monthly:null,linkedAssetIds:goalLinkedAssetIds.slice(),linkedAssetId:goalLinkedAssetIds[0]||null};
  // Merged, so fields this sheet does not know survive.
  const i=state.goals.findIndex(g=>g.id===goal.id),reached=goalDone(goal)&&!completedGoals.has(goal.id);
  if(i>=0)state.goals[i]=Object.assign({},state.goals[i],goal);else state.goals.push(goal);
  if(goalDone(goal))completedGoals.add(goal.id);else completedGoals.delete(goal.id);
  saveState();closeModal('addGoalModal');renderAll();haptic('success');
  toast(reached?'Goal reached':editingGoalId?'Goal updated':'Goal added','success');
  if(reached)fireConfetti();
}

// GOAL PROJECTION
// Whether the monthly contribution reaches the target by the date, and by how much it misses.
function goalProjection(target,saved,monthly,dateStr){
  const t=num(target),s=num(saved),m=num(monthly);
  if(t<=0)return null;
  const remaining=Math.max(0,t-s);
  if(remaining<=0)return {done:true,target:t,saved:s};
  if(m<=0&&!dateStr)return null;
  const now=new Date();
  let monthsLeft=null,due=dateStr?parseDay(dateStr):null;
  if(due&&isNaN(due))due=null;
  if(due)monthsLeft=(due.getFullYear()-now.getFullYear())*12+due.getMonth()-now.getMonth()-(due.getDate()>=now.getDate()?0:1);
  const out={done:false,target:t,saved:s,monthly:m,remaining,due,monthsLeft,overdue:monthsLeft!==null&&monthsLeft<0};
  // What it takes each month to land exactly on the date.
  if(monthsLeft!==null)out.needPerMonth=monthsLeft>0?remaining/monthsLeft:remaining;
  if(m>0){
    out.monthsToTarget=Math.ceil(remaining/m);
    // The day is clamped, so 31 Jan + 1 month is in February.
    const y=now.getFullYear(),mo=now.getMonth()+out.monthsToTarget;
    out.reachDate=new Date(y,mo,Math.min(now.getDate(),new Date(y,mo+1,0).getDate()));
    if(monthsLeft!==null){
      out.projectedByDue=s+m*Math.max(0,monthsLeft);
      out.shortfall=Math.max(0,t-out.projectedByDue);
      out.onTrack=out.shortfall<=.005;
      out.monthsEarly=out.onTrack?Math.max(0,monthsLeft-out.monthsToTarget):0;
    }
  }
  return out;
}
function fmtMonthYear(d){return d instanceof Date&&!isNaN(d)?d.toLocaleDateString(dfLocale(),{month:'short',year:'numeric'}):'-';}
function renderGoalProjection(){
  const host=el('goalProjection'),p=goalProjection(moneyBase('goalTarget')||0,moneyBase('goalSaved')||0,moneyBase('goalMonthly')||0,el('goalDate').value||null);
  host.hidden=!p||p.done;if(host.hidden)return;
  const m=fmt(p.monthly),need=fmt(p.needPerMonth),t=fmt(p.target);
  const [tone,word,line]=
    p.overdue?['off','Past its date',`The date has gone. Move it, or put in ${fmt(p.remaining)} to finish.`]
    :p.onTrack?['on','On track',`At ${m} a month you reach ${t} in ${fmtMonthYear(p.reachDate)}${p.monthsEarly?', '+plural(p.monthsEarly,'month')+' early':''}.`]
    :p.onTrack===false?['off',fmt(p.shortfall)+' short',`At ${m} a month you have ${fmt(p.projectedByDue)} by ${fmtMonthYear(p.due)}. ${need} a month closes the gap.`]
    :p.needPerMonth!=null?['',need+' a month',`That is what reaches ${t} by ${fmtMonthYear(p.due)}.`]
    :['','There in '+fmtMonthYear(p.reachDate),`At ${m} a month, ${plural(p.monthsToTarget,'month')} from now.`];
  el('gpVerdict').innerHTML=goalMark(tone)+esc(word);el('gpLine').textContent=line;
  const facts=[['Still needed',fmt(p.remaining)]];
  if(p.needPerMonth!=null)facts.push(['Needed a month',need]);
  if(p.monthsToTarget!=null)facts.push(['At this rate',plural(p.monthsToTarget,'month')]);
  el('gpStats').innerHTML=facts.map(([l,v])=>`<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join('')
    +(p.needPerMonth!=null&&!p.onTrack&&!p.overdue?'<button type="button" class="link-btn" onclick="useGoalNeed()">Use this amount</button>':'');
  drawGoalPlan(p);
}
// Fill in the monthly amount that lands on the date, rounded up to a whole unit.
function useGoalNeed(){
  const p=goalProjection(moneyBase('goalTarget')||0,moneyBase('goalSaved')||0,0,el('goalDate').value||null),r=moneyRate('goalMonthly');
  if(!p||!p.needPerMonth)return;
  setMoneyField('goalMonthly',Math.ceil(p.needPerMonth*r-1e-6)/r);haptic('tap');renderGoalProjection();
}
// Saved, month by month, against the target.
function drawGoalPlan(p){
  const host=el('goalProjChart'),span=Math.max(1,Math.min(120,Math.max(p.monthsLeft||0,p.monthsToTarget||0)+1));
  const at=i=>Math.min(p.target,p.saved+p.monthly*i),end=Math.min(span,p.monthsToTarget||span);
  const X=i=>i/span*100,Y=v=>94-v/p.target*76,now=new Date(),month=i=>new Date(now.getFullYear(),now.getMonth()+i,1);
  const line=`M0 ${Y(p.saved)}L${X(p.monthly?(p.target-p.saved)/p.monthly>span?span:(p.target-p.saved)/p.monthly:span)} ${Y(at(p.monthly?span:0))}`;
  const due=p.monthsLeft>0?p.monthsLeft:null,gap=due&&p.onTrack===false;
  host.innerHTML=`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${line}V94H0Z"/><path class="target" d="M0 ${Y(p.target)}H100"/><path class="base" d="M0 94H100"/>`
    +(due?`<path class="due" d="M${X(due)} ${Y(p.target)}V94"/>`:'')+(gap?`<path class="gap" d="M${X(due)} ${Y(p.target)}V${Y(at(due))}"/>`:'')+`<path class="saved" d="${line}"/></svg>`
    +`<span class="gp-tag" style="top:${Y(p.target)}%">Target ${esc(fmt(p.target))}</span>`
    +(p.monthly?`<i style="left:${X(gap?due:end)}%;top:${Y(at(gap?due:end))}%"></i>`:'')
    +`<span class="gp-x">Now</span>${due?`<span class="gp-x" style="left:${X(due)}%">${fmtMonthYear(p.due)}</span>`:`<span class="gp-x" style="left:${X(end)}%">${fmtMonthYear(month(end))}</span>`}`
    +'<div class="chart-tooltip"></div><u></u>';
  const tip=host.querySelector('.chart-tooltip'),hair=host.lastChild;
  host.onpointermove=host.onpointerdown=e=>{
    const r=host.getBoundingClientRect(),i=Math.max(0,Math.min(span,Math.round((e.clientX-r.left)/r.width*span))),v=at(i);
    tip.innerHTML=`<div class="tip-val">${esc(fmt(v))}</div><div class="tip-date">${fmtMonthYear(month(i))}${v>=p.target?', target reached':', '+esc(fmt(p.target-v))+' to go'}</div>`;
    const w=tip.offsetWidth/2,x=X(i)/100*r.width;
    tip.style.left=Math.max(w,Math.min(r.width-w,x))+'px';hair.style.transform=`translateX(${x}px)`;host.classList.add('on');tip.classList.add('show');
  };
  host.onpointerleave=host.onpointercancel=()=>{host.classList.remove('on');tip.classList.remove('show');};
}

// RECURRING
function freqDays(freq){return{daily:1,weekly:7,monthly:30,quarterly:91,yearly:365}[freq]||30;}
const FREQ_LABELS={daily:'Daily',weekly:'Weekly',monthly:'Monthly',quarterly:'Quarterly',yearly:'Yearly'};
// Imported rules may have no frequency.
function freqLabel(f){return FREQ_LABELS[f]||'Monthly';}
// invest = money put to work, bill = money spent. Older rules have no kind and are investments.
function recurKind(r){return r&&r.kind==='bill'?'bill':'invest';}
const recurDue=r=>String(r.nextDue||r.start||'').slice(0,10);
// '24 Dec, in 2 days'. Later than a fortnight, the date says enough.
function recurWhen(due){
  const d=parseDay(due);if(isNaN(d))return 'No date';
  const n=Math.round((d-parseDay(todayStr()))/864e5);
  if(n<=0)return n?plural(-n,'day')+' late':'Due today';
  const day=d.toLocaleDateString(dfLocale(),{day:'numeric',month:'short',...(n>300?{year:'numeric'}:{})});
  return n===1?day+', tomorrow':n<=14?`${day}, in ${n} days`:day;
}
const RECUR_GROUPS=[['bill','Bills'],['invest','Investing']];
function renderRecurs(){
  const list=el('recurList'),today=todayStr();
  if(!state.recurs.length){
    list.innerHTML='<div class="empty-state"><h3>Nothing repeats yet</h3><p>Rent, internet, a monthly SIP. Add it once and each cycle records itself.</p><button class="pill-btn" onclick="openAddRecur()">Add the first one</button></div>';return;}
  const waiting=r=>r.active===false?2:recurDue(r)<=today?0:1;
  list.innerHTML=RECUR_GROUPS.map(([kind,label])=>{
    const rows=state.recurs.filter(r=>recurKind(r)===kind).sort((a,b)=>waiting(a)-waiting(b)||recurDue(a).localeCompare(recurDue(b)));
    if(!rows.length)return '';
    const month=rows.filter(r=>r.active!==false).reduce((s,r)=>s+num(r.amount)*30/freqDays(r.freq),0);
    return `<div class="recur-group"><div class="recur-head"><h3>${label}</h3><span>${month?`About <b class="num">${esc(fmt(month))}</b> a month`:'All paused'}</span></div>${rows.map(r=>recurRow(r,today)).join('')}</div>`;
  }).join('');
  attachContextMenu(list,'.recur-row',openRecurContextMenu);
}
function recurLook(r){
  if(recurKind(r)==='bill'){const c=spendCat(r.spendCat);return {ico:svgIcon(c.icon||'receipt',20),color:c.color||'var(--c-other)',label:c.label};}
  const t=ASSET_TYPES.find(x=>x.id===r.category)||ASSET_TYPES[5],coin=r.category==='crypto'&&r.coinName;
  return {ico:r.coinImage?`<img src="${esc(r.coinImage)}" alt="" onerror="this.outerHTML=svgIcon('coins',20)"/>`:t.svg||svgIcon('coins',20),color:`var(--c-${t.id})`,label:coin||t.label};
}
function recurRow(r,today){
  const L=recurLook(r),paused=r.active===false,due=!paused&&recurDue(r)<=today;
  const same=String(r.name||'').trim().toLowerCase()===String(L.label||'').toLowerCase();
  return `<div class="tx-item recur-row${paused?' paused':''}${due?' due':''}" role="button" tabindex="0" data-recur-id="${esc(r.id)}" onclick="openEditRecur('${jsAttr(r.id)}')">
    <span class="ico" style="--c:${esc(L.color)}">${L.ico}</span>
    <div class="tx-info"><div class="tx-name">${esc(r.name)}</div><div class="tx-date">${paused?'Paused':`<span class="recur-when">${esc(recurWhen(recurDue(r)))}</span>`}${same?'':' · '+esc(L.label)}${isPendingSync('recurs',r.id)?pendingBadge():''}</div></div>
    <div class="tx-vals"><div class="tx-amount">${esc(fmt(r.amount))}</div><div class="tx-type">${esc(freqLabel(r.freq))}</div></div>
    ${due?`<button class="bill-run" onclick="event.stopPropagation();runRecurNow('${jsAttr(r.id)}')">Record</button>`:''}</div>`;
}
function openRecurContextMenu(row){
  const id=row.dataset.recurId,r=state.recurs.find(x=>x.id===id);if(!r)return;
  const paused=r.active===false,L=recurLook(r);
  const rows=[{ico:'edit',label:'Edit',go:()=>openEditRecur(id)},{ico:paused?'play':'pause',label:paused?'Resume':'Pause',go:()=>quickToggleRecur(id)},
    {ico:'trash',label:'Delete',danger:true,go:()=>removeRecur(id)}];
  if(!paused)rows.unshift({ico:'run',label:'Record this cycle now',go:()=>runRecurNow(id)});
  openPlanMenu(L.ico,L.color,r.name,`${fmt(r.amount)}, ${freqLabel(r.freq).toLowerCase()}`,rows);
}
function quickToggleRecur(id){
  const r=state.recurs.find(x=>x.id===id);if(!r)return;
  r.active=r.active===false;saveState();renderAll();haptic('tap');toast(r.active?r.name+' resumed':r.name+' paused','success');
}
async function removeRecur(id){
  const r=state.recurs.find(x=>x.id===id);if(!r)return false;const bill=recurKind(r)==='bill';
  if(!await askConfirm({title:bill?'Delete recurring bill?':'Delete recurring investment?',confirmText:'Delete',
    message:'“'+r.name+'” will stop running. '+(bill?'Expenses it already recorded are kept.':'Investments it already made are kept.')}))return false;
  withUndo(stripParens(r.name)+' deleted',['recurs'],()=>{state.recurs=state.recurs.filter(x=>x.id!==id);});
  saveState();renderAll();haptic('tap');return true;
}
async function deleteRecur(){if(editingRecurId&&await removeRecur(editingRecurId))closeModal('addRecurModal');}

// RECURRING SHEET
let recurKindValue='bill',recurSpendCat='bills',recurAccountChoice=null;
const RECUR_NOTES={
  bill:'Each cycle adds an expense in this category, so it counts in your spending and budget. Pick an account and the money leaves that balance too.',
  invest:'Each cycle runs on its day, or the next time you open the app. With a coin set it buys at the live price. Anything else is added to a cash entry with this name.'};
function setRecurKind(k){
  const bill=k==='bill';recurKindValue=bill?'bill':'invest';
  [['recurKindBill',bill],['recurKindInvest',!bill]].forEach(([id,on])=>{el(id).classList.toggle('on',on);el(id).setAttribute('aria-selected',on);});
  el('recurCatRow').hidden=bill;el('recurSpendCatRow').hidden=el('recurAccountRow').hidden=!bill;
  el('recurCryptoRow').hidden=bill||recurCatValue!=='crypto';
  el('recurHint').textContent=RECUR_NOTES[recurKindValue];
  el('recurName').placeholder=bill?'Rent, internet, Netflix':'Monthly SIP, weekly Bitcoin';
  const what=bill?'bill':'investment';
  el('addRecurTitle').textContent=(editingRecurId?'Edit recurring ':'New recurring ')+what;
  el('saveRecurBtn').textContent=editingRecurId?'Save changes':'Add '+what;
  if(bill){buildRecurSpendCatSelect();buildRecurAccountSelect();}
  haptic('tap');
}
function buildRecurSpendCatSelect(){
  if(!SPEND_CATS.some(c=>c.id===recurSpendCat))recurSpendCat=SPEND_CATS[0].id;
  buildCustomSelect('recurSpendCatWrap',SPEND_CATS.map(c=>({value:c.id,label:c.label})),recurSpendCat,v=>{recurSpendCat=v;});
}
function buildRecurAccountSelect(){
  const opts=[{value:CASH_NONE,label:'Not from an account'}].concat(state.assets.filter(a=>a.category==='liquidity').map(a=>({value:a.id,label:a.name})));
  if(!opts.some(o=>o.value===recurAccountChoice))recurAccountChoice=CASH_NONE;
  buildCustomSelect('recurAccountWrap',opts,recurAccountChoice,v=>{recurAccountChoice=v;});
}
function recurCoinHint(){
  const h=el('recurCryptoHint');h.hidden=!recurCoinName;
  h.textContent=recurCoinName?`Buys ${recurCoinName} at the live price each cycle`:'';
}
function recurCatWrapChange(v){
  recurCatValue=v;el('recurCryptoRow').hidden=v!=='crypto';
  if(v!=='crypto'){recurCoinId=recurCoinName=recurCoinImage=null;el('recurCryptoSearch').value='';recurCoinHint();}
}
function openRecurSheet(r,kind){
  editingRecurId=r?r.id:null;recurActiveVal=!r||r.active!==false;
  recurCoinId=r&&r.coinId||null;recurCoinName=r&&r.coinName||null;recurCoinImage=r&&r.coinImage||null;
  recurFreqValue=r&&r.freq||'monthly';recurCatValue=r&&r.category||'crypto';
  recurSpendCat=r&&r.spendCat||'bills';recurAccountChoice=r?r.account||CASH_NONE:defaultSpendAccount();
  el('deleteRecurBtn').hidden=el('recurActs').hidden=!r;syncRecurActive();
  resetMoneyCcy(['recurAmount']);bindMoneyCcy('recurAmount','recurAmountCcyWrap');updateCurrLabels();
  el('recurName').value=r?r.name:'';setMoneyField('recurAmount',r?r.amount:0);el('recurStart').value=r?r.start||'':todayStr();
  el('recurCryptoSearch').value=recurCoinName||'';el('recurCryptoSuggestions').style.display='none';recurCoinHint();
  buildCustomSelect('recurFreqWrap',Object.keys(FREQ_LABELS).map(f=>({value:f,label:FREQ_LABELS[f]})),recurFreqValue,v=>{recurFreqValue=v;});
  buildCustomSelect('recurCatWrap',ASSET_TYPES.map(t=>({value:t.id,label:t.label})),recurCatValue,recurCatWrapChange);
  setRecurKind(kind);openModal('addRecurModal');
}
function openAddRecur(kind){openRecurSheet(null,kind==='invest'?'invest':'bill');}
function openEditRecur(id){const r=state.recurs.find(x=>x.id===id);if(r)openRecurSheet(r,recurKind(r));}
let recurSearchTimeout=null;
function onRecurCryptoSearch(){
  clearTimeout(recurSearchTimeout);
  const box=el('recurCryptoSuggestions'),q=el('recurCryptoSearch').value.trim();
  if(!q){box.style.display='none';recurCoinId=recurCoinName=recurCoinImage=null;recurCoinHint();return;}
  recurSearchTimeout=setTimeout(async()=>{
    const res=await searchCryptoWithImages(q);box.style.display=res.length?'block':'none';
    box.innerHTML=res.map(c=>`<div class="coin-sug-item" role="button" tabindex="0">${c.image?`<img class="coin-sug-img" src="${esc(proxyImg(c.image))}" alt="" onerror="this.style.display='none'" loading="lazy"/>`:'<div class="coin-sug-img"></div>'}<div><div class="coin-sug-name">${esc(c.name)}</div><div class="coin-sug-sym">${esc((c.symbol||'').toUpperCase())}</div></div></div>`).join('');
    box.querySelectorAll('.coin-sug-item').forEach((n,i)=>n.addEventListener('click',()=>selectRecurCoin(res[i].id,res[i].name||'',proxyImg(res[i].image||''))));
  },350);
}
function selectRecurCoin(id,name,img){
  recurCoinId=id;recurCoinName=name;recurCoinImage=img;
  el('recurCryptoSearch').value=name;el('recurCryptoSuggestions').style.display='none';recurCoinHint();
}
function syncRecurActive(){el('recurActiveToggle').innerHTML=recurActiveVal?planIcon('pause',18)+'Pause':planIcon('play',18)+'Resume';}
function toggleRecurActive(){recurActiveVal=!recurActiveVal;quickToggleRecur(editingRecurId);syncRecurActive();}
function recurRunFromSheet(){const id=editingRecurId;closeModal('addRecurModal');runRecurNow(id);}
function saveRecur(){
  const bad=(id,msg)=>{scrollToAndPulse(id,id);toast(msg,'error');};
  const name=el('recurName').value.trim(),typed=parseFloat(el('recurAmount').value)||0;
  if(!name){bad('recurName','Enter a name');return;}
  if(Math.round(typed*100)<=0){bad('recurAmount',typed<0?'Amount cannot be negative':'Enter an amount');return;}
  const bill=recurKindValue==='bill',coin=!bill&&recurCatValue==='crypto',start=el('recurStart').value||todayStr();
  const rule={name,amount:moneyBase('recurAmount'),freq:recurFreqValue,category:recurCatValue,start,
    kind:recurKindValue,spendCat:bill?recurSpendCat:null,account:bill&&recurAccountChoice!==CASH_NONE?recurAccountChoice:null,
    coinId:coin?recurCoinId:null,coinName:coin?recurCoinName:null,coinImage:coin?recurCoinImage:null,active:recurActiveVal};
  const r=editingRecurId&&state.recurs.find(x=>x.id===editingRecurId);
  if(editingRecurId&&!r)return;
  if(r){
    // A rule that has not run yet follows its new first date.
    if(!r.runCount&&r.start!==start)r.nextDue=start;
    Object.assign(r,rule);
  }else state.recurs.push({id:uid(),...rule,nextDue:start,runCount:0});
  saveState();closeModal('addRecurModal');renderAll();haptic('success');
  toast(`Recurring ${bill?'bill':'investment'} ${r?'updated':'added'}`,'success');
}

// RUNNING WHAT IS DUE
// Months and years advance on the calendar, clamped to month end; `anchor` (the start date) keeps a 31st on the 31st.
function nextDueAfter(dateStr,freq,anchor){
  const d=new Date(String(dateStr||'').slice(0,10)+'T12:00:00');
  if(isNaN(d))return addDays(todayStr(),freqDays(freq));
  if(freq==='daily'||freq==='weekly'){d.setDate(d.getDate()+freqDays(freq));return dayKey(d);}
  const start=+String(anchor||'').slice(8,10),day=start>=1&&start<=31?Math.max(start,d.getDate()):d.getDate();
  d.setDate(1);d.setMonth(d.getMonth()+({quarterly:3,yearly:12}[freq]||1));
  d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));
  return dayKey(d);
}
async function runDueRecurs(silent){
  if(!state.recurs||!state.recurs.length)return;
  // Signed in and online: wait for this session's first pull, so a device with a stale
  // copy does not run an item another device already ran.
  if(navigator.onLine&&!window._firstPullDone&&hasStoredSession())return;
  // Due days parse as local noon, so the end of today includes today's run.
  const today=new Date();today.setHours(23,59,59,999);
  let ran=0,touchedAssets=false;
  for(const r of state.recurs){
    if(r.active===false)continue;
    if(!r.nextDue)r.nextDue=r.start||todayStr();
    // At most 24 catch-up runs, so a long-dormant rule does not flood the ledger.
    for(let guard=0;parseDay(r.nextDue)<=today&&guard<24;guard++,ran++){
      const dueIso=new Date(r.nextDue+'T12:00:00').toISOString();
      // Already recorded for this day, perhaps by another device: just move on.
      const done=[...(state.spends||[]),...(state.transactions||[])].some(x=>x&&x.recurId===r.id&&x.date&&dayKey(parseDay(x.date))===r.nextDue);
      if(!done){
        if(recurKind(r)==='bill')executeRecurBill(r,dueIso);
        else{await executeRecurOnce(r,dueIso);touchedAssets=true;}
        r.runCount=(r.runCount||0)+1;
      }
      r.nextDue=nextDueAfter(r.nextDue,r.freq,r.start);
    }
  }
  if(!ran)return;
  saveState();if(touchedAssets)trackPnLHistory();renderAll();
  if(!silent)toast(plural(ran,'recurring item')+' processed','success');
}
function hasStoredSession(){
  try{for(let i=0;i<localStorage.length;i++)if(/^sb-.+-auth-token$/.test(localStorage.key(i)||''))return true;}catch(e){}
  return false;
}
function runRecurNow(id){
  const r=state.recurs.find(x=>x.id===id);if(!r)return;
  executeRecurOnce(r).then(()=>{
    r.runCount=(r.runCount||0)+1;r.nextDue=nextDueAfter(r.nextDue||todayStr(),r.freq,r.start);
    saveState();trackPnLHistory();renderAll();haptic('success');toast('Recorded this cycle for '+r.name,'success');
  });
}
async function executeRecurOnce(r,whenIso){
  const amount=r.amount||0,when=whenIso||new Date().toISOString();if(amount<=0)return;
  if(recurKind(r)==='bill'){executeRecurBill(r,when);return;}
  if(r.category!=='crypto'||!r.coinId){logRecurAsCash(r,when);return;}
  let usd=livePrices[r.coinId]?.usd;
  if(usd==null)usd=await fetchCoinPrice(r.coinId);
  // No price: logged as cash, so the contribution is not lost.
  if(usd==null){logRecurAsCash(r,when);return;}
  const perUnit=usdToNpr(usd),qty=amount/perUnit;
  let a=state.assets.find(x=>x.category==='crypto'&&x.coinId===r.coinId);
  if(a){
    const total=(a.qty||0)+qty;
    a.buyPrice=((a.qty||0)*(a.buyPrice||0)+amount)/total;a.qty=total;
  }else{
    a={...RECUR_ASSET,id:uid(),category:'crypto',name:r.coinName||r.name,coinId:r.coinId,coinImage:r.coinImage,icon:'coins',qty,buyPrice:perUnit,date:todayStr(),notes:recurNote(r)};
    state.assets.push(a);
  }
  state.transactions.push({id:uid(),assetId:a.id,name:a.name,category:'crypto',icon:a.icon,coinImage:a.coinImage,amount,qty,perUnit,txType:'buy',recurId:r.id,date:when});
}
// Every field an asset carries, for holdings a rule creates.
const RECUR_ASSET={ticker:null,coinId:null,coinImage:null,commodityId:null,unit:null,isNepse:false,propertyType:null,liquidityType:null,qty:null,buyPrice:null,currentPrice:null,value:null,interest:null,maturity:null,date:null};
const recurNote=r=>'Auto-created by recurring investment "'+r.name+'"';
// A bill becomes a normal expense, shaped like saveSpend() output.
function executeRecurBill(r,whenIso){
  const amount=r.amount||0;if(amount<=0)return;
  const acct=r.account?state.assets.find(a=>a.id===r.account&&a.category==='liquidity'):null;
  const rec={id:uid(),kind:'expense',amount,category:SPEND_CATS.some(c=>c.id===r.spendCat)?r.spendCat:'bills',note:r.name||'Recurring bill',
    date:whenIso||new Date().toISOString(),account:acct?acct.id:null,linkId:acct?uid():null,recurId:r.id};
  (state.spends=state.spends||[]).push(rec);
  applySpendCash(rec);
}
function logRecurAsCash(r,when){
  const amount=r.amount||0;
  let a=state.assets.find(x=>x.category==='liquidity'&&x.name.toLowerCase()===r.name.toLowerCase());
  if(a){creditInterest(a);a.value=(a.value||0)+amount;}
  else{a={...RECUR_ASSET,id:uid(),category:'liquidity',name:r.name,liquidityType:'Recurring Contribution',icon:'banknote',value:amount,notes:recurNote(r)};state.assets.push(a);}
  state.transactions.push({id:uid(),assetId:a.id,name:r.name,category:'liquidity',icon:'banknote',coinImage:null,amount,qty:null,txType:'buy',recurId:r.id,date:when});
}

// LOCAL DAYS
function todayStr(){return dayKey(new Date());}
function addDays(dateStr,days){const d=parseDay(dateStr);d.setDate(d.getDate()+days);return dayKey(d);}
// Date inputs are local days; noon avoids timezone edges.
function dayToISO(v){const d=parseDay(v);return isNaN(d)?new Date().toISOString():d.toISOString();}
// 'YYYY-MM-DD' parses as local noon; full timestamps are left alone.
function parseDay(v){
  const s=String(v==null?'':v),m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim())||(/T00:00:00(\.000)?Z$/.test(s)&&/^(\d{4})-(\d{2})-(\d{2})T/.exec(s));
  return m?new Date(+m[1],+m[2]-1,+m[3],12):new Date(s);
}
