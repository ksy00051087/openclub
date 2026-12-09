// 서버 API 통합 테스트: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {IT,openAt,winLen} from '../js/core.js';

const PORT=18000+Math.floor(Math.random()*1000),BASE=`http://localhost:${PORT}`;
const DIR=mkdtempSync(path.join(tmpdir(),'openrun-'));
let srv;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function call(p,body,token){const r=await fetch(BASE+p,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,j:await r.json()}}
const op=(token,o,args)=>call('/api/op',{op:o,args},token);

test.before(async()=>{
  srv=spawn(process.execPath,['server/server.js'],{env:{...process.env,PORT:String(PORT),DATA_DIR:DIR,ADMIN_KEY:'test-admin-key-0123456789'},stdio:'pipe'});
  for(let i=0;i<50;i++){try{if((await fetch(BASE+'/api/hello')).ok)return}catch(e){}await sleep(100)}
  throw new Error('서버가 안 떠요');
});
test.after(()=>{srv.kill();try{rmSync(DIR,{recursive:true,force:true})}catch(e){}});

test('hello와 정적 파일', async()=>{
  const {j}=await call('/api/hello');assert.equal(j.app,'openrun');
  const r=await fetch(BASE+'/');assert.equal(r.status,200);assert.match(await r.text(),/오픈런/);
  assert.equal((await fetch(BASE+'/server/server.js')).status,404);
  assert.equal((await fetch(BASE+'/data/openrun.db')).status,404);
});

test('가입·중복 닉네임·인증', async()=>{
  const a=await call('/api/join',{nick:'테스터A'});assert.equal(a.status,200);assert.equal(a.j.state.coins,300000);
  const dup=await call('/api/join',{nick:'테스터a'});assert.equal(dup.status,400);
  assert.equal((await call('/api/state',null,'nope')).status,401);
  assert.equal((await call('/api/join',{nick:'x'})).status,400);
});

test('응모 두 개가 모두 들어가고 중복 응모는 막힌다', async()=>{
  const {j:{token}}=await call('/api/join',{nick:'응모왕'}),{sizes}=await import('../js/core.js');
  const [x,y]=IT.filter(it=>it.mode==='raffle'&&it.price<60000);
  await op(token,'practice',{id:x.id});await op(token,'practice',{id:y.id});await sleep(5200);
  const r1=await op(token,'raffleEnter',{id:x.id,sz:sizes(x)[0]}),r2=await op(token,'raffleEnter',{id:y.id,sz:sizes(y)[0]});
  assert.equal(r1.status,200,JSON.stringify(r1.j));assert.equal(r2.status,200,JSON.stringify(r2.j));
  assert.equal(r2.j.state.raf.filter(r=>r.st==='wait').length,2);
  const again=await op(token,'raffleEnter',{id:x.id,sz:sizes(x)[0]});assert.equal(again.status,400);assert.match(again.j.error,/이미/);
});

test('선착순 연습: 입장 → 결제 → 판매 → 랭킹', async()=>{
  const {sizes}=await import('../js/core.js');
  const it=IT.find(i=>i.mode==='wait'&&i.price<40000&&sizes(i).length===1);
  const A=(await call('/api/join',{nick:'빠른손'})).j.token,B=(await call('/api/join',{nick:'느린손'})).j.token;
  // 연습 회차는 사람마다 따로라서, 같은 회차 경쟁은 실제 드롭 시간으로만 생긴다. 여기서는 흐름만 확인
  await op(A,'practice',{id:it.id});await sleep(5150);
  const e=await op(A,'fcfsEnter',{id:it.id,sz:'ONE'});assert.equal(e.status,200,JSON.stringify(e.j));
  const tk=e.j.result;assert.ok(tk.pos>=1);
  await sleep(Math.max(0,tk.front-Date.now())+50);
  const pay=await op(A,'fcfsPay');assert.equal(pay.status,200);
  if(pay.j.result.ok){assert.equal(pay.j.state.inv.length,1);
    const {ACH}=await import('../js/rules.js'),bonus=Object.keys(pay.j.state.ach).reduce((a,id)=>a+ACH.find(x=>x[0]===id)[5],0);
    assert.equal(pay.j.state.coins,300000-it.price+bonus)}
  // 판매
  if(pay.j.result.ok){const u=pay.j.state.inv[0].u;const s=await op(A,'sell',{u});assert.equal(s.status,200);assert.equal(s.j.state.inv.length,0)}
  const rank=await call('/api/rank');assert.ok(rank.j.rank.some(r=>r.nick==='빠른손'));
  void B;
});

