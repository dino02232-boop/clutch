/* =============================================================
   VERSUS — 유럽 땅따먹기 지도 (map.html)

   · 지도 그림  : map-geo.js (tools/build_map_geo.py 가 Natural Earth 경계로 생성)
   · 점령자 집계 : map-data.js (tools/build_map_stats.py 가 정산 기록에서 생성)
   이 파일은 그 둘을 화면에 그리는 일만 한다. 숫자를 직접 계산하지 않는다
   (bets/{uid}/items 는 본인만 읽을 수 있어 집계는 서버 쪽에서 한다).
   ============================================================= */
(function () {
  'use strict';

  var DATA = window.VERSUS_MAP || { leagues: {} };
  var GEO = window.VERSUS_MAP_GEO || null;
  var ORDER = ['EPL', 'LALIGA', 'BUNDES', 'SERIEA', 'UCL', 'UEL'];
  // 바다 위 두 섬 영토(챔피언스리그·유로파리그)의 자리 — 지도 크기에 대한 비율.
  var ISLANDS = { UCL: { fx: 0.173, fy: 0.369, fr: 0.118 }, UEL: { fx: 0.204, fy: 0.704, fr: 0.106 } };
  var W = 340, H = 321.7;          // viewBox 크기(map-geo.js 값을 그대로 쓴다)

  var $ = function (id) { return document.getElementById(id); };
  var SVGNS = 'http://www.w3.org/2000/svg';
  var me = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function league(id) { return (DATA.leagues || {})[id] || { id: id, name: id, short: id, standings: [] }; }
  function top(id) { var rows = league(id).standings || []; return rows[0] || null; }
  function fdate(iso) {
    if (!iso) return '집계 대기 중';
    var d = new Date(iso);
    if (isNaN(d)) return '집계 대기 중';
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getMonth() + 1) + '.' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ' 기준';
  }
  function avatar(char, size, cls) {
    if (window.VERSUS_CHAR && window.VERSUS_CHAR.html) {
      return window.VERSUS_CHAR.html(char || null, size, cls || '', { crop: 'bust' });
    }
    return '<span class="avt avt-bust ' + (cls || '') + '" style="width:' + size + 'px;height:' + size + 'px"></span>';
  }
  /* 지도 위 점령자 — 얼굴 크롭이 아니라 전신(아이템을 끼면 갑옷·날개·모자·신발이 다 보이게).
     배경 파츠는 네모 판이라 빼고 그린다(plain). */
  function figure(char) {
    if (window.VERSUS_CHAR && window.VERSUS_CHAR.html) {
      return window.VERSUS_CHAR.html(char || null, 48, 'mp-fig-svg', { plain: true });
    }
    return '<span class="mp-q">?</span>';
  }
  function openChar(row) {
    if (!row || !window.VERSUS_CHAR_MODAL) return;
    window.VERSUS_CHAR_MODAL.open(row.char || null, { nickname: row.name });
  }

  /* ── 지도 ───────────────────────────────────────────────────── */
  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  function dotsInPolygon(poly, step) {
    var xs = poly.map(function (p) { return p[0]; }), ys = poly.map(function (p) { return p[1]; });
    var out = '';
    for (var y = Math.min.apply(null, ys); y <= Math.max.apply(null, ys); y += step) {
      for (var x = Math.min.apply(null, xs); x <= Math.max.apply(null, xs); x += step) {
        if (inPoly(x, y, poly)) out += 'M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'h2.5v2.5h-2.5z';
      }
    }
    return out;
  }
  function inPoly(x, y, poly) {
    var hit = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }

  function drawMap() {
    if (!GEO) return;
    var vb = String(GEO.viewBox || '0 0 340 321.7').split(' ');
    W = Number(vb[2]) || 340; H = Number(vb[3]) || 321.7;
    var svg = $('mapSvg');
    svg.setAttribute('viewBox', GEO.viewBox || ('0 0 ' + W + ' ' + H));
    svg.style.aspectRatio = W + ' / ' + H;
    Array.prototype.forEach.call(svg.querySelectorAll('.map-sea, .map-veil'), function (r) {
      r.setAttribute('width', W); r.setAttribute('height', H);
    });
    ISLANDS.UCL.x = W * ISLANDS.UCL.fx; ISLANDS.UCL.y = H * ISLANDS.UCL.fy; ISLANDS.UCL.r = W * ISLANDS.UCL.fr;
    ISLANDS.UEL.x = W * ISLANDS.UEL.fx; ISLANDS.UEL.y = H * ISLANDS.UEL.fy; ISLANDS.UEL.r = W * ISLANDS.UEL.fr;
    $('mapLandDots').setAttribute('d', GEO.landDots || '');
    $('mapLandEdge').setAttribute('d', GEO.landOutline || '');

    // 리그 나라 네 곳 — 도트와 테두리를 리그 색으로.
    var box = $('mapCountries');
    ORDER.slice(0, 4).forEach(function (id) {
      var geo = (GEO.countries || {})[id];
      if (!geo) return;
      var g = svgEl('g', { 'class': 'map-country' + (top(id) ? ' is-taken' : ' is-empty'), 'data-league': id });
      g.appendChild(svgEl('path', { d: geo.dots, 'class': 'mc-dots' }));
      g.appendChild(svgEl('path', { d: geo.outline, 'class': 'mc-edge' }));
      g.addEventListener('click', function () { openSheet(id); });
      box.appendChild(g);
    });

    // 바다 위 두 섬 — 같은 점(dot) 질감의 육각 영토.
    var terrs = $('mapTerrs');
    var labels = $('mapLabels');
    ['UCL', 'UEL'].forEach(function (id) {
      var cfg = ISLANDS[id], L = league(id);
      var poly = [];
      for (var i = 0; i < 6; i++) {
        var a = Math.PI / 180 * (60 * i - 90);
        poly.push([cfg.x + cfg.r * Math.cos(a), cfg.y + cfg.r * 0.9 * Math.sin(a)]);
      }
      var d = poly.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + 'Z';
      var g = svgEl('g', { 'class': 'map-isle' + (top(id) ? ' is-taken' : ' is-empty'), 'data-league': id });
      g.appendChild(svgEl('path', { d: d, 'class': 'mi-plate' }));
      g.appendChild(svgEl('path', { d: dotsInPolygon(poly, 4.6), 'class': 'mi-dots' }));
      g.appendChild(svgEl('path', { d: d, 'class': 'mi-edge' }));
      g.style.setProperty('--c', L.color || '#9fb0d0');
      g.addEventListener('click', function () { openSheet(id); });
      terrs.appendChild(g);

      // 섬 이름표는 점령자가 없을 때만 그린다 — 점령자의 핀 이름표가 이미 'UCL · 적중 2' 처럼 리그를 말한다.
      if (!top(id)) {
        var t = svgEl('text', { x: cfg.x, y: cfg.y + cfg.r * 0.42, 'class': 'mi-label', 'text-anchor': 'middle' });
        t.textContent = L.short || id;
        labels.appendChild(t);
        var f = svgEl('text', { x: cfg.x, y: cfg.y + cfg.r * 0.42 + 12, 'class': 'mi-flag', 'text-anchor': 'middle' });
        f.textContent = L.flag || '';
        labels.appendChild(f);
      }
    });
    // 섬 위 장식을 지도 위에 얹는다(점 위, 라벨 아래 순서).
    terrs.parentNode.insertBefore(labels, terrs.nextSibling);
  }

  /* ── 핀 (영토 위 점령 캐릭터) ─────────────────────────────── */
  /* 핀의 (left, top) 은 캐릭터의 '발밑' 자리다 — CSS 가 translate(-50%, -100%) 로
     그 점 위에 캐릭터를 세우고, 이름표는 발밑 바로 아래에 붙인다. */
  var PIN_NUDGE = {
    EPL:    [-2, 2],
    LALIGA: [0, 0],
    BUNDES: [3, -3],
    SERIEA: [1, -2]
  };
  function pinPos(id, idx) {
    if (ISLANDS[id]) {
      var c = ISLANDS[id];
      // 섬 꼭대기에서 조금 안쪽에 발을 딛고 서서, 이름표는 섬 안쪽에 걸친다.
      return { left: c.x / W * 100, top: (c.y - c.r * 0.9 + 14) / H * 100 };
    }
    var a = (GEO && GEO.anchors && GEO.anchors[id]) || [W * 0.5, H * 0.5];
    var n = PIN_NUDGE[id] || [0, 0];
    return { left: (a[0] + n[0]) / W * 100, top: (a[1] + n[1]) / H * 100 };
  }

  function drawPins() {
    var box = $('mapPins');
    box.innerHTML = '';
    ORDER.forEach(function (id, i) {
      var L = league(id), champ = top(id), pos = pinPos(id, i);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'map-pin' + (champ ? '' : ' is-empty');
      b.style.left = pos.left + '%';
      b.style.top = pos.top + '%';
      b.style.setProperty('--c', L.color || '#9fb0d0');
      b.setAttribute('data-league', id);
      b.setAttribute('aria-label', L.name + ' — ' + (champ ? champ.name + ' 적중 ' + champ.wins + '회' : '공석, 순위 보기'));
      b.innerHTML =
        '<span class="mp-stand">' +
          '<i class="mp-disc"></i>' +
          '<i class="mp-shadow"></i>' +
          (champ ? figure(champ.char) : '<i class="mp-q">?</i>') +
        '</span>' +
        '<span class="mp-tag">' +
          '<b class="mp-name">' + esc(champ ? champ.name : '공석') + '</b>' +
          '<i class="mp-wins">' + (L.short || id) + ' · ' + (champ ? '적중 ' + champ.wins : '도전 가능') + '</i>' +
        '</span>';
      b.addEventListener('click', function () { openSheet(id); });
      box.appendChild(b);
    });
    $('mapLoading').hidden = true;
  }

  /* ── 아래 리그 카드 ───────────────────────────────────────── */
  function drawCards() {
    var box = $('mapCards');
    box.innerHTML = ORDER.map(function (id) {
      var L = league(id), champ = top(id);
      return '<button type="button" class="map-card' + (champ ? ' is-taken' : '') + '" data-league="' + id + '"' +
        ' style="--c:' + (L.color || '#94a3b8') + '" aria-label="' + esc(L.name) + ' 순위 보기">' +
        '<span class="mc-h"><i class="mc-flag">' + (L.flag || '') + '</i><b>' + esc(L.short || id) + '</b>' +
          '<em>' + esc(L.country || '') + '</em></span>' +
        '<span class="mc-body">' +
          '<span class="mc-av">' + (champ ? avatar(champ.char, 30) : '<i class="mp-q">?</i>') + '</span>' +
          '<span class="mc-who">' +
            '<b class="mc-name">' + esc(champ ? champ.name : '공석') + '</b>' +
            '<i class="mc-sub">' + (champ ? '적중 ' + champ.wins + '회 · 적중률 ' + champ.rate + '%' : '아직 적중자 없음') + '</i>' +
          '</span>' +
        '</span></button>';
    }).join('');
    Array.prototype.forEach.call(box.querySelectorAll('.map-card'), function (el) {
      el.addEventListener('click', function () { openSheet(el.getAttribute('data-league')); });
    });
  }

  /* ── 영토 상세 시트 ───────────────────────────────────────── */
  var sheetLeague = null;

  function rowHTML(r) {
    var mine = me && r.uid === me.uid;
    var cls = 'rk-row' + (r.rank <= 3 ? ' top' + r.rank : '') + (mine ? ' is-me' : '');
    return '<div class="' + cls + '" data-uid="' + esc(r.uid) + '">' +
      '<span class="rk-no">' + r.rank + '</span>' +
      '<button type="button" class="rk-av" data-char="' + esc(r.uid) + '" aria-label="' + esc(r.name) + ' 캐릭터 크게 보기">' +
        avatar(r.char, 30) + '</button>' +
      '<span class="rk-who">' +
        '<span class="rk-name">' + esc(r.name) + (mine ? ' <i class="me-badge">나</i>' : '') + '</span>' +
        '<span class="rk-sub">적중 ' + r.wins + '회 · 적중률 ' + r.rate + '% · 총수익 ' + (r.totalProfit >= 0 ? '+' : '') + Number(r.totalProfit || 0).toLocaleString() + 'P</span>' +
      '</span>' +
      '<span class="rk-pt">' + r.wins + '<small>회</small></span>' +
    '</div>';
  }

  function openSheet(id) {
    var L = league(id), rows = L.standings || [], champ = rows[0] || null;
    sheetLeague = id;
    $('msheetFlag').textContent = L.flag || '';
    $('msheetTitle').textContent = L.name || id;
    $('msheetSub').textContent = (L.country || '') + ' · ' +
      (champ ? '점령 ' + champ.name + ' (적중 ' + champ.wins + '회)' : '공석 — 도전 가능') +
      (rows.length ? ' · 도전자 ' + rows.length + '명' : '');

    // 내 기록
    var my = me && rows.filter(function (r) { return r.uid === me.uid; })[0];
    var myBox = $('msheetMy');
    myBox.className = 'msheet-my' + (my && my.rank === 1 ? ' is-champ' : '');
    if (!me) {
      myBox.innerHTML = '<span class="my-t">로그인하면 내 순위가 여기에 표시됩니다.</span>' +
        '<button type="button" class="my-login" id="msheetLogin">로그인</button>';
      var lb = $('msheetLogin');
      if (lb) lb.addEventListener('click', function () { if (window.clutchLogin) window.clutchLogin(); });
    } else if (my) {
      myBox.innerHTML = '<span class="my-t">내 순위 <b>' + my.rank + '위</b></span>' +
        '<span class="my-v">적중 ' + my.wins + '회 · 적중률 ' + my.rate + '%</span>';
    } else {
      myBox.innerHTML = '<span class="my-t">아직 이 리그 적중 기록이 없어요.</span>' +
        '<span class="my-v">경기를 맞히면 순위에 올라갑니다.</span>';
    }

    var list = $('msheetList');
    if (!rows.length) {
      list.innerHTML = '<p class="rk-empty">아직 이 리그에서 맞힌 사람이 없어요. 첫 점령자가 되어 보세요.</p>';
    } else {
      list.innerHTML = rows.map(rowHTML).join('');
      Array.prototype.forEach.call(list.querySelectorAll('[data-char]'), function (btn) {
        btn.addEventListener('click', function () {
          var r = rows.filter(function (x) { return x.uid === btn.getAttribute('data-char'); })[0];
          openChar(r);
        });
      });
      var mineEl = list.querySelector('.is-me');
      if (mineEl) setTimeout(function () { mineEl.scrollIntoView({ block: 'nearest' }); }, 30);
    }

    var sheet = $('msheet');
    sheet.hidden = false;
    document.body.classList.add('msheet-open');
    requestAnimationFrame(function () { sheet.classList.add('on'); });
    var x = sheet.querySelector('.msheet-x');
    if (x) x.focus({ preventScroll: true });
  }

  function closeSheet() {
    var sheet = $('msheet');
    if (sheet.hidden) return;
    sheet.classList.remove('on');
    document.body.classList.remove('msheet-open');
    setTimeout(function () { sheet.hidden = true; }, 180);
  }

  /* ── 시작 ─────────────────────────────────────────────────── */
  function init() {
    drawMap();
    drawPins();
    drawCards();
    $('mapStamp').textContent = fdate(DATA.generatedAt);

    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-msheet-close]')) closeSheet();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeSheet();
    });

    if (window.clutchAuth) {
      window.clutchAuth.onAuthStateChanged(function (u) {
        me = u || null;
        drawCards();
        drawPins();
        if (sheetLeague) openSheet(sheetLeague);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
