// 공용 핵심 로직: 카탈로그, 시세, 드롭 일정, 사이즈.
// DOM을 쓰지 않으므로 브라우저와 서버(node)가 같은 파일을 import 한다.
import kicks from './data/kicks.js';
import wear from './data/wear.js';
import tech from './data/tech.js';
import life from './data/life.js';
import more from './data/more.js';
import extra from './data/extra.js';
import winter from './data/winter.js';

export const CATS={
 kicks:{n:'스니커즈',s:{jordan:'조던',dunk:'덩크·포스',run:'러닝',classic:'클래식·테라스',canvas:'캔버스·스케이트',boot:'부츠·샌들'}},
 wear:{n:'의류',s:{outer:'아우터',top:'상의',bottom:'하의',jersey:'저지·유니폼',hat:'모자'}},
 acc:{n:'가방·잡화',s:{bag:'가방',wallet:'지갑·카드',jewelry:'주얼리',eyewear:'아이웨어',etc:'벨트'}},
 watch:{n:'시계',s:{lux:'명품 시계',casual:'캐주얼',smart:'스마트워치'}},
 tech:{n:'전자기기',s:{phone:'휴대폰',audio:'이어폰·오디오',camera:'카메라',computer:'노트북·태블릿',gadget:'액세서리'}},
 game:{n:'게임',s:{console:'게임기',title:'타이틀',pad:'컨트롤러'}},
 toy:{n:'토이·피규어',s:{arttoy:'아트토이',figure:'피규어',lego:'레고',plush:'인형',etc:'다마고치'}},
 card:{n:'카드',s:{pokemon:'포켓몬',tcg:'원피스·유희왕',sports:'스포츠',graded:'등급 카드'}},
 beauty:{n:'뷰티',s:{perfume:'향수',skin:'스킨·바디',makeup:'메이크업',device:'뷰티기기'}},
 living:{n:'리빙·장식',s:{kitchen:'주방',deco:'장식·인테리어',outdoor:'캠핑',stationery:'문구'}},
 food:{n:'먹거리',s:{bakery:'빵·디저트',icecream:'아이스크림',snack:'과자·간식',drink:'음료·주류',meal:'식사'}},
 goods:{n:'굿즈',s:{kpop:'K-POP',character:'캐릭터',cafe:'카페 MD',etc:'키링·소품'}},
};

// ---------- 해시 · 노이즈 (결정적: 같은 입력이면 모든 기기에서 같은 값) ----------
export function hs(s){let h=2166136261;for(let k=0;k<s.length;k++)h=Math.imul(h^s.charCodeAt(k),16777619);h^=h>>>13;h=Math.imul(h,1274126177);return ((h^(h>>>16))>>>0)/4294967296}
const KN=new Map();
function knot(seed,i){const k=seed+i;let v=KN.get(k);if(v===undefined){if(KN.size>300000)KN.clear();v=hs(k)*2-1;KN.set(k,v)}return v}
// 1차원 값 노이즈(캣멀-롬 보간): 매끄럽지만 주기가 없는 곡선, 대략 -1~1
function vn(seed,x){const i=Math.floor(x),f=x-i,a=knot(seed,i-1),b=knot(seed,i),c=knot(seed,i+1),d=knot(seed,i+2);
  return 0.5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f*f*f)}

// ---------- 카탈로그 ----------
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const IT=[];
for(const [fid,cat,sub,br,line,k,price,mode,pop,stock,note,est,cws] of [...kicks,...wear,...tech,...life,...extra,...winter]){
  [...cws,...(more[fid]||[])].forEach((c,j)=>{const [nm,model,col,pa=0,rs=0,pr=0,ak]=c,p=clamp(pop+pa,5,100);
    IT.push({i:IT.length,id:fid+(j+1),fid,br,line,n:(line+' '+nm).trim(),cat,sub,k:ak||k,c:col.split(' '),pop:p,
      stock:Math.max(rs>=3?3:5,Math.round(stock*(rs>=3?0.35:rs>=2?0.6:1))),price:pr||price,mode,note,rs,est,model:/\?/.test(model)?'':model.trim()})});
}
export const BY=Object.fromEntries(IT.map(x=>[x.id,x]));
export const BRANDS=[...new Set(IT.map(x=>x.br))];

