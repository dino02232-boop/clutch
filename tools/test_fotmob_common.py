#!/usr/bin/env python3
"""FotMob 서명 헤더(x-mas)·캐시·부상 명단 보존 단위 테스트.

실행:  cd tools && python3 -m unittest test_fotmob_common -v

2026-12-02 제보(FotMob 401 로 부상 명단·경기 후 리뷰가 통째로 비었다)를 다시 만들지 않기 위한 것:
- 웹앱이 쓰는 규칙 그대로 x-mas 서명을 만드는가(base64 JSON + MD5(본문+비밀값).upper())
- 헤더에 요청 경로·쿼리가 그대로 들어가는가(전체 URL 을 줘도 경로만)
- 배포가 바뀌어 비밀값이 달라지면 번들에서 다시 읽어 오는가(\\" 이스케이프 포함)
- 401 이면 비밀값을 새로 받아 한 번 더 시도하고, 실패한 응답은 캐시에 남기지 않는가
- FotMob 응답이 없을 때 이미 받아 둔 결장 명단을 지우지 않는가(있으면 유지, '결장 없음'은 반영)
"""
import base64
import hashlib
import json
import os
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))

import fotmob_common as fc  # noqa: E402
import fotmob_injuries as fi  # noqa: E402

SAMPLE_BUNDLE = (
    'r.headers["x-mas"]=((e,t=new Date(Date.now()+f))=>{let r,n={url:e,code:t.getTime(),'
    'foo:"production:2e6209295465638759b4e7bdbf103653b78d919c",buildTime:"1796219728594"},'
    'o=u(`${JSON.stringify(n)}7904890c1fc8d1be61e1f96b5de3c1c1516c8195448754e907086f5d4b5e10f4`);'
    'return r=JSON.stringify({body:n,signature:o})'
)


class TokenTest(unittest.TestCase):
    def setUp(self):
        self.params = {"foo": "production:abc", "buildTime": "1700000000000", "secret": "aa" * 32}

    def test_signature_matches_web_app_rule(self):
        code = 1730380499852
        raw = json.dumps({"url": "/api/data/matches?date=20261203", "code": code,
                          "foo": self.params["foo"], "buildTime": self.params["buildTime"]},
                         separators=(",", ":"), ensure_ascii=False)
        want_sig = hashlib.md5((raw + self.params["secret"]).encode()).hexdigest().upper()
        want = base64.b64encode(
            json.dumps({"body": json.loads(raw), "signature": want_sig},
                       separators=(",", ":")).encode()).decode()

        got = fc.token("https://www.fotmob.com/api/data/matches?date=20261203",
                       code=code, params=self.params)
        self.assertEqual(got, want)

        body = json.loads(base64.b64decode(got))
        self.assertEqual(body["body"]["url"], "/api/data/matches?date=20261203")
        self.assertEqual(body["body"]["code"], code)
        self.assertEqual(body["signature"], want_sig)

    def test_code_changes_signature(self):
        a = fc.token("/api/data/matches?date=20261203", code=1, params=self.params)
        b = fc.token("/api/data/matches?date=20261203", code=2, params=self.params)
        self.assertNotEqual(a, b)

    def test_client_header_is_md5_of_day(self):
        want = hashlib.md5(("20261203" + fc.CLIENT_SALT).encode()).hexdigest().upper()
        self.assertEqual(fc.client_header("20261203"), want)


class ParseParamsTest(unittest.TestCase):
    def test_reads_foo_buildtime_secret(self):
        got = fc.parse_params(SAMPLE_BUNDLE)
        self.assertEqual(got["foo"], "production:2e6209295465638759b4e7bdbf103653b78d919c")
        self.assertEqual(got["buildTime"], "1796219728594")
        self.assertEqual(got["secret"],
                         "7904890c1fc8d1be61e1f96b5de3c1c1516c8195448754e907086f5d4b5e10f4")

    def test_reads_escaped_bundle(self):
        got = fc.parse_params(SAMPLE_BUNDLE.replace('"', '\\"'))
        self.assertEqual(got["secret"],
                         "7904890c1fc8d1be61e1f96b5de3c1c1516c8195448754e907086f5d4b5e10f4")

    def test_ignores_version_string(self):
        """같은 'production:...' 이 버전 표기에도 나와도 x-mas 쪽 값을 고른다."""
        text = ('version:"production:2e6209295465638759b4e7bdbf103653b78d919c",application:"prod",'
                + SAMPLE_BUNDLE)
        got = fc.parse_params(text)
        self.assertEqual(got["secret"],
                         "7904890c1fc8d1be61e1f96b5de3c1c1516c8195448754e907086f5d4b5e10f4")

    def test_missing_secret(self):
        got = fc.parse_params('foo:"production:abc",buildTime:"123"')
        self.assertEqual(got["foo"], "production:abc")
        self.assertIsNone(got["secret"])

    def test_refresh_params_updates_module(self):
        html = ('<script src="https://static.fotmob.com/_next/static/chunks/pages/_app-x.js"></script>')
        new_bundle = SAMPLE_BUNDLE.replace("7904890c1fc8d1be61e1f96b5de3c1c1516c8195448754e907086f5d4b5e10f4",
                                           "bb" * 32)
        with mock.patch.object(fc, "_get_text", side_effect=[html, new_bundle]):
            before = dict(fc._PARAMS)
            try:
                self.assertTrue(fc.refresh_params())
                self.assertEqual(fc._PARAMS["secret"], "bb" * 32)
            finally:
                fc._PARAMS.clear()
                fc._PARAMS.update(before)


class GetJsonTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="fotmob-test-")
        self._old_cache = fc.CACHE
        fc.CACHE = self.tmp
        self._sleep = fc.time.sleep
        fc.time.sleep = lambda *_a, **_k: None

    def tearDown(self):
        fc.CACHE = self._old_cache
        fc.time.sleep = self._sleep

    def _cache_file(self, key):
        return os.path.join(self.tmp, key + ".json")

    def test_success_is_cached(self):
        calls = []

        def fake(url, timeout=30, refreshed=False):
            calls.append(url)
            return {"leagues": [1]}

        with mock.patch.object(fc, "_request", side_effect=fake):
            a = fc.get_json("https://www.fotmob.com/api/data/matches?date=20261203", "k1")
            b = fc.get_json("https://www.fotmob.com/api/data/matches?date=20261203", "k1")
        self.assertEqual(a, b)
        self.assertEqual(len(calls), 1)          # 두 번째는 캐시에서
        self.assertTrue(os.path.exists(self._cache_file("k1")))

    def test_401_refreshes_params_and_retries(self):
        err = urllib.error.HTTPError("u", 401, "Unauthorized", {}, None)

        def fake(url, timeout=30, refreshed=False):
            if len(calls) == 0:
                calls.append(url)
                raise err
            calls.append(url)
            return {"ok": True}

        calls = []
        with mock.patch.object(fc, "_request", side_effect=fake), \
                mock.patch.object(fc, "refresh_params", return_value=True) as rp:
            got = fc.get_json("https://www.fotmob.com/api/data/matches?date=20261203", "k2")
        self.assertEqual(got, {"ok": True})
        self.assertEqual(len(calls), 2)
        rp.assert_called_once()

    def test_failure_is_not_cached(self):
        err = urllib.error.HTTPError("u", 401, "Unauthorized", {}, None)
        with mock.patch.object(fc, "_request", side_effect=err), \
                mock.patch.object(fc, "refresh_params", return_value=False), \
                mock.patch.object(fc, "RETRIES", 2):
            with self.assertRaises(urllib.error.HTTPError):
                fc.get_json("https://www.fotmob.com/api/data/matches?date=20261203", "k3")
        self.assertFalse(os.path.exists(self._cache_file("k3")))

    def test_turnstile_403_becomes_blocked_without_retry(self):
        """2026-12-15부터 FotMob 은 서명이 맞아도 403 {"code":"TURNSTILE_SILENT"} 를 준다.
        인간 확인이라 재시도·서명 갱신으로 풀리지 않으므로 한 번에 Blocked 로 올린다."""
        import io
        body = io.BytesIO(b'{"code":"TURNSTILE_SILENT"}')
        err = urllib.error.HTTPError("u", 403, "Forbidden", {}, body)
        with mock.patch.object(fc.urllib.request, "urlopen", side_effect=err), \
                mock.patch.object(fc, "refresh_params") as rp, \
                mock.patch.object(fc, "RETRIES", 3):
            with self.assertRaises(fc.Blocked):
                fc.get_json("https://www.fotmob.com/api/data/matches?date=20261221", "k4")
        rp.assert_not_called()
        self.assertFalse(os.path.exists(self._cache_file("k4")))

    def test_bad_signature_403_still_refreshes(self):
        import io
        first = {"n": 0}

        def opener(*_a, **_k):
            if first["n"] == 0:
                first["n"] += 1
                raise urllib.error.HTTPError("u", 403, "Forbidden", {},
                                             io.BytesIO(b'{"code":"bad-signature"}'))
            resp = mock.MagicMock()
            resp.__enter__ = lambda s: s
            resp.__exit__ = lambda *a: None
            resp.read = lambda: b'{"leagues":[]}'
            return resp

        with mock.patch.object(fc.urllib.request, "urlopen", side_effect=opener), \
                mock.patch.object(fc, "refresh_params", return_value=True) as rp:
            got = fc.get_json("https://www.fotmob.com/api/data/matches?date=20261221", "k5")
        self.assertEqual(got, {"leagues": []})
        rp.assert_called_once()


