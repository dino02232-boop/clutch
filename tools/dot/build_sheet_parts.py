#!/usr/bin/env python3
"""VERSUS 도트 파츠 — 시트(제미나이)에서 잘라 스프라이트를 만든다.

  python3 tools/dot/build_sheet_parts.py            # char-sprites.js 생성
  python3 tools/dot/build_sheet_parts.py --preview   # 미리보기 PNG만(tmp)

입력
  - IMG_2565: 헤어 15칸 · 표정 15칸 · 의복 12칸 · 신발 12칸 · 모자 · 장신구 · 등 장비.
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
from collections import Counter, deque

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W, H = 32, 64

CONFIG = {
    'body_sheet': '/workspace/attachments/2026-12-05/IMG_2570-d2881180b34442ccaf4a05ba1c9c02b5.jpg',
    'part_sheet': '/workspace/attachments/2026-12-05/IMG_2565-e4cb786541bb433da875b5093b7d940f.jpg',
    'bald': '/workspace/downloads/legend-bald-cell4-v2.png',
    'bald_base': '/workspace/downloads/legend-bald-cell4.png',
    # 기본 몸(속옷) — 2026-12-05 사용자 지시로 images 로 뽑은 남/여 속옷 몸.
    'nude_m': '/workspace/downloads/body-nude-m.png',
    'nude_f': '/workspace/downloads/body-nude-f.png',
    'nude_neck': {'m': 378, 'f': 0},   # 그 그림에서 목(어깨선)이 있는 행(px)
    # 시트 칸 좌표 (IMG_2565)
    'hair_row': (140, 247),
    'face_row': (250, 347),
    'hair_cols': [(140, 217), (222, 306), (310, 411), (422, 499), (504, 581), (586, 664), (668, 745),
                  (756, 828), (833, 904), (909, 980), (985, 1057), (1068, 1138), (1143, 1220),
                  (1223, 1298), (1302, 1385)],
    'cloth_row': (351, 452),
    'shoe_row': (457, 540),
    'cloth_cols': [(140, 223), (228, 317), (322, 411), (422, 516), (521, 611), (615, 705),
                   (733, 828), (833, 931), (936, 1051), (1067, 1186), (1190, 1291), (1296, 1385)],
    # 모자 — 시트에 일반(2줄)·고급(2줄)·전설(금 뿔 투구)만 있다. 칸을 직접 고른다.
    'hat_cells': [((140, 223), (545, 607)), ((228, 317), (545, 607)), ((322, 411), (545, 607)),
                  ((140, 223), (607, 669)), ((422, 516), (545, 607)), ((521, 611), (545, 607)),
                  ((615, 705), (545, 607)), ((422, 516), (607, 669)), ((521, 611), (607, 669)),
                  ((615, 705), (607, 669)), ((615, 705), (681, 748))],
    'acc_cells': [((833, 931), (545, 628)), ((936, 1051), (545, 628)), ((1067, 1186), (545, 628)),
                  ((1190, 1291), (545, 628)), ((1296, 1385), (545, 628))],
    'back_cells': [((833, 931), (633, 751)), ((936, 1051), (633, 751)),
                   ((1067, 1186), (633, 751)), ((1190, 1380), (633, 751))],
    # 정렬값 — 캔버스(32×64)
    'cloth_top': 26,        # 옷 그림의 깃(어깨)이 놓일 행, 발바닥은 63행
    'body_top': 20,         # 기본 몸(속옷)의 목이 놓일 행
    'body_width': 0.66,     # 기본 몸의 가로 배율 — 시트 옷 체형 폭에 맞춘다
    'body_bottom': 63,
    'face_w': 9.0,          # 얼굴(볼) 폭 — 캔버스 px
    'cheek_src': (38.0, 52.0),   # 머리 칸에서 볼 중심(시트 px) — 칸이 모두 같은 격자다
    'cheek_wpx': 30.0,      # 그 볼 폭(시트 px)
    'cheek_row': 12,        # 볼이 놓일 캔버스 행 — 목이 어깨에 앉도록(예전 22 는 머리가 몸통에 박혔다)

    'shoe_bottom': 63,
    'shoe_w': 19,           # 신발 한 켤레의 캔버스 폭(다리 6..25)
    'shoe_h': 12,           # 한 켤레의 최대 높이
    'cloth_cuff': 59,       # 바지 끝(발목) 행 — 이 아래는 신발·맨발 몫
    'cloth_cut': 55,        # 부츠를 지우고 바지를 펴는 시작 행
    'hat_brim': 8,          # 모자 챙(아래)이 놓일 행 — 머리를 올린 만큼 같이 올림
    'hat_w': 14,            # 모자 폭
    'acc_row_dst': 23,      # 목걸이가 놓일 행(목 아래)
    'acc_w': 7,             # 장신구 폭
    'back_row_dst': 45,     # 등 장비 중심 행
    'back_h': 36,           # 등 장비 세로(날개는 폭 기준)
}


# ── 기본 유틸 ────────────────────────────────────────────────
def load(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(int)


BG_TILE = np.array([176, 141, 99])      # 칸(타일) 바탕
BG_PAGE = np.array([230, 209, 164])     # 시트 바탕(칸 사이 여백)


def tile_bg(sub):
    """칸(타일) 바탕색 — 가장자리 테두리에서 가장 많은 색."""
    pad = np.concatenate([sub[0:2, :].reshape(-1, 3), sub[-2:, :].reshape(-1, 3),
                          sub[:, 0:2].reshape(-1, 3), sub[:, -2:].reshape(-1, 3)])
    keys, counts = np.unique((pad // 8) * 8, axis=0, return_counts=True)
    return keys[counts.argmax()].astype(int)


def cell_mask(sub, tol=17, keep='largest'):
    """타일 배경을 가장자리에서 flood fill 로 빼고, 가장 큰 덩어리만 남긴다.
    keep='all' 이면 큰 덩어리를 모두 남긴다(신발 한 켤레처럼 두 짝이 떨어져 그려진 칸)."""
    h, w = sub.shape[:2]
    bg = tile_bg(sub)
    near = np.zeros(sub.shape[:2], bool)
    for cand in (bg, BG_TILE, BG_PAGE):
        near |= (np.abs(sub - cand).max(axis=2) < tol)
    seen = np.zeros((h, w), bool); dq = deque()
    # 칸 테두리에 어두운 선이 있으면 가장자리 한 줄에서는 씨앗을 못 잡는다 — 바깥 8px 띠에서 찾는다
    ring = np.zeros((h, w), bool)
    ring[:8, :] = ring[-8:, :] = ring[:, :8] = ring[:, -8:] = True
    for y, x in zip(*np.where(near & ring)):
        seen[y, x] = True; dq.append((int(y), int(x)))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; dq.append((ny, nx))
    fig = ~seen
    lab = np.zeros((h, w), int); n = 0; best = (0, 0); sizes = []
    for y in range(h):
        for x in range(w):
            if fig[y, x] and lab[y, x] == 0:
                n += 1; dq = deque([(y, x)]); lab[y, x] = n; c = 0
                while dq:
                    cy, cx = dq.popleft(); c += 1
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and fig[ny, nx] and lab[ny, nx] == 0:
                            lab[ny, nx] = n; dq.append((ny, nx))
                if c > best[0]:
                    best = (c, n)
                sizes.append((c, n))
    if best[1] == 0:
        return ~near
    if keep == 'all':
        sel = [n for c, n in sizes if c >= max(20, best[0] * 0.12)]
        return np.isin(lab, sel)
    return lab == best[1]


def build_palette(pxs, n=30):
    px = np.vstack([p.reshape(-1, 3) for p in pxs]).astype(np.uint8)
    im = Image.fromarray(px.reshape(-1, 1, 3))
    q = im.quantize(colors=n, method=Image.MEDIANCUT)
    return np.array(q.getpalette()[:n * 3]).reshape(-1, 3).astype(int)


def quant(c, pal):
    return pal[((pal - np.asarray(c)) ** 2).sum(axis=1).argmin()]


def render_aligned(sub, mask, pal, scale, anchor_src, anchor_dst, bg, cw=W, ch=H, scale_x=None):
    """시트의 anchor_src(px)를 캔버스 anchor_dst(px)에 맞춰 scale 로 줄여 그린다.
    scale_x 를 주면 가로만 따로 늘린다(기본 몸을 시트 체형 폭에 맞출 때)."""
    out = np.zeros((ch, cw, 4), np.uint8)
    sx = scale_x or scale
    ax, ay = anchor_src
    dx, dy = anchor_dst
    mh, mw = mask.shape
    for py in range(ch):
        iy0 = ay + (py - dy - 0.5) / scale
        iy1 = ay + (py - dy + 0.5) / scale
        y0, y1 = int(np.floor(iy0)), max(int(np.floor(iy1)), int(np.floor(iy0)) + 1)
        if y1 <= 0 or y0 >= mh:
            continue
        for px in range(cw):
            ix0 = ax + (px - dx - 0.5) / sx
            ix1 = ax + (px - dx + 0.5) / sx
            x0, x1 = int(np.floor(ix0)), max(int(np.floor(ix1)), int(np.floor(ix0)) + 1)
            if x1 <= 0 or x0 >= mw:
                continue
            yy0, yy1 = max(0, y0), min(mh, y1)
            xx0, xx1 = max(0, x0), min(mw, x1)
            cell = sub[yy0:yy1, xx0:xx1]
            m = mask[yy0:yy1, xx0:xx1]
            if cell.size == 0:
                continue
            strong = m
            if strong.mean() < 0.50:
                continue
            cols = cell[strong]
            col = np.median(cols, axis=0)
            q = quant(col, pal)
            out[py, px] = (int(q[0]), int(q[1]), int(q[2]), 255)
    return out


def fit_sprite(sub, mask, pal, bg, top, bottom):
    ys, xs = np.where(mask)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    s = (bottom - top + 1) / (y1 - y0 + 1)
    return render_aligned(sub, mask, pal, s, ((x0 + x1) / 2, y1 + 1), (16, bottom + 1), bg)


def skin_mask(t):
    """피부(주황빛). 금발·베이지 바탕은 g-b 가 커서 걸러진다."""
    r, g, b = t[:, :, 0], t[:, :, 1], t[:, :, 2]
    return (r > 170) & (r > g + 20) & (g > b + 12) & (r - b > 55) & ((g - b) < 70)


def cheek(t, mask):
    m = skin_mask(t) & mask
    h, w = m.shape
    best = (0, 0, 0)
    for y in range(h):
        xs = np.where(m[y])[0]
        if len(xs) == 0:
            continue
        run = 1; bs = 0; bl = 1; s = 0
        for i in range(1, len(xs)):
            if xs[i] == xs[i - 1] + 1:
                run += 1
            else:
                if run > bl:
                    bl, bs = run, s
                run = 1; s = i
        if run > bl:
            bl, bs = run, s
        if bl > best[0]:
            best = (bl, y, (xs[bs] + xs[bs + bl - 1]) / 2)
    return best


def bald_figure(img):
    """사용자가 만든 대머리 그림 — 가장자리 바탕색을 flood 로 빼고 오른쪽 아래 워터마크를 자른다."""
    h, w = img.shape[:2]
    bg = np.median(np.concatenate([img[0:6, 0:6].reshape(-1, 3), img[0:6, -6:].reshape(-1, 3),
                                   img[-6:, 0:6].reshape(-1, 3)]), axis=0)
    near = np.abs(img - bg).max(axis=2) < 26
    seen = np.zeros((h, w), bool); dq = deque()
    ring = np.zeros((h, w), bool)
    ring[:4, :] = ring[-4:, :] = ring[:, :4] = ring[:, -4:] = True
    for y, x in zip(*np.where(near & ring)):
        seen[y, x] = True; dq.append((int(y), int(x)))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; dq.append((ny, nx))
    fig = ~seen
    fig[int(h * 0.90):, int(w * 0.55):] = False      # 워터마크
    return fig


def head_sprite_auto(sub, mask, pal, face_w=None):
    """시트 칸이 아닌 그림(사용자가 만든 대머리) — 피부에서 얼굴 위치를 찾아 맞춘다."""
    fw, fy, fx = cheek(sub, np.ones(sub.shape[:2], bool))
    fw = fw or 30
    sc = (face_w or CONFIG['face_w']) / fw
    return render_aligned(sub, mask, pal, sc, (fx, fy), (16, CONFIG['cheek_row']), np.array([0, 0, 0]))


def head_sprite(sub, mask, pal, bg, face_w=None, anchor=None):
    sc = (face_w or CONFIG['face_w']) / CONFIG['cheek_wpx']
    ax, ay = anchor or CONFIG['cheek_src']
    return render_aligned(sub, mask, pal, sc, (ax, ay), (16, CONFIG['cheek_row']), bg)


def face_anchor(sub, mask):
    """얼굴 칸에서 볼 중심(가로·세로)을 찾는다. 칸마다 머리 위치가 달라서
    고정 좌표로 맞추면 머리가 몸통 중심에서 좌우로 밀린다(2026-12-05 지적)."""
    w, y, x = cheek(sub, mask)
    if not w:
        return CONFIG['cheek_src']
    return (x, y)


def nude_body_mask(img):
    h, w = img.shape[:2]
    bg = np.median(np.concatenate([img[0:6, 0:6].reshape(-1, 3), img[0:6, -6:].reshape(-1, 3),
                                   img[-6:, 0:6].reshape(-1, 3)]), axis=0)
    return np.abs(img - bg).max(axis=2) >= 22


def nude_body(img, pal, top, bottom, yneck=0):
    """기본 몸(속옷) 그림 — 베이지 바탕을 빼고 목~발바닥을 캔버스에 맞춘다."""
    h, w = img.shape[:2]
    bg = np.median(np.concatenate([img[0:6, 0:6].reshape(-1, 3), img[0:6, -6:].reshape(-1, 3),
                                   img[-6:, 0:6].reshape(-1, 3)]), axis=0)
    near = np.abs(img - bg).max(axis=2) < 26
    seen = np.zeros((h, w), bool); dq = deque()
    ring = np.zeros((h, w), bool)
    ring[:5, :] = ring[-5:, :] = ring[:, :5] = ring[:, -5:] = True
    for y, x in zip(*np.where(near & ring)):
        seen[y, x] = True; dq.append((int(y), int(x)))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and near[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; dq.append((ny, nx))
    mask = ~seen
    ys, _ = np.where(mask)
    if len(ys) == 0:
        return np.zeros((H, W, 4), np.uint8)
    y0, y1 = ys.min(), ys.max()
    # 목(어깨선) 행은 CONFIG['nude_neck'] 에서 직접 정한다 —
    #   머리 꼭대기(폭 1~2px)나 겨드랑이 홈을 목으로 잘못 잡기 쉽다.
    m2 = mask.copy(); m2[:yneck + 1] = False
    ys, xs = np.where(m2)
    sc = (bottom - top + 1) / (ys.max() - yneck + 1)
    # 가로는 시트 체형(옷 스프라이트) 폭에 맞춘다 — 옷·신발이 이 몸 위에 얹히므로
    return render_aligned(img, m2, pal, sc, ((xs.min() + xs.max()) / 2, yneck), (16, top), bg,
                          scale_x=sc * CONFIG['body_width'])


def runs_of(row):
    xs = np.where(row)[0]
    if len(xs) == 0:
        return []
    out = []
    st = xs[0]
    pv = xs[0]
    for x in xs[1:]:
        if x != pv + 1:
            out.append((int(st), int(pv)))
            st = x
        pv = x
    out.append((int(st), int(pv)))
    return out


def strip_boots(sp):
    """옷 스프라이트에 같이 그려진 부츠를 지우고 바지를 발목까지 편다.

    시트의 의복 칸은 몸통·팔·바지·부츠가 한 그림이라, 그대로 얹으면 어떤 옷을 입어도
    갈색 부츠가 따라온다(신발 슬롯이 의미를 잃는다). 허벅지 색을 기준으로 부츠가
    시작되는 행(색이 확 밝아지거나 바뀌는 행)을 찾아 그 아래를 바지색으로 채운다.
    """
    a = sp.copy()
    hem = CONFIG['cloth_cuff']
    cuffs = [(8, 15), (17, 25)]
    cols = [x for x0, x1 in cuffs for x in range(x0 + 1, x1)]
    thigh = a[42:47, cols].reshape(-1, 4)
    thigh = thigh[thigh[:, 3] > 0][:, :3].astype(int)
    if len(thigh) == 0:
        return a
    p_lum = np.median(thigh @ [0.3, 0.59, 0.11])
    p_col = np.median(thigh, axis=0)
    cut = CONFIG['cloth_cut']
    for y in range(50, hem - 1):
        seg = a[y:y + 2, cols].reshape(-1, 4)
        seg = seg[seg[:, 3] > 0][:, :3].astype(int)
        if len(seg) < 6:
            continue
        if np.median(seg @ [0.3, 0.59, 0.11]) > p_lum + 24:
            cut = y
            break
    dark = p_col * 0.45
    a[hem + 1:, :, 3] = 0
    for (x0, x1) in cuffs:
        for y in range(cut, hem + 1):
            a[y, x0:x1 + 1, :3] = p_col.astype(np.uint8)
            a[y, x0:x1 + 1, 3] = 255
            a[y, x0, :3] = dark.astype(np.uint8)
            a[y, x1, :3] = dark.astype(np.uint8)
    row = a[hem, 8:26]
    a[hem, 8:26, :3] = (row[:, :3] * 0.62).astype(np.uint8)
    return a


SKIN_RAMP = np.array([[182, 130, 87], [203, 146, 104], [224, 162, 119], [231, 174, 134]])


def flatten_skin(arr):
    """생성한 기본 몸의 피부를 시트 얼굴과 같은 4단 피부 팔레트로 눌러 준다.

    images 로 뽑은 몸은 부드러운 그라데이션이라 시트 얼굴·손(도트)과 톤이 뜬다.
    피부 픽셀만 밝기 순으로 4단에 매핑하면 얼굴과 같은 색 계열이 된다.
    """
    a = arr.copy()
    m = a[:, :, 3] > 0
    r = a[:, :, 0].astype(int)
    g = a[:, :, 1].astype(int)
    b = a[:, :, 2].astype(int)
    skin = m & (r > 140) & (r > g + 18) & (g > b + 14) & (r - b > 50)
    lum = r * 0.3 + g * 0.59 + b * 0.11
    vals = lum[skin]
    if len(vals) == 0:
        return a
    lo, hi = np.percentile(vals, 4), np.percentile(vals, 96)
    t = np.clip((lum[skin] - lo) / (hi - lo + 1e-6), 0, 1)
    idx = np.clip(np.round(t * (len(SKIN_RAMP) - 1)).astype(int), 0, len(SKIN_RAMP) - 1)
    a[:, :, :3][skin] = SKIN_RAMP[idx]
    return a


GOLD_BOOST = {'cloth-10', 'cloth-12', 'shoe-11', 'shoe-12', 'hat-11'}


def gold_boost(arr):
    """금색 계열을 금색답게 올린다 — 시트 원본이 어두워 갈색으로 떨어진다."""
    a = arr.copy()
    r = a[:, :, 0].astype(float)
    g = a[:, :, 1].astype(float)
    b = a[:, :, 2].astype(float)
    m = (a[:, :, 3] > 0) & (r > 80) & (r >= g) & (g > b + 6) & ((r - b) > 25) & ((g - b) < 95)
    a[:, :, 0][m] = np.clip(r * 1.10 + 14, 0, 255)[m]
    a[:, :, 1][m] = np.clip(g * 1.00 + 6, 0, 255)[m]
    a[:, :, 2][m] = np.clip(b * 0.70, 0, 255)[m]
    return a


def despeckle(a):
    a = a.copy(); al = a[:, :, 3] > 0
    ys, xs = np.where(al)
    if len(ys) == 0:
        return a
    for y in range(max(1, ys.min()), min(H - 1, ys.max()) + 1):
        for x in range(max(1, xs.min()), min(W - 1, xs.max()) + 1):
            if al[y, x] and al[y - 1:y + 2, x - 1:x + 2].sum() - 1 <= 1:
                a[y, x] = (0, 0, 0, 0)
    return a


def cells(sheet, rects, y):
    out = []
    for (x0, x1) in rects:
        sub = sheet[y[0]:y[1], x0:x1]
        out.append((sub, cell_mask(sub), tile_bg(sub)))
    return out


def main():
    preview = '--preview' in sys.argv
    sheet = load(CONFIG['part_sheet'])
    bald = load(CONFIG['bald'])
    bald_base = load(CONFIG['bald_base'])

    hair_cells = cells(sheet, CONFIG['hair_cols'], CONFIG['hair_row'])
    face_cells = cells(sheet, CONFIG['hair_cols'], CONFIG['face_row'])
    cloth_cells = cells(sheet, CONFIG['cloth_cols'], CONFIG['cloth_row'])
    # 신발 칸은 한 켤레가 두 덩어리로 떨어져 있다 — 가장 큰 덩어리만 남기면 한 짝이 사라진다
    shoe_cells = []
    for (x0, x1) in CONFIG['cloth_cols']:
        sub = sheet[CONFIG['shoe_row'][0]:CONFIG['shoe_row'][1], x0:x1]
        shoe_cells.append((sub, cell_mask(sub, keep='all'), tile_bg(sub)))
    def pick(cell_list):
        out = []
        for (x0, x1), (y0, y1) in cell_list:
            sub = sheet[y0:y1, x0:x1]
            out.append((sub, cell_mask(sub), tile_bg(sub)))
        return out
    hat_cells = pick(CONFIG['hat_cells'])
    acc_cells = pick(CONFIG['acc_cells'])
    back_cells = pick(CONFIG['back_cells'])

    pxs = [sub[m] for sub, m, _ in (hair_cells + face_cells + cloth_cells)]
    pxs += [sub[m] for sub, m, _ in hat_cells + acc_cells + back_cells]
    pxs += [bald[200:1200, 150:1000]]
    pal = build_palette(pxs, 96)

    # 옷 — 깃을 cloth_top 에, 발바닥을 63 에. 그 뒤에 같이 그려진 부츠를 지운다.
    cloths = [strip_boots(despeckle(fit_sprite(sub, m, pal, bg, CONFIG['cloth_top'], CONFIG['body_bottom'])))
              for sub, m, bg in cloth_cells]

    # 신발 — 한 켤레를 다리 폭(6..25)에 맞추고 발바닥을 63 행에. 세로는 shoe_h 까지.
    shoes = []
    for sub, m, bg in shoe_cells:
        ys, xs = np.where(m)
        wpx = xs.max() - xs.min() + 1
        hpx = ys.max() - ys.min() + 1
        sc = CONFIG['shoe_w'] / wpx
        if hpx * sc > CONFIG['shoe_h']:
            sc = CONFIG['shoe_h'] / hpx
        shoes.append(despeckle(render_aligned(sub, m, pal, sc,
                                              ((xs.min() + xs.max()) / 2, ys.max() + 1),
                                              (16, CONFIG['shoe_bottom'] + 1), bg)))

    # 기본 몸(속옷) — images 로 뽑은 남/여. 목(가장 좁은 행) 아래를 63행 발바닥에 맞춘다.
    bodies = {}
    nude_imgs = {g: load(p) for g, p in (('m', CONFIG['nude_m']), ('f', CONFIG['nude_f']))}
    # 기본 몸은 자기 그림에서만 팔레트를 뽑는다 — 시트 팔레트를 섞으면 피부에 어두운 잡티가 낀다
    pal_nude = build_palette([img[nude_body_mask(img)].reshape(-1, 3) for img in nude_imgs.values()], 28)
    for g, img in nude_imgs.items():
        bodies[g] = flatten_skin(despeckle(nude_body(img, pal, CONFIG['body_top'], CONFIG['body_bottom'],
                                                    CONFIG['nude_neck'][g])))

    # 얼굴 = 머리(표정 칸 그대로). 머리카락은 그 위에 얹는다.
    #   칸마다 얼굴 중심을 찾아 '목 중앙'(16, cheek_row)에 맞춘다 — 헤어도 같은 앵커를 쓴다.
    anchors = [face_anchor(sub, m) for sub, m, _ in face_cells]
    faces = [despeckle(head_sprite(sub, m, pal, bg, anchor=a))
             for (sub, m, bg), a in zip(face_cells, anchors)]
    # 헤어 = 머리 칸에서 피부를 뺀 부분(머리카락·장식만)
    hairs = [despeckle(head_sprite(sub, m & ~skin_mask(sub), pal, bg, anchor=a))
             for (sub, m, bg), a in zip(hair_cells, anchors)]

    # 대머리(전설 4번째) — 사용자가 편집한 그림 그대로(빛나는 민머리 + 후광).
    #   베이지 바탕만 빼고, 오른쪽 아래 제미나이 워터마크는 잘라 낸다.
    #   얼굴(눈·코·입)은 후광이 약한 v1 에서 가져와 덮는다 — v2 그대로면 얼굴이 하얗게 날아간다
    hairs[14] = despeckle(head_sprite_auto(bald, bald_figure(bald), pal))
    base = head_sprite_auto(bald_base, bald_figure(bald_base), pal)
    hairs[14][18:30, 11:22] = base[18:30, 11:22]

    # 모자 — 챙(아래)을 hat_brim 에
    hats = []
    for sub, m, bg in hat_cells:
        ys, xs = np.where(m)
        sc = CONFIG['hat_w'] / (xs.max() - xs.min() + 1)
        hats.append(despeckle(render_aligned(sub, m, pal, sc,
                                             ((xs.min() + xs.max()) / 2, ys.max() + 1),
                                             (16, CONFIG['hat_brim'] + 1), bg)))

    # 장신구 — 폭 9px 로 줄여 목에
    accs = []
    for sub, m, bg in acc_cells:
        ys, xs = np.where(m)
        wpx = xs.max() - xs.min() + 1
        sc = CONFIG['acc_w'] / wpx
        accs.append(despeckle(render_aligned(sub, m, pal, sc,
                                             ((xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2),
                                             (16, CONFIG['acc_row_dst']), bg)))

    # 등 장비 — 세로 24px 로 줄여 등 가운데에
    backs = []
    for sub, m, bg in back_cells:
        ys, xs = np.where(m)
        hpx = ys.max() - ys.min() + 1
        wpx = xs.max() - xs.min() + 1
        sc = min(CONFIG['back_h'] / hpx, 34.0 / wpx)
        backs.append(despeckle(render_aligned(sub, m, pal, sc,
                                              ((xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2),
                                              (16, CONFIG['back_row_dst']), bg)))

    if preview:
        rows = [cloths, shoes, hats, accs, backs]
        ncol = max(len(r) for r in rows)
        sheet_img = Image.new('RGBA', (W * 6 * ncol, H * 6 * len(rows)), (235, 235, 242, 255))
        for ri, row in enumerate(rows):
            for ci, sp in enumerate(row):
                comp = np.zeros((H, W, 4), np.uint8)
                m2 = sp[:, :, 3] > 0
                comp[m2] = sp[m2]
                if ri == 0:
                    for layer in (hairs[0], faces[0]):
                        mm = layer[:, :, 3] > 0
                        comp[mm] = layer[mm]
                im = Image.fromarray(comp, 'RGBA').resize((W * 6, H * 6), Image.NEAREST)
                sheet_img.alpha_composite(im, (ci * W * 6, ri * H * 6))
        import time
        p = '/workspace/tmp-chibi/parts-%d.png' % int(time.time())
        sheet_img.save(p)
        print(p)
        return

    sprites = {'body-m': bodies['m'], 'body-f': bodies['f']}
    for i, sp in enumerate(cloths):
        sprites['cloth-%02d' % (i + 1)] = sp
    for i, sp in enumerate(shoes):
        sprites['shoe-%02d' % (i + 1)] = sp
    for i, sp in enumerate(hats):
        sprites['hat-%02d' % (i + 1)] = sp
    for i, sp in enumerate(accs):
        sprites['acc-%02d' % (i + 1)] = sp
    for i, sp in enumerate(backs):
        sprites['back-%02d' % (i + 1)] = sp
    for i, sp in enumerate(hairs):
        sprites['hair-%02d' % (i + 1)] = sp
    for i, sp in enumerate(faces):
        sprites['face-%02d' % (i + 1)] = sp
    out = {}
    for k in list(sprites):
        if k in GOLD_BOOST:
            sprites[k] = gold_boost(sprites[k])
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
