#!/usr/bin/env python3
"""tools — 공터(홈) 건물 도감 · 그림 · 규칙 · 화면 연결 검증.

  python3 -m unittest tools.test_home -v      (또는 discover)

home-items.js 의 도감(건물 6종 × 3단계)이
  1) 값이 말이 되는지 — 단계가 오르면 비용·수익이 오르고, 회수 기간이 4~10일 안인지
  2) firestore.rules 의 buildingPrice / buildingIncome 과 100% 같은지
     (규칙이 서버에서 다시 검사하므로 어긋나면 짓기·올리기가 permission-denied 로 막힌다)
  3) 규칙이 '한 트랜잭션 = 포인트 변화 + 그 작업의 id' 만 허용하는지,
     건물 문서는 짓기·올리기·수확 세 길만 열려 있고 지우기는 막혀 있는지
  4) 수확 가능 시각(24시간) 계산이 맞는지
  5) home-art.js 가 모든 건물 × 단계를 그려 내는지
  6) home.html 이 필요한 파일을 다 싣고, 상단 메뉴에 '공터' 링크가 있는지
를 확인한다.
"""
import json
import os
import re
import unittest

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IDS = ['house', 'shop', 'court', 'field', 'gym', 'booth']


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding='utf-8') as f:
        return f.read()


def rules_src():
    return read('firestore.rules')


def load_ctx(*files):
    ctx = quickjs.Context()
    ctx.eval('var window = {};')
    for name in files:
        try:
            ctx.eval(read(name))
        except Exception as e:      # 문법 오류도 여기서 잡힌다
            raise SystemExit('FAIL %s: %s' % (name, e))
    return ctx


def load_home():
    return load_ctx('home-items.js')


def rules_table(fn):
    """firestore.rules 의 buildingPrice / buildingIncome 표를 {(id, level): 값} 으로."""
    src = rules_src()
    m = re.search(r'function %s\(id, level\) \{(.*?)\n    \}' % fn, src, re.S)
    if not m:
        return {}
    out = {}
    for bid, lv, val in re.findall(r"\(id == '([a-z]+)' && level == (\d)\) \? (\d+)", m.group(1)):
        out[(bid, int(lv))] = int(val)
    return out


def catalog():
    """home-items.js 도감 → {(id, level): (price, income)} + 건물 순서·슬롯."""
    ctx = load_home()
    raw = ctx.eval('JSON.stringify(window.VERSUS_HOME.buildings.map(function(b){'
                   'return {id:b.id, slot:b.slot, levels:b.levels.map(function(l){'
                   'return [l.price, l.income, l.name]})}}))')
    data = json.loads(str(raw))
    steps = {}
    for b in data:
        for i, (price, income, name) in enumerate(b['levels']):
            steps[(b['id'], i + 1)] = (price, income, name)
    return data, steps


class HomeCatalog(unittest.TestCase):
    def setUp(self):
        self.ctx = load_home()
        self.data, self.steps = catalog()

    def test_six_buildings_three_levels(self):
        self.assertEqual([b['id'] for b in self.data], IDS)
        for b in self.data:
            self.assertEqual(len(b['levels']), 3, b['id'])
        self.assertEqual(sorted(b['slot'] for b in self.data), list(range(6)))

    def test_prices_and_income_rise(self):
        for bid in IDS:
            prev_p = prev_i = 0
            for lv in (1, 2, 3):
                price, income, _ = self.steps[(bid, lv)]
                self.assertGreater(price, prev_p, '%s Lv%d price' % (bid, lv))
                self.assertGreater(income, prev_i, '%s Lv%d income' % (bid, lv))
                prev_p, prev_i = price, income

    def test_payback_between_4_and_10_days(self):
        for (bid, lv), (price, income, _) in self.steps.items():
            days = price / income
            self.assertGreaterEqual(round(days, 1), 4.0, '%s Lv%d' % (bid, lv))
            self.assertLessEqual(round(days, 1), 10.0, '%s Lv%d' % (bid, lv))

    def test_first_building_is_affordable_on_signup(self):
        # 가입 10,000P 로 첫 건물(가장 싼 집 3,000P · 농구장 5,000P)을 지을 수 있어야 한다
        first = min(self.steps[(bid, 1)][0] for bid in IDS)
        self.assertLess(first, 10000)
        self.assertEqual(self.steps[('court', 1)][0], 5000)

    def test_rules_tables_match_catalog(self):
        price = rules_table('buildingPrice')
        income = rules_table('buildingIncome')
        self.assertEqual(len(price), 18)
        self.assertEqual(len(income), 18)
        for key, (p, inc, _) in self.steps.items():
            self.assertEqual(price.get(key), p, 'price %s' % (key,))
            self.assertEqual(income.get(key), inc, 'income %s' % (key,))


class HomeClaimMath(unittest.TestCase):
    def setUp(self):
        self.ctx = load_home()

    def ev(self, expr):
        return self.ctx.eval(expr)

    def test_ready_at_and_claim_ready(self):
        H = 'window.VERSUS_HOME'
        now = 1700000000000
        self.assertTrue(self.ev('%s.claimReady({lastYieldAt:null}, %d)' % (H, now)))
        self.assertTrue(self.ev('%s.claimReady({lastYieldAt:%d}, %d)' % (H, now - 86400000, now)))
        self.assertFalse(self.ev('%s.claimReady({lastYieldAt:%d}, %d)' % (H, now - 3600000, now)))
        self.assertEqual(self.ev('%s.readyAt({lastYieldAt:%d})' % (H, now - 3600000)), now + 82800000)

    def test_summary_splits_ready_and_next(self):
        now = 1700000000000
        raw = self.ev('JSON.stringify(%s.summary(['
                      '{id:"court",level:2,lastYieldAt:%d},'
                      '{id:"house",level:1,lastYieldAt:null},'
                      '{id:"shop",level:1,lastYieldAt:%d}], %d))'
                      % ('window.VERSUS_HOME', now - 3600000, now - 90000000, now))
        s = json.loads(str(raw))
        self.assertEqual(s['count'], 3)
        self.assertEqual(s['perDay'], 2700 + 600 + 700)
        self.assertEqual(s['ready'], 600 + 700)          # 1시간 전에 받은 농구장은 아직
        self.assertEqual(s['nextAt'], now - 3600000 + 86400000)

    def test_at_ms_accepts_firestore_timestamp(self):
        raw = self.ev('window.VERSUS_HOME.atMs({seconds: 1700000000, nanoseconds: 0})')
        self.assertEqual(raw, 1700000000000)


