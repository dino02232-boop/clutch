#!/usr/bin/env python3
"""crown.js — 정복자(점령 리그) 배당 보너스 단위 테스트.

  python3 -m unittest discover -s tools -p 'test_*.py'

crown.js 를 quickjs 로 그대로 실행해
  1) 내가 1위(완승 1회 이상)인 리그만 점령으로 보는지
  2) 슬립 안의 점령 리그를 중복 없이, 리그 표기 대소문자와 무관하게 찾는지
  3) crown 표시가 점령 리그 픽에만, 원본을 건드리지 않고 붙는지
  4) 배당 계산(부스터·정복자, 마지막 한 번 반올림)이 settle_bets.py 와 같은 값을 내는지
  5) 상수(MULT)와 영토 id 가 서버 정산·지도 집계와 어긋나지 않는지,
     betting.js 를 쓰는 모든 화면이 crown.js 를 먼저 싣는지
를 확인한다. 여기서 어긋나면 화면의 예상 획득과 실제 정산이 달라진다.
"""
import json
import os
import re
import sys
import unittest

import quickjs

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import settle_bets as sb          # noqa: E402
import build_map_stats as bms     # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

FAKE_MAP = {
    "leagues": {
        "EPL": {"standings": [{"uid": "me", "wins": 2}]},
        "LALIGA": {"standings": [{"uid": "other", "wins": 3}, {"uid": "me", "wins": 1}]},
        "BUNDES": {"standings": []},
        "SERIEA": {"standings": [{"uid": "me", "wins": 0}]},
        "UCL": {"standings": [{"uid": "me", "wins": 1}]},
        "UEL": {"standings": [{"uid": "x", "wins": 1}]},
    }
}


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding='utf-8') as f:
        return f.read()


def load():
    ctx = quickjs.Context()
    ctx.eval('var window = {};')
    ctx.eval(read('crown.js'))
    return ctx


def js(ctx, expr):
    """표현식을 실행해 JSON 으로 받아 온다(quickjs 는 문자열만 안전하게 넘긴다)."""
    return json.loads(str(ctx.eval('JSON.stringify(%s)' % expr)))


