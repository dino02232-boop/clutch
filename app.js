/* =============================================================
   CLUTCH — app.js
   data.js 의 window.CLUTCH_DATA 를 읽어 화면을 그립니다.

   화면 구성
   · 홈        — 종목을 고르는 화면(축구/야구/농구/배구 타일 4개). 해시 없음.
   · 일정 목록  — 고른 종목의 경기를 날짜·시간·리그·대진만 한 줄씩 (해시 #soccer)
   · VS 상황 — 줄 오른쪽의 'VS 상황' 버튼을 누르면 그 줄 바로 밑에
                   네모 박스가 펼쳐지고 경기 정보가 나온다(한 번에 한 경기만).
                   접힌 상태에서는 박스 내용이 DOM 에도 없다.

   · 로고(VS)나 '종목 선택' 칩을 누르면 홈으로
   · 날짜 버튼: 데이터에 있는 날짜만 표시
   · 종목별 빈 상태
   외부 라이브러리 없음. index.html 을 그냥 열어도 동작합니다.
   ============================================================= */
(function () {
  "use strict";

  var DATA = window.CLUTCH_DATA;
  var KST = "Asia/Seoul";

  /* ── DOM ───────────────────────────────────────────── */
  var elDates = document.getElementById("dates");
  var elWeek = document.querySelector(".week");
  var elTabs = document.getElementById("tabs");
  var elList = document.getElementById("list");
  var elPanel = document.getElementById("panel");
  var elEmpty = document.getElementById("empty");
  var elEmptyIco = document.getElementById("emptyIco");
  var elEmptyTitle = document.getElementById("emptyTitle");
  var elEmptyDesc = document.getElementById("emptyDesc");
  var elEmptyCta = document.getElementById("emptyCta");
  var elTitle = document.getElementById("listTitle");
  var elBrandDate = document.getElementById("brandDate");
  var elDataNote = document.getElementById("dataNote");
  var elDataChip = document.getElementById("dataChip");
  var elHomeLink = document.getElementById("homeLink");
  var elHomeLead = document.getElementById("homeLead");
  var elBack = document.getElementById("backBtn");
  var elLiveBar = document.getElementById("livebar");
  var elLivePill = document.getElementById("lbPill");
  var elLiveText = document.getElementById("lbText");
  var elLiveTime = document.getElementById("lbTime");
  var elLiveRefresh = document.getElementById("lbRefresh");
  var elHomeLive = document.getElementById("homeLive");

  if (!DATA || !Array.isArray(DATA.days) || !DATA.days.length) {
    elList.innerHTML = '<div class="empty"><h2>데이터를 찾지 못했습니다</h2>' +
      '<p>data.js 파일이 index.html 과 같은 폴더에 있는지 확인하세요.</p></div>';
    return;
  }

  var SPORTS = Array.isArray(DATA.sports) && DATA.sports.length ? DATA.sports : [
    { id: "soccer", name: "축구", icon: "⚽" },
    { id: "baseball", name: "야구", icon: "⚾" },
    { id: "basketball", name: "농구", icon: "🏀" },
    { id: "volleyball", name: "배구", icon: "🏐" }
  ];
  // 비시즌 종목은 홈에서 마지막에 둡니다.
  SPORTS.sort(function (a, b) { return (a.id === "baseball" ? 1 : 0) - (b.id === "baseball" ? 1 : 0); });

  var DAYS = DATA.days.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

  // 경기 id → { g: 경기, date: 날짜 } 색인. 해시(#soccer/<id>)로 바로 열 때 씁니다.
  var GAMES = [];
  DAYS.forEach(function (d) {
    (Array.isArray(d.games) ? d.games : []).forEach(function (g) { GAMES.push({ g: g, date: d.date }); });
  });
  function gameEntry(id) {
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].g.id === id) return GAMES[i];
    return null;
  }

  /* ── 날짜 유틸 (모두 KST 기준) ─────────────────────── */
  function parts(iso) {
    var f = new Intl.DateTimeFormat("en-GB", {
      timeZone: KST, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hour12: false
    });
    var o = {};
    f.formatToParts(new Date(iso)).forEach(function (p) { o[p.type] = p.value; });
    return {
      y: o.year, m: o.month, d: o.day,
      hh: o.hour === "24" ? "00" : o.hour, mm: o.minute
    };
  }

  function todayStr() {
    var p = parts(new Date());
    return p.y + "-" + p.m + "-" + p.d;
  }

  function addDays(dateStr, n) {
    var d = new Date(dateStr + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function weekdayOf(dateStr) {
    var d = new Date(dateStr + "T12:00:00+09:00");
    return new Intl.DateTimeFormat("ko-KR", { timeZone: KST, weekday: "short" }).format(d);
  }

  function shortDate(dateStr) {
    return Number(dateStr.slice(5, 7)) + "/" + Number(dateStr.slice(8, 10));
  }

  function longDate(dateStr) {
    return shortDate(dateStr) + " (" + weekdayOf(dateStr) + ")";
  }

  function dayTag(dateStr) {
    var t = todayStr();
    if (dateStr === t) return "오늘 · " + weekdayOf(dateStr);
    if (dateStr === addDays(t, 1)) return "내일 · " + weekdayOf(dateStr);
    if (dateStr === addDays(t, -1)) return "어제 · " + weekdayOf(dateStr);
    return weekdayOf(dateStr) + "요일";
  }

  /* ── 경기 목록 순서 ───────────────────────────────────
     목록은 진행 중(LIVE) → 경기 전(예정) → 종료(FINAL) 묶음 순으로 놓는다.
     같은 묶음 안에서는 시작 시각이 이른 경기가 먼저다(기존 시간순 그대로).
     상태(result.state·status)는 실시간 점수 갱신(updateGame)이 덮어쓰므로,
     목록을 다시 그릴 때와 paintLive 로 순서를 다시 맞출 때 지금 상태가 그대로 반영된다. */
  var PRE_STALE_MS = 3 * 60 * 60 * 1000;   // 시작한 지 3시간이 지나도 결과가 없으면 지난 경기로 본다

  function gameSortRank(g) {
    var r = g && g.result;
    if (r && r.state === "live") return 0;
    if (r && r.state === "final") return 2;
    if (!r && g && g.status === "live") return 0;
    if (!r && g && g.status === "final") return 2;
    var t = g && g.start ? new Date(g.start).getTime() : NaN;
    if (isFinite(t) && Date.now() - t > PRE_STALE_MS) return 2;
    return 1;
  }

  function compareGames(a, b) {
    var ra = gameSortRank(a), rb = gameSortRank(b);
    if (ra !== rb) return ra - rb;
    var ta = new Date(a && a.start).getTime();
    var tb = new Date(b && b.start).getTime();
    if (!isFinite(ta)) ta = Infinity;
    if (!isFinite(tb)) tb = Infinity;
    return ta === tb ? 0 : (ta < tb ? -1 : 1);
  }

  /* ── 데이터 조회 ───────────────────────────────────── */
  function gamesOf(dateStr) {
    var day = DAYS.filter(function (d) { return d.date === dateStr; })[0];
    if (!day || !Array.isArray(day.games)) return [];
    return day.games.slice().sort(compareGames);
  }

  function sportMeta(id) {
    return SPORTS.filter(function (s) { return s.id === id; })[0] || { id: id, name: id, icon: "🏅" };
  }

  function gamesIn(dateStr, sportId) {
    return gamesOf(dateStr).filter(function (g) { return g.sport === sportId; });
  }

  function isSport(id) {
    return SPORTS.some(function (s) { return s.id === id; });
  }

  var FAVORITES_KEY = "clutch.favTeams.v1";

  function readFavorites() {
    try {
      var raw = window.localStorage.getItem(FAVORITES_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item, index) {
        if (!item || !isSport(item.sport) || typeof item.name !== "string" || !item.name.trim()) return false;
        return parsed.findIndex(function (other) {
          return other && other.sport === item.sport && other.name === item.name;
        }) === index;
      }).map(function (item) { return { sport: item.sport, name: item.name.trim() }; });
    } catch (e) {
      return [];
    }
  }

  var FAVORITES = readFavorites();
  var NOTIFY_ENABLED_KEY = "clutch.favoriteNotifications.enabled.v1";
  var NOTIFY_SEEN_KEY = "clutch.favoriteNotifications.seen.v1";
  var NOTIFY_MESSAGE = "";
  var NOTIFY_ENABLED_MEMORY = false;
  var NOTIFY_SEEN_MEMORY = {};

  function isFavorite(sport, name) {
    return FAVORITES.some(function (item) { return item.sport === sport && item.name === name; });
  }

  function favoriteNotificationsEnabled() {
    try { return window.localStorage.getItem(NOTIFY_ENABLED_KEY) === "1"; }
    catch (e) { return NOTIFY_ENABLED_MEMORY; }
  }

  function favoriteNotificationControlHTML() {
    var supported = "Notification" in window;
    var permission = supported ? window.Notification.permission : "unsupported";
    var enabled = supported && permission === "granted" && favoriteNotificationsEnabled();
    var disabled = !supported || permission === "denied";
    var label = !supported ? "알림 미지원" :
      (permission === "denied" ? "설정 필요" : (enabled ? "알림 끄기" : "경기 알림 켜기"));
    var defaultMessage = !supported ? "이 브라우저는 알림을 지원하지 않습니다." : (permission === "denied"
      ? "브라우저의 사이트 설정에서 VS 알림을 허용해 주세요."
      : "페이지를 열어 둔 동안 경기 시작·득점·종료를 알려 드립니다.");
    var message = NOTIFY_MESSAGE || defaultMessage;
    return '<div class="notify-control"><div class="notify-copy"><b>관심팀 경기 알림</b><small>' + esc(message) +
      '</small></div><button class="notify-btn" type="button" data-favorite-notify' +
      (disabled ? " disabled" : "") + ' aria-pressed="' + enabled + '">' + esc(label) + "</button></div>";
  }

  function setFavoriteNotifications(enabled) {
    NOTIFY_ENABLED_MEMORY = !!enabled;
    try { window.localStorage.setItem(NOTIFY_ENABLED_KEY, enabled ? "1" : "0"); }
    catch (e) { /* 저장할 수 없어도 현재 페이지에서만 계속 동작 */ }
  }

  function favoriteNotificationSeen(gameId, eventKey) {
    var seen = NOTIFY_SEEN_MEMORY;
    try {
      var stored = JSON.parse(window.localStorage.getItem(NOTIFY_SEEN_KEY) || "{}");
      if (stored && typeof stored === "object" && !Array.isArray(stored)) seen = stored;
    } catch (e) { /* 세션 안의 메모리 기록으로 중복을 막는다 */ }
    if (seen[gameId] === eventKey) return true;
    seen[gameId] = eventKey;
    NOTIFY_SEEN_MEMORY = seen;
    var ids = Object.keys(seen);
    if (ids.length > 300) ids.slice(0, ids.length - 300).forEach(function (id) { delete seen[id]; });
    try { window.localStorage.setItem(NOTIFY_SEEN_KEY, JSON.stringify(seen)); }
    catch (e) { /* 세션 안의 메모리 기록을 유지 */ }
    return false;
  }

  function sendFavoriteNotification(g, eventKey, title, body) {
    if (!g || !(isFavorite(g.sport, g.away && g.away.name) || isFavorite(g.sport, g.home && g.home.name))) return;
    if (!favoriteNotificationsEnabled() || !("Notification" in window) || window.Notification.permission !== "granted") return;
    if (favoriteNotificationSeen(g.id, eventKey)) return;
    try {
      new window.Notification(title, { body: body, tag: "clutch-" + g.id + "-" + eventKey, icon: "icon.png" });
    } catch (e) { /* 알림 차단은 실시간 점수 표시를 막지 않음 */ }
  }

  function notifyFavoriteGameChange(g, previous, next) {
    if (!g || !next) return;
    var sport = sportMeta(g.sport);
    // 알림 문구도 화면과 같은 방향 — 홈 팀 점수가 앞, 팀 이름도 홈이 앞.
    var score = String(next.homeScore == null ? "-" : next.homeScore) + " : " +
      String(next.awayScore == null ? "-" : next.awayScore);
    var teams = (g.home && g.home.name || "홈") + " vs " + (g.away && g.away.name || "원정");
    var prefix = sport.icon + " " + sport.name + " · ";
    if (next.state === "final" && previous && previous.state !== "final") {
      sendFavoriteNotification(g, "final", prefix + "경기 종료", score + " · " + teams);
      return;
    }
    if (next.state === "live" && (!previous || previous.state !== "live")) {
      if (!previous) {
        var startMs = Date.parse(g.start);
        if (!isFinite(startMs) || Math.abs(Date.now() - startMs) > 2 * 60 * 1000) return;
      }
      sendFavoriteNotification(g, "start", prefix + "경기 시작", score + " · " + teams);
      return;
    }
    if (next.state !== "live" || !previous || g.sport === "volleyball") return;
    var awayChanged = Number(next.awayScore) !== Number(previous.awayScore);
    var homeChanged = Number(next.homeScore) !== Number(previous.homeScore);
    if (!awayChanged && !homeChanged) return;
    var scorer = awayChanged ? (g.away && g.away.name || "원정") : (g.home && g.home.name || "홈");
    sendFavoriteNotification(g, "score-" + score, prefix + "득점", scorer + " 득점 · " + score);
  }

  function requestFavoriteNotifications() {
    if (!("Notification" in window)) {
      NOTIFY_MESSAGE = "이 브라우저는 알림을 지원하지 않습니다.";
      if (state.favorites) renderFavorites();
      return;
    }
    if (favoriteNotificationsEnabled()) {
      setFavoriteNotifications(false);
      NOTIFY_MESSAGE = "관심팀 경기 알림을 껐습니다.";
      if (state.favorites) renderFavorites();
      return;
    }
    if (window.Notification.permission === "denied") {
      NOTIFY_MESSAGE = "브라우저 사이트 설정에서 알림을 허용한 뒤 다시 시도해 주세요.";
      if (state.favorites) renderFavorites();
      return;
    }
    window.Notification.requestPermission().then(function (permission) {
      if (permission === "granted") {
        setFavoriteNotifications(true);
        NOTIFY_MESSAGE = "알림을 켰습니다. 페이지를 열어 둔 동안 관심팀 경기를 알려 드립니다.";
      } else {
        NOTIFY_MESSAGE = "알림 권한이 허용되지 않았습니다.";
      }
      if (state.favorites) renderFavorites();
    }).catch(function () {
      NOTIFY_MESSAGE = "알림 권한을 확인하지 못했습니다.";
      if (state.favorites) renderFavorites();
    });
  }

  function favoriteButtonHTML(sport, name) {
    var on = isFavorite(sport, name);
    var action = on ? "해제" : "추가";
    return '<button class="fav-toggle' + (on ? " on" : "") + '" type="button"' +
      ' data-fav-sport="' + esc(sport) + '" data-fav-team="' + esc(name) + '"' +
      ' aria-pressed="' + on + '" aria-label="' + esc(name + " 즐겨찾기 " + action) + '" title="즐겨찾기 ' + action + '">' +
      '<span aria-hidden="true">' + (on ? "★" : "☆") + "</span></button>";
  }

  function saveFavorites() {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(FAVORITES));
    } catch (e) { /* 저장을 사용할 수 없는 환경에서도 현재 화면 조작은 유지 */ }
  }

  function toggleFavorite(sport, name) {
    if (isFavorite(sport, name)) {
      FAVORITES = FAVORITES.filter(function (item) { return !(item.sport === sport && item.name === name); });
    } else {
      FAVORITES.push({ sport: sport, name: name });
    }
    saveFavorites();
    renderTabs();
    if (state.favorites) renderFavorites();
    else {
      Array.prototype.forEach.call(elList.querySelectorAll(".fav-toggle"), function (button) {
        var on = isFavorite(button.dataset.favSport, button.dataset.favTeam);
        button.classList.toggle("on", on);
        button.setAttribute("aria-pressed", String(on));
        button.setAttribute("aria-label", button.dataset.favTeam + " 즐겨찾기 " + (on ? "해제" : "추가"));
        button.title = "즐겨찾기 " + (on ? "해제" : "추가");
        if (button.firstElementChild) button.firstElementChild.textContent = on ? "★" : "☆";
      });
    }
  }

  /* ── 주소(해시) ↔ 화면 ───────────────────────────────── */
  // #             → 홈
  // #all          → 선택 날짜의 전체 종목 경기 목록
  // #all/<id>     → 전체 목록 + 그 경기 박스 펼침
  // #soccer       → 축구 일정 목록
  // #soccer/<id>  → 축구 일정 목록 + 그 경기 박스 펼침
  function parseRoute() {
    var raw = (location.hash || "").replace(/^#/, "").split("?")[0];
    if (!raw) return { sport: null, openId: null };
    var seg = raw.split("/");
    if (seg[0] === "favorites") {
      var favoriteOpenId = seg[1] ? decodeURIComponent(seg[1]) : null;
      if (favoriteOpenId && !gameEntry(favoriteOpenId)) favoriteOpenId = null;
      return { sport: null, openId: favoriteOpenId, favorites: true };
    }
    if (seg[0] === "all") {
      var allOpenId = seg[1] ? decodeURIComponent(seg[1]) : null;
      if (allOpenId && !gameEntry(allOpenId)) allOpenId = null;
      return { sport: null, openId: allOpenId, favorites: false, allSports: true };
    }
    var sport = seg[0];
    if (!isSport(sport)) return { sport: null, openId: null };
    var openId = seg[1] ? decodeURIComponent(seg[1]) : null;
    if (openId && !gameEntry(openId)) openId = null;
    return { sport: sport, openId: openId, favorites: false };
  }

  function routeKey(r) {
    return (r.favorites ? "favorites" : (r.allSports ? "all" : (r.sport || ""))) + "|" + (r.openId || "");
  }

  function stateRoute() {
    return { sport: state.sport, openId: state.openId, favorites: state.favorites, allSports: state.allSports };
  }

  function stateRoutePrefix() {
    return state.favorites ? "favorites" : (state.allSports ? "all" : (state.sport || ""));
  }

  // file:// 에서 history API 가 막히는 브라우저가 있어 실패하면 해시만 바꾼다.
  // 화면 이동은 pushState, 박스 펼침/접힘은 replaceState(뒤로가기가 화면 이동이 되도록).
  function writeHash(id, replace) {
    var url = location.pathname + location.search + (id ? "#" + id : "");
    try {
      if (replace) history.replaceState(null, "", url);
      else history.pushState(null, "", url);
      return;
    } catch (e) { /* file:// origin null */ }
    try { location.hash = id ? id : ""; } catch (e2) { /* noop */ }
  }

  /* ── 상태 ──────────────────────────────────────────── */
  var today = todayStr();
  /* 공터 홈(index.html)의 요일 칸에서 넘어올 때 — games.html?day=YYYY-MM-DD 로 그 날짜를 연다. */
  function urlDay() {
    try {
      var m = /[?&]day=(\d{4}-\d{2}-\d{2})/.exec(location.search || "");
      if (!m) return null;
      var ds = m[1];
      for (var i = 0; i < DAYS.length; i++) if (DAYS[i].date === ds) return ds;
      return null;
    } catch (e) { return null; }
  }
  var state = {
    day: urlDay() || defaultDay(),
    sport: null,   // 종목 미선택 상태에서 홈 또는 전체 경기 목록을 표시
    favorites: false,
    allSports: false,
    league: null,   // 리그 필터(그날·그 종목 안에서만 유효)
    openId: null   // 펼친 경기 id
  };

  /* ── 텍스트 헬퍼 ───────────────────────────────────── */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // **굵게** 만 허용하는 최소 마크업
  function md(s) {
    return esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  }

  /* 경기 후 브리핑의 접었다 펴는 버튼. 제목 + '펼치기/접기' 안내 + 화살표를
     한 줄에 두고, 상태에 따라 안내 글자와 화살표가 바뀐다(styles.css 의 .pg-more). */
  function pgMoreHTML(label, body) {
    return '<details class="pg-more"><summary>' +
      '<span class="pg-more-label">' + esc(label) + "</span>" +
      '<span class="pg-more-hint" aria-hidden="true"></span>' +
      '<span class="pg-more-caret" aria-hidden="true">▾</span>' +
      "</summary>" + body + "</details>";
  }

  function toneClass(tone, allowed, fallback) {
    return allowed.indexOf(tone) >= 0 ? tone : fallback;
  }

  /* ── 선수 얼굴 사진 ───────────────────────────────────
     ESPN CDN 의 선수 사진은 선수마다 있을 수도 없을 수도 있다(축구는 대부분 없음).
     그래서 이니셜 원을 깔아 두고 그 위에 사진을 얹는다. 사진이 404 면 브라우저
     onerror 로 <img> 만 지워져 이니셜이 그대로 남고, 크기는 고정이라 레이아웃이 흔들리지 않는다. */
  function initialsOf(name) {
    var s = String(name || "").trim();
    if (!s) return "?";
    if (/[\uac00-\ud7a3]/.test(s)) return s.slice(0, 1);  // 한글 이름은 첫 글자
    var parts = s.replace(/[^A-Za-z0-9 .'-]/g, "").split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0].slice(0, 1) + parts[parts.length - 1].slice(0, 1)).toUpperCase();
  }

  function faceHTML(name, photo, small) {
    var src = typeof photo === "string" && /^https:\/\//i.test(photo) ? photo : "";
    return '<span class="pl-face' + (small ? " sm" : "") + '" aria-hidden="true">' +
      '<span class="pl-ini">' + esc(initialsOf(name)) + "</span>" +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer"' +
        ' onerror="this.remove()">' : "") +
      "</span>";
  }

  // 데이터에 사진이 없을 때: 팀 블록의 주요 선수 목록에서 이름으로 찾아 쓴다.
  function photoOf(g, name) {
    var teams = g && g.details && Array.isArray(g.details.teams) ? g.details.teams : [];
    var want = String(name || "").trim().toLowerCase();
    if (!want) return "";
    for (var i = 0; i < teams.length; i++) {
      var list = Array.isArray(teams[i].players) ? teams[i].players : [];
      for (var j = 0; j < list.length; j++) {
        if (String(list[j].name || "").trim().toLowerCase() === want) return list[j].photo || "";
      }
    }
    return "";
  }

  /* ── 팀 크레스트 ───────────────────────────────
     팀 로고는 team-logos.js(window.TEAM_LOGOS)에서 리그·약어 → 팀 이름 순서로 찾는다.
     로고가 없는 팀(데이터에 없는 신생팀 등)은 약어를 적은 작은 칩으로 대신해서,
     화면에 빈 원형·깨진 이미지가 남지 않게 한다. */
  function logoOf(g, side) {
    var t = g && g[side];
    if (!t) return "";
    var map = window.TEAM_LOGOS || {};
    var byLg = (map.byLeague || {})[String(g.league || "").toUpperCase()] || {};
    var by = byLg[String(t.abbr || "").toUpperCase()] || (map.byName || {})[String(t.name || "")] || "";
    return typeof by === "string" && /^https:\/\//i.test(by) ? by : "";
  }

  function crestHTML(g, side, small) {
    var t = (g && g[side]) || {};
    var abbr = String(t.abbr || "").toUpperCase() || initialsOf(t.name);
    var src = logoOf(g, side);
    return '<span class="crest' + (small ? " sm" : "") + '" aria-hidden="true"><span class="crest-t">' +
      esc(abbr.slice(0, 3)) + "</span>" +
      (src ? '<img src="' + esc(src) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : "") +
      "</span>";
  }

  /* ── 날짜 스트립 (모든 날짜를 하나로 이은 가로 스크롤) ─────
     data.js 에 있는 날짜 전부를 한 줄로 이어 놓고, 손가락 스와이프·마우스 드래그·
     가로 휠로 스르륵 밀어서 본다. 주 단위로 끊어 넘기지 않는다.
     · 스트립을 미는 것만으로는 보고 있는 날짜가 바뀌지 않는다(아래 목록 그대로).
     · 날짜 칸을 직접 눌렀을 때만 그 날짜로 넘어간다.
     · 드래그 끝에 손가락·마우스가 튀어 칸이 눌리는 일이 없도록, 임계값 넘게
       움직인 뒤의 클릭은 한 번 삼킨다. */
  var VS_MARK = 'VS';

  var WEEKDAY_LABELS = ["월", "화", "수", "목", "금", "토", "일"];
  var STRIP_DRAG_SLOP = 8;      // 이만큼(px) 넘게 움직이면 드래그로 보고 클릭은 무시

  function weekdayIndexOf(dateStr) {
    return (new Date(dateStr + "T00:00:00Z").getUTCDay() + 6) % 7; // 월=0 … 일=6
  }

  function dayCellHTML(ds, first) {
    var t = todayStr();
    var on = ds === state.day;
    var past = ds < t;
    var isToday = ds === t;
    var firstOfMonth = ds.slice(8, 10) === "01";
    // 첫 칸 글자: 오늘은 '오늘', 스트립 첫 칸·달이 바뀌는 날은 '12월', 그 밖엔 요일
    var top = isToday ? "오늘"
      : ((first || firstOfMonth) ? Number(ds.slice(5, 7)) + "월" : WEEKDAY_LABELS[weekdayIndexOf(ds)]);
    return '<button class="day-cell' + (on ? " on" : "") + (past ? " past" : "") + (isToday ? " today" : "") + '"' +
      ' type="button" data-date="' + ds + '" aria-pressed="' + on + '"' +
      (isToday ? ' aria-current="date"' : "") +
      ' aria-label="' + (isToday ? "오늘, " : "") + longDate(ds) + '">' +
      '<span class="w">' + top + "</span>" +
      '<span class="d">' + Number(ds.slice(8, 10)) + "</span>" +
      "</button>";
  }

  // 스트립 안에서 그 칸의 왼쪽 끝 위치(px)
  function stripLeftOf(btn) {
    var box = elDates.getBoundingClientRect();
    var cell = btn.getBoundingClientRect();
    return cell.left - box.left + elDates.scrollLeft;
  }

  function scrollStripTo(left, smooth) {
    var max = Math.max(0, elDates.scrollWidth - elDates.clientWidth);
    left = Math.max(0, Math.min(max, Math.round(left)));
    if (smooth) {
      try { elDates.scrollTo({ left: left, behavior: "smooth" }); return; } catch (e) { /* scrollTo 미지원 */ }
    }
    elDates.scrollLeft = left;
  }

  // 선택한 날짜가 스트립 밖으로 잘려 있을 때만 안쪽으로 부드럽게 들어오게 한다.
  function revealStripDate(dateStr, smooth) {
    if (!elDates) return;
    var btn = elDates.querySelector('.day-cell[data-date="' + dateStr + '"]');
    if (!btn) return;
    var pad = 10;
    var left = stripLeftOf(btn);
    var right = left + btn.offsetWidth;
    var view = elDates.clientWidth;
    var now = elDates.scrollLeft;
    if (left - pad < now) scrollStripTo(left - pad, smooth);
    else if (right + pad > now + view) scrollStripTo(right + pad - view, smooth);
  }

  // 처음 그리거나 자정·홈 복귀처럼 날짜가 저절로 바뀌었을 때: 선택 칸을 가운데쯤에 둔다.
  function centerStripDate(dateStr, smooth) {
    if (!elDates) return;
    var btn = elDates.querySelector('.day-cell[data-date="' + dateStr + '"]');
    if (!btn) return;
    scrollStripTo(stripLeftOf(btn) + btn.offsetWidth / 2 - elDates.clientWidth / 2, smooth);
  }

  // 날짜 칸을 누르면 그 날짜 화면의 맨 위부터 보이게 페이지를 올린다.
  // (목록을 한참 내려 본 상태에서 위쪽 날짜를 눌러도 이전 스크롤 위치에 머물지 않도록)
  function scrollPageTop() {
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (err) { window.scrollTo(0, 0); }
  }

  var stripSignature = "";      // 지금 그려 둔 날짜 목록(같으면 다시 그리지 않고 선택 표시만 바꾼다)
  var stripPaintedDay = null;   // 마지막으로 위치를 맞춘 날짜

  function bindDayCells() {
    Array.prototype.forEach.call(elDates.querySelectorAll(".day-cell"), function (btn) {
      btn.addEventListener("click", function () {
        if (stripSuppressClick) return;   // 드래그가 끝난 직후의 클릭은 날짜 선택이 아니다
        var ds = btn.dataset.date;
        // 지금 보고 있는 날짜를 다시 누르면 펼친 경기를 접고 목록 맨 위로 돌아간다.
        if (state.day === ds && state.allSports && !state.favorites) {
          if (state.openId) {
            state.openId = null;
            writeHash("all", true);
            render();
          }
          scrollPageTop();
          return;
        }
        state.day = ds;
        state.sport = null;
        state.favorites = false;
        state.allSports = true;
        state.league = null;
        state.openId = null;
        writeHash("all", true);
        render();
        // 날짜를 바꿨으면 그 날짜 화면의 맨 위부터 보이게 한다.
        scrollPageTop();
      });
    });
  }

  function renderStrip() {
    if (!elDates) return;
    var sig = DAYS.map(function (d) { return d.date; }).join(",");
    var rebuilt = false;
    if (sig !== stripSignature) {
      stripSignature = sig;
      elDates.innerHTML = DAYS.map(function (d, i) { return dayCellHTML(d.date, i === 0); }).join("");
      bindDayCells();
      rebuilt = true;
    }
    Array.prototype.forEach.call(elDates.querySelectorAll(".day-cell"), function (btn) {
      var on = btn.dataset.date === state.day;
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (rebuilt) {
      stripPaintedDay = state.day;
      window.requestAnimationFrame(function () { centerStripDate(state.day, false); });
    } else if (stripPaintedDay !== state.day) {
      // 날짜가 바뀌었을 때(칸을 눌렀거나 자정·홈 복귀): 잘려 있으면 안쪽으로.
      stripPaintedDay = state.day;
      window.requestAnimationFrame(function () { revealStripDate(state.day, true); });
    }
  }

  /* 데스크톱은 마우스로 잡고 밀어서, 터치는 브라우저 기본 가로 스크롤로 넘긴다.
     포인터 캡처는 '실제로 끌기 시작한 뒤'에만 잡는다. 누르자마자 잡으면
     클릭 이벤트가 칸이 아니라 스트립 컨테이너로 가서 날짜가 선택되지 않는다. */
  var stripDrag = { on: false, started: false, id: null, startX: 0, startLeft: 0 };
  var stripSuppressClick = false;
  var stripSuppressTimer = 0;

  function stripEndDrag() {
    if (!stripDrag.on) return;
    var dragged = stripDrag.started;
    if (dragged) {
      try { elDates.releasePointerCapture(stripDrag.id); } catch (err) { /* 캡처 없음 */ }
    }
    stripDrag.on = false;
    stripDrag.started = false;
    stripDrag.id = null;
    elDates.classList.remove("dragging");
    if (!dragged) return;
    // 끌기가 끝난 직후의 클릭 한 번은 날짜 선택이 아니라 끌기의 잔향이다.
    stripSuppressClick = true;
    window.clearTimeout(stripSuppressTimer);
    stripSuppressTimer = window.setTimeout(function () { stripSuppressClick = false; }, 300);
  }

  function bindStripDrag() {
    if (!elDates) return;
    elDates.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      stripDrag.on = true;
      stripDrag.started = false;
      stripDrag.id = e.pointerId;
      stripDrag.startX = e.clientX;
      stripDrag.startLeft = elDates.scrollLeft;
    });
    elDates.addEventListener("pointermove", function (e) {
      if (!stripDrag.on || e.pointerId !== stripDrag.id) return;
      var dx = e.clientX - stripDrag.startX;
      if (!stripDrag.started) {
        if (Math.abs(dx) < STRIP_DRAG_SLOP) return;   // 아직은 그냥 누른 것
        stripDrag.started = true;
        elDates.classList.add("dragging");
        try { elDates.setPointerCapture(e.pointerId); } catch (err) { /* 캡처 미지원 */ }
      }
      elDates.scrollLeft = stripDrag.startLeft - dx;
      if (e.cancelable) e.preventDefault();
    });
    window.addEventListener("pointerup", stripEndDrag);
    window.addEventListener("pointercancel", stripEndDrag);
    // 혹시 남은 클릭이 칸까지 닿지 않도록 캡처 단계에서 한 번 더 막는다.
    elDates.addEventListener("click", function (e) {
      if (!stripSuppressClick) return;
      stripSuppressClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }

  /* ── 종목 탭 ───────────────────────────────────────── */
  function renderTabs() {
    var games = gamesOf(state.day);
    var home = state.sport === null && !state.favorites && !state.allSports;
    var favoriteCount = FAVORITES.length;

    // 홈은 종목을 고르는 화면이라 종목 탭 줄은 숨긴다(같은 선택지를 두 번 보여주지 않도록).
    elTabs.hidden = home;

    elTabs.innerHTML = '<button class="tab" type="button" role="tab" id="tab-all" data-all="true"' +
      ' aria-selected="' + !!state.allSports + '" aria-controls="panel"' +
      ' aria-label="전체 ' + games.length + '경기" tabindex="' + (state.allSports ? "0" : (home ? "0" : "-1")) + '">' +
      '<span class="em" aria-hidden="true">🗓️</span>전체' +
      (games.length ? '<span class="cnt">' + games.length + "</span>" : "") +
      "</button>" +
      SPORTS.map(function (s) {
      var n = games.filter(function (g) { return g.sport === s.id; }).length;
      var on = s.id === state.sport;
      return '<button class="tab" type="button" role="tab" id="tab-' + esc(s.id) + '"' +
        ' data-sport="' + esc(s.id) + '" aria-selected="' + on + '" aria-controls="panel"' +
        ' aria-label="' + esc(s.name) + (n ? " " + n + "경기" : " 경기 없음") + '"' +
        ' tabindex="' + (on || home ? "0" : "-1") + '">' +
        '<span class="em" aria-hidden="true">' + esc(s.icon) + "</span>" + esc(s.name) +
        (n > 0 ? '<span class="cnt">' + n + "</span>" : "") +
        "</button>";
    }).join("") +
      '<button class="tab" type="button" role="tab" id="tab-favorites" data-favorites="true"' +
      ' aria-selected="' + !!state.favorites + '" aria-controls="panel"' +
      ' aria-label="즐겨찾기 ' + favoriteCount + '개 팀" tabindex="' + (state.favorites ? "0" : (home ? "0" : "-1")) + '">' +
      '<span class="em" aria-hidden="true">★</span>즐겨찾기' +
      (favoriteCount ? '<span class="cnt">' + favoriteCount + "</span>" : "") +
      "</button>";

    Array.prototype.forEach.call(elTabs.querySelectorAll(".tab"), function (tab) {
      tab.addEventListener("click", function () {
        if (tab.dataset.all) selectAll();
        else if (tab.dataset.favorites) selectFavorites();
        else selectSport(tab.dataset.sport);
      });
      tab.addEventListener("keydown", function (e) {
        var tabs = Array.prototype.slice.call(elTabs.querySelectorAll(".tab"));
        var i = tabs.indexOf(tab);
        var next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (!next) return;
        e.preventDefault();
        if (next.dataset.all) selectAll();
        else if (next.dataset.favorites) selectFavorites();
        else selectSport(next.dataset.sport);
        elTabs.querySelector('.tab[aria-selected="true"]').focus();
      });
    });
  }

  /* ── 화면 이동 ─────────────────────────────────────── */
  function selectSport(id) {
    if (!isSport(id)) return;
    var same = state.sport === id && !state.openId && !state.favorites && !state.allSports;
    state.sport = id;
    state.favorites = false;
    state.allSports = false;
    state.league = null;
    state.openId = null;
    if (!same) writeHash(id, false);
    render();
    window.scrollTo(0, 0);
    // 배구 탭을 열면 KOVO 세트 스코어를 바로 한 번 확인한다
    if (id === "volleyball") pollKovoLive(false);
  }

  function selectAll() {
    var same = state.allSports && !state.openId;
    state.sport = null;
    state.favorites = false;
    state.allSports = true;
    state.league = null;
    state.openId = null;
    if (!same) writeHash("all", false);
    render();
    window.scrollTo(0, 0);
  }

  function selectFavorites() {
    var same = state.favorites && !state.openId;
    state.sport = null;
    state.favorites = true;
    state.allSports = false;
    state.league = null;
    state.openId = null;
    if (!same) writeHash("favorites", false);
    render();
    window.scrollTo(0, 0);
  }

  // 기본 날짜: 오늘 브리핑이 있으면 오늘, 없으면 가장 가까운(첫) 브리핑 날짜
  function defaultDay() {
    var t = todayStr();
    var up = DAYS.filter(function (d) { return d.date >= t; })[0];
    return up ? up.date : DAYS[DAYS.length - 1].date;
  }

  /* ── 자정이 지난 뒤 돌아온 화면 ───────────────────────
     아이폰 홈 화면 웹앱이나 백그라운드에 둔 탭은 어제 연 화면이 그대로 살아나
     state.day 와 data.js(일정·배당·결과)가 어제에 머문다. 복귀할 때 날짜가
     바뀐 것을 확인해 오늘 탭으로 맞추고, 낡은 data.js 대신 새 페이지를 한 번 받는다. */
  var ROLL_RELOAD_KEY = "clutch.dayRollover.reload";
  function rolloverTriedRecently(t) {
    try {
      var prev = JSON.parse(sessionStorage.getItem(ROLL_RELOAD_KEY) || "null");
      if (!prev) return false;
      return prev.date === t && Date.now() - Number(prev.at || 0) < 30 * 1000;
    } catch (e) { return false; }
  }
  // 날짜가 바뀌면 오늘로 전환하고 true 를 돌려준다. 새로고침은 슬립을 담아 둔 동안
  // 미뤄 두었다가(rolloverPending) 슬립이 비면 다음 확인에서 한 번 한다.
  var rolloverPending = false;
  function slipInProgress() {
    return !!(window.clutchSlipShare && (window.clutchSlipShare() || []).length);
  }
  function checkDayRollover() {
    var t = todayStr();
    if (t !== today) {
      today = t;
      rolloverPending = true;
      // 새로고침이 막히더라도 어제 탭에 머물지 않게 먼저 화면을 오늘로 맞춘다.
      // 처음 여는 화면과 같게 오늘 날짜의 전체 경기 목록으로 돌리고, 어제 보던 필터·펼친 경기는 접는다.
      state.day = defaultDay();
      state.sport = null;
      state.favorites = false;
      state.allSports = true;
      state.league = null;
      state.openId = null;
      // 주소에 어제 경기(#…)가 남아 있으면 새 페이지가 그 경기 날짜로 돌아가므로 '전체(오늘)'로 바꾼다.
      writeHash("all", true);
      render();
    }
    if (!rolloverPending) return false;
    // 베팅 슬립에 담아 둔 픽을 새로고침으로 날리지 않는다. 슬립이 비면 다음 확인 때 받는다.
    if (slipInProgress()) return true;
    rolloverPending = false;
    if (rolloverTriedRecently(t)) return true;
    try { sessionStorage.setItem(ROLL_RELOAD_KEY, JSON.stringify({ date: t, at: Date.now() })); } catch (e) { /* 저장 못 하면 매번 확인만 */ }
    try { location.reload(); } catch (e2) { /* 새로고침 불가한 환경이면 위 전환으로 끝 */ }
    return true;
  }
  function startDayRollover() {
    function onReturn() { if (!document.hidden) checkDayRollover(); }
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", function () { checkDayRollover(); });
    // 창을 닫지 않고 자정을 넘긴 경우도 라이브 폴링과 같은 결로 1분마다 확인한다.
    window.setInterval(onReturn, 60 * 1000);
  }

  function goHome() {
    var same = state.sport === null && !state.favorites && !state.allSports;
    state.sport = null;
    state.favorites = false;
    state.allSports = false;
    state.league = null;
    state.openId = null;
    // 홈으로 돌아오면 보던 날짜가 아니라 오늘(가장 가까운 브리핑 날)로 돌아간다.
    state.day = defaultDay();
    if (!same) writeHash("", false);
    render();
    window.scrollTo(0, 0);
  }

  // 뒤로가기·해시 직접 입력 등으로 주소만 바뀌었을 때 화면을 맞춘다.
  function syncFromHash() {
    var r = parseRoute();
    if (routeKey(r) === routeKey(stateRoute())) return;

    state.sport = r.sport;
    state.favorites = !!r.favorites;
    state.allSports = !!r.allSports;
    state.league = null;
    state.openId = r.openId;
    if (r.openId) {
      var e = gameEntry(r.openId);
      if (e) state.day = e.date;
    }
    render();
    if (state.openId) {
      // 펼친 경기의 맨 윗줄이 상단 고정 헤더 바로 아래에 오게 맞춘다.
      // (block:'nearest' 로 두면 화면에 걸치기만 해도 그대로라 카드가 화면 아래쪽에 붙는다)
      var item = itemOf(state.openId);
      if (item) scrollRowToTop(item);
    }
  }

  /* ── 상태 배지 ─────────────────────────────────────── */
  function statusHTML(status) {
    var s = String(status || "").toUpperCase();
    if (s === "OUT") return '<span class="st out">OUT</span>';
    if (s === "DOUBTFUL") return '<span class="st doubt">DOUBTFUL</span>';
    if (s === "DAY-TO-DAY" || s === "DTD") return '<span class="st dtd">DAY-TO-DAY</span>';
    return '<span class="st none">' + esc(status || "—") + "</span>";
  }

  /* ── 주요 선수 이름 옙 부상·결장 배지 ──────────────────
     팀 부상·결장 명단(t.injuries)에서 같은 선수를 찾아, 주요 선수 카드의 이름 옙에
     결장·부상·출전의심을 바로 보이게 붙인다. 명단에 없으면 배지를 그리지 않는다. */
  function normName(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9가-힣]/g, "");
  }
  function injuryOfPlayer(name, list) {
    var n = normName(name);
    if (!n) return null;
    for (var i = 0; i < (list || []).length; i++) {
      var it = list[i] || {};
      var pn = normName(it.player || it.name);
      if (!pn) continue;
      if (pn === n || pn.indexOf(n) >= 0 || n.indexOf(pn) >= 0) return it;
    }
    return null;
  }
  function injuryBadgeHTML(name, list) {
    var it = injuryOfPlayer(name, list);
    if (!it) return "";
    var raw = String(it.status || "").trim();
    var s = raw.toUpperCase();
    var cls = "", label = "";
    if (/^(OUT|S|SUSP|SUSPENDED|INACTIVE|IR|IL)$/.test(s)) { cls = "out"; label = "결장"; }
    else if (/(DOUBT|QUESTION|GTD|GAME.?TIME)/.test(s)) { cls = "doubt"; label = "출전의심"; }
    else if (/(DAY.?TO.?DAY|DTD|PROBABLE)/.test(s)) { cls = "dtd"; label = "부상"; }
    else return "";
    var tip = raw + (it.note ? " · " + it.note : "");
    return '<span class="st pl-inj ' + cls + '" title="' + esc(tip) + '">' + label + "</span>";
  }

  /* ── 경기 박스 내용 (펼쳤을 때만 DOM 에 들어간다) ─────── */
  // 농구는 생성기 배지에 리그 순위가 없어 순위표(CLUTCH_STANDINGS)에서 직접 찾아 붙인다.
  var NBA_RANK_CACHE = null;
  function nbaRankBadge(sport, abbr) {
    if (sport !== "basketball" || !abbr) return "";
    if (NBA_RANK_CACHE === null) {
      NBA_RANK_CACHE = {};
      var S = window.CLUTCH_STANDINGS;
      var league = S && S.leagues ? S.leagues.filter(function (l) { return l.key === "NBA"; })[0] : null;
      if (league) {
        (league.groups || []).forEach(function (grp) {
          (grp.rows || []).forEach(function (r) {
            if (r.abbr && NBA_RANK_CACHE[r.abbr] == null) {
              NBA_RANK_CACHE[r.abbr] = (grp.name ? grp.name + " " : "") + r.rank + "위";
            }
          });
        });
      }
    }
    var label = NBA_RANK_CACHE[abbr];
    return label ? '<span class="badge rank">' + esc(label) + "</span>" : "";
  }

  // 박스 안 두 팀 한 줄: 원정/홈 · 팀명 · 전적 · 배지
  function formRow(side, team, g) {
    if (!team) return "";
    // 농구는 홈/원정 전적 배지를 빼고 시즌 전적 + 리그 순위만 남긴다(전적은 팀 정보 안에 있다).
    var rawBadges = (team.badges || []).filter(function (b) {
      if (!b) return false;
      return !(g && g.sport === "basketball" && /^(홈|원정)\s/.test(String(b.text || "")));
    });
    var badges = rawBadges.map(function (b) {
      return '<span class="badge ' + toneClass(b.tone, ["hot", "rank"], "") + '">' + esc(b.text) + "</span>";
    }).join("");
    if (!rawBadges.some(function (b) { return b && b.tone === "rank"; })) {
      badges += nbaRankBadge(g && g.sport, team.abbr);
    }
    return "<li>" +
      '<span class="f-side ' + side + '">' + (side === "home" ? "홈" : "원정") + "</span>" +
      (g ? favoriteButtonHTML(g.sport, team.name) : "") +
      '<a class="f-name" href="team.html?team=' + encodeURIComponent(team.name) + '" title="' + esc(team.name + " 팀 페이지") + '" style="color:inherit;text-decoration:none">' + esc(team.name) + "</a>" +
      '<span aria-hidden="true" style="flex:0 0 auto;color:#9CA3AF;font-weight:800;font-size:11px;line-height:1">›</span>' +
      (team.record ? '<span class="f-rec">' + esc(team.record) + "</span>" : "") +
      streakChip(team) +
      badges +
      "</li>";
  }

  // 최근 결과의 연속 기록 (연승·연패). last5Detail[0] 이 가장 최근 경기다.
  function streakOf(t) {
    var d = (t && Array.isArray(t.last5Detail)) ? t.last5Detail : [];
    if (!d.length) return null;
    var r0 = String(d[0].res || "").trim();
    if (r0 !== "승" && r0 !== "패" && r0 !== "무") return null;
    var n = 0;
    for (var i = 0; i < d.length; i++) {
      if (String(d[i].res || "").trim() !== r0) break;
      n++;
    }
    var cls = r0 === "승" ? "win" : (r0 === "패" ? "loss" : "draw");
    var text = r0 === "무" ? n + "무" : n + "연" + r0;
    return { text: text, cls: cls };
  }

  // 최근 흐름 값(예: "무-승-패-패-패")을 색 입힌 글자로.
  function formSeqHTML(t, raw) {
    var res = [];
    if (t && Array.isArray(t.last5Detail) && t.last5Detail.length) {
      res = t.last5Detail.slice(0, 5).map(function (r) { return String(r.res || "").trim(); });
    } else {
      res = String(raw || "").split(/[-·\s]+/);
    }
    res = res.filter(function (r) { return r === "승" || r === "패" || r === "무"; });
    if (!res.length) return esc(raw || "");
    return res.map(function (r) {
      var cls = r === "승" ? "win" : (r === "패" ? "loss" : "draw");
      return '<span class="fs ' + cls + '">' + esc(r) + "</span>";
    }).join("");
  }

  function streakChip(t) {
    var st = streakOf(t);
    if (!st) return "";
    return '<span class="streak ' + st.cls + '">' + esc(st.text) + "</span>";
  }

  function injRowsHTML(list, withTeam) {
    return (list || []).map(function (i) {
      return '<li>' + (withTeam ? '<span class="tt">' + esc(i.team || "") + "</span>" : "") +
        '<span class="pl">' + esc(i.player) +
        (i.note ? "<small>" + esc(i.note) + "</small>" : "") + "</span>" +
        statusHTML(i.status) + "</li>";
    }).join("");
  }

  // 팀별 정보 블록 하나
  //  · 제목: [원정] 팀명 · 약어 / 이어서 전적칸·수치칸·팀 분석(t.focus)·주요 선수·최근 5경기·부상·결장
  // 축구 핵심 선수(details.keyPlayers)를 팀 블록의 주요 선수로 옮긴다. 같은 선수의 골·도움은 한 줄로 합친다.
  function statKo(s) {
    var t = String(s || "").trim();
    var m = t.match(/^득점\s*(\d+)$/);
    if (m) return m[1] + "골";
    m = t.match(/^도움\s*(\d+)$/);
    if (m) return m[1] + "도움";
    return t;
  }

  // FotMob 이 경기 평점을 준 선수만 표시한다(0~10, 소수 한 자리). 값이 없으면 빈 문자열.
  function ratingText(v) {
    if (v == null || v === "") return "";
    var n = Number(v);
    if (!isFinite(n) || n <= 0 || n > 10) return "";
    return (Math.round(n * 10) / 10).toFixed(1);
  }

  // 평점 구간별 색 클래스 — 9.0↑ 진한 파랑, 8.x 파랑, 7.x 주황, 6.x 회색, 6.0 미만 붉은색.
  // 표시되는 숫자(txt)를 기준으로 매겨 색과 숫자가 어긋나지 않게 한다.
  function ratingBand(txt) {
    var n = Number(txt);
    if (!isFinite(n) || n <= 0) return "";
    if (n >= 9) return " r9";
    if (n >= 8) return " r8";
    if (n >= 7) return " r7";
    if (n >= 6) return " r6";
    return " r5";
  }

  function ratingHTML(v, cls) {
    var txt = ratingText(v);
    if (!txt) return "";
    return '<i class="' + (cls || "pl-rating") + ratingBand(txt) +
      '" title="FotMob 이 경기 평점">' + txt + "</i>";
  }

  // 선수 포지션 → 두 글자(GK/DF/MF/FW). 확인된 표기만 옮기고 그 밖의 값은 빈 값으로 둔다
  // (데이터에 없는 포지션을 만들지 않는다). 한 글자는 ESPN 로스터 표기(G·D·M·F).
  var POS_TXT = {
    GK: "GK", G: "GK", GOALKEEPER: "GK",
    DF: "DF", D: "DF", DEF: "DF", DEFENDER: "DF",
    MF: "MF", M: "MF", MID: "MF", MIDFIELDER: "MF",
    FW: "FW", F: "FW", FWD: "FW", FORWARD: "FW"
  };
  function posText(v) {
    var s = String(v == null ? "" : v).trim().toUpperCase();
    return POS_TXT[s] || "";
  }

  function keyPlayersFor(g, t) {
    var d = (g && g.details) || {};
    var groups = Array.isArray(d.keyPlayers) ? d.keyPlayers.filter(Boolean) : [];
    if (!groups.length) return [];
    var g2 = groups.filter(function (k) { return k.side === t.side; })[0] ||
      groups.filter(function (k) { return k.team && t.name && k.team === t.name; })[0];
    if (!g2 || !Array.isArray(g2.players)) return [];
    var byName = {}, order = [];
    g2.players.forEach(function (p) {
      var nm = String((p && p.name) || "").trim();
      if (!nm) return;
      var st = Array.isArray(p.stats) ? p.stats : (p.stat ? [p.stat] : []);
      if (!byName[nm]) { byName[nm] = { name: nm, photo: p.photo, stats: [], rating: p.rating }; order.push(nm); }
      else if (byName[nm].rating == null && p.rating != null) { byName[nm].rating = p.rating; }
      st.forEach(function (x) { if (byName[nm].stats.indexOf(x) < 0) byName[nm].stats.push(x); });
    });
    return order.map(function (nm) {
      var p = byName[nm];
      return { name: p.name, photo: p.photo, stat: p.stats.map(statKo).join(" · "), rating: p.rating };
    });
  }

  function teamBlockHTML(t, g) {
    if (!t || !g) return "";
    var side = t.side === "home" ? "home" : "away";

    // 전적 칸
    var cellPairs = [];
    if (Array.isArray(t.cells) && t.cells.length) {
      cellPairs = t.cells.map(function (c) { return [c && c.label, c && c.value]; });
    } else {
      var venueRec = t.venueRecord ? String(t.venueRecord).replace(/^(홈|원정)\s*/, "") : null;
      cellPairs = [
        ["시즌 전적", t.record],
        [side === "home" ? "홈 전적" : "원정 전적", venueRec],
        ["최근 5경기", t.last5],
        ["직전 경기", t.lastGame]
      ];
    }
    var cells = cellPairs.filter(function (c) {
      return c[1] != null && c[1] !== "";
    }).map(function (c) {
      var isRecent = /최근/.test(String(c[0]));
      var chip = isRecent ? streakChip(t) : "";
      var dd = isRecent ? formSeqHTML(t, c[1]) : esc(c[1]);
      return '<div class="tb-cell' + (isRecent ? " recent" : "") + '"><dt>' + esc(c[0]) + "</dt><dd>" + dd + chip + "</dd></div>";
    }).join("");

    // 수치 칸
    var numHTML;
    if (Array.isArray(t.nums) && t.nums.length) {
      numHTML = t.nums.filter(function (n) { return n && n.value != null && n.value !== ""; })
        .map(function (n) {
          return '<span class="num"><b>' + esc(n.value) + "</b><small>" + esc(n.label) + "</small></span>";
        }).join("");
    } else {
      numHTML = [
        ["평균 득점", t.ppg, "점"],
        ["리바운드", t.rpg, ""],
        ["3점 성공률", t.tp, "%"]
      ].filter(function (n) { return n[1] != null && n[1] !== "" && isFinite(Number(n[1])); })
        .map(function (n) {
          var v = Number(n[1]);
          return '<span class="num"><b>' + (Math.round(v * 10) / 10).toFixed(1) + n[2] +
            "</b><small>" + esc(n[0]) + "</small></span>";
        }).join("");
    }

    // 주요 선수 2~3명
    var playersHTML = "";
    var tPlayers = (Array.isArray(t.players) && t.players.length) ? t.players : keyPlayersFor(g, t);
    if (tPlayers.length) {
      playersHTML = '<h4 class="tb-sub">주요 선수</h4><ul class="pl-list">' +
        tPlayers.slice(0, 3).map(function (p) {
          return '<li>' +
            '<span class="pl-top">' + faceHTML(p.name, p.photo) +
            '<b>' + esc(p.name) + "</b>" +
            injuryBadgeHTML(p.name, t.injuries) +
            (p.pos ? '<i class="pl-pos">' + esc(p.pos) + "</i>" : "") +
            ratingHTML(p.rating) + "</span>" +
            (p.stat ? '<span class="pl-stat">' + esc(p.stat) + "</span>" : "") +
            (p.sub ? '<span class="pl-sub">' + esc(p.sub) + "</span>" : "") +
            (p.recent ? '<span class="pl-recent">' + esc(p.recent) + "</span>" : "") +
            (p.last ? '<span class="pl-last">' + esc(p.last) + "</span>" : "") +
            "</li>";
        }).join("") + "</ul>";
    }

    // 최근 5경기 상세
    var l5HTML = "";
    if (Array.isArray(t.last5Detail) && t.last5Detail.length) {
      l5HTML = '<h4 class="tb-sub">최근 ' + t.last5Detail.length + "경기</h4>" +
        '<ul class="l5-list">' + t.last5Detail.map(function (r) {
          var cls = r.res === "승" || r.res === "W" ? "w" : (r.res === "패" || r.res === "L" ? "l" : "d");
          return "<li>" +
            '<span class="l5-date">' + esc((r.date || "").slice(5).replace("-", ".")) + "</span>" +
            '<span class="l5-ha">' + esc(r.ha || "") + "</span>" +
            '<span class="l5-opp">' + esc(r.opp || "") + "</span>" +
            '<span class="l5-sc">' + esc(r.score || "") + "</span>" +
            '<span class="l5-res ' + cls + '">' + esc(r.res || "") + "</span>" +
            "</li>";
        }).join("") + "</ul>";
    }

    // 부상 — 인원 요약 + 선수별 상세
    var ins = Array.isArray(t.injuries) ? t.injuries : [];
    var injHTML = "";
    if (Array.isArray(t.injuries) || t.injuryNote) {
      var head = t.injurySummary
        ? '<b class="inj-sum">' + esc(t.injurySummary) + "</b>"
        : "";
      var body = ins.length
        ? '<ul class="inj-list solo">' + ins.map(function (i) {
            return "<li>" +
              '<span class="pl">' + esc(i.player) +
              (i.pos ? '<small class="pos">' + esc(i.pos) + "</small>" : "") +
              (i.line ? "<small>" + esc(i.line) + "</small>" : "") + "</span>" +
              statusHTML(i.status) + "</li>";
          }).join("") + "</ul>"
        : '<p class="tb-none">' + esc(t.injuryNote || (t.injurySummary === "결장 없음" ? "결장 명단에 올라온 선수가 없습니다" : "부상 정보 없음")) + "</p>";
      injHTML = '<h4 class="tb-sub">부상 · 결장</h4>' + head + body;
    }

    // 팀 분석 — 예전의 '관전 포인트'. 주요 선수 위에 두어 팀 성향을 먼저 읽게 한다.
    var focusHTML = t.focus ? '<h4 class="tb-sub">팀 분석</h4><p class="tb-focus">' + md(t.focus) + "</p>" : "";

    return '<section class="tblock ' + side + '" data-team-name="' + esc(t.name || "") + '">' +
      '<div class="tb-head">' +
        '<span class="tb-side">' + (side === "home" ? "홈" : "원정") + "</span>" +
        crestHTML(g, side) +
        '<a class="tb-name" href="team.html?team=' + encodeURIComponent(t.name || t.abbr || "") + '" title="' + esc((t.name || t.abbr || "") + " 팀 페이지") + '" style="color:inherit;text-decoration:none">' + esc(t.name || t.abbr || "") + "</a>" +
        '<span aria-hidden="true" style="flex:0 0 auto;color:#9CA3AF;font-weight:800;font-size:12px;line-height:1;margin-top:-1px">›</span>' +
        (t.abbr ? '<span class="tb-abbr">' + esc(t.abbr) + "</span>" : "") +
        (t.streak ? '<span class="tb-streak">' + esc(t.streak) + "</span>" : "") +
      "</div>" +
      (cells ? '<dl class="tb-grid">' + cells + "</dl>" : "") +
      (numHTML ? '<div class="tb-nums">' + numHTML + "</div>" : "") +
      focusHTML +
      playersHTML +
      l5HTML +
      injHTML +
      "</section>";
  }

  // 배당 — 소수 배당(1.67배)만 보여 준다. 미국식 표기는 빼서 읽기 쉽게.
  function amText(v) {
    if (v == null || !isFinite(Number(v))) return "—";
    var n = Number(v);
    return (n > 0 ? "+" : "") + n;
  }
  function decText(v) {
    if (v == null || !isFinite(Number(v)) || Number(v) === 0) return "—";
    var n = Number(v);
    var d = n > 0 ? (n / 100 + 1) : (100 / Math.abs(n) + 1);
    return d.toFixed(2);
  }
  // 경기 시작(KST) 뒤에는 배당을 고를 수 없다. LIVE·종료 상태도 같은 기준으로 잠근다.
  // 시작 시각을 못 읽는 경기도 열어 두지 않는다. betting.js 는 이 함수를 그대로 써서
  // 클릭과 베팅 확정을 한 번 더 막는다(같은 기준을 두 곳에 적지 않으려고 window 에 올린다).
  function betLocked(g) {
    if (!g) return true;
    var r = g.result || {};
    if (r.state === "live" || r.state === "final") return true;
    if (g.status === "live" || g.status === "final") return true;
    var t = new Date(g.start).getTime();
    return !isFinite(t) || Date.now() >= t;
  }
  window.clutchBetLocked = betLocked;
  window.clutchBetCloseText = "베팅 마감";
  /* ── 끝난 경기: 어느 선택지가 적중했는지 ──────────────────────
     판정 규칙은 settle.js 한 곳에 있다(tools/settle_bets.py 와 같은 기준).
     베팅 내역·공유한 베팅 카드도 같은 함수를 써서, 화면마다 답이 갈리지 않는다. */
  function oddsOutcome(market, pick, line, g) {
    return window.clutchOddsOutcome ? window.clutchOddsOutcome(market, pick, line, g) : "";
  }
  var ODDS_RES_KO = { won: "적중", lost: "미적중", push: "적특" };
  function oddsRowHTML(label, ml, game, market, pick, line, team) {
    if (ml == null) return '';
    var closed = betLocked(game);
    var res = oddsOutcome(market, pick, line, game);
    return '<li' + (res ? ' class="has-res is-' + res + '"' : '') + '><button type="button" class="o-pick' + (closed ? ' is-closed' : '') + '" data-bet-game="' + esc(game.id) + '" data-bet-market="' + market + '" data-bet-pick="' + pick + '" data-bet-line="' + esc(line || '') + '" data-bet-odds="' + esc(String(ml)) + '"' +
      (closed ? ' disabled aria-disabled="true" data-bet-closed="1"' : '') +
      (res === "won" ? ' aria-label="' + esc(label + " " + decText(ml) + "배 · 적중") + '"' : '') +
      '><span class="o-lab">' + (res === "won" ? '<i class="o-tick" aria-hidden="true">✓</i>' : "") + esc(label) + "</span>" +
      (team ? '<span class="o-team">' + esc(team) + "</span>" : "") +
      '<span class="o-val"><b>' + decText(ml) + "배</b></span></button></li>";
  }
  // 한 마켓(승부식·핸디캡·언오버) = 제목 줄 + 선택지 줄. 끝난 경기면 제목 줄에
  // 어느 선택지가 적중(또는 적특)했는지 이름을 붙여, 좁은 화면에서도 한눈에 읽히게 한다.
  function oddsMarketHTML(g, title, items) {
    var rows = "", hitLabel = "", hitKind = "";
    items.forEach(function (it) {
      if (it.odds == null) return;
      rows += oddsRowHTML(it.label, it.odds, g, it.market, it.pick, it.line, it.team);
      var res = oddsOutcome(it.market, it.pick, it.line, g);
      if (!res) return;
      if (res === "won" && !hitKind) { hitKind = "won"; hitLabel = it.label; }
      else if (res === "push" && hitKind !== "won") { hitKind = "push"; hitLabel = it.label; }
    });
    if (!rows) return "";
    var tag = hitKind
      ? '<em class="o-res ' + hitKind + '">' + esc(ODDS_RES_KO[hitKind] + (hitKind === "won" ? " " + hitLabel : "")) + '</em>'
      : "";
    return '<div class="o-line o-select-lines">' + '<span>' + esc(title) + '</span>' + tag +
      '<ul class="o-list">' + rows + '</ul></div>';
  }
  // 끝난 경기의 최종 스코어 — 배당 판이 접힌 '경기 전 브리핑' 안에 있어도 결과가 바로 보이게.
  function oddsFinalHTML(g) {
    var r = g.result || {};
    if (r.state !== "final" || r.awayScore == null || r.homeScore == null) return "";
    var away = (g.away && g.away.name) || "원정", home = (g.home && g.home.name) || "홈";
    return '<p class="o-final"><b>종료</b> ' + esc(home) + " <b class=\"o-final-sc\">" + esc(String(r.homeScore)) +
      " : " + esc(String(r.awayScore)) + "</b> " + esc(away) + "</p>";
  }
  function oddsHTML(g) {
    var o = g.odds;
    var closed = betLocked(g);
    if (!o) {
      var why = g.status === "final"
        ? "경기가 끝나 ESPN이 배당을 내렸습니다."
        : "이 경기의 배당이 ESPN 응답에 아직 없습니다.";
      if (g.sport === "volleyball") why = "KOVO 공식 데이터에는 배당 정보가 없습니다.";
      if (g.sport === "baseball") why = "야구는 비시즌이라 실제 경기가 없습니다.";
      var finalLine = oddsFinalHTML(g);
      return '<section class="obox none"><div class="o-head"><b>배당</b></div>' + finalLine +
        '<p class="o-none">배당 정보 없음 — ' + esc(why) + "</p></section>";
    }
    var ml = o.moneyline || {};
    var rows = "";
    var lines = [];
    if (ml.away != null || ml.home != null || ml.draw != null) {
      // 홈을 먼저, 그다음 무승부, 원정 순. 핸디캡·언오버와 같은 칸 모양으로 맞춘다.
      var mlItems = [{ label: "홈 승", odds: ml.home, market: "moneyline", pick: "home" }];
      if (ml.draw != null) mlItems.push({ label: "무승부", odds: ml.draw, market: "moneyline", pick: "draw" });
      mlItems.push({ label: "원정 승", odds: ml.away, market: "moneyline", pick: "away" });
      lines.push(oddsMarketHTML(g, "승부식", mlItems));
    }
    if (o.spread && (o.spread.homeLine || o.spread.awayLine)) {
      lines.push(oddsMarketHTML(g, "핸디캡", [
        { label: "홈 " + o.spread.homeLine, odds: o.spread.home, market: "spread", pick: "home", line: o.spread.homeLine },
        { label: "원정 " + o.spread.awayLine, odds: o.spread.away, market: "spread", pick: "away", line: o.spread.awayLine }
      ]));
    }
    if (o.total && (o.total.line || o.total.over != null)) {
      lines.push(oddsMarketHTML(g, "언오버 " + (o.total.line || "—"), [
        { label: "오버 " + o.total.line, odds: o.total.over, market: "total", pick: "over", line: o.total.line },
        { label: "언더 " + o.total.line, odds: o.total.under, market: "total", pick: "under", line: o.total.line }
      ]));
    }
    lines = lines.filter(Boolean);
    var imp = o.implied;
    var impLine = "";
    if (imp) {
      var bits = [];
      if (imp.away != null) bits.push("원정 " + imp.away + "%");
      if (imp.draw != null) bits.push("무 " + imp.draw + "%");
      if (imp.home != null) bits.push("홈 " + imp.home + "%");
      impLine = '<p class="o-imp">내재 확률 ' + bits.join(" · ") + "</p>";
    }
    var at = o.at ? String(o.at).slice(5, 16).replace("T", " ") : "";
    return '<section class="obox' + (closed ? " is-closed" : "") + '">' +
      '<div class="o-head"><b>배당</b>' +
        (closed ? '<span class="o-closed-note">🔒 ' + esc(window.clutchBetCloseText || "베팅 마감") + "</span>" : "") +
        (o.provider ? '<span class="o-prov">' + esc(o.provider) + "</span>" : "") +
        (at ? '<span class="o-at">' + esc(at) + " 기준</span>" : "") +
      "</div>" +
      oddsFinalHTML(g) +
      (rows ? '<ul class="o-list">' + rows + "</ul>" : "") +
      (lines.length ? lines.join("") : "") +
      "</section>";
  }

  // 결과 — 끝난 경기만. 경기 전 분석은 위에 그대로 두고 결과만 덧붙인다.
  // 결과 상태 문구에 곁들일 설명: 'Final'·'종료' 같은 중복은 빼고 '연장'·'승부차기'만 남긴다
  function resultDetailText(detail) {
    var d = String(detail || "").trim();
    if (!d) return "";
    if (/^종료$/i.test(d)) return "";
    if (/^경기\s*종료$/i.test(d)) return "";
    if (/^final\s*\/\s*ot$/i.test(d)) return "연장";
    if (/^final$/i.test(d)) return "";
    return d;
  }

  function resultHTML(g) {
    var r = g.result;
    if (!r) {
      return '<section class="rbox pre"><div class="r-head"><b>결과</b>' +
        '<span class="r-state">경기 전</span></div>' +
        '<p class="r-none">아직 시작하지 않은 경기입니다.</p></section>';
    }
    var state = r.state === "final" ? "종료" : "진행 중";
    var rDetail = resultDetailText(r.detail);
    var top = Array.isArray(r.top) ? r.top : [];
    // 배구는 KOVO 기록지의 선수 기록(result.players)에서 팀별 득점 1~2명을 '주요 선수 기록'으로 올린다
    if (!top.length && g.sport === "volleyball" && Array.isArray(r.players) && r.players.length) {
      ["home", "away"].forEach(function (side) {
        r.players.filter(function (p) { return p && p.s === side && toNum(p.pt) > 0; })
          .sort(function (a, b) { return toNum(b.pt) - toNum(a.pt); })
          .slice(0, 2).forEach(function (p) {
            top.push({ team: (g[side] && g[side].name) || "", name: p.n, pts: toNum(p.pt),
              ap: p.ap, at: p.at, asn: p.asn, volley: true });
          });
      });
    }
    var linesHTML = linesTableHTML(g, r);
    var topNone = r.state === "live"
      ? (g.sport === "volleyball" ? "공개 실시간 데이터에는 선수별 득점이 포함되지 않습니다." : "실시간 주요 선수 기록은 경기 종료 후 반영됩니다.")
      : (g.sport === "volleyball" ? "KOVO 기록지의 선수 기록을 아직 받지 못했습니다." : "주요 선수 기록을 받지 못했습니다.");
    var topHTML = top.length
      ? '<ul class="r-top">' + top.map(function (p) {
          var bits = [];
          if (p.pts != null) bits.push(p.pts + (p.volley ? "득점" : "점"));
          if (p.ap != null) bits.push("공격 " + (Math.round(Number(p.ap) * 10) / 10) + "%");
          if (p.reb != null) bits.push(p.reb + "리바운드");
          if (p.ast != null) bits.push(p.ast + "어시스트");
          return "<li><span class=\"r-team\">" + esc(p.team || "") + "</span>" +
            faceHTML(p.name, p.photo || photoOf(g, p.name), true) +
            "<b>" + esc(p.name || "") + "</b><span class=\"r-stat\">" + esc(bits.join(" · ")) + "</span></li>";
        }).join("") + "</ul>"
      : '<p class="r-none">' + esc(topNone) + "</p>";
    var win = r.winner === "away" ? (g.away ? g.away.name : "원정") :
      (r.winner === "home" ? (g.home ? g.home.name : "홈") : null);
    return '<section class="rbox">' +
      '<div class="r-head"><b>결과</b><span class="r-state ' + (r.state === "final" ? "final" : "live") + '">' +
        esc(state) + (rDetail ? " · " + esc(rDetail) : "") + "</span>" +
        (win ? '<span class="r-win">' + esc(win) + " 승</span>" : "") +
      "</div>" +
      // 점수도 목록 줄·쿼터표와 같은 방향 — 홈 팀을 왼쪽에 둔다.
      '<p class="r-score"><b>' + esc(g.home ? g.home.abbr : "홈") + " " + esc(String(r.homeScore != null ? r.homeScore : "-")) + "</b>" +
        ' <span class="r-vs">:</span> <b>' + esc(String(r.awayScore != null ? r.awayScore : "-")) + " " + esc(g.away ? g.away.abbr : "원정") + "</b></p>" +
      linesHTML +
      // 축구는 ESPN 공개 데이터에 선수별 기록이 없어 '주요 선수 기록' 칸을 비워 둔다
      (top.length || g.sport !== "soccer" ? '<h4 class="tb-sub">주요 선수 기록</h4>' + topHTML : "") +
      "</section>";
  }

  /* ── 경기 후 브리핑 'SNS 반응' ────────────────────────────
     reactions.js 의 window.CLUTCH_REACTIONS["<경기 id>|<선수 이름>"] 를 읽는다.
     반응이 없으면 빈 문자열을 돌려주고 카드 레이아웃은 그대로 둔다. */
  function snsReactionOf(gameId, playerName) {
    var all = window.CLUTCH_REACTIONS;
    if (!all || !gameId || !playerName) return null;
    var r = all[String(gameId) + "|" + String(playerName).trim()];
    if (!r || !r.text) return null;
    if (!/^https?:\/\//i.test(String(r.url || ""))) return null;
    return r;
  }

  function snsReactionHTML(gameId, playerName) {
    var r = snsReactionOf(gameId, playerName);
    if (!r) return "";
    var when = "";
    var t = Date.parse(r.at);
    if (isFinite(t)) {
      try {
        when = new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric", timeZone: "Asia/Seoul" });
      } catch (e) { when = ""; }
    }
    var who = r.handle ? "@" + esc(r.handle) : "";
    if (r.author) who += (who ? " · " : "") + esc(r.author);
    if (when) who += " · " + esc(when);
    /* 원문은 그대로 두고, ko 가 있으면 그 아래에 한국어 한 줄을 작게 붙인다. */
    var ko = typeof r.ko === "string" && r.ko.trim()
      ? '<p class="pg-sns-ko">' + esc(r.ko.trim()) + "</p>"
      : "";
    return '<div class="pg-sns">' +
      '<b class="pg-sns-label">SNS 반응</b>' +
      '<p class="pg-sns-text">\u201C' + esc(r.text) + '\u201D</p>' + ko +
      '<a class="pg-sns-src" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + who +
        '<span class="pg-sns-ext" aria-hidden="true">↗</span></a></div>';
  }

  /* ── 경기 후 브리핑 ──────────────────────────────────────────
     기준은 "이 경기의 승패에 누가 가장 큰 영향을 줬나"다.
     점수만 비교하는 문장("A가 B보다 몇 점 못 넣었다")은 쓰지 않는다.

     쓰는 값
       · 박스스코어(ESPN summary): 득점·리바운드·어시스트·스틸·블록·턴오버·
         야투·3점·자유투·±(코트에 있는 동안 팀 득실 마진)·쿼터별 득점
       · 시즌 평균(data.js 주요 선수): stat("38.8점 · 7.2리바운드"),
         sub("야투 47.6% · 3점 39.8% · 팀 내 1옵션")

     영향력(influence)
       prod      = 득점 + 0.7×어시스트 + 0.3×리바운드 + 스틸 + 0.7×블록 - 턴오버
                   (Hollinger Game Score 에서 이 화면이 받는 항목만 남긴 식)
       gap       = prod - (평균 득점 + 0.7×평균 어시스트 + 0.3×평균 리바운드)
                   → 시즌 평균으로 본 '제 몫' 대비 얼마나 했는지. 보조 근거.
       rel       = ± - 팀 최종 마진
                   → 그 선수가 코트에 있던 동안 팀이 팀 전체보다 얼마나 더 앞섰나
       clutch    = 4쿼터 마지막 5분·연장에서 그 선수가 넣은 점수
       influence = prod + 0.8×clamp(rel, -12, 12) + 1.2×clutch
       cost      = 1.6×max(0, -rel) + 0.4×max(0, -gap)   (진 팀 쪽 부정 영향)

     · 이긴 팀 '캐리한 선수' = influence 최대(20분 이상 출전)
     · 진 팀 '아쉬웠던 선수' = cost 최대(22분 이상)
     ±는 코트에 있던 동안의 팀 득실이라 같은 팀 안에서만 비교한다.

     진 팀 쪽은 코트 마진을 1순위로 본다. 시즌 평균 대비(gap)는 '무엇을 해야 했나'를
     말해 줄 뿐이고, 승패를 가른 건 그가 코트에 있던 동안의 득실 차이다.
     진 팀에서 rel 은 pm + 팀 최종 마진이라, 같은 팀 안에서는 ± 순서와 같다.
     경기별로 상수만큼 밀리므로 rel 에 고정 문턱(-8 등)을 두면 1점 차 경기에서는
     거의 걸리지 않고 20점 차 경기에서는 자동으로 걸린다. 그래서 문턱 대신 점수로 비교한다. */
  function pgShot(v) {
    var m = String(v == null ? "" : v).match(/^(\d+)\s*[-/]\s*(\d+)$/);
    return m ? { m: Number(m[1]), a: Number(m[2]) } : null;
  }
  function pgShotText(s) {
    return s ? s.m + "-" + s.a + "(" + Math.round(s.m / s.a * 100) + "%)" : "";
  }
  function pgPct(made, att) { return att > 0 ? Math.round(made / att * 100) : null; }
  function pgAvg(text, unit) {
    var m = String(text || "").match(new RegExp("(\\d+(?:\\.\\d+)?)\\s*" + unit));
    return m ? Number(m[1]) : null;
  }
  function pgSubPct(sub, label) {
    var m = String(sub || "").match(new RegExp(label + "\\s*(\\d+(?:\\.\\d+)?)\\s*%"));
    return m ? Number(m[1]) : null;
  }
  function pgRole(sub) {
    var m = String(sub || "").match(/팀 내\s*([0-9]+옵션)/);
    return m ? m[1] : "";
  }
  function pgSigned(n) { return (n > 0 ? "+" : "") + n; }
  // 점수(숫자) 뒤 조사. 끝자리 0·3·6·7·8(십·삼·육·칠·팔)만 받침이 있다.
  function pgNumJosa(n, withFinal, withoutFinal) {
    // 0(영)·1(일)·3(삼)·6(육)·7(칠)·8(팔)은 받침이 있고 2(이)·4(사)·5(오)·9(구)는 없다
    var d = String(Math.abs(Number(n) || 0)).slice(-1);
    return /[013678]/.test(d) ? withFinal : withoutFinal;
  }
  function pgNumCopula(n) { return pgNumJosa(n, "이었습니다", "였습니다"); }
  // 숫자 뒤 '으로/로'. 한글로 읽었을 때 0(영)·3(삼)·6(육)만 받침이 있고,
  // 1(일)·7(칠)·8(팔)은 ㄹ로 끝나 '로'를 쓴다(1로·7로·8로).
  function pgNumRo(n) {
    return /[036]/.test(String(Math.abs(Number(n) || 0)).slice(-1)) ? "으로" : "로";
  }
  // 같은 경기에서는 늘 같은 문장이 나오도록 경기 id 로 문장 틀을 고른다(무작위 아님).
  function pgVariant(seed, n) {
    var h = 0, s = String(seed || "");
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003;
    return n > 0 ? h % n : 0;
  }
  // 팀·선수 이름 뒤 조사(받침 유무). 예) 재즈 → 가 / 너기츠 → 가 / 썬더 → 가
  function pgJosa(word, withFinal, withoutFinal) {
    var s = String(word || "");
    var c = s.charCodeAt(s.length - 1);
    var has = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
    return s + (has ? withFinal : withoutFinal);
  }

  /* ── 경기 전 예상 vs 결과 ─────────────────────────────────────
     종료 카드에서 '경기 전에 짚어 둔 것'과 실제 결과를 나란히 보여 준다.
     데이터에 있는 값만 쓴다 — 배당이 없으면 배당 줄을 만들지 않고, 경기 전 기록이
     비어 있으면 그 줄도 건너뛴다. 어느 줄도 만들 수 없으면 블록 자체를 그리지 않는다. */
  function pgNum(v) {
    var m = String(v == null ? "" : v).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    return m && isFinite(Number(m[0])) ? Number(m[0]) : null;
  }
  function pgTeamOf(g, side) {
    var list = g && g.details && Array.isArray(g.details.teams) ? g.details.teams : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].side === side) return list[i];
    return null;
  }
  // 팀 카드의 숫자 하나 — 농구는 ppg·rpg·tp 키, 배구·축구는 nums[{label,value}]
  function pgTeamNum(g, side, key, label) {
    var t = pgTeamOf(g, side);
    if (!t) return null;
    if (key && t[key] != null) return pgNum(t[key]);
    var nums = Array.isArray(t.nums) ? t.nums : [];
    for (var i = 0; i < nums.length; i++) {
      if (String((nums[i] && nums[i].label) || "").replace(/\s+/g, "") === label) return pgNum(nums[i].value);
    }
    return null;
  }
  // 같은 항목의 화면 표기 그대로("1.0골" 등) — 숫자만 다시 만들어 반올림하지 않는다.
  function pgTeamText(g, side, label) {
    var t = pgTeamOf(g, side);
    if (!t) return "";
    var nums = Array.isArray(t.nums) ? t.nums : [];
    for (var i = 0; i < nums.length; i++) {
      if (String((nums[i] && nums[i].label) || "").replace(/\s+/g, "") === label) {
        return String(nums[i].value == null ? "" : nums[i].value);
      }
    }
    return "";
  }
  // 미국식 배당 → 소수 배당
  function pgDecimal(v) {
    var n = Number(v);
    if (v == null || v === "" || !isFinite(n) || n === 0) return null;
    return n > 0 ? n / 100 + 1 : 100 / Math.abs(n) + 1;
  }
  function pgOne(v) { return Math.round(Number(v) * 10) / 10; }
  // 1.06 · 2.8 · 21 처럼 뒤의 불필요한 0을 덜어 낸 배당 표기
  function pgDecText(d) {
    return d.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  }
  // 배당이 있는 경기만: 팀별 소수 배당·내재 확률과 '가장 낮은 배당(우세)' 팀
  function pgOddsOf(g) {
    var ml = g && g.odds && g.odds.moneyline ? g.odds.moneyline : null;
    if (!ml) return null;
    var imp = (g.odds && g.odds.implied) || {};
    var rows = [];
    // 배당 판과 같은 순서(홈 → 무승부 → 원정)로 적는다.
    ["home", "draw", "away"].forEach(function (side) {
      var dec = pgDecimal(ml[side]);
      if (dec == null) return;
      var pct = imp[side] != null ? Number(imp[side]) : pgOne(100 / dec);
      if (!isFinite(pct)) pct = pgOne(100 / dec);
      var name = side === "draw" ? "무승부"
        : (g[side] && g[side].name ? g[side].name : (side === "away" ? "원정" : "홈"));
      rows.push({ side: side, name: name, dec: Math.round(dec * 100) / 100, pct: pgOne(pct) });
    });
    if (!rows.length) return null;
    return { rows: rows, fav: rows.slice().sort(function (a, b) { return a.dec - b.dec; })[0] };
  }

  function pregVsResultHTML(g) {
    if (!g || !g.result || g.result.state !== "final") return "";
    var r = g.result;
    var awayName = g.away && g.away.name ? g.away.name : "원정";
    var homeName = g.home && g.home.name ? g.home.name : "홈";
    var awayScore = pgNum(r.awayScore), homeScore = pgNum(r.homeScore);
    var scored = awayScore != null && homeScore != null;
    var items = [];

    /* 1) 배당 — 경기 전에 누가 우세였는지와 실제 승자를 잇는다. 배당이 없으면 이 줄은 없다. */
    var o = pgOddsOf(g);
    if (o) {
      var list = o.rows.map(function (x) {
        return x.name + " " + pgDecText(x.dec) + "배(" + x.pct + "%)";
      }).join(" · ");
      var lead = "경기 전 배당은 " + list + "로 " + o.fav.name + " 우세였";
      var text;
      if (scored && awayScore === homeScore) {
        text = lead + "지만, 실제로는 " + awayScore + "-" + homeScore + " 무승부로 끝났습니다.";
      } else if (scored) {
        var winSide = awayScore > homeScore ? "away" : "home";
        var winName = winSide === "away" ? awayName : homeName;
        var hi = Math.max(awayScore, homeScore), lo = Math.min(awayScore, homeScore);
        // 배당이 본 우세와 실제 승자가 같으면 '예상대로', 다르면 '반대'로 잇는다.
        var sameAsOdds = o.fav.side !== "draw" && o.fav.side === winSide;
        text = lead + (sameAsOdds ? "고, 실제로도 " : "지만, 실제로는 ") +
          pgJosa(winName, "이", "가") + " " + hi + "-" + lo + pgNumRo(lo) + " 이겼습니다.";
      } else {
        text = lead + "습니다.";
      }
      items.push({ k: "배당", t: text });
    }

    /* 2) 경기 전 관전 포인트·기록 — 실제 결과에서 대조할 수 있는 수치만 잇는다. */
    if (scored) {
      if (g.sport === "basketball") {
        var aPpg = pgTeamNum(g, "away", "ppg"), hPpg = pgTeamNum(g, "home", "ppg");
        if (aPpg != null && hPpg != null) {
          var aAb = (g.away && g.away.abbr) || awayName;
          var hAb = (g.home && g.home.abbr) || homeName;
          items.push({ k: "관전 포인트",
            t: "경기 전 기록의 시즌 평균 득점은 " + awayName + " " + aPpg + "점 · " + homeName + " " + hPpg +
              "점이었고, 이 경기에서는 " + aAb + " " + awayScore + "점 · " + hAb + " " + homeScore + "점이었습니다." });
        }
      } else if (g.sport === "soccer") {
        // 화면에 적힌 표기 그대로("1.1골")를 쓴다 — 숫자로 바꿨다가 1.0이 1이 되지 않게.
        var aGf = pgTeamText(g, "away", "평균득점"), hGf = pgTeamText(g, "home", "평균득점");
        var aGa = pgTeamText(g, "away", "평균실점"), hGa = pgTeamText(g, "home", "평균실점");
        if (aGf && hGf) {
          var sc = "경기 전 기록의 평균 득점은 " + awayName + " " + aGf + " · " + homeName + " " + hGf +
            "이었고, 이 경기는 " + awayName + " " + awayScore + "골 · " + homeName + " " + homeScore + "골이었습니다.";
          if (aGa && hGa) {
            sc += " 평균 실점은 " + awayName + " " + aGa + " · " + homeName + " " + hGa + "이었습니다.";
          }
          items.push({ k: "관전 포인트", t: sc });
        }
      } else if (g.sport === "volleyball") {
        var aPt = pgTeamNum(g, "away", null, "승점"), hPt = pgTeamNum(g, "home", null, "승점");
        if (aPt != null && hPt != null) {
          var sets = r.lines && Array.isArray(r.lines.away) && Array.isArray(r.lines.home)
            ? Math.min(r.lines.away.length, r.lines.home.length) : 0;
          var score = Math.max(awayScore, homeScore) + "-" + Math.min(awayScore, homeScore);
          var scoreRo = score + pgNumRo(Math.min(awayScore, homeScore));
          var setText = sets >= 5 ? "이 경기는 5세트까지 가는 " + scoreRo + " 끝났습니다."
            : (sets > 0 ? "이 경기는 " + sets + "세트 만에 " + scoreRo + " 끝났습니다." : "");
          items.push({ k: "순위표",
            t: "경기 전 승점은 " + awayName + " " + aPt + "점, " + homeName + " " + hPt + "점으로 " +
              Math.abs(aPt - hPt) + "점 차였습니다." + (setText ? " " + setText : "") });
        }
      }
    }

    if (!items.length) return "";
    return '<div class="pg-cmp"><b class="pg-cmp-h">경기 전 예상 vs 결과</b>' +
      '<ul class="pg-cmp-list">' + items.map(function (it) {
        return '<li><span class="pg-cmp-k">' + esc(it.k) + "</span>" +
          '<span class="pg-cmp-t">' + esc(it.t) + "</span></li>";
      }).join("") + "</ul></div>";
  }

  function postgameHTML(g) {
    if (!g || !g.result || g.result.state !== "final") return "";
    if (g.sport === "basketball") return pgBasketballHTML(g);
    if (g.sport === "soccer") return pgSoccerHTML(g);
    return pgPlainHTML(g);
  }

  // 팀 카드의 순위 배지·전적에서 '3위(5승 1패)'를 만든다. 값이 없으면 빈 문자열.
  function rankTextOf(t) {
    if (!t) return "";
    var rank = "";
    (Array.isArray(t.badges) ? t.badges : []).forEach(function (b) {
      var m = String((b && b.text) || "").match(/^리그\s*(\d+)위$/);
      if (m && !rank) rank = m[1] + "위";
    });
    var rec = /^\d+승\s*\d+패$/.test(String(t.record || "")) ? String(t.record).trim() : "";
    if (!rank && !rec) return "";
    return rank + (rec ? "(" + rec + ")" : "");
  }

  /* ── 배구: KOVO 경기 기록지의 선수별 기록으로 '누가 이끌고 누가 묶였는지' ──
     result.players[] 는 tools/fetch_volley.py 가 KOVO 기록지에서 넣는다.
       pt 득점 · at 공격시도 · asn 공격성공 · ap 공격성공률(%) · ep 공격효율(%)
       bk 블로킹 · sv 서브득점 · dg 디그 · rc 리시브성공 · rt 리시브시도 · set 세트성공 · er 범실
     포지션(p): OH 아웃사이드 · OP 아포짓 · MB 미들블로커 · S 세터 · L 리베로 */
  var VOLLEY_POS = { OH: "아웃사이드", OP: "아포짓", MB: "미들블로커", S: "세터", L: "리베로" };

  function volleyPlayersOf(g) {
    var r = g.result || {};
    return Array.isArray(r.players) ? r.players.filter(function (p) { return p && p.n; }) : [];
  }

  // 한 팀 합계(선수 기록을 그대로 더한다). 공격 성공률은 합계에서 다시 계산한다.
  function volleyTeamAgg(ps, side) {
    var a = { at: 0, asn: 0, pt: 0, bk: 0, sv: 0, dg: 0, er: 0, list: [] };
    ps.forEach(function (p) {
      if (p.s !== side) return;
      a.list.push(p);
      a.at += toNum(p.at); a.asn += toNum(p.asn); a.pt += toNum(p.pt);
      a.bk += toNum(p.bk); a.sv += toNum(p.sv); a.dg += toNum(p.dg); a.er += toNum(p.er);
    });
    a.ap = a.at ? a.asn / a.at * 100 : null;
    return a;
  }

  function volleyPct(v) { return v == null ? "—" : (Math.round(v * 10) / 10) + "%"; }

  // 이긴 팀에서 이끈 선수(득점 1위)와 진 팀에서 아쉬웠던 선수를 실제 기록으로만 고른다.
  //  · 아쉬웠던 선수: ① 아웃사이드·아포짓 중 공격 20시도 이상인데 성공률이 팀 평균보다 2%p 이상 낮은 선수
  //                  ② 없으면 범실 7개 이상으로 가장 많은 선수. 리베로·세터는 공격이 아니라 이 기준에서 뺀다.
  function volleyPick(g) {
    var ps = volleyPlayersOf(g);
    if (!ps.length) return null;
    var away = Number(g.result.awayScore), home = Number(g.result.homeScore);
    if (!isFinite(away) || !isFinite(home) || away === home) return null;
    var win = away > home ? "away" : "home";
    var lose = win === "away" ? "home" : "away";
    var wa = volleyTeamAgg(ps, win), la = volleyTeamAgg(ps, lose);
    var carry = wa.list.slice().sort(function (x, y) {
      return (toNum(y.pt) - toNum(x.pt)) || (toNum(y.ap) - toNum(x.ap));
    })[0] || null;
    var low = null, lowWhy = "";
    if (la.ap != null) {
      low = la.list.filter(function (p) {
        return (p.p === "OH" || p.p === "OP") && toNum(p.at) >= 20 && toNum(p.ap) <= la.ap - 2;
      }).sort(function (x, y) { return toNum(x.ap) - toNum(y.ap); })[0] || null;
      if (low) lowWhy = "attack";
    }
    if (!low) {
      low = la.list.filter(function (p) { return toNum(p.er) >= 7; })
        .sort(function (x, y) { return toNum(y.er) - toNum(x.er); })[0] || null;
      if (low) lowWhy = "errors";
    }
    return { win: win, lose: lose, carry: carry, low: low, lowWhy: lowWhy, wa: wa, la: la };
  }

  // 한 줄 결론(농구·축구와 같은 틀): 근거를 괄호가 아니라 문장 안에 붙인다.
  function volleyVerdictText(g, pick) {
    if (!pick || !pick.carry) return "";
    var c = pick.carry, out = [];
    var att = toNum(c.at);
    out.push(pgJosa(g[pick.win].name, "은", "는") + " " + c.n + "의 " +
      pgTailRo(toNum(c.pt) + "득점" + (att ? "·공격 성공률 " + volleyPct(c.ap) : "")) + " 이겼습니다");
    var l = pick.low;
    if (l) {
      var loseName = pgJosa(g[pick.lose].name, "은", "는");
      if (pick.lowWhy === "attack") {
        out.push(loseName + " " + l.n + "의 공격이 " + toNum(l.at) + "시도 " + toNum(l.asn) + "성공 " +
          volleyPct(l.ap) + "에 그쳤습니다");
      } else {
        out.push(loseName + " " + l.n + "의 범실 " + toNum(l.er) + "개로 흐름이 끊겼습니다");
      }
    }
    return out.join(". ") + ".";
  }

  // 경기의 승부처: 팀 합계에서 벌어진 항목만
  function volleyWhyText(g, pick) {
    if (!pick) return "";
    var w = pick.wa, l = pick.la, wn = g[pick.win].name, ln = g[pick.lose].name;
    var facts = [];
    if (w.ap != null && l.ap != null && Math.abs(w.ap - l.ap) >= 1.5) {
      var better = w.ap > l.ap ? wn : ln, worse = w.ap > l.ap ? ln : wn;
      var bv = Math.max(w.ap, l.ap), wv = Math.min(w.ap, l.ap);
      facts.push(pgJosa(better, "은", "는") + " 공격 성공률 " + volleyPct(bv) + "로 " + worse + "(" + volleyPct(wv) + ")보다 앞섰습니다.");
    }
    if (w.bk !== l.bk) {
      facts.push("블로킹은 " + Math.max(w.bk, l.bk) + "-" + Math.min(w.bk, l.bk) + "로 " +
        pgJosa(w.bk > l.bk ? wn : ln, "이", "가") + " 우위였습니다.");
    }
    if (w.sv !== l.sv) {
      facts.push("서브 득점은 " + w.sv + "-" + l.sv + pgNumCopula(Math.min(w.sv, l.sv)) + ".");
    }
    if (w.er !== l.er) {
      facts.push("범실은 " + wn + " " + w.er + "개, " + ln + " " + l.er + "개였습니다.");
    }
    return facts.slice(0, 3).join(" ");
  }

  // 접어 두는 선수 표: 팀별 득점 상위 8명
  function volleyTableHTML(g) {
    var ps = volleyPlayersOf(g);
    if (!ps.length) return "";
    var html = "";
    ["home", "away"].forEach(function (side) {
      var rows = ps.filter(function (p) { return p.s === side; })
        .sort(function (a, b) { return (toNum(b.pt) - toNum(a.pt)) || (toNum(b.at) - toNum(a.at)); })
        .slice(0, 8);
      if (!rows.length) return;
      var name = (g[side] && g[side].name) || side;
      html += '<div class="lb-team-box"><div class="lb-team-h">' +
        '<span class="lbt-side ' + side + '">' + (side === "away" ? "원정" : "홈") + "</span>" +
        "<b>" + esc(name) + "</b></div>" +
        '<table class="pg-pl pg-pl-vb"><thead><tr><th scope="col" class="c-nm">선수</th>' +
        '<th scope="col">득점</th><th scope="col">공격</th><th scope="col">성공률</th>' +
        '<th scope="col">블록·서브</th><th scope="col">범실</th></tr></thead><tbody>' +
        rows.map(function (p) {
          return '<tr><th scope="row" class="c-nm">' + esc(p.n) +
            '<i class="c-pos">' + esc(p.p || "") + "</i></th>" +
            '<td class="c-g">' + esc(dash(p.pt)) + "</td>" +
            "<td>" + esc(dash(p.asn)) + "/" + esc(dash(p.at)) + "</td>" +
            "<td>" + esc(volleyPct(toNum(p.ap))) + "</td>" +
            "<td>" + esc(dash(p.bk)) + "·" + esc(dash(p.sv)) + "</td>" +
            "<td>" + esc(dash(p.er)) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    });
    return html ? html + '<p class="pg-pl-note">공격은 성공/시도, 블록·서브는 개수입니다.</p>' : "";
  }

  // 농구·축구가 아닌 종목(배구 등): 결과와 세트 흐름만. 선수 기록이 없으면 개인 평가는 쓰지 않는다.
  function pgPlainHTML(g) {
    if (g.result.awayScore == null || g.result.homeScore == null) return "";
    var finalAway = Number(g.result.awayScore), finalHome = Number(g.result.homeScore);
    if (!isFinite(finalAway) || !isFinite(finalHome)) return "";
    var unit = g.sport === "volleyball" ? "세트" : "점";
    var line;
    if (finalAway === finalHome) {
      line = "양 팀이 " + finalAway + "대 " + finalHome + "으로 비겼습니다.";
    } else {
      var w = finalAway > finalHome ? g.away : g.home;
      line = pgJosa(w.name, "이", "가") + " " + Math.abs(finalAway - finalHome) + unit + " 차로 이겼습니다.";
    }
    var flow = "";
    var ls = g.result.lines;
    if (ls && ls.away && ls.home && ls.away.length) {
      var parts = [];
      for (var i = 0; i < Math.min(ls.away.length, ls.home.length); i++) {
        parts.push((i + 1) + (g.sport === "volleyball" ? "세트 " : "Q ") + ls.home[i] + "-" + ls.away[i]);
      }
      if (parts.length) flow = " 세트 흐름은 " + parts.join(", ") + "입니다.";
    }
    var vPick = g.sport === "volleyball" ? volleyPick(g) : null;
    var vVerdict = vPick ? volleyVerdictText(g, vPick) : "";
    var vWhy = vPick ? volleyWhyText(g, vPick) : "";
    var vTable = vPick ? volleyTableHTML(g) : "";
    var note = vPick
      ? "선수 기록은 KOVO 경기 기록지(공격·블로킹·서브·리시브·디그·세트·범실)에서 가져옵니다. 득점은 포지션별 공격 부담이 달라 아웃사이드·아포짓 위주로 읽고, 리베로·세터는 이 평가에서 뺍니다."
      : (g.sport === "volleyball"
        ? "KOVO 경기 기록지를 아직 받지 못했습니다. 기록지가 열리면 선수별 활약이 표시됩니다."
        : "이 경기의 선수별 기록이 연결되지 않아 개인 활약 평가는 표시하지 않습니다.");
    // 배구는 세트 스코어·세트별 점수까지만 공개된다. 그 값에서 바로 나오는 합계 득점과
    // 지금 순위표 이상은 만들지 않는다.
    var extra = "";
    if (g.sport === "volleyball") {
      var awayName = g.away ? g.away.name : "원정";
      var homeName = g.home ? g.home.name : "홈";
      var la = ls && Array.isArray(ls.away) ? ls.away : [];
      var lh = ls && Array.isArray(ls.home) ? ls.home : [];
      var totA = 0, totH = 0, hasTot = la.length > 0 && la.length === lh.length;
      for (var t = 0; hasTot && t < la.length; t++) {
        var pa = toNum(la[t]), ph = toNum(lh[t]);
        if (!isFinite(pa) || !isFinite(ph)) { hasTot = false; break; }
        totA += pa; totH += ph;
      }
      if (hasTot) {
        extra += "세트 합계 득점은 " + awayName + " " + totA + "-" + totH + " " + homeName + "입니다.";
      }
      var ra = rankTextOf(g.away), rh = rankTextOf(g.home);
      if (ra && rh) {
        extra += (extra ? " " : "") + "지금 순위표로는 " + awayName + " " + ra + ", " + homeName + " " + rh + "입니다.";
      }
    }
    return '<section class="postgame"><div class="postgame-head"><b>경기 후 브리핑</b><span>' +
      (vVerdict ? "승패 원인 · 활약" : "결과 요약") + "</span></div>" +
      '<p class="pg-game-line">' + esc(line + flow) + "</p>" +
      (vVerdict ? '<p class="pg-verdict">' + esc(vVerdict) + "</p>" : "") +
      (vWhy ? '<div class="pg-why"><b>경기의 승부처</b><p>' + esc(vWhy) + "</p></div>" : "") +
      (extra ? '<p class="pg-game-line">' + esc(extra) + "</p>" : "") +
      pregVsResultHTML(g) +
      (vTable ? pgMoreHTML("선수 기록", vTable) : "") +
      '<p class="postgame-note">' + esc(note) + "</p></section>";
  }

  /* ── 농구: 흐름 + 승패 원인 + 영향력 1위/최악 + 팀 지표 ── */
  function pgBasketballLiteHTML(g, entry) {
    /* ESPN 박스스코어를 못 받았을 때의 결과 요약.
       data.js 의 result(점수·쿼터·상위 선수 기록)만으로 쓰고, 없는 값은 비운다. */
    var r = g.result || {};
    var awayPts = toNum(r.awayScore), homePts = toNum(r.homeScore);
    var hasScore = isFinite(awayPts) && isFinite(homePts);
    var winSide = hasScore ? (awayPts > homePts ? "away" : (homePts > awayPts ? "home" : null)) : null;
    var line = "";
    if (hasScore) {
      line = winSide
        ? pgJosa(g[winSide].name, "이", "가") + " " + Math.max(awayPts, homePts) + "-" +
          Math.min(awayPts, homePts) + "로 이겼습니다."
        : awayPts + "-" + homePts + "로 비겼습니다.";
    }
    var top = Array.isArray(r.top) ? r.top : [];
    // 카드 본문에 이미 '주요 선수 기록' 목록이 있으니, 여기서는 득점 1위 한 줄만 더한다.
    var lead = "";
    if (top.length && top[0] && top[0].name) {
      var t0 = top[0];
      var lb = [toNum(t0.pts) + "점"];
      if (toNum(t0.reb)) lb.push(toNum(t0.reb) + "리바운드");
      if (toNum(t0.ast)) lb.push(toNum(t0.ast) + "어시스트");
      lead = "이 경기 득점 1위는 " + t0.name + "(" + lb.join(" · ") + ")입니다.";
    }
    var note = (entry && entry.err)
      ? "실시간 박스스코어를 받지 못해 자동 갱신 때 저장한 기록으로 보여 줍니다."
      : "실시간 박스스코어를 불러오는 중이라 자동 갱신 때 저장한 기록으로 먼저 보여 줍니다.";
    return '<section class="postgame"><div class="postgame-head"><b>경기 후 브리핑</b><span>결과 요약</span></div>' +
      (line ? '<p class="pg-game-line">' + esc(line) + "</p>" : "") +
      (lead ? '<p class="pg-game-line">' + esc(lead) + "</p>" : "") +
      pregVsResultHTML(g) +
      '<p class="postgame-note">' + esc(note) + "</p></section>";
  }

  function pgBasketballHTML(g) {
    var entry = summaryEntry(g);
    var boxes = entry && entry.data && Array.isArray(entry.data.box) ? entry.data.box : [];
    if (!boxes.length) {
      // ESPN 박스스코어(브라우저에서 직접 받는 요청)가 안 오거나 실패하면 예전에는
      // '최종 선수 기록을 불러오는 중입니다.'만 남아 카드가 빈 채로 굳었다.
      // 자동 갱신 때 data.js 에 저장한 결과(result.top·쿼터 점수)로 바로 채운다.
      return pgBasketballLiteHTML(g, entry);
    }

    var r = g.result;
    var awayPts = toNum(r.awayScore), homePts = toNum(r.homeScore);
    var winSide = awayPts > homePts ? "away" : (homePts > awayPts ? "home" : null);
    var margin = Math.abs(awayPts - homePts);
    var winTeam = winSide ? g[winSide] : null;
    var loseTeam = winSide ? g[winSide === "away" ? "home" : "away"] : null;

    // ESPN 약어가 우리 표기와 다른 팀이 있다(뉴욕 NY, 골든스테이트 GS 등). 약어가 안 맞으면 순서로 찾는다.
    var ABBR_ALIAS = { NY: "NYK", GS: "GSW", SA: "SAS", NO: "NOP", WSH: "WAS", PHO: "PHX", UTAH: "UTA" };
    function resolveTeam(teamBox, idx) {
      var list = (g.details && Array.isArray(g.details.teams) ? g.details.teams : []);
      var a = String((teamBox && teamBox.abbr) || "").toUpperCase();
      if (ABBR_ALIAS[a]) a = ABBR_ALIAS[a];
      var byAbbr = list.filter(function (t) { return String(t.abbr || "").toUpperCase() === a; })[0];
      if (byAbbr) return byAbbr;
      var side = idx === 0 ? g.away : (idx === 1 ? g.home : null);
      var sideAbbr = String((side && side.abbr) || "").toUpperCase();
      if (!sideAbbr) return null;
      return list.filter(function (t) { return String(t.abbr || "").toUpperCase() === sideAbbr; })[0] || null;
    }

    var sides = boxes.map(function (b, i) {
      var t = resolveTeam(b, i);
      return t && (t.side === "away" || t.side === "home") ? t.side : (i === 0 ? "away" : "home");
    });
    var boxOf = {};   // side → 그 팀 박스(팀 지표 포함)
    boxes.forEach(function (b, i) { boxOf[sides[i]] = b; });

    function statNum(side, key) {
      var b = boxOf[side];
      var v = b && b.stats ? b.stats[key] : null;
      var n = Number(String(v == null ? "" : v).trim());
      return isFinite(n) ? n : null;
    }

    /* ── 후보: 코트에 1분이라도 뛴 모든 선수(주요 선수 목록에 없는 선수도 포함) ── */
    var cands = [];
    boxes.forEach(function (teamBox, idx) {
      var team = resolveTeam(teamBox, idx);
      var season = team && Array.isArray(team.players) ? team.players : [];
      var side = sides[idx];
      var tm = winSide ? (side === winSide ? margin : -margin) : 0;
      (teamBox.rows || []).forEach(function (p) {
        var min = toNum(p.min);
        if (min < 1) return;
        var pts = toNum(p.pts);
        if (pts < 0) return;
        var nameKey = String(p.name || "").trim().toLowerCase();
        var sp = null;
        for (var i = 0; i < season.length; i++) {
          if (String(season[i].name || "").trim().toLowerCase() === nameKey) { sp = season[i]; break; }
        }
        var fg = pgShot(p.fg), tp = pgShot(p.three), ft = pgShot(p.ft);
        var reb = Math.max(0, toNum(p.reb)), ast = Math.max(0, toNum(p.ast));
        var stl = Math.max(0, toNum(p.stl)), blk = Math.max(0, toNum(p.blk)), tov = Math.max(0, toNum(p.turnovers));
        var pmText = String(p.pm == null ? "" : p.pm).trim();
        var pm = /^[-+]?\d+$/.test(pmText) ? Number(pmText) : null;
        var avgPts = sp ? pgAvg(sp.stat, "점") : null;
        var avgReb = sp ? pgAvg(sp.stat, "리바운드") : null;
        var avgAst = sp ? pgAvg(sp.stat, "어시스트") : null;
        var avgFg = sp ? pgSubPct(sp.sub, "야투") : null;
        var prod = pts + 0.7 * ast + 0.3 * reb + stl + 0.7 * blk - tov;
        var expProd = avgPts == null ? null : avgPts + 0.7 * (avgAst || 0) + 0.3 * (avgReb || 0);
        var clutch = (entry.data.clutch && entry.data.clutch[String(p.id)]) || 0;
        var rel = pm == null ? null : pm - tm;
        cands.push({
          name: p.name, photo: p.photo || photoOf(g, p.name), id: String(p.id || ""),
          team: teamBox.name || teamBox.abbr, side: side, teamMargin: tm,
          isWin: !!winSide && side === winSide,
          min: min, pts: pts, reb: reb, ast: ast, stl: stl, blk: blk, tov: tov,
          fg: fg, tp: tp, ft: ft, fgPct: fg ? pgPct(fg.m, fg.a) : null,
          pm: pm, clutch: clutch, rel: rel,
          avgPts: avgPts, avgReb: avgReb, avgAst: avgAst, avgFg: avgFg,
          role: sp ? pgRole(sp.sub) : "", seasonStat: sp ? sp.stat : "",
          prod: prod, expProd: expProd, gap: expProd == null ? null : prod - expProd
        });
      });
    });

    if (!cands.length) {
      return '<section class="postgame"><div class="postgame-head"><b>경기 후 브리핑</b></div>' +
        pregVsResultHTML(g) +
        '<p class="postgame-note">선수 기록은 받았지만 비교할 시즌 평균이 없어 개인 평가를 만들지 못했습니다.</p></section>';
    }

    // 팀 안에서 ± 최고/최저(15분 이상)를 표시용으로 기억해 둔다
    ["away", "home"].forEach(function (side) {
      var pool = cands.filter(function (p) { return p.side === side && p.pm != null && p.min >= 15; });
      if (!pool.length) return;
      var hi = pool.slice().sort(function (a, b) { return b.pm - a.pm; })[0];
      var lo = pool.slice().sort(function (a, b) { return a.pm - b.pm; })[0];
      hi.pmBest = true;
      lo.pmWorst = true;
    });

    function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
    function influence(p) {
      return p.prod + 0.8 * (p.rel == null ? 0 : clamp(p.rel, -12, 12)) + 1.2 * p.clutch;
    }

    // ① 이긴 팀을 이끈 선수: 영향력 최대
    var carryPool = cands.filter(function (p) { return p.isWin && p.min >= 20; });
    if (!carryPool.length) carryPool = cands.filter(function (p) { return p.isWin; });
    var carry = carryPool.slice().sort(function (a, b) { return influence(b) - influence(a); })[0] || null;

    // ② 진 팀에서 가장 아쉬웠던 선수 — 코트 마진이 1순위, 시즌 평균은 보조.
    //    ① ±(rel)로 팀보다 확실히 더 밀린 선수 → ② 마진이 고만고만하면 시즌 평균 대비로 못한 선수
    //    → ③ 22분 이상 뛰고도 생산이 아주 얇은 선수 순으로 찾는다. 셋 다 없으면 비워 둔다.
    //    가중치 1.6 : 0.4 — ± 2점 차이를 시즌 평균 8점 차이와 같은 무게로 본다.
    function lowCost(p) {
      return 1.6 * Math.max(0, -(p.rel == null ? 0 : p.rel)) + 0.4 * Math.max(0, -(p.gap == null ? 0 : p.gap));
    }
    var lowPool = cands.filter(function (p) { return !p.isWin && p.min >= 22; });
    var low = null;
    // ① 코트 마진: 점수 4 이상(±로 2.5점 이상 더 밀린 선수)일 때만 마진을 근거로 삼는다
    var byCost = lowPool.filter(function (p) { return p.rel != null; })
      .sort(function (a, b) {
        var d = lowCost(b) - lowCost(a);
        if (d) return d;
        return (a.gap == null ? 0 : a.gap) - (b.gap == null ? 0 : b.gap);
      });
    if (byCost.length && lowCost(byCost[0]) >= 4) {
      low = byCost[0];
      var rTerm = 1.6 * Math.max(0, -(low.rel || 0));
      var gTerm = 0.4 * Math.max(0, -(low.gap == null ? 0 : low.gap));
      low.kind = rTerm >= gTerm ? "pm" : "gap";
    }
    // ② 마진이 고만고만한 경기: 시즌 평균 대비 뚜렷하게 못한 선수
    if (!low) {
      var byGap = lowPool.filter(function (p) { return p.gap != null && p.gap <= -4; })
        .sort(function (a, b) { return lowCost(b) - lowCost(a); });
      if (byGap.length) { low = byGap[0]; low.kind = "gap"; }
    }
    // ③ 22분 이상 뛰고도 생산이 아주 얇은 선수
    if (!low) {
      var byThin = lowPool.filter(function (p) { return p.prod <= 10; })
        .sort(function (a, b) { return a.prod - b.prod; });
      if (byThin.length) { low = byThin[0]; low.kind = "thin"; }
    }

    // 화면 맨 위 한 줄: 이 경기의 승패를 누가 갈랐는지.
    // 진 팀 쪽 근거는 코트 마진(±)을 앞세우고, 시즌 평균은 그 뒤에 붙인다.
    // 같은 문장 틀이 매 경기 반복되지 않도록 경기 id 로 틀을 고른다.
    function verdictLine(c, l) {
      var bits = [];
      var v = pgVariant(g.id, 2);
      if (c) {
        // 그 선수를 '왜' 캐리로 뽑았는지가 한눈에 보이는 근거를 고른다
        var cHow;
        if (c.pts >= 10 && c.reb >= 10 && c.ast >= 10) {
          cHow = "트리플더블 " + c.pts + "점·" + c.reb + "리바운드·" + c.ast + "어시스트";
        } else if (c.pts >= 25) {
          cHow = c.pts + "점";
        } else if (c.ast >= 8) {
          cHow = c.pts + "점·" + c.ast + "어시스트";
        } else if (c.reb >= 12) {
          cHow = c.pts + "점·" + c.reb + "리바운드";
        } else if (c.pts >= 18) {
          cHow = c.pts + "점";
        } else if (c.clutch >= 5) {
          cHow = "4쿼터 " + c.clutch + "점";
        } else if (c.pts >= 15 && c.reb >= 8) {
          cHow = c.pts + "점·" + c.reb + "리바운드";
        } else if (c.pm != null && c.pm > 0) {
          cHow = "코트 마진 " + pgSigned(c.pm);
        } else {
          cHow = c.pts + "점";
        }
        bits.push(v === 0
          ? pgJosa(winTeam.name, "은", "는") + " " + c.name + "의 " + pgTailRo(cHow) + " 이겼습니다"
          : c.name + "의 " + pgTailJosa(cHow, "이", "가") + " " + winTeam.name + " 승리를 갈랐습니다");
      }
      if (l) {
        var loseName = pgJosa(loseTeam.name, "은", "는");
        var lead = (l.kind === "pm" && l.pm != null && l.rel != null && l.rel < 0);
        if (lead) {
          // 코트 마진이 근거일 때: 팀 전체 마진보다 그가 뛴 시간이 얼마나 더 밀렸는지
          if (v === 0) {
            bits.push(loseName + " " + l.name + "의 " + l.min + "분 동안 팀 전체 마진보다 " + Math.abs(l.rel) + "점 더 밀렸습니다");
          } else {
            bits.push(loseName + " " + l.name + "의 코트 마진이 팀 전체보다 " + Math.abs(l.rel) + "점 더 나빴습니다");
          }
        } else if (l.kind === "gap" && l.avgPts != null) {
          bits.push(loseName + " 시즌 평균 " + l.avgPts.toFixed(1) + "점을 넣던 " + l.name + "의 득점이 " + l.pts + "점에 그친 경기였습니다");
        } else if (l.kind === "thin") {
          bits.push(loseName + " " + l.name + "의 " + l.min + "분 동안 " + l.pts + "점에 그쳤습니다");
        } else if (l.pm != null) {
          bits.push(loseName + " " + l.name + "의 코트 마진 " + pgSigned(l.pm) + "로 흔들렸습니다");
        } else {
          bits.push(loseName + " " + l.name + "의 " + l.pts + "점에 그쳤습니다");
        }
      }
      return bits.length ? bits.join(". ") + "." : "";
    }

    function statLine(p) {
      var bits = [p.pts + "점"];
      if (p.reb > 0) bits.push(p.reb + "리바운드");
      if (p.ast > 0) bits.push(p.ast + "어시스트");
      return bits.join("·");
    }

    // 캐리한 선수 설명: 이 경기에서 한 일 → 시즌 평균과 견주기 → 코트 마진 → 클러치.
    // 숫자는 근거로 남기되 한 문장에 몰아넣지 않고, 데이터에 없는 평가는 쓰지 않는다.
    function carryNote(p) {
      if (!p) return "이긴 팀 선수 기록을 확인하지 못했습니다.";
      var out = [];
      var bestPts = 0;
      cands.forEach(function (q) { if (q.side === p.side && q.pts > bestPts) bestPts = q.pts; });
      if (p.pts >= 10 && p.reb >= 10 && p.ast >= 10) {
        out.push("트리플더블(" + p.pts + "점·" + p.reb + "리바운드·" + p.ast + "어시스트)로 경기를 쥐었습니다.");
      } else if (p.pts >= 25) {
        out.push(p.pts + "점을 넣으며 팀 공격을 이끌었습니다.");
      } else if (p.ast >= 9) {
        out.push(p.pts + "점·" + p.ast + "어시스트로 동료 득점까지 만들었습니다.");
      } else if (p.reb >= 12) {
        out.push(p.pts + "점·" + p.reb + "리바운드로 골밑을 지켰습니다.");
      } else if (p.pts >= 15) {
        out.push(statLine(p) + "를 올렸습니다.");
      } else {
        out.push(p.pts + "점" + (p.reb > 0 ? "·" + p.reb + "리바운드" : "") + "로 제 몫을 했습니다.");
      }
      if (p.avgPts != null) {
        if (p.gap != null && p.gap >= 3) {
          out.push("시즌 평균 " + p.avgPts.toFixed(1) + "점을 웃도는 하루였습니다.");
        } else if (p.gap != null && p.gap <= -4) {
          out.push("시즌 평균 " + p.avgPts.toFixed(1) + "점에는 못 미쳤습니다." +
            (p.pts >= bestPts ? " 그래도 팀에서 가장 많은 득점이었습니다." : ""));
        } else {
          out.push("시즌 평균 " + p.avgPts.toFixed(1) + "점과 맞먹는 몫이었습니다.");
        }
      }
      if (p.pm != null && p.pm > 0) {
        out.push("그가 코트에 있던 " + p.min + "분 동안 팀은 " + p.pm + "점 차로 앞섰습니다" +
          (p.pmBest ? ". 팀에서 가장 좋은 ±였습니다." : "."));
      }
      if (p.clutch >= 5) {
        out.push("4쿼터 마지막 5분에 " + p.clutch + "점을 넣으며 승부를 닫았습니다.");
      }
      return out.join(" ");
    }

    // 아쉬웠던 선수 설명: 왜 뽑혔는지(kind)에 따라 첫 문장을 바꾼다.
    //  · pm   — 코트 마진이 근거. 그가 뛴 시간에 팀이 얼마나 더 밀렸는지부터.
    //  · gap  — 시즌 평균 대비가 근거. 평소 몇 점을 넣던 선수인지와 이 경기 기록을 나란히.
    //  · thin — 22분 이상 뛰고도 생산이 얇았다는 것부터.
    // 데이터에 없는 형용은 쓰지 않고, 실제 값(득점·야투·턴오버·±)만 재료로 쓴다.
    function lowNote(p) {
      if (!p) return "이 경기 진 팀에서 눈에 띄게 밀린 선수는 없었습니다.";
      var out = [];
      var rec = statLine(p) + (p.fg ? ", 야투 " + pgShotText(p.fg) : "");
      var season = p.avgPts != null
        ? ("시즌 평균 " + p.avgPts.toFixed(1) + "점" + (p.role ? "(팀 내 " + p.role + ")" : ""))
        : "";
      var saidSeason = false;
      if (p.kind === "pm" && p.pm != null && p.rel != null) {
        out.push("그가 코트에 있던 " + p.min + "분 동안 팀은 " + Math.abs(p.pm) + "점 차로 밀렸습니다.");
        if (p.rel < 0) {
          out.push("경기 전체로는 " + Math.abs(p.teamMargin) + "점 차였으니, 그가 뛴 시간대가 " +
            Math.abs(p.rel) + "점 더 나빴습니다.");
        }
      } else if (p.kind === "gap" && p.avgPts != null) {
        out.push(season + "을 넣던 선수가 이 경기에서는 " + rec + "였습니다.");
        saidSeason = true;
      } else if (p.kind === "thin") {
        out.push(p.min + "분을 뛰고도 " + rec + "에 그쳤습니다.");
      } else {
        out.push("이 경기 " + rec + "였습니다.");
      }
      if (p.kind === "pm") {
        // 마진이 근거일 때도, 시즌 평균이나 이 경기 기록을 한 줄 붙여 판단할 거리를 남긴다
        if (p.avgPts != null) {
          if (p.gap != null && p.gap <= -4) {
            out.push(season + "에는 못 미쳤습니다" +
              (p.avgPts - p.pts >= 3 ? "(득점만 " + (p.avgPts - p.pts).toFixed(1) + "점 적음)." : "."));
          } else if (p.gap != null && p.gap >= 3) {
            out.push("개인 기록은 오히려 평소(" + p.avgPts.toFixed(1) + "점)보다 나았습니다.");
          } else {
            out.push("시즌 평균 " + p.avgPts.toFixed(1) + "점과 비슷한 기록이었습니다.");
          }
        } else {
          out.push("이날 " + statLine(p) + "를 기록했습니다.");
        }
        saidSeason = true;
      }
      if (!saidSeason && p.avgPts != null) {
        if (p.gap != null && p.gap <= -4) {
          out.push(season + "에는 못 미쳤습니다" +
            (p.avgPts - p.pts >= 3 ? "(득점만 " + (p.avgPts - p.pts).toFixed(1) + "점 적음)." : "."));
        } else if (p.gap != null && p.gap >= 3) {
          out.push("개인 기록은 오히려 평소(" + p.avgPts.toFixed(1) + "점)보다 나았습니다.");
        }
      }
      if (p.fg && p.avgFg != null && p.fg.a >= 8 && p.avgFg - p.fgPct >= 8) {
        out.push("야투 성공률은 시즌 " + p.avgFg + "%에서 " + p.fgPct + "%로 떨어졌습니다.");
      } else if (p.tov >= 4) {
        out.push("턴오버 " + p.tov + "개로 공격 기회를 잃었습니다.");
      }
      return out.slice(0, 4).join(" ");
    }

    function chipsFor(p, under) {
      var out = [statLine(p)];
      if (p.fg) out.push("야투 " + pgShotText(p.fg));
      if (p.tp && p.tp.a >= 3) out.push("3점 " + pgShotText(p.tp));
      if (under) {
        if (p.tov >= 3) out.push("턴오버 " + p.tov + "개");
      } else if (p.stl + p.blk >= 3) {
        out.push(p.stl > 0 && p.blk > 0 ? "스틸 " + p.stl + "·블록 " + p.blk : (p.stl > 0 ? "스틸 " + p.stl : "블록 " + p.blk));
      }
      if (!under && p.clutch > 0) out.push("클러치 " + p.clutch + "점");
      if (p.avgPts != null) out.push("시즌 평균 " + p.avgPts.toFixed(1) + "점");
      return out;
    }

    function highlightHTML(p, type, title) {
      if (!p) {
        return '<article class="pg-highlight quiet"><b>' + title + '</b><p>' +
          esc(type === "down" ? lowNote(null) : "이긴 팀 선수 기록을 확인하지 못했습니다.") + "</p></article>";
      }
      var under = type === "down";
      var chips = chipsFor(p, under).map(function (x) { return "<span>" + esc(x) + "</span>"; }).join("");
      if (p.pm != null) {
        chips += '<span class="pg-pm ' + (p.pm > 0 ? "up" : (p.pm < 0 ? "down" : "zero")) + '">± ' +
          esc(pgSigned(p.pm)) + "</span>";
      }
      var body = under ? lowNote(p) : carryNote(p);
      return '<article class="pg-highlight ' + type + '"><div class="pg-line"><b>' + title + '</b><span class="pg-tag ' + type + '">' +
        esc(p.team) + '</span></div>' +
        '<strong class="pg-name">' + faceHTML(p.name, p.photo) + esc(p.name) + '</strong><p>' + esc(body) + "</p>" +
        '<div class="pg-facts">' + chips + "</div>" +
        "<small>" + esc(String(p.min)) + "분 출전</small>" + snsReactionHTML(g.id, p.name) + "</article>";
    }

    /* ── 흐름: 결과 + 리드를 뒤집은 구간 ── */
    var flowSentences = [];
    if (!winSide) {
      flowSentences.push("양 팀이 " + awayPts + "-" + homePts + "로 비겼습니다.");
    } else {
      flowSentences.push(pgJosa(winTeam.name, "이", "가") + " " + Math.max(awayPts, homePts) + "-" +
        Math.min(awayPts, homePts) + pgNumRo(Math.min(awayPts, homePts)) + " 이겼습니다.");
    }
    var quarterRows = [];
    var ls = r.lines;
    if (winSide && ls && ls.away && ls.home && ls.away.length) {
      var wArr = winSide === "away" ? ls.away : ls.home;
      var lArr = winSide === "away" ? ls.home : ls.away;
      var wc = 0, lc = 0, big = 0;
      for (var qi = 0; qi < Math.min(wArr.length, lArr.length); qi++) {
        var qw = Number(wArr[qi]), ql = Number(lArr[qi]);
        if (!isFinite(qw) || !isFinite(ql)) continue;
        wc += qw; lc += ql;
        quarterRows.push({ w: qw, l: ql, wc: wc, lc: lc, d: qw - ql });
        if (Math.abs(qw - ql) > Math.abs(quarterRows[big].d)) big = quarterRows.length - 1;
      }
      if (quarterRows.length) {
        var behind = -1;
        for (var bj = 0; bj < quarterRows.length; bj++) if (quarterRows[bj].wc < quarterRows[bj].lc) behind = bj;
        var otGame = quarterRows.length > 4 && /OT/i.test(String(r.detail || ""));
        var beforeOt = quarterRows.length > 4 ? quarterRows[quarterRows.length - 2] : null;
        if (otGame && beforeOt && beforeOt.wc === beforeOt.lc) {
          flowSentences.push((behind + 1) + "Q까지 " + quarterRows[behind].wc + "-" + quarterRows[behind].lc +
            "로 뒤졌지만 4Q에서 " + beforeOt.w + "-" + beforeOt.l + pgNumRo(beforeOt.l) +
            " 따라붙어 연장으로 끌고 갔습니다.");
        } else if (behind >= 0 && behind < quarterRows.length - 1) {
          flowSentences.push((behind + 1) + "Q까지 " + quarterRows[behind].wc + "-" + quarterRows[behind].lc +
            "로 끌려가던 경기를 " + (behind + 2) + "Q에 " + quarterRows[behind + 1].w + "-" + quarterRows[behind + 1].l +
            pgNumRo(quarterRows[behind + 1].l) + " 뒤집었습니다.");
        } else {
          var q1 = quarterRows[0];
          flowSentences.push(q1.w === q1.l
            ? ("1Q를 " + q1.w + "-" + q1.l + "로 맞선 뒤 쿼터가 끝날 때마다 뒤지지 않았습니다.")
            : ("1Q를 " + q1.w + "-" + q1.l + pgNumRo(q1.l) + " 앞선 뒤 쿼터가 끝날 때마다 뒤지지 않았습니다."));
        }
      }
    }
    if (/OT/i.test(String(r.detail || "")) && !flowSentences.some(function (x) { return x.indexOf("연장") >= 0; })) {
      flowSentences.push("연장까지 간 접전이었습니다.");
    }
    if (statNum(winSide || "away", "leadChanges") != null && statNum(winSide || "away", "leadChanges") >= 8) {
      flowSentences.push("리드는 모두 " + statNum(winSide || "away", "leadChanges") + "번 바뀌었습니다.");
    }

    /* ── 승패 원인: 팀 지표에서 이긴 팀 쪽으로 벌어진 항목만 2~3개 ── */
    var causes = [];
    if (winSide && boxOf[winSide] && boxOf[winSide === "away" ? "home" : "away"]) {
      var loseSide = winSide === "away" ? "home" : "away";
      var wName = winTeam.name, lName = loseTeam.name;
      var wS = boxOf[winSide].stats || {}, lS = boxOf[loseSide].stats || {};
      var wFg = pgShot(wS["fieldGoalsMade-fieldGoalsAttempted"]) || { m: 0, a: 0 };
      var lFg = pgShot(lS["fieldGoalsMade-fieldGoalsAttempted"]) || { m: 0, a: 0 };
      var wTp = pgShot(wS["threePointFieldGoalsMade-threePointFieldGoalsAttempted"]) || { m: 0, a: 0 };
      var lTp = pgShot(lS["threePointFieldGoalsMade-threePointFieldGoalsAttempted"]) || { m: 0, a: 0 };
      var wFt = pgShot(wS["freeThrowsMade-freeThrowsAttempted"]) || { m: 0, a: 0 };
      var lFt = pgShot(lS["freeThrowsMade-freeThrowsAttempted"]) || { m: 0, a: 0 };
      var wFgP = statNum(winSide, "fieldGoalPct"), lFgP = statNum(loseSide, "fieldGoalPct");
      var wTpP = statNum(winSide, "threePointFieldGoalPct"), lTpP = statNum(loseSide, "threePointFieldGoalPct");
      var wReb = statNum(winSide, "totalRebounds"), lReb = statNum(loseSide, "totalRebounds");
      var wOreb = statNum(winSide, "offensiveRebounds"), lOreb = statNum(loseSide, "offensiveRebounds");
      var wAst = statNum(winSide, "assists"), lAst = statNum(loseSide, "assists");
      var wTo = statNum(winSide, "turnovers"), lTo = statNum(loseSide, "turnovers");
      var wToPts = statNum(winSide, "turnoverPoints"), lToPts = statNum(loseSide, "turnoverPoints");
      var wPitp = statNum(winSide, "pointsInPaint"), lPitp = statNum(loseSide, "pointsInPaint");
      var wFb = statNum(winSide, "fastBreakPoints"), lFb = statNum(loseSide, "fastBreakPoints");

      // 슈팅: 야투 성공률 차이와 3점으로 얻은 득점 차를 한 항목으로 묶는다
      var fgDiff = (wFgP != null && lFgP != null) ? wFgP - lFgP : 0;
      var tpPts = 3 * (wTp.m - lTp.m);
      if (wFg.a && lFg.a && (fgDiff > 0 || tpPts > 0)) {
        var shoot = "";
        if (fgDiff > 0) {
          shoot += pgJosa(wName, "은", "는") + " 야투 " + wFg.m + "-" + wFg.a + "(" + wFgP + "%), " +
            pgJosa(lName, "은", "는") + " " + lFg.m + "-" + lFg.a + "(" + lFgP + "%)였습니다.";
        }
        if ((wTp.a || lTp.a) && tpPts >= 6) {
          if (shoot) shoot += " 3점은 ";
          else shoot = "3점은 ";
          shoot += wName + " " + wTp.m + "-" + wTp.a + (wTpP != null ? "(" + wTpP + "%)" : "") + ", " +
            lName + " " + lTp.m + "-" + lTp.a + (lTpP != null ? "(" + lTpP + "%)" : "") +
            "로 " + pgJosa(wName, "이", "가") + " " + tpPts + "점 더 넣었습니다";
        }
        if (shoot) causes.push({ strength: Math.max(Math.max(0, fgDiff) * 1.6, Math.max(0, tpPts)), text: shoot.replace(/\.+$/, "") + "." });
      }
      // 턴오버: 개수와 '그로 인한 실점'
      if (wTo != null && lTo != null) {
        var toPtsEdge = (wToPts != null && lToPts != null) ? wToPts - lToPts : 0;
        if (toPtsEdge > 0) {
          var toText = "턴오버는 " + wName + " " + wTo + "개, " + lName + " " + lTo + "개" +
            (wTo > lTo ? "로 더 많았지만" : "였습니다.");
          if (wToPts != null && lToPts != null && toPtsEdge !== 0) {
            toText += " 상대 턴오버에서 얻은 점수는 " + wName + " " + wToPts + "점, " + lName + " " + lToPts + "점이었습니다.";
          }
          causes.push({ strength: Math.max(Math.max(0, lTo - wTo) * 1.2, Math.max(0, toPtsEdge) * 0.9), text: toText });
        }
      }
      // 리바운드(공격 리바운드는 이긴 팀이 더 잡았을 때만 덧붙인다)
      if (wReb != null && lReb != null && (wReb > lReb || (wOreb != null && lOreb != null && wOreb - lOreb >= 3))) {
        var orebGap = (wOreb == null || lOreb == null) ? 0 : wOreb - lOreb;
        var rebText = "리바운드는 " + wName + " " + wReb + "개, " + lName + " " + lReb + "개였습니다.";
        if (wOreb != null && lOreb != null && orebGap > 0) {
          rebText = "리바운드는 " + wName + " " + wReb + "개, " + lName + " " + lReb + "개" +
            (wReb > lReb ? "였고" : "로 밀렸지만") + " 공격 리바운드는 " + wOreb + "-" + lOreb +
            "로 세컨드찬스 기회를 더 가져갔습니다.";
        }
        causes.push({ strength: Math.max(0, wReb - lReb) * 1.1 + Math.max(0, orebGap) * 0.8, text: rebText });
      }
      // 자유투
      if (wFt.a && lFt.a && wFt.m - lFt.m >= 3) {
        causes.push({
          strength: (wFt.m - lFt.m) * 0.9,
          text: "자유투는 " + wName + " " + wFt.m + "-" + wFt.a + ", " + lName + " " + lFt.m + "-" + lFt.a +
            "로 " + pgJosa(wName, "이", "가") + " " + (wFt.m - lFt.m) + "점 더 넣었습니다."
        });
      }
      // 페인트존
      if (wPitp != null && lPitp != null && wPitp - lPitp >= 8) {
        causes.push({
          strength: (wPitp - lPitp) * 0.7,
          text: "페인트존 득점은 " + wName + " " + wPitp + "점, " + lName + " " + lPitp + "점이었습니다."
        });
      }
      // 속공
      if (wFb != null && lFb != null && wFb - lFb >= 6) {
        causes.push({
          strength: (wFb - lFb) * 0.6,
          text: "속공 득점은 " + wName + " " + wFb + "점, " + lName + " " + lFb + "점이었습니다."
        });
      }
      // 어시스트
      if (wAst != null && lAst != null && wAst - lAst >= 6) {
        causes.push({
          strength: (wAst - lAst) * 0.5,
          text: "어시스트는 " + wName + " " + wAst + "개, " + lName + " " + lAst + "개로 " +
            pgJosa(wName, "이", "가") + " 패스로 만든 득점이 더 많았습니다."
        });
      }
    }
    var ranked = causes.slice().sort(function (a, b) { return b.strength - a.strength; });
    var topCauses = ranked.filter(function (c) { return c.strength >= 5; }).slice(0, 3);
    if (topCauses.length < 2) topCauses = ranked.slice(0, Math.min(3, Math.max(2, topCauses.length)));
    var whyText;
    if (topCauses.length) {
      whyText = topCauses.map(function (c) { return c.text; }).join(" ");
    } else if (winSide) {
      whyText = "팀 지표에서 한쪽으로 크게 기울어진 항목이 없었고, " + margin + "점 차 접전이었습니다.";
    } else {
      whyText = "팀 지표에서 승부를 가른 항목을 찾지 못했습니다.";
    }

    /* ── 더 보기: 쿼터 흐름 · 팀 지표 ── */
    var detailBits = [];
    if (quarterRows.length) {
      var bigRow = quarterRows[0];
      quarterRows.forEach(function (q) { if (Math.abs(q.d) > Math.abs(bigRow.d)) bigRow = q; });
      var bigIdx = quarterRows.indexOf(bigRow);
      detailBits.push("가장 크게 갈린 쿼터는 " + (bigIdx + 1) + "Q로 " +
        (bigRow.d > 0 ? pgJosa(winTeam.name, "이", "가") : pgJosa(loseTeam.name, "이", "가")) + " " +
        Math.abs(bigRow.d) + "점 앞섰습니다.");
    }
    var biggest = statNum(winSide || "away", "largestLead");
    if (winSide && biggest != null) {
      detailBits.push("이긴 팀의 최대 리드는 " + biggest + "점이었습니다.");
    }
    var teamStatRows = [];
    if (winSide && boxOf[winSide] && boxOf[winSide === "away" ? "home" : "away"]) {
      var lsid = winSide === "away" ? "home" : "away";
      var wAbbr = String(boxOf[winSide].abbr || ""), lAbbr = String(boxOf[lsid].abbr || "");
      function pair(label, wv, lv) {
        if (wv == null || lv == null || wv === "") return;
        teamStatRows.push('<div class="pg-stat-row"><i>' + esc(label) + "</i><span>" +
          esc(wAbbr + " " + wv + " · " + lAbbr + " " + lv) + "</span></div>");
      }
      var wS2 = boxOf[winSide].stats || {}, lS2 = boxOf[lsid].stats || {};
      function both(key, fmt) {
        var a = wS2[key], b = lS2[key];
        if (a == null || b == null) return;
        pair(fmt.label, fmt.f(a), fmt.f(b));
      }
      both("fieldGoalsMade-fieldGoalsAttempted", { label: "야투", f: function (v) { var s = pgShot(v); return s ? pgShotText(s) : v; } });
      both("threePointFieldGoalsMade-threePointFieldGoalsAttempted", { label: "3점", f: function (v) { var s = pgShot(v); return s ? pgShotText(s) : v; } });
      both("freeThrowsMade-freeThrowsAttempted", { label: "자유투", f: function (v) { var s = pgShot(v); return s ? pgShotText(s) : v; } });
      both("totalRebounds", { label: "리바운드", f: function (v) { return v + "개"; } });
      both("offensiveRebounds", { label: "공격 리바운드", f: function (v) { return v + "개"; } });
      both("assists", { label: "어시스트", f: function (v) { return v + "개"; } });
      both("turnovers", { label: "턴오버", f: function (v) { return v + "개"; } });
      both("turnoverPoints", { label: "턴오버 실점", f: function (v) { return v + "점"; } });
      both("pointsInPaint", { label: "페인트존", f: function (v) { return v + "점"; } });
      both("fastBreakPoints", { label: "속공", f: function (v) { return v + "점"; } });
    }

    var morePieces = "";
    if (detailBits.length) morePieces += "<p>" + esc(detailBits.join(" ")) + "</p>";
    if (teamStatRows.length) {
      morePieces += '<div class="pg-stat-grid" aria-label="팀 지표 비교">' + teamStatRows.join("") + "</div>";
    }

    return '<section class="postgame"><div class="postgame-head"><b>경기 후 브리핑</b><span>승패 원인 · 활약</span></div>' +
      '<p class="pg-game-line">' + esc(flowSentences.join(" ")) + "</p>" +
      (winSide ? '<p class="pg-verdict">' + esc(verdictLine(carry, low)) + "</p>" : "") +
      '<div class="pg-why"><b>경기의 승부처</b><p>' + esc(whyText) + "</p></div>" +
      '<div class="pg-highlights">' + highlightHTML(carry, "up", "캐리한 선수") + highlightHTML(low, "down", "아쉬웠던 선수") + "</div>" +
      pregVsResultHTML(g) +
      (morePieces ? pgMoreHTML("경기 흐름 · 팀 지표", morePieces) : "") +
      '<p class="postgame-note">선수 평가는 시즌 평균과 박스스코어(득점·리바운드·어시스트·야투·턴오버·±)를 바탕으로 한 자동 요약입니다. ±는 그 선수가 코트에 있던 동안의 팀 득실 마진입니다.</p></section>';
  }

  /* ── 축구: 선수 기록(ESPN 로스터) → 개인 활약 ──────────────────────
     ESPN 축구 summary 의 rosters 에는 선수별 경기 기록이 이렇게 온다(대회 공통).
       totalGoals 골 · goalAssists 도움 · totalShots 슈팅 · shotsOnTarget 유효슈팅
       saves 선방 · goalsConceded 실점 · foulsCommitted 파울 · yellowCards/redCards 카드
     패스·태클·평점은 ESPN 이 주지 않으므로 쓰지 않는다(추정 금지). */
  function soccerStat(st, key) {
    var v = st ? st[key] : null;
    if (v == null || v === "") return null;
    var n = Number(String(v).trim());
    return isFinite(n) ? n : null;
  }

  // 기여 점수: 골 4 · 도움 3 · 유효슈팅 1 · 빗나간 슈팅 0.3 · 선방 1.2 · (골키퍼) 실점 -1
  function soccerProd(p) {
    var g = p.g || 0, a = p.a || 0, sog = p.sog || 0, sh = p.sh || 0, sv = p.sv || 0;
    return 4 * g + 3 * a + sog + 0.3 * Math.max(0, sh - sog) + 1.2 * sv - (p.pos === "G" ? (p.ga || 0) : 0);
  }

  // 요약(box)에서 홈·원정 선수 목록과 팀 지표를 꺼내 한 모양으로 만든다.
  function soccerBoard(g, data) {
    var boxes = (data && Array.isArray(data.box)) ? data.box : [];
    if (boxes.length < 2) return null;
    function sideOf(b, i) {
      var ab = String(b.abbr || "").toUpperCase();
      if (g.away && String(g.away.abbr || "").toUpperCase() === ab) return "away";
      if (g.home && String(g.home.abbr || "").toUpperCase() === ab) return "home";
      if (b.side === "away" || b.side === "home") return b.side;
      return i === 0 ? "away" : "home";
    }
    var out = { away: null, home: null };
    boxes.forEach(function (b, i) {
      var side = sideOf(b, i);
      var players = (b.rows || []).map(function (r) {
        var st = r.stats || {};
        var p = {
          name: String(r.name || ""), photo: r.photo || "", pos: String(r.pos || ""),
          starter: !!r.starter,
          g: soccerStat(st, "totalGoals"), a: soccerStat(st, "goalAssists"),
          sh: soccerStat(st, "totalShots"), sog: soccerStat(st, "shotsOnTarget"),
          sv: soccerStat(st, "saves"), ga: soccerStat(st, "goalsConceded"),
          fc: soccerStat(st, "foulsCommitted"), yc: soccerStat(st, "yellowCards"),
          rc: soccerStat(st, "redCards"), og: soccerStat(st, "ownGoals")
        };
        // 선발이거나 무언가 기록이 남은 선수만 '출전'으로 본다(벤치 전원 0 과 구분)
        var marks = [p.g, p.a, p.sh, p.sv, p.fc, p.yc, p.rc, p.og];
        var any = false;
        for (var k = 0; k < marks.length; k++) if (marks[k] != null && marks[k] > 0) any = true;
        p.played = p.starter || any;
        p.prod = soccerProd(p);
        return p;
      }).filter(function (p) { return p.played && p.name; });
      out[side] = {
        name: (g[side] && g[side].name) || b.name || "", abbr: (g[side] && g[side].abbr) || b.abbr || "",
        players: players, stats: b.stats || {}
      };
    });
    if (!out.away || !out.home) return null;
    return out;
  }

  // 이긴 팀에서 이끈 선수 1명 + 진 팀에서 아쉬웠던 선수 1명을 실제 기록으로만 고른다.
  //  · 이끈 선수: 기여 점수 최대(골 > 도움 > 유효슈팅·선방 순으로 자연히 반영)
  //  · 아쉬웠던 선수: ① 슈팅 3개 이상인데 골이 없는 필드 플레이어 ② 선방 4개 이상인데 실점 2 이상인 골키퍼
  //  · 무승부면 양 팀에서 각각 한 명(득점·도움 순)을 고른다.
  function soccerPick(g, board) {
    var away = Number(g.result.awayScore), home = Number(g.result.homeScore);
    var lead = away > home ? "away" : (home > away ? "home" : null);
    var trail = lead === "away" ? "home" : (lead === "home" ? "away" : null);
    function best(side) {
      var list = (board[side].players || []).filter(function (p) { return p.prod > 0; })
        .sort(function (x, y) { return (y.prod - x.prod) || ((y.g || 0) - (x.g || 0)) || ((y.sog || 0) - (x.sog || 0)); });
      return list[0] || null;
    }
    var carry = lead ? best(lead) : null;
    // 골키퍼는 무실점이거나 선방이 아주 많을 때만 '이끈 선수'로 올린다(실점 2 이상이면 필드 플레이어를 본다)
    if (carry && carry.pos === "G" && (carry.ga || 0) > 1 && !((carry.sv || 0) >= 6 && (carry.ga || 0) <= 2)) {
      var alt = (board[lead].players || []).filter(function (p) { return p.pos !== "G" && p.prod > 0; })
        .sort(function (x, y) { return (y.prod - x.prod) || ((y.g || 0) - (x.g || 0)); })[0];
      if (alt && alt.prod >= (carry.sv || 0)) carry = alt;
    }
    var low = null;
    if (trail) {
      var t = board[trail].players || [];
      low = t.filter(function (p) { return p.pos !== "G" && (p.sh || 0) >= 3 && !(p.g > 0); })
        .sort(function (x, y) { return ((y.sh || 0) - (x.sh || 0)) || ((x.sog || 0) - (y.sog || 0)); })[0] || null;
      if (!low) {
        low = t.filter(function (p) { return p.pos === "G" && (p.sv || 0) >= 4 && (p.ga || 0) >= 2; })[0] || null;
      }
    }
    return { lead: lead, trail: trail, carry: carry, low: low,
      topAway: lead ? null : best("away"), topHome: lead ? null : best("home") };
  }

  // 로마자 이름 뒤 조사: 끝 글자로 받침을 근사한다(Williams→가, Brown→이).
  // 한글 이름은 원래 규칙(pgJosa)을 그대로 쓴다.
  function pgNameJosa(name, withFinal, withoutFinal) {
    var s = String(name || "");
    var c = s.charCodeAt(s.length - 1);
    if (c >= 0xAC00 && c <= 0xD7A3) return pgJosa(s, withFinal, withoutFinal);
    var last = s.slice(-1).toLowerCase();
    if (!last) return s + withoutFinal;
    // 모음으로 끝나는 소리(a·e·i·o·u·y, 그리고 한국어로 '스'로 적는 s·z·x)
    var vowelish = "aeiouyzsxéáíóúèêàâ".indexOf(last) >= 0;
    return s + (vowelish ? withoutFinal : withFinal);
  }

  // 문장 끝에 붙는 조사: 마지막이 숫자면 그 수의 받침, 아니면 이름 규칙을 따른다
  function pgTailJosa(text, withFinal, withoutFinal) {
    var m = String(text).match(/(\d+)$/);
    if (m) return text + pgNumJosa(Number(m[1]), withFinal, withoutFinal);
    return pgNameJosa(text, withFinal, withoutFinal);
  }
  // 구절 끝에 '으로/로'를 붙인다. 끝이 숫자면 한글 읽는 소리(일·칠·팔 → 로)로,
  // 숫자가 아니면 받침 유무로 고른다. 예) "유효슈팅 3" → 으로, "범실 7개" → 로, "무실점" → 으로
  function pgTailRo(text) {
    var m = String(text).match(/(\d+)$/);
    if (m) return text + pgNumRo(Number(m[1]));
    // '43.9%' 처럼 퍼센트로 끝나면 '퍼센트로'
    if (/%$/.test(String(text))) return text + "로";
    return pgNameJosa(text, "으로", "로");
  }

  // 선수를 한 구절로: 골·도움·유효슈팅·선방 중 있는 값만
  function soccerFeat(p) {
    var bits = [];
    if (p.g) bits.push("골 " + p.g);
    if (p.a) bits.push("도움 " + p.a);
    if (p.sog) bits.push("유효슈팅 " + p.sog);
    return bits;
  }

  // 한 줄 결론. 문장 틀은 농구와 같다:
  //   "<이긴 팀>은 <선수>의 <근거>로 이겼습니다. <진 팀>은 <선수>의 <근거>로 흐름을 잇지 못했습니다."
  // 근거를 괄호에 몰아넣지 않고 문장 안에 붙인다. live=true 면 진행 중 어투로 바꾼다.
  function soccerVerdictText(g, board, live) {
    var pick = soccerPick(g, board);
    var c = pick.carry, l = pick.low;
    var parts = [];

    if (c) {
      var how;
      if (c.pos === "G") {
        how = "선방 " + (c.sv || 0) + ((c.ga || 0) > 0 ? "·실점 " + c.ga : "·무실점");
      } else {
        var bits = soccerFeat(c);
        if (!bits.length) bits.push("슈팅 " + (c.sh || 0) + "개");
        how = bits.join("·");
      }
      parts.push(pgJosa(board[pick.lead].name, "은", "는") + " " + c.name + "의 " + pgTailRo(how) +
        (live ? " 앞서고 있습니다" : " 이겼습니다"));
    } else if (pick.topAway || pick.topHome) {
      // 무승부: 양 팀에서 이름을 남긴 선수를 나란히. 0-0 이면 유효슈팅 합계로만 말한다.
      var aw = pick.topAway, hm = pick.topHome;
      if (aw && hm && (aw.g || hm.g)) {
        function featOf(p) { return soccerFeat(p).join("·") || "슈팅 " + (p.sh || 0) + "개"; }
        parts.push(board.away.name + "의 " + aw.name + "(" + featOf(aw) + ")와 " + board.home.name + "의 " +
          hm.name + "(" + featOf(hm) + ")가 한 골씩 주고받" + (live ? "고 있습니다" : "았습니다"));
      } else {
        var as = soccerStat(board.away.stats, "shotsOnTarget"), hs = soccerStat(board.home.stats, "shotsOnTarget");
        if (as != null && hs != null && as + hs > 0) {
          parts.push("양 팀 합쳐 유효슈팅 " + (as + hs) + "개, " +
            (live ? "아직 골이 없습니다" : "골문을 열지 못했습니다"));
        }
      }
    }

    if (l) {
      var trail = pgJosa(board[pick.trail].name, "은", "는");
      if (l.pos === "G") {
        parts.push(trail + " 골문은 " + l.name + "의 선방 " + (l.sv || 0) + "개·실점 " + (l.ga || 0) + "개였습니다");
      } else {
        parts.push(trail + " " + l.name + "의 슈팅 " + (l.sh || 0) + "개 중 유효 " + (l.sog || 0) + "개로 " +
          (live ? "흐름을 잇지 못하고 있습니다" : "흐름을 잇지 못했습니다"));
      }
    } else if (pick.trail) {
      // 개인보다 팀 전체 마무리가 문제인 경기: 팀 슈팅·유효슈팅으로만 말한다(골이 없는 팀에 한해)
      var ts = board[pick.trail].stats || {};
      var tsh = soccerStat(ts, "totalShots"), tsog = soccerStat(ts, "shotsOnTarget");
      var tgoals = pick.trail === "away" ? Number(g.result.awayScore) : Number(g.result.homeScore);
      if (tsh != null && tsog != null && tsh >= 6 && !(tgoals > 0)) {
        parts.push(pgJosa(board[pick.trail].name, "은", "는") + " 슈팅 " + tsh + "개 중 유효 " + tsog + "개로 " +
          (live ? "아직 골을 만들지 못하고 있습니다" : "골을 만들지 못했습니다"));
      }
    }
    // 초반처럼 말할 거리가 없으면(골·도움 없음 + 슈팅 3개 미만) 빈 문장을 만들지 않는다
    if (!parts.length) return "";
    var totalShots = 0;
    ["away", "home"].forEach(function (side) {
      (board[side].players || []).forEach(function (p) { totalShots += (p.sh || 0) + (p.sv || 0); });
    });
    if (!c && totalShots < 4) return "";
    return parts.join(". ") + ".";
  }

  // 접어 두는 선수 기록표: 팀별 기여 상위 6명
  function soccerPlayerTableHTML(g, board) {
    var html = "";
    ["home", "away"].forEach(function (side) {
      var tm = board[side];
      if (!tm || !tm.players.length) return;
      var rows = tm.players.slice().sort(function (a, b) { return b.prod - a.prod; }).slice(0, 6);
      html += '<div class="lb-team-box"><div class="lb-team-h">' +
        '<span class="lbt-side ' + side + '">' + (side === "away" ? "원정" : "홈") + "</span>" +
        "<b>" + esc(tm.name) + "</b></div>" +
        '<table class="pg-pl"><thead><tr><th scope="col" class="c-nm">선수</th>' +
        '<th scope="col">슈팅</th><th scope="col">유효</th><th scope="col">골</th><th scope="col">도움</th><th scope="col">선방</th>' +
        "</tr></thead><tbody>" +
        rows.map(function (p) {
          return '<tr><th scope="row" class="c-nm">' + esc(p.name) + "</th>" +
            "<td>" + esc(dash(p.sh)) + "</td><td>" + esc(dash(p.sog)) + "</td>" +
            '<td class="c-g">' + esc(dash(p.g)) + "</td><td>" + esc(dash(p.a)) + "</td>" +
            "<td>" + (p.pos === "G" ? esc(dash(p.sv)) : "—") + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    });
    return html;
  }

  // '이 경기 평점' — details.teams[].players 에 저장된 FotMob 경기 평점을 팀별로 전부 모은다.
  // 평점이 없는 선수는 빼고, 평점 높은 순으로 정렬한다. 자르지 않는다(선발+후보 전원).
  function soccerTeamRatings(g, side) {
    var d = (g && g.details) || {};
    var teams = Array.isArray(d.teams) ? d.teams : [];
    var team = null;
    for (var i = 0; i < teams.length; i++) {
      if (teams[i] && teams[i].side === side) { team = teams[i]; break; }
    }
    var rows = [], seen = {};
    var src = (team && Array.isArray(team.players)) ? team.players : [];
    src.forEach(function (p) {
      var nm = String((p && p.name) || "").trim();
      var rt = ratingText(p && p.rating);
      if (!nm || !rt || seen[nm]) return;
      seen[nm] = 1;
      rows.push({ name: nm, rating: Number(rt), pos: posText(p && p.pos) });
    });
    // 예전 카드처럼 팀 블록에 평점 목록이 없으면 주요 선수에 붙은 평점으로 대신한다.
    if (!rows.length) {
      keyPlayersFor(g, { side: side, name: (team && team.name) || ((g[side] || {}).name || "") })
        .forEach(function (p) {
          var nm = String(p.name || "").trim();
          var rt = ratingText(p.rating);
          if (!nm || !rt || seen[nm]) return;
          seen[nm] = 1;
          rows.push({ name: nm, rating: Number(rt), pos: posText(p && p.pos) });
        });
    }
    rows.sort(function (a, b) {
      return b.rating - a.rating || (a.name < b.name ? -1 : (a.name > b.name ? 1 : 0));
    });
    return {
      name: (team && team.name) || ((g[side] || {}).name || ""),
      abbr: String(((g[side] || {}).abbr) || ((team && team.abbr) || "")),
      rows: rows
    };
  }

  // '선수 기록 및 평점' 판 — 팀별 한 덩어리. FotMob 이 경기 평점(전원)과 ESPN 선수 기록을 이름으로
  // 합쳐 같은 선수가 두 번 나오지 않게 한다. 평점 있는 선수 먼저(높은 순), 평점 없는 선수는 기록 순.
  // 평점이 한 명도 없는 경기는 빈 문자열 — 부르는 쪽이 기존 기록표를 그대로 쓴다.
  function soccerRosterHTML(g, board) {
    var recs = { home: soccerTeamRatings(g, "home"), away: soccerTeamRatings(g, "away") };
    if (!recs.home.rows.length && !recs.away.rows.length) return "";

    // 이름 표기 차이(악센트·가운뎃점)를 없애 같은 선수를 잇는다. normalize 미지원 환경은 그대로 쓴다.
    function foldName(s) {
      s = String(s == null ? "" : s);
      try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
      return s.toLowerCase().replace(/[^a-z0-9가-힣]+/g, " ").trim();
    }
    // 성(마지막 낱말)만 같고 그 성이 한 명뿐이면 같은 선수로 본다.
    function matchIndex(list, name, used) {
      var key = foldName(name), i;
      for (i = 0; i < list.length; i++) {
        if (!used[i] && foldName(list[i].name) === key) return i;
      }
      var last = key.split(" ").pop();
      if (!last) return -1;
      var hit = -1;
      for (i = 0; i < list.length; i++) {
        if (used[i]) continue;
        if (foldName(list[i].name).split(" ").indexOf(last) >= 0) {
          if (hit >= 0) return -1;
          hit = i;
        }
      }
      return hit;
    }
    // ESPN 기록을 statKo 표기 그대로 한 줄로: 골 · 도움 · 슈팅 · 유효 · 선방 · 파울(있는 값만).
    function recText(p) {
      if (!p) return "";
      var bits = [];
      if (p.g) bits.push(p.g + "골");
      if (p.a) bits.push(p.a + "도움");
      if (p.sh) bits.push("슈팅 " + p.sh);
      if (p.sog) bits.push("유효 " + p.sog);
      if (p.pos === "G" && p.sv) bits.push("선방 " + p.sv);
      if (p.fc) bits.push("파울 " + p.fc);
      return bits.join(" · ");
    }

    function rowsFor(side) {
      var players = (board && board[side] && Array.isArray(board[side].players)) ? board[side].players : [];
      var used = players.map(function () { return false; });
      var out = [], seen = {};
      recs[side].rows.forEach(function (r) {
        var k = foldName(r.name);
        if (seen[k]) return;
        seen[k] = 1;
        var i = matchIndex(players, r.name, used);
        if (i >= 0) used[i] = true;
        out.push({ name: r.name, rating: r.rating, pos: r.pos, p: i >= 0 ? players[i] : null });
      });
      // 평점은 없지만 ESPN 기록이 남은 선수는 뒤에 기록 기여 순으로 붙인다(자르지 않는다).
      players.filter(function (p, i) { return !used[i] && p.name; })
        .sort(function (a, b) {
          return (b.prod || 0) - (a.prod || 0) || (b.sh || 0) - (a.sh || 0) ||
            (a.name < b.name ? -1 : (a.name > b.name ? 1 : 0));
        })
        .forEach(function (p) { out.push({ name: p.name, rating: null, pos: posText(p.pos), p: p }); });
      return out;
    }

    var html = "";
    ["home", "away"].forEach(function (side) {
      var rows = rowsFor(side);
      if (!rows.length) return;
      var teamName = recs[side].name || ((g[side] && g[side].name) || "");
      html += '<div class="lb-team-box"><div class="lb-team-h">' +
        '<span class="lbt-side ' + side + '">' + (side === "away" ? "원정" : "홈") + "</span>" +
        "<b>" + esc(teamName) + "</b>" +
        '<small class="rt-cnt">' + rows.length + "명</small></div>" +
        '<ul class="rt-list">' + rows.map(function (r) {
          return "<li>" +
            (ratingHTML(r.rating) || '<span class="rt-chip-none" aria-hidden="true"></span>') +
            '<b class="rt-nm">' +
            (r.pos ? '<i class="rt-pos">' + esc(r.pos) + "</i>" : "") +
            esc(r.name) + "</b>" +
            (recText(r.p) ? '<span class="rt-rec">' + esc(recText(r.p)) + "</span>" : "") +
            "</li>";
        }).join("") + "</ul></div>";
    });
    return html;
  }

  // 득점 장면 한 줄: 시간(전반/후반 + ESPN 분 표기) · 팀 · 득점 · 도움.
  // ESPN keyEvents 의 값만 쓴다(이름·분을 새로 만들지 않는다). 자책골·PK는 종류를 붙인다.
  function soccerGoalRowHTML(x, koTeam) {
    var ko = (koTeam && x.teamId && koTeam[x.teamId]) || "";
    var team = ko || x.teamName || "";
    var per = x.period === 1 ? "전반" : (x.period === 2 ? "후반" :
      (x.period === 3 ? "연장 전반" : (x.period === 4 ? "연장 후반" : "")));
    var when = ((per ? per + " " : "") + String(x.minute || "").trim()).trim();
    var bits = [];
    if (team) bits.push(team);
    if (x.kind === "own") {
      bits.push(x.scorer ? "자책골 " + x.scorer : "자책골");
    } else {
      if (x.kind === "pk") bits.push("PK");
      if (x.scorer) bits.push("득점 " + x.scorer);
      if (x.assist) bits.push("도움 " + x.assist);
    }
    if (!x.scorer) bits.push(x.text || "득점");
    return '<div class="pg-stat-row pg-goal"><i>' + esc(when) + "</i><span>" +
      bits.map(esc).join(" · ") + "</span></div>";
  }

  /* ── 축구: 풋몹(FotMob·Opta) 경기 후 리뷰 + 선수 한 줄 평 카드 ────────
     data.js 의 postgame 은 tools/fotmob_postgame.py 가 끝난 경기에 채운다.
       postgame.review                 { title, description, titleEn, descriptionEn, source, url, lang, auto }
       postgame.carry / .low / (무승부) .carry(tag: top)
           { name, team, side, tag, line, facts[], rating, pos, min }
     데이터가 없는 경기(리뷰 미발행·옛 카드)는 아래 문구를 그리지 않고 기존 계산으로 돌아간다. */
  function pgSoccerReviewHTML(g) {
    var rv = g && g.postgame && g.postgame.review;
    if (!rv) return "";
    var title = String(rv.title || "").trim();
    var desc = String(rv.description || "").trim();
    if (!title && !desc) return "";
    var label = "Opta" + (rv.lang === "en" ? " · 원문" : " · 자동 번역");
    var enDesc = String(rv.descriptionEn || "").trim();
    // 번역문 바로 밑에 원문 한 줄을 같이 둔다 — 기계 번역이 뜻을 비틀어도 원문으로 바로 확인된다.
    var en = "";
    if (rv.lang !== "en" && enDesc) {
      en = '<p class="pg-review-en">' + esc(enDesc) + "</p>";
    }
    var url = String(rv.url || "").trim();
    var link = /^https?:\/\//.test(url)
      ? '<a class="pg-review-src" href="' + esc(url) + '" target="_blank" rel="noopener">' +
        "풋몹 리뷰 원문<span class=\"pg-sns-ext\" aria-hidden=\"true\">↗</span></a>"
      : "";
    // 자동 번역 제목은 축구 은어·말장난에서 어색하게 옮겨지는 일이 많아 화면에 쓰지 않는다.
    // 번역이 없으면(lang=en) 원문 제목과 본문을 그대로 보여 준다.
    var showTitle = rv.lang === "en" ? title : "";
    return '<div class="pg-review">' +
      '<div class="pg-review-head"><b>풋몹 리뷰</b><span>' + esc(label) + "</span></div>" +
      (showTitle ? '<b class="pg-review-t">' + esc(showTitle) + "</b>" : "") +
      (desc ? '<p class="pg-review-d">' + esc(desc) + "</p>" : "") +
      (en || link ? '<div class="pg-review-foot">' + en + link + "</div>" : "") +
      "</div>";
  }

  // 선수 한 줄 평 카드 — 저장된 문구(line)와 칩(facts)을 그대로 그린다.
  function pgSoccerCardHTML(p, cls, label) {
    if (!p || !p.name) return "";
    var facts = (Array.isArray(p.facts) ? p.facts : []).map(function (x) {
      return "<span>" + esc(x) + "</span>";
    }).join("");
    return '<article class="pg-highlight ' + cls + '">' +
      '<div class="pg-line"><b>' + esc(label) + '</b>' +
      (p.team ? '<span class="pg-tag ' + cls + '">' + esc(p.team) + "</span>" : "") + "</div>" +
      '<strong class="pg-name">' + esc(p.name) + "</strong>" +
      (p.line ? "<p>" + esc(p.line) + "</p>" : "") +
      (facts ? '<div class="pg-facts">' + facts + "</div>" : "") +
      "</article>";
  }

  function pgSoccerCardsHTML(g) {
    var pg = (g && g.postgame) || {};
    var up = pgSoccerCardHTML(pg.carry, "up", pg.carry && pg.carry.tag === "top" ? "이 경기 최고" : "캐리한 선수");
    var down = pgSoccerCardHTML(pg.low, "down", "아쉬웠던 선수");
    if (!up && !down) return "";
    return '<div class="pg-highlights">' + up + down + "</div>";
  }

  /* ── 축구: 결과·흐름 + 승패 원인(점유율·슈팅·선방) + 선수 활약 + 득점 장면 ── */
  function pgSoccerHTML(g) {
    var r = g.result;
    var away = Number(r.awayScore), home = Number(r.homeScore);
    if (!isFinite(away) || !isFinite(home)) return "";
    var winSide = away > home ? "away" : (home > away ? "home" : null);
    var winTeam = winSide ? g[winSide] : null;
    var loseTeam = winSide ? g[winSide === "away" ? "home" : "away"] : null;
    var out = [];

    if (!winSide) {
      out.push("양 팀이 " + away + "-" + home + pgNumRo(home) + " 비겼습니다.");
    } else {
      out.push(pgJosa(winTeam.name, "이", "가") + " " + Math.max(away, home) + "-" + Math.min(away, home) +
        pgNumRo(Math.min(away, home)) + " 이겼습니다.");
    }
    var ls = r.lines;
    if (ls && ls.away && ls.home && ls.away.length) {
      var halves = [];
      for (var i = 0; i < Math.min(ls.away.length, ls.home.length); i++) {
        var wv = winSide === "away" ? ls.away[i] : (winSide === "home" ? ls.home[i] : ls.away[i]);
        var lv = winSide === "away" ? ls.home[i] : (winSide === "home" ? ls.away[i] : ls.home[i]);
        halves.push((i === 0 ? "전반" : "후반") + " " + wv + "-" + lv);
      }
      out.push(halves.join(", ") + pgNumCopula(ls.home[ls.home.length - 1] || 0) + ".");
    }

    var entry = summaryEntry(g);
    var data = entry && entry.data;
    var boxes = data && Array.isArray(data.box) ? data.box : [];
    var reviewHTML = pgSoccerReviewHTML(g);
    var cardsHTML = pgSoccerCardsHTML(g);
    if (!boxes.length) {
      return '<section class="postgame"><div class="postgame-head"><b>경기 후 브리핑</b></div>' +
        '<p class="pg-game-line">' + esc(out.join(" ")) + "</p>" +
        reviewHTML + cardsHTML +
        pregVsResultHTML(g) +
        '<p class="postgame-note">' +
        (entry && entry.err ? "경기 기록을 불러오지 못했습니다." : "경기 기록을 불러오는 중입니다.") +
        "</p></section>";
    }

    function sideIdx(side) {
      var want = String((g[side] && g[side].abbr) || "").toUpperCase();
      for (var i = 0; i < boxes.length; i++) {
        if (String(boxes[i].abbr || "").toUpperCase() === want) return i;
      }
      return side === "away" ? 0 : 1;
    }
    function sn(stats, key) {
      var v = Number(String(stats[key] == null ? "" : stats[key]).trim());
      return isFinite(v) ? v : null;
    }
    function f1(v) { return Math.round(v * 10) / 10; }
    function shotsText(name, shots, on) {
      return name + " " + (shots == null ? "-" : shots) + "개(유효 " + (on == null ? "-" : on) + ")";
    }

    var why = "팀 지표가 비슷해 한쪽으로 기울어진 항목이 없었습니다.";
    var whyLabel = winSide ? "경기의 승부처" : "경기 양상";
    if (boxes.length >= 2) {
      var wIdx = winSide ? sideIdx(winSide) : sideIdx("away");
      var lIdx = winSide ? sideIdx(winSide === "away" ? "home" : "away") : sideIdx("home");
      var wS = boxes[wIdx].stats || {}, lS = boxes[lIdx].stats || {};
      var wName = winSide ? winTeam.name : g.away.name;
      var lName = winSide ? loseTeam.name : g.home.name;
      var wShots = sn(wS, "totalShots"), lShots = sn(lS, "totalShots");
      var wOn = sn(wS, "shotsOnTarget"), lOn = sn(lS, "shotsOnTarget");
      var wSaves = sn(wS, "saves"), lSaves = sn(lS, "saves");
      var wPoss = sn(wS, "possessionPct"), lPoss = sn(lS, "possessionPct");
      var wCorners = sn(wS, "wonCorners"), lCorners = sn(lS, "wonCorners");
      var facts = [];
      var wShotsT = shotsText(wName, wShots, wOn), lShotsT = shotsText(lName, lShots, lOn);

      if (!winSide) {
        // 무승부: 누가 밀어붙였고 누가 효율로 버텼는지
        if (wShots != null && lShots != null && wShots !== lShots) {
          var domW = wShots > lShots ? wName : lName;
          var domShots = Math.max(wShots, lShots), subShots = Math.min(wShots, lShots);
          var domOn = wShots > lShots ? wOn : lOn, subOn = wShots > lShots ? lOn : wOn;
          var domPoss = wShots > lShots ? wPoss : lPoss;
          var t = pgJosa(domW, "이", "가") + " " + (domPoss != null ? "점유율 " + f1(domPoss) + "%, " : "") + "슈팅 " +
            domShots + "-" + subShots + "로 밀어붙였지만 " + away + "-" + home + " 무승부였습니다.";
          if (domOn != null && subOn != null && subOn > domOn) {
            t += " 유효 슈팅은 " + pgJosa(wShots > lShots ? lName : wName, "이", "가") + " " + subOn + "-" + domOn + "로 더 날카로웠습니다.";
          }
          facts.push(t);
        }
      } else if (wShots != null && lShots != null && wShots < lShots) {
        // 슈팅 수에서 밀렸는데 이긴 경기: 골키퍼 선방 차이
        if (wSaves != null && lSaves != null && wSaves > lSaves) {
          facts.push("슈팅은 " + wShotsT + ", " + lShotsT + "로 밀렸지만 " + wName + " 골키퍼가 선방 " +
            wSaves + "개로 " + lName + "(" + lSaves + "개)보다 많았고, 그 차이가 " +
            Math.max(away, home) + "-" + Math.min(away, home) + " 승부를 지켰습니다.");
        } else {
          facts.push("슈팅은 " + wShotsT + ", " + lShotsT + "였습니다.");
        }
      } else if (wShots != null && lShots != null) {
        facts.push("슈팅은 " + wShotsT + ", " + lShotsT + "로 " + pgJosa(wName, "이", "가") + " 더 많이 때렸습니다.");
      }
      if (winSide && wOn != null && lOn != null && wOn - lOn >= 3) {
        facts.push("유효 슈팅은 " + wOn + "-" + lOn + "였습니다.");
      }
      if (wPoss != null && lPoss != null && Math.abs(wPoss - lPoss) >= 10 && !(!winSide && wShots !== lShots)) {
        facts.push("점유율은 " + wName + " " + f1(wPoss) + "%, " + lName + " " + f1(lPoss) + "%였습니다.");
      }
      if (wCorners != null && lCorners != null && Math.abs(wCorners - lCorners) >= 5) {
        facts.push("코너킥은 " + wCorners + "-" + lCorners + "였습니다.");
      }
      if (facts.length) why = facts.slice(0, 3).join(" ");
    }

    var board = soccerBoard(g, data);
    var verdict = (board && !cardsHTML) ? soccerVerdictText(g, board, false) : "";
    var plTable = board ? soccerPlayerTableHTML(g, board) : "";
    // 평점이 있는 경기: 기록표와 '이 경기 평점' 목록을 팀별 한 표로 합친다(같은 선수 중복 없음).
    var roster = soccerRosterHTML(g, board);

    var more = "";
    var goals = (data && Array.isArray(data.goals)) ? data.goals : [];
    if (goals.length) {
      var koTeam = {};
      boxes.forEach(function (b, i) {
        var ab = String(b.abbr || "").toUpperCase();
        var side = (g.away && String(g.away.abbr || "").toUpperCase() === ab) ? "away" :
          ((g.home && String(g.home.abbr || "").toUpperCase() === ab) ? "home" : "");
        if (side) koTeam[String(b.id || "")] = g[side].name;
      });
      more = '<div class="pg-stat-grid">' + goals.map(function (x) {
        return soccerGoalRowHTML(x, koTeam);
      }).join("") + "</div>";
    }
    var note = board
      ? (roster
        ? "선수 기록과 평점을 한 표로 합쳤습니다. 기록은 ESPN 공개 기록(골·도움·슈팅·유효슈팅·선방·파울)만 쓰고 패스·태클은 ESPN이 제공하지 않아 쓰지 않으며, 평점은 FotMob 이 경기 평점입니다."
        : "선수 활약은 ESPN 공개 기록(골·도움·슈팅·유효슈팅·선방·파울)으로만 자동 요약합니다. 패스·태클은 ESPN이 제공하지 않아 쓰지 않고, 선수 평점은 FotMob 이 이 경기 평점을 준 경기에서만 표시합니다.")
      : (roster
        ? "이 경기는 ESPN 선수 기록을 받지 못해 FotMob 이 경기 평점만 표시합니다."
        : "축구는 ESPN 공개 기록에 선수별 시즌 평균이 없어 개인 평가를 만들지 않습니다. 팀 지표와 득점 장면만 정리했습니다.");
    if (g.postgame && (g.postgame.review || g.postgame.carry)) {
      note += (g.postgame.review ? " 경기 후 리뷰는 풋몹(FotMob·Opta) 글을 " +
        (g.postgame.review.lang === "en" ? "영문 그대로" : "자동 번역해") + " 옮겼습니다." : "") +
        (g.postgame.carry ? " 선수 한 줄 평은 풋몹 경기 스탯(골·도움·평점·기회창출·선방)으로 골랐습니다." : "");
    }

    return '<section class="postgame"><div class="postgame-head"><b>경기 후 브리핑</b><span>승패 원인 · 활약</span></div>' +
      '<p class="pg-game-line">' + esc(out.join(" ")) + "</p>" +
      reviewHTML +
      cardsHTML +
      (verdict ? '<p class="pg-verdict">' + esc(verdict) + "</p>" : "") +
      '<div class="pg-why"><b>' + whyLabel + '</b><p>' + esc(why) + "</p></div>" +
      pregVsResultHTML(g) +
      ((more || plTable || roster)
        ? pgMoreHTML(roster ? (board ? "선수 기록 및 평점" : "이 경기 평점")
          : (plTable ? "선수 기록" : "득점 장면"),
          (roster || plTable) + more)
        : "") +
      '<p class="postgame-note">' + esc(note) + "</p></section>";
  }

  function flowRowHTML(row, g) {
    var text = String(row && row.text || "");
    var pastAt = text.indexOf(". 직전 경기(");
    var current = pastAt >= 0 ? text.slice(0, pastAt) : text;
    // 팀 흐름도 홈 팀을 먼저 보여 준다.
    var homeName = g && g.home ? String(g.home.name || "") : "";
    var awayName = g && g.away ? String(g.away.name || "") : "";
    var sideRank = function (name) {
      var n = String(name || "");
      if (!n) return 2;
      if (homeName && (homeName.indexOf(n) >= 0 || n.indexOf(homeName) >= 0)) return 0;
      if (awayName && (awayName.indexOf(n) >= 0 || n.indexOf(awayName) >= 0)) return 1;
      return 2;
    };
    var summaries = current.split(/, (?=\*\*)/);
    var cards = summaries.map(function (part) {
      var m = part.match(/^\*\*(.+?)\*\*\s*(.*)$/);
      if (!m) return null;
      // 팀 이름 뒤에 붙은 (홈)/(원정) 라벨은 본문이 아니라 이름 옆 칩으로 보여 준다.
      var body = m[2] || "";
      var sm = body.match(/^\((홈|원정)\)\s*/);
      var side = sm ? (sm[1] === "홈" ? "home" : "away") : "";
      if (sm) body = body.slice(sm[0].length);
      return { name: m[1], body: body, side: side };
    }).filter(Boolean).sort(function (a, b) {
      return sideRank(a.name) - sideRank(b.name);
    }).map(function (item) {
      return '<div class="flow-team"><div class="ft-head"><b>' + esc(item.name) + "</b>" +
        (item.side ? '<span class="f-side ' + item.side + '">' + (item.side === "home" ? "홈" : "원정") + "</span>" : "") +
        "</div><p>" + md(item.body) + "</p></div>";
    }).join("");
    var last = [];
    var re = /직전 경기\(([^)]+)\)\s+\*\*(.+?)\*\*는\s+([\s\S]*?)(?=\. 직전 경기\(|$)/g;
    var match;
    while ((match = re.exec(text)) !== null) {
      var detail = match[3].replace(/\s*기록했습니다\.?\s*$/, "").trim();
      last.push({ name: match[2], html: '<div class="flow-last"><span>' + esc(match[1]) + " · " + esc(match[2]) + '</span><p>' + md(detail) + "</p></div>" });
    }
    last.sort(function (a, b) { return sideRank(a.name) - sideRank(b.name); });
    last = last.map(function (item) { return item.html; });
    if (!cards && !last.length) {
      return '<div class="srow flow"><dt>' + esc(row.label || "흐름") + '</dt><dd>' + md(text) + "</dd></div>";
    }
    return '<section class="flow-card"><h3>팀 흐름</h3>' +
      (cards ? '<div class="flow-teams">' + cards + "</div>" : "") +
      (last.length ? '<div class="flow-recent"><h4>직전 경기</h4>' + last.join("") + "</div>" : "") +
      "</section>";
  }

  function gameTagsHTML(g) {
    var tags = Array.isArray(g.tags) ? g.tags.slice() : [];
    var hasInjuryTotal = tags.some(function (tag) {
      return /^(결장|부상)\s+\d+명$/.test(tag.text || "");
    });
    var teams = g.details && Array.isArray(g.details.teams) ? g.details.teams : [];
    if (hasInjuryTotal && teams.length) {
      var teamTags = [];
      teams.forEach(function (team) {
        var injuries = Array.isArray(team.injuries) ? team.injuries : [];
        if (!injuries.length) return;
        var outs = injuries.filter(function (injury) { return String(injury.status || "").toUpperCase() === "OUT"; }).length;
        var label = outs ? "결장 " + outs + "명" : "부상 " + injuries.length + "명";
        teamTags.push({ text: (team.abbr || team.name || "팀") + " " + label, tone: "warn" });
      });
      if (teamTags.length) {
        tags = tags.filter(function (tag) { return !/^(결장|부상)\s+\d+명$/.test(tag.text || ""); }).concat(teamTags);
      }
    }
    // 평균 득점 칩만 숨기고, 결장은 팀별 칩으로 구분해 보여 준다.
    tags = tags.filter(function (tag) {
      var text = String(tag.text || "");
      return !/^평균(?:\s|$)/.test(text);
    });
    return tags.map(function (tag) {
      return '<span class="tag ' + toneClass(tag.tone, ["warn", "hot", "info"], "") + '">' + esc(tag.text) + "</span>";
    }).join("");
  }

  // 핵심 선수(축구) — details.keyPlayers. 홈 팀을 먼저, 데이터가 없으면 블록 자체를 그리지 않는다.
  function keyPlayersHTML(d) {
    var groups = d && Array.isArray(d.keyPlayers) ? d.keyPlayers.filter(function (k) {
      return k && Array.isArray(k.players) && k.players.length;
    }) : [];
    if (!groups.length) return "";
    var ordered = groups.slice().sort(function (a, b) {
      var rank = function (t) { return t.side === "home" ? 0 : 1; };
      return rank(a) - rank(b);
    });
    var body = ordered.map(function (k) {
      var side = k.side === "home" ? "home" : "away";
      return '<div class="kp-team">' +
        '<div class="kp-head"><span class="kp-side ' + side + '">' +
          (side === "home" ? "홈" : "원정") + "</span><b>" + esc(k.team || "") + "</b></div>" +
        '<ul class="kp-list">' + k.players.map(function (p) {
          var stats = Array.isArray(p.stats) ? p.stats : (p.stat ? [p.stat] : []);
          return "<li>" + faceHTML(p.name, p.photo) +
            (stats.length ? '<span class="kp-stat">' + esc(stats.join(" · ")) + "</span>" : "") +
            '<b class="kp-name">' + esc(p.name || "") + "</b></li>";
        }).join("") + "</ul></div>";
    }).join("");
    return '<h3 class="p-title">핵심 선수</h3><div class="kp-teams">' + body + "</div>";
  }

  // 처음 화면에 남길 '주요 선수' 한 줄 — 팀별 2~3명, 얼굴·이름·기록.
  function lineupHTML(g, d) {
    var teams = Array.isArray(d.teams) ? d.teams.filter(Boolean) : [];
    if (!teams.length) return "";
    var ordered = teams.slice().sort(function (a, b) {
      var rank = function (t) { return t.side === "home" ? 0 : 1; };
      return rank(a) - rank(b);
    });
    var blocks = ordered.map(function (t) {
      var ps = (Array.isArray(t.players) && t.players.length) ? t.players : keyPlayersFor(g, t);
      ps = (ps || []).slice(0, 3);
      if (!ps.length) return "";
      var side = t.side === "away" ? "away" : "home";
      var list = ps.map(function (p) {
        return '<li>' + faceHTML(p.name, p.photo) +
          '<b class="lu-pname">' + esc(p.name || "") + "</b>" +
          injuryBadgeHTML(p.name, t.injuries) +
          ratingHTML(p.rating, "lu-rating") +
          (p.stat ? '<span class="lu-stat">' + esc(p.stat) + "</span>" : "") + "</li>";
      }).join("");
      return '<div class="lu-team"><span class="lu-side ' + side + '">' +
        (side === "home" ? "홈" : "원정") + '</span><b class="lu-tname">' + esc(t.name || "") + "</b>" +
        '<ul class="lu-list">' + list + "</ul></div>";
    }).filter(Boolean);
    if (!blocks.length) return "";
    return '<h4 class="tb-sub">주요 선수</h4><div class="lu-teams">' + blocks.join("") + "</div>";
  }

  /* ── 선발 라인업 ────────────────────────────────────────────────
     ESPN summary 의 공식 발표만 쓴다. 발표 전이면 과거 라인업으로 메우지 않고
     사실대로 적는다(축구 보통 킥오프 1시간 전, NBA 보통 팁오프 30분 전).
     배구(KOVO)는 공개 기록에 선발 명단이 없어 그 사실만 적는다.

     컨테이너(`.startbox[data-lineup]`)는 카드가 열려 있는 동안 paintStarters 가
     통째로 다시 그린다(값이 같으면 건드리지 않는다). */
  var LINE_ORDER = ["GK", "DF", "MF", "FW"];
  var LINE_KO = { GK: "GK", DF: "수비", MF: "미드필드", FW: "공격" };
  var SOCCER_POS_LINE = {
    G: "GK", GK: "GK",
    D: "DF", CB: "DF", CD: "DF", "CD-L": "DF", "CD-R": "DF", LCB: "DF", RCB: "DF",
    LB: "DF", RB: "DF", LWB: "DF", RWB: "DF", SW: "DF", FB: "DF",
    M: "MF", MF: "MF", CM: "MF", "CM-L": "MF", "CM-R": "MF", CDM: "MF", DM: "MF",
    CAM: "MF", AM: "MF", LM: "MF", RM: "MF",
    F: "FW", FW: "FW", CF: "FW", ST: "FW", LF: "FW", RF: "FW",
    LCF: "FW", RCF: "FW", LW: "FW", RW: "FW", W: "FW"
  };

  // ESPN 축구 포지션 약어 → GK/DF/MF/FW. 모르는 표기는 빈 값(기타 칸으로).
  function soccerLineOf(pos) {
    var p = String(pos || "").toUpperCase().trim();
    if (!p) return "";
    if (SOCCER_POS_LINE[p]) return SOCCER_POS_LINE[p];
    var base = p.replace(/-[LR]$/, "");
    return SOCCER_POS_LINE[base] || "";
  }

  function startersOf(g) {
    var s = summaryEntry(g);
    var lu = s && s.data && s.data.lineups;
    if (!lu) return null;
    var has = ["home", "away"].some(function (sd) {
      return lu[sd] && Array.isArray(lu[sd].players) && lu[sd].players.length;
    });
    return has ? lu : null;
  }

  function playerChipHTML(p, withPos) {
    return "<span>" + (withPos && p.pos ? '<em class="lu-pp">' + esc(p.pos) + "</em>" : "") +
      (p.num ? "<i>" + esc(p.num) + "</i>" : "") + esc(p.name) + "</span>";
  }

  function startersBodyHTML(g) {
    if (g.sport === "volleyball") {
      return '<p class="lu-wait"><b>선발 라인업</b> KOVO 공개 기록에는 선발 명단이 없어 표시하지 않습니다. 경기 기록지의 출전 선수·포지션으로만 확인됩니다.</p>';
    }
    if (g.sport !== "soccer" && g.sport !== "basketball") return "";

    var lu = startersOf(g);
    if (!lu) {
      var s = summaryEntry(g);
      if (g.sport === "soccer" || g.sport === "basketball") {
        if (!liveTargetOf(g)) {
          return '<p class="lu-wait"><b>선발 라인업</b> 이 경기는 ESPN 연결 정보가 없어 선발 명단을 확인하지 못했습니다.</p>';
        }
        if (!s) return '<p class="lu-wait"><b>선발 라인업</b> 확인 중…</p>';
        if (s.err) return '<p class="lu-wait"><b>선발 라인업</b> ESPN에서 받지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.</p>';
      }
      var state = g.result && g.result.state;
      if (state === "live" || state === "final") {
        return '<p class="lu-wait"><b>선발 라인업</b> ESPN 응답에 선발 명단이 없습니다.</p>';
      }
      var when = g.sport === "soccer" ? "보통 킥오프 1시간 전" : "보통 팁오프 30분 전";
      return '<p class="lu-wait"><b>선발 라인업</b> 발표 전 · ' + when + "에 공개됩니다.</p>";
    }

    // 항상 홈 팀 먼저, 원정 팀 다음.
    var sides = ["home", "away"].filter(function (sd) {
      return lu[sd] && Array.isArray(lu[sd].players) && lu[sd].players.length;
    });
    var blocks = sides.map(function (sd) {
      var t = (sd === "home" ? g.home : g.away) || {};
      var team = lu[sd];
      var rows = "";
      if (g.sport === "soccer") {
        var groups = { GK: [], DF: [], MF: [], FW: [], "": [] };
        team.players.forEach(function (p) { groups[soccerLineOf(p.pos)].push(p); });
        rows = LINE_ORDER.map(function (k) {
          if (!groups[k].length) return "";
          return '<div class="lu-row"><span class="lu-pos">' + LINE_KO[k] + '</span>' +
            '<span class="lu-names">' + groups[k].map(function (p) { return playerChipHTML(p, false); }).join("") +
            "</span></div>";
        }).join("") + (groups[""].length
          ? '<div class="lu-row"><span class="lu-pos">기타</span><span class="lu-names">' +
            groups[""].map(function (p) { return playerChipHTML(p, false); }).join("") + "</span></div>"
          : "");
      } else {
        rows = '<div class="lu-row"><span class="lu-pos">선발</span><span class="lu-names">' +
          team.players.map(function (p) { return playerChipHTML(p, true); }).join("") + "</span></div>";
      }
      return '<div class="lu-block">' +
        '<div class="lu-bhead"><span class="lu-side ' + sd + '">' + (sd === "home" ? "홈" : "원정") + "</span>" +
        '<b class="lu-bname">' + esc(t.name || "") + "</b>" +
        (team.formation ? '<span class="lu-form">' + esc(team.formation) + "</span>" : "") +
        "</div>" + rows + "</div>";
    }).join("");

    // 두 팀 포메이션이 같으면 접힌 줄에 한 번만 적는다.
    var fm = sides.map(function (sd) { return lu[sd].formation; }).filter(Boolean);
    var sameFm = fm.length === 2 && fm[0] === fm[1] ? fm[0] : "";
    return '<details class="pg-more lu-start"><summary>' +
      '<span class="pg-more-label">선발 라인업' +
        (sameFm ? ' <span class="lu-form">' + esc(sameFm) + "</span>" : "") + "</span>" +
      '<span class="pg-more-hint" aria-hidden="true"></span>' +
      '<span class="pg-more-caret" aria-hidden="true">▾</span>' +
      '</summary><div class="lu-blocks">' + blocks + "</div></details>";
  }

  function startBoxHTML(g) {
    if (!g || g.sport === "baseball") return "";
    var body = startersBodyHTML(g);
    return body ? '<div class="startbox" data-lineup="1">' + body + "</div>" : "";
  }

  // 열어 둔 카드의 선발 라인업 칸만 다시 그린다. 펼쳐 둔 상태는 그대로 둔다.
  function paintStarters(item, g) {
    if (!item || !g) return;
    var boxes = item.querySelectorAll(".startbox[data-lineup]");
    Array.prototype.forEach.call(boxes, function (box) {
      var body = startersBodyHTML(g);
      if (!body || box._line === body) return;
      var wasOpen = !!box.querySelector("details[open]");
      box.innerHTML = body;
      box._line = body;
      if (wasOpen) {
        var d = box.querySelector("details");
        if (d) d.open = true;
      }
    });
  }

  function boxHTML(g) {
    var d = g.details || {};
    var injuries = Array.isArray(d.injuries) ? d.injuries : [];

    var rows = Array.isArray(g.rows) ? g.rows : [];
    var tags = gameTagsHTML(g);

    var liveNow = g.result && g.result.state === "live";
    var finalNow = g.result && g.result.state === "final";

    // 경기 전 프리뷰(팀 상태·배당·맞대결·체크포인트)
    var preview = '<div class="box-head">' +
      '<span class="ch-badge">경기 전 브리핑</span>' +
      '<span class="ch-sub">' + (liveNow ? "경기 전 기준 정보 · 팀 비교 · 결장" :
        (finalNow ? "경기 당시 팀 정보 · 부상자 · 체크포인트" : "팀 비교 · 부상자 · 체크포인트")) + "</span>" +
      (g.venue ? '<span class="ch-venue">' + esc(g.venue) + "</span>" : "") +
      "</div>" +
      '<ul class="form-list">' + formRow("home", g.home, g) + formRow("away", g.away, g) + "</ul>";


    // 경기 전망 문장이 있는 경기(축구)는 위쪽 '관전 포인트' 행을 감춘다.
    // 평균 득점·실점은 팀 블록과 배당판에 이미 있고, 같은 내용을 전망 문장이 이어받는다.
    // 전망이 없는 경기(농구·배구 등)에서는 이 행이 유일한 요약이라 그대로 둔다.
    var previewText = typeof g.preview === "string" ? g.preview.trim() : "";

    var extraRows = rows.filter(function (r) {
      if (r.kind === "flow") return false;
      if (r.kind === "watch" && previewText) return false;
      return true;
    });
    if (extraRows.length) {
      preview += '<dl class="summary">' + extraRows.map(function (r) {
        var kind = toneClass(r.kind, ["flow", "inj", "watch"], "");
        return '<div class="srow ' + kind + '"><dt>' + esc(r.label) + "</dt><dd>" + md(r.text) + "</dd></div>";
      }).join("") + "</dl>";
    }


    // 경기 전망 — 두 팀 관전 포인트를 합친 한 단락. 없는 경기(농구·배구 등)는 그냥 빠진다.
    // 축구 핵심 선수는 더보기 안, 팀 블록 다음에 둔다.
    var more = "";

    // 팀별 정보: 원정 먼저, 홈 다음. 두 블록 사이는 넉넉히 띄운다.
    var teams = Array.isArray(d.teams) ? d.teams.filter(Boolean) : [];
    if (teams.length) {
      // 홈 팀 블록을 먼저 보여 준다.
      var ordered = teams.slice().sort(function (a, b) {
        var rank = function (t) { return t.side === "home" ? 0 : 1; };
        return rank(a) - rank(b);
      });
      more += '<div class="team-blocks">' + ordered.map(function (team) { return teamBlockHTML(team, g); }).join("") + "</div>";
    } else if (injuries.length) {
      more += '<h3 class="p-title">부상 리포트</h3><ul class="inj-list">' + injRowsHTML(injuries, true) + "</ul>";
    }

    // 경기 전망은 팀별 관전 포인트(팀 블록)보다 앞에, 배당보다도 위에 둔다.
    if (previewText) {
      preview += '<div class="gp">' +
        '<h3 class="gp-h">경기 전망</h3>' +
        '<p class="gp-t">' + md(previewText) + "</p>" +
        "</div>";
    }

    preview += oddsHTML(g);

    if (d.h2h && (d.h2h.summary || (d.h2h.games && d.h2h.games.length))) {
      var hg = (d.h2h.games || []).slice(0, 5).map(function (m) {
        return "<li><span class=\"h-date\">" + esc((m.date || "").replace(/-/g, ".")) + "</span>" +
          "<span class=\"h-teams\">" + esc(m.home || "") + " " + esc(m.score || "") + " " + esc(m.away || "") + "</span></li>";
      }).join("");
      more += '<h3 class="p-title">맞대결</h3>' +
        (d.h2h.summary ? '<p class="h-sum">' + esc(d.h2h.summary) + "</p>" : "") +
        (hg ? '<ul class="h-list">' + hg + "</ul>" : "");
    }

    if (d.note) more += '<p class="note">' + esc(d.note) + "</p>";

    // 경기 전에는 프리뷰만 보여준다. 진행 중에는 라이브 상황을 위에 두고,
    // 종료 후에는 결과를 위로 올린 뒤 경기 전 프리뷰를 아래에 보존한다.
    var body;
    // 경기 중·종료 카드에는 선발 라인업 판을 두지 않는다.
    // 경기 중에는 위쪽 '현재 선수 기록'에 선발 5명이 실시간으로 나와 중복되고,
    // 종료 카드에는 선수 기록·평점으로 충분하다. 선발 라인업은 경기 전 카드에서만 보여 준다.
    var lineup = liveNow || finalNow ? "" : startBoxHTML(g);
    if (liveNow) {
      body = liveSectionHTML(g) + lineup + pgMoreHTML("경기 전 브리핑", '<div class="pregame-body">' + preview + more + "</div>");
    } else if (finalNow) {
      // 종료 카드에는 선수 기록·평점이 이미 있으므로 선발 라인업 판은 그리지 않는다.
      // 제목은 경기 전·경기 중 카드와 같은 '경기 전 브리핑'으로 맞춘다.
      body = resultHTML(g) + postgameHTML(g) + pgMoreHTML("경기 전 브리핑", '<div class="pregame-body">' + preview + more + "</div>");
    } else {
      body = preview + lineup + (more ? '<details class="more"><summary>팀 정보 · 부상 · 맞대결</summary><div class="more-body">' + more + "</div></details>" : "");
    }

    return '<div class="cbox-outer"><div class="cbox">' + body + "</div></div>";
  }

  /* ── 일정 목록: 한 줄 = 한 경기 ────────────────────── */
  function rowHTML(g) {
    var p = parts(g.start);
    var dateStr = p.y + "-" + p.m + "-" + p.d;
    var when = shortDate(dateStr) + " (" + weekdayOf(dateStr) + ")";
    var sm = sportMeta(g.sport);
    var league = g.league || sm.name;
    var away = g.away ? g.away.name : "—";
    var home = g.home ? g.home.name : "—";
    var label = sm.name + " " + when + " " + p.hh + ":" + p.mm + ", 홈 " + home + " 대 원정 " + away +
      " — VERSUS 보기";

    var oddsChip = g.odds ? '<span class="mchip odds">배당</span>' : "";

    /* 👑 내가 점령한 리그(map.html 1위)의 경기 — 슬립에 담기 전에 '여기 걸면 +10%'가 보이게.
       정렬은 건드리지 않고 배지·테두리만. 데이터는 crown.js(지도와 같은 소스). */
    var crowned = false, crownRank = 0, crownPct = 0;
    try {
      var cu = window.clutchAuth && window.clutchAuth.currentUser;
      if (window.VERSUS_CROWN && cu) {
        crownRank = window.VERSUS_CROWN.rankOf(cu.uid, league) || 0;
        crownPct = (window.VERSUS_CROWN.RANKS || {})[crownRank] || 0;
        crowned = crownPct > 0;
      }
    } catch (e2) { /* 로그인 전·지도 데이터 없음 — 표시만 생략 */ }

    return '<li class="mrow-item' + (crowned ? ' is-crown' : '') + '" data-id="' + esc(g.id) + '">' +
      '<div class="mrow">' +
        '<span class="mrow-meta">' +
          '<span class="mwhen">' + esc(when) + " · <b>" + p.hh + ":" + p.mm + "</b></span>" +
          '<span class="mlg">' + esc(league) + (crowned ? '<span class="crown-badge r' + crownRank + '" title="내가 이 리그 ' + crownRank + '위 — 이 경기에 걸면 합산 배당 +' + crownPct + '%">👑 ' + crownRank + '위 +' + crownPct + '%</span>' : "") + "</span>" +
            '<span class="mpill" data-pill="' + esc(g.id) + '">' + livePillHTML(g) + "</span>" +
        "</span>" +
        '<button class="cbtn" type="button" aria-expanded="false" aria-controls="box-' + esc(g.id) + '"' +
        ' aria-label="' + esc(label) + '" data-id="' + esc(g.id) + '">' +
          '<span class="cbtn-label">' + VS_MARK + '</span>' +
          '<svg class="chev" width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">' +
          '<path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        "</button>" +
        '<span class="mtms">' +
          '<span class="tm home">' + favoriteButtonHTML(g.sport, home) + '<button class="team-link" type="button" data-team-focus="' + esc(home) + '" aria-label="' + esc(home + " 팀 현황 보기") + '">' + crestHTML(g, "home") + '<span class="tm-name">' + esc(home) + "</span></button></span>" +
          '<span class="mslot" data-slot="' + esc(g.id) + '">' + scoreSlotHTML(g) + "</span>" +
          '<span class="tm away">' + favoriteButtonHTML(g.sport, away) + '<button class="team-link" type="button" data-team-focus="' + esc(away) + '" aria-label="' + esc(away + " 팀 현황 보기") + '">' + crestHTML(g, "away") + '<span class="tm-name">' + esc(away) + "</span></button></span>" +
        "</span>" +
      "</div>" +
      '<div class="cbox-wrap" id="box-' + esc(g.id) + '"></div>' +
      "</li>";
  }

  // 한 줄의 점수 칸: 결과가 있으면 점수, 없으면 vs
  function scoreSlotHTML(g) {
    var r = g.result;
    if (r && (r.state === "final" || r.state === "live")) {
      return '<span class="mscore ' + (r.state === "final" ? "final" : "live") + '">' +
        "<b>" + esc(String(r.homeScore != null ? r.homeScore : "-")) + "</b>" +
        "<i>:</i>" +
        "<b>" + esc(String(r.awayScore != null ? r.awayScore : "-")) + "</b>" +
        "</span>";
    }
    return '<span class="vs" aria-hidden="true">vs</span>';
  }

  // 한 줄의 상태 칸: 진행 중이면 🔴 LIVE + 쿼터/남은 시간
  function livePillHTML(g) {
    var r = g.result;
    if (r && r.state === "live") {
      var detail = liveDetailNow(g);
      return '<span class="mlive">' +
        '<span class="lv"><span class="lv-dot" aria-hidden="true"></span>LIVE</span>' +
        (detail ? '<b class="mlive-t">' + esc(detail) + "</b>" : "") +
        "</span>";
    }
    if (g.id && LIVE.ended[g.id]) return '<span class="mend">종료</span>';
    return "";
  }

  function itemOf(id) {
    var items = elList.querySelectorAll(".mrow-item");
    for (var i = 0; i < items.length; i++) if (items[i].dataset.id === id) return items[i];
    return null;
  }

  function openItem(item) {
    var entry = gameEntry(item.dataset.id);
    if (!entry) return;
    var id = item.dataset.id;
    var wrap = item.querySelector(".cbox-wrap");
    var btn = item.querySelector(".cbtn");
    var label = btn.querySelector(".cbtn-label");

    window.clearTimeout(wrap._timer);
    wrap.innerHTML = boxHTML(entry.g);
    // 진행 중인 경기면 선수 기록·최근 플레이를 바로 받아 채운다
    if (entry.g.result && entry.g.result.state === "live") refreshLiveSummary(item, entry.g, false);
    else if (entry.g.result && entry.g.result.state === "final" &&
      (entry.g.sport === "basketball" || entry.g.sport === "soccer")) refreshPostgameSummary(item, entry.g, false);
    // 경기 전 카드도 열 때 ESPN summary 를 한 번 받아, 공식 선발이 이미 떴으면 바로 채운다
    if (entry.g.sport === "soccer" || entry.g.sport === "basketball") {
      loadLiveSummary(entry.g, false, function () { paintStarters(item, entry.g); });
    }
    item.classList.add("open");
    btn.setAttribute("aria-expanded", "true");
    label.textContent = "접기";

    wrap.style.height = "0px";
    void wrap.offsetHeight;
    wrap.style.height = wrap.scrollHeight + "px";
    wrap.style.opacity = "1";
    wrap._timer = window.setTimeout(function () {
      if (item.classList.contains("open")) wrap.style.height = "auto";
    }, 360);
  }

  function closeItem(item) {
    var wrap = item.querySelector(".cbox-wrap");
    var btn = item.querySelector(".cbtn");
    var label = btn.querySelector(".cbtn-label");

    item.classList.remove("open");
    btn.setAttribute("aria-expanded", "false");
    label.innerHTML = VS_MARK;

    window.clearTimeout(wrap._timer);
    if (!wrap.firstChild) { wrap.style.height = "0px"; wrap.style.opacity = "0"; return; }

    wrap.style.height = wrap.scrollHeight + "px";
    void wrap.offsetHeight;
    wrap.style.height = "0px";
    wrap.style.opacity = "0";
    wrap._timer = window.setTimeout(function () {
      if (!item.classList.contains("open")) wrap.innerHTML = "";
    }, 380);
  }

  // 한 번에 한 경기만 펼친다.
  // 펼친 경기의 맨 윗줄이 화면 위쪽에 오게 맞춘다(위 카드가 접히는 애니메이션 뒤에 한 번 더).
  function scrollRowToTop(item) {
    var go = function () {
      if (!item.classList.contains("open")) return;
      var head = document.querySelector("header.top");
      var offset = (head ? head.getBoundingClientRect().height : 60) + 6;
      var top = item.getBoundingClientRect().top + window.pageYOffset - offset;
      window.scrollTo(0, Math.max(0, top));
    };
    window.requestAnimationFrame(go);
    window.setTimeout(go, 400);
  }

  function toggleItem(item) {
    var id = item.dataset.id;
    var willOpen = !item.classList.contains("open");

    Array.prototype.forEach.call(elList.querySelectorAll(".mrow-item.open"), function (other) {
      if (other !== item) closeItem(other);
    });

    if (willOpen) {
      openItem(item);
      scrollRowToTop(item);
      state.openId = id;
      writeHash(stateRoutePrefix() + "/" + id, true);
    } else {
      closeItem(item);
      state.openId = null;
      writeHash(stateRoutePrefix(), true);
    }
  }

  function bindRows() {
    Array.prototype.forEach.call(elList.querySelectorAll(".mrow-item"), function (item) {
      item.querySelector(".mrow").addEventListener("click", function (e) {
        if (e.target.closest && e.target.closest(".fav-toggle, .team-link")) return;
        toggleItem(item);
      });
    });
  }

  /* ── 빈 상태 ───────────────────────────────────────── */
  function emptyState(day, sport) {
    var games = gamesOf(day);
    var meta = sport ? sportMeta(sport) : { id: null, name: "전체", icon: "🗓️" };
    var label = longDate(day);

    // 야구는 비시즌이라 실제 경기가 없다. 배구는 V리그 일정을 받은 날만 보여준다.
    if (sport === "baseball") {
      return {
        ico: "⚾",
        title: "비시즌 — 실제 경기 없음",
        desc: "KBO 정규시즌·포스트시즌이 끝나 " + label + "에는 실제 경기가 없습니다. 시즌 일정이 나오면 실제 데이터로 채웁니다.",
        cta: null
      };
    }
    if (sport === "volleyball" && !GAMES.some(function (e) { return e.g.sport === "volleyball"; })) {
      return {
        ico: "🏐",
        title: "V리그 일정 정보를 아직 못 가져왔습니다",
        desc: "KOVO 공식 일정 연동이 아직 되지 않아 " + label + " 배구 경기를 채우지 못했습니다. 확인되는 대로 실제 일정으로 채웁니다.",
        cta: null
      };
    }

    if (day < todayStr()) {
      var upcoming = DAYS.filter(function (d) {
        return d.date >= todayStr() && gamesOf(d.date).length > 0;
      })[0];
      return {
        ico: "🗓️",
        title: label + "은 지난 날짜예요",
        desc: "지난 날짜의 브리핑은 제공하지 않습니다. 오늘이나 그 이후 날짜를 골라 주세요.",
        cta: upcoming ? { type: "day", id: upcoming.date, label: longDate(upcoming.date) + " 브리핑 보기" } : null
      };
    }

    if (!games.length) {
      var next = DAYS.filter(function (d) {
        return d.date > day && gamesOf(d.date).length > 0;
      })[0];
      var prev = DAYS.slice().reverse().filter(function (d) {
        return d.date < day && gamesOf(d.date).length > 0;
      })[0];
      var target = next || prev;
      return {
        ico: "🗓️",
        title: "이 날짜 브리핑은 아직이에요",
        desc: label + " 경기 브리핑이 아직 올라오지 않았습니다. 브리핑은 보통 경기 당일 아침에 정리됩니다.",
        cta: target ? {
          type: "day", id: target.date,
          label: longDate(target.date) + " 브리핑 보기"
        } : null
      };
    }

    var others = SPORTS.filter(function (s) {
      return s.id !== sport && games.some(function (g) { return g.sport === s.id; });
    });

    return {
      ico: meta.icon || "🗓️",
      title: label + "엔 " + meta.name + " 경기가 없어요",
      desc: others.length
        ? "다른 종목은 준비되어 있습니다. " + others.map(function (s) { return s.name; }).join(" · ") + " 탭에서 확인하세요."
        : "이 날은 등록된 " + meta.name + " 경기가 없습니다. 다음 브리핑에서 확인하세요.",
      cta: others.length ? { type: "sport", id: others[0].id, label: others[0].name + " 경기 보기" } : null
    };
  }

  function showEmpty(e) {
    elEmptyIco.textContent = e.ico;
    elEmptyTitle.textContent = e.title;
    elEmptyDesc.textContent = e.desc;
    if (e.cta) {
      elEmptyCta.hidden = false;
      elEmptyCta.textContent = e.cta.label;
      elEmptyCta.dataset.ctaType = e.cta.type;
      elEmptyCta.dataset.ctaId = e.cta.id;
    } else {
      elEmptyCta.hidden = true;
      elEmptyCta.removeAttribute("data-cta-type");
      elEmptyCta.removeAttribute("data-cta-id");
    }
    elEmpty.hidden = false;
  }

  /* ── 홈: 종목 선택 타일 ─────────────────────────────── */
  // 홈(종목 선택) 첫 화면의 정체성 — 무엇을 해 주는 사이트인지 한 줄로 먼저 읽히게.
  function homeLeadHTML() {
    var names = SPORTS.map(function (s) { return s.name; }).join("·");
    return '<span class="hl-title"><b>' + esc(names) + '</b> 오늘 경기의 두 팀 상태와 변수를 한눈에 정리합니다.</span>' +
      '<span class="hl-sub">승자 예측 없이 두 팀을 같은 무게로 · 아래에서 종목을 고르면 그날 일정이 열립니다.</span>';
  }

  // 종목 타일의 한 줄 요약: 그 날짜·그 종목 경기의 리그명을 모아 보여준다.
  function leagueLine(gs) {
    if (!gs.length) return "이 날짜엔 경기가 없어요";
    var names = [];
    gs.forEach(function (g) {
      var n = g.league || sportMeta(g.sport).name;
      if (names.indexOf(n) < 0) names.push(n);
    });
    return names.length > 2
      ? names.slice(0, 2).join(" · ") + " 외 " + (names.length - 2)
      : names.join(" · ");
  }

  // 경기 카드의 출처: espn / kovo = 실제 데이터
  function isReal(g) { return g && (g.source === "espn" || g.source === "kovo" || g.source === "thesportsdb"); }

  function sourceBadge(gs) {
    if (!gs.length) return "";
    return '<span class="tile-src real">실제</span>';
  }

  function tileHTML(s, gs) {
    var n = gs.length;
    var count = n ? n + "경기" : "경기 없음";
    var sub = leagueLine(gs);
    if (s.id === "baseball") { count = "비시즌"; sub = "실제 경기 없음"; }
    else if (s.id === "volleyball" && !GAMES.some(function (e) { return e.g.sport === "volleyball"; })) {
      sub = "V리그 일정 연동 전";
    }
    var src = sourceBadge(gs);
    var srcText = !n ? "" : " 실제 데이터";
    return '<button class="tile' + (n ? "" : " none") + '" type="button" data-sport="' + esc(s.id) + '"' +
      ' aria-label="' + esc(s.name) + " " + count + ", " + esc(sub) + esc(srcText) + '">' +
      '<span class="tile-ico" aria-hidden="true">' + esc(s.icon) + "</span>" +
      '<span class="tile-body">' +
        '<span class="tile-top">' +
          '<b class="tile-name">' + esc(s.name) + "</b>" +
          src +
          '<span class="tile-live" hidden></span>' +
          '<span class="tile-cnt">' + count + "</span>" +
        "</span>" +
        '<span class="tile-sub">' + esc(sub) + "</span>" +
      "</span>" +
      '<span class="tile-go" aria-hidden="true">›</span>' +
      "</button>";
  }

  function renderHome() {
    var all = gamesOf(state.day);

    if (!all.length) {
      elHomeLead.hidden = true;
      elList.innerHTML = "";
      showEmpty(emptyState(state.day, null));
      return;
    }

    elHomeLead.innerHTML = homeLeadHTML();
    elHomeLead.hidden = false;
    elEmpty.hidden = true;

    elList.innerHTML = '<div class="tiles">' + SPORTS.map(function (s) {
      return tileHTML(s, all.filter(function (g) { return g.sport === s.id; }));
    }).join("") + "</div>";

    Array.prototype.forEach.call(elList.querySelectorAll(".tile"), function (tile) {
      tile.addEventListener("click", function () { selectSport(tile.dataset.sport); });
    });
  }

  /* ── 홈: 지금 진행 중인 경기 줄 ───────────────────────
     첫 화면에서 종목을 고르지 않고도 진행 중 경기로 바로 들어가게 한다.
     줄 하나가 곧 그 경기의 주소(#종목/경기id)라, 누르면 그 종목 목록이 열리면서
     그 경기 브리핑이 펼쳐진다. 진행 중인 경기가 없으면 블록 자체를 숨긴다(지금처럼
     실시간 줄이 상태만 알린다). */
  function homeLiveEntries() {
    var t = todayStr(), y = addDays(t, -1);
    var out = [];
    GAMES.forEach(function (e) {
      if (e.date !== t && e.date !== y) return;
      var g = e.g;
      if (!g || !g.sport || !g.result || g.result.state !== "live") return;
      out.push(e);
    });
    // 오늘 경기를 먼저, 같은 날은 시작 시각 순(진행 중 경기가 오래된 것부터)
    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return new Date(a.g.start) - new Date(b.g.start);
    });
    return out;
  }

  function homeLiveRowHTML(e) {
    var g = e.g, r = g.result || {};
    var sm = sportMeta(g.sport);
    var league = g.league || sm.name;
    var away = g.away ? g.away.name : "—";
    var home = g.home ? g.home.name : "—";
    var a = r.awayScore != null ? String(r.awayScore) : "-";
    var h = r.homeScore != null ? String(r.homeScore) : "-";
    // 남은 시간은 받아 둔 기준점에서 1초씩 줄여 그린다(폴링 사이에도 시계가 흐르게)
    var detail = liveDetailNow(g);
    // 목록 줄·펼친 박스와 같은 방향 — 홈 팀(점수)이 왼쪽, 원정 팀이 오른쪽.
    var label = sm.name + " " + league + ", " + home + " " + h + " 대 " + a + " " + away +
      (detail ? " (" + detail + ")" : "") + " — 이 경기 브리핑 열기";
    return '<li>' +
      '<a class="hl-row" data-live="' + esc(g.id) + '" href="#' + esc(g.sport) + "/" + encodeURIComponent(g.id) + '"' +
      ' aria-label="' + esc(label) + '">' +
        '<span class="hl-meta">' +
          '<span class="hl-ico" aria-hidden="true">' + esc(sm.icon) + "</span>" +
          '<span class="hl-lg">' + esc(league) + "</span>" +
          (detail ? '<span class="hl-ph">' + esc(detail) + "</span>" : "") +
          '<span class="hl-go" aria-hidden="true">' + VS_MARK + " ›</span>" +
        "</span>" +
        '<span class="hl-teams">' +
          '<span class="hl-tm home">' + crestHTML(g, "home") + '<span class="hl-name">' + esc(home) + "</span></span>" +
          '<span class="hl-score"><b>' + esc(h) + "</b><i>:</i><b>" + esc(a) + "</b></span>" +
          '<span class="hl-tm away">' + crestHTML(g, "away") + '<span class="hl-name">' + esc(away) + "</span></span>" +
        "</span>" +
      "</a></li>";
  }

  var HOME_LIVE_SIG = null;
  var HOME_LIVE_MAX = 4;   // 첫 화면이 LIVE 목록으로만 채워지지 않게 4줄까지만

  function paintHomeLive() {
    if (!elHomeLive) return;
    // 홈은 종목 선택 화면일 때만, 그리고 그 날짜에 진행 중인 경기가 있을 때만
    var t = todayStr(), y = addDays(t, -1);
    var isHome = state.sport === null && !state.favorites && !state.allSports &&
      (state.day === t || state.day === y);
    var entries = isHome ? homeLiveEntries() : [];
    if (!entries.length) {
      if (!elHomeLive.hidden) elHomeLive.innerHTML = "";
      elHomeLive.hidden = true;
      HOME_LIVE_SIG = null;
      return;
    }
    elHomeLive.hidden = false;
    var shown = entries.slice(0, HOME_LIVE_MAX);
    var rest = entries.length - shown.length;
    // 점수·진행 시각이 그대로면 다시 그리지 않는다(10초 갱신 때 포커스가 튀지 않게)
    var sig = shown.map(function (e) {
      var r = e.g.result || {};
      return e.g.id + "|" + r.awayScore + "|" + r.homeScore + "|" + (r.detail || "");
    }).join("~") + "#" + rest;
    if (sig === HOME_LIVE_SIG) return;
    HOME_LIVE_SIG = sig;
    elHomeLive.innerHTML = '<p class="hl-hint">경기를 누르면 그 경기 브리핑이 바로 열립니다.</p>' +
      '<ul class="hl-rows">' + shown.map(homeLiveRowHTML).join("") +
        (rest > 0 ? '<li><a class="hl-more" href="#all" aria-label="' +
          esc("진행 중인 경기 " + entries.length + "개 중 " + shown.length + "개를 보여 주고 있습니다. 전체 일정 " + gamesOf(state.day).length + "경기 보기") +
          '">나머지 ' + rest + '경기 전체 일정에서 보기 <span aria-hidden="true">›</span></a></li>' : "") +
      "</ul>";
  }

  /* ── 리그 필터 ─────────────────────────────────────
     같은 날 한 종목에 리그가 여럿이면(축구 4~5개) 목록 위에 리그 칩을 둔다.
     칩은 그날 그 종목의 경기만 대상으로 하고, 다른 날·다른 종목으로 옴기면 풀린다. */
  function leagueOf(g) {
    return String((g && g.league) || (g ? sportMeta(g.sport).name : ""));
  }

  function leagueFullName(key, games) {
    for (var i = 0; i < games.length; i++) {
      if (leagueOf(games[i]) === key && games[i].leagueFull) return games[i].leagueFull;
    }
    return key;
  }

  // 지금 화면(종목·전체)의 그날 경기 전체
  function scopedGames() {
    return state.allSports ? gamesOf(state.day) : (state.sport ? gamesIn(state.day, state.sport) : []);
  }

  // 리그 필터를 적용한 목록 — 그 리그에 경기가 없으면 필터를 풀고 전체를 돌려준다.
  function visibleGames() {
    var all = scopedGames();
    if (!state.league) return all;
    var out = all.filter(function (g) { return leagueOf(g) === state.league; });
    if (!out.length) { state.league = null; return all; }
    return out;
  }

  function leagueChipsHTML(games) {
    // 칩 순서는 그 리그 첫 경기의 시작 시각 순으로 고정한다(경기 상태로 순서가 흔들리지 않게).
    var keys = [], firstAt = {};
    games.forEach(function (g) {
      var k = leagueOf(g);
      if (keys.indexOf(k) < 0) { keys.push(k); firstAt[k] = Infinity; }
      var t = new Date(g.start).getTime();
      if (isFinite(t) && t < firstAt[k]) firstAt[k] = t;
    });
    keys.sort(function (a, b) { return firstAt[a] - firstAt[b]; });
    if (keys.length < 2) return "";

    var html = '<div class="lg-chips" role="group" aria-label="리그 선택">' +
      '<button type="button" class="lchip' + (state.league ? "" : " on") + '" data-league="" ' +
      'aria-pressed="' + (state.league ? "false" : "true") + '">전체 <span class="n">' + games.length + "</span></button>";
    keys.forEach(function (k) {
      var n = games.filter(function (g) { return leagueOf(g) === k; }).length;
      var on = state.league === k;
      var full = leagueFullName(k, games);
      html += '<button type="button" class="lchip' + (on ? " on" : "") + '" data-league="' + esc(k) + '" ' +
        'aria-pressed="' + (on ? "true" : "false") + '" title="' + esc(full) + '">' +
        (full.length > 10 ? esc(k) : esc(full)) + ' <span class="n">' + n + "</span></button>";
    });
    return html + "</div>";
  }

  function bindLeagueChips() {
    Array.prototype.forEach.call(elList.querySelectorAll(".lchip"), function (chip) {
      chip.addEventListener("click", function () {
        var k = chip.dataset.league || null;
        state.league = (!k || state.league === k) ? null : k;
        render();
      });
    });
  }

  /* ── 일정 목록 화면 ─────────────────────────────────── */
  function renderSchedule() {
    var all = scopedGames();
    var games = visibleGames();
    var chips = leagueChipsHTML(all);

    if (!games.length) {
      elList.innerHTML = "";
      showEmpty(emptyState(state.day, state.allSports ? null : state.sport));
      return;
    }

    elEmpty.hidden = true;
    elList.innerHTML = chips +
      '<p class="list-hint">경기 줄 오른쪽 <b>VERSUS</b>를 누르면 그 경기의 브리핑이 열립니다.</p>' +
      '<ul class="rows">' + games.map(rowHTML).join("") + "</ul>";
    bindLeagueChips();
    bindRows();

    if (state.openId) {
      var item = itemOf(state.openId);
      if (item) openItem(item);
    }
  }

  function favoriteGames() {
    var today = todayStr();
    return GAMES.filter(function (entry) {
      if (entry.date < today) return false;
      var g = entry.g;
      if (!g || !g.sport) return false;
      return isFavorite(g.sport, g.away && g.away.name) || isFavorite(g.sport, g.home && g.home.name);
    }).sort(function (a, b) {
      var aLive = a.g.result && a.g.result.state === "live";
      var bLive = b.g.result && b.g.result.state === "live";
      if (aLive !== bLive) return aLive ? -1 : 1;
      return new Date(a.g.start) - new Date(b.g.start);
    });
  }

  function renderFavorites() {
    var entries = favoriteGames();
    if (!FAVORITES.length) {
      state.openId = null;
      elList.innerHTML = "";
      showEmpty({
        ico: "★",
        title: "아직 즐겨찾기한 팀이 없습니다",
        desc: "경기 카드를 열고 팀 이름 옆 별을 눌러 추가하세요.",
        cta: null
      });
      return;
    }
    if (!entries.length) {
      state.openId = null;
      elList.innerHTML = favoriteNotificationControlHTML();
      showEmpty({
        ico: "🗓️",
        title: "오늘 이후 즐겨찾기 팀 경기가 없습니다",
        desc: "새 일정이 등록되면 이 화면에 표시됩니다.",
        cta: null
      });
      return;
    }

    elEmpty.hidden = true;
    elList.innerHTML = favoriteNotificationControlHTML() +
      '<p class="list-hint">즐겨찾기 팀 경기 · 진행 중인 경기가 먼저 표시됩니다.</p>' +
      '<ul class="rows">' + entries.map(function (entry) { return rowHTML(entry.g); }).join("") + "</ul>";
    bindRows();

    if (state.openId) {
      var item = itemOf(state.openId);
      if (item) openItem(item);
      else state.openId = null;
    }
  }

  /* ── 데이터 출처 칩 ────────────────────────────────── */
  // 지금 화면에 놓인 경기가 모두 ESPN 실제 데이터면 그렇게 표시하고,
  // 지금 화면에 놓인 경기의 출처를 표시한다.
  function renderDataChip() {
    var scope = state.favorites
      ? favoriteGames().map(function (entry) { return entry.g; })
      : (state.sport ? gamesIn(state.day, state.sport) : gamesOf(state.day));
    var sources = {};
    scope.forEach(function (g) { if (g.source) sources[g.source] = 1; });
    var label;
    if (!scope.length) label = "데이터 없음";
    else if (Object.keys(sources).length === 1) {
      label = sources.espn ? "ESPN 실제 데이터" : (sources.kovo ? "KOVO 실제 데이터" : "실제 데이터");
    } else label = "실제 데이터";
    elDataChip.textContent = label;
    elDataChip.classList.toggle("real", scope.length > 0);
  }

  /* ── 렌더 ──────────────────────────────────────────── */
  function render() {
    var isFavorites = !!state.favorites;
    var isAll = !!state.allSports;
    var isHome = state.sport === null && !isFavorites && !isAll;

    if (elWeek) elWeek.hidden = isFavorites;

    elBrandDate.textContent = state.day.replace(/-/g, ".") + " " + weekdayOf(state.day);
    renderDataChip();

    renderStrip();
    renderTabs();

    // 패널의 이름표(접근성): 홈 = 종목 선택 영역, 목록 = 선택된 탭
    var active = elTabs.querySelector('.tab[aria-selected="true"]');
    if (!isHome && active) {
      elPanel.setAttribute("role", "tabpanel");
      elPanel.setAttribute("aria-labelledby", active.id);
      elPanel.removeAttribute("aria-label");
    } else {
      elPanel.setAttribute("role", "region");
      elPanel.removeAttribute("aria-labelledby");
      elPanel.setAttribute("aria-label", "종목 선택");
    }

    if (isHome) {
      elBack.hidden = true;
      elTitle.innerHTML = "<em>" + longDate(state.day) + "</em> 종목 선택";
      renderHome();
    } else if (isFavorites) {
      elBack.hidden = false;
      elTitle.textContent = "즐겨찾기";
      elHomeLead.hidden = true;
      renderFavorites();
    } else if (isAll) {
      elBack.hidden = false;
      elTitle.innerHTML = "<em>" + longDate(state.day) + "</em> 전체 · " + visibleGames().length + "경기";
      elHomeLead.hidden = true;
      renderSchedule();
    } else {
      elBack.hidden = false;
      elTitle.innerHTML = "<em>" + longDate(state.day) + "</em> " + esc(sportMeta(state.sport).name) +
        " · " + visibleGames().length + "경기";
      elHomeLead.hidden = true;
      renderSchedule();
    }

    paintLive();
  }

  /* ── 실시간 점수(ESPN 공개 스코어보드) ───────────────
     · 페이지를 열 때와, 진행 중인 경기가 있으면 10초마다(없으면 30초마다) 오늘·어제
       경기의 ESPN 스코어보드를 받아 data.js 의 경기(result)에 덮어쓴 뒤, 화면의 점수 자리만 다시 그립니다.
     · 받은 남은 시간(예: "4Q 10:32")은 기준점으로 잡아 두고 1초마다 줄여 그립니다.
       그래서 다음 응답이 오기 전에도 경기 시계가 저절로 흐릅니다.
     · 탭이 백그라운드면 요청하지 않고, 다시 보일 때(visibilitychange·focus) 바로 한 번 받습니다.
     · 실패(CORS·네트워크·응답 형식)하면 기존 정적 data.js 표시를 그대로 두고
       실시간 줄에만 살짝 알려 줍니다.
     · 배구(KOVO)·야구는 ESPN 에 없어 건드리지 않습니다. */
  var ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/";
  var LIVE_MS = 10000;          // 진행 중일 때 자동 갱신 간격(10초)
  var LIVE_IDLE_MS = 30000;     // 진행 시간대가 아닐 때(쓸데없는 요청을 줄인다)
  var LIVE_TIMEOUT = 9000;      // 요청 하나의 제한 시간
  var LIVE_STALE_MS = 60000;    // 마지막 성공 이후 1분 넘게 오류면 연결 지연을 표시
  var DATED_TTL = 5 * 60 * 1000;
  var LIVE_SUM_TTL = 8000;      // 펼친 박스의 선수 기록·최근 플레이 캐시(10초 갱신에 맞춤)

  // data.js 의 league 값 → ESPN 경로
  var SOCCER_PATH = {
    EPL: "eng.1", PREMIERLEAGUE: "eng.1",
    LALIGA: "esp.1", LIGA: "esp.1",
    UCL: "uefa.champions", CHAMPIONSLEAGUE: "uefa.champions",
    BUNDES: "ger.1", BUNDESLIGA: "ger.1", SERIEA: "ita.1", LIGUE1: "fra.1",
    UEL: "uefa.europa", EUROPALEAGUE: "uefa.europa"
  };

  var LIVE = {
    ended: {},        // 이 화면에서 진행 중→종료로 바뀐 경기 id
    timer: null,
    busy: false,
    lastOk: null,
    err: null,
    dated: {},        // "path|YYYYMMDD" → { at, events }
    sum: {},          // "path|id" → { at, data:{plays,box}, err }  (선수 기록·최근 플레이)
    sumBusy: {},      // 같은 키의 summary 요청이 진행 중인지
    kovoBusy: false,
    kovoRetry: null,
    kovoRelay: {}   // KOVO 경기번호 → { at, set, plays:[], homeCode, err }  (배구 랠리 중계)
    ,benchOpen: {}   // "경기id|팀약어" → 교체명단을 펼쳐 두었는지 (10초 갱신에도 유지)
    ,clock: {}       // 경기id → { head:"4Q", left:초, at:기준시각 }  남은 시간을 1초씩 줄일 기준점
  };

  var KOVO_API = "https://user-api.kovo.co.kr";
  var KOVO_RELAY_TTL = 20000;   // 랠리 중계 캐시(같은 세트면 20초 재사용)

  function espnPathOf(g) {
    if (!g || !g.espnId) return null;
    var lg = String(g.league || "").toUpperCase().replace(/\s+/g, "");
    if (g.sport === "basketball") return lg === "NBA" ? "basketball/nba" : null;
    if (g.sport === "soccer") return SOCCER_PATH[lg] ? "soccer/" + SOCCER_PATH[lg] : null;
    return null;
  }

  // 오늘·어제(KST) 중 ESPN 에 있는 경기만 갱신 대상
  function liveCandidates() {
    var t = todayStr(), y = addDays(t, -1);
    var out = [];
    GAMES.forEach(function (e) {
      if (e.date !== t && e.date !== y) return;
      var path = espnPathOf(e.g);
      if (path) out.push({ g: e.g, date: e.date, path: path });
    });
    return out;
  }

  function sportOfPath(path) {
    return path.indexOf("basketball") === 0 ? "basketball" : "soccer";
  }

  function fetchJSON(url) {
    if (typeof fetch !== "function") return Promise.reject(new Error("fetch 없음"));
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var t = window.setTimeout(function () { if (ctl) ctl.abort(); }, LIVE_TIMEOUT);
    return fetch(url, { mode: "cors", cache: "no-store", signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        window.clearTimeout(t);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }, function (e) { window.clearTimeout(t); throw e; });
  }

  function fetchKovoJSON(path) {
    if (typeof fetch !== "function") return Promise.reject(new Error("fetch 없음"));
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var t = window.setTimeout(function () { if (ctl) ctl.abort(); }, LIVE_TIMEOUT);
    return fetch(KOVO_API + path, {
      mode: "cors", cache: "no-store", signal: ctl ? ctl.signal : undefined,
      headers: {
        "X-Service-Name": "user",
        "X-Site-Origin": location.origin,
        "Accept-Language": "ko"
      }
    }).then(function (r) {
      window.clearTimeout(t);
      if (!r.ok) throw new Error("KOVO HTTP " + r.status);
      return r.json();
    }, function (e) {
      window.clearTimeout(t);
      throw e;
    }).then(function (j) {
      if (!j || !j.result || Number(j.result.status) !== 200 || !Array.isArray(j.payload)) {
        throw new Error("KOVO 응답 형식 오류");
      }
      return j.payload;
    });
  }

  // KOVO 랠리 중계(/stat/real-time)는 payload 가 배열이 아니라 객체라 따로 받는다.
  function fetchKovoPayload(path) {
    if (typeof fetch !== "function") return Promise.reject(new Error("fetch 없음"));
    var ctl = typeof AbortController === "function" ? new AbortController() : null;
    var t = window.setTimeout(function () { if (ctl) ctl.abort(); }, LIVE_TIMEOUT);
    return fetch(KOVO_API + path, {
      mode: "cors", cache: "no-store", signal: ctl ? ctl.signal : undefined,
      headers: {
        "X-Service-Name": "user",
        "X-Site-Origin": location.origin,
        "Accept-Language": "ko"
      }
    }).then(function (r) {
      window.clearTimeout(t);
      if (!r.ok) throw new Error("KOVO HTTP " + r.status);
      return r.json();
    }, function (e) {
      window.clearTimeout(t);
      throw e;
    }).then(function (j) {
      if (!j || !j.result || Number(j.result.status) !== 200 || !j.payload) {
        throw new Error("KOVO 응답 형식 오류");
      }
      return j.payload;
    });
  }

  // KOVO 랠리 중계 주소. rset(세트)을 넣으면 그 세트 기록만 온다.
  // sort[] 파라미터를 넣으면 서버가 400 으로 거절하므로 넣지 않는다.
  function kovoRelayPath(m) {
    var q = [
      "season=" + encodeURIComponent(String((m.season && m.season.value) || "")),
      "round=" + encodeURIComponent(String(m.round == null ? 0 : m.round)),
      "gnum=" + encodeURIComponent(String(m.number)),
      "gcode=" + encodeURIComponent(String(m.match || "001")),
      "hcode=" + encodeURIComponent(String(m.homeTeam.code)),
      "acode=" + encodeURIComponent(String(m.awayTeam.code)),
      "rset=" + encodeURIComponent(String(Number(m.currentSet) || 1)),
      "page=0", "size=1000"
    ];
    return "/stat/real-time?" + q.join("&");
  }

  // KOVO 기록 코드 → 한국어 설명 (KOVO 공식 사이트 문자중계와 같은 표기)
  var KOVO_ERR = {
    er0: "기타범실", er1: "아웃", er2: "로테이션범실", er3: "아웃", er4: "포히트",
    er5: "라인오버", er6: "네트터치", er7: "드리블", er8: "아웃오브포지션", er9: "스크린",
    era: "기타범실", erb: "아웃", erc: "로테이션", erd: "네트걸림", ere: "포히트",
    erf: "라인오버", erg: "네트터치", erh: "더블컨텍트", eri: "아웃오브포지션",
    erj: "스크린", erk: "캐치볼", erl: "오버네트"
  };
  var KOVO_ACT = {
    DF: "디그", RR: "리시브", SS: "세트",
    VV: "서브", VS: "스파이크서브", AA: "오픈", AC: "퀵오픈", AT: "시간차",
    AE: "이동", AQ: "속공", AW: "백어택", AZ: "백어택",
    BB: "블로킹", BA: "블로킹어시스트", BT: "유효블로킹",
    TO: "팀실패", OP: "팀",
    CY: "벌칙", CR: "세트퇴장", CO: "교체", CI: "투입", CT: "타임", CW: "경고", CC: "경기퇴장"
  };
  var KOVO_SIMPLE = { CY: 1, CR: 1, CO: 1, CI: 1, CT: 1, CW: 1, CC: 1 };

  function livePlayMarkerHTML(sport, play) {
    var isError = !!play.error;
    var isScore = !!(play.scoring || play.score);
    var icon = isError ? "💀" : (isScore ? (sport === "basketball" ? "🏀" : (sport === "volleyball" ? "🏐" : "")) : "");
    if (!icon) return "";
    var label = isError ? (sport === "volleyball" ? "배구 범실" : "농구 턴오버") :
      (sport === "volleyball" ? "배구 득점" : "농구 득점");
    return '<span class="bp-mark" role="img" aria-label="' + label + '">' + icon + "</span>";
  }

  function kovoRelayLabel(action, result, grade) {
    var a = String(action || ""), r = String(result || ""), g = String(grade == null ? "" : grade);
    if (a === "ST") return "세트 시작";
    if (a === "ET") return "세트 종료";
    var base = KOVO_ACT[a];
    if (!base) return "";
    if (KOVO_SIMPLE[a]) return base;              // 벌칙·교체·타임 등은 결과 표기를 붙이지 않는다
    if (a === "TO" || a === "OP") {              // 팀 단위 득점·실점
      if (r === "suc") return base + "득점";
      if (KOVO_ERR[r]) return base + " " + KOVO_ERR[r];
      if (r === "tot") return base + " 시도";
      return base;
    }
    var out = base;
    if (r === "tot") return out + " 시도";
    if (KOVO_ERR[r]) return out + " " + KOVO_ERR[r];
    if (r === "exc") return out + (a === "RR" ? " 정확" : (a === "SS" ? " 성공" : ""));
    if (r === "fal") return out + " 실패";
    if (r === "suc") out += " 성공";
    else if (r === "blk") out += " 시도";
    if (g === "1") return out + " 득점";
    if (g === "2") return out + " 2득점";
    return out;
  }

  // 랠리 기록을 화면용 목록으로. 점수가 난 랠리와 타임·교체 같은 사건만 남긴다.
  function parseKovoRelay(p, m) {
    var feed = (p && Array.isArray(p.feed)) ? p.feed : [];
    var homeCode = String((m.homeTeam && m.homeTeam.code) || "");
    var home = 0, away = 0, all = [];
    feed.forEach(function (x) {
      var grade = Number(x.rgrade) || 0;
      var label = kovoRelayLabel(x.raction, x.raresult, x.rgrade);
      if (!label) {
        if (!grade) return;
        label = grade === 2 ? "2득점" : "득점";
      }
      var mine = String(x.rtcode) === homeCode;
      if (grade === 1 || grade === 2) {
        if (mine) home += grade; else away += grade;
      }
      var who = (Number(x.rbnum) > 0 && x.rpname) ? (x.rbnum + ". " + x.rpname + " ") : "";
      all.push({
        text: who + label,
        home: mine,
        score: grade > 0,
        error: !!KOVO_ERR[String(x.raresult || "").toLowerCase()] || /실패|범실/.test(label),
        hs: home,
        as: away,
        set: Number((p.game && p.game.setIng) || m.currentSet) || 0
      });
    });
    // 점수 랠리 + 작전타임·교체·경고·세트 시작/종료만 화면에 남긴다
    var keep = all.filter(function (x) {
      return x.score || /타임|교체|투입|경고|벌칙|퇴장|세트 시작|세트 종료/.test(x.text);
    });
    return {
      at: Date.now(),
      // 라벨은 요청한 세트(rset)를 따른다. 경기 상태의 setIng 는 세트가 바뀐 직후 먼저 올라가서
      // 아직 이전 세트 기록을 받은 경우와 어긋난다.
      set: Number(m.currentSet) || Number(p.game && p.game.setIng) || 0,
      homeCode: homeCode,
      plays: keep.slice(-40).reverse(),
      hs: home,
      as: away,
      err: null
    };
  }

  function notifyFavoriteVolleyballPoint(number, previous, next) {
    if (!previous || !Array.isArray(previous.plays) || !previous.plays.length || !next) return;
    var awayBefore = Number(previous.as) || 0, homeBefore = Number(previous.hs) || 0;
    var awayNow = Number(next.as) || 0, homeNow = Number(next.hs) || 0;
    if (awayBefore === awayNow && homeBefore === homeNow) return;
    var entry = GAMES.filter(function (item) {
      return item.g && item.g.sport === "volleyball" &&
        String((item.g.result && item.g.result.kovoNumber) || item.g.id.replace("vball-kovo-", "")) === String(number);
    })[0];
    if (!entry) return;
    var homeScored = homeNow > homeBefore;
    var team = homeScored ? entry.g.home : entry.g.away;
    var score = homeNow + "-" + awayNow;   // 화면과 같은 홈-원정 순서
    sendFavoriteNotification(entry.g, "point-" + next.set + "-" + score,
      "🏐 배구 득점", (team && team.name || (homeScored ? "홈팀" : "원정팀")) + " 득점 · " + next.set + "세트 " + score);
  }

  // 진행 중 배구 경기의 현재 세트 랠리 중계를 받아 둔다(30초 주기 안에서 20초 캐시).
  function loadKovoRelay(m, force) {
    var num = String(m.number);
    var cur = LIVE.kovoRelay[num] || null;
    var set = Number(m.currentSet) || 0;
    if (!force && cur && !cur.err && cur.set === set && Date.now() - cur.at < KOVO_RELAY_TTL) {
      return Promise.resolve(cur);
    }
    if (cur && cur.busy) return Promise.resolve(cur);
    var mark = cur || { at: 0, set: set, plays: [], hs: 0, as: 0, err: null };
    mark.busy = true;
    LIVE.kovoRelay[num] = mark;
    return fetchKovoPayload(kovoRelayPath(m)).then(function (p) {
      var next = parseKovoRelay(p, m);
      notifyFavoriteVolleyballPoint(num, cur, next);
      LIVE.kovoRelay[num] = next;
      return next;
    }, function (e) {
      LIVE.kovoRelay[num] = {
        at: Date.now(), set: set, homeCode: mark.homeCode,
        plays: mark.set === set ? (mark.plays || []) : [],
        hs: mark.set === set ? (mark.hs || 0) : 0, as: mark.set === set ? (mark.as || 0) : 0,
        err: String((e && e.message) || e)
      };
      return LIVE.kovoRelay[num];
    });
  }

  // 배구 카드의 '최근 랠리' 목록
  function kovoRelayHTML(g) {
    if (g.sport !== "volleyball") return "";
    var num = g.result && g.result.kovoNumber;
    var r = num ? LIVE.kovoRelay[String(num)] : null;
    var head = '<h4 class="lb-sub">최근 랠리 <span class="lb-sub-note">' +
      (r && r.set ? esc(r.set + "세트") + " · " : "") + "KOVO 문자중계</span></h4>";
    if (!r) return head + '<p class="lb-none">랠리 중계를 불러오는 중…</p>';
    var plays = r.plays || [];
    if (!plays.length) {
      var kovoLink = '<a href="https://kovo.co.kr/games/v-leagues/schedules?season=023&amp;gender=all&amp;league=201" target="_blank" rel="noopener noreferrer">KOVO 공식 일정</a>';
      return head + '<p class="lb-none">' +
        (r.err
          ? "랠리 중계를 받지 못했습니다. 세트 스코어는 위에 표시됩니다. 자세한 중계는 " + kovoLink + "에서 확인할 수 있습니다."
          : "아직 표시할 랠리가 없습니다.") +
        "</p>";
    }
    return head + '<ul class="lb-plays">' + plays.slice(0, 12).map(function (p) {
      var sc = p.score ? (p.as + "-" + p.hs) : "";
      var side = p.home ? (g.home && g.home.abbr ? g.home.abbr : "홈") : (g.away && g.away.abbr ? g.away.abbr : "원정");
      return "<li" + (p.score ? ' class="sc"' : "") + ">" +
        '<span class="bp-t">' + esc(side) + "</span>" +
        '<span class="bp-x">' + livePlayMarkerHTML("volleyball", p) + esc(p.text) + "</span>" +
        (sc ? '<span class="bp-s">' + esc(sc) + "</span>" : "") +
        "</li>";
    }).join("") + "</ul>";
  }

  // KOVO 공식 일정 API의 세트 점수를 오늘 카드에 반영한다.
  // 같은 응답의 랠리 중계(/stat/real-time)로 현재 세트의 랠리별 중계도 함께 받아 둔다.
  function pollKovoLive(manual) {
    if (LIVE.kovoBusy) return;
    var day = todayStr();
    var targets = GAMES.filter(function (e) {
      return e.date === day && e.g && e.g.sport === "volleyball" && /^vball-kovo-\d+$/.test(e.g.id || "");
    });
    if (!targets.length) return;

    LIVE.kovoBusy = true;
    if (LIVE.kovoDay !== day) { LIVE.kovoDay = day; LIVE.kovoRelay = {}; }
    if (manual) setRefreshBusy(true);
    Promise.all([
      fetchKovoJSON("/mains/games/schedules"),
      fetchKovoJSON("/mains/games/schedules/ended")
    ]).then(function (groups) {
      var entries = (groups[0] || []).concat(groups[1] || []);
      var byNumber = {}, relayJobs = [];
      entries.forEach(function (m) {
        if (m && m.match === "001" && m.gameDate === day) byNumber[String(m.number)] = m;
      });
      targets.forEach(function (entry) {
        var number = String(entry.g.id).replace("vball-kovo-", "");
        var m = byNumber[number];
        if (!m || !m.homeTeam || !m.awayTeam) return;
        var isFinal = !!m.endTime;
        var isLive = !isFinal && Number(m.currentSet) > 0;
        if (!isFinal && !isLive) return;
        var away = Number(m.awayTeam.score), home = Number(m.homeTeam.score);
        if (!isFinite(away) || !isFinite(home)) return;
        var previousResult = entry.g.result || null;
        var before = JSON.stringify(previousResult);
        var next = {
          state: isFinal ? "final" : "live",
          detail: isFinal ? "경기 종료" : (Number(m.currentSet) + "세트 진행 중 · 세트 스코어"),
          awayScore: away,
          homeScore: home,
          winner: isFinal ? (away > home ? "away" : (home > away ? "home" : null)) : null,
          top: null,
          kovoNumber: number
        };
        // 이 API 는 세트 승수만 준다. data.js 에 이미 있는 세트별 점수는 끝난 경기에서만 그대로 둔다.
        if (isFinal && previousResult && previousResult.lines) next.lines = previousResult.lines;
        entry.g.result = next;
        entry.g.status = isFinal ? "final" : "live";
        notifyFavoriteGameChange(entry.g, previousResult, entry.g.result);
        if (before !== JSON.stringify(entry.g.result)) LIVE.kovoChanged = true;
        if (isLive) relayJobs.push(loadKovoRelay(m, !!manual));
      });
      return Promise.all(relayJobs).then(function () {
        LIVE.lastOk = new Date();
        LIVE.kovoErr = null;
        paintLive();
      });
    }).catch(function (e) {
      LIVE.kovoErr = String((e && e.message) || e);
      paintLive();
      // 한 번 실패하면 5초 뒤에 스스로 한 번 더 시도한다(일시적 네트워크 오류 대비)
      if (!LIVE.kovoRetry) {
        LIVE.kovoRetry = window.setTimeout(function () {
          LIVE.kovoRetry = null;
          pollKovoLive(false);
        }, 5000);
      }
    }).then(function () {
      LIVE.kovoBusy = false;
      if (manual) setRefreshBusy(false);
    });
  }

  // ESPN 경기 하나 → 화면에 쓸 값
  //   { id, path, date, state:'pre'|'in'|'post', period, clock, typeName, awayAbbr, homeAbbr,
  //     awayScore, homeScore, lines:{away,home}|null, top:[{name,team,pts,reb,ast}] }
  function parseEvent(ev, sport, path) {
    var c = ev && ev.competitions && ev.competitions[0];
    if (!c) return null;
    var st = c.status || {};
    var tt = st.type || {};
    var state = tt.state === "in" ? "in" : (tt.state === "post" || tt.completed === true ? "post" : "pre");

    var away = null, home = null;
    (c.competitors || []).forEach(function (x) {
      if (x.homeAway === "home") home = x;
      else if (x.homeAway === "away") away = x;
    });
    if (!away || !home) return null;

    function num(x) {
      var v = Number(x && x.score);
      return isFinite(v) ? v : null;
    }

    var lines = null;
    var al = (away.linescores || []).map(function (l) { return l.displayValue; }).filter(function (v) { return v != null && v !== ""; });
    var hl = (home.linescores || []).map(function (l) { return l.displayValue; }).filter(function (v) { return v != null && v !== ""; });
    if (al.length > 1 || hl.length > 1) lines = { away: al, home: hl };

    return {
      id: String(ev.id),
      path: path,
      date: ev.date || (c.date || null),
      sport: sport,
      state: state,
      period: Number(st.period || 0),
      clock: st.displayClock || "",
      typeName: String(tt.name || ""),
      desc: String(tt.description || ""),
      awayAbbr: (away.team && away.team.abbreviation) || "",
      homeAbbr: (home.team && home.team.abbreviation) || "",
      awayScore: num(away),
      homeScore: num(home),
      lines: lines,
      top: sport === "basketball" ? topOf([away, home]) : null
    };
  }

  // 진행 중인 농구 경기의 주요 선수(득점·리바운드·어시스트 리더)
  function topOf(comps) {
    var rows = [], seen = {};
    comps.forEach(function (comp) {
      var abbr = (comp.team && comp.team.abbreviation) || "";
      var mine = {}, order = [];
      (comp.leaders || []).forEach(function (grp) {
        var l = (grp.leaders || [])[0];
        if (!l || !l.athlete) return;
        var nm = l.athlete.displayName || l.athlete.fullName;
        if (!nm) return;
        if (!mine[nm]) { mine[nm] = { name: nm, team: abbr, photo: (l.athlete.headshot && l.athlete.headshot.href) || "" }; order.push(nm); }
        var v = l.value != null ? l.value : Number(l.displayValue);
        if (!isFinite(v)) return;
        if (grp.name === "points") mine[nm].pts = v;
        else if (grp.name === "rebounds") mine[nm].reb = v;
        else if (grp.name === "assists") mine[nm].ast = v;
      });
      order.slice(0, 1).forEach(function (nm) {
        var row = mine[nm];
        var key = row.team + "|" + row.name;
        if (seen[key]) return;
        seen[key] = 1;
        rows.push(row);
      });
    });
    return rows.slice(0, 4);
  }

  // ESPN 상태 → 화면 문구 (예: 2Q 04:12 / 하프타임 / 전반 38' / 종료)
  function liveDetail(ev) {
    if (!ev) return "";
    var sport = ev.sport;
    var name = String(ev.typeName || "").toUpperCase();
    var desc = String(ev.desc || "");
    if (ev.state === "post") {
      if (sport === "basketball" && ev.period > 4) return "연장";
      if (sport === "soccer" && (name.indexOf("SHOOTOUT") >= 0 || /penalt/i.test(desc))) return "승부차기";
      return "";
    }
    if (ev.state !== "in") return "";
    var clock = String(ev.clock || "").replace(/\s+/g, " ").trim();
    if (name.indexOf("HALFTIME") >= 0 || /half.?time/i.test(desc)) return "하프타임";
    if (sport === "basketball") {
      if (ev.period > 4) return "연장 " + clock;
      if (ev.period >= 1) {
        // 쿼터가 끝난 직후(클록 0.0)는 'NQ 종료'로
        if (/^0(\.0+)?$/.test(clock) || /end of/i.test(desc)) return ev.period + "Q 종료";
        return ev.period + "Q " + clock;
      }
      return clock;
    }
    if (name.indexOf("SHOOTOUT") >= 0) return "승부차기";
    if (ev.period === 1) return "전반 " + clock;
    if (ev.period === 2) return "후반 " + clock;
    if (ev.period === 3) return "연장 전반 " + clock;
    if (ev.period >= 4) return "연장 후반 " + clock;
    return clock;
  }

  /* ── 흐르는 경기 시계 ─────────────────────────────────
     ESPN 은 10초에 한 번만 남은 시간을 준다. 받은 값을 그대로 적으면 시계가 10초씩
     건너뛰거나 응답이 늦으면 멈춘 것처럼 보인다. 그래서 응답이 올 때마다
     "이 쿼터의 남은 시간 + 그 시각"을 기준점으로 저장하고, 그릴 때 지난 초만큼
     빼서 보여 준다. 다음 응답이 오면 기준점을 다시 잡는다.
     · 줄어드는 시계(농구·연장)만 다룬다. 축구의 전반 38' 처럼 올라가는 시계는 그대로 둔다. */
  function clockSeconds(v) {
    var m = String(v == null ? "" : v).trim().match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
  }

  function mmss(sec) {
    var s = Math.max(0, Math.round(sec));
    var mm = Math.floor(s / 60), ss = s % 60;
    return (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
  }

  // "4Q 10:32" · "연장 04:12" → { head:"4Q", left:632 } / 그 외는 null
  function detailClock(detail) {
    var m = String(detail == null ? "" : detail).trim().match(/^((?:\d+)Q|연장)\s+(\d{1,2}:\d{2})$/);
    if (!m) return null;
    var left = clockSeconds(m[2]);
    return left < 0 ? null : { head: m[1], left: left };
  }

  // 서버가 준 남은 시간으로 기준점을 다시 잡는다(updateGame 이 부른다)
  function noteLiveClock(g) {
    if (!g || !g.id) return;
    var r = g.result || {};
    var c = (r.state === "live" && g.sport === "basketball") ? detailClock(r.detail) : null;
    if (!c) { delete LIVE.clock[g.id]; return; }
    var cur = LIVE.clock[g.id];
    var now = Date.now();
    if (cur && cur.head === c.head) {
      var shown = cur.left - Math.floor((now - cur.at) / 1000);
      // 서버 응답이 조금 늦게(캐시로) 와서 화면 시계가 거꾸로 올라가는 일을 막는다
      if (Math.abs(shown - c.left) <= 3) return;
    }
    LIVE.clock[g.id] = { head: c.head, left: c.left, at: now };
  }

  // 화면에 적을 남은 시간 — 기준점에서 지난 초만큼 뺀 값
  function liveDetailNow(g) {
    var r = (g && g.result) || {};
    if (r.state !== "live") return r.detail || "";
    var cur = (LIVE.clock && g.id) ? LIVE.clock[g.id] : null;
    if (!cur) return r.detail || "";
    return cur.head + " " + mmss(cur.left - (Date.now() - cur.at) / 1000);
  }

  // 1초마다 진행 중 경기의 남은 시간 글자만 바꿔 준다(화면 전체를 다시 그리지 않는다)
  function tickLiveClocks() {
    if (document.hidden) return;
    if (!LIVE.clock || !Object.keys(LIVE.clock).length) return;   // 흐를 시계가 없으면 그냥 지나간다
    Array.prototype.forEach.call(elList.querySelectorAll(".mrow-item"), function (item) {
      var e = gameEntry(item.dataset.id);
      if (!e || !e.g.result || e.g.result.state !== "live" || !LIVE.clock[e.g.id]) return;
      var t = item.querySelector(".mpill .mlive-t");
      if (!t) return;
      var txt = liveDetailNow(e.g);
      if (t.textContent !== txt) t.textContent = txt;
    });
    var phase = elList.querySelector(".mrow-item.open .lbox .lb-phase");
    if (phase) {
      var openRow = phase.closest(".mrow-item");
      var oe = openRow ? gameEntry(openRow.dataset.id) : null;
      if (oe && oe.g.result && oe.g.result.state === "live" && LIVE.clock[oe.g.id]) {
        var ptxt = liveDetailNow(oe.g);
        if (phase.textContent !== ptxt) phase.textContent = ptxt;
      }
    }
    Array.prototype.forEach.call(document.querySelectorAll(".hl-row[data-live]"), function (row) {
      var he = gameEntry(row.getAttribute("data-live"));
      if (!he || !he.g.result || he.g.result.state !== "live" || !LIVE.clock[he.g.id]) return;
      var ph = row.querySelector(".hl-ph");
      if (!ph) return;
      var htxt = liveDetailNow(he.g);
      if (ph.textContent !== htxt) ph.textContent = htxt;
    });
  }

  /* ── 진행 중 경기: 박스 맨 위 '지금 상황' ────────────────
     · 현재 스코어·쿼터·남은 시간·쿼터별 점수표는 10초 폴링 값으로 그리고,
       남은 시간은 그 사이에도 1초씩 저절로 줄어듭니다.
     · 최근 플레이와 선수별 기록은 ESPN summary API 에서 받습니다.
       (펼칠 때 한 번 + 펼쳐 둔 동안 10초마다)
     · summary 를 못 받아도 스코어·쿼터표는 그대로 나오고 그 자리에만 안내를 둡니다. */

  // 이 경기의 ESPN summary 위치 { path, id }
  function liveTargetOf(g) {
    if (!g) return null;
    var r = g.result || {};
    if (r.espnPath && r.espnId) return { path: r.espnPath, id: String(r.espnId) };
    if (g.espnId) {
      var path = espnPathOf(g);
      if (path) return { path: path, id: String(g.espnId) };
    }
    return null;
  }

  function toNum(v) {
    var n = Number(v);
    return isFinite(n) ? n : -1;
  }

  function dash(v) {
    var s = v == null ? "" : String(v).trim();
    return s === "" || s === "--" ? "-" : s;
  }

  /* ── 최근 플레이 한국어 표기 ───────────────────────────────
     ESPN summary 의 plays[].text 는 영어 중계 문장이다. 그대로 두면 읽기
     어려워서, 선수·팀 이름은 원문 그대로 두고 동작·상황 부분만 한국어
     중계 표현으로 바꾼다.
     예) "Luka Doncic makes driving layup (Austin Reaves assists)"
         → "Luka Doncic, 돌파 레이업 성공 (Austin Reaves 어시스트)"
     표에 없는 표현은 koLoose() 에서 단어별로 바꿔 본다. */

  var KO_TEAM = {
    hawks: "호크스", celtics: "셀틱스", nets: "네츠", hornets: "호넷츠", bulls: "불스",
    cavaliers: "캐벌리어스", cavs: "캐벌리어스", mavericks: "매버릭스", mavs: "매버릭스",
    nuggets: "너기츠", pistons: "피스톤스", warriors: "워리어스", rockets: "로키츠",
    pacers: "페이서스", clippers: "클리퍼스", lakers: "레이커스", grizzlies: "그리즐리스",
    heat: "히트", bucks: "벅스", timberwolves: "팀버울브스", pelicans: "펠리컨스",
    knicks: "닉스", thunder: "선더", magic: "매직", "76ers": "식서스", sixers: "식서스",
    suns: "선즈", blazers: "블레이저스", kings: "킹스", spurs: "스퍼스", raptors: "랩터스",
    jazz: "재즈", wizards: "위저즈"
  };

  /* 슛 종류 (ESPN 표기 → 한국 중계 표현). 거리(foot)는 떼고 동작만 살린다. */
  var KO_SHOT = {
    "two point shot": "2점슛",
    "three point shot": "3점슛",
    "three point jumper": "3점슛",
    "three pointer": "3점슛",
    "three point pullup jump shot": "3점 풀업 점퍼",
    "three point step back jumpshot": "3점 스텝백 점퍼",
    "jumper": "점프슛",
    "jump shot": "점프슛",
    "jumpshot": "점프슛",
    "pullup jump shot": "풀업 점퍼",
    "pullup jumpshot": "풀업 점퍼",
    "running pullup jump shot": "러닝 풀업 점퍼",
    "step back jumpshot": "스텝백 점퍼",
    "step back jump shot": "스텝백 점퍼",
    "fade away jump shot": "페이드어웨이 점퍼",
    "fadeaway jump shot": "페이드어웨이 점퍼",
    "turnaround jump shot": "턴어라운드 점퍼",
    "running jump shot": "러닝 점프슛",
    "floating jump shot": "플로터",
    "driving floating jump shot": "돌파 플로터",
    "layup": "레이업",
    "driving layup": "돌파 레이업",
    "running layup": "러닝 레이업",
    "reverse layup": "리버스 레이업",
    "finger roll layup": "핑거롤 레이업",
    "dunk": "덩크",
    "driving dunk": "돌파 덩크",
    "running dunk": "러닝 덩크",
    "alley oop dunk": "앨리웁 덩크",
    "alley oop layup": "앨리웁 레이업",
    "reverse dunk": "리버스 덩크",
    "tip in dunk": "팁인 덩크",
    "tip shot": "팁인 슛",
    "hook shot": "훅슛",
    "jump bank shot": "뱅크슛",
    "bank shot": "뱅크슛",
    "heave jump shot": "하프라인 슛",
    "technical free throw": "테크니컬 자유투",
    "free throw": "자유투"
  };

  /* 파울 종류 */
  var KO_FOUL = {
    "shooting foul": "슈팅 파울",
    "personal foul": "개인 파울",
    "personal take foul": "테이크 파울",
    "transition take foul": "트랜지션 테이크 파울",
    "loose ball foul": "루즈볼 파울",
    "offensive foul": "공격자 파울",
    "offensive charge": "공격자 파울 (차징)",
    "technical foul": "테크니컬 파울",
    "technical": "테크니컬 파울",
    "flagrant foul type 1": "플래그런트 파울 1",
    "flagrant foul type 2": "플래그런트 파울 2",
    "away from play foul": "오프더볼 파울",
    "flopping technical foul": "플로핑 테크니컬 파울",
    "hanging techfoul": "림 행 테크니컬 파울",
    "delay techfoul": "지연 테크니컬 파울",
    "defensive 3-seconds (technical foul)": "수비 3초 바이얼레이션 (테크니컬)",
    "double personal foul": "더블 개인 파울",
    "double technical foul": "더블 테크니컬 파울"
  };

  /* 턴오버·바이얼레이션 종류 */
  var KO_TURN = {
    "traveling": "트래블링",
    "back court": "백코트 바이얼레이션",
    "double dribble": "더블 드리블",
    "discontinue dribble": "드리블 중단",
    "palming": "캐링 더 볼",
    "inbound": "인바운드 실책",
    "steps out of bounds": "스텝 아웃오브바운즈",
    "out of bounds bad pass": "패스 미스 아웃오브바운즈",
    "out of bounds lost ball": "볼 소실 아웃오브바운즈",
    "bad pass": "패스 미스",
    "lost ball": "볼 소실",
    "offensive goaltending": "공격 골텐딩",
    "defensive goaltending": "수비 골텐딩",
    "kicked ball": "킥볼 바이얼레이션",
    "3 second": "3초 바이얼레이션",
    "8 second": "8초 바이얼레이션",
    "shot clock": "샷클락 바이얼레이션",
    "lane": "레인 바이얼레이션",
    "delay of game": "지연 경기",
    "offensive foul": "공격자 파울 (턴오버)"
  };

  var KO_SHOT_WORDS = [
    ["alley oop", "앨리웁"], ["finger roll", "핑거롤"], ["step back", "스텝백"],
    ["fade away", "페이드어웨이"], ["fadeaway", "페이드어웨이"], ["turnaround", "턴어라운드"],
    ["jump bank", "뱅크"], ["pullup", "풀업"], ["pull up", "풀업"], ["driving", "돌파"],
    ["running", "러닝"], ["reverse", "리버스"], ["floating", "플로터"], ["tip in", "팁인"],
    ["tip", "팁"], ["heave", "하프라인"], ["hook", "훅"], ["three point", "3점"],
    ["three pointer", "3점"], ["two point", "2점"], ["jumpshot", "점프슛"],
    ["jump shot", "점프슛"], ["jumper", "점퍼"], ["layup", "레이업"], ["dunk", "덩크"],
    ["free throw", "자유투"], ["shot", "슛"]
  ];

  /* 문장 안의 여러 칸 공백·줄바꿈을 한 칸으로 */
  function koSquash(s) {
    var t = String(s == null ? "" : s).split("\n").join(" ").split("\t").join(" ");
    while (t.indexOf("  ") >= 0) t = t.split("  ").join(" ");
    return t.trim();
  }

  /* 표의 표현을 정규식에 넣기 전에 괄호만 막아 준다 */
  function koEscKey(s) {
    return String(s).split("(").join("[(]").split(")").join("[)]");
  }

  /* 팀 이름 → 한국어 (모르는 팀은 원문 유지) */
  function koTeam(s) {
    var t = koSquash(s);
    var k = t.toLowerCase();
    if (KO_TEAM[k]) return KO_TEAM[k];
    var w = k.split(" ");
    for (var i = w.length - 1; i >= 0; i--) if (KO_TEAM[w[i]]) return KO_TEAM[w[i]];
    return t;
  }

  /* 슛 표현 → 한국어. 자유투는 "1/2" 같은 시도 표기를 살린다. */
  function koShot(phrase) {
    var s = koSquash(phrase).toLowerCase();
    s = s.replace(/^[0-9]+-foot /, "");
    var m = s.match(/^free throw( flagrant)? ([0-9]) of ([0-9])$/);
    if (m) {
      var pre = m[1] ? "플래그런트 자유투" : "자유투";
      return (m[2] === "1" && m[3] === "1") ? pre : pre + " " + m[2] + "/" + m[3];
    }
    if (KO_SHOT[s]) return KO_SHOT[s];
    var t = " " + s + " ";
    for (var i = 0; i < KO_SHOT_WORDS.length; i++) {
      t = t.split(" " + KO_SHOT_WORDS[i][0] + " ").join(" " + KO_SHOT_WORDS[i][1] + " ");
    }
    t = t.replace(/[0-9]+-foot/g, " ");
    return koSquash(t);
  }

  /* 파울·턴오버 표에 있는 표현을 문장 끝에서 찾아 이름과 분리한다 */
  function koByTable(t, table, rule, allowSuffix) {
    var keys = Object.keys(table).sort(function (a, b) { return b.length - a.length; });
    for (var i = 0; i < keys.length; i++) {
      var suffix = allowSuffix ? "(?: (turnover|violation))?$" : "$";
      var m = t.match(new RegExp("^(.+?) " + koEscKey(keys[i]) + suffix, "i"));
      if (m) return { rule: rule, text: m[1] + ", " + table[keys[i]] };
    }
    return null;
  }

  /* 표에 없는 문장: 아는 낱말만 바꿔 본다(마지막 안전망) */
  function koLoose(t) {
    var s = " " + koSquash(t).toLowerCase() + " ";
    s = s.replace(/[0-9]+-foot/g, " ");
    var pairs = [["bad pass", "패스 미스"], ["lost ball", "볼 소실"], ["jump shot", "점프슛"],
      ["jumpshot", "점프슛"], ["jumper", "점퍼"], ["layup", "레이업"], ["dunk", "덩크"],
      ["three point", "3점"], ["two point", "2점"], ["free throw", "자유투"],
      ["rebound", "리바운드"], ["assists", "어시스트"], ["steals", "스틸"], ["steal", "스틸"],
      ["blocks", "블록"], ["makes", "성공"], ["misses", "실패"], ["turnover", "턴오버"],
      ["foul", "파울"], ["timeout", "타임아웃"], ["violation", "바이얼레이션"],
      ["driving", "돌파"], ["running", "러닝"], ["step back", "스텝백"], ["pullup", "풀업"]];
    for (var i = 0; i < pairs.length; i++) {
      s = s.split(" " + pairs[i][0] + " ").join(" " + pairs[i][1] + " ");
    }
    return koSquash(s);
  }

  /* ESPN 영어 중계 문장 → { rule, text } */
  function koTranslate(raw) {
    var t = koSquash(raw);
    if (!t) return { rule: "empty", text: "" };
    var m, hit;

    /* 쿼터·연장·경기 구간 */
    m = t.match(/^(start|end) of the ([0-9])(?:st|nd|rd|th) quarter$/i);
    if (m) return { rule: "period", text: m[2] + "쿼터 " + (/^start$/i.test(m[1]) ? "시작" : "종료") };
    m = t.match(/^(start|end) of the ([0-9])(?:st|nd|rd|th) overtime$/i);
    if (m) return { rule: "period", text: m[2] + "차 연장 " + (/^start$/i.test(m[1]) ? "시작" : "종료") };
    if (/^start of (?:the )?overtime$/i.test(t)) return { rule: "period", text: "연장전 시작" };
    if (/^end of (?:the )?regulation$/i.test(t)) return { rule: "period", text: "정규시간 종료" };
    if (/^end of (?:the )?game$/i.test(t)) return { rule: "period", text: "경기 종료" };
    if (/^halftime$/i.test(t)) return { rule: "period", text: "하프타임" };

    /* 팀 단위 챌린지 요청 */
    m = t.match(/^(.+?) coach'?s challenge$/i);
    if (m) return { rule: "review", text: koTeam(m[1]) + ", 코치 챌린지" };

    /* 비디오 판독·코치 챌린지
       (00:25.4) [Celtics] COACH'S CHALLENGE (CALL OVERTURNED) [Celtics] retain their timeout
       시간은 행 앞 라벨에 있으니 문장에서는 뗀다. */
    var rv = t.replace(/^[(][0-9:.]+[)] /, "");
    var rvU = rv.toUpperCase();
    var isReview = rvU.indexOf("COACH'S CHALLENGE") >= 0 || rvU.indexOf("REF-INITIATED REVIEW") >= 0;
    if (isReview) {
      var teamKo = "";
      if (rv.charAt(0) === "[") {
        var rb = rv.indexOf("]");
        if (rb > 0) teamKo = koTeam(rv.substring(1, rb));
      }
      var verdict = /REPLAY ?CENTER/i.test(rv) ? "리플레이 센터 판독"
        : /OVERTURNED/i.test(rv) ? "판정 번복" : "판정 유지";
      var tail = /retain their timeout/i.test(rv) ? " · 타임아웃 유지"
        : /charged with a timeout/i.test(rv) ? " · 타임아웃 차감" : "";
      return {
        rule: "review",
        text: (teamKo ? "[" + teamKo + "] " : "") +
          (rvU.indexOf("COACH'S CHALLENGE") >= 0 ? "코치 챌린지" : "비디오 판독") + " — " + verdict + tail
      };
    }

    /* 점프볼 */
    m = t.match(/^(.+?) vs[.] (.+?) [(]([^)]+) gains possession[)]$/i);
    if (m) return { rule: "jumpball", text: "점프볼 " + m[1] + " · " + m[2] + " → " + m[3] + " 볼" };

    /* 선수 교체 */
    m = t.match(/^(.+?) enters the game for (.+)$/i);
    if (m) return { rule: "sub", text: m[1] + " 투입 · " + m[2] + " 아웃" };

    /* 블록 */
    m = t.match(/^(.+?) blocks (.+?) *['’]s (.+)$/i);
    if (m) return { rule: "block", text: m[1] + ", " + m[2] + "의 " + koShot(m[3]) + " 블록" };
    m = t.match(/^(.+?) blocks (.+)$/i);
    if (m) return { rule: "block", text: m[1] + ", " + koShot(m[2]) + " 블록" };

    /* 슛 성공·실패 (+ 어시스트) */
    m = t.match(/^(.+?) (makes|misses) (.+?)(?: [(]([^)]+) assists?[)])?$/i);
    if (m) {
      var ast = m[4] ? " (" + m[4] + " 어시스트)" : "";
      return { rule: "shot", text: m[1] + ", " + koShot(m[3]) + (/^makes$/i.test(m[2]) ? " 성공" : " 실패") + ast };
    }

    /* 리바운드 (선수·팀) */
    m = t.match(/^(.+?) (offensive|defensive) (team )?rebound$/i);
    if (m) {
      return {
        rule: "rebound",
        text: (m[3] ? koTeam(m[1]) : m[1]) + ", " + (m[3] ? "팀 " : "") +
          (/^offensive$/i.test(m[2]) ? "공격" : "수비") + " 리바운드"
      };
    }

    /* 타임아웃 */
    m = t.match(/^(.+?) (full|short|official|20-second) timeout$/i);
    if (m) {
      var kind = m[2].toLowerCase();
      return {
        rule: "timeout",
        text: koTeam(m[1]) + ", " +
          (kind === "full" ? "작전 타임" : (kind === "official" ? "공식 타임아웃" : "20초 타임아웃"))
      };
    }

    /* 턴오버: 패스 미스·볼 소실 (+ 스틸, 아웃오브바운즈) */
    m = t.match(/^(.+?) (bad pass|lost ball) turnover(?: [(]([^)]+) steals?[)])?$/i);
    if (m) {
      var oob = / out of bounds$/i.test(m[1]);
      var who = oob ? m[1].replace(/ out of bounds$/i, "") : m[1];
      return {
        rule: "turnover",
        text: who + ", " + (/^bad/i.test(m[2]) ? "패스 미스" : "볼 소실") + (oob ? " 아웃오브바운즈" : "") +
          (m[3] ? " (" + m[3] + " 스틸)" : "")
      };
    }

    /* 파울 유도 표기: A loose ball foul (B draws the foul) */
    m = t.match(/^(.+?) [(]([^)]+) draws the foul[)]$/i);
    if (m) {
      var fk = Object.keys(KO_FOUL).sort(function (a, b) { return b.length - a.length; });
      for (var fi = 0; fi < fk.length; fi++) {
        var suf = " " + fk[fi];
        if (m[1].toLowerCase().slice(-suf.length) === suf) {
          return {
            rule: "foul",
            text: m[1].slice(0, m[1].length - suf.length) + ", " + KO_FOUL[fk[fi]] + " (" + m[2] + " 파울 유도)"
          };
        }
      }
    }

    /* 더블 테크니컬: A and B */
    m = t.match(/^double technical foul: (.+) and (.+)$/i);
    if (m) return { rule: "foul", text: "더블 테크니컬 파울: " + m[1] + " · " + m[2] };

    /* 파울·턴오버 종류 표 */
    hit = koByTable(t, KO_FOUL, "foul", false) || koByTable(t, KO_TURN, "turnover", true);
    if (hit) return hit;

    /* 이름 없는 바이얼레이션·테크니컬 */
    if (/^shot clock turnover$/i.test(t)) return { rule: "violation", text: "샷클락 바이얼레이션" };
    if (/^delay of game violation$/i.test(t)) return { rule: "violation", text: "지연 경기" };
    if (/^5 second violation$/i.test(t)) return { rule: "violation", text: "5초 바이얼레이션" };
    if (/^8 second turnover$/i.test(t)) return { rule: "violation", text: "8초 바이얼레이션" };
    if (/^lane violation$/i.test(t)) return { rule: "violation", text: "레인 바이얼레이션" };
    if (/^delay techfoul$/i.test(t)) return { rule: "foul", text: "지연 테크니컬 파울" };
    if (/^hanging techfoul$/i.test(t)) return { rule: "foul", text: "림 행 테크니컬 파울" };

    /* 퇴장 */
    m = t.match(/^(.+?) ejected$/i);
    if (m) return { rule: "eject", text: m[1] + ", 퇴장" };

    /* 표에 없는 표현: 낱말별 치환. 하나도 못 바꿨으면 원문을 그대로 둔다. */
    var loose = koLoose(t);
    return { rule: "loose", text: /[가-힣]/.test(loose) ? loose : t };
  }

  function koPlay(raw) { return koTranslate(raw).text; }

  // "6:12" → 372초. 해석할 수 없으면 null.
  function clockSecs(text) {
    var m = String(text == null ? "" : text).match(/^(\d+):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  }

  /* ── 축구 라이브용 요약: 주요 장면(keyEvents) · 최근 중계(commentary) ──
     ESPN 축구 summary 의 keyEvents·commentary 는 영어 문장이다.
     농구 중계와 같은 방식으로 선수·팀 이름은 원문 그대로 두고 동작만 한국어로 바꾼다. */

  function soccerNormName(s) {
    var t = String(s == null ? "" : s).toLowerCase();
    if (t.normalize) t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return t.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  }

  function soccerNameIn(hay, name) {
    var h = soccerNormName(hay), n = soccerNormName(name);
    return !!h && !!n && h.indexOf(n) >= 0;
  }

  // 이벤트 문장에 들어 있는 "팀 1, 팀 0" 을 홈·원정 방향에 맞춰 뽑는다
  function soccerEventScore(text, sides) {
    var m = String(text || "").match(/(.+?)\s(\d+),\s(.+?)\s(\d+)(?!\d)/);
    if (!m || !sides) return null;
    var team1 = m[1], n1 = String(m[2]), n2 = String(m[4]);
    var home = sides.home || {}, away = sides.away || {};
    function hits(t) {
      return soccerNameIn(team1, t.name) || soccerNameIn(team1, t.short) ||
        (String(t.abbr || "").length >= 3 && soccerNameIn(team1, t.abbr));
    }
    if (hits(home) && !hits(away)) return { home: n1, away: n2 };
    if (hits(away) && !hits(home)) return { home: n2, away: n1 };
    return null;
  }

  // ESPN 축구 keyEvents 한 건 → 카드에 쓰는 주요 장면. 화면에 뺄 것은 null.
  function soccerEventOf(e, sides) {
    if (!e) return null;
    var type = String((e.type && e.type.type) || "").toLowerCase();
    if (!type || type === "kickoff" || type === "start-delay" || type === "end-delay") return null;
    var names = (e.participants || []).map(function (p) {
      return (p && p.athlete && (p.athlete.displayName || p.athlete.shortName)) || "";
    }).filter(Boolean);
    var kind = "info", label = "", icon = "", text = "";
    if (type === "goal" || type.indexOf("goal---") === 0) {
      kind = "goal"; label = "골"; icon = "⚽";
      text = names[0] ? names[0] + ", 골" : "골";
      if (names[1]) text += " · " + names[1] + " 도움";
    } else if (type === "own-goal") {
      kind = "goal"; label = "자책골"; icon = "⚽";
      text = names[0] ? names[0] + ", 자책골" : "자책골";
    } else if (type.indexOf("penalty") === 0) {
      var how = type.split("---").pop();
      label = how === "scored" ? "페널티킥 골" : (how === "saved" ? "페널티킥 선방" : "페널티킥 실패");
      if (how === "scored") { kind = "goal"; icon = "⚽"; }
      text = names[0] ? names[0] + ", " + label : label;
    } else if (type === "yellow-card") {
      kind = "card"; label = "경고"; icon = "🟨";
      text = names[0] ? names[0] + ", 경고" : "경고";
    } else if (type === "red-card") {
      kind = "card"; label = "퇴장"; icon = "🟥";
      text = names[0] ? names[0] + ", 퇴장" : "퇴장";
    } else if (type === "second-yellow-card" || type === "yellow-red-card") {
      kind = "card"; label = "경고 누적 퇴장"; icon = "🟥";
      text = names[0] ? names[0] + ", 경고 누적 퇴장" : "경고 누적 퇴장";
    } else if (type === "substitution") {
      kind = "sub"; label = "교체"; icon = "🔁";
      text = names[0] ? names[0] + " 투입" + (names[1] ? " · " + names[1] + " 아웃" : "") : "교체";
    } else if (type === "halftime") {
      label = "하프타임"; text = "하프타임";
    } else if (type === "start-2nd-half" || type === "start-extra-time") {
      return null;   // 후반·연장 시작은 점수판 시간이 알려 준다
    } else if (type === "end-regular-time") {
      label = "정규시간 종료"; text = "정규시간 종료";
    } else if (type === "end-2nd-half" || type === "full-time") {
      label = "경기 종료"; text = "경기 종료";
    } else if (type === "var" || type.indexOf("var---") === 0) {
      label = "비디오 판독"; text = "비디오 판독";
    } else {
      return null;
    }
    return {
      minute: String((e.clock && e.clock.displayValue) || ""),
      kind: kind, label: label, icon: icon, text: text,
      score: soccerEventScore(String(e.text || ""), sides),
      big: kind === "goal"
    };
  }

  // ESPN 축구 문자중계 한 줄 → 한국어. 골·카드·교체는 주요 장면에 있으니 뺀다.
  function koSoccerCommentary(raw) {
    var t = koSquash(raw);
    if (!t) return "";
    var m;
    if ((m = t.match(/^Attempt (blocked|saved|missed)\.\s*(.+?)\s\(([^)]+)\)\s*(.*)$/))) {
      var who = m[2], how = m[1], rest = m[4] || "";
      if (how === "blocked") return who + ", 슈팅 막힘";
      if (how === "missed") return who + ", 슈팅 빗나감";
      var gk = rest.match(/ by (.+?)\s\([^)]+\)/);
      return who + ", 슈팅 — " + (gk ? gk[1] + " 선방" : "골키퍼 선방");
    }
    if ((m = t.match(/^Penalty (saved|missed)\.\s*(.+?)\s\(([^)]+)\)/))) {
      return "";   // 페널티는 주요 장면에 들어간다
    }
    if ((m = t.match(/^Offside,\s(.+?)\.\s(.+?)\s+is caught offside/i))) return m[2] + ", 오프사이드";
    if ((m = t.match(/^Hand ball by (.+?)\s\(([^)]+)\)/i))) return m[1] + ", 핸드볼";
    return "";
  }

  // ESPN summary 응답 → 최근 플레이 5개 + 팀별 출전 선수 기록 + 팀 지표
  // box[i].stats 는 그 팀의 박스스코어 팀 지표(야투·3점·자유투·리바운드·턴오버 등)이고,
  // out.clutch 는 4쿼터 마지막 5분·연장에서 그 선수가 넣은 득점이다(승부처 기여).
  // 축구는 events(주요 장면)·commentary(최근 중계)·sides(홈·원정 방향)를 함께 담는다.
  function parseLiveSummary(j) {
    var out = { plays: [], box: [], clutch: {}, goals: [], events: [], commentary: [], sides: {} };

    // 축구 득점 장면: keyEvents 의 goal 을 시간·득점자·도움으로 줄인다
    var keyEvents = j && Array.isArray(j.keyEvents) ? j.keyEvents : [];
    out.goals = keyEvents.filter(function (e) {
      return e && (e.scoringPlay === true || (e.type && e.type.type === "goal"));
    }).map(function (e) {
      var parts = e.participants || [];
      var scorer = (parts[0] && parts[0].athlete && parts[0].athlete.displayName) || "";
      var assist = (parts[1] && parts[1].athlete && parts[1].athlete.displayName) || "";
      var team = (e.team && e.team.displayName) || "";
      var teamId = String((e.team && e.team.id) || "");
      var clock = (e.clock && e.clock.displayValue) || "";
      var ttype = String((e.type && e.type.text) || "");
      var kind = /own/i.test(ttype) ? "own" : (/penalty/i.test(ttype) ? "pk" : "goal");
      var period = (e.period && e.period.number) ? Number(e.period.number) : null;
      var text = scorer ? scorer + "(" + team + ")" : String(e.shortText || "");
      if (assist) text += " · " + assist + " 어시스트";
      return { minute: clock, period: period, scorer: scorer, assist: assist, kind: kind,
               text: text, teamId: teamId, teamName: team };
    }).filter(function (x) { return !!x.text; });

    // 홈·원정 방향과 팀 이름 — 헤더 competitors 가 기준(로스터·박스 순서는 대회마다 다르다)
    var comps = (j && j.header && j.header.competitions && j.header.competitions[0] &&
      j.header.competitions[0].competitors) || [];
    comps.forEach(function (c) {
      var side = String((c && c.homeAway) || "");
      if (side !== "home" && side !== "away") return;
      out.sides[side] = {
        id: String((c.team && c.team.id) || ""),
        abbr: String((c.team && c.team.abbreviation) || ""),
        name: String((c.team && c.team.displayName) || ""),
        short: String((c.team && c.team.shortDisplayName) || "")
      };
    });

    // 축구 주요 장면·최근 중계(다른 종목에서도 응답에 있으면 그대로 담긴다)
    out.events = keyEvents.map(function (e) { return soccerEventOf(e, out.sides); })
      .filter(function (x) { return !!x; });
    var commentary = j && Array.isArray(j.commentary) ? j.commentary : [];
    out.commentary = commentary.map(function (c) {
      var text = koSoccerCommentary((c && c.text) || "");
      return text ? { minute: String((c.time && c.time.displayValue) || ""), text: text } : null;
    }).filter(function (x) { return !!x; });

    // 승부처 득점: ESPN play 의 scoringPlay·scoreValue·period·clock 으로 센다
    var rawPlays = j && Array.isArray(j.plays) ? j.plays : [];
    rawPlays.forEach(function (p) {
      if (!p || !p.scoringPlay) return;
      var val = Number(p.scoreValue);
      if (!isFinite(val) || val <= 0) return;
      var per = p.period && p.period.number ? Number(p.period.number) : null;
      var secs = clockSecs(p.clock && p.clock.displayValue);
      var clutch = per != null && (per >= 5 || (per === 4 && secs != null && secs <= 300));
      if (!clutch) return;
      var who = p.participants && p.participants[0] && p.participants[0].athlete;
      if (!who || !who.id) return;
      out.clutch[String(who.id)] = (out.clutch[String(who.id)] || 0) + val;
    });

    // 플레이가 어느 팀 것인지 — 선수 이름만으로는 팀을 알 수 없어 팀 약자를 함께 담는다.
    // ESPN 이 plays[].team 을 주면 그 약자를 쓰고, 없으면 id·이름으로 헤더 competitor 와 맞춘다.
    function playTeamOf(p) {
      var t = (p && p.team) || null;
      var ab = String((t && (t.abbreviation || t.shortDisplayName)) || "").toUpperCase().trim();
      var id = String((t && t.id) || (p && p.teamId) || "").trim();
      var nm = String((t && (t.displayName || t.name)) || "").trim().toLowerCase();
      var cands = [out.sides.home, out.sides.away].filter(Boolean);
      var hit = null;
      if (id) hit = cands.filter(function (s) { return s.id && s.id === id; })[0] || null;
      if (!hit && nm) {
        hit = cands.filter(function (s) { return String(s.name || "").toLowerCase() === nm; })[0] || null;
      }
      if (!ab && hit) ab = String(hit.abbr || "").toUpperCase();
      if (!ab && hit) ab = String(hit.short || hit.name || "").toUpperCase();
      var side = "";
      if (hit) side = hit === out.sides.home ? "home" : (hit === out.sides.away ? "away" : "");
      return { abbr: ab, side: side };
    }

    var plays = j && Array.isArray(j.plays) ? j.plays : [];
    out.plays = plays.slice(-5).reverse().map(function (p) {
      var per = p && p.period && p.period.number ? p.period.number + "Q" : "";
      var clk = (p && p.clock && p.clock.displayValue) || "";
      var ko = koTranslate(String((p && (p.text || p.shortDescription)) || ""));
      var pt = playTeamOf(p);
      return {
        // '2쿼터 종료'처럼 문장 자체가 시점을 말하는 줄은 앞 시간 칸을 비운다
        label: ko.rule === "period" ? "" : [per, clk].filter(Boolean).join(" "),
        team: pt.abbr,
        teamSide: pt.side,
        text: ko.text,
        away: p && p.awayScore != null ? p.awayScore : null,
        home: p && p.homeScore != null ? p.homeScore : null,
        scoring: !!(p && p.scoringPlay),
        error: ko.rule === "turnover" || ko.rule === "violation"
      };
    }).filter(function (p) { return !!p.text; });

    var teams = j && j.boxscore && j.boxscore.players;
    if (Array.isArray(teams)) {
      teams.forEach(function (t) {
        var st = (t.statistics || [])[0];
        if (!st) return;
        var labels = (st.labels || []).map(function (l) { return String(l).toUpperCase(); });
        var idx = {};
        labels.forEach(function (l, i) { idx[l] = i; });
        if (idx.MIN == null || idx.PTS == null) return;
        var rows = [];
        (st.athletes || []).forEach(function (a) {
          if (!a || a.didNotPlay) return;
          var s = a.stats || [];
          var min = s[idx.MIN];
          if (min == null || min === "" || min === "--" || toNum(min) <= 0) return;
          rows.push({
            id: (a.athlete && a.athlete.id) || "",
            name: (a.athlete && (a.athlete.displayName || a.athlete.fullName || a.athlete.shortName)) || "",
            photo: (a.athlete && a.athlete.headshot && a.athlete.headshot.href) || "",
            starter: !!a.starter,
            // active = 지금 실제로 코트 위에 뛰고 있는 선수(실시간 교체 반영, 팀당 5명)
            active: !!a.active,
            min: min,
            pts: s[idx.PTS],
            reb: idx.REB != null ? s[idx.REB] : null,
            ast: idx.AST != null ? s[idx.AST] : null,
            fg: idx.FG != null ? s[idx.FG] : null,
            three: idx["3PT"] != null ? s[idx["3PT"]] : (idx["3P"] != null ? s[idx["3P"]] : null),
            ft: idx.FT != null ? s[idx.FT] : null,
            turnovers: idx.TO != null ? s[idx.TO] : null,
            stl: idx.STL != null ? s[idx.STL] : null,
            blk: idx.BLK != null ? s[idx.BLK] : null,
            oreb: idx.OREB != null ? s[idx.OREB] : null,
            dreb: idx.DREB != null ? s[idx.DREB] : null,
            pf: idx.PF != null ? s[idx.PF] : null,
            pm: idx["+/-"] != null ? s[idx["+/-"]] : null
          });
        });
        out.box.push({
          id: (t.team && t.team.id) || "",
          abbr: (t.team && t.team.abbreviation) || "",
          name: (t.team && (t.team.shortDisplayName || t.team.displayName)) || "",
          side: (t.homeAway === "home" || t.homeAway === "away") ? t.homeAway : "",
          rows: rows,
          stats: {}
        });
      });
    }

    // 팀 지표(박스스코어 teams). players·rosters 와 순서가 같다는 보장이 없어 팀 id 로 맞춘다.
    var statTeams = j && j.boxscore && j.boxscore.teams;
    if (Array.isArray(statTeams)) {
      statTeams.forEach(function (t, i) {
        var tid = String((t && t.team && t.team.id) || "");
        var box = null;
        if (tid) {
          for (var k = 0; k < out.box.length; k++) {
            if (String(out.box[k].id || "") === tid) { box = out.box[k]; break; }
          }
        }
        if (!box) box = out.box[i];
        if (!box) return;
        (t.statistics || []).forEach(function (s) {
          if (!s || !s.name) return;
          box.stats[s.name] = s.displayValue;
        });
      });
    }

    // 축구는 boxscore.players 가 비어 있고 로스터(rosters)에 경기 기록이 온다
    var rosterTeams = j && Array.isArray(j.rosters) ? j.rosters : [];
    if (!out.box.length && rosterTeams.length) {
      rosterTeams.forEach(function (t) {
        var rows = [];
        (t.roster || []).forEach(function (pl) {
          var st = {};
          (pl.stats || []).forEach(function (s) { if (s && s.name) st[s.name] = s.displayValue; });
          if (!pl.athlete) return;
          rows.push({
            id: pl.athlete.id || "",
            name: pl.athlete.displayName || pl.athlete.fullName || "",
            photo: (pl.athlete.headshot && pl.athlete.headshot.href) || "",
            starter: !!pl.starter,
            pos: (pl.position && pl.position.abbreviation) || "",
            stats: st
          });
        });
        out.box.push({
          id: (t.team && t.team.id) || "",
          abbr: (t.team && t.team.abbreviation) || "",
          name: (t.team && (t.team.shortDisplayName || t.team.displayName)) || "",
          side: (t.homeAway === "home" || t.homeAway === "away") ? t.homeAway : "",
          rows: rows,
          stats: {}
        });
      });
      statTeams = j && j.boxscore && j.boxscore.teams;
      if (Array.isArray(statTeams)) {
        statTeams.forEach(function (t, i) {
          var tid = String((t && t.team && t.team.id) || "");
          var box = null;
          if (tid) {
            for (var k = 0; k < out.box.length; k++) {
              if (String(out.box[k].id || "") === tid) { box = out.box[k]; break; }
            }
          }
          if (!box) box = out.box[i];
          if (!box) return;
          (t.statistics || []).forEach(function (s) {
            if (!s || !s.name) return;
            box.stats[s.name] = s.displayValue;
          });
        });
      }
    }
    /* ── 선발 라인업 ─────────────────────────────────────────────
       ESPN summary 의 공식 선발만 담는다. 발표 전에는 값이 비어 오므로
       여기서 추측해 채우지 않는다(화면은 '발표 전'으로 적는다).
         · 축구: rosters[].roster[] 의 starter·position·jersey + 팀 formation
         · 농구: boxscore.players[].statistics[].athletes[] 의 starter 5명
       팀 방향은 header competitors 의 team id 로 맞춘다(NBA boxscore 는
       homeAway 값이 비어 오고, 로스터 순서도 대회마다 다르다). */
    out.lineups = {};
    var sideById = {};
    ["home", "away"].forEach(function (sd) {
      if (out.sides[sd] && out.sides[sd].id) sideById[String(out.sides[sd].id)] = sd;
    });
    function lineupSideOf(t) {
      var hw = String((t && t.homeAway) || "");
      if (hw === "home" || hw === "away") return hw;
      var tid = String((t && t.team && t.team.id) || "");
      if (tid && sideById[tid]) return sideById[tid];
      var ab = String((t && t.team && t.team.abbreviation) || "").toUpperCase();
      if (!ab) return "";
      for (var k in out.sides) {
        if (String(out.sides[k].abbr || "").toUpperCase() === ab) return k;
      }
      return "";
    }
    function putLineup(side, formation, players) {
      if (!side || !players.length) return;
      out.lineups[side] = { formation: String(formation || ""), players: players };
    }
    var lineRosters = j && Array.isArray(j.rosters) ? j.rosters : [];
    lineRosters.forEach(function (t) {
      var players = [];
      (t.roster || []).forEach(function (pl) {
        if (!pl || !pl.athlete || !pl.starter) return;
        var at = pl.athlete;
        var num = pl.jersey != null ? pl.jersey : at.jersey;
        var nm = at.displayName || at.fullName || at.shortName || "";
        if (!nm) return;
        players.push({
          num: num != null ? String(num) : "",
          name: nm,
          pos: String((pl.position && pl.position.abbreviation) ||
            (at.position && at.position.abbreviation) || "")
        });
      });
      putLineup(lineupSideOf(t), t.formation, players);
    });
    if (!out.lineups.home && !out.lineups.away) {
      var boxTeams = (j && j.boxscore && j.boxscore.players) || [];
      boxTeams.forEach(function (t) {
        var players = [], seen = {};
        (t.statistics || []).forEach(function (st) {
          (st.athletes || []).forEach(function (a) {
            if (!a || !a.starter || a.didNotPlay) return;
            var at = a.athlete || {};
            var nm = at.displayName || at.shortName || "";
            if (!nm || seen[nm]) return;
            seen[nm] = 1;
            var num = a.jersey != null ? a.jersey : at.jersey;
            players.push({
              num: num != null ? String(num) : "",
              name: nm,
              pos: String((at.position && at.position.abbreviation) ||
                (a.position && a.position.abbreviation) || "")
            });
          });
        });
        putLineup(lineupSideOf(t), "", players);
      });
    }
    return out;
  }

  function summaryEntry(g) {
    var t = liveTargetOf(g);
    return t ? (LIVE.sum[t.path + "|" + t.id] || null) : null;
  }

  // summary 받기. force 면 캐시를 건너뜁니다. cb 는 받은 뒤(실패 포함) 부릅니다.
  function loadLiveSummary(g, force, cb) {
    var t = liveTargetOf(g);
    if (!t) { if (cb) cb(null); return; }
    var key = t.path + "|" + t.id;
    var cur = LIVE.sum[key] || null;
    if (!force && cur && Date.now() - cur.at < LIVE_SUM_TTL) { if (cb) cb(cur.data); return; }
    if (LIVE.sumBusy[key]) return;
    LIVE.sumBusy[key] = true;
    fetchJSON(ESPN_BASE + t.path + "/summary?event=" + encodeURIComponent(t.id)).then(function (j) {
      LIVE.sum[key] = { at: Date.now(), data: parseLiveSummary(j), err: null };
    }, function (e) {
      // 실패하면 이전에 받아 둔 값을 그대로 두고 오류만 남긴다
      LIVE.sum[key] = {
        at: cur ? cur.at : Date.now(),
        data: cur ? cur.data : { plays: [], box: [] },
        err: String((e && e.message) || e)
      };
    }).then(function () {
      LIVE.sumBusy[key] = false;
      if (cb) cb(LIVE.sum[key] ? LIVE.sum[key].data : null);
    });
  }

  // 쿼터별 점수표(진행 중·종료 모두 같은 표). 축구는 전반·후반으로 적는다.
  // 목록 줄·LIVE 점수판과 같은 순서 — 홈 팀이 위, 원정 팀이 아래.
  function linesTableHTML(g, r) {
    if (!r || !r.lines) return "";
    var al = r.lines.away || [], hl = r.lines.home || [];
    if (!al.length && !hl.length) return "";
    var soccerHead = g && g.sport === "soccer" ? ["전반", "후반", "연장 전반", "연장 후반"] : null;
    var n = Math.max(al.length, hl.length);
    var head = "", ar = "", hr = "";
    for (var i = 0; i < n; i++) {
      var colHead = g && g.sport === "volleyball" ? (i + 1) + "세트"
        : (soccerHead ? esc(soccerHead[i] || (i + 1) + "쿼터") : (i + 1) + "Q");
      head += "<th scope=\"col\">" + colHead + "</th>";
      ar += "<td>" + esc(al[i] || "-") + "</td>";
      hr += "<td>" + esc(hl[i] || "-") + "</td>";
    }
    return '<table class="r-lines"><thead><tr><th></th>' + head + '<th scope="col">합</th></tr></thead><tbody>' +
      '<tr><th scope="row">' + esc(g.home ? g.home.abbr : "홈") + "</th>" + hr +
        "<td>" + esc(String(r.homeScore != null ? r.homeScore : "-")) + "</td></tr>" +
      '<tr><th scope="row">' + esc(g.away ? g.away.abbr : "원정") + "</th>" + ar +
        "<td>" + esc(String(r.awayScore != null ? r.awayScore : "-")) + "</td></tr>" +
      "</tbody></table>";
  }

  function liveHeadHTML(g) {
    var r = g.result || {};
    var s = summaryEntry(g);
    var relay = (g.sport === "volleyball" && r.kovoNumber) ? LIVE.kovoRelay[String(r.kovoNumber)] : null;
    var at = (s && s.at) ? s.at : (relay && relay.plays && relay.plays.length ? relay.at : 0);
    var upd = at ? hhmm(new Date(at)) : "";
    return '<div class="lb-head">' +
      '<span class="lv"><span class="lv-dot" aria-hidden="true"></span>LIVE</span>' +
      '<b class="lb-phase">' + esc(liveDetailNow(g) || "진행 중") + "</b>" +
      (upd ? '<span class="lb-upd">' + esc(upd) + " 갱신</span>" : "") +
      "</div>";
  }

  function liveScoreHTML(g) {
    var r = g.result || {};
    var a = r.awayScore, h = r.homeScore;
    // 한 팀 칸: 위에서부터 한글 팀명(+홈/원정 배지) → 영어 약자 → 큰 점수.
    function side(cls, abbr, name, pts, other) {
      var lead = pts != null && other != null && toNum(pts) > toNum(other) ? " lead" : "";
      var tag = cls === "home" ? "홈" : "원정";
      return '<div class="lb-team ' + cls + '">' +
          '<span class="lb-nm">' + esc(name) + "</span>" +
          '<span class="lb-tag ' + cls + '">' + tag + "</span>" +
        "</div>" +
        '<span class="lb-abbr ' + cls + '">' + esc(abbr) + "</span>" +
        '<b class="lb-pts ' + cls + lead + '">' + esc(pts != null ? pts : "-") + "</b>";
    }
    // 목록 줄과 같은 순서 — 홈 팀이 왼쪽, 원정 팀이 오른쪽.
    return '<div class="lb-score">' +
      side("home", g.home ? g.home.abbr : "홈", g.home ? g.home.name : "홈", h, a) +
      '<span class="lb-col" aria-hidden="true">:</span>' +
      side("away", g.away ? g.away.abbr : "원정", g.away ? g.away.name : "원정", a, h) +
      "</div>";
  }

  function livePlaysHTML(g) {
    if (g.sport !== "basketball") return "";   // 배구는 kovoRelayHTML 이 랠리 중계를 그린다
    var head = '<h4 class="lb-sub">최근 플레이</h4>';
    var s = summaryEntry(g);
    if (!s) return head + '<p class="lb-none">최근 플레이를 불러오는 중…</p>';
    var plays = (s.data && s.data.plays) || [];
    if (!plays.length) {
      return head + '<p class="lb-none">' +
        (s.err ? "최근 플레이를 받지 못했습니다." : "아직 표시할 플레이가 없습니다.") + "</p>";
    }
    return head + '<ul class="lb-plays">' + plays.map(function (p) {
      var sc = (p.away != null && p.home != null) ? (p.home + "-" + p.away) : "";   // 홈-원정 순서
      // 선수 이름만 보고는 어느 팀 플레이인지 알 수 없으니 팀 약자를 배지로 붙인다.
      var tm = String(p.team || "").toUpperCase();
      var side = String(p.teamSide || "");
      if (!side && tm) {
        if (g.home && String(g.home.abbr || "").toUpperCase() === tm) side = "home";
        else if (g.away && String(g.away.abbr || "").toUpperCase() === tm) side = "away";
      }
      // 카드 안의 다른 표기(점수판·목록)와 같은 약자를 쓴다. ESPN 약자가 다를 때가 있다(예: SAS ↔ SA).
      if (side === "home" && g.home && g.home.abbr) tm = String(g.home.abbr).toUpperCase();
      else if (side === "away" && g.away && g.away.abbr) tm = String(g.away.abbr).toUpperCase();
      return "<li" + (p.scoring ? ' class="sc"' : "") + ">" +
        '<span class="bp-t">' + esc(p.label) + "</span>" +
        (tm ? '<span class="lp-tm' + (side ? " " + side : "") + '">' + esc(tm) + "</span>" : "") +
        '<span class="bp-x">' + livePlayMarkerHTML("basketball", p) + esc(p.text) + "</span>" +
        (sc ? '<span class="bp-s">' + esc(sc) + "</span>" : "") +
        "</li>";
    }).join("") + "</ul>";
  }

  // 출전 시간 표기("36:12" · "36")를 초로 바꾼다. 값이 없으면 -1.
  function minSeconds(v) {
    var s = String(v == null ? "" : v).trim();
    if (!s) return -1;
    var m = s.match(/^(\d+)(?::(\d{1,2}))?/);
    return m ? Number(m[1]) * 60 + (m[2] ? Number(m[2]) : 0) : -1;
  }

  /* 한 팀의 선수 기록 표
     · 선발(starter) 5명은 기본으로 펼쳐 두고, 교체 선수는 '교체명단' 버튼으로 펼친다.
     · ESPN 이 선발 표시를 주지 않을 때는 출전 시간 많은 순 상위 5명을 선발 자리에 놓는다.
     · 펼침 상태는 LIVE.benchOpen 에 남겨 두어 30초 자동 갱신에도 유지된다. */
  function liveTeamTableHTML(g, t) {
    var ab = String(t.abbr || "").toUpperCase();
    var side = g.away && ab === String(g.away.abbr || "").toUpperCase() ? "away" :
      (g.home && ab === String(g.home.abbr || "").toUpperCase() ? "home" : "");
    var name = (side === "away" && g.away) ? g.away.name :
      (side === "home" && g.home) ? g.home.name : (t.name || t.abbr || "팀");
    var all = (t.rows || []).filter(function (p) { return p && p.name; });
    if (!all.length) return "";
    var byTime = function (a, b) {
      return (minSeconds(b.min) - minSeconds(a.min)) || (toNum(b.pts) - toNum(a.pts));
    };
    var hasStarter = all.some(function (p) { return p.starter; });
    var starters, bench;
    if (hasStarter) {
      starters = all.filter(function (p) { return p.starter; }).slice(0, 5);
      bench = all.filter(function (p) { return !p.starter; }).sort(byTime);
    } else {
      var ordered = all.slice().sort(byTime);
      starters = ordered.slice(0, 5);
      bench = ordered.slice(5);
    }
    var key = String(g.id || "") + "|" + ab;
    var open = !!LIVE.benchOpen[key];
    function playerRow(p) {
      return '<tr><th scope="row" class="c-nm"><span class="nm-wrap">' +
        faceHTML(p.name, p.photo, true) + "<b>" + esc(p.name) + "</b>" +
        (p.active ? '<span class="on-court" title="코트 위 출전 중" aria-label="출전 중"></span>' : "") +
        "</span></th>" +
        '<td class="c-min">' + esc(dash(p.min)) + "</td>" +
        '<td class="c-pts">' + esc(dash(p.pts)) + "</td>" +
        "<td>" + esc(dash(p.reb)) + "</td>" +
        "<td>" + esc(dash(p.ast)) + "</td></tr>";
    }
    var head = '<div class="lb-team-h">' +
      (side ? '<span class="lbt-side ' + side + '">' + (side === "away" ? "원정" : "홈") + "</span>" : "") +
      "<b>" + esc(name) + "</b>" +
      '<span class="lbt-abbr">' + esc(t.abbr || "") + "</span></div>";
    var table = '<table class="lb-tbl"><thead><tr>' +
        '<th scope="col" class="c-nm">선수</th>' +
        '<th scope="col">시간</th>' +
        '<th scope="col" class="c-pts">득점</th>' +
        '<th scope="col">리바</th>' +
        '<th scope="col">어시</th>' +
      "</tr></thead><tbody class=\"lb-start\">" +
      starters.map(playerRow).join("") + "</tbody>" +
      (bench.length ? '<tbody class="lb-bench-body" data-count="' + bench.length + '"' +
        (open ? "" : " hidden") + ">" + bench.map(playerRow).join("") + "</tbody>" : "") +
      "</table>";
    var toggle = bench.length
      ? '<button type="button" class="lb-bench" data-lb-bench="' + esc(key) + '" aria-expanded="' +
        (open ? "true" : "false") + '">교체명단 ' + bench.length + "명 " + (open ? "접기 ⌃" : "보기 ⌄") + "</button>"
      : "";
    return '<div class="lb-team-box">' + head + table + toggle + "</div>";
  }

  function liveRosterHTML(g) {
    if (g.sport !== "basketball") return "";
    var s = summaryEntry(g);
    if (!s) {
      return '<h4 class="lb-sub">현재 선수 기록 <span class="lb-sub-note">선발 5명</span></h4>' +
        '<p class="lb-none">선수 기록을 불러오는 중…</p>';
    }
    var teams = (s.data && s.data.box) || [];
    // 선발 표시가 오는지에 따라 안내 문구를 바꾼다.
    var hasStarter = teams.some(function (t) {
      return (t.rows || []).some(function (p) { return p && p.starter; });
    });
    // 코트 위 5명을 표시한 초록 점의 의미를 헤더에서 바로 알 수 있게 아주 작게 붙인다
    var hasActive = teams.some(function (t) {
      return (t.rows || []).some(function (p) { return p && p.active; });
    });
    var head = '<h4 class="lb-sub">현재 선수 기록 <span class="lb-sub-note">' +
      (hasStarter ? "선발 5명" : "출전 시간 순 5명") + "</span>" +
      (hasActive ? '<span class="lb-sub-legend" title="지금 코트 위에 뛰고 있는 선수">' +
        '<span class="on-court"></span>출전중</span>' : "") + "</h4>";
    var awayAbbr = g.away ? String(g.away.abbr || "").toUpperCase() : "";
    var homeAbbr = g.home ? String(g.home.abbr || "").toUpperCase() : "";
    var ordered = teams.slice().sort(function (a, b) {
      var rank = function (t) {
        var ab = String(t.abbr || "").toUpperCase();
        return ab === homeAbbr ? 0 : (ab === awayAbbr ? 1 : 2);
      };
      return rank(a) - rank(b);
    });
    var tables = ordered.map(function (t) { return liveTeamTableHTML(g, t); }).join("");
    if (!tables) {
      return head + '<p class="lb-none">' +
        (s.err ? "선수 기록을 받지 못했습니다." : "아직 선수 기록이 없습니다.") + "</p>";
    }
    return head + tables;
  }

  /* ── 축구 라이브 카드: 팀 지표 · 주요 장면 · 최근 중계 ──────────
     ESPN 축구 summary 에는 쿼터표·선수 박스가 없어 점수판만 남았다.
     boxscore.teams 의 팀 지표, keyEvents 의 주요 장면, commentary 의
     최근 슈팅·오프사이드를 붙인다. 값이 없는 항목은 그 항목만 뺀다. */

  var SOCCER_STATS = [
    { key: "possessionPct", label: "점유율", suffix: "%" },
    { key: "totalShots", label: "슈팅" },
    { key: "shotsOnTarget", label: "유효 슈팅" },
    { key: "wonCorners", label: "코너킥" },
    { key: "foulsCommitted", label: "파울" },
    { key: "offsides", label: "오프사이드" },
    { key: "saves", label: "선방" },
    { key: "yellowCards", label: "경고", onlyIf: function (h, a) { return h + a > 0; } }
  ];

  // 홈·원정 팀의 박스스코어 한 건. 순서가 아니라 방향(side)·팀 id 로 먼저 찾는다.
  function soccerBoxSide(g, s, side) {
    var boxes = (s && s.data && Array.isArray(s.data.box)) ? s.data.box : [];
    var i;
    for (i = 0; i < boxes.length; i++) if (boxes[i] && boxes[i].side === side) return boxes[i];
    var abbr = String((s && s.data && s.data.sides && s.data.sides[side] && s.data.sides[side].abbr) ||
      (g && g[side] && g[side].abbr) || "").toUpperCase();
    if (abbr) {
      for (i = 0; i < boxes.length; i++) {
        if (String((boxes[i] && boxes[i].abbr) || "").toUpperCase() === abbr) return boxes[i];
      }
    }
    return null;
  }

  function statNumOf(v) {
    var s = String(v == null ? "" : v).trim();
    if (!s) return null;
    var n = Number(s.replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : null;
  }

  function statText(v, suffix) {
    var s = String(v == null ? "" : v).trim();
    if (!s) return "";
    if (suffix && s.indexOf(suffix) < 0) s += suffix;
    return s;
  }

  // 팀 지표: 홈 팀을 왼쪽에 두고 가운데 막대로 비중을 보여 준다
  function soccerStatsHTML(g, s) {
    var hb = soccerBoxSide(g, s, "home"), ab = soccerBoxSide(g, s, "away");
    if (!hb || !ab) return "";
    var hs = hb.stats || {}, as = ab.stats || {};
    var rows = [], active = false;
    // 점수판(홈 왼쪽 · 원정 오른쪽)과 같은 순서로 놓는다
    SOCCER_STATS.forEach(function (r) {
      var av = statText(as[r.key], r.suffix), hv = statText(hs[r.key], r.suffix);
      var an = statNumOf(as[r.key]), hn = statNumOf(hs[r.key]);
      if (!av || !hv || an == null || hn == null) return;
      if (r.onlyIf && !r.onlyIf(hn, an)) return;
      // 킥오프 직후처럼 둘 다 0인 줄은 빼고, 점유율 말고는 아무 일도 없었으면 지표 자체를 그리지 않는다
      if (r.key !== "possessionPct") {
        if (hn + an === 0) return;
        active = true;
      }
      var total = Math.abs(an) + Math.abs(hn);
      var pct = total > 0 ? Math.round((Math.abs(hn) / total) * 100) : 50;
      rows.push('<div class="sb-row">' +
        '<b class="sb-v">' + esc(hv) + "</b>" +
        '<span class="sb-mid"><span class="sb-k">' + esc(r.label) + "</span>" +
          '<span class="sb-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span></span>' +
        '<b class="sb-v r">' + esc(av) + "</b>" +
        "</div>");
    });
    if (!rows.length || !active) return "";
    var hn = String((g.home && (g.home.abbr || g.home.name)) || "홈");
    var an = String((g.away && (g.away.abbr || g.away.name)) || "원정");
    return '<h4 class="lb-sub">팀 지표</h4>' +
      '<div class="sb-stats" aria-label="팀 지표 비교 (홈 ' + esc(hn) + ', 원정 ' + esc(an) + ')">' +
        '<div class="sb-row sb-hd">' +
          '<span class="sb-side"><b>' + esc(hn) + '</b><i class="sb-tag">홈</i></span>' +
          '<span class="sb-k"></span>' +
          '<span class="sb-side r"><b>' + esc(an) + '</b><i class="sb-tag away">원정</i></span>' +
        "</div>" + rows.join("") + "</div>";
  }


  function soccerEventRowHTML(e) {
    var sc = e.score ? String(e.score.home) + "-" + String(e.score.away) : "";   // 홈-원정 순서
    var mark = e.icon
      ? '<span class="bp-mark" role="img" aria-label="' + esc(e.label || "") + '">' + e.icon + "</span>"
      : "";
    return "<li" + (e.big ? ' class="sc"' : "") + ">" +
      '<span class="bp-t">' + esc(e.minute || "") + "</span>" +
      '<span class="bp-x">' + mark + esc(e.text) + "</span>" +
      (sc ? '<span class="bp-s">' + esc(sc) + "</span>" : "") + "</li>";
  }

  // 주요 장면: 최신부터 6개(교체는 2개까지만) 보이고 나머지는 접어 둔다
  function soccerEventsHTML(s) {
    var list = ((s && s.data && s.data.events) || []).slice().reverse();
    if (!list.length) return "";
    var shown = [], rest = [], subs = 0;
    list.forEach(function (e) {
      if (shown.length < 6 && !(e.kind === "sub" && subs >= 2)) {
        if (e.kind === "sub") subs++;
        shown.push(e);
      } else {
        rest.push(e);
      }
    });
    var out = '<h4 class="lb-sub">주요 장면 <span class="lb-sub-note">최근부터</span></h4>' +
      '<ul class="lb-plays">' + shown.map(soccerEventRowHTML).join("") + "</ul>";
    if (rest.length) {
      out += '<details class="lb-more"><summary>이전 장면 ' + rest.length + "개 더 보기</summary>" +
        '<ul class="lb-plays">' + rest.map(soccerEventRowHTML).join("") + "</ul></details>";
    }
    return out;
  }

  function soccerCommentaryHTML(s) {
    var all = (s && s.data && s.data.commentary) || [];
    var list = all.slice(-5).reverse();
    if (!list.length) return "";
    return '<h4 class="lb-sub">최근 중계 <span class="lb-sub-note">슈팅 · 오프사이드</span></h4>' +
      '<ul class="lb-plays">' + list.map(function (c) {
        return '<li><span class="bp-t">' + esc(c.minute || "") + '</span>' +
          '<span class="bp-x">' + esc(c.text) + "</span></li>";
      }).join("") + "</ul>";
  }

  // 불러오는 중 / 받지 못했습니다 / 아직 없음 을 구분해서 한 줄로 알린다
  function soccerLiveExtraHTML(g) {
    var s = summaryEntry(g);
    if (!s) return '<p class="lb-none">실시간 지표 · 중계를 불러오는 중…</p>';
    // 진행 중에도 '누가 만들고 누가 흔들리는지'를 실제 기록으로 한 줄 말한다.
    var board = soccerBoard(g, s.data);
    var verdict = board ? soccerVerdictText(g, board, true) : "";
    var roster = board ? soccerPlayerTableHTML(g, board) : "";
    var out = (verdict ? '<p class="pg-verdict">' + esc(verdict) + "</p>" : "") +
      soccerStatsHTML(g, s) +
      (roster ? '<details class="lb-more"><summary>선수 기록 더 보기</summary>' + roster + "</details>" : "") +
      soccerEventsHTML(s) + soccerCommentaryHTML(s);
    if (out) return out;
    if (s.err) return '<p class="lb-none">실시간 지표를 받지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.</p>';
    return '<p class="lb-none">아직 표시할 중계 데이터가 없습니다.</p>';
  }

  // 박스 맨 위에 붙는 실시간 상황 한 덩이
  function liveSectionHTML(g) {
    var r = g.result || {};
    var volleyballNote = g.sport === "volleyball"
      ? kovoRelayHTML(g)
      : "";
    return '<section class="lbox" aria-label="지금 경기 상황">' +
      liveHeadHTML(g) +
      liveScoreHTML(g) +
      volleyballNote +
      linesTableHTML(g, r) +
      (g.sport === "soccer" ? soccerLiveExtraHTML(g) : "") +
      livePlaysHTML(g) +
      liveRosterHTML(g) +
      "</section>";
  }

  // 펼쳐 둔 진행 중 경기의 실시간 부분만 다시 그리고, 안쪽은 높이 auto 로 둔다
  // · lbox 를 통째로 갈아끼우면 펼쳐 둔 <details>(이전 장면·선수 기록)가 접히므로 그 상태는 옮겨 준다
  function replaceLiveBox(box, g) {
    if (!box) return;
    var openIdx = [];
    Array.prototype.forEach.call(box.querySelectorAll("details"), function (d, i) {
      if (d.open) openIdx.push(i);
    });
    var tpl = document.createElement("div");
    tpl.innerHTML = liveSectionHTML(g);
    var next = tpl.firstChild;
    if (!next) return;
    box.parentNode.replaceChild(next, box);
    if (!openIdx.length) return;
    Array.prototype.forEach.call(next.querySelectorAll("details"), function (d, i) {
      if (openIdx.indexOf(i) >= 0) d.open = true;
    });
  }

  function refreshLiveSummary(item, g, force) {
    loadLiveSummary(g, !!force, function () {
      var it = itemOf(g.id);
      if (!it || !it.classList.contains("open")) return;
      replaceLiveBox(it.querySelector(".lbox"), g);
      paintStarters(it, g);
    });
  }

  // 경기 전 카드: 공식 선발이 보통 나오는 시각대에만 summary 를 다시 확인한다.
  //  · 축구는 킥오프 3시간 전부터, NBA 는 2시간 전부터 시작 30분 뒤까지(30초 갱신에 맞춰 2분에 한 번)
  function maybeFetchStarters(g, item) {
    if (!g || (g.sport !== "soccer" && g.sport !== "basketball")) return;
    if (g.result) return;                       // 진행 중·종료는 다른 경로가 갱신한다
    var t = new Date(g.start).getTime();
    if (!isFinite(t)) return;
    var now = Date.now();
    var lead = g.sport === "soccer" ? 3 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000;
    if (now < t - lead || now > t + 30 * 60 * 1000) return;
    var s = summaryEntry(g);
    if (s && now - s.at < 120000) return;
    loadLiveSummary(g, false, function () { paintStarters(item, g); });
  }

  function refreshPostgameSummary(item, g, force) {
    loadLiveSummary(g, !!force, function () {
      var it = itemOf(g.id);
      if (!it || !it.classList.contains("open")) return;
      var old = it.querySelector(".postgame");
      if (!old) return;
      var tpl = document.createElement("div");
      tpl.innerHTML = postgameHTML(g);
      if (tpl.firstChild) old.parentNode.replaceChild(tpl.firstChild, old);
      paintStarters(it, g);
    });
  }

  function indexEvents(j, sport, path) {
    var out = {};
    ((j && j.events) || []).forEach(function (ev) {
      var p = parseEvent(ev, sport, path);
      if (p) out[p.id] = p;
    });
    return out;
  }

  // 스코어보드 한 번 받기. dates 는 시도할 YYYYMMDD 목록(없으면 기본=오늘).
  function fetchBoard(path, dates) {
    var list = dates && dates.length ? dates : [null];
    var events = {}, ok = false, errs = [];
    var chain = Promise.resolve();
    list.forEach(function (dd) {
      chain = chain.then(function () {
        if (ok && dd !== list[0]) return; // 첫 응답에 이미 들어 있으면 날짜 조회는 건너뜁니다
        var url = ESPN_BASE + path + "/scoreboard" + (dd ? "?dates=" + dd + "&limit=100" : "");
        return fetchJSON(url).then(function (j) {
          ok = true;
          var m = indexEvents(j, sportOfPath(path), path);
          Object.keys(m).forEach(function (k) { events[k] = m[k]; });
        }, function (e) {
          errs.push(String((e && e.message) || e));
        });
      });
    });
    return chain.then(function () {
      return { ok: ok, path: path, events: events, err: errs.join(" / ") };
    });
  }

  // espnId 우선, 없으면 팀 약어·시작 시각으로 보조 매칭
  function findEvent(g, map, path) {
    if (g.espnId && map[g.espnId]) return map[g.espnId];
    var a = String((g.away && g.away.abbr) || "").toUpperCase();
    var h = String((g.home && g.home.abbr) || "").toUpperCase();
    if (!a || !h) return null;
    var t = new Date(g.start).getTime();
    var hit = null;
    Object.keys(map).forEach(function (id) {
      var ev = map[id];
      if (path && ev.path !== path) return;
      if (String(ev.awayAbbr).toUpperCase() !== a) return;
      if (String(ev.homeAbbr).toUpperCase() !== h) return;
      if (ev.date && isFinite(t) && Math.abs(new Date(ev.date).getTime() - t) > 30 * 3600 * 1000) return;
      hit = ev;
    });
    return hit;
  }

  // 받은 값을 data.js 경기에 덮어쓴다. 바뀌었으면 true.
  function updateGame(g, ev) {
    if (!ev || ev.state === "pre") return false;
    if (ev.awayScore == null || ev.homeScore == null) return false;
    var prev = g.result || null;
    var before = JSON.stringify(prev);

    if (ev.state === "post") {
      if (prev && prev.state === "final") return false;   // 이미 받아 둔 최종 결과는 그대로 둔다
      if (prev && prev.state === "live") LIVE.ended[g.id] = true;
      g.result = {
        state: "final",
        detail: liveDetail(ev),
        awayScore: ev.awayScore,
        homeScore: ev.homeScore,
        lines: ev.lines || (prev && prev.lines) || null,
        top: (ev.top && ev.top.length ? ev.top : (prev && prev.top)) || null,
        espnPath: ev.path,
        espnId: String(ev.id)
      };
      g.status = "final";
    } else {
      g.result = {
        state: "live",
        detail: liveDetail(ev),
        awayScore: ev.awayScore,
        homeScore: ev.homeScore,
        lines: ev.lines || null,
        top: (ev.top && ev.top.length) ? ev.top : null,
        espnPath: ev.path,
        espnId: String(ev.id)
      };
      g.status = "live";
    }
    noteLiveClock(g);
    var changed = before !== JSON.stringify(g.result);
    if (changed) notifyFavoriteGameChange(g, prev, g.result);
    return changed;
  }

  function setRefreshBusy(on) {
    if (!elLiveRefresh) return;
    elLiveRefresh.disabled = !!on;
    elLiveRefresh.textContent = on ? "확인 중…" : "새로고침";
  }

  function hhmm(d) {
    if (!d) return "";
    var p = parts(d);
    return p.hh + ":" + p.mm;
  }

  function liveNowCount() {
    var t = todayStr(), y = addDays(t, -1), n = 0;
    GAMES.forEach(function (e) {
      if (e.date !== t && e.date !== y) return;
      if (e.g.result && e.g.result.state === "live") n++;
    });
    return n;
  }

  function paintLiveBar() {
    if (!elLiveBar) return;
    var n = liveNowCount();
    var cands = liveCandidates();
    var kovoFail = !!LIVE.kovoErr;
    if (!cands.length && !n && !kovoFail) { elLiveBar.hidden = true; return; }
    elLiveBar.hidden = false;
    elLiveBar.classList.toggle("live", n > 0);
    var failed = !!LIVE.err && (!LIVE.lastOk || Date.now() - LIVE.lastOk.getTime() > LIVE_STALE_MS);
    elLiveBar.classList.toggle("err", failed);
    if (elLiveText) {
      elLiveText.textContent = failed
        ? (LIVE.lastOk ? "실시간 연결 지연 · 저장 데이터 표시" : "실시간 정보를 못 받았습니다 · 저장 데이터 표시")
        : (n ? "지금 " + n + "경기 진행 중"
          : (kovoFail ? "KOVO 실시간 연결 실패 · 새로고침을 눌러 주세요" : "지금 진행 중인 경기 없음"));
    }
    if (elLiveTime) elLiveTime.textContent = LIVE.lastOk ? "확인 " + hhmm(LIVE.lastOk) : "";
  }

  function paintTiles() {
    Array.prototype.forEach.call(elList.querySelectorAll(".tile"), function (tile) {
      var chip = tile.querySelector(".tile-live");
      if (!chip) return;
      var n = gamesOf(state.day).filter(function (g) {
        return g.sport === tile.dataset.sport && g.result && g.result.state === "live";
      }).length;
      chip.hidden = !n;
      chip.textContent = n ? "LIVE " + n : "";
    });
  }

  // 지금 목록에 놓인 줄을 지금 상태 기준 순서(LIVE → 예정 → 종료)로 다시 놓는다.
  // 이미 그 순서면 DOM 을 건드리지 않는다(10초 폴링마다 스크롤이 튀지 않게).
  function reorderRows() {
    var rows = elList.querySelector(".rows");
    if (!rows) return;
    var want;
    if (state.favorites) want = favoriteGames().map(function (entry) { return entry.g.id; });
    else if (state.allSports || state.sport) want = visibleGames().map(function (g) { return g.id; });
    else return;                       // 홈(종목 타일)에는 경기 줄이 없다
    var have = Array.prototype.map.call(rows.children, function (li) { return li.dataset.id; });
    if (want.join("|") === have.join("|")) return;
    var byId = {};
    Array.prototype.forEach.call(rows.children, function (li) { byId[li.dataset.id] = li; });
    want.forEach(function (id) { if (byId[id]) rows.appendChild(byId[id]); });
  }

  // 화면의 점수 자리만 다시 그린다(줄·펼친 박스·타일·실시간 줄)
  function paintLive() {
    Array.prototype.forEach.call(elList.querySelectorAll(".mrow-item"), function (item) {
      var e = gameEntry(item.dataset.id);
      if (!e) return;
      var slot = item.querySelector(".mslot");
      if (slot) {
        var sh = scoreSlotHTML(e.g);
        if (slot.innerHTML !== sh) slot.innerHTML = sh;
      }
      var pill = item.querySelector(".mpill");
      if (pill) {
        var ph = livePillHTML(e.g);
        if (pill.innerHTML !== ph) pill.innerHTML = ph;
      }
    });

    // 경기 상태(LIVE·종료)가 바뀌면 목록 줄 순서도 LIVE → 예정 → 종료로 다시 맞춘다.
    reorderRows();

    // 펼쳐 둔 박스만 다시 그린다(높이는 auto 라 애니메이션에 영향 없음)
    var open = elList.querySelector(".mrow-item.open");
    if (open) {
      var oe = gameEntry(open.dataset.id);
      if (oe) {
        var oeLive = !!(oe.g.result && oe.g.result.state === "live");
        var hasLive = !!open.querySelector(".lbox");
        if (oeLive !== hasLive) {
          // 진행 중 ↔ 종료로 바뀌면 박스 구성 자체가 달라진다
          var wrap = open.querySelector(".cbox-wrap");
          if (wrap) {
            wrap.style.height = "auto";
            wrap.innerHTML = boxHTML(oe.g);
          }
        } else if (oeLive) {
          // 남은 시간은 위에서 1초마다 따로 적으므로, 여기서는 점수·쿼터표만 새 값으로 맞춘다
          replaceLiveBox(open.querySelector(".lbox"), oe.g);
        } else {
          var old = open.querySelector(".rbox");
          if (old) {
            var tpl = document.createElement("div");
            tpl.innerHTML = resultHTML(oe.g);
            if (tpl.firstChild) old.parentNode.replaceChild(tpl.firstChild, old);
          }
        }
        // 선발 라인업 칸은 lbox·rbox 밖에 있어 위 재구성에 지워지지 않는다.
        // 경기 전에 열어 둔 카드는 발표 시각대에 다시 확인하고, 값이 오면 그 자리만 다시 그린다.
        if (!oeLive && !(oe.g.result && oe.g.result.state === "final")) maybeFetchStarters(oe.g, open);
        paintStarters(open, oe.g);
        // 펼쳐 둔 진행 중 경기는 선수 기록·최근 플레이도 10초마다 새로 받는다
        if (oeLive) refreshLiveSummary(open, oe.g, false);
        else if (oe.g.result && oe.g.result.state === "final" && (oe.g.sport === "basketball" || oe.g.sport === "soccer")) {
          var postgameEntry = summaryEntry(oe.g);
          if (!postgameEntry || (postgameEntry.err && Date.now() - postgameEntry.at > 60000)) {
            refreshPostgameSummary(open, oe.g, false);
          }
        }
      }
    }

    paintTiles();
    paintLiveBar();
    paintHomeLive();
  }

  function finishPoll(ok, errs, manual) {
    LIVE.busy = false;
    if (manual) setRefreshBusy(false);
    if (ok) { LIVE.err = null; LIVE.lastOk = new Date(); }
    else LIVE.err = errs.filter(Boolean).join(" / ") || "network";
    paintLive();
  }

  // 지금 위치가 어느 경기의 진행 시간대인지(시작 10분 전 ~ 시작 4시간 후)
  function anyLiveWindow() {
    var now = Date.now();
    var list = liveCandidates();
    for (var i = 0; i < list.length; i++) {
      if (list[i].g.result && list[i].g.result.state === "live") return true;
      var t = new Date(list[i].g.start).getTime();
      if (!isFinite(t)) continue;
      if (now >= t - 10 * 60 * 1000 && now <= t + 4 * 60 * 60 * 1000) return true;
    }
    return false;
  }

  function anyKovoWindow() {
    var now = Date.now(), day = todayStr();
    for (var i = 0; i < GAMES.length; i++) {
      var e = GAMES[i];
      if (!e.g || e.g.sport !== "volleyball" || e.date !== day) continue;
      if (e.g.result && e.g.result.state === "live") return true;
      var t = new Date(e.g.start).getTime();
      if (isFinite(t) && now >= t - 10 * 60 * 1000 && now <= t + 4 * 60 * 60 * 1000) return true;
    }
    return false;
  }

  function pollLive(manual) {
    pollKovoLive(manual);
    if (LIVE.busy) return;
    var cands = liveCandidates();
    if (!cands.length) { LIVE.err = null; paintLive(); return; }
    if (manual) LIVE.dated = {};

    var paths = {};
    cands.forEach(function (c) { (paths[c.path] = paths[c.path] || []).push(c); });

    LIVE.busy = true;
    if (manual) setRefreshBusy(true);

    var keys = Object.keys(paths);
    Promise.all(keys.map(function (p) { return fetchBoard(p, null); })).then(function (res) {
      var map = {}, ok = false, errs = [];
      res.forEach(function (r) {
        if (r.ok) { ok = true; Object.keys(r.events).forEach(function (id) { map[id] = r.events[id]; }); }
        else errs.push(r.err);
      });

      cands.forEach(function (c) {
        var ev = findEvent(c.g, map, c.path);
        if (ev) updateGame(c.g, ev);
      });

      // 기본 응답에 없는 경기 중 '진행 중'으로 남아 있는 것은 날짜를 지정해 한 번 더 확인
      var missing = cands.filter(function (c) {
        return !findEvent(c.g, map, c.path) && c.g.result && c.g.result.state === "live";
      }).slice(0, 3);
      if (!missing.length) { finishPoll(ok, errs, manual); return; }

      var extra = missing.map(function (c) {
        var t0 = new Date(c.g.start);
        var day = parts(t0);
        var prevDay = parts(new Date(t0.getTime() - 24 * 3600 * 1000));
        // KST 아침 경기는 미국 날짜로 전날일 수 있어 양쪽 날짜를 다 시도한다
        var dates = [prevDay.y + prevDay.m + prevDay.d, day.y + day.m + day.d]
          .filter(function (v, i, a) { return a.indexOf(v) === i; });
        var key = c.path + "|" + dates.join(",");
        var hit = LIVE.dated[key];
        if (hit && Date.now() - hit.at < DATED_TTL) {
          return Promise.resolve({ ok: true, path: c.path, events: hit.events, err: "" });
        }
        return fetchBoard(c.path, dates).then(function (r) {
          if (r.ok) LIVE.dated[key] = { at: Date.now(), events: r.events };
          return r;
        });
      });

      Promise.all(extra).then(function (rs) {
        rs.forEach(function (r) {
          if (r && r.ok) { ok = true; Object.keys(r.events).forEach(function (id) { map[id] = r.events[id]; }); }
        });
        missing.forEach(function (c) {
          var ev = findEvent(c.g, map, c.path);
          if (ev) updateGame(c.g, ev);
        });
        var errsAll = errs.concat(rs.map(function (r) { return r && r.err; }));
        finishPoll(ok, errsAll, manual);
      }, function (e) { finishPoll(ok, errs.concat(String(e && e.message || e)), manual); });
    }, function (e) {
      finishPoll(false, [String(e && e.message || e)], manual);
    });
  }

  function startLive() {
    if (!elLiveBar) return;
    paintLive();
    pollLive(false);

    // 진행 중인 경기가 있으면 10초, 아니면 30초에 한 번. 다음 간격은 그때그때 다시 정한다.
    function livePollDelay() {
      return (anyLiveWindow() || anyKovoWindow()) ? LIVE_MS : LIVE_IDLE_MS;
    }
    function loopLivePoll() {
      if (LIVE.timer) window.clearTimeout(LIVE.timer);
      LIVE.timer = window.setTimeout(function () {
        LIVE.timer = null;
        if (!document.hidden) pollLive(false);   // 백그라운드 탭에서는 요청하지 않음
        loopLivePoll();
      }, livePollDelay());
    }
    loopLivePoll();

    // 받아 둔 남은 시간을 1초씩 줄여 그린다(폴링 사이에도 경기 시계가 저절로 흐르게)
    if (LIVE.tick) window.clearInterval(LIVE.tick);
    LIVE.tick = window.setInterval(tickLiveClocks, 1000);

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        // 백그라운드에 있는 동안은 시계 기준점이 낡으니 버린다(돌아오면 바로 새로 받는다)
        LIVE.clock = {};
        return;
      }
      tickLiveClocks();
      pollLive(false);
    });
    window.addEventListener("focus", function () {
      if (!document.hidden) pollLive(false);
    });
    window.addEventListener("pageshow", function (e) {
      if (e && e.persisted) pollLive(false);   // 뒤로가기로 되살아난 화면
    });
    window.addEventListener("online", function () { pollLive(false); });
    if (elLiveRefresh) elLiveRefresh.addEventListener("click", function () { pollLive(true); });
  }

  /* ── 시작 ──────────────────────────────────────────── */
  // 해시로 바로 들어온 경우 그 화면부터 (없으면 홈)
  (function initFromHash() {
    var r = parseRoute();
    if (r.favorites) {
      state.favorites = true;
      state.openId = r.openId;
      if (r.openId) {
        var favoriteEntry = gameEntry(r.openId);
        if (favoriteEntry) state.day = favoriteEntry.date;
      }
      return;
    }
    if (r.allSports) {
      state.allSports = true;
      state.openId = r.openId;
      if (r.openId) {
        var allEntry = gameEntry(r.openId);
        if (allEntry) state.day = allEntry.date;
      }
      return;
    }
    if (!r.sport) {
      /* 첫 화면(주소에 해시 없음) — 예전 홈처럼 오늘 경기를 요일 바 위에 바로 띄운다.
         종목은 탭으로 고르고, 요일(월~일) 칸을 누르면 그 날 경기로 바뀐다.
         VERSUS 로고를 누르면 종목별 카드 화면(예전 '종목 선택')으로 돌아간다. */
      if (!(location.hash || "").replace(/^#/, "")) {
        state.allSports = true;
        writeHash("all", true);
      }
      return;
    }
    state.sport = r.sport;
    if (r.openId) {
      var e = gameEntry(r.openId);
      if (e) {
        state.openId = r.openId;
        state.day = e.date;
        return;
      }
    }
    // 종목 화면 직접 진입: 그 종목 경기가 있는 첫 날짜로 맞춰 준다
    if (!gamesIn(state.day, r.sport).length) {
      var d = DAYS.filter(function (dd) { return gamesIn(dd.date, r.sport).length > 0; })[0];
      if (d) state.day = d.date;
    }
  })();

  bindStripDrag();

  elList.addEventListener("click", function (e) {
    var teamButton = e.target.closest ? e.target.closest(".team-link") : null;
    if (teamButton && elList.contains(teamButton)) {
      e.preventDefault();
      e.stopPropagation();
      var teamItem = teamButton.closest(".mrow-item");
      if (!teamItem) return;
      if (!teamItem.classList.contains("open")) toggleItem(teamItem);
      var teamName = teamButton.dataset.teamFocus;
      window.setTimeout(function () {
        var blocks = teamItem.querySelectorAll(".tblock");
        for (var i = 0; i < blocks.length; i++) {
          if (blocks[i].dataset.teamName === teamName) {
            var block = blocks[i];
            block.scrollIntoView({ block: "nearest", behavior: "smooth" });
            block.classList.add("team-focus");
            window.setTimeout((function (target) {
              return function () { target.classList.remove("team-focus"); };
            })(block), 1400);
            break;
          }
        }
      }, 380);
      return;
    }
    var notifyButton = e.target.closest ? e.target.closest("[data-favorite-notify]") : null;
    if (notifyButton && elList.contains(notifyButton)) {
      e.preventDefault();
      requestFavoriteNotifications();
      return;
    }
    var button = e.target.closest ? e.target.closest(".fav-toggle") : null;
    if (!button || !elList.contains(button)) return;
    e.preventDefault();
    e.stopPropagation();
    var openId = state.openId;
    toggleFavorite(button.dataset.favSport, button.dataset.favTeam);
    if (state.favorites && openId && !itemOf(openId)) writeHash("favorites", true);
  });

  elEmptyCta.addEventListener("click", function () {
    var type = elEmptyCta.dataset.ctaType;
    var id = elEmptyCta.dataset.ctaId;
    if (!id) return;
    if (type === "day") {
      state.day = id;
      state.openId = null;
      writeHash(stateRoutePrefix(), true);
      render();
    } else if (type === "sport") {
      selectSport(id);
    }
  });

  // 로고(CLUTCH) 또는 목록 화면의 '종목 선택' 칩 → 홈
  elHomeLink.addEventListener("click", function (e) {
    // 헤더의 VERSUS — 목록·팀·순위 어디서 눌러도 홈(종목 선택)으로.
    // 이미 홈이면 화면을 다시 그리지 않고 맨 위로만 올린다.
    var alreadyHome = state.sport === null && !state.favorites && !state.allSports;
    e.preventDefault();
    if (alreadyHome) {
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (err) { window.scrollTo(0, 0); }
      return;
    }
    goHome();
  });
  elBack.addEventListener("click", goHome);

  // 선수 기록 표의 '교체명단' 펼치기 — 재그리기에도 상태가 남도록 LIVE.benchOpen 에 적어 둔다.
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("[data-lb-bench]") : null;
    if (!btn) return;
    var box = btn.closest(".lb-team-box");
    var bd = box ? box.querySelector(".lb-bench-body") : null;
    if (!bd) return;
    var willOpen = bd.hasAttribute("hidden");
    if (willOpen) bd.removeAttribute("hidden"); else bd.setAttribute("hidden", "");
    LIVE.benchOpen[btn.getAttribute("data-lb-bench")] = willOpen;
    btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    btn.textContent = "교체명단 " + (bd.getAttribute("data-count") || "") + "명 " + (willOpen ? "접기 ⌃" : "보기 ⌄");
  });

  window.addEventListener("hashchange", syncFromHash);
  window.addEventListener("popstate", syncFromHash);

  /* ── 데이터 기준 시각 ──────────────────────────────── */
  function paintDataFreshness() {
    if (DATA.updatedAt) {
      var u = parts(DATA.updatedAt);
      var updatedMs = Date.parse(DATA.updatedAt);
      var staleData = isFinite(updatedMs) && Date.now() - updatedMs > 36 * 60 * 60 * 1000;
      elDataNote.textContent = "데이터 기준 " + Number(u.m) + "/" + Number(u.d) + " " + u.hh + ":" + u.mm +
        (staleData ? " · 갱신 지연" : "");
      elDataNote.classList.toggle("stale", staleData);
      elDataNote.title = staleData ? "데이터가 36시간 이상 갱신되지 않았습니다." : "마지막 데이터 갱신 시각";
    } else {
      elDataNote.textContent = "데이터 기준 —";
      elDataNote.classList.add("stale");
      elDataNote.title = "데이터 갱신 시각을 확인할 수 없습니다.";
    }
  }
  paintDataFreshness();
  window.setInterval(paintDataFreshness, 15 * 60 * 1000);

  render();
  startDayRollover();
  startLive();
})();
