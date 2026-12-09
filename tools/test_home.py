#!/usr/bin/env python3
"""tools — 공터(홈) 건물 도감 · 그림 · 규칙 · 화면 · 베팅 아이템 값 검증.

  python3 -m unittest tools.test_home -v

1) 도감(건물 9종 × 3단계, 생활용 4 + 돈벌이용 5)이 말이 되는 값인지
   — 단계가 오르면 가격·수입·배당 보너스가 오르고, 회수 기간이 2~6일 밴드인지
2) firestore.rules 의 buildingPrice / buildingIncome / buildingBuff 와 100% 같은지
3) 수확이 '하루 블록 × 최대 3일' 로 계산되는지
4) 규칙이 짓기·올리기·수확을 '한 트랜잭션 = 포인트 변화 + 그 작업의 id' 로만 허용하는지
5) home-art.js 가 9종 × 3단계를 그려 내는지
6) 첫 화면이 공터(index.html)이고, 요일 칸이 games.html?day= 로 이어지는지
7) 배당 부스터 값(베팅액 10%·최소 1,000P)과 한폴낙(100%)이 규칙·화면과 같은지
"""
import json
import os
import re
import unittest

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIFE = ['house', 'yard', 'stand', 'lounge']
TRAIN = ['train']
MONEY = ['court', 'field', 'shop', 'gym', 'booth']
DECOR = ['park', 'fountain', 'light', 'flower', 'bench']
ALL = LIFE + MONEY + TRAIN + ['trophy'] + DECOR          # BUILDINGS 순서와 같다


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
        except Exception as e:
            raise SystemExit('FAIL %s: %s' % (name, e))
    return ctx


def load_home():
    return load_ctx('home-items.js')


def rules_table(fn):
    src = rules_src()
    m = re.search(r'function %s\(id, level\) \{(.*?)\n    \}' % fn, src, re.S)
    if not m:
        return {}
    out = {}
    for bid, lv, val in re.findall(r"\(id == '([a-z]+)' && level == (\d)\) \? (\d+)", m.group(1)):
        out[(bid, int(lv))] = int(val)
    return out


def catalog():
    ctx = load_home()
    raw = ctx.eval('JSON.stringify(window.VERSUS_HOME.buildings.map(function(b){'
                   'return {id:b.id, kind:b.kind, levels:b.levels.map(function(l){'
                   'return [l.price, l.income, l.buff, l.name]})}}))')
    data = json.loads(str(raw))
    steps = {}
    for b in data:
        for i, (price, income, buff, name) in enumerate(b['levels']):
            steps[(b['id'], i + 1)] = (price, income, buff, name)
    return data, steps


