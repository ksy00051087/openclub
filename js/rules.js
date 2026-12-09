// 게임 규칙. 상태 객체 S를 바꾸고 결과를 돌려준다. 브라우저(오프라인 모드)와 서버가 같이 쓴다.
// ctx: 멀티플레이 정보 {realAhead: 나보다 먼저 누른 실제 플레이어 수, minPos: 그들 중 가장 뒤 번호표, realWon: 이 사이즈를 이미 산 실제 플레이어 수}
import {BY,IT,CATS,openAt,lastOpen,winLen,dropKey,crowd,applicants,stockOf,raffleChance,sizeShare,fasterShare,drain,mkt,ask,bid,expired,
  WIN,RWIN,ANN,PAYWIN,worth,won,sizes,hs,kindOf,midLeft,midTau,restocks,rsLeft,flashes,BOXES,GRADES,PITY,SP_DROP,SP_BOX,spRound,irStock,irKey,IR_WIN,FAM,colBonus,valOf} from './core.js';

export const START=300000,DAILY=100000;
export function newState(nick=''){return {v:2,nick,coins:START,day:'',inv:[],raf:[],prac:{},seq:0,dex:{},log:[],tk:null,
  st:{drops:0,wins:0,raffles:0,rwins:0,sold:0,profit:0,best:0,trades:0,buys:0,fails:0,failRun:0,maxFail:0,react:0,streak:0,boxes:0,restocks:0,flashes:0,specials:0,legends:0,sets:0},
  watch:{},ach:{},today:null,season:null,seasons:[],got:{},rw:{},fl:{},pity:{},col:{},fp:0}}
// 예전 저장본에 새 칸 채우기
export function fixState(S){const N=newState(S.nick);for(const k of Object.keys(N))if(S[k]===undefined)S[k]=N[k];S.st=Object.assign(N.st,S.st||{});return S}
const dayOf=t=>{const d=new Date(t+9*36e5);return d.toISOString().slice(0,10)}; // 한국 날짜
export class GameError extends Error{}
const fail=m=>{throw new GameError(m)};
// 난수: 브라우저는 Math.random, 서버는 crypto로 바꿔 끼운다
let RNG=Math.random;export const setRng=f=>{RNG=f};
function note(S,kind,title,body,id,t){S.log.unshift({n:++S.seq,t,kind,title,body,id,read:false});if(S.log.length>60)S.log.length=60}
function addInv(S,o){S.inv.push(o);S.dex[o.id]=1;return o}
// 드롭·박스로 새 물건을 얻을 때: 낮은 확률로 이로치(시세 ×4)
function gain(S,o,rate,now,force){if(force||RNG()<rate){o.x=1;S.st.specials=(S.st.specials||0)+1;note(S,'win','✦ 이로치!',`${BY[o.id].n} #${won(o.s)} · 시세 4배`,o.id,now)}return addInv(S,o)}
function itemOf(id){const it=BY[id];if(!it)fail('없는 제품이에요');return it}
function sizeOf(it,sz){const L=sizes(it);if(!L.includes(sz))fail('사이즈를 골라주세요');return sz}
// 한 회차에 1인 1개
function gotKey(S,key,now){S.got=S.got||{};for(const k in S.got)if(now-S.got[k]>864e5)delete S.got[k];return !!S.got[key]}

// 출석 보너스 (하루 1번)
export function daily(S,now){const d=dayOf(now);if(S.day===d)return 0;const first=!S.day,prev=S.day;S.day=d;
  S.st.streak=prev&&dayOf(now-864e5)===prev?(S.st.streak||0)+1:1;if(first)return 0;S.coins+=DAILY;note(S,'bonus','출석 보너스',`+${won(DAILY)}P`,null,now);return DAILY}

// 연습 드롭: 5초 뒤 열리는 나만의 회차
export function practice(S,id,now){const it=itemOf(id);if(kindOf(it)==='low')fail('상시 판매 상품은 연습이 없어요');S.prac[id]=now+5000;bump(S,'prac',now);return S.prac[id]}

