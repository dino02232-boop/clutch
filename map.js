/* =============================================================
   VERSUS — 정복자 (map.html) — 유럽 영토 지도

   · 지도 그림  : map-geo.js (tools/build_map_geo.py 가 Natural Earth 경계로 생성)
   · 점령자 집계 : map-data.js (tools/build_map_stats.py 가 완승 슬립 정산 기록에서 생성)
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

  /* 영토 이름표 — 지도 도형 안쪽/뒷배경에 깔리는 나라·대회 이름(워터마크)과 국기 자리.
     좌표는 map-geo.js 의 340×321.7 viewBox 기준. 핀·캐릭터가 가리지 않는 자리에 둔다. */
  var TERR = {
    EPL:    { ko: '영국',     code: 'gb', wmText: '영국',   wm: { x: 170, y: 147, size: 12 } },
    LALIGA: { ko: '스페인',   code: 'es', wmText: '스페인', wm: { x: 156, y: 288, size: 11.5 } },
    BUNDES: { ko: '독일',     code: 'de', wmText: '독일',   wm: { x: 244, y: 177, size: 12 } },
    SERIEA: { ko: '이탈리아', code: 'it', wmText: '이탈리아', wm: { x: 275, y: 265, size: 10.5 } },
    UCL:    { ko: '챔피언스리그', shortKo: 'UCL', code: 'ucl', wmText: 'UCL', wmSub: '챔피언스리그',
              wm: { x: 61, y: 145, size: 15 } },
    UEL:    { ko: '유로파리그',   shortKo: 'UEL', code: 'uel', wmText: 'UEL', wmSub: '유로파리그',
              wm: { x: 73, y: 247, size: 14 } }
  };

  var $ = function (id) { return document.getElementById(id); };
  var SVGNS = 'http://www.w3.org/2000/svg';
  var me = null;
  var flagSeq = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function league(id) { return (DATA.leagues || {})[id] || { id: id, name: id, short: id, standings: [] }; }
  function top(id) { var rows = league(id).standings || []; return rows[0] || null; }
  function terr(id) { return TERR[id] || { ko: league(id).short || id, code: null }; }
  function myRow(id) {
    if (!me) return null;
    var rows = league(id).standings || [];
    for (var i = 0; i < rows.length; i++) if (rows[i].uid === me.uid) return rows[i];
    return null;
  }

  /* ── 캐릭터·닉네임 실시간 반영 ─────────────────────────────────
     map-data.js 는 정산 때(최대 몇 심분 전)의 스냅샷이라, 상점에서 캐릭터를 바꿔도
     다음 집계까지 지도가 예전 모습이다. 그래서 지도에 나오는 사람들의 users/{uid}
     (규칙: allow read: if true)를 Firestore 에서 구독해 최신 캐릭터·닉네임으로 바로
     다시 그린다. 읽지 못하면(오프라인·실패) 스냅샷 값 그대로 둔다. */
  var live = {};          // uid → {char, name}
  var watching = {};      // uid → 구독 중

  function charOf(row) {
    var l = row && live[row.uid];
    return l && 'char' in l ? l.char : (row ? row.char : null);
  }
  function nameOf(row) {
    var l = row && live[row.uid];
    return (l && l.name) || (row && row.name) || '회원';
  }

  function watchUsers() {
    var db = window.clutchDb;
    if (!db || !db.collection) return;
    var uids = [];
    ORDER.forEach(function (id) {
      (league(id).standings || []).forEach(function (r) {
        if (r.uid && uids.indexOf(r.uid) < 0) uids.push(r.uid);
      });
    });
    uids.forEach(function (uid) {
      if (watching[uid]) return;
      watching[uid] = true;
      try {
        db.collection('users').doc(uid).onSnapshot(function (doc) {
          if (!doc.exists) return;
          var d = doc.data() || {};
          var next = { char: d.char || null, name: d.nickname || d.displayName || null };
          var before = JSON.stringify(live[uid] || {});
          live[uid] = next;
          if (JSON.stringify(next) !== before) redraw();
        }, function () { /* 규칙·네트워크 문제면 스냅샷 그대로 둔다 */ });
      } catch (e) { /* 오래된 SDK 등 — 스냅샷으로 동작 */ }
    });
  }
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

  /* ── 국기 (SVG 로 직접 그린다 — 이모지 국기는 기기 글꼴에 따라 안 보일 수 있다) ── */
  function starPath(cx, cy, r) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var rad = (i % 2 ? r * 0.46 : r);
      var a = -Math.PI / 2 + i * Math.PI / 5;
      pts.push((cx + rad * Math.cos(a)).toFixed(2) + ' ' + (cy + rad * Math.sin(a)).toFixed(2));
    }
    return 'M' + pts.join('L') + 'Z';
  }
  function flagInner(code) {
    switch (code) {
      case 'gb':                        // 유니언 잭
        return '<rect width="15" height="10" fill="#1c3f94"/>' +
          '<path d="M0 0L15 10M15 0L0 10" stroke="#ffffff" stroke-width="2.4"/>' +
          '<path d="M0 0L15 10M15 0L0 10" stroke="#d0202f" stroke-width="1"/>' +
          '<rect x="6.2" width="2.6" height="10" fill="#ffffff"/>' +
          '<rect y="3.7" width="15" height="2.6" fill="#ffffff"/>' +
          '<rect x="6.85" width="1.3" height="10" fill="#d0202f"/>' +
          '<rect y="4.35" width="15" height="1.3" fill="#d0202f"/>';
      case 'es':                        // 빨강-노랑-빨강
        return '<rect width="15" height="10" fill="#c60b1e"/>' +
          '<rect y="2.5" width="15" height="5" fill="#ffc400"/>';
      case 'de':                        // 검정-빨강-노랑
        return '<rect width="15" height="3.34" fill="#111111"/>' +
          '<rect y="3.34" width="15" height="3.33" fill="#dd0000"/>' +
          '<rect y="6.67" width="15" height="3.33" fill="#ffce00"/>';
      case 'it':                        // 초록-흰-빨강
        return '<rect width="5" height="10" fill="#009246"/>' +
          '<rect x="5" width="5" height="10" fill="#ffffff"/>' +
          '<rect x="10" width="5" height="10" fill="#ce2b37"/>';
      case 'ucl':
        return '<rect width="15" height="10" fill="#241b06"/>' +
          '<path d="' + starPath(7.5, 5, 3.6) + '" fill="#ffd76a"/>';
      case 'uel':
        return '<rect width="15" height="10" fill="#161226"/>' +
          '<path d="' + starPath(7.5, 5, 3.6) + '" fill="#cfc4ff"/>';
      default:
        return '<rect width="15" height="10" fill="#3b4a6b"/>';
    }
  }
  /* HTML·SVG 어디에나 넣을 수 있는 국기 마크업. x·y 를 주면 지도(viewBox) 안에 겹쳐 놓는다. */
  function flagHTML(code, w, x, y) {
    var h = Math.round(w * 2 / 3 * 100) / 100;
    var id = 'mf' + (++flagSeq);
    var pos = (x == null ? '' : ' x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"');
    var size = (x == null ? ' width="' + w + '" height="' + h + '"' : '');
    return '<svg class="flag-ico"' + size + pos + ' viewBox="0 0 15 10" aria-hidden="true">' +
      '<defs><clipPath id="' + id + '"><rect width="15" height="10" rx="1.4"/></clipPath></defs>' +
      '<g clip-path="url(#' + id + ')">' + flagInner(code) + '</g>' +
      '<rect x=".25" y=".25" width="14.5" height="9.5" rx="1.3" fill="none" stroke="rgba(255,255,255,.42)" stroke-width=".5"/>' +
      '</svg>';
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

  /* 영토 안쪽에 깔리는 배경 글씨(나라·대회 이름) + 국기 — [국기 이름] 을 한 덩어리로 가운데 맞춘다. */
  function wmWidth(text, size) {
    var w = 0;
    String(text).split('').forEach(function (c) {
      w += (/[A-Za-z0-9]/.test(c) ? 0.62 : 1.0) * size;
    });
    return w;
  }
  function watermark(id) {
    var t = terr(id);
    if (!t.wm) return null;
    var g = svgEl('g', { 'class': 'map-wm', 'aria-hidden': 'true' });
    var size = t.wm.size;
    var label = t.wmText || t.ko;
    var tw = wmWidth(label, size);
    var fw = Math.round(size * 0.95);           // 국기 폭 — 글자 높이에 맞춘다
    var gap = 3;
    var total = (t.code ? fw + gap : 0) + tw;
    var left = t.wm.x - total / 2;
    if (t.code) {
      var holder = svgEl('g', { 'class': 'wm-flag' });
      holder.innerHTML = flagHTML(t.code, fw, left, t.wm.y - fw * 0.66);
      g.appendChild(holder);
      left += fw + gap;
    }
    var txt = svgEl('text', { x: left, y: t.wm.y, 'text-anchor': 'start',
                              'class': 'wm-name', 'font-size': size });
    txt.textContent = label;
    g.appendChild(txt);
    if (t.wmSub) {
      var sub = svgEl('text', { x: t.wm.x, y: t.wm.y + size * 0.62, 'text-anchor': 'middle',
                                'class': 'wm-sub', 'font-size': Math.max(6, size * 0.46) });
      sub.textContent = t.wmSub;
      g.appendChild(sub);
    }
    return g;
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

    // 리그 나라 네 곳 — 도트와 테두리를 리그 색으로. 내가 오른 땅은 민트 테두리로 한 번 더 감싼다.
    var box = $('mapCountries');
    box.innerHTML = '';
    ORDER.slice(0, 4).forEach(function (id) {
      var geo = (GEO.countries || {})[id];
      if (!geo) return;
      var L = league(id);
      var mine = myRow(id);
      var g = svgEl('g', { 'class': 'map-country' + (top(id) ? ' is-taken' : ' is-empty') +
                                   (mine ? ' is-mine' + (mine.rank === 1 ? ' is-mine-champ' : '') : ''),
                           'data-league': id });
      g.appendChild(svgEl('path', { d: geo.dots, 'class': 'mc-dots' }));
      g.appendChild(svgEl('path', { d: geo.outline, 'class': 'mc-edge' }));
      if (mine) g.appendChild(svgEl('path', { d: geo.outline, 'class': 'mc-ring' }));
      g.style.setProperty('--c', L.color || '#9fb0d0');
      g.addEventListener('click', function () { openSheet(id); });
      box.appendChild(g);
    });

    // 바다 위 두 섬 — 같은 점(dot) 질감의 육각 영토.
    var terrs = $('mapTerrs');
    terrs.innerHTML = '';
    ['UCL', 'UEL'].forEach(function (id) {
      var cfg = ISLANDS[id], L = league(id);
      var poly = [];
      for (var i = 0; i < 6; i++) {
        var a = Math.PI / 180 * (60 * i - 90);
        poly.push([cfg.x + cfg.r * Math.cos(a), cfg.y + cfg.r * 0.9 * Math.sin(a)]);
      }
      var d = poly.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('') + 'Z';
      var mine = myRow(id);
      var g = svgEl('g', { 'class': 'map-isle' + (top(id) ? ' is-taken' : ' is-empty') +
                                   (mine ? ' is-mine' + (mine.rank === 1 ? ' is-mine-champ' : '') : ''),
                           'data-league': id });
      g.appendChild(svgEl('path', { d: d, 'class': 'mi-plate' }));
      g.appendChild(svgEl('path', { d: dotsInPolygon(poly, 4.6), 'class': 'mi-dots' }));
      g.appendChild(svgEl('path', { d: d, 'class': 'mi-edge' }));
      if (mine) g.appendChild(svgEl('path', { d: d, 'class': 'mi-ring' }));
      g.style.setProperty('--c', L.color || '#9fb0d0');
      g.addEventListener('click', function () { openSheet(id); });
      terrs.appendChild(g);
    });

    // 배경 글씨·국기는 어두운 베일 위(라벨 층)에 그린다 — 지도 가장자리에서도 밝게 읽힌다.
    var labels = $('mapLabels');
    labels.innerHTML = '';
    ORDER.forEach(function (id) {
      var wm = watermark(id);
      if (wm) labels.appendChild(wm);
    });
  }

  /* ── 핀 (영토 위 점령 캐릭터) ─────────────────────────────── */
  /* 핀의 (left, top) 은 캐릭터의 '발밑' 자리다 — CSS 가 translate(-50%, -100%) 로
     그 점 위에 캐릭터를 세우고, 이름표는 발밑 바로 아래에 붙인다. */
  var PIN_NUDGE = {
    EPL:    [-2, -12],
    LALIGA: [0, -13],
    BUNDES: [3, -16],
    SERIEA: [8, -16]
  };
  function pinPos(id, idx) {
    if (ISLANDS[id]) {
      var c = ISLANDS[id];
      // 섬 꼭대기에서 조금 안쪽에 발을 딛고 서서, 이름표는 섬 안쪽에 걸친다.
      return { left: c.x / W * 100, top: (c.y - c.r * 0.9 + 6) / H * 100 };
    }
    var a = (GEO && GEO.anchors && GEO.anchors[id]) || [W * 0.5, H * 0.5];
    var n = PIN_NUDGE[id] || [0, 0];
    return { left: (a[0] + n[0]) / W * 100, top: (a[1] + n[1]) / H * 100 };
  }

  function drawPins() {
    var box = $('mapPins');
    box.innerHTML = '';
    ORDER.forEach(function (id, i) {
      var L = league(id), champ = top(id), pos = pinPos(id, i), t = terr(id);
      var mine = myRow(id);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'map-pin' + (champ ? '' : ' is-empty') +
        (mine ? ' is-mine' + (mine.rank === 1 ? ' is-mine-champ' : '') : '');
      b.style.left = pos.left + '%';
      b.style.top = pos.top + '%';
      b.style.setProperty('--c', L.color || '#9fb0d0');
      b.setAttribute('data-league', id);
      b.setAttribute('aria-label', t.ko + ' — ' +
        (champ ? nameOf(champ) + ' 완승 ' + champ.wins + '회' : '공석') +
        (mine ? ' (내 ' + mine.rank + '위)' : ''));
      var badge = mine
        ? '<i class="mp-me' + (mine.rank === 1 ? ' is-champ' : '') + '">' +
            (mine.rank === 1 ? '내 땅' : '내 ' + mine.rank + '위') + '</i>'
        : '';
      b.innerHTML =
        '<span class="mp-stand">' +
          '<i class="mp-disc"></i>' +
          '<i class="mp-shadow"></i>' +
          (champ ? figure(charOf(champ)) : '<i class="mp-q">?</i>') +
        '</span>' +
        '<span class="mp-tag">' +
          '<b class="mp-name">' + esc(champ ? nameOf(champ) : '공석') + '</b>' +
          '<span class="mp-sub"><i class="mp-wins">' + (champ ? '완승 ' + champ.wins + '회' : '도전 가능') + '</i>' + badge + '</span>' +
        '</span>';
      b.addEventListener('click', function () { openSheet(id); });
      box.appendChild(b);
    });
    $('mapLoading').hidden = true;
  }

  /* ── 내 영토 요약 (지도 위 글씨) ─────────────────────────── */
  function drawMine() {
    var box = $('mapMine');
    if (!box) return;
    box.hidden = false;
    if (!me) {
      box.className = 'map-mine is-guest';
      box.innerHTML = '<span class="mm-t">로그인하면 내가 오른 땅을 지도에 표시해 드려요.</span>' +
        '<button type="button" class="mm-login" id="mapMineLogin">로그인</button>';
      var lb = $('mapMineLogin');
      if (lb) lb.addEventListener('click', function () { if (window.clutchLogin) window.clutchLogin(); });
      return;
    }
    var champ = [], joined = [];
    ORDER.forEach(function (id) {
      var r = myRow(id);
      if (!r) return;
      (r.rank === 1 ? champ : joined).push({ id: id, r: r });
    });
    if (!champ.length && !joined.length) {
      box.className = 'map-mine';
      box.innerHTML = '<span class="mm-t">아직 내가 오른 땅이 없어요. 슬립을 통째로 맞히면 지도에 내 이름이 올라갑니다.</span>';
      return;
    }
    var chip = function (x, isChamp) {
      var t = terr(x.id);
      return '<span class="mm-chip' + (isChamp ? ' is-champ' : '') + '">' +
        flagHTML(t.code, 13) + '<b>' + esc(t.ko) + '</b>' +
        (isChamp ? '<em>점령</em>' : '<em>' + x.r.rank + '위 · 완승 ' + x.r.wins + '</em>') + '</span>';
    };
    var html = '';
    if (champ.length) {
      html += '<span class="mm-label">내가 점령</span>' + champ.map(function (x) { return chip(x, true); }).join('');
    }
    if (joined.length) {
      html += '<span class="mm-label">내가 오른 땅</span>' + joined.map(function (x) { return chip(x, false); }).join('');
    }
    box.className = 'map-mine';
    box.innerHTML = html;
  }

  /* ── 아래 리그 카드 ───────────────────────────────────────── */
  function drawCards() {
    var box = $('mapCards');
    box.innerHTML = ORDER.map(function (id) {
      var L = league(id), champ = top(id), t = terr(id), mine = myRow(id);
      var badge = mine ? '<i class="mc-me' + (mine.rank === 1 ? ' is-champ' : '') + '">' +
        (mine.rank === 1 ? '내 땅' : '내 ' + mine.rank + '위') + '</i>' : '';
      return '<button type="button" class="map-card' + (champ ? ' is-taken' : '') +
        (mine ? ' is-mine' : '') + '" data-league="' + id + '"' +
        ' style="--c:' + (L.color || '#94a3b8') + '" aria-label="' + esc(t.ko + ' ' + L.name) + ' 순위 보기">' +
        '<span class="mc-h">' + flagHTML(t.code, 14) + '<b>' + esc(t.ko) + '</b>' +
          '<em>' + esc(L.short || id) + '</em>' + badge + '</span>' +
        '<span class="mc-body">' +
          '<span class="mc-av">' + (champ ? avatar(charOf(champ), 30) : '<i class="mp-q">?</i>') + '</span>' +
          '<span class="mc-who">' +
            '<b class="mc-name">' + esc(champ ? nameOf(champ) : '공석') + '</b>' +
            '<i class="mc-sub">' + (champ ? '완승 ' + champ.wins + '회 · 적중률 ' + champ.rate + '%' : '아직 완승 기록 없음') + '</i>' +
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
      '<button type="button" class="rk-av" data-char="' + esc(r.uid) + '" aria-label="' + esc(nameOf(r)) + ' 캐릭터 크게 보기">' +
        avatar(charOf(r), 30) + '</button>' +
      '<span class="rk-who">' +
        '<span class="rk-name">' + esc(nameOf(r)) + (mine ? ' <i class="me-badge">나</i>' : '') + '</span>' +
        '<span class="rk-sub">완승 ' + r.wins + '회 · 적중률 ' + r.rate + '% · 이 땅 수익 ' + (r.profit >= 0 ? '+' : '') + Number(r.profit || 0).toLocaleString() + 'P</span>' +
      '</span>' +
      '<span class="rk-pt">' + r.wins + '<small>회</small></span>' +
    '</div>';
  }

  function openSheet(id) {
    var L = league(id), rows = L.standings || [], champ = rows[0] || null, t = terr(id);
    sheetLeague = id;
    $('msheetFlag').innerHTML = flagHTML(t.code, 26);
    $('msheetTitle').textContent = t.ko + ' · ' + (L.name || L.short || id);
    $('msheetSub').textContent = (L.short || id) + ' · ' +
      (champ ? '점령 ' + nameOf(champ) + ' (완승 ' + champ.wins + '회)' : '공석 — 도전 가능') +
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
        '<span class="my-v">완승 ' + my.wins + '회 · 적중률 ' + my.rate + '%</span>';
    } else {
      myBox.innerHTML = '<span class="my-t">아직 이 땅에서 완승한 슬립이 없어요.</span>' +
        '<span class="my-v">슬립을 통째로 맞히면 순위에 올라갑니다.</span>';
    }

    var list = $('msheetList');
    if (!rows.length) {
      list.innerHTML = '<p class="rk-empty">아직 이 땅에서 완승한 사람이 없어요. 첫 정복자가 되어 보세요.</p>';
    } else {
      list.innerHTML = rows.map(rowHTML).join('');
      Array.prototype.forEach.call(list.querySelectorAll('[data-char]'), function (btn) {
        btn.addEventListener('click', function () {
          var r = rows.filter(function (x) { return x.uid === btn.getAttribute('data-char'); })[0];
          if (r && window.VERSUS_CHAR_MODAL) {
            window.VERSUS_CHAR_MODAL.open(charOf(r) || null, { nickname: nameOf(r) });
          }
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
  function redraw() {
    drawMap();
    drawPins();
    drawCards();
    drawMine();
  }

  function init() {
    redraw();
    watchUsers();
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
        redraw();
        watchUsers();
        if (sheetLeague) openSheet(sheetLeague);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