class HomeCatalog(unittest.TestCase):
    def setUp(self):
        self.ctx = load_home()
        self.data, self.steps = catalog()

    def test_buildings_three_kinds_and_grid(self):
        self.assertEqual([b['id'] for b in self.data], ALL)
        self.assertEqual([b['kind'] for b in self.data],
                         ['life'] * 4 + ['money'] * 5 + ['life'] + ['special'] + ['decor'] * 5)
        for b in self.data:
            want = 1 if b['kind'] in ('decor', 'special') else 3
            self.assertEqual(len(b['levels']), want, b['id'])
        # 건물 개수 제한 없음 — 격자만 6×8
        self.assertEqual(self.ctx.eval('window.VERSUS_HOME.GRID.cols'), 6)
        self.assertEqual(self.ctx.eval('window.VERSUS_HOME.GRID.rows'), 8)

    def test_prices_income_buff_rise(self):
        for bid in LIFE + TRAIN + MONEY:
            prev = (0, 0, 0)
            for lv in (1, 2, 3):
                price, income, buff, _ = self.steps[(bid, lv)]
                self.assertGreater(price, prev[0], '%s Lv%d 가격' % (bid, lv))
                self.assertGreaterEqual(income, prev[1], '%s Lv%d 수입' % (bid, lv))
                self.assertGreater(buff, prev[2], '%s Lv%d 배당' % (bid, lv))
                prev = (price, income, buff)

    def test_decor_is_cheap_and_plain(self):
        """꾸미기형 — 수입·버프 없음, 집(154,000P)의 1/3~1/2 가격, 단계 없음."""
        house = self.steps[('house', 1)][0]
        for bid in DECOR:
            price, income, buff, _ = self.steps[(bid, 1)]
            self.assertEqual(income, 0, bid)
            self.assertEqual(buff, 0, bid)
            self.assertGreaterEqual(price, house / 3.0, bid)
            self.assertLessEqual(price, house / 2.0, bid)
            self.assertIsNone(self.ctx.eval('window.VERSUS_HOME.nextOf("%s", 1)' % bid), bid)

    def test_life_earns_nothing_money_earns(self):
        for bid in LIFE:
            for lv in (1, 2, 3):
                self.assertEqual(self.steps[(bid, lv)][1], 0, '%s 는 생활용(수입 0)' % bid)
        for bid in DECOR:
            self.assertEqual(self.steps[(bid, 1)][1], 0, '%s 는 꾸미기용(수입 0)' % bid)
        for lv in (1, 2, 3):
            self.assertEqual(self.steps[('train', lv)][1], 0, '훈련장은 수입 0')
        for bid in MONEY:
            for lv in (1, 2, 3):
                self.assertGreater(self.steps[(bid, lv)][1], 0, '%s 는 돈벌이용' % bid)

    def test_payback_band(self):
        for bid in MONEY:
            for lv in (1, 2, 3):
                price, income, _, _ = self.steps[(bid, lv)]
                days = price / income
                self.assertGreaterEqual(round(days, 1), 1.5, '%s Lv%d 회수 %.1f일' % (bid, lv, days))
                self.assertLessEqual(round(days, 1), 6.0, '%s Lv%d 회수 %.1f일' % (bid, lv, days))

    def test_first_day_buildable(self):
        """가입 100,000P — 집(154,000P)은 못 짓고, 가장 싼 상가(90,000P) 하나로 시작한다.
        (사용자: '첫 10만으로는 집을 못 짓게, 그래도 시작은 되게')"""
        self.assertGreater(self.steps[('house', 1)][0], 100000)
        cheapest = min(self.steps[(b, 1)][0] for b in LIFE + MONEY)
        self.assertLessEqual(cheapest, 100000)

    def test_graduation_band(self):
        """농구장 Lv3(홈구장)까지 — 매일 접속은 5~14일, 3일에 한 번은 30일 안(사용자 목표)."""
        money = dict((bid, [(self.steps[(bid, lv)][0], self.steps[(bid, lv)][1]) for lv in (1, 2, 3)])
                     for bid in MONEY)

        def sim(login_every):
            state = dict((k, 0) for k in money)
            pts, day, pending = 100000, 0, 0
            def income():
                return sum(money[k][lv - 1][1] for k, lv in state.items() if lv > 0)
            while state['court'] < 3 and day < 365:
                day += 1
                pending += income()
                if day % login_every == 0:
                    pts += min(pending, 3 * income())
                    pending = 0
                    while True:
                        best = None
                        for k in money:
                            lv = state[k]
                            if lv >= 3:
                                continue
                            price, inc = money[k][lv]
                            if price > pts:
                                continue
                            cur = money[k][lv - 1][1] if lv > 0 else 0
                            gain = inc - cur
                            score = price / gain if gain > 0 else 9e9
                            if best is None or score < best[0]:
                                best = (score, k, price)
                        if not best:
                            break
                        _, k, price = best
                        pts -= price
                        state[k] += 1
            return day
        fast, normal = sim(1), sim(3)
        self.assertGreaterEqual(fast, 5, '매일 접속 졸업이 너무 빠르다: %d일' % fast)
        self.assertLessEqual(fast, 14, '매일 접속 졸업이 너무 느리다: %d일' % fast)
        self.assertLessEqual(normal, 30, '3일마다 접속 졸업이 한 달을 넘는다: %d일' % normal)

    def test_building_doc_is_one_per_auto_id(self):
        """건물 문서 id 는 autoId — 같은 종류를 여러 채 지어도 된다(개수 제한 없음).
        규칙은 종류(type)·footprint·값을 보고, 종류당 1채를 강제하지 않는다."""
        rules = rules_src()
        self.assertIn("request.resource.data.type is string", rules)
        self.assertNotIn("b.id == bid", rules)              # 예전 '문서 id = 종류' 검사는 없다
        js = read('home.js')
        self.assertIn("uref.collection('buildings').doc()", js)
        self.assertIn('lastBuildId: docId', js)

    def test_rules_tables_match_catalog(self):
        price = rules_table('buildingPrice')
        income = rules_table('buildingIncome')
        buff = rules_table('buildingBuff')
        self.assertEqual(len(price), 36)
        self.assertEqual(len(income), 36)
        self.assertEqual(len(buff), 36)
        for key, (p, inc, bf, _) in self.steps.items():
            self.assertEqual(price.get(key), p, 'price %s' % (key,))
            self.assertEqual(income.get(key), inc, 'income %s' % (key,))
            self.assertEqual(buff.get(key), bf, 'buff %s' % (key,))