// ---------- 선착순 ----------
// 번호표 계산. d = 오픈 후 누른 시각(ms). ctx = 실제 플레이어 정보
function ticket(S,it,t,sz,d,now,ctx,ir){
  const [dm]=sizeShare(it,sz),stock=ir?irStock(it,sz):stockOf(it,sz),prac=!!S.prac[it.id]&&S.prac[it.id]===t;
  const jitter=hs(S.nick+t+it.id+now)*0.25-0.08; // 같은 반응 속도라도 조금씩 다른 운
  const conv=0.55+hs(it.id+'v'+t)*0.25;          // 앞사람 중 실제로 사는 비율
  let ahead,start,left,N;
  if(kindOf(it)==='mid'&&!ir){
    // 보통 등급: 러시가 끝난 뒤에도 남은 재고가 천천히 줄어든다. 늦게 와도 앞에 서 있는 사람은 몇 명뿐
    const rest=midLeft(it,t,sz,d),rush=d<=20e3;
    ahead=rush?Math.round(stock*0.55*fasterShare(d)*(1+jitter)/conv):Math.round(3+hs(S.nick+now+'q')*Math.min(40,rest*0.3));
    ahead=Math.max(ahead+(ctx.realAhead||0),ctx.minPos||0);
    start=rush?stock:Math.max(0,rest);N=Math.round(crowd(it,t)*dm*0.5);
    const dur0=3500+Math.min(13000,Math.sqrt(ahead)*240);
    left=Math.max(0,Math.round((midLeft(it,t,sz,d+dur0)-(rush?0:ahead*conv)-(ctx.realWon||0))*100)/100);
  }else{
    N=Math.round(crowd(it,t)*dm*(ir?0.03:1)); // 이로치 줄은 알아챈 일부만 몰린다
    // 실제 플레이어끼리는 먼저 누른 사람이 항상 앞 번호 (ctx.minPos: 먼저 들어온 실제 플레이어의 가장 뒤 번호표)
    ahead=Math.max(Math.max(0,Math.round(N*Math.min(1,fasterShare(d)*(1+jitter))))+(ctx.realAhead||0),ctx.minPos||0);
    start=stock;left=Math.max(0,Math.round((stock-ahead*conv-(ctx.realWon||0))*100)/100);
  }
  const dur=3500+Math.min(13000,Math.sqrt(ahead)*240);  // 대기열 연출 시간
  return {key:ir?irKey(it,t):dropKey(it,t),id:it.id,sz,t,react:d,pos:ahead+1,total:Math.max(N,ahead+1),stock:start,full:stock,conv,left,dur,at:now,front:now+dur,drain:ir?Math.max(0.2,drain(it,sz)*0.05):drain(it,sz),done:false,prac,...(ir?{ir:1}:{})};
}
// 오픈 후 누른 시각(반응 속도)으로 번호표를 받는다. ir = 따로 붙은 '✦ 이로치' 판매 줄
export function fcfsEnter(S,id,sz,now,ctx={},ir=false){
  const it=itemOf(id);if(it.mode!=='wait')fail('응모 상품이에요');if(kindOf(it)==='low')fail('상시 판매 상품이에요. 바로 살 수 있어요');sizeOf(it,sz);
  const t=openAt(it,now,S.prac[id]),d=now-t;
  if(d<0)fail('아직 오픈 전이에요');
  if(ir&&(S.prac[id]===t||!spRound(it,t)))fail('이번 회차에는 이로치가 없어요');
  if(d>=(ir?IR_WIN:winLen(it)))fail('이번 회차 입장이 끝났어요');
  const key=ir?irKey(it,t):dropKey(it,t);
  if(S.tk&&S.tk.key===key&&!S.tk.done)return S.tk;
  if(gotKey(S,key,now))fail('이번 회차에서 이미 샀어요 (1인 1개)');
  if(S.coins<it.price)fail(`포인트가 ${won(it.price-S.coins)}P 부족해요`);
  S.tk=ticket(S,it,t,sz,d,now,ctx,ir);
  S.st.drops++;bump(S,'drops',now);if(!S.st.react||d<S.st.react)S.st.react=d;
  return S.tk;
}
// 성공 가능성(대략): 결과를 그대로 알려주지 않게 흐릿하게
export function tkChance(tk,salt=''){const L=tk.left,sc=Math.max(1,tk.full*0.06);
  const p=L<=0?0.04+hs(tk.key+salt+'c')*0.12:Math.min(0.97,0.35+0.6*(1-Math.exp(-L/sc)));return Math.round(Math.min(0.97,Math.max(0.03,p+(hs(tk.key+salt+'n')-0.5)*0.16))*100)}
