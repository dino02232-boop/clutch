#!/usr/bin/env python3
"""CLUTCH — FotMob 공개 엔드포인트 공용 접속기 (x-mas 서명 헤더 + 캐시 + 비밀값 자동 갱신)

FotMob 은 2026-12 초부터 `/api/data/*` 응답에 서명 헤더 `x-mas` 를 요구합니다. 헤더가 없거나
서명이 틀리면 401 이 오고, 그때까지 쓰던 부상 명단·경기 후 리뷰가 통째로 비어 버렸습니다
(2026-12-02 종료 경기 postgame 0건, 12-09 예정 경기 injurySummary 0건).

FotMob 웹앱이 요청마다 만드는 헤더는 이 모양입니다.

    body      = { url, code: 요청 시각(ms), foo: "production:<빌드 해시>", buildTime: "<빌드 시각>" }
    signature = MD5(JSON.stringify(body) + secret).hexdigest().upper()
    x-mas     = base64(JSON.stringify({ body, signature }))

`foo`·`buildTime`·`secret` 은 FotMob 이 배포할 때마다 바뀝니다(비밀값은 그들의 JS 번들 안에
있습니다). 그래서 이 모듈은

  1. 아래 DEFAULT_* 값(마지막으로 확인한 빌드)으로 먼저 시도하고,
  2. 401(또는 빌드가 바뀌었다는 응답)이 오면 fotmob.com 첫 페이지 → `_app-*.js` 번들에서
     지금 값을 다시 읽어 와 한 번 더 시도합니다.
     (`refresh_params()` — 번들 주소는 배포마다 바뀌므로 페이지에서 찾습니다)
  3. 그래도 안 되면 예외를 그대로 올려 보냅니다. 부르는 쪽은 그 실패를 삼키고 **이미 받아 둔
     값은 지우지 않습니다**(fotmob_injuries._apply 주석 참고).

이 헤더는 FotMob 이 공개 웹 페이지를 그릴 때 쓰는 것과 같은 요청입니다. 키·회원가입·결제는
쓰지 않으며, 비공식 엔드포인트라 예고 없이 바뀔 수 있습니다. 캐시는 fetch_nba.get_json 과
같은 폴더(CLUTCH_CACHE_DIR, 기본 tools/cache)에 둡니다.

2026-12-15 저녁부터 서명이 맞아도 `/api/data/*` 가 403 `{"code":"TURNSTILE_SILENT"}` 를
돌려줍니다. FotMob 이 웹앱에 Cloudflare Turnstile('Checking your browser' / 'Confirm you're
human')을 붙였고, 브라우저가 `challenges.cloudflare.com` 의 Turnstile 위젯 → POST
`/api/turnstile/verify` → `turnstile_verified` 쿠키(24시간)를 받아야 API 가 응답합니다.
사람이 브라우저에서 통과해야 하는 절차라 서버 스크립트에서는 통과할 수 없고, 서명값을 다시
받아도 결과가 같습니다. 그래서 이 경우는 재시도·비밀값 갱신 없이 `Blocked` 를 올려 보내고,
부르는 쪽이 한 줄로 알린 뒤 그 실행의 FotMob 작업만 건너뜁니다(이미 받아 둔 값은 그대로).
"""

import base64
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("CLUTCH_CACHE_DIR") or os.path.join(HERE, "cache")
RETRIES = int(os.environ.get("CLUTCH_RETRIES") or 3)
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")
HOME = "https://www.fotmob.com/"
# FotMob 이 'x-mas' 말고도 같이 보는 클라이언트 표식 (pub.* 호출에 쓰는 값과 같은 규칙)
CLIENT_SALT = "nnarbfotmob"

# 2026-12-16에 확인한 값. 배포가 바뀌면 refresh_params() 가 번들에서 다시 읽는다.
DEFAULT_FOO = "production:4b669c45060bc75a83ae04d17967954dd5a49407"
DEFAULT_BUILD = "1797343822245"
DEFAULT_SECRET = "7afd4578183415a80969e30e512322fabb1001ffa29d49806bd302af694065c2"