// ---------- 사이즈 ----------
const SHOE=['230','240','250','255','260','265','270','275','280','290'],SHOE_D=[.05,.07,.09,.1,.12,.13,.14,.12,.1,.08],SHOE_S=[.07,.09,.1,.1,.11,.12,.12,.11,.1,.08];
const SANDAL=['230','240','250','260','270','280'],SANDAL_D=[.12,.16,.18,.2,.19,.15];
const WEAR=['S','M','L','XL','XXL'],WEAR_D=[.12,.24,.3,.22,.12],WEAR_S=[.16,.24,.26,.2,.14];
export function sizes(it){
  if(it.cat==='kicks')return ['clog','slide','foam','arizona','boston','tasman','mary'].includes(it.k)?SANDAL:SHOE;
  if(it.cat==='wear'&&it.sub!=='hat')return WEAR;
  return ['ONE'];
}
// 사이즈별 [수요 비중, 재고 비중]: 인기 사이즈일수록 경쟁이 세다
export function sizeShare(it,sz){
  const L=sizes(it),k=Math.max(0,L.indexOf(sz));
  if(L===SHOE)return [SHOE_D[k],SHOE_S[k]];
  if(L===SANDAL)return [SANDAL_D[k],SANDAL_D[k]];
  if(L===WEAR)return [WEAR_D[k],WEAR_S[k]];
  return [1,1];
}
// 사이즈별 시세 배율 (결정적, ±10% 안쪽). 재고가 적은 끝 사이즈는 살짝 비싸다
export function sizeMult(it,sz){
  if(!sz||sz==='ONE')return 1;
  const [d,s]=sizeShare(it,sz);return clamp(1+(d/s-1)*0.25+(hs(it.id+'z'+sz)-0.5)*0.1,0.9,1.12);
}

// ---------- 시세 ----------
export const BK=20000; // 20초마다 시세 갱신
const DAY=864e5,HR=36e5,MIN=6e4;
export function premium(it){return it.rs?it.rs:it.cat==='food'?0.85+it.pop/260:it.cat==='goods'?0.5+it.pop*it.pop/2700:0.55+it.pop*it.pop/5200}
// 이슈(인기 폭발·악재): 6시간 창마다 12% 확률로 발생, 20분에 걸쳐 오르고 3시간 동안 서서히 빠진다
function hype(id,t){
  const W=6*HR,k0=Math.floor(t/W);let e=0;
  for(let k=k0-2;k<=k0;k++){const r=hs(id+'h'+k);if(r>0.12)continue;
    const t0=k*W+hs(id+'t'+k)*W;if(t<t0)continue;
    const up=hs(id+'u'+k)>0.35,A=(0.06+hs(id+'a'+k)*0.2)*(up?1:-0.55);
    e+=A*Math.min(1,(t-t0)/(20*MIN))*Math.exp(-(t-t0)/(3*HR));}
  return e;
}
export function hypeNow(it,t=Date.now()){return hype(it.id,Math.floor(t/BK)*BK)}
function rawMult(it,t){
  const id=it.id,vol=it.rs>=2?1.35:it.cat==='food'||it.cat==='goods'?1.2:it.price>3e6?0.7:1;
  const n=0.10*vn(id+'w',t/(5*DAY))+0.06*vn(id+'d',t/DAY)+0.035*vn(id+'q',t/(4*HR))+0.012*vn(id+'m',t/(90*MIN));
  return Math.max(0.35,premium(it)*(1+n*vol)*(1+hype(id,t)));
}
export const unit=p=>p>=1e6?10000:p>=1e5?1000:p>=1e4?100:10;
const rnd=p=>{const u=unit(p);return Math.max(u,Math.round(p/u)*u)};
// 기준 시세(사이즈 무관). 20초 버킷 시작 시각으로 계산해서 버킷 안에서는 값이 고정
export function mkt(it,t=Date.now(),sz){const b=Math.floor(t/BK)*BK;return rnd(it.price*rawMult(it,b)*(sz?sizeMult(it,sz):1))}
export const ask=(it,t,sz)=>mkt(it,t,sz);                       // 즉시 구매가
export const bid=(it,t,sz)=>rnd(mkt(it,t,sz)*0.94);              // 즉시 판매가(정산 금액)
export const FOODLIFE=3*HR;
export const expired=(o,it,t=Date.now())=>it.cat==='food'&&t-o.t>FOODLIFE;
// 시세 기록 n개 점 (span ms). 긴 기간은 구간 평균으로 부드럽게
export function history(it,span,n=60,t=Date.now()){
  const step=span/(n-1),sub=Math.max(1,Math.min(8,Math.round(step/BK/4))),v=[];
  for(let k=n-1;k>=0;k--){let a=0;for(let j=0;j<sub;j++)a+=mkt(it,t-k*step-j*step/sub);v.push(rnd(a/sub))}
  return v;
}
export const change=(it,span,t=Date.now())=>{const a=mkt(it,t-span),b=mkt(it,t);return (b-a)/a};
// 최근 체결 거래 (결정적 가상 거래 + 서버 모드에서는 실제 거래가 앞에 붙는다)
export function trades(it,t=Date.now(),n=8){
  const gap=Math.max(90e3,(1.08-it.pop/100)*50*MIN),out=[],L=sizes(it);let s=Math.floor(t/gap);
  for(let guard=0;out.length<n&&guard<400;guard++,s--){
    if(hs(it.id+'x'+s)>0.7)continue;const at=s*gap+hs(it.id+'y'+s)*gap;if(at>t)continue;
    const sz=L[Math.floor(hs(it.id+'s'+s)*L.length)];
    out.push({t:at,sz,p:rnd(mkt(it,at,sz)*(0.985+hs(it.id+'p'+s)*0.03))});
  }
  return out;
}

