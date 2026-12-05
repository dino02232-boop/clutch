#!/usr/bin/env python3
"""캐릭터 기준표 템플릿 — 32×64 캔버스에 파츠 슬롯 경계를 그린다.

  python3 tools/dot/make_template.py

결과: tools/dot/template-32x64.png (12배 확대, 슬롯 라벨 포함)

좌표는 build_sheet_parts.py 의 CONFIG 와 같은 값이어야 한다.
여기 값이 바뀌면 SPEC.md 도 같이 고친다.
"""
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W, H = 32, 64
S = 12                      # 확대 배율
OUT = os.path.join(ROOT, 'tools', 'dot', 'template-32x64.png')

# build_sheet_parts.py CONFIG 와 동일
NECK_ROWS = (20, 23)        # 목
CLOTH_FIT = (23, 59)        # 옷 (어깨선 23행 ~ 밑단 59행)
CUFF = 59                   # 바지 끝 / 발목
SHOE_BOTTOM = 63            # 발바닥
SHOE_X = (6, 25)            # 한 켤레 폭
HAT_BRIM = 8                # 모자 챙
HAT_W = 14
ACC_ROW = 25                # 장신구
ACC_W = 7
BACK_ROW = 45               # 등 장비 중심
BACK_H = 36
CHEEK = (16, 12)            # 얼굴(볼) 중심
FACE_W = 9
BODY_NECK = 20


def main():
    img = Image.new('RGBA', (W * S, H * S), (26, 24, 34, 255))
    d = ImageDraw.Draw(img, 'RGBA')

    def px_grid():
        for x in range(0, W + 1, 1):
            a = 40 if x % 8 else 90
            d.line([(x * S, 0), (x * S, H * S)], fill=(255, 255, 255, a))
        for y in range(0, H + 1, 1):
            a = 40 if y % 8 else 90
            d.line([(0, y * S), (W * S, y * S)], fill=(255, 255, 255, a))

    def band(y0, y1, color, label):
        d.rectangle([0, y0 * S, W * S - 1, y1 * S - 1], fill=color)
        d.text((6, y0 * S + 4), label, fill=(255, 255, 255, 235))

    def mark(x, y, color, text):
        d.ellipse([x * S - 4, y * S - 4, x * S + 4, y * S + 4], fill=color)
        d.text((x * S + 8, y * S - 14), text, fill=color)

    px_grid()

    # 몸통 실루엣(참고): 어깨 23행에서 폭 0.66, 발바닥 63행
    body_x0, body_x1 = int(W * (1 - 0.66) / 2), int(W * (1 + 0.66) / 2)
    d.rectangle([body_x0 * S, CLOTH_FIT[0] * S, body_x1 * S, SHOE_BOTTOM * S],
                outline=(120, 220, 170, 220), width=2)

    band(NECK_ROWS[0], NECK_ROWS[1], (240, 180, 90, 60), 'NECK 20-22')
    band(CLOTH_FIT[0], CLOTH_FIT[1], (90, 190, 255, 45), 'CLOTH 23-58 (어깨선~밑단)')
    band(CUFF, SHOE_BOTTOM, (140, 255, 140, 45), 'FOOT 59-63 (바지끝~발바닥)')

    # 모자
    d.rectangle([(CHEEK[0] - HAT_W // 2) * S, (HAT_BRIM - 8) * S,
                 (CHEEK[0] + HAT_W // 2) * S, HAT_BRIM * S],
                outline=(255, 140, 200, 230), width=2)
    d.text((6, (HAT_BRIM - 8) * S), 'HAT brim@8', fill=(255, 140, 200, 235))

    # 장신구
    d.rectangle([(CHEEK[0] - ACC_W // 2) * S, ACC_ROW * S,
                 (CHEEK[0] + ACC_W // 2) * S, (ACC_ROW + 4) * S],
                outline=(255, 230, 120, 230), width=2)
    d.text((6, ACC_ROW * S + 4), 'ACC @25', fill=(255, 230, 120, 235))

    # 등 장비
    d.rectangle([2 * S, (BACK_ROW - BACK_H // 2) * S,
                 (W - 2) * S, (BACK_ROW + BACK_H // 2) * S],
                outline=(180, 180, 255, 150), width=2)
    d.text((6, (BACK_ROW - BACK_H // 2) * S + 4), 'BACK (behind body, center@45)',
           fill=(180, 180, 255, 235))

    # 신발 폭
    d.rectangle([SHOE_X[0] * S, (SHOE_BOTTOM - 12) * S, SHOE_X[1] * S, SHOE_BOTTOM * S],
                outline=(120, 255, 160, 230), width=2)
    d.text((6, (SHOE_BOTTOM - 12) * S), 'SHOES x6-25, foot row 63',
           fill=(120, 255, 160, 235))

    mark(CHEEK[0], CHEEK[1], (255, 90, 90, 255), 'CHEEK anchor 16,12')
    mark(W // 2, BODY_NECK, (255, 255, 255, 255), 'body neck 20')

    d.text((6, H * S - 18), 'VERSUS 32x64 · 화면 viewBox 16x32 (2x)', fill=(255, 255, 255, 200))

    img.convert('RGB').save(OUT)
    print(OUT)


if __name__ == '__main__':
    main()
