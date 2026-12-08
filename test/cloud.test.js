// Supabase 백업·복원: 가짜 Supabase(REST) 서버를 띄워 "재배포" 상황을 흉내 낸다
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {IT,sizes} from '../js/core.js';

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// 가짜 Supabase: openrun_kv 테이블 하나 (upsert, range 조회, in() 삭제)
const table=new Map();let auth=[];
const mock=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x');auth.push(req.headers.apikey);
  if(!u.pathname.endsWith('/rest/v1/openrun_kv')){res.writeHead(404);return res.end()}
  if(req.method==='POST'){let s='';for await(const c of req)s+=c;for(const r of JSON.parse(s))table.set(r.k,r.v);res.writeHead(201);return res.end()}
  if(req.method==='GET'){const [a,b]=(req.headers.range||'0-999').split('-').map(Number);const rows=[...table].sort().slice(a,b+1).map(([k,v])=>({k,v}));res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify(rows))}
  if(req.method==='DELETE'){const m=decodeURIComponent(u.search).match(/k=in\.\((.*)\)$/);for(const k of m[1].match(/"((?:[^"\\]|\\.)*)"/g).map(x=>JSON.parse(x)))table.delete(k);res.writeHead(204);return res.end()}
  res.writeHead(405);res.end();
});
let MOCK;
function start(dir,port){
  const p=spawn(process.execPath,['server/server.js'],{env:{...process.env,PORT:String(port),DATA_DIR:dir,SUPABASE_URL:MOCK,SUPABASE_KEY:'sb_secret_test'},stdio:'pipe'});
  p.out='';p.stdout.on('data',d=>p.out+=d);p.stderr.on('data',d=>p.out+=d);return p;
}
async function up(B){for(let i=0;i<60;i++){try{const r=await fetch(B+'/api/hello');if(r.ok)return r.json()}catch(e){}await sleep(100)}throw new Error('서버가 안 떠요')}
const call=async(B,p,body,token)=>{const r=await fetch(B+p,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,j:await r.json()}};

test('재배포해도 Supabase에서 사용자·보관함·교환·푸시 키가 복원된다', async()=>{
  await new Promise(r=>mock.listen(0,r));MOCK=`http://localhost:${mock.address().port}`;
  const d1=mkdtempSync(path.join(tmpdir(),'or1-')),d2=mkdtempSync(path.join(tmpdir(),'or2-'));
  const P1=19100+Math.floor(Math.random()*400),P2=P1+500,A=`http://localhost:${P1}`,B=`http://localhost:${P2}`;
  const s1=start(d1,P1);let s2;
  try{
    await up(A);
    const ta=(await call(A,'/api/join',{nick:'백업A'})).j.token,tb=(await call(A,'/api/join',{nick:'백업B'})).j.token;
    const it=IT.find(i=>i.price<20000&&i.cat!=='food'),buy=await call(A,'/api/op',{op:'buy',args:{id:it.id,sz:sizes(it)[0]}},ta);assert.equal(buy.status,200);
    const it2=IT.filter(i=>i.price<20000&&i.cat!=='food')[1],b2=await call(A,'/api/op',{op:'buy',args:{id:it2.id,sz:sizes(it2)[0]}},tb);
    const tr=await call(A,'/api/op',{op:'tradePropose',args:{to:'백업B',give:[buy.j.result.item.u],get:[b2.j.result.item.u]}},ta);assert.equal(tr.status,200);
    await call(A,'/api/op',{op:'watch',args:{id:it2.id,on:true}},ta);
    const key1=(await call(A,'/api/push/key')).j.key;
    // 백업이 다 올라갈 때까지
    for(let i=0;i<40;i++){const h=await up(A);if(h.backup&&h.backup.pending===0&&h.backup.last)break;await sleep(250)}
    assert.ok([...table.keys()].some(k=>k.startsWith('u:')));assert.ok(auth.every(a=>a==='sb_secret_test'));
    s1.kill();
    // 새 디스크(d2)로 다시 시작 = Render 재배포
    s2=start(d2,P2);const h2=await up(B);assert.equal(h2.players,2,s2.out);
    const st=await call(B,'/api/state',null,ta);assert.equal(st.status,200);
    assert.equal(st.j.state.inv[0].id,it.id);assert.equal(st.j.state.watch[it2.id],1);
    const trades=(await call(B,'/api/trades',null,tb)).j.trades;assert.equal(trades.length,1);assert.equal(trades[0].st,'open');
    assert.equal((await call(B,'/api/push/key')).j.key,key1);
    // 복원된 서버에서 교환 수락까지
    const ok=await call(B,'/api/op',{op:'tradeRespond',args:{id:trades[0].id,ok:true}},tb);assert.equal(ok.status,200,JSON.stringify(ok.j));
    assert.match(s2.out,/Supabase에서 복원/);
  }finally{s1.kill();s2?.kill();mock.close();for(const d of [d1,d2])try{rmSync(d,{recursive:true,force:true})}catch(e){}}
});