// ---------- 드롭 일정 ----------
export const CY=120*MIN;      // 같은 제품은 2시간마다 다시 드롭
export const WIN=60e3;        // 인기(hot) 선착순 입장 창 1분
export const MIDWIN=20*MIN;   // 보통(mid) 선착순은 20분 동안 천천히 팔린다
export const RWIN=5*MIN;      // 응모 접수 5분
export const ANN=1*MIN;       // 응모 마감 1분 뒤 발표
export const PAYWIN=15e3;     // 차례가 오면 15초 안에 결제
// 선착순 등급: hot = 몇 초 만에 품절, mid = 늦게 와도 살 수 있음, low = 줄 없이 상시 판매
export const kindOf=it=>it.mode!=='wait'?'raffle':it.pop>=72?'hot':it.pop>=55||premium(it)>=1.1?'mid':'low';
export const offs=it=>Math.floor(hs(it.id+'o')*120)*MIN;
export const winLen=it=>{const k=kindOf(it);return k==='raffle'?RWIN:k==='mid'?MIDWIN:k==='low'?CY:WIN};
// 보통(mid)·상시(low) 선착순은 회차의 30%를 쉰다 → 한꺼번에 열린 제품 수가 약 70%
export const REST=0.3;
export const rests=(it,t)=>{const k=kindOf(it);return (k==='mid'||k==='low')&&hs(it.id+'rest'+t)<REST};
// 현재 열려 있거나 다음에 열릴 회차의 시작 시각
export function openAt(it,now=Date.now(),prac){
  const L=winLen(it);if(prac&&now<prac+L)return prac;
  const o=offs(it);let t=o+Math.floor((now-o)/CY)*CY;if(now-t>=L)t+=CY;
  for(let g=0;g<12&&rests(it,t);g++)t+=CY;
  // 메인 드롭으로 뽑힌 시각이 평소 회차보다 먼저면 그쪽이 이번 회차
  if(mainable(it)){const h=mainAt(now);for(const m of [h,h+MAIN])if(now<m+WIN&&m<t&&mainItem(m)===it)return m}
  return t;
}
// 가장 최근에 열린 회차(지금 이전). 취소분 재입고는 이 회차 기준
export function lastOpen(it,now=Date.now(),prac){
  const o=offs(it);let t=o+Math.floor((now-o)/CY)*CY;for(let g=0;g<12&&rests(it,t);g++)t-=CY;let r=prac&&prac<=now&&prac>t?prac:t;
  if(mainable(it)){const h=mainAt(now);for(const m of [h,h-MAIN])if(m<=now&&m>r&&mainItem(m)===it){r=m;break}}
  return r;
}