// 줄 서는 중 다른 사이즈로 갈아타기 (한 번만). 새 줄에서 1.5초 늦게 누른 것으로 계산
export function fcfsPreview(S,sz,now,ctx={}){const tk=S.tk;if(!tk)return null;const it=BY[tk.id];return ticket(S,it,tk.t,sz,tk.react+1500,now,ctx,tk.ir)}
export function fcfsSwitch(S,sz,now,ctx={}){
  const tk=S.tk;if(!tk||tk.done)fail('진행 중인 대기열이 없어요');if(tk.sw)fail('사이즈는 한 번만 바꿀 수 있어요');if(now>=tk.front)fail('이미 차례가 왔어요');
  const it=BY[tk.id];sizeOf(it,sz);if(sz===tk.sz)fail('같은 사이즈예요');
  const nt=ticket(S,it,tk.t,sz,tk.react+1500,now,ctx,tk.ir);nt.dur=Math.round(nt.dur*0.6);nt.front=now+nt.dur;nt.sw=1;nt.from=tk.sz;nt.fp=tk.fp;
  S.tk=nt;return nt;
}
// 패스트패스: 내 앞 대기 인원을 절반으로 (일일 미션 올클리어 보상)
export function fcfsBoost(S,now){
  const tk=S.tk;if(!tk||tk.done)fail('진행 중인 대기열이 없어요');if(tk.fp)fail('이미 썼어요');if(now>=tk.front)fail('이미 차례가 왔어요');if(!(S.fp>0))fail('패스트패스가 없어요');
  S.fp--;const cut=Math.floor((tk.pos-1)/2);tk.pos-=cut;tk.left=Math.min(tk.stock,Math.round((tk.left+cut*tk.conv)*100)/100);tk.fp=1;
  tk.front=Math.max(now+1500,now+(tk.front-now)*0.5);tk.dur=tk.front-tk.at;return tk;
}
// 차례가 오면 남은 재고가 일정 속도로 줄어든다. 결제 버튼을 누른 순간 남아 있으면 성공
export const tkLeft=(tk,now)=>now<tk.front?Math.max(0,tk.left):Math.max(0,tk.left-tk.drain*(now-tk.front)/1000);
// 같은 회차에 실제 플레이어가 2명 이상이면 결과는 사람끼리 정한다: 들어온 실제 플레이어의 절반(올림)까지, 먼저 결제한 순서로 성공
export const REAL_SHARE=0.5;
export const realQuota=n=>Math.max(1,Math.ceil(n*REAL_SHARE));
// 실제 플레이어 경쟁 회차가 된 번호표: 가상 재고 때문에 미리 끝나지 않게 결제 시간 동안 버틸 재고를 둔다
export function markMulti(tk){if(!tk||tk.done||tk.multi||tk.prac)return false;tk.multi=1;
  tk.left=Math.max(tk.left,Math.ceil(1+tk.drain*PAYWIN/1000));tk.stock=Math.max(tk.stock,tk.left);return true}
