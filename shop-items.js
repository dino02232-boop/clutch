/* =============================================================
   VERSUS — 캐릭터 파츠 + 상점 아이템 정의 (한 곳에서 관리)
   -------------------------------------------------------------
   캐릭터는 외부 그림 파일 없이 인라인 SVG 조각을 겹쳐 그린다.
   메이플스토리풍 SD 전신: 머리가 전체 키의 40% 넘게 차지하는 치비 비율.

   그리는 순서 (아래에서 위로)
     배경 → 바닥 그림자 → 등 장식(back: 망토·날개·오라) → 목·팔다리(피부)
     → 옷(body) → 신발 → 머리 → 표정 → 헤어 → 모자 → 장신구(acc)

   좌표계 120 × 160 (viewBox 0 0 120 160)
     머리  cx60 cy50 rx33 ry34      (16~84)
     목    54..66 × 74..90
     몸통  44..76 × 90..114
     팔    (47,94)→(36,116) / (73,94)→(84,116)   손 (38,121)·(82,121)
     다리  47..57 · 63..73 × 104..140
     신발  44..76 × 135..149
   → 머리 68 / 전체 140 ≈ 48% 가 머리인 SD 비율.

   파츠 그림은 **char-parts.js**(생성 파일, versus-verify/chibi2/build_parts.py)가
   파츠 id 별 레벨(0 큰 크기 · 1 중간 · 2 작은 아바타) 데이터로 담는다.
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
     .html(char, size, cls, opt)  감싼 span 문자열 (opt={crop:'bust'} 면 머리·어깨만)
   window.VERSUS_SHOP
     .DEFAULT_CHAR     기본 조합(저장 안 한 회원에게 보이는 캐릭터)
     .SHIELD_PRICE     한폴낙 방지권 가격(여기 한 곳에서 바꾼다)
     .BOOST_MULT       배당 부스터 배율(1.1)
     .BOOST_EXTRA      부스터 추가 결제 = 건 금액 × 1
   ============================================================= */
