/* =============================================================
   VERSUS — 광장(plaza.html)
   -------------------------------------------------------------
   회원들의 v8 도트 캐릭터가 한 화면에 모여 서고, 그 위에 진행 중인 경기의
   전광판이 걸린다. 전광판을 누르면 그 경기의 응원 채팅(cheer.html)으로.

   · 읽기만 한다: users(공개 읽기)에서 이름·캐릭터·칭호, data.js 에서 라이브 경기.
   · 다른 사람의 건물·수입·포인트는 읽지도 그리지도 않는다.
   ============================================================= */
(function () {
  'use strict';

  var db = window.clutchDb, C = window.VERSUS_CHAR, H = window.VERSUS_HOME;
  var DATA = window.CLUTCH_DATA || window.DATA || { days: [] };

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function titleOf(milestone) {
    if (!H) return null;
    var got = H.reachedMilestone(Number(milestone) || 0);
    return got;
  }

  /* ── 캐릭터들 ─────────────────────────────────────────────── */
  function renderPeople(users) {
    var box = $('plazaPeople');
    if (!box) return;
    if (!users.length) {
      box.innerHTML = '<p class="plaza-empty">아직 광장에 나온 사람이 없어요. 첫 번째로 서 보세요.</p>';
      return;
    }
    box.innerHTML = users.map(function (u) {
      var t = titleOf(u.milestone);
      return '<div class="pl-figure">' +
        '<span class="pl-char">' + (C ? C.html(u.char || null, 56, 'pl-avt', { plain: true }) : '') + '</span>' +
        '<span class="pl-name">' + esc(u.nickname || '회원') + '</span>' +
        (t ? '<span class="pl-title">' + t.mark + ' ' + esc(t.name) + '</span>' : '') +
        '</div>';
    }).join('');
    var chip = $('plazaCount');
    if (chip) { chip.hidden = false; chip.textContent = users.length + '명'; }
  }

  function loadPeople() {
    if (!db) return;
    db.collection('users').limit(60).get().then(function (snap) {
      var users = [];
      snap.forEach(function (doc) {
        var v = doc.data() || {};
        if (!v.char && !v.nickname) return;          // 아직 아무것도 없는 계정은 뺀다
        users.push({ nickname: v.nickname || '', char: v.char || null, milestone: Number(v.milestone) || 0 });
      });
      users.sort(function (a, b) { return b.milestone - a.milestone; });
      renderPeople(users);
    }).catch(function () {
      var box = $('plazaPeople');
      if (box) box.innerHTML = '<p class="plaza-empty">사람들을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>';
    });
  }

  /* ── 라이브 전광판 ───────────────────────────────────────── */
  function liveGames() {
    var out = [];
    (DATA.days || []).forEach(function (d) {
      (d.games || []).forEach(function (g) {
        var st = (g.result && g.result.state) || g.status || '';
        if (st !== 'live') return;
        out.push(Object.assign({ date: d.date }, g));
      });
    });
    return out;
  }

  function scoreLine(g) {
    var a = g.away || {}, h = g.home || {};
    var as = (g.result && g.result.awayScore != null) ? g.result.awayScore : (a.score == null ? '-' : a.score);
    var hs = (g.result && g.result.homeScore != null) ? g.result.homeScore : (h.score == null ? '-' : h.score);
    return '<span class="pb-score"><b>' + esc(hs) + '</b><i>:</i><b>' + esc(as) + '</b></span>' +
      '<span class="pb-teams">' + esc(h.name || '홈') + ' <em>vs</em> ' + esc(a.name || '원정') + '</span>';
  }

  function renderBoard() {
    var box = $('pbList');
    if (!box) return;
    var games = liveGames();
    if (!games.length) {
      box.innerHTML = '<a class="pb-empty" href="games.html">지금은 진행 중인 경기가 없어요 — 오늘의 경기·배당 보기 →</a>';
      return;
    }
    box.innerHTML = games.slice(0, 12).map(function (g) {
      var league = g.league || g.sport || '';
      return '<a class="pb-card" href="cheer.html?g=' + encodeURIComponent(g.id) + '">' +
        '<span class="pb-top"><span class="pb-live"><i></i>LIVE</span>' +
        '<span class="pb-league">' + esc(league) + '</span></span>' +
        scoreLine(g) +
        '<span class="pb-go">응원하러 가기 →</span>' +
        '</a>';
    }).join('');
    // 전광판에서 게임 상세(배당)로도 갈 수 있게 — 카드 아래 작은 링크
    box.insertAdjacentHTML('beforeend',
      '<a class="pb-all" href="games.html">경기·배당 전체 보기 →</a>');
  }

  function boot() {
    loadPeople();
    renderBoard();
  }
  /* 테스트·미리보기용 — 라이브 경기가 없는 시간에도 전광판 모양을 확인한다. */
  window.VERSUS_PLAZA = {
    board: renderBoard,
    people: renderPeople,
    data: function (d) { if (d) DATA = d; }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
