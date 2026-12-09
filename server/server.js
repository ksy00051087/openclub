// 오픈런 클럽 서버: 정적 파일 + 게임 API + 실시간(SSE). 외부 패키지 없이 Node 22.13+ / 24 에서 실행.
//   node server/server.js        (PORT=8787, DATA_DIR=./data)
// 게임 규칙은 브라우저와 같은 js/rules.js · js/core.js 를 그대로 쓴다. 서버가 상태의 주인이라 조작이 불가능하다.
import http from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {randomUUID,randomInt,timingSafeEqual} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import * as R from '../js/rules.js';
import {makeVapid,sendPush} from './push.js';
import {cloud} from './cloud.js';
import {IT,BY,hs,mkt,bid,worth,openAt,dropKey,lastOpen,restocks,nextMain,sizes} from '../js/core.js';
R.setRng(()=>randomInt(1e9)/1e9);

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const PORT=+process.env.PORT||8787;
const DATA=path.resolve(process.env.DATA_DIR||path.join(ROOT,'data'));
const VERSION='0.9.5';
await mkdir(DATA,{recursive:true});

// ---------- 저장소 ----------
const db=new DatabaseSync(path.join(DATA,'openrun.db'));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,nick TEXT UNIQUE NOT NULL COLLATE NOCASE,state TEXT NOT NULL,created INTEGER,seen INTEGER);
CREATE TABLE IF NOT EXISTS feed(n INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,data TEXT);
CREATE TABLE IF NOT EXISTS drops(key TEXT PRIMARY KEY,data TEXT,t INTEGER);
CREATE TABLE IF NOT EXISTS subs(endpoint TEXT PRIMARY KEY,uid TEXT,data TEXT);
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS trades(id TEXT PRIMARY KEY,a TEXT,b TEXT,data TEXT,t INTEGER);`);
const q={
  byToken:db.prepare('SELECT * FROM users WHERE token=?'),
  byNick:db.prepare('SELECT id FROM users WHERE nick=?'),
  insert:db.prepare('INSERT INTO users(id,token,nick,state,created,seen) VALUES(?,?,?,?,?,?)'),
  save:db.prepare('UPDATE users SET state=?,nick=?,seen=? WHERE id=?'),
  all:db.prepare('SELECT id,nick,state FROM users'),
  feedAdd:db.prepare('INSERT INTO feed(t,data) VALUES(?,?)'),
  feedGet:db.prepare('SELECT data FROM feed ORDER BY n DESC LIMIT 30'),
  feedTrim:db.prepare('DELETE FROM feed WHERE n < (SELECT MAX(n)-200 FROM feed)'),
  dropGet:db.prepare('SELECT data FROM drops WHERE key=?'),
  dropPut:db.prepare('INSERT INTO drops(key,data,t) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data'),
  dropOld:db.prepare('DELETE FROM drops WHERE t<?'),
  kvGet:db.prepare('SELECT v FROM kv WHERE k=?'),
  kvPut:db.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v'),
  subPut:db.prepare('INSERT INTO subs(endpoint,uid,data) VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET uid=excluded.uid,data=excluded.data'),
  subDel:db.prepare('DELETE FROM subs WHERE endpoint=?'),
  subOf:db.prepare('SELECT data FROM subs WHERE uid=?'),
  subUids:db.prepare('SELECT DISTINCT uid FROM subs'),
  trPut:db.prepare('INSERT INTO trades(id,a,b,data,t) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data'),
  trAll:db.prepare('SELECT data FROM trades WHERE t>?'),
  trOld:db.prepare('DELETE FROM trades WHERE t<?'),
};

// 메모리 캐시: 접속한 사용자 상태. 바뀔 때마다 DB에 바로 쓴다.
// ---------- Supabase 백업 (SUPABASE_URL·SUPABASE_KEY가 있을 때만) ----------
const CL=cloud();
if(CL){
  const byId=db.prepare('SELECT * FROM users WHERE id=?'),b64=x=>Buffer.from(x).toString('base64url');
  const mirrorUser=id=>{const r=byId.get(id);if(r)CL.put('u:'+id,{id:r.id,token:r.token,nick:r.nick,created:r.created,seen:r.seen,state:JSON.parse(r.state)})};
  const wrap=(name,after)=>{const o=q[name];q[name]={run:(...a)=>{const r=o.run(...a);after(...a);return r}};return o};
  const raw={insert:wrap('insert',id=>mirrorUser(id)),save:wrap('save',(st,nick,seen,id)=>mirrorUser(id)),
    trPut:wrap('trPut',(id,a,b,data,t)=>CL.put('t:'+id,{a,b,t,data:JSON.parse(data)})),
    kvPut:wrap('kvPut',(k,v)=>CL.put('kv:'+k,{v})),
    subPut:wrap('subPut',(ep,uid,data)=>CL.put('s:'+b64(ep),{uid,data:JSON.parse(data)})),
    subDel:wrap('subDel',ep=>CL.del('s:'+b64(ep)))};
  // 디스크가 비어 있으면(재배포 직후) Supabase에서 되살린다
  if(!db.prepare('SELECT count(*) c FROM users').get().c){
    try{const rows=await CL.loadAll();let n=0;
      for(const {k,v} of rows){
        if(k.startsWith('u:')){raw.insert.run(v.id,v.token,v.nick,JSON.stringify(v.state),v.created||Date.now(),v.seen||Date.now());n++}
        else if(k.startsWith('t:'))raw.trPut.run(k.slice(2),v.a,v.b,JSON.stringify(v.data),v.t);
        else if(k.startsWith('kv:'))raw.kvPut.run(k.slice(3),v.v);
        else if(k.startsWith('s:'))raw.subPut.run(v.data.endpoint,v.uid,JSON.stringify(v.data));
      }
      console.log(`Supabase에서 복원: 사용자 ${n}명, 항목 ${rows.length}개`);
    }catch(e){console.error('복원 실패 — 빈 상태로 시작합니다:',e.message)}
  }
  const bye=async()=>{await CL.flush();process.exit(0)};process.on('SIGTERM',bye);process.on('SIGINT',bye);
}

const users=new Map(); // id → {id,nick,S}
function load(row){let u=users.get(row.id);if(u)return u;
  const S=R.fixState(Object.assign(R.newState(row.nick),JSON.parse(row.state)));
  S.inv=S.inv.filter(o=>BY[o.id]);S.raf=S.raf.filter(r=>BY[r.id]);
  u={id:row.id,nick:row.nick,S};users.set(row.id,u);return u}
function prog(u,now=Date.now()){const got=R.progress(u.S,now);if(got.length)toUser(u.id,'ach',got);return got}
function persist(u){u.S.nick=u.nick;q.save.run(JSON.stringify(u.S),u.nick,Date.now(),u.id)}
// 서버 시작 시 모든 사용자를 올려 둔다 (추첨 정산 때문에. 팀 시연 규모라 충분)
for(const row of q.all.all())load(row);

// ---------- 물물교환 ----------
// 제안은 메모리 + DB. a/b = 보낸/받은 사용자 id
const trades=new Map();for(const r of q.trAll.all(Date.now()-7*864e5)){const t=JSON.parse(r.data);trades.set(t.id,t)}
const userByNick=n=>{n=String(n||'').toLowerCase();for(const u of users.values())if(u.nick.toLowerCase()===n)return u;return null};
function trSave(t){q.trPut.run(t.id,t.a,t.b,JSON.stringify(t),t.t)}
const pubTrade=t=>{const {a,b,...x}=t;return x};
function trNotify(t,ev){for(const id of [t.a,t.b])toUser(id,'trades',{id:t.id,ev})}

// ---------- 채팅: 확성기(전체) + 1:1 ----------
// 메시지 {id,t,u:보낸 사람 id,x:내용}. 보낼 때 닉네임으로 바꾼다(닉 변경 반영). kv에 저장 → Supabase 백업도 같이 됨
const CHAT={all:100,dm:200,len:120,allGap:5000,dmGap:600};
const megaLog=JSON.parse(q.kvGet.get('chat:all')?.v||'[]');
const dmKey=(a,b)=>'dm:'+[a,b].sort().join('|');
const dmMem=new Map();function dmOf(k){let L=dmMem.get(k);if(!L){L=JSON.parse(q.kvGet.get(k)?.v||'[]');dmMem.set(k,L)}return L}
const dmIdx=new Map();function idxOf(uid){let x=dmIdx.get(uid);if(!x){x=JSON.parse(q.kvGet.get('dmi:'+uid)?.v||'{}');dmIdx.set(uid,x)}return x} // {상대 id: {t:마지막, r:읽은 시각}}
const idxSave=uid=>q.kvPut.run('dmi:'+uid,JSON.stringify(idxOf(uid)));
const nickOf=id=>users.get(id)?.nick||'(알 수 없음)';
const pubMsg=m=>({id:m.id,t:m.t,from:nickOf(m.u),x:m.x});
const lastSent=new Map();let msgSeq=0;
function chatText(s){const x=String(s||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,CHAT.len);if(!x)throw new R.GameError('메시지를 입력해 주세요');return x}
function chatGap(u,kind,gap,now){const k=u.id+kind,t=lastSent.get(k)||0;if(now-t<gap)throw new R.GameError(`${Math.ceil((gap-(now-t))/1000)}초 뒤에 다시 보낼 수 있어요`);lastSent.set(k,now)}
function dmList(u){const x=idxOf(u.id),out=[];
  for(const [pid,v] of Object.entries(x)){if(!users.has(pid))continue;const L=dmOf(dmKey(u.id,pid)),m=L[L.length-1];if(!m)continue;
    out.push({nick:nickOf(pid),t:m.t,last:m.x,mine:m.u===u.id?1:0,unread:L.filter(y=>y.u!==u.id&&y.t>(v.r||0)).length})}
  return out.sort((a,b)=>b.t-a.t).slice(0,50)}
function say(u,to,text,now){const x=chatText(text),m={id:now.toString(36)+(++msgSeq).toString(36),t:now,u:u.id,x};
  if(!to){chatGap(u,'all',CHAT.allGap,now);megaLog.push(m);if(megaLog.length>CHAT.all)megaLog.splice(0,megaLog.length-CHAT.all);
    q.kvPut.run('chat:all',JSON.stringify(megaLog));toAll('chat',{room:'all',m:pubMsg(m)});return pubMsg(m)}
  const B=userByNick(to);if(!B)throw new R.GameError('없는 플레이어예요');if(B.id===u.id)throw new R.GameError('나에게는 보낼 수 없어요');
  chatGap(u,'dm',CHAT.dmGap,now);const k=dmKey(u.id,B.id),L=dmOf(k);L.push(m);if(L.length>CHAT.dm)L.splice(0,L.length-CHAT.dm);q.kvPut.run(k,JSON.stringify(L));
  const ia=idxOf(u.id),ib=idxOf(B.id);ia[B.id]={...(ia[B.id]||{}),t:now,r:now};ib[u.id]={...(ib[u.id]||{}),t:now};idxSave(u.id);idxSave(B.id);
  const pm=pubMsg(m);toUser(u.id,'chat',{room:'dm',with:B.nick,m:pm});toUser(B.id,'chat',{room:'dm',with:u.nick,m:pm});
  push(B.id,{title:'💬 '+u.nick,body:x,chat:u.nick,tag:'dm-'+u.id});
  return pm}

// ---------- 드롭별 실제 플레이어 기록 (멀티플레이 경쟁) ----------
// key|sz → {e:[누른 시각...], w:실제 구매 수}
const drops=new Map();
function dropOf(k){let d=drops.get(k);if(!d){const r=q.dropGet.get(k);d=r?JSON.parse(r.data):{e:[],w:0,ru:[]};drops.set(k,d)}return d}
function dropSave(k){q.dropPut.run(k,JSON.stringify(drops.get(k)),Date.now())}

// ---------- 실시간 (SSE) ----------
const clients=new Map(); // id → Set(res)
const watching=new Map(); // id → {key,t}
function send(res,ev,data){res.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`)}
function toUser(id,ev,data){for(const res of clients.get(id)||[])send(res,ev,data)}
function toAll(ev,data){for(const set of clients.values())for(const res of set)send(res,ev,data)}
let feedMem=q.feedGet.all().map(r=>JSON.parse(r.data));
function pushFeed(f){f.t=f.t||Date.now();feedMem.unshift(f);feedMem.length=Math.min(feedMem.length,30);
  if(!f.bot){q.feedAdd.run(f.t,JSON.stringify(f));q.feedTrim.run()}toAll('feed',f)}

