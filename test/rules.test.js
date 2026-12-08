// 게임 규칙 단위 테스트 (서버 없이)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
import {IT,sizes,openAt,winLen,mkt,BK} from '../js/core.js';

const fcfsItem=IT.find(i=>i.mode==='wait'&&i.price<40000);
const rafItems=IT.filter(i=>i.mode==='raffle'&&i.price<60000);

test('실제 플레이어 순서: 나중에 들어온 사람은 먼저 들어온 사람보다 뒤 번호', ()=>{
  const S=R.newState('뒤늦은'),now=Date.now();R.practice(S,fcfsItem.id,now-5000);
  const tk=R.fcfsEnter(S,fcfsItem.id,sizes(fcfsItem)[0],now+2000,{realAhead:1,minPos:99999,realWon:0});
  assert.ok(tk.pos>99999);
});

test('응모는 여러 개 동시에, 같은 회차 중복은 불가', ()=>{
  const S=R.newState('a'),now=Date.now();
  for(const it of rafItems.slice(0,3))R.practice(S,it.id,now-6000);
  for(const it of rafItems.slice(0,3))R.raffleEnter(S,it.id,sizes(it)[0],now);
  assert.equal(S.raf.length,3);
  assert.throws(()=>R.raffleEnter(S,rafItems[0].id,sizes(rafItems[0])[0],now),/이미/);
});

test('응모 중인 금액까지 포함해 포인트를 확인', ()=>{
  const S=R.newState('b'),now=Date.now();S.coins=rafItems[0].price+rafItems[1].price-1;
  for(const it of rafItems.slice(0,2))R.practice(S,it.id,now-6000);
  R.raffleEnter(S,rafItems[0].id,sizes(rafItems[0])[0],now);
  assert.throws(()=>R.raffleEnter(S,rafItems[1].id,sizes(rafItems[1])[0],now),/부족/);
});

test('추첨 정산: 당첨이면 결제·보관함, 미당첨이면 기록만', ()=>{
  const S=R.newState('c'),now=Date.now();const [x,y]=rafItems;
  R.practice(S,x.id,now-6000);R.practice(S,y.id,now-6000);
  R.raffleEnter(S,x.id,sizes(x)[0],now);R.raffleEnter(S,y.id,sizes(y)[0],now);
  const later=now+winLen(x)+10000,out=R.settle(S,later,r=>r.id===x.id?0:0.99);
  assert.equal(out.length,2);
  assert.equal(S.inv.length,1);assert.equal(S.inv[0].id,x.id);assert.equal(S.coins,300000-x.price);
  assert.equal(S.raf.find(r=>r.id===y.id).st,'lose');
});

test('시세: 20초 버킷 안에서는 같은 값, 하루 동안 지그재그가 심하지 않음', ()=>{
  const it=IT.find(i=>i.id==='aj1h10')||IT[0],t0=Math.floor(Date.now()/BK)*BK;
  assert.equal(mkt(it,t0+1000),mkt(it,t0+BK-1000));
  // 5분 간격 하루치에서 방향이 바뀌는 비율 (완전 랜덤이면 ~50%)
  let flips=0,prev=0,n=0;
  for(let k=1;k<288;k++){const d=mkt(it,t0+k*3e5)-mkt(it,t0+(k-1)*3e5);if(!d)continue;const s=Math.sign(d);if(prev&&s!==prev)flips++;prev=s;n++}
  assert.ok(flips/n<0.45,`방향 전환 비율 ${(flips/n).toFixed(2)}`);
});