test('리셀 구매는 포인트가 모자라면 거절', async()=>{
  const t=(await call('/api/join',{nick:'가난뱅이'})).j.token,{sizes}=await import('../js/core.js');
  const rich=IT.slice().sort((a,b)=>b.price-a.price)[0];
  const r=await op(t,'buy',{id:rich.id,sz:sizes(rich)[0]});assert.equal(r.status,400);assert.match(r.j.error,/부족/);
});

test('SSE로 상태가 온다', async()=>{
  const t=(await call('/api/join',{nick:'실시간'})).j.token;
  const ctl=new AbortController();const r=await fetch(BASE+'/api/events?token='+t,{signal:ctl.signal});
  assert.equal(r.headers.get('content-type'),'text/event-stream');
  const rd=r.body.getReader();const got=new Promise(async res=>{let s='';while(true){const {value,done}=await rd.read();if(done)break;s+=new TextDecoder().decode(value);if(s.includes('event: state'))return res(true)}});
  await op(t,'read');assert.equal(await Promise.race([got,sleep(2000).then(()=>false)]),true);ctl.abort();
});

test('물물교환 API: 제안 → 수락 → 보관함 교체, 거절·취소', async()=>{
  const {sizes}=await import('../js/core.js');
  const it=IT.find(i=>i.mode==='wait'&&i.price<30000&&sizes(i).length===1);
  const A=(await call('/api/join',{nick:'교환A'})).j.token,B=(await call('/api/join',{nick:'교환B'})).j.token;
  // 둘 다 리셀로 하나씩 산다
  const ia=IT.find(i=>i.price<20000&&i.cat!=='food'),ib=IT.filter(i=>i.price<20000&&i.cat!=='food')[1];void it;
  const ba=await op(A,'buy',{id:ia.id,sz:sizes(ia)[0]}),bb=await op(B,'buy',{id:ib.id,sz:sizes(ib)[0]});
  assert.equal(ba.status,200,JSON.stringify(ba.j));assert.equal(bb.status,200);
  const ua=ba.j.result.item.u,ub=bb.j.result.item.u;
  const own=await call('/api/owners?id='+ib.id,null,A);assert.ok(own.j.owners.some(o=>o.nick==='교환B'));
  const pl=await call('/api/player?nick='+encodeURIComponent('교환B'),null,A);assert.equal(pl.j.inv[0].u,ub);
  const p=await op(A,'tradePropose',{to:'교환B',give:[ua],get:[ub],msg:'바꿔요'});assert.equal(p.status,200,JSON.stringify(p.j));
  const lb=await call('/api/trades',null,B);const t=lb.j.trades.find(x=>x.id===p.j.result.id);assert.equal(t.st,'open');assert.equal(t.live,true);
  assert.equal((await op(A,'tradeRespond',{id:t.id,ok:true})).status,400); // 보낸 사람은 수락 못 함
  const ok=await op(B,'tradeRespond',{id:t.id,ok:true});assert.equal(ok.status,200,JSON.stringify(ok.j));
  assert.equal(ok.j.state.inv[0].id,ia.id);
  const sa=(await call('/api/state',null,A)).j.state;assert.equal(sa.inv[0].id,ib.id);assert.equal(sa.inv[0].via,'교환');
  // 다시 제안 → 거절
  const p2=await op(A,'tradePropose',{to:'교환B',give:[sa.inv[0].u],get:[ok.j.state.inv[0].u]});
  const no=await op(B,'tradeRespond',{id:p2.j.result.id,ok:false});assert.equal(no.j.result.st,'declined');
  // 제안 → 취소
  const p3=await op(A,'tradePropose',{to:'교환B',give:[sa.inv[0].u],get:[ok.j.state.inv[0].u]});
  const c=await op(A,'tradeCancel',{id:p3.j.result.id});assert.equal(c.j.result.st,'canceled');
  // 나 자신, 없는 상대
  assert.equal((await op(A,'tradePropose',{to:'교환A',give:[sa.inv[0].u],get:[sa.inv[0].u]})).status,400);
  assert.equal((await op(A,'tradePropose',{to:'없는사람',give:[sa.inv[0].u],get:[1]})).status,400);
});