class HomeClaimMath(unittest.TestCase):
    def setUp(self):
        self.ctx = load_home()

    def ev(self, expr):
        return self.ctx.eval(expr)

    def test_claim_days_and_amount(self):
        H = 'window.VERSUS_HOME'
        now = 1700000000000
        D = 86400000
        b = '({id:"court",level:3,yield:66000,lastYieldAt:%d})'
        self.assertEqual(self.ev('%s.claimDays(%s, %d)' % (H, b % (now - 30 * 60000), now)), 0)
        self.assertEqual(self.ev('%s.claimDays(%s, %d)' % (H, b % (now - D), now)), 1)
        self.assertEqual(self.ev('%s.claimDays(%s, %d)' % (H, b % (now - 2 * D - 5 * 60000), now)), 2)
        self.assertEqual(self.ev('%s.claimDays(%s, %d)' % (H, b % (now - 9 * D), now)), 3)   # 3일 상한
        self.assertEqual(self.ev('%s.claimAmount(%s, %d)' % (H, b % (now - 2 * D), now)), 132000)
        self.assertEqual(self.ev('%s.claimAmount({id:"house",level:3,yield:0,lastYieldAt:null}, %d)' % (H, now)), 0)

    def test_summary_counts_buff_and_income(self):
        now = 1700000000000
        raw = self.ev('JSON.stringify(window.VERSUS_HOME.summary(['
                      '{id:"court",level:2,yield:33000,buff:16,lastYieldAt:%d},'
                      '{id:"house",level:2,yield:0,buff:8,lastYieldAt:null},'
                      '{id:"shop",level:1,yield:9000,buff:5,lastYieldAt:%d}], %d))'
                      % (now - 86400000, now - 2 * 86400000, now))
        s = json.loads(str(raw))
        self.assertEqual(s['perDay'], 42000)
        self.assertEqual(s['ready'], 33000 + 2 * 9000)
        self.assertEqual(s['buff'], 29)

    def test_buff_total_permille(self):
        raw = self.ev('window.VERSUS_HOME.buffTotal(window.VERSUS_HOME.buildings.map(function(b){return {id:b.id, level:3}}))')
        self.assertEqual(raw, 164)          # 만렙 건물 10채 합계 = +16.4% (훈련장 +1.2% 포함, 꾸미기는 0)


class HomeArt(unittest.TestCase):
    def setUp(self):
        self.ctx = load_ctx('char-parts.js', 'shop-items.js', 'home-art.js')

    def test_scene(self):
        svg = str(self.ctx.eval('window.VERSUS_HOME_ART.scene()'))
        self.assertIn('viewBox="0 0 92 110"', svg)
        self.assertGreater(svg.count('<rect'), 800)
        self.assertLess(len(svg), 140000)

    def test_scene_has_four_times_of_day(self):
        """실제 시각 따라 아침/낮/노을/밤 — 네 그림이 서로 달라야 한다."""
        H = 'window.VERSUS_HOME_ART'
        pairs = [(4, 'night'), (5, 'morning'), (8, 'morning'), (9, 'day'),
                 (16, 'day'), (17, 'sunset'), (19, 'sunset'), (20, 'night'), (23, 'night')]
        for h, want in pairs:
            self.assertEqual(str(self.ctx.eval('%s.phaseOf(%d)' % (H, h))), want, h)
        svgs = dict((p, str(self.ctx.eval('%s.scene("%s")' % (H, p))))
                    for p in ('morning', 'day', 'sunset', 'night'))
        self.assertEqual(len(set(svgs.values())), 4)
        for p, s in svgs.items():
            self.assertIn('viewBox="0 0 92 110"', s, p)
            self.assertGreater(s.count('<rect'), 800, p)

    def test_every_building_level_draws(self):
        for bid in LIFE + MONEY:
            for lv in (1, 2, 3):
                svg = str(self.ctx.eval('window.VERSUS_HOME_ART.sprite("%s", %d)' % (bid, lv)))
                self.assertIn('viewBox="0 0 34 20"', svg, '%s Lv%d' % (bid, lv))
                self.assertGreater(svg.count('<rect'), 22, '%s Lv%d too plain' % (bid, lv))


