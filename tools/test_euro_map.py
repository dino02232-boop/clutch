#!/usr/bin/env python3
"""tools/build_map_stats.py 집계 단위 테스트 — 유럽 지도(map.html)의 점령자 규칙.

확인하는 것(사용자 확정 기준):
  · 점령자 = 그 리그 경기 픽이 적중(won)한 **횟수** 1위 (슬립 단위가 아니라 leg 단위)
  · 동률이면 ① 그 리그 적중률 ② 그 리그 순수익 순
  · 적중자가 없으면 그 리그는 비어 있다(공석)
  · 적중 슬립의 push leg 는 적중으로 세지 않는다
  · 미적중(lost) 슬립에서도 적중한 leg 는 센다 (outcomes 기록)
  · UCL·UEL 도 4대 리그와 똑같이 센다

실행:  cd tools && python3 -m unittest test_euro_map -v
       (저장소 루트에서) python3 -m unittest discover -s tools -p 'test_*.py'
"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import build_map_stats as bm  # noqa: E402


def pick(league, game="g1", side="home", market="moneyline"):
    return {"gameId": game, "league": league, "market": market, "pick": side,
            "line": "", "odds": -110, "decimal": 1.9091,
            "away": "A", "home": "B"}


def bet(uid, picks, status="won", stake=1000, payout=1909, outcomes=None, **kw):
    b = {"uid": uid, "picks": picks, "status": status, "stake": stake,
         "payout": payout, "combinedOdds": 1.91}
    if outcomes is not None:
        b["outcomes"] = outcomes
    b.update(kw)
    return b


USERS = {}


class AggregateTest(unittest.TestCase):
    def agg(self, bets):
        return bm.aggregate(bets, {}, USERS)

    def test_counts_legs_not_slips(self):
        # 두 슬립 모두 EPL 1픽 적중 → 적중 2회.
        out = self.agg([
            bet("u1", [pick("EPL")], payout=1909),
            bet("u1", [pick("EPL")], payout=1909),
            bet("u2", [pick("EPL")], payout=1909),
        ])
        epl = out["leagues"]["EPL"]
        self.assertEqual(epl["standings"][0]["uid"], "u1")
        self.assertEqual(epl["standings"][0]["wins"], 2)
        self.assertEqual(epl["standings"][1]["wins"], 1)
        self.assertEqual(epl["wins"], 3)

    def test_multi_league_slip_counts_each_leg(self):
        picks = [pick("EPL"), pick("LALIGA"), pick("BUNDES")]
        out = self.agg([bet("u1", picks, payout=6000)])
        for lid in ("EPL", "LALIGA", "BUNDES"):
            self.assertEqual(out["leagues"][lid]["standings"][0]["wins"], 1)
        self.assertEqual(out["leagues"]["SERIEA"]["standings"], [])

    def test_push_leg_is_not_a_hit(self):
        out = self.agg([bet("u1", [pick("EPL"), pick("EPL", game="g2")],
                            outcomes=["win", "push"], payout=1909)])
        row = out["leagues"]["EPL"]["standings"][0]
        self.assertEqual(row["wins"], 1)
        self.assertEqual(row["settled"], 2)
        self.assertEqual(row["rate"], 50.0)

    def test_lost_slip_still_counts_winning_leg(self):
        out = self.agg([bet("u1", [pick("EPL"), pick("LALIGA")],
                            status="lost", payout=0,
                            outcomes=["win", "loss"])])
        self.assertEqual(out["leagues"]["EPL"]["standings"][0]["wins"], 1)
        self.assertEqual(out["leagues"]["LALIGA"]["standings"][0]["wins"], 0)
        rows = out["leagues"]["LALIGA"]["standings"]
        self.assertEqual(rows[0]["rate"], 0.0)

    def test_unknown_leg_is_skipped_not_counted(self):
        out = self.agg([bet("u1", [pick("EPL")], status="lost", payout=0,
                            outcomes=[""])])
        self.assertEqual(out["leagues"]["EPL"]["standings"], [])

    def test_won_slip_without_outcomes_counts_all_legs(self):
        out = self.agg([bet("u1", [pick("EPL"), pick("EPL", game="g2")])])
        self.assertEqual(out["leagues"]["EPL"]["standings"][0]["wins"], 2)

    def test_tie_breaks_rate_then_total_profit(self):
        # 적중 2회 동률: 적중률 높은 쪽 → 그래도 같으면 총 수익(users.totalProfit) 높은 쪽.
        a = bet("ua", [pick("EPL")], outcomes=["win"], payout=2000, stake=1000)     # 1/1 = 100%
        a2 = bet("ua", [pick("EPL", game="g2")], outcomes=["win"], payout=2000, stake=1000)
        b = bet("ub", [pick("EPL")], outcomes=["win"], payout=1500, stake=1000)     # 1/1 = 100%, 수익 낮음
        b2 = bet("ub", [pick("EPL", game="g2")], outcomes=["win"], payout=1500, stake=1000)
        c = bet("uc", [pick("EPL")], outcomes=["win"], payout=3000, stake=1000)
        c2 = bet("uc", [pick("EPL", game="g2")], outcomes=["win"], payout=3000, stake=1000)
        c3 = bet("uc", [pick("EPL", game="g3")], outcomes=["loss"], status="lost", payout=0, stake=1000)
        # a·b·c 모두 2회 적중. 적중률 a=b=100%, c=66.7% → c 가 뒤. 총 수익은 b(900) > a(100).
        bm_users = {"ua": {"totalProfit": 100}, "ub": {"totalProfit": 900}, "uc": {"totalProfit": 5000}}
        out = bm.aggregate([a, a2, b, b2, c, c2, c3], {}, bm_users)
        order = [r["uid"] for r in out["leagues"]["EPL"]["standings"]]
        self.assertEqual(order, ["ub", "ua", "uc"])

    def test_ucl_and_uel_counted_like_leagues(self):
        out = self.agg([
            bet("u1", [pick("UCL")], payout=1909),
            bet("u2", [pick("UEL")], payout=1909),
            bet("u2", [pick("UEL", game="g2")], payout=1909),
        ])
        self.assertEqual(out["leagues"]["UCL"]["standings"][0]["uid"], "u1")
        self.assertEqual(len(out["leagues"]["UEL"]["standings"]), 1)
        self.assertEqual(out["leagues"]["UEL"]["standings"][0]["wins"], 2)

    def test_open_slip_ignored(self):
        out = self.agg([bet("u1", [pick("EPL")], status="open", payout=0)])
        self.assertEqual(out["leagues"]["EPL"]["standings"], [])

    def test_unknown_league_ignored(self):
        out = self.agg([bet("u1", [pick("NBA")], payout=1909)])
        self.assertEqual(sum(len(v["standings"]) for v in out["leagues"].values()), 0)

    def test_empty_is_placeholder(self):
        out = self.agg([])
        self.assertEqual(sorted(out["leagues"].keys()), sorted(bm.LEAGUE_IDS))
        self.assertEqual(len(out["leagues"]), 6)
        self.assertEqual(out["meta"]["slips"], 0)


class ResolveGameTest(unittest.TestCase):
    def test_game_id_order_and_scores(self):
        # soccer-{away}-{home}-{YYYYMMDD} (tools/fetch_soccer.py 와 같은 형식)
        cache = {("UCL", "20261125"): {("bar", "sab"): (4, 1)}}
        g = bm.resolve_game({"gameId": "soccer-bar-sab-20261125", "league": "UCL",
                             "start": "2026-11-25T21:00:00Z"}, cache)
        self.assertEqual(g["result"], {"state": "final", "awayScore": 4, "homeScore": 1})
        self.assertEqual(g["sport"], "soccer")

    def test_finds_game_one_day_earlier(self):
        # KST 로 넘어간 경기는 ESPN(미국 동부) 날짜가 하루 앞선다.
        cache = {("UCL", "20261124"): {("dor", "ars"): (1, 1)}}
        g = bm.resolve_game({"gameId": "soccer-dor-ars-20261125", "league": "UCL",
                             "start": "2026-11-25T04:00:00Z"}, cache)
        self.assertIsNotNone(g)
        self.assertEqual(g["result"]["homeScore"], 1)

    def test_unknown_game_is_none(self):
        self.assertIsNone(bm.resolve_game({"gameId": "soccer-aaa-bbb-20260101",
                                           "league": "EPL", "start": ""}, {}))
        self.assertIsNone(bm.resolve_game({"gameId": "nba-123", "league": "EPL"}, {}))

    def test_resolved_game_gives_leg_outcome(self):
        # data.js 에 없는(지워진) 경기도 ESPN 점수로 적중/미적중을 가른다.
        from datetime import datetime
        before = datetime(2026, 11, 25, 10, 0, tzinfo=__import__("datetime").timezone.utc)
        pick_win = dict(pick("UCL", game="soccer-bar-sab-20261125", side="away"),
                        start="2026-11-25T21:00:00Z")
        pick_loss = dict(pick("UCL", game="soccer-bar-sab-20261125", side="home"),
                         start="2026-11-25T21:00:00Z")
        cache = {("UCL", "20261125"): {("bar", "sab"): (4, 1)}}
        self.assertEqual(bm.leg_outcomes(bet("u1", [pick_win], createdAt=before), {}, cache=cache), ["win"])
        self.assertEqual(bm.leg_outcomes(bet("u1", [pick_loss], createdAt=before), {}, cache=cache), ["loss"])

    def test_saved_outcomes_win_over_fetch(self):
        # 정산 때 남긴 기록이 있으면 ESPN 을 부르지 않는다.
        b = bet("u1", [pick("UCL", game="soccer-bar-sab-20261125")], outcomes=["loss"], status="lost", payout=0)
        self.assertEqual(bm.leg_outcomes(b, {}, cache={}), ["loss"])


class FileTest(unittest.TestCase):
    def test_placeholder_file_shape(self):
        """저장소에 있는 map-data.js 가 리그 여섯 개를 담고 문법이 맞는지(문자열 수준)."""
        root = Path(__file__).resolve().parent.parent
        src = (root / "map-data.js").read_text(encoding="utf-8")
        self.assertIn("window.VERSUS_MAP", src)
        for lid in bm.LEAGUE_IDS:
            self.assertIn('"%s"' % lid, src)


if __name__ == "__main__":
    unittest.main()