class CrownRulesTest(unittest.TestCase):
    def setUp(self):
        self.ctx = load()

    def test_ranked_leagues_and_percents(self):
        got = js(self.ctx, "window.VERSUS_CROWN.myLeagues('me', %s)" % json.dumps(FAKE_MAP))
        # EPL 1위(+30), LALIGA 2위(+20), UCL 1위(+30). 완승 0회(공석)·4위 이하는 빠진다.
        self.assertEqual(got, ['EPL', 'LALIGA', 'UCL'])
        self.assertEqual(js(self.ctx, "window.VERSUS_CROWN.pctFor('me', ['LALIGA'], %s)" % json.dumps(FAKE_MAP)), 20)
        self.assertEqual(js(self.ctx, "window.VERSUS_CROWN.pctFor('me', ['EPL','UCL'], %s)" % json.dumps(FAKE_MAP)), 30)
        self.assertEqual(js(self.ctx, "window.VERSUS_CROWN.pctFor('me', ['SERIEA'], %s)" % json.dumps(FAKE_MAP)), 0)
        self.assertEqual(js(self.ctx, "window.VERSUS_CROWN.rankOf('me', 'laliga', %s)" % json.dumps(FAKE_MAP)), 2)

    def test_no_user_is_no_territory(self):
        self.assertEqual(js(self.ctx, "window.VERSUS_CROWN.myLeagues('', %s)" % json.dumps(FAKE_MAP)), [])

    def test_crown_of_ignores_case_and_duplicates(self):
        picks = [{"league": "laliga"}, {"league": "LALIGA"}, {"league": "EPL"}, {"league": "NBA"}]
        got = js(self.ctx, "window.VERSUS_CROWN.crownOf(%s, ['LALIGA','EPL'])" % json.dumps(picks))
        self.assertEqual(got, ['LALIGA', 'EPL'])

    def test_mark_writes_the_percent(self):
        picks = [{"league": "laliga", "pick": "home"}, {"league": "NBA", "pick": "away"}]
        out = js(self.ctx, "window.VERSUS_CROWN.mark(%s, 'me', %s)" % (json.dumps(picks), json.dumps(FAKE_MAP)))
        self.assertEqual(out[0].get('crown'), 20)          # LALIGA 2위 → +20%
        self.assertNotIn('crown', out[1])
        self.assertNotIn('crown', picks[0])                # 원본은 그대로

    def test_has_mark(self):
        self.assertTrue(js(self.ctx, "window.VERSUS_CROWN.hasMark([{crown:30}])"))
        self.assertFalse(js(self.ctx, "window.VERSUS_CROWN.hasMark([{crown:0},{}])"))

    def test_apply_multiplies_once_and_rounds_once(self):
        # 2.85 × 2.85 = 8.1225 → 1위(+30%) 10.56, 부스터(×2)만 16.25, 둘 다 21.12, 없으면 그대로.
        self.assertAlmostEqual(js(self.ctx, "window.VERSUS_CROWN.apply(8.1225, 1, 30)"), 10.56)
        self.assertAlmostEqual(js(self.ctx, "window.VERSUS_CROWN.apply(8.1225, 2, 0)"), 16.25)
        self.assertAlmostEqual(js(self.ctx, "window.VERSUS_CROWN.apply(8.1225, 2, 30)"), 21.12)
        self.assertAlmostEqual(js(self.ctx, "window.VERSUS_CROWN.apply(8.1225, 1, 20)"), 9.75)
        self.assertAlmostEqual(js(self.ctx, "window.VERSUS_CROWN.apply(8.1225, 1, 0)"), 8.1225)

    def test_apply_matches_server_rounding(self):
        """화면(crown.js)과 정산(settle_bets.round_half_up)이 모든 조합에서 같은 값."""
        bases = [1.01, 1.23, 1.005, 1.2345, 2.345, 3.4567, 8.1225, 9.999, 12.3456, 99.99]
        for boost in (False, True):
            for pct in (0, 10, 20, 30):
                for base in bases:
                    expr = "window.VERSUS_CROWN.apply(%r, %r, %d)" % (
                        base, sb.BOOST_MULT if boost else 1, pct)
                    got = js(self.ctx, expr)
                    factor = 1.0
                    if boost:
                        factor *= sb.BOOST_MULT
                    if pct:
                        factor *= 1 + pct / 100.0
                    want = base if factor == 1.0 else sb.round_half_up(base * factor, 2)
                    self.assertAlmostEqual(
                        got, want, places=9,
                        msg='base=%s boost=%s crown=%s: js=%s py=%s' % (base, boost, pct, got, want))

    def test_constants_match_server(self):
        self.assertAlmostEqual(js(self.ctx, "window.VERSUS_CROWN.MULT"), 1.3)
        self.assertEqual(js(self.ctx, "window.VERSUS_CROWN.LEAGUES"), bms.LEAGUE_IDS)

    def test_every_betting_page_loads_crown_first(self):
        for name in ('games.html', 'index.html', 'board.html', 'map.html', 'ranking.html', 'shop.html'):
            src = read(name)
            self.assertRegex(src, r'<script src="crown\.js\?v=', '%s: crown.js 없음' % name)
            self.assertLess(src.index('crown.js?v='), src.index('betting.js?v='),
                            '%s: crown.js 는 betting.js 보다 먼저 실려야 한다' % name)
        games = read('games.html')
        self.assertLess(games.index('map-data.js'), games.index('betting.js?v='),
                        'games.html: 정복자 판정에 쓸 map-data.js 가 먼저 실려야 한다')

    def test_betting_applies_crown(self):
        src = read('betting.js')
        self.assertIn('window.VERSUS_CROWN', src)
        self.assertIn('CROWN.mark(', src, '베팅 문서의 픽에 crown 표시를 남겨야 정산이 보너스를 안다')
        self.assertIn('crownLeagues', src)

    def test_bet_card_shows_badge(self):
        src = read('betcard.js')
        self.assertIn('정복자', src)
        self.assertRegex(src, r'x\.crown\s*===\s*true')

    def test_rules_need_no_new_field(self):
        """새 필드를 만들지 않았으니 firestore.rules 재게시가 필요 없다는 전제 확인 —
        베팅 생성 규칙이 picks 안의 항목 모양을 검사하지 않아야 crown 표시가 통과한다."""
        src = read('firestore.rules')
        bets = src[src.index('match /bets/{uid}/items/{betId}'):]
        bets = bets[:bets.index('match /posts/')]
        self.assertIn("request.resource.data.picks is list", bets)
        self.assertNotIn('picks[', bets, '픽 항목을 검사하면 crown 표시가 막힌다')
        self.assertIn("'boost','shield'", bets)


if __name__ == '__main__':
    unittest.main(verbosity=2)
