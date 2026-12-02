#!/usr/bin/env python3
"""유럽 지도 SVG 경로 생성 — Natural Earth 110m 국가 경계를 단순화해 map-geo.js 로 저장.

map.html 은 이 파일(window.VERSUS_MAP_GEO)만 읽어 지도를 그린다. 브라우저에서 외부
지도 타일·GeoJSON 을 받아 오지 않으므로 첫 화면이 바로 뜬다.

  python3 tools/build_map_geo.py [ne_110m_admin_0_countries.geojson]

입력 파일이 없으면 Natural Earth 벡터 저장소의 110m GeoJSON 을 받아 캐시에 둔다.
경계는 bbox 로 자르고 Douglas–Peucker 로 단순화한다(도트 지도라 0.07°면 충분).
"""
import json
import math
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_URL = ("https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@v5.1.2/"
           "geojson/ne_110m_admin_0_countries.geojson")

# 지도 범위(경도·위도) — 대서양 섬 영토(UCL·UEL)가 들어갈 서쪽 여백을 포함한다.
LON0, LON1 = -26.5, 22.5
LAT0, LAT1 = 34.2, 64.0
LAT_REF = 50.0                    # 이 위도에서 경도 1°의 가로 길이를 기준으로 삼는다
SCALE = 340.0 / ((LON1 - LON0) * math.cos(math.radians(LAT_REF)))
TOLERANCE = 0.07                  # 단순화 허용 오차(도)

# 지도에 그릴 나라(유럽 + 지중해 남안). 여기 없는 나라는 그리지 않는다.
EUROPE = {
    "Albania", "Andorra", "Austria", "Belarus", "Belgium", "Bosnia and Herzegovina",
    "Bulgaria", "Croatia", "Czechia", "Denmark", "Estonia", "Finland", "France",
    "Germany", "Greece", "Hungary", "Ireland", "Italy", "Kosovo", "Latvia",
    "Liechtenstein", "Lithuania", "Luxembourg", "Malta", "Moldova", "Monaco",
    "Montenegro", "Netherlands", "North Macedonia", "Norway", "Poland", "Portugal",
    "Romania", "Russia", "San Marino", "Serbia", "Slovakia", "Slovenia", "Spain",
    "Sweden", "Switzerland", "Turkey", "Ukraine", "United Kingdom",
    "Vatican", "Cyprus",
    # 지중해 남안 — 지도의 아래쪽 맥락만 잡아 준다.
    "Morocco", "Algeria", "Tunisia", "Libya",
}

# 지도에서 색으로 강조하는 리그 국가(4대 리그).
HIGHLIGHT = {"United Kingdom": "EPL", "Spain": "LALIGA", "Germany": "BUNDES", "Italy": "SERIEA"}

# 지도 위 점령 표시(핀)를 놓는 자리 — 나라 안에서 캐릭터가 가려지지 않는 지점.
ANCHORS = {"EPL": (-2.6, 54.2), "LALIGA": (-3.6, 40.0), "BUNDES": (10.2, 51.0), "SERIEA": (12.6, 43.4)}


def project(lon, lat):
    return ((lon - LON0) * math.cos(math.radians(LAT_REF)) * SCALE,
            (LAT1 - lat) * SCALE)


