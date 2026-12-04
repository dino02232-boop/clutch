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
  function svg(g) {
    var out = [];
    for (var y = 0; y < g.h; y++) {
      var x = 0;
      while (x < g.w) {
        var c = g.rows[y][x];
        if (c === '.') { x++; continue; }
        var n = 1;
        while (x + n < g.w && g.rows[y][x + n] === c) n++;
        var fill = PAL[c] || c;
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
     점선 판으로 얹는다. */
  var VW = 92, VH = 58;

  function scene() {
    var g = new Grid(VW, VH, 'M');   // 밤하늘
    var r = rng(20261204);

    /* 하늘 그라데이션 — 아래로 갈수록 조금 밝게. 딱 떨어지는 띠 대신
       두 색을 섞어 찍어(디더링) 부드럽게 넘어가게 한다. */
    function band(y0, y1, a, b) {
      for (var yy = y0; yy < y1; yy++) {
        var t = (yy - y0) / Math.max(1, y1 - y0 - 1);
        for (var xx = 0; xx < VW; xx++) {
          g.px(xx, yy, r() < t ? b : a);
        }
      }
    }
    band(10, 19, 'M', 'm');
    band(19, 27, 'm', 'n');

    /* 별 */
    for (var i = 0; i < 26; i++) {
      var sx = Math.floor(r() * VW), sy = Math.floor(r() * 18);
      g.px(sx, sy, r() > .82 ? 'Q' : 'e');
    }
    /* 달 — 동그란 픽셀 원에서 오른쪽 위를 하늘색으로 파먹는다 */
    var mx = 74, my = 9, mr = 4;
    for (var dy = -mr; dy <= mr; dy++) {
      for (var dx = -mr; dx <= mr; dx++) {
        if (dx * dx + dy * dy <= mr * mr) g.px(mx + dx, my + dy, 'Q');
      }
    }
    for (var dy2 = -mr; dy2 <= mr; dy2++) {
      for (var dx2 = -mr; dx2 <= mr; dx2++) {
        if ((dx2 + 2) * (dx2 + 2) + (dy2 + 2) * (dy2 + 2) <= mr * mr - 1) g.px(mx + dx2, my + dy2, 'n');
      }
    }
    g.px(mx - 2, my + 1, 'e'); g.px(mx - 3, my + 2, 'e');

    /* 먼 동네 실루엣 (지평선 위) */
    var BASE = 26;
    var far = [[2, 5, 7], [8, 4, 5], [13, 6, 9], [20, 3, 4], [24, 7, 6], [32, 4, 8],
               [37, 5, 5], [43, 8, 7], [52, 4, 6], [57, 6, 9], [64, 3, 4], [68, 5, 6],
               [75, 7, 5], [83, 4, 8], [88, 5, 5]];
    far.forEach(function (b) {
      var x = b[0], w = b[1], h = b[2];
      g.rect(x, BASE - h, w, h, 'm');
      // 창문 몇 개만 켜 둔다
      for (var wy = BASE - h + 1; wy < BASE - 1; wy += 2) {
        for (var wx = x + 1; wx < x + w - 1; wx += 2) {
          if (r() > .72) g.px(wx, wy, 'G');
        }
      }
    });
    g.hline(0, BASE, VW, 'M');

    /* 울타리 — 기둥과 두 줄 철선 */
    for (var fx = 1; fx < VW; fx += 9) {
      g.rect(fx, BASE - 4, 2, 5, 'z');
      g.px(fx, BASE - 5, 'z');
    }
    g.hline(0, BASE - 3, VW, 'a');
    g.hline(0, BASE - 1, VW, 'a');

    /* 흙바닥 */
    var GY = BASE + 1;
    g.rect(0, GY, VW, VH - GY, 'k');
    g.hline(0, GY, VW, 'A');
    g.hline(0, GY + 1, VW, 'h');
    // 흙 텍스처 — 성기게 찍어 도트 결을 준다
    for (var ty = GY + 2; ty < VH; ty++) {
      for (var tx = 0; tx < VW; tx++) {
        var v = r();
        if (v > .965) g.px(tx, ty, 'A');
        else if (v > .94) g.px(tx, ty, 'h');
      }
    }
    /* 흙길 — 살짝 밝은 띠 하나(가운데를 가로질러). 점선처럼 성기게 찍는다. */
    for (var px2 = 0; px2 < VW; px2++) {
      var py2 = 45 + Math.round(Math.sin(px2 / 11) * 1.2);
      if (px2 % 3) g.px(px2, py2, 'h');
      if (px2 % 4 === 0) g.px(px2, py2 + 1, 'A');
    }

    /* 잡초 — 몇 군데 뭉치 */
    [[3, 41], [17, 52], [30, 39], [48, 50], [66, 41], [80, 53], [88, 46], [58, 56]].forEach(function (w) {
      var wx = w[0], wy = w[1];
      g.px(wx, wy, 'l'); g.px(wx, wy - 1, 'L'); g.px(wx + 1, wy - 1, 'l');
      g.px(wx - 1, wy, 'l'); g.px(wx + 2, wy, 'l');
      if (r() > .5) g.px(wx + 1, wy - 2, 'L');
    });

    /* 가로등 — 왼쪽, 공터를 비춘다 */
    var lx = 10;
    g.vline(lx, 30, 16, 'f');
    g.hline(lx - 1, 29, 4, 'f');
    g.px(lx + 2, 30, 'f'); g.px(lx + 2, 31, 'o');
    g.rect(lx - 1, 25, 5, 4, 'A');
    g.rect(lx, 26, 3, 2, 'G');
    // 빛 번짐
    g.px(lx + 4, 27, 'o'); g.px(lx + 5, 28, 'o'); g.px(lx + 3, 29, 'o');
    g.px(lx + 6, 30, 'o'); g.px(lx + 5, 31, 'o');
    g.px(lx - 2, 27, 'o'); g.px(lx - 1, 28, 'o');
    g.hline(lx - 2, 33, 9, 'A');

    return svg(g);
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

  var DRAW = { house: house, shop: shop, court: court, field: field, gym: gym, booth: booth };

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
    VIEW: { w: VW, h: VH }
  };
})();
