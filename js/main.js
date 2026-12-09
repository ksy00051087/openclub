import {CATS,IT,BY,sizes,sizeShare,mkt,ask,bid,history,change,trades,openAt,winLen,dropKey,crowd,applicants,stockOf,raffleChance,
  MAIN,mainAt,nextMain,isMain,WIN,PAYWIN,RWIN,ANN,expired,FOODLIFE,worth,won,hs,BK,premium,kindOf,phaseOf,lastOpen,restocks,rsLeft,midLeft,flashes,BOXES,GRADES,PITY,SPX,FAM,colBonus,valOf,boxEV,spRound,irStock,irKey,IR_WIN} from './core.js';
import {SH} from './art.js';
import {LocalEngine,RemoteEngine,pickServer} from './engine.js';
import {tierOf,TIERS,tkLeft,ACH,missions,ALLCLEAR,seasonId,seasonEnd,seasonLabel,seasonScore,tkChance,fcfsPreview} from './rules.js';

const $=id=>document.getElementById(id);
// 화면을 통째로 갈아끼우지 않고 바뀐 부분만 고친다. 누르려던 버튼이 사라져 클릭이 씹히는 일을 막는다.
function morph(el,html){const t=document.createElement('template');t.innerHTML=html;patch(el,t.content)}
function patch(a,b){
  const A=[...a.childNodes],Bn=[...b.childNodes];
  for(let i=0;i<Bn.length;i++){const x=A[i],y=Bn[i];
    if(!x){a.appendChild(y.cloneNode(true));continue}
    if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName||(x.nodeType===1&&x.dataset.id!==y.dataset.id)){a.replaceChild(y.cloneNode(true),x);continue}
    if(x.nodeType===3||x.nodeType===8){if(x.nodeValue!==y.nodeValue)x.nodeValue=y.nodeValue;continue}
    if(x===document.activeElement&&(x.tagName==='INPUT'||x.tagName==='TEXTAREA'||x.tagName==='SELECT'))continue;
    for(const {name} of [...x.attributes])if(!y.hasAttribute(name))x.removeAttribute(name);
    for(const {name,value} of [...y.attributes])if(x.getAttribute(name)!==value)x.setAttribute(name,value);
    if(x.tagName==='IMG'||x.tagName==='svg')continue;
    patch(x,y)}
  for(let i=A.length-1;i>=Bn.length;i--)a.removeChild(A[i]);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let E=null;const now=()=>E.now(),S=()=>E.state;
const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const mmss=ms=>{ms=Math.max(0,ms);const s=Math.ceil(ms/1000);if(s>=172800)return Math.floor(s/86400)+'일 '+Math.floor(s%86400/3600)+'시간';if(s>=3600)return Math.floor(s/3600)+'시간 '+Math.floor(s%3600/60)+'분';return (s>=60?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):s+'초')};
const ago=t=>{const s=(now()-t)/1000;return s<60?'방금':s<3600?Math.floor(s/60)+'분 전':s<86400?Math.floor(s/3600)+'시간 전':Math.floor(s/86400)+'일 전'};
const pct=x=>(x>=0?'+':'')+(x*100).toFixed(1)+'%';
const P=n=>won(n)+'P';
function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2600)}
async function act(op,args,okMsg){try{const r=await E.call(op,args);if(okMsg)toast(typeof okMsg==='function'?okMsg(r):okMsg);return r}catch(e){toast(e.message||'실패했어요');return undefined}}

// ---------- 그림: SVG를 data URI 이미지로 (DOM 가볍게, id 충돌 없음) ----------
const ART=new Map();let IMG={};try{IMG=JSON.parse(localStorage.getItem('openrun-img')||'{}')}catch(e){}
function artURL(it){let u=ART.get(it.id);if(!u){const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><ellipse cx="60" cy="106" rx="36" ry="6" fill="rgba(0,0,0,.13)"/>${(SH[it.k]||SH.plate)(it.c)}</svg>`;u='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);ART.set(it.id,u)}return u}
const art=(it,cls='')=>`<div class="art ${cls}">${IMG[it.id]?`<img class="photo" src="${IMG[it.id]}" alt="">`:`<img src="${artURL(it)}" alt="" decoding="async">`}</div>`;

// ---------- 필터 ----------
const F={cat:'all',sub:'all',brand:'all',q:'',mode:'all'};
const norm=t=>String(t).toLowerCase().replace(/[\s_\-×x()\[\].,'’·]/g,'');
const SEARCH=new Map(IT.map(it=>[it.id,norm(it.br+it.n+it.model+CATS[it.cat].n+CATS[it.cat].s[it.sub])]));
function match(it,mode=true){
  if(F.cat!=='all'&&it.cat!==F.cat)return false;if(F.sub!=='all'&&it.sub!==F.sub)return false;
  if(F.brand!=='all'&&it.br!==F.brand)return false;if(mode&&F.mode!=='all'&&(F.mode==='fav'?!S().watch?.[it.id]:it.mode!==F.mode))return false;
  if(F.q){const q=norm(F.q);if(!SEARCH.get(it.id).includes(q))return false}return true;
}
function drawFilters(){
  $('catChips').innerHTML=[['all','전체'],...Object.entries(CATS).map(([k,v])=>[k,v.n])].map(([k,v])=>`<button data-c="${k}" aria-pressed="${F.cat===k}">${v}</button>`).join('');
  const sc=$('subChips');
  if(F.cat==='all'){sc.hidden=true}else{sc.hidden=false;const subs=CATS[F.cat].s;
    sc.innerHTML=[['all','전체'],...Object.entries(subs)].map(([k,v])=>`<button data-s="${k}" aria-pressed="${F.sub===k}">${v}</button>`).join('')}
  const b=$('brandBtn');b.textContent=F.brand==='all'?'브랜드':F.brand;b.classList.toggle('on',F.brand!=='all');
}
function filtersChanged(){drawFilters();lim=48;renderView(true);scrollTo({top:0})}
$('catChips').onclick=e=>{const b=e.target.closest('[data-c]');if(!b)return;F.cat=b.dataset.c;F.sub='all';F.brand='all';filtersChanged();b.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'})};
$('subChips').onclick=e=>{const b=e.target.closest('[data-s]');if(!b)return;F.sub=b.dataset.s;F.brand='all';filtersChanged()};
$('srch').oninput=e=>{F.q=e.target.value;clearTimeout(F.h);F.h=setTimeout(filtersChanged,180)};
$('brandBtn').onclick=()=>{
  const cnt={};for(const it of IT)if((F.cat==='all'||it.cat===F.cat)&&(F.sub==='all'||it.sub===F.sub))cnt[it.br]=(cnt[it.br]||0)+1;
  const list=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]||a.localeCompare(b));
  const draw=q=>list.filter(b=>!q||norm(b).includes(norm(q))).map(b=>`<button data-b="${esc(b)}" aria-pressed="${F.brand===b}">${esc(b)}<small>${cnt[b]}</small></button>`).join('');
  modal(`<h3>브랜드</h3><input class="fld" id="bq" placeholder="브랜드 검색" aria-label="브랜드 검색"><div class="brands" id="bl"><button data-b="all" aria-pressed="${F.brand==='all'}">전체<small>${list.length}개</small></button>${draw('')}</div>`,
    m=>{m.querySelector('#bq').oninput=e=>{m.querySelector('#bl').innerHTML=draw(e.target.value)};
      m.querySelector('#bl').onclick=e=>{const b=e.target.closest('[data-b]');if(!b)return;F.brand=b.dataset.b;closeModal();filtersChanged()}});
};

// ---------- 공통 카드 ----------
const isLive=(it,t,n)=>n>=t&&n<t+winLen(it);
const PH=(it,n)=>phaseOf(it,n,S().prac[it.id]);
// 이로치 한정판(회차마다 1/200): 회차는 그대로, 같은 제품의 '✦ 이로치' 판매가 따로 붙는다 (오픈 1분, 사이즈마다 재고의 5%)
const SPTAG='<span class="tag sp">✦ 이로치</span>';
const irT=(it,n)=>{if(it.mode!=='wait'||kindOf(it)==='low')return null;const t=PH(it,n).t;return S().prac[it.id]!==t&&n<t+IR_WIN&&spRound(it,t)?t:null};
function irList(n){const L=[];for(const it of IT){const t=irT(it,n);if(t!=null)L.push({it,t})}return L.sort((a,b)=>(a.t<=n?0:1)-(b.t<=n?0:1)||a.t-b.t)}
function irCard(it,t,n){const live=n>=t,q=sizes(it).reduce((a,z)=>a+irStock(it,z),0);
  return `<article class="card sp${live?' live':''}" data-id="${it.id}">${heart(it.id)}<div class="tags">${SPTAG}${live?'<span class="tag live">LIVE</span>':''}</div>
    ${art(it,'spx')}<div class="br">${esc(it.br)}</div><div class="nm">${esc(it.n)}</div>
    <div class="pr num">${P(it.price)}<small>발매가</small></div>
    <div class="sub">${live?`<span data-cd="${t+IR_WIN}">${mmss(t+IR_WIN-n)}</span> · `:`${hm(t)} · `}한정 ${q}개 · 시세 ${SPX}배</div>
    <div class="cta">${irCta(it,t,n)}</div></article>`}
function irCta(it,t,n){if(t==null)return '<button class="btn sm ghost" disabled>판매 종료</button>';if(S().got?.[irKey(it,t)])return '<button class="btn sm" disabled>구매 완료</button>';
  return n>=t?`<button class="btn sm hot" data-room="${it.id}" data-ir="1">입장하기</button>`:t-n<180000?`<button class="btn sm" data-room="${it.id}" data-ir="1">대기실 입장</button>`:`<button class="btn sm ghost" disabled>${hm(t)} 오픈</button>`}
const irGrp=(n,L=irList(n))=>L.length?`<div class="tgrp sp">✦ 이로치 <small>${L.length}개</small></div><div class="grid">${L.map(x=>irCard(x.it,x.t,n)).join('')}</div>`:'';
const gotIt=(it,t)=>!!S().got?.[dropKey(it,t)];
const KTAG={hot:'',mid:'<span class="tag soft">여유</span>',low:'<span class="tag soft">상시 판매</span>'};
function ctaHTML(it,n){
  const p=PH(it,n),raf=it.mode==='raffle';
  if(kindOf(it)==='low'&&p.ph==='soon')return `<button class="btn sm ghost" disabled>${hm(p.t)} 판매</button>`;
  if(p.ph==='always')return gotIt(it,p.t)?`<button class="btn sm" disabled>이번 회차 구매함</button>`:`<button class="btn sm" data-retail="${it.id}">바로 구매</button>`;
  if(p.ph==='restock')return gotIt(it,p.t)?`<button class="btn sm" disabled>구매 완료</button>`:`<button class="btn sm rs" data-room="${it.id}">↻ 취소분 잡기</button>`;
  if(p.ph==='pre')return `<button class="btn sm rs" data-room="${it.id}">↻ 곧 풀림 <span class="num" data-cd="${p.w.at}">${mmss(p.w.at-n)}</span></button>`;
  if(p.ph==='rwait')return gotIt(it,p.t)?`<button class="btn sm" disabled>구매 완료</button>`:`<button class="btn sm ghost" data-room="${it.id}">취소분 대기</button>`;
  const t=p.t,live=p.ph==='live',entry=raf&&S().raf.find(r=>r.key===dropKey(it,t));
  if(entry)return `<button class="btn sm" disabled>응모 완료</button>`;
  if(live&&!raf&&gotIt(it,t))return `<button class="btn sm" disabled>구매 완료</button>`;
  const pend=S().raf.filter(r=>r.st==='wait').reduce((a,r)=>a+(BY[r.id]?.price||0),0);
  if(live&&S().coins-(raf?pend:0)<it.price)return `<button class="btn sm ghost" disabled>포인트 부족</button>`;
  if(live)return `<button class="btn sm ${raf?'raf':'hot'}" data-room="${it.id}">${raf?'응모하기':'입장하기'}</button>`;
  if(t-n<180000)return `<button class="btn sm" data-room="${it.id}">대기실 입장</button>`;
  return `<button class="btn sm ghost" data-room="${it.id}" disabled>${hm(t)} 오픈</button><button class="btn sm ghost" data-prac="${it.id}" title="5초 뒤 열리는 연습 드롭">연습</button>`;
}
// 홈 티켓: 취소분(빨강)·진행 중 선착순
function tkCard(it,n){const p=PH(it,n),rsp=p.ph==='restock'||p.ph==='pre',end=rsp?(p.ph==='pre'?p.w.at:p.w.end):p.t+winLen(it);
  return `<article class="tk${rsp?' rs':''}" data-id="${it.id}"><span class="tag ${rsp?'rs':'live'}">${rsp?(p.ph==='pre'?'↻ 취소분 곧':'↻ 취소분'):'LIVE'}</span>${heart(it.id)}${art(it)}
    <div class="br">${esc(it.br)}</div><div class="n">${esc(it.n)}</div><div class="cut"></div>
    <div class="ft"><div><small>${rsp&&p.ph==='pre'?'풀리기까지':'마감까지'} <span class="num" data-cd="${end}">${mmss(end-n)}</span></small><span class="num">${P(it.price)}</span></div>${ctaHTML(it,n)}</div></article>`}
// 카드 아래 한 줄 상태
function phaseLine(it,n){
  const p=PH(it,n),raf=it.mode==='raffle',k=kindOf(it);
  if(p.ph==='always')return `줄 없이 정가 구매 · 회차당 1개`;
  if(k==='low')return `이번 회차 쉼 · <b data-cd="${p.t}">${mmss(p.t-n)}</b> 뒤 판매`;
  if(p.ph==='restock')return `<b class="hot">취소분 풀림</b> · <b data-cd="${p.w.end}">${mmss(p.w.end-n)}</b> 남음`;
  if(p.ph==='pre')return `<b class="hot">취소분 곧 풀림</b> · <b data-cd="${p.w.at}">${mmss(p.w.at-n)}</b>`;
  if(p.ph==='rwait')return `품절 · 취소분 대기 <b data-cd="${p.end}">${mmss(p.end-n)}</b>`;
  const end=p.t+winLen(it),live=p.ph==='live';
  if(live)return `${raf?'응모 마감':k==='mid'?'판매 마감':'입장 마감'} <b data-cd="${end}">${mmss(end-n)}</b>`;
  return `${raf?'응모 시작':'오픈'}까지 <b data-cd="${p.t}">${mmss(p.t-n)}</b>`;
}
const heart=id=>{const on=!!S().watch?.[id];return `<button class="heart" data-watch="${id}" aria-pressed="${on}" aria-label="관심 상품${on?' 해제':''}">${on?'♥':'♡'}</button>`};
function dropCard(it,t,n){
  const raf=it.mode==='raffle',p=PH(it,n),k=kindOf(it),hotp=p.ph==='live'||p.ph==='restock'||p.ph==='pre';
  const rsp=p.ph==='restock'||p.ph==='pre';
  return `<article class="card${rsp?' rs':hotp?' live':''}" data-id="${it.id}">${heart(it.id)}<div class="tags">${raf?'<span class="tag raf">추첨</span>':'<span class="tag">선착순</span>'}${isMain(it,p.t)&&p.ph!=='rwait'?'<span class="tag main">메인</span>':''}${p.ph==='restock'||p.ph==='pre'?'':KTAG[k]||''}${p.ph==='live'?'<span class="tag live">LIVE</span>':p.ph==='restock'?'<span class="tag rs">↻ 취소분</span>':p.ph==='pre'?'<span class="tag rs">↻ 취소분 곧</span>':p.ph==='rwait'?'<span class="tag soft">취소분 대기</span>':''}</div>
    ${art(it)}<div class="br">${esc(it.br)}</div><div class="nm">${esc(it.n)}</div>
    <div class="pr num">${P(it.price)}<small>발매가</small></div>
    <div class="sub">${phaseLine(it,n)}</div>
    <div class="cta">${ctaHTML(it,n)}</div></article>`;
}
function shopCard(it,n){
  const p=ask(it,n),c=change(it,864e5,n),own=S().inv.some(o=>o.id===it.id);
  return `<article class="card" data-id="${it.id}">${heart(it.id)}${own?'<span class="tag ok mine">보유</span>':''}${art(it)}<div class="br">${esc(it.br)}</div><div class="nm">${esc(it.n)}</div>
    <div class="pr num">${P(p)}</div><div class="sub"><span class="pl ${c>=0?'up':'dn'}">${c>=0?'▲':'▼'} ${Math.abs(c*100).toFixed(1)}%</span></div></article>`;
}
function rowHTML(it,right,extra=''){return `<div class="row" data-id="${it.id}">${art(it)}<div><div class="br">${esc(it.br)}</div><div class="nm">${esc(it.n)}</div>${extra}</div><div class="r">${right}</div></div>`}

// ---------- 화면 전환 ----------
let cur='home',lim=48;
function go(t,back){
  if(t!==cur){if(!back){TABS_BACK.push(cur);if(TABS_BACK.length>20)TABS_BACK.shift()}cur=t;lim=48;scrollTo({top:0})}
  for(const b of document.querySelectorAll('#tabs button'))b.setAttribute('aria-selected',b.dataset.t===t);
  $('tabs').style.setProperty('--ti',[...document.querySelectorAll('#tabs button')].findIndex(b=>b.dataset.t===t));document.body.dataset.v=t;
  for(const v of document.querySelectorAll('.view'))v.hidden=v.id!=='v-'+t;
  const slot=document.querySelector(`#v-${t} .fslot`);if(slot)slot.appendChild($('filters'));$('filters').hidden=!slot;
  renderView(true);arm();heroState();
}
// 홈 맨 위에서는 헤더가 메인 드롭과 같은 빨강, 내려가면 메인이 헤더 밑 띠로 접힌다
function heroState(){const h=cur==='home'&&document.querySelector('#v-home .hero2'),hd=$('wallet').closest('.hd');
  const top=!!h&&h.getBoundingClientRect().bottom>hd.offsetHeight+60;document.body.classList.toggle('red',top);
  const mi=!!h&&!top&&h.getBoundingClientRect().bottom<hd.offsetHeight;$('mini').classList.toggle('on',mi);$('mini').setAttribute('aria-hidden',!mi);$('mini').tabIndex=mi?0:-1}
addEventListener('scroll',heroState,{passive:true});
$('mini').onclick=()=>openDetail($('mini').dataset.id);
$('tabs').onclick=e=>{const b=e.target.closest('[data-t]');if(b)go(b.dataset.t)};
document.addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g&&!e.target.closest('.mbox'))go(g.dataset.go);if(e.target.closest('[data-fav]')){F.mode='fav';go('drops')}});
function renderView(force){
  renderHeader();
  if(cur==='home')renderHome();else if(cur==='drops')renderDrops(force);else if(cur==='shop')renderShop(force);else if(cur==='box')renderBox();else if(cur==='rank')renderRank();else if(cur==='my')renderMy();
}
new IntersectionObserver(es=>{if(es[0].isIntersecting&&(cur==='drops'||cur==='shop'||(cur==='my'&&myTab==='dex'))){lim+=48;renderView(true)}},{rootMargin:'600px'}).observe($('more'));