def clip_ring(ring, lon0=LON0, lon1=LON1, lat0=LAT0, lat1=LAT1):
    """링(점 목록)을 bbox 로 자른다(Sutherland–Hodgman). 러시아·터키처럼 넓은 나라용."""
    def clip_edge(pts, inside, intersect):
        out = []
        for i, cur in enumerate(pts):
            prev = pts[i - 1]
            if inside(cur):
                if not inside(prev):
                    out.append(intersect(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(intersect(prev, cur))
        return out

    def at_lon(a, b, lon):
        t = (lon - a[0]) / (b[0] - a[0])
        return (lon, a[1] + t * (b[1] - a[1]))

    def at_lat(a, b, lat):
        t = (lat - a[1]) / (b[1] - a[1])
        return (a[0] + t * (b[0] - a[0]), lat)

    pts = list(ring)
    pts = clip_edge(pts, lambda p: p[0] >= lon0, lambda a, b: at_lon(a, b, lon0))
    if not pts:
        return []
    pts = clip_edge(pts, lambda p: p[0] <= lon1, lambda a, b: at_lon(a, b, lon1))
    if not pts:
        return []
    pts = clip_edge(pts, lambda p: p[1] >= lat0, lambda a, b: at_lat(a, b, lat0))
    if not pts:
        return []
    return clip_edge(pts, lambda p: p[1] <= lat1, lambda a, b: at_lat(a, b, lat1))


def rdp(points, tol):
    """Douglas–Peucker 단순화."""
    if len(points) < 3:
        return points
    start, end = points[0], points[-1]
    dx, dy = end[0] - start[0], end[1] - start[1]
    norm = math.hypot(dx, dy)
    best_i, best_d = 0, -1.0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        if norm == 0:
            d = math.hypot(px - start[0], py - start[1])
        else:
            d = abs(dy * (px - start[0]) - dx * (py - start[1])) / norm
        if d > best_d:
            best_i, best_d = i, d
    if best_d <= tol:
        return [start, end]
    left = rdp(points[:best_i + 1], tol)
    right = rdp(points[best_i:], tol)
    return left[:-1] + right


def ring_area(pts):
    a = 0.0
    for i in range(len(pts) - 1):
        a += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1]
    return a / 2.0


def ring_ok(pts):
    """bbox 로 자른 뒤 남은 링이 그릴 만한 조각인지 확인한다.

    경계를 스치는 나라(러시아·터키 등)를 자르면 폭이 0 에 가까운 가는 조각이 생기는데,
    이런 조각은 shoelace 넓이가 크게 나와도 자기 자신을 겹쳐 그리면서 다른 나라
    (프랑스를 덮는 구멍)를 만들어 버린다. 그래서 가로·세로 폭과 실제 넓이를 함께 본다.
    """
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    if w < 1.0 or h < 1.0:
        return False
    a = abs(ring_area(pts))
    # 단순한 다각형의 넓이는 bbox 넓이를 넘을 수 없다. 넘으면 자기 자신을 겹쳐 그린
    # 조각(자르기 실패)이라 다른 나라를 구멍으로 만든다.
    if a > w * h * 1.05:
        return False
    return a >= 2.5


def ring_path(ring):
    pts = rdp([project(x, y) for x, y in ring], TOLERANCE)
    if len(pts) < 3 or not ring_ok(pts):
        return ""
    cmds = ["M%.1f %.1f" % pts[0]]
    for p in pts[1:]:
        cmds.append("L%.1f %.1f" % p)
    cmds.append("Z")
    return "".join(cmds)


def inside(pt, ring):
    """점이 링 안에 있는가(ray casting). 링은 닫힌 점 목록."""
    x, y = pt
    hit = False
    for i in range(len(ring) - 1):
        x1, y1 = ring[i]
        x2, y2 = ring[i + 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def dot_path(polygons, step=4.6, size=2.5):
    """다각형들 안쪽 격자에 도트(작은 사각형)를 찍어 하나의 path 로 만든다.

    polygons = [(바깥 링, [구멍 링, …]), …]. 구멍(포르투갈처럼 다른 나라가 들어앉은
    자리)은 비워 둔다.

    브라우저의 <pattern> 채우기는 큰 path 에서 일부 영역을 비워 버리는 경우가 있어
    (크롬에서 프랑스가 구멍처럼 비었다) 도트를 좌표로 직접 찍는다. 인쇄물의 망점처럼
    같은 간격으로 찍히고, path 하나라 렌더링도 가볍다.
    """
    out = []
    y = 0.0
    h = (LAT1 - LAT0) * SCALE
    w = (LON1 - LON0) * math.cos(math.radians(LAT_REF)) * SCALE
    while y <= h:
        x = 0.0
        while x <= w:
            for outer, holes in polygons:
                if inside((x, y), outer) and not any(inside((x, y), hole) for hole in holes):
                    out.append("M%.1f %.1fh%gv%gh-%gz" % (x, y, size, size, size))
                    break
            x += step
        y += step
    return "".join(out)


def path_of(ring):
    pts = rdp(ring, TOLERANCE)
    if len(pts) < 3 or not ring_ok(pts):
        return ""
    cmds = ["M%.1f %.1f" % pts[0]]
    for p in pts[1:]:
        cmds.append("L%.1f %.1f" % p)
    cmds.append("Z")
    return "".join(cmds)


def feature_rings(geom):
    """GeoJSON 지오메트리 → [ (바깥 링, [구멍 링…]), … ] (화면 좌표로 투영).

    자르지 않고 그대로 투영한다. 화면 밖으로 나간 부분은 SVG 가 viewBox 에서 잘라 주고,
    자르기(Sutherland–Hodgman)로 생기던 가는 조각·자기 겹침(다른 나라를 구멍으로 만들던
    문제)이 아예 없어진다. 화면과 겹치지 않는 링만 버린다.
    """
    polys = []
    if geom["type"] == "Polygon":
        polys = [geom["coordinates"]]
    elif geom["type"] == "MultiPolygon":
        polys = geom["coordinates"]
    w = (LON1 - LON0) * math.cos(math.radians(LAT_REF)) * SCALE
    h = (LAT1 - LAT0) * SCALE
    out = []
    for poly in polys:
        rings = []
        for ring in poly:
            pts = [project(float(x), float(y)) for x, y in ring]
            if len(pts) > 1 and pts[0] != pts[-1]:
                pts.append(pts[0])
            xs = [p[0] for p in pts] or [0]
            ys = [p[1] for p in pts] or [0]
            if max(xs) < -40 or min(xs) > w + 40 or max(ys) < -40 or min(ys) > h + 40:
                rings.append(None)
                continue
            rings.append(pts if ring_ok(pts) else None)
        if rings and rings[0]:
            out.append((rings[0], [r for r in rings[1:] if r]))
    return out


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "tools", "cache", "ne_110m_admin_0_countries.geojson")
    if not os.path.exists(src):
        os.makedirs(os.path.dirname(src), exist_ok=True)
        print("내려받는 중:", SRC_URL)
        urllib.request.urlretrieve(SRC_URL, src)
    with open(src, encoding="utf-8") as f:
        data = json.load(f)

    land_polys, land_outline = [], []
    countries = {}
    for feat in data["features"]:
        props = feat.get("properties") or {}
        name = props.get("ADMIN") or props.get("NAME")
        if name not in EUROPE:
            continue
        polys = feature_rings(feat["geometry"])
        if not polys:
            continue
        land_polys.extend(polys)
        for outer, holes in polys:
            land_outline.append(path_of(outer))
            land_outline.extend(path_of(h) for h in holes)
        if name in HIGHLIGHT:
            c = countries.setdefault(HIGHLIGHT[name], {"polys": [], "outline": ""})
            c["polys"].extend(polys)
            for outer, holes in polys:
                c["outline"] += path_of(outer)
                c["outline"] += "".join(path_of(h) for h in holes)

    w = (LON1 - LON0) * math.cos(math.radians(LAT_REF)) * SCALE
    h = (LAT1 - LAT0) * SCALE
    payload = {
        "viewBox": "0 0 %.1f %.1f" % (w, h),
        "width": round(w, 1),
        "height": round(h, 1),
        "landOutline": "".join(land_outline),
        "landDots": dot_path(land_polys),
        "countries": {k: {"outline": v["outline"], "dots": dot_path(v["polys"])} for k, v in countries.items()},
        "anchors": {k: [round(project(*v)[0], 1), round(project(*v)[1], 1)] for k, v in ANCHORS.items()},
        "source": "Natural Earth 1:110m admin-0 (public domain)",
    }
    path = os.path.join(ROOT, "map-geo.js")
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    with open(path, "w", encoding="utf-8") as f:
        f.write("/* VERSUS — 유럽 지도 경로. tools/build_map_geo.py 가 생성(직접 고치지 말 것).\n"
                "   출처: Natural Earth 110m admin-0 경계(퍼블릭 도메인). */\n")
        f.write("window.VERSUS_MAP_GEO = " + body + ";\n")
    print("map-geo.js  dots=%.1fKB  total=%.1fKB  %.1f×%.1f" % (
        len(payload["landDots"]) / 1024, os.path.getsize(path) / 1024, w, h))


if __name__ == "__main__":
    main()
