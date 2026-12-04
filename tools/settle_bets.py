#!/usr/bin/env python3
"""Settle virtual CLUTCH parlays from final results in data.js using Admin SDK."""
import json
import math
import os
import re
import sys
from datetime import datetime, timedelta, timezone

# firebase_admin 은 실제 정산(main)에서만 쓴다 — load_games 만 확인할 때는 필요 없다.

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = timezone(timedelta(hours=9))


def _object_literal(src, start):
    """start 위치의 '{' 에서 짝이 맞는 '}' 까지를 잘라 낸다.

    문자열과 주석 안의 중괄호는 세지 않는다. data.js 는 JS 객체 리터럴이라
    안에 '};' 처럼 보이는 문자열이 있어도 여기서는 안전하다.
    """
    depth = 0
    i = start
    quote = None
    n = len(src)
    while i < n:
        c = src[i]
        if quote:
            if c == "\\":
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in "\"'":
            quote = c
        elif c == "/" and src[i + 1:i + 2] == "*":
            j = src.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        elif c == "/" and src[i + 1:i + 2] == "//":
            j = src.find("\n", i + 2)
            i = n if j < 0 else j
            continue
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return src[start:i + 1]
        i += 1
    raise RuntimeError("window.CLUTCH_DATA object literal is not closed")


def _js_to_json(src):
    """JS 객체 리터럴을 JSON 으로 바꾼다.

    data.js 는 거의 JSON 이지만 최상위 키가 따옴표 없이(`version: 1,`) 적혀 있고
    `/* 자동 갱신 */` 주석이 섞여 있다. 문자열 안은 건드리지 않고 키와 주석만 정리한다.
    """
    out = []
    i = 0
    n = len(src)
    expect_key = False          # '{' 나 ',' 바로 뒤 = 키가 올 수 있는 자리
    while i < n:
        c = src[i]
        if c == "/" and src[i + 1:i + 2] == "*":
            j = src.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if c == "/" and src[i + 1:i + 2] == "//":
            j = src.find("\n", i + 2)
            i = n if j < 0 else j
            continue
        if c in "\"'":
            q = c
            j = i + 1
            buf = [c]
            while j < n:
                ch = src[j]
                if ch == "\\":
                    buf.append(src[j:j + 2])
                    j += 2
                    continue
                buf.append(ch)
                j += 1
                if ch == q:
                    break
            text = "".join(buf)
            if q == "'":              # JS 작은따옴표 문자열 → JSON 큰따옴표
                inner = text[1:-1].replace("\\'", "'").replace('"', '\\"')
                text = '"' + inner + '"'
            out.append(text)
            i = j
            expect_key = False
            continue
        if c in "{,":
            out.append(c)
            i += 1
            expect_key = True
            continue
        if c in "[:":
            out.append(c)
            i += 1
            expect_key = False
            continue
        if expect_key and (c.isalpha() or c in "_$"):
            j = i
            while j < n and (src[j].isalnum() or src[j] in "_$"):
                j += 1
            word = src[i:j]
            k = j
            while k < n and src[k] in " \t\r\n":
                k += 1
            if k < n and src[k] == ":":
                out.append('"' + word + '"')
                i = j
                expect_key = False
                continue
            out.append(word)                      # true / false / null
            i = j
            expect_key = False
            continue
        out.append(c)
        if c not in " \t\r\n":
            expect_key = False
        i += 1
    return "".join(out)


def load_games():
    """data.js 의 window.CLUTCH_DATA 를 읽어 경기 id → 경기 사전을 돌려준다.

    data.js 는 JSON 이 아니라 JS 객체 리터럴이라 json.loads 로는 늘 실패했다
    (`version: 1,`). 먼저 그대로 JSON 으로 시도하고, 실패하면 키를 따옴표로
    바꾸고 주석을 지운 뒤 다시 읽는다.
    """
    path = os.path.join(ROOT, "data.js")
    with open(path, encoding="utf-8") as f:
        src = f.read()
    # 파일 위쪽 설명 주석에도 'window.CLUTCH_DATA' 와 '{' 가 나오므로,
    # 실제 대입문(`window.CLUTCH_DATA = {`)을 찾는다.
    found = re.search(r"window\.CLUTCH_DATA\s*=\s*\{", src)
    if not found:
        raise RuntimeError("window.CLUTCH_DATA assignment not found in data.js")
    literal = _object_literal(src, found.end() - 1)
    try:
        data = json.loads(literal)
    except json.JSONDecodeError:
        data = json.loads(_js_to_json(literal))
    return {g["id"]: g for day in data.get("days", []) for g in day.get("games", [])}


