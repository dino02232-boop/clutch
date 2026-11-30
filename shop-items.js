/* =============================================================
   VERSUS — 캐릭터 파츠 + 상점 아이템 정의 (한 곳에서 관리)
   -------------------------------------------------------------
   캐릭터는 외부 그림 파일 없이 인라인 SVG 조각을 겹쳐 그린다.
   메이플스토리풍 SD 전신: 머리가 전체 키의 40% 넘게 차지하는 치비 비율.

   그리는 순서 (아래에서 위로)
     배경 → 등 장식(back: 망토·날개·오라) → 목·팔다리(피부) → 옷(body)
     → 손 → 신발 → 머리 → 표정 → 헤어 → 모자 → 장신구(acc: 안경·귀걸이·목걸이…)

   좌표계 120 × 160 (viewBox 0 0 120 160)
     머리  cx60 cy50 rx33 ry34      (16~84)
     목    54..66 × 74..90
     몸통  44..76 × 90..114
     팔    (46,96)→(39,118) / (74,96)→(81,118)   손 (38,121)·(82,121)
     다리  49..59 · 61..71 × 110..140
     신발  45..58 · 58..71 × 136..149
   → 머리 68 / 전체 140 ≈ 48% 가 머리인 SD 비율.

   파츠는 아래 PARTS 배열 하나로 정의한다. 새 파츠를 넣으려면
   ① PARTS 에 { id, slot, name, price, tier, draw() } 를 더하고
   ② firestore.rules 의슬롯별 id 목록·PAID_PRICES 를 같은 id/가격으로 고친다.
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
     .html(char, size, cls, opt)  감싼 span 문자열 (opt={crop:'bust'} 면 머리·어깨만)
   window.VERSUS_SHOP
     .DEFAULT_CHAR     기본 조합(저장 안 한 회원에게 보이는 캐릭터)
     .SHIELD_PRICE     한폴낙 방지권 가격(여기 한 곳에서 바꾼다)
     .BOOST_MULT       배당 부스터 배율(1.1)
     .BOOST_EXTRA      부스터 추가 결제 = 건 금액 × 1
   ============================================================= */
