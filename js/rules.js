// 게임 규칙. 상태 객체 S를 바꾸고 결과를 돌려준다. 브라우저(오프라인 모드)와 서버가 같이 쓴다.
// ctx: 멀티플레이 정보 {realAhead: 나보다 먼저 누른 실제 플레이어 수, minPos: 그들 중 가장 뒤 번호표, realWon: 이 사이즈를 이미 산 실제 플레이어 수}
import {BY,IT,CATS,openAt,winLen,dropKey,crowd,applicants,stockOf,raffleChance,sizeShare,fasterShare,drain,mkt,ask,bid,expired,
  WIN,RWIN,ANN,PAYWIN,worth,won,sizes,hs} from './core.js';

export const START=300000,DAILY=100000;
export function newState(nick=''){return {v:2,nick,coins:START,day:'',inv:[],raf:[],prac:{},seq:0,dex:{},log:[],tk:null,
  st:{drops:0,wins:0,raffles:0,rwins:0,sold:0,profit:0,best:0,trades:0,buys:0,fails:0,failRun:0,maxFail:0,react:0,streak:0},
  watch:{},ach:{},today:null,season:null,seasons:[]}}
const dayOf=t=>{const d=new Date(t+9*36e5);return d.toISOString().slice(0,10)}; // 한국 날짜
export class GameError extends Error{}
const fail=m=>{throw new GameError(m)};
function note(S,kind,title,body,id,t){S.log.unshift({n:++S.seq,t,kind,title,body,id,read:false});if(S.log.length>60)S.log.length=60}
function addInv(S,o){S.inv.push(o);S.dex[o.id]=1}
function itemOf(id){const it=BY[id];if(!it)fail('없는 제품이에요');return it}
function sizeOf(it,sz){const L=sizes(it);if(!L.includes(sz))fail('사이즈를 골라주세요');return sz}

// 출석 보너스 (하루 1번)
export function daily(S,now){const d=dayOf(now);if(S.day===d)return 0;const first=!S.day,prev=S.day;S.day=d;
  S.st.streak=prev&&dayOf(now-864e5)===prev?(S.st.streak||0)+1:1;if(first)return 0;S.coins+=DAILY;note(S,'bonus','출석 보너스',`+${won(DAILY)}P`,null,now);return DAILY}

// 연습 드롭: 5초 뒤 열리는 나만의 회차
export function practice(S,id,now){const it=itemOf(id);S.prac[id]=now+5000;bump(S,'prac',now);void it;return S.prac[id]}

