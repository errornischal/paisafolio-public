// CIRCLE: people you share with. A connection is two rows, one per person; both must say
// 'accepted' before anything is visible, and either side can end it. What each person shares
// is a separate row, written by the owner of the data, starting empty. The database enforces it.
const CIRCLE_SCOPES=[
  {k:'networth',label:'Net worth',sub:'One figure and how it has moved'},
  {k:'goals',label:'Goals',sub:'What you save for and how far you are'},
  {k:'habits',label:'Habits',sub:'What you keep up, day by day'},
];
const circleState={links:[],shares:[],people:{},loaded:false,busy:false,found:null,err:''};
const circleNow=()=>new Date().toISOString();
function circleId(){return supabaseUser&&supabaseUser.id;}
function circleReady(){return !!(sbClient&&circleId());}
const circleAccepted=(from,to)=>circleState.links.some(l=>l.user_id===from&&l.friend_id===to&&l.status==='accepted');
function circleStatus(id){
  const me=circleId(),mine=circleState.links.find(l=>l.user_id===me&&l.friend_id===id);
  if(mine&&mine.status==='blocked')return 'declined';
  const a=circleAccepted(me,id),b=circleAccepted(id,me);
  return a&&b?'friend':b?'incoming':a?'outgoing':'none';
}
function circlePeople(status){
  const me=circleId();
  return [...new Set(circleState.links.map(l=>l.user_id===me?l.friend_id:l.user_id))].filter(id=>circleStatus(id)===status);
}
const circleShare=(owner,viewer)=>circleState.shares.find(x=>x.owner_id===owner&&x.viewer_id===viewer);
const circleScopes=(owner,viewer)=>{const r=circleShare(owner,viewer);return r&&Array.isArray(r.scopes)?r.scopes:[];};
const circleScopesFor=id=>circleScopes(circleId(),id);
const circleTheirScopes=id=>circleScopes(id,circleId());
function circlePerson(id){return circleState.people[id]||{user_id:id,username:null,full_name:null};}
function circleName(id){const p=circlePerson(id);return p.full_name||(p.username?'@'+p.username:'Someone');}
function scopeWords(scopes){return CIRCLE_SCOPES.filter(s=>scopes.includes(s.k)).map(s=>s.label.toLowerCase()).join(', ');}
function circleErr(e){
  const m=String((e&&(e.message||e.error_description))||e||'');
  // Missing tables mean schema.sql has not been run again.
  if(/does not exist|schema cache|relation/i.test(m))return 'Circle is not set up on your database yet. Run schema.sql in Supabase and try again.';
  return isOfflineError(e)?'Could not reach the server. Check your connection and try again.':m||'Something went wrong. Try again.';
}

// LOADING
async function circleLoad(force){
  if(!circleReady()||circleState.loaded&&!force)return;
  circleState.busy=true;circleState.err='';
  try{
    const me=circleId();
    const [links,shares]=await Promise.all([
      sbClient.from('friendships').select('user_id,friend_id,status,updated_at').or('user_id.eq.'+me+',friend_id.eq.'+me),
      sbClient.from('portfolio_shares').select('owner_id,viewer_id,scopes').or('owner_id.eq.'+me+',viewer_id.eq.'+me),
    ]);
    if(links.error)throw links.error;
    circleState.links=links.data||[];
    // Older databases have no shares table; that reads as nothing shared.
    circleState.shares=shares.error?[]:shares.data||[];
    const ids=[...new Set(circleState.links.map(l=>l.user_id===me?l.friend_id:l.user_id))];
    if(ids.length){
      const {data,error}=await sbClient.from('public_profiles').select('user_id,username,full_name,avatar_url').in('user_id',ids);
      if(!error)(data||[]).forEach(p=>{circleState.people[p.user_id]=p;});
    }
    circleState.loaded=true;
  }catch(e){circleState.err=circleErr(e);}
  finally{circleState.busy=false;}
}
// One profile by its exact handle. Databases without find_profile() use the old view.
async function findProfile(handle){
  const r=await sbClient.rpc('find_profile',{handle});
  if(!r.error)return {data:(r.data||[])[0]||null,error:null};
  const v=await sbClient.from('public_profiles').select('user_id,username,full_name,avatar_url').eq('username',handle).limit(1);
  return {data:(v.data||[])[0]||null,error:v.error||null};
}
async function circleSearch(){
  const q=normalizeUsername(el('circleSearchInput').value);
  circleState.found=null;circleState.err='';
  if(!q||!circleReady()){renderCircle();return;}
  await withBusy(el('circleFindBtn'),'Finding\u2026',async()=>{
    try{
      const {data:hit,error}=await findProfile(q);
      if(error)throw error;
      if(!hit)circleState.err='Nobody uses @'+q;
      else if(hit.user_id===circleId())circleState.err='That is you';
      else{circleState.people[hit.user_id]=hit;circleState.found=hit;}
    }catch(e){circleState.err=circleErr(e);}
  });
  renderCircle();
}