// ---------- 메인 드롭 ----------
// 매시 정각(한국 시간으로도 정각)에 인기 선착순 하나가 열린다. 모두가 같은 순간에 몰리는 이벤트
export const MAIN=60*MIN;
export const mainAt=t=>Math.floor(t/MAIN)*MAIN;
const mainable=it=>it.mode==='wait'&&kindOf(it)==='hot';
let MPOOL=null;const MCACHE=new Map();
export function mainItem(h){
  let it=MCACHE.get(h);if(it)return it;
  MPOOL=MPOOL||IT.filter(mainable).sort((x,y)=>premium(y)*y.pop-premium(x)*x.pop||(x.i-y.i)).slice(0,40); // 리셀 프리미엄×인기 상위 40개
  const odd=Math.round(h/MAIN)%2; // 짝수 시는 짝수 자리, 홀수 시는 홀수 자리 → 두 시간 연속 같은 제품 없음
  it=MPOOL[Math.floor(hs('main'+h)*MPOOL.length/2)*2+odd];
  if(MCACHE.size>48)MCACHE.clear();MCACHE.set(h,it);return it;
}
// 지금 열려 있거나 다음에 열릴 메인 드롭
export function nextMain(now=Date.now()){const h=mainAt(now);return now<h+WIN?{t:h,it:mainItem(h)}:{t:h+MAIN,it:mainItem(h+MAIN)}}
export const isMain=(it,t)=>t%MAIN===0&&mainable(it)&&mainItem(t)===it;
export const dropKey=(it,t)=>it.id+'@'+t;
// 이번 회차 대기 인원(봇 포함). 인기도² 비례
export const crowd=(it,t)=>Math.round(it.pop*it.pop*1.2*(0.85+hs(it.id+'c'+t)*0.3)+20);
export const applicants=(it,t)=>Math.round(crowd(it,t)*(1.6+hs(it.id+'a'+t)*0.5));
export const stockOf=(it,sz)=>Math.max(1,Math.round(it.stock*sizeShare(it,sz)[1]));
export const raffleChance=(it,t,sz)=>{const [d,s]=sizeShare(it,sz);return Math.min(0.6,it.stock*s*12/(applicants(it,t)*d))};
// 사람들의 반응 속도 분포(로그정규, 중앙값 1.8초): 내가 d ms에 눌렀을 때 나보다 먼저 누른 비율
const erf=x=>{const s=Math.sign(x);x=Math.abs(x);const t=1/(1+0.3275911*x);return s*(1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x))};
export const fasterShare=d=>d<=0?0:0.5*(1+erf((Math.log(d/1800))/(0.8*Math.SQRT2)));
// 결제 단계에서 남은 재고가 줄어드는 속도(개/초)
export const drain=(it,sz)=>clamp(stockOf(it,sz)*0.02,0.06,12);
// 보통(mid) 등급: 오픈 러시로 ρ만큼 팔리고, 나머지는 τ 속도로 천천히 줄어든다
export const midRho=it=>0.35+clamp((it.pop-55)/17,0,1)*0.4;
export const midTau=(it,t)=>(10-clamp((it.pop-55)/17,0,1)*6)*MIN*(0.8+hs(it.id+'tau'+t)*0.4);
export function midLeft(it,t,sz,d){const st=stockOf(it,sz);return st*(1-midRho(it)*fasterShare(d))*Math.exp(-Math.max(0,d-20e3)/midTau(it,t))}

