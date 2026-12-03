#!/usr/bin/env python3
"""tools — 상점(shop.js) 오류 원인 표기 검사.

  python3 -m unittest discover -s tools -p 'test_*.py'

규칙(permission-denied)에 막힐 때 어느 요청이 막혔는지 배너 끝에
[원인: <태그> / <코드>] 로 작게 보이게 해 두었다. 여기서 확인하는 것:
  1) fail(e, fallback, tag) 호출마다 태그가 붙어 있는지(빠지면 원인을 못 찾는다)
  2) 태그 이름이 정해진 다섯 가지(items-read, buy:<id>, save:quiet, save:manual, user-read)인지
  3) 규칙 배너에만 원인이 붙고 토스트 문구(RULES_TEXT)는 그대로인지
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
        self.assertIn('function fail(e, fallback, tag)', self.src)
        self.assertIn('function banner(text, isRules, cause)', self.src)
        self.assertIn('class="shop-cause"', self.src)
        # 토스트 문구는 원인을 붙이지 않는다.
        self.assertIn("var RULES_TEXT = ", self.src)
        self.assertNotIn('RULES_TEXT + why', self.src)

    def test_script_parses(self):
        quickjs.Context().eval('var window={};var document={addEventListener:function(){}};'
                               'var firebase={firestore:{FieldValue:{serverTimestamp:function(){}}}};'
                               '\n' + self.src)


if __name__ == '__main__':
    unittest.main(verbosity=2)
