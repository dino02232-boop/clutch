#!/usr/bin/env python3
"""tools/settle_bets.py 단위 테스트.

실행:  cd tools && python3 -m unittest test_settle_bets -v
       (저장소 루트에서) python3 -m unittest discover -s tools -p 'test_*.py'

2026-11-25 제보(IMG_2474) 4픽 슬립이 '베팅중'에 멈춘 문제를 다시 만들지 않기 위한 것:
- 경기 종료 뒤 data.js 의 odds 가 None 이 된 경기
- 베팅한 뒤 data.js 의 배당·기준점이 바뀐 경기
- 다폴에서 한 leg 만 적중하고 나머지가 미적중인 슬립
을 정상 정산(lost, payout 0)하는지 확인한다.
"""
import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import settle_bets as sb  # noqa: E402

KST = timezone(timedelta(hours=9))
BET_AT = datetime(2026, 11, 24, 18, 42, tzinfo=KST)      # IMG_2474 슬립 생성 시각
START = "2026-11-25T02:45:00+09:00"                      # 갈라타사라이 vs 애스턴 빌라 시작


def make_game(**over):
    """갈라타사라이 vs 애스턴 빌라(1:0 종료, 배당 내려감)와 같은 모양의 경기."""
    game = {
        "id": "soccer-avl-gal-20261125",
        "sport": "soccer",
        "start": START,
        "odds": None,
        "result": {"state": "final", "awayScore": 0, "homeScore": 1},
    }
    game.update(over)
    return game


def make_pick(**over):
    pick = {"gameId": "soccer-avl-gal-20261125", "market": "moneyline",
            "pick": "home", "line": "", "odds": 185, "decimal": 2.85}
    pick.update(over)
    return pick


SLIP_PICKS = [
    # 갈라타사라이 vs 애스턴 빌라 — 승무패 홈 2.85배 (적중)
    {"gameId": "gal", "market": "moneyline", "pick": "home", "line": "", "odds": 185, "decimal": 2.85},
    # 코모 vs AEK 아테네 — 핸디캡 홈 -1.5 1.65배 (1:0 → 미적중)
    {"gameId": "como", "market": "spread", "pick": "home", "line": "-1.5", "odds": -154, "decimal": 1.65},
    # 아스널 vs 도르트문트 — 언오버 오버 2.5 1.61배 (1:1 → 미적중)
    {"gameId": "ars", "market": "total", "pick": "over", "line": "2.5", "odds": -164, "decimal": 1.61},
    # 페예노르트 vs FC 포르투 — 언오버 오버 2.5 1.61배 (0:1 → 미적중)
    {"gameId": "fey", "market": "total", "pick": "over", "line": "2.5", "odds": -164, "decimal": 1.61},
]

SLIP_GAMES = {
    # 종료 뒤 data.js 에서 odds 가 내려간 경기
    "gal": make_game(id="gal", odds=None,
                     result={"state": "final", "awayScore": 0, "homeScore": 1}),
    # 배당은 남아 있지만 베팅할 때와 달라진 경기(핸디 -155 / 언오버 -150)
    "como": make_game(id="como", start="2026-11-25T05:00:00+09:00",
                      odds={"moneyline": {"away": 900, "draw": 550, "home": -380},
                            "spread": {"homeLine": "-1.5", "awayLine": "+1.5", "home": -155, "away": 110},
                            "total": {"line": "3.5", "over": -105, "under": -115}},
                      result={"state": "final", "awayScore": 0, "homeScore": 1}),
    "ars": make_game(id="ars", start="2026-11-25T05:00:00+09:00",
                     odds={"moneyline": {"away": 600, "draw": 360, "home": -215},
                           "spread": {"homeLine": "-1.5", "awayLine": "+1.5", "home": 125, "away": -175},
                           "total": {"line": "2.5", "over": -150, "under": 120}},
                     result={"state": "final", "awayScore": 1, "homeScore": 1}),
    "fey": make_game(id="fey", start="2026-11-25T05:00:00+09:00",
                     odds={"moneyline": {"away": -105, "draw": 280, "home": 275},
                           "spread": {"homeLine": "+0.5", "awayLine": "-0.5", "home": -120, "away": -120},
                           "total": {"line": "2.5", "over": -155, "under": 125}},
                     result={"state": "final", "awayScore": 1, "homeScore": 0}),
}


