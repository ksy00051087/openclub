// 공용 핵심 로직: 카탈로그, 시세, 드롭 일정, 사이즈.
// DOM을 쓰지 않으므로 브라우저와 서버(node)가 같은 파일을 import 한다.
import kicks from './data/kicks.js';
import wear from './data/wear.js';
import tech from './data/tech.js';
import life from './data/life.js';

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
for(const [fid,cat,sub,br,line,k,price,mode,pop,stock,note,est,cws] of [...kicks,...wear,...tech,...life]){
  cws.forEach((c,j)=>{const [nm,model,col,pa=0,rs=0,pr=0,ak]=c,p=clamp(pop+pa,5,100);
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
export const WIN=60e3;        // 선착순 입장 창 1분
export const RWIN=10*MIN;     // 응모 접수 10분
export const ANN=2*MIN;       // 응모 마감 2분 뒤 발표
export const PAYWIN=15e3;     // 차례가 오면 15초 안에 결제
export const offs=it=>Math.floor(hs(it.id+'o')*120)*MIN;
export const winLen=it=>it.mode==='raffle'?RWIN:WIN;
// 현재 열려 있거나 다음에 열릴 회차의 시작 시각
export function openAt(it,now=Date.now(),prac){
  const L=winLen(it);if(prac&&now<prac+L)return prac;
  const o=offs(it);let t=o+Math.floor((now-o)/CY)*CY;if(now-t>=L)t+=CY;return t;
}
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

// ---------- 공통 계산 ----------
export function worth(S,t=Date.now()){let v=0;for(const o of S.inv){const it=BY[o.id];if(it&&!expired(o,it,t))v+=bid(it,t,o.sz)}return S.coins+v}
export const won=n=>Math.round(n).toLocaleString('ko-KR');
