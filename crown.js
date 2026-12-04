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
  /* 영토별 순위 보너스 — 1위 +30%, 2위 +20%, 3위 +10%, 4위 이하 0%. (사용자 결정)
     정산(tools/settle_bets.py)도 픽에 남은 같은 % 값을 그대로 쓴다. */
  var RANKS = { 1: 30, 2: 20, 3: 10 };
  var MULT = 1 + RANKS[1] / 100;      // 예전 이름 호환(1위 배율)
  var LEAGUES = ['EPL', 'LALIGA', 'BUNDES', 'SERIEA', 'UCL', 'UEL'];

  function norm(v) {
    return String(v == null ? '' : v).toUpperCase().replace(/[\s_-]+/g, '');
  }
  function mapData(data) {
    return data || (window.VERSUS_MAP || { leagues: {} });
  }
  /* 내가 오른 리그의 순위 — 1~3위만 보너스가 있다. 완승 0회(공석)인 땅은 순위가 아니다. */
  function rankMap(uid, data) {
    var out = {};
    if (!uid) return out;
    var leagues = mapData(data).leagues || {};
    LEAGUES.forEach(function (id) {
      var rows = (leagues[id] || {}).standings || [];
      for (var i = 0; i < rows.length && i < 3; i++) {
        var row = rows[i];
        if (!row || Number(row.wins) <= 0) continue;
        if (row.uid === uid) { out[id] = i + 1; break; }
      }
    });
    return out;
  }
  /* 보너스가 있는 리그(1~3위) id 목록. */
  function myLeagues(uid, data) {
    return Object.keys(rankMap(uid, data));
  }
  /* 그 리그에서의 내 순위(없으면 0) */
  function rankOf(uid, league, data) {
    var m = rankMap(uid, data);
    return m[String(league || '').toUpperCase()] || 0;
  }
  function pctFor(uid, leagues, data) {
    var m = rankMap(uid, data), best = 0;
    (leagues || []).forEach(function (id) {
      var r = m[String(id).toUpperCase()] || 0;
      var pct = RANKS[r] || 0;
      if (pct > best) best = pct;
    });
    return best;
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
  /* 순위 보너스가 붙는 픽에 그 % 를 남긴다(1위 30, 2위 20, 3위 10) — 정산이 이 숫자를 쓴다. */
  function mark(picks, uid, data) {
    var m = rankMap(uid, data);
    return (picks || []).map(function (x) {
      var rank = x && m[norm(x.league)];
      var pct = RANKS[rank] || 0;
      if (!pct) return x;
      var copy = {};
      Object.keys(x).forEach(function (k) { copy[k] = x[k]; });
      copy.crown = pct;
      return copy;
    });
  }
  /* 저장된 베팅이 정복자 보너스를 받았는지 — 픽에 남은 표시(숫자 %)로 판단한다. */
  function hasMark(picks) {
    return (picks || []).some(function (x) { return !!(x && x.crown); });
  }
  /* 합산 배당에 부스터·정복자를 곱해 소수 둘째 자리로 맞춘다(반올림은 마지막에 한 번).
     부스터를 안 쓰면 boostMult 에 1 을 넣는다. */
  /* 합산 배당에 부스터·정복자(%)를 곱해 소수 둘째 자리로 맞춘다(반올림은 마지막에 한 번).
     crownPct 는 30/20/10 같은 정수 퍼센트. */
  function apply(base, boostMult, crownPct) {
    var b = Number(base) || 1;
    var pct = Number(crownPct) || 0;
    var f = (Number(boostMult) || 1) * (pct ? 1 + pct / 100 : 1);
    return f === 1 ? b : Math.round(b * f * 100) / 100;
  }

  window.VERSUS_CROWN = {
    MULT: MULT,
    RANKS: RANKS,
    LEAGUES: LEAGUES,
    rankMap: rankMap,
    rankOf: rankOf,
    pctFor: pctFor,
    myLeagues: myLeagues,
    crownOf: crownOf,
    mark: mark,
    hasMark: hasMark,
    apply: apply
  };
})();