class OddsMissingAfterFinal(unittest.TestCase):
    """경기 종료 뒤 data.js 의 odds 가 None 인 경기(갈라타사라이 vs 애스턴 빌라)."""

    def test_home_moneyline_wins_without_odds(self):
        game = make_game(odds=None)
        self.assertEqual(sb.settle_pick(make_pick(pick="home"), game, BET_AT), "win")

    def test_away_moneyline_loses_without_odds(self):
        game = make_game(odds=None)
        self.assertEqual(sb.settle_pick(make_pick(pick="away", odds=260, decimal=3.6), game, BET_AT), "loss")

    def test_draw_moneyline_in_soccer_without_odds(self):
        game = make_game(odds=None, result={"state": "final", "awayScore": 1, "homeScore": 1})
        self.assertEqual(sb.settle_pick(make_pick(pick="draw", odds=340, decimal=4.4), game, BET_AT), "win")
        self.assertEqual(sb.settle_pick(make_pick(pick="home"), game, BET_AT), "loss")
        self.assertEqual(sb.settle_pick(make_pick(pick="away", odds=260, decimal=3.6), game, BET_AT), "loss")

    def test_two_way_moneyline_draw_is_push(self):
        game = make_game(sport="basketball", odds=None,
                         result={"state": "final", "awayScore": 101, "homeScore": 101})
        self.assertEqual(sb.settle_pick(make_pick(odds=-110, decimal=1.91), game, BET_AT), "push")

    def test_spread_and_total_without_odds(self):
        game = make_game(odds=None, result={"state": "final", "awayScore": 0, "homeScore": 1})
        self.assertEqual(sb.settle_pick(make_pick(market="spread", pick="home", line="-1.5",
                                                  odds=-154, decimal=1.65), game, BET_AT), "loss")
        self.assertEqual(sb.settle_pick(make_pick(market="spread", pick="away", line="+1.5",
                                                  odds=110, decimal=2.1), game, BET_AT), "win")
        self.assertEqual(sb.settle_pick(make_pick(market="spread", pick="home", line="-1",
                                                  odds=-110, decimal=1.91), game, BET_AT), "push")
        self.assertEqual(sb.settle_pick(make_pick(market="total", pick="under", line="2.5",
                                                  odds=-115, decimal=1.87), game, BET_AT), "win")
        self.assertEqual(sb.settle_pick(make_pick(market="total", pick="over", line="2.5",
                                                  odds=-110, decimal=1.91), game, BET_AT), "loss")
        self.assertEqual(sb.settle_pick(make_pick(market="total", pick="over", line="1",
                                                  odds=-110, decimal=1.91), game, BET_AT), "push")


class OddsMovedAfterBet(unittest.TestCase):
    """베팅한 뒤 data.js 의 배당이 바뀐 경기 — 저장한 배당으로 정산한다."""

    def test_total_result_wins_even_if_data_odds_changed(self):
        game = make_game(start="2026-11-25T05:00:00+09:00",
                         odds={"total": {"line": "2.5", "over": -150, "under": 120}},
                         result={"state": "final", "awayScore": 1, "homeScore": 2})   # 합계 3
        pick = make_pick(market="total", pick="over", line="2.5", odds=-164, decimal=1.61)
        self.assertEqual(sb.settle_pick(pick, game, BET_AT), "win")

    def test_moneyline_odds_changed_does_not_block(self):
        game = make_game(odds={"moneyline": {"away": 300, "draw": 320, "home": -120}},
                         result={"state": "final", "awayScore": 0, "homeScore": 1})
        self.assertEqual(sb.settle_pick(make_pick(odds=185, decimal=2.85), game, BET_AT), "win")

    def test_spread_line_moved_uses_bet_line(self):
        game = make_game(start="2026-11-25T05:00:00+09:00",
                         odds={"spread": {"homeLine": "-0.5", "awayLine": "+0.5", "home": -120, "away": 100}},
                         result={"state": "final", "awayScore": 0, "homeScore": 1})
        # 베팅할 때 -1.5 → 1점 차 승리는 미적중
        self.assertEqual(sb.settle_pick(make_pick(market="spread", pick="home", line="-1.5",
                                                  odds=-154, decimal=1.65), game, BET_AT), "loss")