// 상품 카드 클릭(어느 화면이든)
document.addEventListener('click',e=>{
  if(e.target.closest('#q,.mbox,#sheet'))return;
  const pr=e.target.closest('[data-prac]');if(pr){e.stopPropagation();startPractice(pr.dataset.prac);return}
  const hw=e.target.closest('[data-watch]');if(hw){e.stopPropagation();toggleWatch(hw.dataset.watch);return}
  const rm=e.target.closest('[data-room]');if(rm){e.stopPropagation();openRoom(BY[rm.dataset.room],!!rm.dataset.ir);return}
  const rt=e.target.closest('[data-retail]');if(rt){e.stopPropagation();retailFlow(BY[rt.dataset.retail]);return}
  const fl=e.target.closest('[data-flash]');if(fl){e.stopPropagation();flashFlow(fl.dataset.flash);return}
  const c=e.target.closest('[data-id]');if(c&&!e.target.closest('button:not(.card)')&&!e.target.closest('#sheet')){openDetail(c.dataset.id)}
});
async function startPractice(id){const r=await act('practice',{id});if(r!==undefined)openRoom(BY[id])}

// ---------- 헤더 · 피드 ----------
function renderHeader(){
  if(!E)return;const s=S(),w=worth(s,now());$('coins').textContent=P(s.coins);$('worth').textContent='총자산 '+P(w);
  $('bellDot').hidden=!s.log.some(l=>!l.read);$('chatBtn').hidden=!chatOn();
  const net=$('net');net.hidden=false;
  if(E.mode==='remote'){net.className='net on';net.textContent=`온라인 ${E.online||1}명`}else{net.className='net';net.textContent='오프라인'}
}
function feedText(f){const it=BY[f.id];if(!it)return '';
  return f.kind==='win'?`<span class="who">${esc(f.nick)}</span>님이 <b>${esc(it.n)}</b> ${f.raf?'추첨 당첨':'구매 성공'} #${won(f.serial)}`
    :f.kind==='sell'?`<span class="who">${esc(f.nick)}</span>님이 <b>${esc(it.n)}</b>을 ${P(f.price)}에 판매`
    :f.kind==='buy'?`<span class="who">${esc(f.nick)}</span>님이 <b>${esc(it.n)}</b>을 ${P(f.price)}에 구매`
    :f.kind==='raffle'?`<span class="who">${esc(f.nick)}</span>님이 <b>${esc(it.n)}</b> 추첨 당첨 #${won(f.serial)}`
    :f.kind==='trade'?`<span class="who">${esc(f.nick)}</span>님과 ${esc(f.with||'')}님 물물교환 성사 · <b>${esc(it.n)}</b>`
    :f.kind==='restock'?`<span class="who">${esc(f.nick)}</span>님이 <b>${esc(it.n)}</b> 취소분을 잡았어요`
    :f.kind==='flash'?`<span class="who">${esc(f.nick)}</span>님이 급매 <b>${esc(it.n)}</b>을 ${P(f.price)}에 구매`
    :f.kind==='box'?`<span class="who">${esc(f.nick)}</span>님이 랜덤 박스에서 <b>${esc(it.n)}</b>${f.grade==='legend'?' (레전드)':''}`:'';}
let tickN=0;
function rollTicker(){const L=E.feedItems;if(!L.length){$('ticker').innerHTML=`<div>🎟 실시간 구매 소식</div>`;return}
  const f=L[tickN++%Math.min(L.length,8)];$('ticker').innerHTML=`<div data-id="${f.id}">${f.x?'<span class="tag sp">✦ 이로치</span>':'<i class="dot"></i>'} ${feedText(f)} <span class="muted">· ${ago(f.t)}</span></div>`}

// ---------- 홈 ----------
const DOW='일월화수목금토';
const dayLabel=t=>{const d=new Date(t);return `${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')} ${DOW[d.getDay()]}`};
function flashHTML(n,lim=4){
  const L=flashes(n);if(!L.length)return '';
  return `<h2 class="sec">급매</h2><div class="flash">${L.slice(0,lim).map(f=>{const it=BY[f.id],gone=n>=f.soldAt,mine=S().fl?.[f.key];
    return `<div class="fl${gone||mine?' off':''}" data-id="${it.id}">${art(it)}<div class="fi"><div class="br">${esc(it.br)}</div><div class="nm">${esc(it.n)}</div>
      <div class="fp"><b class="num">${P(f.price)}</b><s class="num">${P(ask(it,n,f.sz))}</s><span class="tag live">-${Math.round(f.disc*100)}%</span></div>
      <div class="sub">${f.sz!=='ONE'?f.sz+' · ':''}${gone?'판매 완료':mine?'내가 샀어요':`<span data-cd="${f.end}">${mmss(f.end-n)}</span> 남음`}</div></div>
      ${gone||mine?'':`<button class="btn sm hot" data-flash="${f.key}">사기</button>`}</div>`}).join('')}</div>`;
}
function renderHome(){
  const n=now(),all=IT.map(it=>({it,p:PH(it,n)})).map(x=>({...x,t:x.p.t}));
  const live=all.filter(x=>x.p.ph==='live').sort((a,b)=>b.it.pop-a.it.pop);
  const rs=all.filter(x=>x.p.ph==='restock'||x.p.ph==='pre').sort((a,b)=>(a.p.ph==='restock'?0:1)-(b.p.ph==='restock'?0:1)||b.it.pop-a.it.pop);
  const soon=all.filter(x=>x.p.ph==='soon'&&x.t>n).sort((a,b)=>a.t-b.t);
  const spH=irList(n).slice(0,8);
  const free=S().coins-S().raf.filter(r=>r.st==='wait').reduce((a,r)=>a+(BY[r.id]?.price||0),0);
  const M=nextMain(n),h=M.it,hl=n>=M.t,mGot=gotIt(h,M.t),mPrac=S().prac[h.id]&&n<S().prac[h.id]+winLen(h);
  const movers=IT.map(it=>({it,c:change(it,864e5,n)})).sort((a,b)=>b.c-a.c).slice(0,5);
  const rafs=live.filter(x=>x.it.mode==='raffle').sort((a,b)=>(a.it.price>free)-(b.it.price>free)).slice(0,12),fc=live.filter(x=>x.it.mode==='wait').slice(0,12);
  const tw=h.n.split(' '),tl0=[];let tc='';for(const w of tw){if((tc+' '+w).trim().length>8&&tc){tl0.push(tc);tc=w}else tc=(tc+' '+w).trim()}if(tc)tl0.push(tc);
  const tl=tl0.length>3?[...tl0.slice(0,2),tl0.slice(2).join(' ')]:tl0,tlong=Math.max(...tl.map(l=>l.length)),tfit=tl.length>3||tlong>12?'s3':tlong>9?'s2':'';
  const hprog=hl?Math.min(1,(n-M.t)/WIN):Math.max(0,1-(M.t-n)/3600e3);
  const rail=[...rs.slice(0,4),...fc.filter(x=>x.it.id!==h.id)].slice(0,8);
  const reps=Object.keys(CATS).map(k=>IT.filter(i=>i.cat===k).sort((a,b)=>b.pop-a.pop)[0]);
  morph($('v-home'),`
    <section class="hero2${hl?' on':''}" data-id="${h.id}">
      <span class="kick"><i></i>${hl?'메인 드롭 진행 중':'메인 드롭 · '+dayLabel(M.t)+' '+hm(M.t)}</span>
      <h1 class="ttl ${tfit}">${tl.map(l=>`<span class="ln"><span>${esc(l)}</span></span>`).join('')}</h1>
      <p class="hsub">${esc(h.br)} · 선착순 1분 · 한정 ${won(h.stock)}개</p>
      <div class="pic">${art(h)}</div>
      <div class="hst"><div><small>발매가</small><b class="num">${won(h.price)}</b></div><div><small>시세</small><b class="num">${won(mkt(h,n))}</b></div><div><small>경쟁률</small><b class="num">${won(Math.max(1,Math.round(crowd(h,M.t)/h.stock)))}:1</b></div></div>
      <div class="cd"><div><small>${hl?'입장 마감까지':'오픈까지'}</small><div class="clock num" data-cd="${hl?M.t+WIN:M.t}">${mmss((hl?M.t+WIN:M.t)-n)}</div></div>
      ${mGot?'<button class="bell" disabled>구매 완료</button>':hl||M.t-n<180e3?`<button class="bell" data-room="${h.id}">${hl?'지금 입장':'대기실 가기'}</button>`:mPrac?'':`<button class="bell${S().watch?.[h.id]?' on':''}" data-watch="${h.id}" aria-pressed="${!!S().watch?.[h.id]}">${S().watch?.[h.id]?'♥ 알림 켜짐':'♡ 알림 받기'}</button>`}</div>
      <div class="prog"><i style="transform:scaleX(${hprog.toFixed(3)})"></i></div>
    </section>
    ${rail.length?`<div class="rail">${rail.map(x=>tkCard(x.it,n)).join('')}</div>`:'<div class="railgap"></div>'}
    ${flashHTML(n)}
    ${spH.length?`<h2 class="sec sp">✦ 이로치</h2><div class="hs">${spH.map(x=>irCard(x.it,x.t,n)).join('')}</div>`:''}
    ${missionHTML()}
    <button class="boxcta" data-go="box"><span><b>랜덤 박스</b><small>5만P부터</small></span><span class="go">열어보기 ›</span></button>
    ${(()=>{const w=Object.keys(S().watch||{}).map(id=>BY[id]).filter(Boolean).map(it=>({it,p:PH(it,n)})).sort((a,b)=>a.p.t-b.p.t).slice(0,4);
      return w.length?`<h2 class="sec">관심 상품 <button data-fav>전체 보기</button></h2><div class="rows">${w.map(x=>rowHTML(x.it,x.p.ph==='always'?'<span class="tag soft">상시 판매</span>':x.p.ph==='live'?`<span class="tag live">지금 ${x.it.mode==='raffle'?'응모':'오픈'}</span>`:x.p.ph==='restock'||x.p.ph==='pre'?'<span class="tag rs">↻ 취소분</span>':x.p.ph==='rwait'?'<span class="tag soft">취소분 대기</span>':`<span class="num" data-cd="${x.p.t}">${mmss(x.p.t-n)}</span><span class="tag soft">${hm(x.p.t)} ${x.it.mode==='raffle'?'응모':'오픈'}</span>`)).join('')}</div>`:''})()}
    <h2 class="sec">응모 진행 중</h2>
    ${rafs.length?`<div class="hs">${rafs.map(x=>dropCard(x.it,x.t,n)).join('')}</div>`:`<div class="empty">진행 중인 응모가 없어요.</div>`}
    <h2 class="sec">곧 오픈 <button data-go="drops">전체 보기</button></h2>
    <div class="rows">${soon.slice(0,6).map(x=>rowHTML(x.it,`<span class="num" data-cd="${x.t}">${mmss(x.t-n)}</span><span class="tag ${x.it.mode==='raffle'?'raf':''}">${hm(x.t)} ${x.it.mode==='raffle'?'응모':'선착순'}</span>`)).join('')}</div>
    <h2 class="sec">24시간 시세 급상승 <button data-go="shop">리셀 샵</button></h2>
    <div class="rows">${movers.map((x,i)=>`<div class="row rank" data-id="${x.it.id}"><span class="rk">${i+1}</span>${art(x.it)}<div><div class="br">${esc(x.it.br)}</div><div class="nm">${esc(x.it.n)}</div></div><div class="r"><span class="num">${P(mkt(x.it,n))}</span><span class="pl up">▲ ${(x.c*100).toFixed(1)}%</span></div></div>`).join('')}</div>
    <h2 class="sec">카테고리</h2>
    <div class="cats">${reps.map(it=>`<button data-cat="${it.cat}">${art(it)}${CATS[it.cat].n}</button>`).join('')}</div>`);
  morph($('mini'),`${art(h)}<span><small>${hl?'메인 드롭 진행 중':hm(M.t)+' 메인 드롭'}</small><b>${esc(h.n)}</b></span><span class="num" data-cd="${hl?M.t+WIN:M.t}">${mmss((hl?M.t+WIN:M.t)-n)}</span>`);$('mini').dataset.id=h.id;
  $('v-home').querySelector('.cats').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;e.stopPropagation();F.cat=b.dataset.cat;F.sub='all';F.brand='all';drawFilters();go('drops')};
}

// ---------- 발매 ----------
let dropSig='';
function renderDrops(force){
  const n=now();
  $('modeSeg').innerHTML=[['all','전체'],['wait','선착순'],['raffle','응모'],['fav','♥ 관심']].map(([k,v])=>`<button role="tab" data-m="${k}" aria-selected="${F.mode===k}">${v}</button>`).join('');
  morph($('dropSort'),sortChips(DSORTS,dropBy));
  const list=IT.filter(it=>match(it)).map(it=>({it,p:PH(it,n)})).map(x=>({...x,t:x.p.t})).sort((a,b)=>a.t-b.t||b.it.pop-a.it.pop);
  if(dropBy!=='time'){const key=SKEY(n)[dropBy],ks=new Map(list.map(x=>[x.it.id,dropBy==='low'||dropBy==='high'?(dropBy==='low'?x.it.price:-x.it.price):key(x.it)]));list.sort((a,b)=>ks.get(a.it.id)-ks.get(b.it.id)||a.t-b.t)}
  const sig=dropBy+'|'+lim+'|'+list.slice(0,lim).map(x=>x.it.id+x.t+x.p.ph).join()+'|'+S().raf.length+'|'+F.mode+'|'+Object.keys(S().watch||{}).length;
  if(!force&&sig===dropSig){updateCTAs($('dropList'));return}dropSig=sig;
  if(!list.length){$('dropList').innerHTML=`<div class="empty">조건에 맞는 제품이 없어요.</div>`;return}
  const grp=(title,cls,L)=>L.length?`<div class="tgrp ${cls}">${title} <small>${L.length}개</small></div><div class="grid">${L.map(x=>dropCard(x.it,x.t,n)).join('')}</div>`:'';
  if(dropBy!=='time'){
    // 정렬해도 지금 살 수 있는 것부터: 취소분 → 진행 중 → 상시 판매 → 나머지(예정·취소분 대기). 묶음 안에서는 고른 순서
    const G=[['취소분 풀림','rs',x=>x.p.ph==='restock'||x.p.ph==='pre'],['지금 진행 중','live',x=>x.p.ph==='live'],['상시 판매','',x=>x.p.ph==='always'],['예정','',()=>true]];
    let left=lim,html=`<div class="shopbar"><span class="muted">${won(list.length)}개</span></div>`+irGrp(n,irList(n).filter(x=>match(x.it)));const used=new Set();
    for(const [title,cls,f] of G){const L=list.filter(x=>!used.has(x)&&f(x));L.forEach(x=>used.add(x));if(!L.length||left<=0)continue;
      html+=`<div class="tgrp ${cls}">${title} <small>${L.length}개</small></div><div class="grid">${L.slice(0,left).map(x=>dropCard(x.it,x.t,n)).join('')}</div>`;left-=L.length}
    morph($('dropList'),html);return}
  const rs=list.filter(x=>x.p.ph==='restock'||x.p.ph==='pre'),live=list.filter(x=>x.p.ph==='live'),alw=list.filter(x=>x.p.ph==='always'),rw=list.filter(x=>x.p.ph==='rwait');
  let html=irGrp(n,irList(n).filter(x=>match(x.it)))+grp('취소분 풀림','rs',rs)+grp('지금 진행 중','live',live.slice(0,lim)),g=null,cnt=rs.length+live.length;
  const rest=list.filter(x=>x.p.ph==='soon').slice(0,Math.max(0,lim-cnt));
  for(const x of rest){const k=hm(x.t);if(k!==g){if(g)html+='</div>';g=k;html+=`<div class="tgrp">${k} <small>${x.it.mode==='raffle'&&F.mode==='raffle'?'응모 시작':'오픈'} · <span data-cd="${x.t}">${mmss(x.t-n)}</span> 후</small></div><div class="grid">`}html+=dropCard(x.it,x.t,n)}
  if(g)html+='</div>';
  if(rest.length<lim-cnt)html+=grp('취소분 대기','',rw.slice(0,24))+grp('상시 판매','',alw.slice(0,48));
  morph($('dropList'),html);
}
$('modeSeg').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;F.mode=b.dataset.m;lim=48;renderDrops(true)};
function updateCTAs(root){const n=now();for(const c of root.querySelectorAll('.card[data-id]')){const it=BY[c.dataset.id],cta=c.querySelector('.cta');if(!cta)continue;const h=c.classList.contains('sp')?irCta(it,irT(it,n),n):ctaHTML(it,n);if(cta.dataset.h!==h){cta.innerHTML=h;cta.dataset.h=h}}}