test('관심·미션·시즌·명예의 전당·푸시 키 API', async()=>{
  const t=(await call('/api/join',{nick:'미션왕'})).j.token;
  const w=await op(t,'watch',{id:IT[0].id,on:true});assert.equal(w.status,200);assert.equal(w.j.state.watch[IT[0].id],1);
  assert.equal((await op(t,'claim',{id:'m_drops'})).status,400);
  const st=(await call('/api/state',null,t)).j.state;assert.ok(st.season&&st.season.id>0);
  const rk=await call('/api/rank');assert.ok(rk.j.rank.every(r=>typeof r.season==='number'));
  assert.ok(Array.isArray((await call('/api/hall')).j.hall));
  assert.equal(Buffer.from((await call('/api/push/key')).j.key,'base64url').length,65);
  assert.equal((await call('/api/push/sub',{sub:{endpoint:'http://evil'}},t)).status,400);
});

test('v0.7 API: 랜덤 박스·상시 판매·없는 급매', async()=>{
  const t=(await call('/api/join',{nick:'박스맨'})).j.token,{sizes,kindOf}=await import('../js/core.js');
  const b=await op(t,'boxOpen',{box:'basic'});assert.equal(b.status,200,JSON.stringify(b.j));
  assert.ok(['common','rare','epic','legend'].includes(b.j.result.grade));assert.equal(b.j.state.inv.length,1);assert.ok(b.j.state.coins<300000);
  const it=IT.find(i=>kindOf(i)==='low'&&i.price<100000&&openAt(i,Date.now()+3000)<=Date.now());
  const r=await op(t,'retail',{id:it.id,sz:sizes(it)[0]});assert.equal(r.status,200,JSON.stringify(r.j));
  assert.equal((await op(t,'retail',{id:it.id,sz:sizes(it)[0]})).status,400);
  assert.equal((await op(t,'flashBuy',{key:'없는급매'})).status,400);
});

