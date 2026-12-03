/* ── VERSUS — 정복자(점령 리그) 배당 보너스 ──────────────────────
   유럽 지도(map.html)의 점령 현황은 map-data.js(window.VERSUS_MAP)에 있고,
   리그별 standings[0] 이 그 땅의 주인(1위)이다. 내가 1위인 리그를 하나라도
   베팅 슬립에 담으면 합산 배당에 ×1.1 을 **슬립당 한 번만** 얹는다.

   · 부스터(🚀, +1,000P 결제)와는 별개다 — 정복자 보너스는 결제 없이 자동 적용.
   · 같은 리그 경기를 두 개 담아도, 서로 다른 점령 리그를 담아도 ×1.1 은 한 번.
   · 계산(곱하고 소수 둘째 자리에서 한 번 반올림)은 이 파일과
     tools/settle_bets.py 의 CONQUEROR_MULT 가 같아야 한다. 정산은 저장된
     베팅 문서의 픽에 남은 crown 표시로 같은 보너스를 다시 계산한다.

   window.VERSUS_CROWN
     MULT                      1.1
     LEAGUES                   지도에 있는 여섯 영토 id
     myLeagues(uid, data?)     내가 점령한 리그 id 배열
     crownOf(picks, owned)     슬립 안에서 내가 점령한 리그 id(중복 없이)
     mark(picks, owned)        점령 리그 픽에 crown:true 를 남긴 새 배열
     apply(base, boostMult, crown)  합산 배당 ×부스터 ×정복자 → 소수 둘째 자리
*/
(function () {
  'use strict';
  var MULT = 1.1;
  var LEAGUES = ['EPL', 'LALIGA', 'BUNDES', 'SERIEA', 'UCL', 'UEL'];

  function norm(v) {
    return String(v == null ? '' : v).toUpperCase().replace(/[\s_-]+/g, '');
  }
  function mapData(data) {
    return data || (window.VERSUS_MAP || { leagues: {} });
  }
  /* 내가 1위로 점령한 리그 — 완승 0회(공석)인 땅은 점령이 아니다. */
  function myLeagues(uid, data) {
    if (!uid) return [];
    var leagues = mapData(data).leagues || {};
    var out = [];
    LEAGUES.forEach(function (id) {
      var rows = (leagues[id] || {}).standings || [];
      var top = rows[0];
      if (top && top.uid === uid && Number(top.wins) > 0) out.push(id);
    });
    return out;
  }
  /* 슬립(픽 배열) 안의 리그 중 내가 점령한 것 — 표시·계산은 이 목록의 유무로만 한다. */
  function crownOf(picks, owned) {
    var own = {};
    (owned || []).forEach(function (id) { own[norm(id)] = 1; });
    var out = [];
    (picks || []).forEach(function (x) {
      var k = norm(x && x.league);
      if (own[k] && out.indexOf(k) < 0) out.push(k);
    });
    return out;
  }
  /* 점령 리그에서 고른 픽에 표시를 남긴다 — 서버 정산(settle_bets.py)이 이 표시 하나로
     ×1.1 을 한 번 얹는다. 새 필드를 만들지 않아 firestore.rules 를 다시 게시할 필요가 없다
     (규칙은 picks 를 목록인지만 보고, 안의 항목 모양은 검사하지 않는다). */
  function mark(picks, owned) {
    var own = {};
    (owned || []).forEach(function (id) { own[norm(id)] = 1; });
    return (picks || []).map(function (x) {
      if (!x || !own[norm(x.league)]) return x;
      var copy = {};
      Object.keys(x).forEach(function (k) { copy[k] = x[k]; });
      copy.crown = true;
      return copy;
    });
  }
  /* 저장된 베팅이 정복자 보너스를 받았는지 — 픽에 남은 표시로 판단한다. */
  function hasMark(picks) {
    return (picks || []).some(function (x) { return !!(x && x.crown === true); });
  }
  /* 합산 배당에 부스터·정복자를 곱해 소수 둘째 자리로 맞춘다(반올림은 마지막에 한 번).
     부스터를 안 쓰면 boostMult 에 1 을 넣는다. */
  function apply(base, boostMult, crown) {
    var b = Number(base) || 1;
    var f = (Number(boostMult) || 1) * (crown ? MULT : 1);
    return f === 1 ? b : Math.round(b * f * 100) / 100;
  }

  window.VERSUS_CROWN = {
    MULT: MULT,
    LEAGUES: LEAGUES,
    myLeagues: myLeagues,
    crownOf: crownOf,
    mark: mark,
    hasMark: hasMark,
    apply: apply
  };
})();