// ---------- 게임 요청 처리 ----------
function op(u,name,a={}){
  const S=u.S,now=Date.now();let r;
  switch(name){
    case 'practice':r=R.practice(S,a.id,now);break;
    case 'fcfsEnter':{
      const it=BY[a.id];if(!it)throw new R.GameError('없는 제품이에요');
      // 같은 회차·사이즈에 나보다 먼저 들어온 실제 플레이어 수와 이미 산 수를 반영
      const pre=S.tk;
      const k0=`${R_key(S,it,now)}${a.ir?'✦':''}|${a.sz}`,d=dropOf(k0);
      const before=d.e.filter(x=>x.u!==u.id&&x.at<now);
      const ctx={realAhead:before.length,minPos:before.reduce((m,x)=>Math.max(m,x.pos||0),0),realWon:d.w};
      r=R.fcfsEnter(S,a.id,a.sz,now,ctx,!!a.ir);
      if(r!==pre&&!d.e.some(x=>x.u===u.id)){d.e.push({u:u.id,at:now,pos:r.pos});dropSave(k0)}
      // 회차 전체(모든 사이즈)에 들어온 실제 플레이어
      if(r!==pre){const ka=`${r.key}|all`,da=dropOf(ka);if(!da.e.some(x=>x.u===u.id)){da.e.push({u:u.id,at:now});dropSave(ka)}
        if(da.e.length>=2)for(const x of da.e){const v=x.u===u.id?u:users.get(x.u);
          if(v&&v.S.tk&&v.S.tk.key===r.key&&R.markMulti(v.S.tk)&&v!==u){persist(v);toUser(v.id,'state',v.S)}}}
      break}
    case 'fcfsPay':{const tk=S.tk,da=tk?dropOf(`${tk.key}|all`):null,ds=tk?dropOf(`${tk.key}|${tk.sz}`):null;
      r=R.fcfsPay(S,now,tk?{real:{n:da.e.length,won:da.w,szWon:ds.w}}:{});
      if(r.ok&&tk){const k0=`${tk.key}|${tk.sz}`,d=dropOf(k0);d.w++;dropSave(k0);da.w++;dropSave(`${tk.key}|all`);
        pushFeed({nick:u.nick,kind:'win',id:tk.id,serial:r.serial,x:r.x,prac:tk.prac?1:0})}
      break}
    case 'fcfsLeave':r=R.fcfsLeave(S);break;
    case 'fcfsSwitch':{const tk=S.tk;if(!tk)throw new R.GameError('진행 중인 대기열이 없어요');
      const k0=`${tk.key}|${a.sz}`,d=dropOf(k0),before=d.e.filter(x=>x.u!==u.id&&x.at<now);
      r=R.fcfsSwitch(S,a.sz,now,{realAhead:before.length,minPos:before.reduce((m,x)=>Math.max(m,x.pos||0),0),realWon:d.w});
      d.e.push({u:u.id,at:now,pos:r.pos});dropSave(k0);break}
    case 'fcfsBoost':r=R.fcfsBoost(S,now);break;
    case 'retail':r=R.retail(S,a.id,a.sz,now);break;
    case 'restockBuy':{const it=BY[a.id];if(!it)throw new R.GameError('없는 제품이에요');const w=R.restockNow(it,now,S.prac[a.id]);
      const k0=w?`${w.key}|${a.sz}`:'',d=w?dropOf(k0):{w:0};
      r=R.restockBuy(S,a.id,a.sz,now,{realWon:d.w});d.w++;dropSave(k0);
      pushFeed({nick:u.nick,kind:'restock',id:a.id,x:r.x});break}
    case 'flashBuy':{const d=dropOf('flash|'+a.key);r=R.flashBuy(S,String(a.key),now,{taken:d.w>0});d.w++;dropSave('flash|'+a.key);
      pushFeed({nick:u.nick,kind:'flash',id:r.item.id,price:r.price});break}
    case 'boxOpen':r=R.boxOpen(S,a.box,now);if(r.grade==='legend'||r.item.x)pushFeed({nick:u.nick,kind:'box',id:r.item.id,grade:r.grade,x:r.item.x||0});break;
    case 'raffleEnter':r=R.raffleEnter(S,a.id,a.sz,now);
      {const d=dropOf(r.key+'|raf');d.e.push({u:u.id,at:now,sz:r.sz});dropSave(r.key+'|raf');r.real=d.e.length}
      break;
    case 'buy':r=R.buy(S,a.id,a.sz,now);break;
    case 'sell':r=R.sell(S,+a.u,now);if(r.price>r.item.paid*1.3)pushFeed({nick:u.nick,kind:'sell',id:r.item.id,price:r.price});break;
    case 'tradePropose':{const B=userByNick(a.to);if(!B)throw new R.GameError('없는 플레이어예요');
      if([...trades.values()].filter(t=>t.a===u.id&&t.st==='open').length>=R.TRADE.open)throw new R.GameError(`보낸 제안은 ${R.TRADE.open}개까지 열어둘 수 있어요`);
      const t=R.tradeMake(S,B.S,a.give,a.get,a.msg,now,randomUUID().slice(0,12));t.a=u.id;t.b=B.id;trades.set(t.id,t);trSave(t);persist(B);
      toUser(B.id,'state',B.S);trNotify(t,'new');push(B.id,{title:'🔁 교환 제안이 왔어요',body:`${u.nick}님: ${t.give.map(o=>BY[o.id].n).join(', ')}`,tab:'trade',tag:'trade'});r=pubTrade(t);break}
    case 'tradeRespond':{const t=trades.get(String(a.id));if(!t||t.b!==u.id)throw new R.GameError('없는 제안이에요');const A=users.get(t.a);
      if(a.ok){try{R.tradeSwap(A.S,S,t,now)}finally{trSave(t);trNotify(t,t.st)}
        push(A.id,{title:'🔁 교환 성사!',body:`${u.nick}님이 수락했어요`,tab:'trade',tag:'trade'});prog(A,now);persist(A);toUser(A.id,'state',A.S);pushFeed({nick:u.nick,kind:'trade',id:t.give[0].id,with:A.nick})}
      else{R.tradeDecline(A.S,t,now);trSave(t);persist(A);toUser(A.id,'state',A.S);trNotify(t,'declined')}
      r=pubTrade(t);break}
    case 'tradeCancel':{const t=trades.get(String(a.id));if(!t||t.a!==u.id||t.st!=='open')throw new R.GameError('취소할 수 없는 제안이에요');
      t.st='canceled';t.end=now;trSave(t);trNotify(t,'canceled');r=pubTrade(t);break}
    case 'watch':r=R.watch(S,a.id,!!a.on);break;
    case 'claim':r=R.claim(S,a.id,now);break;
    case 'nick':{const n=cleanNick(a.nick);const row=q.byNick.get(n);if(row&&row.id!==u.id)throw new R.GameError('이미 쓰는 닉네임이에요');const old=u.nick;u.nick=n;S.nick=n;for(const t of trades.values()){if(t.a===u.id)t.from=n;if(t.b===u.id)t.to=n;if(t.from===n||t.to===n)trSave(t)}void old;r=n;break}
    case 'read':for(const l of S.log)l.read=true;break;
    case 'reset':u.S=R.newState(u.nick);R.daily(u.S,now);break;
    default:throw new R.GameError('알 수 없는 요청');
  }
  prog(u,now);persist(u);return r;
}
// 사용자 기준 현재 회차 키 (연습 회차 포함)
function R_key(S,it,now){return dropKey(it,openAt(it,now,S.prac[it.id]))}
function cleanNick(s){const n=String(s||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,12);if(n.length<2)throw new R.GameError('닉네임은 2글자 이상이에요');return n}

