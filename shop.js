/* =============================================================
   VERSUS — 상점(shop.html)
   -------------------------------------------------------------
   캐릭터 꾸미기: 파츠 카드를 누르면 위 아바타에 바로 입혀 미리 보고,
   '이 모습 저장'을 누르면 users/{uid}.char 에 남는다(착용은 무료).
   구매는 포인트만 쓴다 — users/{uid}/items/{파츠id} 문서를 만들면서
   같은 트랜잭션에서 points 를 깎는다(서버 규칙이 가격·차감을 다시 검사).

   아이템 탭: 배당 부스터·한폴낙 방지권은 '미리 사 두는 재고'가 아니라
   베팅할 때 함께 결제하는 방식이라 여기서는 설명과 Bet 창으로 가는 길만 둔다.
   ============================================================= */
(function () {
  'use strict';

  var db = window.clutchDb, auth = window.clutchAuth;
  var C = window.VERSUS_CHAR, SHOP = window.VERSUS_SHOP;
  if (!C) return;

  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Math.floor(Number(n) || 0).toLocaleString('ko-KR'); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var CONSOLE_URL = 'https://console.firebase.google.com/project/versus-3f808/firestore/databases/-default-/rules';
  // 토스트에 넣을 규칙 미게시 안내(배너 쪽은 아래에서 링크를 붙인 긴 문장을 쓴다).
  var RULES_TEXT = '지금은 미리보기만 됩니다 — Firebase 규칙 게시 후 다시 시도해 주세요.';

  var S = {
    me: null,
    points: 0,
    nickname: '',
    owned: {},                       // 보유 파츠 id → true (무료 파츠는 여기 없어도 됨)
    itemsLoaded: false,              // 보유 목록 스냅샷을 한 번이라도 받았는지(못 받으면 owns() 를 믿지 않는다)
    saved: C.norm(null),             // 서버에 저장된 캐릭터
    preview: C.norm(null),           // 화면에서 미리 보는 캐릭터
    dirty: false,
    slot: 'hair',
    tab: 'char',
    rulesMissing: false,
    busy: false,
    userUnsub: null,
    itemsUnsub: null
  };

  function part(id) { return C.part(id); }
  function freePart(id) { var p = part(id); return !!p && !p.price; }
  function owns(id) { return freePart(id) || !!S.owned[id]; }
  function sameChar(a, b) {
    var x = C.norm(a), y = C.norm(b);
    return C.slots.every(function (s) { return x[s.key] === y[s.key]; }) && x.gender === y.gender;
  }
  function toast(t) { if (window.clutchToast) window.clutchToast(t); }

  /* 미리보기 여덟 칸 중 '무료도 아니고 산 적도 없는' 파츠. Firestore 규칙(validChar)은
     2026-12-03 부터 여덟 칸 구조만 보므로 이런 값도 서버는 받아 주지만, 상점에서는
     산 적 없는 파츠를 착용한 채 저장되지 않도록(=미리보기와 저장값을 섞지 않도록)
     저장 전에 여기서 걸러 낸다.

     예전에는 '이미 저장된 값과 같으면 넘어간다'(id !== S.saved[s.key])는 예외를 뒀는데,
     그 탓에 S.saved 에 이미 미보유 파츠가 들어 있으면 여덟 칸을 다 뒤져도 하나도 못 찾아
     빈 배열이 되었고, 저장은 계속 거절당하면서 원인 안내가 뜨지 않았다(2026-12-03).
     지금은 저장값이든 미리보기든 미보유면 전부 잡는다 — 어느 칸이 문제인지 그대로 보여 주기 위해서다. */
  function unownedPreview() {
    var out = [];
    C.slots.forEach(function (s) {
      var id = S.preview[s.key];
      var p = part(id);
      if (p && p.slot === s.key && !owns(id)) out.push(p);
    });
    return out;
  }

  /* 규칙이 거절했을 때 원인을 좁히려고, 실제로 Firestore 로 보낸 payload 를 그대로 적는다.
     norm() 을 다시 거치지 않고 보낸 값을 그대로 쓰므로 규칙이 본 값과 배너가 같다.
     allOwned=true 인데도 거절당했다면 파츠 소유 문제가 아니라 규칙·필드 문제라는 뜻이라,
     어느 칸의 어떤 id 가 규칙과 어긋나는지 이 여덟 칸(과 gender)을 규칙과 맞춰 봐야 안다(2026-12-03).
     예: bg=bg-mint,hair=hair-short,…,back=back-none (,gender=f) */
  function payloadText(payload) {
    var p = payload || {};
    var t = C.slots.map(function (s) { return s.key + '=' + p[s.key]; }).join(',');
    if (p.gender) t += ',gender=' + p.gender;
    return t;
  }

  /* 저장 Payload — 미보유 파츠가 있는 칸은 저장값, 그 저장값마저 미보유면 무료 기본값(C.DEFAULT)으로 되돌린다.
     구매·착용처럼 사용자가 직접 누르지 않은 자동 저장에 쓴다(미구매 미리보기가 저장을 막지 않게).
     저장값 자체가 미보유인 경우(예전에 산 기록 없이 저장된 칸)까지 여기서 정리해야,
     그 칸 하나 때문에 모든 자동 저장이 permission-denied 로 막히지 않는다.
     단, 보유 목록 스냅샷을 아직 못 받았으면(S.itemsLoaded=false) owns() 가 산 파츠도 미보유로 보므로
     그때는 저장값을 그대로 둔다 — 실패한 읽기 때문에 착용 중인 유료 파츠가 기본값으로 지워지면 안 된다. */
  function savePayload() {
    var out = C.norm(S.preview);
    C.slots.forEach(function (s) {
      if (owns(out[s.key])) return;
      if (!S.itemsLoaded) { out[s.key] = S.saved[s.key]; return; }
      out[s.key] = owns(S.saved[s.key]) ? S.saved[s.key] : C.DEFAULT[s.key];
    });
    return C.norm(out);
  }

  function blockedText(lacks) {
    var names = lacks.map(function (p) { return p.name; }).join('·');
    var t = '미리보기 중인 미구매 파츠(' + names + ')가 있어요. 구매하거나 되돌린 뒤 저장해 주세요.';
    /* 문제인 파츠가 사용자가 방금 고른 것이 아니라 이미 저장돼 있던 값일 수도 있다(예전에 산 기록 없이 저장된 칸).
       그럴 땐 '되돌리기'로도 풀리지 않으니, 그 칸에서 다른 파츠를 고르면 된다는 것을 짧게 덧붙인다. */
    var fromSaved = lacks.filter(function (p) { return S.saved[p.slot] === p.id; });
    if (fromSaved.length) {
      var slotNames = fromSaved.map(function (p) {
        var s = C.slots.filter(function (x) { return x.key === p.slot; })[0];
        return s ? s.name : p.slot;
      }).join('·');
      t += ' (' + fromSaved.map(function (p) { return p.name; }).join('·') +
        '은(는) 지금 저장된 값이라, ' + slotNames + ' 칸에서 다른 파츠를 고르면 바로 저장됩니다.)';
    }
    return t;
  }

  /* 안내 문구는 위쪽 배너(#shopBanner)와 화면 아래 토스트에 같이 띄운다.
     파츠 카드는 스크롤을 내려야 보이므로, 그 자리에서 구매를 눌렀을 때 위쪽 배너는
     화면 밖이라 안 보인다. 손가락 바로 위(화면 아래)에 토스트가 떠야 놓치지 않는다.
     규칙 미게시 안내는 fail() 과 보유 목록 스냅샷 오류에서 같이 들어오므로 그 문구만 한 번으로 묶고,
     구매 실패처럼 직접 누른 결과는 같은 문구라도 누를 때마다 다시 띄운다. */
  var lastNotice = '';
  function notice(t) {
    if (!t) return;
    if (t === RULES_TEXT && t === lastNotice) return;
    lastNotice = t;
    toast(t);
  }

  function banner(text, isRules, cause) {
    var n = $('shopBanner');
    var t = isRules ? RULES_TEXT : String(text == null ? '' : text).trim();
    if (!t) {
      lastNotice = '';
      if (n) { n.hidden = true; n.innerHTML = ''; }
      return;
    }
    if (n) {
      n.hidden = false;
      // 규칙에 막혔을 때는 어느 요청이 막혔는지(태그)와 오류 코드를 배너 끝에 아주 작게 붙인다.
      // 토스트는 그대로 깔끔하게 둔다(원인은 배너에서만 본다).
      var why = (isRules && cause)
        ? '<i class="shop-cause">[원인: ' + esc(cause.tag) + ' / ' + esc(cause.code) +
          (cause.extra ? ' / ' + esc(cause.extra) : '') + ']</i>'
        : '';
      n.innerHTML = isRules
        ? '지금은 <b>미리보기만</b> 됩니다 — 구매·저장에 필요한 Firebase 규칙이 아직 게시되지 않았어요. ' +
          '<a href="' + CONSOLE_URL + '" target="_blank" rel="noopener">콘솔에서 규칙 게시</a> 후 다시 시도해 주세요.' + why
        : esc(t);
    }
    notice(t);
  }

  /* Firebase 오류를 사람 말로. 규칙 미게시(permission-denied)는 따로 안내한다.
     tag 는 호출 지점 이름(items-read, buy:<파츠id>, save:quiet, save:manual, user-read) —
     배너 끝의 [원인: 태그 / 코드] 로만 작게 보이고 토스트에는 남기지 않는다.
     extra 는 그 태그에서 원인을 좁히는 표시(예: allOwned=true | bg=…,hair=…). 저장 거절일 때만
     실제로 보낸 여덟 칸 값을 붙이고, 다른 태그는 짧은 토큰 하나만 넣는다. */
  function fail(e, fallback, tag, extra) {
    var code = String((e && (e.code || (e.error && e.error.code))) || '');
    var msg = String((e && e.message) || '');
    if (code === 'permission-denied' || /permission|insufficient/i.test(msg)) {
      S.rulesMissing = true;
      var cause = tag ? { tag: tag, code: code || 'permission-denied' } : null;
      if (cause && extra) cause.extra = extra;
      banner(null, true, cause);
      return;
    }
    banner(fallback || (msg || '잠시 뒤 다시 시도해 주세요.'));
  }

  /* ── 그리기 ─────────────────────────────────────────────── */
  function renderMe() {
    var ava = $('shopAva');
    // 전신이 또렷하게 보이도록 220px(모바일 390px 화면 기준)로 크게 그린다.
    if (ava) {
      ava.innerHTML = C.html(S.preview, 192, 'avt-lg');   // 32×64 의 정수 3배
      // 입고 있는 파츠 중 가장 높은 등급으로 캐릭터 테두리 광택을 정한다(희귀=보라, 전설=금색).
      var rank = { basic: 0, normal: 0, high: 1, rare: 2, legend: 3 }, top = 0;
      C.slots.forEach(function (sl) {
        var p = C.part(S.preview[sl.key]);
        if (p) top = Math.max(top, rank[p.tier] || 0);
      });
      ava.className = 'shop-ava' + (top >= 3 ? ' tier-glow-legend' : top === 2 ? ' tier-glow-rare' : top === 1 ? ' tier-glow-high' : '');
    }
    var nm = $('shopName');
    if (nm) {
      if (S.me) {
        nm.textContent = S.nickname || S.me.displayName || '회원';
        if (S.dirty) nm.textContent += ' · 미리보는 중';
      } else {
        nm.textContent = '로그인하고 꾸며 보세요';
      }
    }
    var bal = $('shopBal');
    if (bal) {
      bal.innerHTML = S.me
        ? '내 포인트 <b>' + fmt(S.points) + 'P</b>'
        : '가입하면 10,000P 지급 · 지금은 미리보기만 됩니다';
    }
    var pts = $('shopPts');
    if (pts) { pts.hidden = !S.me; pts.textContent = S.me ? fmt(S.points) + 'P' : ''; }
    var gbox = $('shopGender');
    if (gbox) {
      var cur = C.genderOf(S.preview);
      var gbs = gbox.querySelectorAll('.sg-btn');
      for (var gi = 0; gi < gbs.length; gi++) {
        var gon = gbs[gi].getAttribute('data-gender') === cur;
        gbs[gi].classList.toggle('on', gon);
        gbs[gi].setAttribute('aria-pressed', gon ? 'true' : 'false');
      }
    }
    var gtip = $('shopGenderTip');
    if (gtip) gtip.hidden = C.genderOf(S.preview) !== 'f';
    var save = $('shopSave'), reset = $('shopReset');
    if (save) {
      save.hidden = !S.me;
      save.disabled = !S.dirty || S.busy;
      save.textContent = S.dirty ? '이 모습 저장' : '저장됨';
    }
    if (reset) reset.hidden = !S.me || !S.dirty;
  }

  function renderCats() {
    var box = $('shopCats');
    if (!box) return;
    box.innerHTML = C.slots.map(function (s) {
      var on = s.key === S.slot;
      return '<button type="button" class="sc-chip' + (on ? ' on' : '') + '" data-slot="' + s.key + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '">' + esc(s.name) + '</button>';
    }).join('');
  }

  function cardHTML(p) {
    // 이 파츠를 입힌 모습을 카드 그림으로 보여 준다(전체 아바타 합성 = 전신 썸네일).
    var demo = Object.assign({}, S.preview);
    demo[p.slot] = p.id;
    var equipped = C.norm(S.saved)[p.slot] === p.id;
    var previewing = S.preview[p.slot] === p.id;
    var have = owns(p.id);
    var tier = C.TIERS[p.tier] || C.TIERS.basic;
    // 👕 장비 보너스 — 옷·장신구는 배당, 모자·신발은 마이타운 하루 수익. 고를 때 기준이 되게 카드에 적는다.
    var bonus = (window.VERSUS_SHOP && window.VERSUS_SHOP.partBonus) ? window.VERSUS_SHOP.partBonus(p.id) : 0;
    var axis = (window.VERSUS_SHOP && window.VERSUS_SHOP.GEAR[p.slot] || {}).axis;
    var bonusTxt = bonus ? ((axis === 'odds' ? '배당 +' : '마이타운 +') + (bonus / 10).toFixed(1) + '%') : '보너스 없음';
    var label, cls = '', dis = '';
    if (equipped) { label = '착용 중'; cls = 'owned'; dis = ' disabled'; }
    else if (have) { label = '입기'; cls = 'owned'; }
    else { label = S.me ? fmt(p.price) + 'P 구매' : '로그인'; }
    return '<div class="part-card tier-' + p.tier + (equipped ? ' on' : '') + (previewing && !equipped ? ' previewing' : '') + '" data-part="' + p.id + '">' +
      '<span class="pc-tier">' + esc(tier.name) + '</span>' +
      // 썸네일은 스프라이트 32×64 의 정수 2배(64×128)로 그린다 — 픽셀이 뭉개지지 않는다.
      '<span class="pc-img">' + C.svg(demo, 128) + '</span>' +
      '<span class="pc-name">' + esc(p.name) + '</span>' +
      '<span class="pc-bonus' + (bonus ? '' : ' none') + '">' + esc(bonusTxt) + '</span>' +
      '<span class="pc-price' + (p.price ? '' : ' free') + '">' + (p.price ? fmt(p.price) + 'P' : '무료') + '</span>' +
      '<button type="button" class="pc-act' + cls + '" data-act="' + p.id + '"' + dis + '>' + esc(label) + '</button>' +
      '</div>';
  }

  function renderGrid() {
    var box = $('shopGrid');
    if (!box) return;
    box.innerHTML = C.partsOf(S.slot).map(cardHTML).join('');
  }

  function renderItems() {
    var box = $('shopItems');
    if (!box) return;
    var rate = Math.round(SHOP.BOOST_RATE * 100), minBoost = SHOP.BOOST_MIN;
    box.innerHTML =
      '<article class="item-card">' +
        '<div class="item-ico" aria-hidden="true">🚀</div>' +
        '<div class="item-body">' +
          '<div class="item-h"><b>배당 부스터</b><span class="item-price">베팅액의 ' + rate + '% (최소 ' + fmt(minBoost) + 'P)</span></div>' +
          '<p class="item-desc">Bet 창에서 켜면 그 베팅의 <b>합산 배당이 ×' + SHOP.BOOST_MULT.toFixed(1) + '</b> 로 올라갑니다. ' +
            '값은 <b>베팅액의 ' + rate + '%</b>(최소 ' + fmt(minBoost) + 'P)이고, 켜면 그 값만큼 <b>베팅액이 자동으로 줄어</b> 총액은 그대로입니다. ' +
            '한 베팅에 한 번만 붙습니다.</p>' +
          '<div class="item-foot"><a class="item-go" href="games.html">Bet 창에서 켜기 →</a><span class="item-tag">베팅할 때 결제</span></div>' +
        '</div>' +
      '</article>' +
      '<article class="item-card">' +
        '<div class="item-ico" aria-hidden="true">🛡</div>' +
        '<div class="item-body">' +
          '<div class="item-h"><b>한폴낙 방지권</b><span class="item-price">건 금액만큼</span></div>' +
          '<p class="item-desc">2경기 이상 조합 베팅에서 켜면 <b>건 금액(stake)과 같은 금액(100%)</b>이 함께 나갑니다. ' +
            '켜는 순간 베팅액이 그만큼 줄어들어 <b>총 나가는 포인트는 그대로</b>입니다. ' +
            '그 베팅이 <b>딱 한 경기만 틀려</b> 낙첨이 되면 건 포인트를 <b>전액 환불</b> 받습니다. ' +
            '두 경기 이상 틀리면 환불 없이 그대로 낙첨입니다. 한 경기 베팅에는 쓸 수 없습니다.</p>' +
          '<div class="item-foot"><a class="item-go" href="games.html">Bet 창에서 켜기 →</a><span class="item-tag">환불은 정산 때 자동</span></div>' +
        '</div>' +
      '</article>' +
      '<p class="item-note">두 아이템 모두 미리 사 두는 재고가 아니라, 베팅을 확정할 때 포인트에서 함께 빠집니다. ' +
        '포인트는 하루 ' + fmt(SHOP.SUPPORT_POINTS) + 'P 지원금과 내 공터 수입으로 다시 채울 수 있어요.</p>';
  }

  function renderTabs() {
    var tabs = document.querySelectorAll('.st-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === S.tab;
      tabs[i].classList.toggle('on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if ($('tabChar')) $('tabChar').hidden = S.tab !== 'char';
    if ($('tabItem')) $('tabItem').hidden = S.tab !== 'item';
  }

  function renderAll() { renderMe(); renderCats(); renderGrid(); renderItems(); renderTabs(); }

  /* ── 구매·착용·저장 ─────────────────────────────────────── */
  function login() {
    if (window.clutchLogin) return window.clutchLogin('login');
  }

  async function buy(p) {
    if (!S.me) return login();
    if (S.busy) return;
    if (S.owned[p.id]) return;
    S.busy = true; banner('');
    renderMe();
    var uid = S.me.uid;
    var userRef = db.collection('users').doc(uid);
    var itemRef = userRef.collection('items').doc(p.id);
    try {
      await db.runTransaction(async function (tx) {
        var u = await tx.get(userRef);
        var it = await tx.get(itemRef);
        var pts = Number((u.data() || {}).points) || 0;
        if (it.exists) throw Object.assign(new Error('이미 가진 파츠입니다.'), { friendly: 1 });
        if (pts < p.price) throw Object.assign(new Error('포인트가 부족합니다.'), { friendly: 1 });
        tx.set(itemRef, { itemId: p.id, price: p.price, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
        tx.update(userRef, { points: pts - p.price, lastItemId: p.id });
      });
      S.owned[p.id] = true;
      S.preview[p.slot] = p.id;
      S.dirty = true;
      toast(p.name + ' 구매 완료');
      await saveChar(true);
    } catch (e) {
      if (e && e.friendly) banner(e.message);
      else fail(e, '구매하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 'buy:' + p.id);
    } finally {
      S.busy = false;
      renderAll();
    }
  }

  async function saveChar(quiet) {
    if (!S.me) return login();
    if (sameChar(S.preview, S.saved)) { S.dirty = false; renderMe(); return; }
    /* '이 모습 저장'을 직접 눌렀을 때 — 미구매 파츠가 섞여 있으면 요청을 보내지 않고
       무엇을 사거나 되돌려야 하는지 정확히 알려 준다(permission-denied 를 규칙 문제로 오인하지 않게).
       보유 목록을 아직 못 받았으면 owns() 를 믿을 수 없으니 그냥 보내고, 거절당하면 아래 catch 에서 다시 가린다. */
    if (!quiet && S.itemsLoaded) {
      var lacks = unownedPreview();
      if (lacks.length) { banner(blockedText(lacks)); return; }
    }
    var payload = quiet ? savePayload() : C.norm(S.preview);
    /* 규칙이 거절했을 때 원인을 좁히려고, 보낸 payload 의 여덟 칸이 모두 보유 파츠였는지와
       실제로 보낸 여덟 칸(+gender) 값을 함께 남긴다.
       allOwned=true 인데도 거절당했다면 파츠 소유 문제가 아니라 규칙·필드 문제라는 뜻이다. */
    var allOwned = C.slots.every(function (s) { return owns(payload[s.key]); });
    var cause = 'allOwned=' + (allOwned ? 'true' : 'false') + ' | ' + payloadText(payload);
    try {
      await db.collection('users').doc(S.me.uid).update({ char: payload });
      S.saved = payload;
      // 미구매 파츠를 아직 미리보는 중이면 저장 후에도 '미리보는 중' 상태를 유지한다.
      S.dirty = !sameChar(S.preview, S.saved);
      if (!quiet) toast('저장했습니다.');
    } catch (e) {
      var code = String((e && (e.code || (e.error && e.error.code))) || '');
      var lacks2 = unownedPreview();
      // 보유 목록을 못 받았으면(!S.itemsLoaded) owns() 가 모든 유료 파츠를 '미구매'로 보므로 이름을 대지 않는다.
      if (!quiet && S.itemsLoaded && code === 'permission-denied' && lacks2.length) banner(blockedText(lacks2));
      else fail(e, '캐릭터를 저장하지 못했습니다.', quiet ? 'save:quiet' : 'save:manual', cause);
    }
    renderAll();
  }

  function equip(p) {
    if (!S.me) return login();
    if (!owns(p.id)) return buy(p);
    S.preview[p.slot] = p.id;
    S.dirty = !sameChar(S.preview, S.saved);
    renderAll();
    saveChar(true);
  }

  /* 체형 바꾸기 — 파츠가 아니라 char.gender 값이다. 남자(m)는 키를 빼고 저장한다. */
  function setGender(g) {
    var next = g === 'f' ? 'f' : 'm';
    if (C.genderOf(S.preview) === next) return;
    if (next === 'f') S.preview.gender = 'f';
    else delete S.preview.gender;
    S.dirty = !sameChar(S.preview, S.saved);
    renderAll();
    if (S.me) saveChar(true);
  }

  function pickSlot(slot) {
    if (!slot || slot === S.slot) return;
    S.slot = slot;
    renderCats(); renderGrid();
  }

  /* ── 로그인·데이터 연결 ─────────────────────────────────── */
  function watchUser(u) {
    S.me = u;
    S.owned = {};
    S.saved = C.norm(null);
    S.preview = C.norm(null);
    S.itemsLoaded = false;
    S.dirty = false;
    S.rulesMissing = false;
    if (S.userUnsub) { S.userUnsub(); S.userUnsub = null; }
    if (S.itemsUnsub) { S.itemsUnsub(); S.itemsUnsub = null; }
    banner('');
    if (!u) { renderAll(); return; }
    var uid = u.uid;
    var userRef = db.collection('users').doc(uid);

    S.userUnsub = userRef.onSnapshot(function (d) {
      var v = (d.exists && d.data()) || {};
      S.points = Number(v.points) || 0;
      S.nickname = v.nickname || '';
      S.saved = C.norm(v.char);
      // 미리보기는 저장값과 '다른 객체'여야 한다(같은 객체면 카드를 눌렀을 때 저장값까지 바뀐다).
      if (!S.dirty) S.preview = C.norm(v.char);
      renderMe();
    }, function (e) { fail(e, '내 정보를 불러오지 못했습니다.', 'user-read'); });

    S.itemsUnsub = userRef.collection('items').onSnapshot(function (s) {
      S.owned = {};
      s.docs.forEach(function (doc) {
        /* 상점 2차(C.SHOP_VERSION) — 지금 목록에 없는 id(1차 벡터 아이템)의 보유 기록은
           읽기만 하고 없는 것으로 본다. Firestore 문서는 건드리지 않으므로 남의 기록도 안전하다. */
        if (!part(doc.id)) return;
        S.owned[doc.id] = true;
      });
      S.itemsLoaded = true;
      renderGrid(); renderMe();
    }, function (e) {
      // 규칙이 아직 게시되지 않으면 보유 목록을 읽을 수 없다 — 미리보기만 되게 둔다.
      fail(e, '보유 목록을 불러오지 못했습니다.', 'items-read');
      renderGrid();
    });
    renderAll();
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var tab = t.closest('.st-tab');
    if (tab) { S.tab = tab.getAttribute('data-tab') || 'char'; renderTabs(); return; }

    var gbtn = t.closest('.sg-btn');
    if (gbtn) { setGender(gbtn.getAttribute('data-gender')); return; }

    var chip = t.closest('.sc-chip');
    if (chip) { pickSlot(chip.getAttribute('data-slot')); return; }

    var act = t.closest('.pc-act');
    if (act) {
      e.preventDefault();
      var pa = part(act.getAttribute('data-act'));
      if (pa) equip(pa);
      return;
    }

    var card = t.closest('.part-card');
    if (card) {
      var p = part(card.getAttribute('data-part'));
      if (!p) return;
      S.preview[p.slot] = p.id;
      S.dirty = !sameChar(S.preview, S.saved);
      renderAll();
      return;
    }

    if (t.closest('#shopSave')) { saveChar(false); return; }
    if (t.closest('#shopReset')) {
      S.preview = C.norm(S.saved);
      S.dirty = false;
      banner('');
      renderAll();
    }
  });

  renderAll();
  if (auth) auth.onAuthStateChanged(watchUser);

  /* 테스트 전용 — tools/test_shop_errors.py 가 shop.js 를 quickjs 로 불러 이 함수들을 직접 확인한다.
     테스트가 window.__SHOP_TEST__ 를 먼저 세우지 않으면 아무것도 노출되지 않으므로 실제 화면에는 영향이 없다. */
  if (window.__SHOP_TEST__) {
    window.__SHOP_TEST_API = {
      S: S, unownedPreview: unownedPreview, savePayload: savePayload, blockedText: blockedText,
      payloadText: payloadText
    };
  }
})();