// CONNECTING. Asking and accepting are the same write; their row says which it is.
async function circleSay(id,status){
  if(!circleReady())return false;
  try{
    const {error}=await sbClient.from('friendships').upsert({user_id:circleId(),friend_id:id,status,updated_at:circleNow()},{onConflict:'user_id,friend_id'});
    if(error)throw error;
    await circleLoad(true);return true;
  }catch(e){circleState.err=circleErr(e);return false;}
}
async function circleAdd(id){
  const was=circleStatus(id),ok=await circleSay(id,'accepted');
  if(ok){
    haptic('success');toast(was==='incoming'?'You and '+circleName(id)+' are connected':'Request sent','success');
    circleTell('friend',id);
    circleState.found=null;el('circleSearchInput').value='';
    // Net worth is shared to begin with. An existing row is left alone, so "off" stays off.
    if(!circleShare(circleId(),id))await circleSetScopes(id,['networth']).catch(()=>{});
  }
  renderCircle();
}
async function circleDecline(id){
  if(await circleSay(id,'blocked')){haptic('tap');toast('Request declined','success');}
  renderCircle();
}
// Ending a live connection writes a no, so they do not see a new request; an unanswered
// request is simply taken back.
async function circleRemove(id){
  const live=circleStatus(id)==='friend';
  if(!await askConfirm({title:live?'Remove '+circleName(id)+'?':'Take the request back?',
    message:live?'They stop seeing anything of yours right away, and debts you share become private to each of you. You can add them again at any time.':'They will not see that you asked.',
    confirmText:live?'Remove':'Take it back'})||!circleReady())return;
  try{
    const me=circleId(),row=sbClient.from('friendships');
    await sbClient.from('portfolio_shares').delete().eq('owner_id',me).eq('viewer_id',id);
    const {error}=live?await row.upsert({user_id:me,friend_id:id,status:'blocked',updated_at:circleNow()},{onConflict:'user_id,friend_id'})
      :await row.delete().eq('user_id',me).eq('friend_id',id);
    if(error)throw error;
    await circleLoad(true);sharedLoad();
    haptic('tap');toast(live?circleName(id)+' is out of your circle':'Request taken back','success');
    if(modalStack.includes('circleFriendModal'))closeModal('circleFriendModal');
  }catch(e){circleState.err=circleErr(e);toast(circleState.err,'error');}
  renderCircle();
}
async function circleSetScopes(id,scopes){
  const {error}=await sbClient.from('portfolio_shares').upsert({owner_id:circleId(),viewer_id:id,scopes,updated_at:circleNow()},{onConflict:'owner_id,viewer_id'});
  if(error)throw error;
  const row=circleShare(circleId(),id);
  if(row)row.scopes=scopes;else circleState.shares.push({owner_id:circleId(),viewer_id:id,scopes});
}
// The switch moves at once and goes back if the server says no. Saves go one after another,
// so two quick taps cannot undo each other.
let _shareSave=Promise.resolve();
async function circleToggleScope(id,scope){
  if(!circleReady())return;
  const t=el('share-'+scope),on=!t.classList.contains('on');
  t.classList.toggle('on',on);haptic('tap');
  const mine=_shareSave.then(()=>{const cur=circleScopesFor(id).filter(s=>s!==scope);return circleSetScopes(id,on?[...cur,scope]:cur);});
  _shareSave=mine.catch(()=>{});
  try{await mine;renderCircle();}
  catch(e){t.classList.toggle('on',!on);toast(circleErr(e),'error');}
}

