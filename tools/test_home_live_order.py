#!/usr/bin/env python3
"""홈 LIVE 경기 줄이 '홈 : 원정' 순서로 그려지는지 확인하는 회귀 테스트.

2026-12-02: 전체 탭 위 LIVE 목록(homeLiveRowHTML)만 미국식 '원정 : 홈'으로
뒤집혀 있어 팀 순서와 점수가 경기 카드와 반대로 보였다. 다시 뒤집히지 않게
렌더 결과의 팀·점수 순서를 문자열로 확인한다.

quickjs 가 없으면(예: GitHub Actions 러너) 건너뛴다. 그때는 CI 의 `node --check`
와 브라우저 확인이 문법·화면을 맡는다.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = (ROOT / "app.js").read_text(encoding="utf-8")


def grab_function(name):
    """`function name(...) { ... }` 본문을 중괄호 깊이로 잘라 온다."""
    m = re.search(r"\n  function %s\([^)]*\) \{" % re.escape(name), SRC)
    if not m:
        raise SystemExit("missing function " + name)
    start = m.start() + 3          # '\n  ' 다음, function 키워드부터
    i = SRC.index("{", m.end() - 1)
    depth = 0
    j = i
    while j < len(SRC):
        c = SRC[j]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return SRC[start:j + 1]
        j += 1
    raise SystemExit("unterminated function " + name)


GEOMETRY = r"""
var VS_MARK = 'VS';
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function sportMeta(sport) { return { name: sport === 'basketball' ? 'NBA' : sport, icon: 'x' }; }
function liveDetailNow(g) { return '4Q 31.8'; }
function crestHTML(g, side) { return '<i class="crest">' + side + '</i>'; }
"""


def main():
    try:
        import quickjs
    except ImportError:
        print("SKIP quickjs 없음 — tools/test_home_live_order.py")
        return 0

    ctx = quickjs.Context()
    ctx.eval(GEOMETRY)
    ctx.eval(grab_function("homeLiveRowHTML"))
    ctx.eval("""
      var game = {
        id: 'nba-1', sport: 'basketball', league: 'NBA', start: '2026-12-02T09:30:00+09:00',
        home: { name: '마이애미 히트', abbr: 'MIA' },
        away: { name: '애틀랜타 호크스', abbr: 'ATL' },
        result: { state: 'live', homeScore: 102, awayScore: 100, detail: '4Q 31.8' }
      };
      var html = homeLiveRowHTML({ g: game, date: '2026-12-02' });
    """)
    html = ctx.get("html")

    checks = [
        ("홈 팀이 점수보다 앞", html.index("hl-name\">마이애미 히트") < html.index("hl-score")),
        ("원정 팀이 점수 뒤", html.index("hl-name\">애틀랜타 호크스") > html.index("hl-score")),
        ("점수가 102 : 100", "<b>102</b><i>:</i><b>100</b>" in html),
        ("홈 팀 칸이 왼쪽(먼저)", html.index("hl-tm home") < html.index("hl-tm away")),
        ("읽어 주는 순서도 홈 먼저",
         "마이애미 히트 102 대 100 애틀랜타 호크스" in html),
    ]
    bad = [name for name, ok in checks if not ok]
    for name, ok in checks:
        print(("OK   " if ok else "FAIL ") + name)
    if bad:
        print("\n렌더 결과:\n" + html)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