// 1초마다: 추첨 발표, 오래된 대기실 정리
setInterval(()=>{
  const now=Date.now();
  for(const u of users.values()){
    if(!u.S.raf.some(r=>r.st==='wait'&&r.ann<=now))continue;
    const out=R.settle(u.S,now,()=>randomInt(1e9)/1e9);
    if(out.length){prog(u,now);persist(u);toUser(u.id,'state',u.S);toUser(u.id,'results',out);
      push(u.id,{title:out.some(r=>r.st==='win')?'🎉 추첨 당첨!':'추첨 결과가 나왔어요',body:out.map(r=>`${BY[r.id].n} ${r.st==='win'?'당첨':'미당첨'}`).join(', '),id:out[0].id,tag:'raf'});
      for(const r of out)if(r.st==='win')pushFeed({nick:u.nick,kind:'raffle',id:r.id,serial:r.serial,x:r.x||0,prac:r.prac?1:0})}
  }
},1000);
// ---------- 웹 푸시 ----------
let vapid=JSON.parse(q.kvGet.get('vapid')?.v||'null');if(!vapid){vapid=makeVapid();q.kvPut.run('vapid',JSON.stringify(vapid))}
async function push(uid,data){for(const r of q.subOf.all(uid)){const sub=JSON.parse(r.data);if(await sendPush(vapid,sub,data)==='gone')q.subDel.run(sub.endpoint)}}
// 5초마다: 메인 드롭 1분 전(알림 켠 모두), 관심 상품이 1분 안에 열리면 알림, 관심 상품·품절로 놓친 회차의 취소분이 30초 뒤 풀리면 예고 (회차마다 한 번)
const sentOpen=new Set();
setInterval(()=>{const now=Date.now(),M=nextMain(now),mainSoon=M.t-now>0&&M.t-now<=65e3;
  for(const {uid} of q.subUids.all()){const u=users.get(uid);if(!u)continue;const S=u.S,ids=new Set(Object.keys(S.watch||{}));
    // 메인 드롭 1분 전: 알림을 켠 모든 사람에게 (관심 상품 알림과 겹치면 한 번만)
    if(mainSoon){const k=uid+dropKey(M.it,M.t);if(!sentOpen.has(k)){sentOpen.add(k);push(uid,{title:'🔥 메인 드롭 1분 전',body:`${M.it.n} · ${Math.max(1,Math.round((M.t-now)/1000))}초 뒤`,id:M.it.id,tag:'main-'+M.t})}}
    for(const k of Object.keys(S.rw||{})){if(now-S.rw[k]>3600e3)continue;ids.add(k.split('@')[0])}
    for(const id of ids){const it=BY[id];if(!it)continue;
      if(S.watch?.[id]){const t=openAt(it,now),k=uid+dropKey(it,t);
        if(t-now>0&&t-now<=75e3&&!sentOpen.has(k)){sentOpen.add(k);push(uid,{title:`⏰ 곧 ${it.mode==='raffle'?'응모 시작':'오픈'}`,body:`${it.n} · ${Math.max(1,Math.round((t-now)/1000))}초 뒤`,id,tag:'open-'+id})}}
      if(it.mode!=='wait')continue;const t0=lastOpen(it,now),key=dropKey(it,t0);if(!S.watch?.[id]&&!S.rw?.[key])continue;
      for(const w of restocks(it,t0)){const k=uid+w.key;if(now>=w.pre-5e3&&now<w.at&&!sentOpen.has(k)&&!S.got?.[key]){sentOpen.add(k);
        push(uid,{title:'🔄 취소분이 곧 풀려요',body:`${it.n} · ${Math.max(1,Math.round((w.at-now)/1000))}초 뒤 30초 동안`,id,tag:'rs-'+id})}}}}
  if(sentOpen.size>5000)sentOpen.clear();
},5e3);

