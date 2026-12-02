#!/usr/bin/env python3
"""도트(v8) 캐릭터 — 파츠 데이터·렌더 검증.

  python3 tools/test_dot_char.py

char-parts.js(생성 파일)와 shop-items.js 를 quickjs 로 그대로 실행해
  1) 상점의 49파츠 id 가 모두 도트 데이터(또는 '없음' 파츠)로 그려지는지
  2) 모든 조합이 예외 없이 그려지고, 쓰인 색이 팔레트에 있는지
  3) char 스키마(8슬롯 + gender)가 그대로 유지되는지
  4) svg 가 16×32 도트(crispEdges, path)로 나오는지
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
NONE_IDS = {'hat-none', 'acc-none', 'back-none'}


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


def main():
    ctx = load()
    fails = []

    def check(cond, msg):
        if not cond:
            fails.append(msg)

    n_parts = ctx.eval('Object.keys(window.VERSUS_CHAR_PARTS).length')
    pal = ctx.eval('Object.keys(window.VERSUS_CHAR_PAL).length')
    check(n_parts >= 40, 'part data too small: %s' % n_parts)
    check(pal >= 20, 'palette too small: %s' % pal)

    raw = ctx.eval('JSON.stringify(window.VERSUS_CHAR.parts.map(function(p){return p.id+"|"+p.slot}))')
    parts = [x.split('|') for x in json.loads(str(raw))]
    check(len(parts) == 49, 'shop parts must be 49, got %s' % len(parts))

    # 1) 파츠마다 도트 데이터가 있는지
    for pid, slot in parts:
        has = ctx.eval('!!window.VERSUS_CHAR_PARTS["%s"]' % pid)
        if pid in NONE_IDS:
            check(not has, 'none part should not draw: %s' % pid)
        else:
            check(has, 'missing dot data: %s (%s)' % (pid, slot))

    # 2) 슬롯별 조합을 모두 그려 본다(기본 + 파츠 하나씩, 남/여)
    base = {'bg': 'bg-mint', 'hair': 'hair-short', 'face': 'face-smile', 'body': 'body-tee',
            'shoes': 'shoes-sneak', 'hat': 'hat-none', 'acc': 'acc-none', 'back': 'back-none'}
    count = 0
    for pid, slot in parts:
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
            check('viewBox="0 0 16 32"' in svg, 'bad viewBox: %s' % pid)
            check('<path' in svg and '<rect' not in svg, 'not path-based: %s' % pid)
            # 좌표가 16×32 밖으로 나가지 않는지
            for (x, y, w, h) in re.findall(r'M(\d+) (\d+)h(\d+)v(\d+)', svg):
                if int(x) + int(w) > 16 or int(y) + int(h) > 32:
                    fails.append('out of grid %s: %s,%s %sx%s' % (pid, x, y, w, h))
                    break
            # 팔레트에 없는 색이 나가지 않는지
            cols = ctx.eval('JSON.stringify(Object.keys(window.VERSUS_CHAR_PAL).map(function(k){return window.VERSUS_CHAR_PAL[k]}))')
            allowed = set(re.findall(r'#[0-9a-fA-F]{6}', str(cols)))
            bad = [c for c in re.findall(r'fill="(#[0-9a-fA-F]{6})"', svg) if c.lower() not in {a.lower() for a in allowed}]
            if bad:
                fails.append('unknown colour %s in %s' % (bad[:3], pid))
    print('rendered combos:', count)

    # 3) char 스키마 유지 — 8슬롯 + 여자만 gender
    n = ctx.eval('window.VERSUS_CHAR.norm({gender:"f",body:"body-gold"}).gender')
    check(n == 'f', 'gender not kept')
    keys = ctx.eval('Object.keys(window.VERSUS_CHAR.norm({gender:"f"})).length')
    check(keys == 9, 'female char must have 9 keys, got %s' % keys)
    keys_m = ctx.eval('Object.keys(window.VERSUS_CHAR.norm({})).length')
    check(keys_m == 8, 'male char must keep 8 keys, got %s' % keys_m)
    # 모르는 파츠는 기본값으로
    fb = ctx.eval('window.VERSUS_CHAR.norm({body:"nope"}).body')
    check(fb == 'body-tee', 'unknown part must fall back to default, got %s' % fb)

    # 4) 작은 아바타(상반신)와 큰 미리보기
    for size, crop in ((20, 'bust'), (28, 'bust'), (72, None), (220, None)):
        opt = "{crop:'%s'}" % crop if crop else '{}'
        js = 'window.VERSUS_CHAR.html(null, %d, "avt-xs", %s)' % (size, opt)
        html = ctx.eval(js)
        check('class="avt' in html, 'html wrapper missing at %d' % size)
        if crop:
            # 상반신은 머리(0~13행)를 담는 정사각 크롭이어야 한다
            m = re.search(r'viewBox="(\d+) (\d+) (\d+) (\d+)"', html)
            check(bool(m), 'no viewBox at %d' % size)
            if m:
                x0, y0, vw, vh = [int(v) for v in m.groups()]
                check(vw == vh, 'bust viewBox must be square: %s' % (m.group(0),))
                check(x0 >= 0 and y0 >= 0 and x0 + vw <= 16 and y0 + vh <= 14,
                      'bust viewBox out of head area: %s' % (m.group(0),))
        else:
            check('width="%d"' % round(size * 0.5) in html, 'full width wrong at %d' % size)

    # 5) 49개 파츠 조합의 총합(전설 세트)도 그려진다
    legend = ('{gender:"f",bg:"bg-sakura",hair:"hair-star",face:"face-star",body:"body-dragon",'
              'shoes:"shoes-wing",hat:"hat-horn",acc:"acc-gem-earring",back:"back-aura"}')
    svg = ctx.eval('window.VERSUS_CHAR.svg(%s, 220)' % legend)
    check(len(svg) < 40000, 'legend svg too heavy: %s bytes' % len(svg))

    if fails:
        print('FAIL')
        for f in fails[:30]:
            print(' -', f)
        return 1
    print('PASS — 49 parts × 남/여, %d 조합 렌더' % count)
    return 0


if __name__ == '__main__':
    sys.exit(main())
