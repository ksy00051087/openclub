// Supabase 백업: 서버의 SQLite 변경을 Supabase 테이블(openrun_kv)에 복사해 두고,
// 재배포로 디스크가 비면 시작할 때 거기서 되살린다. 외부 패키지 없이 REST(PostgREST)로 통신.
//   SUPABASE_URL  = https://xxxx.supabase.co
//   SUPABASE_KEY  = 비밀 키(sb_secret_… 또는 service_role). 서버에만 두고 브라우저에 절대 보내지 않는다
// Supabase SQL 편집기에서 한 번 실행:
//   create table if not exists openrun_kv (k text primary key, v jsonb not null, t timestamptz not null default now());
//   alter table openrun_kv enable row level security;   -- 정책 없음 = 공개 키로는 접근 불가, 비밀 키만 가능
//   grant select, insert, update, delete on table public.openrun_kv to service_role;  -- 새 프로젝트는 이게 없으면 403(42501)
const TABLE='openrun_kv';

export function cloud(url=process.env.SUPABASE_URL,key=process.env.SUPABASE_KEY,{log=console.log}={}){
  if(!url||!key)return null;
  const base=url.replace(/\/$/,'')+'/rest/v1/'+TABLE;
  const H={apikey:key,'content-type':'application/json',...(key.startsWith('eyJ')?{authorization:'Bearer '+key}:{})};
  const pending=new Map();let busy=false,fails=0,last=0;

  async function flush(){
    if(busy||!pending.size)return;busy=true;
    const batch=[...pending];pending.clear();
    const ups=batch.filter(([,v])=>v!==null).map(([k,v])=>({k,v,t:new Date().toISOString()})),dels=batch.filter(([,v])=>v===null).map(([k])=>k);
    try{
      for(let i=0;i<ups.length;i+=200){
        const r=await fetch(base+'?on_conflict=k',{method:'POST',headers:{...H,prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(ups.slice(i,i+200)),signal:AbortSignal.timeout(15000)});
        if(!r.ok)throw new Error('업로드 '+r.status+' '+(await r.text()).slice(0,200));
      }
      for(let i=0;i<dels.length;i+=50){
        const list=dels.slice(i,i+50).map(k=>'"'+k.replace(/["\\]/g,'\\$&')+'"').join(',');
        const r=await fetch(base+'?k=in.('+encodeURIComponent(list)+')',{method:'DELETE',headers:H,signal:AbortSignal.timeout(15000)});
        if(!r.ok)throw new Error('삭제 '+r.status);
      }
      fails=0;last=Date.now();
    }catch(e){ // 실패하면 다시 넣어 두고 다음에 재시도 (그 사이 새로 바뀐 값이 있으면 그게 우선)
      for(const [k,v] of batch)if(!pending.has(k))pending.set(k,v);
      if(++fails%10===1)log('Supabase 백업 실패:',e.message);
    }finally{busy=false}
  }
  const timer=setInterval(flush,2000);timer.unref?.();

  async function loadAll(){
    const out=[];
    for(let from=0;;from+=1000){
      const r=await fetch(base+'?select=k,v&order=k',{headers:{...H,range:`${from}-${from+999}`,'range-unit':'items'},signal:AbortSignal.timeout(30000)});
      if(!r.ok)throw new Error('Supabase 불러오기 실패 '+r.status+' '+(await r.text()).slice(0,200));
      const rows=await r.json();out.push(...rows);if(rows.length<1000)break;
    }
    return out;
  }
  return {
    put:(k,v)=>pending.set(k,v),
    del:k=>pending.set(k,null),
    flush:async()=>{for(let i=0;i<5&&(pending.size||busy);i++){await flush();if(busy)await new Promise(r=>setTimeout(r,300))}},
    loadAll,
    status:()=>({pending:pending.size,fails,last}),
  };
}
