/* =============================================================
   VERSUS — 공터(홈) 건물 도감 + 계산 (한 곳에서 관리)
   -------------------------------------------------------------
   산도가 그린 '구장 성장 루트'의 첫 판. 공터에 짓는 건물 여섯 종과
   단계별 가격·일 수익을 여기 한 곳에 적는다.

   ★ firestore.rules 의 buildingPrice / buildingIncome 과 값이 정확히 같아야 한다.
     포인트 차감·단계·수익은 서버(규칙)가 다시 검사하므로, 한쪽만 고치면
     구매·업그레이드가 permission-denied 로 막힌다(tools/test_home.py 가 대조한다).

   문서 (users/{uid}/buildings/{id}) — 건물 한 채 = 문서 하나, id 가 문서 id
     { id, slot, level, yield, builtAt, lastYieldAt?, upgradedAt? }
     · level   1~3 (도감의 levels 순서)
     · yield   지금 단계의 하루 수익(규칙이 도감 값과 대조)
     · lastYieldAt  마지막 수확 시각 — 24시간마다 한 번 수익을 받는다

   window.VERSUS_HOME
     .buildings        건물 도감(BUILDINGS)
     .byId(id)         건물 한 채
     .levelsOf(id)     단계 배열
     .step(id, level)  그 단계 { name, price, income, note }
     .maxLevel(id)     3
     .priceOf(id, level) / .incomeOf(id, level)
     .levelName(id, level)
     .nextOf(id, level)  다음 단계(없으면 null)
     .totalIncome(list)  [{id,level}] 의 하루 수익 합
     .claimReady(b, now?)  수확할 수 있는지
     .readyAt(b)        다음 수확 시각(ms) — 받은 적 없으면 0
     .paybackDays(id, level)  그 단계 진입 비용 ÷ 하루 수익
     .CLAIM_MS         수확 주기(24시간)
     .MAX_LEVEL        3
   ============================================================= */
