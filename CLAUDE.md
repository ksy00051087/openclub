# 오픈런 클럽 (가제)

한정판 오픈런·웨이팅·추첨을 가상으로 체험하고, 얻은 물건을 리셀해서 더 비싼 물건을 노리는 웹 게임.
SSAFY 사이드프로젝트 그룹 12월 자체 앱 후보. 12/9(수) 아이디어 발표·투표용 시연이 1차 목표. 팀 시연용 목업.

## 현재 상태 (v0.5, 서버 + 멀티플레이)
빌드 없는 ES 모듈. 브라우저와 Node 서버가 같은 규칙 코드(`js/core.js`, `js/rules.js`)를 쓴다.

```
index.html            앱 화면 뼈대 (탭: 홈 / 발매 / 리셀 샵 / 랭킹 / MY)
css/app.css           스타일 (라이트·다크, 900px 이상이면 탭바가 위로)
js/main.js            화면(UI). 뷰는 morph()로 바뀐 부분만 고친다 (통째로 innerHTML 갈면 클릭이 씹힘)
js/engine.js          LocalEngine(오프라인, localStorage `openrun-v2`) / RemoteEngine(서버, fetch+SSE)
js/rules.js           게임 규칙: 출석, 연습 드롭, 선착순 입장·결제, 추첨 응모·정산, 리셀 구매·판매
js/core.js            카탈로그 조립, 사이즈, 시세 mkt(), 드롭 일정 openAt(), 경쟁 모델
js/art.js             SVG 그림 190여 종 (그림종류 → SH[...])
js/data/*.js          품목 데이터 (kicks / wear / tech / life)
server/server.js      Node 24 서버: 정적 파일 + /api/* + SSE, node:sqlite (data/openrun.db)
test/*.test.js        npm test (규칙 단위 + API 통합)
config.js             window.OPENRUN_SERVER = 배포한 서버 주소 (GitHub Pages에서 쓸 때)
app.html              index.html로 넘겨주는 예전 링크용
demo.html             발표용 아이폰 프레임 (index.html을 iframe)
```

## 실행
- 서버(멀티플레이): `npm start` → http://localhost:8787 (Node 22.13+). 데이터는 `data/` (git 제외)
- 오프라인만: `python -m http.server 5173` → 서버가 없으면 자동으로 오프라인 모드
- 서버 고르기: `?server=URL` > localStorage `openrun-v2-server` > `config.js` > 같은 출처
- 테스트: `npm test`

## 카탈로그
- 605개 품목, 12 카테고리 × 세부 카테고리(`CATS[k].s`), 브랜드 180여 개
- 한 줄 = 제품군: `[fid,cat,sub,브랜드,라인,그림,정가,'wait'|'raffle',인기도,수량,메모,추정여부,[배색...]]`
  - 배색: `[이름,모델번호,'색1 색2…',인기보정,리셀배율rs,정가덮어쓰기,그림덮어쓰기]` → id는 `fid+(번호)`

## 핵심 규칙
- 드롭: 품목마다 120분 주기, 해시로 정한 분에 오픈. 선착순 입장창 1분, 추첨 응모 10분 → 2분 뒤 발표. 연습 = 5초 뒤 나만의 회차
- 선착순: 반응 속도(로그정규 분포, 중앙값 1.8초)로 내 앞 인원 결정 → 대기열 → 보안문자 → 15초 안에 결제. 차례가 와도 재고는 계속 줄어든다. 오픈 전 연타하면 매크로 의심 2.5초 차단
  - 서버: 같은 회차·사이즈의 실제 플레이어는 먼저 누른 사람이 항상 앞 번호(`minPos`), 실제 구매 수만큼 재고 차감
- 추첨: 여러 개 동시 응모 가능. 당첨 시 결제할 포인트를 응모 중 금액까지 합쳐 확인. 발표는 서버 타이머(1초)가 정산 → SSE로 결과
- 시세: 정가 × 프리미엄 × 저주파 노이즈(5일/1일/4시간/90분) × 이슈 이벤트(6시간 창 12%). 20초 버킷 고정. 5분 간격 방향 전환 ~8%, 1시간 ~32% (지그재그 없이 랜덤하게 흐름)
- 판매 정산가 = 시세 × 0.94. 먹거리는 3시간 뒤 가치 0. 시작 300,000P, 출석 +100,000P/일(한국 날짜)

## 배포
- 운영 중: https://openrun-club.onrender.com (Render 무료, 15분 미사용 시 잠들고 첫 접속에 30~60초 깨어남)
- 서버: `Dockerfile` 또는 `render.yaml`(Render 무료 — 디스크 없음, 재배포 시 데이터 초기화). 배포 후 `config.js`에 주소를 넣으면 GitHub Pages 화면도 서버에 붙는다
- 계정 만들기·로그인은 사용자가 직접

## 다음 후보
1. 물물교환 (아이템 ↔ 아이템)
2. 결과 카드 공유 이미지
3. Vue 3 + Vite 구조화 (필요해지면)

## 원칙
- 돈 받지 않음. 교환은 물물교환만.
- 실제 브랜드명은 팀 시연용 목업으로만 사용. 공개 출시 시 패러디 이름으로 교체.