(function () {
  'use strict';

  var SKIN = '#F8D8C0', SKIN_SH = '#EBB89B', INK = '#2B2A34';

  /* ── 등급 ─────────────────────────────────────────────────
     기본(무료) · 일반 · 고급 · 희귀 · 전설. 카드 테두리·배경으로 구분한다. */
  var TIERS = {
    basic:  { key: 'basic',  name: '기본' },
    normal: { key: 'normal', name: '일반' },
    high:   { key: 'high',   name: '고급' },
    rare:   { key: 'rare',   name: '희귀' },
    legend: { key: 'legend', name: '전설' }
  };

  /* ── 몸 그리기 도우미 ─────────────────────────────────────── */

  var TORSO = 'M45 91 Q60 85 75 91 L76 113 Q60 118 44 113 Z';

  /* ── 체형 (남자 m / 여자 f) ──────────────────────────────
     여자 몸은 어깨를 좁히고 허리를 안으로 넣은 뒤 골반에서 다시 살짝 퍼진다.
       남자  어깨 30.0 → 밑단 32.0  (아래로 넓어지는 A라인)
       여자  어깨 26.4 · 허리 24.0 · 골반 26.8  (허리가 들어간 모래시계)
     얼굴·머리·키·신발은 두 체형이 완전히 같다 — 몸통·팔·다리만 다르다.
     g 를 넘기지 않는 기존 호출은 전부 남자(m)로 그린다(남자 화면 픽셀 변화 0). */
  var TORSO_F = 'M46.8 91 Q60 85.6 73.2 91 C74.6 96.4 73.4 100.6 71.4 104.4 ' +
    'C70.2 108.2 71.8 111 73.4 113.6 Q60 118.4 46.6 113.6 ' +
    'C48.2 111 49.8 108.2 48.6 104.4 C46.6 100.6 45.4 96.4 46.8 91 Z';

  function isF(g) { return g === 'f'; }
  function TF(g) { return isF(g) ? TORSO_F : TORSO; }
  /* 옷에 그려 넣는 무늬·깃·주름은 남자 좌표로 그려져 있다. 여자 몸에서는
     중심(60) 기준 0.885 배로 가로만 줄여 얹는다 — 선 두께와 높이는 그대로. */
  function ins(g, svg) {
    return isF(g) ? '<g transform="translate(60 0) scale(.885 1) translate(-60 0)">' + svg + '</g>' : svg;
  }

  // 목·다리·팔(피부). 옷을 입히기 전에 깔아 둔다.
  function base(g) {
    var f = isF(g);
    return '<rect x="' + (f ? 54.4 : 54) + '" y="74" width="' + (f ? 11.2 : 12) + '" height="18" rx="' + (f ? 4.8 : 5) + '" fill="' + SKIN_SH + '"/>' +
      '<rect x="' + (f ? 48.8 : 49) + '" y="110" width="' + (f ? 8.6 : 10) + '" height="30" rx="' + (f ? 4.3 : 5) + '" fill="' + SKIN + '"/>' +
      '<rect x="' + (f ? 62.6 : 61) + '" y="110" width="' + (f ? 8.6 : 10) + '" height="30" rx="' + (f ? 4.3 : 5) + '" fill="' + SKIN + '"/>' +
      '<path d="' + (f ? 'M46.6 96 L40.2 118' : 'M46 96 L39 118') + '" stroke="' + SKIN + '" stroke-width="' + (f ? 7.8 : 9) + '" stroke-linecap="round" fill="none"/>' +
      '<path d="' + (f ? 'M73.4 96 L79.8 118' : 'M74 96 L81 118') + '" stroke="' + SKIN + '" stroke-width="' + (f ? 7.8 : 9) + '" stroke-linecap="round" fill="none"/>';
  }
  function hands(g) {
    var f = isF(g);
    return '<circle cx="' + (f ? 39.4 : 38) + '" cy="' + (f ? 120.6 : 121) + '" r="' + (f ? 4 : 4.6) + '" fill="' + SKIN + '"/>' +
      '<circle cx="' + (f ? 80.6 : 82) + '" cy="' + (f ? 120.6 : 121) + '" r="' + (f ? 4 : 4.6) + '" fill="' + SKIN + '"/>';
  }
  // 바지(다리 + 허리). hip 색을 다르게 주면 벨트처럼 보인다.
  function legs(fill, hip, g) {
    var f = isF(g);
    return '<rect x="' + (f ? 46.6 : 46) + '" y="106" width="' + (f ? 26.8 : 28) + '" height="13" rx="5" fill="' + (hip || fill) + '"/>' +
      '<rect x="' + (f ? 47.8 : 47) + '" y="110" width="' + (f ? 10.6 : 12) + '" height="29" rx="' + (f ? 4.6 : 5) + '" fill="' + fill + '"/>' +
      '<rect x="' + (f ? 61.6 : 61) + '" y="110" width="' + (f ? 10.6 : 12) + '" height="29" rx="' + (f ? 4.6 : 5) + '" fill="' + fill + '"/>';
  }
  // 반바지·치마
  function shorts(fill, toY, g) {
    var f = isF(g);
    var y = toY || 126;
    return '<rect x="' + (f ? 46.6 : 46) + '" y="106" width="' + (f ? 26.8 : 28) + '" height="13" rx="5" fill="' + fill + '"/>' +
      '<rect x="' + (f ? 47.8 : 46) + '" y="114" width="' + (f ? 10.6 : 12) + '" height="' + (y - 114) + '" rx="4" fill="' + fill + '"/>' +
      '<rect x="' + (f ? 61.6 : 62) + '" y="114" width="' + (f ? 10.6 : 12) + '" height="' + (y - 114) + '" rx="4" fill="' + fill + '"/>';
  }
  function skirt(fill, edge, g) {
    var f = isF(g);
    return '<path d="' + (f ? 'M46.6 105 H73.4 L78.4 128.8 Q60 132.8 41.6 128.8 Z' : 'M45 105 H75 L81 129 Q60 133 39 129 Z') + '" fill="' + fill + '"/>' +
      (edge ? '<path d="' + (f ? 'M41.6 128.8 Q60 132.8 78.4 128.8' : 'M39 129 Q60 133 81 129') + '" fill="none" stroke="' + edge + '" stroke-width="2"/>' : '');
  }
  // 소매: 팔 좌표를 따라 굵은 선 하나. 길이를 줄이면 반소매.
  function sleeve(color, path, w) {
    return '<path d="' + path + '" stroke="' + color + '" stroke-width="' + (w || 10.5) +
      '" stroke-linecap="round" fill="none"/>';
  }
  function sleeves(color, w, short, g) {
    var f = isF(g);
    var L = f ? (short ? 'M47.4 95 L45 104' : 'M47.4 95 L40.8 116') : (short ? 'M46 95 L43 104' : 'M46 95 L40 116');
    var R = f ? (short ? 'M72.6 95 L75 104' : 'M72.6 95 L79.2 116') : (short ? 'M74 95 L77 104' : 'M74 95 L80 116');
    var ww = f ? (w ? w - 1.4 : 9.1) : w;
    return sleeve(color, L, ww) + sleeve(color, R, ww);
  }
  function shoe(fill, stroke, extra) {
    return '<rect x="44" y="135" width="14" height="14" rx="6" fill="' + fill + '"' +
        (stroke ? ' stroke="' + stroke + '" stroke-width="1.4"' : '') + '/>' +
      '<rect x="62" y="135" width="14" height="14" rx="6" fill="' + fill + '"' +
        (stroke ? ' stroke="' + stroke + '" stroke-width="1.4"' : '') + '/>' +
      (extra || '');
  }

  /* ── 배경 ─────────────────────────────────────────────────
     120 × 160 전체를 채운다. 캐릭터 뒤에 깔리므로 눈에 띄지 않게 은은하게. */
  var BG = {
    'bg-mint': function () {
      return '<rect width="120" height="160" fill="#E8F7F1"/>' +
        '<circle cx="60" cy="62" r="52" fill="#D6F0E2"/>' +
        '<circle cx="60" cy="62" r="52" fill="none" stroke="#BEE6D3" stroke-width="1.5"/>';
    },
    'bg-court': function () {
      return '<rect width="120" height="160" fill="#DCEBF8"/>' +
        '<path d="M0 118 H120" stroke="#FFFFFF" stroke-width="3"/>' +
        '<circle cx="60" cy="118" r="20" fill="none" stroke="#FFFFFF" stroke-width="3"/>' +
        '<path d="M60 118 V160" stroke="#FFFFFF" stroke-width="3"/>' +
        '<path d="M0 142 H26 M94 142 H120" stroke="#FFFFFF" stroke-width="3"/>';
    },
    'bg-night': function () {
      return '<rect width="120" height="160" fill="#1B2740"/>' +
        '<circle cx="94" cy="30" r="9" fill="#FFEAA7"/>' +
        '<circle cx="90" cy="27" r="9" fill="#1B2740"/>' +
        '<circle cx="26" cy="26" r="1.8" fill="#FFFFFF" opacity=".9"/>' +
        '<circle cx="44" cy="16" r="1.3" fill="#FFFFFF" opacity=".7"/>' +
        '<circle cx="20" cy="52" r="1.3" fill="#FFFFFF" opacity=".7"/>' +
        '<circle cx="98" cy="62" r="1.6" fill="#FFFFFF" opacity=".8"/>' +
        '<circle cx="14" cy="82" r="1.2" fill="#FFFFFF" opacity=".6"/>' +
        '<circle cx="104" cy="120" r="1.4" fill="#FFFFFF" opacity=".55"/>';
    },
    'bg-confetti': function () {
      var bit = function (x, y, c, r, o) {
        return '<rect x="' + x + '" y="' + y + '" width="9" height="4" rx="2" fill="' + c +
          '" transform="rotate(' + r + ' ' + (x + 4) + ' ' + (y + 2) + ')" opacity="' + (o || 1) + '"/>';
      };
      return '<rect width="120" height="160" fill="#FFF6DE"/>' +
        bit(14, 16, '#E0503A', 24) + bit(94, 28, '#0B7A54', -32) +
        bit(24, 132, '#2F6BD8', 52, .8) + bit(88, 140, '#E8A200', -18) +
        bit(98, 86, '#E0503A', 12, .7) + bit(10, 96, '#0B7A54', -44, .7) +
        '<circle cx="70" cy="12" r="3" fill="#0B7A54" opacity=".5"/>' +
        '<circle cx="16" cy="120" r="3" fill="#E0503A" opacity=".45"/>';
    },
    'bg-sakura': function () {
      var petal = function (x, y, r, o) {
        return '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')" opacity="' + (o || 1) + '">' +
          '<path d="M0 0 C5 -4 9 -1 8 3 C7 6 3 7 0 4 C-3 7 -7 6 -8 3 C-9 -1 -5 -4 0 0 Z" fill="#F7B7C8"/></g>';
      };
      return '<rect width="120" height="160" fill="#FDF0F4"/>' +
        '<path d="M0 22 Q30 6 60 20 Q92 34 120 16 V0 H0 Z" fill="#FCE1E9"/>' +
        petal(24, 30, 12) + petal(96, 46, -24, .9) + petal(34, 128, 40, .85) +
        petal(104, 116, -12, .8) + petal(66, 84, 70, .6) +
        '<circle cx="60" cy="58" r="48" fill="none" stroke="#F9D6E0" stroke-width="1.5"/>';
    }
  };

  /* ── 헤어 ─────────────────────────────────────────────────
     머리 위에 얹힌다. 앞머리는 이마를 덮고, 긴 머리는 어깨까지 내려온다. */
  var HAIR = {
    /* 무료 기본 머리 — 남자는 짧은 크롭, 여자는 턱선 단발(같은 파츠 id·같은 색).
       여자 컷은 귀와 볼 옆을 덮고 턱 높이에서 끝나는 단발이라 한눈에 여자로 읽힌다. */
    'hair-short': function (g) {
      if (g === 'f') {
        return '<path d="M25.6 65.4 C24.4 57.6 24.8 39.6 27.2 32.6 C31.2 20 44 13 60 13 ' +
          'C76 13 88.8 20 92.8 32.6 C95.2 39.6 95.6 57.6 94.4 65.4 C94 68.6 93.2 71.4 92 73.4 ' +
          'C90.2 72.4 88 71.8 86 71.8 C88.2 64.6 88.6 56.4 87.2 48.6 C85.8 41.4 81.4 36.6 75.2 35.2 ' +
          'C67.4 33.4 60 38.2 52 38.2 C43.2 38.2 36.4 41.6 32.8 48.6 C31.4 56.4 31.8 64.6 34 71.8 ' +
          'C32 71.8 29.8 72.4 28 73.4 C26.8 71.4 26 68.6 25.6 65.4 Z" fill="#2C2A35"/>' +
          '<path d="M35.4 33.2 C41.4 27.4 50.2 25 60 25.2 C69.8 25.4 78.4 28 84.4 33.6" fill="none" stroke="#454154" stroke-width="2.4" opacity=".85"/>';
      }
      return '<path d="M27 50 C25 24 40 14 60 14 C80 14 95 24 93 50 C91 38 86 32 76 31 C68 30 60 38 52 38 C42 38 32 42 27 50 Z" fill="#2C2A35"/>';
    },
    'hair-bob': function () {
      return '<path d="M26 54 C24 25 40 13 60 13 C80 13 96 25 94 54 C94 64 92 71 88 76 C90 60 88 46 82 38 C74 31 64 36 56 36 C46 36 36 42 32 54 C31 62 31 69 30 76 C25 70 26 61 26 54 Z" fill="#3B2A22"/>';
    },
    'hair-bun': function () {
      return '<circle cx="60" cy="12" r="10" fill="#3A2B4A"/>' +
        '<path d="M26 54 C24 25 40 14 60 14 C80 14 96 25 94 54 C91 40 85 33 75 32 C67 31 59 38 52 38 C42 38 32 43 27 54 Z" fill="#3A2B4A"/>';
    },
    'hair-spike': function () {
      return '<path d="M25 52 C23 34 34 18 48 16 L46 26 L58 14 L60 24 L72 15 L74 27 L86 20 C94 28 97 40 95 52 C90 40 84 34 74 33 C66 32 58 39 50 39 C40 39 31 44 25 52 Z" fill="#8A6320"/>';
    },
    'hair-wave': function () {
      return '<path d="M24 52 C26 36 26 104 32 122 C38 116 43 110 45 98 C41 80 40 64 42 52 Z" fill="#4A2E24"/>' +
        '<path d="M96 52 C94 36 94 104 88 122 C82 116 77 110 75 98 C79 80 80 64 78 52 Z" fill="#4A2E24"/>' +
        '<path d="M27 52 C27 24 42 14 60 14 C78 14 93 24 93 52 C87 36 76 31 66 35 C62 30 50 30 46 36 C37 34 30 41 27 52 Z" fill="#4A2E24"/>';
    },
    'hair-pony': function () {
      return '<path d="M88 40 C100 44 106 60 102 78 C96 66 91 58 84 52 Z" fill="#1F3B33"/>' +
        '<circle cx="88" cy="42" r="6" fill="#1F3B33"/>' +
        '<path d="M26 52 C25 24 41 14 60 14 C80 14 95 23 94 52 C91 38 85 32 76 31 C68 30 60 37 52 37 C42 37 31 42 26 52 Z" fill="#1F3B33"/>';
    },
    'hair-star': function () {
      return '<path d="M26 52 C25 24 41 13 60 13 C80 13 95 23 94 52 C91 38 85 32 76 31 C68 30 60 37 52 37 C42 37 31 42 26 52 Z" fill="#2A2350"/>' +
        '<path d="M26 52 C28 62 30 68 32 72 L36 58 Z" fill="#2A2350"/>' +
        '<path d="M94 52 C92 62 90 68 88 72 L84 58 Z" fill="#2A2350"/>' +
        '<g class="vs-spark" fill="#FFE9A8">' +
        '<path d="M38 24 l1.6 3.6 3.8 .4 -2.9 2.6 .9 3.8 -3.4 -2 -3.4 2 .9 -3.8 -2.9 -2.6 3.8 -.4 Z"/>' +
        '<path d="M70 18 l1.3 3 3.2 .3 -2.4 2.2 .7 3.2 -2.8 -1.7 -2.8 1.7 .7 -3.2 -2.4 -2.2 3.2 -.3 Z"/>' +
        '</g>';
    }
  };

  /* ── 표정 (눈·입) ─────────────────────────────────────────── */
  var EYE_L = 48, EYE_R = 72, EYE_Y = 55;

  function eyesOpen(iris) {
    return '<ellipse cx="' + EYE_L + '" cy="' + EYE_Y + '" rx="6.6" ry="8.4" fill="#FFFFFF"/>' +
      '<ellipse cx="' + EYE_L + '" cy="' + (EYE_Y + .6) + '" rx="5" ry="6.6" fill="' + (iris || INK) + '"/>' +
      '<circle cx="' + (EYE_L + 1.7) + '" cy="' + (EYE_Y - 2.6) + '" r="1.9" fill="#FFFFFF"/>' +
      '<ellipse cx="' + EYE_R + '" cy="' + EYE_Y + '" rx="6.6" ry="8.4" fill="#FFFFFF"/>' +
      '<ellipse cx="' + EYE_R + '" cy="' + (EYE_Y + .6) + '" rx="5" ry="6.6" fill="' + (iris || INK) + '"/>' +
      '<circle cx="' + (EYE_R + 1.7) + '" cy="' + (EYE_Y - 2.6) + '" r="1.9" fill="#FFFFFF"/>';
  }
  function blush() {
    return '<circle cx="34" cy="67" r="4.6" fill="#F5A79F" opacity=".55"/>' +
      '<circle cx="86" cy="67" r="4.6" fill="#F5A79F" opacity=".55"/>';
  }

  var FACE = {
    'face-smile': function () {
      return eyesOpen('#3A3140') + blush() +
        '<path d="M55 69 q5 5 10 0" stroke="#C4553F" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    },
    'face-cool': function () {
      return '<path d="M40 53 h16" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M64 53 h16" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<ellipse cx="' + EYE_L + '" cy="' + (EYE_Y + 1) + '" rx="4.6" ry="5" fill="#2B2A34"/>' +
        '<ellipse cx="' + EYE_R + '" cy="' + (EYE_Y + 1) + '" rx="4.6" ry="5" fill="#2B2A34"/>' +
        '<circle cx="' + (EYE_L + 1.4) + '" cy="' + (EYE_Y - 1) + '" r="1.5" fill="#FFFFFF"/>' +
        '<circle cx="' + (EYE_R + 1.4) + '" cy="' + (EYE_Y - 1) + '" r="1.5" fill="#FFFFFF"/>' +
        '<path d="M55 71 h10" stroke="#C4553F" stroke-width="2.2" stroke-linecap="round"/>';
    },
    'face-wink': function () {
      return eyesOpen('#3A3140') +
        '<path d="M41 55 q7 -7 14 0" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
        '<circle cx="' + EYE_L + '" cy="' + EYE_Y + '" r="0" fill="#fff"/>' +
        blush() +
        '<path d="M54 69 q6 6 12 0" stroke="#C4553F" stroke-width="2.2" fill="none" stroke-linecap="round"/>';
    },
    'face-cat': function () {
      return eyesOpen('#2F4E3F') +
        '<path d="M60 66.5 l-1.8 1.8 h3.6 Z" fill="#C4553F"/>' +
        '<path d="M53 70 q3.5 4.5 7 0 q3.5 4.5 7 0" stroke="#C4553F" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<path d="M26 62 l-8 -3 M26 68 l-8 3" stroke="#C9A38D" stroke-width="1.6" stroke-linecap="round"/>' +
        '<path d="M94 62 l8 -3 M94 68 l8 3" stroke="#C9A38D" stroke-width="1.6" stroke-linecap="round"/>' +
        blush();
    },
    'face-star': function () {
      var star = function (cx, cy, s) {
        var p = [];
        for (var i = 0; i < 10; i++) {
          var a = -Math.PI / 2 + i * Math.PI / 5;
          var r = i % 2 ? s * .45 : s;
          p.push((cx + Math.cos(a) * r).toFixed(1) + ' ' + (cy + Math.sin(a) * r).toFixed(1));
        }
        return '<polygon points="' + p.join(' ') + '" fill="#F2B01E"/>';
      };
      return star(EYE_L, EYE_Y, 9) + star(EYE_R, EYE_Y, 9) +
        '<path d="M55 70 q5 5 10 0" stroke="#C4553F" stroke-width="2.1" fill="none" stroke-linecap="round"/>' +
        '<circle class="vs-spark" cx="26" cy="44" r="2.4" fill="#FFD75E"/>';
    }
  };

  /* ── 옷 (상의 + 하의 한 벌) ───────────────────────────────── */
  var BODY = {
    'body-tee': function (g) {
      return legs('#4A6FA5', '#3F608F', g) +
        sleeves('#FFFFFF', 11, false, g) + sleeves('#FFFFFF', 11, false, g) +
        '<path d="' + TF(g) + '" fill="#FFFFFF" stroke="#DCE4EC" stroke-width="1.6"/>' +
        ins(g, '<path d="M54 89 q6 6 12 0" fill="none" stroke="#DCE4EC" stroke-width="1.6"/>' +
          '<path d="M46 104 q14 4 28 0" fill="none" stroke="#EDF2F7" stroke-width="1.4"/>');
    },
    'body-stripe': function (g) {
      return shorts('#3F4A5A', 122, g) +
        sleeves('#F7F9FB', 11, false, g) +
        '<path d="' + TF(g) + '" fill="#F7F9FB" stroke="#D5DFE8" stroke-width="1.6"/>' +
        ins(g, '<path d="M46 97 H74 M46 103 H74 M45 109 H75" stroke="#0B7A54" stroke-width="4"/>' +
          '<path d="M54 89 q6 5 12 0" fill="none" stroke="#D5DFE8" stroke-width="1.6"/>');
    },
    'body-hoodie': function (g) {
      return legs('#3B4A66', '#33415A', g) +
        sleeves('#11966A', 12, false, g) +
        '<path d="' + TF(g) + '" fill="#11966A"/>' +
        ins(g, '<path d="M45 91 q15 -12 30 0 q-5 9 -15 9 q-10 0 -15 -9 Z" fill="#0B7A54"/>' +
          '<path d="M53 98 v13 M67 98 v13" stroke="#EAF7F1" stroke-width="2" stroke-linecap="round"/>' +
          '<circle cx="53" cy="112" r="1.7" fill="#EAF7F1"/><circle cx="67" cy="112" r="1.7" fill="#EAF7F1"/>' +
          '<path d="M50 106 h20" stroke="#0B7A54" stroke-width="1.6"/>');
    },
    'body-jersey': function (g) {
      return shorts('#0B7A54', 122, g) +
        sleeves('#FFFFFF', 10, true, g) +
        '<path d="' + TF(g) + '" fill="#FFFFFF" stroke="#CEDAE2" stroke-width="1.6"/>' +
        ins(g, '<path d="M51 89 q9 9 18 0" fill="none" stroke="#0B7A54" stroke-width="3"/>' +
          '<path d="M45 91 C38 94 38 110 44 113" fill="none" stroke="#0B7A54" stroke-width="2.6"/>' +
          '<path d="M75 91 C82 94 82 110 76 113" fill="none" stroke="#0B7A54" stroke-width="2.6"/>' +
          '<text x="60" y="110" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="16" font-weight="800" fill="#0B7A54">77</text>');
    },
    'body-school': function (g) {
      return skirt('#455066', '#37404F', g) +
        sleeves('#2B3444', 11, false, g) +
        '<path d="' + TF(g) + '" fill="#2B3444"/>' +
        ins(g, '<path d="M52 90 L60 104 L68 90 Z" fill="#F7F9FB"/>' +
          '<path d="M57 89 h6 l-3 9 Z" fill="#D63B33"/>' +
          '<path d="M60 99 l-4 10 h8 Z" fill="#D63B33"/>' +
          '<path d="M46 92 L52 112" stroke="#1D2531" stroke-width="1.8"/>' +
          '<path d="M74 92 L68 112" stroke="#1D2531" stroke-width="1.8"/>' +
          '<circle cx="62" cy="106" r="1.5" fill="#C9A227"/>');
    },
    'body-suit': function (g) {
      return legs('#222B3A', '#1B2330', g) +
        sleeves('#2B3444', 11.5, false, g) +
        '<path d="' + TF(g) + '" fill="#2B3444"/>' +
        ins(g, '<path d="M52 90 L60 105 L68 90 Z" fill="#F7F9FB"/>' +
          '<path d="M57 89 l3 6 l3 -6 l-1 5 h-4 Z" fill="#0B7A54"/>' +
          '<path d="M60 96 l-3 11 h6 Z" fill="#0B7A54"/>' +
          '<path d="M46 92 L54 110 M74 92 L66 110" stroke="#1D2531" stroke-width="2"/>' +
          '<circle cx="60" cy="112" r="1.6" fill="#C9A227"/>');
    },
    'body-dragon': function (g) {
      return legs('#1A1B26', '#2A1620', g) +
        sleeves('#1A1B26', 12, false, g) +
        '<path d="' + TF(g) + '" fill="#1A1B26"/>' +
        ins(g, '<path d="M45 91 q15 -9 30 0 q-4 8 -15 8 q-11 0 -15 -8 Z" fill="#2A1620"/>' +
          '<path d="M47 96 L54 100 L47 104 M73 96 L66 100 L73 104" fill="none" stroke="#C0392B" stroke-width="2"/>' +
          '<path d="M50 106 L58 100 L62 108 L66 100 L72 106" fill="none" stroke="#C0392B" stroke-width="2"/>' +
          '<path d="M42 93 l-5 -7 l8 2 Z" fill="#C0392B"/>' +
          '<path d="M78 93 l5 -7 l-8 2 Z" fill="#C0392B"/>' +
          '<circle cx="60" cy="99" r="3.4" fill="#E0503A"/>' +
          '<circle class="vs-spark" cx="60" cy="99" r="5.6" fill="none" stroke="#E0503A" stroke-width="1.4"/>');
    },
    'body-gold': function (g) {
      var shine = '<g class="vs-spark" fill="#FFF6C9">' +
        '<path d="M30 72 l1.4 3.2 3.4 .4 -2.6 2.3 .8 3.4 -3 -1.8 -3 1.8 .8 -3.4 -2.6 -2.3 3.4 -.4 Z"/>' +
        '<path d="M90 84 l1.1 2.6 2.8 .3 -2.1 1.9 .6 2.8 -2.4 -1.5 -2.4 1.5 .6 -2.8 -2.1 -1.9 2.8 -.3 Z"/>' +
        '<path d="M66 132 l1 2.3 2.5 .3 -1.9 1.7 .6 2.5 -2.2 -1.3 -2.2 1.3 .6 -2.5 -1.9 -1.7 2.5 -.3 Z"/>' +
        '</g>';
      return legs('#C99A12', '#B08A0F', g) +
        sleeves('#E8B923', 12.5, false, g) +
        '<path d="' + TF(g) + '" fill="#E8B923" stroke="#B08A0F" stroke-width="1.6"/>' +
        ins(g, '<circle cx="45" cy="93" r="7" fill="#F2CE55" stroke="#B08A0F" stroke-width="1.4"/>' +
          '<circle cx="75" cy="93" r="7" fill="#F2CE55" stroke="#B08A0F" stroke-width="1.4"/>' +
          '<path d="M60 91 L66 99 L60 109 L54 99 Z" fill="#FFF2BC" stroke="#B08A0F" stroke-width="1.2"/>' +
          '<path d="M45 110 H75" stroke="#B08A0F" stroke-width="3"/>' +
          '<rect x="56" y="108" width="8" height="6" rx="1.6" fill="#8A6A08"/>' +
          '<path d="M48 116 h24" stroke="#F2CE55" stroke-width="2"/>') + shine;
    }
  };

  /* ── 신발 ─────────────────────────────────────────────────── */
  var SHOES = {
    'shoes-sneak': function () {
      return shoe('#FFFFFF', '#D6DEE7',
        '<path d="M45 145 H57 M63 145 H75" stroke="#D6DEE7" stroke-width="2"/>');
    },
    'shoes-runner': function () {
      return shoe('#E0503A', '#B23C2A',
        '<path d="M45 142 H57 M63 142 H75" stroke="#FFFFFF" stroke-width="2.2"/>');
    },
    'shoes-boots': function () {
      return '<rect x="45" y="128" width="13" height="21" rx="5" fill="#7A4B22"/>' +
        '<rect x="62" y="128" width="13" height="21" rx="5" fill="#7A4B22"/>' +
        '<rect x="44" y="141" width="15" height="8" rx="3" fill="#4E2F13"/>' +
        '<rect x="61" y="141" width="15" height="8" rx="3" fill="#4E2F13"/>' +
        '<path d="M46 135 H57 M63 135 H74" stroke="#C9A227" stroke-width="1.6"/>';
    },
    'shoes-loafer': function () {
      return shoe('#1F232B', '#0F1217',
        '<path d="M46 140 q4 3 8 0 M64 140 q4 3 8 0" fill="none" stroke="#4A515C" stroke-width="1.6"/>' +
        '<circle cx="49" cy="138" r="1.2" fill="#C9A227"/><circle cx="67" cy="138" r="1.2" fill="#C9A227"/>');
    },
    'shoes-wing': function () {
      return shoe('#F4F7FB', '#C9D6E4',
        '<path d="M43 138 q-9 -2 -12 -10 q9 1 12 6 Z" fill="#FFFFFF" stroke="#C9D6E4" stroke-width="1.2"/>' +
        '<path d="M77 138 q9 -2 12 -10 q-9 1 -12 6 Z" fill="#FFFFFF" stroke="#C9D6E4" stroke-width="1.2"/>' +
        '<path d="M45 145 H57 M63 145 H75" stroke="#B9D6F2" stroke-width="2"/>');
    }
  };

  /* ── 모자 ─────────────────────────────────────────────────── */
  var HAT = {
    'hat-none': function () { return ''; },
    'hat-beanie': function () {
      return '<path d="M28 38 C28 16 44 6 60 6 C76 6 92 16 92 38 Z" fill="#E0503A"/>' +
        '<rect x="26" y="33" width="68" height="9" rx="4.5" fill="#C23B28"/>' +
        '<path d="M34 20 q26 -12 52 0" fill="none" stroke="#F08C7C" stroke-width="2" opacity=".7"/>';
    },
    'hat-cap': function () {
      return '<path d="M30 34 C30 14 44 8 60 8 C76 8 90 14 90 34 Z" fill="#0B7A54"/>' +
        '<rect x="28" y="30" width="64" height="7" rx="3.5" fill="#096445"/>' +
        '<path d="M86 36 q14 1 14 8 q-10 2 -16 -3 Z" fill="#096445"/>' +
        '<circle cx="60" cy="12" r="2.4" fill="#EAF7F1"/>';
    },
    'hat-grad': function () {
      return '<path d="M60 8 L96 20 L60 32 L24 20 Z" fill="#2B3444"/>' +
        '<path d="M38 22 v12 c0 6 10 10 22 10 s22 -4 22 -10 V22 Z" fill="#3A4557"/>' +
        '<circle cx="60" cy="20" r="2.6" fill="#C9A227"/>' +
        '<path d="M96 20 v16" stroke="#C9A227" stroke-width="2"/>' +
        '<circle cx="96" cy="39" r="3.2" fill="#C9A227"/>';
    },
    'hat-crown': function () {
      return '<path d="M30 30 L34 12 L46 22 L60 6 L74 22 L86 12 L90 30 Z" fill="#F4C431" stroke="#C99A12" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<rect x="29" y="28" width="62" height="8" rx="3" fill="#E0A81A"/>' +
        '<circle cx="60" cy="18" r="3" fill="#E0503A"/>' +
        '<circle cx="42" cy="22" r="2.2" fill="#2F6BD8"/>' +
        '<circle cx="78" cy="22" r="2.2" fill="#2F6BD8"/>' +
        '<g class="vs-spark" fill="#FFF6C9"><circle cx="36" cy="10" r="1.8"/><circle cx="86" cy="8" r="1.6"/></g>';
    },
    'hat-horn': function () {
      return '<path d="M30 26 C22 14 20 6 24 2 C32 6 38 14 40 20 Z" fill="#2B2A35"/>' +
        '<path d="M90 26 C98 14 100 6 96 2 C88 6 82 14 80 20 Z" fill="#2B2A35"/>' +
        '<path d="M26 22 C22 16 21 10 23 7 C28 11 32 16 34 19 Z" fill="#E0503A"/>' +
        '<path d="M94 22 C98 16 99 10 97 7 C92 11 88 16 86 19 Z" fill="#E0503A"/>' +
        '<path d="M27 50 C26 26 41 16 60 16 C79 16 94 26 93 50 C88 36 82 31 74 30 C66 29 58 36 50 36 C40 36 31 41 27 50 Z" fill="#2B2A35" opacity=".92"/>';
    }
  };

  /* ── 장신구 (얼굴·몸에 붙는 것) ─────────────────────────────
     작은 아바타(16~26px)에서도 뭉개지지 않게 선 굵기·면적을 크게 잡는다. */
  var ACC = {
    'acc-none': function () { return ''; },
    'acc-glasses': function () {
      return '<g fill="rgba(255,255,255,.4)" stroke="' + INK + '" stroke-width="2.2">' +
        '<circle cx="' + EYE_L + '" cy="' + EYE_Y + '" r="9.5"/>' +
        '<circle cx="' + EYE_R + '" cy="' + EYE_Y + '" r="9.5"/>' +
        '<path d="M57.5 55 h5" fill="none"/><path d="M38.5 52 l-7 -2" fill="none"/><path d="M81.5 52 l7 -2" fill="none"/>' +
        '</g>';
    },
    'acc-sunglasses': function () {
      return '<g fill="#1F232B">' +
        '<rect x="38" y="48" width="20" height="14" rx="6"/>' +
        '<rect x="62" y="48" width="20" height="14" rx="6"/>' +
        '<path d="M58 53 h4" stroke="#1F232B" stroke-width="2.4"/>' +
        '<path d="M38 52 l-8 -2 M82 52 l8 -2" stroke="#1F232B" stroke-width="2.2"/>' +
        '</g>' +
        '<path d="M42 51 l6 0" stroke="#8FA0B5" stroke-width="1.6" opacity=".8"/>';
    },
    'acc-earring': function () {
      return '<circle cx="26" cy="62" r="4" fill="none" stroke="#E8C05A" stroke-width="1.8"/>' +
        '<circle cx="94" cy="62" r="4" fill="none" stroke="#E8C05A" stroke-width="1.8"/>' +
        '<circle cx="26" cy="69" r="2.2" fill="#F2CE55"/>' +
        '<circle cx="94" cy="69" r="2.2" fill="#F2CE55"/>';
    },
    'acc-gem-earring': function () {
      return '<circle cx="25" cy="61" r="4.4" fill="none" stroke="#E8C05A" stroke-width="2"/>' +
        '<circle cx="95" cy="61" r="4.4" fill="none" stroke="#E8C05A" stroke-width="2"/>' +
        '<path d="M25 66 l-3 5 l3 5 l3 -5 Z" fill="#2FB6A8"/>' +
        '<path d="M95 66 l-3 5 l3 5 l3 -5 Z" fill="#2FB6A8"/>' +
        '<circle class="vs-spark" cx="25" cy="71" r="1.6" fill="#DFFBF1"/>' +
        '<circle class="vs-spark" cx="95" cy="71" r="1.6" fill="#DFFBF1"/>';
    },
    'acc-mask': function () {
      return '<path d="M41 62 Q60 58 79 62 Q78 78 60 80 Q42 78 41 62 Z" fill="#FFFFFF" stroke="#D6DFE8" stroke-width="1.6"/>' +
        '<path d="M41 64 l-8 -3 M79 64 l8 -3" stroke="#D6DFE8" stroke-width="1.4"/>' +
        '<path d="M46 68 H74 M47 73 H73" stroke="#E5ECF3" stroke-width="1.4"/>';
    },
    'acc-necklace': function () {
      return '<path d="M50 84 Q60 94 70 84" fill="none" stroke="#E8C05A" stroke-width="1.8"/>' +
        '<circle cx="60" cy="95" r="3.4" fill="#2FB6A8" stroke="#E8C05A" stroke-width="1.4"/>' +
        '<circle cx="60" cy="93.6" r="1" fill="#DFFBF1"/>';
    },
    'acc-bracelet': function () {
      return '<path d="M34 114 q4 4 8 0" fill="none" stroke="#E8C05A" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M78 114 q4 4 8 0" fill="none" stroke="#E8C05A" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="38" cy="117" r="1.8" fill="#2FB6A8"/><circle cx="82" cy="117" r="1.8" fill="#2FB6A8"/>';
    },
    'acc-headphone': function () {
      return '<path d="M25 48 C25 20 43 10 60 10 C77 10 95 20 95 48" fill="none" stroke="#2B3444" stroke-width="4.5" stroke-linecap="round"/>' +
        '<rect x="18" y="46" width="12" height="18" rx="6" fill="#2B3444"/>' +
        '<rect x="90" y="46" width="12" height="18" rx="6" fill="#2B3444"/>' +
        '<rect x="20.5" y="49" width="7" height="12" rx="3.5" fill="#5C6879"/>' +
        '<rect x="92.5" y="49" width="7" height="12" rx="3.5" fill="#5C6879"/>';
    }
  };

  /* ── 등 장식 (몸 뒤에 깔리는 큰 장식) ─────────────────────── */
  var BACK = {
    'back-none': function () { return ''; },
    'back-cape': function () {
      return '<path d="M46 92 C36 108 28 132 32 152 L60 146 L88 152 C92 132 84 108 74 92 Z" fill="#B3261E"/>' +
        '<path d="M46 92 C40 110 36 132 38 148" fill="none" stroke="#8E1B14" stroke-width="2"/>' +
        '<path d="M74 92 C80 110 84 132 82 148" fill="none" stroke="#8E1B14" stroke-width="2"/>';
    },
    'back-wings': function () {
      return '<path d="M46 96 C28 82 12 88 8 104 C20 100 30 106 34 116 C38 106 44 100 48 100 Z" fill="#FFFFFF" stroke="#D5DEE8" stroke-width="1.6"/>' +
        '<path d="M74 96 C92 82 108 88 112 104 C100 100 90 106 86 116 C82 106 76 100 72 100 Z" fill="#FFFFFF" stroke="#D5DEE8" stroke-width="1.6"/>' +
        '<path d="M20 96 q10 4 16 12" fill="none" stroke="#E7EEF6" stroke-width="1.4"/>' +
        '<path d="M100 96 q-10 4 -16 12" fill="none" stroke="#E7EEF6" stroke-width="1.4"/>';
    },
    'back-aura': function () {
      return '<circle class="vs-spark" cx="60" cy="80" r="54" fill="none" stroke="#7CE0C0" stroke-width="2.5" opacity=".55"/>' +
        '<circle class="vs-spark" cx="60" cy="80" r="44" fill="none" stroke="#A6F0DC" stroke-width="1.5" opacity=".45"/>' +
        '<g class="vs-spark" fill="#DFFBF1">' +
        '<circle cx="16" cy="58" r="2.4"/><circle cx="104" cy="66" r="2"/><circle cx="26" cy="126" r="1.8"/>' +
        '<circle cx="96" cy="132" r="2.2"/><circle cx="60" cy="20" r="1.6"/>' +
        '</g>';
    }
  };

  /* ── 파츠 목록 ────────────────────────────────────────────── */
  // price 0 = 기본(무료). 등급은 tier, 가격은 price 하나로 관리한다.
  var PARTS = [
    { id: 'bg-mint',      slot: 'bg',    name: '민트',        tier: 'basic',  price: 0,      draw: BG['bg-mint'] },
    { id: 'bg-court',     slot: 'bg',    name: '코트',        tier: 'normal', price: 1000,   draw: BG['bg-court'] },
    { id: 'bg-night',     slot: 'bg',    name: '밤하늘',      tier: 'high',   price: 3000,   draw: BG['bg-night'] },
    { id: 'bg-confetti',  slot: 'bg',    name: '축제',        tier: 'high',   price: 4000,   draw: BG['bg-confetti'] },
    { id: 'bg-sakura',    slot: 'bg',    name: '벚꽃',        tier: 'rare',   price: 15000,  draw: BG['bg-sakura'] },

    { id: 'hair-short',   slot: 'hair',  name: '짧은 머리',   tier: 'basic',  price: 0,      draw: HAIR['hair-short'] },
    { id: 'hair-bob',     slot: 'hair',  name: '단발',        tier: 'normal', price: 800,    draw: HAIR['hair-bob'] },
    { id: 'hair-bun',     slot: 'hair',  name: '똥머리',      tier: 'normal', price: 1200,   draw: HAIR['hair-bun'] },
    { id: 'hair-spike',   slot: 'hair',  name: '삐죽 머리',   tier: 'normal', price: 1500,   draw: HAIR['hair-spike'] },
    { id: 'hair-wave',    slot: 'hair',  name: '긴 웨이브',   tier: 'high',   price: 4500,   draw: HAIR['hair-wave'] },
    { id: 'hair-pony',    slot: 'hair',  name: '포니테일',    tier: 'high',   price: 6000,   draw: HAIR['hair-pony'] },
    { id: 'hair-star',    slot: 'hair',  name: '별빛 머리',   tier: 'rare',   price: 20000,  draw: HAIR['hair-star'] },

    { id: 'face-smile',   slot: 'face',  name: '미소',        tier: 'basic',  price: 0,      draw: FACE['face-smile'] },
    { id: 'face-cool',    slot: 'face',  name: '무표정',      tier: 'normal', price: 500,    draw: FACE['face-cool'] },
    { id: 'face-wink',    slot: 'face',  name: '윙크',        tier: 'normal', price: 1000,   draw: FACE['face-wink'] },
    { id: 'face-cat',     slot: 'face',  name: '고양이',      tier: 'normal', price: 1500,   draw: FACE['face-cat'] },
    { id: 'face-star',    slot: 'face',  name: '별눈',        tier: 'high',   price: 5000,   draw: FACE['face-star'] },

    { id: 'body-tee',     slot: 'body',  name: '흰 티 + 청바지', tier: 'basic',  price: 0,     draw: BODY['body-tee'] },
    { id: 'body-stripe',  slot: 'body',  name: '줄무늬 셔츠', tier: 'normal', price: 1000,   draw: BODY['body-stripe'] },
    { id: 'body-hoodie',  slot: 'body',  name: '초록 후디',   tier: 'normal', price: 1500,   draw: BODY['body-hoodie'] },
    { id: 'body-jersey',  slot: 'body',  name: 'VERSUS 저지', tier: 'high',   price: 3000,   draw: BODY['body-jersey'] },
    { id: 'body-school',  slot: 'body',  name: '교복',        tier: 'high',   price: 3500,   draw: BODY['body-school'] },
    { id: 'body-suit',    slot: 'body',  name: '정장',        tier: 'high',   price: 5000,   draw: BODY['body-suit'] },
    { id: 'body-dragon',  slot: 'body',  name: '흑룡 세트',   tier: 'legend', price: 90000,  draw: BODY['body-dragon'] },
    { id: 'body-gold',    slot: 'body',  name: '황금 갑옷',   tier: 'legend', price: 120000, draw: BODY['body-gold'] },

    { id: 'shoes-sneak',  slot: 'shoes', name: '흰 운동화',   tier: 'basic',  price: 0,      draw: SHOES['shoes-sneak'] },
    { id: 'shoes-runner', slot: 'shoes', name: '빨간 러닝화', tier: 'normal', price: 800,    draw: SHOES['shoes-runner'] },
    { id: 'shoes-boots',  slot: 'shoes', name: '갈색 부츠',   tier: 'normal', price: 1500,   draw: SHOES['shoes-boots'] },
    { id: 'shoes-loafer', slot: 'shoes', name: '검정 로퍼',   tier: 'high',   price: 3000,   draw: SHOES['shoes-loafer'] },
    { id: 'shoes-wing',   slot: 'shoes', name: '날개 신발',   tier: 'rare',   price: 15000,  draw: SHOES['shoes-wing'] },

    { id: 'hat-none',     slot: 'hat',   name: '없음',        tier: 'basic',  price: 0,      draw: HAT['hat-none'] },
    { id: 'hat-beanie',   slot: 'hat',   name: '비니',        tier: 'normal', price: 800,    draw: HAT['hat-beanie'] },
    { id: 'hat-cap',      slot: 'hat',   name: '야구모자',    tier: 'normal', price: 1000,   draw: HAT['hat-cap'] },
    { id: 'hat-grad',     slot: 'hat',   name: '학사모',      tier: 'high',   price: 3000,   draw: HAT['hat-grad'] },
    { id: 'hat-crown',    slot: 'hat',   name: '왕관',        tier: 'rare',   price: 15000,  draw: HAT['hat-crown'] },
    { id: 'hat-horn',     slot: 'hat',   name: '용 뿔',       tier: 'rare',   price: 25000,  draw: HAT['hat-horn'] },

    { id: 'acc-none',     slot: 'acc',   name: '없음',        tier: 'basic',  price: 0,      draw: ACC['acc-none'] },
    { id: 'acc-glasses',  slot: 'acc',   name: '둥근 안경',   tier: 'normal', price: 800,    draw: ACC['acc-glasses'] },
    { id: 'acc-sunglasses', slot: 'acc', name: '선글라스',    tier: 'normal', price: 1200,   draw: ACC['acc-sunglasses'] },
    { id: 'acc-mask',     slot: 'acc',   name: '마스크',      tier: 'normal', price: 1200,   draw: ACC['acc-mask'] },
    { id: 'acc-earring',  slot: 'acc',   name: '귀걸이',      tier: 'normal', price: 1500,   draw: ACC['acc-earring'] },
    { id: 'acc-necklace', slot: 'acc',   name: '목걸이',      tier: 'high',   price: 3000,   draw: ACC['acc-necklace'] },
    { id: 'acc-bracelet', slot: 'acc',   name: '팔찌',        tier: 'high',   price: 3000,   draw: ACC['acc-bracelet'] },
    { id: 'acc-headphone', slot: 'acc',  name: '헤드폰',      tier: 'high',   price: 5000,   draw: ACC['acc-headphone'] },
    { id: 'acc-gem-earring', slot: 'acc', name: '보석 귀걸이', tier: 'rare',  price: 15000,  draw: ACC['acc-gem-earring'] },

    { id: 'back-none',    slot: 'back',  name: '없음',        tier: 'basic',  price: 0,      draw: BACK['back-none'] },
    { id: 'back-cape',    slot: 'back',  name: '망토',        tier: 'rare',   price: 15000,  draw: BACK['back-cape'] },
    { id: 'back-wings',   slot: 'back',  name: '천사 날개',   tier: 'rare',   price: 20000,  draw: BACK['back-wings'] },
    { id: 'back-aura',    slot: 'back',  name: '발광 오라',   tier: 'rare',   price: 30000,  draw: BACK['back-aura'] }
  ];

  var SLOTS = [
    { key: 'bg',    name: '배경' },
    { key: 'hair',  name: '헤어' },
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

  /* 화면(viewBox) — 전신은 120×160, 게시판용 상반신은 머리 근처를 정사각으로 자른다. */
  function viewBox(crop) {
    return crop === 'bust' ? '18 6 84 84' : '0 0 120 160';
  }

  function layer(c) {
    var g = genderOf(c);
    var out = '';
    out += BG[c.bg] ? BG[c.bg]() : BG[DEFAULT.bg]();
    out += BACK[c.back] ? BACK[c.back]() : '';
    out += base(g);
    out += BODY[c.body] ? BODY[c.body](g) : BODY[DEFAULT.body](g);
    out += hands(g);
    out += SHOES[c.shoes] ? SHOES[c.shoes]() : SHOES[DEFAULT.shoes]();
    // 머리
    out += '<ellipse cx="60" cy="50" rx="33" ry="34" fill="' + SKIN + '"/>' +
      '<circle cx="27" cy="52" r="5.6" fill="' + SKIN + '"/>' +
      '<circle cx="93" cy="52" r="5.6" fill="' + SKIN + '"/>' +
      '<path d="M60 84 Q76 80 86 62" fill="none" stroke="#EFC9AE" stroke-width="1.6" opacity=".55"/>';
    out += FACE[c.face] ? FACE[c.face]() : FACE[DEFAULT.face]();
    out += HAIR[c.hair] ? HAIR[c.hair](g) : HAIR[DEFAULT.hair](g);
    out += HAT[c.hat] ? HAT[c.hat]() : '';
    out += ACC[c.acc] ? ACC[c.acc]() : '';
    return out;
  }

  function svg(char, size, opt) {
    opt = opt || {};
    var c = norm(char);
    var bust = opt.crop === 'bust';
    var h = Number(size) || (bust ? 96 : 160);
    var w = bust ? h : Math.round(h * 0.75);
    return '<svg class="char-svg" viewBox="' + viewBox(opt.crop) + '" width="' + w + '" height="' + h + '" ' +
      'preserveAspectRatio="xMidYMid meet" role="img" aria-label="VERSUS 캐릭터" focusable="false">' +
      layer(c) + '</svg>';
  }

  function html(char, size, cls, opt) {
    opt = opt || {};
    var h = Number(size) || 96;
    var bust = opt.crop === 'bust';
    var w = bust ? h : Math.round(h * 0.75);
    return '<span class="avt' + (bust ? ' avt-bust' : ' avt-full') + (cls ? ' ' + cls : '') +
      '" style="width:' + w + 'px;height:' + h + 'px">' + svg(char, h, opt) + '</span>';
  }

  window.VERSUS_CHAR = {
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
     두 아이템 모두 '미리 사 두는 재고'가 아니라 베팅할 때 함께 결제한다.
       🚀 배당 부스터   : +1,000P 정액, 그 베팅 합산 배당 ×1.1
       🛡 한폴낙 방지권 : 건 금액(stake)과 같은 금액, 조합 베팅이 한 경기만
                          틀려 낙첨이 되면 stake 전액 환불(정산 때 자동)
     값을 바꿀 때는 firestore.rules 의 BOOST_PRICE 도 같이 바꿔야 한다(방지권은 배율이라 규칙이 stake 로 계산). */
  window.VERSUS_SHOP = {
    DEFAULT_CHAR: DEFAULT,     // 저장 안 한 회원에게 보이는 기본 조합(위 DEFAULT 와 같은 객체)
    BOOST_ID: 'boost',
    BOOST_NAME: '🚀 배당 부스터',
    BOOST_PRICE: 1000,        // 정액
    BOOST_MULT: 1.1,          // 합산 배당 ×1.1
    SHIELD_ID: 'shield',
    SHIELD_NAME: '🛡 한폴낙 방지권',
    SHIELD_RATIO: 1,          // 추가 결제 = 건 금액 × 1
    SUPPORT_POINTS: 10000     // 하루 지원금(규칙의 supportAt 조건과 같아야 함)
  };

  /* 베팅 한 건에 실제로 나가는 포인트 — 슬립 표시와 제출이 같은 함수를 쓴다. */
  window.VERSUS_SHOP.betCost = function (stake, opt) {
    opt = opt || {};
    var s = Math.max(0, Number(stake) || 0);
    var cost = s;
    if (opt.boost) cost += window.VERSUS_SHOP.BOOST_PRICE;
    if (opt.shield) cost += Math.round(s * window.VERSUS_SHOP.SHIELD_RATIO);
    return cost;
  };
})();