// THE LIST
function openCircle(){renderCircle();openModal('circleModal');circleLoad(true).then(renderCircle);}
const safePhoto=url=>/^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(url||'')?url:'';
function circleAvatar(id){
  const src=safePhoto(circlePerson(id).avatar_url);
  return `<span class="acct-avatar-lg">${src?`<img alt="" src="${esc(src)}" loading="lazy" onerror="this.replaceWith('${jsAttr(initialOf(circleName(id)))}')"/>`:esc(initialOf(circleName(id)))}</span>`;
}
// A div when it holds buttons of its own, a button when the whole row opens someone.
function circleRow(id,sub,right,open){
  const p=circlePerson(id),tag=open?'button':'div';
  return `<${tag} class="s-item circle-row"${open?` onclick="openCircleFriend('${jsAttr(id)}')"`:''}>${circleAvatar(id)}<span class="s-item-info"><span class="s-item-name">${esc(circleName(id))}</span><span class="s-item-sub">${esc(sub||(p.username?'@'+p.username:'No username yet'))}</span></span>${right||''}</${tag}>`;
}
const circleBtn=(label,fn,id,main)=>`<button class="bill-run${main?' main':''}" onclick="${fn}('${jsAttr(id)}')">${label}</button>`;
const circleGroup=(title,rows)=>rows.length?`<h3 class="sheet-section-lbl">${title}</h3><div class="panel acct-list">${rows.join('')}</div>`:'';
function renderCircle(){
  const box=el('circleBody'),me=circleId(),handle=state.settings.username;if(!box)return;
  el('circleFind').hidden=!me;
  syncCircleBadge();
  if(!me){
    el('circleMe').innerHTML='';
    box.innerHTML='<div class="empty-state"><h3>Sign in to share</h3><p>Sharing needs an account on both sides. Everything else works without one.</p><button class="empty-cta" onclick="closeModal(\'circleModal\');openAuthModal(false)">Sign in</button></div>';
    return;
  }
  el('circleMe').innerHTML=handle
    ?`<div class="circle-me"><span>You are <b>@${esc(handle)}</b></span><button class="bill-run" onclick="circleSendHandle()">${navigator.share?'Send it':'Copy'}</button></div>`
    :'<div class="circle-me"><span><b>Pick a username first</b><br>It is how friends find you</span><button class="bill-run main" onclick="openChangeUsername()">Pick one</button></div>';
  const e=el('circleErr');e.textContent=circleState.err;e.classList.toggle('show',!!circleState.err);
  let html='';
  if(circleState.found){
    const id=circleState.found.user_id,st=circleStatus(id);
    html+=circleGroup('Found',[circleRow(id,'',st==='friend'?'<span class="s-item-right">In your circle</span>':st==='outgoing'?'<span class="s-item-right">Asked</span>':circleBtn(st==='incoming'?'Accept':'Add','circleAdd',id,true))]);
  }
  html+=circleGroup('Wants to connect',circlePeople('incoming').map(id=>circleRow(id,'',`<span class="circle-acts">${circleBtn('Decline','circleDecline',id)}${circleBtn('Accept','circleAdd',id,true)}</span>`)));
  const friends=circlePeople('friend'),chev=`<span class="acct-chev">${svgIcon('chevron',16)}</span>`;
  html+=circleGroup('Your circle',friends.map(id=>circleRow(id,(w=>w?'Sees your '+w:'Sees nothing of yours')(scopeWords(circleScopesFor(id))),chev,true)));
  html+=circleGroup('Waiting for an answer',circlePeople('outgoing').map(id=>circleRow(id,'',circleBtn('Take back','circleRemove',id))));
  if(!friends.length&&!html)html=circleState.busy||!circleState.loaded&&!circleState.err
    ?`<h3 class="sheet-section-lbl">Your circle</h3><div class="panel circle-wait">${skelLines(2,{h:14,gap:10,widths:['42%','64%']})}</div>`
    :'<div class="empty-state circle-none"><h3>Nobody here yet</h3><p>Add someone by username. They see your request right away.</p></div>';
  box.innerHTML=html;
}
async function circleSendHandle(){
  const text='Add me on Paisafolio: @'+state.settings.username;
  try{
    if(navigator.share)await navigator.share({text});
    else{await navigator.clipboard.writeText('@'+state.settings.username);toast('Copied @'+state.settings.username,'success');}
  }catch(e){if(e.name!=='AbortError')toast('Could not copy. Your username is @'+state.settings.username,'error');}
}
function syncCircleBadge(){
  const n=circleId()?circlePeople('incoming').length:0,f=circleId()?circlePeople('friend').length:0,b=el('circleReqBadge'),sub=el('profCircleSub');
  if(b){b.hidden=!n;b.textContent=n+' new';}
  if(sub)sub.textContent=f?plural(f,'person','people'):n?'':'Nobody yet';
}