// ---------- 선착순 ----------
// 오픈 후 누른 시각(반응 속도)으로 번호표를 받는다
export function fcfsEnter(S,id,sz,now,ctx={}){
  const it=itemOf(id);if(it.mode!=='wait')fail('응모 상품이에요');sizeOf(it,sz);
  const t=openAt(it,now,S.prac[id]),d=now-t;
  if(d<0)fail('아직 오픈 전이에요');if(d>=WIN)fail('이번 회차 입장이 끝났어요');
  if(S.tk&&S.tk.key===dropKey(it,t)&&!S.tk.done)return S.tk;
  if(S.coins<it.price)fail(`포인트가 ${won(it.price-S.coins)}P 부족해요`);
  const [dm]=sizeShare(it,sz),N=Math.round(crowd(it,t)*dm),stock=stockOf(it,sz);
  const prac=!!S.prac[id]&&S.prac[id]===t;
  const jitter=hs(S.nick+t+id+now)*0.25-0.08; // 같은 반응 속도라도 조금씩 다른 운
  // 실제 플레이어끼리는 먼저 누른 사람이 항상 앞 번호 (ctx.minPos: 먼저 들어온 실제 플레이어의 가장 뒤 번호표)
  const ahead=Math.max(Math.max(0,Math.round(N*Math.min(1,fasterShare(d)*(1+jitter))))+(ctx.realAhead||0),ctx.minPos||0);
  const conv=0.55+hs(id+'v'+t)*0.25;                  // 앞사람 중 실제로 사는 비율
  const left=Math.max(0,Math.round((stock-ahead*conv-(ctx.realWon||0))*100)/100);
  const dur=3500+Math.min(13000,Math.sqrt(ahead)*240);  // 대기열 연출 시간
  S.tk={key:dropKey(it,t),id,sz,t,react:d,pos:ahead+1,total:N,stock,conv,left,dur,at:now,front:now+dur,drain:drain(it,sz),done:false,prac};
  S.st.drops++;bump(S,'drops',now);if(!S.st.react||d<S.st.react)S.st.react=d;
  return S.tk;
}
// 차례가 오면 남은 재고가 일정 속도로 줄어든다. 결제 버튼을 누른 순간 남아 있으면 성공
export const tkLeft=(tk,now)=>now<tk.front?Math.max(0,tk.left):Math.max(0,tk.left-tk.drain*(now-tk.front)/1000);
export function fcfsPay(S,now){const r=payInner(S,now),st=S.st;
  if(r.ok){st.failRun=0;bump(S,'wins',now)}else{st.fails=(st.fails||0)+1;st.failRun=(st.failRun||0)+1;st.maxFail=Math.max(st.maxFail||0,st.failRun)}
  return r;
}
function payInner(S,now){
  const tk=S.tk;if(!tk||tk.done)fail('진행 중인 대기열이 없어요');
  if(now<tk.front-300)fail('아직 차례가 아니에요');
  const it=BY[tk.id];tk.done=true;
  if(tk.left<=0)return {ok:false,why:`앞에서 ${won(tk.stock)}개가 모두 팔렸어요`};
  if(now>tk.front+PAYWIN)return {ok:false,why:'결제 시간 15초가 지나 다음 사람에게 넘어갔어요'};
  const left=tkLeft(tk,now);if(left<1)return {ok:false,why:'결제하는 사이 마지막 재고가 나갔어요'};
  if(S.coins<it.price)return {ok:false,why:'포인트가 부족해 결제가 실패했어요'};
  S.coins-=it.price;const serial=Math.max(1,Math.round(tk.stock-left+1));
  addInv(S,{u:++S.seq,id:it.id,sz:tk.sz,s:serial,paid:it.price,t:now,via:tk.prac?'연습':'선착순'});S.st.wins++;
  return {ok:true,serial,left:Math.floor(left)};
}
export function fcfsLeave(S){if(S.tk&&!S.tk.done)S.tk.done=true}

// ---------- 추첨 ----------
export function raffleEnter(S,id,sz,now){
  const it=itemOf(id);if(it.mode!=='raffle')fail('선착순 상품이에요');sizeOf(it,sz);
  const t=openAt(it,now,S.prac[id]);if(now<t)fail('아직 응모 접수 전이에요');if(now>=t+winLen(it))fail('응모가 마감됐어요');
  const key=dropKey(it,t);if(S.raf.some(r=>r.key===key))fail('이미 응모했어요');
  const pending=S.raf.filter(r=>r.st==='wait').reduce((s,r)=>s+BY[r.id].price,0);
  if(S.coins-pending<it.price)fail(`당첨 시 결제할 포인트가 부족해요 (응모 중인 금액 ${won(pending)}P 포함)`);
  const prac=S.prac[id]===t,ann=prac?t+winLen(it)+3000:t+winLen(it)+ANN;
  const r={key,id,sz,t,at:now,ann,ch:raffleChance(it,t,sz),app:applicants(it,t),st:'wait',prac};
  S.raf.push(r);S.st.raffles++;bump(S,'raffles',now);
  return r;
}
// 발표 시각이 지난 응모를 정산. roll(r)로 난수를 바꿔 끼울 수 있다(서버)
export function settle(S,now,roll=()=>Math.random()){
  const out=[];
  for(const r of S.raf){if(r.st!=='wait'||now<r.ann)continue;const it=BY[r.id];
    if(roll(r)<r.ch){
      if(S.coins>=it.price){S.coins-=it.price;r.st='win';r.serial=1+Math.floor(hs(r.key+S.nick)*it.stock);
        addInv(S,{u:++S.seq,id:it.id,sz:r.sz,s:r.serial,paid:it.price,t:now,via:r.prac?'연습 추첨':'추첨'});S.st.rwins++;
        note(S,'win','추첨 당첨!',`${it.n} (${r.sz}) #${r.serial}`,it.id,now);
      }else{r.st='nofund';note(S,'lose','당첨됐지만 결제 실패','포인트가 부족해 당첨이 취소됐어요',it.id,now)}
    }else{r.st='lose';note(S,'lose','추첨 미당첨',`${it.n} · 당첨 확률 ${(r.ch*100).toFixed(1)}%`,it.id,now)}
    out.push(r);
  }
  // 끝난 응모 기록은 하루만 보관
  S.raf=S.raf.filter(r=>r.st==='wait'||now-r.ann<864e5);
  return out;
}