class FourPickSlip(unittest.TestCase):
    """IMG_2474 와 같은 4픽 슬립(1적중 3미적중)은 lost · payout 0."""

    def test_slip_lost_with_zero_payout(self):
        self.assertEqual(sb.settle_bet(SLIP_PICKS, SLIP_GAMES, BET_AT, 10000), ("lost", 0))

    def test_slip_waits_while_a_leg_is_unfinished(self):
        games = {k: dict(v) for k, v in SLIP_GAMES.items()}
        games["fey"] = dict(games["fey"], result={"state": "live", "awayScore": 0, "homeScore": 0})
        # 적중한 leg 하나 + 아직 안 끝난 leg 하나 → 미적중이 없으니 결과를 기다린다
        self.assertIsNone(sb.settle_bet([SLIP_PICKS[0], SLIP_PICKS[3]], games, BET_AT, 10000))

    def test_slip_settles_lost_as_soon_as_one_leg_loses(self):
        games = {k: dict(v) for k, v in SLIP_GAMES.items()}
        games["ars"] = dict(games["ars"], result={"state": "live", "awayScore": 0, "homeScore": 0})
        games["fey"] = dict(games["fey"], result={"state": "live", "awayScore": 0, "homeScore": 0})
        self.assertEqual(sb.settle_bet(SLIP_PICKS[:2], games, BET_AT, 10000), ("lost", 0))

    def test_all_legs_won(self):
        picks = [
            make_pick(gameId="a", odds=-200, decimal=1.5),
            make_pick(gameId="b", market="total", pick="under", line="2.5", odds=-110, decimal=1.91),
        ]
        games = {
            "a": make_game(id="a", result={"state": "final", "awayScore": 0, "homeScore": 1}),
            "b": make_game(id="b", result={"state": "final", "awayScore": 0, "homeScore": 1}),
        }
        expect = int(1000 * sb.decimal(-200) * sb.decimal(-110))      # 지급은 미국식 배당의 소수 환산값
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000), ("won", expect))
        self.assertAlmostEqual(expect, 2863)

    def test_all_push_returns_stake(self):
        picks = [make_pick(gameId="gal", odds=-110, decimal=1.91)]
        games = {"gal": make_game(id="gal", result={"state": "final", "awayScore": 1, "homeScore": 1},
                                  sport="basketball")}
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 500), ("push", 500))

    def test_duplicate_leg_is_not_settled(self):
        picks = [make_pick(), make_pick()]
        self.assertIsNone(sb.settle_bet(picks, SLIP_GAMES, BET_AT, 1000))

    def test_broken_pick_list_is_not_settled(self):
        self.assertIsNone(sb.settle_bet(["moneyline home"], SLIP_GAMES, BET_AT, 1000))
        self.assertIsNone(sb.settle_bet([], SLIP_GAMES, BET_AT, 1000))
        self.assertIsNone(sb.settle_bet(None, SLIP_GAMES, BET_AT, 1000))


class Validation(unittest.TestCase):
    """위조·손상된 픽은 ValueError 로 건너뛴다(정산·지급하지 않는다)."""

    def assertInvalid(self, pick=None, game=None, created=BET_AT):
        with self.assertRaises(ValueError):
            sb.settle_pick(pick or make_pick(), game or make_game(), created)

    def test_market(self):
        self.assertInvalid(make_pick(market="h2h"))
        self.assertInvalid(make_pick(market=""))
        self.assertInvalid(make_pick(market=None))

    def test_side(self):
        self.assertInvalid(make_pick(market="spread", line="-1.5", pick="draw"))
        self.assertInvalid(make_pick(market="total", line="2.5", pick="home"))
        self.assertInvalid(make_pick(pick="HOME"))

    def test_line(self):
        self.assertInvalid(make_pick(market="spread", pick="home", line=""))
        self.assertInvalid(make_pick(market="spread", pick="home", line="abc"))
        self.assertInvalid(make_pick(market="total", pick="over", line=None))
        self.assertInvalid(make_pick(market="total", pick="over", line="1e9"))

    def test_odds(self):
        self.assertInvalid(make_pick(odds=0, decimal=1.0))
        self.assertInvalid(make_pick(odds=50, decimal=1.5))              # 미국식 표기가 아님
        self.assertInvalid(make_pick(odds=-50, decimal=3.0))
        self.assertInvalid(make_pick(odds=99000, decimal=991.0))         # 소수 100 초과
        self.assertInvalid(make_pick(odds=None, decimal=2.85))
        self.assertInvalid(make_pick(odds="185x", decimal=2.85))

    def test_decimal_must_match_odds(self):
        self.assertInvalid(make_pick(odds=185, decimal=10.0))            # 소수 배당 부풀리기
        self.assertInvalid(make_pick(odds=185, decimal=None))
        self.assertInvalid(make_pick(odds=185, decimal=0))

    def test_created_at(self):
        self.assertInvalid(created=datetime(2026, 11, 25, 3, 0, tzinfo=KST))   # 시작 뒤 베팅
        self.assertInvalid(created=None)

    def test_unfinished_game_is_not_judged(self):
        game = make_game(result={"state": "live", "awayScore": 0, "homeScore": 0})
        self.assertIsNone(sb.settle_pick(make_pick(), game, BET_AT))


