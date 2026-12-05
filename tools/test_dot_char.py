#!/usr/bin/env python3
"""도트(v8) 캐릭터 — 파츠 데이터·렌더·상점/규칙 일치 검증.

  python3 tools/test_dot_char.py

char-parts.js(생성 파일)와 shop-items.js 를 quickjs 로 그대로 실행해
  1) 상점의 모든 파츠 id 가 도트 데이터(또는 '없음' 파츠)로 그려지는지
  2) 모든 조합이 남/여 모두 예외 없이 그려지고, 쓰인 색이 팔레트에 있는지
  3) 8개 슬롯이 기본·일반·고급·희귀·전설 5등급을 모두 갖췄는지
  4) shop-items.js 의 유료 파츠 id·가격이 firestore.rules 의 paidPart 와 100% 같은지
     (규칙은 서버에서 다시 검사하므로 어긋나면 구매가 막힌다), 그리고 캐릭터 저장 규칙
     (validChar)이 파츠 목록·보유 여부가 아니라 여덟 칸 구조만 보는지(2026-12-03 단순화)
  5) char 스키마(8슬롯 + gender)가 그대로 유지되는지
  6) svg 가 16×32 도트(crispEdges, path)로 나오는지
를 확인한다. index/shop/board/ranking 이 쓰는 인터페이스(VERSUS_CHAR.svg/html)도
같이 검사하므로, 화면 연동이 깨지면 여기서 먼저 잡힌다.
"""
import json
import os
import re
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SLOTS = ['bg', 'hair', 'face', 'body', 'shoes', 'hat', 'acc', 'back']
TIERS = ['basic', 'normal', 'high', 'rare', 'legend']
NONE_IDS = {'hat-none', 'acc-none', 'back-none'}
# 시트 스프라이트(char-sprites.js)로 그리는 파츠 — 도트 행이 없다
SPRITE_IDS = {'core', 'hair-short', 'hair-bald', 'hair-bob', 'hair-bun', 'hair-spike',
              'hair-wave', 'hair-pony', 'hair-star', 'hair-flame', 'hair-braid',
              'hair-gold-wave', 'hair-shine', 'face-smile', 'face-cool', 'face-wink',
              'face-cat', 'face-star', 'face-gold', 'face-dragon'}
PRICE_BAND = {          # 등급별 가격대(0원은 기본)
    'normal': (500, 1500),
    'high': (3000, 6000),
    'rare': (15000, 30000),
    'legend': (60000, 120000),
}


def load():
    ctx = quickjs.Context()
    ctx.eval('var window = {}; var document = { body: null, addEventListener: function(){} };')
    for name in ('char-parts.js', 'shop-items.js'):
        path = os.path.join(ROOT, name)
        try:
            ctx.eval(open(path, encoding='utf-8').read())
        except Exception as e:      # 문법 오류도 여기서 잡힌다
            raise SystemExit('FAIL %s: %s' % (name, e))
    return ctx


def rules_src():
    return open(os.path.join(ROOT, 'firestore.rules'), encoding='utf-8').read()


def rules_paid():
    """firestore.rules 의 paidPart 가격표를 읽어 온다(유료 파츠 id → 가격)."""
    return dict((pid, int(price)) for pid, price in
                re.findall(r"\(id == '([a-z-]+)'\s*&& price == (\d+)\)", rules_src()))


def valid_char_body():
    """validChar 함수 본문(문자열) — 주석을 뺀 검사식만 있는 부분."""
    src = rules_src()
    m = re.search(r'function validChar\(\) \{(.*?)\n    \}', src, re.S)
    return m.group(1) if m else ''


