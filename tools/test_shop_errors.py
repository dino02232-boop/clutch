#!/usr/bin/env python3
"""tools — 상점(shop.js) 오류 원인 표기 · 미보유 파츠 검사.

  python3 -m unittest discover -s tools -p 'test_*.py'

규칙(permission-denied)에 막힐 때 어느 요청이 막혔는지 배너 끝에
[원인: <태그> / <코드> / <보조>] 로 작게 보이게 해 두었다. 여기서 확인하는 것:

  1) fail(e, fallback, tag) 호출마다 태그가 붙어 있는지(빠지면 원인을 못 찾는다)
  2) 태그 이름이 정해진 다섯 가지(items-read, buy:<id>, save:quiet, save:manual, user-read)인지
  3) 규칙 배너에만 원인이 붙고 토스트 문구(RULES_TEXT)는 그대로인지
  4) 저장 거절 보조 표시가 allOwned=true/false 와 실제로 보낸 여덟 칸(+gender) 값인지
     (slots= 같은 JSON dump 가 아니라 bg=…,hair=… 형식 — 2026-12-03 디버깅용)
  5) unownedPreview() 가 '이미 저장된 칸'까지 여덟 칸 전부에서 미보유 파츠를 잡는지,
     savePayload() 가 미보유 칸을 저장값 → 무료 기본값 순으로 되돌리는지 (2026-12-03 버그)
"""
import json
import os
import re
import unittest

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAGS = {'items-read', 'save:quiet', 'save:manual', 'user-read'}


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding='utf-8') as f:
        return f.read()


class ShopErrorTags(unittest.TestCase):
    def setUp(self):
        self.src = read('shop.js')

    def test_every_fail_call_has_a_tag(self):
        calls = re.findall(r'fail\(e,[^;]*?\)', self.src, re.S)
        self.assertGreaterEqual(len(calls), 4, calls)
        for call in calls:
            parts = [p.strip() for p in call[len('fail('):-1].split(',')]
            # fallback 문자열 안에 쉼표가 있을 수 있어 마지막 인자만 본다.
            self.assertGreaterEqual(len(parts), 3, '태그 없는 fail(): %s' % call)

    def test_tag_names(self):
        for tag in re.findall(r"'((?:items-read|user-read|save:quiet|save:manual|buy:)[^']*)'", self.src):
            if tag == 'buy:':
                continue          # 'buy:' + p.id 로 만드는 앞부분
            self.assertIn(tag, TAGS, '알 수 없는 태그: %s' % tag)
        self.assertIn("'buy:' + p.id", self.src)

    def test_cause_only_on_rules_banner(self):
        self.assertIn('function fail(e, fallback, tag, extra)', self.src)
        self.assertIn('function banner(text, isRules, cause)', self.src)
        self.assertIn('class="shop-cause"', self.src)
        # 토스트 문구는 원인을 붙이지 않는다.
        self.assertIn("var RULES_TEXT = ", self.src)
        self.assertNotIn('RULES_TEXT + why', self.src)

    def test_save_failure_adds_all_owned_flag_and_payload(self):
        # 저장 거절의 보조 표시는 allOwned 판정 + 실제로 보낸 여덟 칸(+gender) 값.
        self.assertIn("var cause = 'allOwned=' + (allOwned ? 'true' : 'false')", self.src)
        self.assertIn("+ ' | ' + payloadText(payload)", self.src)
        self.assertIn("quiet ? 'save:quiet' : 'save:manual', cause", self.src)
        # 파츠 목록을 통째로 넘기는 slots= 형식은 여전히 쓰지 않는다.
        self.assertNotIn('slots=', self.src)
        # 여덟 칸 키를 슬롯 순서대로 key=value 로 잇고, gender 는 있을 때만 붙인다(보낸 값 그대로).
        self.assertIn("var t = C.slots.map(function (s) { return s.key + '=' + p[s.key]; }).join(',');", self.src)
        self.assertIn("if (p.gender) t += ',gender=' + p.gender;", self.src)

    def test_script_parses(self):
        quickjs.Context().eval('var window={};var document={addEventListener:function(){}};'
                               'var firebase={firestore:{FieldValue:{serverTimestamp:function(){}}}};'
                               '\n' + self.src)