def decimal(american):
    a = float(american)
    return 1 + (a / 100 if a > 0 else 100 / abs(a))


# 픽에 적힌 마켓과 그 마켓에서 고를 수 있는 선택지. 여기 없는 값은 위조로 보고 정산하지 않는다.
PICK_SIDES = {"moneyline": ("away", "home", "draw"), "spread": ("away", "home"), "total": ("over", "under")}
MIN_DECIMAL, MAX_DECIMAL = 1.01, 100.0     # 소수 배당으로 바꿨을 때 받아 줄 범위
DRAWABLE_SPORTS = ("soccer",)               # 무승부가 있는 종목(승무패가 3지선다)


def _number(value):
    """숫자 하나를 float 로. bool·문자열 숫자가 아닌 값은 ValueError."""
    if isinstance(value, bool) or value is None:
        raise ValueError("number expected")
    try:
        n = float(value)
    except (TypeError, ValueError):
        raise ValueError("number expected")
    if not math.isfinite(n):
        raise ValueError("number expected")
    return n


def american_decimal(american):
    """미국식 배당을 검증하고 소수 배당으로 돌려준다.

    0 은 배당이 아니고, |100| 보다 작은 값은 미국식 표기가 아니다(예: +99, -50).
    소수로 바꾼 값이 1.01~100.0 을 벗어나면 위조로 본다.
    """
    a = _number(american)
    if a == 0 or abs(a) < 100:
        raise ValueError("invalid american odds")
    d = decimal(a)
    if not (MIN_DECIMAL <= d <= MAX_DECIMAL):
        raise ValueError("odds out of range")
    return d


def parse_line(value):
    """핸디캡·언오버 기준점('-1.5', '+1.5', '2.5', 2.5)을 float 로."""
    text = str(value if value is not None else "").strip().replace("\u2212", "-")
    if not text:
        raise ValueError("missing line")
    try:
        line = float(text.lstrip("+"))
    except (TypeError, ValueError):
        raise ValueError("invalid line")
    if not math.isfinite(line) or abs(line) > 1000:
        raise ValueError("invalid line")
    return line


def draw_available(game):
    """그 경기의 승무패에 무승부가 있는지(data.js 배당이 내려가도 종목으로 판단)."""
    odds = game.get("odds")
    ml = odds.get("moneyline") if isinstance(odds, dict) else None
    if isinstance(ml, dict) and ml.get("draw") is not None:
        return True
    return str(game.get("sport") or "").lower() in DRAWABLE_SPORTS


def settle_pick(pick, game, bet_created):
    """한 픽의 결과(win/loss/push)를 돌려준다. 경기가 아직 끝나지 않았으면 None.

    정산은 **베팅할 때 저장한 선택(마켓·선택지·기준점·배당)** 으로 한다. 경기가 끝나면
    ESPN 이 data.js 의 odds 를 내리고(None), 경기 전에도 배당·기준점이 움직이므로
    지금 data.js 의 배당과 같은지로 정산 여부를 가르면 베팅이 영원히 'open' 에 남는다.
    대신 마켓·선택지·기준점·미국식 배당·소수 배당의 형식을 검증해, 위조·손상된 문서만 건너뛴다.
    """
    if not isinstance(pick, dict) or not isinstance(game, dict):
        raise ValueError("invalid pick")
    result = game.get("result") or {}
    if result.get("state") != "final":
        return None

    start = datetime.fromisoformat(str(game["start"]))
    if bet_created is None:
        raise ValueError("bet has no createdAt")
    if bet_created >= start:
        raise ValueError("bet was created after fixture start")

    market, side = pick.get("market"), pick.get("pick")
    if market not in PICK_SIDES:
        raise ValueError("invalid market")
    if side not in PICK_SIDES[market]:
        raise ValueError("invalid selection")

    # 저장된 미국식 배당과 소수 배당이 서로 맞는지(클라이언트는 소수 4자리로 적는다).
    expected = american_decimal(pick.get("odds"))
    claimed = _number(pick.get("decimal"))
    if abs(claimed - expected) > max(0.02, expected * 0.01):
        raise ValueError("selection decimal does not match odds")

    away, home = _number(result["awayScore"]), _number(result["homeScore"])
    if market == "moneyline":
        if away == home:
            if side == "draw":
                outcome = "win"
            else:
                outcome = "loss" if draw_available(game) else "push"
        elif side == "draw":
            outcome = "loss"
        else:
            outcome = "win" if (side == "away") == (away > home) else "loss"
    elif market == "spread":
        line = parse_line(pick.get("line"))
        margin = (home + line - away) if side == "home" else (away + line - home)
        outcome = "push" if abs(margin) < 1e-9 else ("win" if margin > 0 else "loss")
    else:  # total
        line = parse_line(pick.get("line"))
        total = away + home
        outcome = "push" if abs(total - line) < 1e-9 else ("win" if (side == "over") == (total > line) else "loss")
    return outcome


