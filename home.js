/* =============================================================
   VERSUS — 마이타운(index.html)
   -------------------------------------------------------------
   · 로그인한 사람의 v8 도트 캐릭터가 공터에 서 있고, 땅은 두 구획으로 나뉜다.
       집 구역(생활용)      — 지으면 베팅 배당이 올라요
       경기장 구역(돈벌이용) — 배당도 오르고 하루 수입이 생겨요
   · 구획이나 빈 자리를 누르면 그 구획의 건물 종류가 바텀시트로 뜨고, 고르면 그 자리에 선다.
     지어진 건물을 누르면 정보·업그레이드·수확 시트가 뜬다.
   · 짓기·올리기·수확은 트랜잭션 한 번 = ①건물 문서 ②users.points 두 곳을 같이 바꾼다.
     가격·수입·배당 보너스는 firestore.rules 가 같은 값으로 다시 검사한다.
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
    sheet: null,        // { type:'zone', key:'life', slot:2 } | { type:'building', id:'court' }
    userUnsub: null,
    bUnsub: null,
    lastBuilt: '',
    room: null,         // { id } — 실내 구경 중인 건물
    milestone: 0            // users/{uid}.milestone — 이미 도달한 마일스톤(포인트)
  };

  function list() {
    return Object.keys(S.buildings).map(function (id) { return S.buildings[id]; })
      .filter(Boolean)
      .sort(function (a, b) { return (a.slot | 0) - (b.slot | 0); });
  }
  function builtIds() { return Object.keys(S.buildings); }
  function freeSlotIn(zoneKey) {
    var slots = H.slotsOfZone(zoneKey);
    for (var i = 0; i < slots.length; i++) if (!slotTaken(slots[i])) return slots[i];
    return -1;
  }
  function slotTaken(slot) {
    return list().some(function (b) { return (b.slot | 0) === slot; });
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

  /* ── 공터 그리기 ──────────────────────────────────────────── */
  function renderSceneOnce() {
    var scene = $('lotScene');
    if (scene && !scene.firstChild) scene.innerHTML = ART.scene();
  }

  /* ── 캐릭터 걷기 ────────────────────────────────────────────
     무대(공터) 안을 눌러 그 지점으로 걸어간다. 방향키도 된다.
     건물 박스는 못 지나가고, 가까이 가면 그 건물 이름표가 살짝 뜬다.
     위치는 저장하지 않는다(새로 열면 가운데 아래). */
  var A = { x: 50, y: 4, tx: 50, ty: 4, walking: false, flip: false, raf: 0, frame: 0 };
  var ACTOR_W = 15;                                  // 무대 폭 대비 캐릭터 폭(%)

  function actorBoxes() {
    var out = [];
    list().forEach(function (b) {
      var p = H.pos(b.slot);
      if (!p) return;
      var hgt = p.w * 0.5;                           // 스프라이트 34×20 → 무대 5:6 보정
      out.push({ id: b.id, x0: p.x - p.w / 2 - 1, x1: p.x + p.w / 2 + 1, y0: p.b - 2, y1: p.b + hgt });
    });
    return out;
  }
  function blocked(x, y) {
    return actorBoxes().some(function (r) { return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1; });
  }
  function clampSpot(x, y) {
    x = Math.max(6, Math.min(94, x));
    y = Math.max(3, Math.min(88, y));
    return { x: x, y: y };
  }
  function placeActor() {
    var actor = $('lotActor');
    if (!actor) return;
    actor.style.left = A.x + '%';
    actor.style.bottom = A.y + '%';
    actor.style.width = ACTOR_W + '%';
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
    var h = Math.max(40, Math.round(w * 0.15));      // 360 → 54px (땅이 넓어 보이게 작게)
    actor.innerHTML = C.html(S.char, h, 'lot-avt', { plain: true });
    actor.hidden = false;
    placeActor();
  }

  function renderZones() {
    var box = $('lotZones');
    if (!box) return;
    box.innerHTML = H.ZONES.map(function (z) {
      var p = z.plate;
      var mine = list().filter(function (b) { var zz = H.zoneOf(b.id); return zz && zz.key === z.key; }).length;
      /* 집은 한 채만 — 집 구역 카운터는 ' 집 0/1' 로 따로 센다. */
      if (z.key === 'life') {
        var hasHouse = !!S.buildings.house;
        return '<div class="lot-zone" data-zone="' + z.key + '" ' +
          'style="left:' + p.left + '%;right:' + p.right + '%;bottom:' + p.bottom + '%;height:' + p.height + '%">' +
          '<span class="lz-label">' + esc(z.emoji + ' ' + z.name) + ' <i>집 ' + (hasHouse ? 1 : 0) + '/1 · ' + mine + '/' + z.slots.length + '</i></span>' +
          '</div>';
      }
      return '<div class="lot-zone" data-zone="' + z.key + '" ' +
        'style="left:' + p.left + '%;right:' + p.right + '%;bottom:' + p.bottom + '%;height:' + p.height + '%">' +
        '<span class="lz-label">' + esc(z.emoji + ' ' + z.name) + ' <i>' + mine + '/' + z.slots.length + '</i></span>' +
        '</div>';
    }).join('');
  }

  function renderPlots() {
    var box = $('lotPlots');
    if (!box) return;
    var out = [];
    H.ZONES.forEach(function (z) {
      z.slots.forEach(function (slot) {
        if (slotTaken(slot)) return;
        var p = H.pos(slot);
        out.push('<button type="button" class="lot-plot" data-plot="' + slot + '" data-zone="' + z.key + '" ' +
          'style="left:' + p.x + '%;bottom:' + (p.b + 2) + '%;width:' + Math.max(11, p.w * 0.62) + '%" ' +
          'aria-label="' + esc(z.name) + ' 빈 자리 — 건물 짓기">+</button>');
      });
    });
    box.innerHTML = out.join('');
  }

  function renderItems() {
    var box = $('lotItems');
    if (!box) return;
    var out = [];
    list().forEach(function (b) {
      var def = H.byId(b.id);
      if (!def) return;
      var p = H.pos(b.slot);
      var scale = 1 + 0.07 * (Math.max(1, b.level) - 1);
      var fresh = S.lastBuilt === b.id ? ' is-fresh' : '';
      out.push('<button type="button" class="lot-item' + fresh + '" data-lot-id="' + esc(b.id) + '" ' +
        'style="left:' + p.x + '%;bottom:' + p.b + '%;width:' + (p.w * scale).toFixed(1) + '%" ' +
        'aria-label="' + esc(def.name + ' ' + H.levelName(b.id, b.level) + ' 정보 보기') + '">' +
        ART.sprite(b.id, b.level) +
        '<span class="li-tag">' + esc(def.emoji + ' ' + def.name) + ' <i>Lv' + (b.level | 0) + '</i></span>' +
        '</button>');
    });
    box.innerHTML = out.join('');
  }

  function renderSummary() {
    var sum = H.summary(list(), Date.now());
    if ($('lsDay')) $('lsDay').textContent = fmt(sum.perDay) + 'P';
    if ($('lsReady')) $('lsReady').textContent = fmt(sum.ready) + 'P';
    var nxt = $('lsNext');
    if (nxt) {
      var showNext = !sum.ready && sum.nextAt;
      nxt.hidden = !showNext;
      if (showNext) nxt.textContent = '다음 ' + nextText(sum.nextAt);
    }
    var claim = $('lsClaim');
    if (claim) {
      claim.disabled = !(S.me && sum.ready > 0) || S.busy;
      claim.textContent = sum.ready > 0 ? '수확 ' + fmt(sum.ready) + 'P' : '수확';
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
      var all = list().length >= H.SLOTS;
      hint.textContent = all
        ? '모든 자리에 건물을 지었어요. 건물을 눌러 올려 보세요.'
        : '빈 땅이나 구역을 눌러 건물을 지어요';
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
  function openZone(key, slot) {
    var z = H.zoneByKey(key);
    if (!z) return;
    var target = (slot != null && !slotTaken(slot) && z.slots.indexOf(Number(slot)) >= 0)
      ? Number(slot) : freeSlotIn(key);
    if (target < 0) {                                  // 자리가 없으면 건물 정보로 안내
      S.sheet = { type: 'zone-full', key: key };
    } else {
      S.sheet = { type: 'zone', key: key, slot: target };
    }
    renderSheet();
  }

  function buildCard(def, target, busyBuild) {
    var lv1 = H.step(def.id, 1);
    var owned = S.buildings[def.id];
    var buffTxt = '<b>' + pctSign(lv1.buff) + '</b>';
    var incTxt = lv1.income ? ' <i>하루 +' + fmt(lv1.income) + 'P</i>' : '';
    var isHouseTaken = def.id === 'house' && !!S.buildings.house;
    var right = owned
      ? '<span class="bc-owned">지음 · Lv' + owned.level + '</span>'
      : isHouseTaken
        ? '<span class="bc-owned">한 채만</span>'
        : '<span class="bc-cost">' + fmt(lv1.price) + 'P</span>';
    return '<button type="button" class="hs-bcard' + (owned ? ' is-owned' : '') + (isHouseTaken && !owned ? ' is-locked' : '') + '" data-pick="' + esc(def.id) + '"' +
      (owned || busyBuild ? '' : '') + '>' +
      '<span class="bc-art">' + ART.sprite(def.id, owned ? owned.level : 1) + '</span>' +
      '<span class="bc-main">' +
        '<span class="bc-name">' + esc(def.name) + ' · ' + esc(lv1.name) + '</span>' +
        '<span class="bc-eff">배당 ' + buffTxt + incTxt + '</span>' +
      '</span>' + right +
      '</button>';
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

    if (sh.type === 'zone' || sh.type === 'zone-full') {
      var z = H.zoneByKey(sh.key);
      var kinds = z.kinds.map(function (id) { return H.byId(id); }).filter(Boolean);
      var free = sh.type === 'zone' ? sh.slot : -1;
      body.innerHTML =
        '<div class="hs-head">' +
          '<span class="hs-kind">' + esc(z.emoji + ' ' + z.name) + ' · ' + kinds.length + '종</span>' +
          '<h2>' + esc(z.name) + '에 지을 건물</h2>' +
          '<p class="hs-note">' + esc(z.note) + ' · 배당은 내 모든 베팅에 붙습니다.</p>' +
        '</div>' +
        '<div class="hs-build">' + kinds.map(function (def) {
          return buildCard(def, free, S.busy);
        }).join('') + '</div>' +
        '<p class="hs-msg">' + (free < 0
          ? '이 구역은 자리가 다 찼어요. 지은 건물을 눌러 올려 주세요.'
          : '고르면 이 구역의 빈 자리에 바로 섭니다.') + '</p>';
      return;
    }

    var b = S.buildings[sh.id], def = H.byId(sh.id);
    if (!b || !def) { S.sheet = null; renderSheet(); return; }
    var step = H.step(sh.id, b.level);
    var next = H.nextOf(sh.id, b.level);
    var days = H.claimDays(b);
    var amount = H.claimAmount(b);
    var ready = days > 0;
    body.innerHTML =
      '<div class="hs-art">' + ART.sprite(sh.id, b.level) + '</div>' +
      '<span class="hs-kind">' + esc(H.KIND_NAME[def.kind]) + ' · ' + esc(def.tag) + ' · LV' + b.level + '</span>' +
      '<h2>' + esc(step.name) + '</h2>' +
      '<p class="hs-note">' + esc(step.note || def.blurb) + '</p>' +
      '<div class="hs-big">' +
        '<div><span>배당 보너스</span><b>' + pctSign(step.buff) + '</b></div>' +
        '<div><span>하루 수입</span><b>' + (step.income ? '+' + fmt(step.income) + 'P' : '—') + '</b></div>' +
      '</div>' +
      '<div class="hs-when">' +
        '<span>다음 수확</span><b>' + (ready ? days + '일치 모임' : nextText(H.readyAt(b))) + '</b>' +
      '</div>' +
      (step.income
        ? '<button type="button" class="hs-claim" id="hsClaim"' + (ready ? '' : ' disabled') + '>' +
            (ready ? '지금 수확 +' + fmt(amount) + 'P' : '아직 받을 게 없어요') + '</button>'
        : '') +
      (next
        ? '<div class="hs-prog"><span>다음 단계까지</span><b>' +
            (S.me ? (S.points >= next.price ? '지을 수 있어요' : '+' + fmt(next.price - S.points) + 'P') : fmt(next.price) + 'P') +
            '</b><i style="width:' + Math.max(3, Math.min(100, Math.round((S.points / next.price) * 100))) + '%"></i></div>' +
          '<button type="button" class="hs-up" id="hsUp"' + (S.me && S.points >= next.price && !S.busy ? '' : ' disabled') + '>' +
            esc(next.name) + '로 올리기 · ' + fmt(next.price) + 'P' +
            '<small>배당 ' + pctSign(next.buff) + (next.income ? ' · 하루 +' + fmt(next.income) + 'P' : '') + ' · 회수 ' +
            (next.income ? H.paybackDays(sh.id, b.level + 1) + '일' : '—') + '</small></button>'
        : '<p class="hs-max">최고 단계입니다 — 이 건물은 여기까지 키웠어요.</p>') +
      '<button type="button" class="hs-in" id="hsIn">🚪 안으로 들어가 보기</button>' +
      '<p class="hs-msg" id="hsMsg"></p>';
  }

  function render() {
    renderZones();
    renderPlots();
    renderItems();
    renderSummary();
    renderPoints();
    renderMilestone();
    renderSheet();
  }

  /* ── 공터 안 전광판 ─────────────────────────────────────────
     무대 위쪽에 세워진 판(그림은 home-art) 위에 경기 줄을 얹는다.
     판을 누르면 요일 선택 → 그 요일 경기 목록 → 경기(배당·응원). */
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var S_DATA = window.CLUTCH_DATA || { days: [] };
  var board = { day: null, list: [], i: 0, timer: 0, schedDay: null };

  function ymd(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).toString().padStart(2, '0') + '-' + d.getDate().toString().padStart(2, '0');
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
  function rowHTML(g) {
    var r = g.result || {}, st = stateOf(g);
    var tag = st === 'live' ? 'LIVE' : st === 'final' ? '종료' : '예정';
    return '<div class="lb-row ' + (st === 'live' ? 'is-live' : '') + '">' +
      '<span class="lbr-l">' + esc(g.league || '') + '</span>' +
      '<span class="lbr-t">' + esc((g.home && g.home.name || '홈').slice(0, 9)) + '</span>' +
      '<b class="lbr-s">' + (r.homeScore == null ? '-' : r.homeScore) + '</b>' +
      '<i>:</i>' +
      '<b class="lbr-s">' + (r.awayScore == null ? '-' : r.awayScore) + '</b>' +
      '<span class="lbr-t away">' + esc((g.away && g.away.name || '원정').slice(0, 9)) + '</span>' +
      '<span class="lbr-st">' + tag + '</span>' +
      '</div>';
  }
  function paintBoard() {
    var box = $('lbRows');
    if (!box) return;
    if (!board.list.length) {
      box.innerHTML = '<div class="lb-empty">오늘은 경기가 없어요 · 눌러서 일정 보기</div>';
      return;
    }
    var n = Math.min(3, board.list.length);
    var out = '';
    for (var k = 0; k < n; k++) out += rowHTML(board.list[(board.i + k) % board.list.length]);
    box.innerHTML = out;
  }
  function setBoardDay(ds) {
    board.day = ds;
    board.list = boardGames(ds);
    board.i = 0;
    paintBoard();
  }
  function tickBoard() {
    if (board.list.length < 4) return;            // 3줄이 한 화면이면 천천히 넘긴다
    board.i = (board.i + 1) % board.list.length;
    paintBoard();
  }
  function bootBoard() {
    setBoardDay(ymd(new Date()));
    if (!board.list.length) {                     // 오늘 경기가 없으면 다음 경기 있는 날을 미리 보여 준다
      var days = (S_DATA.days || []).map(function (d) { return d.date; }).sort();
      for (var i = 0; i < days.length; i++) if (days[i] >= ymd(new Date()) && gamesRaw(days[i]).length) { setBoardDay(days[i]); break; }
    }
    if (board.timer) clearInterval(board.timer);
    board.timer = setInterval(tickBoard, 3800);
  }

  /* ── 일정 시트 (요일 → 경기) ──────────────────────────────── */
  function openSched(ds) {
    board.schedDay = ds || board.day || ymd(new Date());
    var box = $('sched');
    if (!box) return;
    box.hidden = false;
    document.body.classList.add('hs-open');
    paintSched();
  }
  function closeSched() {
    var box = $('sched');
    if (box) box.hidden = true;
    document.body.classList.remove('hs-open');
  }
  function paintSched() {
    var t = new Date(), chips = '', list = '';
    for (var i = 0; i < 7; i++) {
      var d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
      var ds = ymd(d);
      chips += '<button type="button" class="sd-chip' + (ds === board.schedDay ? ' on' : '') + '"' +
        ' data-sched-day="' + ds + '">' + (i === 0 ? '오늘' : WD[d.getDay()]) + '</button>';
    }
    if ($('schedDays')) $('schedDays').innerHTML = chips;
    var games = boardGames(board.schedDay);
    if (!games.length) {
      list = '<p class="sched-empty">이 날은 경기가 없어요.</p>';
    } else {
      list = games.map(function (g) {
        var st = stateOf(g);
        return '<div class="sched-row">' +
          '<a class="sr-main" href="games.html?day=' + encodeURIComponent(board.schedDay) + '#' + encodeURIComponent(g.id) + '">' +
            '<span class="sr-top"><i class="sr-live ' + (st === 'live' ? 'on' : '') + '">' + (st === 'live' ? 'LIVE' : st === 'final' ? '종료' : '예정') + '</i>' +
            '<em>' + esc(g.league || '') + '</em></span>' +
            '<span class="sr-teams">' + esc(g.home && g.home.name || '홈') + ' <b>' + ((g.result || {}).homeScore == null ? '' : (g.result.homeScore + ' : ' + g.result.awayScore + ' ')) + '</b>vs ' + esc(g.away && g.away.name || '원정') + '</span>' +
            '<span class="sr-go">배당 · 베팅 →</span>' +
          '</a>' +
          '<a class="sr-cheer" href="cheer.html?g=' + encodeURIComponent(g.id) + '">응원</a>' +
          '</div>';
      }).join('');
    }
    if ($('schedList')) $('schedList').innerHTML = list;
  }

  /* ── 실내 구경 ──────────────────────────────────────────────
     문 앞(건물 가까이)에서 건물을 누르면 그 건물 안으로 들어간다. 방 한 장 + 캐릭터 +
     건물 정보 + 업그레이드(기존 시트 그대로) + 나가기. 농구장에서는 골대를 눌러 공을 던진다.
     보상은 이번엔 없다(ROOM_REWARD=false) — 파밍 밸런스는 따로 정할 일. */
  var ROOM_REWARD = false;          // 나중에 하루 상한 보상(+500P)을 붙일 자리
  var roomShots = { made: 0, tried: 0 };
  var ROOM_KIND = { house: '집', yard: '마당', stand: '응원석', lounge: '라운지',
                    court: '농구장', field: '축구장', shop: '상가', gym: '체육관', booth: '중계 부스' };

  function nearBuilding(id) {
    var b = S.buildings[id]; if (!b) return false;
    var p = H.pos(b.slot); if (!p) return false;
    var hgt = p.w * 0.5;
    var cx = p.x, cy = p.b + hgt / 2;
    return Math.abs(cx - A.x) + Math.abs(cy - A.y) < 14;
  }
  function openRoom(id) {
    var b = S.buildings[id], def = H.byId(id);
    if (!b || !def) return;
    S.room = { id: id };
    S.sheet = null;
    renderSheet();
    var box = $('room');
    if (!box) return;
    box.hidden = false;
    document.body.classList.add('hs-open');
    if ($('roomArt')) $('roomArt').innerHTML = ART.room(id === 'court' ? 'court' : id);
    var step = H.step(id, b.level);
    if ($('roomChar')) $('roomChar').innerHTML = C ? C.html(S.char, Math.round((($('roomStage') || {}).clientWidth || 320) * 0.17), 'room-avt', { plain: true }) : '';
    if ($('roomKind')) $('roomKind').textContent = ROOM_KIND[id] || def.tag;
    if ($('roomName')) $('roomName').textContent = step.name;
    if ($('roomStats')) $('roomStats').textContent =
      '배당 +' + (step.buff / 10).toFixed(1) + '%' +
      (step.income ? ' · 하루 +' + fmt(step.income) + 'P' : '') +
      ' · Lv' + b.level + (H.nextOf(id, b.level) ? ' · 다음 단계 ' + fmt(H.nextOf(id, b.level).price) + 'P' : '');
    var hoop = $('roomHoop'), score = $('roomScore');
    var isCourt = id === 'court';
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
      var item = document.querySelector('.lot-item[data-lot-id="court"]');
      if (item) item.classList.add('is-cheer');
      setTimeout(function () { if (item) item.classList.remove('is-cheer'); }, 500);
    }, 700);
  }

  /* ── 짓기 · 올리기 · 수확 ─────────────────────────────────── */
  function userRef() { return db.collection('users').doc(S.me.uid); }
  function buildingRef(id) { return userRef().collection('buildings').doc(id); }

  function flash(id) {
    S.lastBuilt = id;
    setTimeout(function () {
      if (S.lastBuilt === id) { S.lastBuilt = ''; renderItems(); }
    }, 900);
  }

  async function build(id, slot) {
    if (!S.me) return login();
    if (S.busy) return;
    var def = H.byId(id);
    if (!def || S.buildings[id]) return;
    var price = H.priceOf(id, 1);
    var target = (slot != null && !slotTaken(slot)) ? Number(slot) : slotTaken(H.slotOf(id)) ? -1 : H.slotOf(id);
    if (target < 0) target = freeSlotIn(H.zoneOf(id) ? H.zoneOf(id).key : 'money');
    if (target < 0) { banner('지을 자리가 없습니다. 다른 건물을 올려 보세요.'); return; }
    if (S.points < price) { banner('포인트가 부족합니다. 지금 ' + fmt(price - S.points) + 'P 모자랍니다.'); return; }
    S.busy = true; banner('');
    renderSheet();
    var uref = userRef(), ref = buildingRef(id);
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var e = await tx.get(ref);
        var pts = Number((u.data() || {}).points) || 0;
        if (e.exists) throw Object.assign(new Error('이미 지은 건물입니다.'), { friendly: 1 });
        if (pts < price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        var now = firebase.firestore.FieldValue.serverTimestamp();
        tx.set(ref, {
          id: id,
          slot: target,
          level: 1,
          yield: H.incomeOf(id, 1),
          buff: H.buffOf(id, 1),
          builtAt: now,
          lastYieldAt: now
        });
        tx.update(uref, { points: pts - price, lastBuildId: id });
      });
      flash(id);
      S.sheet = { type: 'building', id: id };
      banner('');
      toast(H.levelName(id, 1) + ' 완성 — 배당 ' + pctSign(H.buffOf(id, 1)) +
        (H.incomeOf(id, 1) ? ' · 하루 ' + fmt(H.incomeOf(id, 1)) + 'P' : ''));
    } catch (e) {
      if (e && e.friendly) banner(e.message);
      else fail(e, '건물을 짓지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      S.busy = false;
      render();
    }
  }

  async function upgrade(id) {
    if (!S.me) return login();
    if (S.busy) return;
    var b = S.buildings[id];
    if (!b) return;
    var next = H.nextOf(id, b.level);
    if (!next) return;
    if (S.points < next.price) { banner('포인트가 부족합니다. 지금 ' + fmt(next.price - S.points) + 'P 모자랍니다.'); return; }
    S.busy = true; banner('');
    renderSheet();
    var uref = userRef(), ref = buildingRef(id);
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var bd = await tx.get(ref);
        var pts = Number((u.data() || {}).points) || 0;
        var d = bd.data() || {};
        if (!bd.exists) throw Object.assign(new Error('건물 정보를 찾지 못했습니다.'), { friendly: 1 });
        var lv = Number(d.level) || 1;
        if (lv !== b.level) throw Object.assign(new Error('이미 단계가 올라갔습니다. 새로고침해 주세요.'), { friendly: 1 });
        if (pts < next.price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        tx.update(ref, {
          level: lv + 1,
          yield: H.incomeOf(id, lv + 1),
          buff: H.buffOf(id, lv + 1),
          upgradedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        tx.update(uref, { points: pts - next.price, lastUpgradeId: id });
      });
      flash(id);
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

  async function claimOne(id) {
    var b = S.buildings[id];
    if (!b) return 0;
    var days = H.claimDays(b);
    if (!days) return 0;
    var uref = userRef(), ref = buildingRef(id);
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
        gained = nowDays * (Number(d.yield) || 0);
        tx.update(ref, { lastYieldAt: firebase.firestore.FieldValue.serverTimestamp() });
        tx.update(uref, { points: pts + gained, lastClaimId: id, lastClaimDays: nowDays });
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
        var got = await claimOne(ready[i].id);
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
    S.buildings = {}; S.loaded = false; S.rulesMissing = false;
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
        var id = v.id || doc.id;
        var def = H.byId(id);
        S.buildings[id] = {
          id: id,
          slot: v.slot == null ? (def ? def.slot : 0) : v.slot,
          level: Number(v.level) || 1,
          yield: Number(v.yield) || H.incomeOf(id, 1),
          buff: v.buff == null ? H.buffOf(id, 1) : Number(v.buff),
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
      if (t.closest('[data-hs-close]')) { S.sheet = null; renderSheet(); return; }

      var item = t.closest('[data-lot-id]');
      if (item) {
        var lid = item.getAttribute('data-lot-id');
        banner('');
        if (nearBuilding(lid)) { openRoom(lid); return; }       // 문 앞이면 안으로
        S.sheet = { type: 'building', id: lid }; renderSheet(); return;
      }
      if (t.closest('[data-room-close]') || t.id === 'roomOut') { closeRoom(); return; }
      if (t.id === 'roomUp') {
        var rid = S.room && S.room.id;
        closeRoom();
        if (rid) { S.sheet = { type: 'building', id: rid }; renderSheet(); }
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

      var plot = t.closest('[data-plot]');
      if (plot) { openZone(plot.getAttribute('data-zone'), Number(plot.getAttribute('data-plot'))); banner(''); return; }

      var zone = t.closest('[data-zone]');
      if (zone && !plot) { openZone(zone.getAttribute('data-zone'), null); banner(''); return; }

      var pick = t.closest('[data-pick]');
      if (pick) {
        var id = pick.getAttribute('data-pick');
        if (id === 'house' && S.buildings.house) { banner('집은 한 채만 지을 수 있어요.'); return; }
        if (S.buildings[id]) { S.sheet = { type: 'building', id: id }; renderSheet(); }
        else if (S.sheet && S.sheet.type === 'zone') build(id, S.sheet.slot);
        else if (S.sheet && S.sheet.type === 'zone-full') banner('이 구역은 자리가 다 찼어요. 지은 건물을 눌러 올려 주세요.');
        return;
      }

      if (t.id === 'cfClose') { closeCelebrate(); return; }
      if (t.closest('[data-sched-close]')) { closeSched(); return; }
      var sday = t.closest('[data-sched-day]');
      if (sday) { board.schedDay = sday.getAttribute('data-sched-day'); setBoardDay(board.schedDay); paintSched(); return; }
      if (t.closest('#lotBoard')) { openSched(board.day); return; }
      if (t.id === 'lsClaim') { claimAll(); return; }
      if (t.id === 'hsClaim') { claimAll(); return; }
      if (t.id === 'hsIn') { if (S.sheet && S.sheet.id) openRoom(S.sheet.id); return; }
      if (t.id === 'hsUp') { if (!S.me) return login(); if (S.sheet && S.sheet.type === 'building') upgrade(S.sheet.id); return; }
    });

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
        if (e.target.closest('.lot-item, .lot-plot, .lot-zone, .lot-chip')) return;
        aim(e);
      });
      frame.addEventListener('pointermove', function (e) {
        if (e.buttons !== 1) return;                 // 누르고 끄는 동안만 따라온다
        if (e.target.closest('.lot-item, .lot-plot, .lot-zone')) return;
        aim(e);
      });
    }
    /* PC — 방향키로도 한 칸씩 */
    document.addEventListener('keydown', function (e) {
      var k = e.key;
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
    bootBoard();
    renderSceneOnce();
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
      S.preview = true; S.loaded = true; S.buildings = map || {};
      render();
    },
    /* 축하 연출 확인용(스크린숏) — 포인트만 바꿔 그린다. */
    demoPoints: function (p) { S.points = Number(p) || 0; render(); },
    party: function (i) { celebrate(H.MILESTONES[i == null ? 3 : i]); }
  };
})();