// ---------- 리셀 ----------
export function buy(S,id,sz,now){
  const it=itemOf(id);sizeOf(it,sz);const p=ask(it,now,sz);
  if(S.coins<p)fail(`포인트가 ${won(p-S.coins)}P 부족해요`);
  S.coins-=p;const o={u:++S.seq,id,sz,s:1+Math.floor(Math.random()*it.stock),paid:p,t:now,via:'리셀'};addInv(S,o);
  S.st.buys=(S.st.buys||0)+1;bump(S,'buys',now);
  return {price:p,item:o};
}
export function sell(S,u,now){
  const k=S.inv.findIndex(o=>o.u===u);if(k<0)fail('이미 판매했거나 없는 물건이에요');
  const o=S.inv[k],it=BY[o.id],p=expired(o,it,now)?0:bid(it,now,o.sz);
  S.inv.splice(k,1);S.coins+=p;
  if(p){S.st.sold++;bump(S,'sold',now);S.st.profit+=p-o.paid;S.st.best=Math.max(S.st.best,p-o.paid)}
  return {price:p,item:o};
}
export {worth};

// 등급: 총자산 기준
export const TIERS=[[0,'새벽 줄서기 입문','#9a9c9e'],[500000,'번호표 수집가','#b5793d'],[1500000,'오픈런 단골','#3a8ad8'],[5000000,'리셀 고수','#7a4cc2'],[20000000,'한정판 큰손','#e5383b'],[100000000,'전설의 오픈러너','#d9a400']];
export const tierOf=w=>{let r=TIERS[0];for(const t of TIERS)if(w>=t[0])r=t;return r};

// ---------- 물물교환 ----------
// 물건 ↔ 물건만. 포인트는 오가지 않는다. 제안은 24시간 유효, 수락하는 순간 양쪽 보관함에 그대로 있어야 성사
export const TRADE={max:6,ttl:24*36e5,open:10};
const snap=o=>({u:o.u,id:o.id,sz:o.sz,s:o.s,t:o.t});
export const tradeVal=(L,now)=>L.reduce((a,o)=>{const it=BY[o.id];return a+(!it||expired(o,it,now)?0:bid(it,now,o.sz))},0);
function pickInv(S,us,who){
  const L=[...new Set((us||[]).map(Number))];
  if(!L.length)fail(`${who} 물건을 하나 이상 골라주세요`);if(L.length>TRADE.max)fail(`한쪽에 ${TRADE.max}개까지 올릴 수 있어요`);
  return L.map(u=>{const o=S.inv.find(x=>x.u===u);if(!o)fail(`${who} 물건 중 이미 없는 게 있어요`);return o});
}
// SA: 제안하는 사람, SB: 받는 사람. give = SA가 줄 물건, get = SB에게서 받을 물건
export function tradeMake(SA,SB,give,get,msg,now,id){
  if(SA===SB||SA.nick===SB.nick)fail('나 자신과는 교환할 수 없어요');
  const g=pickInv(SA,give,'줄'),w=pickInv(SB,get,'받을');
  const tr={id,from:SA.nick,to:SB.nick,give:g.map(snap),get:w.map(snap),msg:String(msg||'').replace(/[\u0000-\u001f]/g,'').slice(0,80),st:'open',t:now,vg:tradeVal(g,now),vw:tradeVal(w,now)};
  note(SB,'trade','교환 제안이 왔어요',`${SA.nick}님: ${g.map(o=>BY[o.id].n).join(', ')} ↔ 내 ${w.map(o=>BY[o.id].n).join(', ')}`,null,now);
  return tr;
}
export const tradeLive=(S,L)=>L.every(x=>S.inv.some(o=>o.u===x.u&&o.id===x.id));
// 수락: 양쪽 물건을 맞바꾼다. 받은 물건의 매입가는 교환 시점 판매가로 기록 (이후 손익 계산용)
export function tradeSwap(SA,SB,tr,now){
  if(tr.st!=='open')fail('이미 끝난 제안이에요');
  if(now-tr.t>TRADE.ttl){tr.st='expired';fail('기한(24시간)이 지난 제안이에요')}
  if(!tradeLive(SA,tr.give)||!tradeLive(SB,tr.get)){tr.st='failed';fail('제안에 올라간 물건 중 이미 팔렸거나 교환된 게 있어요')}
  const move=(F,T,L)=>{for(const x of L){const k=F.inv.findIndex(o=>o.u===x.u),o=F.inv.splice(k,1)[0],it=BY[o.id];
    addInv(T,{u:++T.seq,id:o.id,sz:o.sz,s:o.s,paid:expired(o,it,now)?0:bid(it,now,o.sz),t:it.cat==='food'?o.t:now,via:'교환'})}};
  move(SA,SB,tr.give);move(SB,SA,tr.get);tr.st='done';tr.end=now;
  for(const S of [SA,SB]){S.st.trades=(S.st.trades||0)+1;bump(S,'trades',now)}
  note(SA,'trade','교환 성사!',`${tr.to}님이 수락했어요 · ${tr.get.map(o=>BY[o.id].n).join(', ')} 받음`,tr.get[0].id,now);
  note(SB,'trade','교환 완료',`${tr.from}님에게서 ${tr.give.map(o=>BY[o.id].n).join(', ')} 받음`,tr.give[0].id,now);
  return tr;
}
export function tradeDecline(SA,tr,now,why){if(tr.st!=='open')fail('이미 끝난 제안이에요');tr.st='declined';tr.end=now;
  note(SA,'lose','교환 거절',`${tr.to}님이 ${why||'제안을 거절했어요'}`,tr.get[0]?.id,now);return tr}

