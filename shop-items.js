/* =============================================================
   VERSUS — 캐릭터 파츠 + 상점 아이템 정의 (한 곳에서 관리)
   -------------------------------------------------------------
   캐릭터는 외부 그림 파일 없이 인라인 SVG 조각을 겹쳐 그린다.
     배경 → 목 → 옷(몸통) → 머리 → 표정 → 머리카락 → 액세서리
   파츠는 아래 PARTS 배열 하나로 정의한다. 새 파츠를 넣으려면
   ① PARTS 에 { id, slot, name, price, draw() } 를 더하고
   ② firestore.rules 의 partId 목록·ITEM_PRICES 에 같은 id/가격을 적는다.
   (규칙은 서버에서 소유·가격을 다시 검사하므로 두 곳이 같아야 한다.)

   window.VERSUS_CHAR
     .slots            [{key,name}] 순서대로 그리는 슬롯
     .parts            PARTS
     .partsOf(slot)    슬롯별 파츠
     .part(id)         id 로 찾기
     .freeIds          무료(기본) 파츠 id
     .DEFAULT          기본 착용 {bg,body,face,hair,acc}
     .norm(char)       빠진 칸을 기본값으로 채운 char
     .svg(char, size)  <svg …> 문자열
     .html(char, size, cls)  감싼 span 문자열
   window.VERSUS_SHOP
     .SHIELD_PRICE     한폴낙 방지권 가격(여기 한 곳에서 바꾼다)
     .BOOST_MULT       배당 부스터 배율(1.1)
     .BOOST_EXTRA      부스터 추가 결제 = 건 금액 × 1
   ============================================================= */