// ---------- 취소분 재입고 ----------
// 회차가 끝난 뒤 2~14분 사이에 1~3번, 결제를 못 한 사람들 물량이 30초 동안 다시 풀린다. 30초 전에 예고
export const RS={pre:30e3,len:30e3};
export function restocks(it,t){
  const k=kindOf(it);if(k!=='hot'&&k!=='mid')return [];
  const key=it.id+'R'+t,n=(k==='hot'?1:2)+(hs(key+'n')<0.5?1:0),base=t+winLen(it)+2*MIN,span=12*MIN,L=sizes(it),out=[];
  for(let i=0;i<n;i++){
    const at=Math.floor(base+span*(i+hs(key+'a'+i)*0.7)/n);
    const pct=k==='hot'?0.02+hs(key+'p'+i)*0.02:0.05+hs(key+'p'+i)*0.03,tot=Math.max(1,Math.round(it.stock*pct));
    const q={};
    if(L.length===1)q[L[0]]=tot;
    else{const m=Math.min(L.length,1+Math.floor(hs(key+'m'+i)*3)),pool=L.slice();
      for(let j=0;j<m;j++){const z=pool.splice(Math.floor(hs(key+'z'+i+j)*pool.length),1)[0];q[z]=0}
      const ks=Object.keys(q);for(let j=0;j<tot;j++)q[ks[Math.floor(hs(key+'d'+i+j)*ks.length)]]++;
      for(const z of ks)if(!q[z])delete q[z]}
    // 가상 구매자가 다 채가는 데 걸리는 시간: hot 10~20초, mid 16~28초
    const gone=(k==='hot'?10e3+hs(key+'g'+i)*10e3:16e3+hs(key+'g'+i)*12e3);
    out.push({i,at,end:at+RS.len,pre:at-RS.pre,q,gone,key:dropKey(it,t)+'#'+i});
  }
  return out;
}
// 이 순간 사이즈별 남은 취소분 (가상 구매자 몫을 빼고)
export const rsLeft=(w,sz,now)=>now<w.at?(w.q[sz]||0):Math.max(0,(w.q[sz]||0)*(1-(now-w.at)/w.gone));
// 드롭 카드의 상태: always(상시) · soon · live · rwait(취소분 대기) · pre(곧 풀림) · restock(풀림) · ended
export function phaseOf(it,now=Date.now(),prac){
  const k=kindOf(it);if(k==='low'){const t=openAt(it,now,prac);return {ph:now>=t?'always':'soon',t}}
  const t=openAt(it,now,prac);if(now>=t&&now<t+winLen(it))return {ph:'live',t};
  if(it.mode==='wait'){const t0=lastOpen(it,now,prac),W=restocks(it,t0);
    if(W.length&&now>=t0+winLen(it)&&now<W[W.length-1].end){const w=W.find(x=>now<x.end);
      return {ph:now>=w.at?'restock':now>=w.pre?'pre':'rwait',t:t0,w,end:W[W.length-1].end,next:t}}}
  return {ph:'soon',t};
}

// ---------- 급매 ----------
// 가상 판매자가 시세보다 10~20% 싸게 올린 매물. 1분 30초 칸마다 세 줄(15만 이하 / 15~60만 / 60만 초과)에서 뜨고 1~2분 유지
export const FLS=90e3;
const FLBAND={a:[0,150000],b:[150000,600000],c:[600000,Infinity]},FLP={a:0.85,b:0.75,c:0.55};
const FLPOOL=new Map();
function flPool(st,slot){const k=st+slot;let p=FLPOOL.get(k);if(!p){if(FLPOOL.size>40)FLPOOL.clear();const t=slot*FLS;
  const [lo,hi]=FLBAND[st];p=IT.filter(i=>{if(i.cat==='food')return false;const v=mkt(i,t);return v>lo&&v<=hi});FLPOOL.set(k,p)}return p}
export function flashes(now=Date.now()){
  const out=[],cs=Math.floor(now/FLS);
  for(const st of ['a','b','c'])for(let s=cs-1;s<=cs;s++){const key='fl'+st+s;if(hs(key)>FLP[st])continue;
    const start=s*FLS+Math.floor(hs(key+'s')*FLS*0.4),end=start+60e3+Math.floor(hs(key+'l')*60e3);if(now<start||now>=end)continue;
    const pool=flPool(st,s);if(!pool.length)continue;const it=pool[Math.floor(hs(key+'i')*pool.length)],L=sizes(it);
    const sz=L[Math.floor(hs(key+'z')*L.length)],disc=0.1+hs(key+'d')*0.1,price=rnd(ask(it,start,sz)*(1-disc));
    out.push({key,id:it.id,sz,price,disc,start,end,soldAt:start+(end-start)*(0.6+hs(key+'b')*0.6)});
  }
  return out;
}