class RealData(unittest.TestCase):
    """지금 data.js 에 남아 있는 실제 경기로 같은 판정이 나오는지(자료가 사라지면 건너뜀)."""

    @classmethod
    def setUpClass(cls):
        cls.games = sb.load_games()

    def test_reported_game(self):
        game = self.games.get("soccer-avl-gal-20261125")
        if not game or (game.get("result") or {}).get("state") != "final":
            self.skipTest("soccer-avl-gal-20261125 가 data.js 에 없음")
        pick = make_pick()
        self.assertEqual(sb.settle_pick(pick, game, BET_AT), "win")

    def test_four_leg_slip_against_live_data(self):
        ids = {"gal": "soccer-avl-gal-20261125", "como": "soccer-aek-como-20261125",
               "ars": "soccer-dor-ars-20261125", "fey": "soccer-fcp-fey-20261125"}
        missing = [k for k in ids.values() if k not in self.games]
        if missing:
            self.skipTest("data.js 에서 빠진 경기: " + ", ".join(missing))
        games = {key: self.games[gid] for key, gid in ids.items()}
        picks = [dict(p, gameId=key) for p, key in zip(SLIP_PICKS, ("gal", "como", "ars", "fey"))]
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 10000), ("lost", 0))


class BetItems(unittest.TestCase):
    """베팅 아이템 — 배당 부스터(×2.0, 값=베팅액의 10%·최소 1,000P)와 한폴낙 방지권(100%)."""

    def game(self, gid, away, home, state="final"):
        return make_game(id=gid, start="2026-11-25T05:00:00+09:00",
                         result={"state": state, "awayScore": away, "homeScore": home})

    def test_boost_multiplies_combined_odds_once(self):
        pick = make_pick(gameId="a", odds=-200, decimal=1.5)
        games = {"a": self.game("a", 0, 1)}
        # 1.5 × 2.0 = 3.0 → 1,000P × 3.0 = 3,000P
        self.assertEqual(sb.settle_bet(pick and [pick], games, BET_AT, 1000, boost=True), ("won", 3000))
        self.assertEqual(sb.settle_bet([pick], games, BET_AT, 1000), ("won", 1500))

    def test_boost_rounds_like_the_browser(self):
        picks = [make_pick(gameId="a", odds=-200, decimal=1.5),
                 make_pick(gameId="b", market="total", pick="under", line="2.5", odds=-110, decimal=1.91)]
        games = {"a": self.game("a", 0, 1), "b": self.game("b", 0, 1)}
        # 1.5 × 1.91 = 2.865 → ×2.0 = 5.73 (소수 둘째 자리)
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000, boost=True), ("won", 5730))

    def test_boost_does_not_pay_a_losing_slip(self):
        picks = [make_pick(gameId="a", pick="home", odds=-200, decimal=1.5)]
        games = {"a": self.game("a", 2, 0)}
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000, boost=True), ("lost", 0))

    def test_boost_cost(self):
        # 부스터 = 베팅액의 10%(최소 1,000P), 방지권 = 베팅액과 같은 금액
        self.assertEqual(sb.boost_fee(1000), 1000)          # 최소값
        self.assertEqual(sb.boost_fee(50000), 5000)
        self.assertEqual(sb.bet_cost(10000, boost=True), 11000)
        self.assertEqual(sb.bet_cost(10000, shield=True), 20000)
        self.assertEqual(sb.bet_cost(10000, boost=True, shield=True), 21000)
        self.assertEqual(sb.bet_cost(10000), 10000)

    def slip_one_loss(self):
        picks = [make_pick(gameId="a", odds=-200, decimal=1.5),                 # 적중
                 make_pick(gameId="b", pick="home", odds=-200, decimal=1.5),     # 미적중
                 make_pick(gameId="c", market="total", pick="under", line="2.5",
                           odds=-110, decimal=1.91)]                            # 아직 진행 중
        games = {"a": self.game("a", 0, 1), "b": self.game("b", 1, 0),
                 "c": self.game("c", 0, 0, state="live")}
        return picks, games

    def test_shield_refunds_stake_when_only_one_leg_loses(self):
        picks, games = self.slip_one_loss()
        d = sb.settle_bet_detail(picks, games, BET_AT, 5000, shield=True)
        self.assertEqual(d["status"], "lost")
        self.assertTrue(d["refund"])
        self.assertEqual(d["payout"], 5000)          # stake 전액 환불
        self.assertEqual(d["losses"], 1)

    def test_shield_off_keeps_zero_payout(self):
        picks, games = self.slip_one_loss()
        d = sb.settle_bet_detail(picks, games, BET_AT, 5000, shield=False)
        self.assertFalse(d["refund"])
        self.assertEqual(d["payout"], 0)

    def test_shield_no_refund_when_two_legs_lose(self):
        picks, games = self.slip_one_loss()
        games["c"] = self.game("c", 0, 3)            # 언오버 언더 2.5 → 합계 3 → 미적중
        d = sb.settle_bet_detail(picks, games, BET_AT, 5000, shield=True)
        self.assertEqual(d["losses"], 2)
        self.assertFalse(d["refund"])
        self.assertEqual(d["payout"], 0)

    def test_shield_needs_two_games(self):
        # 같은 경기의 두 마켓만 담은 슬립은 '2경기 이상'이 아니므로 환불 없음
        picks = [make_pick(gameId="a", odds=-200, decimal=1.5),
                 make_pick(gameId="a", market="total", pick="over", line="2.5", odds=-110, decimal=1.91)]
        games = {"a": self.game("a", 0, 1)}
        d = sb.settle_bet_detail(picks, games, BET_AT, 5000, shield=True)
        self.assertEqual(d["games"], 1)
        self.assertEqual(d["status"], "lost")
        self.assertFalse(d["refund"])

    def test_shield_not_used_on_win(self):
        picks = [make_pick(gameId="a", odds=-200, decimal=1.5),
                 make_pick(gameId="b", market="total", pick="under", line="2.5", odds=-110, decimal=1.91)]
        games = {"a": self.game("a", 0, 1), "b": self.game("b", 0, 1)}
        d = sb.settle_bet_detail(picks, games, BET_AT, 1000, shield=True)
        self.assertEqual(d["status"], "won")
        self.assertFalse(d["refund"])
        self.assertEqual(d["payout"], 2863)

    def test_shield_with_boost_both(self):
        picks, games = self.slip_one_loss()
        d = sb.settle_bet_detail(picks, games, BET_AT, 3000, boost=True, shield=True)
        self.assertTrue(d["refund"])
        self.assertEqual(d["payout"], 3000)          # 환불은 건 금액만(부스터 1,000P 는 돌려주지 않는다)
        self.assertEqual(sb.bet_cost(3000, boost=True, shield=True), 7000)


