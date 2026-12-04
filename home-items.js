/* =============================================================
   VERSUS — 마이타운(홈) 건물 도감 + 계산 (한 곳에서 관리)
   -------------------------------------------------------------
   건물은 세 갈래다.
     · 생활용(life)  : 배당 보너스만 준다. 집·마당·응원석·라운지.
     · 돈벌이용(money): 배당 보너스 + 하루 수입. 농구장·축구장·상가·체육관·중계 부스.
     · 꾸미기용(decor): 수입·버프 없이 자리만 차지한다. 공원·분수·조명탑·꽃밭·벤치.
       (단계 없음 — Lv1 하나. 수확·업그레이드 대상이 아니다.)
   단계는 셋(Lv1~3)이고, 올릴수록 배당 보너스(와 수입)가 커진다.

   ★ 땅은 6칸 × 8칸 격자다. 칸에 용도는 없고, 건물마다 차지하는 칸 수(footprint)만 다르다.
     집 1×1 · 마당/응원석 2×1 · 상가/중계부스 1×2 · 라운지/농구장/축구장/체육관/공원 2×2 ·
     분수/조명탑/꽃밭/벤치 1×1. 같은 건물을 여러 채 지어도 된다(개수 제한 없음).
     화면 위치(%)는 cellRect(gx, gy, fw, fh) 한 곳에서만 만든다 — 무대는 5:6 세로 판.

   ★ firestore.rules 의 buildingPrice / buildingIncome / buildingBuff 와 값이 정확히 같아야 한다.
     포인트 차감·단계·수입은 서버(규칙)가 다시 검사하므로, 한쪽만 고치면
     짓기·올리기·수확이 permission-denied 로 막힌다(tools/test_home.py 가 대조한다).

   buff 는 **천분율(permille)** 정수다. 3 = +0.3%, 61 = +6.1%.
   (규칙은 정수만 다루므로 소수 대신 천분율로 적는다. 화면은 buff/10 을 소수 한 자리로.)

   수입은 '하루(24시간) 블록'으로만 쌓인다. 마지막 수확(지은) 시각에서 지난 시간으로
   몇 일치인지 세고, 최대 3일치까지 한 번에 받는다(그 뒤는 사라진다 — 자주 들어오는 게 이득).

   문서 (users/{uid}/buildings/{autoId}) — 건물 한 채 = 문서 하나(같은 종류 여러 채 가능)
     { type, gx, gy, fw, fh, level, yield, buff, builtAt, lastYieldAt, upgradedAt? }
     · type    건물 도감의 id ('house', 'court' …)
     · gx, gy  격자에서 차지하는 왼쪽 위 칸(0부터). gx 0~5, gy 0~7(뒤가 0, 앞이 7)
     · fw, fh  차지하는 칸 수(도감 FOOT 과 같아야 한다)
     · yield   지금 단계의 하루 수입(P, 생활용·꾸미기용은 0)
     · buff    지금 단계의 배당 보너스(천분율)
     · lastYieldAt  마지막 수확 시각(지을 때 builtAt 과 같이 찍는다)
     예전 문서(id=종류, slot=자리)는 읽을 때 type=id, gx/gy=legacyCell(slot) 로 승격한다.

   window.VERSUS_HOME
     .buildings        건물 도감(BUILDINGS)
     .life / .money / .decor / .special  갈래별 목록
     .byId(id) · .levelsOf(id) · .step(id, level)
     .priceOf / .incomeOf / .buffOf(id, level)   (buffOf(id,level) = 그 건물 하나의 천분율)
     .maxLevelOf(id) · .nextOf(id, level) · .paybackDays(id, level)
     .buffTotal(list)  내 건물 전체의 배당 보너스 합(천분율)
     .footprint(id)    { w, h } 칸 수 — 화면은 .cellRect() 로 %
     .cellRect(gx,gy,fw,fh) { left, bottom, width, height } 무대 %
     .cellAt(px,py)    무대 % → 칸 { gx, gy }
     .legacyCell(slot) 예전 자리 번호 → { gx, gy }
     .claimDays(b, now?)   지금 받을 수 있는 일수(0~3)
     .claimAmount(b, now?) 그 일수만큼의 포인트
     .summary(list, now?)  { count, perDay, ready, nextAt, buff }
     .GRID             { cols, rows }
     .CLAIM_MAX_DAYS   3
     .CLAIM_MS         24시간
   ============================================================= */