// ---------- 랜덤 박스 ----------
// 상자 가격의 최대 4배까지 나온다. 등급별 확률과 가치 범위(상자 가격 대비)는 화면에 그대로 공개
export const BOXES=[{id:'basic',n:'베이직',price:50000},{id:'std',n:'스탠다드',price:200000},{id:'prem',n:'프리미엄',price:600000},{id:'grail',n:'그레일',price:2000000}];
// 기대가치 약 70%: 대부분 손해(커먼·레어), 에픽 이상은 10%로 드물지만 레전드는 2~4배로 크게
export const GRADES=[{id:'common',n:'커먼',p:0.63,lo:0.3,hi:0.6},{id:'rare',n:'레어',p:0.27,lo:0.6,hi:1.0},{id:'epic',n:'에픽',p:0.07,lo:1.2,hi:2.0},{id:'legend',n:'레전드',p:0.03,lo:2.0,hi:4.0}];
export const PITY=30;    // 같은 상자를 30번 열 동안 에픽 이상이 없으면 다음은 에픽 이상 확정
export const SPX=4;      // 이로치 시세 배율
export const SP_DROP=1/300,SP_BOX=1/150;
// 이로치 한정판: 줄 서는 선착순(hot·mid) 회차마다 1/2000 확률로 (사기 전에 보이니 물건이 우연히 이로치가 되는 1/300보다 훨씬 드물게)
// 회차는 그대로 두고, 같은 제품의 '✦ 이로치' 판매가 따로 붙는다. 수량은 사이즈마다 일반 재고의 5%(최소 1개), 오픈 1분 동안만 줄을 선다.
// 선착순 회차가 시간당 약 440번이라 평균 4~5시간에 1번(하루 5번쯤). 회차 시각 해시로 정해 서버·화면이 같다 (연습 회차 제외)
export const SP_ROUND=1/2000,IR_WIN=60e3;
export const spRound=(it,t)=>it.mode==='wait'&&kindOf(it)!=='low'&&hs(it.id+'✦'+t)<SP_ROUND;
export const irStock=(it,sz)=>Math.max(1,Math.round(stockOf(it,sz)*0.05));
export const irKey=(it,t)=>dropKey(it,t)+'✦';
export const boxEV=()=>GRADES.reduce((a,g)=>a+g.p*(g.lo+g.hi)/2,0);

// ---------- 컬렉션 ----------
// 같은 라인(fid)에서 서로 다른 배색 3개를 동시에 가지면 보너스, 배색이 4개 이상인 라인은 전부 모으면 한 번 더
export const FAM={};for(const it of IT)(FAM[it.fid]=FAM[it.fid]||[]).push(it.id);
for(const k of Object.keys(FAM))if(FAM[k].length<3)delete FAM[k];
const r1k=n=>Math.round(n/1000)*1000;
export const colBonus=(fid,lv)=>{const P=FAM[fid].map(id=>BY[id].price).sort((a,b)=>a-b);
  return lv===1?Math.max(20000,r1k(P.slice(0,3).reduce((a,b)=>a+b,0)*0.15)):Math.max(50000,r1k(P.reduce((a,b)=>a+b,0)*0.2))};

// ---------- 공통 계산 ----------
// 보관함 물건 하나의 지금 판매가 (이로치은 ×4, 상한 먹거리는 0)
export function valOf(o,t=Date.now()){const it=BY[o.id];return !it||expired(o,it,t)?0:bid(it,t,o.sz)*(o.x?SPX:1)}
export function worth(S,t=Date.now()){let v=0;for(const o of S.inv)v+=valOf(o,t);return S.coins+v}
export const won=n=>Math.round(n).toLocaleString('ko-KR');