// ONE PERSON: their side as a small, read-only version of the app, then what they see of yours.
let circleViewId=null,circleShared=null;
function openCircleFriend(id){
  circleViewId=id;circleShared=null;
  renderCircleFriend();openModal('circleFriendModal');   // the list stays behind it, to come back to
  circleFetchShared(id).then(d=>{if(circleViewId===id){circleShared=d;renderCircleFriend();}});
}
// Rows only come back if their share row and both connection rows allow it.
async function circleFetchShared(id){
  const out={},want=circleTheirScopes(id),jobs=[];
  const rows=(k,q)=>jobs.push(q.then(r=>{out[k]=r.error?null:r.data||[];if(r.error)out.err=circleErr(r.error);}));
  if(!circleReady())return out;
  if(want.includes('networth')){
    rows('networth',sbClient.from('networth_history').select('snapshot_date,net_worth').eq('user_id',id).order('snapshot_date',{ascending:false}).limit(400).then(r=>{if(r.data)r.data.reverse();return r;}));
    // Answers only someone who may see the figure; older databases do not have it.
    jobs.push(Promise.resolve(sbClient.rpc('shared_currency',{owner:id})).then(r=>{out.ccy=r&&!r.error&&r.data?String(r.data).toUpperCase():'';}).catch(()=>{}));
  }
  if(want.includes('goals'))rows('goals',sbClient.from('goals').select('id,name,target,saved,data').eq('user_id',id).is('deleted_at',null));
  if(want.includes('habits'))rows('habits',sbClient.from('habits').select('id,name,color,log').eq('user_id',id).is('deleted_at',null));
  try{await Promise.all(jobs);}catch(e){out.err=circleErr(e);}
  return out;
}
function renderCircleFriend(){
  const id=circleViewId,d=circleShared,name=circleName(id),p=circlePerson(id),theirs=circleTheirScopes(id),mine=circleScopesFor(id),photo=safePhoto(p.avatar_url);
  el('circleFriendTitle').innerHTML=`<span class="friend-id">${photo?`<button onclick="openPhotoView('${jsAttr(photo)}','${jsAttr(name)}')" aria-label="See the photo larger">${circleAvatar(id)}</button>`:circleAvatar(id)}<span><b>${esc(name)}</b>${p.username&&p.full_name?`<small>@${esc(p.username)}</small>`:''}</span></span>`;
  const shown=!theirs.length?`<div class="panel empty-state"><h3>Nothing shared yet</h3><p>${esc(name)} has not turned anything on for you.</p></div>`
    :!d?`<div class="panel circle-wait">${skelLines(2,{h:14,gap:10,widths:['38%','62%']})}${skelSpark(96)}</div>`
    :(theirs.includes('networth')?friendWorth(d):'')+(theirs.includes('goals')?friendGoals(d):'')+(theirs.includes('habits')?friendHabits(d):'')+(d.err?`<p class="front-note">${esc(d.err)}</p>`:'');
  el('circleFriendBody').innerHTML=`${friendBetween(id)}<div class="friend-theirs">${shown}</div>
    <div class="friend-mine"><h3 class="sheet-section-lbl">What ${esc(name.split(' ')[0])} sees of yours</h3>
      <div class="panel acct-list">${CIRCLE_SCOPES.map(s=>`<button class="s-item" onclick="circleToggleScope('${jsAttr(id)}','${s.k}')"><span class="s-item-info"><span class="s-item-name">${s.label}</span><span class="s-item-sub">${s.sub}</span></span><span class="toggle${mine.includes(s.k)?' on':''}" id="share-${s.k}" role="switch" aria-checked="${mine.includes(s.k)}"></span></button>`).join('')}</div>
      <button class="danger-btn" onclick="circleRemove('${jsAttr(id)}')">Remove from your circle</button></div>`;
  fillScenes();syncSwitchRows(el('circleFriendBody'));
  if(d&&d.networth&&d.networth.length>1)drawFriendRidge(d.networth);
}