test('물물교환: 맞바꾸고, 물건이 바뀌면 무산', ()=>{
  const now=Date.now(),A=R.newState('에이'),B=R.newState('비');
  const [x,y,z]=IT.filter(i=>i.cat!=='food').slice(0,3);
  A.inv.push({u:++A.seq,id:x.id,sz:sizes(x)[0],s:1,paid:1,t:now});B.inv.push({u:++B.seq,id:y.id,sz:sizes(y)[0],s:2,paid:1,t:now},{u:++B.seq,id:z.id,sz:sizes(z)[0],s:3,paid:1,t:now});
  assert.throws(()=>R.tradeMake(A,B,[],[1],'',now,'t0'),/하나 이상/);
  const tr=R.tradeMake(A,B,[1],[1,2],'안녕',now,'t1');
  assert.equal(B.log[0].kind,'trade');
  R.tradeSwap(A,B,tr,now+1000);
  assert.equal(tr.st,'done');assert.deepEqual(A.inv.map(o=>o.id).sort(),[y.id,z.id].sort());assert.deepEqual(B.inv.map(o=>o.id),[x.id]);
  assert.ok(A.inv.every(o=>o.via==='교환')&&A.dex[y.id]);
  const tr2=R.tradeMake(B,A,[B.inv[0].u],[A.inv[0].u],'',now,'t2');A.inv.shift();
  assert.throws(()=>R.tradeSwap(B,A,tr2,now),/이미/);assert.equal(tr2.st,'failed');
});

test('관심 상품 켜고 끄기', ()=>{const S=R.newState('w');assert.equal(R.watch(S,IT[0].id,true),true);assert.equal(R.watch(S,IT[0].id,false),false);assert.throws(()=>R.watch(S,'없는거',true))});

test('일일 미션: 하루 3개, 완료해야 받고, 두 번은 못 받음', ()=>{
  const S=R.newState('m'),now=Date.now(),L=R.missions(S,now);assert.equal(L.length,3);assert.equal(new Set(L.map(m=>m.id)).size,3);
  assert.throws(()=>R.claim(S,L[0].id,now));
  const KEY={m_drops:'drops',m_raf:'raffles',m_win:'wins',m_trade:'trades',m_sold:'sold',m_buy:'buys',m_prac:'prac'};
  S.today={day:R.missions&&new Date(now+9*36e5).toISOString().slice(0,10),got:{}};for(const m of L)S.today[KEY[m.id]]=m.goal;
  const c0=S.coins;for(const m of L)R.claim(S,m.id,now);assert.equal(S.coins,c0+L.reduce((a,m)=>a+m.reward,0));
  assert.throws(()=>R.claim(S,L[0].id,now),/이미/);R.claim(S,'all',now);assert.equal(S.coins,c0+L.reduce((a,m)=>a+m.reward,0)+R.ALLCLEAR);
});

test('업적: 조건을 채우면 한 번만 지급', ()=>{
  const S=R.newState('a'),now=Date.now();S.st.wins=1;const c0=S.coins,g=R.progress(S,now);
  assert.ok(g.some(x=>x.id==='a_win1'));assert.equal(S.coins,c0+20000);assert.equal(R.progress(S,now).length,0);
});

test('시즌: 월요일 0시(한국)에 바뀌고, 지난 시즌 수익을 기록', ()=>{
  const id=R.seasonId(Date.UTC(2026,11,7,0,0)-9*36e5); // 2026-12-07(월) 00:00 KST
  assert.equal(R.seasonId(Date.UTC(2026,11,7,0,0)-9*36e5-1),id-1);assert.equal(R.seasonLabel(id),'12/7 – 12/13');
  const S=R.newState('s'),t0=R.seasonStart(id)+1000;R.progress(S,t0);assert.equal(S.season.id,id);
  S.coins+=50000;R.progress(S,t0+5000);assert.equal(S.season.last,50000);
  R.progress(S,R.seasonEnd(id)+1000);assert.equal(S.season.id,id+1);assert.deepEqual(S.seasons.at(-1),{id,score:50000});
});

test('선착순 연속 실패·반응 속도 기록', ()=>{
  const S=R.newState('f');S.tk={key:'k',id:IT.find(i=>i.mode==='wait').id,sz:'ONE',left:0,front:0,stock:5,done:false};
  const r=R.fcfsPay(S,Date.now());assert.equal(r.ok,false);assert.equal(S.st.failRun,1);assert.equal(S.st.maxFail,1);
});