def main():
    ctx = load()
    fails = []

    def check(cond, msg):
        if not cond:
            fails.append(msg)

    n_parts = ctx.eval('Object.keys(window.VERSUS_CHAR_PARTS).length')
    pal = ctx.eval('Object.keys(window.VERSUS_CHAR_PAL).length')
    check(n_parts >= 55, 'part data too small: %s' % n_parts)
    check(pal >= 20, 'palette too small: %s' % pal)

    raw = ctx.eval('JSON.stringify(window.VERSUS_CHAR.parts.map(function(p){'
                   'return p.id+"|"+p.slot+"|"+p.tier+"|"+p.price}))')
    rows = [x.split('|') for x in json.loads(str(raw))]
    parts = [(pid, slot, tier, int(price)) for pid, slot, tier, price in rows]
    print('shop parts:', len(parts))

    # 0) 슬롯·등급·가격대
    for tier in TIERS:
        check(tier in ctx.eval('JSON.stringify(Object.keys(window.VERSUS_CHAR.TIERS))'),
              'tier missing in TIERS: %s' % tier)
    for slot in SLOTS:
        got = set(t for (pid, s, t, p) in parts if s == slot)
        missing = [t for t in TIERS if t not in got]
        check(not missing,
              'slot %s missing tiers: %s (has %s)' % (slot, ','.join(missing), ','.join(sorted(got))))
    for (pid, slot, tier, price) in parts:
        check(slot in SLOTS, 'unknown slot %s on %s' % (slot, pid))
        if tier == 'basic':
            check(price == 0, 'basic part must be free: %s (%dP)' % (pid, price))
        elif tier in PRICE_BAND:
            lo, hi = PRICE_BAND[tier]
            check(lo <= price <= hi,
                  '%s price %dP out of band %d~%dP for %s' % (pid, price, lo, hi, tier))
        else:
            check(False, 'unknown tier %s on %s' % (tier, pid))
    ids = [pid for (pid, s, t, p) in parts]
    check(len(ids) == len(set(ids)), 'duplicate part id')

    # 1) 파츠마다 그림 데이터(도트 행 또는 시트 스프라이트)가 있는지
    ctx.eval(open(os.path.join(ROOT, 'char-sprites.js'), encoding='utf-8').read())
    n_spr = ctx.eval('Object.keys(window.VERSUS_CHAR_SPRITES||{}).length')
    check(n_spr >= 20, 'sprite sheet missing: %s' % n_spr)
    for (pid, slot, tier, price) in parts:
        has = ctx.eval('!!window.VERSUS_CHAR_PARTS["%s"]' % pid)
        if pid in NONE_IDS:
            check(not has, 'none part should not draw: %s' % pid)
        elif not has:
            # 시트 스프라이트로만 그리는 파츠(2026-12-05 헤어·표정)는 char-sprites.js 에 있다
            check(pid in SPRITE_IDS, 'missing art data: %s (%s)' % (pid, slot))

    # 2) 슬롯별 조합을 모두 그려 본다(기본 + 파츠 하나씩, 남/여)
    base = {'bg': 'bg-mint', 'hair': 'hair-short', 'face': 'face-smile', 'body': 'body-tee',
            'shoes': 'shoes-sneak', 'hat': 'hat-none', 'acc': 'acc-none', 'back': 'back-none'}
    allowed = set(re.findall(r'#[0-9a-fA-F]{6}', str(
        ctx.eval('JSON.stringify(Object.keys(window.VERSUS_CHAR_PAL).map(function(k){'
                 'return window.VERSUS_CHAR_PAL[k]}))'))))
    allowed = set(c.lower() for c in allowed)
    count = 0
    for (pid, slot, tier, price) in parts:
        for gender in ('m', 'f'):
            ch = dict(base)
            ch[slot] = pid
            if gender == 'f':
                ch['gender'] = 'f'
            js = ('window.VERSUS_CHAR.svg(%s, 96)'
                  % ('{' + ','.join('%s:"%s"' % (k, v) for k, v in ch.items()) + '}'))
            try:
                svg = ctx.eval(js)
            except Exception as e:
                fails.append('render failed %s/%s: %s' % (pid, gender, e))
                continue
            count += 1
            check('shape-rendering="crispEdges"' in svg, 'no crispEdges: %s' % pid)
            check('viewBox="0 0 32 64"' in svg, 'bad viewBox: %s' % pid)
            check('<path' in svg or '<image' in svg, 'no drawing in svg: %s' % pid)
            for (x, y, w, h) in re.findall(r'M(\d+) (\d+)h(\d+)v(\d+)', svg):
                if int(x) + int(w) > 32 or int(y) + int(h) > 64:
                    fails.append('out of grid %s: %s,%s %sx%s' % (pid, x, y, w, h))
                    break
            bad = [c for c in re.findall(r'fill="(#[0-9a-fA-F]{6})"', svg)
                   if c.lower() not in allowed]
            if bad:
                fails.append('unknown colour %s in %s' % (bad[:3], pid))
    print('rendered combos:', count)

    # 2-b) 슬롯 하나에 파츠를 하나씩 갈아 끼운 합성(상점 카드가 쓰는 경로)
    for (pid, slot, tier, price) in parts:
        for gender in ('m', 'f'):
            ch = dict(base, **{slot: pid})
            if gender == 'f':
                ch['gender'] = 'f'
            js = 'window.VERSUS_CHAR.html(%s, 72)' % (
                '{' + ','.join('%s:"%s"' % (k, v) for k, v in ch.items()) + '}')
            try:
                html = ctx.eval(js)
            except Exception as e:
                fails.append('html failed %s/%s: %s' % (pid, gender, e))
                continue
            check('class="avt' in html and '<svg' in html, 'bad html wrapper: %s' % pid)

    # 3) firestore.rules ↔ shop-items.js
    paid = rules_paid()
    shop_paid = dict((pid, price) for (pid, s, t, price) in parts if price)

    for pid, price in shop_paid.items():
        if pid not in paid:
            fails.append('rules: paidPart missing %s (%dP)' % (pid, price))
        elif paid[pid] != price:
            fails.append('rules: %s price %dP != shop %dP' % (pid, paid[pid], price))
    for pid, price in paid.items():
        if pid not in shop_paid:
            fails.append('rules: paidPart has unknown part %s' % pid)
        elif shop_paid[pid] != price:
            fails.append('rules: %s price %dP != shop %dP' % (pid, price, shop_paid[pid]))
    # 3-b) 캐릭터 저장 규칙은 여덟 칸 구조만 본다 — 파츠 목록·보유 기록과 엮이면
    #      보유한 파츠 조합인데도 저장이 permission-denied 로 막힌다(2026-12-03).
    body = valid_char_body()
    check(bool(body), 'rules: validChar() not found')
    for s in SLOTS:
        check(re.search(r'c\.%s is string' % s, body),
              'rules: validChar does not check %s as string' % s)
        check(re.search(r'c\.%s\.size\(\) > 0' % s, body),
              'rules: validChar allows empty %s' % s)
    check('exists(' not in body and 'knownPart' not in body and 'ownsPart' not in body,
          'rules: validChar still tied to part ownership')
    check("c.get('gender', 'm') in ['m', 'f']" in body, 'rules: validChar gender check missing')
    src = rules_src()
    for gone in ('knownPart', 'ownsPart'):
        check(('function %s(' % gone) not in src, 'rules: %s should be removed' % gone)
    # 유료 파츠 가격·포인트 차감 검사는 그대로 남아 있어야 한다.
    check('function paidPart(id, price)' in src, 'rules: paidPart must stay')
    check('function matchingNewItem(uid)' in src, 'rules: matchingNewItem must stay')
    check('&& paidPart(itemId, request.resource.data.price)' in src,
          'rules: items create must still verify paidPart')

    # 4) char 스키마 유지 — 8슬롯 + 여자만 gender
    n = ctx.eval('window.VERSUS_CHAR.norm({gender:"f",body:"body-gold"}).gender')
    check(n == 'f', 'gender not kept')
    keys = ctx.eval('Object.keys(window.VERSUS_CHAR.norm({gender:"f"})).length')
    check(keys == 9, 'female char must have 9 keys, got %s' % keys)
    keys_m = ctx.eval('Object.keys(window.VERSUS_CHAR.norm({})).length')
    check(keys_m == 8, 'male char must keep 8 keys, got %s' % keys_m)
    fb = ctx.eval('window.VERSUS_CHAR.norm({body:"nope"}).body')
    check(fb == 'body-tee', 'unknown part must fall back to default, got %s' % fb)

    # 5) 작은 아바타(상반신)와 큰 미리보기
    for size, crop in ((20, 'bust'), (28, 'bust'), (72, None), (220, None)):
        opt = "{crop:'%s'}" % crop if crop else '{}'
        js = 'window.VERSUS_CHAR.html(null, %d, "avt-xs", %s)' % (size, opt)
        html = ctx.eval(js)
        check('class="avt' in html, 'html wrapper missing at %d' % size)
        if crop:
            m = re.search(r'viewBox="(\d+) (\d+) (\d+) (\d+)"', html)
            check(bool(m), 'no viewBox at %d' % size)
            if m:
                x0, y0, vw, vh = [int(v) for v in m.groups()]
                check(vw == vh, 'bust viewBox must be square: %s' % (m.group(0),))
                check(x0 >= 0 and y0 >= 0 and x0 + vw <= 32 and y0 + vh <= 28,
                      'bust viewBox out of head area: %s' % (m.group(0),))
        else:
            check('width="%d"' % round(size * 0.5) in html, 'full width wrong at %d' % size)

    # 6) 전설 풀세트도 그려진다(무겁지 않은지)
    legend = ('{gender:"f",bg:"bg-dragonfire",hair:"hair-flame",face:"face-dragon",'
              'body:"body-gold",shoes:"shoes-dragon",hat:"hat-dragoncrown",'
              'acc:"acc-sun",back:"back-dragon"}')
    svg = ctx.eval('window.VERSUS_CHAR.svg(%s, 220)' % legend)
    check('viewBox="0 0 32 64"' in svg, 'legend svg broken')
    check(len(svg) < 60000, 'legend svg too heavy: %s bytes' % len(svg))

    if fails:
        print('FAIL')
        for f in fails[:30]:
            print(' -', f)
        return 1
    print('PASS — %d parts × 남/여, %d 조합 렌더 · 8슬롯×5등급 · 규칙 일치'
          % (len(parts), count))
    return 0


if __name__ == '__main__':
    sys.exit(main())
