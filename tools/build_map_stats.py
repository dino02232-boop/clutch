#!/usr/bin/env python3
"""정복자 지도(map.html)용 리그별 점령자 집계 — map-data.js 생성.

기준(사용자 확정, 2026-12-03 변경): **베팅 슬립 전체가 다 적중(완승, status=='won')한
슬립**에 들어 있던 그 리그 경기 픽 수만 센다.
  · 4개 중 2개만 맞은 미적중(lost) 슬립은 두 leg 가 맞았더라도 통째로 빠진다.
  · 푸시(push)만으로 끝난 슬립도 완승이 아니므로 빠진다.
  · 완승 슬립 안에서도 푸시된 leg 는 적중으로 세지 않는다(settled 에만 들어간다).
  · 그래서 적중률(wins/settled)은 푸시 leg 가 섞인 완승 슬립에서만 100% 아래로 내려간다.
  · 동률이면 ① 그 리그 적중률 ② 그 리그에서 번 포인트(순수익) ③ 사이트 전체 총 수익 순.
  · 수익(profit)도 완승 슬립에서 번 몫만 센다.

bets/{uid}/items 는 규칙상 본인만 읽을 수 있어서(firestore.rules) 이 집계는 정산과 같은
Admin SDK 자리(GitHub Actions 의 settle-bets 잡)에서 돌고, 결과만 map-data.js 로 커밋한다.
그래서 방문자는 Firestore 를 읽지 않고도 지도를 바로 볼 수 있다.

  python3 tools/build_map_stats.py            # Firestore 를 읽어 map-data.js 갱신
  python3 tools/build_map_stats.py --dry      # 쓰지 않고 요약만
  python3 tools/build_map_stats.py --empty    # 빈 지도(리그만) 로 map-data.js 만들기
"""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = timezone(timedelta(hours=9))
OUT = os.path.join(ROOT, "map-data.js")

