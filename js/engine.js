// 게임 엔진: 같은 인터페이스로 오프라인(LocalEngine)과 서버(RemoteEngine)를 감싼다.
// call(op,args) → 결과. state는 항상 최신 상태. on(fn)으로 변경 알림.
import * as R from './rules.js';
import {IT,BY,openAt,crowd,hs,worth,mkt,won,sizes,bid} from './core.js';

const KEY='openrun-v2';
const NAMES=['새벽러너','줄서기장인','덩크헌터','리셀왕','번호표','삼바러','캠핑족','빵순이','시계덕후','레고마니아','포카수집','오픈런중독','텐트족','한정판헌터','성수동','한남동','대전빵투어','라부부맘','조던1','클릭천재'];
const botName=k=>NAMES[Math.floor(hs('n'+k)*NAMES.length)]+(10+Math.floor(hs('m'+k)*89));
// 오프라인 경쟁자 29명 (랭킹·교환 상대)
const BOTS=[];for(let k=0;k<29;k++){let nick=botName(k*13+5);while(BOTS.some(b=>b.nick===nick))nick+='7';BOTS.push({nick,base:300000*Math.pow(1+hs('r'+k)*60,1.15),k})}
function botInv(b,now){ // 자산 규모에 맞는 보관함을 결정적으로 만든다
  const S=R.fixState(R.newState(b.nick));S.coins=0;const budget=b.base*0.45,cnt=3+Math.floor(hs(b.nick+'c')*6);
  const pool=IT.filter(i=>{const v=mkt(i,now);return v<=budget/2&&v>=budget/60}).sort((a,c)=>c.pop-a.pop);
  for(let j=0;j<cnt+4&&S.inv.length<cnt&&pool.length;j++){const it=pool[Math.floor(Math.pow(hs(b.nick+'i'+j),1.8)*pool.length)],L=sizes(it);if(S.inv.some(o=>o.id===it.id))continue;
    S.inv.push({u:++S.seq,id:it.id,sz:L[Math.floor(hs(b.nick+'z'+j)*L.length)],s:1+Math.floor(hs(b.nick+'s'+j)*it.stock),paid:it.price,t:now-864e5,via:j%3?'선착순':'추첨'})}
  return S;
}

class Base{
  constructor(){this.fns=new Set();this.feedItems=[];this.mode='local'}
  on(fn){this.fns.add(fn);return()=>this.fns.delete(fn)}
  emit(type,data){for(const f of this.fns)f(type,data)}
  now(){return Date.now()+(this.off||0)}
}

