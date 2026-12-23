// ADMIN. The rows show for profiles.role = 'admin'. That only hides them: /api/admin
// checks the role again on every call.
let _adminFor=null,_adminUsers=null,_adminTab='overview';
function showAdminRows(on){['adminRow','studioRow','updatesRow'].forEach(id=>{el(id).style.display=on?'':'none';});}
async function refreshAdminRole(){
  const uid=supabaseUser&&supabaseUser.id;
  el('signOutRow').style.display=uid?'':'none';
  if(!uid||!sbClient){_adminFor=null;showAdminRows(false);return;}
  if(_adminFor===uid)return;
  _adminFor=uid;showAdminRows(false);
  try{
    const {data,error}=await sbClient.from('profiles').select('role').eq('user_id',uid).maybeSingle();if(error)throw error;
    if(supabaseUser&&supabaseUser.id===uid)showAdminRows(!!data&&data.role==='admin');
  }catch(e){_adminFor=null;addEventListener('online',refreshAdminRole,{once:true});}
}
async function adminApi(action,extra){
  const {data}=await sbClient.auth.getSession(),token=data&&data.session&&data.session.access_token;
  if(!token)throw new Error('Sign in first.');
  const r=await fetch('/api/admin',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({action,...extra})});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error||'Request failed ('+r.status+')');
  return j;
}
// Runs one admin call; a failure is said out loud and gives back null.
async function adminDo(action,extra){
  try{return await adminApi(action,extra);}catch(e){toast(e.message,'error');return null;}
}
function openAdmin(){openModal('adminModal');adminTab(_adminTab);}
function adminTab(t){
  _adminTab=t;
  [['overview','Overview'],['users','Users'],['news','News'],['ai','Ai']].forEach(([k,n])=>{const b=el('admTab'+n);b.classList.toggle('on',k===t);b.setAttribute('aria-selected',k===t);el('adm'+n).hidden=k!==t;});
  el('adminModal').querySelector('.modal-body').scrollTop=0;
  ({overview:loadAdminOverview,users:loadAdminUsers,news:loadAdminNews,ai:loadAdminAi})[t]();
}
// Fills a pane: a waiting line first time, then the content, or what went wrong and a way to retry.
async function adminLoad(id,again,fn){
  const box=el(id);if(!box.children.length)box.innerHTML='<p class="set-none">Loading</p>';
  try{await fn(box);}
  catch(e){box.innerHTML=`<p class="set-none">${esc(e.message)}<button class="preset-btn" onclick="${again}()">Try again</button></p>`;}
}
function fmtCount(n){return Number(n||0).toLocaleString('en-IN');}
const admFacts=rows=>`<dl class="facts panel">${rows.map(([l,v])=>`<div><dt>${esc(l)}</dt><dd>${esc(fmtCount(v))}</dd></div>`).join('')}</dl>`;
const admBar=(label,n,of,note)=>`<div class="adm-bar"><span>${esc(label)}${note?`<small>${esc(note)}</small>`:''}</span><b class="num">${esc(fmtCount(n))}</b><i style="--w:${of?(n/of).toFixed(3):0}"></i></div>`;
function loadAdminOverview(){return adminLoad('admOverview','loadAdminOverview',async box=>{
  const o=await adminApi('overview'),a=o.apps;
  const versions=a?Object.entries(a.versions).sort((x,y)=>x[0]==='older'?1:y[0]==='older'?-1:verNewer(x[0],y[0])?-1:1):[];
  box.innerHTML=(o.push?'':'<div class="notice"><div class="notice-text"><b>Notifications are not set up on the server</b>Nobody receives them until the server has its keys.</div></div>')
    +`<div class="adm-top"><b class="num">${esc(fmtCount(o.users))}</b><span>${o.users===1?'person':'people'}</span><p>${esc(fmtCount(o.new7))} joined this week, ${esc(fmtCount(o.new30))} in the last 30 days</p>${admBar('Active this week',o.active7,o.users)}</div>`
    +'<div class="adm-cols"><section>'
    +'<h3>Accounts</h3>'+admFacts([['Joined with Google',o.google],['Email not confirmed',o.unconfirmed],['Devices with alerts',o.devices],['Live announcements',o.announcements]])
    +'<h3>Records, everyone together</h3>'+admFacts([['Assets',o.assets],['Transactions',o.tx],['Spends',o.spends],['Debts',o.debts]])
    +'</section>'
    +(a?'<section><h3>Apps in use</h3><div class="panel adm-bars">'+admBar('Web',a.web,a.web+a.android)+admBar('Android',a.android,a.web+a.android)+'</div>'
      +(versions.length?'<h3>Android versions</h3><div class="panel adm-bars">'+versions.map(([v,n])=>admBar(v==='older'?'Before 2.5.0':v,n,a.android,v===a.latest?'Latest':'')).join('')+'</div>':'')
      +`<p class="set-hint">Counts devices that have notifications on.${a.latest&&!a.versions[a.latest]?' No one has the latest Android app, '+esc(a.latest)+', yet.':''}</p></section>`:'')
    +'</div>';
});}
// PEOPLE
function loadAdminUsers(){return adminLoad('admUserList','loadAdminUsers',async()=>{_adminUsers=(await adminApi('users')).users||[];renderAdminUsers();});}
function renderAdminUsers(){
  if(!_adminUsers)return;
  const box=el('admUserList'),q=el('admSearch').value.trim().toLowerCase(),me=supabaseUser&&supabaseUser.id;
  const list=_adminUsers.filter(u=>(u.email+' '+u.name+' '+u.handle).toLowerCase().includes(q)),open=new Set([...box.querySelectorAll('details[open]')].map(d=>d.dataset.id));
  const seen=u=>Math.max(Date.parse(u.lastSignIn)||0,Date.parse(u.lastWrite)||0);
  el('admUserCount').textContent=q?list.length+' of '+plural(_adminUsers.length,'person','people'):plural(_adminUsers.length,'person','people');
  box.innerHTML=list.map(u=>{
    const id=jsAttr(u.id),admin=u.role==='admin',self=u.id===me,name=u.name||u.handle||u.email||'No name',at=seen(u);
    const via=(u.providers||[]).includes('google')?'Google':u.confirmed?'Email':'Email, not confirmed';
    return `<details class="adm-user" data-id="${esc(u.id)}"${open.has(u.id)?' open':''}><summary><span class="adm-face" aria-hidden="true">${esc(name[0].toUpperCase())}</span>`
      +`<span class="s-item-info"><span class="s-item-name">${esc(name)}${self?' <small>You</small>':''}${admin?' <small>Admin</small>':''}</span><span class="s-item-sub">${esc(name===u.email?'No name yet':u.email)}</span></span><span class="s-val">${esc(at?relTime(at):'Never seen')}</span></summary>`
      +`<div class="adm-more"><p>${u.handle?'@'+esc(u.handle)+', ':''}joined ${esc(u.created?formatDate(u.created):'at an unknown date')}, signs in with ${esc(via)}</p>`
      +admFacts([['Assets',u.assets],['Transactions',u.tx],['Spends',u.spends],['Debts',u.debts],['Devices with alerts',u.devices]])
      +`<form class="adm-send" onsubmit="event.preventDefault();adminSendUser('${id}',this)"><input class="form-input" maxlength="240" aria-label="Message to ${esc(name)}" placeholder="${u.devices?'Send a notification':'No device to notify'}"${u.devices?'':' disabled'}/><button class="preset-btn"${u.devices?'':' disabled'}>Send</button></form>`
      +`<div class="adm-acts"><button class="preset-btn" onclick="adminSetRole('${id}',${!admin})">${admin?'Remove admin':'Make admin'}</button>${self?'':`<button class="preset-btn red" onclick="adminDeleteUser('${id}')">Delete account</button>`}</div></div></details>`;
  }).join('')||'<p class="set-none">No one matches that</p>';
}
function adminUser(id){return (_adminUsers||[]).find(u=>u.id===id)||{email:''};}
async function adminSetRole(id,make){
  const who=adminUser(id).email;
  if(!await askConfirm({title:make?'Make admin?':'Remove admin?',danger:false,confirmText:make?'Make admin':'Remove admin',
    message:make?who+' will see every user and be able to post announcements, send notifications and delete accounts.':who+' goes back to a normal account.'}))return;
  if(await adminDo('setRole',{userId:id,role:make?'admin':'user'})){toast('Updated','success');_adminFor=null;refreshAdminRole();loadAdminUsers();}
}
async function adminDeleteUser(id){
  if(!await askConfirm({title:'Delete this account?',message:adminUser(id).email+' and every record in it will be deleted for good. This cannot be undone.',confirmText:'Delete account'}))return;
  if(await adminDo('deleteUser',{userId:id})){toast('Account deleted','success');loadAdminUsers();}
}
// What the server did with a notification, in words.
function pushResult(r){toast(r.skipped||(r.sent?'Sent to '+plural(r.sent,'device'):'No device received it'),r.skipped||!r.sent?'error':'success');}
async function adminSendUser(id,form){
  const inp=form.querySelector('input'),body=inp.value.trim();
  if(!body){inp.focus();return;}
  const r=await adminDo('push',{userId:id,title:'Paisafolio',body});
  if(r){pushResult(r);if(!r.skipped)inp.value='';}
}
async function adminTestPush(){
  const r=await adminDo('push',{userId:'me',title:'Test from Paisafolio',body:'Notifications are working on this device.'});
  if(r)pushResult(r);
}
// NEWS
function previewNews(){
  const t=el('admNewsTitle'),b=el('admNewsBody');
  el('admPrevTitle').textContent=t.value.trim()||t.placeholder;el('admPrevBody').textContent=t.value.trim()?b.value.trim():b.value.trim()||b.placeholder;
}
function loadAdminNews(){previewNews();return adminLoad('admNewsList','loadAdminNews',async box=>{
  const list=(await adminApi('announcements')).announcements||[];
  box.innerHTML=list.map(a=>`<div class="adm-post${a.active?'':' off'}"><b>${esc(a.title)}</b>${a.body?`<p>${esc(a.body)}</p>`:''}<small>${esc(new Date(a.created_at).toLocaleString(dfLocale(),{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}))}, ${a.active?'showing now':'hidden'}</small>`
    +`<div class="adm-acts"><button class="preset-btn" onclick="adminSetNews(${Number(a.id)},{active:${!a.active}})">${a.active?'Hide':'Show again'}</button><button class="preset-btn red" onclick="adminRemoveNews(${Number(a.id)})">Delete</button></div></div>`).join('')
    ||'<p class="set-none">Nothing posted yet</p>';
});}
function newsChanged(){_annLoadedFor=null;loadAnnouncement();loadAdminNews();}
async function adminPost(){
  const title=el('admNewsTitle').value.trim(),body=el('admNewsBody').value.trim(),btn=el('admNewsPost');
  if(!title){toast('Add a title','error');el('admNewsTitle').focus();return;}
  btn.disabled=true;
  const r=await adminDo('announce',{title,body,push:el('admNewsPush').checked});
  btn.disabled=false;
  if(!r)return;
  el('admNewsTitle').value=el('admNewsBody').value='';
  toast('Posted'+(r.push?r.push.skipped?'. '+r.push.skipped:', sent to '+plural(r.push.sent,'device'):''),r.push&&r.push.skipped?'error':'success');
  newsChanged();
}
async function adminSetNews(id,change){if(await adminDo('setAnnouncement',{id,...change}))newsChanged();}
async function adminRemoveNews(id){
  if(await askConfirm({title:'Delete announcement?',message:'It disappears for everyone.',confirmText:'Delete'}))adminSetNews(id,{remove:true});
}