(function () {
  'use strict';

  var CLAIM_MS = 24 * 60 * 60 * 1000;
  var CLAIM_MAX_DAYS = 3;
  var MAX_LEVEL = 3;

  /* ── 격자 ───────────────────────────────────────────────────
     6칸 × 8칸. 무대(5:6 세로 판)에서 땅이 차지하는 곳에만 놓는다.
       GRID.padX  좌우 여백(%) · GRID.bottom  땅의 아래(%) · GRID.height  땅의 높이(%)
     gy 는 뒤(0)에서 앞(7)으로 간다. 건물 그림은 footprint 의 '앞쪽 아래'에 선다. */
  var GRID = { cols: 6, rows: 8, padX: 2.5, bottom: 2, height: 49 };

  /* 건물이 차지하는 칸 수 — 가로 × 세로 */
  var FOOT = {
    house: [1, 1], yard: [2, 1], stand: [2, 1], lounge: [2, 2],
    court: [2, 2], field: [2, 2], shop: [1, 2], gym: [2, 2], booth: [1, 2], train: [2, 2],
    park: [2, 2], fountain: [1, 1], light: [1, 1], flower: [1, 1], bench: [1, 1], trophy: [2, 2]
  };

  /* ── 건물 도감 ───────────────────────────────────────────────
     kind: life | money — 짓기 시트의 두 탭.
     kindName 은 화면에 쓰는 이름(생활용 / 돈벌이용).
     levels[i] = { name, price, income, buff, note }
       price  : 그 단계로 올리는 비용(Lv1=짓는 값, Lv2·Lv3=업그레이드 값)
       income : 그 단계의 하루 수입(P) — 생활용은 0
       buff   : 그 단계의 배당 보너스(천분율) */
  var BUILDINGS = [
    {
      id: 'house', kind: 'life', tag: '주거', emoji: '🏠', name: '집',
      blurb: '내가 사는 집. 단계가 오르면 공터의 얼굴이 되고, 응원 열기도 올라갑니다.',
      levels: [
        { name: '판잣집', price: 154000, income: 0, buff: 4, note: '비바람을 겨우 막는 판잣집. 그래도 내 집.' },
        { name: '벽돌집', price: 460000, income: 0, buff: 8, note: '벽돌을 올리고 창문 두 개. 손님이 놀러 옵니다.' },
        { name: '기와집', price: 1230000, income: 0, buff: 14, note: '기와지붕에 마당까지. 공터의 자랑거리.' }
      ]
    },
    {
      id: 'yard', kind: 'life', tag: '생활', emoji: '🌿', name: '마당',
      blurb: '경기 전에 사람들이 모이는 마당. 꾸밀수록 응원 분위기가 좋아집니다.',
      levels: [
        { name: '텃밭', price: 110000, income: 0, buff: 3, note: '상추 몇 포기 심은 작은 텃밭.' },
        { name: '잔디마당', price: 300000, income: 0, buff: 6, note: '돗자리 펴고 앉을 잔디마당. 파라솔 하나.' },
        { name: '연못 정원', price: 800000, income: 0, buff: 10, note: '연못과 조명. 경기 전 사진 찍는 자리.' }
      ]
    },
    {
      id: 'stand', kind: 'life', tag: '응원', emoji: '📣', name: '응원석',
      blurb: '내 구장을 찾은 사람들이 앉는 응원석. 배당 보너스가 가장 크게 붙습니다.',
      levels: [
        { name: '깃발 응원석', price: 210000, income: 0, buff: 5, note: '깃발 몇 개 꽂은 작은 응원석.' },
        { name: '북 응원석', price: 620000, income: 0, buff: 10, note: '북과 응원가가 있는 응원석.' },
        { name: '서포터즈 스탠드', price: 1540000, income: 0, buff: 16, note: '유니폼 입은 서포터즈가 가득한 스탠드.' }
      ]
    },
    {
      id: 'lounge', kind: 'life', tag: '휴게', emoji: '☕', name: '라운지',
      blurb: '경기 전후로 사람들이 머무는 자리. 좋은 라운지일수록 내 이름이 퍼집니다.',
      levels: [
        { name: '벤치 라운지', price: 310000, income: 0, buff: 6, note: '벤치와 파라솔뿐인 작은 쉼터.' },
        { name: '카페 라운지', price: 880000, income: 0, buff: 12, note: '커피와 전광판이 있는 카페 라운지.' },
        { name: 'VIP 라운지', price: 2090000, income: 0, buff: 20, note: '유리창 너머로 코트가 보이는 VIP 라운지.' }
      ]
    },
    {
      id: 'court', kind: 'money', tag: '구장', emoji: '🏀', name: '농구장',
      blurb: '작은 야외 농구장에서 홈구장까지. 구장 성장 루트의 본선입니다.',
      levels: [
        { name: '작은 야외 농구장', price: 120000, income: 68000, buff: 10, note: '골대 하나, 아스팔트 반 장. 동네 애들이 모입니다.' },
        { name: '중형 농구장', price: 310000, income: 170000, buff: 16, note: '골대 둘·관중석 몇 줄. 주말엔 3on3가 열립니다.' },
        { name: '홈구장', price: 820000, income: 440000, buff: 24, note: '조명탑에 스코어보드까지. 내 팀의 홈.' }
      ]
    },
    {
      id: 'field', kind: 'money', tag: '구장', emoji: '⚽', name: '축구장',
      blurb: '풋살장부터 홈 스타디움까지. 관중이 많이 모이는 구장입니다.',
      levels: [
        { name: '작은 풋살장', price: 130000, income: 74000, buff: 10, note: '잔디 한 장, 골대 두 개. 풋살하기 딱.' },
        { name: '중형 축구장', price: 340000, income: 185000, buff: 16, note: '라인을 긋고 관중석을 붙였습니다.' },
        { name: '홈 스타디움', price: 900000, income: 480000, buff: 24, note: '조명·전광판·응원석. 홈 경기가 열립니다.' }
      ]
    },
    {
      id: 'shop', kind: 'money', tag: '상가', emoji: '🏪', name: '상가',
      blurb: '경기 보러 온 사람들이 들르는 가게. 하루 수입이 꾸준합니다.',
      levels: [
        { name: '매점', price: 90000, income: 50000, buff: 5, note: '음료와 과자만 파는 작은 매점.' },
        { name: '스포츠숍', price: 235000, income: 125000, buff: 8, note: '유니폼·공·양말까지 갖춘 스포츠숍.' },
        { name: '대형 마트', price: 620000, income: 320000, buff: 12, note: '공터 앞을 밝히는 큰 마트. 셔틀까지.' }
      ]
    },
    {
      id: 'gym', kind: 'money', tag: '시설', emoji: '🏋️', name: '체육관',
      blurb: '비가 와도 경기하는 실내 체육관. 비싼 만큼 수입도 큽니다.',
      levels: [
        { name: '동네 체육관', price: 190000, income: 108000, buff: 8, note: '마룻바닥 한 면. 배구·농구 다 됩니다.' },
        { name: '실내 체육관', price: 490000, income: 265000, buff: 14, note: '관중석과 라커룸을 갖췄습니다.' },
        { name: '종합 체육관', price: 1300000, income: 690000, buff: 20, note: '여러 경기를 동시에. 공터의 랜드마크.' }
      ]
    },
    {
      id: 'booth', kind: 'money', tag: '시설', emoji: '📡', name: '중계 부스',
      blurb: '내 구장 경기를 중계하는 부스. 수입이 가장 빨리 붙습니다.',
      levels: [
        { name: '중계 부스', price: 150000, income: 85000, buff: 5, note: '카메라 한 대로 내 구장을 중계합니다.' },
        { name: '해설 부스', price: 390000, income: 210000, buff: 8, note: '해설까지 붙은 2인 중계 부스.' },
        { name: 'VERSUS 스튜디오', price: 1050000, income: 550000, buff: 12, note: '공터 경기가 전국에 나갑니다.' }
      ]
    },
    /* ── 훈련장 ────────────────────────────────────────────────
       캐릭터를 훈련해 베팅 배당을 올리는 시설. 건물 단계(1~3)는 시설 크기이고,
       훈련 단계(users.train, 1~20)는 따로 올린다 — 1단계당 +0.5%, 최대 +10%(별합산). */
    {
      id: 'train', kind: 'life', tag: '훈련', emoji: '🏋️‍♂️', name: '훈련장',
      blurb: '캐릭터를 훈련시키는 곳. 훈련 단계가 오를수록 내 베팅 배당이 올라갑니다.',
      levels: [
        { name: '동네 훈련장', price: 180000, income: 0, buff: 4, note: '철봉과 매트뿐인 작은 훈련장.' },
        { name: '실내 훈련장', price: 480000, income: 0, buff: 8, note: '러닝머신과 웨이트가 들어왔습니다.' },
        { name: '종합 훈련 센터', price: 1200000, income: 0, buff: 12, note: '코치와 회복실까지. 캐릭터가 확실히 달라집니다.' }
      ]
    },
    /* ── 트로피룸 ─────────────────────────────────────────────
       점령한 리그와 명예를 전시하는 방. 수입·배당은 없고 단계도 없다. */
    {
      id: 'trophy', kind: 'special', tag: '전시', emoji: '🏆', name: '트로피룸',
      blurb: '내가 점령한 리그와 지난 기록을 모아 두는 방. 안을 열면 트로피가 보입니다.',
      levels: [
        { name: '트로피룸', price: 96000, income: 0, buff: 0, note: '유리장에 트로피를 모아 두는 방.' }
      ]
    },
    /* ── 꾸미기형 ────────────────────────────────────────────
       수입도 배당 보너스도 없다. 마이타운을 내 것처럼 꾸미는 값만 한다.
       단계는 없고(Lv1 하나), 수확·업그레이드 대상이 아니다. 가격은 집(154,000P)의 1/3~1/2. */
    {
      id: 'park', kind: 'decor', tag: '꾸미기', emoji: '🌳', name: '공원',
      blurb: '나무와 산책로가 있는 공원. 수입은 없지만 마이타운이 넓어 보입니다.',
      levels: [
        { name: '공원', price: 76000, income: 0, buff: 0, note: '나무 몇 그루와 산책로. 쉬어 가는 자리.' }
      ]
    },
    {
      id: 'fountain', kind: 'decor', tag: '꾸미기', emoji: '⛲', name: '분수',
      blurb: '가운데서 물이 솟는 분수. 가까이 가면 시원합니다.',
      levels: [
        { name: '분수', price: 60000, income: 0, buff: 0, note: '둥근 수반에 물줄기 하나.' }
      ]
    },
    {
      id: 'light', kind: 'decor', tag: '꾸미기', emoji: '🔦', name: '조명탑',
      blurb: '밤에 마이타운을 밝히는 조명탑.',
      levels: [
        { name: '조명탑', price: 66000, income: 0, buff: 0, note: '기둥 위에 등 네 개. 밤에 환합니다.' }
      ]
    },
    {
      id: 'flower', kind: 'decor', tag: '꾸미기', emoji: '🌷', name: '꽃밭',
      blurb: '작은 꽃밭 하나. 색을 입히는 값만 합니다.',
      levels: [
        { name: '꽃밭', price: 54000, income: 0, buff: 0, note: '울타리 친 꽃밭 한 칸.' }
      ]
    },
    {
      id: 'bench', kind: 'decor', tag: '꾸미기', emoji: '🪑', name: '벤치',
      blurb: '경기 보러 온 사람이 앉는 벤치. 제일 싼 꾸미기.',
      levels: [
        { name: '벤치', price: 52000, income: 0, buff: 0, note: '나무 벤치 하나와 가로등.' }
      ]
    }
  ];

  /* ── 격자 계산 (화면 % 는 여기서만) ──────────────────────── */
  function footprint(id) {
    var f = FOOT[id];
    return f ? { w: f[0], h: f[1] } : { w: 1, h: 1 };
  }
  var cellW = (100 - GRID.padX * 2) / GRID.cols;      // 칸 하나의 폭(%)
  var cellH = GRID.height / GRID.rows;                // 칸 하나의 높이(%)

  /* gx, gy, fw, fh → 무대 안 위치(%, left/bottom 은 무대 왼쪽·아래 기준) */
  function cellRect(gx, gy, fw, fh) {
    var w = Math.max(1, Math.min(GRID.cols, fw == null ? 1 : fw));
    var h = Math.max(1, Math.min(GRID.rows, fh == null ? 1 : fh));
    var x = Math.max(0, Math.min(GRID.cols - w, gx == null ? 0 : gx));
    var y = Math.max(0, Math.min(GRID.rows - h, gy == null ? 0 : gy));
    return {
      left: GRID.padX + x * cellW,
      width: w * cellW,
      bottom: GRID.bottom + (GRID.rows - y - h) * cellH,
      height: h * cellH
    };
  }

  /* 무대 안 지점(%) → 칸 번호. 빈 땅을 눌렀을 때 어느 칸인지 찾는 데 쓴다. */
  function cellAt(px, py) {
    var x = Math.floor((px - GRID.padX) / cellW);
    var y = GRID.rows - 1 - Math.floor((py - GRID.bottom) / cellH);
    if (x < 0 || x >= GRID.cols || y < 0 || y >= GRID.rows) return null;
    return { gx: x, gy: y };
  }

  /* 예전 자리 번호(0~8) → 칸. 2×2 블록 아홉 자리로 펼친 뒤 footprint 에 맞게 당긴다.
     (예전 문서는 slot 만 가지고 있다 — 읽을 때 이 값으로 자리를 잡아 준다.) */
  function legacyCell(slot) {
    var s = Number(slot) | 0;
    if (s < 0 || s > 8) s = 0;
    return { gx: (s % 3) * 2, gy: Math.floor(s / 3) * 2 };
  }

  /* 칸 안에 들어가는지 */
  function fits(gx, gy, fw, fh) {
    return gx >= 0 && gy >= 0 && gx + fw <= GRID.cols && gy + fh <= GRID.rows;
  }

  /* 칸 범위 안으로 밀어 넣기(넘치면 당긴다) */
  function clampCell(gx, gy, fw, fh) {
    return {
      gx: Math.max(0, Math.min(GRID.cols - fw, Number(gx) || 0)),
      gy: Math.max(0, Math.min(GRID.rows - fh, Number(gy) || 0))
    };
  }

  /* 두 footprint 가 칸을 나눠 쓰는지 */
  function overlap(a, b) {
    return a.gx < b.gx + b.fw && b.gx < a.gx + a.fw &&
           a.gy < b.gy + b.fh && b.gy < a.gy + a.fh;
  }

  /* ── 훈련 ─────────────────────────────────────────────────
     훈련장을 지으면 캐릭터를 훈련할 수 있다. 1단계 +0.5%(5‰) · 최대 20단계 +10%(100‰).
     비용은 오를 단계로 정한다: 5,000 + 5,000×단계 (1단계 10,000P … 20단계 105,000P).
     ★ firestore.rules 의 trainPrice·matchingTrain 과 값이 같아야 한다. */
  var TRAIN_MAX = 20, TRAIN_PERMILLE = 5;
  function trainPrice(level) {
    var n = Math.max(1, Math.min(TRAIN_MAX, Number(level) || 1));
    return 5000 + 5000 * n;
  }
  function trainPct(level) {
    var n = Math.max(0, Math.min(TRAIN_MAX, Number(level) || 0));
    return n * TRAIN_PERMILLE;
  }

  var byIdMap = {};
  BUILDINGS.forEach(function (b) { byIdMap[b.id] = b; });

  function byId(id) { return byIdMap[id] || null; }
  function list(kind) { return kind ? BUILDINGS.filter(function (b) { return b.kind === kind; }) : BUILDINGS; }
  function levelsOf(id) { var b = byId(id); return b ? b.levels : []; }
  function maxLevelOf(id) { var b = byId(id); return b ? b.levels.length : 0; }
  function maxLevel() { return MAX_LEVEL; }
  function step(id, level) { return levelsOf(id)[Number(level) - 1] || null; }
  function priceOf(id, level) { var s = step(id, level); return s ? s.price : 0; }
  function incomeOf(id, level) { var s = step(id, level); return s ? s.income : 0; }
  function buffOf(id, level) { var s = step(id, level); return s ? s.buff : 0; }
  function levelName(id, level) { var s = step(id, level); return s ? s.name : ''; }
  function nextOf(id, level) {
    var n = Number(level) + 1;
    return n > maxLevelOf(id) ? null : step(id, n);
  }

  /* 배당 보너스 합 — list 는 [{ id, buff }] 또는 [{ id, level }]. 천분율 정수. */
  function buffTotal(items) {
    var out = 0;
    (items || []).forEach(function (b) {
      if (!b) return;
      out += (b.buff != null) ? Number(b.buff) || 0 : buffOf(b.id, b.level);
    });
    return out;
  }

  function atMs(v) {
    if (v == null) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'string') return Date.parse(v) || 0;
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.getTime === 'function') return v.getTime();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
    return 0;
  }
  /* 지금 받을 수 있는 일수 — 수입이 있는 건물만. 0~3 */
  function claimDays(b, now) {
    if (!b) return 0;
    var yieldP = (b.yield != null) ? Number(b.yield) || 0 : incomeOf(b.id, b.level);
    if (!yieldP) return 0;
    var t = atMs(now == null ? Date.now() : now);
    var from = atMs(b.lastYieldAt) || atMs(b.builtAt);
    if (!from) return CLAIM_MAX_DAYS;       // 시각을 못 읽으면 최대치로(서버가 다시 막는다)
    var days = Math.floor((t - from) / CLAIM_MS);
    if (days < 0) days = 0;
    return Math.min(CLAIM_MAX_DAYS, days);
  }
  function claimAmount(b, now) {
    var d = claimDays(b, now);
    var yieldP = (b && b.yield != null) ? Number(b.yield) || 0 : 0;
    return d * yieldP;
  }
  function readyAt(b) {
    var yieldP = (b && b.yield != null) ? Number(b.yield) || 0 : incomeOf(b && b.id, b && b.level);
    if (!yieldP) return 0;
    var from = atMs(b.lastYieldAt) || atMs(b.builtAt);
    return from ? from + CLAIM_MS : 0;
  }
  function paybackDays(id, level) {
    var p = priceOf(id, level), inc = incomeOf(id, level);
    return inc > 0 ? Math.round((p / inc) * 10) / 10 : 0;
  }
  function summary(buildings, now) {
    var list2 = buildings || [];
    var perDay = 0, ready = 0, nextAt = 0, buff = 0;
    list2.forEach(function (b) {
      var inc = (b.yield != null) ? Number(b.yield) || 0 : incomeOf(b.id, b.level);
      perDay += inc;
      buff += (b.buff != null) ? Number(b.buff) || 0 : buffOf(b.id, b.level);
      if (inc > 0) {
        var d = claimDays(b, now);
        if (d > 0) ready += d * inc;
        else {
          var at = readyAt(b);
          if (at && (!nextAt || at < nextAt)) nextAt = at;
        }
      }
    });
    return { count: list2.length, perDay: perDay, ready: ready, nextAt: nextAt, buff: buff };
  }

  /* ── 마일스톤 ───────────────────────────────────────────────
     보유 포인트(잔액) 기준. 도달하면 축하 연출 + 칭호가 붙고, 1억은 공터에 동상이 선다.
     reached 는 '이미 도달한 가장 높은 단계', next 는 '다음 단계'. */
  var MILESTONES = [
    { v: 100000, key: 'm100k', name: '10만 클럽', mark: '🌟' },
    { v: 1000000, key: 'm1m', name: '100만 클럽', mark: '💎' },
    { v: 10000000, key: 'm10m', name: '1,000만 클럽', mark: '👑' },
    { v: 100000000, key: 'm100m', name: '1억 클럽', mark: '🏆' }
  ];
  function reachedMilestone(points) {
    var p = Number(points) || 0, out = null;
    MILESTONES.forEach(function (m) { if (p >= m.v) out = m; });
    return out;
  }
  function nextMilestone(points) {
    var p = Number(points) || 0;
    for (var i = 0; i < MILESTONES.length; i++) if (p < MILESTONES[i].v) return MILESTONES[i];
    return null;
  }

  window.VERSUS_HOME = {
    buildings: BUILDINGS,
    life: list('life'),
    money: list('money'),
    decor: list('decor'),
    special: list('special'),
    byId: byId,
    list: list,
    levelsOf: levelsOf,
    step: step,
    maxLevel: maxLevel,
    maxLevelOf: maxLevelOf,
    priceOf: priceOf,
    incomeOf: incomeOf,
    buffOf: buffOf,
    levelName: levelName,
    nextOf: nextOf,
    footprint: footprint,
    cellRect: cellRect,
    cellAt: cellAt,
    legacyCell: legacyCell,
    fits: fits,
    clampCell: clampCell,
    overlap: overlap,
    buffTotal: buffTotal,
    claimDays: claimDays,
    claimAmount: claimAmount,
    readyAt: readyAt,
    paybackDays: paybackDays,
    summary: summary,
    atMs: atMs,
    GRID: GRID,
    FOOT: FOOT,
    MAX_LEVEL: MAX_LEVEL,
    TRAIN_MAX: TRAIN_MAX,
    TRAIN_PERMILLE: TRAIN_PERMILLE,
    trainPrice: trainPrice,
    trainPct: trainPct,
    CLAIM_MAX_DAYS: CLAIM_MAX_DAYS,
    CLAIM_MS: CLAIM_MS,
    MILESTONES: MILESTONES,
    reachedMilestone: reachedMilestone,
    nextMilestone: nextMilestone,
    KIND_NAME: { life: '생활용', money: '돈벌이용', decor: '꾸미기', special: '특수' }
  };
})();