# shop.js 안쪽 함수(미보유 파츠 검사·저장 Payload)를 실제 파츠 데이터로 돌려 본다.
HARNESS = r"""
var window = { __SHOP_TEST__: true };
// shop.js 는 그리는 단계에서 없는 요소를 만나면 그냥 건너뛴다(getElementById → null).
var document = {
  getElementById: function () { return null; },
  querySelectorAll: function () { return []; },
  addEventListener: function () {}
};
var firebase = { firestore: { FieldValue: { serverTimestamp: function () {} } } };
__PARTS__
__ITEMS__
__SHOP__
var api = window.__SHOP_TEST_API, C = window.VERSUS_CHAR, S = api.S;
var FREE = C.DEFAULT;
function preview(over) {
  var c = {};
  C.slots.forEach(function (s) { c[s.key] = FREE[s.key]; });
  Object.keys(over || {}).forEach(function (k) { c[k] = over[k]; });
  return C.norm(c);
}
function names(lacks) { return lacks.map(function (p) { return p.name; }).sort(); }
var out = {};

// ① 예전 버그: 저장값에 미보유 파츠(hair-flame)가 들어 있고 미리보기가 그것과 같아도 잡아야 한다.
S.owned = {}; S.itemsLoaded = true;
S.saved = preview({ hair: 'hair-flame' });
S.preview = preview({ hair: 'hair-flame' });
out.savedOnlyLacks = names(api.unownedPreview());
out.savedOnlyPayload = api.savePayload();
out.savedOnlyText = api.blockedText(api.unownedPreview());

// ② 산 파츠는 통과, 안 산 미리보기는 잡는다.
S.owned = { 'shoes-gold': true, 'hair-messy': true };
S.saved = preview({ hair: 'hair-flame' });
S.preview = preview({ hair: 'hair-messy', shoes: 'shoes-gold', hat: 'hat-horn' });
out.mixedLacks = names(api.unownedPreview());
out.mixedText = api.blockedText(api.unownedPreview());
out.mixedPayload = api.savePayload();

// ③ 저장값도 미리보기도 미보유인 칸은 무료 기본값으로, 미보유 미리보기는 저장값(무료)으로 되돌린다.
S.owned = {};
S.saved = preview({ body: 'body-navy' });
S.preview = preview({ body: 'body-navy', hat: 'hat-cap' });
out.repairLacks = names(api.unownedPreview());
out.repairPayload = api.savePayload();

// ④ 여덟 칸이 모두 무료·보유 파츠면 아무 것도 잡지 않고 미리보기를 그대로 저장한다.
S.owned = { 'shoes-gold': true, 'hat-cap': true };
S.saved = preview();
S.preview = preview({ shoes: 'shoes-gold', hat: 'hat-cap' });
out.allOwnedLacks = names(api.unownedPreview());
out.allOwnedPayload = api.savePayload();

// ⑤ 보유 목록을 아직 못 받았으면(S.itemsLoaded=false) 산 파츠도 미보유로 보인다 — 저장값을 지우지 않는다.
S.owned = {}; S.itemsLoaded = false;
S.saved = preview({ body: 'body-navy' });
S.preview = preview({ body: 'body-navy', hat: 'hat-cap' });
out.unloadedPayload = api.savePayload();

// ⑥ 여자 체형(gender:'f')도 그대로 보존되는지.
S.owned = {}; S.saved = preview(); S.preview = preview({ hair: 'hair-bob' });
S.preview.gender = 'f';
out.genderPayload = api.savePayload();

// ⑦ 저장 거절 원인에 붙는 payload 요약 — 여덟 칸 순서 + gender 는 있을 때만.
out.payloadText = api.payloadText(preview({ bg: 'bg-sakura', hair: 'hair-messy', face: 'face-smirk',
  body: 'body-grey', shoes: 'shoes-leather', hat: 'hat-cap', acc: 'acc-necklace', back: 'back-wings' }));
var withGender = preview({ hair: 'hair-bob' });
withGender.gender = 'f';
out.payloadTextGender = api.payloadText(withGender);

JSON.stringify(out);
"""


