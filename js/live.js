// LIVE UPDATES: the database says "look again" when something changed on another device or in
// your circle, and the app reads it the usual way. The signal carries no data (see schema.sql).
// The admin can switch it off in the studio; the app then works as before, on opening and syncing.
let _liveFor=null,_liveChans=[],_liveTimer=0,_livePulls=[],_liveAway=0;
const liveWanted=()=>sbClient&&navigator.onLine&&siteLook.live!=='off'&&!(document.hidden&&Date.now()-_liveAway>60000)?(supabaseUser?supabaseUser.id:'guest'):null;
async function syncLive(){
  const want=liveWanted();if(want===_liveFor)return;
  _liveFor=want;_liveChans.splice(0).forEach(c=>sbClient.removeChannel(c));
  if(!want)return;
  try{await sbClient.realtime.setAuth();}catch(e){}
  if(_liveFor!==want)return;
  const join=(topic,back)=>{
    let told=false;
    _liveChans.push(sbClient.channel(topic,{config:{private:true}}).on('broadcast',{event:'change'},m=>liveNews(m.payload||{}))
      .subscribe(s=>{if(s==='SUBSCRIBED'){if(back)back(told);told=true;}}));
  };
  join('site');
  // What changed while nobody was listening: after a lost connection, or back from the background.
  if(want!=='guest')join('user:'+want,again=>{if(again||!lastSyncTime||Date.now()-lastSyncTime>20000){if(window._firstPullDone)liveData();liveCircle();sharedLoad();}});
}
function liveNews(m){
  if(m.by===LIVE_ME)return;   // this device's own save
  if(m.k==='data')liveData();
  else if(m.k==='circle')liveCircle();
  else if(m.k==='debt')sharedLoad();
  else if(m.k==='look'){_lookAt=0;fetchLook(Date.now());}
  else if(m.k==='post'){_annLoadedFor=null;loadAnnouncement();}
}
// A save touches several tables, so the signals come in bunches. Nothing moves under an open
// sheet or while typing; it waits for that to end.
function liveData(){clearTimeout(_liveTimer);_liveTimer=setTimeout(livePull,250);}
function livePull(){
  if(!supabaseUser||!window._firstPullDone)return;
  const typing=document.activeElement&&document.activeElement.matches('input,textarea,select');
  if(typing||document.body.classList.contains('modal-open')||document.hidden){_liveTimer=setTimeout(livePull,800);return;}
  // Two devices that keep answering each other must not go on for ever.
  const now=Date.now();_livePulls=_livePulls.filter(t=>now-t<120000);
  if(_livePulls.length>=25){_liveTimer=setTimeout(livePull,60000);return;}
  _livePulls.push(now);
  takeTurn(async uid=>{await mergeCloud(uid);renderAll();});
}
async function liveCircle(){
  if(!circleReady())return;
  const before=new Map(circlePeople('friend').concat(circlePeople('incoming')).map(id=>[id,circleStatus(id)])),known=circleState.loaded;
  await circleLoad(true);if(circleState.err)return;
  syncCircleBadge();if(el('circleModal').classList.contains('open')&&document.activeElement!==el('circleSearchInput'))renderCircle();
  if(el('circleFriendModal').classList.contains('open')&&circleViewId){
    if(circleStatus(circleViewId)!=='friend')closeModal('circleFriendModal');
    else circleFetchShared(circleViewId).then(d=>{circleShared=d;renderCircleFriend();});
  }
  if(!known)return;
  circlePeople('incoming').filter(id=>!before.has(id)).forEach(id=>toast(circleName(id)+' wants to join your circle','success'));
  circlePeople('friend').filter(id=>before.get(id)!=='friend'&&before.get(id)!=='incoming').forEach(id=>toast(circleName(id)+' is now in your circle','success'));
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){_liveAway=Date.now();setTimeout(()=>{if(document.hidden)syncLive();},61000);}
  else syncLive();
});
addEventListener('online',syncLive);addEventListener('offline',syncLive);