# ── 베팅 아이템 ───────────────────────────────────────────────
# 배당 부스터: 베팅액의 10%(최소 1,000P)를 더 내고 합산 배당 ×2.0
#   (shop-items.js 의 BOOST_RATE·BOOST_MIN·BOOST_MULT 와 같아야 함)
BOOST_RATE = 0.1
BOOST_MIN = 1000
BOOST_MULT = 2.0
# 한폴낙 방지권: 베팅할 때 건 금액(stake)과 같은 금액을 더 내고, 한 경기만 틀려 낙첨되면 stake 환불
SHIELD_RATIO = 1        # shop-items.js 의 SHIELD_RATIO 와 같아야 함
# 👑 정복자: 영토별 내 순위 보너스 — 1위 +30%, 2위 +20%, 3위 +10%, 4위 이하 0%. 슬립당 1회, 결제 없음.
#    클라이언트(crown.js)가 그 리그의 픽에 crown=<퍼센트> 를 남기고, 여기서는 그 숫자 하나로 얹는다.
#    새 필드를 만들지 않아 firestore.rules 를 다시 게시할 필요가 없다
#    (규칙은 picks 가 목록인지만 보고 안의 항목 모양은 검사하지 않는다). crown.js 의 RANKS 와 같아야 함.
CONQUEROR_PCT = {1: 30, 2: 20, 3: 10}
CONQUEROR_MULT = 1.3           # 1위(호환용 이름)


def round_half_up(value, digits=2):
    """JS Math.round 처럼 0.5 를 위로 올리는 반올림(파이썬 round 는 짝수 반올림)."""
    factor = 10 ** digits
    return math.floor(value * factor + 0.5) / factor


def boost_fee(stake):
    """부스터 값 — 베팅액의 10%, 최소 1,000P (규칙 boostFee 와 같은 값)."""
    return max(BOOST_MIN, int(round(int(stake) * BOOST_RATE)))


def bet_cost(stake, boost=False, shield=False):
    """이 베팅에서 실제로 나간 포인트(스테이크 + 아이템 결제)."""
    cost = int(stake)
    if boost:
        cost += boost_fee(stake)
    if shield:
        cost += int(round(stake * SHIELD_RATIO))
    return cost


