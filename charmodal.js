/* =============================================================
   VERSUS — 캐릭터 크게 보기 모달 (charmodal.js)
   -------------------------------------------------------------
   상단 닉네임(알약)·랭킹의 작은 아바타를 누르면 그 사람의 도트 캐릭터를
   크게 띄운다. 화면에 그리는 건 VERSUS_CHAR(svg) 하나만 쓴다.

     window.VERSUS_CHAR_MODAL.open(char, { nickname, points, isMe })
     window.VERSUS_CHAR_MODAL.close()

   isMe 이면 [내 베팅 내역]·[상점에서 꾸미기] 를 함께 두고, 남의 캐릭터면
   [닫기] 만 둔다. 배경을 눌러도, Esc 를 눌러도 닫힌다.
   ============================================================= */
(function () {
  'use strict';

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var fmt = function (n) { return Math.floor(Number(n) || 0).toLocaleString('ko-KR'); };

  function close() {
    var n = document.getElementById('charModal');
    if (n) n.remove();
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) {
    if (e.key === 'Escape') close();
  }

  function open(char, opt) {
    opt = opt || {};
    close();
    if (!window.VERSUS_CHAR) return;
    var name = opt.nickname || (opt.isMe ? (window.clutchNickname || '회원') : '회원');
    var pts = (opt.points == null || !isFinite(Number(opt.points))) ? null : Number(opt.points);
    var tier = (pts != null && window.clutchTierBadge)
      ? window.clutchTierBadge(pts, { label: true }) : '';

    var wrap = document.createElement('div');
    wrap.id = 'charModal';
    wrap.className = 'cm-modal';
    wrap.innerHTML =
      '<div class="cm-box" role="dialog" aria-modal="true" aria-label="' + esc(name) + ' 캐릭터">' +
        '<button type="button" class="cm-close" aria-label="닫기" title="닫기">×</button>' +
        '<div class="cm-figure">' + window.VERSUS_CHAR.html(char || null, 210, 'avt-lg') + '</div>' +
        '<b class="cm-name">' + esc(name) + '</b>' +
        '<span class="cm-meta">' + (tier ? tier + ' ' : '') +
          (pts != null ? fmt(pts) + 'P' : (opt.isMe ? '' : '캐릭터')) + '</span>' +
        '<div class="cm-acts">' +
          (opt.isMe
            ? '<button type="button" class="cm-bets">내 베팅 내역</button>' +
              '<a class="cm-shop" href="shop.html">상점에서 꾸미기</a>'
            : '<button type="button" class="cm-close2">닫기</button>') +
        '</div>' +
        '<p class="cm-note">VERSUS 도트 캐릭터 · 상점에서 꾸밀 수 있어요</p>' +
      '</div>';
    document.body.appendChild(wrap);

    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) return close();
      var t = e.target.closest ? e.target.closest('.cm-close,.cm-close2') : null;
      if (t) close();
    });
    var bets = wrap.querySelector('.cm-bets');
    if (bets) bets.addEventListener('click', function () {
      close();
      if (window.clutchOpenBets) window.clutchOpenBets();
    });
    document.addEventListener('keydown', onKey);
  }

  window.VERSUS_CHAR_MODAL = { open: open, close: close };
})();