// ctx.real = {n: 이 회차에 들어온 실제 플레이어 수, won: 그중 이미 산 수, szWon: 이 사이즈를 이미 산 실제 플레이어 수}
export function fcfsPay(S,now,ctx={}){const tk=S.tk,r=payInner(S,now,ctx.real),st=S.st;
  if(r.ok){st.failRun=0;bump(S,'wins',now);S.got[tk.key]=now}
  else{st.fails=(st.fails||0)+1;st.failRun=(st.failRun||0)+1;st.maxFail=Math.max(st.maxFail||0,st.failRun);
    // 품절로 실패하면 이 회차 취소분 알림이 자동으로 켜진다
    if(tk&&!tk.ir&&restocks(BY[tk.id],tk.t).length){S.rw=S.rw||{};S.rw[tk.key]=now;r.rw=1}}
  return r;
}
function payInner(S,now,real){
  const tk=S.tk;if(!tk||tk.done)fail('진행 중인 대기열이 없어요');
  if(now<tk.front-300)fail('아직 차례가 아니에요');
  const it=BY[tk.id];tk.done=true;
  const multi=!tk.prac&&real&&real.n>=2;
  if(multi){
    if(now>tk.front+PAYWIN)return {ok:false,why:'결제 시간 15초가 지나 다음 사람에게 넘어갔어요'};
    if(real.won>=realQuota(real.n)||(real.szWon||0)>=tk.full)return {ok:false,why:'같이 줄 선 플레이어들이 먼저 사 갔어요'};
  }else{
    if(tk.left<=0)return {ok:false,why:`앞에서 남은 재고가 모두 팔렸어요`};
    if(now>tk.front+PAYWIN)return {ok:false,why:'결제 시간 15초가 지나 다음 사람에게 넘어갔어요'};
  }
  const left=multi?Math.max(1,tkLeft(tk,now)):tkLeft(tk,now);if(left<1)return {ok:false,why:'결제하는 사이 마지막 재고가 나갔어요'};
  if(S.coins<it.price)return {ok:false,why:'포인트가 부족해 결제가 실패했어요'};
  S.coins-=it.price;const serial=Math.max(1,Math.round((tk.full||tk.stock)-left+1));
  const o=gain(S,{u:++S.seq,id:it.id,sz:tk.sz,s:serial,paid:it.price,t:now,via:tk.prac?'연습':tk.ir?'이로치 선착순':'선착순'},SP_DROP,now,!!tk.ir);S.st.wins++;
  return {ok:true,serial,left:Math.floor(left),x:o.x||0,u:o.u};
}
export function fcfsLeave(S){if(S.tk&&!S.tk.done)S.tk.done=true}

// ---------- 상시 판매 (인기 낮은 선착순 상품) ----------
// 줄 없이 정가로 산다. 회차(2시간)마다 1인 1개
export function retail(S,id,sz,now){
  const it=itemOf(id);if(kindOf(it)!=='low')fail('상시 판매 상품이 아니에요');sizeOf(it,sz);
  const t=openAt(it,now);if(now<t)fail('이번 회차는 쉬어요. 다음 판매를 기다려 주세요');const key=dropKey(it,t);if(gotKey(S,key,now))fail('이번 회차에서 이미 샀어요. 다음 회차에 다시 살 수 있어요');
  if(S.coins<it.price)fail(`포인트가 ${won(it.price-S.coins)}P 부족해요`);
  S.coins-=it.price;S.got[key]=now;const o=addInv(S,{u:++S.seq,id,sz,s:1+Math.floor(RNG()*it.stock),paid:it.price,t:now,via:'정가'});
  bump(S,'retail',now);return {price:it.price,item:o};
}

// ---------- 취소분 재입고 ----------
// 풀린 30초 동안 사이즈를 골라 보안문자만 풀고 바로 결제. ctx.realWon = 이 사이즈를 먼저 산 실제 플레이어 수
export function restockNow(it,now,prac){const t=lastOpen(it,now,prac);return restocks(it,t).find(w=>now>=w.pre&&now<w.end)||null}
export function restockBuy(S,id,sz,now,ctx={}){
  const it=itemOf(id);sizeOf(it,sz);const w=restockNow(it,now,S.prac[id]);
  if(!w||now<w.at)fail('지금 풀린 취소분이 없어요');
  if(!w.q[sz])fail('이 사이즈는 이번 취소분에 없어요');
  const key=w.key.split('#')[0];if(gotKey(S,key,now))fail('이번 회차에서 이미 샀어요 (1인 1개)');
  const left=rsLeft(w,sz,now)-(ctx.realWon||0);if(left<1)fail('한발 늦었어요. 이 사이즈 취소분이 다 나갔어요');
  if(S.coins<it.price)fail(`포인트가 ${won(it.price-S.coins)}P 부족해요`);
  S.coins-=it.price;S.got[key]=now;
  const o=gain(S,{u:++S.seq,id,sz,s:Math.max(1,it.stock-Math.floor(left)+1),paid:it.price,t:now,via:'취소분'},SP_DROP,now);
  S.st.restocks=(S.st.restocks||0)+1;bump(S,'restock',now);
  return {ok:true,serial:o.s,x:o.x||0,u:o.u,left:Math.floor(left-1)};
}

