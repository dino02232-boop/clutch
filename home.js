/* =============================================================
   VERSUS — 내 공터(home.html)
   -------------------------------------------------------------
   · 로그인한 사람의 v8 도트 캐릭터를 공터에 세우고, 그 땅 위에 건물을 그린다.
   · 짓기·올리기·수확은 모두 트랜잭션 한 번 = ①건물 문서 ②users.points 두 곳을
     같이 바꾼다. 포인트 차감·단계·수익은 firestore.rules 가 같은 값으로 다시 검사한다
     (home-items.js 의 가격표 = 규칙의 buildingPrice / buildingIncome).
   · 규칙을 아직 게시하지 않았으면 짓기·수확이 permission-denied 로 막힌다.
     그때는 화면을 깨뜨리지 않고 위쪽 배너에 게시 링크만 안내한다.
   ============================================================= */
(function () {
  'use strict';

  var db = window.clutchDb, auth = window.clutchAuth;
  var H = window.VERSUS_HOME, ART = window.VERSUS_HOME_ART, C = window.VERSUS_CHAR;
  if (!H || !ART) return;

  var CONSOLE_URL = 'https://console.firebase.google.com/project/versus-3f808/firestore/databases/-default-/rules';
  var RULES_RAW = 'https://raw.githubusercontent.com/dino02232-boop/clutch/main/firestore.rules';
  var RULES_TEXT = '지금은 구경만 됩니다 — Firebase 규칙에 공터(건물) 부분을 게시하면 짓기·올리기·수확이 열립니다.';

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Math.floor(Number(n) || 0).toLocaleString('ko-KR'); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* 공터 위 자리 — x 는 가로 중심(%), b 는 바닥에서 띄운 높이(%), w 는 폭(%). */
  var POS = {
    0: { x: 19, b: 45, w: 23, back: 1 },
    1: { x: 50, b: 47, w: 23, back: 1 },
    2: { x: 81, b: 45, w: 25, back: 1 },
    3: { x: 31, b: 15, w: 26 },
    4: { x: 60, b: 14, w: 26 },
    5: { x: 85, b: 17, w: 22 }
  };

  var S = {
    me: null,
    points: 0,
    nickname: '',
    char: null,          // users/{uid}.char (없으면 기본 캐릭터)
    buildings: {},       // id → { id, slot, level, yield, lastYieldAt, builtAt }
    loaded: false,       // 건물 스냅샷을 한 번이라도 받았는지
    rulesMissing: false,
    preview: false,      // 테스트·미리보기로 채운 상태(저장 안 함)
    busy: false,
    sheet: null,
    userUnsub: null,
    bUnsub: null,
    lastBuilt: ''
  };

  var list = function () {
    return H.buildings.map(function (b) { return S.buildings[b.id]; })
      .filter(Boolean)
      .sort(function (a, b) { return (a.slot | 0) - (b.slot | 0); });
  };
  function toast(t) { if (window.clutchToast) window.clutchToast(t); }
  /* 방금 지은·올린 건물만 0.9초 '톡' 하고 튀어나오게 — 그 뒤엔 표시를 지워
     포인트가 바뀔 때마다 애니메이션이 다시 돌지 않게 한다. */
  function flash(id) {
    S.lastBuilt = id;                 // 바로 뒤의 render() 가 이 건물을 '톡' 상태로 그린다
    setTimeout(function () {
      if (S.lastBuilt === id) { S.lastBuilt = ''; renderItems(); }
    }, 900);
  }
  function login() { if (window.clutchLogin) window.clutchLogin('login'); }

  /* ── 안내 ─────────────────────────────────────────────────── */
  function banner(html) {
    var el = $('homeBanner');
    if (!el) return;
    if (!html) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = html;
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
    var mins = Math.max(1, Math.round(left / 60000));   // 분으로 먼저 반올림해야 '60분'이 안 나온다
    var h = Math.floor(mins / 60), m = mins % 60;
    if (h <= 0) return m + '분 뒤';
    return h + '시간' + (m ? ' ' + m + '분' : '') + ' 뒤';
  }

  /* ── 그리기 ───────────────────────────────────────────────── */
  function renderSceneOnce() {
    var scene = $('lotScene');
    if (scene && !scene.firstChild) scene.innerHTML = ART.scene();
  }

  function renderActor() {
    var actor = $('lotActor');
    var frame = $('lotFrame');
    if (!actor || !frame || !C) return;
    var w = frame.clientWidth || 360;
    var h = Math.max(56, Math.round(w * 0.215));      // 360 → 77px
    actor.innerHTML = C.html(S.char, h, 'lot-avt', { plain: true });
    actor.hidden = false;
  }

  function renderPlots() {
    var box = $('lotPlots');
    if (!box) return;
    var out = [];
    H.buildings.forEach(function (b) {
      if (S.buildings[b.id]) return;                   // 이미 지은 자리는 건물이 대신한다
      var p = POS[b.slot] || { x: 50, b: 20, w: 20 };
      out.push('<div class="lot-plot' + (p.back ? ' is-back' : '') + '" ' +
        'style="left:' + p.x + '%;bottom:' + (p.b + 1) + '%" aria-hidden="true">+</div>');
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
      var p = POS[def.slot] || { x: 50, b: 20, w: 22 };
      var scale = 1 + 0.1 * (Math.max(1, b.level) - 1);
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
    var bs = list();
    var sum = H.summary(bs, Date.now());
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
      chip.textContent = (S.preview ? '미리보기 · ' : '공터 · ') + bs.length + '/' + H.MAX_SLOTS + '칸';
    }
  }

  /* 카드 한 줄 — 지금 단계의 하루 수익과 '회수 며칠'.
     아직 안 지었으면 그 단계(Lv1)를 지을 때의 회수 기간, 지었으면 다음 단계로 올릴 때의
     회수 기간을 적는다(카드에서 바로 결정하는 숫자). */
  function cardMeta(id, level, built) {
    var inc = H.incomeOf(id, level);
    var t = '하루 <b>+' + fmt(inc) + 'P</b>';
    var target = built ? level + 1 : level;
    if (target <= H.MAX_LEVEL) t += ' · 회수 ' + H.paybackDays(id, target) + '일';
    return t;
  }

  function renderList() {
    var box = $('hbList');
    if (!box) return;
    var out = [];
    H.buildings.forEach(function (def) {
      var b = S.buildings[def.id] || null;
      var lv = b ? b.level : 1;
      var step = H.step(def.id, lv);
      var next = b ? H.nextOf(def.id, b.level) : H.step(def.id, 1);
      var price = next ? next.price : 0;
      var can = S.me && !S.busy && price > 0 && S.points >= price;
      var btn, cost, cls = b ? 'hb-card is-built' : 'hb-card';
      if (!b) {
        btn = S.me ? '짓기' : '로그인';
        if (S.me && price > 0 && S.points < price) btn = '포인트 부족';
        cost = '<span class="hb-cost"><b>' + fmt(price) + 'P</b></span>';
      } else if (next) {
        btn = S.me ? '올리기' : '로그인';
        if (S.me && S.points < price) btn = '포인트 부족';
        cost = '<span class="hb-cost"><b>' + fmt(price) + 'P</b></span>';
      } else {
        btn = '완성';
        cost = '<span class="hb-cost">최고 단계</span>';
      }
      out.push('<div class="' + cls + '">' +
        '<div class="hb-thumb">' + ART.sprite(def.id, lv) + '</div>' +
        '<div class="hb-txt">' +
          '<span class="hb-kind">' + esc(def.kind) + (b ? ' · LV' + lv : '') + '</span>' +
          '<span class="hb-name">' + esc(H.levelName(def.id, lv)) + '</span>' +
          '<span class="hb-meta">' + cardMeta(def.id, lv, !!b) + '</span>' +
        '</div>' +
        '<div class="hb-act">' +
          '<button type="button" class="hb-btn' + (b && !next ? ' ghost' : '') + '" ' +
            'data-build="' + esc(def.id) + '"' + ((!S.me || can) ? '' : ' disabled') + '>' + btn + '</button>' +
          cost +
        '</div>' +
      '</div>');
    });
    box.innerHTML = out.join('');
  }

  function renderPoints() {
    var el = $('homePts');
    if (el) el.textContent = S.me ? fmt(S.points) + 'P' : '로그인하면 10,000P';
    var chip = $('lotChip');
    if (chip && !S.me) chip.textContent = '공터 · 둘러보는 중';
  }

  function renderSheet() {
    var wrap = $('homeSheet');
    if (!wrap) return;
    var id = S.sheet;
    if (!id || !S.buildings[id]) {
      wrap.hidden = true; S.sheet = null;
      document.body.classList.remove('hs-open');
      return;
    }
    var b = S.buildings[id], def = H.byId(id);
    var step = H.step(id, b.level);
    var next = H.nextOf(id, b.level);
    wrap.hidden = false;
    document.body.classList.add('hs-open');
    $('hsArt').innerHTML = ART.sprite(id, b.level);
    $('hsKind').textContent = def.kind + ' · LV' + b.level;
    $('hsName').textContent = step.name;
    $('hsNote').textContent = step.note || def.blurb;
    $('hsIncome').textContent = '+' + fmt(step.income) + 'P';
    var ready = H.claimReady(b);
    $('hsNext').textContent = ready ? '지금 받을 수 있어요' : nextText(H.readyAt(b));
    var claim = $('hsClaim');
    claim.hidden = !S.me;
    claim.disabled = !ready || S.busy;
    claim.textContent = '지금 수확' + (ready ? ' +' + fmt(step.income) + 'P' : '');
    var up = $('hsUp');
    if (!next) {
      up.hidden = false;
      up.disabled = true;
      up.innerHTML = '최고 단계입니다 <small>이 건물은 여기까지 키웠어요.</small>';
    } else if (!S.me) {
      up.hidden = false;
      up.disabled = false;
      up.innerHTML = '로그인하고 올리기 <small>' + esc(next.name) + ' · ' + fmt(next.price) + 'P</small>';
    } else {
      up.hidden = false;
      up.disabled = S.busy || S.points < next.price;
      up.innerHTML = esc(next.name) + '로 올리기 <small>' + fmt(next.price) + 'P · 하루 +' +
        fmt(next.income) + 'P (회수 ' + H.paybackDays(id, b.level + 1) + '일)</small>';
    }
  }

  function render() {
    renderPlots();
    renderItems();
    renderSummary();
    renderList();
    renderPoints();
    renderSheet();
  }

  /* ── 짓기 · 올리기 · 수확 ─────────────────────────────────── */
  function userRef() { return db.collection('users').doc(S.me.uid); }
  function buildingRef(id) { return userRef().collection('buildings').doc(id); }

  async function build(id) {
    if (!S.me) return login();
    if (S.busy) return;
    var def = H.byId(id);
    if (!def || S.buildings[id]) return;
    var price = H.priceOf(id, 1);
    if (S.points < price) { banner('포인트가 부족합니다. 지금 ' + fmt(Math.max(0, price - S.points)) + 'P 모자랍니다.'); return; }
    S.busy = true; banner('');
    render();
    var uref = userRef(), ref = buildingRef(id);
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var e = await tx.get(ref);
        var pts = Number((u.data() || {}).points) || 0;
        if (e.exists) throw Object.assign(new Error('이미 지은 건물입니다.'), { friendly: 1 });
        if (pts < price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        tx.set(ref, {
          id: id,
          slot: def.slot,
          level: 1,
          yield: H.incomeOf(id, 1),
          builtAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        tx.update(uref, { points: pts - price, lastBuildId: id });
      });
      flash(id);
      banner('');
      toast(H.levelName(id, 1) + '을(를) 지었습니다. 하루 ' + fmt(H.incomeOf(id, 1)) + 'P');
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
    render();
    var uref = userRef(), ref = buildingRef(id);
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(uref);
        var bd = await tx.get(ref);
        var pts = Number((u.data() || {}).points) || 0;
        var d = bd.data() || {};
        var lv = Number(d.level) || 1;
        if (!bd.exists) throw Object.assign(new Error('건물 정보를 찾지 못했습니다.'), { friendly: 1 });
        if (lv !== b.level) throw Object.assign(new Error('이미 단계가 올라갔습니다. 새로고침해 주세요.'), { friendly: 1 });
        if (pts < next.price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        tx.update(ref, {
          level: lv + 1,
          yield: H.incomeOf(id, lv + 1),
          upgradedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        tx.update(uref, { points: pts - next.price, lastUpgradeId: id });
      });
      flash(id);
      banner('');
      toast(next.name + '(으)로 올렸습니다. 하루 ' + fmt(next.income) + 'P');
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
    if (!H.claimReady(b)) return 0;
    var uref = userRef(), ref = buildingRef(id);
    var gained = 0;
    try {
    await db.runTransaction(async function (tx) {
      var u = await tx.get(uref);
      var bd = await tx.get(ref);
      if (!bd.exists) throw Object.assign(new Error('건물 정보를 찾지 못했습니다.'), { friendly: 1 });
      var d = bd.data() || {};
      var prev = H.atMs(d.lastYieldAt);
      if (prev && Date.now() - prev < H.CLAIM_MS) {
        throw Object.assign(new Error('아직 수확 시간이 아닙니다.'), { friendly: 1 });
      }
      var pts = Number((u.data() || {}).points) || 0;
      gained = Number(d.yield) || 0;
      tx.update(ref, { lastYieldAt: firebase.firestore.FieldValue.serverTimestamp() });
      tx.update(uref, { points: pts + gained, lastClaimId: id });
    });
    } catch (e) {
      /* 거절이 '규칙 미게시'인지 '아직 24시간이 안 됨'인지 가른다 —
         기기 시계가 서버보다 앞서 있으면 화면은 수확 가능으로 보이는데 서버가 막는다.
         그때는 건물의 마지막 수확 시각을 다시 읽어 시간 안내로 바꿔 준다. */
      var code = String((e && (e.code || (e.error && e.error.code))) || '');
      if (/permission|denied|insufficient/i.test(code)) {
        try {
          var fresh = await ref.get();
          var fv = (fresh.exists && fresh.data()) || {};
          if (fv.lastYieldAt && !H.claimReady({ lastYieldAt: fv.lastYieldAt })) {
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
    var ready = list().filter(function (b) { return H.claimReady(b); });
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

  /* ── 로그인·데이터 연결 ───────────────────────────────────── */
  function watchUser(u) {
    S.me = u;
    S.points = 0; S.char = null; S.nickname = '';
    S.buildings = {}; S.loaded = false; S.rulesMissing = false;
    if (S.userUnsub) { S.userUnsub(); S.userUnsub = null; }
    if (S.bUnsub) { S.bUnsub(); S.bUnsub = null; }
    banner('');
    if ($('lotLoading')) $('lotLoading').hidden = true;
    if (!u) { renderActor(); render(); return; }
    var uid = u.uid;
    var uref = db.collection('users').doc(uid);

    S.userUnsub = uref.onSnapshot(function (d) {
      var v = (d.exists && d.data()) || {};
      S.points = Number(v.points) || 0;
      S.nickname = v.nickname || '';
      S.char = v.char || null;
      window.clutchNickname = S.nickname || (u.displayName || '');
      renderActor();
      render();
    }, function (e) { fail(e, '내 정보를 불러오지 못했습니다.'); });

    S.bUnsub = uref.collection('buildings').onSnapshot(function (snap) {
      S.buildings = {};
      snap.docs.forEach(function (doc) {
        var v = doc.data() || {};
        var id = v.id || doc.id;
        S.buildings[id] = {
          id: id,
          slot: v.slot == null ? (H.byId(id) ? H.byId(id).slot : 0) : v.slot,
          level: Number(v.level) || 1,
          yield: Number(v.yield) || H.incomeOf(id, 1),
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

  /* users/{uid} 문서가 없으면 가입 기본값으로 만든다(다른 화면과 같은 규칙·값). */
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
            points: 10000,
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
      var close = e.target.closest && e.target.closest('[data-hs-close]');
      if (close) { S.sheet = null; renderSheet(); return; }

      var item = e.target.closest && e.target.closest('[data-lot-id]');
      if (item) {
        S.sheet = item.getAttribute('data-lot-id');
        banner('');
        renderSheet();
        return;
      }

      var btn = e.target.closest && e.target.closest('[data-build]');
      if (btn && !btn.disabled) {
        var id = btn.getAttribute('data-build');
        if (S.buildings[id]) { S.sheet = id; renderSheet(); }
        else build(id);
        return;
      }

      if (e.target.id === 'lsClaim') { claimAll(); return; }
      if (e.target.id === 'hsClaim') { claimAll(); return; }
      if (e.target.id === 'hsUp') {
        if (!S.me) return login();
        if (S.sheet) upgrade(S.sheet);
        return;
      }
    });

    window.addEventListener('resize', function () { renderActor(); });
    // 1분마다 '다음 수확' 남은 시간·수확 버튼을 다시 칠한다.
    setInterval(function () { if (S.me) renderSummary(); }, 60000);
  }

  function boot() {
    renderSceneOnce();
    renderActor();
    render();
    bind();
    if (!auth) return;
    auth.onAuthStateChanged(function (u) {
      ensureUser(u);
      watchUser(u);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 테스트·미리보기용 — 저장하지 않고 화면만 채운다(스크린숏·자동 점검). */
  window.VERSUS_HOME_APP = {
    state: S,
    paint: render,
    preview: function (map) {
      S.preview = true;
      S.loaded = true;
      S.buildings = map || {};
      render();
    }
  };
})();