class HomeGrid(unittest.TestCase):
    """격자 6×8 — footprint·겹침·경계·예전 자리 승격·수익 합산."""

    def setUp(self):
        self.ctx = load_home()

    def ev(self, expr):
        return self.ctx.eval(expr)

    def foot(self, bid):
        return json.loads(str(self.ev('JSON.stringify(window.VERSUS_HOME.footprint("%s"))' % bid)))

    def test_footprints(self):
        want = {'house': (1, 1), 'yard': (2, 1), 'stand': (2, 1), 'lounge': (2, 2),
                'court': (2, 2), 'field': (2, 2), 'shop': (1, 2), 'gym': (2, 2), 'booth': (1, 2),
                'park': (2, 2), 'fountain': (1, 1), 'light': (1, 1), 'flower': (1, 1), 'bench': (1, 1)}
        for bid, (w, h) in want.items():
            f = self.foot(bid)
            self.assertEqual((f['w'], f['h']), (w, h), bid)

    def test_cell_rect_stays_inside_stage(self):
        for bid in ALL:
            f = self.foot(bid)
            for gy in range(0, 8 - f['h'] + 1):
                for gx in range(0, 6 - f['w'] + 1):
                    r = json.loads(str(self.ev(
                        'JSON.stringify(window.VERSUS_HOME.cellRect(%d,%d,%d,%d))' % (gx, gy, f['w'], f['h']))))
                    self.assertGreaterEqual(r['left'], 0, bid)
                    self.assertLessEqual(r['left'] + r['width'], 100.0001, bid)
                    self.assertGreaterEqual(r['bottom'], 0, bid)
                    self.assertLessEqual(r['bottom'] + r['height'], 100.0001, bid)

    def test_bounds(self):
        fits = lambda a, b, c, d: self.ev('window.VERSUS_HOME.fits(%d,%d,%d,%d)' % (a, b, c, d))
        self.assertTrue(fits(0, 0, 1, 1))
        self.assertTrue(fits(4, 6, 2, 2))
        self.assertFalse(fits(5, 0, 2, 2), '오른쪽 경계를 넘는다')
        self.assertFalse(fits(0, 7, 1, 2), '앞쪽 경계를 넘는다')
        self.assertFalse(fits(-1, 0, 1, 1))

    def test_no_overlap(self):
        a = '({gx:2,gy:2,fw:2,fh:2})'
        ov = lambda b: self.ev('window.VERSUS_HOME.overlap(%s,%s)' % (a, b))
        self.assertTrue(ov('{gx:3,gy:3,fw:1,fh:1}'), '안쪽 칸은 겹친다')
        self.assertTrue(ov('{gx:1,gy:1,fw:2,fh:2}'), '모서리로 걸치면 겹친다')
        self.assertFalse(ov('{gx:4,gy:2,fw:2,fh:2}'), '옆자리는 안 겹친다')
        self.assertFalse(ov('{gx:2,gy:4,fw:2,fh:2}'), '앞자리는 안 겹친다')

    def test_legacy_slots_are_promoted_inside_grid(self):
        for slot in range(9):
            lc = json.loads(str(self.ev('JSON.stringify(window.VERSUS_HOME.legacyCell(%d))' % slot)))
            self.assertIn(lc['gx'], (0, 2, 4), slot)
            self.assertIn(lc['gy'], (0, 2, 4), slot)
            for bid in ALL:
                f = self.foot(bid)
                c = json.loads(str(self.ev('JSON.stringify(window.VERSUS_HOME.clampCell(%d,%d,%d,%d))'
                                           % (lc['gx'], lc['gy'], f['w'], f['h']))))
                self.assertTrue(self.ev('window.VERSUS_HOME.fits(%d,%d,%d,%d)'
                                        % (c['gx'], c['gy'], f['w'], f['h'])), '%s slot %d' % (bid, slot))

    def test_cell_at_round_trip(self):
        for gy in range(8):
            for gx in range(6):
                r = json.loads(str(self.ev('JSON.stringify(window.VERSUS_HOME.cellRect(%d,%d,1,1))' % (gx, gy))))
                c = json.loads(str(self.ev('JSON.stringify(window.VERSUS_HOME.cellAt(%f,%f))'
                                           % (r['left'] + r['width'] / 2, r['bottom'] + r['height'] / 2))))
                self.assertEqual((c['gx'], c['gy']), (gx, gy))

    def test_same_type_many_and_income_sum(self):
        raw = self.ev('JSON.stringify(window.VERSUS_HOME.summary(['
                      '{id:"court",level:1,yield:68000,buff:10,lastYieldAt:null},'
                      '{id:"court",level:1,yield:68000,buff:10,lastYieldAt:null},'
                      '{id:"house",level:1,yield:0,buff:4,lastYieldAt:null},'
                      '{id:"bench",level:1,yield:0,buff:0,lastYieldAt:null}], 1700000000000))')
        s = json.loads(str(raw))
        self.assertEqual(s['count'], 4)
        self.assertEqual(s['perDay'], 136000)      # 농구장 둘 다 들어간다
        self.assertEqual(s['buff'], 24)            # 10 + 10 + 4 + 0