// ---------- 리셀 샵 ----------
const SORTS=[['pop','인기순'],['prem','프리미엄 높은순'],['up','급상승'],['down','급하락'],['low','가격 낮은순'],['high','가격 높은순'],['new','발매가 높은순']];
const DSORTS=[['time','오픈 임박순'],['pop','인기순'],['prem','프리미엄 높은순'],['low','가격 낮은순'],['high','가격 높은순']];
let sortBy='pop',dropBy='time',shopB=-1;
const sortChips=(L,v)=>L.map(([k,t])=>`<button data-so="${k}" aria-pressed="${v===k}">${t}</button>`).join('');
$('shopSort').onclick=e=>{const b=e.target.closest('[data-so]');if(!b)return;sortBy=b.dataset.so;lim=48;renderShop(true);scrollTo({top:0,behavior:'smooth'})};
$('dropSort').onclick=e=>{const b=e.target.closest('[data-so]');if(!b)return;dropBy=b.dataset.so;lim=48;renderDrops(true);scrollTo({top:0,behavior:'smooth'})};
// 정렬 기준 값(작을수록 앞). 프리미엄 = 지금 시세 ÷ 발매가
const SKEY=n=>({pop:it=>-it.pop,prem:it=>-mkt(it,n)/it.price,up:it=>-change(it,864e5,n),down:it=>change(it,864e5,n),low:it=>mkt(it,n),high:it=>-mkt(it,n),new:it=>-it.price});
function renderShop(force){
  const n=now(),b=Math.floor(n/BK);if(!force&&b===shopB)return;shopB=b;
  const list=IT.filter(it=>match(it,false));$('shopCount').textContent=`상품 ${won(list.length)}개`;
  morph($('shopSort'),sortChips(SORTS,sortBy));
  const key=SKEY(n)[sortBy];
  const ks=new Map(list.map(it=>[it.id,key(it)]));list.sort((a,b)=>ks.get(a.id)-ks.get(b.id)||b.pop-a.pop);
  morph($('shopFlash'),flashHTML(n,6));
  morph($('shopGrid'),list.length?list.slice(0,lim).map(it=>shopCard(it,n)).join(''):`<div class="empty">조건에 맞는 제품이 없어요.</div>`);
}
// ---------- 구매 확인 (리셀·급매·상시 판매 공통) ----------
// 가격, 남는 포인트, 지금 되팔면 받는 돈, 본전까지 필요한 시세 상승을 보여주고 한 번 더 묻는다
function buyConfirm({it,sz,price,via,note,ok}){
  const n=now(),left=S().coins-price,back=bid(it,n,sz&&sz!=='ONE'?sz:undefined),be=price/back-1;
  modal(`<div class="bc">${art(it)}<div><div class="br">${esc(it.br)}</div><b>${esc(it.n)}</b><div class="muted">${sz&&sz!=='ONE'?sz+' · ':''}${esc(via)}</div></div></div>
    <dl class="bcl"><div><dt>결제 금액</dt><dd class="num">${P(price)}</dd></div><div><dt>구매 후 포인트</dt><dd class="num ${left<0?'dn':''}">${P(left)}</dd></div>
    <div><dt>지금 바로 되팔면</dt><dd class="num">${P(back)}</dd></div>
    <div><dt>${be>0?'본전까지 필요한 시세 상승':'바로 팔아도'}</dt><dd class="num ${be>0?'dn':'up'}">${be>0?'+'+(be*100).toFixed(1)+'%':'+'+P(back-price)+' 이익'}</dd></div></dl>
    ${note?`<p class="note">${note}</p>`:''}
    <div class="acts"><button class="btn ghost" data-close>취소</button><button class="btn hot" id="bcOk" ${left<0?'disabled':''}>${left<0?'포인트 부족':'구매하기'}</button></div>`,
    m=>{m.querySelector('#bcOk').onclick=async()=>{const b=m.querySelector('#bcOk');b.disabled=true;const r=await ok();if(r!==undefined)closeModal();else b.disabled=false}});
}
function retailFlow(it,sz){
  const L=sizes(it);if(!sz&&L.length>1){openDetail(it.id);toast('사이즈를 고르고 바로 구매를 눌러 주세요');return}sz=sz||L[0];
  buyConfirm({it,sz,price:it.price,via:'상시 판매 · 정가',note:'2시간마다 1개',ok:async()=>{const r=await act('retail',{id:it.id,sz});if(r){toast(`${it.n} 정가로 샀어요`);renderView(true);if(D)drawDetail(true)}return r}});
}
function flashFlow(key){
  const f=flashes(now()).find(x=>x.key===key);if(!f){toast('급매가 끝났어요');return}const it=BY[f.id];
  buyConfirm({it,sz:f.sz,price:f.price,via:`급매 · 시세보다 ${Math.round(f.disc*100)}% 싸게`,ok:async()=>{const r=await act('flashBuy',{key});if(r){toast(`급매로 ${P(r.price)}에 샀어요`);renderView(true)}return r}});
}

// ---------- 랭킹 ----------
let rankT=0,rankCache=null;
let rankMode='season',hallCache=null;
async function renderRank(){
  const V=$('v-rank');if(!rankCache)V.innerHTML='<div class="skel"></div>';
  if(!rankCache||now()-rankT>10000){rankT=now();try{rankCache=await E.rank()}catch(e){rankCache=[]}try{hallCache=await E.hall()}catch(e){hallCache=hallCache||[]}}
  if(cur!=='rank')return;
  const n=now(),sid=seasonId(n),sea=rankMode==='season',key=sea?'season':'worth';
  const L=rankCache.slice().sort((a,b)=>(b[key]||0)-(a[key]||0)),me=L.findIndex(r=>r.me);
  const sgn=v=>`${v>=0?'+':''}${won(v)}P`;
  morph(V,`<div class="seg" style="margin-top:4px">${[['season','이번 시즌'],['worth','총자산']].map(([k,v])=>`<button data-rm="${k}" aria-selected="${rankMode===k}">${v}</button>`).join('')}</div>
    <div class="dhead"><span class="lbl">${sea?'SEASON '+esc(seasonLabel(sid)):'TOTAL WORTH'}</span><h2>${sea?'이번 시즌':'총자산 랭킹'}</h2>
      ${me>=0?`<div class="dstat"><div><small>내 순위</small><b class="num">${me+1}<em>/${L.length}</em></b></div><div><small>${sea?'시즌 점수':'총자산'}</small><b class="num">${sea?sgn(L[me].season||0):P(L[me].worth)}</b></div>${sea?`<div><small>종료까지</small><b class="num" data-cd="${seasonEnd(sid)}">${mmss(seasonEnd(sid)-n)}</b></div>`:''}</div>`:''}
      ${me>=0?`<button class="btn sm dk" data-rshare="${me+1}|${L.length}|${sea?1:0}">순위 공유</button>`:''}</div>
    ${L.length>=3?`<div class="podium">${[1,0,2].map(i=>{const r=L[i],v=sea?(r.season||0):r.worth;return `<div class="pd p${i+1}${r.me?' me':''}" ${r.me?'':`data-pl="${esc(r.nick)}"`}><span class="pr num">${i+1}</span><b>${esc(r.nick)}</b><span class="num ${sea?(v>=0?'up':'dn'):''}">${sea?sgn(v):P(v)}</span><i></i></div>`}).join('')}</div>`:''}
    <div class="rows">${L.slice(L.length>=3?3:0,100).map((r,i0)=>{const i=i0+(L.length>=3?3:0);const t=tierOf(r.worth),v=sea?(r.season||0):r.worth;return `<div class="row rank${r.me?' me':''}" ${r.me?'':`data-pl="${esc(r.nick)}"`} style="grid-template-columns:30px minmax(0,1fr) auto"><span class="rk">${i+1}</span><div><div class="nm">${esc(r.nick)}${r.me?' <span class="tag live" style="font-size:10px">나</span>':''}</div><div class="br" style="color:${t[2]}">${t[1]}${sea?` · 총자산 ${P(r.worth)}`:''}</div></div><div class="r"><span class="num ${sea?(v>=0?'up':'dn'):''}">${sea?sgn(v):P(v)}</span>${r.me?'':'<span class="muted">교환 제안 ›</span>'}</div></div>`}).join('')}</div>
    ${sea&&hallCache&&hallCache.length?`<h2 class="sec">명예의 전당</h2><div class="hall">${hallCache.slice(0,6).map(h=>`<div class="box"><b>${esc(h.label)}</b>${h.top.length?h.top.map((x,k)=>`<div class="hrow ${x.me||x.nick===S().nick?'me':''}"><span>${['🥇','🥈','🥉'][k]} ${esc(x.nick)}</span><span class="num">${sgn(x.score)}</span></div>`).join(''):'<p class="muted" style="margin:6px 0 0">참가자 없음</p>'}</div>`).join('')}</div>`:''}`);
}

$('v-rank').addEventListener('click',e=>{const rs=e.target.closest('[data-rshare]');if(rs){const [rk,tot,sea]=rs.dataset.rshare.split('|');const r=rankCache.find(x=>x.me);LAST={kind:'rank',rank:+rk,total:+tot,sea:+sea,val:sea==='1'?r.season:r.worth};shareLast();return}
  const m=e.target.closest('[data-rm]');if(m){rankMode=m.dataset.rm;renderRank();return}const r=e.target.closest('[data-pl]');if(r)openTrade(r.dataset.pl)});

// ---------- MY ----------
let myTab='inv',dexCat='all';
function renderMy(){
  const s=S(),n=now(),w=worth(s,n),t=tierOf(w),ti=TIERS.indexOf(t),nx=TIERS[ti+1];
  const invV=s.inv.reduce((a,o)=>a+valOf(o,n),0),paid=s.inv.reduce((a,o)=>a+o.paid,0);
  const got=IT.filter(i=>s.dex[i.id]).length,wait=s.raf.filter(r=>r.st==='wait').length,tin=(E.tradeList||[]).filter(t=>t.st==='open'&&t.to===s.nick).length;
  let body='';
  if(myTab==='inv'){
    body=s.inv.length?`<div class="inv">${s.inv.slice().reverse().map(o=>{const it=BY[o.id],ex=expired(o,it,n),v=valOf(o,n),pl=v-o.paid;
      return rowHTML(it,sellBtn(o,ex,v,ex?'ghost':''),
        `<div class="meta">${o.x?'<span class="tag sp">✦ 이로치</span> ':''}${o.sz!=='ONE'?o.sz:''}${it.cat==='food'&&!ex?`${o.sz!=='ONE'?' · ':''}<b data-cd="${o.t+FOODLIFE}">${mmss(o.t+FOODLIFE-n)}</b>`:''}</div><div class="pl ${pl>=0?'up':'dn'}" style="font-size:12px">${ex?'유통기한 만료':`${pl>=0?'+':''}${won(pl)}P (${pct(pl/o.paid)})`}</div>`)}).join('')}</div>`
      :`<div class="empty">보관함이 비었어요.</div>`;
  }else if(myTab==='raf'){
    const L=s.raf.slice().sort((a,b)=>b.at-a.at);
    body=L.length?`<div class="rows">${L.map(r=>{const it=BY[r.id];const st=r.st==='wait'?`<span class="tag soft">발표 <span data-cd="${r.ann}">${mmss(r.ann-n)}</span></span>`:r.st==='win'?'<span class="tag ok">당첨</span>':r.st==='nofund'?'<span class="tag soft">결제 실패</span>':'<span class="tag soft">미당첨</span>';
      return rowHTML(it,st,`<div class="meta">${r.sz!=='ONE'?r.sz+' · ':''}당첨 확률 ${(r.ch*100).toFixed(1)}% · 응모 ${won(r.app)}명</div>`)}).join('')}</div>`:`<div class="empty">응모 내역이 없어요.</div>`;
  }else if(myTab==='trade'){
    body=tradesHTML();
  }else if(myTab==='dex'){
    const cats=Object.keys(CATS);
    body=colListHTML()+`<h2 class="sec">도감</h2><div class="dexsum">${[['all','전체'],...cats.map(k=>[k,CATS[k].n])].map(([k,v])=>{const a=IT.filter(i=>k==='all'||i.cat===k),g=a.filter(i=>s.dex[i.id]).length;return `<button data-dc="${k}" aria-pressed="${dexCat===k}"><b>${v}</b>${g} / ${a.length}<div class="hype"><i style="width:${g/a.length*100}%"></i></div></button>`}).join('')}</div>
      <div class="dex">${IT.filter(i=>dexCat==='all'||i.cat===dexCat).slice(0,lim*2).map(it=>`<div class="card ${s.dex[it.id]?'':'no'}" data-id="${it.id}">${art(it)}<div class="nm">${esc(it.n)}</div></div>`).join('')}</div>`;
  }else{
    body=`<div class="settings">
      <div class="box"><div><b>연결</b><small>${E.mode==='remote'?'서버':'오프라인'}</small></div><button class="btn sm ghost" id="srvBtn">${E.mode==='remote'?'서버 변경':'서버 연결'}</button></div>
      <div class="box"><div><b>화면</b><small>${{auto:'기기 설정 따라감',light:'라이트',dark:'다크'}[theme()]}</small></div><div class="tseg" role="group" aria-label="화면 테마">${[['auto','자동'],['light','라이트'],['dark','다크']].map(([k,v])=>`<button data-theme="${k}" aria-pressed="${theme()===k}">${v}</button>`).join('')}</div></div>
      ${installBox()}
      ${notifBox()}
      <div class="box"><div><b>닉네임</b><small>${esc(s.nick||'없음')}</small></div><button class="btn sm ghost" id="nickBtn">바꾸기</button></div>
      <div class="box"><div><b>처음부터 다시</b><small>포인트·보관함·도감을 모두 지워요</small></div><button class="btn sm ghost" id="resetBtn">초기화</button></div>
      ${E.mode==='remote'?`<div class="box"><div><b>로그아웃</b></div><button class="btn sm ghost" id="outBtn">로그아웃</button></div>`:''}
      <p class="note">가상 게임 · 포인트는 현금이 아니에요</p></div>`;
  }
  morph($('v-my'),`<div class="prof dhead"><span class="tier" style="background:${t[2]}">${t[1]}</span><h3>${esc(s.nick||'이름 없음')} <button id="nick2">수정</button></h3>
      <small class="wl">총자산</small><div class="w num">${P(w)}</div>
      ${nx?`<div class="bar"><i style="width:${Math.min(100,(w-t[0])/(nx[0]-t[0])*100)}%"></i></div><div class="sm">다음 등급 '${nx[1]}'까지 ${P(nx[0]-w)}</div>`:''}</div>
    <div class="kv"><div>보관함<b>${s.inv.length}개</b></div><div>평가손익<b class="${invV-paid>=0?'up':'dn'}">${invV-paid>=0?'+':''}${won(invV-paid)}</b></div><div>도감<b>${got}/${IT.length}</b></div>
      <div>선착순 성공<b>${s.st.wins}/${s.st.drops}</b></div><div>추첨 당첨<b>${s.st.rwins}/${s.st.raffles}</b></div><div>최고 수익<b>${won(s.st.best)}</b></div><div>교환 성사<b>${s.st.trades||0}회</b></div><div class="achk" id="achBtn">업적<b>${Object.keys(s.ach||{}).length}/${ACH.length} ›</b></div><div>최고 반응<b>${s.st.react?(s.st.react/1000).toFixed(2)+'초':'-'}</b></div><div>연속 출석<b>${s.st.streak||0}일</b></div><div>패스트패스<b>${s.fp||0}장</b></div><div>이로치<b>${s.st.specials||0}개</b></div><div>컬렉션<b>${Object.keys(s.col||{}).length}개</b></div></div>
    <div class="seg" style="margin-top:14px">${[['inv','보관함'],['raf','응모'+(wait?` ${wait}`:'')],['trade','교환'+(tin?` ${tin}`:'')],['dex','컬렉션'],['set','설정']].map(([k,v])=>`<button data-my="${k}" aria-selected="${myTab===k}">${v}</button>`).join('')}</div>${body}`);
}
const sellBtn=(o,ex,v,cls)=>`<button class="btn sm ${cls}" data-sell="${o.u}">${ex?'버리기':'판매 '+P(v)}</button>`;
$('v-my').addEventListener('click',async e=>{
  const m=e.target.closest('[data-my]');if(m){myTab=m.dataset.my;lim=48;renderMy();return}
  const th=e.target.closest('button[data-theme]');if(th){/* <html data-theme>까지 잡히지 않게 버튼만 */setTheme(th.dataset.theme);renderMy();return}
  if(myTab==='trade'&&await tradeAct(e))return;
  const dc=e.target.closest('[data-dc]');if(dc){dexCat=dc.dataset.dc;renderMy();return}
  const sb=e.target.closest('[data-sell]');if(sb){e.stopPropagation();await sellFlow(+sb.dataset.sell,sb);return}
  if(e.target.closest('#achBtn')){modal(`<h3>업적 <small class="muted">${Object.keys(S().ach||{}).length}/${ACH.length}</small></h3>${achHTML()}<button class="btn wide ghost" data-close style="margin-top:12px">닫기</button>`);return}
  if(e.target.closest('#nickBtn,#nick2'))askNick(true);
  if(e.target.closest('#resetBtn'))confirmBox('정말 처음부터 다시 할까요?','포인트·보관함·도감·응모 내역이 모두 지워지고 되돌릴 수 없어요.','초기화',async()=>{await act('reset',{},'처음부터 다시 시작해요');renderMy()});
  if(e.target.closest('#srvBtn'))serverBox();
  if(e.target.closest('#outBtn'))confirmBox('로그아웃할까요?','같은 기기에서 다시 들어오면 새 계정이 만들어져요.','로그아웃',()=>{E.logout();location.reload()});
},true);
async function sellFlow(u){
  const o=S().inv.find(x=>x.u===u);if(!o){toast('이미 판매했거나 없는 물건이에요');return}
  const it=BY[o.id],n=now(),ex=expired(o,it,n),v=valOf(o,n),pl=v-o.paid;
  modal(`<div class="bc">${art(it,o.x?'spx':'')}<div><div class="br">${esc(it.br)}</div><b>${esc(it.n)}</b><div class="muted">${o.x?'✦ 이로치 ':''}${o.sz!=='ONE'?o.sz:''}</div></div></div>
    <dl class="bcl"><div><dt>판매 금액</dt><dd class="num">${P(v)}</dd></div><div><dt>산 가격</dt><dd class="num">${P(o.paid)}</dd></div>
    <div><dt>손익</dt><dd class="num ${pl>=0?'up':'dn'}">${pl>=0?'+':''}${won(pl)}P${o.paid?` (${pct(pl/o.paid)})`:''}</dd></div><div><dt>판매 후 포인트</dt><dd class="num">${P(S().coins+v)}</dd></div></dl>
    <div class="acts"><button class="btn ghost" data-close>취소</button><button class="btn hot" id="slOk">${ex?'버리기':'판매하기'}</button></div>`,
    m=>{m.querySelector('#slOk').onclick=async()=>{const b=m.querySelector('#slOk');b.disabled=true;const r=await act('sell',{u});
      if(r){closeModal();toast(r.price?`${BY[r.item.id].n} ${P(r.price)}에 판매했어요`:'버렸어요');renderView(true);if(D){D.h={};drawDetail(true)}}else b.disabled=false}});
}

