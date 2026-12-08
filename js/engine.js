// 게임 엔진: 같은 인터페이스로 오프라인(LocalEngine)과 서버(RemoteEngine)를 감싼다.
// call(op,args) → 결과. state는 항상 최신 상태. on(fn)으로 변경 알림.
import * as R from './rules.js';
import {IT,BY,openAt,crowd,hs,worth,mkt,won} from './core.js';

const KEY='openrun-v2';
const NAMES=['새벽러너','줄서기장인','덩크헌터','리셀왕','번호표','삼바러','캠핑족','빵순이','시계덕후','레고마니아','포카수집','오픈런중독','텐트족','한정판헌터','성수동','한남동','대전빵투어','라부부맘','조던1','클릭천재'];
const botName=k=>NAMES[Math.floor(hs('n'+k)*NAMES.length)]+(10+Math.floor(hs('m'+k)*89));

class Base{
  constructor(){this.fns=new Set();this.feedItems=[];this.mode='local'}
  on(fn){this.fns.add(fn);return()=>this.fns.delete(fn)}
  emit(type,data){for(const f of this.fns)f(type,data)}
  now(){return Date.now()+(this.off||0)}
}

// ---------- 오프라인: 이 브라우저에만 저장 ----------
export class LocalEngine extends Base{
  constructor(){super();this.mode='local';
    let s=null;try{s=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
    this.state=Object.assign(R.newState(),s||{});
    const S=this.state;S.inv=S.inv.filter(o=>BY[o.id]);S.raf=S.raf.filter(r=>BY[r.id]);S.st=Object.assign(R.newState().st,S.st||{});
    for(const o of S.inv)S.dex[o.id]=1;
  }
  async init(){R.daily(this.state,this.now());this.save();return this.state}
  save(){try{localStorage.setItem(KEY,JSON.stringify(this.state))}catch(e){}}
  async call(op,a={}){
    const S=this.state,now=this.now();let r;
    switch(op){
      case 'practice':r=R.practice(S,a.id,now);break;
      case 'fcfsEnter':r=R.fcfsEnter(S,a.id,a.sz,now,{});break;
      case 'fcfsPay':r=R.fcfsPay(S,now);if(r.ok)this.pushFeed({nick:S.nick||'나',kind:'win',id:S.tk.id,serial:r.serial,me:1});break;
      case 'fcfsLeave':r=R.fcfsLeave(S);break;
      case 'raffleEnter':r=R.raffleEnter(S,a.id,a.sz,now);break;
      case 'buy':r=R.buy(S,a.id,a.sz,now);break;
      case 'sell':r=R.sell(S,a.u,now);break;
      case 'nick':S.nick=String(a.nick||'').trim().slice(0,12);r=S.nick;break;
      case 'read':for(const l of S.log)l.read=true;break;
      case 'reset':this.state=R.newState(S.nick);R.daily(this.state,now);this.save();this.emit('state');return;
      default:throw new R.GameError('알 수 없는 요청');
    }
    this.save();this.emit('state');return r;
  }
  // 1초마다 호출: 추첨 발표 + 가상 피드
  tick(){
    const out=R.settle(this.state,this.now());if(out.length){this.save();this.emit('state');this.emit('results',out)}
    this.simFeed();
  }
  pushFeed(f){f.t=f.t||this.now();this.feedItems.unshift(f);this.feedItems.length=Math.min(this.feedItems.length,30);this.emit('feed',f)}
  simFeed(){ // 다른 사람들의 당첨·거래 소식 (오프라인에서는 가상)
    const now=this.now(),slot=Math.floor(now/7000);if(slot===this.lastSlot)return;this.lastSlot=slot;
    if(hs('f'+slot)>0.55)return;
    const it=IT[Math.floor(hs('i'+slot)*IT.length)],kind=hs('k'+slot)<0.55?'win':'sell';
    this.pushFeed({nick:botName(slot),kind,id:it.id,serial:1+Math.floor(hs('s'+slot)*it.stock),price:mkt(it,now),bot:1});
  }
  room(){return 0}
  async rank(){ // 오프라인: 가상의 경쟁자 + 나
    const now=this.now(),me={nick:this.state.nick||'나',worth:worth(this.state,now),me:1};
    const L=[];for(let k=0;k<29;k++){const base=300000*Math.pow(1+hs('r'+k)*60,1.15);L.push({nick:botName(k*13+5),worth:Math.round(base*(1+0.2*Math.sin(now/36e5/6+k))/1000)*1000,bot:1})}
    L.push(me);return L.sort((a,b)=>b.worth-a.worth);
  }
}

// ---------- 서버 모드 ----------
export class RemoteEngine extends Base{
  constructor(base){super();this.mode='remote';this.base=base.replace(/\/$/,'');this.token=localStorage.getItem(KEY+'-token')||'';this.rooms={};this.online=0}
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
    this.listen();return this.state;
  }
  listen(){
    if(this.es)this.es.close();
    const es=this.es=new EventSource(this.base+'/api/events?token='+encodeURIComponent(this.token));
    es.addEventListener('state',e=>{this.state=JSON.parse(e.data);this.emit('state')});
    es.addEventListener('results',e=>this.emit('results',JSON.parse(e.data)));
    es.addEventListener('feed',e=>{const f=JSON.parse(e.data);this.feedItems.unshift(f);this.feedItems.length=Math.min(this.feedItems.length,30);this.emit('feed',f)});
    es.addEventListener('rooms',e=>{const j=JSON.parse(e.data);this.rooms=j.rooms;this.online=j.online;this.emit('rooms')});
    es.onerror=()=>this.emit('conn',false);es.onopen=()=>this.emit('conn',true);
  }
  async call(op,a={}){
    if(op==='reset'){const j=await this.req('/api/op',{op});this.state=j.state;this.emit('state');return}
    const j=await this.req('/api/op',{op,args:a});this.state=j.state;this.emit('state');return j.result;
  }
  tick(){}
  room(key){return this.rooms[key]||0}
  async watch(key){try{await this.req('/api/room',{key:key||''})}catch(e){}}
  async rank(){const j=await this.req('/api/rank');return j.rank.map(r=>({...r,me:r.nick===this.state.nick}))}
  logout(){localStorage.removeItem(KEY+'-token');this.token='';if(this.es)this.es.close()}
}