// ---------- 오프라인: 이 브라우저에만 저장 ----------
export class LocalEngine extends Base{
  constructor(){super();this.mode='local';this.tc=0;
    let s=null;try{s=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
    this.state=Object.assign(R.newState(),s||{});
    const S=R.fixState(this.state);S.trades=S.trades||[];S.inv=S.inv.filter(o=>BY[o.id]);S.raf=S.raf.filter(r=>BY[r.id]);
    for(const o of S.inv)S.dex[o.id]=1;
  }
  async init(){R.daily(this.state,this.now());R.progress(this.state,this.now());this.save();return this.state}
  save(){try{localStorage.setItem(KEY,JSON.stringify(this.state))}catch(e){}}
  async call(op,a={}){
    const S=this.state,now=this.now();let r;
    switch(op){
      case 'practice':r=R.practice(S,a.id,now);break;
      case 'fcfsEnter':r=R.fcfsEnter(S,a.id,a.sz,now,{},!!a.ir);break;
      case 'fcfsPay':r=R.fcfsPay(S,now);if(r.ok)this.pushFeed({nick:S.nick||'나',kind:'win',id:S.tk.id,serial:r.serial,me:1});break;
      case 'fcfsLeave':r=R.fcfsLeave(S);break;
      case 'fcfsSwitch':r=R.fcfsSwitch(S,a.sz,now,{});break;
      case 'fcfsBoost':r=R.fcfsBoost(S,now);break;
      case 'retail':r=R.retail(S,a.id,a.sz,now);break;
      case 'restockBuy':r=R.restockBuy(S,a.id,a.sz,now,{});this.pushFeed({nick:S.nick||'나',kind:'restock',id:a.id,me:1});break;
      case 'flashBuy':r=R.flashBuy(S,a.key,now,{});break;
      case 'boxOpen':r=R.boxOpen(S,a.box,now);if(r.grade==='legend'||r.item.x)this.pushFeed({nick:S.nick||'나',kind:'box',id:r.item.id,grade:r.grade,x:r.item.x||0,me:1});break;
      case 'raffleEnter':r=R.raffleEnter(S,a.id,a.sz,now);break;
      case 'buy':r=R.buy(S,a.id,a.sz,now);break;
      case 'sell':r=R.sell(S,a.u,now);break;
      case 'tradePropose':{const B=this.bot(a.to);if(!B)throw new R.GameError('없는 플레이어예요');
        if(S.trades.filter(t=>t.st==='open'&&t.from===S.nick).length>=R.TRADE.open)throw new R.GameError(`보낸 제안은 ${R.TRADE.open}개까지 열어둘 수 있어요`);
        r=R.tradeMake(S,B,a.give,a.get,a.msg,now,'t'+now.toString(36)+(++S.seq));r.wait=now+4000+hs(r.id)*8000;S.trades.unshift(r);S.trades.length=Math.min(S.trades.length,60);break}
      case 'tradeRespond':{const tr=S.trades.find(t=>t.id===a.id&&t.to===S.nick);if(!tr)throw new R.GameError('없는 제안이에요');const B=this.bot(tr.from);
        if(a.ok){try{r=R.tradeSwap(B,S,tr,now)}catch(e){this.save();this.emit('trades');throw e}this.pushFeed({nick:S.nick,kind:'trade',id:tr.give[0].id,with:tr.from,me:1})}
        else{tr.st='declined';tr.end=now;r=tr}break}
      case 'tradeCancel':{const tr=S.trades.find(t=>t.id===a.id&&t.from===S.nick&&t.st==='open');if(!tr)throw new R.GameError('취소할 수 없는 제안이에요');tr.st='canceled';tr.end=now;r=tr;break}
      case 'watch':r=R.watch(S,a.id,!!a.on);break;
      case 'claim':r=R.claim(S,a.id,now);break;
      case 'nick':S.nick=String(a.nick||'').trim().slice(0,12);r=S.nick;break;
      case 'read':for(const l of S.log)l.read=true;break;
      case 'reset':this.state=R.newState(S.nick);this.state.trades=[];R.daily(this.state,now);this.save();this.emit('state');return;
      default:throw new R.GameError('알 수 없는 요청');
    }
    const got=R.progress(S,now);this.save();this.emit('state');if(got.length)this.emit('ach',got);if(op.startsWith('trade'))this.emit('trades');return r;
  }
  // 1초마다 호출: 추첨 발표 + 가상 피드
  tick(){
    const out=R.settle(this.state,this.now());if(out.length){this.save();this.emit('state');this.emit('results',out)}
    this.simFeed();this.botTrades();
    if(++this.tc%10===0){const got=R.progress(this.state,this.now());if(got.length){this.save();this.emit('state');this.emit('ach',got)}}
  }
  pushFeed(f){f.t=f.t||this.now();this.feedItems.unshift(f);this.feedItems.length=Math.min(this.feedItems.length,30);this.emit('feed',f)}
  simFeed(){ // 다른 사람들의 당첨·거래 소식 (오프라인에서는 가상)
    const now=this.now(),slot=Math.floor(now/7000);if(slot===this.lastSlot)return;this.lastSlot=slot;
    if(hs('f'+slot)>0.55)return;
    const it=IT[Math.floor(hs('i'+slot)*IT.length)],kind=hs('k'+slot)<0.55?'win':'sell';
    const x=hs('x'+slot)<0.04?1:0;
    this.pushFeed({nick:botName(slot),kind,id:it.id,serial:1+Math.floor(hs('s'+slot)*it.stock),price:mkt(it,now)*(x&&kind==='sell'?4:1),x,bot:1});
  }
  // ----- 교환 상대(가상) -----
  bot(nick){const b=BOTS.find(x=>x.nick===nick);if(!b)return null;const S=this.state;S.bots=S.bots||{};
    if(!S.bots[nick])S.bots[nick]=botInv(b,this.now());const B=S.bots[nick];B.st=Object.assign(R.newState().st,B.st||{});B.dex=B.dex||{};B.log=[];return B}
  get tradeList(){return this.state.trades||[]}
  async player(nick){if(nick===this.state.nick)return {nick,worth:worth(this.state,this.now()),inv:this.state.inv,me:1};
    const B=this.bot(nick);if(!B)throw new R.GameError('없는 플레이어예요');this.save();return {nick,worth:this.botWorth(nick),inv:B.inv,bot:1}}
  async owners(id){const L=[];for(const b of BOTS){const B=this.bot(b.nick),m=B.inv.filter(o=>o.id===id);if(m.length)L.push({nick:b.nick,n:m.length,sz:[...new Set(m.map(o=>o.sz))]})}this.save();return L}
  botSeason(b,sid){return Math.round(b.base*(hs(b.nick+'s'+sid)-0.3)*0.25*Math.min(1,(this.now()-R.seasonStart(sid))/(5*864e5)+0.15)/1000)*1000}
  async hall(){const now=this.now(),sid=R.seasonId(now),L=[];
    for(let k=1;k<=4;k++){const id=sid-k,top=BOTS.map(b=>({nick:b.nick,score:Math.round(b.base*(hs(b.nick+'s'+id)-0.3)*0.25/1000)*1000}));
      const mine=(this.state.seasons||[]).find(x=>x.id===id);if(mine)top.push({nick:this.state.nick,score:mine.score,me:1});
      top.sort((a,c)=>c.score-a.score);L.push({id,label:R.seasonLabel(id),top:top.slice(0,3)})}return L}
  botWorth(nick){const b=BOTS.find(x=>x.nick===nick),now=this.now();return Math.round(b.base*(1+0.2*Math.sin(now/36e5/6+b.k))/1000)*1000}
  // 가상 상대의 응답 + 가끔 먼저 제안하기
  botTrades(){
    const S=this.state,now=this.now();if(!S.trades)return;let ch=false;
    for(const tr of S.trades){
      if(tr.st==='open'&&now-tr.t>R.TRADE.ttl){tr.st='expired';tr.end=now;ch=true;continue}
      if(tr.st!=='open'||tr.from!==S.nick||now<tr.wait)continue;
      const B=this.bot(tr.to),vg=R.tradeVal(tr.give,now),vw=R.tradeVal(tr.get,now),want=0.92+hs(tr.id+'w')*0.3; // 받는 가치가 주는 가치의 92~122% 이상이면 수락
      ch=true;
      if(vg>=vw*want){try{R.tradeSwap(S,B,tr,now);this.pushFeed({nick:S.nick,kind:'trade',id:tr.get[0].id,with:tr.to,me:1});this.emit('tradeDone',tr)}catch(e){this.emit('tradeDone',tr)}}
      else{R.tradeDecline(S,tr,now,vg<vw*0.7?'"너무 손해예요" 하고 거절했어요':'"조금만 더 얹어주세요" 하고 거절했어요');this.emit('tradeDone',tr)}
    }
    // 2분 30초마다 절반 확률로 가상 플레이어가 내 물건에 교환을 제안
    const slot=Math.floor(now/150e3);
    if(slot!==S.botSlot&&S.inv.length&&S.nick){S.botSlot=slot;ch=true;
      const incoming=S.trades.filter(t=>t.st==='open'&&t.to===S.nick).length;
      if(incoming<3&&hs('bp'+slot+S.nick)<0.5){
        const mine=S.inv.filter(o=>R.tradeVal([o],now)>0),o=mine[Math.floor(hs('bo'+slot)*mine.length)];
        const b=BOTS[Math.floor(hs('bb'+slot)*BOTS.length)],B=o&&this.bot(b.nick);
        if(B){const target=R.tradeVal([o],now)*(1.02+hs('bt'+slot)*0.2),cand=B.inv.map(x=>({x,v:R.tradeVal([x],now)})).filter(c=>c.v>0).sort((p,q)=>q.v-p.v);
          let pick=[],sum=0;for(const c of cand){if(sum>=target*0.97)break;if(sum+c.v<=target*1.35){pick.push(c.x);sum+=c.v}if(pick.length>=3)break}
          if(pick.length&&sum>=target*0.95){const msgs=['이거 꼭 갖고 싶었어요!','조금 얹어서 드려요','사이즈 교환 원해요','시세보다 좋게 드릴게요'];
            const tr=R.tradeMake(B,S,pick.map(x=>x.u),[o.u],msgs[Math.floor(hs('bm'+slot)*msgs.length)],now,'b'+slot.toString(36)+b.k);
            if(!S.trades.some(t=>t.id===tr.id)){S.trades.unshift(tr);this.emit('tradeNew',tr)}}}
      }
    }
    if(ch){this.save();this.emit('state');this.emit('trades')}
  }
  room(){return 0}
  async rank(){ // 오프라인: 가상의 경쟁자 + 나
    const now=this.now(),me={nick:this.state.nick||'나',worth:worth(this.state,now),season:R.seasonScore(this.state,now),me:1};
    const sid=R.seasonId(now),L=BOTS.map(b=>({nick:b.nick,worth:this.botWorth(b.nick),season:this.botSeason(b,sid),bot:1}));
    L.push(me);return L.sort((a,b)=>b.worth-a.worth);
  }
}

// ---------- 서버 모드 ----------
export class RemoteEngine extends Base{
  constructor(base){super();this.mode='remote';this.base=base.replace(/\/$/,'');this.token=localStorage.getItem(KEY+'-token')||'';this.rooms={};this.online=0;this.tradeList=[]}
  async req(path,body){
    const r=await fetch(this.base+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(this.token?{authorization:'Bearer '+this.token}:{})},body:body?JSON.stringify(body):undefined});
    const j=await r.json().catch(()=>({error:'서버 응답을 읽지 못했어요'}));
    if(!r.ok||j.error){const e=new R.GameError(j.error||('서버 오류 '+r.status));e.status=r.status;throw e}
    return j;
  }
  async init(nick){
    const t0=Date.now(),h=await this.req('/api/hello');this.off=h.now-(t0+Date.now())/2;
    if(!this.token){if(!nick)return null;const j=await this.req('/api/join',{nick});this.token=j.token;localStorage.setItem(KEY+'-token',j.token)}
    try{const j=await this.req('/api/state');this.state=j.state}catch(e){if(e.status===401){this.token='';localStorage.removeItem(KEY+'-token');return null}throw e}
    this.feedItems=(await this.req('/api/feed')).feed||[];
    await this.loadTrades();this.listen();return this.state;
  }
  listen(){
    if(this.es)this.es.close();
    const es=this.es=new EventSource(this.base+'/api/events?token='+encodeURIComponent(this.token));
    es.addEventListener('state',e=>{this.state=JSON.parse(e.data);this.emit('state')});
    es.addEventListener('results',e=>this.emit('results',JSON.parse(e.data)));
    es.addEventListener('feed',e=>{const f=JSON.parse(e.data);this.feedItems.unshift(f);this.feedItems.length=Math.min(this.feedItems.length,30);this.emit('feed',f)});
    es.addEventListener('trades',async e=>{const ev=JSON.parse(e.data);await this.loadTrades();this.emit('trades');
      const tr=this.tradeList.find(t=>t.id===ev.id);if(tr&&ev.ev==='new'&&tr.to===this.state.nick)this.emit('tradeNew',tr);if(tr&&ev.ev!=='new'&&tr.from===this.state.nick)this.emit('tradeDone',tr)});
    es.addEventListener('ach',e=>this.emit('ach',JSON.parse(e.data)));
    es.addEventListener('chat',e=>this.emit('chat',JSON.parse(e.data)));
    es.addEventListener('rooms',e=>{const j=JSON.parse(e.data);this.rooms=j.rooms;this.online=j.online;this.emit('rooms')});
    es.onerror=()=>this.emit('conn',false);es.onopen=()=>this.emit('conn',true);
  }
  async call(op,a={}){
    if(op==='reset'){const j=await this.req('/api/op',{op});this.state=j.state;this.emit('state');return}
    let j;try{j=await this.req('/api/op',{op,args:a})}catch(e){if(op.startsWith('trade')){await this.loadTrades();this.emit('trades')}throw e}
    this.state=j.state;this.emit('state');if(op.startsWith('trade')){await this.loadTrades();this.emit('trades')}return j.result;
  }
  tick(){}
  async loadTrades(){try{this.tradeList=(await this.req('/api/trades')).trades||[]}catch(e){this.tradeList=this.tradeList||[]}}
  async player(nick){return this.req('/api/player?nick='+encodeURIComponent(nick))}
  async owners(id){return (await this.req('/api/owners?id='+encodeURIComponent(id))).owners}
  async hall(){return (await this.req('/api/hall')).hall}
  room(key){return this.rooms[key]||0}
  async watch(key){try{await this.req('/api/room',{key:key||''})}catch(e){}}
  // 채팅: 확성기(to 없음) / 1:1(to=닉네임)
  async chat(){return this.req('/api/chat')}
  async chatWith(nick){return this.req('/api/chat?with='+encodeURIComponent(nick))}
  async say(text,to){return (await this.req('/api/chat',{text,...(to?{to}:{})})).msg}
  async chatRead(nick){try{await this.req('/api/chat/read',{with:nick})}catch(e){}}
  async rank(){const j=await this.req('/api/rank');return j.rank.map(r=>({...r,me:r.nick===this.state.nick}))}
  logout(){localStorage.removeItem(KEY+'-token');this.token='';if(this.es)this.es.close()}
}