test('운영자 지급 API: 키 확인·포인트·물건·회수', async()=>{
  const t=(await call('/api/join',{nick:'선물받기'})).j.token,{sizes}=await import('../js/core.js');
  const K='test-admin-key-0123456789';
  const adm=async(p,b,key=K)=>{const r=await fetch(BASE+p,{method:b?'POST':'GET',headers:{'content-type':'application/json','x-admin-key':key},body:b?JSON.stringify(b):undefined});return {status:r.status,j:await r.json()}};
  assert.equal((await adm('/api/admin/users',null,'wrong-admin-key-0123456')).status,404);
  assert.equal((await adm('/api/admin/users',null,'')).status,404);
  assert.ok((await adm('/api/admin/users')).j.users.some(u=>u.nick==='선물받기'));
  const it=IT.find(i=>i.cat==='kicks'),f=await adm('/api/admin/items?q='+encodeURIComponent(it.n));assert.ok(f.j.items.some(x=>x.id===it.id));
  const g=await adm('/api/admin/grant',{nick:'선물받기',coins:1000000,id:it.id,n:2,x:1,msg:'시연 보상'});assert.equal(g.status,200,JSON.stringify(g.j));
  { const x=f.j.items.find(x=>x.id===it.id);assert.ok(x.market>0&&x.value>0&&x.value<x.market);
    assert.ok(g.j.value>0&&g.j.items.every(o=>o.value>0)&&g.j.value===g.j.items.reduce((a,o)=>a+o.value,0));assert.match(g.j.gave,/시세 [\d,]+P/) }
  assert.equal(g.j.coins,1300000);assert.equal(g.j.items.length,2);assert.ok(g.j.items.every(o=>o.x===1&&sizes(it).includes(o.sz)));
  const st=(await call('/api/state',null,t)).j.state;assert.equal(st.coins,1300000);assert.equal(st.inv.length,2);assert.equal(st.log[0].kind,'bonus');assert.match(st.log[0].body,/시연 보상/);
  const back=await adm('/api/admin/grant',{nick:'선물받기',coins:-99999999});assert.equal(back.j.coins,0);
  assert.equal((await adm('/api/admin/grant',{nick:'선물받기',id:it.id,sz:'999'})).status,400);
  assert.equal((await adm('/api/admin/grant',{nick:'없는사람',coins:1})).status,400);
  assert.equal((await adm('/api/admin/grant',{nick:'선물받기'})).status,400);
  const us=await adm('/api/admin/user?nick='+encodeURIComponent('선물받기'));assert.equal(us.j.state.coins,0);assert.equal(us.j.state.inv.length,2);
  await op(t,'sell',{u:999999});const er=await adm('/api/admin/errors');assert.ok(er.j.errors.some(x=>x.nick==='선물받기'&&x.what.startsWith('sell')));
  assert.equal((await adm('/api/admin/errors',null,'wrong-admin-key-0123456')).status,404);
});

test('채팅: 확성기·1:1·읽음·도배 막기', async()=>{
  const A=(await call('/api/join',{nick:'수다A'})).j.token,B=(await call('/api/join',{nick:'수다B'})).j.token;
  // B가 실시간으로 받는지
  const ctl=new AbortController(),r=await fetch(BASE+'/api/events?token='+B,{signal:ctl.signal}),rd=r.body.getReader(),dec=new TextDecoder();let buf='';
  const got=(async()=>{for(let i=0;i<40;i++){const {value}=await rd.read();buf+=dec.decode(value);if(buf.includes('event: chat')&&buf.includes('"room":"dm"'))return true}return false})();
  const m1=await call('/api/chat',{text:'  안녕하세요 \n 모두 '},A);assert.equal(m1.status,200);assert.equal(m1.j.msg.x,'안녕하세요 모두');assert.equal(m1.j.msg.from,'수다A');
  const spam=await call('/api/chat',{text:'또'},A);assert.equal(spam.status,400);assert.match(spam.j.error,/초 뒤/);
  assert.equal((await call('/api/chat',{text:'   '},B)).status,400);
  const d=await call('/api/chat',{text:'교환해요',to:'수다b'},A);assert.equal(d.status,200);
  assert.equal((await call('/api/chat',{text:'나한테',to:'수다A'},A)).status,400);
  assert.equal((await call('/api/chat',{text:'없는 사람',to:'없는사람'},A)).status,400);
  assert.ok(await got,'B가 SSE로 1:1 메시지를 받음');ctl.abort();
  let lb=(await call('/api/chat',null,B)).j;assert.ok(lb.all.some(m=>m.x==='안녕하세요 모두'));assert.equal(lb.dms.length,1);assert.equal(lb.dms[0].nick,'수다A');assert.equal(lb.dms[0].unread,1);
  const conv=(await call('/api/chat?with='+encodeURIComponent('수다A'),null,B)).j;assert.equal(conv.msgs.length,1);assert.equal(conv.msgs[0].x,'교환해요');
  lb=(await call('/api/chat',null,B)).j;assert.equal(lb.dms[0].unread,0,'열면 읽음');
  const la=(await call('/api/chat',null,A)).j;assert.equal(la.dms[0].mine,1);assert.equal(la.dms[0].unread,0);
  assert.equal((await call('/api/chat')).status,401);
});