// 시즌: 매주 월요일 0시(한국)에 지난 시즌 1~3위를 명예의 전당에 남긴다
let curSeason=+(q.kvGet.get('season')?.v||R.seasonId(Date.now()));
const hallGet=()=>JSON.parse(q.kvGet.get('hall')?.v||'[]');
setInterval(()=>{const now=Date.now(),sid=R.seasonId(now);
  for(const u of users.values())if(u.S.season&&u.S.season.id===curSeason)R.seasonScore(u.S,Math.min(now,R.seasonEnd(curSeason)-1));
  if(sid===curSeason)return;
  const top=[...users.values()].filter(u=>u.S.season&&u.S.season.id===curSeason).map(u=>({nick:u.nick,score:u.S.season.last||0})).sort((a,b)=>b.score-a.score).slice(0,3);
  const hall=[{id:curSeason,label:R.seasonLabel(curSeason),top},...hallGet()].slice(0,20);q.kvPut.run('hall',JSON.stringify(hall));
  for(const u of users.values()){prog(u,now);persist(u);toUser(u.id,'state',u.S)}
  curSeason=sid;q.kvPut.run('season',String(sid));
},30e3);
// 2초마다: 대기실 인원 방송
setInterval(()=>{const now=Date.now(),rooms={};
  for(const [id,w] of watching){if(now-w.t>30e3||!clients.has(id)){watching.delete(id);continue}if(w.key)rooms[w.key]=(rooms[w.key]||0)+1}
  toAll('rooms',{rooms,online:clients.size})},2000);