(function () {
  'use strict';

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
     PARTS_SVG[id] = { m: [[레벨, SVG조각], …], f: 같은 형식 | 'm',
                       m2?: 아주 작은 크기 전용 문자열, f2?: … }
     레벨: 0 = 72px 이상에서만, 1 = 32~71px 까지, 2 = ~31px 에서도 그린다.
     같은 조합은 같은 파츠 문자열을 재사용하므로 아바타를 다시 그려도 파싱 비용이 없다. */
  var PARTS_SVG = (typeof window !== 'undefined' && window.VERSUS_CHAR_PARTS) || {};
  var CHAR_DEFS = (typeof window !== 'undefined' && window.VERSUS_CHAR_DEFS) || '';

  /* defs(그라디언트·클립)는 페이지에 한 번만 — 숨은 svg 한 개에 모아 둔다.
     캐릭터 svg 마다 넣으면 같은 id 가 수십 번 겹치고 용량도 커진다. */
  var defsDone = false;
  function ensureDefs() {
    if (defsDone || !CHAR_DEFS) return;
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', ensureDefs);
      return;
    }
    defsDone = true;
    var host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    host.innerHTML = '<svg width="0" height="0" focusable="false" aria-hidden="true">' + CHAR_DEFS + '</svg>';
    document.body.insertBefore(host, document.body.firstChild);
  }

  /* 표시 높이 → 디테일 레벨. 작은 아바타에서는 눈·표정만 남기고 잔선을 뺀다. */
  function lvFor(h) { return h >= 72 ? 0 : (h >= 32 ? 1 : 2); }

  function partStr(id, g, lv) {
    var e = PARTS_SVG[id];
    if (!e) return '';
    var useF = (g === 'f') && !!e.f;
    if (lv === 2) {
      var ov = useF ? (e.f2 || (e.f === 'm' ? e.m2 : '')) : e.m2;
      if (ov) return ov === 'm2' ? e.m2 : ov;
    }
    var arr = useF ? (e.f === 'm' ? e.m : e.f) : e.m;
    if (!arr) return '';
    var out = '';
    for (var i = 0; i < arr.length; i++) {
      if (arr[i][0] >= lv) out += arr[i][1];
    }
    return out;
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
    P('bg-sakura',   'bg',    '벚꽃',        'rare',   15000),

    /* 머리 */
    P('hair-short',  'hair',  '짧은 머리',   'basic',  0),
    P('hair-bob',    'hair',  '단발',        'normal', 800),
    P('hair-bun',    'hair',  '똥머리',      'normal', 1200),
    P('hair-spike',  'hair',  '삐죽 머리',   'normal', 1500),
    P('hair-wave',   'hair',  '긴 웨이브',   'high',   4500),
    P('hair-pony',   'hair',  '포니테일',    'high',   6000),
    P('hair-star',   'hair',  '별빛 머리',   'rare',   20000),

    /* 표정 */
    P('face-smile',  'face',  '미소',        'basic',  0),
    P('face-cool',   'face',  '무표정',      'normal', 500),
    P('face-wink',   'face',  '윙크',        'normal', 1000),
    P('face-cat',    'face',  '고양이',      'normal', 1500),
    P('face-star',   'face',  '별눈',        'high',   5000),

    /* 옷 */
    P('body-tee',    'body',  '흰 티 + 청바지', 'basic', 0),
    P('body-stripe', 'body',  '줄무늬 셔츠', 'normal', 1000),
    P('body-hoodie', 'body',  '초록 후디',   'normal', 1500),
    P('body-jersey', 'body',  'VERSUS 저지', 'high',   3000),
    P('body-school', 'body',  '교복',        'high',   3500),
    P('body-suit',   'body',  '정장',        'high',   5000),
    P('body-dragon', 'body',  '흑룡 세트',   'legend', 90000),
    P('body-gold',   'body',  '황금 갑옷',   'legend', 120000),

    /* 신발 */
    P('shoes-sneak', 'shoes', '흰 운동화',   'basic',  0),
    P('shoes-runner', 'shoes', '빨간 러닝화', 'normal', 800),
    P('shoes-boots', 'shoes', '갈색 부츠',   'normal', 1500),
    P('shoes-loafer', 'shoes', '검정 로퍼',  'high',   3000),
    P('shoes-wing',  'shoes', '날개 신발',   'rare',   15000),

    /* 모자 */
    P('hat-none',    'hat',   '없음',        'basic',  0),
    P('hat-beanie',  'hat',   '비니',        'normal', 800),
    P('hat-cap',     'hat',   '야구모자',    'normal', 1000),
    P('hat-grad',    'hat',   '학사모',      'high',   3000),
    P('hat-crown',   'hat',   '왕관',        'rare',   15000),
    P('hat-horn',    'hat',   '용 뿔',       'rare',   25000),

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

    /* 등 장식 */
    P('back-none',   'back',  '없음',        'basic',  0),
    P('back-cape',   'back',  '망토',        'rare',   15000),
    P('back-wings',  'back',  '천사 날개',   'rare',   20000),
    P('back-aura',   'back',  '발광 오라',   'rare',   30000)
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

  /* 화면(viewBox) — 전신은 120×160, 게시판용 상반신은 머리 근처를 정사각으로 자른다. */
  function viewBox(crop) {
    return crop === 'bust' ? '18 6 84 84' : '0 0 120 160';
  }

  /* 조립 — 같은 조합은 한 번만 만든다(게시판 목록 20개 아바타가 같은 기본 조합). */
  var cache = {}, cacheN = 0;
  function layer(c, lv) {
    var g = genderOf(c);
    var key = c.bg + '|' + c.back + '|' + c.body + '|' + c.shoes + '|' +
      c.face + '|' + c.hair + '|' + c.hat + '|' + c.acc + '|' + g + lv;
    var hit = cache[key];
    if (hit !== undefined) return hit;
    var out = partStr('core-ground', g, lv) +
      partStr(c.back, g, lv) +
      partStr('core-base', g, lv) +
      partStr(c.body, g, lv) +
      partStr(c.shoes, g, lv) +
      partStr('core-head', g, lv) +
      partStr(c.face, g, lv) +
      partStr(c.hair, g, lv) +
      partStr(c.hat, g, lv) +
      partStr(c.acc, g, lv);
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
    var w = bust ? h : Math.round(h * 0.75);
    ensureDefs();
    return '<svg class="char-svg" viewBox="' + viewBox(opt.crop) + '" width="' + w + '" height="' + h + '" ' +
      'preserveAspectRatio="xMidYMid meet" role="img" aria-label="VERSUS 캐릭터" focusable="false">' +
      layer(c, lvFor(h)) + '</svg>';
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