class ShopUnownedParts(unittest.TestCase):
    """unownedPreview() · savePayload() 동작 — 도트 파츠 데이터를 실제로 불러 돌린다."""

    @classmethod
    def setUpClass(cls):
        ctx = quickjs.Context()
        js = (HARNESS
              .replace('__PARTS__', read('char-parts.js'))
              .replace('__ITEMS__', read('shop-items.js'))
              .replace('__SHOP__', read('shop.js')))
        cls.out = json.loads(ctx.eval(js))

    def test_catches_unowned_part_already_in_saved_value(self):
        # 예전에는 id !== S.saved[s.key] 예외 때문에 빈 배열 → 저장이 계속 permission-denied 였다.
        self.assertEqual(self.out['savedOnlyLacks'], ['불꽃 갈기'])

    def test_saved_unowned_slot_falls_back_to_free_default(self):
        payload = self.out['savedOnlyPayload']
        self.assertEqual(payload['hair'], 'hair-short')       # 무료 기본값
        self.assertEqual(payload['bg'], 'bg-none')      # 배경 슬롯은 2026-12-05 제거 — 저장 구조만 유지
        self.assertNotIn('gender', payload)                   # 남자는 8칸 그대로

    def test_message_names_the_part_and_the_saved_case(self):
        text = self.out['savedOnlyText']
        self.assertIn('미리보기 중인 미구매 파츠(불꽃 갈기)가 있어요.', text)
        self.assertIn('구매하거나 되돌린 뒤 저장해 주세요.', text)
        # 저장값이 원인일 때는 '되돌리기'로 안 풀리므로 그 칸에서 다른 파츠를 고르라고 알려 준다.
        self.assertIn('머리 칸에서 다른 파츠를 고르면', text)

    def test_owned_parts_pass_and_unowned_preview_is_caught(self):
        self.assertEqual(self.out['mixedLacks'], ['뿔 투구'])
        self.assertNotIn('머리 칸에서', self.out['mixedText'])   # 방금 고른 미리보기에는 저장값 안내를 붙이지 않는다
        payload = self.out['mixedPayload']
        self.assertEqual(payload['hair'], 'hair-messy')       # 산 파츠는 그대로
        self.assertEqual(payload['shoes'], 'shoes-gold')
        self.assertEqual(payload['hat'], 'hat-none')          # 미보유 미리보기 → 저장값(무료)으로

    def test_saved_unowned_slot_is_repaired_on_auto_save(self):
        # 저장값도 미리보기도 미보유인 칸은 무료 기본값으로 내려야 규칙을 통과한다(예전엔 저장값을 그대로 다시 썼다).
        self.assertEqual(self.out['repairLacks'], ['남색 제복', '야구모자'])
        payload = self.out['repairPayload']
        self.assertEqual(payload['body'], 'body-none')        # 저장값(body-navy)도 미보유 → 무료 기본값(속옷)
        self.assertEqual(payload['hat'], 'hat-none')          # 미보유 미리보기 → 저장값(무료)

    def test_all_owned_keeps_preview_untouched(self):
        self.assertEqual(self.out['allOwnedLacks'], [])
        payload = self.out['allOwnedPayload']
        self.assertEqual(payload['shoes'], 'shoes-gold')
        self.assertEqual(payload['hat'], 'hat-cap')

    def test_unloaded_items_never_wipe_saved_paid_parts(self):
        # 보유 목록 스냅샷이 실패한 상태에서 자동 저장이 돌면 산 파츠를 기본값으로 지우면 안 된다.
        payload = self.out['unloadedPayload']
        self.assertEqual(payload['body'], 'body-navy')         # 저장값 그대로
        self.assertEqual(payload['hat'], 'hat-none')           # 저장값 그대로

    def test_gender_is_kept_in_payload(self):
        self.assertEqual(self.out['genderPayload']['gender'], 'f')

    def test_cause_payload_text_lists_eight_slots_in_order(self):
        self.assertEqual(
            self.out['payloadText'],
            'hair=hair-messy,face=face-smirk,body=body-grey,'
            'shoes=shoes-leather,hat=hat-cap,acc=acc-necklace,back=back-wings')
        # 여자 체형만 ,gender=f 가 따라붙는다(남자는 여덟 칸 그대로).
        self.assertTrue(self.out['payloadTextGender'].endswith(',' + 'gender=f'))
        self.assertEqual(self.out['payloadTextGender'].count('='), 8)


if __name__ == '__main__':
    unittest.main(verbosity=2)