// 7초마다: 가상 플레이어 소식 (사람이 적을 때 심심하지 않게)
setInterval(()=>{const now=Date.now(),slot=Math.floor(now/7000);if(hs('f'+slot)>0.4||!clients.size)return;
  const it=IT[Math.floor(hs('i'+slot)*IT.length)];
  const kind=hs('k'+slot)<0.55?'win':'sell',x=hs('x'+slot)<0.04?1:0;
  pushFeed({nick:BOTS[Math.floor(hs('n'+slot)*BOTS.length)]+(10+Math.floor(hs('m'+slot)*89)),kind,id:it.id,serial:1+Math.floor(hs('s'+slot)*it.stock),price:mkt(it,now)*(x&&kind==='sell'?4:1),x,bot:1})},7000);
// 하루 지난 드롭 기록 정리
setInterval(()=>{q.dropOld.run(Date.now()-864e5);drops.clear();q.trOld.run(Date.now()-7*864e5)},36e5);
setInterval(()=>{const now=Date.now();for(const t of trades.values()){if(t.st==='open'&&now-t.t>R.TRADE.ttl){t.st='expired';t.end=now;trSave(t);trNotify(t,'expired')}
  if(t.st!=='open'&&now-(t.end||t.t)>7*864e5)trades.delete(t.id)}},60e3);
