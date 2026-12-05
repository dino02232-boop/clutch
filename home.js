/* =============================================================
   VERSUS — 마이타운(index.html)
   -------------------------------------------------------------
   · 로그인한 사람의 v8 도트 캐릭터가 마이타운에 서 있고, 땅은 6×8 격자다.
     칸에 용도는 없다. 건물마다 차지하는 칸 수(footprint)만 다르고, 같은 건물을 여러 채 지어도 된다.
   · 「건물 짓기」 버튼 → 건물 목록(크기·가격) → 배치 모드 → 원하는 빈 칸을 누르면 그 자리에 짓는다.
     지어진 건물을 누르면 정보·업그레이드·수확·철거 시트가 뜬다.
   · 공터 안 전광판은 시설물 하나 — 첫 화면에는 아무것도 돌지 않고, 누르면 월~일 요일 칩과
     그 날 경기 목록(팀·점수·배당)이 뜬다.
   · 짓기·올리기·수확은 트랜잭션 한 번 = ①건물 문서 ②users.points 두 곳을 같이 바꾼다.
     가격·수입·배당 보너스·footprint 는 firestore.rules 가 같은 값으로 다시 검사한다.
   · 수입은 '하루(24시간) 블록'으로 쌓이고, 마지막 수확에서 지난 일수만큼(최대 3일) 받는다.
   ============================================================= */