class HomeRules(unittest.TestCase):
    def setUp(self):
        self.src = rules_src()

    def body(self, fn):
        m = re.search(r'function %s\([^)]*\) \{(.*?)\n    \}' % fn, self.src, re.S)
        self.assertIsNotNone(m, fn)
        return m.group(1)

    def test_guards(self):
        for fn in ('matchingNewBuilding', 'matchingUpgrade', 'matchingClaim'):
            self.assertTrue(self.body(fn).strip(), fn)

    def test_rules_footprint_matches_catalog(self):
        src = rules_src()
        fw = re.search(r'function buildingFw\(type\) \{(.*?)\n    \}', src, re.S).group(1)
        fh = re.search(r'function buildingFh\(type\) \{(.*?)\n    \}', src, re.S).group(1)
        wide = set(re.findall(r"type == '([a-z]+)'", fw))
        tall = set(re.findall(r"type == '([a-z]+)'", fh))
        ctx = load_home()
        for bid in ALL:
            f = json.loads(str(ctx.eval('JSON.stringify(window.VERSUS_HOME.footprint("%s"))' % bid)))
            self.assertEqual(f['w'], 2 if bid in wide else 1, 'fw %s' % bid)
            self.assertEqual(f['h'], 2 if bid in tall else 1, 'fh %s' % bid)

    def test_rules_max_level_matches_decor(self):
        src = rules_src()
        body = re.search(r'function buildingMaxLevel\(type\) \{(.*?)\n    \}', src, re.S).group(1)
        one_level = set(re.findall(r"type == '([a-z]+)'", body))
        self.assertEqual(one_level, set(DECOR) | {'trophy'})

    def test_user_update_branches(self):
        for key in ("hasOnly(['points','lastBuildId'])", "hasOnly(['points','lastUpgradeId'])",
                    "hasOnly(['points','lastClaimId','lastClaimDays'])"):
            self.assertIn(key, self.src)
        for fn in ('matchingNewBuilding(uid)', 'matchingUpgrade(uid)', 'matchingClaim(uid)'):
            self.assertIn('&& ' + fn, self.src)

    def test_claim_is_daily_blocks_up_to_three(self):
        body = self.body('matchingClaim')
        self.assertIn('days <= 3', body)
        self.assertIn('duration.value(24, \'h\')', body)
        self.assertIn('duration.value(72, \'h\')', body)
        self.assertIn('request.resource.data.points == resource.data.points + before.yield * days', body)

    def test_building_doc(self):
        self.assertIn('match /buildings/{bid}', self.src)
        self.assertIn("hasOnly(['type','gx','gy','fw','fh','level','yield','buff','builtAt','lastYieldAt'])", self.src)
        self.assertIn("hasOnly(['level','yield','buff','upgradedAt'])", self.src)
        m = re.search(r'match /buildings/\{bid\} \{(.*?)\n      \}', self.src, re.S)
        self.assertIn('allow delete: if owner(uid)', m.group(1))     # 철거(환불 없음)는 본인만
        self.assertIn('buildingFw(request.resource.data.type)', m.group(1))
        self.assertIn('buildingMaxLevel(bType(resource.data))', m.group(1))

    def test_signup_100k_and_support(self):
        self.assertIn('request.resource.data.points == 100000', self.src)
        self.assertIn('request.resource.data.points == resource.data.points + 10000', self.src)


class BetItems(unittest.TestCase):
    """배당 부스터(베팅액 10%·최소 1,000P, ×2.0) · 한폴낙(베팅액 100%)."""

    def setUp(self):
        self.ctx = load_ctx('char-parts.js', 'shop-items.js')
        self.rules = rules_src()

    def fees(self, stake, boost=False, shield=False):
        raw = self.ctx.eval('JSON.stringify(window.VERSUS_SHOP.itemFees(%d, {boost:%s, shield:%s}))'
                            % (stake, 'true' if boost else 'false', 'true' if shield else 'false'))
        return json.loads(str(raw))

    def test_examples(self):
        # 5,000 → 부스터 최소 1,000P / 100,000 → 10,000 / 1,000,000 → 100,000
        self.assertEqual(self.fees(5000, boost=True)['boost'], 1000)
        self.assertEqual(self.fees(100000, boost=True)['boost'], 10000)
        self.assertEqual(self.fees(1000000, boost=True)['boost'], 100000)
        self.assertEqual(self.fees(15000, boost=True)['boost'], 1500)
        self.assertEqual(self.fees(1200000, shield=True)['shield'], 1200000)

    def test_rules_fee_matches(self):
        self.assertIn('function boostFee(s) { return (s / 10) < 1000 ? 1000 : (s / 10); }', self.rules)
        self.assertIn('function shieldFee(s) { return s; }', self.rules)
        # 규칙이 차감액을 stake + betFee 로만 통과시킨다
        self.assertIn('after == before - s - betFee(s, b, k)', self.rules)

    def test_boost_multiplier(self):
        self.assertEqual(self.ctx.eval('window.VERSUS_SHOP.BOOST_MULT'), 2.0)
        self.assertIn('BOOST_MULT = 2.0', read('tools', 'settle_bets.py'))


