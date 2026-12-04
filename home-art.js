/* =============================================================
   VERSUS — 공터(홈) 도트 그림 — 공터 배경 + 건물 스프라이트
   -------------------------------------------------------------
   캐릭터(v8 16×32)와 같은 결로 그리려고 전부 작은 픽셀 격자에 찍고,
   같은 색이 이어지는 칸은 <rect> 하나로 합쳐 SVG 로 낸다(shape-rendering=crispEdges).
   색은 char-parts.js 의 VERSUS_CHAR_PAL 을 그대로 쓴다(한 팔레트로 맞추기).

   window.VERSUS_HOME_ART
     .scene()              공터 배경 SVG (92×58)
     .sprite(id, level)    건물 스프라이트 SVG (34×20, 바닥 정렬)
     .VIEW                 { w, h } 공터 배경 격자 크기
   ============================================================= */
(function () {
  'use strict';

  var PAL = window.VERSUS_CHAR_PAL || {};

  /* ── 픽셀 격자 ─────────────────────────────────────────────── */
  function Grid(w, h, fill) {
    this.w = w; this.h = h;
    this.rows = [];
    for (var y = 0; y < h; y++) {
      var row = [];
      for (var x = 0; x < w; x++) row.push(fill || '.');
      this.rows.push(row);
    }
  }
  Grid.prototype.px = function (x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return this;
    this.rows[y][x] = c;
    return this;
  };
  Grid.prototype.get = function (x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return '.';
    return this.rows[y][x];
  };
  Grid.prototype.rect = function (x, y, w, h, c) {
    for (var j = 0; j < h; j++) for (var i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  };
  Grid.prototype.hline = function (x, y, w, c) { return this.rect(x, y, w, 1, c); };
  Grid.prototype.vline = function (x, y, h, c) { return this.rect(x, y, 1, h, c); };
  Grid.prototype.frame = function (x, y, w, h, c) {
    this.hline(x, y, w, c); this.hline(x, y + h - 1, w, c);
    this.vline(x, y, h, c); this.vline(x + w - 1, y, h, c);
    return this;
  };
  /* 같은 색이 이어지는 칸 → 가로 막대 하나. '.'(투명)은 건너뛴다. */
  function svg(g, pal) {
    var out = [];
    for (var y = 0; y < g.h; y++) {
      var x = 0;
      while (x < g.w) {
        var c = g.rows[y][x];
        if (c === '.') { x++; continue; }
        var n = 1;
        while (x + n < g.w && g.rows[y][x + n] === c) n++;
        var fill = (pal && pal[c]) || PAL[c] || c;
        out.push('<rect x="' + x + '" y="' + y + '" width="' + n + '" height="1" fill="' + fill + '"/>');
        x += n;
      }
    }
    return '<svg class="home-art" viewBox="0 0 ' + g.w + ' ' + g.h + '" ' +
      'shape-rendering="crispEdges" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">' +
      out.join('') + '</svg>';
  }

  /* 고정 난수(매번 같은 텍스처) */
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* ── 공터 배경 ───────────────────────────────────────────────
     밤의 빈 땅. 위에서부터: 밤하늘·별·달 → 먼 동네 실루엣 → 울타리 →
     흙바닥(자갈·잡초) → 가로등. 비어 있는 '지을 자리'는 화면(home.js)이
     점선 판으로 얹는다. 세로로 긴 판(5:6)에 맞춰 92×110 격자로 그린다. */
  var VW = 92, VH = 110;
  var HORIZON = 55;

  /* ── 하루의 네 때 ─────────────────────────────────────────────
     실제 KST 시각으로 아침(5~8)·낮(9~16)·노을(17~19)·밤(20~4)을 고른다.
     밤·노을엔 창문·가로등·전광판에 불이 들어오고, 낮에는 별·달이 없다. */
  var SKY = {
    morning: { M: '#93B9DA', m: '#B7D1E6', n: '#E7EEF2', Q: '#FFF1C4', e: '#FFE7B0' },
    day:     { M: '#82B4DE', m: '#93C3E8', n: '#B4D9F2', Q: '#FFF6C8', e: '#FFF6C8' },
    sunset:  { M: '#3A3F5C', m: '#6A4E68', n: '#9C6155', Q: '#FFB559', e: '#FFD9A0' },
    night:   { M: '#0e1729', m: '#15223a', n: '#283c61', Q: '#f6f7fb', e: '#d5dae4' }
  };
  var TOWN = {
    morning: { B: '#8FA6BC', G: '#FFE9A8', w: '#FFE0A8', z: '#7A5B3A', a: '#9AA7B4', k: '#7E6E52', h: '#8D7D60',
               A: '#6B5C45', l: '#2F7A4E', L: '#4FA46A', f: '#6B6B72', o: '#FFE9A8', X: '#6B7280', S: '#16281F', d: '#12241C' },
    day:     { B: '#93A9BF', G: '#DCE6F0', w: '#AFC2D6', z: '#7A5B3A', a: '#9AA7B4', k: '#8A7A5C', h: '#98886A',
               A: '#77684F', l: '#2F7A4E', L: '#4FA46A', f: '#6B6B72', o: '#8E9AA6', X: '#6B7280', S: '#1B2F26', d: '#152A20' },
    sunset:  { B: '#4A3D55', G: '#FFC46B', w: '#B27A50', z: '#5B4029', a: '#6E6A78', k: '#4C4238', h: '#584C41',
               A: '#3C332C', l: '#2A5B3D', L: '#3E7A50', f: '#5A5560', o: '#FFC46B', X: '#C9A227', S: '#1A2A20', d: '#14261E' },
    night:   { B: '#15223a', G: '#ffd66b', w: '#c9a24a', z: '#6b3f1d', a: '#5c6073', k: '#2f3644', h: '#333643',
               A: '#4a4d5c', l: '#1f6f4a', L: '#3aa76d', f: '#939bab', o: '#e8a200', X: '#FDE047', S: '#0f2a20', d: '#16233a' }
  };

  /* 시각(0~23) → 때 이름 */
  function phaseOf(hour) {
    var h = ((Number(hour) % 24) + 24) % 24;
    if (h >= 5 && h < 9) return 'morning';
    if (h >= 9 && h < 17) return 'day';
    if (h >= 17 && h < 20) return 'sunset';
    return 'night';
  }

  function scene(phase) {
    if (!TOWN[phase]) phase = 'night';
    var PH = {};
    ['M', 'm', 'n', 'Q', 'e'].forEach(function (k) { PH[k] = SKY[phase][k]; });
    Object.keys(TOWN[phase]).forEach(function (k) { PH[k] = TOWN[phase][k]; });
    var lit = phase !== 'day' && phase !== 'morning';     // 불이 켜지는 때
    var g = new Grid(VW, VH, 'M');   // 하늘
    var r = rng(20261205);

    /* 하늘 그라데이션 — 아래로 갈수록 조금 밝게. 두 색을 섞어 찍어(디더링) 부드럽게.
       밤은 잔 무늬, 밝은 때는 체커보드 순서 디더링 — 점박이 잡음 없이 단을 만든다. */
    function band(y0, y1, a, b) {
      for (var yy = y0; yy < y1; yy++) {
        var t = (yy - y0) / Math.max(1, y1 - y0 - 1);
        for (var xx = 0; xx < VW; xx++) {
          var useB;
          if (phase === 'night') useB = r() < t;
          else useB = t > ((xx + yy) % 2 ? .42 : .58);
          g.px(xx, yy, useB ? b : a);
        }
      }
    }
    band(14, 36, 'M', 'm');
    band(36, 52, 'm', 'n');

    /* 별 — 밤에만. 노을엔 몇 개만 */
    if (phase === 'night' || phase === 'sunset') {
      var nstar = phase === 'night' ? 40 : 12;
      for (var i = 0; i < nstar; i++) {
        var sx = Math.floor(r() * VW), sy = Math.floor(r() * 34);
        g.px(sx, sy, r() > .82 ? 'Q' : 'e');
      }
    }
    /* 해·달 — 밤에는 달(오른쪽 위), 낮엔 해(왼쪽 위), 노을엔 지평선 가까이 진 해 */
    function disc(cx, cy, mr, c) {
      for (var dy = -mr; dy <= mr; dy++) {
        for (var dx = -mr; dx <= mr; dx++) {
          if (dx * dx + dy * dy <= mr * mr) g.px(cx + dx, cy + dy, c);
        }
      }
    }
    if (phase === 'night') {
      var mx = 74, my = 16, mr = 5;
      disc(mx, my, mr, 'Q');
      for (var dy2 = -mr; dy2 <= mr; dy2++) {
        for (var dx2 = -mr; dx2 <= mr; dx2++) {
          if ((dx2 + 3) * (dx2 + 3) + (dy2 + 3) * (dy2 + 3) <= mr * mr - 2) g.px(mx + dx2, my + dy2, 'n');
        }
      }
      g.px(mx - 3, my + 2, 'e'); g.px(mx - 4, my + 3, 'e');
    } else if (phase === 'sunset') {
      disc(72, 40, 6, 'Q');
      g.hline(64, 41, 17, 'Q');
    } else {
      disc(phase === 'morning' ? 20 : 16, phase === 'morning' ? 24 : 15, 4, 'Q');
    }

    /* 먼 동네 실루엣 (지평선 위) */
    var BASE = HORIZON;
    var far = [[2, 5, 9], [8, 4, 6], [13, 6, 12], [20, 3, 5], [24, 7, 8], [32, 4, 11],
               [37, 5, 6], [43, 8, 9], [52, 4, 8], [57, 6, 12], [64, 3, 5], [68, 5, 8],
               [75, 7, 6], [83, 4, 11], [88, 5, 6]];
    far.forEach(function (b) {
      var x = b[0], w = b[1], h = b[2];
      g.rect(x, BASE - h, w, h, 'B');
      for (var wy = BASE - h + 1; wy < BASE - 1; wy += 2) {
        for (var wx = x + 1; wx < x + w - 1; wx += 2) {
          if (r() > (phase === 'night' ? .7 : .86)) g.px(wx, wy, 'w');
        }
      }
    });
    g.hline(0, BASE, VW, 'M');

    /* 울타리 — 기둥과 두 줄 철선 */
    for (var fx = 1; fx < VW; fx += 9) {
      g.rect(fx, BASE - 6, 2, 7, 'z');
      g.px(fx, BASE - 7, 'z');
    }
    g.hline(0, BASE - 5, VW, 'a');
    g.hline(0, BASE - 2, VW, 'a');

    /* 흙바닥 */
    var GY = BASE + 1;
    g.rect(0, GY, VW, VH - GY, 'k');
    g.hline(0, GY, VW, 'A');
    g.hline(0, GY + 1, VW, 'h');
    for (var ty = GY + 2; ty < VH; ty++) {
      for (var tx = 0; tx < VW; tx++) {
        var v = r();
        if (v > .968) g.px(tx, ty, 'A');
        else if (v > .945) g.px(tx, ty, 'h');
      }
    }
    /* 흙길 — 살짝 밝은 띠 하나(가운데를 가로질러). 점선처럼 성기게 찍는다. */
    for (var px2 = 0; px2 < VW; px2++) {
      var py2 = 84 + Math.round(Math.sin(px2 / 11) * 1.6);
      if (px2 % 3) g.px(px2, py2, 'h');
      if (px2 % 4 === 0) g.px(px2, py2 + 1, 'A');
    }

    /* 공터 안 전광판 구조물 — 위쪽 가운데. 판(초록 LED) + 기둥 + 받침.
       판 위에 화면(home.js)이 경기 줄을 얹는다(글자는 HTML). */
    var BX = 27, BY = 7, BW = 38, BH = 17;
    g.rect(BX - 2, BY - 2, BW + 4, BH + 4, 'A');            // 바깥 프레임
    g.rect(BX - 1, BY - 1, BW + 2, BH + 2, 'A');
    g.rect(BX, BY, BW, BH, 'S');                            // 화면
    g.hline(BX, BY, BW, 'X'); g.hline(BX, BY + BH - 1, BW, 'X');
    g.vline(BX, BY, BH, 'X'); g.vline(BX + BW - 1, BY, BH, 'X');
    for (var by = BY + 1; by < BY + BH - 1; by += 2) {      // 스캔라인(도트 느낌)
      for (var bx = BX + 1; bx < BX + BW - 1; bx++) if ((bx + by) % 3 === 0) g.px(bx, by, 'd');
    }
    g.px(BX + 1, BY + 1, 'G'); g.px(BX + BW - 2, BY + 1, 'G');   // 모서리 램프
    /* 기둥 */
    g.rect(BX + BW / 2 - 6, BY + BH + 2, 2, 8, 'z');
    g.rect(BX + BW / 2 + 4, BY + BH + 2, 2, 8, 'z');
    g.rect(BX + BW / 2 - 8, BY + BH + 10, 18, 2, 'z');
    g.hline(BX + BW / 2 - 8, BY + BH + 12, 18, 'A');

    /* 잡초 — 몇 군데 뭉치 */
    [[3, 74], [17, 96], [30, 66], [48, 92], [66, 70], [80, 100], [88, 80], [58, 106], [24, 104]].forEach(function (w) {
      var wx = w[0], wy = w[1];
      g.px(wx, wy, 'l'); g.px(wx, wy - 1, 'L'); g.px(wx + 1, wy - 1, 'l');
      g.px(wx - 1, wy, 'l'); g.px(wx + 2, wy, 'l');
      if (r() > .5) g.px(wx + 1, wy - 2, 'L');
    });

    /* 가로등 — 왼쪽, 공터를 비춘다 */
    var lx = 9;
    g.vline(lx, 58, 22, 'f');
    g.hline(lx - 1, 57, 4, 'f');
    g.px(lx + 2, 58, 'f'); g.px(lx + 2, 59, 'o');
    g.rect(lx - 1, 51, 5, 5, 'A');
    g.rect(lx, 52, 3, 3, 'G');
    g.px(lx + 4, 54, 'o'); g.px(lx + 5, 55, 'o'); g.px(lx + 3, 57, 'o');
    if (lit) {
      g.px(lx + 6, 58, 'o'); g.px(lx + 5, 60, 'o');
      g.px(lx - 2, 54, 'o'); g.px(lx - 1, 56, 'o');
    }
    g.hline(lx - 3, 66, 9, 'A');

    return svg(g, PH);
  }

  /* ── 건물 스프라이트 ─────────────────────────────────────────
     34×20 격자, 바닥은 19행. 단계가 오르면 조금씩 커지고 디테일이 붙는다. */
  var SW = 34, SH = 20;

  function g0() { return new Grid(SW, SH, '.'); }

  /* 잔디·아스팔트 판 — 건물 아래 깔리는 바닥 */
  function pad(g, x, y, w, h, base, edge) {
    g.rect(x, y, w, h, base);
    g.hline(x, y, w, edge);
    // 흙에 닿는 아래쪽 살짝 어둡게
    g.hline(x, y + h - 1, w, 'D');
    return g;
  }

  /* 관중 — 알록달록한 점(사람). rows 줄을 위에서 아래로 쌓는다. */
  function crowd(g, x, y, w, rows, seed) {
    var r = rng(seed);
    var cols = ['E', 'G', 'O', 'T', 'F', 'Q', 'X'];
    for (var j = 0; j < rows; j++) {
      for (var i = 0; i < w; i++) {
        if (r() > .22) g.px(x + i, y + j, cols[Math.floor(r() * cols.length)]);
      }
    }
    return g;
  }

  /* 관중석 — 계단 두 줄: 아래는 몸체(h), 위는 사람 점. */
  function stand(g, x, y, w, rows, seed) {
    for (var j = 0; j < rows; j++) {
      var sy = y + (rows - 1 - j) * 2;
      g.rect(x, sy, w, 2, j === rows - 1 ? 'h' : 'A');
      crowd(g, x, sy, w, 1, seed + j * 37);
      g.hline(x, sy + 1, w, 'D');
    }
    return g;
  }

  /* 그물 펜스 — 기둥과 철선 */
  function fence(g, x, y, w) {
    for (var fx = x; fx <= x + w; fx += 4) {
      g.vline(fx, y, 4, 'f');
      g.px(fx, y - 1, 'e');
    }
    g.hline(x, y, w + 1, 'a');
    g.hline(x, y + 2, w + 1, 'a');
    return g;
  }

  /* 골대(농구) — 왼쪽(face=1) 또는 오른쪽(face=-1) */
  function hoop(g, x, y, face) {
    // 기둥
    g.vline(x, y, 7, 'f');
    g.px(x, y + 7, 'A');
    // 백보드
    var bx = face > 0 ? x + 1 : x - 4;
    g.rect(bx, y - 1, 4, 3, 'Q');
    g.rect(bx, y - 1, 4, 1, 'e');
    // 림 + 그물
    var rx = face > 0 ? bx + 3 : bx;
    g.px(rx, y + 2, 'o');
    g.px(face > 0 ? rx - 1 : rx + 1, y + 2, 'o');
    g.px(rx, y + 3, 'e');
    return g;
  }

  /* 축구 골대 — 옆에서 본 작은 골문 */
  function goal(g, x, y, face) {
    var w = 3;
    g.vline(face > 0 ? x + w : x, y - 3, 3, 'Q');
    g.vline(face > 0 ? x : x + w, y - 3, 3, 'Q');
    g.hline(x, y - 3, w + 1, 'Q');
    g.hline(x, y, w + 1, 'e');
    return g;
  }

  function house(g, lv) {
    if (lv === 1) {
      // 판잣집 — 널빤지 벽, 낮은 지붕, 삐뚤빼뚤한 굴뚝
      g.rect(10, 11, 14, 8, '4');
      for (var i = 0; i < 7; i++) g.vline(11 + i * 2, 11, 8, 'w');
      g.frame(10, 11, 14, 8, 'z');
      g.rect(9, 9, 16, 2, 'z');                  // 지붕
      g.rect(10, 8, 14, 1, 'A');
      g.px(12, 7, 'A'); g.px(13, 7, 'A');
      g.rect(15, 13, 4, 6, 'z');                 // 문
      g.px(18, 16, 'G');
      g.rect(12, 13, 2, 2, 'G');                 // 창
      g.rect(21, 13, 2, 2, 'G');
      g.rect(9, 19, 16, 1, 'D');
      return g;
    }
    if (lv === 2) {
      // 벽돌집 — 벽돌 결, 박공지붕, 굴뚝
      g.rect(8, 9, 18, 10, 'x');
      for (var y = 10; y < 19; y += 2) g.hline(8, y, 18, 'z');
      for (var x = 9; x < 26; x += 3) {
        for (var yy = 11; yy < 19; yy += 2) g.px(x + (yy === 11 ? 0 : 1), yy, 'z');
      }
      g.rect(7, 7, 20, 2, 'A');                  // 지붕
      g.rect(9, 5, 16, 2, 'A');
      g.rect(11, 4, 12, 1, 'e');
      g.rect(22, 2, 2, 3, 'A');                  // 굴뚝
      g.rect(15, 13, 4, 6, 'z');                 // 문
      g.px(18, 16, 'G');
      g.rect(10, 12, 3, 3, 'A'); g.rect(11, 13, 1, 1, 'G');   // 창
      g.rect(21, 12, 3, 3, 'A'); g.rect(22, 13, 1, 1, 'G');
      g.rect(7, 19, 20, 1, 'D');
      return g;
    }
    // 기와집 — 넓은 처마, 기와 줄, 흰 벽, 마당
    g.rect(4, 6, 26, 2, 'D');
    g.rect(6, 5, 22, 1, 'A');
    g.rect(8, 4, 18, 1, 'A');
    g.rect(11, 3, 12, 1, 'D');
    // 기와 골
    for (var wx = 5; wx < 29; wx += 3) { g.px(wx, 4, 'k'); g.px(wx + 1, 5, 'k'); }
    g.rect(3, 8, 28, 2, 'D');                    // 처마
    g.px(2, 9, 'D'); g.px(31, 9, 'D');           // 처마 끝
    g.rect(6, 10, 22, 5, 'Q');                   // 벽
    g.vline(6, 10, 5, 'z'); g.vline(27, 10, 5, 'z');
    g.vline(14, 10, 5, 'z');
    g.rect(16, 11, 7, 4, '4');                   // 문
    for (var dx = 17; dx < 23; dx += 2) g.vline(dx, 11, 4, 'z');
    g.hline(16, 12, 7, 'z');
    g.rect(5, 15, 24, 4, 'e');                   // 마당 석축
    g.rect(4, 15, 26, 1, 'Q');
    g.rect(5, 19, 24, 1, 'D');
    return g;
  }

  function shop(g, lv) {
    if (lv === 1) {
      // 매점 — 차양, 작은 창
      g.rect(10, 11, 15, 8, 'e');
      g.rect(9, 9, 17, 3, 'Q');
      for (var x = 9; x < 26; x += 3) g.rect(x, 9, 2, 3, 'E');   // 차양 줄무늬
      g.rect(9, 8, 17, 1, 'A');
      g.rect(12, 13, 6, 4, 'O');                                  // 창
      g.rect(12, 13, 6, 1, 'v');
      g.rect(19, 13, 4, 6, 'K');                                  // 문
      g.px(22, 16, 'G');
      g.rect(11, 7, 6, 1, 'G');                                   // 간판
      g.rect(10, 19, 15, 1, 'D');
      return g;
    }
    if (lv === 2) {
      // 스포츠숍 — 큰 진열창 + 공
      g.rect(7, 9, 21, 10, 'Q');
      g.rect(6, 7, 23, 2, 'E');
      g.rect(6, 6, 23, 1, 'A');
      g.rect(8, 10, 12, 6, 'O');
      g.rect(8, 10, 12, 1, 'v');
      g.rect(9, 13, 10, 1, 'v');
      g.rect(22, 11, 4, 7, 'K');
      g.px(25, 14, 'G');
      g.rect(11, 5, 12, 1, 'G');                                  // 간판 띠
      // 공 두 개
      g.rect(18, 15, 2, 2, 'o'); g.px(19, 15, 'G');
      g.rect(9, 16, 2, 2, 'E');
      g.rect(6, 19, 23, 1, 'D');
      return g;
    }
    // 대형 마트 — 넓은 건물, 큰 간판, 자동문
    g.rect(3, 8, 29, 11, 'e');
    g.rect(2, 6, 31, 2, 'A');
    g.rect(5, 2, 24, 4, 'K');                                     // 간판 판
    g.rect(7, 3, 3, 2, 'G'); g.rect(12, 3, 3, 2, 'G');
    g.rect(17, 3, 3, 2, 'G'); g.rect(22, 3, 3, 2, 'G');           // 간판 글자 자리
    g.rect(5, 9, 25, 1, 'Q');
    g.rect(6, 11, 10, 6, 'O');
    g.rect(6, 11, 10, 1, 'v');
    g.rect(18, 11, 5, 6, 'v');                                    // 자동문
    g.vline(20, 11, 6, 'Q');
    g.rect(24, 11, 5, 6, 'O');
    g.rect(2, 19, 31, 1, 'D');
    return g;
  }

  function court(g, lv) {
    if (lv === 1) {
      // 작은 야외 농구장 — 철망, 골대 하나, 아스팔트 반 장
      pad(g, 4, 14, 26, 6, 'A', 'e');
      g.hline(5, 15, 24, 'Q');                    // 코트 라인
      g.hline(5, 18, 24, 'e');
      fence(g, 4, 10, 26);
      hoop(g, 27, 7, -1);
      g.rect(9, 16, 2, 2, 'o'); g.px(10, 16, 'G'); // 공
      g.rect(20, 17, 3, 1, 'E');                  // 수건
      return g;
    }
    if (lv === 2) {
      // 중형 농구장 — 양쪽 골대, 관중석 두 줄, 야간 조명
      pad(g, 2, 13, 30, 7, 'A', 'e');
      g.hline(3, 14, 28, 'Q');
      g.vline(17, 14, 6, 'Q');
      g.rect(14, 17, 6, 3, 'e'); g.rect(15, 17, 4, 3, 'A');   // 페인트 존
      fence(g, 2, 9, 30);
      hoop(g, 3, 6, 1);
      hoop(g, 30, 6, -1);
      stand(g, 11, 9, 12, 2, 77);
      g.rect(8, 16, 2, 2, 'o');
      return g;
    }
    // 홈구장 — 조명탑, 전광판, 양옆 관중석
    pad(g, 1, 12, 32, 8, 'A', 'e');
    g.hline(2, 13, 30, 'Q');
    g.vline(17, 13, 7, 'Q');
    g.rect(14, 16, 6, 4, 'e'); g.rect(15, 16, 4, 4, 'A');     // 페인트 존
    g.rect(13, 18, 8, 1, 'Q');
    // 조명탑 둘
    [2, 31].forEach(function (lx) {
      g.vline(lx, 2, 10, 'f');
      g.rect(lx - 1, 0, 3, 2, 'Q');
      g.px(lx, 2, 'G');
    });
    // 관중석 — 계단 두 줄씩
    stand(g, 3, 8, 9, 2, 12);
    stand(g, 22, 8, 9, 2, 34);
    // 전광판
    g.rect(13, 4, 9, 4, 'K');
    g.rect(14, 5, 3, 2, 'G');
    g.rect(18, 5, 3, 2, 'G');
    g.vline(17, 8, 4, 'f');
    hoop(g, 7, 7, 1);
    hoop(g, 27, 7, -1);
    g.rect(16, 15, 2, 2, 'o');                    // 공
    return g;
  }

  function field(g, lv) {
    if (lv === 1) {
      // 작은 풋살장 — 잔디 판, 골대 둘, 낮은 펜스
      pad(g, 4, 14, 26, 6, 'L', 'l');
      g.hline(4, 14, 26, 'l');
      g.frame(5, 15, 24, 4, 'Q');
      goal(g, 5, 18, 1);
      goal(g, 26, 18, -1);
      g.rect(16, 15, 1, 4, 'Q');
      fence(g, 4, 10, 26);
      g.rect(12, 16, 2, 1, 'Q');                  // 공
      return g;
    }
    if (lv === 2) {
      // 중형 축구장 — 라인, 골대, 관중석
      pad(g, 2, 13, 30, 7, 'L', 'l');
      g.frame(3, 14, 28, 5, 'Q');
      g.vline(17, 14, 5, 'Q');
      g.rect(14, 15, 6, 3, 'Q'); g.rect(15, 16, 4, 1, 'L');
      goal(g, 3, 17, 1);
      goal(g, 29, 17, -1);
      stand(g, 10, 9, 14, 2, 91);
      g.rect(8, 16, 2, 1, 'Q');
      return g;
    }
    // 홈 스타디움 — 조명, 전광판, 양옆 관중석
    pad(g, 1, 12, 32, 8, 'L', 'l');
    g.frame(2, 13, 30, 6, 'Q');
    g.vline(17, 13, 6, 'Q');
    g.rect(15, 14, 5, 4, 'Q'); g.rect(16, 15, 3, 2, 'L');
    goal(g, 2, 15, 1);
    goal(g, 30, 15, -1);
    stand(g, 3, 7, 10, 2, 55);
    stand(g, 21, 7, 10, 2, 66);
    [2, 31].forEach(function (lx) {
      g.vline(lx, 1, 11, 'f');
      g.rect(lx - 1, 0, 3, 2, 'Q');
      g.px(lx, 1, 'G');
    });
    g.rect(13, 3, 9, 3, 'K');
    g.rect(14, 4, 3, 1, 'G'); g.rect(18, 4, 3, 1, 'G');
    g.vline(17, 6, 6, 'f');
    return g;
  }

  function gym(g, lv) {
    if (lv === 1) {
      g.rect(9, 10, 16, 9, 'e');
      g.rect(8, 8, 18, 2, 'A');
      g.rect(10, 7, 14, 1, 'f');
      g.rect(13, 13, 4, 6, 'K');
      g.rect(10, 12, 2, 2, 'O'); g.rect(22, 12, 2, 2, 'O');
      g.rect(8, 19, 18, 1, 'D');
      return g;
    }
    if (lv === 2) {
      // 아치 지붕
      g.rect(7, 9, 20, 10, 'e');
      for (var i = 0; i < 6; i++) {
        g.rect(8 + i, 8 - Math.round(Math.sin(i / 5 * Math.PI / 2) * 3), 18 - i * 2, 1, 'A');
      }
      g.rect(7, 9, 20, 2, 'O');                    // 유리 띠
      g.rect(7, 9, 20, 1, 'v');
      g.vline(17, 10, 2, 'Q');
      g.rect(13, 14, 4, 5, 'K');
      g.rect(22, 13, 3, 2, 'G');
      g.rect(6, 19, 22, 1, 'D');
      return g;
    }
    // 종합 체육관 — 낮고 넓은 돔
    g.rect(3, 12, 28, 7, 'e');
    for (var j = 0; j < 6; j++) {
      var w = 22 - j * 3;
      g.rect(17 - Math.floor(w / 2), 11 - j, w, 1, j > 3 ? 'e' : 'A');
    }
    g.rect(3, 11, 28, 1, 'A');
    g.rect(4, 12, 26, 1, 'Q');
    g.rect(5, 13, 9, 5, 'O');
    g.rect(5, 13, 9, 1, 'v');
    g.rect(16, 14, 13, 4, 'O');
    g.rect(16, 14, 13, 1, 'v');
    for (var vx = 18; vx < 29; vx += 3) g.vline(vx, 14, 4, 'Q');
    g.rect(21, 15, 3, 3, 'K');
    g.rect(3, 19, 28, 1, 'D');
    return g;
  }

  function booth(g, lv) {
    if (lv === 1) {
      g.rect(11, 10, 12, 8, 'e');
      g.rect(10, 8, 14, 2, 'A');
      g.vline(24, 3, 7, 'f');                       // 안테나
      g.px(24, 2, 'G');
      g.rect(12, 12, 5, 3, 'O');
      g.rect(19, 12, 3, 6, 'K');
      g.px(12, 9, 'E');                             // LIVE 등
      g.rect(10, 19, 14, 1, 'D');
      return g;
    }
    if (lv === 2) {
      g.rect(8, 9, 18, 9, 'e');
      g.rect(7, 7, 20, 2, 'A');
      // 위성 접시
      g.rect(23, 2, 4, 3, 'Q');
      g.px(24, 5, 'f'); g.px(24, 6, 'f');
      g.px(26, 1, 'G');
      g.rect(10, 11, 7, 4, 'O');
      g.rect(19, 11, 5, 5, 'K');
      g.rect(9, 6, 5, 1, 'E');                      // LIVE 띠
      g.rect(15, 12, 2, 1, 'G');
      g.rect(7, 19, 20, 1, 'D');
      return g;
    }
    // VERSUS 스튜디오
    g.rect(4, 8, 26, 10, 'e');
    g.rect(3, 6, 28, 2, 'A');
    g.rect(2, 5, 30, 1, 'f');
    // 큰 접시 + 안테나
    g.rect(24, 1, 5, 3, 'Q');
    g.rect(25, 4, 1, 3, 'f');
    g.px(29, 0, 'G'); g.px(30, 1, 'G');
    // 유리벽
    g.rect(6, 10, 22, 6, 'O');
    for (var vx = 8; vx < 28; vx += 4) g.vline(vx, 10, 6, 'Q');
    g.rect(6, 10, 22, 1, 'v');
    // 간판
    g.rect(6, 7, 10, 2, 'E');
    g.px(6, 7, 'K'); g.px(15, 8, 'K');
    g.rect(17, 12, 6, 4, 'K');                      // 문
    g.rect(3, 19, 28, 1, 'D');
    return g;
  }

  /* 마당 — 텃밭 / 잔디마당 / 연못 정원 */
  function yardDraw(g, lv) {
    if (lv === 1) {
      pad(g, 5, 14, 24, 6, 'l', 'L');
      g.frame(6, 15, 22, 4, '4');
      for (var x = 8; x < 27; x += 3) {
        g.px(x, 16, 'L'); g.px(x, 17, 'L'); g.px(x + 1, 17, 't');
      }
      g.px(9, 13, 'f'); g.px(9, 14, 'f'); g.px(10, 14, 'e');   // 물조리개
      fence(g, 5, 10, 24);
      return g;
    }
    if (lv === 2) {
      pad(g, 3, 14, 28, 6, 'L', 'l');
      g.hline(4, 15, 26, 'l');
      // 돗자리
      g.rect(8, 16, 9, 3, 'Q'); g.rect(9, 17, 7, 1, 'F');
      // 파라솔
      g.vline(24, 8, 8, 'f');
      g.rect(20, 6, 9, 2, 'E'); g.rect(22, 5, 5, 1, 'E');
      g.px(20, 7, 'Q'); g.px(28, 7, 'Q');
      // 의자 두 개
      g.rect(14, 17, 2, 2, 'z'); g.rect(18, 17, 2, 2, 'z');
      fence(g, 3, 10, 28);
      return g;
    }
    pad(g, 2, 13, 30, 7, 'L', 'l');
    // 연못
    g.rect(9, 15, 14, 4, 'O');
    g.rect(10, 15, 12, 1, 'v');
    g.rect(12, 16, 3, 1, 'Q'); g.rect(17, 17, 2, 1, 'Q');
    g.px(11, 17, 't'); g.px(20, 16, 't');
    g.rect(8, 19, 16, 1, 'e');                                  // 돌
    // 등불 두 개
    [6, 27].forEach(function (lx) {
      g.vline(lx, 11, 4, 'f');
      g.rect(lx - 1, 9, 3, 2, 'G');
    });
    g.rect(25, 15, 4, 2, 'z');                                  // 벤치
    fence(g, 2, 9, 30);
    return g;
  }

  /* 응원석 — 깃발 / 북 / 서포터즈 스탠드 */
  function standDraw(g, lv) {
    if (lv === 1) {
      pad(g, 7, 14, 20, 6, 'A', 'e');
      g.rect(7, 15, 20, 1, 'Q');
      stand(g, 8, 11, 18, 1, 41);
      // 깃발
      [10, 16, 22].forEach(function (fx) {
        g.vline(fx, 7, 4, 'f');
        g.px(fx + 1, 7, 'E'); g.px(fx + 2, 7, 'E'); g.px(fx + 1, 8, 'E');
      });
      return g;
    }
    if (lv === 2) {
      pad(g, 4, 13, 26, 7, 'A', 'e');
      g.rect(4, 14, 26, 1, 'Q');
      stand(g, 5, 8, 24, 2, 52);
      // 북
      g.rect(15, 16, 5, 4, 'x'); g.hline(15, 16, 5, 'Q'); g.px(17, 17, 'Q');
      // 깃발 띠
      g.rect(4, 6, 26, 1, 'a');
      [6, 12, 18, 24].forEach(function (fx) { g.rect(fx, 6, 2, 1, 'E'); });
      return g;
    }
    pad(g, 2, 12, 30, 8, 'A', 'e');
    g.rect(2, 13, 30, 1, 'Q');
    stand(g, 3, 6, 28, 3, 63);
    // 지붕
    g.rect(1, 3, 32, 2, 'D');
    for (var rx = 3; rx < 32; rx += 3) g.px(rx, 2, 'A');
    // 서포터즈 깃발·현수막
    g.rect(5, 15, 9, 2, 'E'); g.rect(6, 15, 7, 1, 'Q');
    g.rect(20, 15, 9, 2, 'T'); g.rect(21, 15, 7, 1, 'l');
    return g;
  }

  /* 라운지 — 벤치 / 카페 / VIP */
  function loungeDraw(g, lv) {
    if (lv === 1) {
      pad(g, 8, 14, 18, 6, 'x', 'w');
      g.rect(9, 15, 16, 1, 'e');
      g.rect(10, 12, 6, 2, 'w'); g.rect(10, 11, 6, 1, 'z');   // 벤치
      g.vline(22, 8, 7, 'f');                                  // 파라솔
      g.rect(18, 6, 9, 2, 'T'); g.rect(20, 5, 5, 1, 'T');
      g.rect(18, 16, 3, 3, 'Q');                               // 테이블
      return g;
    }
    if (lv === 2) {
      // 카페 건물 + 테라스
      g.rect(6, 8, 22, 11, 'e');
      g.rect(5, 6, 24, 2, 'Q');
      for (var ax = 5; ax < 29; ax += 3) g.rect(ax, 6, 2, 2, 'E');   // 차양
      g.rect(8, 10, 8, 5, 'O'); g.rect(8, 10, 8, 1, 'v');
      g.rect(19, 10, 3, 4, 'G');                                // 전광판
      g.rect(23, 11, 3, 8, 'K');                                // 문
      g.rect(17, 15, 2, 1, 'z');
      g.rect(19, 16, 1, 2, 'f');
      g.rect(4, 19, 26, 1, 'D');
      return g;
    }
    // VIP — 유리 라운지
    g.rect(3, 7, 28, 12, 'e');
    g.rect(2, 5, 30, 2, 'A');
    g.rect(4, 8, 26, 7, 'O');
    for (var vx = 6; vx < 30; vx += 4) g.vline(vx, 8, 7, 'Q');
    g.rect(4, 8, 26, 1, 'v');
    g.px(8, 11, 'G'); g.px(14, 12, 'G'); g.px(20, 11, 'G');     // 사람·불빛
    g.rect(4, 15, 26, 4, 'Q');
    g.rect(8, 16, 8, 3, 'x'); g.rect(19, 16, 8, 3, 'x');        // 소파
    g.rect(3, 19, 28, 1, 'D');
    g.rect(12, 4, 8, 1, 'G');                                    // 간판
    return g;
  }

  /* 훈련장 — 철봉·트랙·웨이트가 보이는 훈련 시설 */
  function trainDraw(g) {
    pad(g, 2, 13, 30, 7, 'L', 'l');                          // 운동장 잔디
    g.hline(3, 16, 28, '5');                                 // 트랙
    g.hline(3, 17, 28, 'w');
    g.rect(4, 8, 12, 6, 'e');                                // 훈련관 건물
    g.rect(3, 6, 14, 2, 'A');
    g.rect(5, 9, 4, 3, 'O'); g.rect(5, 9, 4, 1, 'v');       // 창
    g.rect(11, 10, 3, 4, 'K');                               // 문
    // 철봉
    g.vline(20, 9, 6, 'f'); g.vline(25, 9, 6, 'f');
    g.hline(20, 9, 6, 'f');
    g.px(22, 11, 'A'); g.px(23, 11, 'A');
    // 웨이트(바+원판)
    g.rect(20, 16, 8, 1, 'A');
    g.rect(19, 15, 2, 3, 'H'); g.rect(27, 15, 2, 3, 'H');
    fence(g, 2, 12, 30);
    g.rect(2, 19, 30, 1, 'D');
    return g;
  }

  /* 트로피룸 — 유리장에 트로피와 컵 */
  function trophyDraw(g) {
    pad(g, 3, 14, 28, 6, 'x', 'w');                          // 마루
    g.rect(4, 5, 26, 10, 'e');                               // 방 벽
    g.rect(3, 3, 28, 2, 'A');                                // 지붕
    g.rect(4, 13, 26, 1, 'Q');
    // 유리장 + 트로피
    g.rect(7, 8, 8, 6, 'O');
    g.rect(7, 8, 8, 1, 'v');
    g.rect(9, 10, 4, 2, 'G'); g.px(10, 9, 'G'); g.px(11, 9, 'G');   // 금 트로피
    g.rect(10, 12, 2, 1, 'o');
    g.rect(17, 8, 10, 6, 'O');
    g.rect(17, 8, 10, 1, 'v');
    g.rect(19, 10, 2, 3, 'E'); g.rect(19, 10, 2, 1, 'r');   // 컵
    g.rect(22, 11, 3, 2, 'Q');                              // 은 트로피
    g.rect(22, 9, 1, 2, 'Q');
    g.px(24, 9, 'J');
    g.rect(4, 19, 26, 1, 'D');
    g.rect(6, 15, 22, 1, 'A');
    return g;
  }

  /* ── 꾸미기형 ───────────────────────────────────────────────
     수입도 배당도 없다. 마이타운을 꾸미는 값만 하는 작은 구조물들(34×20). */
  function parkDraw(g) {
    pad(g, 1, 13, 32, 7, 'L', 'l');                        // 잔디
    g.hline(2, 17, 30, '5');                               // 산책로
    g.hline(2, 18, 30, 'x');
    [[6, 11], [17, 9], [27, 11]].forEach(function (t) {    // 나무 세 그루
      var tx = t[0], ty = t[1];
      g.rect(tx, ty + 3, 2, 4, 'z');
      g.rect(tx - 2, ty + 1, 6, 2, 'l');
      g.rect(tx - 1, ty - 1, 4, 2, 'L');
      g.px(tx + 1, ty - 2, 'L');
      g.px(tx + 3, ty + 2, 't');
    });
    g.rect(10, 15, 5, 1, 'w'); g.rect(10, 16, 5, 1, 'z');  // 벤치
    g.px(10, 17, 'z'); g.px(14, 17, 'z');
    fence(g, 2, 12, 30);
    return g;
  }

  function fountainDraw(g) {
    pad(g, 4, 15, 26, 5, 'e', 'Q');                        // 돌바닥
    g.rect(8, 13, 18, 4, 'Q');                             // 수반
    g.rect(9, 12, 16, 2, 'e');
    g.rect(10, 14, 14, 2, 'O');                            // 물
    g.hline(10, 14, 14, 'v');
    g.px(12, 15, 'v'); g.px(21, 15, 'v');
    g.rect(16, 7, 2, 6, 'O');                              // 물줄기
    g.px(15, 8, 'v'); g.px(18, 8, 'v');
    g.px(15, 6, 'Q'); g.px(18, 6, 'Q');
    g.px(14, 9, 'v'); g.px(19, 9, 'v');
    g.px(13, 7, 'Q'); g.px(20, 7, 'Q');
    g.rect(11, 16, 3, 1, 'f'); g.rect(20, 16, 3, 1, 'f');  // 돌
    return g;
  }

  function lightDraw(g) {
    pad(g, 8, 16, 18, 4, 'A', 'e');                        // 받침
    g.rect(15, 16, 4, 2, 'z');                             // 기둥 밑동
    g.vline(16, 7, 10, 'f');
    g.vline(17, 7, 10, 'A');
    g.rect(11, 4, 12, 3, 'A');                             // 등 판
    g.rect(12, 5, 10, 1, 'G');
    g.px(12, 4, 'G'); g.px(23, 4, 'G');
    g.px(11, 3, 'o'); g.px(24, 3, 'o');                    // 번지는 빛
    g.px(13, 2, 'o'); g.px(22, 2, 'o');
    g.px(16, 2, 'o'); g.px(19, 2, 'o');
    g.px(9, 8, 'o'); g.px(26, 8, 'o');
    g.rect(10, 18, 14, 1, 'D');
    return g;
  }

  function flowerDraw(g) {
    pad(g, 3, 14, 28, 6, 'L', 'l');
    g.frame(5, 15, 24, 4, 'z');                            // 화단 울타리
    var cols = ['E', 'F', 'G', 'P', 'Q'];
    for (var i = 0; i < 10; i++) {
      var fx = 6 + (i * 2);
      g.px(fx, 17, 'L');
      g.px(fx, 16, cols[i % cols.length]);
      if (i % 3 === 0) g.px(fx + 1, 16, cols[(i + 2) % cols.length]);
    }
    g.rect(3, 19, 28, 1, 'D');
    fence(g, 3, 11, 28);
    return g;
  }

  function benchDraw(g) {
    pad(g, 7, 15, 20, 5, 'x', 'w');                        // 흙바닥
    g.rect(9, 12, 10, 1, 'w');                             // 등받이
    g.rect(9, 13, 10, 1, 'z');
    g.rect(9, 14, 10, 1, 'w');                             // 앉는 판
    g.rect(9, 15, 10, 1, 'z');
    g.vline(9, 15, 4, 'A'); g.vline(18, 15, 4, 'A');       // 다리
    g.vline(22, 9, 10, 'f');                               // 가로등
    g.rect(21, 7, 3, 2, 'G');
    g.px(20, 9, 'o'); g.px(24, 9, 'o'); g.px(22, 10, 'o');
    g.rect(8, 19, 18, 1, 'D');
    return g;
  }

  /* 동상 — 1억 달성 기념비. 공터 가운데에 세운다(34×20 격자, 바닥 정렬). */
  function monument(g) {
    g.rect(11, 17, 12, 2, 'e');            // 받침
    g.rect(12, 16, 10, 1, 'Q');
    g.rect(13, 13, 8, 3, 'A');             // 대좌
    g.rect(14, 14, 6, 1, 'Q');
    // 사람(동상)
    g.rect(15, 6, 4, 2, 'Q');              // 머리
    g.rect(15, 8, 4, 3, 'e');              // 몸
    g.px(14, 8, 'e'); g.px(19, 8, 'e');    // 팔
    g.rect(15, 11, 1, 2, 'e'); g.rect(18, 11, 1, 2, 'e');
    // 트로피를 든 손
    g.rect(19, 5, 2, 2, 'G');
    g.px(19, 7, 'o'); g.px(20, 7, 'o');
    // 빛
    g.px(12, 4, 'G'); g.px(22, 3, 'G'); g.px(13, 2, 'X'); g.px(21, 6, 'X');
    return g;
  }

  /* ── 실내(건물 안) ───────────────────────────────────────────
     건물 문을 열면 보이는 방 한 장. 종류별로 68×40 격자, 발끝이 바닥에 닿게 그린다.
     너무 자세히 그리지 않는다 — 한 장면이면 충분(사용자: '집 구경, 농구장 구경 정도'). */
  var ROOM_W = 68, ROOM_H = 40;

  function room(kind) {
    var g = new Grid(ROOM_W, ROOM_H, 'g');         // 벽
    var r = rng(kind === 'house' ? 3141 : kind === 'shop' ? 2718 : 1618);
    var FLOOR = 28;

    /* 바닥 */
    g.rect(0, FLOOR, ROOM_W, ROOM_H - FLOOR, 'h');
    g.hline(0, FLOOR, ROOM_W, 'A');
    for (var y = FLOOR + 2; y < ROOM_H; y++) {
      for (var x = 0; x < ROOM_W; x++) if (r() > .955) g.px(x, y, 'A');
    }

    if (kind === 'house') {
      /* 창문 + 커튼 */
      g.rect(6, 6, 14, 11, 'k'); g.rect(7, 7, 12, 9, 'u');
      g.px(13, 7, 'u'); g.vline(12, 6, 11, 'k'); g.hline(6, 11, 14, 'k');
      g.rect(4, 5, 2, 13, 'X'); g.rect(20, 5, 2, 13, 'X');
      /* 소파 */
      g.rect(40, 20, 20, 8, 'o'); g.rect(39, 18, 3, 10, 'o'); g.rect(58, 18, 3, 10, 'o');
      g.rect(41, 19, 18, 3, 'Y'); g.rect(41, 21, 8, 6, 'Y'); g.rect(51, 21, 8, 6, 'W');
      /* 러그 · 화분 */
      g.rect(20, 31, 18, 5, 'A'); g.rect(22, 30, 14, 4, 'o');
      g.rect(3, 24, 4, 4, 'o'); g.px(4, 23, 'L'); g.px(5, 22, 'L'); g.px(3, 22, 'l');
      /* 액자 */
      g.rect(26, 8, 10, 7, 'A'); g.rect(27, 9, 8, 5, 'u'); g.px(30, 12, 'G');
    } else if (kind === 'shop') {
      /* 카운터 */
      g.rect(4, 20, 30, 9, 'A'); g.rect(4, 19, 30, 2, 'Q');
      g.rect(8, 24, 6, 4, 'k'); g.rect(10, 25, 3, 2, 'G');
      g.rect(18, 24, 5, 3, 'X'); g.rect(26, 24, 6, 3, 'l');
      /* 진열장 */
      g.rect(40, 6, 24, 14, 'k');
      for (var sy = 8; sy < 19; sy += 4) {
        g.hline(41, sy, 22, 'A');
        for (var sx = 42; sx < 62; sx += 4) g.rect(sx, sy - 2, 2, 2, r() > .5 ? 'G' : 'Q');
      }
      /* 가격표 */
      g.rect(47, 3, 10, 3, 'Q'); g.px(49, 4, 'k'); g.px(51, 4, 'k'); g.px(53, 4, 'k');
    } else if (kind === 'court' || kind === 'gym') {
      /* 코트 바닥 */
      g.rect(0, FLOOR, ROOM_W, ROOM_H - FLOOR, 'o');
      g.hline(0, FLOOR, ROOM_W, 'Y'); g.hline(0, ROOM_H - 2, ROOM_W, 'Y');
      g.vline(33, FLOOR + 2, ROOM_H - FLOOR - 4, 'Y');
      g.hline(12, 32, 44, 'Y');
      /* 골대 */
      g.vline(60, 8, 20, 'e'); g.rect(55, 6, 7, 6, 'u'); g.rect(56, 7, 5, 2, 'k');
      g.hline(52, 13, 7, 'k'); g.px(53, 14, 'k'); g.px(57, 14, 'k');
      g.rect(52, 12, 8, 1, 'A'); g.px(51, 15, 'A'); g.px(60, 15, 'A');
      /* 관중석 */
      g.rect(0, 4, 26, 14, 'k');
      for (var cy = 6; cy < 17; cy += 3) for (var cx = 1; cx < 25; cx += 3) g.rect(cx, cy, 2, 2, r() > .5 ? 'm' : 'n');
    } else if (kind === 'field') {
      /* 잔디 + 골대 */
      g.rect(0, FLOOR, ROOM_W, ROOM_H - FLOOR, 'l');
      for (var gy = FLOOR; gy < ROOM_H; gy += 3) g.hline(0, gy, ROOM_W, 'L');
      g.hline(0, FLOOR, ROOM_W, 'L');
      g.rect(52, 14, 12, 8, 'k'); g.hline(52, 14, 12, 'Q');
      g.vline(56, 15, 0, 'Q'); g.vline(60, 15, 0, 'Q');
      g.rect(53, 15, 10, 6, 'g'); g.hline(53, 21, 10, 'Q');
      /* 공 */
      g.rect(30, 34, 3, 3, 'k'); g.px(31, 35, 'Q');
    } else {
      /* 기본 — 벤치와 화분이 있는 방 */
      g.rect(8, 20, 22, 6, 'A'); g.rect(8, 18, 3, 8, 'A'); g.rect(27, 18, 3, 8, 'A');
      g.rect(40, 8, 16, 12, 'u'); g.rect(41, 9, 14, 10, 'k');
      g.rect(50, 24, 6, 5, 'o'); g.px(52, 23, 'L'); g.px(53, 22, 'l');
    }

    /* 문(왼쪽 아래) — 나가는 곳 */
    g.rect(0, 12, 8, FLOOR - 12, 'o'); g.rect(1, 13, 6, FLOOR - 14, 'A');
    g.px(6, 22, 'G');

    return svg(g);
  }

  var DRAW = {
    house: house, shop: shop, court: court, field: field, gym: gym, booth: booth,
    yard: yardDraw, stand: standDraw, lounge: loungeDraw, train: trainDraw,
    park: parkDraw, fountain: fountainDraw, light: lightDraw, flower: flowerDraw, bench: benchDraw,
    trophy: trophyDraw
  };

  function monumentSprite() { var g = g0(); monument(g); return svg(g); }

  function sprite(id, level) {
    var fn = DRAW[id];
    if (!fn) return '';
    var g = g0();
    fn(g, Math.max(1, Math.min(3, Number(level) || 1)));
    return svg(g);
  }

  window.VERSUS_HOME_ART = {
    scene: scene,
    sprite: sprite,
    monument: monumentSprite,
    room: room,
    phaseOf: phaseOf,
    PHASES: ['morning', 'day', 'sunset', 'night'],
    VIEW: { w: VW, h: VH }
  };
})();