// Their money is in their own currency, so it does not go through fmt().
function friendMoney(v){
  const code=circleShared.ccy,cur=CURRENCIES.find(c=>c.code===code),sym=cur?cur.sym:code?code+' ':'';
  return state.settings.hideBalance?sym+'\u2022\u2022\u2022\u2022':(v<0?'\u2212':'')+sym+Math.round(Math.abs(v)).toLocaleString();
}
function friendRead(rows,i){
  const at=rows[i<0?rows.length-1:i],a=num(rows[0].net_worth),b=num(at.net_worth),pct=a>0?(b-a)/a*100:null;
  el('friendAmt').textContent=friendMoney(b);
  el('friendSub').innerHTML=(pct===null?'':`<span class="${pct>=0?'green':'red'}">${signedPct(pct)}</span> `)+(i<0?'over '+plural(rows.length,'day'):esc(fmtDayShort(at.snapshot_date,true)));
}
function friendWorth(d){
  const rows=d.networth||[];
  if(!rows.length)return '<div class="panel empty-state"><p>No net worth recorded yet.</p></div>';
  const last=num(rows[rows.length-1].net_worth);
  return `<div class="friend-hero"><div class="scene" aria-hidden="true"></div>
    <div class="friend-copy"><span>Net worth</span><b class="num" id="friendAmt">${esc(friendMoney(last))}</b><small id="friendSub">${d.ccy?'':'In their own currency'}</small></div>
    ${rows.length>1?`<div class="ridge friend-ridge" id="friendRidge" role="slider" tabindex="0" aria-label="Their net worth over time" aria-valuemin="0" aria-valuemax="${rows.length-1}" aria-valuenow="${rows.length-1}"><svg aria-hidden="true"><path class="land"/><path class="ridge-line"/></svg><span class="ridge-hair"></span><span class="ridge-dot"></span><div class="ridge-dates"><span>${esc(fmtDayShort(rows[0].snapshot_date))}</span><span>${esc(fmtDayShort(rows[rows.length-1].snapshot_date))}</span></div></div>`:''}</div>`;
}
// The same line as Home. Drag, hover or use the arrow keys to read a day.
function drawFriendRidge(rows){
  const box=el('friendRidge'),w=box.clientWidth,h=box.clientHeight;if(!w)return;
  const v=rows.map(r=>num(r.net_worth)),t=rows.map(r=>+new Date(r.snapshot_date)),lo=Math.min(...v),hi=Math.max(...v),span=t[t.length-1]-t[0]||1;
  const xy=v.map((y,i)=>[(t[i]-t[0])/span*(w-22),hi>lo?h-46-(y-lo)/(hi-lo)*(h-60):h/2]),end=xy[xy.length-1],q=s=>box.querySelector(s);
  // A reading about every 5px keeps the curve smooth.
  const step=Math.max(1,Math.ceil(xy.length/(w/5))),d=ridgePath(xy.filter((p,i)=>i===xy.length-1||i%step===0));
  q('.ridge-line').setAttribute('d',d);q('.land').setAttribute('d',`${d}L${w} ${end[1]+4}V${h}H0Z`);
  let at=-1;
  const read=i=>{at=i;const p=i<0?end:xy[i];box.classList.toggle('on',i>=0);
    q('.ridge-dot').style.transform=`translate(${p[0]}px,${p[1]}px)`;q('.ridge-hair').style.transform=`translateX(${p[0]}px)`;
    friendRead(rows,i);box.setAttribute('aria-valuenow',i<0?rows.length-1:i);box.setAttribute('aria-valuetext',el('friendAmt').textContent+', '+fmtDayShort(rows[i<0?rows.length-1:i].snapshot_date,true));};
  const near=e=>{const x=e.clientX-box.getBoundingClientRect().left;read(xy.reduce((b,p,i)=>Math.abs(p[0]-x)<Math.abs(xy[b][0]-x)?i:b,0));};
  let down=false;
  box.onpointerdown=e=>{down=true;box.setPointerCapture(e.pointerId);near(e);};
  box.onpointermove=e=>{if(down||e.pointerType==='mouse')near(e);};
  box.onpointerup=box.onpointercancel=box.onpointerleave=box.onblur=e=>{down=false;if(e.type!=='pointerup'||e.pointerType!=='mouse')read(-1);};
  box.onkeydown=e=>{const n=rows.length-1,i=at<0?n:at,to={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:n}[e.key];if(to===undefined)return;e.preventDefault();read(Math.max(0,Math.min(n,to)));};
  read(-1);
}
const CIRCLE_PEAK='<svg class="peak" viewBox="0 0 16 11" width="16" height="11" aria-label="Reached"><path d="M0 11 6 2l2.6 3.4L10.7 3 16 11z" fill="currentColor"/></svg>';
function friendGoals(d){
  const list=(d.goals||[]).slice(0,8);
  return '<h3 class="sheet-section-lbl">Goals</h3>'+(list.length?`<div class="panel friend-goals">${list.map(g=>{
    const t=num(g.target),pct=t>0?Math.min(100,num(g.saved)/t*100):0;
    return `<div class="friend-goal${pct>=100?' done':''}"><span>${esc(g.name||'Goal')}</span><b class="num">${pct>=100?CIRCLE_PEAK:''}${Math.floor(pct)}%</b><div class="hb-prog-bar"><div class="hb-prog-fill" style="width:${pct}%"></div></div></div>`;}).join('')}</div>`
    :'<div class="panel circle-wait text3">No goals yet</div>');
}
// Each habit is a row of 30 days, filled when it was kept.
const CIRCLE_DAYS=30;
function friendHabits(d){
  const list=(d.habits||[]).slice(0,12),head='<h3 class="sheet-section-lbl">Habits</h3>';
  if(!list.length)return head+'<div class="panel circle-wait text3">No habits yet</div>';
  const day=i=>{const x=new Date();x.setHours(12,0,0,0);x.setDate(x.getDate()-i);return dayKey(x);};
  const days=Array.from({length:CIRCLE_DAYS},(_,i)=>day(CIRCLE_DAYS-1-i)),did=(h,k)=>!!(h.log&&h.log[k]);
  // A streak may still be waiting for today's tick.
  const streak=h=>{let i=did(h,day(0))?0:1,n=0;while(did(h,day(i++)))n++;return n;};
  const kept=h=>days.filter(k=>did(h,k)).length,total=list.reduce((n,h)=>n+kept(h),0);
  const fact=(v,l)=>`<div><b class="num">${v}</b><span>${l}</span></div>`;
  return head+`<div class="panel friend-habits"><div class="friend-facts">${fact(list.filter(h=>did(h,day(0))).length+' of '+list.length,'done today')}${fact(Math.max(...list.map(streak)),'days, best streak')}${fact(Math.round(total/(list.length*CIRCLE_DAYS)*100)+'%','kept in 30 days')}</div>
    ${list.map(h=>{const c=/^#[0-9a-f]{3,8}$/i.test(h.color||'')?h.color:'var(--c-other)';
      return `<div class="friend-habit" style="--c:${c}"><span>${esc(h.name||'Habit')}</span><small class="num">${kept(h)} of ${CIRCLE_DAYS}</small><div aria-hidden="true">${days.map(k=>`<i${did(h,k)?' class="on"':''}></i>`).join('')}</div></div>`;}).join('')}
    <div class="friend-span"><span>30 days ago</span><span>Today</span></div></div>`;
}

// A photo at full size
function openPhotoView(url,who){
  if(!url)return;
  el('photoViewImg').src=url;el('photoViewName').textContent=who||'Photo';
  openModal('photoView');
}
