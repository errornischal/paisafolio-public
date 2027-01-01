// SHARED DEBTS: a debt two people in a circle both agree on. The server holds the agreed
// record (shared_debts in schema.sql) and only its functions change it. Each side keeps an
// ordinary debt here with `shared:{id, with, rate, terms, via}`, and what was agreed is copied
// into it. rate: this account's base units per unit of the record's currency. via: the account
// chosen for an entry that still waits for a yes.
const sharedState={debts:[],entries:[],owner:null};
const sharedRows=()=>sharedState.owner===circleId()?sharedState.debts:[];
const sharedRow=id=>sharedRows().find(s=>s.id===id);
const sharedEntries=id=>sharedState.entries.filter(e=>e.debt_id===id);
const sharedOther=s=>s.lender===circleId()?s.borrower:s.lender;
const sharedRate=s=>{const d=state.debts.find(x=>x.shared&&x.shared.id===s.id);return d?d.shared.rate:s.currency===baseCode()?1:basePerUnit(s.currency);};
// Shared and not turned down: its amounts and dates belong to both.
const debtShared=d=>!!(d&&d.shared)&&(s=>!s||s.status!=='declined')(sharedRow(d.shared.id));
const sharedName=d=>circleName(d.shared.with).split(' ')[0];
const sharedPending=(d,kind)=>d&&d.shared?sharedEntries(d.shared.id).filter(e=>e.status==='pending'&&(!kind||e.kind===kind)):[];
// Every digit, for a figure someone is asked to agree to.
const fmtExact=v=>fmtFull(v*getCurrRate(currentCurrency.code));
const sharedUsable=()=>circleReady()&&navigator.onLine;