// ---------- 컬렉션 ----------
const famName=fid=>{const it=BY[FAM[fid][0]];return `${it.br} ${it.line}`};
function famHave(fid){const set=new Set();for(const o of S().inv)if(BY[o.id]?.fid===fid)set.add(o.id);return set}
function colHTML(fid,cur){const L=FAM[fid],h=famHave(fid),lv=S().col?.[fid]||0,full=L.length>=4;
  const goal=lv<1?3:full&&lv<2?L.length:0,b=goal?colBonus(fid,lv<1?1:2):0;
  return `<h3>컬렉션 <small>${esc(famName(fid))}</small></h3>
    <div class="colrow">${L.map(id=>{const it=BY[id];return `<span class="cth${h.has(id)?' on':''}${id===cur?' cur':''}" data-d="${id}" title="${esc(it.n)}">${art(it)}</span>`}).join('')}</div>
    <p class="note" style="margin-top:10px">${goal?`서로 다른 배색 <b>${Math.min(h.size,goal)}/${goal}</b>개 보유 · ${goal===3?'3종':'올 컬러'}을 한꺼번에 가지면 <b class="up">+${won(b)}P</b>`:'이 라인 컬렉션을 모두 완성했어요'}${lv===1&&full?' · 3종 완성':''}</p>`}
function colListHTML(){
  const rows=Object.keys(FAM).map(fid=>({fid,h:famHave(fid).size,lv:S().col?.[fid]||0,n:FAM[fid].length})).sort((a,b)=>(b.h>0)-(a.h>0)||(a.lv-b.lv)||b.h-a.h||b.n-a.n);
  const done=rows.filter(r=>r.lv>=(r.n>=4?2:1)).length;
  return `<h2 class="sec" style="margin-top:4px">라인 컬렉션 <small>${done}/${rows.length}</small></h2>
    <div class="cols">${rows.slice(0,lim/2).map(r=>{const L=FAM[r.fid],goal=r.lv<1?3:r.n>=4&&r.lv<2?r.n:0;
      return `<div class="col" data-id="${L[0]}"><div class="cth3">${L.slice(0,3).map(id=>art(BY[id])).join('')}</div><div><b>${esc(famName(r.fid))}</b><small>${goal?`${Math.min(r.h,goal)}/${goal} · +${won(colBonus(r.fid,r.lv<1?1:2))}P`:'완성'}</small><div class="mb"><i style="width:${goal?Math.min(1,r.h/goal)*100:100}%"></i></div></div></div>`}).join('')}</div>`}

// ---------- 물물교환 ----------
// 물건 ↔ 물건만. 상대 진열장에서 받을 물건, 내 보관함에서 줄 물건을 골라 제안 → 상대가 수락하면 맞바꿈
const vOf=o=>valOf(o,now());
const sumV=L=>L.reduce((a,o)=>a+vOf(o),0);
let TX=null;
async function openTrade(nick,pre=[]){
  if(nick===S().nick)return;
  let p;try{p=await E.player(nick)}catch(e){toast(e.message);return}
  TX={to:nick,their:p.inv.slice(),get:new Set(),give:new Set()};
  for(const id of pre){const o=TX.their.find(x=>x.id===id&&!TX.get.has(x.u));if(o)TX.get.add(o.u)}
  const t=tierOf(p.worth);
  const card=(o,side)=>{const it=BY[o.id];if(!it)return '';return `<button class="txi${o.x?' spx':''}" data-side="${side}" data-tu="${o.u}" aria-pressed="${(side==='get'?TX.get:TX.give).has(o.u)}">${art(it)}<span class="nm">${esc(it.n)}</span><span class="sz">${o.sz!=='ONE'?o.sz+' · ':''}#${won(o.s)}</span><b class="num">${P(vOf(o))}</b></button>`};
  const mine=S().inv.slice().sort((a,b)=>vOf(b)-vOf(a)),their=TX.their.slice().sort((a,b)=>vOf(b)-vOf(a));
  modal(`<h3>${esc(nick)}님과 물물교환</h3><p class="muted" style="margin:0 0 10px"><span style="color:${t[2]};font-weight:800">${t[1]}</span> · 총자산 ${P(p.worth)} · 보관함 ${their.length}개</p>${chatOn()?`<button class="btn sm ghost dmto" data-dmto="${esc(nick)}">💬 1:1 채팅</button>`:''}
    <div class="txsec"><h4>받을 물건 <small id="txGetN"></small></h4>${their.length?`<div class="txg">${their.map(o=>card(o,'get')).join('')}</div>`:'<p class="muted">보관함이 비어 있어요.</p>'}</div>
    <div class="txsec"><h4>줄 물건 <small id="txGiveN"></small></h4>${mine.length?`<div class="txg">${mine.map(o=>card(o,'give')).join('')}</div>`:'<p class="muted">보관함이 비어 있어요.</p>'}</div>
    <div class="txsum" id="txSum"></div>
    <input class="fld" id="txMsg" maxlength="80" placeholder="한마디 남기기 (선택)">
    <div class="acts"><button class="btn ghost" data-close>취소</button><button class="btn hot" id="txGo">제안 보내기</button></div>`,
  m=>{
    m.onclick=e=>{const dm=e.target.closest('[data-dmto]');if(dm){closeModal();openChat('dm',dm.dataset.dmto);return}const b=e.target.closest('.txi');if(!b)return;const set=b.dataset.side==='get'?TX.get:TX.give,u=+b.dataset.tu;
      if(set.has(u))set.delete(u);else{if(set.size>=6){toast('한쪽에 6개까지 올릴 수 있어요');return}set.add(u)}b.setAttribute('aria-pressed',set.has(u));txSum()};
    m.querySelector('#txGo').onclick=async()=>{if(!TX.get.size||!TX.give.size){toast('받을 물건과 줄 물건을 하나 이상 골라주세요');return}
      const btn=m.querySelector('#txGo');btn.disabled=true;
      const r=await act('tradePropose',{to:TX.to,give:[...TX.give],get:[...TX.get],msg:m.querySelector('#txMsg').value});
      btn.disabled=false;if(r){closeModal();toast(`${TX.to}님에게 교환을 제안했어요`);myTab='trade';if(cur==='my')renderMy()}};
    txSum();
  },()=>{TX=null;$('modalBody').onclick=null});
}
function txSum(){if(!TX)return;
  const g=TX.their.filter(o=>TX.get.has(o.u)),m=S().inv.filter(o=>TX.give.has(o.u)),vg=sumV(g),vm=sumV(m);
  $('txGetN').textContent=TX.get.size?`${TX.get.size}개 · ${P(vg)}`:'상대 진열장에서 고르세요';
  $('txGiveN').textContent=TX.give.size?`${TX.give.size}개 · ${P(vm)}`:'내 보관함에서 고르세요';
  const tot=vg+vm||1,r=vm/tot,diff=vm-vg;
  const hint=!g.length||!m.length?'양쪽에서 하나 이상 골라주세요':Math.abs(diff)<tot*0.06?'거의 비슷한 가치예요. 받아줄 가능성이 높아요'
    :diff<0?`내가 ${P(-diff)} 이득 · 상대가 거절할 수도 있어요`:`상대가 ${P(diff)} 이득 · 수락할 가능성이 높아요`;
  $('txSum').innerHTML=`<div class="txbar"><span>받음 <b class="num">${P(vg)}</b></span><span>⇄</span><span>줌 <b class="num">${P(vm)}</b></span></div><div class="txmeter"><i style="width:${(1-r)*100}%"></i></div><small>${hint}</small>`;
}
const TXST={open:['대기 중','soft'],done:['성사','ok'],declined:['거절됨','soft'],canceled:['취소됨','soft'],failed:['무산','soft'],expired:['기한 만료','soft']};
function tradesHTML(){
  const me=S().nick,L=(E.tradeList||[]).slice().sort((a,b)=>(b.st==='open')-(a.st==='open')||b.t-a.t),n=now();
  if(!L.length)return `<div class="empty">아직 교환 기록이 없어요.</div>`;
  const thumbs=list=>`<div class="trt">${list.map(o=>{const it=BY[o.id];return it?`<span class="th" data-id="${o.id}" title="${esc(it.n)}">${art(it)}<small>${o.sz!=='ONE'?o.sz:''}</small></span>`:''}).join('')}</div>`;
  const names=list=>list.map(o=>BY[o.id]?.n).filter(Boolean).join(', ');
  return `<div class="trades">${L.map(t=>{const inc=t.to===me,[st,cls]=TXST[t.st]||[t.st,'soft'],recv=inc?t.give:t.get,send=inc?t.get:t.give,vr=sumV(recv),vs=sumV(send),bad=t.live===false;
    return `<div class="trd ${t.st==='open'&&inc?'hl':''}"><div class="trh"><b>${inc?`${esc(t.from)}님의 제안`:`${esc(t.to)}님에게 보낸 제안`}</b><span class="tag ${cls}">${bad&&t.st==='open'?'물건 바뀜':st}</span></div>
      <div class="trx"><div><small>받을 것 · ${P(vr)}</small>${thumbs(recv)}<p>${esc(names(recv))}</p></div><span class="arr">⇄</span><div><small>줄 것 · ${P(vs)}</small>${thumbs(send)}<p>${esc(names(send))}</p></div></div>
      ${t.msg?`<p class="trm">“${esc(t.msg)}”</p>`:''}
      <div class="trf"><small class="muted">${ago(t.t)}${t.st==='open'?` · 남은 시간 ${mmss(t.t+864e5-n)}`:''} · <span class="${vr>=vs?'up':'dn'}">${vr>=vs?'내가 ':'상대가 '}${P(Math.abs(vr-vs))} 이득</span></small>
      ${t.st==='open'?(inc?`<span><button class="btn sm ghost" data-trn="${t.id}">거절</button> <button class="btn sm hot" data-try="${t.id}">수락</button></span>`:`<button class="btn sm ghost" data-trc="${t.id}">취소</button>`)
        :t.st==='done'?`<button class="btn sm ghost" data-trp="${esc(inc?t.from:t.to)}">또 제안</button>`:''}</div></div>`}).join('')}</div>`;
}
async function tradeAct(e){
  const y=e.target.closest('[data-try]'),nb=e.target.closest('[data-trn]'),c=e.target.closest('[data-trc]'),p=e.target.closest('[data-trp]'),th=e.target.closest('.trd [data-id]');
  if(th){e.stopPropagation();openDetail(th.dataset.id);return true}
  if(y){e.stopPropagation();const t=E.tradeList.find(x=>x.id===y.dataset.try);
    confirmBox('교환을 수락할까요?',`${t.give.map(o=>BY[o.id].n).join(', ')}을(를) 받고, 내 ${t.get.map(o=>BY[o.id].n).join(', ')}을(를) 줘요. 되돌릴 수 없어요.`,'수락',async()=>{
      const r=await act('tradeRespond',{id:t.id,ok:true});if(r){burst();toast('교환 성사! 보관함을 확인해 보세요')}renderMy()});return true}
  if(nb){e.stopPropagation();if(await act('tradeRespond',{id:nb.dataset.trn,ok:false}))toast('제안을 거절했어요');renderMy();return true}
  if(c){e.stopPropagation();if(await act('tradeCancel',{id:c.dataset.trc}))toast('제안을 취소했어요');renderMy();return true}
  if(p){e.stopPropagation();openTrade(p.dataset.trp);return true}
  return false;
}