def settle_bet_detail(picks, games, created, stake, boost=False, shield=False, home_pct=0, gear_pct=0, train_pct=0):
    """슬립 하나를 정산한다. dict 또는 아직 기다려야 하면 None.

    돌려주는 값:
      status  'won' | 'lost' | 'push'
      payout  획득 포인트(방지권 환불이면 stake)
      losses  미적중 leg 수
      games   서로 다른 경기 수(방지권은 2경기 이상일 때만)
      refund  한폴낙 방지권으로 stake 를 돌려줬는지

    배당 배율은 부스터(boost 필드)와 정복자(픽의 crown 표시)를 합산 배당에 곱하고
    마지막에 한 번만 소수 둘째 자리로 반올림한다 — 화면(crown.js 의 apply)과 같은 값.

    다폴에서 한 leg 라도 미적중이 확정되면 다른 경기가 아직 안 끝났어도 바로 lost 다
    (그 슬립은 더 볼 것 없이 획득 0). 그래서 환불 판정은 '미적중 leg 가 정확히 1개'다.
    """
    if not isinstance(picks, list) or not picks:
        return None
    if not all(isinstance(p, dict) for p in picks):
        return None            # 손상된 픽 목록은 정산하지 않는다
    leg_keys = {(p.get("gameId"), p.get("market"), p.get("pick"), str(p.get("line") or "")) for p in picks}
    if len(leg_keys) != len(picks):
        return None            # 완전히 같은 leg 를 두 번 담은 문서는 정산하지 않는다
    outcomes = [settle_pick(p, games[p["gameId"]], created) for p in picks]
    losses = sum(1 for o in outcomes if o == "loss")
    ngames = len({str(p.get("gameId") or "") for p in picks})
    # 👑 정복자 — 픽에 남은 순위 보너스(%) 중 가장 큰 값 하나만, 슬립당 한 번.
    #    예전 문서의 crown=true 는 1위(+30%)로 본다.
    crown_pct = 0
    for p in picks:
        c = p.get("crown")
        if c is True:
            crown_pct = max(crown_pct, 30)
        elif isinstance(c, (int, float)) and not isinstance(c, bool):
            crown_pct = max(crown_pct, min(30, max(0, int(c))))
    stake = int(stake)
    if losses:
        # 한 경기만 틀렸고 2경기 이상 조합이면 방지권이 자동으로 쓰여 stake 를 돌려준다.
        refund = bool(shield) and losses == 1 and ngames >= 2 and stake > 0
        return {"status": "lost", "payout": stake if refund else 0, "losses": losses,
                "games": ngames, "refund": refund, "outcomes": outcomes}
    if any(o is None for o in outcomes):
        return None
    mult = 1.0
    for pick, outcome in zip(picks, outcomes):
        mult *= 1.0 if outcome == "push" else decimal(pick["odds"])
    factor = 1.0
    if boost:
        factor *= BOOST_MULT
    if crown_pct:
        factor *= 1 + crown_pct / 100.0
    # 🏟 내 공터 배당 보너스 — 천분율(10 = +1.0%). 화면(betting.js combined)과 같은 순서로 곱한다.
    if home_pct:
        factor *= 1 + home_pct / 1000.0
    # 👕 장비(옷·장신구) 배당 보너스 — 천분율. 화면과 같은 순서로 마지막에 곱한다.
    if gear_pct:
        factor *= 1 + gear_pct / 1000.0
    # 🏋️ 훈련 — 1단계 +0.5%(5‰), 최대 20단계. 정복자·장비·공터와 별합산.
    if train_pct:
        factor *= 1 + train_pct / 1000.0
    if factor != 1.0:
        # 화면(betting.js·crown.js)과 같은 순서로 계산한다: 합산 배당 ×배율 → 소수 둘째 자리 한 번.
        mult = round_half_up(mult * factor, 2)
    payout = int(math.floor(stake * mult + 1e-9))
    status = "push" if all(o == "push" for o in outcomes) else "won"
    return {"status": status, "payout": payout, "losses": 0, "games": ngames, "refund": False,
            "outcomes": outcomes}


def settle_bet(picks, games, created, stake, boost=False):
    """(status, payout) 만 필요할 때 — 단위 테스트가 쓰던 예전 모양을 그대로 둔다."""
    d = settle_bet_detail(picks, games, created, stake, boost=boost)
    if d is None:
        return None
    return d["status"], d["payout"]