class HomeWiring(unittest.TestCase):
    def setUp(self):
        self.html = read('index.html')      # 첫 화면 = 공터
        self.games = read('games.html')     # 경기·배당 화면
        self.js = read('home.js')
        self.betting = read('betting.js')

    def test_index_is_the_game_home(self):
        """2026-12-10 — 첫 화면을 예전의 경기·배당 홈으로 되돌렸다(마이타운·캐릭터 없음)."""
        self.assertIn('<title>VERSUS — 오늘의 매치업', self.html)
        for f in ('data.js?v=', 'app.js?v=', 'betting.js?v=', 'id="dates"', 'id="tabs"'):
            self.assertIn(f, self.html, f)
        # 캐릭터·마이타운·광장은 첫 화면에서 빠졌다
        for bad in ('home.css?v=', 'home.js?v=', 'home-art.js?v=', 'home-items.js?v=',
                    'char-sprites.js?v=', 'charmodal.js?v=', 'plaza.html', '마이타운'):
            self.assertNotIn(bad, self.html, bad)
        self.assertIn('window.VERSUS_NO_CHAR', self.html)   # 배당 슬립 알약도 캐릭터를 안 그린다
        # 경기·배당 화면(games.html)도 같은 구조로 남는다
        self.assertIn('id="dates"', self.games)
        self.assertIn('data.js?v=', self.games)
        self.assertIn('app.js?v=', self.games)

    def test_weekday_strip_shows_games(self):
        """월~일 요일 칸을 누르면 그 날 경기가 바로 뜨고, 첫 화면은 오늘 '전체' 경기 목록이다."""
        js = read('app.js')
        self.assertIn('WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"]', js)
        self.assertIn('class="day-cell', js)
        self.assertIn('var isHome = state.sport === null && !isFavorites && !isAll;', js)
        # 주소에 해시가 없으면 첫 화면부터 전체(오늘) 경기 목록으로 들어간다
        self.assertIn('if (!(location.hash || "").replace(/^#/, "")) {', js)
        self.assertIn('state.allSports = true;', js)

    def test_nav_link(self):
        self.assertIn('data-home-link>🏠 홈</a>', self.betting)
        self.assertNotIn('🏟 마이타운', self.betting)          # 옛 홈처럼 마이타운 진입 없음
        self.assertIn('VERSUS_NO_CHAR', self.betting)         # 홈에서는 상점 메뉴도 숨긴다
        self.assertIn('data-shop-link', self.betting)         # 다른 화면에서는 그대로 남는다

    def test_build_payload_matches_rules(self):
        m = re.search(r'tx\.set\(ref, \{(.*?)\n        \}\);', self.js, re.S)
        self.assertIsNotNone(m)
        payload = m.group(1)
        for key in ('type:', 'gx:', 'gy:', 'fw:', 'fh:', 'level: 1', 'yield:', 'buff:', 'builtAt:', 'lastYieldAt:'):
            self.assertIn(key, payload, key)

    def test_writes_are_transactions(self):
        self.assertIn('lastBuildId: docId', self.js)
        self.assertIn('lastUpgradeId: docId', self.js)
        self.assertIn('lastClaimId: docId, lastClaimDays: nowDays', self.js)
        self.assertIn('serverTimestamp()', self.js)

    def test_move_building(self):
        """옮기기 — 자리(gx·gy)만 바꾸는 규칙 분기 + 화면 흐름."""
        src = rules_src()
        m = re.search(r'match /buildings/\{bid\} \{(.*?)\n      \}', src, re.S).group(1)
        self.assertIn("hasOnly(['gx','gy'])", m)
        self.assertIn('request.resource.data.gx + buildingFw(bType(resource.data)) <= 6', m)
        self.assertIn('request.resource.data.gy + buildingFh(bType(resource.data)) <= 8', m)
        js = read('home.js')
        for fn in ('function startMove(', 'function cancelMove(', 'function openMoveAt(', 'async function moveTo('):
            self.assertIn(fn, js)
        self.assertIn('update({ gx: at.gx, gy: at.gy })', js)
        self.assertIn('canPlace(type, gx, gy, ignoreDocId)', js)   # 옮길 건물은 빼고 빈 자리 검사

    def test_trophy_room_shows_conquest(self):
        js = read('home.js')
        self.assertIn("b.type === 'trophy'", js)
        self.assertIn('function trophyBlock()', js)
        self.assertIn('VERSUS_CROWN', js)
        self.assertIn('안으로 들어가 보기', js)
        self.assertIn('map-data.js', read('index.html'))     # 점령 현황을 읽으려면 지도 데이터가 필요
        self.assertIn("(id == 'trophy' && level == 1) ? 96000", rules_src())

    def test_scene_follows_kst_time(self):
        self.assertIn("timeZone: 'Asia/Seoul'", self.js)
        self.assertIn('renderSceneOnce()', self.js)
        self.assertIn('30 * 60 * 1000', self.js)
        self.assertIn('data-phase', self.js)

    def test_rules_banner(self):
        self.assertIn('raw.githubusercontent.com/dino02232-boop/clutch/main/firestore.rules', self.js)

    def test_betting_shows_home_buff_and_pay_row(self):
        self.assertIn('homePct', self.betting)
        self.assertIn("collection('buildings')", self.betting)
        self.assertIn('betHomeRow', self.betting)
        for label in ('보유', '베팅액', '아이템', '총 필요', '베팅 후'):
            self.assertIn(label, self.betting)