// ---------- 상세 시트 ----------
const RANGES=[['6시간',6*36e5],['1일',864e5],['1주',7*864e5],['1개월',30*864e5],['3개월',90*864e5]];
let D=null;
function openDetail(id){
  const it=BY[id];if(!it)return;const L=sizes(it);
  D={id,sz:L.length===1?L[0]:(D&&D.id===id?D.sz:null),rng:D?.rng||864e5,h:{}};
  $('sheet').hidden=false;document.body.style.overflow='hidden';
  $('sheetBody').innerHTML=`<div class="stop"><span class="grab"></span><span class="crumb">${CATS[it.cat].n} › ${CATS[it.cat].s[it.sub]}</span><button class="btn sm ghost" id="shX">닫기</button></div>
    ${art(it,'dart')}<div class="dbrand">${esc(it.br)}</div><div class="dname">${esc(it.n)}</div>
    <div class="dmeta">${it.mode==='raffle'?'<span class="tag raf">추첨</span>':'<span class="tag">선착순</span>'}${it.model?`<span class="tag soft">${esc(it.model)}</span>`:''}<span class="tag soft">인기도 ${it.pop}</span><span class="tag ok" id="dGot" hidden>도감 등록</span><span id="dHeart"></span></div>
    <div class="hype"><i style="width:${it.pop}%"></i></div>
    <div id="dPrice"></div><div class="dbox" id="dDrop"></div><div class="dbox" id="dChart"></div><div class="dbox" id="dTrade"></div><div class="dbox" id="dMine"></div><div class="dbox" id="dCol" ${FAM[it.fid]?'':'hidden'}></div><div class="dbox" id="dOwn"></div><div class="dbox" id="dRel"></div>
    <p class="note" style="text-align:center"><button class="btn sm ghost" data-img="${it.id}">내 사진으로 바꾸기</button></p>`;
  $('sheetBody').scrollTop=0;drawDetail(true);$('shX').focus({preventScroll:true});arm();
  $('dOwn').innerHTML='<h3>가진 사람</h3><p class="note" style="margin:0">불러오는 중…</p>';
  E.owners(id).then(L=>{if(!D||D.id!==id)return;$('dOwn').innerHTML=`<h3>가진 사람 <small>${L.length?L.length+'명':''}</small></h3>`+(L.length?`<div class="owners">${L.slice(0,12).map(o=>`<div class="mrow"><span><b>${esc(o.nick)}</b>${[o.sz.filter(z=>z!=='ONE').join(', '),o.n>1?o.n+'개':''].filter(Boolean).map(x=>' · '+x).join('')}</span><button class="btn sm ghost" data-own="${esc(o.nick)}">교환 제안</button></div>`).join('')}</div>`:'<p class="note" style="margin:0">없음</p>')}).catch(()=>{if(D&&D.id===id)$('dOwn').hidden=true});
}
function closeDetail(){D=null;$('sheet').hidden=true;document.body.style.overflow='';renderView(true);disarm()}
function drawDetail(all){
  if(!D)return;const it=BY[D.id],n=now(),s=S(),b=Math.floor(n/BK);
  const put=(k,h)=>{if(D.h[k]!==h){D.h[k]=h;$(k).innerHTML=h}};
  $('dGot').hidden=!s.dex[it.id];put('dHeart',heart(it.id).replace('class="heart"','class="heart inl"'));
  const t=openAt(it,n,s.prac[it.id]),live=isLive(it,t,n),raf=it.mode==='raffle',L=sizes(it);
  if(all||D.b!==b){D.b=b;
    const sz=D.sz,a=ask(it,n,sz||undefined),bd=bid(it,n,sz||undefined);
    // 가진 게 있으면 바로 판매: 고른 사이즈 우선, 그다음 가장 비싼 것
    const M=s.inv.filter(o=>o.id===it.id),mine=M.length,own=M.sort((x,y)=>((y.sz===sz)-(x.sz===sz))||valOf(y,n)-valOf(x,n))[0];
    put('dPrice',`<div class="price2"><div>즉시 구매가${sz&&sz!=='ONE'?` · ${sz}`:''}<b class="num">${P(a)}</b></div><div>즉시 판매가${sz&&sz!=='ONE'?` · ${sz}`:''}<b class="num">${P(bd)}</b></div></div>
      ${L.length>1?`<div class="sizes" role="group" aria-label="사이즈">${L.map(z=>{const [d,st]=sizeShare(it,z);return `<button data-sz="${z}" aria-pressed="${sz===z}" class="${d/st>1.12?'hot':''}">${z}<small>${won(ask(it,n,z)/1000)}천</small></button>`}).join('')}</div>`:''}
      <div class="acts">${kindOf(it)==='low'?`<button class="btn ghost" data-retail="${it.id}">정가 ${P(it.price)}</button>`:''}<button class="btn" data-buy="${it.id}">${sz?`리셀 구매 ${P(a)}`:'사이즈 고르고 구매'}</button></div>
      ${own?`<div class="acts"><button class="btn hot" data-sell="${own.u}">내 ${own.sz!=='ONE'?own.sz+' ':''}판매 ${P(valOf(own,n))}${mine>1?` · 보유 ${mine}개`:''}</button></div>`:''}
      <p class="note">발매가 ${P(it.price)} · 프리미엄 <b class="pl ${a>=it.price?'up':'dn'}">${pct(a/it.price-1)}</b>${it.cat==='food'?' · 3시간 뒤 가치 0':''}</p>`);
    const H=history(it,D.rng,60,n);put('dChart',chartHTML(it,H,D.rng,n));
    const tr=trades(it,n,8);put('dTrade',`<h3>최근 거래</h3><table class="tr"><tr><th>사이즈</th><th>시간</th><th>거래가</th></tr>${tr.map(x=>`<tr><td>${x.sz}</td><td>${ago(x.t)}</td><td class="num">${P(x.p)}</td></tr>`).join('')}</table>`);
    let rel=IT.filter(x=>x.fid===it.fid&&x!==it);if(rel.length<6)rel=rel.concat(IT.filter(x=>x.br===it.br&&x.fid!==it.fid));if(rel.length<6)rel=rel.concat(IT.filter(x=>x.cat===it.cat&&x.sub===it.sub&&x.br!==it.br).sort((a,b)=>b.pop-a.pop));
    put('dRel',`<h3>함께 보면 좋은 제품</h3><div class="rel">${rel.slice(0,12).map(x=>`<div class="card" data-d="${x.id}">${art(x)}<div class="nm">${esc(x.n)}</div><div class="num" style="font-size:13px">${P(mkt(x,n))}</div></div>`).join('')}</div>`);
  }
  const entry=raf&&s.raf.find(r=>r.key===dropKey(it,t)),odds=raf?raffleChance(it,t,D.sz||sizes(it)[0]):0,k=kindOf(it),ph=PH(it,n);
  const how=raf?`추첨 · ${RWIN/6e4}분 접수 → ${ANN/6e4}분 뒤 발표`:k==='hot'?'인기 선착순 · 오픈 1분':k==='mid'?'선착순 · 20분':'상시 판매';
  const status=ph.ph==='always'?'구매 가능':ph.ph==='live'?`● 지금 ${raf?'응모 접수':'판매'} 중 · <span data-cd="${t+winLen(it)}">${mmss(t+winLen(it)-n)}</span> 남음`
    :ph.ph==='restock'?`● 취소분 풀림 · <span data-cd="${ph.w.end}">${mmss(ph.w.end-n)}</span> 남음`:ph.ph==='pre'?`● 취소분 곧 풀림 · <span data-cd="${ph.w.at}">${mmss(ph.w.at-n)}</span>`
    :ph.ph==='rwait'?`품절 · 취소분 대기 (<span data-cd="${ph.end}">${mmss(ph.end-n)}</span>)`:`다음 ${raf?'응모':'오픈'} ${hm(t)} · <span data-cd="${t}">${mmss(t-n)}</span> 남음`;
  const midNow=k==='mid'&&ph.ph==='live'?Math.floor(sizes(it).reduce((a,z)=>a+midLeft(it,t,z,n-t),0)):null;
  const spd=irT(it,n);
  put('dDrop',`<h3>드롭 정보 <small>${how}</small></h3>${spd!=null?`<p class="dsp">${SPTAG} ${n>=spd?'지금':hm(spd)} · 한정 ${sizes(it).reduce((a,z)=>a+irStock(it,z),0)}개 · 시세 ${SPX}배</p><div class="acts" style="margin-bottom:10px"><button class="btn hot" data-room="${it.id}" data-ir="1" ${n<spd-180000?'disabled':''}>✦ 이로치 ${n>=spd?'입장하기':'대기실'}</button></div>`:''}
    <p class="dlive${['live','restock','pre'].includes(ph.ph)?' on':''}">${status}</p>
    <div class="stats"><div>한정 수량<b>${won(it.stock)}개</b></div>${raf?`<div>예상 응모<b>${won(applicants(it,t))}명</b></div><div>당첨 확률${D.sz?'':'(대략)'}<b>${(odds*100).toFixed(1)}%</b></div>`:k==='low'?`<div>리셀 시세<b>${won(mkt(it,n))}</b></div>`:midNow!=null?`<div>남은 재고<b>${won(midNow)}개</b></div><div>예상 대기<b>${won(Math.round(crowd(it,t)/2))}명</b></div>`:`<div>예상 대기<b>${won(crowd(it,t))}명</b></div><div>경쟁률<b>${won(Math.max(1,Math.round(crowd(it,t)/it.stock)))}:1</b></div>`}<div>발매가<b>${won(it.price)}</b></div></div>
    <div class="acts">${entry?`<button class="btn" disabled>응모 완료 · 발표 ${hm(entry.ann)}</button>`:ctaHTML(it,n).replace(/btn sm/g,'btn')}</div>`);
  const mine=s.inv.filter(o=>o.id===it.id);
  put('dMine',mine.length?`<h3>내 보관함 <small>${mine.length}개</small></h3><div class="minel">${mine.map(o=>{const ex=expired(o,it,n),v=valOf(o,n),pl=v-o.paid;return `<div class="mrow"><span>${o.x?'<span class="tag sp">✦ 이로치</span> ':''}${o.sz!=='ONE'?`<b>${o.sz}</b> `:''}<span class="pl ${pl>=0?'up':'dn'}">${pl>=0?'+':''}${won(pl)}</span></span>${sellBtn(o,ex,v,'ghost')}</div>`}).join('')}</div>`
    :'');
  if(FAM[it.fid])put('dCol',colHTML(it.fid,it.id));
}
function chartHTML(it,v,span,n){
  // 막대는 기간 안 최저~최고 폭에 맞춘다. 발매가 점선은 그 범위 안일 때만
  const N=v.length,mn=Math.min(...v),mx=Math.max(...v),sp=Math.max(mx-mn,mx*0.01),lo=mn-sp*0.5,hi=mx+sp*0.08,r=hi-lo||1,pin=it.price>lo&&it.price<hi;
  const X=i=>(i/(N-1)*300).toFixed(1),Y=y=>(8+(1-(y-lo)/r)*104).toFixed(1);
  const pts=v.map((y,i)=>`${X(i)},${Y(y)}`).join(' '),chg=v[N-1]-v[0],col=chg>=0?'var(--up)':'var(--down)';
  const lab=t=>span>=864e5*2?new Date(t).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'}):hm(t);
  return `<h3>시세 <span class="rng">${RANGES.map(([l,m])=>`<button data-r="${m}" aria-pressed="${m===D.rng}">${l}</button>`).join('')}</span></h3>
    <div class="cax" style="margin:0 0 4px"><span id="cv" class="num" style="font-size:20px;color:var(--ink)">${P(v[N-1])}</span><span class="pl ${chg>=0?'up':'dn'}">${chg>=0?'+':''}${won(chg)}P (${pct(chg/v[0])})</span></div>
    <svg class="chart" id="chart" viewBox="0 0 300 120" preserveAspectRatio="none" role="img" aria-label="시세 그래프" data-n="${N}" data-span="${span}">
    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity=".05"/></linearGradient></defs>
    ${v.map((y,i)=>{const w=300/N;return `<rect x="${(i*w+w*.18).toFixed(2)}" width="${(w*.64).toFixed(2)}" y="${Y(y)}" height="${(120-Y(y)).toFixed(1)}" fill="url(#cg)"/>`}).join('')}
    ${pin?`<line x1="0" x2="300" y1="${Y(it.price)}" y2="${Y(it.price)}" stroke="var(--mute)" stroke-width="1" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>`:''}

    <line id="cx" x1="0" x2="0" y1="0" y2="120" stroke="var(--ink)" stroke-width="1" vector-effect="non-scaling-stroke" opacity="0"/></svg>
    <div class="cax"><span>${lab(n-span)}</span><span>최고 ${won(mx)} · 최저 ${won(mn)}${pin?' · 점선 발매가':''}</span><span>지금</span></div>`;
}
$('sheet').addEventListener('pointermove',e=>{const c=e.target.closest('#chart');if(!c||!D)return;const rc=c.getBoundingClientRect(),f=Math.max(0,Math.min(1,(e.clientX-rc.left)/rc.width));
  const it=BY[D.id],span=D.rng,n=now(),t=n-span*(1-f),v=mkt(it,t);$('cx').setAttribute('x1',f*300);$('cx').setAttribute('x2',f*300);$('cx').setAttribute('opacity','.4');
  $('cv').textContent=`${P(v)} · ${span>=864e5*2?new Date(t).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'})+' ':''}${hm(t)}`});
$('sheet').addEventListener('pointerleave',()=>{if(D){D.h.dChart='';drawDetail(true)}},true);
$('sheet').onclick=async e=>{
  if(e.target===$('sheet')||e.target.id==='shX'){closeDetail();return}
  const it=D&&BY[D.id];if(!it)return;
  const r=e.target.closest('[data-r]');if(r){D.rng=+r.dataset.r;D.h.dChart='';drawDetail(true);return}
  const z=e.target.closest('[data-sz]');if(z){D.sz=z.dataset.sz;drawDetail(true);return}
  const bu=e.target.closest('[data-buy]');if(bu){if(!D.sz){toast('사이즈를 먼저 골라주세요');return}const sz=D.sz;
    buyConfirm({it,sz,price:ask(it,now(),sz),via:'리셀 즉시 구매',ok:async()=>{const x=await act('buy',{id:it.id,sz});if(x){toast(`${it.n} ${P(x.price)}에 구매했어요`);if(D){D.h={};drawDetail(true)}}return x}});return}
  const rt=e.target.closest('[data-retail]');if(rt){retailFlow(it,D.sz||(sizes(it).length===1?sizes(it)[0]:null));return}
  const fl=e.target.closest('[data-flash]');if(fl){flashFlow(fl.dataset.flash);return}
  const se=e.target.closest('[data-sell]');if(se){await sellFlow(+se.dataset.sell,se);return}
  const hw=e.target.closest('[data-watch]');if(hw){toggleWatch(hw.dataset.watch);return}
  const ow=e.target.closest('[data-own]');if(ow){const id=it.id;closeDetail();openTrade(ow.dataset.own,[id]);return}
  const im=e.target.closest('[data-img]');if(im){pickImg(it.id);return}
  const pr=e.target.closest('[data-prac]');if(pr){startPractice(pr.dataset.prac);return}
  const rm=e.target.closest('[data-room]');if(rm){openRoom(it,!!rm.dataset.ir);return}
  const d=e.target.closest('[data-d]');if(d){openDetail(d.dataset.d);$('sheetBody').scrollTop=0}
};
addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('modal').hidden)closeModal();else if(!$('q').hidden)closeRoom();else if(D)closeDetail()}});
// 내 사진 (이 기기에만)
const fi=Object.assign(document.createElement('input'),{type:'file',accept:'image/*',hidden:true});document.body.appendChild(fi);let imgFor=null;
function pickImg(id){imgFor=id;fi.value='';fi.click()}
fi.onchange=()=>{const f=fi.files[0];if(!f||!imgFor)return;const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),k=Math.min(1,480/Math.max(im.width,im.height));c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  IMG[imgFor]=c.toDataURL('image/jpeg',0.82);try{localStorage.setItem('openrun-img',JSON.stringify(IMG));toast('사진을 넣었어요 (이 기기에만 보여요)')}catch(e){toast('저장 공간이 부족해요')}if(D){const id=D.id;openDetail(id)}};im.src=rd.result};rd.readAsDataURL(f)};