const BOTS=['새벽러너','줄서기장인','덩크헌터','리셀왕','번호표','삼바러','캠핑족','빵순이','시계덕후','레고마니아','포카수집','오픈런중독','한정판헌터','성수동','라부부맘'];

// ---------- HTTP ----------
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8'};
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'content-type,authorization','access-control-allow-methods':'GET,POST,OPTIONS'};
function json(res,code,obj){res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...CORS});res.end(JSON.stringify(obj))}
async function body(req){let s='';for await(const c of req){s+=c;if(s.length>2e4)throw new R.GameError('요청이 너무 커요')}return s?JSON.parse(s):{}}
function auth(req,url){const h=req.headers.authorization||'',t=h.startsWith('Bearer ')?h.slice(7):url.searchParams.get('token');
  if(!t)return null;const row=q.byToken.get(t);return row?load(row):null}

// 최근 실패한 요청 50개 (운영자 진단용, 메모리만)
const errLog=[];function logErr(nick,what,code,msg){errLog.unshift({t:new Date().toISOString(),nick,what,code,msg});if(errLog.length>50)errLog.length=50}
// 운영자: 환경변수 ADMIN_KEY(16자 이상)가 있을 때만. 요청 헤더 x-admin-key로 확인, 틀리면 없는 API처럼 404
const ADMIN=Buffer.from(process.env.ADMIN_KEY||'');
function isAdmin(req){const k=Buffer.from(String(req.headers['x-admin-key']||''));return ADMIN.length>=16&&k.length===ADMIN.length&&timingSafeEqual(k,ADMIN)}
async function admin(req,res,url,p,now){
  if(p==='/api/admin/user'){const U=userByNick(url.searchParams.get('nick'));if(!U)throw new R.GameError('없는 플레이어예요');
    return json(res,200,{nick:U.nick,online:clients.has(U.id),worth:worth(U.S,now),state:U.S})}
  if(p==='/api/admin/errors')return json(res,200,{errors:errLog});
  if(p==='/api/admin/users')return json(res,200,{users:[...users.values()].map(u=>({nick:u.nick,coins:u.S.coins,worth:worth(u.S,now),items:u.S.inv.length})).sort((a,b)=>b.worth-a.worth)});
  if(p==='/api/admin/items'){const s=String(url.searchParams.get('q')||'').toLowerCase().replace(/\s+/g,'');if(!s)throw new R.GameError('q에 검색어를 넣어 주세요');
    return json(res,200,{items:IT.filter(it=>(it.n+it.id).toLowerCase().replace(/\s+/g,'').includes(s)).slice(0,30).map(it=>({id:it.id,n:it.n,price:it.price,market:mkt(it,now),value:bid(it,now),sizes:sizes(it)}))})}
  if(p==='/api/admin/grant'&&req.method==='POST'){const a=await body(req),U=userByNick(a.nick);if(!U)throw new R.GameError('없는 플레이어예요');
    const r=R.grant(U.S,a,now);prog(U,now);persist(U);toUser(U.id,'state',U.S);
    push(U.id,{title:'🎁 '+r.title,body:r.body,id:r.items[0]?.id,tag:'grant'});
    console.log(`[운영자 지급] ${U.nick}: ${r.body}`);
    return json(res,200,{nick:U.nick,coins:U.S.coins,gave:r.body,value:r.value,items:r.items.map(o=>({u:o.u,id:o.id,sz:o.sz,x:o.x||0,value:o.paid}))})}
  // 확성기 메시지 지우기 {id}
  if(p==='/api/admin/chatdel'&&req.method==='POST'){const a=await body(req),k=megaLog.findIndex(m=>m.id===String(a.id));if(k<0)throw new R.GameError('없는 메시지예요');
    megaLog.splice(k,1);q.kvPut.run('chat:all',JSON.stringify(megaLog));toAll('chat',{room:'all',del:String(a.id)});return json(res,200,{ok:1})}
  return json(res,404,{error:'없는 API'});
}