(function () {
  'use strict';

  var db = window.clutchDb, auth = window.clutchAuth;
  var H = window.VERSUS_HOME, ART = window.VERSUS_HOME_ART, C = window.VERSUS_CHAR;
  if (!H || !ART) return;

  var CONSOLE_URL = 'https://console.firebase.google.com/project/versus-3f808/firestore/databases/-default-/rules';
  var RULES_RAW = 'https://raw.githubusercontent.com/dino02232-boop/clutch/main/firestore.rules';
  var RULES_TEXT = '지금은 구경만 됩니다 — Firebase 규칙에 마이타운(건물) 부분을 게시하면 짓기·올리기·수확이 열립니다.';

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Math.floor(Number(n) || 0).toLocaleString('ko-KR'); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  /* 천분율 → "+0.4%" */
  var pct = function (permille) {
    var n = Number(permille) || 0;
    return (n / 10).toFixed(n % 10 ? 1 : 1) + '%';
  };
  var pctSign = function (permille) { return '+' + pct(permille); };

  var S = {
    me: null,
    points: 0,
    nickname: '',
    char: null,
    buildings: {},
    loaded: false,
    rulesMissing: false,
    preview: false,
    busy: false,
    place: null,        // { id, gx, gy } — 배치 모드(목록에서 고른 건물을 놓는 중). gx/gy 는 마지막으로 짚은 칸
    sheet: null,        // { type:'build' } | { type:'move', docId, at:{gx,gy} }
                        // | { type:'building', docId } | { type:'remove', docId }
    userUnsub: null,
    bUnsub: null,
    lastBuilt: '',
    room: null,         // { docId } — 실내 구경 중인 건물
    move: null,         // 옮기는 중인 건물 docId
    train: 0,           // users/{uid}.train — 훈련 단계(0~20), 1단계 +0.5% 배당
    milestone: 0            // users/{uid}.milestone — 이미 도달한 마일스톤(포인트)
  };

  /* ── 격자 위의 건물 ─────────────────────────────────────────
     S.buildings 는 문서 id 로 묶는다. 건물마다 type, gx/gy(왼쪽 위 칸), fw/fh(칸 수). */
  function list() {
    return Object.keys(S.buildings).map(function (id) { return S.buildings[id]; })
      .filter(Boolean)
      .sort(function (a, b) { return (a.gy - b.gy) || (a.gx - b.gx); });
  }
  /* 그 칸을 차지한 건물 */
  function at(gx, gy) {
    var out = null;
    list().forEach(function (b) {
      if (gx >= b.gx && gx < b.gx + b.fw && gy >= b.gy && gy < b.gy + b.fh) out = b;
    });
    return out;
  }
  function freeCells() {
    var out = [];
    for (var gy = 0; gy < H.GRID.rows; gy++) {
      for (var gx = 0; gx < H.GRID.cols; gx++) if (!at(gx, gy)) out.push({ gx: gx, gy: gy });
    }
    return out;
  }
  function canPlace(type, gx, gy, ignoreDocId) {
    var f = H.footprint(type);
    if (!H.fits(gx, gy, f.w, f.h)) return false;
    var box = { gx: gx, gy: gy, fw: f.w, fh: f.h };
    return !list().some(function (b) {
      if (ignoreDocId && b.docId === ignoreDocId) return false;   // 옮기는 중인 건물은 빼고 본다
      return H.overlap(box, b);
    });
  }
  /* 누른 칸 가까이에 놓을 자리를 찾는다 — 그 칸이 모서리가 아니어도 된다. */
  function placeFor(type, cx, cy, ignoreDocId) {
    if (canPlace(type, cx, cy, ignoreDocId)) return { gx: cx, gy: cy };
    var f = H.footprint(type), best = null, bestD = 1e9;
    for (var gy = 0; gy + f.h <= H.GRID.rows; gy++) {
      for (var gx = 0; gx + f.w <= H.GRID.cols; gx++) {
        if (!canPlace(type, gx, gy, ignoreDocId)) continue;
        var d = Math.abs(gx - cx) + Math.abs(gy - cy);
        if (d < bestD) { bestD = d; best = { gx: gx, gy: gy }; }
      }
    }
    return best;
  }
  function rectOf(b) { return H.cellRect(b.gx, b.gy, b.fw, b.fh); }
  /* 이 건물을 놓을 자리가 땅 어딘가에 있는지 — 목록의 '자리 없음' 판단 */
  function hasSpot(type) { return !!placeFor(type, 0, 0); }
  /* 👕 장비(모자·신발) 보너스 — 마이타운 하루 수익에만 붙는다(천분율). 서버 규칙도 같은 값으로 검증. */
  function gearIncomePct() {
    var S_ = window.VERSUS_SHOP;
    return (S_ && S_.gearBonus) ? S_.gearBonus(S.char).income : 0;
  }
  function withGear(amount) {
    var n = Number(amount) || 0;
    if (!n) return 0;
    return n + Math.floor(n * gearIncomePct() / 1000);
  }
  function incomeSum(now) {
    var perDay = 0, ready = 0;
    list().forEach(function (b) {
      var y = Number(b.yield) || 0;
      if (!y) return;
      perDay += withGear(y);
      var d = H.claimDays(b, now);
      if (d) ready += withGear(d * y);
    });
    return { perDay: perDay, ready: ready, gear: gearIncomePct() };
  }
  function toast(t) { if (window.clutchToast) window.clutchToast(t); }
  function login() { if (window.clutchLogin) window.clutchLogin('login'); }

  /* ── 안내 ─────────────────────────────────────────────────── */
  function banner(html) {
    var el = $('homeBanner');
    if (!el) return;
    if (!html) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false; el.innerHTML = html;
  }
  function rulesBanner() {
    S.rulesMissing = true;
    banner(RULES_TEXT + ' <a href="' + RULES_RAW + '" target="_blank" rel="noopener">규칙 파일</a> · ' +
      '<a href="' + CONSOLE_URL + '" target="_blank" rel="noopener">콘솔에서 게시</a>');
  }
  function fail(e, fallback) {
    var code = String((e && (e.code || (e.error && e.error.code))) || '');
    var msg = String((e && e.message) || '');
    if (/permission|insufficient|denied/i.test(code + ' ' + msg)) rulesBanner();
    else banner(esc(fallback || msg || '잠시 뒤 다시 시도해 주세요.'));
  }

  function nextText(ms) {
    var left = ms - Date.now();
    if (left <= 0) return '지금';
    var mins = Math.max(1, Math.round(left / 60000));
    var h = Math.floor(mins / 60), m = mins % 60;
    if (h <= 0) return m + '분 뒤';
    return h + '시간' + (m ? ' ' + m + '분' : '') + ' 뒤';
  }

  /* ── 마이타운 그리기 ────────────────────────────────────────
     무대 색은 실제 KST 시각에 따라 아침/낮/노을/밤으로 바뀐다.
     불러올 때 한 번, 그리고 30분마다 다시 맞춘다(때가 바뀔 때만 다시 그린다). */
  function kstHour() {
    try {
      var s = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false }).format(new Date());
      var h = Number(s) % 24;
      return isNaN(h) ? new Date().getHours() : h;
    } catch (e) { return new Date().getHours(); }
  }
  var scenePhase = '';
  function renderSceneOnce(force) {
    var scene = $('lotScene');
    if (!scene || !ART.scene) return;
    var phase = ART.phaseOf ? ART.phaseOf(kstHour()) : 'night';
    if (!force && scenePhase === phase && scene.firstChild) return;
    scenePhase = phase;
    scene.innerHTML = ART.scene(phase);
    var frame = $('lotFrame');
    if (frame) frame.setAttribute('data-phase', phase);
  }

  /* ── 캐릭터 걷기 ────────────────────────────────────────────
     무대(공터) 안을 눌러 그 지점으로 걸어간다. 방향키도 된다.
     건물 박스는 못 지나가고, 가까이 가면 그 건물 이름표가 살짝 뜬다.
     위치는 저장하지 않는다(새로 열면 가운데 아래). */
  var A = { x: 50, y: 4, tx: 50, ty: 4, walking: false, flip: false, raf: 0, frame: 0 };
  var ACTOR_W = 15;                                  // 무대 폭 대비 캐릭터 폭(%)

  function actorBoxes() {
    return list().map(function (b) {
      var r = rectOf(b);
      var hgt = r.width * 0.49;                      // 스프라이트 34×20 → 무대 5:6 보정
      return { id: b.docId, x0: r.left, x1: r.left + r.width,
               y0: r.bottom - 0.5, y1: r.bottom + Math.max(hgt, r.height) };
    });
  }
  function blocked(x, y) {
    return actorBoxes().some(function (r) { return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1; });
  }
  function clampSpot(x, y) {
    x = Math.max(6, Math.min(94, x));
    y = Math.max(3, Math.min(49, y));                 // 땅(격자) 안에서만 걷는다
    return { x: x, y: y };
  }
  function placeActor() {
    var actor = $('lotActor');
    if (!actor) return;
    actor.style.left = A.x + '%';
    actor.style.bottom = A.y + '%';
    actor.style.width = ACTOR_W + '%';
    var c = H.cellAt(A.x, A.y);
    actor.style.zIndex = c ? 10 + c.gy : 9;           // 같은 줄 건물과 앞뒤를 맞춰 그린다
    actor.classList.toggle('is-flip', A.flip);
    actor.classList.toggle('is-walk', A.walking);
    actor.classList.toggle('step-b', A.walking && A.frame % 2 === 0);
    var near = null, best = 99;
    actorBoxes().forEach(function (r) {
      var cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      var d = Math.abs(cx - A.x) + Math.abs(cy - A.y);
      if (d < best) { best = d; near = r.id; }
    });
    document.querySelectorAll('.lot-item').forEach(function (el) {
      el.classList.toggle('is-near', best < 13 && el.getAttribute('data-lot-id') === near);
    });
  }
  function walkLoop() {
    A.raf = 0;
    var dx = A.tx - A.x, dy = A.ty - A.y;
    var d = Math.hypot(dx, dy);
    if (d < 0.6) {
      A.x = A.tx; A.y = A.ty; A.walking = false;
      placeActor();
      return;
    }
    var stepPx = 0.55;
    var nx = A.x + (dx / d) * stepPx, ny = A.y + (dy / d) * stepPx;
    if (blocked(nx, ny)) { A.walking = false; placeActor(); return; }   // 건물에 막히면 멈춘다
    A.flip = dx < -0.2;
    A.x = nx; A.y = ny; A.walking = true; A.frame++;
    placeActor();
    A.raf = requestAnimationFrame(walkLoop);
  }
  function walkTo(x, y) {
    var spot = clampSpot(x, y);
    if (blocked(spot.x, spot.y)) return;             // 건물 자리는 목적지가 될 수 없다
    A.tx = spot.x; A.ty = spot.y;
    if (!A.raf) A.raf = requestAnimationFrame(walkLoop);
  }

  function renderActor() {
    var actor = $('lotActor'), frame = $('lotFrame');
    if (!actor || !frame || !C) return;
    var w = frame.clientWidth || 360;
    var h = Math.max(34, Math.round(w * 0.115));      // 360 → 41px (건물 한 칸보다 살짝 크게)
    actor.innerHTML = C.html(S.char, h, 'lot-avt', { plain: true });
    actor.hidden = false;
    placeActor();
  }

  function renderZones() {
    var box = $('lotZones');
    if (box) box.innerHTML = '';          // 구역 없음 — 전부 같은 땅
  }

  /* 빈 칸 — 평소엔 은은한 자국만. 배치 중에는 놓을 수 있는 칸(초록)과 안 되는 칸(붉은)을 나눠 보여 준다. */
  function renderPlots() {
    var box = $('lotPlots');
    if (!box) return;
    var out = [], p = S.place;
    freeCells().forEach(function (c) {
      var r = H.cellRect(c.gx, c.gy, 1, 1);
      var cls = 'lot-cell', label = '빈 칸';
      if (p) {
        var ok = canPlace(p.id, c.gx, c.gy);
        cls += ok ? ' is-ok' : ' is-no';
        label = ok ? '여기에 짓기' : '자리가 좁아 지을 수 없음';
      }
      out.push('<button type="button" class="' + cls + '" data-gx="' + c.gx + '" data-gy="' + c.gy + '" ' +
        'style="left:' + r.left + '%;bottom:' + r.bottom + '%;width:' + r.width + '%;height:' + r.height + '%" ' +
        'aria-label="' + label + '"></button>');
    });
    box.innerHTML = out.join('');
  }

  /* 「건물 짓기」 버튼 ↔ 배치 중 막대 — 무대 바로 아래 같은 자리에서 바뀐다. */
  function renderActions() {
    var box = $('lotActions');
    if (!box) return;
    var p = S.place;
    if (!p) {
      box.innerHTML = '<button type="button" class="lot-build" id="lotBuildBtn">' +
        '<span class="lb-ico" aria-hidden="true">🏗️</span>' +
        '<span class="lb-txt"><b>건물 짓기</b><i>건물을 고른 뒤 원하는 칸에 놓아요</i></span></button>';
      return;
    }
    var def = H.byId(p.id) || { name: p.id };
    var f = H.footprint(p.id), price = H.priceOf(p.id, 1);
    var short = S.me && S.points < price;
    var note = f.w + '×' + f.h + '칸 · ' + fmt(price) + 'P' +
      (short ? ' — ' + fmt(price - S.points) + 'P 모자라요' : ' — 초록 칸을 눌러요');
    box.innerHTML = '<div class="lot-place" role="group" aria-label="건물 놓는 중">' +
      '<span class="lp-art" aria-hidden="true">' + ART.sprite(p.id, 1) + '</span>' +
      '<span class="lp-txt"><b>' + esc(def.name) + '</b><i class="' + (short ? 'is-short' : '') + '">' +
        esc(note) + '</i></span>' +
      '<button type="button" class="lp-cancel" id="lotPlaceCancel">취소</button></div>';
  }

  /* 놓을 자리 미리보기 — 칸 테두리 + 반투명 그림자 건물 */
  function renderGhost() {
    var box = $('lotGhost');
    if (!box) return;
    var sh = S.sheet, out = [];
    var mark = null;
    if (S.place && S.place.gx != null) {
      mark = { type: S.place.id, gx: S.place.gx, gy: S.place.gy };
    }
    else if (sh && sh.type === 'move' && sh.at && S.buildings[sh.docId]) {
      mark = { type: S.buildings[sh.docId].type, gx: sh.at.gx, gy: sh.at.gy, move: sh.docId };
    }
    else if (sh && sh.type === 'building' && S.buildings[sh.docId]) {
      var bb = S.buildings[sh.docId]; mark = { type: bb.type, gx: bb.gx, gy: bb.gy, own: true };
    }
    if (mark) {
      var f = H.footprint(mark.type);
      var ok = mark.own || canPlace(mark.type, mark.gx, mark.gy, mark.move);
      for (var y = mark.gy; y < mark.gy + f.h; y++) {
        for (var x = mark.gx; x < mark.gx + f.w; x++) {
          var r = H.cellRect(x, y, 1, 1);
          out.push('<span class="lg-cell' + (ok ? ' is-ok' : ' is-no') + '" style="left:' + r.left + '%;bottom:' + r.bottom + '%;' +
            'width:' + r.width + '%;height:' + r.height + '%"></span>');
        }
      }
      var g = H.cellRect(mark.gx, mark.gy, f.w, f.h);
      if (!mark.own) {
        out.push('<span class="lg-art" style="left:' + g.left + '%;bottom:' + g.bottom + '%;width:' + g.width + '%">' +
          ART.sprite(mark.type, 1) + '</span>');
      }
    }
    box.innerHTML = out.join('');
  }

  function renderItems() {
    var box = $('lotItems');
    if (!box) return;
    var out = [];
    list().forEach(function (b) {
      var def = H.byId(b.type);
      if (!def) return;
      var r = rectOf(b);
      var fresh = S.lastBuilt === b.docId ? ' is-fresh' : '';
      var ready = H.claimDays(b) > 0;                 // 받을 수익이 있으면 머리 위에 !
      out.push('<button type="button" class="lot-item' + fresh + (ready ? ' is-ready' : '') + '" data-lot-id="' + esc(b.docId) + '" ' +
        'data-type="' + esc(b.type) + '" ' +
        'style="left:' + r.left + '%;bottom:' + r.bottom + '%;width:' + r.width + '%;z-index:' + (10 + b.gy) + '" ' +
        'aria-label="' + esc(def.name + ' ' + H.levelName(b.type, b.level) + ' 정보 보기') + '">' +
        ART.sprite(b.type, b.level) +
        '<span class="li-tag">' + esc(def.emoji + ' ' + def.name) + ' <i>Lv' + (b.level | 0) + '</i></span>' +
        '</button>');
    });
    box.innerHTML = out.join('');
  }

  function renderSummary() {
    var sum = H.summary(list(), Date.now());
    var inc = incomeSum(Date.now());
    if ($('lsDay')) $('lsDay').textContent = fmt(inc.perDay) + 'P';
    var gearEl = $('lsGear');
    if (gearEl) {
      gearEl.hidden = !inc.gear;
      if (inc.gear) gearEl.textContent = '장비 +' + (inc.gear / 10).toFixed(1) + '%';
    }
    if ($('lsReady')) $('lsReady').textContent = fmt(inc.ready) + 'P';
    var nxt = $('lsNext');
    if (nxt) {
      var showNext = !inc.ready && sum.nextAt;
      nxt.hidden = !showNext;
      if (showNext) nxt.textContent = '다음 ' + nextText(sum.nextAt);
    }
    var claim = $('lsClaim');
    if (claim) {
      claim.disabled = !(S.me && inc.ready > 0) || S.busy;
      claim.textContent = inc.ready > 0 ? '수확 ' + fmt(inc.ready) + 'P' : '수확';
    }
    var chip = $('lotChip');
    if (chip) {
      var next = '총 배당 <b>' + pctSign(sum.buff) + '</b>';
      if (chip.innerHTML !== next) {
        chip.innerHTML = next;
        chip.classList.remove('is-up');
        void chip.offsetWidth;
        chip.classList.add('is-up');
      }
      chip.classList.toggle('is-zero', !sum.buff);
    }
    var hint = $('lotHint');
    if (hint) {
      var free = freeCells().length;
      if (!free) hint.textContent = '땅이 다 찼어요. 건물을 눌러 올리거나 철거할 수 있어요.';
      else if (S.place) {
        var pd = H.byId(S.place.id) || { name: '' };
        hint.textContent = pd.name + ' — 초록 칸을 누르면 지어져요 · 취소는 아래 버튼 · ' + free + '칸 남음';
      } else {
        hint.textContent = '「건물 짓기」를 눌러 건물을 고른 뒤 칸에 놓아요 · ' + free + '칸 남음';
      }
    }
  }

  /* ── 마일스톤 ───────────────────────────────────────────────
     잔액(points)이 10만·100만·1,000만·1억을 넘는 순간 축하하고, 그 값을 users/{uid}.milestone 에 남긴다.
     1억은 화면 전체 색종이 + 공터 한가운데 동상(기념비), 그 아래 단계는 짧은 토스트만. */
  function fmtShort(n) {
    n = Number(n) || 0;
    if (n >= 100000000) return (n / 100000000) + '억';
    if (n >= 10000) return (n / 10000) + '만';
    return fmt(n);
  }
  function renderMilestone() {
    var got = H.reachedMilestone(S.points);
    var nxt = H.nextMilestone(S.points);
    var chip = $('homeTitle');
    if (chip) {
      chip.hidden = !got;
      if (got) chip.innerHTML = got.mark + ' ' + esc(got.name);
    }
    var mon = $('lotMonument');
    if (mon) {
      var big = got && got.v >= 100000000;
      mon.hidden = !big;
      if (big && !mon.firstChild) mon.innerHTML = ART.monument() +
        '<span class="lm-tag">🏆 1억 기념비</span>';
    }
    var line = $('msLine');
    if (line) {
      if (!nxt || !S.me) { line.hidden = true; }
      else {
        line.hidden = false;
        var from = got ? got.v : 0;
        var pct = Math.max(0, Math.min(100, Math.round((S.points - from) / (nxt.v - from) * 100)));
        if ($('msName')) $('msName').textContent = '다음 ' + nxt.name;
        if ($('msFill')) $('msFill').style.width = pct + '%';
        if ($('msPct')) $('msPct').textContent = pct + '%';
      }
    }
  }
  function confetti() {
    var wrap = $('cfWrap');
    if (!wrap) return;
    var cols = ['#8ef7cd', '#ffd66b', '#ffb3c7', '#60A5FA', '#FDE047', '#ef5350'];
    var html = '';
    for (var i = 0; i < 40; i++) {
      html += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;' +
        'background:' + cols[i % cols.length] + ';' +
        'animation-delay:' + (Math.random() * 0.9).toFixed(2) + 's;' +
        'animation-duration:' + (1.6 + Math.random() * 1.6).toFixed(2) + 's;' +
        'transform:rotate(' + Math.floor(Math.random() * 360) + 'deg)"></i>';
    }
    wrap.innerHTML = html;
  }
  function celebrate(ms) {
    if (!ms) return;
    if (ms.v >= 100000000) {
      var box = $('celebrate');
      if (!box) return;
      $('cfMark').textContent = ms.mark;
      $('cfTitle').textContent = '1억 달성!';
      $('cfSub').textContent = '공터에 기념비가 세워졌습니다. 프로필 옆에 「' + ms.name + '」 칭호가 붙습니다.';
      box.hidden = false;
      document.body.classList.add('hs-open');
      confetti();
      return;
    }
    toast(ms.mark + ' ' + fmt(ms.v) + 'P 달성 — 「' + ms.name + '」 칭호를 얻었습니다.');
  }
  function closeCelebrate() {
    var box = $('celebrate');
    if (box) box.hidden = true;
    document.body.classList.remove('hs-open');
  }
  function renderPoints() {
    var el = $('homePts');
    if (!el) return;
    var txt = S.me ? fmt(S.points) + 'P' : '로그인하면 100,000P';
    if (el.textContent !== txt) {
      el.textContent = txt;
      el.classList.remove('is-pop');
      void el.offsetWidth;                 // 애니메이션 다시 트리거
      el.classList.add('is-pop');
    }
  }

  /* ── 시트 ─────────────────────────────────────────────────── */
  /* 「건물 짓기」 → 건물 목록. 고르면 배치 모드로 넘어간다(여기서 바로 짓지 않는다). */
  function openBuildList() {
    if (S.move) cancelMove();
    S.sheet = { type: 'build' };
    renderSheet();
  }
  /* 목록에서 고른 건물을 손에 들린 상태로 — 무대의 빈 칸을 누를 때까지 놓지 않는다. */
  function enterPlace(id) {
    if (!H.byId(id) || !hasSpot(id)) return;
    S.place = { id: id, gx: null, gy: null };
    S.sheet = null;
    render();
  }
  function cancelPlace() {
    if (!S.place) return;
    S.place = null;
    render();
  }
  /* 배치 모드에서 빈 칸을 누르면 — 들어가면 짓고, 안 들어가면 그 칸을 붉게 짚어 준다. */
  function tryPlace(gx, gy) {
    var p = S.place;
    if (!p) return;
    var def = H.byId(p.id);
    if (!def) { cancelPlace(); return; }
    if (!canPlace(p.id, gx, gy)) {
      p.gx = gx; p.gy = gy;
      renderGhost();
      var f = H.footprint(p.id);
      toast('여기엔 ' + f.w + '×' + f.h + '칸이 안 들어가요 — 초록 칸을 눌러 주세요.');
      return;
    }
    build(p.id, gx, gy);
  }
  /* 배치 중이 아닐 때 빈 칸을 누르면 버튼을 깜빡여 순서를 알려 준다. */
  function nudgeBuild() {
    var b = $('lotBuildBtn');
    if (b) {
      b.classList.remove('is-nudge');
      void b.offsetWidth;
      b.classList.add('is-nudge');
    }
    toast('먼저 「건물 짓기」를 눌러 지을 건물을 골라 주세요.');
  }
  function openBuilding(docId) {
    if (!S.buildings[docId]) return;
    S.sheet = { type: 'building', docId: docId };
    renderSheet();
  }

  var KIND_ORDER = ['life', 'money', 'decor', 'special'];

  function buildCard(def, busyBuild) {
    var lv1 = H.step(def.id, 1);
    var f = H.footprint(def.id);
    var owned = list().filter(function (b) { return b.type === def.id; }).length;
    var spot = hasSpot(def.id);
    var eff = def.kind === 'decor'
      ? '<i>수입·배당 없이 꾸미기만</i>'
      : '배당 <b>' + pctSign(lv1.buff) + '</b>' + (lv1.income ? ' <i>하루 +' + fmt(lv1.income) + 'P</i>' : '');
    return '<button type="button" class="hs-bcard' + (spot ? '' : ' is-locked') + '" data-pick="' + esc(def.id) + '"' +
      (spot && !busyBuild ? '' : ' disabled') + '>' +
      '<span class="bc-art">' + ART.sprite(def.id, 1) + '</span>' +
      '<span class="bc-main">' +
        '<span class="bc-name">' + esc(def.name) + ' <em class="bc-size">' + f.w + '×' + f.h + '</em>' +
          (owned ? ' <i class="bc-have">' + owned + '채</i>' : '') + '</span>' +
        '<span class="bc-eff">' + eff + '</span>' +
      '</span>' +
      '<span class="bc-cost">' + (spot ? fmt(lv1.price) + 'P' : '자리 없음') + '</span>' +
      '</button>';
  }

  /* 놓일 자리를 시트 안에서도 보여 주는 6×8 미니 격자 */
  function miniGrid(type, spot) {
    var f = H.footprint(type), out = [];
    for (var gy = 0; gy < H.GRID.rows; gy++) {
      for (var gx = 0; gx < H.GRID.cols; gx++) {
        var cls = 'mg-cell';
        if (at(gx, gy)) cls += ' is-taken';
        if (spot && gx >= spot.gx && gx < spot.gx + f.w && gy >= spot.gy && gy < spot.gy + f.h) cls += ' is-new';
        out.push('<i class="' + cls + '"></i>');
      }
    }
    return '<div class="mg" aria-hidden="true">' + out.join('') + '</div>';
  }

  /* 훈련 — 훈련장 건물 시트에 들어가는 칸. 1단계 +0.5%, 최대 20단계(+10%). */
  function trainBlock() {
    var lv = S.train | 0;
    var pct = H.trainPct(lv);
    var max = H.TRAIN_MAX;
    var price = lv >= max ? 0 : H.trainPrice(lv + 1);
    var can = S.me && lv < max && S.points >= price && !S.busy;
    return '<div class="hs-train">' +
      '<span class="ht-k">훈련 · Lv' + lv + ' / ' + max + '</span>' +
      '<b class="ht-v">배당 +' + (pct / 10).toFixed(1) + '%</b>' +
      '<i class="ht-bar"><em style="width:' + Math.round(lv / max * 100) + '%"></em></i>' +
      '<p class="ht-note">1단계마다 배당 <b>+0.5%</b> — 최대 +10%. 정복자·장비·공터 보너스와 따로 더해집니다.</p>' +
      (lv >= max
        ? '<p class="hs-max">훈련 최고 단계입니다.</p>'
        : '<button type="button" class="hs-train-go" id="hsTrain"' + (can ? '' : ' disabled') + '>' +
            '훈련하기 · ' + fmt(price) + 'P' +
            (S.me && S.points < price ? ' <small>(' + fmt(price - S.points) + 'P 부족)</small>' : '') +
          '</button>') +
      '</div>';
  }

  /* 트로피룸 — 지금 점령한 리그(1~3위)와 명예를 보여 준다. */
  function trophyBlock() {
    var C = window.VERSUS_CROWN, M = window.VERSUS_MAP || { leagues: {} };
    var uid = S.me && S.me.uid, rows = [], total = 0;
    if (C && uid && C.LEAGUES) {
      C.LEAGUES.forEach(function (id) {
        var rank = C.rankOf(uid, id);
        if (!rank) return;
        var L = (M.leagues || {})[id] || {};
        rows.push('<li><b>' + esc(L.short || L.name || id) + '</b><i>' + rank + '위</i>' +
          '<span>+' + (C.RANKS[rank] || 0) + '%</span></li>');
        total += C.RANKS[rank] || 0;
      });
    }
    var got = H.reachedMilestone(S.points);
    return '<div class="hs-trophy">' +
      '<div class="ht-head"><span>현재 정복</span><b>' +
        (rows.length ? rows.length + '개 영토 · +' + total + '%' : '없음') + '</b></div>' +
      (rows.length
        ? '<ul class="tr-list">' + rows.join('') + '</ul>'
        : '<p class="tr-empty">아직 점령한 리그가 없어요. 정복 지도에서 리그 1~3위에 들면 여기에 트로피가 놓입니다.</p>') +
      '<div class="ht-head"><span>지난 시즌 기록</span><b>준비 중</b></div>' +
      '<p class="tr-empty">시즌이 끝날 때의 순위가 트로피로 남고, 그 보너스의 1/10(1위 +3% · 2위 +2% · 3위 +1%)이 영구히 붙도록 할 예정입니다. 지금은 시즌 경계가 정해지지 않아 기록이 쌓이지 않습니다.</p>' +
      '<div class="ht-head"><span>명예</span><b>' + (got ? esc(got.mark + ' ' + got.name) : '—') + '</b></div>' +
      '</div>';
  }

  function renderSheet() {
    var wrap = $('homeSheet');
    var body = $('hsBody');
    if (!wrap || !body) return;
    var sh = S.sheet;
    if (!sh) {
      wrap.hidden = true;
      document.body.classList.remove('hs-open');
      return;
    }
    wrap.hidden = false;
    document.body.classList.add('hs-open');

    /* ① 건물 짓기 → 건물 고르기 */
    if (sh.type === 'build') {
      body.innerHTML =
        '<div class="hs-head">' +
          '<span class="hs-kind">지을 건물 · ' + H.buildings.length + '종' + (S.me ? ' · ' + fmt(S.points) + 'P' : '') + '</span>' +
          '<h2>무엇을 지을까요</h2>' +
          '<p class="hs-note">고르면 배치 모드로 바뀝니다. 초록 칸을 눌러 그 자리에 지어요. 초록으로 칠해지지 않은 곳에는 들어가지 않아요.</p>' +
        '</div>' +
        KIND_ORDER.map(function (k) {
          var arr = H.list(k);
          if (!arr.length) return '';
          return '<div class="hs-group"><span class="hs-gname">' + esc(H.KIND_NAME[k]) + '</span>' +
            '<div class="hs-build">' + arr.map(function (def) {
              return buildCard(def, S.busy);
            }).join('') + '</div></div>';
        }).join('') +
        '<p class="hs-msg">고르면 건물을 손에 든 채로 무대로 돌아갑니다.</p>';
      return;
    }

    /* ③ 건물 옮기기 — 새 자리 미리보기 + 확인 */
    if (sh.type === 'move') {
      var mb = S.buildings[sh.docId], md = mb && H.byId(mb.type);
      if (!mb || !md) { S.move = null; S.sheet = null; renderSheet(); return; }
      var mf = H.footprint(mb.type);
      var mok = !!sh.at;
      body.innerHTML =
        '<div class="hs-art">' + ART.sprite(mb.type, mb.level) + '</div>' +
        '<span class="hs-kind">옮기기 · ' + mf.w + '×' + mf.h + '칸</span>' +
        '<h2>' + esc(md.name) + '</h2>' +
        '<p class="hs-note">' + (mok
          ? '진한 칸으로 옮깁니다. 단계·수입·배당은 그대로예요.'
          : '이 근처에는 놓을 자리가 없어요. 다른 칸을 눌러 주세요.') + '</p>' +
        miniGrid(mb.type, sh.at) +
        '<button type="button" class="hs-build-go" id="hsMoveGo"' + (mok && !S.busy ? '' : ' disabled') + '>여기로 옮기기</button>' +
        '<button type="button" class="hs-back" id="hsMoveCancel">← 그만두기</button>';
      return;
    }

    /* ④ 철거 확인 */
    if (sh.type === 'remove') {
      var rb = S.buildings[sh.docId], rd = rb && H.byId(rb.type);
      if (!rb || !rd) { S.sheet = null; renderSheet(); return; }
      body.innerHTML =
        '<div class="hs-art">' + ART.sprite(rb.type, rb.level) + '</div>' +
        '<h2>' + esc(rd.name) + ' 철거</h2>' +
        '<p class="hs-note">철거하면 <b>포인트는 돌려받지 못합니다.</b> 그 자리는 다시 비어 다른 건물을 지을 수 있어요.</p>' +
        '<button type="button" class="hs-build-go is-danger" id="hsRemoveYes"' + (S.busy ? ' disabled' : '') + '>철거하기</button>' +
        '<button type="button" class="hs-back" id="hsBack">← 그만두기</button>';
      return;
    }

    /* ④ 지어진 건물 → 정보·수확·올리기·철거 */
    var b = S.buildings[sh.docId];
    if (!b) { S.sheet = null; renderSheet(); return; }
    var def = H.byId(b.type);
    if (!def) { S.sheet = null; renderSheet(); return; }
    var step = H.step(b.type, b.level);
    var next = H.nextOf(b.type, b.level);
    var days = H.claimDays(b);
    var amount = withGear(H.claimAmount(b));
    var ready = days > 0;
    // 트로피룸은 수입·배당·단계가 없다 — 대신 점령 현황과 명예를 보여 준다.
    var mid;
    if (b.type === 'trophy') {
      mid = trophyBlock();
    } else {
      mid =
        '<div class="hs-big">' +
          '<div><span>배당 보너스</span><b>' + (def.kind === 'decor' ? '—' : pctSign((step && step.buff) || 0)) + '</b></div>' +
          '<div><span>하루 수입</span><b>' + ((step && step.income) ? '+' + fmt(step.income) + 'P' : '—') + '</b></div>' +
        '</div>' +
        ((step && step.income)
          ? '<div class="hs-when"><span>다음 수확</span><b>' + (ready ? days + '일치 모임' : nextText(H.readyAt(b))) + '</b></div>' +
            '<button type="button" class="hs-claim" id="hsClaim"' + (ready ? '' : ' disabled') + '>' +
              (ready ? '지금 수확 +' + fmt(amount) + 'P' : '아직 받을 게 없어요') + '</button>'
          : '') +
        (next
          ? '<div class="hs-prog"><span>다음 단계까지</span><b>' +
              (S.me ? (S.points >= next.price ? '지을 수 있어요' : '+' + fmt(next.price - S.points) + 'P') : fmt(next.price) + 'P') +
              '</b><i style="width:' + Math.max(3, Math.min(100, Math.round((S.points / next.price) * 100))) + '%"></i></div>' +
            '<button type="button" class="hs-up" id="hsUp"' + (S.me && S.points >= next.price && !S.busy ? '' : ' disabled') + '>' +
              esc(next.name) + '로 올리기 · ' + fmt(next.price) + 'P' +
              '<small>배당 ' + pctSign(next.buff) + (next.income ? ' · 하루 +' + fmt(next.income) + 'P' : '') + ' · 회수 ' +
              (next.income ? H.paybackDays(b.type, b.level + 1) + '일' : '—') + '</small></button>'
          : '<p class="hs-max">' + (def.kind === 'decor' ? '꾸미기용 — 단계 없이 이 모습 그대로예요.' : '최고 단계입니다 — 이 건물은 여기까지 키웠어요.') + '</p>') +
        (b.type === 'train' ? trainBlock() : '');
    }
    body.innerHTML =
      '<div class="hs-art">' + ART.sprite(b.type, b.level) + '</div>' +
      '<span class="hs-kind">' + esc(H.KIND_NAME[def.kind]) + ' · ' + esc(def.tag) + ' · LV' + b.level +
        ' · ' + b.fw + '×' + b.fh + '칸</span>' +
      '<h2>' + esc((step && step.name) || def.name) + '</h2>' +
      '<p class="hs-note">' + esc((step && step.note) || def.blurb) + '</p>' +
      mid +
      '<button type="button" class="hs-in" id="hsIn">🚪 안으로 들어가 보기</button>' +
      '<button type="button" class="hs-in" id="hsMove">↔️ 다른 칸으로 옮기기</button>' +
      '<button type="button" class="hs-demolish" id="hsRemove">철거하기 (환불 없음)</button>' +
      '<p class="hs-msg" id="hsMsg"></p>';
  }

  function render() {
    renderZones();
    renderPlots();
    renderActions();
    renderItems();
    renderGhost();
    renderSummary();
    renderPoints();
    renderMilestone();
    renderSheet();
  }

  /* ── 공터 안 전광판 ─────────────────────────────────────────
     판(그림은 home-art)은 마을의 시설물 하나다. 첫 화면에서는 아무 경기도 돌지 않는다(정적 판).
     판을 누르면 월~일 요일 칩이 한 줄로 뜨고, 요일을 고르면 그 날 경기(시간·점수·배당)가 뜬다. */
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var S_DATA = window.CLUTCH_DATA || { days: [] };
  var board = { schedDay: null };

  function ymd(d) {
    var m = d.getMonth() + 1, dd = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd;
  }
  function gamesRaw(ds) {
    var d = (S_DATA.days || []).filter(function (x) { return x.date === ds; })[0];
    return (d && d.games) || [];
  }
  function boardGames(ds) {
    var list = gamesRaw(ds).slice();
    var live = list.filter(function (g) { return ((g.result || {}).state || g.status) === 'live'; });
    return live.length ? live.concat(list.filter(function (g) { return live.indexOf(g) < 0; })) : list;
  }
  function stateOf(g) { return (g.result || {}).state || g.status || ''; }
  /* 경기 시작 시각(KST) — 데이터의 start 는 '2026-12-05T10:00:00+09:00' */
  function clockOf(g) {
    var s = String(g.start || '');
    var m = s.match(/T(\d{2}):(\d{2})/);
    return m ? m[1] + ':' + m[2] : '';
  }
  /* 미국식 배당 → 소수 배당 (app.js 와 같은 식) — 있는 것만 */
  function decOdds(v) {
    var n = Number(v);
    if (v == null || v === '' || !isFinite(n) || !n) return null;
    return n > 0 ? n / 100 + 1 : 100 / Math.abs(n) + 1;
  }
  function oddsText(g) {
    var ml = g && g.odds && g.odds.moneyline;
    if (!ml) return '';
    var out = [];
    [['home', '홈'], ['draw', '무'], ['away', '원정']].forEach(function (p) {
      var d = decOdds(ml[p[0]]);
      if (d == null) return;
      out.push(p[1] + ' ' + d.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));
    });
    return out.length ? '배당 ' + out.join(' · ') : '';
  }
  /* 첫 화면의 판 — 점수도 요일도 올리지 않는다. 시설물 이름만. */
  function paintBoardIdle() {
    var box = $('lbRows');
    if (box) box.innerHTML = '<div class="lb-idle">전광판</div>';
  }

  /* ── 전광판 시트 (월~일 요일 칩 → 그 날 경기) ───────────────── */
  function openSched(ds) {
    board.schedDay = ds || ymd(new Date());          // 열면 오늘 요일이 선택돼 있다
    var box = $('sched');
    if (!box) return;
    box.hidden = false;
    paintSched();
  }
  function closeSched() {
    var box = $('sched');
    if (box) box.hidden = true;
  }
  /* 이번 주 월요일부터 일요일까지 7일 */
  function weekDays() {
    var t = new Date();
    var back = (t.getDay() + 6) % 7;                 // 월요일까지 며칠 전인지
    var mon = new Date(t.getFullYear(), t.getMonth(), t.getDate() - back);
    var out = [];
    for (var i = 0; i < 7; i++) out.push(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i));
    return out;
  }
  function schedRowHTML(g) {
    var st = stateOf(g), r = g.result || {};
    var scored = r.homeScore != null && r.awayScore != null;
    var meta = [clockOf(g), oddsText(g)].filter(Boolean).join(' · ');
    return '<div class="sched-row">' +
      '<a class="sr-main" href="games.html?day=' + encodeURIComponent(board.schedDay) + '#' + encodeURIComponent(g.id) + '">' +
        '<span class="sr-top"><i class="sr-live ' + (st === 'live' ? 'on' : '') + '">' +
          (st === 'live' ? 'LIVE' : st === 'final' ? '종료' : '예정') + '</i>' +
          '<em>' + esc(g.league || '') + '</em></span>' +
        '<span class="sr-teams">' + esc((g.home && g.home.name) || '홈') +
          (scored ? ' <b>' + r.homeScore + ' : ' + r.awayScore + '</b> ' : ' <i>vs</i> ') +
          esc((g.away && g.away.name) || '원정') + '</span>' +
        (meta ? '<span class="sr-meta">' + esc(meta) + '</span>' : '') +
        '<span class="sr-go">배당 · 베팅 →</span>' +
      '</a>' +
      '<a class="sr-cheer" href="cheer.html?g=' + encodeURIComponent(g.id) + '">응원</a>' +
      '</div>';
  }
  function paintSched() {
    var today = ymd(new Date()), chips = '';
    weekDays().forEach(function (d) {
      var ds = ymd(d);
      chips += '<button type="button" class="sd-chip' + (ds === board.schedDay ? ' on' : '') +
        (ds === today ? ' is-today' : '') + '" data-sched-day="' + ds + '">' +
        '<span class="sd-w">' + WD[d.getDay()] + '</span>' +
        '<span class="sd-d">' + d.getDate() + '</span></button>';
    });
    if ($('schedDays')) $('schedDays').innerHTML = chips;

    var dt = new Date(board.schedDay + 'T00:00:00');
    var head = '<div class="sched-dayhead"><b>' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 (' + WD[dt.getDay()] + ')</b>' +
      '<span>' + boardGames(board.schedDay).length + '경기</span></div>';
    var games = boardGames(board.schedDay);
    var list = head + (games.length
      ? games.map(schedRowHTML).join('')
      : '<p class="sched-empty">이 날은 경기가 없어요. 다른 요일을 눌러 보세요.</p>');
    if ($('schedList')) $('schedList').innerHTML = list;
  }

  /* ── 실내 구경 ──────────────────────────────────────────────
     문 앞(건물 가까이)에서 건물을 누르면 그 건물 안으로 들어간다. 방 한 장 + 캐릭터 +
     건물 정보 + 업그레이드(기존 시트 그대로) + 나가기. 농구장에서는 골대를 눌러 공을 던진다.
     보상은 이번엔 없다(ROOM_REWARD=false) — 파밍 밸런스는 따로 정할 일. */
  var ROOM_REWARD = false;          // 나중에 하루 상한 보상(+500P)을 붙일 자리
  var roomShots = { made: 0, tried: 0 };
  var ROOM_KIND = { house: '집', yard: '마당', stand: '응원석', lounge: '라운지',
                    court: '농구장', field: '축구장', shop: '상가', gym: '체육관', booth: '중계 부스',
                    park: '공원', fountain: '분수', light: '조명탑', flower: '꽃밭', bench: '벤치', train: '훈련장' };

  /* 캐릭터가 건물 가까이에 있는지 — footprint 중심과의 거리 */
  function nearBuilding(docId) {
    var b = S.buildings[docId]; if (!b) return false;
    var r = rectOf(b);
    var cx = r.left + r.width / 2;
    var cy = r.bottom + r.height / 2 + r.width * 0.12;
    return Math.abs(cx - A.x) + Math.abs(cy - A.y) < 14;
  }
  function openRoom(docId) {
    var b = S.buildings[docId];
    if (!b) return;
    var def = H.byId(b.type);
    if (!def) return;
    var kind = b.type;
    S.room = { docId: docId };
    S.sheet = null;
    renderSheet();
    var box = $('room');
    if (!box) return;
    box.hidden = false;
    document.body.classList.add('hs-open');
    if ($('roomArt')) $('roomArt').innerHTML = ART.room(kind === 'court' ? 'court' : kind);
    var step = H.step(kind, b.level);
    if ($('roomChar')) $('roomChar').innerHTML = C ? C.html(S.char, Math.round((($('roomStage') || {}).clientWidth || 320) * 0.17), 'room-avt', { plain: true }) : '';
    if ($('roomKind')) $('roomKind').textContent = ROOM_KIND[kind] || def.tag;
    if ($('roomName')) $('roomName').textContent = (step && step.name) || def.name;
    if ($('roomStats')) $('roomStats').textContent =
      (def.kind === 'decor' ? '꾸미기용' : '배당 +' + (((step && step.buff) || 0) / 10).toFixed(1) + '%' +
        ((step && step.income) ? ' · 하루 +' + fmt(step.income) + 'P' : '')) +
      ' · Lv' + b.level + (H.nextOf(kind, b.level) ? ' · 다음 단계 ' + fmt(H.nextOf(kind, b.level).price) + 'P' : '');
    var hoop = $('roomHoop'), score = $('roomScore');
    var isCourt = kind === 'court';
    if (hoop) hoop.hidden = !isCourt;
    if (score) { score.hidden = !isCourt; score.textContent = '🏀 ' + roomShots.made + ' / ' + roomShots.tried; }
    if ($('roomHint')) $('roomHint').textContent = isCourt
      ? '골대를 누르면 공을 던집니다 (성공은 세션에서만 셉니다)'
      : '문 앞에서 건물을 누르면 들어옵니다';
  }
  function closeRoom() {
    S.room = null;
    var box = $('room');
    if (box) box.hidden = true;
    document.body.classList.remove('hs-open');
  }
  /* 농구 슛 — 골대 위치를 누른 지점과 겨냥이 맞으면 들어간다(가볍게). */
  function shoot(target) {
    var ball = $('roomBall'), stage = $('roomStage'), hoop = $('roomHoop');
    if (!ball || !stage || !hoop) return;
    var sr = stage.getBoundingClientRect(), hr = hoop.getBoundingClientRect();
    var hx = (hr.left + hr.width / 2 - sr.left) / sr.width * 100;
    var hy = (hr.top + hr.height / 2 - sr.top) / sr.height * 100;
    var tx = target && target.x != null ? target.x : hx;
    var ty = target && target.y != null ? target.y : hy;
    var made = Math.abs(tx - hx) < 9 && Math.abs(ty - hy) < 14;
    roomShots.tried++;
    if (made) roomShots.made++;
    ball.hidden = false;
    ball.style.setProperty('--bx', tx + '%');
    ball.style.setProperty('--by', ty + '%');
    ball.classList.remove('is-fly');
    void ball.offsetWidth;
    ball.classList.add('is-fly');
    if (made && window.clutchToast) window.clutchToast('들어갔다! 🏀');
    if (ROOM_REWARD && made) { /* 하루 상한 보상 자리 — 지금은 꺼 둠 */ }
    setTimeout(function () {
      ball.hidden = true;
      var score = $('roomScore');
      if (score) score.textContent = '🏀 ' + roomShots.made + ' / ' + roomShots.tried;
      var item = document.querySelector('.lot-item[data-type="court"]');
      if (item) item.classList.add('is-cheer');
      setTimeout(function () { if (item) item.classList.remove('is-cheer'); }, 500);
    }, 700);
  }

  /* ── 짓기 · 올리기 · 수확 ─────────────────────────────────── */
  var pvSeq = 0;                              // 미리보기에서 지은 건물 id
  function userRef() { return db.collection('users').doc(S.me.uid); }
  function buildingRef(id) { return userRef().collection('buildings').doc(id); }

  function flash(id) {
    S.lastBuilt = id;
    setTimeout(function () {
      if (S.lastBuilt === id) { S.lastBuilt = ''; renderItems(); }
    }, 900);
  }

  async function build(type, gx, gy) {
    /* 스크린숏·자동 점검용(S.preview 일 때만) — 로그인·저장 없이 화면에만 올린다 */
    if (S.preview) {
      var def0 = H.byId(type);
      if (!def0 || !canPlace(type, gx, gy)) { banner('그 자리에는 지을 수 없어요.'); return; }
      var f0 = H.footprint(type);
      var pid = 'pv-' + (++pvSeq);
      S.buildings[pid] = { docId: pid, type: type, gx: gx, gy: gy, fw: f0.w, fh: f0.h, level: 1,
        yield: H.incomeOf(type, 1), buff: H.buffOf(type, 1), lastYieldAt: null, builtAt: null };
      S.place = null;
      S.sheet = { type: 'building', docId: pid };
      flash(pid);
      render();
      toast(H.levelName(type, 1) + ' 완성 — 배당 ' + pctSign(H.buffOf(type, 1)));
      return;
    }
    if (!S.me) return login();
    if (S.busy) return;
    var def = H.byId(type);
    if (!def) return;
    var f = H.footprint(type);
    if (!canPlace(type, gx, gy)) { banner('그 자리에는 지을 수 없어요.'); return; }
    var price = H.priceOf(type, 1);
    if (S.points < price) { banner('포인트가 부족합니다. 지금 ' + fmt(price - S.points) + 'P 모자랍니다.'); return; }
    S.busy = true; banner('');
    renderSheet();
    var uref = userRef();
    var ref = uref.collection('buildings').doc();      // autoId — 같은 종류를 여러 채 지어도 된다
    var docId = ref.id;
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var e = await tx.get(ref);         // 새 문서 — 비어 있어야 하고, 규칙도 이 읽기를 전제로 한다
        var pts = Number((u.data() || {}).points) || 0;
        if (e.exists) throw Object.assign(new Error('이미 지은 건물입니다.'), { friendly: 1 });
        if (pts < price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        var now = firebase.firestore.FieldValue.serverTimestamp();
        tx.set(ref, {
          type: type,
          gx: gx, gy: gy, fw: f.w, fh: f.h,
          level: 1,
          yield: H.incomeOf(type, 1),
          buff: H.buffOf(type, 1),
          builtAt: now,
          lastYieldAt: now
        });
        tx.update(uref, { points: pts - price, lastBuildId: docId });
      });
      flash(docId);
      S.place = null;
      S.sheet = { type: 'building', docId: docId };
      banner('');
      toast(H.levelName(type, 1) + ' 완성 — 배당 ' + pctSign(H.buffOf(type, 1)) +
        (H.incomeOf(type, 1) ? ' · 하루 ' + fmt(H.incomeOf(type, 1)) + 'P' : ''));
    } catch (e) {
      if (e && e.friendly) banner(e.message);
      else fail(e, '건물을 짓지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  async function upgrade(docId) {
    if (!S.me) return login();
    if (S.busy) return;
    var b = S.buildings[docId];
    if (!b) return;
    var next = H.nextOf(b.type, b.level);
    if (!next) return;
    if (S.points < next.price) { banner('포인트가 부족합니다. 지금 ' + fmt(next.price - S.points) + 'P 모자랍니다.'); return; }
    S.busy = true; banner('');
    renderSheet();
    var uref = userRef(), ref = buildingRef(docId);
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var bd = await tx.get(ref);
        var pts = Number((u.data() || {}).points) || 0;
        var d = bd.data() || {};
        if (!bd.exists) throw Object.assign(new Error('건물 정보를 찾지 못했습니다.'), { friendly: 1 });
        if (!H.nextOf(b.type, b.level)) throw Object.assign(new Error('더 올릴 수 없는 건물입니다.'), { friendly: 1 });
        var lv = Number(d.level) || 1;
        if (lv !== b.level) throw Object.assign(new Error('이미 단계가 올라갔습니다. 새로고침해 주세요.'), { friendly: 1 });
        if (pts < next.price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        tx.update(ref, {
          level: lv + 1,
          yield: H.incomeOf(b.type, lv + 1),
          buff: H.buffOf(b.type, lv + 1),
          upgradedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        tx.update(uref, { points: pts - next.price, lastUpgradeId: docId });
      });
      flash(docId);
      banner('');
      toast(next.name + ' 완성 — 배당 ' + pctSign(next.buff) +
        (next.income ? ' · 하루 ' + fmt(next.income) + 'P' : ''));
    } catch (e) {
      if (e && e.friendly) banner(e.message);
      else fail(e, '건물을 올리지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  /* 훈련 — 훈련장에서 한 단계 올린다. 포인트 = 5,000 + 5,000×단계, 규칙이 같은 값으로 검증. */
  async function trainUp() {
    if (!S.me) return login();
    if (S.busy) return;
    var lv = S.train | 0;
    if (lv >= H.TRAIN_MAX) return;
    var price = H.trainPrice(lv + 1);
    if (S.points < price) { banner('포인트가 부족합니다. 지금 ' + fmt(price - S.points) + 'P 모자랍니다.'); return; }
    S.busy = true; banner('');
    renderSheet();
    var uref = userRef();
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var v = u.data() || {};
        var cur = Number(v.train) || 0;
        var pts = Number(v.points) || 0;
        if (cur >= H.TRAIN_MAX) throw Object.assign(new Error('훈련은 여기까지입니다.'), { friendly: 1 });
        var cost = H.trainPrice(cur + 1);
        if (pts < cost) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        tx.update(uref, { points: pts - cost, train: cur + 1 });
      });
      toast('훈련 Lv' + (lv + 1) + ' — 배당 +' + (H.trainPct(lv + 1) / 10).toFixed(1) + '%');
    } catch (e) {
      if (e && e.friendly) banner(e.message);
      else fail(e, '훈련하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  /* 옮기기 — 건물을 골라 두고 새 칸을 누르면 그 자리로 옮긴다(단계·수입은 그대로). */
  function startMove(docId) {
    if (!S.me) return login();
    if (!S.buildings[docId]) return;
    if (S.place) { S.place = null; }
    S.move = docId;
    S.sheet = null;
    renderSheet();
    banner('옮길 칸을 눌러 주세요. 그만두려면 건물을 다시 누르세요.');
    render();
  }
  function cancelMove() {
    S.move = null;
    S.sheet = null;
    banner('');
    render();
  }
  function openMoveAt(gx, gy) {
    var b = S.buildings[S.move];
    if (!b) return cancelMove();
    S.sheet = { type: 'move', docId: b.docId, at: placeFor(b.type, gx, gy, b.docId) };
    renderSheet(); renderGhost();
  }
  async function moveTo(docId, at) {
    if (!S.me) return login();
    if (S.busy || !at) return;
    var b = S.buildings[docId];
    if (!b) return;
    if (!canPlace(b.type, at.gx, at.gy, docId)) { banner('그 자리에는 옮길 수 없어요.'); return; }
    S.busy = true; banner('');
    renderSheet();
    try {
      await buildingRef(docId).update({ gx: at.gx, gy: at.gy });
      S.move = null;
      S.sheet = { type: 'building', docId: docId };
      toast('건물을 옮겼습니다.');
    } catch (e) {
      fail(e, '건물을 옮기지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  /* 철거 — 환불 없음. 문서를 지우면 그 자리가 비어 다른 건물을 지을 수 있다. */
  async function demolish(docId) {
    if (!S.me) return login();
    if (S.busy) return;
    var b = S.buildings[docId];
    if (!b) return;
    S.busy = true; banner('');
    renderSheet();
    try {
      await buildingRef(docId).delete();
      S.sheet = null;
      banner('');
      toast(H.byId(b.type).name + '을(를) 철거했습니다. (환불 없음)');
    } catch (e) {
      fail(e, '철거하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  async function claimOne(docId) {
    var b = S.buildings[docId];
    if (!b) return 0;
    var days = H.claimDays(b);
    if (!days) return 0;
    var uref = userRef(), ref = buildingRef(docId);
    var gained = 0;
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var bd = await tx.get(ref);
        if (!bd.exists) throw Object.assign(new Error('건물 정보를 찾지 못했습니다.'), { friendly: 1 });
        var d = bd.data() || {};
        var from = H.atMs(d.lastYieldAt) || H.atMs(d.builtAt);
        var nowDays = Math.min(H.CLAIM_MAX_DAYS, Math.max(0, Math.floor((Date.now() - from) / H.CLAIM_MS)));
        if (nowDays < 1) throw Object.assign(new Error('아직 수확할 시간이 되지 않았습니다.'), { friendly: 1 });
        var pts = Number((u.data() || {}).points) || 0;
        gained = withGear(nowDays * (Number(d.yield) || 0));   // 장비(모자·신발) 보너스 포함
        tx.update(ref, { lastYieldAt: firebase.firestore.FieldValue.serverTimestamp() });
        tx.update(uref, { points: pts + gained, lastClaimId: docId, lastClaimDays: nowDays });
      });
    } catch (e) {
      var code = String((e && (e.code || (e.error && e.error.code))) || '');
      if (/permission|denied|insufficient/i.test(code)) {
        try {
          var fresh = await ref.get();
          var fv = (fresh.exists && fresh.data()) || {};
          if (fv.lastYieldAt && H.claimDays({ yield: fv.yield, lastYieldAt: fv.lastYieldAt }) < 1) {
            throw Object.assign(new Error('아직 수확 시간이 아닙니다. 기기 시각이 서버와 다를 수 있어요.'), { friendly: 1 });
          }
        } catch (inner) {
          if (inner && inner.friendly) throw inner;
        }
      }
      throw e;
    }
    return gained;
  }

  async function claimAll() {
    if (!S.me) return login();
    if (S.busy) return;
    var ready = list().filter(function (b) { return H.claimDays(b) > 0; });
    if (!ready.length) { toast('받을 수익이 아직 없습니다.'); return; }
    S.busy = true; banner('');
    render();
    var total = 0, done = 0;
    try {
      for (var i = 0; i < ready.length; i++) {
        var got = await claimOne(ready[i].docId);
        if (got) { total += got; done++; }
      }
      toast(done + '채에서 ' + fmt(total) + 'P를 받았습니다.');
    } catch (e) {
      if (done) toast(done + '채에서 ' + fmt(total) + 'P를 받았습니다. 나머지는 다시 시도해 주세요.');
      if (e && e.friendly) banner(e.message);
      else fail(e, '수확하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  /* ── 로그인·데이터 ────────────────────────────────────────── */
  function watchUser(u) {
    S.me = u;
    S.points = 0; S.char = null; S.nickname = '';
    S.buildings = {}; S.loaded = false; S.rulesMissing = false; S.place = null;
    if (S.userUnsub) { S.userUnsub(); S.userUnsub = null; }
    if (S.bUnsub) { S.bUnsub(); S.bUnsub = null; }
    banner('');
    if (!u) { renderActor(); render(); return; }
    var uid = u.uid;
    var uref = db.collection('users').doc(uid);

    S.userUnsub = uref.onSnapshot(function (d) {
      var v = (d.exists && d.data()) || {};
      S.points = Number(v.points) || 0;
      S.nickname = v.nickname || '';
      S.char = v.char || null;
      S.train = Number(v.train) || 0;
      S.milestone = Number(v.milestone) || 0;
      window.clutchNickname = S.nickname || (u.displayName || '');
      renderActor();
      render();
      checkMilestone(uid, v);
    }, function (e) { fail(e, '내 정보를 불러오지 못했습니다.'); });

    S.bUnsub = uref.collection('buildings').onSnapshot(function (snap) {
      S.buildings = {};
      snap.docs.forEach(function (doc) {
        var v = doc.data() || {};
        var type = v.type || v.id;                       // 예전 문서(id=종류)는 읽을 때 승격
        if (!H.byId(type)) return;
        var f = H.footprint(type);
        var gx = Number(v.gx), gy = Number(v.gy);
        var cell;
        if (isFinite(gx) && isFinite(gy) && v.gx != null && v.gy != null) cell = { gx: gx, gy: gy };
        else { var lc = H.legacyCell(v.slot); cell = H.clampCell(lc.gx, lc.gy, f.w, f.h); }
        var lvl = Math.max(1, Number(v.level) || 1);
        S.buildings[doc.id] = {
          docId: doc.id,
          type: type,
          gx: cell.gx, gy: cell.gy, fw: f.w, fh: f.h,
          level: lvl,
          yield: v.yield != null ? Number(v.yield) || 0 : H.incomeOf(type, lvl),
          buff: v.buff != null ? Number(v.buff) || 0 : H.buffOf(type, lvl),
          lastYieldAt: v.lastYieldAt || null,
          builtAt: v.builtAt || null
        };
      });
      S.loaded = true;
      render();
    }, function (e) {
      S.loaded = false;
      fail(e, '건물 목록을 불러오지 못했습니다.');
    });
  }

  /* 도달한 마일스톤이 저장값보다 높으면 축하하고 한 번만 저장한다(포인트 계산은 건드리지 않는다). */
  function checkMilestone(uid, v) {
    var got = H.reachedMilestone(Number(v.points) || 0);
    if (!got || got.v <= (Number(v.milestone) || 0)) return;
    S.milestone = got.v;
    celebrate(got);
    try {
      urefOf(uid).update({ milestone: got.v }).catch(function () { /* 규칙 게시 전이면 화면만 */ });
    } catch (e) { /* 저장 실패는 축하를 막지 않는다 */ }
  }
  function urefOf(uid) { return db.collection('users').doc(uid); }

  async function ensureUser(u) {
    if (!u) return;
    var ref = db.collection('users').doc(u.uid);
    try {
      await db.runTransaction(async function (tx) {
        var d = await tx.get(ref);
        if (!d.exists) {
          tx.set(ref, {
            uid: u.uid,
            displayName: u.displayName || '회원',
            photoURL: u.photoURL || '',
            points: 100000,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            weekProfit: 0, totalProfit: 0, winRate: 0, maxOdds: 0
          });
        }
      });
    } catch (e) { /* 읽기만 되면 화면은 그대로 쓴다 */ }
  }

  /* ── 이벤트 ───────────────────────────────────────────────── */
  function bind() {
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      /* 전광판 시트는 모달이 아니다 — 바깥(마을)을 누르면 닫히고, 그 누름은 마을에도 그대로 전달된다. */
      var sbx = $('sched');
      if (sbx && !sbx.hidden && !t.closest('#sched .hs-card') && !t.closest('#lotBoard')) closeSched();
      if (t.closest('[data-hs-close]')) { S.sheet = null; renderSheet(); renderGhost(); return; }

      var item = t.closest('[data-lot-id]');
      if (item) {
        var lid = item.getAttribute('data-lot-id');
        banner('');
        if (S.place) cancelPlace();                  // 배치 중에 건물을 누르면 배치는 그만둔다
        if (S.move) {
          var wasMoving = S.move === lid;
          cancelMove();                      // 옮기는 중에 건물을 누르면 그만둔다
          if (wasMoving) return;
        }
        if (nearBuilding(lid)) { openRoom(lid); return; }       // 문 앞이면 안으로
        openBuilding(lid); return;
      }
      if (t.closest('[data-room-close]') || t.id === 'roomOut') { closeRoom(); return; }
      if (t.id === 'roomUp') {
        var rid = S.room && S.room.docId;
        closeRoom();
        if (rid) openBuilding(rid);
        return;
      }
      if (t.id === 'roomHoop') {
        var sr = $('roomStage'), hr = $('roomHoop');
        if (!sr || !hr) return;
        var a = sr.getBoundingClientRect(), b2 = hr.getBoundingClientRect();
        shoot({ x: (b2.left + b2.width / 2 - a.left) / a.width * 100 + (Math.random() * 8 - 4),
                y: (b2.top + b2.height / 2 - a.top) / a.height * 100 + (Math.random() * 8 - 4) });
        return;
      }

      /* 빈 칸 — 배치 중이면 그 자리에 짓기, 옮기는 중이면 옮길 자리, 평소엔 「건물 짓기」를 먼저 누르라고 알려 준다 */
      var cell = t.closest('[data-gx]');
      if (cell) {
        banner('');
        var cgx = Number(cell.getAttribute('data-gx')), cgy = Number(cell.getAttribute('data-gy'));
        if (S.move) { openMoveAt(cgx, cgy); return; }
        if (S.place) { tryPlace(cgx, cgy); return; }
        nudgeBuild();
        return;
      }
      if (t.closest('#lotBuildBtn')) { openBuildList(); return; }
      if (t.closest('#lotPlaceCancel')) { cancelPlace(); return; }
      if (t.id === 'hsMove') { startMove(S.sheet && S.sheet.docId); return; }
      if (t.id === 'hsMoveGo') {
        if (S.sheet && S.sheet.type === 'move' && S.sheet.at) moveTo(S.sheet.docId, S.sheet.at);
        return;
      }
      if (t.id === 'hsMoveCancel') { cancelMove(); return; }

      /* 건물 목록에서 고르기 → 배치 모드(무대로 돌아가 빈 칸을 누른다) */
      var pick = t.closest('[data-pick]');
      if (pick) {
        if (!S.sheet || S.sheet.type !== 'build') return;
        enterPlace(pick.getAttribute('data-pick'));
        return;
      }
      if (t.id === 'hsBack') {
        if (S.sheet && S.sheet.type === 'remove') { openBuilding(S.sheet.docId); return; }
        if (S.sheet && S.sheet.type === 'move') { cancelMove(); return; }
        return;
      }
      if (t.id === 'hsRemove') {
        if (S.sheet && S.sheet.type === 'building') { S.sheet = { type: 'remove', docId: S.sheet.docId }; renderSheet(); }
        return;
      }
      if (t.id === 'hsRemoveYes') {
        if (S.sheet && S.sheet.type === 'remove') demolish(S.sheet.docId);
        return;
      }
      if (t.id === 'hsTrain') { trainUp(); return; }

      if (t.id === 'cfClose') { closeCelebrate(); return; }
      if (t.closest('[data-sched-close]')) { closeSched(); return; }
      var sday = t.closest('[data-sched-day]');
      if (sday) { board.schedDay = sday.getAttribute('data-sched-day'); paintSched(); return; }
      if (t.closest('#lotBoard')) {
        if (sbx && !sbx.hidden) closeSched(); else openSched();     // 같은 판을 다시 누르면 닫는다
        return;
      }
      if (t.id === 'lsClaim') { claimAll(); return; }
      if (t.id === 'hsClaim') { claimAll(); return; }
      if (t.id === 'hsIn') { if (S.sheet && S.sheet.docId) openRoom(S.sheet.docId); return; }
      if (t.id === 'hsUp') { if (!S.me) return login(); if (S.sheet && S.sheet.type === 'building') upgrade(S.sheet.docId); return; }
    });

    /* 배치 중 — 마우스가 지나는 칸에 놓일 자리(그림자)를 미리 보여 준다. */
    var plots = $('lotPlots');
    if (plots) {
      plots.addEventListener('pointerover', function (e) {
        if (!S.place || !e.target.closest) return;
        var c = e.target.closest('[data-gx]');
        if (!c) return;
        var gx = Number(c.getAttribute('data-gx')), gy = Number(c.getAttribute('data-gy'));
        if (S.place.gx === gx && S.place.gy === gy) return;
        S.place.gx = gx; S.place.gy = gy;
        renderGhost();
      });
      plots.addEventListener('pointerleave', function () {
        if (!S.place) return;
        S.place.gx = null; S.place.gy = null;
        renderGhost();
      });
    }

    /* 무대를 누르거나 끌면 그 지점으로 걸어간다(모바일 기본). */
    var frame = $('lotFrame');
    if (frame) {
      var aim = function (e) {
        var r = frame.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var px = (e.touches ? e.touches[0].clientX : e.clientX);
        var py = (e.touches ? e.touches[0].clientY : e.clientY);
        walkTo((px - r.left) / r.width * 100, (r.bottom - py) / r.height * 100);
      };
      frame.addEventListener('pointerdown', function (e) {
        if (e.target.closest('.lot-item, .lot-cell, .lot-chip, .lot-board')) return;
        aim(e);
      });
      frame.addEventListener('pointermove', function (e) {
        if (e.buttons !== 1) return;                 // 누르고 끄는 동안만 따라온다
        if (e.target.closest('.lot-item, .lot-cell, .lot-board')) return;
        aim(e);
      });
    }
    /* PC — 방향키로도 한 칸씩 */
    document.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'Escape' && S.place) { cancelPlace(); return; }
      if (k === 'Escape' && S.move) { cancelMove(); return; }
      if (k === 'Escape') { closeSched(); return; }
      if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (!S.me && !S.preview) return;
      e.preventDefault();
      walkTo(A.x + (k === 'ArrowLeft' ? -4 : k === 'ArrowRight' ? 4 : 0),
             A.y + (k === 'ArrowDown' ? -4 : k === 'ArrowUp' ? 4 : 0));
    });
    window.addEventListener('resize', function () { renderActor(); });
    setInterval(function () { if (S.me) renderSummary(); }, 60000);
  }

  function boot() {
    if ($('lotLoading')) $('lotLoading').hidden = true;
    paintBoardIdle();                      // 전광판은 정적 — 경기·점수는 누를 때만
    renderSceneOnce();
    setInterval(function () { renderSceneOnce(); }, 30 * 60 * 1000);   // 30분마다 때 다시 계산
    renderActor();
    render();
    bind();
    if (!auth) return;
    auth.onAuthStateChanged(function (u) { ensureUser(u); watchUser(u); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 테스트·미리보기용 — 저장하지 않고 화면만 채운다(스크린숏·자동 점검). */
  window.VERSUS_HOME_APP = {
    state: S,
    paint: render,
    sheet: function (sh) { S.sheet = sh; renderSheet(); },
    preview: function (map) {
      S.preview = true; S.loaded = true; S.buildings = {};
      Object.keys(map || {}).forEach(function (k) {
        var b = map[k] || {};
        var type = b.type || b.id || k;
        if (!H.byId(type)) return;
        var f = H.footprint(type);
        var cell;
        if (b.gx != null && b.gy != null) cell = { gx: b.gx, gy: b.gy };
        else { var lc = H.legacyCell(b.slot); cell = H.clampCell(lc.gx, lc.gy, f.w, f.h); }
        var lvl = Math.max(1, Number(b.level) || 1);
        S.buildings[k] = {
          docId: k, type: type, gx: cell.gx, gy: cell.gy, fw: f.w, fh: f.h, level: lvl,
          yield: b.yield != null ? Number(b.yield) : H.incomeOf(type, lvl),
          buff: b.buff != null ? Number(b.buff) : H.buffOf(type, lvl),
          lastYieldAt: b.lastYieldAt || null, builtAt: b.builtAt || null
        };
      });
      render();
    },
    /* 축하 연출 확인용(스크린숏) — 포인트만 바꿔 그린다. */
    demoPoints: function (p) { S.points = Number(p) || 0; render(); },
    party: function (i) { celebrate(H.MILESTONES[i == null ? 3 : i]); }
  };
})();