class ConquerorBonus(unittest.TestCase):
    """👑 정복자 — 영토 순위 보너스(1위 +30 · 2위 +20 · 3위 +10%)가 슬립당 한 번·무료."""

    def game(self, gid, away, home):
        return make_game(id=gid, start="2026-11-25T05:00:00+09:00",
                         result={"state": "final", "awayScore": away, "homeScore": home})

    def win_two(self):
        picks = [make_pick(gameId="a", odds=185, decimal=2.85),
                 make_pick(gameId="b", market="total", pick="under", line="2.5", odds=185, decimal=2.85)]
        games = {"a": self.game("a", 0, 1), "b": self.game("b", 0, 1)}
        return picks, games

    def test_crown_multiplies_combined_odds(self):
        picks, games = self.win_two()
        # 2.85 × 2.85 = 8.1225 → 1위 +30% = 10.56 → 1,000P = 10,560P
        picks[0]["crown"] = 30
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000), ("won", 10560))

    def test_crown_once_per_slip(self):
        picks, games = self.win_two()
        for p in picks:                     # 두 leg 모두 점령 리그여도 보너스는 한 번(가장 큰 % 하나)
            p["crown"] = 20
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000), ("won", 9750))

    def test_crown_with_boost_rounds_once(self):
        picks, games = self.win_two()
        picks[0]["crown"] = True
        # 8.1225 × 2.0 × 1.3 = 21.1185 → 21.12 (중간 반올림 없이 마지막 한 번)
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000, boost=True), ("won", 21120))

    def test_crown_needs_a_marker(self):
        picks, games = self.win_two()
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000), ("won", 8122))
        picks[0]["crown"] = 0               # 0 이면 보너스 없음
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000), ("won", 8122))

    def test_crown_does_not_pay_a_losing_slip(self):
        picks = [make_pick(gameId="a", pick="home", odds=185, decimal=2.85, crown=True)]
        games = {"a": self.game("a", 2, 0)}
        self.assertEqual(sb.settle_bet(picks, games, BET_AT, 1000), ("lost", 0))

    def test_crown_with_shield_refund(self):
        picks = [make_pick(gameId="a", odds=185, decimal=2.85, crown=True),
                 make_pick(gameId="b", pick="home", odds=185, decimal=2.85)]
        games = {"a": self.game("a", 0, 1), "b": self.game("b", 1, 0)}
        d = sb.settle_bet_detail(picks, games, BET_AT, 2000, shield=True)
        self.assertEqual(d["status"], "lost")
        self.assertTrue(d["refund"])
        self.assertEqual(d["payout"], 2000)          # 보너스와 무관하게 건 금액만 돌려준다

    def test_crown_marker_is_not_a_new_bet_field(self):
        """표시는 픽 안에만 붙는다 — 베팅 문서 최상위 필드를 늘리지 않아 규칙 재게시가 필요 없다."""
        picks, games = self.win_two()
        picks[0]["crown"] = True
        d = sb.settle_bet_detail(picks, games, BET_AT, 1000)
        self.assertEqual(d["status"], "won")
        self.assertEqual(d["payout"], 10560)   # 최상위 crown 필드 없이도 픽 표시 하나로 +30%

    def test_gear_bonus_multiplies_combined_odds(self):
        """👕 장비(옷·장신구) +1.4%(14‰) — 합산 8.1225 × 1.014 = 8.2358 → 8.24 → 1,000P = 8,240P."""
        picks, games = self.win_two()
        d = sb.settle_bet_detail(picks, games, BET_AT, 1000, gear_pct=14)
        self.assertEqual(d["status"], "won")
        self.assertEqual(d["payout"], 8240)
        # 장비가 없으면 예전 값 그대로(곱셈 1)
        self.assertEqual(sb.settle_bet_detail(picks, games, BET_AT, 1000)["payout"], 8122)

    def test_gear_table_matches_shop(self):
        """옷·장신구 표·칸 상한이 shop-items.js 와 같아야 한다(서버가 이 표로만 보너스를 준다)."""
        self.assertEqual(sb.gear_odds({"body": "body-gold", "acc": "acc-orb"}), 14)
        self.assertEqual(sb.gear_odds({"body": "body-tee", "acc": "acc-none"}), 0)
        self.assertEqual(sb.gear_odds(None), 0)
        self.assertEqual(sb.GEAR_CAP, {"body": 8, "acc": 6})

    def test_train_bonus_multiplies_combined_odds(self):
        """🏋️ 훈련 20단계(+10%, 100‰) — 합산 8.1225 × 1.1 = 8.93475 → 8.93 → 1,000P = 8,930P."""
        picks, games = self.win_two()
        d = sb.settle_bet_detail(picks, games, BET_AT, 1000, train_pct=100)
        self.assertEqual(d["status"], "won")
        self.assertEqual(d["payout"], 8930)
        # 장비·훈련·공터는 서로 곱해진다(더하지 않는다)
        d2 = sb.settle_bet_detail(picks, games, BET_AT, 1000, train_pct=100, gear_pct=14)
        self.assertEqual(d2["payout"], 9060)   # 8.1225 × 1.014 × 1.1 = 9.0598 → 9.06 → 9,060


if __name__ == "__main__":
    unittest.main(verbosity=2)