// UPDATE HISTORY (admins): every version from CHANGELOG.md, with screenshots from /updates.
let _updates=null;
async function openUpdates(){
  openModal('updatesModal');
  if(!_updates)try{
    const [md,shots]=await Promise.all([
      fetch('/CHANGELOG.md',{cache:'no-cache'}).then(r=>r.ok?r.text():Promise.reject(r.status)),
      fetch('/updates/index.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).catch(()=>({}))]);
    _updates=parseChangelog(md,shots);
  }catch(e){el('updSummary').textContent='Could not load the update history. Check your connection.';return;}
  renderUpdates();
}
function parseChangelog(md,shots){
  const out=[];let cur=null,year='';
  String(md).replace(/\r/g,'').split('\n').forEach(line=>{
    // "## v6.16.0 (Dec 18 2026): title", or any other heading that carries a date.
    const h=/^## (v\d[\w.]*|[^():]+?)\s*\(([^)]*\d{4}[^)]*|[A-Z][a-z]{2} \d{1,2})\):?\s*(.*)$/.exec(line);
    if(h){
      const v=h[1].replace(/^v(?=\d)/,''),y=/\d{4}/.exec(h[2]);year=y?y[0]:year;
      cur={v,label:/^\d/.test(v)?'v'+v:v,date:y?h[2]:h[2]+' '+year,title:h[3].replace(/^./,c=>c.toUpperCase()),lines:[],shots:(shots&&shots[v])||[]};
      out.push(cur);return;
    }
    if(/^## /.test(line)){cur=null;return;}
    if(!cur||!line.trim())return;
    // An indented line without a bullet carries on the line above it.
    if(/^\s+(?![-*]\s)\S/.test(line)&&cur.lines.length)cur.lines[cur.lines.length-1]+=' '+line.trim();
    else cur.lines.push(line);
  });
  // A version without a title is named by its first note.
  out.forEach(u=>{if(!u.title&&u.lines.length)u.title=clip(u.lines[0].replace(/^\s*[-*]\s+|[*`]/g,'').split(/[.:;] /)[0],90);});
  return out;
}
// Small, safe Markdown: bullets (two levels), `code` and **bold**.
function updInline(t){return esc(t).replace(/&#96;(.+?)&#96;/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>');}
function updBody(lines){
  let h='',open=0;
  lines.forEach(l=>{
    const m=/^(\s*)[-*]\s+(.*)$/.exec(l),lvl=m?(m[1].length>=2?2:1):0;
    while(open>lvl){h+='</ul>';open--;}
    if(!m){h+='<p>'+updInline(l.trim())+'</p>';return;}
    while(open<lvl){h+='<ul>';open++;}
    h+='<li>'+updInline(m[2])+'</li>';
  });
  return h+'</ul>'.repeat(open);
}
function renderUpdates(){
  if(!_updates)return;
  const q=el('updSearch').value.trim().toLowerCase(),shots=_updates.reduce((s,u)=>s+u.shots.length,0);
  const rows=_updates.filter(u=>[u.label,u.date,u.title,...u.lines].join(' ').toLowerCase().includes(q)),days=[];
  el('updSummary').textContent=q?plural(rows.length,'match','matches'):_updates.length?plural(_updates.length,'update')+' and '+plural(shots,'screenshot')+', newest first':'No updates recorded yet';
  rows.forEach(u=>{const t=Date.parse(u.date),day=t?formatDate(t):u.date;if(!days.length||days[days.length-1].day!==day)days.push({day,list:[]});days[days.length-1].list.push(u);});
  el('updList').innerHTML=days.map(d=>`<section class="upd-day"><h3>${esc(d.day)}</h3><div>${d.list.map(u=>`<article class="upd"><details${!q&&u===_updates[0]?' open':''}><summary><span><b>${updInline(u.title||'Update')}</b><small class="num">${esc(u.label)}</small></span></summary><div class="upd-notes">${updBody(u.lines)}</div></details>`
    +(u.shots.length?`<div class="upd-shots">${u.shots.map((s,j)=>`<button onclick="openUpdShot('${jsAttr(u.v)}',${j})" aria-label="${esc(s.caption||'Screenshot')}"><img src="/updates/${esc(s.src)}" alt="" loading="lazy" decoding="async"/></button>`).join('')}</div>`:'')+'</article>').join('')}</div></section>`).join('')
    ||'<p class="set-none">No update mentions that</p>';
}
// SCREENSHOTS: swipe between those of one version, or use the buttons and arrow keys.
function openUpdShot(v,j){
  const u=(_updates||[]).find(x=>x.v===v);if(!u||!u.shots[j])return;
  const box=el('updShots');
  el('updShotTitle').textContent=u.label;
  box.innerHTML=u.shots.map(s=>`<figure><figcaption>${esc(s.caption||'')}</figcaption><img src="/updates/${esc(s.src)}" alt="${esc(s.caption||'Screenshot')}" onload="this.parentElement.classList.toggle('wide',this.naturalWidth>this.naturalHeight)"/></figure>`).join('');
  el('updShotNav').hidden=u.shots.length<2;
  openModal('updShotModal');
  box.scrollTo({left:j*box.clientWidth,behavior:'instant'});syncUpdShot();
}
function shotAt(){const b=el('updShots');return Math.round(b.scrollLeft/(b.clientWidth||1));}
function syncUpdShot(){
  const n=el('updShots').children.length,i=shotAt();
  el('updShotCount').textContent=(i+1)+' of '+n;el('updShotPrev').disabled=i<=0;el('updShotNext').disabled=i>=n-1;
}
function stepUpdShot(d){const b=el('updShots');b.scrollTo({left:(shotAt()+d)*b.clientWidth,behavior:motionOff()?'instant':'smooth'});}
