#!/usr/bin/env python3
"""tools/auto_update.py·refresh_results.py 의 배당 보존·평점 재확인 단위 테스트.

실행:  cd tools && python3 -m unittest test_auto_update -v
       (저장소 루트에서) python3 -m unittest discover -s tools -p 'test_*.py'

2026-12-01 제보("끝난 경기 배당이 안 뜬다")를 다시 만들지 않기 위한 것:
- ESPN 이 경기가 끝난 뒤 배당을 내려 새 카드에 odds 가 없을 때, 예전 카드의 odds 를 살리는가
- 그때 다른 값(결과·평점·다음 날 일정)은 새 카드 것을 쓰는가, 카드 모양(들여쓰기·JSON)은 멀쩡한가
- 이미 결과가 있는 경기를 예전 카드로 되돌리는 preserve_finished 와 같이 써도 되는가
- 결과 갱신기가 앞 중괄호 들여쓰기가 다른 카드도 찾고, 평점만 늦게 뜬 경기를 다시 확인하는가
"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import auto_update as au  # noqa: E402
import refresh_results as rr  # noqa: E402

ODDS = {
    "provider": "DraftKings",
    "at": "2026-11-28T06:25:22+09:00",
    "moneyline": {"away": 205, "draw": 275, "home": 120},
    "spread": {"homeLine": "-0.5", "awayLine": "+0.5", "home": -105, "away": -115},
    "total": {"line": "2.5", "over": -110, "under": -110},
    "implied": {"away": 30.1, "draw": 22.4, "home": 47.5},
}


def play(gid, start, odds=None, status="scheduled", result=None, players=None,
         league="EPL", sport="soccer"):
    """data.js 카드 모양의 경기 하나. players 는 [홈 인원, 원정 인원]."""
    game = {
        "id": gid,
        "espnId": "401879226",
        "sport": sport,
        "league": league,
        "leagueFull": "프리미어리그",
        "source": "espn",
        "start": start,
    }
    if odds:
        game["odds"] = odds
    game["away"] = {"name": "브렌트퍼드", "abbr": "BRE", "badges": []}
    game["home"] = {"name": "맨체스터 유나이티드", "abbr": "MUN", "badges": []}
    game["tags"] = [{"text": "EPL · 프리미어리그", "tone": "info"}]
    game["rows"] = [{"kind": "flow", "label": "흐름", "text": "흐름"}]
    details = {
        "teams": [{"side": "away", "name": "브렌트퍼드"},
                  {"side": "home", "name": "맨체스터 유나이티드"}],
        "note": "일정·전적은 ESPN 기준입니다.",
        "fotmobId": 5795532,
    }
    for team, n in zip(details["teams"], players or [0, 0]):
        if n:
            team["players"] = [{"name": "선수%d" % i, "rating": 7.1, "pos": "MF", "starter": True}
                               for i in range(n)]
    game["details"] = details
    if status:
        game["status"] = status
    if result:
        game["result"] = result
        game["status"] = "final"
    return game


def data_js(days):
    """days: [(날짜, [경기 dict])] → data.js 텍스트(실제 파일과 같은 구조)."""
    blocks = []
    for day, games in days:
        body = ",\n\n".join(
            "\n".join(["        " + ln for ln in json.dumps(g, ensure_ascii=False,
                                                           indent=2).splitlines()])
            for g in games)
        blocks.append('    /* ── %s (월) ─────────────────────────────────── */\n'
                      '    {\n      date: "%s",\n      games: [\n%s\n      ]\n    }' % (day, day, body))
    return ('/* CLUTCH — 테스트용 data.js */\n\n'
            'window.CLUTCH_DATA = {\n  version: 1,\n  updatedAt: "2026-12-01T00:00:00+09:00",\n\n'
            '  sports: [ { id: "soccer", name: "축구", icon: "⚽" } ],\n\n'
            '  days: [\n\n%s\n  ]\n};\n' % ",\n\n".join(blocks))


RESULT = {"state": "final", "detail": "종료", "awayScore": 1, "homeScore": 0, "winner": "away"}


class PreserveOddsTest(unittest.TestCase):
    def setUp(self):
        self.before = data_js([
            ("2026-11-29", [play("soccer-bre-mun-20261129", "2026-11-29T21:00:00+09:00",
                                 odds=ODDS, result=dict(RESULT), players=[28, 28]),
                            play("soccer-x-y-20261129", "2026-11-29T23:00:00+09:00",
                                 odds=ODDS, status="scheduled")]),
            ("2026-11-30", [play("soccer-a-b-20261130", "2026-11-30T23:00:00+09:00",
                                 status="scheduled")]),
        ])
        # 일일 재생성 결과: 끝난 경기도 ESPN 이 배당 없이(그리고 결과 없이) 새로 준다.
        self.after = data_js([
            ("2026-11-30", [play("soccer-a-b-20261130", "2026-11-30T23:00:00+09:00",
                                 status="scheduled")]),
            ("2026-12-01", [play("soccer-c-d-20261201", "2026-12-01T23:00:00+09:00",
                                 status="scheduled")]),
        ])

    def test_new_card_without_odds_gets_old_odds(self):
        src, restored = au.preserve_odds(self.before, self.after)
        self.assertEqual(restored, 0)  # after 에 그 경기 카드 자체가 없다
        games = {o["id"]: o for _s, _e, o in au.game_spans(src)}
        self.assertNotIn("odds", games["soccer-a-b-20261130"])

    def test_finished_game_rebuilt_without_odds_keeps_odds(self):
        after = data_js([
            ("2026-11-29", [play("soccer-bre-mun-20261129", "2026-11-29T21:00:00+09:00",
                                 result=dict(RESULT), players=[0, 0])]),
        ])
        src, restored = au.preserve_odds(self.before, after)
        self.assertEqual(restored, 1)
        games = {o["id"]: o for _s, _e, o in au.game_spans(src)}
        game = games["soccer-bre-mun-20261129"]
        self.assertEqual(game["odds"], ODDS)
        self.assertEqual(game["result"], RESULT)         # 새 카드 값 유지
        self.assertNotIn("players", game["details"]["teams"][0])
        self.assertIsNone(au.sanity(src), "배당을 넣은 뒤에도 data.js 형태가 멀쩡해야 한다")

    def test_card_that_already_has_odds_is_untouched(self):
        after = data_js([
            ("2026-11-29", [play("soccer-bre-mun-20261129", "2026-11-29T21:00:00+09:00",
                                 odds=dict(ODDS, provider="Bet365"))]),
        ])
        src, restored = au.preserve_odds(self.before, after)
        self.assertEqual(restored, 0)
        self.assertEqual(src, after)

    def test_odds_kept_next_to_preserve_finished(self):
        # 11-29 카드가 done(결과 있음)이 아니면 예전 카드로 되돌리고,
        # done 인 새 카드는 새 값 + 예전 배당이 된다.
        after = data_js([
            ("2026-11-29", [play("soccer-bre-mun-20261129", "2026-11-29T21:00:00+09:00"),
                            play("soccer-x-y-20261129", "2026-11-29T23:00:00+09:00",
                                 result=dict(RESULT))]),
        ])
        merged, restored = au.preserve_finished(self.before, after)
        self.assertEqual(restored, 1)
        merged, kept = au.preserve_odds(self.before, merged)
        games = {o["id"]: o for _s, _e, o in au.game_spans(merged)}
        self.assertEqual(games["soccer-bre-mun-20261129"]["odds"], ODDS)  # 카드 전체 복원
        self.assertEqual(games["soccer-x-y-20261129"]["odds"], ODDS)      # 배당만 복원
        self.assertEqual(games["soccer-x-y-20261129"]["result"], RESULT)
        self.assertIsNone(au.sanity(merged))

    def test_indentation_is_kept(self):
        after = data_js([
            ("2026-11-29", [play("soccer-bre-mun-20261129", "2026-11-29T21:00:00+09:00")]),
        ])
        src, _n = au.preserve_odds(self.before, after)
        i = src.index('"id": "soccer-bre-mun-20261129"')
        line_start = src.rindex("\n", 0, i) + 1
        self.assertEqual(src[line_start:i], '          ', "카드 멤버 줄은 10칸 들여쓰기")
        brace = src.rindex("{", 0, i)
        self.assertEqual(src[brace - 9:brace + 1], '\n        {', "카드 여는 중괄호는 8칸")

    def test_nba_style_odds_also_kept(self):
        nba = dict(ODDS, provider="Draft Kings")
        before = data_js([("2026-11-30", [play("nba-mia-cle-20261130", "2026-11-30T05:30:00+09:00",
                                               odds=nba, result=dict(RESULT), league="NBA",
                                               sport="basketball")])])
        after = data_js([("2026-11-30", [play("nba-mia-cle-20261130", "2026-11-30T05:30:00+09:00",
                                              result=dict(RESULT), league="NBA",
                                              sport="basketball")])])
        src, restored = au.preserve_odds(before, after)
        self.assertEqual(restored, 1)
        games = {o["id"]: o for _s, _e, o in au.game_spans(src)}
        self.assertEqual(games["nba-mia-cle-20261130"]["odds"], nba)


class RefreshResultsTest(unittest.TestCase):
    def test_finds_cards_with_any_indent(self):
        # 결과 갱신기가 예전에 쓴 카드(앞 중괄호 16칸)도 찾아야 한다.
        src = ('\n                {\n          "id": "soccer-a-b-20261130",\n'
               '          "sport": "soccer",\n          "start": "2026-11-30T23:00:00+09:00"\n'
               '        },\n')
        spans = rr.game_spans(src)
        self.assertEqual(len(spans), 1)
        self.assertEqual(json.loads(src[spans[0][0]:spans[0][1]])["id"],
                         "soccer-a-b-20261130")

    def test_card_text_keeps_indent_and_starts_with_brace(self):
        chunk = '\n          "id": "x"\n        '
        text = rr.card_text({"id": "x", "odds": ODDS}, chunk)
        self.assertTrue(text.startswith("{"))
        self.assertIn('\n          "id"', text)
        self.assertEqual(json.loads(text)["odds"], ODDS)

    def test_needs_ratings_only_finished_soccer_without_players(self):
        g = play("soccer-a-b-20261130", "2026-11-30T23:00:00+09:00", result=dict(RESULT))
        self.assertTrue(rr.needs_ratings(g))
        g2 = play("soccer-a-b-20261130", "2026-11-30T23:00:00+09:00",
                  result=dict(RESULT), players=[28, 27])
        self.assertFalse(rr.needs_ratings(g2))
        g3 = play("nba-a-b-20261130", "2026-11-30T05:30:00+09:00", result=dict(RESULT),
                  sport="basketball")
        self.assertFalse(rr.needs_ratings(g3))
        g4 = play("soccer-a-b-20261130", "2026-11-30T23:00:00+09:00", result=dict(RESULT))
        del g4["details"]["fotmobId"]
        self.assertFalse(rr.needs_ratings(g4), "FotMob 경기를 못 짝지은 카드는 다시 받을 수 없다")

    def test_window(self):
        class A:
            max_age_hours = 30.0
        from datetime import datetime, timedelta, timezone
        kst = timezone(timedelta(hours=9))
        now = datetime(2026, 12, 1, 10, 0, tzinfo=kst)
        g = {"start": "2026-11-30T23:00:00+09:00"}
        self.assertTrue(rr._in_window(g, now, A))
        g_old = {"start": "2026-11-29T23:00:00+09:00"}
        self.assertFalse(rr._in_window(g_old, now, A))
        g_future = {"start": "2026-12-01T23:00:00+09:00"}
        self.assertFalse(rr._in_window(g_future, now, A))


if __name__ == "__main__":
    unittest.main()