(function () {
  'use strict';

  var CLAIM_MS = 24 * 60 * 60 * 1000;   // 수확 주기 — firestore.rules 의 duration.value(24, 'h') 와 같다
  var MAX_LEVEL = 3;

  /* ── 건물 도감 ───────────────────────────────────────────────
     slot 은 공터 위 자리(0~5). 앞줄·뒷줄 배치는 home.css 가 정한다.
     price 는 '그 단계로 올리는 비용' — Lv1 은 짓는 값, Lv2·Lv3 은 업그레이드 값.
     income 은 그 단계의 하루 수익(P). 회수 기간 = price ÷ income (5~9일). */
  var BUILDINGS = [
    {
      id: 'house', slot: 0, kind: '주거', emoji: '🏠', name: '집',
      blurb: '공터에 제일 먼저 세우는 내 집. 단계가 오르면 사는 맛이 납니다.',
      levels: [
        { name: '판잣집', price: 3000, income: 600, note: '비바람을 겨우 막는 작은 판잣집.' },
        { name: '벽돌집', price: 10000, income: 1700, note: '벽돌을 올려 창문 두 개가 반짝입니다.' },
        { name: '기와집', price: 35000, income: 5000, note: '기와지붕·마당. 공터의 얼굴이 됩니다.' }
      ]
    },
    {
      id: 'shop', slot: 1, kind: '시설', emoji: '🏪', name: '가게',
      blurb: '경기 보러 온 사람들이 들르는 가게. 하루 수익이 꾸준합니다.',
      levels: [
        { name: '매점', price: 4000, income: 700, note: '음료와 과자만 파는 작은 매점.' },
        { name: '스포츠숍', price: 13000, income: 2000, note: '유니폼·공·양말까지 갖춘 스포츠숍.' },
        { name: '대형 마트', price: 45000, income: 6000, note: '공터 앞을 밝히는 큰 마트. 셔틀까지.' }
      ]
    },
    {
      id: 'court', slot: 2, kind: '구장', emoji: '🏀', name: '농구장',
      blurb: '작은 야외 농구장에서 시작해 홈구장까지. 구장 성장 루트의 본선입니다.',
      levels: [
        { name: '작은 야외 농구장', price: 5000, income: 900, note: '골대 하나, 아스팔트 반 장. 동네 애들이 모입니다.' },
        { name: '중형 농구장', price: 18000, income: 2700, note: '골대 둘·관중석 몇 줄. 주말엔 3on3가 열립니다.' },
        { name: '홈구장', price: 65000, income: 8000, note: '조명탑에 스코어보드까지. 내 팀의 홈.' }
      ]
    },
    {
      id: 'field', slot: 3, kind: '구장', emoji: '⚽', name: '축구장',
      blurb: '풋살장부터 홈 스타디움까지. 관중이 많이 모이는 구장입니다.',
      levels: [
        { name: '작은 풋살장', price: 6000, income: 1000, note: '잔디 한 장, 골대 두 개. 풋살하기 딱.' },
        { name: '중형 축구장', price: 22000, income: 3100, note: '라인을 긋고 관중석을 붙였습니다.' },
        { name: '홈 스타디움', price: 80000, income: 9000, note: '조명·전광판·응원석. 홈 경기가 열립니다.' }
      ]
    },
    {
      id: 'gym', slot: 4, kind: '시설', emoji: '🏋️', name: '체육관',
      blurb: '비가 와도 경기하는 실내 체육관. 비싼 만큼 수익도 큽니다.',
      levels: [
        { name: '동네 체육관', price: 12000, income: 1900, note: '마룻바닥 한 면. 배구·농구 다 됩니다.' },
        { name: '실내 체육관', price: 30000, income: 4200, note: '관중석과 라커룸을 갖췄습니다.' },
        { name: '종합 체육관', price: 90000, income: 10000, note: '여러 경기를 동시에. 공터의 랜드마크.' }
      ]
    },
    {
      id: 'booth', slot: 5, kind: '시설', emoji: '📡', name: '중계 부스',
      blurb: '내 구장 경기를 중계하는 부스. 수익이 가장 빨리 붙습니다.',
      levels: [
        { name: '중계 부스', price: 8000, income: 1300, note: '카메라 한 대로 내 구장을 중계합니다.' },
        { name: '해설 부스', price: 20000, income: 2800, note: '해설까지 붙은 2인 중계 부스.' },
        { name: 'VERSUS 스튜디오', price: 55000, income: 7000, note: '공터 경기가 전국에 나갑니다.' }
      ]
    }
  ];

  var byIdMap = {};
  BUILDINGS.forEach(function (b) { byIdMap[b.id] = b; });

  function byId(id) { return byIdMap[id] || null; }
  function levelsOf(id) { var b = byId(id); return b ? b.levels : []; }
  function maxLevel() { return MAX_LEVEL; }
  function step(id, level) {
    var lv = levelsOf(id)[Number(level) - 1];
    return lv || null;
  }
  function priceOf(id, level) { var s = step(id, level); return s ? s.price : 0; }
  function incomeOf(id, level) { var s = step(id, level); return s ? s.income : 0; }
  function levelName(id, level) { var s = step(id, level); return s ? s.name : ''; }
  function nextOf(id, level) {
    var n = Number(level) + 1;
    return n > MAX_LEVEL ? null : step(id, n);
  }
  /* 하루 수익 합 — list 는 [{ id, level }] 또는 { id: level } 도 받는다. */
  function totalIncome(list) {
    var out = 0;
    (list || []).forEach(function (b) {
      if (!b) return;
      out += incomeOf(b.id, b.level);
    });
    return out;
  }
  /* 수확 시각 — lastYieldAt 은 Firestore Timestamp / Date / ms / null 어느 쪽이든 받는다. */
  function atMs(v) {
    if (v == null) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'string') return Date.parse(v) || 0;
    if (typeof v.toMillis === 'function') return v.toMillis();
    if (typeof v.getTime === 'function') return v.getTime();
    if (typeof v.seconds === 'number') return v.seconds * 1000;
    return 0;
  }
  function readyAt(b) {
    var t = atMs(b && b.lastYieldAt);
    return t ? t + CLAIM_MS : 0;
  }
  function claimReady(b, now) {
    var t = atMs(now == null ? Date.now() : now);
    return readyAt(b) <= t;
  }
  function paybackDays(id, level) {
    var p = priceOf(id, level), inc = incomeOf(id, level);
    return inc > 0 ? Math.round((p / inc) * 10) / 10 : 0;
  }
  /* 화면에 쓰는 합계 — 지은 건물 목록과 '지금 받을 수 있는 수익'. */
  function summary(buildings, now) {
    var list = buildings || [];
    var total = 0, ready = 0, next = 0;
    list.forEach(function (b) {
      var inc = incomeOf(b.id, b.level);
      total += inc;
      if (claimReady(b, now)) ready += inc;
      else {
        var at = readyAt(b);
        if (at && (!next || at < next)) next = at;
      }
    });
    return { count: list.length, perDay: total, ready: ready, nextAt: next };
  }

  window.VERSUS_HOME = {
    buildings: BUILDINGS,
    byId: byId,
    levelsOf: levelsOf,
    step: step,
    maxLevel: maxLevel,
    priceOf: priceOf,
    incomeOf: incomeOf,
    levelName: levelName,
    nextOf: nextOf,
    totalIncome: totalIncome,
    claimReady: claimReady,
    readyAt: readyAt,
    paybackDays: paybackDays,
    summary: summary,
    atMs: atMs,
    CLAIM_MS: CLAIM_MS,
    MAX_LEVEL: MAX_LEVEL,
    MAX_SLOTS: BUILDINGS.length
  };
})();