# 서명 문제(비밀값 재확인으로 풀 수 있음)와 인간 확인(스크립트로 풀 수 없음) 구분.
SIGNATURE_CODES = ("bad-signature", "build-too-old", "code-expired")
TURNSTILE_CODES = ("TURNSTILE_SILENT", "TURNSTILE_REQUIRED", "TURNSTILE_CHALLENGE")
GATE_MESSAGE = ("FotMob가 자동 요청을 막고 있습니다(Cloudflare Turnstile 인간 확인, 2026-12-15부터) "
                "— 브라우저에서 사람이 통과해야 /api/data 응답이 오므로 스크립트로는 받을 수 없습니다")


class Blocked(Exception):
    """FotMob 이 자동 요청을 인간 확인(Turnstile)으로 막았을 때. 재시도·서명 갱신해도 같다."""

_PARAMS = {"foo": DEFAULT_FOO, "buildTime": DEFAULT_BUILD, "secret": DEFAULT_SECRET,
           "fetchedAt": None}


# ── 서명 헤더 ───────────────────────────────────────────────────────
def _b64(text):
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def token(url, code=None, params=None):
    """요청 URL(경로+쿼리) → x-mas 헤더 값."""
    p = params or _PARAMS
    body = {"url": _path_of(url), "code": int(code if code is not None else time.time() * 1000),
            "foo": p["foo"], "buildTime": p["buildTime"]}
    raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False)
    sig = hashlib.md5((raw + p["secret"]).encode("utf-8")).hexdigest().upper()
    return _b64(json.dumps({"body": body, "signature": sig}, separators=(",", ":"),
                           ensure_ascii=False))


def client_header(day=None):
    """fotmob-client 헤더 — MD5(yyyyMMdd + salt) 대문자(그들의 _app 번들과 같은 규칙)."""
    d = day or datetime.now(timezone.utc).strftime("%Y%m%d")
    return hashlib.md5((d + CLIENT_SALT).encode("utf-8")).hexdigest().upper()


def _path_of(url):
    m = re.match(r"^https?://[^/]+(/.*)$", url)
    return m.group(1) if m else url


# ── 비밀값 자동 갱신 ────────────────────────────────────────────────
def _get_text(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "ignore")


def parse_params(bundle_text):
    """JS 번들 → {foo, buildTime, secret}. 못 찾은 항목은 None.

    FotMob 은 이 코드 조각을 다른 문자열 안에 넣어 내보낼 때가 있어(\" 로 이스케이프된 형태)
    먼저 역슬래시를 걷어 낸 글에서 찾는다. 같은 'production:...' 문자열이 다른 자리(버전 표기)
    에도 나오므로, `foo:"..."` 와 `buildTime:"..."` 가 붙어 있는 자리를 기준으로 삼는다.
    """
    text = (bundle_text or "").replace('\\"', '"')
    out = {"foo": None, "buildTime": None, "secret": None}
    at = -1
    m = re.search(r'foo\s*:\s*"(production:[0-9a-fA-F]+)"\s*,\s*buildTime\s*:\s*"(\d+)"', text)
    if m:
        out["foo"], out["buildTime"] = m.group(1), m.group(2)
        at = m.start()
    else:
        m2 = re.search(r'foo\s*:\s*"(production:[0-9a-fA-F]+)"', text)
        if m2:
            out["foo"], at = m2.group(1), m2.start()
        m3 = re.search(r'buildTime\s*:\s*"(\d+)"', text)
        if m3:
            out["buildTime"] = m3.group(1)
    if at >= 0:
        window = text[max(0, at - 200): at + 700]
        # 서명 재료: JSON.stringify(body) 뒤에 붙는 64자 hex 문자열
        s = (re.search(r'stringify\([A-Za-z_$][\w$]*\)\}([0-9a-fA-F]{64})', window)
             or re.search(r'([0-9a-fA-F]{64})', window))
        if s:
            out["secret"] = s.group(1).lower()
    return out