def kst_week_start(now):
    local = now.astimezone(KST)
    monday = (local - timedelta(days=local.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return monday


def home_buff(uid):
    """그 사람 공터 건물들의 배당 보너스 합(천분율). main() 안에서만 쓰는 서버 조회."""
    total = 0
    for doc in _HOME_DB.collection("users").document(uid).collection("buildings").stream():
        v = doc.to_dict() or {}
        try:
            total += int(v.get("buff") or 0)
        except (TypeError, ValueError):
            pass
    return total


# 👕 장비(옷·장신구) 배당 보너스 — shop-items.js 의 GEAR·TIER_BONUS 와 같은 값(천분율).
#    옷(body)·장신구(acc)만 배당에 붙고, 모자·신발은 마이타운 하루 수익 쪽(규칙이 검증)이다.
GEAR_ODDS = {
    "body-tee": 0, "body-stripe": 2, "body-hoodie": 2, "body-jersey": 4, "body-school": 4,
    "body-suit": 4, "body-gala": 6, "body-dragon": 8, "body-gold": 8,
    "acc-glasses": 2, "acc-sunglasses": 2, "acc-mask": 2, "acc-earring": 2,
    "acc-necklace": 4, "acc-bracelet": 4, "acc-headphone": 4, "acc-gem-earring": 6, "acc-sun": 6,
}
GEAR_CAP = {"body": 8, "acc": 6}


def gear_odds(char):
    """착용한 옷·장신구의 배당 보너스 합(천분율) — 칸별 상한 적용."""
    if not isinstance(char, dict):
        return 0
    total = 0
    for slot, cap in GEAR_CAP.items():
        total += min(cap, GEAR_ODDS.get(str(char.get(slot) or ""), 0))
    return total


def char_of(uid):
    """그 사람이 지금 착용한 char(맵). 서버 조회 — 없으면 None."""
    snap = _HOME_DB.collection("users").document(uid).get()
    if not snap.exists:
        return None
    return (snap.to_dict() or {}).get("char")


# 🏋️ 훈련 — 1단계 +0.5%(5‰), 최대 20단계(+10%). home-items.js·firestore.rules 와 같은 값.
TRAIN_MAX = 20
TRAIN_PERMILLE = 5


def train_level(uid):
    """그 사람의 훈련 단계(0~20). 서버 조회 — 없으면 0."""
    snap = _HOME_DB.collection("users").document(uid).get()
    if not snap.exists:
        return 0
    try:
        lv = int((snap.to_dict() or {}).get("train") or 0)
    except (TypeError, ValueError):
        return 0
    return max(0, min(TRAIN_MAX, lv))



_HOME_DB = None


def main():
    import firebase_admin
    from firebase_admin import credentials, firestore

    service_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT")
    if not service_json:
        raise RuntimeError("FIREBASE_SERVICE_ACCOUNT secret is required")
    cred = credentials.Certificate(json.loads(service_json))
    if not firebase_admin._apps:
        firebase_admin.initialize_app(cred, {"projectId": "versus-3f808"})
    db = firestore.client()
    global _HOME_DB
    _HOME_DB = db
    games = load_games()
    now = datetime.now(timezone.utc)
    changed = 0      # 이번에 정산한 슬립 수
    waiting = 0      # 아직 안 끝난 경기가 있어 결과를 기다리는 슬립 수
    unverified = 0   # 형식이 맞지 않아 정산하지 않은(위조·손상 의심) 슬립 수
    for doc in db.collection_group("items").where("status", "==", "open").stream():
        bet = doc.to_dict()
        picks = bet.get("picks") or []
        # 같은 경기의 다른 마켓(승무패·핸디·언오버)은 한 슬립에 함께 담을 수 있다.
        # 막을 것은 gameId+market+pick 이 완전히 같은 중복 leg 뿐이다(settle_bet 안에서 확인).
        stake, uid = bet.get("stake"), bet.get("uid")
        if not isinstance(uid, str) or not uid:
            continue
        if not isinstance(stake, int) or isinstance(stake, bool) or stake < 0:
            continue
        boost = bet.get("boost") is True
        shield = bet.get("shield") is True
        # 내 공터 배당 보너스 — 베팅 문서에 적힌 값(클라이언트)과 지금 건물 기록(서버) 중 작은 쪽만 인정한다.
        #  (건물은 팔거나 되돌릴 수 없어 줄어들지 않지만, 위조한 큰 값을 막는 것이 목적이다)
        try:
            home_pct = min(int(bet.get("homePct") or 0), home_buff(uid))
        except Exception:
            home_pct = 0
        # 👕 장비 배당 보너스 — 베팅 문서 값과 지금 착용한 옷·장신구(서버 기록) 중 작은 쪽만 인정한다.
        try:
            gear_pct = min(int(bet.get("gearPct") or 0), gear_odds(char_of(uid)))
        except Exception:
            gear_pct = 0
        # 🏋️ 훈련 보너스 — 베팅 문서 값과 지금 users.train 에서 나오는 값 중 작은 쪽만 인정한다.
        try:
            train_pct = min(int(bet.get("trainPct") or 0), TRAIN_PERMILLE * train_level(uid))
        except Exception:
            train_pct = 0
        try:
            detail = settle_bet_detail(picks, games, bet.get("createdAt"), stake, boost=boost, shield=shield,
                                       home_pct=home_pct, gear_pct=gear_pct, train_pct=train_pct)
        except (KeyError, TypeError, ValueError):
            # Do not pay malformed or forged client documents.
            unverified += 1
            continue
        if detail is None:
            waiting += 1
            continue
        status, payout = detail["status"], detail["payout"]
        refund = bool(detail.get("refund"))
        user_ref = db.collection("users").document(uid)

        @firestore.transactional
        def finalize(transaction, doc=doc, user_ref=user_ref, status=status, payout=payout, refund=refund, detail=detail):
            # status 가 아직 open 일 때만 바꾼다 — 환불(포인트 지급)도 이 안에서 한 번만 일어난다.
            current = doc.reference.get(transaction=transaction)
            if not current.exists or current.get("status") != "open":
                return False
            fields = {"status": status, "payout": payout, "settledAt": firestore.SERVER_TIMESTAMP}
            # leg 별 결과(win/loss/push, 아직 안 끝난 경기는 빈 문자열)를 함께 남긴다.
            # 유럽 지도(map.html)가 리그별 적중 횟수를 셀 때 data.js 의 지난 경기가
            # 지워진 뒤에도 정확히 다시 셀 수 있게 하는 기록이다(클라이언트는 못 쓴다).
            if detail.get("outcomes") is not None:
                fields["outcomes"] = [o or "" for o in detail["outcomes"]]
            if refund:
                # 한폴낙 방지권 — 결제는 베팅할 때 이미 했고, 지금은 stake 만 돌려준다.
                fields["refund"] = True
                fields["refundAt"] = firestore.SERVER_TIMESTAMP
            transaction.update(doc.reference, fields)
            if payout:
                transaction.update(user_ref, {"points": firestore.Increment(payout)})
            return True

        if finalize(db.transaction()):
            changed += 1

    # Rebuild ranking stats from settled records to keep weekly profit current.
    week_start = kst_week_start(now)
    totals = {}
    for doc in db.collection_group("items").stream():
        b = doc.to_dict()
        if b.get("status") not in ("won", "lost", "push"):
            continue
        uid = b.get("uid")
        if not uid:
            continue
        t = totals.setdefault(uid, {"profit": 0, "week": 0, "won": 0, "settled": 0, "max": 0.0})
        # 아이템 결제까지 실제로 나간 포인트로 셈한다(부스터 정액·방지권 stake 비율).
        cost = bet_cost(b.get("stake", 0), boost=b.get("boost") is True, shield=b.get("shield") is True)
        profit = int(b.get("payout", 0)) - cost
        t["profit"] += profit
        t["settled"] += 1
        t["won"] += 1 if b.get("status") == "won" else 0
        t["max"] = max(t["max"], float(b.get("combinedOdds", 0)))
        settled_at = b.get("settledAt")
        if settled_at and settled_at.astimezone(KST) >= week_start:
            t["week"] += profit
    for uid, stats in totals.items():
        db.collection("users").document(uid).set({
            "totalProfit": stats["profit"], "weekProfit": stats["week"],
            "winRate": round(100 * stats["won"] / stats["settled"], 2) if stats["settled"] else 0,
            "maxOdds": round(stats["max"], 4),
        }, merge=True)
    # 값은 개수뿐이다(uid·픽·금액은 로그에 남기지 않는다). open 이 남았는지 이 줄로 확인한다.
    print(f"settled={changed} ranked={len(totals)} waiting={waiting} unverified={unverified}")

    # ── 유럽 지도(map.html) 점령자 집계 ────────────────────────────
    # bets/{uid}/items 는 규칙상 본인만 읽을 수 있어(firestore.rules) 이 집계만은 서버(Admin SDK)에서
    # 한다. 결과는 map-data.js 로 저장하고, GitHub Actions 에서는 그 파일을 커밋·푸시해 둔다
    # (방문자는 Firestore 를 읽지 않고 지도를 바로 본다). 실패해도 정산 자체는 끝난 상태다.
    try:
        import build_map_stats
        build_map_stats.main([])
        if os.environ.get("GITHUB_ACTIONS") == "true":
            import subprocess
            subprocess.run(["bash", "tools/commit_data.sh", "map"], check=False)
    except (Exception, SystemExit) as exc:        # 지도 집계 실패로 정산을 되돌리지 않는다
        print("map stats skipped:", exc, file=sys.stderr)


if __name__ == "__main__":
    if "--verify" in sys.argv:
        # Firestore 쓰기 없이 data.js 파싱만 확인한다 (tools/settle_bets.py --verify).
        games = load_games()
        finals = sum(1 for g in games.values() if (g.get("result") or {}).get("state") == "final")
        print(f"games={len(games)} finals={finals}")
    else:
        main()
