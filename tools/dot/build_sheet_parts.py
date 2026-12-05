#!/usr/bin/env python3
"""VERSUS 도트 파츠 — 시트(제미나이)에서 잘라 스프라이트를 만든다.

  python3 tools/dot/build_sheet_parts.py            # char-sprites.js 생성
  python3 tools/dot/build_sheet_parts.py --preview   # 미리보기 PNG만(tmp)

입력
  - IMG_2567: 기본 체형(남/여). 몸통만 잘라 core 스프라이트로 쓴다.
  - IMG_2565: 헤어스타일 15칸 · 얼굴 표정 15칸. 헤어는 '머리 전체'(머리카락+얼굴),
    표정은 '얼굴 패치'(눈·코·입 영역)로 잘라 겹쳐 쓴다.
  - legend-bald-cell4-v2.png: 사용자가 직접 편집한 '빛나는 대머리'(전설 헤어).

좌표계
  캔버스는 32×64 — 화면 viewBox 는 16×32(shop-items.js CHAR)라 스프라이트가 2배 해상도다.
  모든 스프라이트는 '캔버스 전체' PNG(투명 배경)라서 JS 쪽에서 위치 보정이 필요 없다.

시트를 새로 받으면 아래 CONFIG 의 경로·칸 좌표만 바꾸고 다시 돌린다.
"""
import base64
import io
import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W, H = 32, 64

CONFIG = {
    'body_sheet': '/workspace/attachments/2026-12-05/IMG_2570-d2881180b34442ccaf4a05ba1c9c02b5.jpg',
    'part_sheet': '/workspace/attachments/2026-12-05/IMG_2565-e4cb786541bb433da875b5093b7d940f.jpg',
    'bald': '/workspace/downloads/legend-bald-cell4-v2.png',
    'bald_base': '/workspace/downloads/legend-bald-cell4.png',   # 후광이 약한 v1 — 얼굴 기준으로 쓴다
    # BASE MALE / BASE FEMALE (32×52) — 시트 비율 그대로: 그림 높이 395px → 52행, 바닥을 63행에
    'body': {
        'm': dict(box=(336, 92, 504, 492), rows=(12, 63)),
        'f': dict(box=(700, 92, 880, 492), rows=(12, 63)),
    },
    'hair_row': (138, 249),
    'face_row': (250, 348),
    'cols': [(141, 216), (223, 305), (311, 410), (423, 498), (504, 580), (587, 663),
             (669, 745), (757, 827), (834, 903), (910, 979), (986, 1056), (1068, 1138),
             (1144, 1220), (1224, 1297), (1303, 1384)],
    'tile_scale': 0.50,       # 시트 1px → 캔버스 px (헤어·표정)
    'face_y': 12.5,           # 볼(가장 넓은 피부 행)이 놓일 캔버스 행
    'face_w': 9.0,           # 볼 폭(캔버스 px)
    'face_patch': (11, 6, 21, 18),   # 표정 패치 사각형 (x0,y0,x1,y1) 캔버스 좌표
}
BG_TILE = np.array([176, 136, 96])
BG_PAGE = np.array([230, 209, 164])
BG_BODY = np.array([232, 214, 183])