// LOADING, AND COPYING WHAT WAS AGREED
let _sharedTurn=Promise.resolve(),_sharedAgain=0;
function sharedLoad(){return _sharedTurn=_sharedTurn.then(sharedRead,sharedRead);}
async function sharedRead(){
  const me=circleId();if(!circleReady()||!window._firstPullDone)return;
  try{
    await circleLoad();
    const entries=[],{data,error}=await sbClient.from('shared_debts').select('*').neq('status','ended').order('created_at').limit(1000);if(error)throw error;
    for(;;){
      const r=await sbClient.from('shared_debt_entries').select('*').order('debt_id').order('id').range(entries.length,entries.length+999);
      if(r.error)throw r.error;
      entries.push(...r.data);if(r.data.length<1000)break;
    }
    if(circleId()!==me)return;
    const was=sharedState.owner===me?{debts:sharedState.debts,entries:sharedState.entries}:null;
    Object.assign(sharedState,{debts:data,entries,owner:me});
    await sharedApply(me);
    if(was)sharedNews(was);
  }catch(e){console.warn('[shared]',e);return;}
  renderSharedAsks();renderNeedsAttention();
  if(el('debtDetailModal').classList.contains('open'))renderDebtDetail();
  if(circleViewId&&el('circleFriendModal').classList.contains('open'))renderCircleFriend();
}
const localShared=s=>state.debts.find(d=>d.shared&&d.shared.id===s.id);
const missingEntries=(s,d)=>{const have=new Set([...(d.lendHistory||[]),...(d.payments||[])].map(e=>e&&e.id));return sharedEntries(s.id).filter(e=>e.status==='ok'&&e.kind!=='terms'&&!have.has(e.id));};
async function sharedApply(me){
  // An entry that moves cash is copied by one device only; the others get it by syncing.
  const mine=new Set();
  for(const s of sharedState.debts.filter(x=>x.status==='active')){
    const d=localShared(s);if(!d)continue;
    for(const e of missingEntries(s,d))if(e.by_user===me&&d.shared.via&&d.shared.via[e.id]){
      const {data}=await sbClient.rpc('claim_shared_entry',{debt:s.id,entry:e.id});if(data)mine.add(e.id);
    }
  }
  if(circleId()!==me)return;
  let changed=false;
  state.debts.forEach(d=>{if(d.shared&&!sharedRow(d.shared.id)){delete d.shared;changed=true;}});
  for(const s of sharedState.debts.filter(x=>x.status==='active')){
    const own=s.created_by===me,rate=sharedRate(s);if(!(rate>0))continue;
    let d=localShared(s);
    if(!d&&own){
      // Just made on another device: its own copy is on the way.
      if(Date.now()-Date.parse(s.created_at)<60000){clearTimeout(_sharedAgain);_sharedAgain=setTimeout(sharedLoad,60000);continue;}
    }
    if(!d)d=debtById(own?s.ref:s.id);
    if(d&&!d.shared){d.shared={id:s.id,with:sharedOther(s),rate};changed=true;}
    if(!d){
      const lent=(s.terms&&s.terms.lent)||s.created_at.slice(0,10);
      d={id:own?s.ref:s.id,type:s.lender===me?'owed':'iowe',name:circleName(sharedOther(s)),amount:0,note:s.note||'',due:null,interest:{enabled:false},lentDate:lent,date:s.created_at,
        lendHistory:[],payments:[],shared:{id:s.id,with:sharedOther(s),rate}};
      state.debts.push(d);changed=true;
    }
    missingEntries(s,d).sort((a,b)=>a.on_date<b.on_date?-1:1).forEach(e=>{
      const via=e.by_user===me&&d.shared.via&&d.shared.via[e.id];if(via&&!mine.has(e.id))return;
      const amount=Number(e.amount)*rate,acct=via&&state.assets.find(a=>a.id===via),short=acct&&debtCashError(d,acct,amount,e.kind);
      const entry={id:e.id,amount,date:e.on_date,note:e.note||null,account:acct&&!short?acct.id:null,linkId:null};
      if(short)toast(short+', so it was recorded without an account','error');
      if(e.kind==='pay')(d.payments=d.payments||[]).push(entry);else d.lendHistory.push(entry);
      applyDebtCash(d,entry,e.kind);
      if(via)delete d.shared.via[e.id];
      changed=true;
    });
    const terms=canonical(s.terms||{});
    if(d.shared.terms!==terms){
      const {due,interest:i}=s.terms||{};
      d.due=due||null;d.interest=i&&i.enabled?{...i,flatAmount:i.flatAmount==null?null:i.flatAmount*rate}:{enabled:false};
      d.shared.terms=terms;changed=true;
    }
    if(changed)recalcDebtAmount(d);
  }
  // A choice for an entry that was turned down or taken back is forgotten.
  state.debts.forEach(d=>{if(d.shared&&d.shared.via)Object.keys(d.shared.via).forEach(id=>{
    const e=sharedEntries(d.shared.id).find(x=>x.id===id);if(!e||e.status==='no'){delete d.shared.via[id];changed=true;}});});
  if(changed){saveState();renderAll();}
}
// What changed since the last look, in one line each.
function sharedNews(was){
  const me=circleId(),oldDebt=new Map(was.debts.map(s=>[s.id,s.status])),oldEntry=new Map(was.entries.map(e=>[e.debt_id+e.id,e.status])),said=new Set();
  const say=(key,text,kind)=>{if(said.has(key))return;said.add(key);toast(text,kind||'success');};
  sharedState.debts.forEach(s=>{
    const who=circleName(sharedOther(s));
    if(s.status==='pending'&&s.created_by!==me&&!oldDebt.has(s.id))say(s.id,who+' shared a debt with you');
    if(s.created_by===me&&oldDebt.get(s.id)==='pending'&&s.status!=='pending')say(s.id,s.status==='active'?who+' accepted the debt':who+' says the debt is not right',s.status==='active'?'success':'error');
  });
  sharedState.entries.forEach(e=>{
    const s=sharedRow(e.debt_id),before=oldEntry.get(e.debt_id+e.id);if(!s||s.status!=='active')return;
    const who=circleName(sharedOther(s)),key=e.batch||e.id;
    if(e.status==='pending'&&e.by_user!==me&&!before)say(key,who+' sent something to confirm');
    if(e.by_user===me&&before==='pending'&&e.status!=='pending')say(key,who+(e.status==='ok'?' confirmed it':' says it is not right'),e.status==='ok'?'success':'error');
  });
}

// ASKING
async function sharedCall(fn,args){
  if(!sharedUsable())throw new Error('Connect to the internet and sign in to change a shared debt');
  const {data,error}=await sbClient.rpc(fn,args);
  if(error)throw new Error(circleErr(error));
  return data;
}
// A push to the other person; the server checks that there is something to say.
async function circleTell(what,id,entry){
  try{
    const {data}=await sbClient.auth.getSession();
    await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action:'circle',what,id,entry})});
  }catch(e){}
}
const sharedTerms=(d,rate=1)=>({due:d.due?String(d.due).slice(0,10):null,lent:String(d.lentDate||d.date||todayStr()).slice(0,10),
  interest:debtHasInterest(d)?{...d.interest,flatAmount:d.interest.flatAmount==null?null:num(d.interest.flatAmount)/rate}:null});