# 지도에 그리는 여섯 영토 — 4대 리그(지도 위 나라) + 유럽 대항전(바다 위 섬).
LEAGUES = [
    {"id": "EPL", "name": "프리미어리그", "short": "EPL", "country": "영국",
     "flag": "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "color": "#6fe3b4", "tone": "#0f3b31"},
    {"id": "LALIGA", "name": "라리가", "short": "라리가", "country": "스페인",
     "flag": "🇪🇸", "color": "#ff9f6b", "tone": "#4a2413"},
    {"id": "BUNDES", "name": "분데스리가", "short": "분데스", "country": "독일",
     "flag": "🇩🇪", "color": "#8fb8ff", "tone": "#172b52"},
    {"id": "SERIEA", "name": "세리에A", "short": "세리에A", "country": "이탈리아",
     "flag": "🇮🇹", "color": "#7ee0e8", "tone": "#123a40"},
    {"id": "UCL", "name": "챔피언스리그", "short": "UCL", "country": "유럽 대항전",
     "flag": "🏆", "color": "#e9c76a", "tone": "#3d2f0f"},
    {"id": "UEL", "name": "유로파리그", "short": "UEL", "country": "유럽 대항전",
     "flag": "🥈", "color": "#c9a2ff", "tone": "#2b1f45"},
]
LEAGUE_IDS = [x["id"] for x in LEAGUES]
LEAGUE_BY_ID = {x["id"]: x for x in LEAGUES}


def bet_cost(bet):
    """이 베팅에서 실제로 나간 포인트(정산 스크립트와 같은 식)."""
    stake = int(bet.get("stake") or 0)
    cost = stake
    if bet.get("boost") is True:
        cost += 1000
    if bet.get("shield") is True:
        cost += stake
    return cost


# 리그 id → ESPN 경기장 코드 — 지난 경기가 data.js 에서 지워졌을 때 결과를 다시 받아온다.
ESPN_LEAGUE = {"EPL": "eng.1", "LALIGA": "esp.1", "BUNDES": "ger.1",
               "SERIEA": "ita.1", "UCL": "uefa.champions", "UEL": "uefa.europa"}
GAME_ID_RE = re.compile(r"^soccer-([a-z0-9]+)-([a-z0-9]+)-(\d{8})$")


def _espn_scores(league, day, cache):
    """그 날 그 리그의 끝난 경기 점수 {(away, home): (awayScore, homeScore)} (약어 소문자)."""
    key = (league, day)
    if key in cache:
        return cache[key]
    out = {}
    code = ESPN_LEAGUE.get(league)
    if not code:
        cache[key] = out
        return out
    url = ("https://site.api.espn.com/apis/site/v2/sports/soccer/%s/scoreboard?dates=%s"
           % (code, day))
    try:
        with urllib.request.urlopen(url, timeout=12) as res:
            data = json.loads(res.read().decode("utf-8"))
        for ev in data.get("events") or []:
            comp = (ev.get("competitions") or [{}])[0]
            if not ((comp.get("status") or {}).get("type") or {}).get("completed"):
                continue
            sides = {}
            for team in comp.get("competitors") or []:
                abbr = str((team.get("team") or {}).get("abbreviation") or "").lower()
                if abbr:
                    sides[team.get("homeAway")] = (abbr, team.get("score"))
            if "away" in sides and "home" in sides:
                try:
                    out[(sides["away"][0], sides["home"][0])] = (
                        int(float(sides["away"][1])), int(float(sides["home"][1])))
                except (TypeError, ValueError):
                    continue
    except Exception as exc:                 # 네트워크·응답 문제면 그 경기는 모르는 채로 둔다
        print("ESPN 조회 실패 %s %s: %s" % (league, day, exc), file=sys.stderr)
    cache[key] = out
    return out


def resolve_game(pick, cache):
    """data.js 에서 지워진 축구 경기를 gameId(팀 약어+날짜)로 ESPN 에서 찾아 결과를 만든다.

    gameId 형식: soccer-{away}-{home}-{YYYYMMDD} (tools/fetch_soccer.py 와 같다).
    """
    gid = str(pick.get("gameId") or "")
    m = GAME_ID_RE.match(gid)
    if not m or m.group(1) == m.group(2):
        return None
    away, home, day = m.group(1), m.group(2), m.group(3)
    # ESPN 의 경기 날짜는 미국 동부 기준이라 KST 로 넘어간 경기가 하루 앞선다(예: 04:00 KST 경기).
    # 앞뒤 하루까지 같이 찾는다 — 이틀 안에 같은 두 팀이 두 번 만나지는 않는다.
    base = datetime(int(day[:4]), int(day[4:6]), int(day[6:]))
    hit = None
    for delta in (-1, 0, 1):
        dd = (base + timedelta(days=delta)).strftime("%Y%m%d")
        hit = _espn_scores(pick.get("league"), dd, cache).get((away, home))
        if hit:
            break
    if not hit:
        return None
    start = pick.get("start") or (day[:4] + "-" + day[4:6] + "-" + day[6:] + "T00:00:00Z")
    return {"id": gid, "sport": "soccer", "league": pick.get("league"), "start": start,
            "result": {"state": "final", "awayScore": hit[0], "homeScore": hit[1]}}


def _recompute_outcomes(bet, games, cache=None):
    """data.js 의 경기 결과로 leg 결과를 다시 계산한다(모르면 None).

    지난 경기가 data.js 에서 지워졌으면 gameId 로 ESPN 에서 결과를 찾아 본다.
    """
    picks = bet.get("picks") or []
    created = bet.get("createdAt")
    cache = {} if cache is None else cache
    out = []
    try:
        import settle_bets as sb
    except Exception:
        return [None] * len(picks)
    for p in picks:
        game = games.get(str(p.get("gameId"))) if isinstance(p, dict) else None
        if not game and isinstance(p, dict):
            game = resolve_game(p, cache)
        if not game or created is None:
            out.append(None)
            continue
        try:
            out.append(sb.settle_pick(p, game, created))
        except (KeyError, TypeError, ValueError):
            out.append(None)
    return out


def leg_outcomes(bet, games, cache=None):
    """leg 별 결과 목록(win/loss/push/None).

    완승 슬립에서만 쓴다 — 그 안에서 푸시 leg 를 가려내는 것이 목적이다.
    ① 정산 때 남긴 outcomes → ② 빈 칸은 data.js 경기 결과로 다시 계산 →
    ③ 그래도 모르면 완승 슬립은 leg 전체를 적중으로 본다(정산이 won 이면 모든 leg 가
    끝났다는 뜻이고, 푸시는 정산이 outcomes 로 남긴다).
    """
    picks = bet.get("picks") or []
    status = bet.get("status")
    saved = bet.get("outcomes")
    if not (isinstance(saved, list) and len(saved) == len(picks)):
        saved = [None] * len(picks)
    saved = [x if x in ("win", "loss", "push") else None for x in saved]
    fresh = _recompute_outcomes(bet, games, cache)
    merged = [a or b for a, b in zip(saved, fresh)]
    if any(merged):
        return merged

    if status == "won":
        return ["win"] * len(picks)
    if status == "push":
        return ["push"] * len(picks)
    return [None] * len(picks)


def aggregate(bets, games, users):
    """정산된 베팅 목록 → 리그별 순위(순수 함수, 단위 테스트 대상).

    bets  : [{uid, stake, picks, status, payout, boost, shield, outcomes?, createdAt?}, …]
    games : data.js 경기 id → 경기 dict
    users : uid → {nickname, displayName, char}
    """
    stat = {}                     # uid → {win:{}, settled:{}, profit:{}}
    unknown = 0                   # 완승 슬립 leg 중 결과를 몰라 못 센 것
    unknown_by_league = {}
    unknown_samples = []          # 로그용: 결과를 못 찾은 경기 id 몇 개
    cache = {}                    # ESPN 결과 조회 캐시(리그·날짜별 한 번)
    for bet in bets:
        # 완승 슬립만 센다 — 4개 중 2개만 맞은 미적중 슬립은 통째로 빠진다(사용자 확정).
        if bet.get("status") != "won":
            continue
        uid = bet.get("uid")
        picks = bet.get("picks") or []
        if not isinstance(uid, str) or not uid or not picks:
            continue
        outcomes = leg_outcomes(bet, games, cache)
        leagues = []
        for pick in picks:
            lid = pick.get("league") if isinstance(pick, dict) else None
            if lid in LEAGUE_BY_ID and lid not in leagues:
                leagues.append(lid)
        if not leagues:
            continue
        s = stat.setdefault(uid, {"wins": {}, "settled": {}, "profit": {}})
        cost = bet_cost(bet)
        profit = int(bet.get("payout") or 0) - cost
        share = profit / len(leagues)
        missed = 0
        for pick, outcome in zip(picks, outcomes):
            lid = pick.get("league") if isinstance(pick, dict) else None
            if lid not in LEAGUE_BY_ID:
                continue
            if outcome is None:
                missed += 1
                unknown_by_league[lid] = unknown_by_league.get(lid, 0) + 1
                if len(unknown_samples) < 24:
                    unknown_samples.append("%s/%s" % (lid, pick.get("gameId")))
                continue
            s["settled"][lid] = s["settled"].get(lid, 0) + 1
            if outcome == "win":
                s["wins"][lid] = s["wins"].get(lid, 0) + 1
        unknown += missed
        for lid in leagues:
            s["profit"][lid] = s["profit"].get(lid, 0) + share

    leagues_out = {}
    for lid in LEAGUE_IDS:
        rows = []
        for uid, s in stat.items():
            settled = s["settled"].get(lid, 0)
            if not settled:
                continue
            wins = s["wins"].get(lid, 0)
            u = users.get(uid) or {}
            rows.append({
                "uid": uid,
                "name": u.get("nickname") or u.get("displayName") or "회원",
                "char": u.get("char") or None,
                "wins": wins,
                "settled": settled,
                "rate": round(100.0 * wins / settled, 1) if settled else 0.0,
                "profit": int(round(s["profit"].get(lid, 0))),          # 완승 슬립으로 이 리그에서 번 순수익
                "totalProfit": int(u.get("totalProfit") or 0),          # 사이트 전체 누적 수익(동률 3순위)
            })
        # 동률: ① 이 리그 적중률 ② 이 리그 순수익 ③ 사이트 전체 총 수익 ④ 이름
        rows.sort(key=lambda r: (-r["wins"], -r["rate"], -r["profit"], -r["totalProfit"], r["name"]))
        for i, row in enumerate(rows):
            row["rank"] = i + 1
        leagues_out[lid] = {
            "id": lid,
            "name": LEAGUE_BY_ID[lid]["name"],
            "short": LEAGUE_BY_ID[lid]["short"],
            "country": LEAGUE_BY_ID[lid]["country"],
            "flag": LEAGUE_BY_ID[lid]["flag"],
            "color": LEAGUE_BY_ID[lid]["color"],
            "tone": LEAGUE_BY_ID[lid]["tone"],
            "wins": sum(r["wins"] for r in rows),
            "challengers": len(rows),
            "standings": rows,
        }
    return {
        "leagues": leagues_out,
        "meta": {"slips": sum(1 for b in bets if b.get("status") in ("won", "lost", "push")),
                 "wonSlips": sum(1 for b in bets if b.get("status") == "won"),
                 "unreadLegs": unknown,
                 "unreadByLeague": unknown_by_league,
                 "unreadSamples": unknown_samples},
    }


def load_games():
    """data.js 의 경기 id → 경기 (settle_bets.load_games 와 같은 것)."""
    try:
        import settle_bets as sb
        return sb.load_games()
    except Exception as e:                 # data.js 가 깨졌어도 저장된 outcomes 로 집계
        print("data.js 경기 목록을 읽지 못했습니다:", e, file=sys.stderr)
        return {}


def fetch_from_firestore():
    try:
        import firebase_admin
        from firebase_admin import credentials, firestore
    except ImportError:
        raise RuntimeError("firebase-admin 이 필요합니다: python -m pip install firebase-admin")
    service_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT")
    if not service_json:
        raise RuntimeError("FIREBASE_SERVICE_ACCOUNT 비밀이 필요합니다.")
    cred = credentials.Certificate(json.loads(service_json))
    if not firebase_admin._apps:
        firebase_admin.initialize_app(cred, {"projectId": "versus-3f808"})
    db = firestore.client()

    bets = []
    for doc in db.collection_group("items").stream():
        path = doc.reference.path.split("/")
        if len(path) != 4 or path[0] != "bets" or not path[2]:
            continue                      # users/{uid}/items(상점 구매)는 건너뛴다
        b = doc.to_dict()
        b["uid"] = b.get("uid") or path[1]
        bets.append(b)
    users = {}
    for doc in db.collection("users").stream():
        users[doc.id] = doc.to_dict() or {}
    return bets, users


def render(payload):
    body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return ("/* VERSUS — 정복자 지도 데이터. tools/build_map_stats.py 가 정산 기록에서 만든다.\n"
            "   리그별 완승 슬립 적중 순위만 담는다. 직접 고치지 말 것. */\n"
            "window.VERSUS_MAP = " + body + ";\n")


def empty_payload():
    return {
        "version": 1,
        "generatedAt": None,
        "leagues": {lid: {"id": lid, "name": LEAGUE_BY_ID[lid]["name"],
                          "short": LEAGUE_BY_ID[lid]["short"],
                          "country": LEAGUE_BY_ID[lid]["country"],
                          "flag": LEAGUE_BY_ID[lid]["flag"],
                          "color": LEAGUE_BY_ID[lid]["color"],
                          "tone": LEAGUE_BY_ID[lid]["tone"],
                          "wins": 0, "challengers": 0, "standings": []}
                    for lid in LEAGUE_IDS},
        "meta": {"slips": 0, "wonSlips": 0, "unreadLegs": 0, "unreadByLeague": {},
                 "unreadSamples": []},
    }


def write_if_changed(payload, path=OUT):
    """generatedAt 만 달라진 경우에는 다시 쓰지 않는다(30분마다 커밋되는 것 방지).

    지도에 쓰는 값(리그 순위)이 그대로면 파일을 그대로 두어, Actions 가 의미 없는
    커밋을 쌓지 않게 한다.
    """
    def core(p):
        return json.dumps({k: v for k, v in p.items() if k != "generatedAt"},
                          ensure_ascii=False, sort_keys=True)
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            old = f.read()
        try:
            body = old[old.index("window.VERSUS_MAP") + len("window.VERSUS_MAP"):]
            body = body[body.index("{"): body.rindex("}") + 1]
            if core(json.loads(body)) == core(payload):
                return False
        except (ValueError, json.JSONDecodeError):
            pass
    with open(path, "w", encoding="utf-8") as f:
        f.write(render(payload))
    return True


def main(argv=None):
    args = sys.argv[1:] if argv is None else argv
    if "--empty" in args:
        payload = empty_payload()
    else:
        bets, users = fetch_from_firestore()
        agg = aggregate(bets, load_games(), users)
        payload = {"version": 1,
                   "generatedAt": datetime.now(KST).isoformat(timespec="seconds"),
                   "leagues": agg["leagues"], "meta": agg["meta"]}
        for lid in LEAGUE_IDS:
            rows = payload["leagues"][lid]["standings"]
            top = rows[0] if rows else None
            print("%-7s 적중 %3d  도전자 %2d  점령자 %s" % (
                lid, payload["leagues"][lid]["wins"], len(rows),
                top["name"] if top else "공석"))
        print("정산 슬립 %d (완승 %d) · 결과 미확인 leg %d %s" % (
            agg["meta"]["slips"], agg["meta"]["wonSlips"], agg["meta"]["unreadLegs"],
            json.dumps(agg["meta"]["unreadByLeague"], ensure_ascii=False)))
        if agg["meta"].get("unreadSamples"):
            print("미확인 경기:", " ".join(agg["meta"]["unreadSamples"]))
    if "--dry" in args:
        return
    changed = write_if_changed(payload)
    print("map-data.js", "갱신" if changed else "그대로(변경 없음)")


if __name__ == "__main__":
    main()