def load(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(int)


def biggest_cc(m):
    h, w = m.shape
    seen = np.zeros_like(m, bool)
    best = None
    for y in range(h):
        for x in range(w):
            if m[y, x] and not seen[y, x]:
                dq = deque([(y, x)]); seen[y, x] = True; pts = []
                while dq:
                    cy, cx = dq.popleft(); pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True; dq.append((ny, nx))
                if best is None or len(pts) > len(best):
                    best = pts
    return np.array(best)


def skin_mask(t):
    r, g, b = t[:, :, 0], t[:, :, 1], t[:, :, 2]
    return (r > 185) & (r > g + 25) & (g > b + 20) & (r - b > 70)


def cheek(t):
    """가장 넓은 피부 가로 구간 → (중심x, 행y, 폭)"""
    pts = biggest_cc(skin_mask(t))
    rows = {}
    for y, x in pts:
        rows.setdefault(y, []).append(x)
    best = None
    for y, arr in rows.items():
        arr = sorted(arr)
        run = 1; bs = 0; bl = 1; s = 0
        for i in range(1, len(arr)):
            if arr[i] == arr[i - 1] + 1:
                run += 1
            else:
                if run > bl:
                    bl, bs = run, s
                run = 1; s = i
        if run > bl:
            bl, bs = run, s
        if best is None or bl > best[2]:
            best = ((arr[bs] + arr[bs + bl - 1]) / 2, y, bl)
    return best


def palette(sheet_parts, n=26):
    px = np.vstack([p.reshape(-1, 3) for p in sheet_parts])
    q = (px // 20) * 20
    keys, counts = np.unique(q, axis=0, return_counts=True)
    order = np.argsort(-counts)
    return keys[order][:n].astype(float)


def quant(c, pal):
    d = ((pal - c) ** 2).sum(axis=1)
    return pal[d.argmin()]


def render_head(t, cx, cy, s, pal, bgs=(BG_TILE, BG_PAGE), canvas=None):
    out = np.zeros((H, W, 4), dtype=np.uint8) if canvas is None else canvas.copy()
    r = max(1, int(round(0.6 / s)))
    for py in range(H):
        sy = cy + (py + 0.5 - CONFIG['face_y']) / s
        for px in range(W):
            sx = cx + (px + 0.5 - 16.0) / s
            iy, ix = int(sy), int(sx)
            if not (0 <= iy < t.shape[0] and 0 <= ix < t.shape[1]):
                continue
            rawc = t[max(0, iy - r):iy + r + 1, max(0, ix - r):ix + r + 1]
            if rawc.ndim != 3 or rawc.size == 0:
                continue
            cell = rawc.reshape(-1, 3)
            keep = np.ones(len(cell), bool)
            for bg in bgs:
                keep &= np.abs(cell - bg).max(axis=1) > 34
            if keep.sum() == 0 or keep.sum() < len(cell) * 0.92:
                continue
            mean = cell[keep].mean(axis=0).reshape(3)
            c = quant(mean, pal)
            out[py, px] = (int(c[0]), int(c[1]), int(c[2]), 255)
    return out


def bg_mask(sub, tol=26):
    """가장자리에서 번지는 배경(양피지·단색) — flood fill"""
    h, w = sub.shape[:2]
    near = np.abs(sub - BG_BODY).max(axis=2) < tol
    seen = np.zeros((h, w), bool)
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if near[y, x] and not seen[y, x]:
                seen[y, x] = True; dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if near[y, x] and not seen[y, x]:
                seen[y, x] = True; dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and near[ny, nx]:
                seen[ny, nx] = True; dq.append((ny, nx))
    return seen


def body_sprite(cfg, sheet, pal):
    """시트에서 인물 하나를 잘라 32×64 캔버스에 배치한다(비율 유지, 바닥 정렬)."""
    x0, y0, x1, y1 = cfg['box']
    top, bottom = cfg['rows']
    sub = sheet[y0:y1, x0:x1]
    bg = bg_mask(sub, 26)
    ys, xs = np.where(~bg)
    if len(xs) == 0:
        return np.zeros((H, W, 4), np.uint8)
    # 그림자(어두운 베이지)는 뺀다 — 게임 쪽 그림자와 겹친다
    rgb = sub.astype(int)
    shadow = (rgb[:, :, 0] < 150) & (np.abs(rgb[:, :, 0] - rgb[:, :, 2]) < 40) & (rgb[:, :, 1] < 140)
    solid = (~bg) & (~shadow)
    ys, xs = np.where(solid)
    h = ys.max() - ys.min() + 1
    w = xs.max() - xs.min() + 1
    sc = (bottom - top) / h
    nw = max(1, int(round(w * sc)))
    offx = (W - nw) // 2
    out = np.zeros((H, W, 4), np.uint8)
    for py in range(H):
        sy = (py - top) / sc + ys.min()
        if sy < ys.min() or sy > ys.max():
            continue
        for px in range(offx, offx + nw):
            sx = (px - offx) / sc + xs.min()
            iy, ix = int(round(sy)), int(round(sx))
            if not (0 <= iy < solid.shape[0] and 0 <= ix < solid.shape[1]):
                continue
            if not solid[iy, ix]:
                continue
            c = quant(rgb[iy, ix], pal)
            out[py, px] = (int(c[0]), int(c[1]), int(c[2]), 255)
    return out


def _old_body_sprite(cfg, sheet, pal):
    x0, x1 = cfg['x']
    ys = list(cfg['ys']); yd = list(cfg['yd'])
    dstx0, dstx1 = cfg['dstx']
    nx = dstx1 - dstx0
    pw = (x1 - x0) / nx
    out = np.zeros((H, W, 4), dtype=np.uint8)
    for i in range(nx):
        sx0 = x0 + i * pw; sx1 = sx0 + pw
        for py in range(yd[0], H):
            if py > yd[-1]:
                sy0, sy1 = ys[-1] - 4, ys[-1] - 0.5
            else:
                sy0 = float(np.interp(py - 0.5, yd, ys)); sy1 = float(np.interp(py + 0.5, yd, ys))
            sy1 = max(sy1, sy0 + 1)
            cell = sheet[int(round(sy0)):int(round(sy1)),
                         int(round(sx0)):max(int(round(sx1)), int(round(sx0)) + 1)]
            if cell.size == 0:
                continue
            flat = cell.reshape(-1, 3)
            keep = np.abs(flat - BG_BODY).max(axis=1) > 30
            if keep.mean() < 0.72:
                continue
            c = quant(flat[keep].mean(axis=0), pal)
            out[py, dstx0 + i] = (int(c[0]), int(c[1]), int(c[2]), 255)
    return out


def despeckle(arr):
    """혼자 떨어진 픽셀(둘레가 모두 투명)을 지운다 — JPEG 잡티 제거"""
    a = arr.copy()
    al = a[:, :, 3] > 0
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if not al[y, x]:
                continue
            n = al[y-1:y+2, x-1:x+2].sum() - 1
            if n <= 1:
                a[y, x] = (0, 0, 0, 0)
    return a


def fit_rows(arr, top=0):
    """스프라이트를 위/아래로만 옮겨 머리 꼭대기를 top 행에 맞춘다(대머리 원본은
    턱·볼 기준 자동 정렬이 어긋나 얼굴이 화면 밖으로 밀린다)."""
    ys = np.where(arr[:, :, 3].any(axis=1))[0]
    if len(ys) == 0:
        return arr
    return np.roll(arr, top - int(ys.min()), axis=0)


def render(canvas, hair, face):
    out = canvas.copy()
    for layer in (hair, face):
        if layer is None:
            continue
        m = layer[:, :, 3] > 0
        out[m] = layer[m]
    return out


def main():
    preview = '--preview' in sys.argv
    sheet67 = load(CONFIG['body_sheet'])
    sheet65 = load(CONFIG['part_sheet'])
    bald = load(CONFIG['bald'])
    bald_base = load(CONFIG['bald_base'])

    bx0, by0, bx1, by1 = CONFIG['body']['m']['box']
    pal = palette([sheet65[CONFIG['hair_row'][0]:CONFIG['face_row'][1], 141:1385],
                   bald[200:1200, 150:1000], sheet67[by0:by1, bx0:bx1]])

    bodies = {g: body_sprite(c, sheet67, pal) for g, c in CONFIG['body'].items()}

    # 머리 기본형(대머리) — 편집본에서 후광을 빼고 피부색만 남긴다
    bcx, bcy, bcw = cheek(bald_base)
    base_head = fit_rows(despeckle(render_head(bald_base, bcx, bcy, CONFIG['face_w'] / bcw * (CONFIG['tile_scale'] / 0.5), pal)), 0)

    hairs, faces = {}, {}
    s = CONFIG['tile_scale']
    for i in range(15):
        y0, y1 = CONFIG['hair_row']
        tx0, tx1 = CONFIG['cols'][i]
        t = sheet65[y0:y1, tx0:tx1]
        hx, hy, hw = cheek(t)
        hairs[i + 1] = despeckle(render_head(t, hx, hy, s, pal))
        y0, y1 = CONFIG['face_row']
        t = sheet65[y0:y1, tx0:tx1]
        fx, fy, fw = cheek(t)
        full = despeckle(render_head(t, fx, fy, s, pal))
        x0p, y0p, x1p, y1p = CONFIG['face_patch']
        patch = np.zeros_like(full)
        reg = full[y0p:y1p, x0p:x1p]
        skin = reg[reg[:, :, 3] > 0][:, :3]
        med = np.median(skin, axis=0) if len(skin) else np.array([220, 170, 130])
        d = np.sqrt(((reg[:, :, :3] - med) ** 2).sum(axis=2))
        lum = reg[:, :, :3].mean(axis=2)
        # 눈·눈썹 띠와 입 띠 안쪽만 — 볼 음영까지 가져오면 얼굴에 네모 테두리가 보인다
        band = np.zeros(reg.shape[:2], bool)
        band[4:9, 2:-2] = True
        band[9:12, 3:-3] = True
        keep = (reg[:, :, 3] > 0) & (lum < 132) & band
        out_reg = reg.copy()
        out_reg[~keep] = (0, 0, 0, 0)
        patch[y0p:y1p, x0p:x1p] = out_reg
        faces[i + 1] = patch

    # 전설 4번째 칸 = 사용자가 만든 빛나는 대머리(후광 포함)
    # 전설 4번째(빛나는 대머리) — 후광은 살리되 얼굴은 기본 머리의 얼굴을 쓴다.
    #   후광이 얼굴까지 덮으면 32px 에서 눈·입이 날아가 '얼굴 없는 대머리'가 된다.
    s2x, s2y, s2w = cheek(bald)
    shine = fit_rows(despeckle(render_head(bald, s2x, s2y, CONFIG['face_w'] / s2w * (CONFIG['tile_scale'] / 0.5), pal)), 0)
    _x0, _y0, _x1, _y1 = CONFIG['face_patch']
    shine[_y0:_y1, _x0:_x1] = base_head[_y0:_y1, _x0:_x1]
    hairs[15] = shine

    if preview:
        sheet = Image.new('RGBA', (W * 12 * 6, H * 12 * 4), (238, 238, 244, 255))
        for k, (g, b) in enumerate(bodies.items()):
            for j, hi in enumerate((1, 9, 11, 15)):
                comp = render(b, hairs[hi], faces[1])
                im = Image.fromarray(comp, 'RGBA').resize((W * 12, H * 12), Image.NEAREST)
                sheet.alpha_composite(im, (k * W * 12 * 4 + j * W * 12, 0))
        import time
        p='/workspace/tmp-chibi/contact-%d.png'%int(time.time())
        sheet.save(p)
        print(p)
        return

    sprites = {'core-m': bodies['m'], 'core-f': bodies['f'], 'head-base': base_head}
    for i in range(1, 16):
        sprites['hair-%02d' % i] = hairs[i]
    for i in range(1, 16):
        sprites['face-%02d' % i] = faces[i]
    out = {}
    for k, arr in sprites.items():
        buf = io.BytesIO()
        Image.fromarray(arr, 'RGBA').save(buf, 'PNG', optimize=True)
        out[k] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    path = os.path.join(ROOT, 'char-sprites.js')
    with open(path, 'w') as f:
        f.write('/* VERSUS — 시트 스프라이트(생성 파일). tools/dot/build_sheet_parts.py 가 만든다.\n'
                '   손으로 고치지 말고 시트 경로·칸 좌표를 고쳐 다시 돌린다. */\n')
        f.write('window.VERSUS_CHAR_SPRITES = ')
        json.dump(out, f, separators=(',', ':'))
        f.write(';\n')
    print(path, os.path.getsize(path))


if __name__ == '__main__':
    main()