def refresh_params(verbose=False):
    """fotmob.com 번들에서 지금 쓰는 foo·buildTime·secret 을 다시 읽는다. 성공하면 True."""
    try:
        html = _get_text(HOME)
    except Exception as e:
        if verbose:
            print("  ! FotMob 첫 페이지를 못 받았습니다: %s" % e, file=sys.stderr)
        return False
    srcs = re.findall(r'<script[^>]+src="([^"]+_app-[^"]+\.js)"', html) or \
        re.findall(r'<script[^>]+src="([^"]+\.js)"', html)
    for src in srcs:
        if "static.fotmob.com" not in src:
            continue
        try:
            bundle = _get_text(src)
        except Exception:
            continue
        got = parse_params(bundle)
        if got["secret"] and got["foo"]:
            _PARAMS.update(got)
            _PARAMS["fetchedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
            if verbose:
                print("  · FotMob 서명값 갱신: %s / buildTime %s"
                      % (got["foo"], got["buildTime"]), file=sys.stderr)
            return True
    if verbose:
        print("  ! FotMob 번들에서 서명값을 찾지 못했습니다", file=sys.stderr)
    return False


# ── 요청 + 캐시 ─────────────────────────────────────────────────────
def _cache_path(cache_key):
    os.makedirs(CACHE, exist_ok=True)
    return os.path.join(CACHE, cache_key + ".json")


def _request(url, timeout=30, refreshed=False):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "application/json",
        "x-mas": token(url),
        "fotmob-client": client_header(),
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        code = _reject_code(e)
        e.fotmob_code = code
        if code in TURNSTILE_CODES:
            raise Blocked(GATE_MESSAGE) from None
        raise


def _reject_code(err):
    """HTTPError 본문의 FotMob 코드(TURNSTILE_SILENT 등). 본문이 JSON 이 아니면 None."""
    try:
        body = err.read().decode("utf-8", "ignore")
    except Exception:
        return None
    try:
        got = json.loads(body)
    except ValueError:
        return None
    return got.get("code") if isinstance(got, dict) else None


def get_json(url, cache_key, refresh=False, verbose=False):
    """FotMob JSON 한 건. 캐시가 있으면 쓰고, 401 이면 서명값을 갱신해 한 번 더 시도한다.

    성공한 응답만 캐시에 남긴다(401 본문을 캐시에 넣어 두면 다음 실행도 계속 비어 버린다).
    Turnstile 인간 확인(Blocked)은 서명 갱신·재시도로 풀리지 않으므로 그대로 올린다.
    """
    path = _cache_path(cache_key)
    if not refresh and os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except (OSError, ValueError):
            pass

    last = None
    for attempt in range(max(1, RETRIES)):
        try:
            data = _request(url)
        except Blocked:
            raise
        except urllib.error.HTTPError as e:
            last = e
            # 서명이 틀렸을 때만 비밀값을 다시 받아 한 번 더 시도한다(403 은 인간 확인인 때가 많다).
            if attempt == 0 and (e.code == 401 or getattr(e, "fotmob_code", None) in SIGNATURE_CODES) \
                    and refresh_params(verbose):
                continue  # 새 서명값으로 바로 한 번 더
            if attempt + 1 >= RETRIES:
                raise
            time.sleep(2 * (attempt + 1))
            continue
        except Exception as e:
            last = e
            if attempt + 1 >= RETRIES:
                raise
            time.sleep(2 * (attempt + 1))
            continue
        try:
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
        except OSError:
            pass
        return data
    raise last


if __name__ == "__main__":  # 간단 확인: python3 tools/fotmob_common.py
    u = "https://www.fotmob.com/api/data/matches?date=%s" % datetime.now().strftime("%Y%m%d")
    try:
        d = get_json(u, "fotmob-selftest", refresh=True, verbose=True)
    except Blocked as e:
        print("차단됨 · %s" % e)
        sys.exit(2)
    print("OK · leagues=%d" % len(d.get("leagues") or []))
