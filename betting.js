(function () {
  'use strict';
  var db = window.clutchDb, auth = window.clutchAuth, slip = [], me = null, balance = 0, userUnsub = null, myChar = null;
  // 🏟 내 공터의 배당 보너스(천분율). home-items.js 의 건물 buff 합 — users/{uid}/buildings 를 구독해 채운다.
  var homePct = 0, homeUnsub = null;
  // 👕 장비(옷·장신구) 배당 보너스(천분율) — shop-items.js GEAR. 모자·신발은 마이타운 하루 수익 쪽.
  var gearPct = 0;
  // 🏋️ 훈련 — users.train 단계 × 0.5%(5‰). 최대 20단계(+10%). 별합산(곱셈).
  var trainPct = 0;
  // 베팅 아이템 — 재고가 아니라 '이 베팅에서 함께 결제'하는 옵션이다.
  //   boost : +1,000P 정액, 합산 배당 ×1.1
  //   shield: 건 금액만큼 추가, 한 경기만 틀려 낙첨되면 정산 때 stake 환불
  var ITEM = window.VERSUS_SHOP || { BOOST_RATE: 0.1, BOOST_MIN: 1000, BOOST_MULT: 1.1, SHIELD_RATIO: 1, SUPPORT_POINTS: 10000 };
  var useBoost = false, useShield = false;
  // 👑 정복자 보너스 — 내가 점령한 리그(crown.js)의 경기를 담으면 합산 배당 ×1.1, 슬립당 1회.
  //    부스터와 달리 결제도, 켜고 끄는 스위치도 없다(자동 적용). crown.js 가 없으면 그냥 꺼진다.
  var CROWN = window.VERSUS_CROWN || null;
  function crownOwned() { return (CROWN && me) ? CROWN.myLeagues(me.uid) : []; }
  function crownOf(picks) { return CROWN ? CROWN.crownOf(picks, crownOwned()) : []; }
  /* 슬립에 든 리그 중 내 최고 순위의 보너스 % (1위 30 · 2위 20 · 3위 10 · 그 아래 0) */
  function crownPctOf(leagues) { return (CROWN && me) ? CROWN.pctFor(me.uid, leagues) : 0; }
  function combined(baseMult, boostOn, crownOn) {
    // 부스터(×1.1) · 정복자(×1.1) · 내 공터(+N%) · 장비(+N‰)를 모두 곱한 뒤 소수 둘째 자리에서 한 번만 반올림.
    // 정산(tools/settle_bets.py)도 같은 순서로 계산해야 화면 배당과 실제 지급이 같다.
    var pct = Array.isArray(crownOn) ? crownPctOf(crownOn) : (Number(crownOn) || 0);
    var f = (boostOn ? ITEM.BOOST_MULT : 1) * (pct ? 1 + pct / 100 : 1) * (1 + homePct / 1000) * (1 + gearPct / 1000) * (1 + trainPct / 1000);
    return f === 1 ? baseMult : Math.round(baseMult * f * 100) / 100;
  }
  /* 아이템 값 — 이제 정액이 아니라 베팅액에 비례한다.
       🚀 배당 부스터   : 베팅액의 10%, 최소 1,000P
       🛡 한폴낙 방지권 : 베팅액과 같은 금액(100%)
     stake 는 '실제로 거는 금액'이고, 총 필요 포인트 = stake + 아이템 값. */
  function itemFees(stake) {
    var s = Math.max(0, Number(stake) || 0), f = 0;
    if (useBoost && slip.length) f += Math.max(Number(ITEM.BOOST_MIN) || 1000, Math.round(s * (Number(ITEM.BOOST_RATE) || 0)));
    if (useShield && distinctGames() >= 2) f += Math.round(s * (Number(ITEM.SHIELD_RATIO) || 1));
    return f;
  }
  // 점령 리그의 짧은 이름(지도 데이터에 없으면 id 그대로) — Bet 창의 안내 줄에 쓴다.
  function crownNames(leagues) {
    var map = (window.VERSUS_MAP || {}).leagues || {};
    return (leagues || []).map(function (id) {
      var L = map[id] || {};
      return L.short || L.name || id;
    });
  }
  function distinctGames() {
    var seen = {};
    slip.forEach(function (x) { seen[x.gameId] = 1; });
    return Object.keys(seen).length;
  }
  function betCost(stake) { return Math.max(0, Number(stake) || 0) + itemFees(stake); }
  /* 원금(베팅액)은 그대로 걸고, 아이템 값은 따로 더 낸다.
     다만 원금 + 아이템 값이 잔액을 넘으면 그때만 원금을 잔액 한도까지 내린다
     (예: 잔액 120만에 120만을 입력하고 부스터를 켜면 → 베팅 109만 + 부스터 11만).
     stakeWanted 는 사용자가 직접 정한 원금이라, 아이템을 끄면 그 값으로 돌아온다. */
  var stakeWanted = 0;
  function feesNow(stake) { return itemFees(stake); }
  /* stake + 아이템 값 <= budget 인 가장 큰 100 단위 원금(잔액 한도 맞출 때). */
  function solveStake(budget) {
    var b = Math.max(0, Number(budget) || 0);
    var rate = (useShield && distinctGames() >= 2 ? (Number(ITEM.SHIELD_RATIO) || 1) : 0)
             + (useBoost && slip.length ? (Number(ITEM.BOOST_RATE) || 0) : 0);
    var s = Math.floor(b / (1 + rate) / 100) * 100;
    if (!(s >= 0)) s = 0;
    var guard = 0;
    while (s > 0 && betCost(s) > b && guard++ < 500) s -= 100;
    while (betCost(s + 100) <= b && guard++ < 500) s += 100;
    return Math.max(0, Math.min(s, b));
  }
  /* 화면의 베팅액을 '원금 + 잔액' 기준으로 다시 맞춘다. */
  function syncStake() {
    var input = el('betStake');
    var s = stakeWanted;
    if (s + feesNow(s) > balance) s = solveStake(balance);   // 잔액이 모자랄 때만 원금을 내린다
    if (input && String(input.value) !== String(s)) input.value = s;
    return s;
  }
  function setStakeWanted(v) {
    stakeWanted = Math.max(0, Math.floor(Number(v) || 0));
    syncStake();
    paint();
  }
  function toggleItem(kind, on) {
    if (kind === 'boost') useBoost = !!on; else useShield = !!on;
    syncStake();
    paint();
  }
  function setBudget(budget) { setStakeWanted(Math.max(0, Number(budget) || 0)); }
  var el = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Math.floor(Number(n) || 0).toLocaleString('ko-KR'); };
  var esc = function (s) { return String(s || '').replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  function gameMap() {
    var m = {};
    ((window.CLUTCH_DATA || {}).days || []).forEach(function (d) { (d.games || []).forEach(function (g) { m[g.id] = Object.assign({date:d.date},g); }); });
    return m;
  }
  function dec(a) { a = Number(a); return a > 0 ? 1 + a / 100 : 1 + 100 / Math.abs(a); }
  // 경기 시작(KST) 뒤에는 배당을 고를 수 없다. LIVE·종료 상태도 잠근다.
  // 카드를 그리는 app.js 와 같은 함수를 쓰고, 없으면 여기서 같은 기준으로 판단한다.
  function betLocked(g) {
    if (window.clutchBetLocked) return window.clutchBetLocked(g);
    if (!g) return true;
    var r = g.result || {};
    if (r.state === 'live' || r.state === 'final') return true;
    if (g.status === 'live' || g.status === 'final') return true;
    var t = new Date(g.start).getTime();
    return !isFinite(t) || Date.now() >= t;
  }
  function closeText() { return window.clutchBetCloseText || '베팅 마감'; }
  // 화면에 그려진 배당 칸을 잠근다. app.js 가 다시 그린 카드든, 시작 시각만 지난
  // 카드(라이브 폴링이 없을 때)든 배당 칸과 배당 박스를 같은 모양으로 맞춘다.
  function lockDom() {
    var gm = gameMap();
    Array.prototype.forEach.call(document.querySelectorAll('.o-pick'), function (b) {
      if (!betLocked(gm[b.dataset.betGame])) return;
      if (!b.disabled) b.disabled = true;
      if (b.getAttribute('aria-disabled') !== 'true') b.setAttribute('aria-disabled', 'true');
      b.setAttribute('data-bet-closed', '1');
      if (!b.classList.contains('is-closed')) b.classList.add('is-closed');
      var box = b.closest ? b.closest('.obox') : null;
      if (!box) return;
      box.classList.add('is-closed');
      var head = box.querySelector('.o-head');
      if (!head || head.querySelector('.o-closed-note')) return;
      var note = document.createElement('span');
      note.className = 'o-closed-note';
      note.textContent = '🔒 ' + closeText();
      var headTitle = head.querySelector('b');
      if (headTitle && headTitle.nextSibling) head.insertBefore(note, headTitle.nextSibling);
      else head.appendChild(note);
    });
  }
  // 슬립에 담아 둔 픽 중 경기가 시작된 것을 뺀다. 뺀 게 있으면 Bet 을 펼쳐 알린다.
  function pruneClosed() {
    if (!slip.length) return 0;
    var gm = gameMap(), dropped = [];
    slip = slip.filter(function (x) {
      if (!betLocked(gm[x.gameId])) return true;
      dropped.push(x);
      return false;
    });
    if (!dropped.length) return 0;
    if (el('betDock')) el('betDock').classList.remove('is-min');
    syncDock();
    say('경기가 시작되어 베팅 슬립에서 뺐습니다: ' + dropped.map(function (x) { return x.home + ' vs ' + x.away; }).join(', '));
    paint();
    return dropped.length;
  }
  // 화면에 보이는 배당(소수 둘째 자리)과 예상 획득을 같은 값으로 계산한다.
  function payout(stake, mult) { var m = Math.round(mult * 100) / 100; return Math.floor(stake * m + 1e-9); }
  function say(text) { var n = el('betNotice'); if (n) n.textContent = text; }
  // 로그인·로그아웃 결과는 auth.js 의 토스트를 그대로 쓴다(없는 화면에서는 Bet 창 안내로 대신).
  function toast(text) { if (window.clutchToast) return window.clutchToast(text); say(text); }
  // 접힘/펼침 상태를 버튼 문구와 aria-label 로도 알려 준다.
  function syncDock() {
    var dock = el('betDock'), btn = el('betDockToggle');
    if (!dock || !btn) return;
    var min = dock.classList.contains('is-min');
    btn.textContent = min ? '펼치기 ⌃' : '접기 ⌄';
    btn.setAttribute('aria-label', min ? 'Bet 펼치기' : 'Bet 접기');
    btn.setAttribute('aria-expanded', min ? 'false' : 'true');
  }
  function toggleDock() {
    el('betDock')?.classList.toggle('is-min');
    syncDock();
  }
  function mount() {
    // 경기 홈(games.html)에는 .top 머리와 배당 카드가 있다. 자유게시판·랭킹처럼 배당 슬립이 없는
    // 페이지에서는 내비게이션(닉네임·포인트 알약 / 랭킹 / 자유게시판 / 로그인)만 붙인다.
    // 알약을 누르면 내 베팅 내역 모달이 열리고, 그 머리에 닉네임 ✏️ 와 로그아웃이 있다.
    var home = !!document.querySelector('.top');
    if (home && !document.getElementById('betDock')) {
      var n = document.createElement('aside'); n.id='betDock'; n.className='bet-dock is-min';
      n.innerHTML='<div class="bet-dock-head"><b id="betDockTitle" role="button" tabindex="0">🧾 Bet</b><span id="betAuthState">로그인하면 100,000P 지급</span><button type="button" id="betDockToggle" class="bet-dock-toggle" aria-label="Bet 펼치기">펼치기</button></div><div id="betPicks"></div><div class="bet-stake"><label for="betStake">베팅 금액</label><input id="betStake" type="number" min="100" step="100" value="1000"><button id="betHalf">50%</button><button id="betAll">올인</button></div><div class="bet-items"><label class="bet-item" id="betBoostRow"><input type="checkbox" id="betBoost"><span class="bi-t">🚀 배당 부스터 <b>×1.1</b></span><em class="bi-cost" id="betBoostCost">+1,000P</em></label><label class="bet-item" id="betShieldRow"><input type="checkbox" id="betShield"><span class="bi-t">🛡 한폴낙 방지권</span><em class="bi-cost" id="betShieldCost">+0P</em></label><div class="bet-item crown" id="betCrownRow" hidden title="내가 점령한 리그의 경기를 담으면 합산 배당 ×1.1 (슬립당 한 번, 무료)"><span class="bi-t">👑 정복자 <b>×1.1</b></span><em class="bi-cost" id="betCrownCost">자동 적용</em></div><div class="bet-item home" id="betHomeRow" hidden title="마이타운 건물의 배당 보너스 — 모든 베팅 슬립에 붙습니다"><span class="bi-t">🏟 내 공터 <b id="betHomePct">+0%</b></span><em class="bi-cost">자동 적용</em></div><div class="bet-item gear" id="betGearRow" hidden title="착용한 옷·장신구의 배당 보너스 — 등급이 높을수록 큽니다"><span class="bi-t">👕 장비 <b id="betGearPct">+0%</b></span><em class="bi-cost">자동 적용</em></div><div class="bet-item train" id="betTrainRow" hidden title="훈련장에서 키운 캐릭터의 배당 보너스 — 1단계 +0.5%, 최대 +10%"><span class="bi-t">🏋️ 훈련 <b id="betTrainPct">+0%</b></span><em class="bi-cost">자동 적용</em></div><p class="bet-formula" id="betFormula" hidden></p><p class="bet-item-note" id="betItemNote"></p></div><div class="bet-total"><span>총 배당</span><b id="betOdds">1.00배</b><span>예상 획득</span><b id="betReturn">0P</b></div><p class="bet-crown-note" id="betCrownNote" hidden></p><p class="bet-pay" id="betPay"></p><button id="betSubmit" class="bet-submit">로그인 후 베팅 확정</button><p class="bet-money-note">가상 포인트로만 참여합니다. 충전·환전·현금화는 되지 않습니다.</p><p id="betNotice" aria-live="polite"></p></aside>';
      document.body.appendChild(n);
    }
    if (!document.getElementById('betNav')) {
      var nav=document.createElement('nav'); nav.id='betNav'; nav.className='bet-nav'; nav.innerHTML='<button type="button" id="betBalance" class="bet-pill" hidden aria-haspopup="dialog"></button><button id="betLogin">로그인</button><button id="betSupport" hidden>10,000P 지원</button><span class="nav-menu"><a href="index.html" data-home-link>🏠 홈</a><a href="ranking.html">🏆 랭킹</a><a href="board.html" data-board-link>💬 자유게시판<i data-board-badge class="cnt-badge" hidden></i></a>'+(window.VERSUS_NO_CHAR?'':'<a href="shop.html" data-shop-link>🛍 상점</a>')+'<a href="map.html" data-map-link>🗺️ 정복</a></span>';
      // 지금 보고 있는 페이지의 메뉴만 활성 표시(색만 바뀌고 폭은 그대로).
      (function () {
        var page = (location.pathname.split('/').pop() || 'index.html');
        Array.prototype.forEach.call(nav.querySelectorAll('a[href]'), function (a) {
          var f = (a.getAttribute('href') || '').split('#')[0].split('?')[0];
          if (f && f === page) { a.classList.add('on'); a.setAttribute('aria-current', 'page'); }
        });
      })();
      var top = document.querySelector('.top');
      var head = top ? null : (document.querySelector('.board-top') || document.querySelector('.rank-top') || document.querySelector('.shop-top') || document.querySelector('.home-top'));
      if (top) {
        top.appendChild(nav);
      } else if (head && head.parentNode) {
        // 게시판·랭킹 머리 바로 아래에 같은 폭으로 붙인다(뒤로가기 줄과 겹치지 않게).
        head.parentNode.insertBefore(nav, head.nextSibling);
      }
    }
    document.body.addEventListener('click', function (e) {
      var b=e.target.closest('.o-pick'); if (!b) return;
      var gm=gameMap(), g=gm[b.dataset.betGame];
      if (b.disabled || b.getAttribute('aria-disabled')==='true' || betLocked(g)) { lockDom(); say('경기가 시작되어 선택할 수 없습니다.'); return; }
      var item={gameId:g.id, date:g.date, sport:g.sport, league:g.league, start:g.start, away:g.away.name, home:g.home.name, market:b.dataset.betMarket, pick:b.dataset.betPick, line:b.dataset.betLine||'', odds:Number(b.dataset.betOdds), decimal:Number(dec(b.dataset.betOdds).toFixed(4))};
      // 슬립 한 자리는 '경기 + 마켓'. 같은 경기라도 승무패·핸디캡·언오버는 각각 따로 담긴다.
      // 같은 마켓의 다른 픽은 교체하고, 완전히 같은 leg(경기+마켓+픽)를 다시 누르면 뺀다.
      var ix=slip.findIndex(function(x){return x.gameId===item.gameId&&x.market===item.market;});
      if(ix>=0){
        if(slip[ix].pick===item.pick){slip.splice(ix,1);say('슬립에서 뺐습니다.');}
        else{slip[ix]=item;say('같은 마켓의 픽을 교체했습니다.');}
      } else slip.push(item);
      el('betDock')?.classList.remove('is-min'); syncDock(); paint();
    });
    document.addEventListener('click', function(e){
      if(e.target.id==='betDockTitle'||e.target.id==='betDockToggle'){toggleDock();}
      if(e.target.closest&&e.target.closest('#betBalance')) openMyChar();
      if(e.target.id==='betLogin') login();
      if(e.target.id==='betSubmit') submitBet();
      if(e.target.id==='betSupport') support();
      if(e.target.matches('[data-slip-remove]')) { slip.splice(Number(e.target.dataset.slipRemove),1); paint(); }
      if(e.target.id==='betHalf') setBudget(Math.max(100,Math.floor(balance/2/100)*100));
      if(e.target.id==='betAll') setBudget(balance);
    });
    // 금액 칸은 input·change·keyup·blur 어느 쪽으로 들어와도 다시 계산한다(아이폰에서 input 이 안 올 때가 있음).
    ['input','change','keyup','blur'].forEach(function(ev){
      document.addEventListener(ev,function(e){if(e.target&&e.target.id==='betStake')paint();},true);
    });
    // 부스터·방지권 체크박스 — 켜고 끄면 결제 금액과 예상 획득이 바로 바뀐다.
    document.addEventListener('change',function(e){
      if(e.target&&e.target.id==='betBoost'){toggleItem('boost',e.target.checked);}
      if(e.target&&e.target.id==='betShield'){toggleItem('shield',e.target.checked);}
    },true);
    if(auth) auth.onAuthStateChanged(onUser);
    // 경기 시작 시각이 지나면 다시 그리지 않은 카드도 잠근다(라이브 폴링이 쉬는 동안 포함).
    lockDom();
    setInterval(function(){ lockDom(); pruneClosed(); }, 15000);
    ['visibilitychange','pageshow','focus'].forEach(function(ev){
      document.addEventListener(ev,function(){ lockDom(); pruneClosed(); },true);
      window.addEventListener(ev,function(){ lockDom(); pruneClosed(); },true);
    });
    syncDock();
    paint();
  }
  function paintNav() {
    // 알약 안은 [닉네임][· 포인트] 두 조각으로 나눠 둔다. 폭이 모자라면 닉네임만 말줄임되고
    // 포인트 숫자(1,000,000P)는 끝까지 보인다.
    if(el('betBalance')){var pill=el('betBalance');pill.hidden=!me;
      // [내 도트 캐릭터] [티어] 닉네임 · 포인트 — 알약을 누르면 내 캐릭터가 크게 뜬다.
      // 홈처럼 캐릭터를 숨기는 화면(window.VERSUS_NO_CHAR)에서는 글이 붙은 알약만 그린다.
      var ava=(window.VERSUS_CHAR&&!window.VERSUS_NO_CHAR)?window.VERSUS_CHAR.html(myChar,26,'avt-xs bet-pill-ava',{crop:'bust'}):'';
      pill.innerHTML=me?(ava+(window.clutchTierBadge?window.clutchTierBadge(balance,{label:false,cls:'pill'}):'')+'<span class="bet-pill-txt"><span class="bet-pill-name">'+esc(window.clutchNickname||me.displayName||'회원')+'</span><span class="bet-pill-pt">'+fmt(balance)+'P</span></span>'):'';}
    if(el('betSupport'))el('betSupport').hidden=!(me&&balance<100);
    if(el('betSupport'))el('betSupport').textContent=fmt(ITEM.SUPPORT_POINTS)+'P 지원';
    var authstate=el('betAuthState'); if(authstate)authstate.textContent=me?((window.clutchNickname||me.displayName||'회원'))+' · '+fmt(balance)+'P':'로그인하면 100,000P 지급';
    var loginBtn=el('betLogin'); if(loginBtn)loginBtn.hidden=!!me;
    var bal=el('betBalance'); if(bal){bal.title=!me?'로그인':(window.VERSUS_NO_CHAR?'내 포인트':'내 캐릭터 보기');}
    if(el('betDockTitle'))el('betDockTitle').textContent='🧾 Bet'+(slip.length?' ('+slip.length+')':'');
  }
  function paint() {
    // 배당 슬립(#betPicks)이 없는 화면(자유게시판·랭킹)에서는 내비게이션만 칠하고 끝낸다.
    paintNav();
    paintBetsMe();
    var picks=el('betPicks'); if(!picks)return;
    var baseMult=slip.reduce(function(a,x){return a*x.decimal;},1);
    var stake=Number(el('betStake')&&el('betStake').value)||0;
    var crownLeagues=crownOf(slip);
    // 부스터·정복자를 켜면 보이는 배당·예상 획득도 그 값(소수 둘째 자리)으로 맞춘다.
    var crownPct=crownPctOf(crownLeagues);
    var mult=combined(baseMult,(useBoost&&slip.length),crownPct);
    picks.innerHTML=slip.length?slip.map(function(x,i){return '<div class="bet-pick"><button data-slip-remove="'+i+'" aria-label="선택 삭제">×</button><b>'+esc(x.home)+' vs '+esc(x.away)+'</b><span>'+(crownLeagues.length&&CROWN.crownOf([x],crownLeagues).length?'<i class="bp-crown" title="내가 점령한 리그">👑</i> ':'')+esc(pickLabel(x))+' · '+x.decimal.toFixed(2)+'배</span></div>';}).join(''):'<p class="bet-empty">경기에서 배당을 선택하세요. 같은 경기의 승무패·핸디캡·언오버는 함께 담을 수 있습니다.</p>';
    if(el('betOdds'))el('betOdds').textContent=mult.toFixed(2)+'배';
    // 👑 슬립 요약 — 왕관이 실제로 배당을 몇 % 올렸는지 숫자로(기본 1.85배 → 2.41배).
    var cn=el('betCrownNote');
    if(cn){
      if(crownPct>0&&slip.length){
        var baseShown=Math.round(baseMult*100)/100;
        cn.hidden=false;
        cn.innerHTML='👑 정복자 +'+crownPct+'% 적용 — 기본 <b>'+baseShown.toFixed(2)+'배</b> → <b class="up">'+mult.toFixed(2)+'배</b>';
      } else { cn.hidden=true; }
    }
    if(el('betReturn'))el('betReturn').textContent=fmt(payout(stake,mult))+'P';
    // 알약은 paintNav 가 칠한다(슬립이 없는 화면에서도 닉네임·포인트·로그아웃 자리가 보이도록).
    paintItems(stake, mult, crownLeagues, crownPct, baseMult, mult);
    var submit=el('betSubmit'); if(submit)submit.textContent=me?(betCost(stake)>stake?fmt(betCost(stake))+'P로 베팅 확정':'베팅 확정'):'로그인 후 베팅 확정';
  }
  /* ── 베팅 아이템(부스터·방지권) ─────────────────────────
     부스터는 슬립에 픽이 있을 때만, 방지권은 '2경기 이상 조합'일 때만 켤 수 있다.
     방지권은 켜 두면 정산 때 자동으로 쓰인다 — 여기서는 켜고 끄는 표시와
     추가로 나가는 금액만 보여 준다. */
  function paintItems(stake, mult, crownLeagues, crownPct, baseMultAll, multAll) {
    var boostRow = el('betBoostRow'), shieldRow = el('betShieldRow');
    var bBox = el('betBoost'), sBox = el('betShield');
    // 👑 정복자 줄 — 점령한 리그 경기가 슬립에 있을 때만 보인다(결제 없음, 자동 적용).
    var crownRow = el('betCrownRow'), crownCost = el('betCrownCost');
    var crown = (crownLeagues || []).length > 0;
    if (crownRow) {
      crownRow.hidden = !crown;
      crownRow.classList.toggle('on', crown);
    }
    if (crownCost && crown) crownCost.textContent = crownNames(crownLeagues).join(' · ') + ' +' + (crownPct || 0) + '%';
    // 🏟 내 공터 — 지은 건물의 배당 보너스 합(자동 적용, 결제 없음)
    var homeRow = el('betHomeRow'), homePctEl = el('betHomePct');
    if (homeRow) homeRow.hidden = !(homePct > 0);
    if (homePctEl && homePct > 0) homePctEl.textContent = '+' + (homePct / 10).toFixed(1) + '%';
    // 👕 장비(옷·장신구) — 착용한 파츠 등급에서 나오는 배당 보너스(자동 적용)
    var gearRow = el('betGearRow'), gearPctEl = el('betGearPct');
    if (gearRow) gearRow.hidden = !(gearPct > 0);
    if (gearPctEl && gearPct > 0) gearPctEl.textContent = '+' + (gearPct / 10).toFixed(1) + '%';
    // 🏋️ 훈련 — 캐릭터 훈련 단계(자동 적용, 결제 없음)
    var trainRow = el('betTrainRow'), trainPctEl = el('betTrainPct');
    if (trainRow) trainRow.hidden = !(trainPct > 0);
    if (trainPctEl && trainPct > 0) trainPctEl.textContent = '+' + (trainPct / 10).toFixed(1) + '%';
    // 계산식 — 어느 배율이 붙었는지 작게 보여 준다(배당 × 아이템 × 정복자 × 장비 × 공터)
    var formula = el('betFormula');
    if (formula) {
      var bits = ['배당 ' + (Math.round(baseMultAll * 100) / 100).toFixed(2)];
      if (useBoost && slip.length) bits.push('부스터 ×' + Number(ITEM.BOOST_MULT || 1));
      if (crownPct > 0) bits.push('정복자 ×' + (1 + crownPct / 100).toFixed(2));
      if (gearPct > 0) bits.push('장비 ×' + (1 + gearPct / 1000).toFixed(3));
      if (trainPct > 0) bits.push('훈련 ×' + (1 + trainPct / 1000).toFixed(3));
      if (homePct > 0) bits.push('공터 ×' + (1 + homePct / 1000).toFixed(3));
      formula.hidden = !(bits.length > 1 && slip.length);
      if (bits.length > 1 && slip.length) {
        formula.textContent = bits.join(' × ') + ' = ' + (Math.round(multAll * 100) / 100).toFixed(2) + '배';
      }
    }
    if (!boostRow || !shieldRow) return;
    var hasPick = slip.length > 0;
    var multi = distinctGames() >= 2;
    boostRow.classList.toggle('on', useBoost && hasPick);
    shieldRow.classList.toggle('on', useShield && multi);
    if (bBox) { bBox.disabled = !hasPick; bBox.checked = !!(useBoost && hasPick); }
    if (sBox) { sBox.disabled = !multi; sBox.checked = !!(useShield && multi); }
    var bCost = el('betBoostCost'), sCost = el('betShieldCost');
    var bFee = (useBoost && hasPick) ? Math.max(Number(ITEM.BOOST_MIN) || 1000, Math.round(stake * (Number(ITEM.BOOST_RATE) || 0))) : 0;
    var sFee = (useShield && multi) ? Math.round(stake * (Number(ITEM.SHIELD_RATIO) || 1)) : 0;
    if (bCost) bCost.textContent = '+' + fmt(bFee) + 'P';
    if (sCost) sCost.textContent = '+' + fmt(sFee) + 'P';
    var note = el('betItemNote');
    if (note) {
      note.textContent = !multi
        ? '한폴낙 방지권은 2경기 이상 조합 베팅부터 쓸 수 있어요.'
        : (useShield ? '한 경기만 틀리면 정산 때 건 금액을 돌려받아요.' : '');
    }
    // 보유 / 베팅액 / 아이템 값 / 총 필요 / 베팅 후 잔액 — 아이템을 켜지 않아도 항상 한 줄로.
    var pay = el('betPay');
    if (pay) {
      var cost = betCost(stake);
      var totalFee = cost - stake;
      var left = balance - cost;
      var over = left < 0;
      pay.hidden = false;
      pay.className = 'bet-pay' + (over ? ' is-over' : '');
      pay.innerHTML =
        '<div class="pay-row">' +
          '<div><i>보유</i><b>' + fmt(balance) + '</b></div>' +
          '<div><i>베팅액</i><b>' + fmt(stake) + '</b></div>' +
          '<div><i>아이템</i><b>' + fmt(Math.max(0, totalFee)) + '</b></div>' +
          '<div><i>총 필요</i><b class="pay-total">' + fmt(cost) + '</b></div>' +
          '<div class="pay-left' + (over ? ' is-short' : '') + '"><i>베팅 후</i><b>' +
            (over ? fmt(-left) + 'P 부족' : fmt(left) + 'P') + '</b></div>' +
        '</div>';
    }
  }
  // 로그인은 auth.js 의 로그인/회원가입 모달로 연다(아이디·비밀번호 또는 Google).
  // 모달이 없는 화면에서는 예전처럼 Google 팝업으로 넘어간다.
  function login(){
    if(!auth)return say('Firebase 연결을 확인해 주세요.');
    if(window.clutchLogin)return window.clutchLogin('login');
    try{return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());}
    catch(e){say('로그인에 실패했습니다: '+e.message);}
  }
  async function onUser(user){me=user;if(userUnsub){userUnsub();userUnsub=null;}if(homeUnsub){homeUnsub();homeUnsub=null;}homePct=0;gearPct=0;trainPct=0;if(!user){balance=0;window.clutchNickname='';closeBets();paint();return;}var ref=db.collection('users').doc(user.uid);try{await db.runTransaction(async function(tx){var d=await tx.get(ref);if(!d.exists)tx.set(ref,{uid:user.uid,displayName:user.displayName||'회원',photoURL:user.photoURL||'',points:100000,createdAt:firebase.firestore.FieldValue.serverTimestamp(),weekProfit:0,totalProfit:0,winRate:0,maxOdds:0});});}catch(e){say('회원 정보를 불러오지 못했습니다: '+e.message);}userUnsub=ref.onSnapshot(function(d){if(d.exists){var v=d.data()||{};balance=Number(v.points)||0;myChar=v.char||null;gearPct=(window.VERSUS_SHOP&&window.VERSUS_SHOP.gearBonus)?window.VERSUS_SHOP.gearBonus(v.char).odds:0;trainPct=Math.max(0,Math.min(100,5*(Number(v.train)||0)));window.clutchNickname=v.nickname||'';if(!v.nickname&&me&&!sessionStorage.getItem('clutchNickSkip')&&!document.getElementById('nickModal'))openNick();paint();}});/* 🏟 내 공터 배당 보너스 — 건물 문서의 buff(천분율) 합. 규칙 미게시·오프라인이면 0 으로 둔다. */homeUnsub=ref.collection('buildings').onSnapshot(function(snap){var t=0;snap.docs.forEach(function(doc){var b=doc.data()||{};t+=Number(b.buff)||0;});homePct=t;paint();},function(){homePct=0;paint();});paint();}
  function openNick(){
    if(!me)return; var wrap=document.createElement('div'); wrap.id='nickModal'; wrap.className='nick-modal';
    wrap.innerHTML='<div class="nick-box"><h2>닉네임 정하기</h2><p>랭킹과 게시판에 이 이름으로 보입니다.</p><input id="nickInput" maxlength="20" placeholder="2~20자"><p id="nickNotice" class="nick-notice"></p><div class="nick-actions"><button id="nickSave">저장</button><button id="nickClose">나중에</button></div></div>';
    document.body.appendChild(wrap);
    el('nickInput').value=window.clutchNickname||'';
    el('nickSave').addEventListener('click',async function(){
      var v=(el('nickInput').value||'').trim();
      if(v.length<2)return (el('nickNotice').textContent='2자 이상 입력해 주세요.');
      try{ await db.collection('users').doc(me.uid).update({nickname:v}); window.clutchNickname=v; wrap.remove(); paint(); }catch(e){ el('nickNotice').textContent='저장 실패: '+e.message; }
    });
    el('nickClose').addEventListener('click',function(){sessionStorage.setItem('clutchNickSkip','1');wrap.remove();});
    wrap.addEventListener('click',function(e){if(e.target===wrap){sessionStorage.setItem('clutchNickSkip','1');wrap.remove();}});
  }
  function nick(){ if(!me)return login(); if(document.getElementById('nickModal'))return; openNick(); }
  async function submitBet(){
    if(!me){await login();return;} if(!slip.length)return say('먼저 경기 배당을 선택해 주세요.');
    if (pruneClosed()) return say('이미 시작된 경기가 있어 베팅할 수 없습니다.');
    if(!slip.length)return say('먼저 경기 배당을 선택해 주세요.');
    var stake=Number(el('betStake').value), gm=gameMap();
    if(!Number.isInteger(stake)||stake<100)return say('베팅 금액은 100P 이상 정수로 입력해 주세요.');
    if(slip.some(function(x){return betLocked(gm[x.gameId]);}))return say('이미 시작된 경기가 있어 베팅할 수 없습니다.');
    // 아이템은 재고가 아니라 이 베팅에서 함께 결제한다(서버 규칙이 같은 금액을 검사).
    var boostOn=!!(useBoost&&slip.length), shieldOn=!!(useShield&&distinctGames()>=2);
    var cost=betCost(stake);
    if(cost>balance)return say('포인트가 부족합니다. '+(boostOn||shieldOn?'아이템까지 합치면 ':'')+fmt(cost)+'P가 필요합니다.');
    var id=db.collection('bets').doc(me.uid).collection('items').doc().id, userRef=db.collection('users').doc(me.uid), betRef=db.collection('bets').doc(me.uid).collection('items').doc(id);
    var picks=slip.map(function(x){return {gameId:x.gameId,date:x.date,sport:x.sport,league:x.league,start:x.start,away:x.away,home:x.home,market:x.market,pick:x.pick,line:x.line,odds:x.odds,decimal:x.decimal};});
    // 점령 리그 픽에는 crown 표시를 남긴다 — 정산(settle_bets.py)이 이 표시로 ×1.1 을 한 번 얹는다.
    var owned=crownOwned(), crownLeagues=CROWN?CROWN.crownOf(picks,owned):[];
    var crownPct=crownPctOf(crownLeagues);
    var crownOn=crownPct>0;
    if(crownOn)picks=CROWN.mark(picks,me.uid);
    var baseOdds=picks.reduce(function(a,x){return a*x.decimal;},1);
    var odds=combined(baseOdds,boostOn,crownPct);
    // 아이템을 쓰지 않은 베팅에는 boost·shield 칸을 아예 넣지 않는다. 그래야 규칙을
    // 아직 새로 게시하지 않은 상태에서도 평소 베팅이 그대로 통과한다(필드 목록이 엄격하다).
    var betDoc={uid:me.uid,stake:stake,picks:picks,combinedOdds:Number(odds.toFixed(4)),potential:payout(stake,odds),status:'open',createdAt:firebase.firestore.FieldValue.serverTimestamp(),weekKey:new Date().toISOString().slice(0,10)};
    if(boostOn)betDoc.boost=true;
    if(shieldOn)betDoc.shield=true;
    // 내 공터 배당 보너스(천분율) — 정산이 서버의 건물 기록과 대조해 이 값 이하로만 적용한다.
    if(homePct>0)betDoc.homePct=homePct;
    // 장비(옷·장신구) 배당 보너스(천분율) — 정산이 서버의 착용 기록과 상한으로 다시 계산해 이 값 이하로만 적용한다.
    if(gearPct>0)betDoc.gearPct=gearPct;
    // 훈련 단계 × 0.5%(5‰) — 정산이 서버의 users.train 과 대조해 이 값 이하로만 적용한다.
    if(trainPct>0)betDoc.trainPct=trainPct;
    try{await db.runTransaction(async function(tx){var u=await tx.get(userRef);var p=Number(u.data().points)||0;if(p<cost)throw Error('포인트가 부족합니다.');if(picks.some(function(x){return Date.parse(x.start)<=Date.now();}))throw Error('경기가 시작됐습니다.');tx.update(userRef,{points:p-cost,lastBetId:id,lastStake:stake});tx.set(betRef,betDoc);});slip=[];useBoost=false;useShield=false;paint();say((crownOn?'👑 정복자 +'+crownPct+'%가 붙어 베팅이 확정되었습니다.':(boostOn||shieldOn?'아이템을 얹어 베팅이 확정되었습니다.':'베팅이 확정되었습니다.')));}catch(e){var em=String((e&&(e.code||e.message))||'');say(/permission|insufficient/i.test(em)&&(boostOn||shieldOn)?'아이템이 붙은 베팅은 아직 서버 규칙이 준비되지 않아 확정되지 않았습니다. 아이템을 끄고 다시 시도해 주세요.':(/permission|insufficient/i.test(em)&&(gearPct>0||trainPct>0)?'장비·훈련 보너스가 붙은 베팅은 서버 규칙을 새로 게시해야 확정됩니다(firestore.rules). 게시 전이라면 마이타운에서 그 배너의 링크를 열어 주세요.':'베팅을 확정하지 못했습니다: '+e.message));}
  }
  async function support(){if(!me||balance>=100)return;var ref=db.collection('users').doc(me.uid);var gain=Number(ITEM.SUPPORT_POINTS)||10000;try{await db.runTransaction(async function(tx){var d=await tx.get(ref),v=d.data(),now=Date.now();if(Number(v.points)>=100)throw Error('잔고가 100P 이상입니다.');if(v.supportAt&&now-v.supportAt.toMillis()<86400000)throw Error('지원금은 24시간에 한 번 받을 수 있습니다.');tx.update(ref,{points:Number(v.points)+gain,supportAt:firebase.firestore.FieldValue.serverTimestamp()});});say(fmt(gain)+'P 지원금을 받았습니다.');}catch(e){var em=String((e&&(e.code||e.message))||'');say(/permission|insufficient/i.test(em)?'지원금은 Firebase 규칙을 새로 게시한 뒤 받을 수 있습니다.':e.message);}}
  /* ── 내 베팅 내역 모달 ────────────────────────────────
     상단 `닉네임 · 포인트` 알약을 누르면 베팅한 경기·픽·배당·금액·예상/획득·상태를 보여 준다.
     닉네임 바로 옆의 ✏️ 로 닉네임을 바로 고칠 수 있다. */
  var betsUnsub = null;
  var STATUS_KO = { open: '베팅중', won: '적중', lost: '미적중', push: '무효' };
  var MARKET_KO = { moneyline: '승무패', spread: '핸디캡', total: '언오버' };
  // 픽 한 줄 표기는 betcard.js 한 곳에서 만든다(여기는 betcard.js 가 늦게 실렸을 때의 대비).
  function pickLabel(x, g) {
    if (window.clutchPickLabel) return window.clutchPickLabel(x, g);
    return (MARKET_KO[x.market] || x.market || '') + ' ' +
      ({ away: '원정', home: '홈', draw: '무승부', over: '오버', under: '언더' }[x.pick] || x.pick || '') +
      (x.line ? ' ' + x.line : '');
  }
  function statusKo(s) { return STATUS_KO[s] || s || '베팅중'; }
  function two(n) { return ('0' + n).slice(-2); }
  function paintBetsMe() {
    if (!me) return;
    // 머리(닉네임·✏️)와 그 아래 줄(티어·포인트·다음 티어 안내)을 한 번에 칠한다.
    var nick = el('betsNickName');
    if (nick) {
      var nm = window.clutchNickname || me.displayName || '회원';
      nick.textContent = nm;
      nick.title = nm;
    }
    var n = el('betsMe');
    if (!n) return;
    var nx = window.clutchTierNext ? window.clutchTierNext(balance) : null;
    var hint = nx
      ? '다음 ' + nx.tier.name + '까지 ' + fmt(nx.need) + 'P'
      : '최고 티어입니다';
    n.innerHTML = '<span class="bets-me-main">' +
      (window.clutchTierBadge ? window.clutchTierBadge(balance, { cls: 'lg' }) : '') +
      '<span class="bets-pt">' + fmt(balance) + 'P</span></span>' +
      '<em class="bets-next">' + esc(hint) + '</em>';
  }
  /* ── 픽별 적중·미적중 판정 ─────────────────────────────
     판정 규칙은 settle.js 의 window.clutchOddsOutcome 한 곳에만 있다 —
     종료 경기 배당 판의 적중 표시와 베팅 내역이 같은 답을 내야 한다.
     서버 정산값(pick.status)이 있으면 그 값을 먼저 쓰고, 아직 정산 전이면 페이지에 실린
     경기 결과(window.CLUTCH_DATA 의 game.result — app.js 가 실시간 점수까지 덮어쓴다)로 판정한다. */
  function pickOutcome(x, g) {
    // → { kind: won | lost | push | live | pre | unknown, score: '4:0' }
    // 표기는 경기 줄과 같게 홈:원정 순서로 적는다(판정은 아래에서 away·home 값으로 한다).
    var r = (g && g.result) || null;
    var score = r && r.awayScore != null && r.homeScore != null
      ? String(r.homeScore) + ':' + String(r.awayScore) : '';
    var st = String((x && x.status) || '');
    if (st === 'won' || st === 'lost' || st === 'push' || st === 'void') {
      return { kind: st === 'void' ? 'push' : st, score: score };
    }
    if (!g) return { kind: 'unknown', score: '' };
    var state = r ? String(r.state || '') : '';
    if (state === 'live') return { kind: 'live', score: score };
    if (state !== 'final') return { kind: 'pre', score: '' };
    var kind = window.clutchOddsOutcome ? window.clutchOddsOutcome(x.market, x.pick, x.line, g) : '';
    return { kind: kind || 'unknown', score: score };
  }
  var OUT_BADGE = { won: ['won', '✅ 적중'], lost: ['lost', '❌ 미적중'], push: ['push', '적특'], live: ['live', 'LIVE'], pre: ['pre', '경기 전'] };
  function pickBadgeHTML(o) {
    var b = OUT_BADGE[o && o.kind];
    if (!b) return '';
    var tail = o.score && (o.kind === 'won' || o.kind === 'lost' || o.kind === 'push' || o.kind === 'live')
      ? ' · ' + o.score : '';
    return '<span class="bp-badge ' + b[0] + '">' + esc(b[1] + tail) + '</span>';
  }
  function betRowHTML(doc, gm) {
    var b = doc && doc.data ? doc.data() : (doc || {});
    // 카드 모양은 betcard.js 한 곳에서 그린다(자유게시판의 '공유한 베팅' 상세와 같은 카드).
    if (window.clutchBetCard) return window.clutchBetCard(b, gm || gameMap());
    var picks = Array.isArray(b.picks) ? b.picks : [];
    var st = String(b.status || 'open');
    var d = b.createdAt && b.createdAt.toDate ? b.createdAt.toDate() : null;
    var when = d ? (d.getMonth() + 1) + '.' + d.getDate() + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) : '';
    var stake = Number(b.stake) || 0;
    var odds = Number(b.combinedOdds) || 0;
    var expect = b.potential != null ? Number(b.potential) : payout(stake, odds);
    var games = gm || gameMap();
    var outs = picks.map(function (x) { return pickOutcome(x, games[x.gameId]); });
    var anyLost = outs.some(function (o) { return o.kind === 'lost'; });
    var allDone = outs.length > 0 && outs.every(function (o) { return o.kind === 'won' || o.kind === 'lost' || o.kind === 'push'; });
    // 슬립 상태는 그대로 두고, 확정된 결과만 배지로 덧붙인다.
    var flag = '';
    if (st === 'open' && anyLost) flag = '<span class="bh-flag lost">미적중 확정</span>';
    else if (st === 'open' && allDone) flag = '<span class="bh-flag won">적중 확정</span>';
    var picksHTML = picks.map(function (x, i) {
      return '<li class="bh-pick">' +
        '<span class="bp-top"><b class="bp-match">' + esc(x.home) + ' vs ' + esc(x.away) + '</b>' +
          pickBadgeHTML(outs[i]) + '</span>' +
        '<span class="bp-meta">' + esc(pickLabel(x, games[x.gameId])) +
        ' · ' + (Number(x.decimal) || 0).toFixed(2) + '배</span></li>';
    }).join('');
    var footRight = st !== 'open'
      ? '획득 ' + fmt(b.payout != null ? b.payout : 0) + 'P'
      : (anyLost ? '미적중 확정 · 정산 대기' : (allDone ? '적중 확정 · 정산 대기' : '결과 기다리는 중'));
    return '<article class="bet-hist ' + esc(st) + (st === 'open' && anyLost ? ' settled-lost' : '') + '">' +
      '<div class="bh-top"><span class="bh-st ' + esc(st) + '">' + esc(statusKo(st)) + '</span>' + flag +
      '<b class="bh-stake">' + fmt(stake) + 'P</b>' +
      '<span class="bh-odds">' + odds.toFixed(2) + '배</span>' +
      (when ? '<span class="bh-when">' + when + '</span>' : '') + '</div>' +
      '<ul class="bh-picks">' + picksHTML + '</ul>' +
      '<div class="bh-foot"><span>예상 ' + fmt(expect) + 'P</span>' +
      '<span>' + esc(footRight) + '</span></div>' +
      '</article>';
  }
  /* 실시간 점수가 갱신되면 모달을 열어 둔 동안 배지도 따라 바뀌게 한다
     (20초마다 화면 내용이 달라졌는지만 확인하고, 달라졌을 때만 다시 그린다). */
  var betsDocs = null, betsSig = '', betsTick = null;
  function betsSignature(docs, games) {
    return docs.map(function (d) {
      var b = d && d.data ? d.data() : (d || {});
      return String(b.status || 'open') + (b.picks || []).map(function (x) {
        var g = games[x.gameId], r = (g && g.result) || {};
        return '#' + x.gameId + ':' + (r.state || '-') + ':' + r.awayScore + ':' + r.homeScore;
      }).join(',');
    }).join(';');
  }
  /* ── 진행 중 / 지난 베팅 나눠 그리기 ───────────────────
     정산 전(open) 베팅은 위쪽에 그대로 펼쳐 두고, 끝난 베팅(적중·미적중·무효)은
     아래 '지난 베팅 내역'에 모아 기본은 접어 둔다. 접힘 여부는 다시 그려도 유지한다. */
  var betsPastOpen = false;
  function betStatusOf(doc) {
    var b = doc && doc.data ? doc.data() : (doc || {});
    var s = String(b.status || 'open');
    return s === 'void' ? 'push' : s;
  }
  function sectionHead(label, count) {
    return '<div class="bets-sec-h"><b>' + label + '</b><em>' + count + '건</em></div>';
  }
  function renderMyBets() {
    var list = el('betsList');
    if (!list || !betsDocs) return;
    if (!betsDocs.length) { list.innerHTML = '<p class="bets-empty">아직 베팅 내역이 없습니다.</p>'; return; }
    var games = gameMap();
    betsSig = betsSignature(betsDocs, games);
    var active = [], past = [];
    betsDocs.forEach(function (d) { (betStatusOf(d) === 'open' ? active : past).push(d); });
    var activeHTML = active.length
      ? active.map(function (d) { return betRowHTML(d, games); }).join('')
      : '<p class="bets-empty bets-none">현재 진행 중인 베팅이 없어요.</p>';
    var pastHTML = past.length
      ? '<section class="bets-sec bets-past-sec">' +
          '<button type="button" id="betsPastToggle" class="bets-toggle" aria-expanded="' + (betsPastOpen ? 'true' : 'false') + '" aria-controls="betsPast">' +
            '<span class="bets-toggle-t">지난 베팅 내역</span>' +
            '<em class="bets-toggle-n">(' + past.length + '건)</em>' +
            '<span class="bets-chev" aria-hidden="true">▾</span>' +
          '</button>' +
          '<div id="betsPast" class="bets-past"' + (betsPastOpen ? '' : ' hidden') + '>' +
            past.map(function (d) { return betRowHTML(d, games); }).join('') +
          '</div>' +
        '</section>'
      : '';
    list.innerHTML =
      '<section class="bets-sec bets-active-sec">' +
        sectionHead('진행 중인 베팅', active.length) +
        '<div class="bets-active">' + activeHTML + '</div>' +
      '</section>' + pastHTML;
  }
  function togglePast() {
    betsPastOpen = !betsPastOpen;
    var btn = el('betsPastToggle'), box = el('betsPast');
    if (btn) btn.setAttribute('aria-expanded', betsPastOpen ? 'true' : 'false');
    if (box) box.hidden = !betsPastOpen;
  }
  function refreshIfStale() {
    if (!betsDocs || !el('betsList')) return;
    var games = gameMap();
    if (betsSignature(betsDocs, games) !== betsSig) renderMyBets();
  }
  function loadMyBets() {
    var list = el('betsList');
    if (!list || !me) return;
    if (betsUnsub) { betsUnsub(); betsUnsub = null; }
    betsUnsub = db.collection('bets').doc(me.uid).collection('items')
      .orderBy('createdAt', 'desc').limit(30)
      .onSnapshot(function (s) {
        betsDocs = s.docs;
        renderMyBets();
      }, function (e) {
        betsDocs = null;
        list.innerHTML = '<p class="bets-empty">내역을 불러오지 못했습니다: ' + esc(e.message) + '</p>';
      });
    if (!betsTick) betsTick = setInterval(refreshIfStale, 20000);
  }
  function closeBets() {
    if (betsUnsub) { betsUnsub(); betsUnsub = null; }
    if (betsTick) { clearInterval(betsTick); betsTick = null; }
    betsDocs = null;
    var w = el('betsModal');
    if (w) w.remove();
  }
  /* 내 베팅 내역 머리의 `로그아웃` → Firebase 세션을 지우고 이 창을 닫는다.
     로그인 상태가 비회원으로 바뀌면 onUser(null) 이 위 알약·Bet 창·로그인 버튼을
     비회원 모습으로 되돌리고, 바뀐 사실은 토스트로 알린다. */
  function logout() {
    if (!auth) return say('Firebase 연결을 확인해 주세요.');
    closeBets();
    auth.signOut().then(function () {
      toast('로그아웃되었습니다.');
    }, function (e) {
      toast('로그아웃하지 못했습니다: ' + ((e && e.message) || '다시 시도해 주세요.'));
    });
  }
  /* 상단 알약을 누르면 내 도트 캐릭터를 크게 — 모달 안에서 베팅 내역·상점으로 갈 수 있다. */
  function openMyChar() {
    if (!me) return login();
    if (window.VERSUS_CHAR_MODAL) {
      window.VERSUS_CHAR_MODAL.open(myChar, { nickname: window.clutchNickname || me.displayName || '회원', points: balance, isMe: true });
      return;
    }
    openBets();
  }
  function openBets() {
    if (!me) return login();
    closeBets();
    var wrap = document.createElement('div');
    wrap.id = 'betsModal';
    wrap.className = 'bets-modal';
    wrap.innerHTML = '<div class="bets-box" role="dialog" aria-modal="true" aria-label="내 베팅 내역">' +
      // 맨 윗줄: 왼쪽에 닉네임·✏️, 오른쪽에 로그아웃·× — 제목을 없앤 만큼 왼쪽을 닉네임으로 채운다.
      '<div class="bets-head">' +
      '<div class="bets-id"><b id="betsNickName"></b>' +
      '<button type="button" id="betsNick" class="bets-icon" aria-label="닉네임 변경" title="닉네임 변경">✏️</button></div>' +
      '<div class="bets-head-act">' +
      '<button type="button" id="betsLogout" class="bets-logout">로그아웃</button>' +
      '<button type="button" id="betsClose" class="bets-icon" aria-label="닫기" title="닫기">×</button></div></div>' +
      '<div id="betsMe" class="bets-me"></div>' +
      '<div id="betsList" class="bets-list"><p class="bets-empty">불러오는 중…</p></div>' +
      '</div>';
    betsPastOpen = false;
    document.body.appendChild(wrap);
    paintBetsMe();
    loadMyBets();
    wrap.addEventListener('click', function (e) {
      if (e.target === wrap) return closeBets();
      if (e.target.closest && e.target.closest('#betsClose')) return closeBets();
      if (e.target.closest && e.target.closest('#betsLogout')) return logout();
      if (e.target.closest && e.target.closest('#betsNick')) return nick();
      if (e.target.closest && e.target.closest('#betsPastToggle')) return togglePast();
    });
    document.addEventListener('keydown', function esc(ev) {
      if (ev.key === 'Escape') { closeBets(); document.removeEventListener('keydown', esc); }
    });
  }

  // 캐릭터 모달의 [내 베팅 내역] 버튼이 부르는 문 (charmodal.js)
  window.clutchOpenBets = function () { openBets(); };
  window.clutchSlipShare=function(){return slip.map(function(x){return {gameId:x.gameId,away:x.away,home:x.home,market:x.market,pick:x.pick,line:x.line,decimal:x.decimal};});};
  window.addEventListener('DOMContentLoaded',mount); if(document.readyState!=='loading')mount();
})();
