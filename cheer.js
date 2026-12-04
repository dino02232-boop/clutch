/* =============================================================
   VERSUS — 응원 채팅(cheer.html)
   -------------------------------------------------------------
   cheer.html?g=<경기id> — 그 경기의 응원 한마디.
   · 저장: cheers/{gameId}/messages/{id} { uid, name, body, createdAt }
   · 읽기: 누구나(로그아웃도 구경만), 쓰기: 로그인 사용자만 · 100자 · 5초에 한 번.
   · 5초 제한은 같은 batch 에서 users/{uid}.lastCheerAt 을 지금 시각으로 올려
     firestore.rules 가 검사한다(쪽지의 lastMsgAt 과 같은 방식).
   ============================================================= */
(function () {
  'use strict';
  var db = window.clutchDb, auth = window.clutchAuth;
  var DATA = window.CLUTCH_DATA || window.DATA || { days: [] };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var LIMIT = 50, COOLDOWN = 5000;
  var me = null, unsub = null, lastSent = 0, busy = false;
  var gameId = (function () {
    var m = /[?&]g=([^&]+)/.exec(location.search || '');
    return m ? decodeURIComponent(m[1]) : '';
  })();

  function game() {
    var found = null;
    (DATA.days || []).forEach(function (d) {
      (d.games || []).forEach(function (g) { if (g.id === gameId) found = Object.assign({ date: d.date }, g); });
    });
    return found;
  }
  function toast(t) { if (window.clutchToast) window.clutchToast(t); }
  function banner(html) {
    var el = $('cheerBanner'); if (!el) return;
    if (!html) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false; el.innerHTML = html;
  }
  function hhmm(ts) {
    try {
      var d = ts && ts.toDate ? ts.toDate() : (ts ? new Date(ts) : null);
      if (!d) return '';
      return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
    } catch (e) { return ''; }
  }

  function paintHead() {
    var g = game();
    if (!g) {
      $('cheerTitle').textContent = '경기를 찾지 못했어요';
      $('cheerScore').textContent = '광장에서 다시 골라 주세요.';
      return;
    }
    $('cheerTitle').textContent = (g.league || g.sport || '') + ' · ' + (g.home && g.home.name || '홈') + ' vs ' + (g.away && g.away.name || '원정');
    var r = g.result || {};
    $('cheerScore').textContent = r.state === 'live'
      ? 'LIVE  ' + (r.homeScore == null ? '-' : r.homeScore) + ' : ' + (r.awayScore == null ? '-' : r.awayScore)
      : '경기 상태: ' + (r.state || '예정');
  }

  function renderMessages(docs) {
    var log = $('cheerLog');
    if (!log) return;
    if (!docs.length) {
      log.innerHTML = '<p class="cheer-empty">첫 응원을 남겨 보세요.</p>';
      return;
    }
    log.innerHTML = docs.map(function (d) {
      var v = d.data() || {};
      var mine = me && v.uid === me.uid;
      return '<div class="ch-msg' + (mine ? ' is-mine' : '') + '">' +
        '<span class="ch-name">' + esc(v.name || '회원') + '</span>' +
        '<span class="ch-body">' + esc(v.body || '') + '</span>' +
        '<span class="ch-time">' + hhmm(v.createdAt) + '</span>' +
        '</div>';
    }).join('');
    log.scrollTop = log.scrollHeight;
  }

  function watch() {
    if (unsub) { unsub(); unsub = null; }
    if (!db || !gameId) return;
    unsub = db.collection('cheers').doc(gameId).collection('messages')
      .orderBy('createdAt', 'desc').limit(LIMIT)
      .onSnapshot(function (snap) {
        var docs = snap.docs.slice().reverse();
        renderMessages(docs);
      }, function () {
        var log = $('cheerLog');
        if (log) log.innerHTML = '<p class="cheer-empty">응원 채팅은 준비 중입니다 — Firebase 규칙 게시 후 열립니다.</p>';
      });
  }

  function ready() {
    var btn = $('cheerSend');
    if (!btn) return;
    btn.disabled = !me || busy;
    if ($('cheerInput')) $('cheerInput').placeholder = me
      ? '응원 한마디 (100자)'
      : '로그인하고 응원 한마디 — 로그인 버튼을 눌러 주세요';
  }

  async function send() {
    if (!me) { if (window.clutchLogin) window.clutchLogin('login'); return; }
    var input = $('cheerInput');
    var body = String(input && input.value || '').trim();
    if (!body) return;
    if (body.length > 100) { toast('100자까지 쓸 수 있어요.'); return; }
    var now = Date.now();
    if (now - lastSent < COOLDOWN) { toast('5초에 한 번만 응원할 수 있어요.'); return; }
    busy = true; ready(); banner('');
    var uid = me.uid;
    var name = window.clutchNickname || me.displayName || '회원';
    try {
      var batch = db.batch();
      var ref = db.collection('cheers').doc(gameId).collection('messages').doc();
      batch.set(ref, {
        uid: uid, name: String(name).slice(0, 40), body: body,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      batch.update(db.collection('users').doc(uid), { lastCheerAt: firebase.firestore.FieldValue.serverTimestamp() });
      await batch.commit();
      lastSent = Date.now();
      input.value = '';
      toast('응원을 남겼습니다.');
    } catch (e) {
      var code = String((e && (e.code || (e.error && e.error.code))) || '');
      if (/permission|denied|insufficient/i.test(code)) {
        banner('응원 채팅은 Firebase 규칙을 게시한 뒤 열립니다. ' +
          '<a href="https://raw.githubusercontent.com/dino02232-boop/clutch/main/firestore.rules" target="_blank" rel="noopener">규칙 파일</a>');
      } else {
        banner('응원을 남기지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      }
    } finally {
      busy = false; ready();
    }
  }

  function boot() {
    paintHead();
    watch();
    ready();
    var form = $('cheerForm');
    if (form) form.addEventListener('submit', function (e) { e.preventDefault(); send(); });
    if ($('cheerSend')) $('cheerSend').addEventListener('click', send);
    if (auth) auth.onAuthStateChanged(function (u) {
      me = u;
      if (u) {
        db.collection('users').doc(u.uid).get().then(function (d) {
          var v = (d.exists && d.data()) || {};
          window.clutchNickname = v.nickname || '';
          ready();
        }).catch(function () { ready(); });
      }
      ready();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