// ---------- 급매 ----------
export function flashBuy(S,key,now,ctx={}){
  const f=flashes(now).find(x=>x.key===key);if(!f)fail('급매가 끝났어요');
  if(now>=f.soldAt||ctx.taken)fail('다른 사람이 먼저 사 갔어요');
  S.fl=S.fl||{};if(S.fl[key])fail('이미 산 급매예요');
  if(S.coins<f.price)fail(`포인트가 ${won(f.price-S.coins)}P 부족해요`);
  const it=BY[f.id];S.coins-=f.price;S.fl[key]=now;for(const k in S.fl)if(now-S.fl[k]>864e5)delete S.fl[k];
  const o=addInv(S,{u:++S.seq,id:f.id,sz:f.sz,s:1+Math.floor(RNG()*it.stock),paid:f.price,t:now,via:'급매'});
  S.st.flashes=(S.st.flashes||0)+1;S.st.buys=(S.st.buys||0)+1;bump(S,'flash',now);bump(S,'buys',now);
  return {price:f.price,item:o};
}

// ---------- 랜덤 박스 ----------
const BOXPOOL=new Map();
function boxPool(now){const b=Math.floor(now/60e3);let p=BOXPOOL.get(b);if(!p){BOXPOOL.clear();
  p=IT.filter(i=>i.cat!=='food').map(i=>({it:i,v:bid(i,now)})).sort((a,c)=>a.v-c.v);BOXPOOL.set(b,p)}return p}