(function () {
  'use strict';

  var SKIN = '#F5D3BB', SKIN_SH = '#E7B99C';

  /* ── 파츠 그림 ──────────────────────────────────────────────
     모두 120×120 좌표계. 머리는 cx 60 · cy 60 · rx 26 · ry 27,
     눈은 (49,60)·(71,60), 입은 (60,70) 근처에 그린다. */

  var BG = {
    'bg-mint': function () {
      return '<rect width="120" height="120" fill="#E8F7F1"/>' +
        '<circle cx="60" cy="52" r="41" fill="#D2EFE1"/>' +
        '<circle cx="60" cy="52" r="41" fill="none" stroke="#BD E6D2" stroke-width="1.5"/>';
    },
    'bg-court': function () {
      return '<rect width="120" height="120" fill="#DCEBF8"/>' +
        '<path d="M0 84 H120" stroke="#FFFFFF" stroke-width="3"/>' +
        '<circle cx="60" cy="84" r="17" fill="none" stroke="#FFFFFF" stroke-width="3"/>' +
        '<path d="M60 84 V120" stroke="#FFFFFF" stroke-width="3"/>' +
        '<path d="M0 104 H22 M98 104 H120" stroke="#FFFFFF" stroke-width="3"/>';
    },
    'bg-night': function () {
      return '<rect width="120" height="120" fill="#1B2740"/>' +
        '<circle cx="94" cy="24" r="8" fill="#FFEAA7"/>' +
        '<circle cx="91" cy="22" r="8" fill="#1B2740"/>' +
        '<circle cx="26" cy="22" r="1.8" fill="#FFFFFF" opacity=".9"/>' +
        '<circle cx="44" cy="14" r="1.3" fill="#FFFFFF" opacity=".7"/>' +
        '<circle cx="22" cy="44" r="1.3" fill="#FFFFFF" opacity=".7"/>' +
        '<circle cx="98" cy="52" r="1.6" fill="#FFFFFF" opacity=".8"/>' +
        '<circle cx="14" cy="66" r="1.2" fill="#FFFFFF" opacity=".6"/>';
    },
    'bg-confetti': function () {
      return '<rect width="120" height="120" fill="#FFF6DE"/>' +
        '<rect x="18" y="18" width="9" height="4" rx="2" fill="#E0503A" transform="rotate(24 22 20)"/>' +
        '<rect x="94" y="30" width="9" height="4" rx="2" fill="#0B7A54" transform="rotate(-32 98 32)"/>' +
        '<rect x="30" y="74" width="9" height="4" rx="2" fill="#2F6BD8" transform="rotate(52 34 76)" opacity=".8"/>' +
        '<rect x="86" y="80" width="9" height="4" rx="2" fill="#E8A200" transform="rotate(-18 90 82)"/>' +
        '<circle cx="70" cy="16" r="3" fill="#0B7A54" opacity=".55"/>' +
        '<circle cx="16" cy="98" r="3" fill="#E0503A" opacity=".45"/>';
    }
  };

  /* 옷 — 목·몸통(어깨)만 그린다. 머리는 나중에 그 위에 얹힌다. */
  var BODY = {
    'body-tee': function () {
      return '<path d="M20 120 C22 104 34 95 60 95 C86 95 98 104 100 120 Z" fill="#FFFFFF" stroke="#D9E2E8" stroke-width="1.6"/>' +
        '<path d="M52 95 q8 9 16 0" fill="none" stroke="#D9E2E8" stroke-width="1.6"/>' +
        '<path d="M34 101 q3 8 3 14" fill="none" stroke="#E9EFF3" stroke-width="1.6"/>' +
        '<path d="M86 101 q-3 8 -3 14" fill="none" stroke="#E9EFF3" stroke-width="1.6"/>';
    },
    'body-hoodie': function () {
      return '<path d="M20 120 C22 104 34 95 60 95 C86 95 98 104 100 120 Z" fill="#11966A"/>' +
        '<path d="M42 95 q18 14 36 0 q-4 13 -18 13 q-14 0 -18 -13 Z" fill="#0B7A54"/>' +
        '<path d="M56 102 v13 M64 102 v13" stroke="#EAF7F1" stroke-width="2" stroke-linecap="round"/>' +
        '<circle cx="56" cy="116" r="1.6" fill="#EAF7F1"/><circle cx="64" cy="116" r="1.6" fill="#EAF7F1"/>';
    },
    'body-jersey': function () {
      return '<path d="M20 120 C22 104 34 95 60 95 C86 95 98 104 100 120 Z" fill="#FFFFFF" stroke="#CEDAE2" stroke-width="1.6"/>' +
        '<path d="M46 95 q6 7 14 7 q8 0 14 -7" fill="none" stroke="#0B7A54" stroke-width="3"/>' +
        '<path d="M20 120 C22 104 34 95 60 95 C86 95 98 104 100 120" fill="none" stroke="#0B7A54" stroke-width="3" stroke-linecap="round"/>' +
        '<text x="60" y="118" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="19" font-weight="800" fill="#0B7A54">77</text>';
    },
    'body-suit': function () {
      return '<path d="M20 120 C22 104 34 95 60 95 C86 95 98 104 100 120 Z" fill="#2B3444"/>' +
        '<path d="M50 95 L60 112 L70 95 Z" fill="#F7F9FB"/>' +
        '<path d="M57 99 L60 106 L63 99 Z" fill="#0B7A54"/>' +
        '<path d="M46 95 L54 108 L50 120" fill="none" stroke="#1D2531" stroke-width="2"/>' +
        '<path d="M74 95 L66 108 L70 120" fill="none" stroke="#1D2531" stroke-width="2"/>';
    },
    'body-stripe': function () {
      return '<path d="M20 120 C22 104 34 95 60 95 C86 95 98 104 100 120 Z" fill="#F6F8FA" stroke="#CFDAE2" stroke-width="1.6"/>' +
        '<path d="M35 101 H85" stroke="#0B7A54" stroke-width="4.5" opacity=".85"/>' +
        '<path d="M28 110 H92" stroke="#0B7A54" stroke-width="4.5" opacity=".85"/>' +
        '<path d="M22 119 H98" stroke="#0B7A54" stroke-width="4.5" opacity=".85"/>';
    }
  };

  var FACE = {
    'face-smile': function () {
      return '<path d="M44 60 q5 -5.5 10 0" stroke="#2C2A35" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M66 60 q5 -5.5 10 0" stroke="#2C2A35" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M55 70 q5 5 10 0" stroke="#C4553F" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<circle cx="40" cy="68" r="3.4" fill="#F5A79F" opacity=".5"/>' +
        '<circle cx="80" cy="68" r="3.4" fill="#F5A79F" opacity=".5"/>';
    },
    'face-cool': function () {
      return '<path d="M43 57 h12" stroke="#2C2A35" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M65 57 h12" stroke="#2C2A35" stroke-width="2.6" stroke-linecap="round"/>' +
        '<circle cx="49" cy="62.5" r="2.1" fill="#2C2A35"/>' +
        '<circle cx="71" cy="62.5" r="2.1" fill="#2C2A35"/>' +
        '<path d="M55 71 h10" stroke="#C4553F" stroke-width="2.2" stroke-linecap="round"/>';
    },
    'face-wink': function () {
      return '<circle cx="49" cy="60" r="2.7" fill="#2C2A35"/>' +
        '<path d="M66 61 q5 -5.5 10 0" stroke="#2C2A35" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M54 70 q6 6 12 0" stroke="#C4553F" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<circle cx="80" cy="68" r="3.4" fill="#F5A79F" opacity=".55"/>';
    },
    'face-star': function () {
      var star = function (cx, cy) {
        return '<path d="M' + cx + ' ' + (cy - 6) + ' l1.9 4.2 4.6 .5 -3.4 3.1 1 4.5 -4.1 -2.4 -4.1 2.4 1 -4.5 -3.4 -3.1 4.6 -.5 Z" fill="#E8A200"/>';
      };
      return star(49, 60) + star(71, 60) +
        '<path d="M56 71 q4 4 8 0" stroke="#C4553F" stroke-width="2.1" fill="none" stroke-linecap="round"/>';
    },
    'face-cat': function () {
      return '<path d="M44 62 l3.5 -5.5 3.5 5.5" stroke="#2C2A35" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M66 62 l3.5 -5.5 3.5 5.5" stroke="#2C2A35" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<path d="M60 67.5 l-1.6 1.6 h3.2 Z" fill="#C4553F"/>' +
        '<path d="M54.5 70 q2.75 4 5.5 0 q2.75 4 5.5 0" stroke="#C4553F" stroke-width="2" fill="none" stroke-linecap="round"/>' +
        '<circle cx="39" cy="67" r="3.2" fill="#F5A79F" opacity=".5"/>' +
        '<circle cx="81" cy="67" r="3.2" fill="#F5A79F" opacity=".5"/>';
    }
  };

  var HAIR = {
    'hair-short': function () {
      return '<path d="M34 58 C34 32 46 26 60 26 C74 26 86 32 86 58 C82 46 74 42 66 45 C62 40 50 40 46 46 C39 44 36 50 34 58 Z" fill="#2C2A35"/>';
    },
    'hair-bun': function () {
      return '<circle cx="60" cy="23" r="10" fill="#3A2B4A"/>' +
        '<path d="M34 58 C34 32 46 26 60 26 C74 26 86 32 86 58 C82 46 74 43 66 46 C62 41 50 41 46 47 C39 45 36 51 34 58 Z" fill="#3A2B4A"/>';
    },
    'hair-wave': function () {
      return '<path d="M34 54 C28 66 28 84 33 100 C37 95 41 91 43 83 C40 70 39 62 40 54 Z" fill="#4A2E24"/>' +
        '<path d="M86 54 C92 66 92 84 87 100 C83 95 79 91 77 83 C80 70 81 62 80 54 Z" fill="#4A2E24"/>' +
        '<path d="M34 58 C34 32 46 26 60 26 C74 26 86 32 86 58 C81 45 73 41 65 45 C61 39 49 39 45 46 C38 45 35 51 34 58 Z" fill="#4A2E24"/>';
    },
    'hair-spike': function () {
      return '<path d="M32 58 C30 40 42 24 60 24 C78 24 90 40 88 58 L82 45 L76 56 L70 43 L60 52 L50 43 L44 56 L38 45 Z" fill="#8A6320"/>';
    },
    'hair-pony': function () {
      return '<path d="M84 42 C95 45 101 57 98 72 C93 63 89 57 83 53 Z" fill="#1F3B33"/>' +
        '<circle cx="85" cy="44" r="5.5" fill="#1F3B33"/>' +
        '<path d="M34 58 C34 32 46 26 60 26 C74 26 86 32 86 58 C82 46 74 42 66 45 C62 40 50 40 46 46 C39 44 36 50 34 58 Z" fill="#1F3B33"/>';
    }
  };

  var ACC = {
    'acc-none': function () { return ''; },
    'acc-glasses': function () {
      return '<g fill="rgba(255,255,255,.45)" stroke="#2C2A35" stroke-width="2.2">' +
        '<circle cx="49" cy="60" r="8.5"/><circle cx="71" cy="60" r="8.5"/>' +
        '<path d="M57.5 60 h5" fill="none"/><path d="M40.5 57 l-6 -2" fill="none"/><path d="M79.5 57 l6 -2" fill="none"/>' +
        '</g>';
    },
    'acc-band': function () {
      return '<g transform="rotate(-4 60 39)">' +
        '<rect x="33" y="35" width="54" height="7.5" rx="3.7" fill="#E0503A"/>' +
        '<rect x="33" y="35" width="54" height="3" rx="1.5" fill="#F2F2F2" opacity=".55"/>' +
        '</g>';
    },
    'acc-crown': function () {
      return '<path d="M40 30 L45 17 L52 25 L60 13 L68 25 L75 17 L80 30 Z" fill="#F4C431" stroke="#C99A12" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<circle cx="60" cy="24" r="2.4" fill="#E0503A"/>' +
        '<circle cx="48" cy="26" r="1.7" fill="#2F6BD8"/>' +
        '<circle cx="72" cy="26" r="1.7" fill="#2F6BD8"/>';
    }
  };

  /* ── 파츠 목록 ────────────────────────────────────────────── */
  // price 0 = 기본(무료, 처음부터 착용 가능한 파츠)
  var PARTS = [
    { id: 'bg-mint',      slot: 'bg',   name: '민트',        price: 0,    draw: BG['bg-mint'] },
    { id: 'bg-court',     slot: 'bg',   name: '코트',        price: 500,  draw: BG['bg-court'] },
    { id: 'bg-night',     slot: 'bg',   name: '밤하늘',      price: 800,  draw: BG['bg-night'] },
    { id: 'bg-confetti',  slot: 'bg',   name: '축제',        price: 1200, draw: BG['bg-confetti'] },

    { id: 'body-tee',     slot: 'body', name: '흰 티',       price: 0,    draw: BODY['body-tee'] },
    { id: 'body-hoodie',  slot: 'body', name: '초록 후디',   price: 500,  draw: BODY['body-hoodie'] },
    { id: 'body-stripe',  slot: 'body', name: '줄무늬 셔츠', price: 800,  draw: BODY['body-stripe'] },
    { id: 'body-jersey',  slot: 'body', name: 'VERSUS 저지', price: 800,  draw: BODY['body-jersey'] },
    { id: 'body-suit',    slot: 'body', name: '정장',        price: 1200, draw: BODY['body-suit'] },

    { id: 'face-smile',   slot: 'face', name: '미소',        price: 0,    draw: FACE['face-smile'] },
    { id: 'face-cool',    slot: 'face', name: '무표정',      price: 500,  draw: FACE['face-cool'] },
    { id: 'face-wink',    slot: 'face', name: '윙크',        price: 800,  draw: FACE['face-wink'] },
    { id: 'face-cat',     slot: 'face', name: '고양이',      price: 800,  draw: FACE['face-cat'] },
    { id: 'face-star',    slot: 'face', name: '별눈',        price: 1200, draw: FACE['face-star'] },

    { id: 'hair-short',   slot: 'hair', name: '짧은 머리',   price: 0,    draw: HAIR['hair-short'] },
    { id: 'hair-bun',     slot: 'hair', name: '똥머리',      price: 500,  draw: HAIR['hair-bun'] },
    { id: 'hair-spike',   slot: 'hair', name: '삐죽 머리',   price: 800,  draw: HAIR['hair-spike'] },
    { id: 'hair-wave',    slot: 'hair', name: '긴 웨이브',   price: 800,  draw: HAIR['hair-wave'] },
    { id: 'hair-pony',    slot: 'hair', name: '포니테일',    price: 1200, draw: HAIR['hair-pony'] },

    { id: 'acc-none',     slot: 'acc',  name: '없음',        price: 0,    draw: ACC['acc-none'] },
    { id: 'acc-glasses',  slot: 'acc',  name: '둥근 안경',   price: 500,  draw: ACC['acc-glasses'] },
    { id: 'acc-band',     slot: 'acc',  name: '헤드밴드',    price: 800,  draw: ACC['acc-band'] },
    { id: 'acc-crown',    slot: 'acc',  name: '왕관',        price: 2000, draw: ACC['acc-crown'] }
  ];

  var SLOTS = [
    { key: 'bg', name: '배경' },
    { key: 'body', name: '옷' },
    { key: 'face', name: '표정' },
    { key: 'hair', name: '머리' },
    { key: 'acc', name: '액세서리' }
  ];

  var DEFAULT = { bg: 'bg-mint', body: 'body-tee', face: 'face-smile', hair: 'hair-short', acc: 'acc-none' };

  var byId = {};
  PARTS.forEach(function (p) { byId[p.id] = p; });

  function part(id) { return byId[id] || null; }
  function partsOf(slot) { return PARTS.filter(function (p) { return p.slot === slot; }); }
  // 모르는 id(예전 저장값·삭제된 파츠)는 그 칸의 기본값으로 되돌린다.
  function norm(char) {
    var c = char && typeof char === 'object' ? char : {};
    var out = {};
    SLOTS.forEach(function (s) {
      var id = c[s.key];
      var p = part(id);
      out[s.key] = (p && p.slot === s.key) ? id : DEFAULT[s.key];
    });
    return out;
  }

  /* 뒤에서부터 그리는 순서: 배경 → 목 → 옷 → 머리 → 표정 → 머리카락 → 액세서리.
     (표정은 머리 위에, 머리카락은 이마를 덮도록 그 위에, 액세서리는 맨 위) */
  function svg(char, size) {
    var c = norm(char);
    var s = Number(size) || 96;
    var body = c.body, face = c.face, hair = c.hair, acc = c.acc, bg = c.bg;
    var inner =
      (BG[bg] ? BG[bg]() : BG[DEFAULT.bg]()) +
      '<path d="M54 84 h12 v14 h-12 z" fill="' + SKIN_SH + '"/>' +
      (BODY[body] ? BODY[body]() : BODY[DEFAULT.body]()) +
      '<circle cx="33" cy="62" r="4.6" fill="' + SKIN + '"/>' +
      '<circle cx="87" cy="62" r="4.6" fill="' + SKIN + '"/>' +
      '<ellipse cx="60" cy="60" rx="26" ry="27" fill="' + SKIN + '"/>' +
      (FACE[face] ? FACE[face]() : FACE[DEFAULT.face]()) +
      (HAIR[hair] ? HAIR[hair]() : HAIR[DEFAULT.hair]()) +
      (ACC[acc] ? ACC[acc]() : '');
    return '<svg class="char-svg" viewBox="0 0 120 120" width="' + s + '" height="' + s + '" ' +
      'role="img" aria-label="VERSUS 캐릭터" focusable="false">' + inner + '</svg>';
  }

  function html(char, size, cls) {
    return '<span class="avt' + (cls ? ' ' + cls : '') + '" style="width:' + (Number(size) || 96) + 'px;height:' + (Number(size) || 96) + 'px">' +
      svg(char, size) + '</span>';
  }

  window.VERSUS_CHAR = {
    slots: SLOTS,
    parts: PARTS,
    partsOf: partsOf,
    part: part,
    freeIds: PARTS.filter(function (p) { return !p.price; }).map(function (p) { return p.id; }),
    DEFAULT: DEFAULT,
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