class GearBonus(unittest.TestCase):
    """장비(옷) 보너스 — 배당(옷·장신구)·마이타운 하루 수익(모자·신발) 두 축만. 서버가 칸 상한으로 검증한다."""

    def setUp(self):
        self.ctx = load_ctx('char-parts.js', 'shop-items.js')

    def parts(self, slot):
        return json.loads(str(self.ctx.eval('JSON.stringify(window.VERSUS_CHAR.partsOf("%s"))' % slot)))

    def bonus(self, pid):
        return self.ctx.eval('window.VERSUS_SHOP.partBonus("%s")' % pid)

    def test_axes(self):
        gear = json.loads(str(self.ctx.eval('JSON.stringify(window.VERSUS_SHOP.GEAR)')
                               .replace('true', 'true')))
        self.assertEqual(dict((k, v['axis']) for k, v in gear.items()),
                         {'body': 'odds', 'acc': 'odds', 'hat': 'income', 'shoes': 'income'})
        for slot in ('bg', 'hair', 'face', 'back'):
            self.assertNotIn(slot, gear)          # 꾸미기 칸은 보너스 없음

    def test_caps_and_tiers(self):
        for slot, cap in (('body', 8), ('acc', 6), ('hat', 8), ('shoes', 6)):
            for p in self.parts(slot):
                b = self.bonus(p['id'])
                self.assertLessEqual(b, cap, p['id'])
                if p['tier'] == 'basic':
                    self.assertEqual(b, 0, p['id'])

    def test_total_caps(self):
        raw = self.ctx.eval('JSON.stringify(window.VERSUS_SHOP.gearBonus('
                            '{body:"body-gold",acc:"acc-orb",hat:"hat-horn-gold",shoes:"shoes-gold"}))')
        self.assertEqual(json.loads(str(raw)), {'odds': 14, 'income': 14})
        raw = self.ctx.eval('JSON.stringify(window.VERSUS_SHOP.gearBonus(null))')
        self.assertEqual(json.loads(str(raw)), {'odds': 0, 'income': 0})

    def test_rules_income_table_matches(self):
        src = rules_src()
        body = re.search(r'function gearIncome\(partId\) \{(.*?)\n    \}', src, re.S).group(1)
        table = dict((pid, int(v)) for pid, v in re.findall(r"\(partId == '([a-z-]+)'\) \? (\d+)", body))
        for slot, cap in (('hat', 8), ('shoes', 6)):
            for p in self.parts(slot):
                self.assertEqual(min(cap, table.get(p['id'], 0)), self.bonus(p['id']), p['id'])
        for pid in table:
            self.assertIn(pid.split('-')[0], ('hat', 'shoes'), pid)   # 배당 쪽 파츠는 규칙에 없다

    def test_rules_claim_includes_gear(self):
        body = re.search(r'function matchingClaim\(uid\) \{(.*?)\n    \}', rules_src(), re.S).group(1)
        self.assertIn('gearIncomePct(uid)', body)
        self.assertIn('/ 1000', body)
        js = read('home.js')
        self.assertIn('gearBonus(S.char).income', js)
        self.assertIn('Math.floor(n * gearIncomePct() / 1000)', js)

    def test_settle_table_matches_shop(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location('settle_gear', os.path.join(ROOT, 'tools', 'settle_bets.py'))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        self.assertEqual(mod.GEAR_CAP, {'body': 8, 'acc': 6})
        for slot, cap in (('body', 8), ('acc', 6)):
            for p in self.parts(slot):
                self.assertEqual(min(cap, mod.GEAR_ODDS.get(p['id'], 0)), self.bonus(p['id']), p['id'])
        for pid in mod.GEAR_ODDS:
            self.assertIn(pid.split('-')[0], ('body', 'acc'), pid)

    def test_betting_and_shop_show_gear(self):
        bet = read('betting.js')
        self.assertIn('gearPct', bet)
        self.assertIn('betGearRow', bet)
        self.assertIn('betFormula', bet)
        self.assertIn('betDoc.gearPct=gearPct', bet)
        self.assertIn('partBonus', read('shop.js'))
        self.assertIn('pc-bonus', read('shop.js'))
        self.assertIn("'gearPct'", rules_src())


class TrainHall(unittest.TestCase):
    """훈련장 — 1단계 +0.5%, 최대 20단계(+10%). 비용·규칙·정산이 같은 값이어야 한다."""

    def setUp(self):
        self.ctx = load_home()

    def test_scale(self):
        H = 'window.VERSUS_HOME'
        self.assertEqual(self.ctx.eval('%s.TRAIN_MAX' % H), 20)
        self.assertEqual(self.ctx.eval('%s.TRAIN_PERMILLE' % H), 5)
        self.assertEqual(self.ctx.eval('%s.trainPct(0)' % H), 0)
        self.assertEqual(self.ctx.eval('%s.trainPct(1)' % H), 5)
        self.assertEqual(self.ctx.eval('%s.trainPct(20)' % H), 100)
        self.assertEqual(self.ctx.eval('%s.trainPct(99)' % H), 100)      # 상한
        self.assertEqual(self.ctx.eval('%s.trainPrice(1)' % H), 10000)
        self.assertEqual(self.ctx.eval('%s.trainPrice(20)' % H), 105000)

    def test_rules_price_matches(self):
        src = rules_src()
        self.assertIn('function trainPrice(level) { return 5000 + 5000 * level; }', src)
        self.assertIn('function matchingTrain(uid)', src)
        self.assertIn("hasOnly(['points','train'])", src)
        body = re.search(r'function matchingTrain\(uid\) \{(.*?)\n    \}', src, re.S).group(1)
        self.assertIn('train <= 20', body)
        self.assertIn('before.points - trainPrice(train)', body)

    def test_home_ui_has_training(self):
        js = read('home.js')
        self.assertIn("b.type === 'train' ? trainBlock()", js)
        self.assertIn('async function trainUp()', js)
        self.assertIn('train: cur + 1', js)
        self.assertIn('S.train = Number(v.train) || 0', js)

    def test_betting_sends_train_pct(self):
        bet = read('betting.js')
        self.assertIn('trainPct', bet)
        self.assertIn('betTrainRow', bet)
        self.assertIn('betDoc.trainPct=trainPct', bet)
        self.assertIn("'trainPct'", rules_src())

    def test_settle_caps_train(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location('settle_train', os.path.join(ROOT, 'tools', 'settle_bets.py'))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        self.assertEqual((mod.TRAIN_MAX, mod.TRAIN_PERMILLE), (20, 5))


if __name__ == '__main__':
    unittest.main(verbosity=2)


class PlazaAndCheer(unittest.TestCase):
    """광장(캐릭터 모임 + 라이브 전광판)과 응원 채팅 — 읽기 전용·도배 방지·100자."""

    def setUp(self):
        self.plaza = read('plaza.html')
        self.plaza_js = read('plaza.js')
        self.cheer_js = read('cheer.js')
        self.rules = rules_src()

    def test_plaza_renders_people_and_live_board(self):
        self.assertIn('char-parts.js?v=', self.plaza)
        self.assertIn('data.js?v=', self.plaza)              # 라이브 경기 전광판은 기존 크론 데이터
        self.assertIn('plazaPeople', self.plaza)
        self.assertIn('pbList', self.plaza)
        self.assertIn("collection('users')", self.plaza_js)  # 이름·캐릭터·칭호만 읽는다
        for bad in ('buildings', 'points'):                   # 다른 사람의 건물·포인트는 읽지 않는다
            self.assertNotIn("collection('users').doc(", self.plaza_js)
        self.assertIn("state) || g.status || ''", self.plaza_js)
        self.assertIn('cheer.html?g=', self.plaza_js)

    def test_cheer_is_login_only_and_limited(self):
        self.assertIn("keys().hasOnly(['uid','name','body','createdAt'])", self.rules)
        self.assertIn('request.resource.data.body.size() <= 100', self.rules)
        self.assertIn('cheerThrottleOk(request.auth.uid)', self.rules)
        self.assertIn("duration.value(5, 's')", self.bodys())
        self.assertIn("match /cheers/{gameId}/messages/{msgId}", self.rules)
        self.assertIn('allow update, delete: if false;', self.rules)
        self.assertIn('lastCheerAt', self.rules)

    def test_cheer_client_matches_rules(self):
        self.assertIn('batch.update(db.collection(\'users\').doc(uid), { lastCheerAt:', self.cheer_js)
        self.assertIn("maxlength=\"100\"", read('cheer.html'))
        self.assertIn('limit(LIMIT)', self.cheer_js)
        self.assertIn('규칙을 게시한 뒤', self.cheer_js)

    def test_home_links_to_plaza(self):
        """광장 페이지는 그대로 있고, 홈에서는 빠진다(캐릭터 안 보이게)."""
        self.assertTrue(os.path.exists(os.path.join(ROOT, 'plaza.html')))
        self.assertNotIn('plaza.html', read('index.html'))

    def bodys(self):
        m = re.search(r'function cheerThrottleOk\(uid\) \{(.*?)\n    \}', self.rules, re.S)
        self.assertIsNotNone(m)
        return m.group(1)
