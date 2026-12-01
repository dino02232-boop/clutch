/* VERSUS — 배당 선택지의 적중 판정 한 곳.
 *
 * tools/settle_bets.py 의 settle_pick 과 **같은 기준**으로 한 선택지의 결과를 판정한다.
 *   승부식 : 점수가 같으면 무승부 적중. 무승부가 없는 종목(농구 등)은 홈·원정이 적특.
 *   핸디캡 : 고른 쪽에 기준점을 더한 값으로 승패, 정확히 0 이면 적특.
 *   언오버 : 두 팀 득점 합과 기준점을 비교, 같으면 적특.
 * 서버 정산(settle_bets.py)과 화면(종료 경기 배당 판 · 내 베팅 내역 · 공유한 베팅 카드)이
 * 서로 다른 답을 내지 않도록, 이 규칙은 이 파일에만 적는다.
 *
 * window.clutchOddsOutcome(market, pick, line, game) → "won" | "lost" | "push" | ""
 * ("" = 아직 끝나지 않았거나 판정할 수 없는 선택지)
 */
(function () {
  'use strict';
  var ALIAS = { h2h: 'moneyline', '1x2': 'moneyline', handicap: 'spread', ou: 'total' };
  function oddsOutcome(market, pick, line, g) {
    if (!g) return '';
    var r = g.result || {};
    if (r.state !== 'final') return '';
    if (r.awayScore == null || r.homeScore == null) return '';
    var away = Number(r.awayScore), home = Number(r.homeScore);
    if (!isFinite(away) || !isFinite(home)) return '';
    var mk = ALIAS[market] || market;
    if (mk === 'moneyline') {
      if (away === home) {
        if (pick === 'draw') return 'won';
        // 경기 뒤 ESPN 이 배당을 내려도, 무승부가 있는 종목(축구)이면 홈·원정은 미적중이다.
        var ml = (g.odds && g.odds.moneyline) || {};
        return (ml.draw != null || String(g.sport || '') === 'soccer') ? 'lost' : 'push';
      }
      if (pick === 'draw') return 'lost';
      return ((pick === 'away') === (away > home)) ? 'won' : 'lost';
    }
    var ln = parseFloat(String(line == null ? '' : line).replace(/\u2212/g, '-').replace(/^\s*\+/, '').trim());
    if (!isFinite(ln)) return '';
    if (mk === 'spread') {
      if (pick !== 'home' && pick !== 'away') return '';
      var margin = pick === 'home' ? (home + ln - away) : (away + ln - home);
      return Math.abs(margin) < 1e-9 ? 'push' : (margin > 0 ? 'won' : 'lost');
    }
    if (mk === 'total') {
      if (pick !== 'over' && pick !== 'under') return '';
      var total = away + home;
      return Math.abs(total - ln) < 1e-9 ? 'push' : (((pick === 'over') === (total > ln)) ? 'won' : 'lost');
    }
    return '';
  }
  window.clutchOddsOutcome = oddsOutcome;
})();