// ---------- 드롭 대기실 ----------
let Q=null;
const ease=x=>1-Math.pow(1-x,2.4);
function openRoom(it,ir){
  const n=now(),p=PH(it,n),L=sizes(it);
  if(ir){const t=irT(it,n);if(t==null){toast('이로치 판매가 끝났어요');return}
    $('qBody').dataset.st='';Q={it,t,ir:1,key:irKey(it,t),phase:'lobby',sz:L.length===1?L[0]:(D&&D.id===it.id?D.sz:null),early:0,block:0};
    $('q').hidden=false;document.body.style.overflow='hidden';if(E.watch)E.watch(Q.key);drawQ();arm();return}
  if(p.ph==='always'){retailFlow(it,D&&D.id===it.id?D.sz:null);return}
  const rs=['rwait','pre','restock'].includes(p.ph),t=p.t;
  if(it.mode==='raffle'&&S().raf.some(r=>r.key===dropKey(it,t))){toast('이미 응모했어요. 발표를 기다려 주세요');return}
  $('qBody').dataset.st='';Q={it,t,key:dropKey(it,t),phase:rs?'rs':'lobby',sz:L.length===1?L[0]:(D&&D.id===it.id?D.sz:null),early:0,block:0};
  $('q').hidden=false;document.body.style.overflow='hidden';if(E.watch)E.watch(Q.key);drawQ();arm();
}
async function closeRoom(){
  if(Q&&(Q.phase==='queue'||Q.phase==='verify')){await act('fcfsLeave');toast('대기열을 나와서 번호표가 취소됐어요')}
  Q=null;$('q').hidden=true;if(E.watch)E.watch('');document.body.style.overflow=D?'hidden':'';renderView(true);if(D)drawDetail(true);disarm();
}
$('qx').onclick=closeRoom;
const qhead=it=>`${art(it,'qart'+(Q&&Q.ir?' spx':''))}<div class="qname">${Q&&Q.ir?SPTAG+' ':''}${esc(it.n)}</div><div class="qsub">${it.mode==='raffle'?'추첨':Q&&Q.ir?'이로치 · 1분':kindOf(it)==='mid'?'선착순 · 20분 판매':'선착순'} · 한정 ${won(Q&&Q.ir?sizes(it).reduce((a,z)=>a+irStock(it,z),0):it.stock)}개 · 발매가 ${P(it.price)}</div>`;
function drawQ(){
  if(!Q)return;const {it}=Q,n=now(),B=$('qBody'),raf=it.mode==='raffle',L=sizes(it);
  const set=(id,v)=>{const el=document.getElementById(id);if(el&&el.textContent!==String(v))el.textContent=v};
  const build=(st,html)=>{if(B.dataset.st!==st){B.dataset.st=st;B.innerHTML=html;return true}return false};
  if(Q.phase==='lobby'){
    const left=Q.t-n,end=Q.t+(Q.ir?IR_WIN:winLen(it)),closed=n>=end,live=!closed&&left<=0,blocked=Q.block>n;
    const total=crowd(it,Q.t),inRoom=Math.round(total*Math.min(1,Math.max(.06,1-left/180000)));
    const sizeHTML=L.length>1?`<div class="qsub">사이즈</div><div class="qsz">${L.map(z=>`<button data-qs="${z}" aria-pressed="${Q.sz===z}">${z}<small>${raf?(raffleChance(it,Q.t,z)*100).toFixed(1)+'%':Q.ir?won(irStock(it,z))+'개':kindOf(it)==='mid'&&live?'남음 '+won(Math.floor(midLeft(it,Q.t,z,n-Q.t))):won(stockOf(it,z))+'개'}</small></button>`).join('')}</div>`:'';
    build(['lobby',closed,live,Q.sz,blocked,Q.warn||'',live?Math.floor((n-Q.t)/5000):0].join('|'),qhead(it)+(closed?`<div class="big num">마감</div><p class="qsub">이번 회차는 끝났어요. 다음 ${raf?'응모':'오픈'}은 ${hm(openAt(it,n))}</p><button class="qbtn" id="qok">닫기</button>`
      :`<div class="big num" id="qBig" aria-live="polite"></div><p class="qsub" id="qMsg"></p>
      <div class="qstats"><div><b id="qRoom"></b>대기실 인원</div>${E.mode==='remote'?`<div><b id="qReal"></b>실제 플레이어</div>`:''}<div><b>${raf?won(applicants(it,Q.t)):won(Q.ir?sizes(it).reduce((a,z)=>a+irStock(it,z),0):it.stock)}</b>${raf?'예상 응모자':'한정 수량'}</div></div>
      ${sizeHTML}<button class="qbtn ${raf?'raf':''}" id="enter" ${blocked?'disabled':''}>${blocked?'매크로 의심 · 잠시 대기':raf?'응모하기':'입장하기'}</button><p class="warn">${esc(Q.warn||'')}</p>`));
    if(closed)return;
    set('qBig',live?(raf?'응모 중':'OPEN'):mmss(left));
    set('qMsg',live?(raf?`응모 마감까지 ${mmss(end-n)}`:kindOf(it)==='mid'&&!Q.ir?`판매 마감까지 ${mmss(end-n)} · 늦게 와도 남은 재고가 있으면 살 수 있어요`:'지금 누르는 순서대로 번호표가 나와요'):'오픈 순간 바로 눌러야 앞 번호를 받아요. 미리 연타하면 매크로로 의심받아요');
    set('qRoom',won(inRoom));set('qReal',won(E.room(Q.key)));
    return;
  }
  if(Q.phase==='rs'||Q.phase==='rsv'){drawRestock(n,B,build,set);return}
  const tk=Q.tk;
  if(Q.phase==='queue'){
    const p=Math.min(1,(n-tk.at)/tk.dur),e=ease(p),ahead=Math.max(0,Math.round((tk.pos-1)*(1-e)));
    const left=Math.max(0,Math.round(tk.stock-(tk.stock-Math.max(0,tk.left))*e)),top=Math.max(0.1,(tk.pos/Math.max(1,tk.total))*100);
    // 줄 서는 중 한 번: 재고 경고와 선택지 (계속 기다리기 / 사이즈 바꾸기 / 패스트패스 / 응모로 가기)
    if(!Q.offered&&p>0.3&&p<0.8&&(tk.left<tk.full*0.25||hs(tk.key+tk.at+'ev')<0.45)){Q.offered=1;Q.offer=1}
    build('queue|'+(Q.offer?1:0)+'|'+tk.at,qhead(it)+`<p class="qsub">반응 속도 <b>${(tk.react/1000).toFixed(2)}초</b> · 상위 ${top<1?top.toFixed(1):Math.round(top)}%</p><p class="qsub">내 앞 대기</p><div class="big num" id="qAhead"></div>
      <div class="qbar"><i id="qBar"></i></div>
      <div class="qstats"><div><b id="qLeft"></b>남은 재고${tk.sz!=='ONE'?` (${tk.sz})`:''}</div><div><b>${won(tk.pos)}</b>내 번호표</div><div><b id="qTot"></b>전체 대기</div></div><p class="warn" id="qWarn"></p>${Q.offer?choiceHTML(it,tk,n):''}`);
    set('qAhead',won(ahead));$('qBar').style.width=(e*100).toFixed(1)+'%';set('qLeft',won(left));$('qLeft').style.color=left<tk.stock*0.15?'var(--q-hot)':'';
    set('qTot',won(Math.round(tk.total*(0.4+0.6*e))));set('qWarn',left<tk.stock*0.2&&left>0?'재고가 빠르게 줄고 있어요…':'창을 닫으면 번호표가 사라져요');
    if(p>=1){if(tk.left<=0){finishPay();return}Q.phase='verify';Q.code=String(1000+Math.floor(Math.random()*9000));Q.typed='';drawQ()}
    return;
  }
  if(Q.phase==='verify'||Q.phase==='pay'){
    const rem=tk.front+PAYWIN-n,left=tkLeft(tk,n);
    if(rem<=0||left<1){finishPay();return}
    const head=qhead(it)+`<p class="qsub">내 차례! <b id="qRem"></b> 안에 끝내세요</p><div class="qstats"><div><b id="qLeft2"></b>남은 재고</div><div><b>${won(tk.pos)}</b>내 번호표</div></div>`;
    if(Q.phase==='verify')build('verify',head+`<p class="qsub">보안문자</p><div class="code" id="qCode">${Q.code}</div><div class="typed" id="typed"></div><div class="pad">${[1,2,3,4,5,6,7,8,9,'←',0,'C'].map(k=>`<button data-k="${k}">${k}</button>`).join('')}</div>`);
    else build('pay',head+`<div class="ticket">${art(it)}<b>${esc(it.n)}</b><div class="muted" style="font-size:13px">${tk.sz!=='ONE'?'사이즈 '+tk.sz+' · ':''}${P(it.price)}</div></div><button class="qbtn" id="pay">${P(it.price)} 결제하기</button><p class="warn">${S().coins<it.price?'포인트가 부족해요!':''}</p>`);
    set('qRem',mmss(rem));set('qLeft2',won(Math.floor(left)));$('qLeft2').style.color=left<5?'var(--q-hot)':'';
    if(Q.phase==='verify')set('typed',Q.typed.padEnd(4,'·'));
  }
}
$('qBody').addEventListener('click',async e=>{
  if(!Q)return;const {it}=Q;
  const qs=e.target.closest('[data-qs]');if(qs){Q.sz=qs.dataset.qs;Q.warn='';drawQ();return}
  if(e.target.closest('#enter')){
    const n=now();
    if(n<Q.t){Q.early++;if(Q.early>=3){Q.block=n+2500;Q.early=0;Q.warn='오픈 전 연타는 매크로로 의심받아요 (2.5초 입장 불가)'}else Q.warn='아직 오픈 전이에요';drawQ();return}
    if(Q.block>n)return;
    if(!Q.sz){Q.warn='사이즈를 먼저 골라주세요';drawQ();return}
    if(it.mode==='raffle'){const r=await act('raffleEnter',{id:it.id,sz:Q.sz});if(r)showRaffleDone(r);return}
    const tk=await act('fcfsEnter',{id:it.id,sz:Q.sz,...(Q.ir?{ir:1}:{})});if(tk){Q.tk=tk;Q.phase='queue';drawQ()}return;
  }
  const sw=e.target.closest('[data-sw]');if(sw){const r=await act('fcfsSwitch',{sz:sw.dataset.sw});if(r){Q.tk=r;Q.sz=r.sz;Q.offer=0;toast(`${r.sz} 줄로 옮겼어요`);drawQ()}return}
  if(e.target.closest('[data-fp]')){const r=await act('fcfsBoost');if(r){Q.tk=r;Q.offer=0;toast('패스트패스! 앞 대기가 절반으로 줄었어요');drawQ()}return}
  if(e.target.closest('[data-stay]')){Q.offer=0;drawQ();return}
  if(e.target.closest('[data-toraf]')){await act('fcfsLeave');Q=null;$('q').hidden=true;if(E.watch)E.watch('');document.body.style.overflow='';F.mode='raffle';go('drops');toast('진행 중인 응모를 모아 봤어요');return}
  const rz=e.target.closest('[data-rz]');if(rz&&Q.phase==='rs'){Q.rsz=rz.dataset.rz;Q.phase='rsv';Q.code=String(1000+Math.floor(Math.random()*9000));Q.typed='';drawQ();return}
  const k=e.target.closest('[data-k]');if(k&&Q.phase==='rsv'){const v=k.dataset.k;
    if(v==='C')Q.typed='';else if(v==='←')Q.typed=Q.typed.slice(0,-1);else if(Q.typed.length<4)Q.typed+=v;
    if(Q.typed.length===4){if(Q.typed===Q.code){restockPay();return}const c=$('qCode');c.classList.remove('shake');void c.offsetWidth;c.classList.add('shake');Q.typed=''}
    drawQ();return}
  if(k&&Q.phase==='verify'){const v=k.dataset.k;
    if(v==='C')Q.typed='';else if(v==='←')Q.typed=Q.typed.slice(0,-1);else if(Q.typed.length<4)Q.typed+=v;
    if(Q.typed.length===4){if(Q.typed===Q.code){Q.phase='pay';drawQ();return}const c=$('qCode');c.classList.remove('shake');void c.offsetWidth;c.classList.add('shake');Q.typed=''}
    drawQ();return}
  if(e.target.closest('#pay'))finishPay();
  if(e.target.closest('#qshare'))shareLast();
  if(e.target.closest('#qok'))closeRoom();
  if(e.target.closest('#qgo')){closeRoom();go('my');myTab=e.target.closest('#qgo').dataset.tab||'inv';renderMy()}
});
// 취소분: 대기(시각 비공개) → 30초 전 예고 → 30초 동안 사이즈별로 풀림. 보안문자만 풀면 바로 결제
function drawRestock(n,B,build,set){
  const {it}=Q,p=PH(it,n),L=sizes(it);
  if(!['rwait','pre','restock'].includes(p.ph)||p.t!==Q.t){build('rsend',qhead(it)+`<div class="big num" style="font-size:52px">종료</div><p class="qsub">이번 회차 취소분이 모두 끝났어요. 다음 ${it.mode==='raffle'?'응모':'오픈'}은 ${hm(openAt(it,n,S().prac[it.id]))}</p><button class="qbtn" id="qok">닫기</button>`);return}
  if(gotIt(it,Q.t)){build('rsgot',qhead(it)+`<div class="big num" style="font-size:44px">구매 완료</div><p class="qsub">이번 회차에서 이미 샀어요. 1인 1개예요.</p><button class="qbtn" id="qok">닫기</button>`);return}
  const w=p.w;
  if(Q.phase==='rsv'){const left=rsLeft(w,Q.rsz,n);
    if(p.ph!=='restock'||left<1){Q.phase='rs';Q.warn='한발 늦었어요. 그 사이즈가 다 나갔어요';drawQ();return}
    build('rsv'+Q.rsz,qhead(it)+`<p class="qsub">${Q.rsz!=='ONE'?Q.rsz+' · ':''}보안문자를 입력하면 바로 결제돼요 · <b id="rsT"></b></p><div class="code" id="qCode">${Q.code}</div><div class="typed" id="typed"></div><div class="pad">${[1,2,3,4,5,6,7,8,9,'←',0,'C'].map(k=>`<button data-k="${k}">${k}</button>`).join('')}</div><p class="qsub">남은 수량 <b id="rsL"></b></p>`);
    set('typed',Q.typed.padEnd(4,'·'));set('rsT',mmss(w.end-n));set('rsL',won(Math.floor(left)));return}
  if(p.ph==='rwait'){build('rsw',qhead(it)+`<div class="pulse-dot" aria-hidden="true"></div><div class="big num" style="font-size:40px">취소분 대기</div>
      <p class="qsub">결제를 못 한 사람들 물량이 언제 풀릴지는 아무도 몰라요. 풀리기 30초 전에 예고가 떠요.</p><p class="qsub">대기 종료까지 <b id="rsE"></b></p>
      <button class="qbtn ghost" id="qok">닫고 알림 기다리기</button>`);set('rsE',mmss(p.end-n));return}
  if(p.ph==='pre'){build('rsp',qhead(it)+`<p class="qsub">취소분이 곧 풀려요</p><div class="big num" id="rsC"></div>`);set('rsC',mmss(w.at-n));return}
  const sizesOn=L.filter(z=>w.q[z]);
  build('rso|'+(Q.warn||''),qhead(it)+`<p class="qsub" style="color:var(--q-hot)">● 취소분 풀림 · <b id="rsT"></b> 남음</p><p class="qsub">${L.length>1?'풀린 사이즈 중에서 고르세요':'지금 잡으세요'}</p>
    <div class="qsz">${(L.length>1?L:sizesOn).map(z=>`<button data-rz="${z}" ${w.q[z]?'':'disabled'} id="rz-${z}">${z==='ONE'?'구매':z}<small id="rl-${z}"></small></button>`).join('')}</div><p class="warn">${esc(Q.warn||'')}</p>`);
  set('rsT',mmss(w.end-n));for(const z of sizesOn){const l=Math.floor(rsLeft(w,z,n));set('rl-'+z,l>0?l+'개':'품절');const b=document.getElementById('rz-'+z);if(b)b.disabled=l<1}
}
async function restockPay(){
  if(!Q||paying)return;paying=true;const {it}=Q,sz=Q.rsz;Q.phase='done';
  const r=await act('restockBuy',{id:it.id,sz});paying=false;if(!Q)return;const B=$('qBody');B.dataset.st='done';
  if(r&&r.ok){burst();LAST={kind:'restock',it,serial:r.serial,sz,x:r.x};B.innerHTML=successHTML(it,r.serial,sz,'취소분으로 잡았어요',r.x)}
  else{B.innerHTML=qhead(it)+`<div class="big num" style="font-size:56px;color:var(--q-mute)">놓침</div><p class="qsub">다른 사람이 먼저 결제했어요.</p><button class="qbtn" id="qok">닫기</button>`}
}
function successHTML(it,serial,sz,line,x){return `<div class="big num" style="color:var(--q-ok);font-size:56px">${x?'✦ 이로치':'성공'}</div><div class="ticket${x?' spx':''}">${art(it)}<b>${esc(it.n)}</b><div class="cut"></div><div class="num" style="font-size:30px">#${won(serial)}</div><div class="muted" style="font-size:12px">${sz!=='ONE'?'사이즈 '+sz+' · ':''}${esc(line)}${x?' · 시세 4배':''}</div></div><div class="qrow"><button class="qbtn ghost" id="qshare">결과 공유</button><button class="qbtn" id="qgo">보관함 보기</button></div>`}
let paying=false;
async function finishPay(){
  if(!Q||paying)return;paying=true;const {it}=Q,tk=Q.tk;Q.phase='done';
  const r=await act('fcfsPay');paying=false;if(!Q)return;const B=$('qBody');
  B.dataset.st='done';if(r&&r.ok){burst();LAST={kind:'win',it,serial:r.serial,sz:tk.sz,x:r.x,react:tk.react};B.innerHTML=successHTML(it,r.serial,tk.sz,`반응 ${(tk.react/1000).toFixed(2)}초 · 지금 팔면 ${P(bid(it,now(),tk.sz)*(r.x?SPX:1))}`,r.x)}
  else B.innerHTML=qhead(it)+`<div class="big num" style="color:var(--q-mute);font-size:56px">품절</div><p class="qsub">${esc(r?r.why:'결제에 실패했어요')}</p>${r&&r.rw?'<p class="qsub"><b>취소분 알림</b> 켜짐</p>':''}<p class="qsub">리셀 ${P(mkt(it,now()))}</p><button class="qbtn" id="qok">다음 기회 노리기</button>`;
}
function showRaffleDone(r){const it=Q.it;Q.phase='done';$('qBody').dataset.st='done';
  $('qBody').innerHTML=qhead(it)+`<div class="big num" style="font-size:56px">응모 완료</div><p class="qsub">${r.sz!=='ONE'?'사이즈 '+r.sz+' · ':''}예상 응모자 ${won(r.app)}명 · 당첨 확률 약 ${(r.ch*100).toFixed(1)}%</p>
    <p class="qsub">발표 <b>${hm(r.ann)}</b> (<span data-cd="${r.ann}">${mmss(r.ann-now())}</span> 뒤)</p>
    <button class="qbtn raf" id="qok">다른 응모 보러 가기</button>`;
}
function choiceHTML(it,tk,n){
  const L=sizes(it),me=tkChance(tk);
  const alt=L.length>1&&!tk.sw?L.filter(z=>z!==tk.sz).map(z=>{const x=fcfsPreview(S(),z,n);return {z,c:x?tkChance(x,'p'):0}}).sort((a,b)=>b.c-a.c).slice(0,3):[];
  return `<div class="choice" role="group" aria-label="선택"><b>${tk.left<tk.full*0.25?`${tk.sz!=='ONE'?tk.sz+' ':''}재고가 빠르게 줄고 있어요`:'줄이 길어요. 어떻게 할까요?'}</b><small>지금 줄의 성공 가능성 약 ${me}%</small>
    <div class="chs">${alt.map(a=>`<button data-sw="${a.z}"><span>${a.z==="ONE"?"":a.z+" "}사이즈로 바꾸기</span><small>약 ${a.c}%</small></button>`).join('')}
    ${S().fp>0&&!tk.fp?`<button data-fp><span>패스트패스 쓰기</span><small>앞 대기 절반 · ${S().fp}장</small></button>`:''}
    <button data-toraf><span>응모로 가기</span><small>번호표 포기</small></button><button data-stay><span>계속 기다리기</span><small>그대로</small></button></div></div>`}
function burst(){const c=document.createElement('div');c.className='confetti';const cols=['#111111','#f4f4f4','#8a8a8a','#e5483a','#d9d9d9'];
  c.innerHTML=Array.from({length:48},(_,k)=>`<i style="left:${Math.random()*100}%;background:${cols[k%5]};animation-delay:${Math.random()*.4}s;animation-duration:${1.2+Math.random()}s"></i>`).join('');document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}