export function boxOpen(S,boxId,now){
  const box=BOXES.find(b=>b.id===boxId);if(!box)fail('없는 상자예요');
  if(S.coins<box.price)fail(`포인트가 ${won(box.price-S.coins)}P 부족해요`);
  S.pity=S.pity||{};const n=S.pity[boxId]||0,pity=n>=PITY-1;
  // 등급 뽑기 (천장이면 에픽 이상만 놓고 비율대로)
  const G=pity?GRADES.filter(g=>g.lo>=1.2):GRADES,tot=G.reduce((a,g)=>a+g.p,0);let r=RNG()*tot,g=G[G.length-1];
  for(const x of G){if(r<x.p){g=x;break}r-=x.p}
  // 그 등급 가치 범위(상자 가격 대비)에 드는 물건 중 하나. 없으면 범위를 넓힌다
  const P=boxPool(now);let lo=g.lo*box.price,hi=g.hi*box.price,c=[];
  for(let k=0;k<6&&!c.length;k++){c=P.filter(x=>x.v>=lo&&x.v<hi);lo*=0.85;hi*=1.15}
  if(!c.length)c=[P.reduce((a,x)=>Math.abs(x.v-box.price*g.lo)<Math.abs(a.v-box.price*g.lo)?x:a)];
  const W=c.map(x=>x.it.pop*x.it.pop),sum=W.reduce((a,b)=>a+b,0);let q=RNG()*sum,pick=c[c.length-1].it;
  for(let k=0;k<c.length;k++){if(q<W[k]){pick=c[k].it;break}q-=W[k]}
  const L=sizes(pick);let z=RNG(),sz=L[L.length-1];for(const s of L){const w=sizeShare(pick,s)[1];if(z<w){sz=s;break}z-=w}
  S.coins-=box.price;S.pity[boxId]=g.lo>=1.2?0:n+1;
  const o=gain(S,{u:++S.seq,id:pick.id,sz,s:1+Math.floor(RNG()*pick.stock),paid:box.price,t:now,via:box.n+' 박스'},SP_BOX,now);
  S.st.boxes=(S.st.boxes||0)+1;if(g.id==='legend')S.st.legends=(S.st.legends||0)+1;bump(S,'box',now);
  return {box:boxId,grade:g.id,pity,item:o,value:valOf(o,now),price:box.price};
}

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
export function settle(S,now,roll=()=>RNG()){
  const out=[];
  for(const r of S.raf){if(r.st!=='wait'||now<r.ann)continue;const it=BY[r.id];
    if(roll(r)<r.ch){
      if(S.coins>=it.price){S.coins-=it.price;r.st='win';r.serial=1+Math.floor(hs(r.key+S.nick)*it.stock);
        const o=gain(S,{u:++S.seq,id:it.id,sz:r.sz,s:r.serial,paid:it.price,t:now,via:r.prac?'연습 추첨':'추첨'},SP_DROP,now);if(o.x)r.x=1;S.st.rwins++;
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
  S.coins-=p;const o={u:++S.seq,id,sz,s:1+Math.floor(RNG()*it.stock),paid:p,t:now,via:'리셀'};addInv(S,o);
  S.st.buys=(S.st.buys||0)+1;bump(S,'buys',now);
  return {price:p,item:o};
}
export function sell(S,u,now){
  const k=S.inv.findIndex(o=>o.u===u);if(k<0)fail('이미 판매했거나 없는 물건이에요');
  const o=S.inv[k],p=valOf(o,now);
  S.inv.splice(k,1);S.coins+=p;
  if(p){S.st.sold++;bump(S,'sold',now);S.st.profit+=p-o.paid;S.st.best=Math.max(S.st.best,p-o.paid)}
  return {price:p,item:o};
}
export {worth};

// ---------- 운영자 지급 (서버 /api/admin/grant 전용) ----------
// a = {coins, id, sz, n, x, msg, title}. coins가 음수면 회수(0P 아래로는 안 내려감). sz를 안 주면 사이즈 랜덤
export function grant(S,a,now){
  let coins=0;const items=[];
  if(a.coins!=null&&a.coins!==''){const c=Math.round(+a.coins);if(!Number.isFinite(c)||Math.abs(c)>1e10)fail('포인트 값이 이상해요');coins=Math.max(c,-S.coins);S.coins+=coins}
  if(a.id){const it=itemOf(a.id),L=sizes(it),n=Math.round(+(a.n??1));if(!(n>=1&&n<=20))fail('개수는 1~20개예요');
    if(a.sz!=null&&a.sz!==''&&!L.includes(String(a.sz)))fail(`사이즈는 ${L.join(', ')} 중 하나예요`);
    for(let i=0;i<n;i++){const sz=a.sz!=null&&a.sz!==''?String(a.sz):L[Math.floor(RNG()*L.length)];
      const o=addInv(S,{u:++S.seq,id:it.id,sz,s:1+Math.floor(RNG()*it.stock),...(a.x?{x:1}:{}),paid:0,t:now,via:'운영자'});o.paid=valOf(o,now);items.push(o)}}
  if(!coins&&!items.length)fail('지급할 포인트나 물건이 없어요');
  const parts=[];if(coins)parts.push(`${coins>0?'+':''}${won(coins)}P`);
  const value=items.reduce((v,o)=>v+o.paid,0);
  if(items.length)parts.push(`${BY[items[0].id].n}${a.x?' ✦':''}${items.length>1?` ×${items.length}`:` (${items[0].sz})`} · 시세 ${won(value)}P`);
  const title=String(a.title||'운영자 지급').slice(0,30),body=(a.msg?String(a.msg).slice(0,80)+' · ':'')+parts.join(' · ');
  note(S,'bonus',title,body,items[0]?.id||null,now);
  return {coins,items,value,title,body};
}

// 등급: 총자산 기준
export const TIERS=[[0,'새벽 줄서기 입문','#9a9c9e'],[500000,'번호표 수집가','#b5793d'],[1500000,'오픈런 단골','#3a8ad8'],[5000000,'리셀 고수','#7a4cc2'],[20000000,'한정판 큰손','#e5383b'],[100000000,'전설의 오픈러너','#d9a400']];
export const tierOf=w=>{let r=TIERS[0];for(const t of TIERS)if(w>=t[0])r=t;return r};

// ---------- 물물교환 ----------
// 물건 ↔ 물건만. 포인트는 오가지 않는다. 제안은 24시간 유효, 수락하는 순간 양쪽 보관함에 그대로 있어야 성사
export const TRADE={max:6,ttl:24*36e5,open:10};
const snap=o=>({u:o.u,id:o.id,sz:o.sz,s:o.s,t:o.t,...(o.x?{x:1}:{})});
export const tradeVal=(L,now)=>L.reduce((a,o)=>a+valOf(o,now),0);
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
    addInv(T,{u:++T.seq,id:o.id,sz:o.sz,s:o.s,...(o.x?{x:1}:{}),paid:valOf(o,now),t:it.cat==='food'?o.t:now,via:'교환'})}};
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
  ['m_trade','물물교환 1번 성사시키기','trades',1,50000],['m_sold','리셀로 2번 판매하기','sold',2,30000],['m_buy','리셀 샵에서 1번 구매하기','buys',1,20000],['m_prac','연습 드롭 2번 해보기','prac',2,20000],
  ['m_box','랜덤 박스 1번 열기','box',1,20000],['m_restock','취소분으로 1번 구매하기','restock',1,50000],['m_flash','급매 1번 잡기','flash',1,40000],['m_retail','상시 판매 상품 1번 사기','retail',1,20000]];
