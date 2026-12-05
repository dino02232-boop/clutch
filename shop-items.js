/* =============================================================
   VERSUS — 캐릭터 파츠 + 상점 아이템 정의 (한 곳에서 관리)
   -------------------------------------------------------------
   캐릭터는 외부 그림 파일 없이 인라인 SVG 픽셀(<path>)을 겹쳐 그린다.
   v8 도트 시안 그대로 16×32 논리 해상도 — 작은 아바타부터 상점 큰 미리보기까지
   같은 벡터를 키워 쓰므로 도트가 흐려지지 않는다.

   그리는 순서 (아래에서 위로)
     배경 → 등 장식(back: 망토·날개·오라) → 맨몸(피부·속옷)
     → 옷(body) → 신발 → 표정 → 헤어 → 모자 → 장신구(acc)

   좌표계 CHAR.W × CHAR.H (지금 16 × 32, viewBox "0 0 16 32")
   — 픽셀 크기는 CHAR 한 곳에서만 정한다. 36×52 도트 세트가 오면 이 값과
     파츠 문자맵만 바꾸면 화면(상점·홈·광장·정복자·슬립 썸네일)이 모두 따라온다.
     머리   0~13행 (정수리 1~7 · 얼굴 8~13)
     목     14행
     몸통   15~23행 (어깨 15 · 상의 15~19 · 아래옷 20~23)
     다리   24~29행 · 발 30~31행

   파츠 그림은 **char-parts.js**(생성 파일, versus-verify/dot/build_dot_parts.py)가
   파츠 id 별 16×32 픽셀 행 데이터로 담는다(색은 VERSUS_CHAR_PAL).
   여기서는 그 조각을 순서대로 이어 붙이기만 한다. 파츠를 새로 넣으려면
   ① char-parts.js 를 다시 생성하고
   ② 아래 PARTS 에 { id, slot, name, price, tier } 를 더하고
   ③ firestore.rules 의 슬롯별 id 목록·PAID_PRICES 를 같은 id/가격으로 고친다.
   (규칙은 서버에서 소유·가격을 다시 검사하므로 두 곳이 같아야 한다.)

   window.VERSUS_CHAR
     .slots            [{key,name}] 슬롯 (bg·hair·face·body·shoes·hat·acc·back)
     .parts            PARTS
     .partsOf(slot)    슬롯별 파츠
     .part(id)         id 로 찾기
     .freeIds          무료(기본) 파츠 id
     .DEFAULT          기본 착용 {bg,hair,face,body,shoes,hat,acc,back}
     .TIERS            등급 정의 { basic, normal, high, rare, legend }
     .tierOf(id)       파츠 등급 키
     .norm(char)       빠진 칸을 기본값으로 채운 char
     .svg(char, size)  <svg …> 문자열 (size = 높이 px)
     .html(char, size, cls, opt)  감싼 span 문자열 (opt={crop:'bust'} 면 머리·어깨만,
                                    opt={plain:true} 면 배경 파츠를 빼고 캐릭터만 — 지도 위 전신용)
   window.VERSUS_SHOP
     .DEFAULT_CHAR     기본 조합(저장 안 한 회원에게 보이는 캐릭터)
     .BOOST_MULT       배당 부스터 배율(2.0 — 합산 배당 두 배)
     .BOOST_RATE       부스터 값 = 베팅액 × 0.1 (10%)
     .BOOST_MIN        부스터 최소 값(1,000P)
     .SHIELD_RATIO     한폴낙 방지권 값 = 베팅액 × 1 (100%)
   ============================================================= */
