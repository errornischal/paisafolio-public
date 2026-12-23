// THE NET WORTH RIDGE on Home: the real line, drawn as the nearest ridge of the landscape.
// drawRidge(points) with points [{date, v}], oldest first. Drag, hover or arrow keys read it.
const RIDGE_N=80,RIDGE_END=26;           // samples used while morphing; room for the end dot
const ridge={pts:[],xy:[],from:null,w:0,h:0,raf:0,at:-1,sig:'',seen:false};
const _r=s=>document.querySelector('#ridge '+s);
// Smooth without overshooting a reading (monotone cubic).
function ridgePath(p){
  if(p.length<2)return '';
  const n=p.length,dx=[],m=[],t=[];
  for(let i=0;i<n-1;i++){dx[i]=p[i+1][0]-p[i][0]||.01;m[i]=(p[i+1][1]-p[i][1])/dx[i];}
  t[0]=m[0];t[n-1]=m[n-2];
  for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:3*(dx[i-1]+dx[i])/((2*dx[i]+dx[i-1])/m[i-1]+(dx[i]+2*dx[i-1])/m[i]);
  let d=`M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for(let i=0;i<n-1;i++){const h=dx[i]/3;d+=`C${(p[i][0]+h).toFixed(1)} ${(p[i][1]+t[i]*h).toFixed(1)} ${(p[i+1][0]-h).toFixed(1)} ${(p[i+1][1]-t[i+1]*h).toFixed(1)} ${p[i+1][0].toFixed(1)} ${p[i+1][1].toFixed(1)}`;}
  return d;
}
function ridgeLayout(){
  const {pts,w,h}=ridge,t=pts.map(p=>+new Date(p.date)),t0=t[0],span=t[t.length-1]-t0;
  const v=pts.map(p=>p.v),lo=Math.min(...v),hi=Math.max(...v),top=30,bot=h-54;
  return pts.map((p,i)=>[span>0?(t[i]-t0)/span*(w-RIDGE_END):i/(pts.length-1)*(w-RIDGE_END),
    hi-lo<1e-6?(top+bot)/2:bot-(p.v-lo)/(hi-lo)*(bot-top)]);
}
// Heights at even steps, so two different ranges can morph into each other.
function ridgeSample(xy){
  const out=[],end=xy[xy.length-1][0];let j=0;
  for(let i=0;i<RIDGE_N;i++){const x=i/(RIDGE_N-1)*end;while(j<xy.length-2&&xy[j+1][0]<x)j++;
    const a=xy[j],b=xy[j+1]||a,k=b[0]>a[0]?(x-a[0])/(b[0]-a[0]):0;out.push([x,a[1]+(b[1]-a[1])*Math.min(1,Math.max(0,k))]);}
  return out;
}
function ridgePaint(xy){
  const d=ridgePath(xy),e=xy[xy.length-1];
  _r('.ridge-line').setAttribute('d',d);
  _r('.ridge-land').setAttribute('d',`${d}L${ridge.w} ${(e[1]+4).toFixed(1)}V${ridge.h}H0Z`);
  _r('.ridge-dot').style.transform=`translate(${e[0].toFixed(1)}px,${e[1].toFixed(1)}px)`;
}
function drawRidge(points,force){
  const box=el('ridge');if(!box)return;
  const w=box.clientWidth,h=box.clientHeight;if(!w)return;
  // One reading is a level line; none at all is the same line at zero.
  const now=new Date().toISOString();
  const pts=points.length>1?points:[{date:new Date(Date.now()-864e5).toISOString(),v:points.length?points[0].v:0},{date:now,v:points.length?points[0].v:0}];
  const sig=w+'x'+h+'|'+pts.map(p=>chartSigNum(p.v)).join(',')+'|'+pts[0].date.slice(0,10);
  if(!force&&sig===ridge.sig)return;
  const resized=ridge.w&&(ridge.w!==w||ridge.h!==h);
  const old=ridge.xy.length&&!resized?ridgeSample(ridge.xy):null;
  Object.assign(ridge,{pts,w,h,sig});ridge.xy=ridgeLayout();
  _r('#ridgeFill').setAttribute('y2',h);
  ridgeLabels();
  cancelAnimationFrame(ridge.raf);
  if(!ridge.seen){ridge.seen=true;ridgePaint(ridge.xy);
    if(!motionOff()){box.classList.add('draw');setTimeout(()=>box.classList.remove('draw'),1400);}
    return;}
  if(!old||motionOff()){ridgePaint(ridge.xy);return;}
  const to=ridgeSample(ridge.xy),t0=performance.now();
  _r('.ridge-high').style.opacity=0;
  const step=t=>{const k=Math.min(1,(t-t0)/460),e=1-Math.pow(1-k,4);
    if(k>=1){ridgePaint(ridge.xy);_r('.ridge-high').style.opacity='';return;}
    ridgePaint(to.map((p,i)=>[p[0],old[i][1]+(p[1]-old[i][1])*e]));ridge.raf=requestAnimationFrame(step);};
  ridge.raf=requestAnimationFrame(step);
}
// Dates under the line, and the summit named when it is clear of both ends.
function ridgeLabels(){
  const {pts,xy,w}=ridge,intra=currentPnlRange==='1d';
  const lbl=d=>intra?new Date(d).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):fmtDayShort(d);
  el('ridgeFrom').textContent=pts.length>1?lbl(pts[0].date):'';
  el('ridgeTo').textContent=currentPnlRange==='custom'?lbl(pts[pts.length-1].date):intra?'Now':'Today';
  let hi=0;pts.forEach((p,i)=>{if(p.v>pts[hi].v)hi=i;});
  const n=_r('.ridge-high'),[x,y]=xy[hi],gap=48;
  const show=pts.length>4&&!state.settings.hideBalance&&x>gap&&x<w-gap-RIDGE_END&&pts[hi].v>pts[pts.length-1].v*1.004;
  n.hidden=!show;if(!show)return;
  n.innerHTML=`<svg viewBox="0 0 12 8" aria-hidden="true"><path d="M0 8 4.5 1.5l2 2.5L8 2.5 12 8Z" fill="currentColor"/></svg>${esc(fmt(pts[hi].v))}`;
  const half=n.offsetWidth/2||30;
  n.style.transform=`translate(${Math.max(12,Math.min(w-half*2-12,x-half)).toFixed(1)}px,${(y-24).toFixed(1)}px)`;
}
// Read the line at reading i; -1 puts the headline back.
function ridgeAt(i){
  if(i===ridge.at)return;ridge.at=i;
  const box=el('ridge'),end=ridge.xy[ridge.xy.length-1];
  box.classList.toggle('on',i>=0);
  const p=i>=0?ridge.xy[i]:end;
  _r('.ridge-dot').style.transform=`translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`;
  if(i>=0)_r('.ridge-hair').style.transform=`translateX(${p[0].toFixed(1)}px)`;
  heroRead(i>=0?ridge.pts[i]:null,ridge.pts[0]);
}
function setupRidge(){
  const box=el('ridge');if(!box)return;
  const near=x=>{let b=0;ridge.xy.forEach((p,i)=>{if(Math.abs(p[0]-x)<Math.abs(ridge.xy[b][0]-x))b=i;});return b;};
  let down=false;
  const read=e=>{if(ridge.xy.length)ridgeAt(near(e.clientX-box.getBoundingClientRect().left));};
  box.addEventListener('pointerdown',e=>{down=true;try{box.setPointerCapture(e.pointerId);}catch(x){}read(e);haptic('tap');});
  box.addEventListener('pointermove',e=>{if(down||e.pointerType==='mouse')read(e);});
  const off=()=>{down=false;ridgeAt(-1);};
  box.addEventListener('pointerup',e=>{down=false;if(e.pointerType!=='mouse')off();});
  ['pointercancel','pointerleave','blur'].forEach(n=>box.addEventListener(n,off));
  box.addEventListener('keydown',e=>{
    const n=ridge.pts.length-1,i=ridge.at<0?n:ridge.at;
    const to={ArrowLeft:i-1,ArrowRight:i+1,ArrowDown:i-1,ArrowUp:i+1,Home:0,End:n}[e.key];
    if(to===undefined)return;e.preventDefault();ridgeAt(Math.max(0,Math.min(n,to)));
  });
  new ResizeObserver(()=>{if(ridge.pts.length&&(box.clientWidth!==ridge.w||box.clientHeight!==ridge.h))renderDashRidge();}).observe(box);
}