// ---------- 관심 상품 ----------
export function watch(S,id,on){itemOf(id);S.watch=S.watch||{};if(on)S.watch[id]=1;else delete S.watch[id];if(Object.keys(S.watch).length>100)fail('관심 상품은 100개까지예요');return !!S.watch[id]}

// ---------- 오늘 기록 · 일일 미션 ----------
function bump(S,k,now){const d=dayOf(now);if(!S.today||S.today.day!==d)S.today={day:d,got:{}};S.today[k]=(S.today[k]||0)+1}
// [id, 제목, 오늘 기록 키, 목표, 보상]
const MPOOL=[['m_drops','선착순 3번 도전하기','drops',3,30000],['m_raf','추첨 3번 응모하기','raffles',3,30000],['m_win','선착순 1번 성공하기','wins',1,40000],
  ['m_trade','물물교환 1번 성사시키기','trades',1,50000],['m_sold','리셀로 2번 판매하기','sold',2,30000],['m_buy','리셀 샵에서 1번 구매하기','buys',1,20000],['m_prac','연습 드롭 2번 해보기','prac',2,20000]];
export const ALLCLEAR=50000;
export function missions(S,now){const d=dayOf(now),t=S.today&&S.today.day===d?S.today:{got:{}};
  const pool=MPOOL.slice(),out=[];for(let k=0;k<3;k++){const j=Math.floor(hs('mission'+d+k)*pool.length);out.push(pool.splice(j,1)[0])}
  return out.map(([id,title,key,goal,reward])=>({id,title,goal,reward,cur:Math.min(goal,t[key]||0),done:(t[key]||0)>=goal,got:!!t.got[id]}));}
export function claim(S,id,now){
  const L=missions(S,now);if(!S.today||S.today.day!==dayOf(now))fail('아직 완료한 미션이 없어요');
  if(id==='all'){if(!L.every(m=>m.got))fail('미션 3개를 먼저 모두 받으세요');if(S.today.got.all)fail('이미 받았어요');S.today.got.all=1;S.coins+=ALLCLEAR;note(S,'bonus','오늘 미션 올클리어!',`+${won(ALLCLEAR)}P`,null,now);return ALLCLEAR}
  const m=L.find(x=>x.id===id);if(!m)fail('오늘 미션이 아니에요');if(!m.done)fail('아직 완료하지 않았어요');if(m.got)fail('이미 받았어요');
  S.today.got[id]=1;S.coins+=m.reward;note(S,'bonus','미션 완료',`${m.title} +${won(m.reward)}P`,null,now);return m.reward;
}

