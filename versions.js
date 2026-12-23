// Going back to an earlier version: the page (versions.html), and on a restored version a small
// bar that leads an admin to it. Uses nothing else from the app, since older versions differ.
(function(){
  const $=id=>document.getElementById(id),page=document.documentElement.dataset.page==='versions';
  const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
  // The sign-in the app keeps on this device.
  function token(){
    try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!/^sb-.+-auth-token$/.test(k))continue;
      const s=JSON.parse(localStorage.getItem(k)),t=s.currentSession||s;if(t.access_token&&t.expires_at*1000>Date.now()+15e3)return t.access_token;}}catch(e){}
    return '';
  }
  async function api(action,extra){
    const t=token();if(!t)throw Object.assign(new Error('Your sign-in needs a refresh. Open Paisafolio, sign in as an admin, then come back.'),{signin:true});
    let r;try{r=await fetch('/api/versions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({action,...extra})});}
    catch(e){throw new Error('No connection. Try again.');}
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'Something went wrong. Try again.');
    return d;
  }
  if(!page){
    // Only a restored version loads this file inside the app.
    addEventListener('load',()=>setTimeout(async()=>{
      let d;try{if(!token())return;d=await api('state');}catch(e){return;}
      if(!d.back)return;
      const a=document.createElement('a');a.href='/versions.html';a.textContent='Version '+d.back+' is live. Change version';
      a.style.cssText='position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:44;padding:9px 16px;border-radius:99px;background:#f6a421;color:#1c1100;font:600 13px/1.3 system-ui,sans-serif;text-decoration:none;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.35)';
      document.body.append(a);
    },4000));
    return;
  }

  // THE PAGE
  let list=[],state=null,shown=8,target=null;
  const say=(t,bad)=>{$('msg').textContent=t||'';$('msg').className=bad?'bad':'';};
  function theme(){try{const t=JSON.parse(localStorage.getItem('paisafolio_local')).settings.theme;if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}}
  function insets(){const put=v=>{const [t,b]=String(v||'').split(',').map(Number);if(t>=0)document.documentElement.style.setProperty('--t',t+'px');if(b>=0)document.documentElement.style.setProperty('--b',b+'px');};window.pfInsets=put;try{put(window.PaisafolioAndroid.edge());}catch(e){}}
  // Titles and notes from the change log.
  function notes(md){
    const by={};let cur=null;
    md.replace(/\r/g,'').split('\n').forEach(l=>{
      const h=/^## v([\d.]+)\s*\(([^)]*)\):?\s*(.*)$/.exec(l);
      if(h){cur=by[h[1]]={date:h[2],title:h[3].replace(/^./,c=>c.toUpperCase()),lines:[]};return;}
      if(/^## /.test(l))cur=null;else if(cur&&/^[-*] /.test(l))cur.lines.push(l.slice(2).replace(/[*`]/g,''));
    });
    return by;
  }
  async function load(){
    say('');$('retry').hidden=true;
    try{
      const get=u=>fetch(u,{cache:'no-store'}).then(r=>{if(!r.ok)throw new Error('Could not load the versions. Try again.');return r;});
      const [st,past,md]=await Promise.all([api('state'),get('/updates/versions.json').then(r=>r.json()),get('/CHANGELOG.md').then(r=>r.text())]);
      const by=notes(md),newest=Object.keys(by)[0];
      state=st;list=[newest,...past.map(v=>v.v).filter(v=>v!==newest)].map((v,i)=>({v,newest:!i,...(by[v]||{title:'',date:'',lines:[]})}));
      draw();
    }catch(e){say(e.message,true);$('retry').hidden=!!e.signin;}
  }
  const live=v=>state.back?v.v===state.back:v.newest;
  function draw(){
    const now=list.find(live)||{v:state.back,title:'',date:''};
    $('now').hidden=false;$('nowV').textContent=now.v;$('nowT').textContent=now.title;$('nowW').textContent=state.back?'An earlier version':'The newest version';
    $('newest').hidden=!state.back;$('newest').textContent='Back to the newest, '+list[0].v;
    $('connect').hidden=state.ready;$('linked').hidden=!state.ready;$('repoName').textContent=state.repo||'';
    if(!state.ready&&!$('repo').value)$('repo').value=state.repo||'';
    $('all').hidden=false;
    $('list').innerHTML=list.slice(0,shown).map((v,i)=>`<details${live(v)?' class="on"':''}><summary><span><b>${esc(v.title||'Version '+v.v)}</b><small>${esc(v.v)}${v.date?', '+esc(v.date):''}</small></span>${live(v)?'<em>Live</em>':v.newest?'<em class="q">Newest</em>':''}</summary>`
      +`<div>${v.lines.length?'<ul>'+v.lines.slice(0,8).map(l=>`<li>${esc(l)}</li>`).join('')+'</ul>':'<p>No notes for this one.</p>'}`
      +(live(v)?'':`<button type="button" data-i="${i}"${state.ready?'':' disabled'}>${v.newest?'Back to the newest':'Switch to '+esc(v.v)}</button>`)+'</div></details>').join('');
    $('more').hidden=shown>=list.length;
  }
  function ask(v){
    target=v;
    $('askT').textContent=v.newest?'Go back to the newest version?':'Switch everyone to '+v.v+'?';
    $('askP').textContent=v.newest?'Everyone gets version '+v.v+' again in about a minute.':'Everyone gets the site as it was then, in about a minute. Records stay as they are, and you can come back to the newest here at any time.';
    $('askL').hidden=v.newest;$('ask').showModal();
  }
  async function go(){
    const v=target;$('ask').close();
    $('work').hidden=false;scrollTo(0,0);document.body.classList.add('busy');step('Preparing the files');
    try{const r=await api('go',{version:v.newest?'newest':v.v});state.back=r.back;}
    catch(e){$('work').hidden=true;document.body.classList.remove('busy');say(e.message,true);scrollTo(0,0);return;}
    const t0=Date.now();
    for(;;){
      const s=Math.round((Date.now()-t0)/1000);
      step('Putting '+v.v+' live, '+s+' s');
      try{const sw=await fetch('/sw.js?'+Date.now(),{cache:'no-store'}).then(r=>r.text());if(new RegExp("-v"+v.v.replace(/\./g,'\\.')+"'").test(sw))break;}catch(e){}
      if(s>300){step('This is taking longer than usual. It normally finishes by itself: open the app in a few minutes.');document.body.classList.remove('busy');$('open').hidden=false;return;}
      await new Promise(r=>setTimeout(r,3000));
    }
    step(v.v+' is live');document.body.classList.remove('busy');$('work').classList.add('done');$('open').hidden=false;draw();
  }
  const step=t=>{$('step').textContent=t;};
  async function connect(e){
    e.preventDefault();const b=$('save');b.disabled=true;b.textContent='Checking';say('');
    try{state=await api('connect',{repo:$('repo').value,token:$('token').value});$('token').value='';draw();say('Connected. Pick a version below.');}
    catch(x){say(x.message,true);}
    b.disabled=false;b.textContent='Connect';
  }
  theme();insets();
  $('connect').addEventListener('submit',connect);
  $('retry').onclick=load;$('more').onclick=()=>{shown=list.length;draw();};
  $('newest').onclick=()=>ask(list[0]);
  $('list').onclick=e=>{const b=e.target.closest('button');if(b)ask(list[+b.dataset.i]);};
  $('askNo').onclick=()=>$('ask').close();$('askYes').onclick=go;
  $('unlink').onclick=async()=>{if(!confirm('Remove the GitHub token from the server?'))return;try{await api('disconnect');load();}catch(e){say(e.message,true);}};
  load();
})();