async function shareDebtWith(d,friend){
  const day=e=>String(e.date||d.lentDate||d.date||todayStr()).slice(0,10),row=kind=>e=>({id:String(e.id),kind,amount:num(e.amount),date:day(e),note:e.note||null});
  const entries=[...debtLedger(d).map(row('lend')),...(d.payments||[]).map(row('pay'))].filter(e=>e.amount>0),terms=sharedTerms(d);
  const id=await sharedCall('share_debt',{friend,i_lent:d.type==='owed',ref:d.id,note:d.note||null,currency:baseCode(),terms,entries});
  d.shared={id,with:friend,rate:1,terms:canonical(terms)};
  circleTell('debt',id);
}
async function askShared(asks,batch){
  const rows=asks.map(({d,kind,amount,date,note,terms})=>({debt:d.shared.id,id:uid(),kind,amount:amount?amount/d.shared.rate:0,date:date||todayStr(),note:note||null,...(terms&&{terms})}));
  await sharedCall('ask_shared_entries',{asks:rows,together:batch||null});
  asks.forEach(({d,acct},i)=>{if(acct)d.shared.via={...d.shared.via,[rows[i].id]:acct.id};});
  saveState();circleTell('entry',rows[0].debt,rows[0].id);
  await sharedLoad();
}
// Runs one change with the button held, and says what went wrong.
async function sharedDo(btn,job,done){
  try{await withBusy(btn||document.createElement('button'),'Sending\u2026',job);haptic('success');if(done)toast(done,'success');return true;}
  catch(e){toast(e.message,'error');haptic('error');sharedLoad();return false;}
}
function sharedAnswerDebt(btn,id,yes){
  const s=sharedRow(id);if(!s)return;
  if(yes&&!(sharedRate(s)>0)){toast('Exchange rates are still loading. Try again in a moment.','error');return;}
  return sharedDo(btn,async()=>{await sharedCall('answer_shared_debt',{debt:id,yes});circleTell('debt-answer',id);await sharedLoad();},yes?'Added to your debts':circleName(sharedOther(s))+' will see that it is not right');
}
function sharedAnswerEntry(btn,id,entry,yes){
  return sharedDo(btn,async()=>{await sharedCall('answer_shared_entry',{debt:id,entry,yes});circleTell('entry-answer',id,entry);await sharedLoad();},yes?'Confirmed':'They will see that it is not right');
}
function sharedTakeBack(btn,id,entry){return sharedDo(btn,async()=>{await sharedCall('take_back_shared_entry',{debt:id,entry});await sharedLoad();},'Taken back');}
async function stopSharing(id){
  const d=debtById(id);if(!d||!d.shared)return;
  const s=sharedRow(d.shared.id),who=circleName(d.shared.with),open=s&&s.status==='active';
  if(open&&!await askConfirm({title:'Stop sharing with '+who+'?',message:'You both keep what is here now, each as your own private debt. Later changes are not shared.',confirmText:'Stop sharing'}))return;
  await sharedDo(null,async()=>{await sharedCall('end_shared_debt',{debt:d.shared.id});await sharedLoad();const now=debtById(id);if(now&&now.shared){delete now.shared;saveState();}renderAll();},open?'This debt is private again':'Kept as your own');
}
function shareAgain(btn,id){
  const d=debtById(id);if(!d||!d.shared)return;
  const old=d.shared.id,friend=d.shared.with;
  return sharedDo(btn,async()=>{await shareDebtWith(d,friend);saveState();await sharedCall('end_shared_debt',{debt:old});await sharedLoad();},'Sent to '+circleName(friend));
}

