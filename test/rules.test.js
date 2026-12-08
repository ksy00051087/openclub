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