def game_with_injuries():
    return {
        "id": "soccer-aaa-bbb-20261209",
        "sport": "soccer",
        "status": None,
        "details": {
            "teams": [
                {"side": "home", "name": "A",
                 "injuries": [{"player": "Kim", "status": "OUT", "line": "복귀 예상 몇 주"}],
                 "injurySummary": "결장 1명",
                 "injuryNote": "FotMob 결장 명단(2026-12-03 07:00) 기준입니다.",
                 "focus": "결장 명단은 경기 전 확정 발표로 확인해야 합니다."},
                {"side": "away", "name": "B",
                 "injuries": [],
                 "injuryNote": "FotMob 결장 명단에 올라온 선수가 없습니다."},
            ]
        },
    }


class ApplyTest(unittest.TestCase):
    def test_failed_fetch_keeps_previous_injuries(self):
        g = game_with_injuries()
        fi._apply(g, [], [], "2026-12-03 08:10", "failed")
        home = g["details"]["teams"][0]
        self.assertEqual(home["injurySummary"], "결장 1명")
        self.assertEqual(home["injuries"][0]["player"], "Kim")
        self.assertEqual(home["injuryNote"], "FotMob 결장 명단(2026-12-03 07:00) 기준입니다.")
        # 사유 문구가 '응답 없음'으로 덮이지 않아야 한다
        self.assertNotIn("응답 없음", home["injuryNote"])

    def test_no_match_keeps_previous_injuries(self):
        g = game_with_injuries()
        fi._apply(g, [], [], "2026-12-03 08:10", "no-match")
        self.assertEqual(g["details"]["teams"][0]["injurySummary"], "결장 1명")

    def test_empty_team_gets_reason_note(self):
        g = game_with_injuries()
        g["details"]["teams"][0].pop("injuries")
        g["details"]["teams"][0].pop("injurySummary")
        g["details"]["teams"][0].pop("injuryNote")
        fi._apply(g, [], [], "2026-12-03 08:10", "failed")
        self.assertIn("결장 명단을 확인하지 못했습니다", g["details"]["teams"][0]["injuryNote"])

    def test_ok_with_players_replaces_list(self):
        g = game_with_injuries()
        rows = [{"player": "Lee", "status": "OUT", "line": "복귀 예상 몇 주"}]
        fi._apply(g, rows, [], "2026-12-03 08:10", "ok")
        home = g["details"]["teams"][0]
        self.assertEqual([r["player"] for r in home["injuries"]], ["Lee"])
        self.assertEqual(home["injurySummary"], "결장 1명")
        self.assertIn("2026-12-03 08:10", home["injuryNote"])
        self.assertIn("FotMob 기준 결장 1명", home["focus"])

    def test_ok_with_nobody_clears_previous_list(self):
        """FotMob 이 '결장 없음'이라고 답했으면 예전 명단을 남기지 않는다."""
        g = game_with_injuries()
        fi._apply(g, [], [], "2026-12-03 08:10", "ok")
        home = g["details"]["teams"][0]
        self.assertEqual(home["injuries"], [])
        self.assertNotIn("injurySummary", home)
        self.assertIn("올라온 선수가 없습니다", home["injuryNote"])


    def test_blocked_keeps_previous_injuries_and_notes_reason(self):
        g = game_with_injuries()
        fi._apply(g, [], [], "2026-12-16 06:42", "blocked")
        home, away = g["details"]["teams"]
        self.assertEqual(home["injurySummary"], "결장 1명")
        self.assertEqual(home["injuries"][0]["player"], "Kim")
        self.assertIn("인간 확인", away["injuryNote"])


    def test_add_ratings_warns_once_on_block(self):
        """결과 갱신은 경기마다 add_ratings 를 부르므로 차단 경고는 한 번만 찍는다."""
        import contextlib
        import io
        g = game_with_injuries()
        g["details"]["fotmobId"] = 5749788
        buf = io.StringIO()
        fi._BLOCKED_WARNED = False
        try:
            with mock.patch.object(fi, "_details", side_effect=fc.Blocked("x")), \
                    contextlib.redirect_stdout(buf):
                self.assertEqual(fi.add_ratings(g), 0)
                self.assertEqual(fi.add_ratings(g), 0)
        finally:
            fi._BLOCKED_WARNED = False
        self.assertEqual(buf.getvalue().count("인간 확인"), 1)


if __name__ == "__main__":
    unittest.main()