// 서버 주소: ?server=URL > localStorage > 같은 출처(서버가 정적 파일도 서빙할 때) > config.js
export async function pickServer(){
  const q=new URLSearchParams(location.search).get('server');
  if(q!==null){if(q)localStorage.setItem(KEY+'-server',q);else localStorage.removeItem(KEY+'-server')}
  const cands=[localStorage.getItem(KEY+'-server'),location.protocol.startsWith('http')?location.origin:null,window.OPENRUN_SERVER].filter(Boolean);
  for(const c of [...new Set(cands)]){
    // 설정된 서버는 무료 호스팅이 잠들어 있을 수 있어 최대 70초 기다린다 (깨우는 중 안내 표시)
    if(!navigator.onLine)break; // 인터넷이 없으면 바로 오프라인 모드
    const far=c===window.OPENRUN_SERVER||c===localStorage.getItem(KEY+'-server'),wait=far?70000:2500;
    let note=null;const tm=far&&setTimeout(()=>{note=document.createElement('div');note.className='wake';note.innerHTML='<b>서버 깨우는 중…</b><span>무료 서버라 잠들어 있었어요. 최대 1분 걸려요</span><button>오프라인으로 하기</button>';
      note.querySelector('button').onclick=()=>ctl.abort();document.body.append(note)},2000);
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),wait);
    try{const r=await fetch(c.replace(/\/$/,'')+'/api/hello',{signal:ctl.signal});if(r.ok&&(await r.json()).app==='openrun')return c}catch(e){}
    finally{clearTimeout(to);clearTimeout(tm);note?.remove()}
  }
  return null;
}