// ---------- 화면 테마 (자동 · 라이트 · 다크) ----------
const theme=()=>{const t=localStorage.getItem('openrun-theme');return t==='auto'||t==='dark'?t:'light'};
function setTheme(t){
  localStorage.setItem('openrun-theme',t);if(t==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=t;
  const ms=document.querySelectorAll('meta[name=theme-color]');
  ms.forEach((m,i)=>{if(t==='auto'){m.setAttribute('media',`(prefers-color-scheme: ${i?'dark':'light'})`);m.content=i?'#0b0b0b':'#eeeeee'}else{m.removeAttribute('media');m.content=t==='dark'?'#0b0b0b':'#eeeeee'}});
}

// ---------- 채팅: 확성기(전체) + 1:1 (서버 모드에서만) ----------
const CH={open:false,view:'all',with:'',all:[],dms:[],msgs:[],unread:0,len:120};
const chatOn=()=>!!E&&E.mode==='remote'&&!E.needJoin;
async function loadChat(){try{const j=await E.chat();CH.all=j.all||[];CH.dms=j.dms||[];CH.len=j.len||120;CH.unread=CH.dms.reduce((a,d)=>a+(d.unread||0),0);chatDot()}catch(e){}}
function chatDot(){$('chatDot').hidden=!CH.unread;const b=document.querySelector('#chatBody [data-cv="list"]');if(b)b.textContent='1:1'+(CH.unread?' '+CH.unread:'')}
async function openChat(view='all',nick=''){if(!chatOn())return;CH.open=true;$('chat').hidden=false;$('mega').hidden=true;arm();
  if(view==='dm'&&nick)return openDM(nick);CH.view=view;drawChat();await loadChat();if(CH.open&&CH.view===view)drawChat()}
async function openDM(nick){if(nick===S().nick)return;CH.view='dm';CH.with=nick;CH.msgs=[];drawChat();
  try{const j=await E.chatWith(nick);if(CH.view!=='dm'||CH.with!==nick)return;CH.with=j.nick;CH.msgs=j.msgs||[]}catch(e){toast(e.message);CH.view='list';drawChat();return}
  const d=CH.dms.find(x=>x.nick===CH.with);if(d&&d.unread){CH.unread=Math.max(0,CH.unread-d.unread);d.unread=0;chatDot()}drawChat()}
function closeChat(){if(!CH.open)return;CH.open=false;$('chat').hidden=true;disarm()}
function chatBack(){if(CH.view==='dm'){CH.view='list';drawChat();loadChat().then(()=>{if(CH.open&&CH.view==='list')drawChat()})}else closeChat()}
const msgHTML=m=>{const me=m.from===S().nick;return `<div class="cm${me?' me':''}">${me?'':`<b data-dm="${esc(m.from)}">${esc(m.from)}</b>`}<p>${esc(m.x)}</p><small>${hm(m.t)}</small></div>`};
function chatList(){const v=CH.view;
  if(v==='list')return CH.dms.length?`<div class="chd">${CH.dms.map(d=>`<button data-dm="${esc(d.nick)}"><span class="av">${esc(d.nick.slice(0,1))}</span><span class="tx"><b>${esc(d.nick)}</b><span>${d.mine?'나: ':''}${esc(d.last)}</span></span><span class="rt">${ago(d.t)}${d.unread?`<span class="n">${d.unread}</span>`:''}</span></button>`).join('')}</div>`:'<div class="empty">대화가 없어요.</div>';
  const L=v==='dm'?CH.msgs:CH.all;return L.length?L.map(msgHTML).join(''):`<div class="empty">${v==='dm'?'첫 메시지를 보내 보세요.':'아직 조용해요.'}</div>`}
function drawChat(){const v=CH.view;
  const tabs=`<div class="seg" role="tablist"><button data-cv="all" aria-selected="${v==='all'}">📢 확성기</button><button data-cv="list" aria-selected="${v!=='all'}">1:1${CH.unread?' '+CH.unread:''}</button></div>`;
  const head=v==='dm'?`<button class="chx" data-cb aria-label="뒤로">‹</button><h3>${esc(CH.with)}</h3><button class="chx" data-ctr="${esc(CH.with)}">교환</button>`:`<button class="chx" data-cx>닫기</button>${tabs}`;
  const form=v==='list'?'':`<form class="chf" id="chF"><input id="chIn" maxlength="${CH.len}" placeholder="${v==='dm'?'메시지':'모두에게 외치기'}" enterkeyhint="send" autocomplete="off"><button>보내기</button></form>`;
  $('chatBody').innerHTML=`<div class="chh">${head}</div><div class="chl${v==='list'?' flat':''}" id="chList">${chatList()}</div>${form}`;
  const l=$('chList');l.scrollTop=l.scrollHeight}
function drawChatList(){const l=$('chList');if(!l)return;const near=l.scrollHeight-l.scrollTop-l.clientHeight<120;l.innerHTML=chatList();if(near)l.scrollTop=l.scrollHeight}
let megaT=0;
function showMega(label,x,fn){const m=$('mega');m.innerHTML=`<b>${esc(label)}</b><span>${esc(x)}</span>`;m.hidden=false;m.onclick=()=>{m.hidden=true;fn()};
  m.style.animation='none';void m.offsetWidth;m.style.animation='';clearTimeout(megaT);megaT=setTimeout(()=>{m.hidden=true},6000)}
function onChat(d){const me=S().nick;
  if(d.room==='all'){
    if(d.del){CH.all=CH.all.filter(m=>m.id!==d.del);if(CH.open&&CH.view==='all')drawChatList();return}
    CH.all.push(d.m);if(CH.all.length>100)CH.all.shift();
    if(CH.open&&CH.view==='all')drawChatList();else if(d.m.from!==me)showMega('📢 '+d.m.from,d.m.x,()=>openChat('all'));
    return}
  const mine=d.m.from===me,nick=d.with;let c=CH.dms.find(x=>x.nick===nick);if(!c){c={nick,unread:0};CH.dms.unshift(c)}
  Object.assign(c,{t:d.m.t,last:d.m.x,mine:mine?1:0});CH.dms.sort((a,b)=>b.t-a.t);
  if(CH.open&&CH.view==='dm'&&CH.with===nick){CH.msgs.push(d.m);drawChatList();if(!mine)E.chatRead(nick);return}
  if(!mine){c.unread=(c.unread||0)+1;CH.unread++;chatDot();showMega('💬 '+nick,d.m.x,()=>openChat('dm',nick))}
  if(CH.open&&CH.view==='list')drawChatList()}
$('chatBtn').onclick=()=>openChat(CH.unread?'list':'all');
$('chatBody').addEventListener('click',e=>{const t=e.target;
  if(t.closest('[data-cx]')){closeChat();return}
  if(t.closest('[data-cb]')){chatBack();return}
  const cv=t.closest('[data-cv]');if(cv){if(cv.dataset.cv!==CH.view){CH.view=cv.dataset.cv;drawChat();loadChat().then(()=>{if(CH.open&&CH.view===cv.dataset.cv)drawChatList()})}return}
  const dm=t.closest('[data-dm]');if(dm){openDM(dm.dataset.dm);return}
  const tr=t.closest('[data-ctr]');if(tr){const n=tr.dataset.ctr;closeChat();openTrade(n)}});
$('chatBody').addEventListener('submit',async e=>{e.preventDefault();const i=$('chIn'),b=e.target.querySelector('button'),x=i.value.trim();if(!x)return;
  b.disabled=true;try{await E.say(x,CH.view==='dm'?CH.with:'');i.value=''}catch(err){toast(err.message)}b.disabled=false;i.focus()});

// ---------- 뒤로가기: 휴대폰 뒤로 버튼·제스처와 화면 왼쪽 가장자리에서 밀기 ----------
// 열린 층(모달 > 대기실 > 상세)을 위에서부터 닫고, 없으면 이전 탭으로. 브라우저 기록에는 항목을 하나만 걸어 둔다
const TABS_BACK=[];let armed=false,skipPop=false;
const canBack=()=>!$('modal').hidden||CH.open||!$('q').hidden||!!D||TABS_BACK.length>0;
function arm(){if(!armed&&canBack()){window.history.pushState({openrun:1},'');armed=true}}
function disarm(){if(armed&&!canBack()){armed=false;skipPop=true;window.history.back()}}
function backOnce(){
  if(!$('modal').hidden){closeModal();return}
  if(CH.open){chatBack();return}
  if(!$('q').hidden){closeRoom();return}
  if(D){closeDetail();return}
  const t=TABS_BACK.pop();if(t)go(t,true);
}
addEventListener('popstate',()=>{if(skipPop){skipPop=false;return}armed=false;backOnce();setTimeout(arm,0)});
const goBack=()=>{if(armed)window.history.back();else backOnce()};
const topLayer=()=>!$('modal').hidden?$('modalBody'):CH.open?$('chatBody'):!$('q').hidden?$('q'):D?$('sheetBody'):$('main');
(()=>{
  const EDGE=30,hint=$('backhint');let g=null;
  const reset=(el,ok)=>{el.classList.remove('dragging');el.classList.add('snap');hint.classList.add('snap');
    hint.style.opacity='0';hint.style.transform='';
    if(ok){el.style.transform='translateX(105%)';el.style.opacity='0';setTimeout(()=>{goBack();setTimeout(()=>{el.classList.remove('snap');el.style.transform='';el.style.opacity=''},40)},170)}
    else{el.style.transform='';setTimeout(()=>{el.classList.remove('snap')},230)}
    setTimeout(()=>hint.classList.remove('snap'),230)};
  addEventListener('touchstart',e=>{g=null;if(e.touches.length!==1)return;const t=e.touches[0];
    if(t.clientX>EDGE||!canBack())return;g={x:t.clientX,y:t.clientY,el:topLayer(),dx:0,on:false}},{passive:true});
  addEventListener('touchmove',e=>{if(!g)return;const t=e.touches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;
    if(!g.on){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;if(dx<=0||Math.abs(dx)<Math.abs(dy)*1.2){g=null;return}g.on=true;g.el.classList.add('dragging')}
    e.preventDefault();g.dx=Math.max(0,dx);g.el.style.transform=`translateX(${g.dx}px)`;
    hint.style.opacity=String(Math.min(1,g.dx/80));hint.style.transform=`translateX(${Math.min(g.dx*.7,64)}px)`},{passive:false});
  addEventListener('touchend',()=>{if(!g)return;const x=g;g=null;if(x.on)reset(x.el,x.dx>80)});
  addEventListener('touchcancel',()=>{if(!g)return;const x=g;g=null;if(x.on)reset(x.el,false)});
  // 상세 시트: 맨 위에서 아래로 끌어내리면 닫힘
  const sh=$('sheetBody');let v=null;
  sh.addEventListener('touchstart',e=>{v=null;if(e.touches.length!==1||g)return;const t=e.touches[0];if(sh.scrollTop>0&&!e.target.closest('.stop'))return;v={y:t.clientY,x:t.clientX,dy:0,on:false}},{passive:true});
  sh.addEventListener('touchmove',e=>{if(!v)return;const t=e.touches[0],dy=t.clientY-v.y,dx=t.clientX-v.x;
    if(!v.on){if(Math.abs(dy)<8&&Math.abs(dx)<8)return;if(dy<=0||Math.abs(dy)<Math.abs(dx)*1.2||(sh.scrollTop>0&&!e.target.closest('.stop'))){v=null;return}v.on=true;sh.classList.add('dragging')}
    e.preventDefault();v.dy=Math.max(0,dy);sh.style.transform=`translateY(${v.dy}px)`},{passive:false});
  const vend=ok=>{const x=v;v=null;if(!x||!x.on)return;sh.classList.remove('dragging');sh.classList.add('snap');
    if(ok&&x.dy>110){sh.style.transform='translateY(100%)';setTimeout(()=>{goBack();setTimeout(()=>{sh.classList.remove('snap');sh.style.transform=''},40)},170)}
    else{sh.style.transform='';setTimeout(()=>sh.classList.remove('snap'),230)}};
  sh.addEventListener('touchend',()=>vend(true));sh.addEventListener('touchcancel',()=>vend(false));
})();

// ---------- 모달 ----------
let modalOnClose=null;
function modal(html,setup,onClose){$('modalBody').onclick=null;$('modalBody').innerHTML=html;$('modal').hidden=false;modalOnClose=onClose||null;if(setup)setup($('modalBody'));arm()}
function closeModal(){$('modal').hidden=true;const f=modalOnClose;modalOnClose=null;if(f)f();disarm()}
$('modal').addEventListener('click',e=>{if(e.target===$('modal')||e.target.closest('[data-close]'))closeModal()});
function confirmBox(title,body,ok,fn){modal(`<h3>${esc(title)}</h3><p class="muted">${esc(body)}</p><div class="acts"><button class="btn ghost" data-close>취소</button><button class="btn hot" id="cfOk">${esc(ok)}</button></div>`,m=>{m.querySelector('#cfOk').onclick=()=>{closeModal();fn()}})}
// 추첨 결과: 한꺼번에 여러 개 나와도 하나씩 차례로 보여준다
const RQ=[];let showingR=false;
function queueResults(list){for(const r of list)RQ.push(r);if(!showingR)nextResult()}
function nextResult(){
  const r=RQ.shift();if(!r){showingR=false;return}showingR=true;const it=BY[r.id];
  modal(`<div class="mres">${art(it)}<div class="muted" style="font-size:13px">${esc(it.br)} · ${r.sz!=='ONE'?r.sz+' · ':''}추첨 발표${RQ.length?` (남은 발표 ${RQ.length}개)`:''}</div><h3>${esc(it.n)}</h3><div id="rv" class="drum" style="margin:14px 0">두구두구…</div><div id="rb"></div></div>`,null,()=>setTimeout(nextResult,250));
  setTimeout(()=>{const w=r.st==='win';if(w)burst();const rv=$('rv');if(!rv)return;rv.className='verdict '+(w?'win':'lose');rv.textContent=w?'당첨!':r.st==='nofund'?'결제 실패':'미당첨';
    if(w)LAST={kind:'raffle',it,serial:r.serial,sz:r.sz,x:r.x,odds:r.ch};
    $('rb').innerHTML=`<p class="muted">${w?`${r.x?'<span class="tag sp">✦ 이로치</span> ':''}#${won(r.serial)} · 발매가 ${P(it.price)} 결제 완료 · 지금 팔면 ${P(bid(it,now(),r.sz)*(r.x?SPX:1))}`:r.st==='nofund'?'당첨됐지만 포인트가 부족했어요':`당첨 확률 ${(r.ch*100).toFixed(1)}% · 응모 ${won(r.app)}명`}</p><div class="acts">${w?'<button class="btn ghost" data-share>결과 공유</button>':''}<button class="btn ${w?'hot':''}" data-close>${RQ.length?'다음 발표 보기':'확인'}</button></div>`},1400);
}
document.addEventListener('click',e=>{if(e.target.closest('[data-share]'))shareLast()});
$('bell').onclick=()=>{const L=S().log;
  modal(`<h3>알림</h3>${L.length?`<div class="log">${L.map(l=>`<div class="li ${l.read?'':'unread'}" ${l.id?`data-li="${l.id}"`:''}><span class="ic">${l.kind==='win'?'🎉':l.kind==='bonus'?'🎁':l.kind==='trade'?'🔁':'📭'}</span><div><b>${esc(l.title)}</b>${esc(l.body)}<br><small>${ago(l.t)}</small></div></div>`).join('')}</div>`:'<p class="muted">아직 알림이 없어요.</p>'}<button class="btn wide ghost" data-close>닫기</button>`,
    m=>{m.querySelector('.log')?.addEventListener('click',e=>{const li=e.target.closest('[data-li]');if(li){closeModal();openDetail(li.dataset.li)}})});
  if(L.some(l=>!l.read))act('read').then(renderHeader);
};
function askNick(change){
  modal(`<h3>${change?'닉네임 바꾸기':'오픈런 클럽에 오신 걸 환영해요'}</h3><p class="muted">${change?'':'시작 300,000P · 출석 +100,000P/일'}</p>
    <input class="fld" id="nk" maxlength="12" placeholder="닉네임 (최대 12자)" value="${esc(S()?.nick||'')}" autocomplete="nickname"><button class="btn hot wide" id="nkOk">${change?'저장':'시작하기'}</button>`,
    m=>{const i=m.querySelector('#nk');i.focus();const ok=async()=>{const v=i.value.trim();if(!v){i.focus();return}
      if(E.needJoin){try{await E.init(v);E.needJoin=false;afterInit()}catch(e){toast(e.message);return}}else await act('nick',{nick:v});closeModal();renderView(true)};
      m.querySelector('#nkOk').onclick=ok;i.onkeydown=e=>{if(e.key==='Enter')ok()}});
}
function serverBox(){
  modal(`<h3>서버 연결</h3><p class="muted">비워 두면 오프라인</p>
    <input class="fld" id="sv" placeholder="https://서버주소" value="${esc(localStorage.getItem('openrun-v2-server')||'')}" inputmode="url"><div class="acts"><button class="btn ghost" data-close>취소</button><button class="btn hot" id="svOk">저장하고 다시 열기</button></div>`,
    m=>{m.querySelector('#svOk').onclick=()=>{const v=m.querySelector('#sv').value.trim();if(v)localStorage.setItem('openrun-v2-server',v);else{localStorage.setItem('openrun-v2-server','');localStorage.setItem('openrun-v2-offline','1')}location.reload()}});
}

// ---------- 1초 루프 ----------
let lastB=-1,sec=0,cdZero=false;
function loop(){
  if(!E)return;sec++;const n=now();E.tick();
  for(const el of document.querySelectorAll('[data-cd]')){const ms=+el.dataset.cd-n;if(ms<=0&&ms>-1500)cdZero=true;el.textContent=mmss(ms)}
  const b=Math.floor(n/BK);
  if(cdZero||b!==lastB||sec%10===0){cdZero=false;lastB=b;if(!document.hidden&&$('q').hidden){if(cur==='home'||cur==='my')renderView();else if(cur==='drops')renderDrops();else if(cur==='shop')renderShop();renderHeader()}}
  else if(cur==='drops')renderDrops();
  if(D)drawDetail(b!==D.b);
  if(sec%4===0)rollTicker();
  watchAlerts();restockAlerts();
}
setInterval(loop,1000);
setInterval(()=>{if(Q&&!$('q').hidden&&Q.phase!=='done')drawQ()},120);

// ---------- 시작 ----------
async function boot(){
  const off=localStorage.getItem('openrun-v2-offline')==='1'&&!new URLSearchParams(location.search).get('server');
  const srv=off?null:await pickServer();
  if(srv){try{E=new RemoteEngine(srv);const st=await E.init();if(!st){E.needJoin=true;E.state={nick:'',coins:300000,inv:[],raf:[],log:[],dex:{},prac:{},st:{drops:0,wins:0,raffles:0,rwins:0,sold:0,profit:0,best:0}}}}catch(e){console.warn(e);E=null}}
  if(!E){E=new LocalEngine();await E.init()}
  E.on((type,data)=>{if(type==='state'){const t=S().tk;if(Q&&Q.tk&&t&&t.multi&&!Q.tk.multi&&t.key===Q.tk.key&&t.at===Q.tk.at)Object.assign(Q.tk,{multi:1,left:t.left,stock:t.stock});renderHeader();if(cur==='my'||cur==='home')renderView()}if(type==='results')queueResults(data);if(type==='feed'&&sec>1&&data.me==null)rollTicker();if(type==='conn')renderHeader();if(type==='rooms'&&Q)drawQ();
    if(type==='trades'&&cur==='my')renderMy();
    if(type==='tradeNew')toast(`🔁 ${data.from}님이 교환을 제안했어요 · MY › 교환`);
    if(type==='tradeDone')toast(data.st==='done'?`🔁 ${data.to}님이 교환을 수락했어요!`:data.st==='declined'?`${data.to}님이 교환을 거절했어요`:data.st==='failed'?'물건이 바뀌어 교환이 무산됐어요':'교환 제안이 끝났어요');
    if(type==='tradeDone'&&data.st==='done')burst();
    if(type==='chat')onChat(data);if(type==='conn'&&data&&chatOn())loadChat();
    if(type==='ach')showAch(data)});
  drawFilters();go('home');rollTicker();
  if(!S().nick||E.needJoin)askNick(false);else afterInit();
}
function afterInit(){renderHeader();if(chatOn())loadChat();openFromLink()}
// 알림을 눌러 들어왔을 때: ?item=제품 / ?tab=trade
function openFromLink(){const q=new URLSearchParams(location.search),id=q.get('item'),tab=q.get('tab'),ch=q.get('chat');
  if(id&&BY[id])openDetail(id);if(tab==='trade'){myTab='trade';go('my')}if(ch)openChat('dm',ch);
  if(id||tab||ch)window.history.replaceState(null,'',location.pathname)}
navigator.serviceWorker?.addEventListener('message',e=>{const d=e.data?.open;if(!d)return;if(d.id&&BY[d.id])openDetail(d.id);if(d.tab==='trade'){myTab='trade';go('my')}if(d.chat)openChat('dm',d.chat)});
// ---------- 관심 상품 · 오픈 알림 ----------
async function toggleWatch(id){const on=!S().watch?.[id];const r=await act('watch',{id,on});if(r===undefined)return;
  toast(on?`♥ 관심 상품에 담았어요 · 열리기 1분 전에 알려드려요`:'관심 상품에서 뺐어요');renderView(true);if(D)drawDetail(true);
  if(on&&'Notification' in window&&Notification.permission==='default'&&!localStorage.getItem('openrun-asked-notif'))setTimeout(askNotif,600)}
const alerted=new Set();let flToast=0;
function watchAlerts(){ // 앱이 열려 있을 때: 관심 상품이 1분 안에 열리면 알림
  const w=S().watch;if(!w)return;const n=now();
  for(const id of Object.keys(w)){const it=BY[id];if(!it)continue;const t=openAt(it,n,S().prac[id]),k=dropKey(it,t);
    if(t-n>0&&t-n<=60e3&&!alerted.has(k)){alerted.add(k);const msg=`${it.n} · ${Math.round((t-n)/1000)}초 뒤 ${it.mode==='raffle'?'응모 시작':'오픈'}`;
      toast('⏰ '+msg);localNotify('⏰ 곧 '+(it.mode==='raffle'?'응모 시작':'오픈'),msg,id)}}
}
async function localNotify(title,body,id){
  if(!('Notification' in window)||Notification.permission!=='granted'||!document.hidden)return; // 화면을 보고 있으면 토스트로 충분
  try{const reg=await navigator.serviceWorker?.getRegistration();if(reg)reg.showNotification(title,{body,icon:'icon-192.png',tag:'open-'+id,data:{id}});else new Notification(title,{body,icon:'icon-192.png'})}catch(e){}
}
function notifState(){if(!('Notification' in window))return 'none';return Notification.permission}
function askNotif(){localStorage.setItem('openrun-asked-notif','1');
  modal(`<h3>🔔 오픈 알림 받기</h3><p class="muted">관심 상품 오픈 1분 전 · 추첨 결과 · 교환 제안${isIOS()&&!standalone()?'<br>아이폰은 홈 화면에 추가한 앱에서만 켤 수 있어요.':''}</p>
    <div class="acts"><button class="btn ghost" data-close>나중에</button><button class="btn hot" id="ntOk">알림 켜기</button></div>`,m=>{m.querySelector('#ntOk').onclick=async()=>{closeModal();await enableNotif()}})}
async function enableNotif(){
  if(!('Notification' in window)){toast('이 브라우저는 알림을 지원하지 않아요');return}
  const p=await Notification.requestPermission();if(p!=='granted'){toast('알림이 차단돼 있어요. 브라우저 설정에서 허용해 주세요');renderView(true);return}
  if(E.mode==='remote'&&'PushManager' in window){
    try{const reg=await navigator.serviceWorker.ready,{key}=await E.req('/api/push/key');
      let sub=await reg.pushManager.getSubscription();
      if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))});
      await E.req('/api/push/sub',{sub:sub.toJSON(),test:true});toast('🔔 알림을 켰어요. 앱을 닫아도 알려드려요');
    }catch(e){console.warn(e);toast('푸시 연결에 실패했어요. 앱이 열려 있을 때만 알려드려요')}
  }else toast('🔔 알림을 켰어요 (앱이 열려 있을 때)');
  renderView(true);
}
function notifBox(){const st=notifState();
  return `<div class="box"><div><b>알림</b><small>${st==='granted'?'켜짐':st==='denied'?'차단됨 · 브라우저 사이트 설정에서 알림을 허용해 주세요':st==='none'?'이 브라우저는 알림을 지원하지 않아요'+(isIOS()?' (홈 화면에 추가한 앱에서 켤 수 있어요)':''):'꺼짐'}</small></div>${st==='default'||(st==='granted'&&E.mode==='remote')?`<button class="btn sm ${st==='default'?'hot':'ghost'}" id="ntBtn">${st==='default'?'켜기':'다시 연결'}</button>`:''}</div>`}
