// Typed dates in the chosen order (Settings > Date format), formatted as you type,
// plus the calendar button. The original <input type=date> stays hidden and keeps the yyyy-mm-dd value.
const DATE_FMTS={
  dmy:{label:'DD/MM/YYYY',order:['d','m','y'],loc:'en-GB'},
  mdy:{label:'MM/DD/YYYY',order:['m','d','y'],loc:'en-US'},
  ymd:{label:'YYYY/MM/DD',order:['y','m','d'],loc:'en-GB'}
};
function dateFmtId(){const f=typeof state!=='undefined'&&state&&state.settings&&state.settings.dateFormat;return DATE_FMTS[f]?f:'dmy';}
function dateFmt(){return DATE_FMTS[dateFmtId()];}
// Locale for dates written with month names: day first unless MM/DD.
function dfLocale(){return dateFmt().loc;}
const DF_VAL=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
function dfDays(m,y){if(!m)return 31;return m===2?(y&&!(y%4===0&&(y%100!==0||y%400===0))?28:29):[4,6,9,11].includes(m)?30:31;}
function dfShow(iso){
  const p=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||'');if(!p)return '';
  const v={y:p[1],m:p[2],d:p[3]};return dateFmt().order.map(k=>v[k]).join('/');
}
// Numeric date for display, in the chosen order.
function fmtNumDate(d){const x=d instanceof Date?d:new Date(d);if(isNaN(x))return '';return dfShow(x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'));}
function dfYear(y){
  if(y.length===4)return +y;
  if(y.length!==2)return 0;
  const cy=new Date().getFullYear(),full=2000+ +y;
  return full>cy+25?full-100:full;
}
// Two digits that cannot start 19xx/20xx are a short year: 26 means 2026.
const dfShortYear=y=>y.length===2&&y!=='19'&&y!=='20';
// Reads loose typing ("7", "079", "7/9/26", "07092026") into parts and tidy text.
function dfParse(raw){
  const ord=dateFmt().order,v={d:'',m:'',y:''};let seg=0;
  const yr=()=>v.y.length===4?+v.y:0;
  const fixD=()=>{v.d=String(Math.min(Math.max(+v.d,1),dfDays(+v.m,yr()))).padStart(2,'0');};
  for(const ch of String(raw)){
    const k=ord[seg];if(!k)break;
    if(ch>='0'&&ch<='9'){
      if(k==='m'){
        v.m+=ch;
        if(v.m.length===1&&+v.m>1){v.m='0'+v.m;seg++;}
        else if(v.m.length===2){v.m=String(Math.min(Math.max(+v.m,1),12)).padStart(2,'0');seg++;}
      }else if(k==='d'){
        v.d+=ch;const max=dfDays(+v.m,yr());
        if(v.d.length===1&&+v.d>Math.floor(max/10)){v.d='0'+v.d;seg++;}
        else if(v.d.length===2){fixD();seg++;}
      }else{
        if(v.y.length<4)v.y+=ch;
        if(seg<2&&(v.y.length===4||dfShortYear(v.y))){if(v.y.length===2)v.y=String(dfYear(v.y));seg++;}
      }
    }else if('/-. ,'.includes(ch)&&seg<2&&v[k]){
      if(k==='m')v.m=String(Math.max(+v.m,1)).padStart(2,'0');
      else if(k==='d')fixD();
      else if(v.y.length===2)v.y=String(dfYear(v.y));
      else if(v.y.length!==4)continue;
      seg++;
    }
  }
  if(ord[2]==='y'&&dfShortYear(v.y))v.y=String(dfYear(v.y));
  // Month typed after the day (DD/MM): bring the day within that month.
  if(v.d.length===2&&v.m.length===2)fixD();
  const text=ord.slice(0,Math.min(seg,2)+1).map(k=>v[k]).join('/');
  return {m:v.m,d:v.d,y:v.y,seg,text,last:ord[2]};
}
// Full date from the parts, or '' when it is not a date yet. A missing final year means this year.
function dfIso(p){
  if(p.m.length!==2||p.d.length!==2)return '';
  const yr=p.y===''&&p.last==='y'?new Date().getFullYear():dfYear(p.y);
  if(!yr)return '';
  const d=Math.min(+p.d,dfDays(+p.m,yr));
  return yr+'-'+p.m+'-'+String(d).padStart(2,'0');
}
// Live: write the value as soon as the typing is a whole date.
function dfReady(p){return p.last==='y'?(p.y===''||p.y.length===2||p.y.length===4):p[p.last].length===2;}
function dfEnhance(nat){
  if(nat._df||!nat.parentNode)return;nat._df=1;
  const wrap=document.createElement('div');wrap.className='date-field';
  if(nat.style.flex){wrap.style.flex=nat.style.flex;nat.style.flex='';}
  const txt=document.createElement('input');
  txt.type='text';txt.className=nat.className;txt.inputMode='numeric';txt.placeholder=dateFmt().label.toLowerCase();nat._dfTxt=txt;
  txt.autocomplete='off';txt.spellcheck=false;txt.maxLength=10;
  if(nat.id){txt.id=nat.id+'Txt';document.querySelectorAll('label[for="'+nat.id+'"]').forEach(l=>l.htmlFor=txt.id);}
  txt.setAttribute('aria-label',nat.getAttribute('aria-label')||'Date');
  const btn=document.createElement('button');
  btn.type='button';btn.className='date-pick';btn.setAttribute('aria-label','Pick from calendar');
  btn.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  nat.parentNode.insertBefore(wrap,nat);wrap.append(txt,btn,nat);
  nat.className='date-native';nat.tabIndex=-1;nat.setAttribute('aria-hidden','true');
  // Code that sets .value keeps working and the text follows.
  Object.defineProperty(nat,'value',{configurable:true,get(){return DF_VAL.get.call(nat);},set(v){DF_VAL.set.call(nat,v);txt.value=dfShow(DF_VAL.get.call(nat));}});
  txt.value=dfShow(nat.value);
  const put=(iso,fire)=>{
    if(nat.min&&iso&&iso<nat.min)iso=nat.min;
    if(nat.max&&iso&&iso>nat.max)iso=nat.max;
    if(DF_VAL.get.call(nat)===iso)return;
    DF_VAL.set.call(nat,iso);
    nat.dispatchEvent(new Event('input',{bubbles:true}));
    if(fire)nat.dispatchEvent(new Event('change',{bubbles:true}));
  };
  txt.addEventListener('input',e=>{
    const atEnd=txt.selectionStart===txt.value.length;
    const p=dfParse(txt.value);
    if(atEnd){
      let t=p.text;
      if(/^delete/.test(e.inputType||''))t=t.replace(/\/$/,'');
      if(t!==txt.value)txt.value=t;
    }
    if(!txt.value)put('',false);
    else{const iso=dfIso(p);if(iso&&dfReady(p))put(iso,false);}
  });
  const commit=()=>{
    if(!txt.value.trim()){put('',true);return;}
    const iso=dfIso(dfParse(txt.value));
    if(iso)put(iso,true);
    else{put(txt._was||'',true);txt.classList.add('date-bad');setTimeout(()=>txt.classList.remove('date-bad'),1200);}
    txt.value=dfShow(DF_VAL.get.call(nat));
    nat.dispatchEvent(new Event('change',{bubbles:true}));
  };
  txt.addEventListener('focus',()=>{txt._was=DF_VAL.get.call(nat);});
  txt.addEventListener('blur',commit);
  txt.addEventListener('keydown',e=>{if(e.key==='Enter')commit();});
  btn.addEventListener('click',()=>{try{nat.showPicker();}catch(e){nat.focus();nat.click();}});
  nat.addEventListener('change',()=>{txt.value=dfShow(DF_VAL.get.call(nat));});
}
// After the format changes: new placeholder and text in every date field.
function dfRefresh(){document.querySelectorAll('input.date-native').forEach(n=>{const t=n._dfTxt;if(!t)return;t.placeholder=dateFmt().label.toLowerCase();t.value=dfShow(DF_VAL.get.call(n));});}
function dfScan(root){
  if(root.matches&&root.matches('input[type=date]'))dfEnhance(root);
  if(root.querySelectorAll)root.querySelectorAll('input[type=date]').forEach(dfEnhance);
}
function dfInit(){
  dfScan(document.body);
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1)dfScan(n);}).observe(document.body,{childList:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',dfInit);else dfInit();