// ---------- 업적 ----------
const dexIn=(S,cat)=>IT.filter(i=>i.cat===cat).every(i=>S.dex[i.id]);
// [id, 아이콘, 이름, 설명, 조건, 보상]
export const ACH=[
  ['a_win1','🎟','첫 번호표','선착순 첫 성공',S=>S.st.wins>=1,20000],
  ['a_win10','🏃','오픈런 단골','선착순 10번 성공',S=>S.st.wins>=10,100000],
  ['a_raf1','🎉','첫 당첨','추첨 첫 당첨',S=>S.st.rwins>=1,30000],
  ['a_raf5','🍀','행운아','추첨 5번 당첨',S=>S.st.rwins>=5,100000],
  ['a_fail10','😭','눈물의 오픈런','선착순 10번 연속 실패',S=>(S.st.maxFail||0)>=10,50000],
  ['a_fast','⚡','번개손','반응 속도 0.5초 안',S=>S.st.react>0&&S.st.react<=500,30000],
  ['a_fast3','🚀','매크로 아님','반응 속도 0.3초 안',S=>S.st.react>0&&S.st.react<=300,80000],
  ['a_flip','💸','첫 리셀 수익','이익 보고 판매',S=>S.st.best>0,10000],
  ['a_flip100','💰','한 방','한 번에 10만P 이익',S=>S.st.best>=100000,50000],
  ['a_flip1m','🤑','대박','한 번에 100만P 이익',S=>S.st.best>=1000000,200000],
  ['a_trade1','🔁','첫 물물교환','교환 1번 성사',S=>(S.st.trades||0)>=1,20000],
  ['a_trade10','🤝','교환왕','교환 10번 성사',S=>(S.st.trades||0)>=10,100000],
  ['a_dex50','📚','수집가','도감 50개',S=>Object.keys(S.dex).length>=50,50000],
  ['a_dexcat','🏅','컴플리트','도감 한 카테고리 완성',S=>Object.keys(CATS).some(c=>dexIn(S,c)),300000],
  ['a_streak7','📅','개근상','7일 연속 출석',S=>(S.st.streak||0)>=7,70000],
  ['a_drops50','🔥','오픈런 중독','선착순 50번 도전',S=>S.st.drops>=50,50000],
  ['a_rich','💎','한정판 큰손','총자산 2,000만P',(S,now)=>worth(S,now)>=20000000,0],
];
// 상태가 바뀐 뒤 호출: 새로 딴 업적을 지급하고 목록을 돌려준다
export function progress(S,now){
  S.ach=S.ach||{};const got=[];
  for(const [id,icon,name,desc,test,reward] of ACH){if(S.ach[id])continue;let ok=false;try{ok=test(S,now)}catch(e){}
    if(ok){S.ach[id]=now;if(reward)S.coins+=reward;note(S,'ach',`업적 달성 ${icon} ${name}`,`${desc}${reward?` · +${won(reward)}P`:''}`,null,now);got.push({id,icon,name,desc,reward})}}
  if(S.season&&S.season.id===seasonId(now))S.season.last=worth(S,now)-S.season.base;
  const done=seasonRoll(S,now);if(done)note(S,'bonus','시즌 종료',`지난 시즌(${seasonLabel(done.id)}) 수익 ${done.score>=0?'+':''}${won(done.score)}P`,null,now);
  return got;
}

// ---------- 시즌 (매주 월요일 0시, 한국 시간) ----------
// 시즌 점수 = 지금 총자산 - 이번 시즌 처음 들어왔을 때 총자산
const WEEK=7*864e5,KST=9*36e5;
export const seasonId=t=>Math.floor((Math.floor((t+KST)/864e5)+3)/7);
export const seasonStart=id=>(id*7-3)*864e5-KST;
export const seasonEnd=id=>seasonStart(id)+WEEK;
export function seasonLabel(id){const f=d=>{const x=new Date(d+KST);return `${x.getUTCMonth()+1}/${x.getUTCDate()}`};return `${f(seasonStart(id))} – ${f(seasonEnd(id)-1)}`}
export function seasonRoll(S,now){
  const id=seasonId(now);if(S.season&&S.season.id===id)return null;
  let done=null;
  if(S.season){done={id:S.season.id,score:S.season.last??0};S.seasons=(S.seasons||[]).concat(done).slice(-20)}
  S.season={id,base:worth(S,now),last:0};return done;
}
export const seasonScore=(S,now)=>{if(!S.season||S.season.id!==seasonId(now))return 0;const v=worth(S,now)-S.season.base;S.season.last=v;return v};