document.addEventListener('click',e=>{if(e.target.closest('#ntBtn'))enableNotif()});

// ---------- 일일 미션 ----------
function missionHTML(){const L=missions(S(),now()),all=L.every(m=>m.got),gotAll=S().today?.got?.all;
  const left=(()=>{const d=new Date(now()+9*36e5);d.setUTCHours(24,0,0,0);return d.getTime()-9*36e5})();
  return `<div class="mis"><div class="mh"><b>오늘의 미션</b><small>새 미션까지 <span data-cd="${left}">${mmss(left-now())}</span></small></div>
    ${L.map(m=>`<div class="mi ${m.got?'got':''}"><div><div class="mt">${esc(m.title)}</div><div class="mb"><i style="width:${m.cur/m.goal*100}%"></i></div></div>
      ${m.got?'<span class="tag ok">완료</span>':m.done?`<button class="btn sm hot" data-claim="${m.id}">+${won(m.reward)}P 받기</button>`:`<span class="num muted">${m.cur}/${m.goal}</span>`}</div>`).join('')}
    <div class="mi all"><span>3개 모두 받으면 보너스 <b>+${won(ALLCLEAR)}P</b></span>${gotAll?'<span class="tag ok">완료</span>':all?`<button class="btn sm hot" data-claim="all">받기</button>`:''}</div></div>`}
document.addEventListener('click',async e=>{const c=e.target.closest('[data-claim]');if(!c)return;e.stopPropagation();const r=await act('claim',{id:c.dataset.claim});if(r){burst();toast(`+${won(r)}P 받았어요`);renderView(true)}},true);

// ---------- 업적 ----------
function achHTML(){const a=S().ach||{};
  return `<div class="achs">${ACH.map(([id,icon,name,desc,,reward])=>`<div class="ach ${a[id]?'on':''}"><span class="ai">${icon}</span><b>${esc(name)}</b><small>${esc(desc)}</small>${a[id]?`<small class="ok">${new Date(a[id]).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric'})} 달성</small>`:reward?`<small>+${won(reward)}P</small>`:''}</div>`).join('')}</div>`}
function showAch(list){burst();
  if(!$('modal').hidden){toast(list.map(a=>`🏅 ${a.icon} ${a.name}${a.reward?` +${won(a.reward)}P`:''}`).join(' · '));return}
  modal(`<div class="mres"><div style="font-size:56px">${list.map(a=>a.icon).join(' ')}</div><div class="muted" style="font-size:13px">업적 달성</div>
    ${list.map(a=>`<h3>${esc(a.name)}</h3><p class="muted" style="margin:0 0 6px">${esc(a.desc)}${a.reward?` · <b class="up">+${won(a.reward)}P</b>`:''}</p>`).join('')}
    <button class="btn wide hot" data-close>멋져요</button></div>`)}

// ---------- 앱 설치 (PWA) ----------
let installEvt=null;
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('sw',e)));
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(cur==='my')renderMy()});
addEventListener('appinstalled',()=>{installEvt=null;toast('홈 화면에 설치됐어요');if(cur==='my')renderMy()});
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function installBox(){
  if(standalone())return `<div class="box"><div><b>앱으로 설치됨</b></div></div>`;
  if(installEvt)return `<div class="box"><div><b>앱으로 설치</b></div><button class="btn sm hot" id="instBtn">설치</button></div>`;
  if(isIOS())return `<div class="box"><div><b>앱으로 설치</b><small>Safari 아래쪽 공유 버튼(□↑) → '홈 화면에 추가'를 누르세요</small></div></div>`;
  return `<div class="box"><div><b>앱으로 설치</b><small>브라우저 메뉴(⋮)에서 '앱 설치' 또는 '홈 화면에 추가'를 누르세요</small></div></div>`;
}
document.addEventListener('click',async e=>{if(!e.target.closest('#instBtn')||!installEvt)return;installEvt.prompt();const r=await installEvt.userChoice;installEvt=null;if(r.outcome!=='accepted')toast('나중에 설정에서 다시 설치할 수 있어요');renderMy()});
// ---------- 랜덤 박스 ----------
const GCOL={common:'var(--g-common)',rare:'var(--g-rare)',epic:'var(--g-epic)',legend:'var(--g-legend)'};
const gName=id=>GRADES.find(g=>g.id===id).n;
let boxHist=[];
function renderBox(){
  const n=now(),pity=S().pity||{};
  morph($('v-box'),`<div class="dhead"><span class="lbl">RANDOM BOX</span><h2>랜덤 박스</h2>
      <div class="dstat"><div><small>기대 가치</small><b class="num">${Math.round(boxEV()*100)}%</b></div><div><small>천장</small><b class="num">${PITY}회</b></div><div><small>✦ 이로치</small><b class="num">1/150</b></div></div>
      <div class="gbar">${GRADES.map(g=>`<i style="flex:${g.p};background:${GCOL[g.id]}"></i>`).join('')}</div></div>
    <div class="boxes">${BOXES.map((b,i)=>`<div class="bx tix" style="--gc:${GCOL[GRADES[Math.min(i,3)].id]}"><div class="bxt"><b>${b.n}</b><span class="num">${P(b.price)}</span><small>최대 ${P(b.price*GRADES[GRADES.length-1].hi)}</small></div>
      <div class="tcut"></div>
      <div class="pity"><span>천장 ${pity[b.id]||0}/${PITY}</span><div class="mb"><i style="width:${(pity[b.id]||0)/PITY*100}%"></i></div></div>
      <button class="btn ${S().coins<b.price?'ghost':'hot'} wide" data-open="${b.id}" ${S().coins<b.price?'disabled':''}>${S().coins<b.price?'포인트 부족':'열기'}</button></div>`).join('')}</div>
    <h2 class="sec">확률표</h2>
    <table class="odds"><tr><th>등급</th><th>확률</th><th>나오는 상품 가치</th></tr>${GRADES.map(g=>`<tr><td><i class="gd" style="background:${GCOL[g.id]}"></i>${g.n}</td><td class="num">${(g.p*100).toFixed(0)}%</td><td>상자 가격의 ${Math.round(g.lo*100)}~${Math.round(g.hi*100)}%</td></tr>`).join('')}</table>
    ${boxHist.length?`<h2 class="sec">방금 연 상자</h2><div class="rows">${boxHist.slice(0,8).map(h=>rowHTML(BY[h.id],`<span class="num">${P(h.value)}</span><span class="tag" style="background:${GCOL[h.grade]}">${gName(h.grade)}</span>`,`<div class="meta">${h.x?'<span class="tag sp">✦ 이로치</span> ':''}${esc(h.box)} · ${h.value>=h.price?'+':''}${won(h.value-h.price)}P</div>`)).join('')}</div>`:''}`);
}
$('v-box').addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b){e.stopPropagation();openBox(b.dataset.open)}},true);
async function openBox(id){
  const box=BOXES.find(b=>b.id===id);
  modal(`<div class="bxo"><div class="crate" aria-hidden="true"></div><p class="muted">${esc(box.n)} 상자를 여는 중…</p></div>`);
  const [r]=await Promise.all([act('boxOpen',{box:id}),new Promise(z=>setTimeout(z,900))]);
  if(!r){closeModal();return}
  const it=BY[r.item.id],sp=r.item.x;boxHist.unshift({id:it.id,grade:r.grade,value:r.value,price:r.price,box:box.n,x:sp});boxHist.length=Math.min(boxHist.length,20);
  LAST={kind:'box',it,grade:r.grade,value:r.value,price:r.price,box:box.n,x:sp,sz:r.item.sz,serial:r.item.s};
  if(r.grade==='legend'||sp)burst();
  modal(`<div class="bxr" style="--gc:${GCOL[r.grade]}"><span class="grade">${gName(r.grade)}${r.pity?' · 천장':''}</span>${art(it,sp?'spx':'')}<div class="br">${esc(it.br)}</div><h3>${esc(it.n)}</h3>
    <p class="muted">${sp?'<span class="tag sp">✦ 이로치</span> ':''}${r.item.sz!=='ONE'?r.item.sz+' · ':''}지금 팔면 <b class="num">${P(r.value)}</b> <span class="${r.value>=r.price?'up':'dn'}">(${r.value>=r.price?'+':''}${won(r.value-r.price)}P)</span></p>
    <div class="acts"><button class="btn ghost" data-share>공유</button><button class="btn ghost" data-close>닫기</button><button class="btn hot" id="again" ${S().coins<box.price?'disabled':''}>한 번 더</button></div></div>`,
    m=>{m.querySelector('#again').onclick=()=>openBox(id)},()=>{if(cur==='box')renderBox()});
  if(cur==='box')renderBox();
}

// ---------- 결과 공유 카드 ----------
// 1080×1350 이미지를 만들어 휴대폰은 공유 시트, PC는 이미지 저장
let LAST=null;
function loadImg(src){return new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src})}
async function shareLast(){
  const L=LAST;if(!L){toast('공유할 결과가 없어요');return}
  try{await document.fonts.load('800 40px "Pretendard Variable"')}catch(e){}
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),F='"Pretendard Variable",Pretendard,system-ui,sans-serif';
  const dark=L.kind!=='rank';g.fillStyle=dark?'#141316':'#f6f5f3';g.fillRect(0,0,W,H);
  const ink=dark?'#f3f2ef':'#18171a',mute=dark?'#9a979f':'#6d6a72',acc='#ff4d2e';
  g.fillStyle=ink;g.font=`800 40px ${F}`;g.fillText('오픈런 클럽',72,110);const lw=g.measureText('오픈런 클럽').width;g.fillStyle=acc;g.beginPath();g.arc(72+lw+14,84,7,0,7);g.fill();
  const head={win:'선착순 성공',restock:'취소분 성공',raffle:'추첨 당첨',box:'랜덤 박스',rank:'이번 주 순위'}[L.kind];
  g.fillStyle=mute;g.font=`700 34px ${F}`;g.fillText(head,72,180);
  if(L.kind==='rank'){
    g.fillStyle=ink;g.font=`800 300px ${F}`;g.fillText(L.rank+'위',60,560);g.fillStyle=mute;g.font=`700 44px ${F}`;g.fillText(`${won(L.total)}명 중 · ${L.sea?'이번 시즌':'총자산'}`,72,650);
    g.fillStyle=L.val>=0?acc:'#2f6fd6';g.font=`800 96px ${F}`;g.fillText(`${L.sea&&L.val>=0?'+':''}${won(L.val)}P`,72,800);
  }else{
    const it=L.it;g.fillStyle=dark?'#1f1e22':'#ececea';g.beginPath();g.roundRect(72,230,W-144,640,40);g.fill();
    if(L.x){g.strokeStyle='#d8b45a';g.lineWidth=6;g.stroke()}
    try{const im=await loadImg(IMG[it.id]||artURL(it));const sz=520;g.drawImage(im,(W-sz)/2,290,sz,sz)}catch(e){}
    g.fillStyle=mute;g.font=`700 34px ${F}`;g.fillText(it.br,72,950);
    g.fillStyle=ink;g.font=`800 56px ${F}`;wrap(g,it.n,72,1020,W-144,66,2);
    g.font=`800 64px ${F}`;g.fillStyle=L.x?'#d8b45a':acc;
    const big=L.kind==='box'?`${gName(L.grade)} · ${won(L.value)}P`:`#${won(L.serial)}${L.sz&&L.sz!=='ONE'?' · '+L.sz:''}`;g.fillText((L.x?'✦ ':'')+big,72,1180);
    g.fillStyle=mute;g.font=`600 34px ${F}`;g.fillText(L.kind==='win'?`반응 속도 ${(L.react/1000).toFixed(2)}초`:L.kind==='raffle'?`당첨 확률 ${(L.odds*100).toFixed(1)}%`:L.kind==='box'?`${L.box} 상자 ${won(L.price)}P`:'품절 뒤 다시 풀린 30초',72,1240);
  }
  g.fillStyle=mute;g.font=`600 28px ${F}`;g.fillText(location.host||'openrun-club',72,H-60);
  const blob=await new Promise(r=>c.toBlob(r,'image/png')),file=new File([blob],'openrun.png',{type:'image/png'});
  if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:'오픈런 클럽',text:head});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='openrun-'+L.kind+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('결과 이미지를 저장했어요');
}
function wrap(g,t,x,y,w,lh,max){let line='',n=0;for(const ch of t){if(g.measureText(line+ch).width>w){g.fillText(line,x,y+n*lh);line=ch;if(++n>=max-1){/* 마지막 줄 */}}else line+=ch}g.fillText(line,x,y+n*lh)}

// ---------- 취소분 예고 · 급매 알림 (앱이 열려 있을 때) ----------
function restockAlerts(){
  const s=S(),n=now(),ids=new Set(Object.keys(s.watch||{}));for(const k of Object.keys(s.rw||{}))if(n-s.rw[k]<3600e3)ids.add(k.split('@')[0]);
  for(const id of ids){const it=BY[id];if(!it||it.mode!=='wait')continue;const p=PH(it,n);if(p.ph!=='pre')continue;
    const k='rs'+p.w.key;if(alerted.has(k)||gotIt(it,p.t))continue;alerted.add(k);
    const msg=`${it.n} · ${Math.max(1,Math.round((p.w.at-n)/1000))}초 뒤 30초 동안`;toast('🔄 취소분이 곧 풀려요 · '+msg);localNotify('🔄 취소분이 곧 풀려요',msg,id)}
  const M=nextMain(n);if(M.t-n>0&&M.t-n<=60e3&&!alerted.has('main'+M.t)){alerted.add('main'+M.t);const msg=`${M.it.n} · ${Math.round((M.t-n)/1000)}초 뒤`;
    if(sec>3){toast('🔥 메인 드롭 1분 전 · '+msg);localNotify('🔥 메인 드롭 1분 전',msg,M.it.id)}}
  for(const f of flashes(n)){const k='fl'+f.key;if(alerted.has(k)||n>=f.soldAt)continue;alerted.add(k);
    const want=s.watch?.[f.id]||(f.price<=s.coins&&n-flToast>180e3);
    if(want&&sec>3&&$('q').hidden&&$('modal').hidden){flToast=n;toast(`⚡ 급매 · ${BY[f.id].n} -${Math.round(f.disc*100)}%`)}}
}
boot();