export const ALLCLEAR=50000;
export function missions(S,now){const d=dayOf(now),t=S.today&&S.today.day===d?S.today:{got:{}};
  const pool=MPOOL.slice(),out=[];for(let k=0;k<3;k++){const j=Math.floor(hs('mission'+d+k)*pool.length);out.push(pool.splice(j,1)[0])}
  return out.map(([id,title,key,goal,reward])=>({id,title,key,goal,reward,cur:Math.min(goal,t[key]||0),done:(t[key]||0)>=goal,got:!!t.got[id]}));}
export function claim(S,id,now){
  const L=missions(S,now);if(!S.today||S.today.day!==dayOf(now))fail('아직 완료한 미션이 없어요');
  if(id==='all'){if(!L.every(m=>m.got))fail('미션 3개를 먼저 모두 받으세요');if(S.today.got.all)fail('이미 받았어요');S.today.got.all=1;S.coins+=ALLCLEAR;S.fp=(S.fp||0)+1;note(S,'bonus','오늘 미션 올클리어!',`+${won(ALLCLEAR)}P · 패스트패스 1장`,null,now);return ALLCLEAR}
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
  ['a_second','🔄','두 번째 기회','취소분으로 5번 구매',S=>(S.st.restocks||0)>=5,80000],
  ['a_box1','🎁','첫 언박싱','랜덤 박스 첫 개봉',S=>(S.st.boxes||0)>=1,10000],
  ['a_legend','🌟','레전드','랜덤 박스 레전드 등급',S=>(S.st.legends||0)>=1,100000],
  ['a_special','✦','이로치','이로치 획득',S=>(S.st.specials||0)>=1,100000],
  ['a_flash3','⚡','급매 사냥꾼','급매 3번 잡기',S=>(S.st.flashes||0)>=3,50000],
  ['a_set1','🧩','첫 컬렉션','라인 배색 3종 모으기',S=>(S.st.sets||0)>=1,30000],
  ['a_set5','🗂','컬렉터','컬렉션 5개 완성',S=>(S.st.sets||0)>=5,150000],
];
// 상태가 바뀐 뒤 호출: 새로 딴 업적을 지급하고 목록을 돌려준다
export function progress(S,now){
  S.ach=S.ach||{};const got=[];
  // 컬렉션: 같은 라인 배색 3종을 동시에 가지면 1단계, (배색 4개 이상 라인) 전부 가지면 2단계
  S.col=S.col||{};const have={};for(const o of S.inv){const it=BY[o.id];if(it&&FAM[it.fid])(have[it.fid]=have[it.fid]||new Set()).add(o.id)}
  for(const [fid,set] of Object.entries(have)){const L=FAM[fid],lv=S.col[fid]||0,it=BY[L[0]],name=`${it.br} ${it.line}`;
    for(const [need,to] of [[3,1],[L.length,2]]){if(to===2&&L.length<4)continue;if(lv<to&&set.size>=need&&(S.col[fid]||0)<to){const b=colBonus(fid,to);S.col[fid]=to;S.coins+=b;S.st.sets=(S.st.sets||0)+1;
      note(S,'ach',`컬렉션 ${to===1?'3종':'올 컬러'} 완성 🧩`,`${name} · +${won(b)}P`,L[0],now);got.push({id:'col:'+fid+':'+to,icon:'🧩',name:`${name} ${to===1?'3종':'올 컬러'}`,desc:`서로 다른 배색 ${need}개 모으기`,reward:b,col:1})}}}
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