// EVERYTHING BETWEEN TWO PEOPLE
const debtsWith=friend=>state.debts.filter(d=>d.shared&&d.shared.with===friend&&(s=>s&&s.status==='active')(sharedRow(d.shared.id)));
const netWith=friend=>debtsWith(friend).reduce((n,d)=>n+(d.type==='owed'?1:-1)*debtRemaining(d),0);
async function settleUp(btn,friend){
  const open=debtsWith(friend).filter(d=>!debtDone(d)),net=netWith(friend),who=circleName(friend);if(!open.length)return;
  if(open.some(d=>sharedPending(d).length)){toast('Answer or take back what is still waiting first','error');return;}
  const way=Math.abs(net)<.005?'You come out even':net>0?`${who} pays you ${fmtExact(net)}`:`You pay ${who} ${fmtExact(-net)}`;
  if(!await askConfirm({title:'Settle up with '+who+'?',message:`${way}. Once ${who} confirms, ${open.length===1?'this debt is':'all '+open.length+' debts are'} marked as paid on both sides.`,confirmText:'Send',danger:false}))return;
  sharedDo(btn,()=>askShared(open.map(d=>({d,kind:'pay',amount:debtRemaining(d),note:'Settled up'})),crypto.randomUUID()),'Sent to '+who+' to confirm');
}
function friendBetween(id){
  const list=debtsWith(id),open=list.filter(d=>!debtDone(d)),net=netWith(id),who=circleName(id).split(' ')[0];
  return `<div class="friend-between"><h3 class="sheet-section-lbl">Money between you</h3><div class="panel between"><div><b class="num">${esc(Math.abs(net)<.005?'All settled':fmt(Math.abs(net)))}</b><small>${esc(Math.abs(net)<.005?(open.length?'Both sides are even':'No open debts'):(net>0?who+' owes you':'You owe '+who)+', '+plural(open.length,'debt'))}</small></div>`
    +`<span class="circle-acts"><button class="bill-run" onclick="addDebtWith('${jsAttr(id)}')">Add</button>${open.length?`<button class="bill-run main" onclick="settleUp(this,'${jsAttr(id)}')">Settle up</button>`:''}</span></div></div>`;
}
function addDebtWith(id){
  modalStack.slice().reverse().forEach(m=>closeModal(m,true));
  goPage('debts');setTimeout(()=>{openAddDebt();pickDebtFriend(id);},280);
}

// WAITING FOR YOU, on top of the debts page and in "Needs you" on Home
function sharedAskList(){
  const me=circleId(),out=[],seen=new Set();
  sharedRows().forEach(s=>{
    const other=sharedOther(s),who=circleName(other),rate=sharedRate(s)||1,lent=s.lender===me,list=sharedEntries(s.id);
    const sum=(l,k)=>l.filter(e=>e.kind===k).reduce((n,e)=>n+Number(e.amount),0)*rate;
    if(s.status==='pending'&&s.created_by!==me){
      const ok=list.filter(e=>e.status==='ok'),paid=sum(ok,'pay'),t=s.terms||{},i=t.interest;
      out.push({other,amt:fmtExact(sum(ok,'lend')),title:lent?`${who} says they borrowed from you`:`${who} says they lent you`,
        sub:[s.note,t.lent&&fmtDayShort(t.lent),paid&&fmtExact(paid)+' paid back',t.due&&'due '+fmtDayShort(t.due),i&&i.enabled&&'interest '+debtRate({...i,flatAmount:num(i.flatAmount)*rate})].filter(Boolean).join(' \u00b7 '),
        no:`sharedAnswerDebt(this,'${s.id}',false)`,yes:`sharedAnswerDebt(this,'${s.id}',true)`,yesWord:'Accept'});
    }
    if(s.status!=='active')return;
    list.filter(e=>e.status==='pending'&&e.by_user!==me).forEach(e=>{
      if(e.batch){if(seen.has(e.batch))return;seen.add(e.batch);}
      const call=yes=>`sharedAnswerEntry(this,'${s.id}','${jsAttr(e.id)}',${yes})`,x={other,no:call(false),yes:call(true),yesWord:'Confirm',amt:fmtExact(Number(e.amount)*rate)};
      const d=localShared(s),what=d&&d.note?d.note+' \u00b7 ':'',sub=what+fmtDayShort(e.on_date)+(e.note?' \u00b7 '+e.note:'');
      if(e.batch){
        const all=sharedState.entries.filter(y=>y.batch===e.batch),net=all.reduce((n,y)=>{const z=sharedRow(y.debt_id);return z?n+(z.lender===me?1:-1)*Number(y.amount)*(sharedRate(z)||1):n;},0);
        out.push({...x,amt:fmtExact(Math.abs(net)),title:Math.abs(net)<.005?`${who} says you are even`:net>0?`${who} says they paid you everything`:`${who} says you paid everything`,sub:`${plural(all.length,'debt')} settled \u00b7 ${fmtDayShort(e.on_date)}`});
      }else if(e.kind==='terms')out.push({...x,amt:'',title:`${who} wants new terms`,sub:what+sharedTermsSay(e.terms,rate)});
      else out.push({...x,sub,title:e.kind==='pay'?(lent?`${who} says they paid you`:`${who} says you paid them`):lent?`${who} says they borrowed more`:`${who} says they lent you more`});
    });
  });
  return out;
}
const sharedTermsSay=(t,rate)=>{const i=t&&t.interest;return (t&&t.due?'due '+fmtDayShort(t.due):'no due date')+', '+(i&&i.enabled?'interest '+debtRate({...i,flatAmount:num(i.flatAmount)*rate}):'no interest');};
function renderSharedAsks(){
  const box=el('sharedAsks'),list=sharedAskList();if(!box)return;
  box.hidden=!list.length;
  box.innerHTML=list.length?`<h2 class="asks-ttl">${plural(list.length,'thing')} to answer</h2><div class="panel">${list.map(a=>`<div class="ask">${debtMark(circleName(a.other))}<span class="debt-who"><b>${esc(a.title)}</b>${a.sub?`<small>${esc(a.sub)}</small>`:''}</span><b class="ask-amt num">${esc(a.amt)}</b>`
    +`<span class="circle-acts"><button class="bill-run" onclick="${a.no}">Not right</button><button class="bill-run main" onclick="${a.yes}">${a.yesWord}</button></span></div>`).join('')}</div>`:'';
}