class HomeArt(unittest.TestCase):
    def setUp(self):
        self.ctx = load_ctx('char-parts.js', 'shop-items.js', 'home-art.js')

    def test_scene_is_pixel_svg(self):
        svg = str(self.ctx.eval('window.VERSUS_HOME_ART.scene()'))
        self.assertIn('viewBox="0 0 92 58"', svg)
        self.assertIn('shape-rendering="crispEdges"', svg)
        self.assertGreater(svg.count('<rect'), 800)
        self.assertLess(len(svg), 120000)

    def test_every_building_level_draws(self):
        for bid in IDS:
            for lv in (1, 2, 3):
                svg = str(self.ctx.eval('window.VERSUS_HOME_ART.sprite("%s", %d)' % (bid, lv)))
                self.assertIn('viewBox="0 0 34 20"', svg, '%s Lv%d' % (bid, lv))
                self.assertGreater(svg.count('<rect'), 24, '%s Lv%d too plain' % (bid, lv))
        self.assertEqual(self.ctx.eval('window.VERSUS_HOME_ART.sprite("nope", 1)'), '')


class HomeRules(unittest.TestCase):
    def setUp(self):
        self.src = rules_src()

    def body(self, fn):
        m = re.search(r'function %s\([^)]*\) \{(.*?)\n    \}' % fn, self.src, re.S)
        self.assertIsNotNone(m, fn)
        return m.group(1)

    def test_guards_exist(self):
        for fn in ('matchingNewBuilding', 'matchingUpgrade', 'matchingClaim'):
            self.assertTrue(self.body(fn).strip(), fn)

    def test_user_update_branches(self):
        self.assertIn("hasOnly(['points','lastBuildId'])", self.src)
        self.assertIn("hasOnly(['points','lastUpgradeId'])", self.src)
        self.assertIn("hasOnly(['points','lastClaimId'])", self.src)
        self.assertIn('&& matchingNewBuilding(uid)', self.src)
        self.assertIn('&& matchingUpgrade(uid)', self.src)
        self.assertIn('&& matchingClaim(uid)', self.src)

    def test_claims_are_daily_and_exact(self):
        body = self.body('matchingClaim')
        self.assertIn("duration.value(24, 'h')", body)
        self.assertIn('request.resource.data.points == resource.data.points + before.yield', body)
        self.assertIn('after.level == before.level', body)
        self.assertIn('after.yield == before.yield', body)

    def test_building_doc_path(self):
        self.assertIn('match /buildings/{bid}', self.src)
        self.assertIn("hasOnly(['id','slot','level','yield','builtAt'])", self.src)
        self.assertIn("hasOnly(['lastYieldAt'])", self.src)
        self.assertIn("hasOnly(['level','yield','upgradedAt'])", self.src)
        m = re.search(r'match /buildings/\{bid\} \{(.*?)\n      \}', self.src, re.S)
        self.assertIsNotNone(m)
        self.assertIn('allow delete: if false;', m.group(1))


class HomeWiring(unittest.TestCase):
    def setUp(self):
        self.html = read('home.html')
        self.js = read('home.js')
        self.betting = read('betting.js')

    def test_scripts_and_cache_versions(self):
        for f in ('home.css?v=', 'home-items.js?v=', 'home-art.js?v=', 'home.js?v='):
            self.assertIn(f, self.html, f)
        self.assertIn('betting.js?v=', self.html)          # 상단 메뉴를 그리는 파일
        self.assertIn('firebase-firestore-compat.js', self.html)

    def test_nav_link_and_head(self):
        self.assertIn('<a href="home.html" data-home-link>', self.betting)
        self.assertIn("document.querySelector('.home-top')", self.betting)

    def test_build_payload_matches_rules(self):
        # 위에서 보낸 필드와 규칙의 hasOnly 목록이 같아야 create 가 통과한다
        m = re.search(r'tx\.set\(ref, \{(.*?)\}\);', self.js, re.S)
        self.assertIsNotNone(m)
        payload = m.group(1)
        for key in ('id:', 'slot:', 'level: 1', 'yield:', 'builtAt:'):
            self.assertIn(key, payload, key)

    def test_writes_are_transactions_with_server_time(self):
        self.assertEqual(self.js.count('db.runTransaction'), 4)   # 가입·짓기·올리기·수확
        self.assertIn('serverTimestamp()', self.js)
        self.assertIn("tx.update(uref, { points: pts + gained, lastClaimId: id })", self.js)
        self.assertIn("tx.update(uref, { points: pts - price, lastBuildId: id })", self.js)
        self.assertIn('lastUpgradeId: id', self.js)

    def test_rules_banner_keeps_page_alive(self):
        self.assertIn('RULES_RAW', self.js)
        self.assertIn('raw.githubusercontent.com/dino02232-boop/clutch/main/firestore.rules', self.js)
        self.assertIn('rulesBanner', self.js)


if __name__ == '__main__':
    unittest.main(verbosity=2)
