#!/usr/bin/env bash
# data.js / standings-data.js / map-data.js 가 실제로 바뀐 경우에만 커밋하고 main 으로 푸시합니다.
#   ./tools/commit_data.sh results|daily|map
#   (map 은 settle-bets 잡이 만든 유럽 지도 점령자 집계 파일 하나만 커밋합니다.)
# push 직전에 최신 main 으로 rebase 하고, 충돌하면 최신 main 에서 갱신을 다시 만들어 재시도합니다.
set -u

MODE="${1:-results}"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

msg() {
  local stamp standings=""
  stamp="$(TZ=Asia/Seoul date '+%Y-%m-%d %H:%M KST')"
  if ! git diff --cached --quiet -- standings-data.js 2>/dev/null; then
    standings="·순위표"
  fi
  if [ "$MODE" = "map" ]; then
    echo "chore(map): 유럽 지도 점령자 집계 $stamp"
  elif [ "$MODE" = "daily" ]; then
    echo "chore(data): 경기 일정·프리뷰 일일 자동 갱신 $stamp"
  else
    echo "chore(data): 경기 결과${standings} 자동 갱신 $stamp"
  fi
}

commit_if_changed() {
  if [ "$MODE" = "map" ]; then
    git add map-data.js
    if git diff --cached --quiet -- map-data.js; then
      echo "map-data.js 변경 없음 — 커밋하지 않습니다."
      return 1
    fi
    git commit -q -m "$(msg)"
    return 0
  fi
  git add data.js
  # 순위표도 같은 주기(results)에 갱신된다. 없으면 무시.
  git add standings-data.js 2>/dev/null || true
  # 선수 사진 캐시도 함께 남겨 다음 갱신에서 같은 조회를 반복하지 않게 한다(없으면 무시).
  git add tools/cache/player_photos.json 2>/dev/null || true
  if git diff --cached --quiet -- data.js standings-data.js; then
    echo "data.js·standings-data.js 변경 없음 — 커밋하지 않습니다."
    return 1
  fi
  git commit -q -m "$(msg)"
  return 0
}

if ! commit_if_changed; then
  exit 0
fi

for i in 1 2 3; do
  git fetch -q origin main || true
  if ! git rebase origin/main; then
    echo "rebase 충돌 — 최신 main 기준으로 다시 생성합니다 (시도 $i)"
    git rebase --abort || true
    git reset -q --hard origin/main
    if [ "$MODE" = "map" ]; then
      python3 tools/build_map_stats.py || exit 1
    else
      python3 tools/auto_update.py --mode "$MODE" || true
    fi
    commit_if_changed || exit 0
    continue
  fi
  if git push -q origin HEAD:main; then
    echo "푸시 완료 (시도 $i)"
    exit 0
  fi
  echo "푸시 재시도 $i"
  sleep 5
done

echo "푸시에 실패했습니다." >&2
exit 1