// IN THE PERSON SHEET: who it is shared with and what waits for an answer
function renderDebtShared(d){
  const box=el('debtShared'),s=d.shared&&sharedRow(d.shared.id);box.hidden=!d.shared;if(!d.shared){box.innerHTML='';return;}
  const me=circleId(),who=sharedName(d),btn=(label,call,main)=>`<button class="bill-run${main?' main':''}" onclick="${call}">${label}</button>`,id=jsAttr(d.id);
  const line=(text,acts)=>`<div class="shared-line"><span>${text}</span><span class="circle-acts">${acts}</span></div>`;
  let html=!s?line(`Shared with ${esc(who)}`,''):s.status==='pending'?line(`Waiting for ${esc(who)} to accept`,btn('Take back',`stopSharing('${id}')`))
    :s.status==='declined'?line(`${esc(who)} says this is not right`,btn('Keep it mine',`stopSharing('${id}')`)+btn('Ask again',`shareAgain(this,'${id}')`,true))
    :line(`Shared with ${esc(who)}. You both see this history.`,btn('Stop',`stopSharing('${id}')`));
  sharedPending(d).forEach(e=>{
    const amt=esc(fmtExact(Number(e.amount)*d.shared.rate)),owed=d.type==='owed',eid=jsAttr(e.id);
    const what=e.kind==='terms'?'New terms: '+esc(sharedTermsSay(e.terms,d.shared.rate)):e.kind==='pay'?(owed?`${esc(who)} paid you ${amt}`:`You paid ${amt}`):owed?`You lent ${amt} more`:`You borrowed ${amt} more`;
    html+=e.by_user===me?line(`${what}<small>Counts once ${esc(who)} confirms</small>`,btn('Take back',`sharedTakeBack(this,'${s.id}','${eid}')`))
      :line(`${what}<small>${esc(who)} asks you to confirm</small>`,btn('Not right',`sharedAnswerEntry(this,'${s.id}','${eid}',false)`)+btn('Confirm',`sharedAnswerEntry(this,'${s.id}','${eid}',true)`,true));
  });
  box.innerHTML=html;
}

// IN THE FORM: the people of your circle, to share a new or existing debt with
function renderDebtFriends(d){
  const box=el('debtFriends'),people=circleReady()&&!(d&&d.shared)?circlePeople('friend'):[],f=debtForm.friend;
  box.hidden=!people.length;if(!people.length)return;
  el('debtFriendList').innerHTML=people.map(id=>`<button type="button" class="freq-btn${f===id?' active':''}" aria-pressed="${f===id}" onclick="pickDebtFriend('${jsAttr(id)}')">${esc(circleName(id))}</button>`).join('');
  el('debtFriendSay').textContent=f?`${circleName(f).split(' ')[0]} gets a request to accept. After that you both see the same history and confirm each payment.`:'Pick someone to keep this debt together. Without that it stays private.';
}
function pickDebtFriend(id){
  const name=el('debtName'),was=debtForm.friend;
  debtForm.friend=was===id?null:id;
  if(!debtForm.id&&debtForm.friend&&(!name.value.trim()||was&&name.value===circleName(was)))name.value=circleName(id);
  haptic('tap');syncDebtForm();
}