// 서버 주소: ?server=URL > localStorage > config.js > 같은 출처(서버가 정적 파일도 서빙할 때)
export async function pickServer(){
  const q=new URLSearchParams(location.search).get('server');
  if(q!==null){if(q)localStorage.setItem(KEY+'-server',q);else localStorage.removeItem(KEY+'-server')}
  const cands=[localStorage.getItem(KEY+'-server'),window.OPENRUN_SERVER,location.protocol.startsWith('http')?location.origin:null].filter(Boolean);
  for(const c of [...new Set(cands)]){
    // 설정된 서버는 무료 호스팅이 잠들어 있을 수 있어 최대 70초 기다린다 (깨우는 중 안내 표시)
    const far=c===window.OPENRUN_SERVER||c===localStorage.getItem(KEY+'-server'),wait=far?70000:2500;
    let note=null;const tm=far&&setTimeout(()=>{note=document.createElement('div');note.className='wake';note.innerHTML='<b>서버 깨우는 중…</b><span>무료 서버라 잠들어 있었어요. 최대 1분 걸려요</span><button>오프라인으로 하기</button>';
      note.querySelector('button').onclick=()=>ctl.abort();document.body.append(note)},2000);
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),wait);
    try{const r=await fetch(c.replace(/\/$/,'')+'/api/hello',{signal:ctl.signal});if(r.ok&&(await r.json()).app==='openrun')return c}catch(e){}
    finally{clearTimeout(to);clearTimeout(tm);note?.remove()}
  }
  return null;
}
