/* =============================================================
   VERSUS — 캐릭터 파츠 + 상점 아이템 정의 (한 곳에서 관리)
   -------------------------------------------------------------
   캐릭터는 외부 그림 파일 없이 인라인 SVG 픽셀(<path>)을 겹쳐 그린다.
   v8 도트 시안 그대로 16×32 논리 해상도 — 작은 아바타부터 상점 큰 미리보기까지
   같은 벡터를 키워 쓰므로 도트가 흐려지지 않는다.

   그리는 순서 (아래에서 위로)
     배경 → 등 장식(back) → 몸(옷: body) → 신발 → 얼굴 → 헤어 → 모자 → 장신구(acc)
     (2026-12-05 2차: 옛 벡터 몸통 대신 시트 의복 스프라이트가 몸이 된다)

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
                                    opt 는 지금 crop 만 쓴다(배경 슬롯은 2026-12-05 제거))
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

  /* 상점 버전 — 2026-12-05 2차에서 옷·신발·모자·장신구·등 장비를 시트 스프라이트로
     전면 교체했다(1차의 옛 벡터 아이템은 목록에서 사라졌다). 저장된 보유 목록에서
     지금 목록에 없는 id(1차 아이템)는 없는 것으로 본다 — Firestore 문서는 그대로 두고
     읽을 때만 무시하므로 남의 기록을 지우지 않고도 새 상태로 넘어간다. */
  var SHOP_VERSION = 2;

  var SPRITE_OF = {
    /* 기본 몸(속옷) — 남/여 두 그림. 아무 옷도 안 입었을 때 이 몸이 보인다. */
    'body-none': { m: 'body-m', f: 'body-f' },

    'hair-short': 'hair-01', 'hair-braid-silver': 'hair-02', 'hair-messy': 'hair-03',
    'hair-green': 'hair-04', 'hair-green-bang': 'hair-05', 'hair-mane': 'hair-06',
    'hair-green-long': 'hair-07', 'hair-red-spike': 'hair-08', 'hair-brown-braid': 'hair-09',
    'hair-curl': 'hair-10', 'hair-lion': 'hair-11', 'hair-flame': 'hair-12',
    'hair-gold-long': 'hair-13', 'hair-gold-wave': 'hair-14', 'hair-shine': 'hair-15',

    'face-smile': 'face-01', 'face-neutral': 'face-02', 'face-cool': 'face-03',
    'face-calm': 'face-04', 'face-blush': 'face-05', 'face-smirk': 'face-06',
    'face-angry': 'face-07', 'face-sad': 'face-08', 'face-pout': 'face-09',
    'face-fury': 'face-10', 'face-surprise': 'face-11', 'face-grin': 'face-12',
    'face-gold': 'face-13', 'face-shock': 'face-14', 'face-dragon': 'face-15',

    'body-linen': 'cloth-01', 'body-grey': 'cloth-02', 'body-tan': 'cloth-03',
    'body-navy': 'cloth-04', 'body-cloak': 'cloth-05', 'body-silver': 'cloth-06',
    'body-leather': 'cloth-07', 'body-royal': 'cloth-08', 'body-hunter': 'cloth-09',
    'body-plate-gold': 'cloth-10', 'body-dark-plate': 'cloth-11', 'body-gold': 'cloth-12',

    'shoes-brown': 'shoe-01', 'shoes-dark': 'shoe-02', 'shoes-leather': 'shoe-03',
    'shoes-silver': 'shoe-04', 'shoes-wing-silver': 'shoe-05', 'shoes-wing-brown': 'shoe-06',
    'shoes-traveler': 'shoe-07', 'shoes-rough': 'shoe-08', 'shoes-flower': 'shoe-09',
    'shoes-plate': 'shoe-10', 'shoes-wing-gold': 'shoe-11', 'shoes-gold': 'shoe-12',

    'hat-beanie': 'hat-01', 'hat-cap': 'hat-02', 'hat-hunter': 'hat-03',
    'hat-beanie-red': 'hat-04', 'hat-witch': 'hat-05', 'hat-wizard': 'hat-06',
    'hat-wizard-grey': 'hat-07', 'hat-witch-green': 'hat-08', 'hat-wizard-purple': 'hat-09',
    'hat-horn': 'hat-10', 'hat-horn-gold': 'hat-11',

    'acc-ring': 'acc-01', 'acc-necklace': 'acc-02', 'acc-ruby': 'acc-03',
    'acc-sapphire': 'acc-04', 'acc-orb': 'acc-05',

    'back-pack': 'back-01', 'back-cape': 'back-02', 'back-quiver': 'back-03',
    'back-wings': 'back-04'
  };

  function spriteOf(id, g) {
    var m = SPRITE_OF[id];
    if (!m) return '';
    var name = (typeof m === 'string') ? m : (m[g] || m.m);
    // 스크립트 순서에 기대지 않고 그때그때 읽는다(char-sprites.js 가 나중에 와도 된다)
    var lib = (typeof window !== 'undefined' && window.VERSUS_CHAR_SPRITES) || SPRITES;
    var uri = lib[name];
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
  /* 배경 슬롯은 2026-12-05 에 없앴다(사용자: "배경 탭은 다 없애버려. 너무 헷갈려").
     저장값(char)에는 규칙(validChar)이 여덟 칸을 보므로 'bg' 키를 'bg-none' 으로만 남겨 두고
     화면·상점·렌더 어디에도 쓰지 않는다. 읽을 때는 늘 무시하고 배경 없이 그린다. */
  var BG_KEY = 'bg', BG_NONE = 'bg-none';
  var SLOTS = [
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
    hair: 'hair-short', face: 'face-smile', body: 'body-none',
    shoes: 'shoes-none', hat: 'hat-none', acc: 'acc-none', back: 'back-none'
  };

  var byId = {};

  /* ── 파츠 목록 ──────────────────────────────────────────────
     price 0 = 기본(무료). 등급은 tier, 가격은 price 하나로 관리한다.
     그림은 모두 제미나이 시트(IMG_2565)에서 잘라 온 스프라이트다 —
     옷·신발·모자·장신구·등 장비는 2026-12-05 2차에서 새로 넣었다. */
  function P(id, slot, name, tier, price) {
    return { id: id, slot: slot, name: name, tier: tier, price: price };
  }

  var PARTS = [
    /* 머리 — 시트 헤어 15칸(전설 4번째는 사용자가 만든 빛나는 대머리) */
    P('hair-short',  'hair',  '짧은 머리',   'basic',  0),
    P('hair-braid-silver', 'hair', '은발 땋은 머리', 'normal', 800),
    P('hair-messy',  'hair',  '헝클머리',    'normal', 1200),
    P('hair-green',  'hair',  '초록 짧은 머리', 'high', 4500),
    P('hair-green-bang', 'hair', '초록 앞머리', 'high', 5000),
    P('hair-mane',   'hair',  '갈기 머리',   'high',   5500),
    P('hair-green-long', 'hair', '초록 장발', 'high',  6000),
    P('hair-red-spike', 'hair', '붉은 스파이크', 'rare', 15000),
    P('hair-brown-braid', 'hair', '갈색 땋은 머리', 'rare', 18000),
    P('hair-curl',   'hair',  '곱슬 갈기',   'rare',   20000),
    P('hair-lion',   'hair',  '사자 갈기',   'rare',   22000),
    P('hair-flame',  'hair',  '불꽃 갈기',   'legend', 70000),
    P('hair-gold-long', 'hair', '금발 장발',  'legend', 70000),
    P('hair-gold-wave', 'hair', '금발 웨이브', 'legend', 70000),
    P('hair-shine',  'hair',  '빛나는 대머리', 'legend', 70000),

    /* 표정 — 시트 표정 15칸(얼굴 전체) */
    P('face-smile',  'face',  '미소',        'basic',  0),
    P('face-neutral', 'face', '무표정',      'normal', 500),
    P('face-cool',   'face',  '냉정',        'normal', 700),
    P('face-calm',   'face',  '차분',        'normal', 900),
    P('face-sad',    'face',  '시무룩',      'normal', 1200),
    P('face-blush',  'face',  '수줍음',      'high',   4500),
    P('face-smirk',  'face',  '썩소',        'high',   5000),
    P('face-pout',   'face',  '삐침',        'high',   5500),
    P('face-surprise', 'face', '놀람',       'high',   6000),
    P('face-angry',  'face',  '화남',        'rare',   15000),
    P('face-fury',   'face',  '격노',        'rare',   18000),
    P('face-grin',   'face',  '활짝 웃음',   'rare',   20000),
    P('face-gold',   'face',  '금빛 노려봄', 'legend', 60000),
    P('face-shock',  'face',  '경악',        'legend', 60000),
    P('face-dragon', 'face',  '불꽃 표정',   'legend', 60000),

    /* 옷 — 속옷(기본) + 시트 의복 12칸(몸통·팔·바지·부츠까지 한 장) */
    P('body-none',   'body',  '속옷',        'basic',  0),
    P('body-linen',  'body',  '리넨 튜닉',   'normal', 1000),
    P('body-grey',   'body',  '회색 튜닉',   'normal', 1000),
    P('body-tan',    'body',  '베이지 튜닉', 'normal', 1200),
    P('body-navy',   'body',  '남색 제복',   'high',   3000),
    P('body-cloak',  'body',  '초록 망토',   'high',   3500),
    P('body-silver', 'body',  '은빛 갑옷',   'high',   5000),
    P('body-leather', 'body', '가죽 조끼',   'rare',   15000),
    P('body-royal',  'body',  '왕실 예복',   'rare',   18000),
    P('body-hunter', 'body',  '사냥꾼 세트', 'rare',   22000),
    P('body-plate-gold', 'body', '금장 판금', 'legend', 90000),
    P('body-dark-plate', 'body', '흑철 갑옷', 'legend', 100000),
    P('body-gold',   'body',  '황금 갑옷',   'legend', 120000),

    /* 신발 — 맨발(기본) + 시트 신발 12칸 */
    P('shoes-none',  'shoes', '맨발',        'basic',  0),
    P('shoes-brown', 'shoes', '갈색 부츠',   'normal', 800),
    P('shoes-dark',  'shoes', '검은 부츠',   'normal', 800),
    P('shoes-leather', 'shoes', '가죽 신발', 'normal', 1000),
    P('shoes-silver', 'shoes', '은빛 각반',  'high',   3000),
    P('shoes-wing-silver', 'shoes', '은빛 날개 신발', 'high', 3000),
    P('shoes-wing-brown', 'shoes', '갈색 날개 신발', 'high', 3500),
    P('shoes-traveler', 'shoes', '여행자 부츠', 'rare', 15000),
    P('shoes-rough', 'shoes', '투박한 부츠', 'rare',   18000),
    P('shoes-flower', 'shoes', '꽃무늬 신발', 'rare',  22000),
    P('shoes-plate', 'shoes', '은빛 판금 부츠', 'rare', 28000),
    P('shoes-wing-gold', 'shoes', '황금 날개 신발', 'legend', 70000),
    P('shoes-gold',  'shoes', '황금 부츠',   'legend', 80000),

    /* 모자 */
    P('hat-none',    'hat',   '없음',        'basic',  0),
    P('hat-beanie',  'hat',   '회색 비니',   'normal', 800),
    P('hat-beanie-red', 'hat', '빨간 비니',  'normal', 900),
    P('hat-cap',     'hat',   '야구모자',    'normal', 1000),
    P('hat-hunter',  'hat',   '사냥모자',    'normal', 1200),
    P('hat-witch',   'hat',   '마녀 모자',   'high',   3000),
    P('hat-witch-green', 'hat', '초록 마녀 모자', 'high', 3200),
    P('hat-wizard',  'hat',   '마법사 모자', 'high',   3500),
    P('hat-wizard-grey', 'hat', '회색 마법사 모자', 'high', 4000),
    P('hat-wizard-purple', 'hat', '보라 마법사 모자', 'high', 4500),
    P('hat-horn',    'hat',   '뿔 투구',     'rare',   15000),
    P('hat-horn-gold', 'hat', '황금 뿔 투구', 'legend', 70000),

    /* 장신구 */
    P('acc-none',    'acc',   '없음',        'basic',  0),
    P('acc-ring',    'acc',   '구리 반지',   'normal', 800),
    P('acc-necklace', 'acc',  '은 목걸이',   'high',   3000),
    P('acc-ruby',    'acc',   '루비 목걸이', 'rare',   15000),
    P('acc-sapphire', 'acc',  '사파이어 반지', 'rare', 18000),
    P('acc-orb',     'acc',   '보랏빛 오브', 'legend', 60000),

    /* 등 장식 */
    P('back-none',   'back',  '없음',        'basic',  0),
    P('back-pack',   'back',  '배낭',        'normal', 1000),
    P('back-cape',   'back',  '초록 망토',   'high',   4000),
    P('back-quiver', 'back',  '화살통',      'rare',   15000),
    P('back-wings',  'back',  '날개',        'legend', 70000)
  ];

  PARTS.forEach(function (p) { byId[p.id] = p; });

  function part(id) { return byId[id] || null; }
  function partsOf(slot) { return PARTS.filter(function (p) { return p.slot === slot; }); }
  function tierOf(id) { var p = part(id); return p ? p.tier : 'basic'; }
  // 모르는 id(예전 저장값·삭제된 파츠)는 그 칸의 기본값으로 되돌린다.
  function norm(char) {
    var c = char && typeof char === 'object' ? char : {};
    var out = {};
    out[BG_KEY] = BG_NONE;      // 배경은 쓰지 않는다 — 저장 구조 호환용 빈 값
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
    // 2026-12-05 머리를 어깨 위로 올린 만큼 잘라 보는 위치도 올린다(모자 꼭대기까지 들어오게 y=0)
    return Math.round(CHAR.W * 0.125) + ' 0 ' + bw + ' ' + bw;
  }

  /* 조립 — 같은 조합은 한 번만 만든다(게시판 목록 20개 아바타가 같은 기본 조합). */
  var cache = {}, cacheN = 0;
  function layer(c, crop) {
    var g = genderOf(c);
    var key = c.back + '|' + c.body + '|' + c.shoes + '|' +
      c.face + '|' + c.hair + '|' + c.hat + '|' + c.acc + '|' + g + crop;
    var hit = cache[key];
    if (hit !== undefined) return hit;
    // 아래에서 위로: 배경 → 등 장식 → 맨몸 → 옷 → 신발 → 표정 → 헤어 → 모자 → 장신구
    // 아래에서 위로: 배경 → 등 장식 → 몸(옷) → 신발 → 얼굴 → 머리 → 모자 → 장신구
    // 시트 얼굴은 머리 전체(표정 포함)라 머리카락보다 먼저 깔고, 머리카락이 그 위에 앉는다.
    // 맨몸(속옷)은 옷을 입어도 늘 아래에 깔아 둔다 — 옷 스프라이트는 바지 끝(59행)까지만
    // 덮으므로, 이게 없으면 '옷 + 맨발'에서 발이 사라진다(2026-12-05).
    var base = (c.body === 'body-none') ? '' : partMarkup('body-none', g);
    var out = partMarkup(c.back, g) +
      base +
      partMarkup(c.body, g) +
      partMarkup(c.shoes, g) +
      partMarkup(c.face, g) +
      partMarkup(c.hair, g) +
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
      layer(c, bust ? 'bust' : 'full') + '</svg>';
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
    html: html,
    spriteOf: function (id, g) { return spriteOf(id, g); },
    SHOP_VERSION: SHOP_VERSION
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