(function () {
  'use strict';

  /* ── 캐릭터 픽셀 크기 — 여기 한 곳만 바꾸면 전 화면이 따라온다 ─────────
     36×52 도트 세트가 오면 W/H 만 고치고 파츠 문자맵(행 문자열)을 같은 형식으로 넣는다.
     렌더러(svg/html)는 이 값으로 viewBox·가로/세로 비율을 계산하므로 화면 코드는 그대로. */
  var CHAR = { Sculpt: false, W: 32, H: 64 };
  /* 벡터 파츠 데이터(char-parts.js)는 16×32 그대로다. 그리기 전에 가로·세로 2배로 늘려
     캔버스(32×64)에 맞춘다 — 화면에 보이는 모양은 예전과 같고, 시트에서 잘라 온
     비트맵 파츠만 1픽셀 단위의 세밀함을 얻는다. */
  var DOT_SCALE = 2;

  /* ── 등급 ─────────────────────────────────────────────────
     기본(무료) · 일반 · 고급 · 희귀 · 전설. 카드 테두리·배경으로 구분한다. */
  var TIERS = {
    basic:  { key: 'basic',  name: '기본' },
    normal: { key: 'normal', name: '일반' },
    high:   { key: 'high',   name: '고급' },
    rare:   { key: 'rare',   name: '희귀' },
    legend: { key: 'legend', name: '전설' }
  };

  /* ── 파츠 그림 (char-parts.js 가 생성) ─────────────────────
     PARTS_DOT[id] = { m: [[y, x0, "행문자열"], …], f: 같은 형식 | 'm' }
     16×32 논리 픽셀. 한 행에서 같은 색이 이어지는 칸은 <rect> 하나로 합쳐 그리고,
     shape-rendering="crispEdges" 로 키워도 칼같은 도트를 유지한다.
     같은 조합은 만든 문자열을 재사용하므로 아바타를 다시 그려도 파싱 비용이 없다. */
  var PARTS_DOT = (typeof window !== 'undefined' && window.VERSUS_CHAR_PARTS) || {};
  var PAL = (typeof window !== 'undefined' && window.VERSUS_CHAR_PAL) || {};

  /* 성별에 맞는 행 데이터. 여자 전용이 없으면(f:"m") 남자 그림을 쓴다. */
  var scaledRows = {};
  function partRows(id, g) {
    var e = PARTS_DOT[id];
    if (!e || !e.m) return null;
    var raw = (g === 'f' && e.f && e.f !== 'm') ? e.f : e.m;
    if (DOT_SCALE === 1) return raw;
    var k = id + '|' + g;
    if (scaledRows[k]) return scaledRows[k];
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var y = raw[i][0], x0 = raw[i][1], str = raw[i][2], wide = '';
      for (var j = 0; j < str.length; j++) wide += str.charAt(j) + str.charAt(j);
      out.push([y * DOT_SCALE, x0 * DOT_SCALE, wide]);
      out.push([y * DOT_SCALE + 1, x0 * DOT_SCALE, wide]);
    }
    scaledRows[k] = out;
    return out;
  }

  /* ── 시트 스프라이트(char-sprites.js 가 생성) ───────────────
     파츠 id → 스프라이트 이름. 스프라이트는 '캔버스 전체' PNG(32×64, 투명 배경)라
     위치 보정이 필요 없다. 여기 없는 파츠는 예전처럼 벡터로 그린다. */
  var SPRITES = (typeof window !== 'undefined' && window.VERSUS_CHAR_SPRITES) || {};
  var SPRITE_OF = {
    'core': { m: 'core-m', f: 'core-f' },
    'head': { m: 'head-base', f: 'head-base' },
    'hair-short': 'hair-01', 'hair-bald': 'head-base', 'hair-bob': 'hair-03',
    'hair-bun': 'hair-02', 'hair-spike': 'hair-06', 'hair-wave': 'hair-04',
    'hair-pony': 'hair-09', 'hair-star': 'hair-11',
    'hair-flame': 'hair-12', 'hair-braid': 'hair-13', 'hair-gold-wave': 'hair-14',
    'hair-shine': 'hair-15',
    'face-smile': 'face-01', 'face-cool': 'face-02', 'face-wink': 'face-03',
    'face-cat': 'face-06', 'face-star': 'face-09', 'face-gold': 'face-11',
    'face-dragon': 'face-15'
  };

  function spriteOf(id, g) {
    var m = SPRITE_OF[id];
    if (!m) return '';
    var name = (typeof m === 'string') ? m : (m[g] || m.m);
    var uri = SPRITES[name];
    if (!uri) return '';
    return '<image x="0" y="0" width="' + CHAR.W + '" height="' + CHAR.H +
      '" href="' + uri + '" class="char-spr" preserveAspectRatio="none"/>';
  }

  /* 파츠 한 칸 — 스프라이트가 있으면 그림, 없으면 벡터 */
  function partMarkup(id, g) {
    var sp = spriteOf(id, g);
    return sp || pathsOf(partRows(id, g));
  }
  function hasSprite(id, g) { return !!spriteOf(id, g); }

  /* 새 기본 몸통(32×52 시트)에 맞춘 벡터 옷 보정.
     몸통이 바지·부츠까지 그리고 있어서, 옛 옷 파츠는 '상의'로만 올린다.
       CLOTH_DY  : 옷을 아래로 옮기는 캔버스 픽셀(2 = 논리 1칸)
       CLOTH_CLIP: 이 캔버스 행 아래는 잘라 낸다(하의는 몸통 것을 쓴다) */
  var CLOTH_DY = 6, CLOTH_CLIP = 50;
  function clothMarkup(id, g) {
    var sp = spriteOf(id, g);
    if (sp) return sp;
    var rows = partRows(id, g);
    if (!rows) return '';
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var y = rows[i][0] * DOT_SCALE + CLOTH_DY;
      if (y < 0 || y >= CLOTH_CLIP) continue;
      out.push([y, rows[i][1] * DOT_SCALE, (function (s) {
        var w = ''; for (var k = 0; k < s.length; k++) w += s.charAt(k) + s.charAt(k); return w;
      })(rows[i][2])]);
    }
    return pathsOf(out);
  }

  /* 행 데이터 → 색깔별 <path> 목록.
     가로로 같은 색이 이어지면 한 칸, 세로로 같은 칸이 이어지면 높이를 늘려 합친 뒤
     같은 색은 path 하나로 묶는다 — 아바타 하나가 path 몇 개로 끝나 가볍다. */
  function pathsOf(rows) {
    if (!rows) return [];
    var byRow = [], y;
    for (y = 0; y < CHAR.H; y++) byRow[y] = null;
    for (var i = 0; i < rows.length; i++) {
      var ry = rows[i][0], x0 = rows[i][1], str = rows[i][2];
      var list = byRow[ry] || (byRow[ry] = []);
      var x = 0;
      while (x < str.length) {
        var ch = str.charAt(x), x1 = x + 1;
        while (x1 < str.length && str.charAt(x1) === ch) x1++;
        if (PAL[ch]) list.push([x0 + x, x1 - x, PAL[ch]]);
        x = x1;
      }
    }
    // 세로 병합
    var live = [], boxes = [];
    for (y = 0; y < CHAR.H; y++) {
      var runs = byRow[y] || [], seen = [], next = [];
      for (var j = 0; j < runs.length; j++) {
        var r = runs[j], hit = -1;
        for (var k = 0; k < live.length; k++) {
          if (!seen[k] && live[k][0] === r[0] && live[k][1] === r[1] && live[k][2] === r[2]) { hit = k; break; }
        }
        if (hit >= 0) { seen[hit] = true; live[hit][4] = y; next.push(live[hit]); }
        else next.push([r[0], r[1], r[2], y, y]);
      }
      for (var q2 = 0; q2 < live.length; q2++) if (!seen[q2]) boxes.push(live[q2]);
      live = next;
    }
    for (var m = 0; m < live.length; m++) boxes.push(live[m]);
    // 색깔별로 path 하나에 담는다(같은 파츠 안에서 칸끼리 겹치지 않는다)
    var order = [], byColor = {};
    for (var b = 0; b < boxes.length; b++) {
      var o = boxes[b], c = o[2];
      if (!byColor[c]) { byColor[c] = ''; order.push(c); }
      byColor[c] += 'M' + o[0] + ' ' + o[3] + 'h' + o[1] + 'v' + (o[4] - o[3] + 1) + 'h-' + o[1] + 'z';
    }
    return order.map(function (c) { return '<path fill="' + c + '" d="' + byColor[c] + '"/>'; }).join('');
  }

  /* 슬롯 정의 — 저장·규칙의 칸 순서와 같다. */
  var SLOTS = [
    { key: 'bg',    name: '배경' },
    { key: 'hair',  name: '머리' },
    { key: 'face',  name: '표정' },
    { key: 'body',  name: '옷' },
    { key: 'shoes', name: '신발' },
    { key: 'hat',   name: '모자' },
    { key: 'acc',   name: '장신구' },
    { key: 'back',  name: '등 장식' }
  ];

  /* 체형 — char.gender 에 담는다. 슬롯(파츠)과 달리 소유·구매 개념이 없고 언제든 바꾼다.
     기본값은 남자(m). 남자는 키를 아예 저장하지 않는다 — 그래서 기존 저장값(char 8칸)과
     이미 게시된 Firestore 규칙에서도 그대로 동작하고, 여자(f)만 9번째 키를 쓴다. */
  var GENDERS = [
    { key: 'm', name: '남자' },
    { key: 'f', name: '여자' }
  ];
  function genderOf(c) { return (c && c.gender === 'f') ? 'f' : 'm'; }

  var DEFAULT = {
    bg: 'bg-mint', hair: 'hair-short', face: 'face-smile', body: 'body-tee',
    shoes: 'shoes-sneak', hat: 'hat-none', acc: 'acc-none', back: 'back-none'
  };

  var byId = {};

  /* ── 파츠 목록 ──────────────────────────────────────────────
     price 0 = 기본(무료). 등급은 tier, 가격은 price 하나로 관리한다. */
  function P(id, slot, name, tier, price) {
    return { id: id, slot: slot, name: name, tier: tier, price: price };
  }

  var PARTS = [
    /* 배경 */
    P('bg-mint',     'bg',    '민트',        'basic',  0),
    P('bg-court',    'bg',    '코트',        'normal', 1000),
    P('bg-night',    'bg',    '밤하늘',      'high',   3000),
    P('bg-confetti', 'bg',    '축제',        'high',   4000),
    P('bg-sakura',   'bg',    '금빛 꽃잎',    'rare',   15000),
    P('bg-dragonfire', 'bg',  '흑룡 화염',    'legend', 80000),

    /* 머리 — 그림은 제미나이 시트(IMG_2565)에서 잘라 왔다. id·등급·가격은 그대로 두고
       이름만 그림에 맞췄다(전설 4종은 2026-12-05 추가: hair-flame 은 그대로 유지). */
    P('hair-short',  'hair',  '짧은 머리',   'basic',  0),
    P('hair-bald',   'hair',  '대머리',      'normal', 600),
    P('hair-bob',    'hair',  '흑발 단발',   'normal', 800),
    P('hair-bun',    'hair',  '은발',        'normal', 1200),
    P('hair-spike',  'hair',  '삐죽 머리',   'normal', 1500),
    P('hair-wave',   'hair',  '녹색 장발',   'high',   4500),
    P('hair-pony',   'hair',  '붉은 땋은 머리', 'high', 6000),
    P('hair-star',   'hair',  '불꽃 컬',     'rare',   20000),
    P('hair-flame',  'hair',  '불꽃 갈기',   'legend', 70000),
    P('hair-braid',  'hair',  '금발 땋은 머리', 'legend', 70000),
    P('hair-gold-wave', 'hair', '금발 웨이브', 'legend', 70000),
    P('hair-shine',  'hair',  '빛나는 대머리', 'legend', 70000),

    /* 표정 */
    P('face-smile',  'face',  '미소',        'basic',  0),
    P('face-cool',   'face',  '무표정',      'normal', 500),
    P('face-wink',   'face',  '윙크',        'normal', 1000),
    P('face-cat',    'face',  '수줍은 표정',  'normal', 1500),
    P('face-star',   'face',  '화난 표정',   'high',   5000),
    P('face-gold',   'face',  '노려보는 눈',  'rare',   15000),
    P('face-dragon', 'face',  '불꽃 표정',   'legend', 60000),

    /* 옷 */
    P('body-tee',    'body',  '흰 민소매',    'basic', 0),
    P('body-stripe', 'body',  '줄무늬 셔츠', 'normal', 1000),
    P('body-hoodie', 'body',  '회색 후디',   'normal', 1500),
    P('body-jersey', 'body',  'VERSUS 저지', 'high',   3000),
    P('body-school', 'body',  '교복',        'high',   3500),
    P('body-suit',   'body',  '정장',        'high',   5000),
    P('body-gala',   'body',  '금장 제복',    'rare',   25000),
    P('body-dragon', 'body',  '흑룡 세트',   'legend', 90000),
    P('body-gold',   'body',  '황금 갑옷',   'legend', 120000),

    /* 신발 */
    P('shoes-sneak', 'shoes', '흰 운동화',   'basic',  0),
    P('shoes-runner', 'shoes', '회색 러닝화', 'normal', 800),
    P('shoes-boots', 'shoes', '회색 부츠',   'normal', 1500),
    P('shoes-loafer', 'shoes', '블루 로퍼',  'high',   3000),
    P('shoes-wing',  'shoes', '날개 신발',   'rare',   15000),
    P('shoes-dragon', 'shoes', '흑룡 부츠',   'legend', 60000),

    /* 모자 */
    P('hat-none',    'hat',   '없음',        'basic',  0),
    P('hat-beanie',  'hat',   '비니',        'normal', 800),
    P('hat-cap',     'hat',   '야구모자',    'normal', 1000),
    P('hat-grad',    'hat',   '학사모',      'high',   3000),
    P('hat-crown',   'hat',   '왕관',        'rare',   15000),
    P('hat-horn',    'hat',   '용 뿔',       'rare',   25000),
    P('hat-dragoncrown', 'hat', '용왕관',     'legend', 90000),

    /* 장신구 */
    P('acc-none',    'acc',   '없음',        'basic',  0),
    P('acc-glasses', 'acc',   '둥근 안경',   'normal', 800),
    P('acc-sunglasses', 'acc', '선글라스',   'normal', 1200),
    P('acc-mask',    'acc',   '마스크',      'normal', 1200),
    P('acc-earring', 'acc',   '귀걸이',      'normal', 1500),
    P('acc-necklace', 'acc',  '목걸이',      'high',   3000),
    P('acc-bracelet', 'acc',  '팔찌',        'high',   3000),
    P('acc-headphone', 'acc', '헤드폰',      'high',   5000),
    P('acc-gem-earring', 'acc', '보석 귀걸이', 'rare', 15000),
    P('acc-sun',     'acc',   '태양 목걸이',  'legend', 60000),

    /* 등 장식 */
    P('back-none',   'back',  '없음',        'basic',  0),
    P('back-pack',   'back',  '배낭',        'normal', 1000),
    P('back-shoulder', 'back', '푸른 숄',    'high',   4000),
    P('back-cape',   'back',  '망토',        'rare',   15000),
    P('back-wings',  'back',  '천사 날개',   'rare',   20000),
    P('back-aura',   'back',  '발광 오라',   'rare',   30000),
    P('back-dragon', 'back',  '흑룡 날개',   'legend', 120000)
  ];

  PARTS.forEach(function (p) { byId[p.id] = p; });

  function part(id) { return byId[id] || null; }
  function partsOf(slot) { return PARTS.filter(function (p) { return p.slot === slot; }); }
  function tierOf(id) { var p = part(id); return p ? p.tier : 'basic'; }
  // 모르는 id(예전 저장값·삭제된 파츠)는 그 칸의 기본값으로 되돌린다.
  function norm(char) {
    var c = char && typeof char === 'object' ? char : {};
    var out = {};
    SLOTS.forEach(function (s) {
      var id = c[s.key];
      var p = part(id);
      out[s.key] = (p && p.slot === s.key) ? id : DEFAULT[s.key];
    });
    // 여자일 때만 키를 넣는다 — 남자는 8칸 그대로(기존 저장값·규칙과 호환).
    if (c.gender === 'f') out.gender = 'f';
    return out;
  }

  /* 화면(viewBox) — 전신 16×32, 상반신은 머리·어깨를 정사각으로 자른다. */
  function viewBox(crop) {
    if (crop !== 'bust') return '0 0 ' + CHAR.W + ' ' + CHAR.H;
    var bw = Math.round(CHAR.W * 0.75);
    return Math.round(CHAR.W * 0.125) + ' ' + Math.round(CHAR.W * 0.125) + ' ' + bw + ' ' + bw;
  }

  /* 조립 — 같은 조합은 한 번만 만든다(게시판 목록 20개 아바타가 같은 기본 조합). */
  var cache = {}, cacheN = 0;
  function layer(c, crop, plain) {
    var g = genderOf(c);
    var key = c.bg + '|' + c.back + '|' + c.body + '|' + c.shoes + '|' +
      c.face + '|' + c.hair + '|' + c.hat + '|' + c.acc + '|' + g + crop + (plain ? '|plain' : '');
    var hit = cache[key];
    if (hit !== undefined) return hit;
    // 아래에서 위로: 배경 → 등 장식 → 맨몸 → 옷 → 신발 → 표정 → 헤어 → 모자 → 장신구
    // (plain: 배경 파츠는 16×32 네모 판이라 지도 위에서는 뺀다 — 캐릭터만 서 있게)
    var out = (plain ? '' : pathsOf(partRows(c.bg, g))) +
      partMarkup(c.back, g) +
      partMarkup('core', g) +
      clothMarkup(c.body, g) +
      partMarkup(c.shoes, g) +
      // 벡터 표정은 헤어 밑(앞머리가 덮는다), 시트 표정 패치는 헤어 위(눈·입이 보여야 한다)
      (hasSprite(c.face, g) ? '' : partMarkup(c.face, g)) +
      partMarkup(c.hair, g) +
      (hasSprite(c.face, g) ? partMarkup(c.face, g) : '') +
      partMarkup(c.hat, g) +
      partMarkup(c.acc, g);
    if (cacheN > 400) { cache = {}; cacheN = 0; }   // 오래 켜 둔 탭 대비 상한
    cache[key] = out;
    cacheN++;
    return out;
  }

  function svg(char, size, opt) {
    opt = opt || {};
    var c = norm(char);
    var bust = opt.crop === 'bust';
    var h = Number(size) || (bust ? 96 : 160);
    var w = bust ? h : Math.round(h * CHAR.W / CHAR.H);   // 세로 h 를 주면 가로는 비율로
    return '<svg class="char-svg" viewBox="' + viewBox(opt.crop) + '" width="' + w + '" height="' + h + '" ' +
      'shape-rendering="crispEdges" preserveAspectRatio="xMidYMid meet" role="img" aria-label="VERSUS 캐릭터" focusable="false">' +
      layer(c, bust ? 'bust' : 'full', !!opt.plain) + '</svg>';
  }

  function html(char, size, cls, opt) {
    opt = opt || {};
    var h = Number(size) || 96;
    var bust = opt.crop === 'bust';
    var w = bust ? h : Math.round(h * CHAR.W / CHAR.H);
    return '<span class="avt' + (bust ? ' avt-bust' : ' avt-full') + (cls ? ' ' + cls : '') +
      '" style="width:' + w + 'px;height:' + h + 'px">' + svg(char, h, opt) + '</span>';
  }

  window.VERSUS_CHAR = {
    CHAR: CHAR,
    slots: SLOTS,
    parts: PARTS,
    partsOf: partsOf,
    part: part,
    genders: GENDERS,
    genderOf: genderOf,
    freeIds: PARTS.filter(function (p) { return !p.price; }).map(function (p) { return p.id; }),
    DEFAULT: DEFAULT,
    TIERS: TIERS,
    tierOf: tierOf,
    norm: norm,
    svg: svg,
    html: html
  };

  /* ── 베팅 아이템 설정 ──────────────────────────────────────
     두 아이템 모두 '미리 사 두는 재고'가 아니라 베팅할 때 함께 결제하고,
     값은 베팅액(stake)에 비례한다.
       🚀 배당 부스터   : 베팅액의 10%(최소 1,000P) → 그 베팅 합산 배당 ×2.0
       🛡 한폴낙 방지권 : 베팅액과 같은 금액(100%) → 조합 베팅이 한 경기만 틀려
                          낙첨이 되면 stake 전액 환불(정산 때 자동)
     값을 바꿀 때는 firestore.rules 의 boostFee·shieldFee 도 같이 바꿔야 한다. */
  window.VERSUS_SHOP = {
    DEFAULT_CHAR: DEFAULT,     // 저장 안 한 회원에게 보이는 기본 조합(위 DEFAULT 와 같은 객체)
    BOOST_ID: 'boost',
    BOOST_NAME: '🚀 배당 부스터',
    BOOST_RATE: 0.1,          // 베팅액의 10%
    BOOST_MIN: 1000,          // 최소 1,000P
    BOOST_MULT: 2.0,          // 합산 배당 ×2.0
    SHIELD_ID: 'shield',
    SHIELD_NAME: '🛡 한폴낙 방지권',
    SHIELD_RATIO: 1,          // 추가 결제 = 건 금액 × 1 (100%)
    SUPPORT_POINTS: 10000,    // 하루 지원금(규칙의 supportAt 조건과 같아야 함)
    SIGNUP_POINTS: 100000     // 가입 지급(규칙 validUserCreate 와 같아야 함)
  };

  /* ── 장비(옷) 보너스 ─────────────────────────────────────
     산도 확정: 장비는 **배당**과 **마이타운 하루 수익** 두 축만 올린다.
       옷(body)·장신구(acc) → 베팅 배당
       모자(hat)·신발(shoes)   → 마이타운 하루 수익
       배경·머리·표정·등 장식은 보너스 없음(꾸미기 전용)
     값은 등급에서 나오고(기본 0 · 일반 +0.2% · 고급 +0.4% · 희귀 +0.6% · 전설 +0.8%),
     칸마다 상한이 있다. 단위는 천분율(2 = +0.2%).
     ★ firestore.rules 의 gearIncome(모자·신발) 과 tools/settle_bets.py 의 GEAR_ODDS(옷·장신구),
       그리고 칸별 상한이 정확히 같아야 한다(서버가 이 값으로만 계산·검증한다). */
  var GEAR = {
    body:  { axis: 'odds',   cap: 8 },
    acc:   { axis: 'odds',   cap: 6 },
    hat:   { axis: 'income', cap: 8 },
    shoes: { axis: 'income', cap: 6 }
  };
  var TIER_BONUS = { basic: 0, normal: 2, high: 4, rare: 6, legend: 8 };

  /* 파츠 하나의 보너스(천분율) — 그 칸의 상한까지만 */
  function partBonus(id) {
    var p = part(id);
    if (!p) return 0;
    var g = GEAR[p.slot];
    if (!g) return 0;
    var v = TIER_BONUS[p.tier] || 0;
    return Math.min(g.cap, v);
  }
  function gearBonus(char) {
    var c = char && typeof char === 'object' ? char : {};
    var out = { odds: 0, income: 0 };
    Object.keys(GEAR).forEach(function (slot) {
      out[GEAR[slot].axis] += partBonus(c[slot]);
    });
    return out;
  }
  window.VERSUS_SHOP.GEAR = GEAR;
  window.VERSUS_SHOP.TIER_BONUS = TIER_BONUS;
  window.VERSUS_SHOP.partBonus = partBonus;
  window.VERSUS_SHOP.gearBonus = gearBonus;

  /* 아이템 값 — 부스터는 10%(최소 1,000), 방지권은 베팅액과 같은 금액.
     firestore.rules 의 boostFee·shieldFee 와 같은 계산이다. */
  window.VERSUS_SHOP.itemFees = function (stake, opt) {
    opt = opt || {};
    var s = Math.max(0, Number(stake) || 0);
    var boost = opt.boost ? Math.max(window.VERSUS_SHOP.BOOST_MIN, Math.round(s * window.VERSUS_SHOP.BOOST_RATE)) : 0;
    var shield = opt.shield ? Math.round(s * window.VERSUS_SHOP.SHIELD_RATIO) : 0;
    return { boost: boost, shield: shield, total: boost + shield };
  };

  /* 베팅 한 건에 실제로 나가는 포인트 — 슬립 표시와 제출이 같은 함수를 쓴다. */
  window.VERSUS_SHOP.betCost = function (stake, opt) {
    opt = opt || {};
    return Math.max(0, Number(stake) || 0) + window.VERSUS_SHOP.itemFees(stake, opt).total;
  };
})();