async function api(req,res,url){
  const p=url.pathname,now=Date.now();
  if(p==='/api/hello')return json(res,200,{app:'openrun',v:VERSION,now,online:clients.size,players:users.size,backup:CL?CL.status():null});
  if(p==='/api/join'&&req.method==='POST'){
    const a=await body(req),nick=cleanNick(a.nick);
    if(q.byNick.get(nick))throw new R.GameError('이미 쓰는 닉네임이에요');
    const id=randomUUID(),token=randomUUID()+randomUUID().slice(0,8),S=R.newState(nick);R.daily(S,now);R.progress(S,now);
    q.insert.run(id,token,nick,JSON.stringify(S),now,now);users.set(id,{id,nick,S});
    return json(res,200,{token,state:S});
  }
  if(p.startsWith('/api/admin/'))return isAdmin(req)?admin(req,res,url,p,now):json(res,404,{error:'없는 API'});
  if(p==='/api/push/key')return json(res,200,{key:vapid.pub});
  if(p==='/api/hall')return json(res,200,{hall:hallGet()});
  if(p==='/api/feed')return json(res,200,{feed:feedMem});
  if(p==='/api/rank'){
    const L=[...users.values()].map(u=>({nick:u.nick,worth:worth(u.S,now),season:R.seasonScore(u.S,now),ach:Object.keys(u.S.ach||{}).length})).sort((a,b)=>b.worth-a.worth).slice(0,100);
    return json(res,200,{rank:L});
  }
  const u=auth(req,url);if(!u)return json(res,401,{error:'다시 로그인해 주세요'});
  if(p==='/api/push/sub'&&req.method==='POST'){const a=await body(req),sub=a.sub;
    if(!sub||typeof sub.endpoint!=='string'||!/^https:\/\//.test(sub.endpoint)||!sub.keys?.p256dh||!sub.keys?.auth)throw new R.GameError('잘못된 구독 정보예요');
    if(a.off){q.subDel.run(sub.endpoint);return json(res,200,{ok:1})}
    q.subPut.run(sub.endpoint,u.id,JSON.stringify({endpoint:sub.endpoint,keys:{p256dh:sub.keys.p256dh,auth:sub.keys.auth}}));
    if(a.test)push(u.id,{title:'알림 켜짐 🔔',body:'관심 상품이 열리기 1분 전에 알려드릴게요',tag:'test'});
    return json(res,200,{ok:1})}
  if(p==='/api/trades'){const L=[...trades.values()].filter(t=>t.a===u.id||t.b===u.id).sort((x,y)=>y.t-x.t).slice(0,60)
      .map(t=>({...pubTrade(t),live:t.st==='open'?R.tradeLive(users.get(t.a).S,t.give)&&R.tradeLive(users.get(t.b).S,t.get):undefined}));return json(res,200,{trades:L})}
  if(p==='/api/player'){const P=userByNick(url.searchParams.get('nick'));if(!P)return json(res,404,{error:'없는 플레이어예요'});
    return json(res,200,{nick:P.nick,worth:worth(P.S,now),inv:P.S.inv.map(o=>({u:o.u,id:o.id,sz:o.sz,s:o.s,t:o.t,...(o.x?{x:1}:{})})),me:P.id===u.id?1:undefined})}
  if(p==='/api/owners'){const id=url.searchParams.get('id'),L=[];
    for(const P of users.values()){if(P.id===u.id)continue;const m=P.S.inv.filter(o=>o.id===id);if(m.length)L.push({nick:P.nick,n:m.length,sz:[...new Set(m.map(o=>o.sz))]})}
    return json(res,200,{owners:L.slice(0,30)})}
  if(p==='/api/chat'&&req.method==='POST'){const a=await body(req);return json(res,200,{msg:say(u,a.to?String(a.to):'',a.text,now)})}
  if(p==='/api/chat/read'&&req.method==='POST'){const a=await body(req),B=userByNick(a.with);if(B){const x=idxOf(u.id);if(x[B.id]){x[B.id].r=now;idxSave(u.id)}}return json(res,200,{ok:1})}
  if(p==='/api/chat'){const w=url.searchParams.get('with');
    if(w){const B=userByNick(w);if(!B)return json(res,404,{error:'없는 플레이어예요'});const x=idxOf(u.id);if(x[B.id]){x[B.id].r=now;idxSave(u.id)}
      return json(res,200,{nick:B.nick,msgs:dmOf(dmKey(u.id,B.id)).slice(-100).map(pubMsg)})}
    return json(res,200,{all:megaLog.slice(-60).map(pubMsg),dms:dmList(u),gap:CHAT.allGap,len:CHAT.len})}
  if(p==='/api/state'){if(R.daily(u.S,now)|prog(u,now).length||!u.S.season)persist(u);return json(res,200,{state:u.S,now})}
  if(p==='/api/op'&&req.method==='POST'){const a=await body(req);let result;try{result=op(u,a.op,a.args||{})}catch(e){logErr(u.nick,a.op+' '+JSON.stringify(a.args||{}).slice(0,200),e instanceof R.GameError?400:500,String(e&&e.stack||e).slice(0,600));throw e}
    // 다른 탭(같은 계정)에도 상태 반영
    toUser(u.id,'state',u.S);return json(res,200,{result:result===undefined?null:result,state:u.S})}
  if(p==='/api/room'&&req.method==='POST'){const a=await body(req);watching.set(u.id,{key:String(a.key||'').slice(0,80),t:now});return json(res,200,{ok:1})}
  if(p==='/api/events'){
    res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store','connection':'keep-alive','x-accel-buffering':'no',...CORS});
    res.write('retry: 3000\n\n');
    let set=clients.get(u.id);if(!set)clients.set(u.id,set=new Set());set.add(res);
    const ping=setInterval(()=>res.write(': ping\n\n'),20e3);
    req.on('close',()=>{clearInterval(ping);set.delete(res);if(!set.size)clients.delete(u.id)});
    return;
  }
  json(res,404,{error:'없는 API'});
}

const DENY=/^\/(server|data|node_modules|\.git|\.claude)(\/|$)|\/\./;
async function file(req,res,url){
  let p=decodeURIComponent(url.pathname);if(p.endsWith('/'))p+='index.html';
  if(DENY.test(p))return json(res,404,{error:'없음'});
  const f=path.join(ROOT,p);if(!f.startsWith(ROOT+path.sep))return json(res,404,{error:'없음'});
  try{const s=await stat(f);if(!s.isFile())throw 0;const ext=path.extname(f);if(!MIME[ext])throw 0;
    // 배포 직후 바로 새 코드가 보이도록 매번 재검증 (안 바뀌었으면 304)
    const lm=s.mtime.toUTCString();if(req.headers['if-modified-since']===lm){res.writeHead(304);return res.end()}
    res.writeHead(200,{'content-type':MIME[ext],'cache-control':'no-cache','last-modified':lm});res.end(await readFile(f))}
  catch(e){json(res,404,{error:'없음'})}
}

http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x');
  try{
    if(req.method==='OPTIONS'){res.writeHead(204,CORS);return res.end()}
    if(url.pathname.startsWith('/api/'))return await api(req,res,url);
    if(url.pathname==='/healthz')return json(res,200,{ok:1});
    return await file(req,res,url);
  }catch(e){
    if(e instanceof R.GameError||e instanceof SyntaxError)return json(res,400,{error:e.message});
    console.error(e);logErr('',req.method+' '+url.pathname,500,String(e&&e.stack||e).slice(0,600));json(res,500,{error:'서버 오류'});
  }
}).listen(PORT,()=>console.log(`오픈런 클럽 서버 http://localhost:${PORT}  (사용자 ${users.size}명, 데이터 ${DATA})`));
