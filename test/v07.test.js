// v0.7 규칙: 등급·상시 판매·취소분·1인 1개·박스·급매·컬렉션·스페셜, 카탈로그·그림 검사
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.js';
import {IT,BY,FAM,sizes,kindOf,openAt,rests,offs,CY,phaseOf,restocks,flashes,BOXES,GRADES,PITY,SPX,boxEV,colBonus,valOf,bid,spRound} from '../js/core.js';
import {artSVG} from '../js/art.js';

const rich=n=>{const S=R.newState(n);S.coins=1e10;return S};

test('카탈로그: 1000개 이상, id 중복 없음, 모든 그림이 올바른 SVG', ()=>{
  assert.ok(IT.length>=1000,'품목 '+IT.length);
  assert.equal(new Set(IT.map(x=>x.id)).size,IT.length);
  // 같은 라인 안에 이름이 같은(띄어쓰기·기호·'와/아' 차이만 있는) 배색이 두 번 들어가면 안 된다
  const norm=s=>s.replace(/[s·×]/g,'').replace(/와/g,'아'),seen=new Map();
  for(const it of IT){const k=it.fid+'|'+norm(it.n);assert.ok(!seen.has(k),`중복 품목: ${seen.get(k)} = ${it.id} (${it.n})`);seen.set(k,it.id)}
  for(const it of IT){const s=artSVG(it);assert.doesNotMatch(s,/undefined|NaN/,it.id);
    for(const m of s.matchAll(/<[a-z]+\s([^>]*)>/g)){const a=[...m[1].matchAll(/([a-z-]+)="/g)].map(x=>x[1]);assert.equal(new Set(a).size,a.length,it.id+' 속성 중복')}}
});

test('선착순 등급: hot/mid/low가 모두 있고 low는 줄 없이 정가', ()=>{
  const K=IT.filter(i=>i.mode==='wait').map(kindOf);for(const k of ['hot','mid','low'])assert.ok(K.includes(k),k);
  const now=Date.now(),it=IT.find(i=>kindOf(i)==='low'&&i.price<100000&&openAt(i,now)<=now),S=rich('정가'),sz=sizes(it)[0];
  assert.throws(()=>R.fcfsEnter(S,it.id,sz,now),/상시/);
  const r=R.retail(S,it.id,sz,now);assert.equal(r.price,it.price);assert.equal(S.inv.length,1);
  assert.throws(()=>R.retail(S,it.id,sz,now+1000),/이미/); // 회차당 1개
});

test('이로치 한정판: 회차마다 약 1/2000, 같은 회차에 따로 붙고 산 것만 이로치', ()=>{
  const L=IT.filter(i=>kindOf(i)==='hot'||kindOf(i)==='mid');let n=0,hit=0;
  for(const it of L)for(let k=0;k<400;k++){n++;if(spRound(it,openAt(it,Date.now()+k*CY)))hit++}
  assert.ok(hit/n>1/3000&&hit/n<1/1300,`비율 1/${Math.round(n/hit)}`);
  assert.ok(!IT.some(i=>(kindOf(i)==='low'||i.mode!=='wait')&&spRound(i,openAt(i))),'상시 판매·추첨은 제외');
  let got=null;for(const it of IT.filter(i=>kindOf(i)==='hot')){for(let k=2;k<4000&&!got;k++){const t=openAt(it,Date.now()-k*CY);if(spRound(it,t))got={it,t}}if(got)break}
  assert.ok(got,'이로치 회차 찾기');const {it,t}=got,sz=sizes(it)[0];
  // 아주 빨리 누르면 이로치 줄에서 산다 → 그 물건만 이로치
  const A=rich('이로치A');R.setRng(()=>0.99);
  try{
    const tk=R.fcfsEnter(A,it.id,sz,t+300,{},true);assert.equal(tk.ir,1);assert.ok(tk.key.endsWith('✦'))
    const r=R.fcfsPay(A,tk.front+300);assert.equal(r.ok,true,'빠르면 성공');assert.equal(r.x,1);assert.equal(A.inv.at(-1).via,'이로치 선착순');
    // 같은 회차 일반 줄은 그대로 (이로치 아님), 이로치와 별개로 1개 더 살 수 있다
    const tk2=R.fcfsEnter(A,it.id,sz,t+400,{});assert.ok(!tk2.ir);const r2=R.fcfsPay(A,tk2.front+300);if(r2.ok)assert.equal(r2.x,0);
    assert.throws(()=>R.fcfsEnter(rich('이로치B'),it.id,sz,t+61e3,{},true),/끝났어요|오픈 전/); // 오픈 1분까지만
  }finally{R.setRng(Math.random)}
  // 이로치가 없는 회차에는 못 들어간다
  let t0=null;for(let k=2;k<50&&t0==null;k++){const x=openAt(it,Date.now()-k*CY);if(!spRound(it,x))t0=x}
  assert.throws(()=>R.fcfsEnter(rich('이로치C'),it.id,sz,t0+300,{},true),/이로치가 없어요/);
});

test('취소분: 예고 후 열리고, 회차당 1인 1개', ()=>{
  const it=IT.find(i=>kindOf(i)==='hot'),S=rich('취소');const now0=Date.now();
  const t=openAt(it,now0-4*36e5);const W=restocks(it,t);assert.ok(W.length>=1);
  const w=W[0];assert.equal(w.at-w.pre,30e3);
  const sz=Object.keys(w.q).find(z=>w.q[z]>=1);assert.ok(sz,'사이즈 물량');
  assert.throws(()=>R.restockBuy(S,it.id,sz,w.pre+1000),/없어요/); // 예고 중엔 못 삼
  const r=R.restockBuy(S,it.id,sz,w.at+1);assert.equal(r.ok,true);
  const w2=W[1];if(w2){const z2=Object.keys(w2.q).find(z=>w2.q[z]>=1);assert.throws(()=>R.restockBuy(S,it.id,z2,w2.at+1),/1인 1개/)}
});

test('랜덤 박스: 기대가치 약 70%, 천장 30회면 에픽 이상', ()=>{
  assert.ok(Math.abs(GRADES.reduce((a,g)=>a+g.p,0)-1)<1e-9);
  assert.ok(boxEV()>0.67&&boxEV()<0.73);
  const S=rich('박스'),now=Date.now();R.setRng(()=>0.01); // 늘 커먼 쪽
  try{
    for(let k=0;k<PITY-1;k++){const r=R.boxOpen(S,'basic',now);assert.equal(r.grade,'common')}
    const r=R.boxOpen(S,'basic',now);assert.ok(['epic','legend'].includes(r.grade),'천장 '+r.grade);assert.equal(r.pity,true);
    assert.equal(S.pity.basic,0);assert.ok(S.inv.every(o=>BY[o.id].cat!=='food'));
  }finally{R.setRng(Math.random)}
  assert.throws(()=>R.boxOpen(R.newState('가난'),'grail',now),/부족/);
});

test('스페셜 에디션: 시세 4배, 판매가도 4배', ()=>{
  const it=IT.find(i=>i.cat!=='food'),now=Date.now(),sz=sizes(it)[0];
  const a={u:1,id:it.id,sz,paid:0,t:now},b={...a,u:2,x:1};
  assert.equal(valOf(b,now),valOf(a,now)*SPX);
  const S=rich('반짝');S.inv.push(b);const r=R.sell(S,2,now);assert.equal(r.price,bid(it,now,sz)*SPX);
});

test('급매: 시세보다 싸고, 먼저 산 사람만', ()=>{
  let now=Date.now(),f=null;for(let k=0;k<400&&!f;k++){now+=30e3;f=flashes(now).find(x=>now<x.soldAt)}
  assert.ok(f,'급매 없음');assert.ok(f.disc>=0.1&&f.disc<=0.2);
  const S=rich('급매');assert.throws(()=>R.flashBuy(S,f.key,now,{taken:1}),/먼저/);
  const r=R.flashBuy(S,f.key,now);assert.equal(r.price,f.price);assert.throws(()=>R.flashBuy(S,f.key,now),/이미/);
});

test('컬렉션: 같은 라인 배색 3종이면 보너스 한 번', ()=>{
  const fid=Object.keys(FAM).find(k=>FAM[k].length>=4),S=R.newState('수집'),now=Date.now();
  for(const id of FAM[fid].slice(0,3))S.inv.push({u:++S.seq,id,sz:sizes(BY[id])[0],paid:0,t:now});
  const c0=S.coins;R.progress(S,now);assert.equal(S.col[fid],1);
  const got=S.coins-c0;assert.ok(got>=colBonus(fid,1));
  const c1=S.coins;R.progress(S,now);assert.equal(S.coins,c1); // 두 번 주지 않음
});

test('메인 드롭: 매시 정각, 인기 선착순, 연속으로 같은 제품 없음, 일정에 끼어듦', async()=>{
  const {MAIN,mainAt,mainItem,nextMain,isMain,lastOpen,phaseOf,WIN}=await import('../js/core.js');
  const h=mainAt(Date.now())+MAIN;
  for(let i=0;i<48;i++){const t=h+i*MAIN,it=mainItem(t);
    assert.equal(it.mode,'wait');assert.equal(kindOf(it),'hot');assert.notEqual(it,mainItem(t-MAIN),'연속 '+t);
    assert.equal(openAt(it,t-30e3),t);assert.ok(isMain(it,t));
    assert.equal(phaseOf(it,t+5e3).ph,'live');const lo=lastOpen(it,t+WIN+60e3);assert.ok(lo>=t&&lo<=t+WIN+60e3,'lastOpen')}
  const m=nextMain(h-10e3);assert.equal(m.t,h);const m2=nextMain(h+WIN+1);assert.equal(m2.t,h+MAIN);
});

test('급매: 대부분의 시간에 살 수 있는 급매가 있다', ()=>{
  let none=0,sum=0;const t0=Date.now();
  for(let k=0;k<1500;k++){const t=t0+k*41e3,n=flashes(t).filter(f=>t<f.soldAt).length;sum+=n;if(!n)none++}
  assert.ok(sum/1500>1.2,'평균 '+sum/1500);assert.ok(none/1500<0.2,'없음 '+none/1500);
});

test('회차 휴식: mid·low는 회차의 약 30%를 쉬고, 쉬는 회차로는 열리지 않는다', ()=>{
  const L=IT.filter(it=>['mid','low'].includes(kindOf(it))).slice(0,300);let rest=0,all=0;
  for(const it of L)for(let k=0;k<20;k++){const t=Date.UTC(2026,11,9)+k*7.3e6;const o=openAt(it,t);assert.ok(!rests(it,o),it.id);all++;
    if(rests(it,offs(it)+Math.floor((t-offs(it))/CY)*CY))rest++}
  assert.ok(rest/all>0.25&&rest/all<0.35,'휴식 비율 '+rest/all);
  const lo=IT.find(it=>kindOf(it)==='low'),S=rich('rest');let t=Date.UTC(2026,11,9);
  while(!rests(lo,offs(lo)+Math.floor((t-offs(lo))/CY)*CY))t+=CY;
  assert.equal(phaseOf(lo,t).ph,'soon');assert.throws(()=>R.retail(S,lo.id,sizes(lo)[0],t),/쉬어요/);
});

test('실제 플레이어 10명이 같은 회차에 줄 서면 절반(5명)만 산다', ()=>{
  const it=IT.find(i=>kindOf(i)==='hot'&&i.price<300000),t=openAt(it,Date.now()-CY),sz=sizes(it)[0];
  const P=Array.from({length:10},(_,i)=>rich('실제'+i)),real={n:0,won:0,szWon:0};
  const tks=P.map((S,i)=>{const tk=R.fcfsEnter(S,it.id,sz,t+400+i*150,{realAhead:i});real.n++;if(real.n>=2)for(const Q of P.slice(0,i+1))R.markMulti(Q.tk);return tk});
  assert.ok(tks.every(tk=>tk.multi&&tk.left>=1),'모두 경쟁 회차 표시');
  let ok=0;for(const S of P){const r=R.fcfsPay(S,S.tk.front+300,{real});if(r.ok){ok++;real.won++;real.szWon++}else assert.match(r.why,/먼저 사 갔어요/)}
  assert.equal(ok,5);
  // 혼자면 예전 규칙(가상 경쟁) 그대로
  const solo=rich('혼자'),tk=R.fcfsEnter(solo,it.id,sz,t+400,{});assert.ok(!tk.multi);
});
