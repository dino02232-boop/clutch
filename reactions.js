/* =============================================================
   CLUTCH — 경기 후 브리핑 'SNS 반응'
   -------------------------------------------------------------
   X(트위터) 공개 검색으로 실제로 확인한 글만 넣습니다.
   지어낸 문장은 넣지 않습니다.

   키 형식  : "<경기 id>|<선수 이름>"
              - 경기 id  : data.js 의 games[].id (예: nba-utah-lal-20261119)
              - 선수 이름: data.js / ESPN 박스스코어의 표기 그대로 (예: Luka Doncic)
   값 형식  : {
                text  : 카드에 인용할 한 줄 (1~2문장, 원문 그대로 · 말줄임 없이 짧게)
                ko    : (선택) 원문 뜻을 옮긴 한국어 한 줄. 원문은 그대로 두고 아래에 작게 함께 나옵니다.
                        숫자·선수명·팀명·기록은 원문과 똑같이, 없는 내용은 덧붙이지 않습니다.
                author: 계정 표시 이름 (예: StatMuse)
                handle: @ 를 뺀 계정명 (예: statmuse)
                url   : 그 글의 원문 링크 (필수)
                at    : 글 작성 시각, ISO 8601 (UTC)
              }

   · 같은 경기·선수에 반응이 여러 개면 최신 글 하나만 화면에 나옵니다.
   · 키가 맞지 않거나 url 이 없으면 카드에 아무것도 그리지 않습니다
     (기존 레이아웃은 그대로).
   · 자동 수집을 붙일 때도 이 객체에 같은 키로 덧붙이면 됩니다.
   ============================================================= */
window.CLUTCH_REACTIONS = {

  /* 2026-11-19 유타 109 : 97 레이커스 — 유타 3연패 뒤 LA 두 팀 연속 격파 */
  "nba-utah-lal-20261119|Keyonte George": {
    text: "Keyonte George vs LA: 30 PTS 10 AST. Utah with back-to-back wins after a 12-game losing skid.",
    ko: "케이온테 조지, LA전 30점 10어시스트. 유타는 12연패 뒤 2연승을 달렸다.",
    author: "StatMuse",
    handle: "statmuse",
    url: "https://x.com/statmuse/status/2123288234432381135",
    at: "2026-11-19T05:32:18Z"
  },
  "nba-utah-lal-20261119|Luka Doncic": {
    text: "Luka Doncic took the blame for last night's loss to the Jazz.",
    ko: "루카 돈치치, 어젯밤 재즈전 패배의 책임을 자신에게 돌렸다.",
    author: "Lakers Nation",
    handle: "LakersNation",
    url: "https://x.com/LakersNation/status/2123493127709204798",
    at: "2026-11-19T19:06:28Z"
  },

  /* 2026-11-19 댈러스 116 : 94 골든스테이트 — 쿠퍼 플래그 33점 */
  "nba-gsw-dal-20261119|Cooper Flagg": {
    text: "Cooper Flagg vs Golden State: 33 PTS 5 REB 9 AST 3 STL 11-15 FG +32. Only LeBron has more 30 PT games as a teenager.",
    ko: "쿠퍼 플래그, 골든스테이트전 33점 5리바운드 9어시스트 3스틸 야투 11-15, +32. 10대 때 30점 이상 경기는 르브론만 더 많다.",
    author: "StatMuse",
    handle: "statmuse",
    url: "https://x.com/statmuse/status/2123257472320164034",
    at: "2026-11-19T03:30:04Z"
  },

  /* 2026-11-20 포틀랜드 124 : 114 밀워키 — 릴라드, 친정팀 상대 시즌 최다 33점 */
  "nba-por-mil-20261120|Damian Lillard": {
    text: "DAME REVENGE GAME. In his first showdown against Milwaukee since returning to Portland, Damian Lillard fired 33 points to help the Trail Blazers send the Bucks to their 12th straight loss.",
    ko: "데임 복수전. 포틀랜드 복귀 후 첫 밀워키전에서 데미안 릴라드가 33점을 터뜨려, 트레일 블레이저스가 밀워키를 12연패로 몰아넣었다.",
    author: "One Sports",
    handle: "OneSportsPHL",
    url: "https://x.com/OneSportsPHL/status/2123646541055623264",
    at: "2026-11-20T05:16:05Z"
  },

  /* 2026-11-20 포틀랜드 124 : 114 밀워키 — 홀리데이, 브리핑이 꿈은 선수 */
  "nba-por-mil-20261120|Jrue Holiday": {
    text: "Jrue Holiday tallied 22 points, 7 assists & 4 steals.",
    ko: "주루 홀리데이가 22점 7어시스트 4스틸을 기록했다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2123631412532424977",
    at: "2026-11-20T04:15:58Z"
  },

  /* 2026-11-20 멤피스 126 : 98 골든스테이트 — 웰스 야투 8-10 */
  "nba-gsw-mem-20261120|Jaylen Wells": {
    text: "Jaylen Wells scored 22 points on 8-of-10 shooting, including 4 threes.",
    ko: "제일런 웰스가 야투 8-10, 3점 4개로 22점을 넣었다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2123631412532424977",
    at: "2026-11-20T04:15:58Z"
  },
  /* 2026-11-20 뉴욕 102 : 99 미네소타 — 타운스 22점 12리바운드 */
  "nba-nyk-min-20261120|Karl-Anthony Towns": {
    text: "Karl-Anthony Towns scored 22 points + 12 rebounds, plus 3 blocks.",
    ko: "칼앤서니 타운스가 22점 12리바운드에 블록 3개를 보탰다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2123631412532424977",
    at: "2026-11-20T04:15:58Z"
  },
  /* 2026-11-20 샌안토니오 124 : 112 LA클리퍼스 — 웸반야마 32점 11리바운드 */
  "nba-lac-sas-20261120|Victor Wembanyama": {
    text: "Victor Wembanyama dropped 32 points + 11 rebounds on 13-of-26 shooting.",
    ko: "빅터 웸반야마가 야투 13-26으로 32점 11리바운드를 기록했다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2123631412532424977",
    at: "2026-11-20T04:15:58Z"
  },

  /* 2026-11-21 클리블랜드 128 : 119 인디애나 — 하든, 캐벌리어스 데뷔 후 최다 51점 */
  "nba-ind-cle-20261121|James Harden": {
    text: "🤯 James Harden: 51 points with 7 threes. He came in averaging 16.2 a game, and his previous season high was 32.",
    ko: "제임스 하든, 3점 7개 포함 51점. 경기 전 평균은 16.2점이었고 직전 시즌 최고 기록은 32점이었다.",
    author: "TheePlusSide",
    handle: "TheePlusSide",
    url: "https://x.com/TheePlusSide/status/2124362235221070065",
    at: "2026-11-22T04:40:00Z"
  },

  /* 2026-11-22 샌안토니오 114 : 91 뉴올리언스 — 웸반야마 50점 19리바운드 5블록 */
  "nba-nop-sas-20261122|Victor Wembanyama": {
    text: "50 and 19 with 5 blocks.. Wemby was playing a different video game than the Pelicans 😂",
    ko: "50점 19리바운드에 블록 5개.. 웸비는 펠리컨스와 다른 게임을 하는 것 같았다 😂",
    author: "BIGDEALSPORTSx",
    handle: "BIGDEALSPORTSx",
    url: "https://x.com/BIGDEALSPORTSx/status/2124369588783837677",
    at: "2026-11-22T05:09:13Z"
  },
  /* 2026-11-22 필라델피아 132 : 129 밀워키 — 엠비드 26점 17리바운드 9어시스트 */
  "nba-mil-phi-20261122|Joel Embiid": {
    text: "Joel Embiid scored 26 points, 17 rebounds & 9 assists.",
    ko: "조엘 엠비드가 26점 17리바운드 9어시스트를 기록했다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2124359645129331002",
    at: "2026-11-22T04:29:42Z"
  },
  /* 2026-11-22 뉴욕 97 : 96 포틀랜드 — 브런슨 30점, 브리지스 버저비터 */
  "nba-por-nyk-20261122|Jalen Brunson": {
    text: "Brunson playing on rookie mode",
    ko: "브런슨이 루키 모드로 뛰고 있다.",
    author: "BIGDEALSPORTSx",
    handle: "BIGDEALSPORTSx",
    url: "https://x.com/BIGDEALSPORTSx/status/2124314779829576138",
    at: "2026-11-22T01:31:26Z"
  },
  /* 2026-11-22 댈러스 110 : 100 LA클리퍼스 — 프레그 22점 6리바운드 8어시스트 */
  "nba-lac-dal-20261122|Cooper Flagg": {
    text: "Cooper Flagg filled the box score with 22 points, 6 rebounds & 8 assists.",
    ko: "쿠퍼 프레그가 22점 6리바운드 8어시스트로 기록지를 가득 채웠다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2124359645129331002",
    at: "2026-11-22T04:29:42Z"
  },
  /* 2026-11-22 미네소타 104 : 95 멤피스 — 맥대니얼스 25점 */
  "nba-mem-min-20261122|Jaden McDaniels": {
    text: "Jaden McDaniels scored 25 points on 11-of-17 shooting.",
    ko: "제이든 맥대니얼스가 야투 11-17로 25점을 넣었다.",
    author: "PropStreak",
    handle: "PropStreak",
    url: "https://x.com/PropStreak/status/2124359645129331002",
    at: "2026-11-22T04:29:42Z"
  },
  /* 2026-12-04 마이애미 125 : 121 워싱턴 — 16점 차 뒤집기, 클레이 톰슨 3점슛 역대 3위 */
  "nba-was-mia-20261204|Bam Adebayo": {
    text: "MIAMI (AP) — Giannis Antetokounmpo had 29 points and 13 rebounds, Bam Adebayo was an assist shy of a triple-double and the Miami Heat erased a 16-point deficit to beat the Washington Wizards, 125-121.",
    ko: "지아니스 아데토쿤보가 29점 13리바운드, 뱀 아데바요가 트리플더블에 어시스트 1개 모자란 성적을 냈고, 마이애미 히트가 16점 차를 뒤집어 워싱턴 위저즈를 125-121로 이겼다.",
    author: "mbsportsonline",
    handle: "mbsportsonline",
    url: "https://x.com/mbsportsonline/status/2128814467391824333",
    at: "2026-12-04T11:31:35Z"
  },
  "nba-was-mia-20261204|Kyshawn George": {
    text: "Dropped 28 PTS 6 REB 7 AST with 5/10 from three in 30 Minutes at Miami.",
    ko: "마이애미전 30분 동안 28점 6리바운드 7어시스트, 3점슛 5/10.",
    author: "Dynatyze",
    handle: "Dynatyze",
    url: "https://x.com/Dynatyze/status/2128844362490564925",
    at: "2026-12-04T13:30:22Z"
  },
  /* 2026-12-04 클리블랜드 116 : 104 시카고 — 앨런 22점 12리바운드, 4연패 탈출 */
  "nba-cle-chi-20261204|Jarrett Allen": {
    text: "Jarrett Allen had 22 points and 12 rebounds, Donovan Mitchell also scored 22 points and the Cleveland Cavaliers snapped a four-game slide with a 116-104 victory over the Chicago Bulls on Thursday night.",
    ko: "재럿 앨런이 22점 12리바운드, 도노반 미첼도 22점을 넣으며 클리블랜드 캐벌리어스가 시카고 불스를 116-104로 꺾고 4연패를 끊었다.",
    author: "ABC7Chicago",
    handle: "ABC7Chicago",
    url: "https://x.com/ABC7Chicago/status/2128715989189599524",
    at: "2026-12-04T05:00:16Z"
  },
  /* 2026-12-04 포틀랜드 118 : 109 유타 — 아브디아 27점 8리바운드 10어시스트 */
  "nba-utah-por-20261204|Deni Avdija": {
    text: "DENI AVDIJA FLIRTS WITH A TRIPLE-DOUBLE! Avdija recorded 27 points, eight rebounds and 10 assists, including three triples, as the Portland Trail Blazers defeated the Utah Jazz.",
    ko: "데니 아브디아가 27점 8리바운드 10어시스트(3점슛 3개)로 포틀랜드 트레일블레이저스의 유타 재즈전 승리를 이끌었다.",
    author: "AusBballnews",
    handle: "AusBballnews",
    url: "https://x.com/AusBballnews/status/2128795195634311215",
    at: "2026-12-04T10:15:00Z"
  },
  /* 2026-12-05 애틀랜타 107 : 98 필라델피아 — 3Q 13점 차 뒤집기, 위긴스 4Q에만 18점 */
  "nba-phi-atl-20261205|Aaron Wiggins": {
    text: "Wiggins' heroics in the fourth quarter secure the Atlanta Hawks' ticket into the NBA Cup semifinals",
    ko: "위긴스의 4쿼터 활약으로 애틀랜타 호크스가 NBA 컵 준결승 진출권을 확보했다.",
    author: "AthlonSports",
    handle: "AthlonSports",
    url: "https://x.com/AthlonSports/status/2129301733901844531",
    at: "2026-12-05T19:47:48Z"
  },
  "nba-phi-atl-20261205|Kentavious Caldwell-Pope": {
    text: "Pope had all four of his points by halftime. We went from up eight at the break to losing by nine.",
    ko: "포프는 전반에 4점을 모두 기록했다. 전반에는 8점 앞섰지만 경기는 9점 차 패배로 끝났다.",
    author: "alwaysssaugtss",
    handle: "alwaysssaugtss",
    url: "https://x.com/alwaysssaugtss/status/2129316272106348854",
    at: "2026-12-05T20:45:34Z"
  },
  /* 2026-12-05 샌안토니오 129 : 122 댈러스 — 웸반야마 40점, NBA 컵 4강 */
  "nba-sas-dal-20261205|Victor Wembanyama": {
    text: "Cuarenta puntos de Victor Wembanyama y San Antonio Spurs se metió a las semifinales de la NBA Cup tras vencer 129-122 a Dallas Mavericks.",
    ko: "빅터 웸반야마가 40점을 넣으며 샌안토니오 스퍼스가 댈러스 매버릭스를 129-122로 꺾고 NBA 컵 준결승에 올랐다.",
    author: "canaltn8",
    handle: "canaltn8",
    url: "https://x.com/canaltn8/status/2129325981748043936",
    at: "2026-12-05T21:24:09Z"
  },
  "nba-sas-dal-20261205|Daniel Gafford": {
    text: "Cooper Flagg poured in 38 points, while Daniel Gafford posted a career-high 32 points and 11 rebounds. But it wasn't enough as the San Antonio Spurs defeated Dallas 129-122 in the NBA Cup quarterfinals.",
    ko: "쿠퍼 플래그가 38점을 퍼부었고 대니얼 개포드는 커리어 하이인 32점 11리바운드를 기록했다. 하지만 샌안토니오 스퍼스가 NBA 컵 8강전에서 댈러스 매버릭스를 129-122로 꺾었다.",
    author: "D210S",
    handle: "D210S",
    url: "https://x.com/D210S/status/2129254003112378750",
    at: "2026-12-05T16:38:08Z"
  },
  /* 2026-12-06 보스턴 117 : 103 디트로이트 — 전반 8점 차 뒤집고 NBA 컵 첫 4강 */
  "nba-bos-det-20261206|Jayson Tatum": {
    text: "St. Louis native Jayson Tatum dropped 27 points as the Boston Celtics rallied from eight down at halftime to beat the Detroit Pistons 117 to 103. Next up for Boston in the NBA Cup semifinals? The Atlanta Hawks.",
    ko: "세인트루이스 출신 제이슨 테이텀이 27점을 넣으며 보스턴 셀틱스가 전반 8점 차 열세를 뒤집어 디트로이트 피스톤스를 117-103으로 꺾었다. NBA 컵 준결승에서 보스턴의 상대는 애틀랜타 호크스다.",
    author: "St. Louis American",
    handle: "StLouisAmerican",
    url: "https://x.com/StLouisAmerican/status/2129660790345015655",
    at: "2026-12-06T19:34:34Z"
  },
  "nba-bos-det-20261206|Isaiah Joe": {
    text: "Pro Hog & Pistons G Isaiah Joe @zai_joe1 started & had 21p (8-16 FGs, incl 5-9 from 3) 3s 1r in 32m in Detroit's 117-103 home loss Sat to the Boston Celtics in the NBA Cup in-szn tourney quarterfinals",
    ko: "디트로이트 피스톤스의 아이제이아 조가 선발로 32분을 뛰며 야투 8-16, 3점슛 5-9로 21점을 기록했지만, 팀은 NBA 컵 8강에서 보스턴 셀틱스에 117-103으로 홈에서 졌다.",
    author: "ARHoopScoop",
    handle: "ARHoopScoop",
    url: "https://x.com/ARHoopScoop/status/2129425137632190570",
    at: "2026-12-06T03:58:10Z"
  },
  /* 2026-12-06 멤피스 102 : 88 포틀랜드 — 3연패 끊고 NBA 컵 4강, 스펜서 24점 */
  "nba-mem-por-20261206|Cam Spencer": {
    text: "Cam Spencer led Memphis with 24 points and 7 assists in Portland, and the Grizzlies' bench outscored the Blazers' 51-20. Memphis takes on the Spurs in the semifinals on Tuesday.",
    ko: "캠 스펜서가 포틀랜드에서 24점 7어시스트로 멤피스를 이끌었고, 그리즐리스 벤치는 블레이저스 벤치를 51-20으로 압도했다. 멤피스는 화요일 준결승에서 스퍼스를 만난다.",
    author: "sportful",
    handle: "sportful",
    url: "https://x.com/sportful/status/2129686065631854975",
    at: "2026-12-06T21:15:00Z"
  },
  "nba-mem-por-20261206|Toumani Camara": {
    text: "The rest of Portland combined for 24, and Toumani Camara, Sidy Cissoko and Robert Williams III shot 3 of 23.",
    ko: "포틀랜드의 나머지 선수들은 합쳐서 24점에 그쳤고, 투마니 카마라·시디 시소코·로버트 윌리엄스 3세는 23개 시도 중 3개만 성공했다.",
    author: "Cover3_mx",
    handle: "Cover3_mx",
    url: "https://x.com/Cover3_mx/status/2129595583044132870",
    at: "2026-12-06T15:15:27Z"
  },
  /* 2026-12-07 뉴욕 112 : 115 워싱턴 — 데이비스 37점, 닉스 5연패 */
  "nba-was-nyk-20261207|Anthony Davis": {
    text: "🚨 Wizards Stun Knicks 115-112 at Madison Square Garden — Anthony Davis put up 37 points and 16 rebounds as Washington pulled off the upset in New York. AJ Dybantsa added 22 and Trae Young had 15 points and 12 assists.",
    ko: "위저즈가 매디슨 스퀘어 가든에서 닉스를 115-112로 꺾는 이변을 일으켰다. 앤서니 데이비스가 37점·16리바운드로 뉴욕 원정 승리를 이끌었고, AJ 다이반차가 22점, 트레이 영이 15점·12어시스트를 보탰다.",
    author: "sportful",
    handle: "sportful",
    url: "https://x.com/sportful/status/2129998121279082783",
    at: "2026-12-07T17:55:00Z"
  },
  "nba-was-nyk-20261207|Karl-Anthony Towns": {
    text: "BREAKING: Karl-Anthony Towns just made NBA history! The Knicks star recorded his 21st straight double-double to start the season — passing Nikola Jokic. 20 PTS, 13 REB vs the Wizards — a feat not seen in 50 years.",
    ko: "속보: 칼-앤서니 타운스가 NBA 역사를 썼다. 닉스의 스타는 시즌 개막 뒤 21경기 연속 더블더블을 기록하며 니콜라 요키치를 넘어섰다. 위저즈전 20점·13리바운드, 50년 만에 나온 기록이다.",
    author: "Reshad_Rafi",
    handle: "Reshad_Rafi",
    url: "https://x.com/Reshad_Rafi/status/2130031740936729046",
    at: "2026-12-07T20:08:35Z"
  },
  /* 2026-12-07 미네소타 105 : 104 LA 클리퍼스 — 쿠밍가 결승 덩크, 8경기 7승 */
  "nba-lac-min-20261207|Jonathan Kuminga": {
    text: "¡VOLCADA A 6.4s Y 7 TRIUNFOS EN 8 JUEGOS! Jonathan Kuminga firmó 21 pts (mate ganador a 6.4s tras asistencia de Gobert), Terrence Shannon Jr. sumó 18, Bones Hyland 17 y los Timberwolves vencieron 105-104 a los Clippers.",
    ko: "6.4초 남기고 덩크, 그리고 8경기에서 7승! 조너선 쿠밍가는 21점(고베르의 어시스트를 받아 6.4초에 터진 결승 덩크)을 올렸고, 테런스 섀넌 주니어가 18점, 본스 하일랜드가 17점을 더해 팀버울브스가 클리퍼스를 105-104로 이겼다.",
    author: "tmasnews",
    handle: "tmasnews",
    url: "https://x.com/tmasnews/status/2129942570595668430",
    at: "2026-12-07T14:14:15Z"
  },
  "nba-lac-min-20261207|Brook Lopez": {
    text: "Brook Lopez is the most wanted big man in the league right now and he just scored one point. One. Point. 0-for-5 against Minnesota.",
    ko: "브루크 로페즈는 지금 리그에서 가장 인기 있는 빅맨인데, 정작 이번 경기에서는 1점만 넣었다. 단 1점. 미네소타전 야투 0-5.",
    author: "msbhje",
    handle: "msbhje",
    url: "https://x.com/msbhje/status/2130038387042025642",
    at: "2026-12-07T20:35:00Z"
  },
  /* 2026-12-07 오클라호마시티 113 : 117 LA 레이커스 — 4쿼터 33-27 뒤집기 */
  "nba-lal-okc-20261207|Luka Doncic": {
    text: "Per Lakers: Luka Dončić recorded his 77th regular-season game with at least 25 points, five rebounds and five assists as a Laker, passing Shaquille O’Neal for seventh in franchise history.",
    ko: "레이커스 구단 발표에 따르면 루카 돈치치는 레이커스 소속으로 25점·5리바운드·5어시스트 이상을 기록한 정규시즌 77번째 경기를 치르며 샤킬 오닐을 제치고 구단 역대 7위로 올라섰다.",
    author: "RyanWardLA",
    handle: "RyanWardLA",
    url: "https://x.com/RyanWardLA/status/2130067826761424911",
    at: "2026-12-07T22:31:59Z"
  },
  "nba-lal-okc-20261207|Aday Mara": {
    text: "Recital sin premio de Aday Mara ante los Lakers. El pívot aragonés firmó su quinto doble-doble de la temporada (14 puntos y 14 rebotes), pero los Thunder cayeron por 113-117.",
    ko: "아디 마라, 레이커스전에서 값진 활약에도 웃지 못했다. 아라곤 출신의 이 센터는 시즌 다섯 번째 더블더블(14점·14리바운드)을 기록했지만, 썬더는 113-117로 졌다.",
    author: "SPORT",
    handle: "sport",
    url: "https://x.com/sport/status/2129893694094651743",
    at: "2026-12-07T11:00:02Z"
  },
  /* 2026-12-07 덴버 115 : 102 새크라멘토 — 요키치 트리플더블, 3연패 탈출 */
  "nba-sac-den-20261207|Nikola Jokic": {
    text: "When Nikola Jokic gets on the floor for a loose ball, the Nuggets pay attention. It'll take a lot more than a win over Sacramento to turn their season around, but his diving play on Sunday seemed symbolic.",
    ko: "니콜라 요키치가 헐렁한 볼을 잡으려 몸을 날리면 너기츠가 집중한다. 새크라멘토전 승리만으로 시즌을 뒤집기엔 역부족이겠지만, 일요일에 보여준 그 몸을 던지는 플레이는 상징적이었다.",
    author: "Bennett Durando",
    handle: "BennettDurando",
    url: "https://x.com/BennettDurando/status/2130022683085619245",
    at: "2026-12-07T19:32:36Z"
  },
  "nba-sac-den-20261207|Domantas Sabonis": {
    text: "Ça tombe bien, je voulais justement chercher la stat après le dernier match : Domantas Sabonis, pivot, a 3 fois moins de contres que son meneur rookie d'1m88 à la défense douteuse.",
    ko: "마침 지난 경기 뒤에 그 기록을 찾아보려던 참이었다. 센터 도만타스 사보니스는 수비가 의심스러운 1m88 루키 포인트가드보다 블록슛이 3배 적다.",
    author: "SactoKingsFR",
    handle: "SactoKingsFR",
    url: "https://x.com/SactoKingsFR/status/2129981926496981474",
    at: "2026-12-07T16:50:39Z"
  },
  /* 2026-12-08 마이애미 110 : 138 인디애나 — 할리버튼 21분 33점, 3쿼터 39-24 */
  "nba-mia-ind-20261208|Tyrese Haliburton": {
    text: "33 POINTS. 21 MINUTES. VINTAGE HALIBURTON. 🔥 The scoring, the showmanship, the energy and the joy. Tyrese Haliburton is BACK, and Kevin Bowen and James Boyd discuss why this was the most encouraging night of the Pacers' season.",
    ko: "33점, 21분, 예전 그 할리버튼. 득점도 쇼맨십도 에너지도 기쁨도 그대로다. 타이리스 할리버튼이 돌아왔고, 케빈 바우언과 제임스 보이드가 왜 이 밤이 페이서스 시즌에서 가장 고무적인 밤이었는지 이야기한다.",
    author: "107.5 The Fan",
    handle: "1075thefan",
    url: "https://x.com/1075thefan/status/2130403826481918218",
    at: "2026-12-08T20:47:07Z"
  },
  "nba-mia-ind-20261208|Davion Mitchell": {
    text: "Larsson earns 2 FTs to start the 3rd. IND leading 74-72. In the next 3:36, IND will earn a 18-1 run. By stats of this run: - Davion had the ball on his hands 65% of the time - Heat poss: 2 Larsson drives (0/2) 3 Mitchell drives (0/2, 1 TOV) 1 Bam post-up (0/1) Low IQ ball.",
    ko: "3쿼터 시작과 함께 라슨이 자유투 2개를 얻어 인디애나가 74-72로 앞섰다. 이어진 3분 36초 동안 인디애나가 18-1 런을 만들었는데, 그 구간에 데이비언이 65%의 시간 볼을 잡고 있었고 히트의 공격은 라슨 돌파 2회(0/2), 미첼 돌파 3회(0/2, 턴오버 1), 뱀 포스트업 1회(0/1)였다. 농구 IQ가 낮은 플레이.",
    author: "Matheus",
    handle: "Matheus64798806",
    url: "https://x.com/Matheus64798806/status/2130385348383433050",
    at: "2026-12-08T19:33:42Z"
  },
  /* 2026-12-08 샬럿 111 : 117 토론토 — 스코티 반스 54점, 구단 한 경기 최다 타이 */
  "nba-cha-tor-20261208|Scottie Barnes": {
    text: "Scottie Barnes had the NBA's 8th 50-point game last night, and the NBA's highest-scoring game with 54 points against the Hornets. Asked Barnes' former Toronto Raptors teammate Sandro Mamukelashvili about Barnes' output, and Mamu was not surprised at all.",
    ko: "스코티 반스가 어젯밤 리그 8번째 50점 경기를 했고, 샬럿전 54점은 이번 시즌 리그 최다 득점 경기였다. 반스의 토론토 시절 동료였던 산드로 마무켈라슈빌리에게 반스의 활약을 물었더니 마무는 전혀 놀라지 않았다.",
    author: "Law Murray",
    handle: "LawMurrayTheNU",
    url: "https://x.com/LawMurrayTheNU/status/2130428476557820079",
    at: "2026-12-08T22:25:04Z"
  },
  "nba-cha-tor-20261208|Brandon Miller": {
    text: "The Charlotte Hornets had the ball with 19 seconds remaining down 1 possession. The ball was in Brandon Miller's hands. Charles Lee drew up a good set to create space for Miller to work. The shot that Miller took is below his ability. Brandon Miller is too good for that shot.",
    ko: "샬럿 호네츠가 19초를 남기고 1점 차로 뒤진 채 마지막 공격을 잡았고, 볼은 브랜든 밀러의 손에 있었다. 찰스 리 감독은 밀러가 움직일 공간을 만드는 좋은 작전을 짰지만, 밀러가 던진 슛은 자신의 기량에 못 미쳤다. 브랜든 밀러는 그런 슛을 던질 선수가 아니다.",
    author: "Coach Cherry",
    handle: "CoachCherry93",
    url: "https://x.com/CoachCherry93/status/2130438142717038992",
    at: "2026-12-08T23:03:29Z"
  },
  /* 2026-12-08 브루클린 118 : 91 시카고 — 랜들 24점, 3쿼터 25-4 런 */
  "nba-bkn-chi-20261208|Julius Randle": {
    text: "Julius Randle was amazing for the Brooklyn Nets in their 118-91 win over the Chicago Bulls last night. Randle scored 24 PTS with 8 REB, 4 AST & 3 STL.",
    ko: "줄리어스 랜들은 브루클린 네츠가 시카고 불스를 118-91로 꺾은 경기에서 눈부셨다. 랜들은 24점 8리바운드 4어시스트 3스틸을 기록했다.",
    author: "Coalition Hoops",
    handle: "CoalitionHoops",
    url: "https://x.com/CoalitionHoops/status/2130356953226395865",
    at: "2026-12-08T17:40:52Z"
  },
  /* 2026-12-08 골든스테이트 120 : 119 뉴올리언스 — 커리 복귀전 47점 */
  "nba-gsw-nop-20261208|Stephen Curry": {
    text: "After Stephen Curry's emphatic return Monday in New Orleans, Steve Kerr said he believes the 38-year-old is more skilled than at than any point in his career.",
    ko: "스티븐 커리가 월요일 뉴올리언스에서 강렬하게 복귀한 뒤, 스티브 커 감독은 38세인 그가 커리어 어느 때보다 기술적으로 뛰어나다고 믿는다고 말했다.",
    author: "Sporting Green",
    handle: "SportingGreenSF",
    url: "https://x.com/SportingGreenSF/status/2130437314992070746",
    at: "2026-12-08T23:00:12Z"
  },
  /* 2026-12-09 보스턴 111 : 97 애틀랜타 — 테이텀 33점·3점 7개, 보스턴 첫 NBA 컵 결승 진출 */
  "nba-bos-atl-20261209|Jayson Tatum": {
    text: "Jayson Tatum puts up 33 points and 10 rebounds as Boston beats Atlanta 111-97 in the NBA Cup semifinals. 🎥 via @NBA",
    ko: "제이슨 테이텀은 33점 10리바운드를 올리며 보스턴이 NBA 컵 4강에서 애틀랜타를 111-97로 꺾는 데 앞장섰다. 🎥 영상 출처 @NBA",
    author: "FYLsportsnews",
    handle: "FYLsportsnews",
    url: "https://x.com/FYLsportsnews/status/2130762000410067397",
    at: "2026-12-09T20:30:23Z"
  },
  "nba-bos-atl-20261209|Jalen Johnson": {
    text: "No pudo ser, no nos pudimos clasificar para la final de la Copa NBA . Mal partido de los nuestros de inicio a fin. Mal Jalen Johnson, mal Nick Alexander-Walker y en donde no aparecieron nuestros mejores defensores como Dyson Daniels y Lu Dort que está lesionado. Toca levantarse",
    ko: "안 됐다. 우리는 NBA 컵 결승에 오르지 못했다. 시작부터 끝까지 우리 팀의 나쁜 경기였다. 제일런 존슨도 나빴고 닉 알렉산더-워커도 나빴다. 다이슨 대니얼스 같은 우리 최고 수비수들이 나서지 못했고, 루 도트는 부상 중이다. 이제 다시 일어나야 한다.",
    author: "Atlanta_HawksEs",
    handle: "Atlanta_HawksEs",
    url: "https://x.com/Atlanta_HawksEs/status/2130743664787984589",
    at: "2026-12-09T19:17:31Z"
  },
  /* 2026-12-09 샌안토니오 109 : 91 멤피스 — 웸반야마 35점 14리바운드, 1쿼터 20점 */
  "nba-sas-mem-20261209|Victor Wembanyama": {
    text: "The NBA Cup final is set: Celtics vs. Spurs, Friday in Indianapolis. Victor Wembanyama had 35 points, 14 rebounds and 3 blocks as San Antonio beat Memphis 109-91 to reach its second straight Cup final, per AP.",
    ko: "NBA 컵 결승은 보스턴 셀틱스 대 샌안토니오 스퍼스, 금요일 인디애나폴리스에서 열린다. AP 통신에 따르면 빅터 웸반야마는 35점 14리바운드 3블록을 기록하며 샌안토니오가 멤피스를 109-91로 꺾고 2년 연속 컵 결승에 오르는 데 이끌었다.",
    author: "UndertimeSports",
    handle: "UndertimeSports",
    url: "https://x.com/UndertimeSports/status/2130676305582600549",
    at: "2026-12-09T14:49:51Z"
  },
  "nba-sas-mem-20261209|Jaylen Wells": {
    text: "🐻 Jaylen Wells | Year 3\n\n7 PTS | 4 REB | 1 AST\n3/13 FG | 1/8 3PT | 26 MIN\n\nA tough shooting night for Wells. The volume from deep was there, but Memphis struggled to generate much offensive momentum against San Antonio.",
    ko: "🐻 제일런 웰스 | 3년차\n\n7점 | 4리바운드 | 1어시스트\n야투 3/13 | 3점 1/8 | 26분\n\n웰스에게 힘든 슛의 밤이었다. 3점슛 시도는 충분히 있었지만, 멤피스는 샌안토니오를 상대로 공격 흐름을 좀처럼 만들지 못했다.",
    author: "FirstFourNBA",
    handle: "FirstFourNBA",
    url: "https://x.com/FirstFourNBA/status/2130708734351405258",
    at: "2026-12-09T16:58:43Z"
  },
  /* 2026-12-11 유타 120 : 119 레이커스 — 조지 결승 3점, 18점 차 뒤집은 유타 */
  "nba-utah-lal-20261211|Keyonte George": {
    text: "Lauri Markkanen and Jusuf Nurkic had plenty to say about Keyonte George's clutch game-winner to stun the Lakers. The Jazz pulled off a wild comeback in LA, and George had the final say.",
    ko: "라우리 마르카넨과 유수프 누르키치가 레이커스를 놀라게 한 케이온테 조지의 극적인 결승슛에 할 말이 많았다. 유타는 LA에서 대역전극을 펼쳤고, 마지막 한 방은 조지의 몫이었다.",
    author: "JazzOnSI",
    handle: "JazzOnSI",
    url: "https://x.com/JazzOnSI/status/2131415406141485148",
    at: "2026-12-11T15:46:47Z"
  },
  /* 2026-12-11 골든스테이트 142 : 117 덴버 — 포지엠스키 야투 9-9, 워리어스 시즌 최다 142점 */
  "nba-den-gsw-20261211|Brandin Podziemski": {
    text: "Brandin Podziemski went a perfect 9-for-9 from the field last night. 23 points, 7 rebounds, 7 assists in a 142-117 win over Denver.",
    ko: "브랜딘 포지엠스키는 어젯밤 야투 9개를 모두 넣었다. 덴버를 142-117로 꺾은 경기에서 23점 7리바운드 7어시스트.",
    author: "HoopsBlazers",
    handle: "HoopsBlazers",
    url: "https://x.com/HoopsBlazers/status/2131434670193566117",
    at: "2026-12-11T17:03:20Z"
  },
  "nba-den-gsw-20261211|Nikola Jokic": {
    text: "Nikola Jokić paced Denver (12–10) with 18 points and 7 assists.",
    ko: "니콜라 요키치는 18점 7어시스트로 덴버(12승 10패)를 이끌었다.",
    author: "POWCASTSPORTS",
    handle: "POWCASTSPORTS",
    url: "https://x.com/POWCASTSPORTS/status/2131298714039750842",
    at: "2026-12-11T08:03:05Z"
  },
  /* 2026-12-11 새크라멘토 109 : 106 미네소타 — 어커프 29점, 4쿼터 36-25 역전 */
  "nba-min-sac-20261211|Darius Acuff Jr.": {
    text: "Yes, Darius Acuff Jr. missed 18 shots and STILL became the biggest reason Sacramento won that game. 18 FOURTH-QUARTER POINTS while The Kings were down 14.",
    ko: "그렇다, 다리우스 어커프 주니어는 18개를 놓치고도 새크라멘토가 그 경기를 이긴 가장 큰 이유가 됐다. 킹스가 14점 뒤져 있던 상황에서 4쿼터에만 18점.",
    author: "realbucketscout",
    handle: "realbucketscout",
    url: "https://x.com/realbucketscout/status/2131524200313532416",
    at: "2026-12-11T22:59:05Z"
  },
  "nba-min-sac-20261211|Ayo Dosunmu": {
    text: "Bones Hyland and Ayo Dosunmu scored 21 points apiece to lead the Timberwolves",
    ko: "본스 하일랜드와 아요 도순무가 나란히 21점씩 넣으며 팀버울브스를 이끌었다.",
    author: "Sports_PB",
    handle: "Sports_PB",
    url: "https://x.com/Sports_PB/status/2131273121147556119",
    at: "2026-12-11T06:21:23Z"
  },
  /* 2026-12-11 휴스턴 127 : 113 LA 클리퍼스 — 듀랜트 33점·센군 트리플더블, 휴스턴 7연승 */
  "nba-hou-lac-20261211|Kevin Durant": {
    text: "Kevin Durant had a game-high 33 points (72.9% TS), 8 assists, and only 1 turnover as Houston (19-5) cruised to its seventh straight victory.",
    ko: "케빈 듀랜트가 경기 최다 33점(TS 72.9%)에 8어시스트, 턴오버는 1개뿐이었고 휴스턴(19승 5패)은 7연승을 달렸다.",
    author: "TheRocketsWire",
    handle: "TheRocketsWire",
    url: "https://x.com/TheRocketsWire/status/2131509406386856336",
    at: "2026-12-11T22:00:18Z"
  },

  /* 2026-12-12 보스턴 94 : 84 샌안토니오 — NBA 컵 결승, 보스턴 첫 우승 */
  "nba-sas-bos-20261212|Paul George": {
    text: "Paul George in the NBA Cup Final: 22 PTS (15 in the 4Q) 6 REB 5 AST 4 3PM Vintage PG. Love to see it. (via @realapp)",
    ko: "폴 조지, NBA 컵 결승에서 22점(4쿼터 15점) 6리바운드 5어시스트 3점슛 4개. 빈티지 PG, 보기 좋다. (via @realapp)",
    author: "Legion Hoops",
    handle: "LegionHoops",
    url: "https://x.com/LegionHoops/status/2131597051570057522",
    at: "2026-12-12T03:48:34Z"
  },
  "nba-sas-bos-20261212|Dylan Harper": {
    text: "Dylan Harper played through a painful ankle in the 94-84 Cup final loss. \"Obviously it hurt, but I decided to play. I kind of knew what the pain was going to be,\" he said.",
    ko: "딜런 하퍼는 94-84로 진 NBA 컵 결승에서 발목 통증을 참고 뛰었다. \"당연히 아팠지만 뛰기로 했다. 어느 정도 아플지는 알고 있었다\"고 말했다.",
    author: "nbapresserwire",
    handle: "nbapresserwire",
    url: "https://x.com/nbapresserwire/status/2131735982806634530",
    at: "2026-12-12T13:00:38Z"
  },

  /* 2026-12-13 피닉스 119 : 131 미네소타 — 하일랜드 28점·3점 7개, 1Q 43-20 */
  "nba-min-phx-20261213|Bones Hyland": {
    text: "We need to give major kudos to the Minnesota Timberwolves who improved to 19-7 in their 131-119 win over the Phoenix Suns last night. Bones Hyland was amazing scoring 28 PTS with 5 REB & 6 AST on 10/18 FG shooting & 7/14, 3 PT shooting.",
    ko: "미네소타 팀버울브스가 어젯밤 피닉스 선즈를 131-119로 꺾고 19승 7패가 된 데는 큰 박수를 보내야 한다. 본스 하일랜드는 야투 10-18, 3점 7-14로 28점 5리바운드 6어시스트를 올리며 대단한 활약을 했다.",
    author: "CoalitionHoops",
    handle: "CoalitionHoops",
    url: "https://x.com/CoalitionHoops/status/2132219424941699428",
    at: "2026-12-13T21:01:40Z"
  },
  "nba-min-phx-20261213|Devin Booker": {
    text: "Devin Booker had 22, and Phoenix still got run off its own floor. Minnesota, without Anthony Edwards, beat the Suns 131-119 on Saturday after jumping out 43-20 in the first quarter.",
    ko: "데빈 부커가 22점을 넣었는데도 피닉스는 홈에서 밀렸다. 앤서니 에드워즈 없이 나선 미네소타는 1쿼터를 43-20으로 앞선 뒤 토요일 선즈를 131-119로 꺾었다.",
    author: "hacken2006",
    handle: "hacken2006",
    url: "https://x.com/hacken2006/status/2131999316101279767",
    at: "2026-12-13T06:27:02Z"
  },

  /* 2026-12-13 유타 123 : 137 덴버 — 머리 31점, 덴버 한 번도 뒤지지 않은 경기 */
  "nba-den-utah-20261213|Jamal Murray": {
    text: "The Nuggets cruised to a win over the Jazz on Saturday, led by Jamal Murray's 31 points and a well-rounded team performance.",
    ko: "덴버 너기츠는 토요일 유타 재즈를 상대로 여유 있게 이겼다. 자말 머리의 31점과 팀 전체의 고른 활약이 이끌었다.",
    author: "denverpost",
    handle: "denverpost",
    url: "https://x.com/denverpost/status/2132236223284445227",
    at: "2026-12-13T22:08:25Z"
  },
  "nba-den-utah-20261213|Darryn Peterson": {
    text: "Darryn Peterson: 11 points (2PT 3/7, 3PT 1/7, FT 2/2) / Denver Nuggets @ Utah Jazz, Dec 12, 2026",
    ko: "대린 피터슨: 11점 (2점슛 3/7, 3점슛 1/7, 자유투 2/2) / 덴버 너기츠 @ 유타 재즈, 2026년 12월 12일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2132099689847915002",
    at: "2026-12-13T13:05:53Z"
  },

  /* 2026-12-13 포틀랜드 114 : 121 애틀랜타 — 16점 차 뒤집은 애틀랜타, 플레밍스 17어시스트 */
  "nba-atl-por-20261213|Nickeil Alexander-Walker": {
    text: "PORTLAND, Oregon — Nickeil Alexander-Walker scored 24 points, Kingston Flemings had 16 points and 17 assists and the Atlanta Hawks overcame a 16-point deficit to beat the Portland Trail Blazers 121-114 on Saturday night.",
    ko: "포틀랜드(오리건) — 니케이일 알렉산더-워커가 24점을 넣고 킹스턴 플레밍스가 16점 17어시스트를 올린 애틀랜타 호크스가 16점 차 열세를 뒤집어 토요일 밤 포틀랜드 트레일블레이저스를 121-114로 꺾었다.",
    author: "TheManilaTimes",
    handle: "TheManilaTimes",
    url: "https://x.com/TheManilaTimes/status/2132021653106274516",
    at: "2026-12-13T07:55:47Z"
  },
  "nba-atl-por-20261213|Sidy Cissoko": {
    text: "Jayson Kent started over Sidy Cissoko in the loss to Atlanta, and Trail Blazers coach Micah Nori explained why: \"His energy and the impact that he brings gets lost a little bit in that starting group. So it was just nothing that Sidy was doing wrong at all.\"",
    ko: "애틀랜타에 진 경기에서 제이슨 켄트가 시디 시소코 대신 선발로 나섰고, 포틀랜드 감독 마이카 노리가 그 이유를 설명했다. \"그가 가져오는 에너지와 영향력이 선발 라인업에서는 조금 묻힌다. 시디가 잘못한 건 전혀 없었다.\"",
    author: "nbapresserwire",
    handle: "nbapresserwire",
    url: "https://x.com/nbapresserwire/status/2131998097232535765",
    at: "2026-12-13T06:22:11Z"
  },

  /* 2026-12-14 브루클린 105 : 115 보스턴 — 테이텀 36점, 3Q 44-22 역전 */
  "nba-bos-bkn-20261214|Jayson Tatum": {
    text: "\"Rough start individually... Better late than never.\" Jayson Tatum shares his thoughts after dropping 36 points in the Celtics' victory over the Nets 🔥 (via @NBCSCeltics)",
    ko: "\"개인적으로는 시작이 힘들었다. 늦게라도 되니 다행이다.\" 제이슨 테이텀이 네츠를 꺾은 셀틱스의 승리에서 36점을 넣은 뒤 남긴 말. (via @NBCSCeltics)",
    author: "ClutchPoints",
    handle: "ClutchPoints",
    url: "https://x.com/ClutchPoints/status/2132249660987425024",
    at: "2026-12-13T23:01:49Z"
  },
  "nba-bos-bkn-20261214|Trey Murphy III": {
    text: "A new chapter begins as Trey Murphy III makes his Nets debut 👀 12 points 4 rebounds 3 assists 3-of-9 FG 2-of-7 3PT",
    ko: "트레이 머피 3세가 네츠 데뷔전을 치렀다. 12점 4리바운드 3어시스트, 야투 3-9, 3점 2-7.",
    author: "ClutchPoints",
    handle: "ClutchPoints",
    url: "https://x.com/ClutchPoints/status/2132246629311041794",
    at: "2026-12-13T22:49:46Z"
  },

  /* 2026-12-15 LA 레이커스 111 : 103 뉴올리언스 — 3Q까지 끌려가다 4Q 32-22 역전, 리브스 31점 10어시스트 */
  "nba-nop-lal-20261215|Austin Reaves": {
    text: "Austin Reaves had 31 points and 10 assists and Jake LaRavia scored 11 in the fourth as the @Lakers beat the Pelicans 111-103 to move to 19-6.",
    ko: "오스틴 리브스가 31점 10어시스트, 제이크 라라비아가 4쿼터에 11점을 넣으며 레이커스가 펠리컨스를 111-103으로 꺾고 19승 6패가 됐다.",
    author: "TheFranchiseLV",
    handle: "TheFranchiseLV",
    url: "https://x.com/TheFranchiseLV/status/2132871706263875795",
    at: "2026-12-15T16:13:36Z"
  },
  "nba-nop-lal-20261215|Derik Queen": {
    text: "Derik Queen: 14 points (2PT 7/12, 3PT 0/2, FT 0/0) / New Orleans Pelicans @ Los Angeles Lakers, Dec 14, 2026",
    ko: "데릭 퀸: 14점 (2점슛 7/12, 3점슛 0/2, 자유투 0/0) / 뉴올리언스 펠리컨스 @ LA 레이커스, 2026년 12월 14일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2132863501266034786",
    at: "2026-12-15T15:41:00Z"
  },

  /* 2026-12-15 피닉스 124 : 106 애틀랜타 — 2Q 21-3으로 뒤집은 피닉스, 길레스피 25점(3점 7-11) */
  "nba-atl-phx-20261215|Collin Gillespie": {
    text: "\"His aggressiveness. He's just a winner. A team person, always team first.\" Jordan Ott on Collin Gillespie, who scored 25 points, but went down with an ankle injury in 4th quarter of Suns 124-106 win over Hawks.",
    ko: "\"공격성이다. 그는 그냥 승부사다. 팀 퍼스트인 팀 플레이어다.\" 조던 오트 감독이, 25점을 넣고 4쿼터에 발목 부상으로 물러난 콜린 길레스피를 두고 한 말. 선즈는 호크스를 124-106으로 꺾었다.",
    author: "DuaneRankin",
    handle: "DuaneRankin",
    url: "https://x.com/DuaneRankin/status/2132723679343906971",
    at: "2026-12-15T06:25:23Z"
  },
  "nba-atl-phx-20261215|Nickeil Alexander-Walker": {
    text: "Nickeil Alexander-Walker: 15 points (2PT 2/4, 3PT 3/9, FT 2/2) / Atlanta Hawks @ Phoenix Suns, Dec 14, 2026",
    ko: "니케이일 알렉산더-워커: 15점 (2점슛 2/4, 3점슛 3/9, 자유투 2/2) / 애틀랜타 호크스 @ 피닉스 선즈, 2026년 12월 14일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2132844862814982436",
    at: "2026-12-15T14:26:56Z"
  },

  /* 2026-12-15 미네소타 119 : 115 유타 — 7경기 결장 마치고 돌아온 라멜로 볼 29점, 유타 21점 차 추격 */
  "nba-min-utah-20261215|LaMelo Ball": {
    text: "Seven games out, seven threes in his return. LaMelo Ball shot 7-of-12 from deep and finished with 29 points and seven assists as Minnesota held off Utah 119–115.",
    ko: "7경기 결장 후 복귀전에서 3점슛 7개. 라멜로 볼이 3점슛 7-12에 29점 7어시스트를 기록하며 미네소타가 유타를 119-115로 따돌렸다.",
    author: "boxingandbball",
    handle: "boxingandbball",
    url: "https://x.com/boxingandbball/status/2132943782723432588",
    at: "2026-12-15T21:00:00Z"
  },
  "nba-min-utah-20261215|Lauri Markkanen": {
    text: "Rudy Gobert a joué un mauvais tour à son ancien club ! Auteur de 9 points, 11 rebonds et 4 contres, le Français a repoussé une tentative d'égalisation de Lauri Markkanen dans la dernière minute à Utah (115-119).",
    ko: "루디 고베르가 옛 소속팀에 나쁜 장난을 쳤다. 9점 11리바운드 4블록을 기록한 그는 유타에서 열린 경기(115-119) 마지막 1분에 라우리 마르카넨의 동점 시도를 막아냈다.",
    author: "Be_BasketFr",
    handle: "Be_BasketFr",
    url: "https://x.com/Be_BasketFr/status/2132729015215472675",
    at: "2026-12-15T06:46:36Z"
  },

  /* 2026-12-15 뉴욕 113 : 107 휴스턴 — 브리지스 시즌 최다 30점, 듀랜트 야투 9-29 */
  "nba-nyk-hou-20261215|Mikal Bridges": {
    text: "Mikal Bridges scores season-best 30 points as the Knicks beat the Rockets 113-107",
    ko: "마이컬 브리지스가 시즌 최다 30점을 넣으며 뉴욕 닉스가 휴스턴 로키츠를 113-107로 꺾었다.",
    author: "DariusRadzius",
    handle: "DariusRadzius",
    url: "https://x.com/DariusRadzius/status/2132942973440843874",
    at: "2026-12-15T20:56:47Z"
  },
  "nba-nyk-hou-20261215|Kevin Durant": {
    text: "\"Apologize to the fans and my teammates for shooting this bad.\" Kevin Durant on shooting 9-of-29 from the field in the Rockets' home loss last night to the Knicks 🗣 (via @BinkleyHoops)",
    ko: "\"이렇게 못 던진 것에 대해 팬들과 동료들에게 미안하다.\" 어젯밤 홈에서 닉스에 진 경기에서 야투 9-29에 그친 케빈 듀랜트의 말. (via @BinkleyHoops)",
    author: "ClutchPoints",
    handle: "ClutchPoints",
    url: "https://x.com/ClutchPoints/status/2132877118778556504",
    at: "2026-12-15T16:35:06Z"
  },

  /* 2026-12-16 샌안토니오 117 : 113 클리블랜드 — 웸반야마 39점 12리바운드, 4쿼터 19점으로 5연승 */
  "nba-sas-cle-20261216|Victor Wembanyama": {
    text: "Down four with 3:28 left, the Spurs closed on a 10–2 run to beat Cleveland 117–113. Victor Wembanyama scored 19 of his 39 points in the fourth for San Antonio’s fifth straight win.",
    ko: "종료 3분 28초 전 4점 뒤진 스퍼스가 10-2 런으로 클리블랜드를 117-113으로 꺾었다. 빅터 웸반야마는 4쿼터에 39점 중 19점을 넣으며 샌안토니오의 5연승을 이끌었다.",
    author: "boxingandbball",
    handle: "boxingandbball",
    url: "https://x.com/boxingandbball/status/2133291072302506034",
    at: "2026-12-16T20:00:00Z"
  },
  "nba-sas-cle-20261216|Evan Mobley": {
    text: "Battu par les Spurs, Cleveland (10-16) a concédé sa 9e défaite en 11 matchs. Evan Mobley, qui disputait son troisième match depuis son retour d'une entorse du gros orteil, n'a pas eu l'impact escompté avec 12 PTS (3/4 aux tirs), 8 REB et 4 AST en 35 minutes.",
    ko: "스퍼스에 패한 클리블랜드(10승 16패)는 최근 11경기에서 9번째 패배를 당했다. 엉뚱발가락 염좌에서 돌아온 뒤 세 번째 경기에 나선 에반 모블리는 35분 동안 12점(야투 3/4) 8리바운드 4어시스트에 그치며 기대만큼의 영향력을 발휘하지 못했다.",
    author: "Basket_Infos",
    handle: "Basket_Infos",
    url: "https://x.com/Basket_Infos/status/2133245782950092835",
    at: "2026-12-16T17:00:03Z"
  },

  /* 2026-12-16 덴버 120 : 111 포틀랜드 — 요키치 30점 뒤 모랜트와 함께 퇴장 */
  "nba-den-por-20261216|Nikola Jokic": {
    text: "Nikola Jokić and Ja Morant were both ejected with 2:45 left in Portland. Jokić had already scored 30, and Denver held on for a 120–111 win.",
    ko: "니콜라 요키치와 자 모랜트는 포틀랜드에서 경기 종료 2분 45초를 남기고 나란히 퇴장당했다. 요키치는 이미 30점을 넣은 상태였고, 덴버는 120-111 승리를 지켜냈다.",
    author: "boxingandbball",
    handle: "boxingandbball",
    url: "https://x.com/boxingandbball/status/2133275976222322962",
    at: "2026-12-16T19:00:01Z"
  },
  "nba-den-por-20261216|Sidy Cissoko": {
    text: "What’s Going on with Sidy Cissoko?",
    ko: "시디 시소코에게 무슨 일이 있는 걸까?",
    author: "blazersedge",
    handle: "blazersedge",
    url: "https://x.com/blazersedge/status/2133267919388004802",
    at: "2026-12-16T18:28:00Z"
  },

  /* 2026-12-17 레이커스 121 : 118 미네소타 — 돈치치 1쿼터 31점(구단 기록) 포함 42점, 리브스 35점 */
  "nba-lal-min-20261217|Luka Doncic": {
    text: "Luka Doncic scored 31 in the first quarter and finished with 42 as the Lakers held off the 🐺 Timberwolves 121-118 in Minnesota. Austin Reaves added 35 points and 10 rebounds.",
    ko: "루카 돈치치가 1쿼터에 31점을 넣고 42점으로 마무리하며 레이커스가 미네소타에서 팀버울브스를 121-118로 따돌렸다. 오스틴 리브스는 35점 10리바운드를 보탰다.",
    author: "easydimesnba",
    handle: "easydimesnba",
    url: "https://x.com/easydimesnba/status/2133632383740203471",
    at: "2026-12-17T18:36:15Z"
  },
  "nba-lal-min-20261217|Jonathan Kuminga": {
    text: "Jonathan Kuminga had the worst +- of all the Minnesota Timberwolves vs the Lakers with -21. In a 3 point loss, you can blame him.",
    ko: "조너선 쿠밍가가 레이커스전에서 -21로 미네소타 팀버울브스 선수 중 가장 나쁜 ±를 기록했다. 3점 차 패배라 그를 탓할 수 있다.",
    author: "TruthS3rumOG",
    handle: "TruthS3rumOG",
    url: "https://x.com/TruthS3rumOG/status/2133596979142033702",
    at: "2026-12-17T16:15:34Z"
  },

  /* 2026-12-17 샌안토니오 106 : 93 토론토 — 웸반야마 26점 16리바운드 8블록, 6연승 */
  "nba-sas-tor-20261217|Victor Wembanyama": {
    text: "Victor Wembanyama (26 points, 16 rebonds et 8 contres) et les Spurs s'imposent face aux Toronto Raptors (106-93) et restent leader de la Conférence Ouest de NBA (23V-5D).",
    ko: "빅터 웸반야마(26점·16리바운드·8블록)와 샌안토니오 스퍼스가 토론토 랩터스를 106-93으로 꺾고 NBA 서부 콘퍼런스 1위(23승 5패)를 지켰다.",
    author: "supplensois",
    handle: "supplensois",
    url: "https://x.com/supplensois/status/2133667812182741232",
    at: "2026-12-17T20:57:02Z"
  },

  /* 2026-12-17 워싱턴 114 : 119 보스턴 — 테이텀 36점·결승 3점, 보스턴 7연승 */
  "nba-was-bos-20261217|Jayson Tatum": {
    text: "LOS ANGELES — Jayson Tatum scored 36 points as the Boston Celtics rolled to a seventh consecutive victory with a 119-114 defeat of the Washington Wizards on Wednesday (Thursday in Manila).",
    ko: "제이슨 테이텀이 36점을 넣으며 보스턴 셀틱스가 워싱턴 위저즈를 119-114로 꺾고 7연승을 달렸다.",
    author: "TheManilaTimes",
    handle: "TheManilaTimes",
    url: "https://x.com/TheManilaTimes/status/2133677034152787977",
    at: "2026-12-17T21:33:41Z"
  },
  "nba-was-bos-20261217|Kyshawn George": {
    text: "Les Washington Wizards de Kyshawn George n'ont pas été récompensés de leur solide performance face aux Celtics mercredi. Ils se sont inclinés 114-119 chez le leader de la Conférence Ouest de la NBA.",
    ko: "키숀 조지의 워싱턴 위저즈는 수요일 셀틱스를 상대로 버틴 경기력에도 보답받지 못했다. 서부 콘퍼런스 1위의 홈에서 114-119로 졌다.",
    author: "Blick_media",
    handle: "Blick_media",
    url: "https://x.com/Blick_media/status/2133464300157125074",
    at: "2026-12-17T07:28:21Z"
  },

  /* 2026-12-17 새크라멘토 102 : 113 오클라호마시티 — SGA 27점, 썬더 3연승 */
  "nba-sac-okc-20261217|Shai Gilgeous-Alexander": {
    text: "Shai Gilgeous-Alexander scored 27 points and rookie Aday Mara added 21 as OKC won its third straight game at Paycom Center",
    ko: "셰이 길저스앨릭더가 27점, 신인 에이데이 마라가 21점을 보태 오클라호마시티 썬더가 페이컴 센터에서 3연승을 달렸다.",
    author: "SeriousBizNet",
    handle: "SeriousBizNet",
    url: "https://x.com/SeriousBizNet/status/2133571702533628349",
    at: "2026-12-17T14:35:08Z"
  },

  /* 2026-12-18 인디애나 100 : 108 포틀랜드 — 아브디야 22점 10리바운드 7어시스트, 포틀랜드 4연패 탈출 */
  "nba-por-ind-20261218|Deni Avdija": {
    text: "Deni Avdija had 22 points, 10 rebounds and seven assists on Thursday to help the Portland Trail Blazers earn a 108-100 victory over the Indiana Pacers in Indianapolis.",
    ko: "데니 아브디야가 목요일 22점·10리바운드·7어시스트를 올리며 포틀랜드 트레일블레이저스가 인디애나폴리스에서 인디애나 페이서스를 108-100으로 이겼다.",
    author: "fastbreaknewsph",
    handle: "fastbreaknewsph",
    url: "https://x.com/fastbreaknewsph/status/2133757848505188397",
    at: "2026-12-18T02:54:49Z"
  },
  "nba-por-ind-20261218|Aaron Nesmith": {
    text: "Aaron Nesmith down on the baseline clutching his right ankle. Tweaked it to the outside.",
    ko: "에런 네스미스가 베이스라인에서 오른쪽 발목을 움켜쥐고 쓰러졌다. 바깥쪽으로 접질렸다.",
    author: "ScottAgness",
    handle: "ScottAgness",
    url: "https://x.com/ScottAgness/status/2133751028487262713",
    at: "2026-12-18T02:27:43Z"
  },

  /* 2026-12-18 필라델피아 111 : 108 댈러스 — 맥시 31점·엠비드 30점, 필라 4연패 탈출 */
  "nba-dal-phi-20261218|Tyrese Maxey": {
    text: "Tyrese Maxey drained a monster three-pointer from near halfway in a 31-point performance as the Philadelphia 76ers halted their four-game losing streak with a 111-108 defeat of the Dallas Mavericks.",
    ko: "타이리스 맥시가 하프코트 근처에서 괴물 같은 3점슛을 꽂으며 31점을 올려, 필라델피아 세븐티식서스가 댈러스 매버릭스를 111-108로 꺾고 4연패를 끊었다.",
    author: "TheManilaTimes",
    handle: "TheManilaTimes",
    url: "https://x.com/TheManilaTimes/status/2134044060637704387",
    at: "2026-12-18T21:52:07Z"
  },
  "nba-dal-phi-20261218|Zaccharie Risacher": {
    text: "Mavericks : Risacher titulaire mais absent du money time ! Titulaire face aux Sixers, Zaccharie Risacher a inscrit 12 points en 22 minutes, mais n'a pas joué le dernier quart-temps.",
    ko: "매버릭스: 리사셰는 선발이었지만 승부처엔 없었다! 식서스전에 선발로 나선 자카리 리사셰는 22분 동안 12점을 넣었지만 4쿼터에는 뛰지 않았다.",
    author: "FilSport",
    handle: "FilSport",
    url: "https://x.com/FilSport/status/2133866286492827986",
    at: "2026-12-18T10:05:42Z"
  },

  /* 2026-12-18 덴버 115 : 122 애틀랜타 — 19점 차 뒤집은 애틀랜타, 알렉산더-워커 32점 */
  "nba-atl-den-20261218|Nickeil Alexander-Walker": {
    text: "Nickeil Alexander-Walker scored 32 points, rookie Kingston Flemings had 19 points, and the Atlanta Hawks rallied from a 19-point deficit to beat the short-handed Denver Nuggets 122-115 on Thursday night.",
    ko: "니켈 알렉산더-워커가 32점, 신인 킹스턴 플레밍스가 19점을 넣으며 애틀랜타 호크스가 19점 차 열세를 뒤집고 전력이 빠진 덴버 너기츠를 122-115로 꺾었다.",
    author: "CBSNewsATL",
    handle: "CBSNewsATL",
    url: "https://x.com/CBSNewsATL/status/2133902639070855634",
    at: "2026-12-18T12:30:09Z"
  },
  "nba-atl-den-20261218|Trevon Brazile": {
    text: "TREVON BRAZILE SHUTTING EVERYTHING DOWN AT THE RIM ❌ The rookie has 2 blocks late in the 1st quarter for the Nuggets.",
    ko: "트레본 브래자일이 골밑을 전부 막아섰다 ❌ 이 루키는 1쿼터 막판에 덴버를 위해 블록 2개를 기록했다.",
    author: "ClutchPoints",
    handle: "ClutchPoints",
    url: "https://x.com/ClutchPoints/status/2133750697120112809",
    at: "2026-12-18T02:26:24Z"
  },

  /* 2026-12-19 유타 129 : 144 보스턴 — 테이텀 35점 11어시스트, 보스턴 시즌 최다 3점 28개로 9연승 */
  "nba-utah-bos-20261219|Jayson Tatum": {
    text: "Jayson Tatum joined Larry Bird and John Havlicek as the only Celtics with three straight games of 35 PTS, 5 REB and 5 AST. He had 35 and 11 AST in 30 minutes, and Boston made a season-high 28 3s, one shy of the NBA record, in a 144-129 win over the Jazz for its 9th straight win, counting the NBA Cup final",
    ko: "제이슨 테이텀이 래리 버드, 존 하블리첵과 함께 3경기 연속 35점·5리바운드·5어시스트를 기록한 셀틱스 선수가 됐다. 그는 30분 동안 35점 11어시스트를 올렸고, 보스턴은 NBA 기록에 1개 모자란 시즌 최다 28개의 3점슛으로 유타를 144-129로 꺾고 NBA컵 결승을 포함해 9연승을 달렸다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134370683874369760",
    at: "2026-12-19T19:30:00Z"
  },

  /* 2026-12-19 올랜도 101 : 97 브루클린 — 서그스 개인 최다 45점, 종료 50초 전 결승슛 */
  "nba-orl-bkn-20261219|Jalen Suggs": {
    text: "Jalen Suggs joined Tracy McGrady and Paolo Banchero as the only players in Magic history with 45 PTS, 5 REB and 5 AST in a game. He scored a career-high 45 on 17 of 28 shooting and hit the go-ahead 10-footer with 50 seconds left as Orlando, without Banchero, Franz Wagner and Wendell Carter Jr., won 101-97 in Brooklyn for its 6th straight road win",
    ko: "젤런 서그스가 트레이시 맥그레이디, 파올로 반케로와 함께 매직 역대 45점·5리바운드·5어시스트를 기록한 선수가 됐다. 그는 야투 17-28로 개인 최다 45점을 올리며 종료 50초 전 앞서 나가는 10피트 슛을 꽂았고, 반케로·프란츠 바그너·웬델 카터 주니어 없이 나선 올랜도는 브루클린에서 101-97로 이겨 원정 6연승을 달렸다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134370683874369760",
    at: "2026-12-19T19:30:00Z"
  },
  "nba-orl-bkn-20261219|Trey Murphy III": {
    text: "Trey Murphy III: 13 points (2PT 2/4, 3PT 3/9, FT 0/1) / Orlando Magic @ Brooklyn Nets, Dec 18, 2026",
    ko: "트레이 머피 3세: 13점 (2점슛 2/4, 3점슛 3/9, 자유투 0/1) / 올랜도 매직 @ 브루클린 네츠, 2026년 12월 18일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2134265454336327943",
    at: "2026-12-19T12:31:51Z"
  },

  /* 2026-12-19 LA 클리퍼스 106 : 117 마이애미 — 아데토쿤보 30점 14리바운드, 시즌 10번째 30점 */
  "nba-lac-mia-20261219|Giannis Antetokounmpo": {
    text: "Giannis Antetokounmpo had 30 PTS and 14 REB, his 10th 30-point game of the season, as the Heat beat the Clippers 117-106",
    ko: "지아니스 아데토쿤보가 30점 14리바운드를 올리며 시즌 10번째 30점 경기를 만들었고, 마이애미 히트는 LA 클리퍼스를 117-106으로 꺾었다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134370683874369760",
    at: "2026-12-19T19:30:00Z"
  },

  /* 2026-12-19 LA 레이커스 131 : 116 미네소타 — 돈치치 42점 11어시스트·리브스 35점, 3연승 */
  "nba-lal-min-20261219|Austin Reaves": {
    text: "Luka Doncic and Austin Reaves became the first Lakers teammates to each score 35+ in back-to-back games since Jerry West and Elgin Baylor in 1965. Doncic had 42 PTS and 11 AST, Reaves had 35, the same totals as Wednesday, and Doncic scored 16 in the 4th as the Lakers won 131-116 in Minnesota for their 3rd straight win",
    ko: "루카 돈치치와 오스틴 리브스가 1965년 제리 웨스트·엘진 베일러 이후 처음으로 레이커스 동료로서 두 경기 연속 각각 35점 이상을 넣었다. 돈치치는 42점 11어시스트, 리브스는 수요일과 같은 35점을 올렸고, 돈치치가 4쿼터에 16점을 넣은 레이커스는 미네소타에서 131-116으로 이기며 3연승을 달렸다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134370683874369760",
    at: "2026-12-19T19:30:00Z"
  },
  "nba-lal-min-20261219|Ayo Dosunmu": {
    text: "Ayo Dosunmu: 16 points (2PT 5/7, 3PT 2/6, FT 0/0) / Los Angeles Lakers @ Minnesota Timberwolves, Dec 18, 2026",
    ko: "아요 도순무: 16점 (2점슛 5/7, 3점슛 2/6, 자유투 0/0) / LA 레이커스 @ 미네소타 팀버울브스, 2026년 12월 18일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2134345457560100914",
    at: "2026-12-19T17:49:45Z"
  },

  /* 2026-12-20 포틀랜드 119 : 108 샬럿 — 카마라 종료 3.3초 전 동점 3점, 연장에 8점 몰아넣어 역전 */
  "nba-por-cha-20261220|Toumani Camara": {
    text: "CHARLOTTE, North Carolina — Ja Morant scored a season-high 31 points, Toumani Camara scored eight of his 23 points in overtime and the Portland Trail Blazers overcame a 12-point second-half deficit and beat the Charlotte Hornets, 119-108, on Saturday.",
    ko: "샬럿(노스캐롤라이나) — 자 모란트가 시즌 최다 31점을 올리고 투마니 카마라가 자신의 23점 중 8점을 연장에 넣으며 포틀랜드 트레일블레이저스가 후반 12점 열세를 뒤집어 샬럿 호네츠를 119-108로 꺾었다.",
    author: "TheManilaTimes",
    handle: "TheManilaTimes",
    url: "https://x.com/TheManilaTimes/status/2134759225620377748",
    at: "2026-12-20T21:13:55Z"
  },

  /* 2026-12-20 올랜도 91 : 99 애틀랜타 — 알렉산더-워커 24점, 2Q 39-28로 뒤집어 매직 원정 6연승 저지 */
  "nba-orl-atl-20261220|Nickeil Alexander-Walker": {
    text: "Nickeil Alexander-Walker scored 24 and Corey Kispert added 15 as the Hawks beat the Magic 99-91 for their 2nd straight win",
    ko: "닉힐 알렉산더-워커가 24점, 코리 키스퍼트가 15점을 넣으며 애틀랜타 호크스가 올랜도 매직을 99-91로 꺾고 2연승을 달렸다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134778374023197064",
    at: "2026-12-20T22:30:01Z"
  },
  "nba-orl-atl-20261220|Goga Bitadze": {
    text: "The Magic say center Goga Bitadze has been diagnosed with a season-ending ruptured left pectoral tendon injury.",
    ko: "매직 구단은 센터 고가 비타제가 왼쪽 가슴근(대흉근) 힘줄 파열로 시즌을 마치게 됐다고 밝혔다.",
    author: "TheSteinLine",
    handle: "TheSteinLine",
    url: "https://x.com/TheSteinLine/status/2134741966042595632",
    at: "2026-12-20T20:05:20Z"
  },

  /* 2026-12-20 시카고 107 : 128 댈러스 — 플래그 10대 마지막 경기서 시즌 최다 48점 */
  "nba-chi-dal-20261220|Cooper Flagg": {
    text: "Cooper Flagg tied LeBron James for the most 30-point games by a teenager in NBA history with 20. In his final game before turning 20, he scored a season-high 48 on 18 of 24 shooting, with 8 AST, 7 REB, 3 STL and 2 BLK, as the Mavericks beat the Bulls 128-107",
    ko: "쿠퍼 플래그가 10대 시절 30점 이상 경기 20회로 르브론 제임스와 NBA 역대 최다 기록을 함께 했다. 20살이 되기 전 마지막 경기에서 시즌 최다 48점을 야투 18-24, 8어시스트, 7리바운드, 3스틸, 2블록으로 올리며 댈러스 매버릭스가 시카고 불스를 128-107로 꺾었다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134778374023197064",
    at: "2026-12-20T22:30:01Z"
  },
  "nba-chi-dal-20261220|Norman Powell": {
    text: "Norman Powell: 16 points (2PT 3/9, 3PT 2/4, FT 4/5) / Chicago Bulls @ Dallas Mavericks, Dec 19, 2026",
    ko: "노먼 파월: 16점 (2점슛 3/9, 3점슛 2/4, 자유투 4/5) / 시카고 불스 @ 댈러스 매버릭스, 2026년 12월 19일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2134613604447989805",
    at: "2026-12-20T11:35:17Z"
  },

  /* 2026-12-20 LA 레이커스 114 : 106 덴버 — 돈치치 없이 리브스 27점·그라임스 25점, 4Q 30-20 역전 */
  "nba-lal-den-20261220|Austin Reaves": {
    text: "Austin Reaves scored 27 and Quentin Grimes added 25 as the Lakers, without Luka Doncic, won 114-106 in Denver for their 4th straight win",
    ko: "오스틴 리브스가 27점, 쿠엔틴 그라임스가 25점을 넣으며 루카 돈치치 없는 레이커스가 덴버에서 114-106으로 이겨 4연승을 달렸다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2134778374023197064",
    at: "2026-12-20T22:30:01Z"
  },
  "nba-lal-den-20261220|Nikola Jokic": {
    text: "The Lakers held Nikola Jokic to 18 points and four rebounds while limiting the Nuggets to just SIX points in the final five minutes. JJ Redick revealed the key adjustment that helped the Lakers pull off the upset in Denver, via @_RicardoSand",
    ko: "LA 레이커스는 니콜라 요키치를 18점·4리바운드로 묶고 덴버를 마지막 5분 동안 단 6점으로 막았다. JJ 레딕 감독은 덴버에서 이변을 일으킨 레이커스를 승리로 이끈 핵심 조정을 밝혔다.",
    author: "LakersOnSI",
    handle: "LakersOnSI",
    url: "https://x.com/LakersOnSI/status/2134698243103809580",
    at: "2026-12-20T17:11:36Z"
  },

  /* 2026-12-21 오클라호마시티 120 : 110 애틀랜타 — 셰이 34점·맥케인 시즌 최다 25점, 썬더 원정 승리 */
  "nba-okc-atl-20261221|Shai Gilgeous-Alexander": {
    text: "Shai Gilgeous-Alexander scored 34 and Jared McCain added a season-high 25 as the Thunder won 120-110 in Atlanta",
    ko: "셰이 길저스앨릭더가 34점, 재러드 맥케인이 시즌 최다 25점을 넣으며 오클라호마시티 썬더가 애틀랜타에서 120-110으로 이겼다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135042626030288955",
    at: "2026-12-21T16:00:03Z"
  },
  "nba-okc-atl-20261221|Nickeil Alexander-Walker": {
    text: "Nickeil Alexander-Walker: 22 points (2PT 5/11, 3PT 3/8, FT 3/4) / Oklahoma City Thunder @ Atlanta Hawks, Dec 20, 2026",
    ko: "닉힐 알렉산더-워커: 22점 (2점슛 5/11, 3점슛 3/8, 자유투 3/4) / 오클라호마시티 썬더 @ 애틀랜타 호크스, 2026년 12월 20일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2134988109477798119",
    at: "2026-12-21T12:23:26Z"
  },

  /* 2026-12-21 샌안토니오 109 : 96 뉴올리언스 — 바셀 21점·웸반야마 27점 12리바운드 */
  "nba-sas-nop-20261221|Devin Vassell": {
    text: "Devin Vassell: 21 points (2PT 5/8, 3PT 3/7, FT 2/2) / San Antonio Spurs @ New Orleans Pelicans, Dec 20, 2026",
    ko: "데빈 바셀: 21점 (2점슛 5/8, 3점슛 3/7, 자유투 2/2) / 샌안토니오 스퍼스 @ 뉴올리언스 펠리컨스, 2026년 12월 20일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2134996415336346046",
    at: "2026-12-21T12:56:26Z"
  },
  "nba-sas-nop-20261221|Jeremiah Fears": {
    text: "Jeremiah Fears: 12 points (2PT 3/12, 3PT 2/4, FT 0/0) / San Antonio Spurs @ New Orleans Pelicans, Dec 20, 2026",
    ko: "제레미아 피어스: 12점 (2점슛 3/12, 3점슛 2/4, 자유투 0/0) / 샌안토니오 스퍼스 @ 뉴올리언스 펠리컨스, 2026년 12월 20일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135000257557619088",
    at: "2026-12-21T13:11:42Z"
  },

  /* 2026-12-21 디트로이트 115 : 118 보스턴 — 테이텀 35점·조지 30점, 셀틱스 118-115로 9연승 */
  "nba-det-bos-20261221|Jayson Tatum": {
    text: "Jayson Tatum scored 35, including 14 of Boston's final 16 points, and Paul George made 11 of his first 13 shots on the way to 30 as the Celtics held off the Pistons 118-115 for their 10th straight win, counting the NBA Cup final. It was Tatum's 4th straight game with 35 or more",
    ko: "제이슨 테이텀이 보스턴의 마지막 16점 중 14점을 포함해 35점을 넣고, 폴 조지가 첫 13개 슛 가운데 11개를 성공하며 30점을 올린 가운데 보스턴 셀틱스가 디트로이트 피스톤스를 118-115로 꺾고 NBA 컵 결승을 포함해 10연승을 달렸다. 테이텀은 4경기 연속 35점 이상을 기록했다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135042626030288955",
    at: "2026-12-21T16:00:03Z"
  },
  "nba-det-bos-20261221|Daniss Jenkins": {
    text: "Daniss Jenkins: 23 points (2PT 4/4, 3PT 4/8, FT 3/3) / Detroit Pistons @ Boston Celtics, Dec 20, 2026",
    ko: "대니스 젠킨스: 23점 (2점슛 4/4, 3점슛 4/8, 자유투 3/3) / 디트로이트 피스톤스 @ 보스턴 셀틱스, 2026년 12월 20일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135005559199830067",
    at: "2026-12-21T13:32:46Z"
  },

  /* 2026-12-21 골든스테이트 116 : 101 밀워키 — 커리 31점·렌더보그 26점, 3Q 36-22로 역전 */
  "nba-gsw-mil-20261221|Yaxel Lendeborg": {
    text: "Stephen Curry scored 31 with six 3s, and rookie Yaxel Lendeborg added 26 as the Warriors won 116-101 in Milwaukee",
    ko: "스티븐 커리가 3점슛 6개를 포함해 31점을 넣고, 신인 야셀 렌더보그가 26점을 보태며 골든스테이트 워리어스가 밀워키에서 116-101로 이겼다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135042626030288955",
    at: "2026-12-21T16:00:03Z"
  },
  "nba-gsw-mil-20261221|Ryan Rollins": {
    text: "Ryan Rollins: 24 points (2PT 5/10, 3PT 4/4, FT 2/2) / Golden State Warriors @ Milwaukee Bucks, Dec 20, 2026",
    ko: "라이언 롤린스: 24점 (2점슛 5/10, 3점슛 4/4, 자유투 2/2) / 골든스테이트 워리어스 @ 밀워키 벅스, 2026년 12월 20일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135015470902174041",
    at: "2026-12-21T14:12:09Z"
  },

  /* 2026-12-22 필라델피아 96 : 107 샬럿 — 앨런 22점·리드 17점 16리바운드, 호네츠 107-96 승 */
  "nba-phi-cha-20261222|Grayson Allen": {
    text: "Coby White scored 8 of his 18 in the final 1:41, Grayson Allen had 22 and Naz Reid posted 17 PTS and 16 REB as the Hornets beat the 76ers 107-96 for their 5th win in 6 games",
    ko: "코비 화이트가 18점 가운데 8점을 마지막 1분 41초에 넣고 그레이슨 앨런이 22점, 나즈 리드가 17점·16리바운드를 올리며 샬럿 호네츠가 필라델피아 세븐티식서스를 107-96으로 꺾고 최근 6경기에서 5승을 거뒀다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135405011161186747",
    at: "2026-12-22T16:00:03Z"
  },
  "nba-phi-cha-20261222|Tyrese Maxey": {
    text: "The Philadelphia 76ers discusses Tyrese Maxey's tough night after a road loss to the Charlotte Hornets on Monday.",
    ko: "필라델피아 세븐티식서스가 월요일 샬럿 호네츠와의 원정 경기 패배 뒤 타이리스 맥시의 힘든 하루에 대해 이야기했다.",
    author: "SixersWire",
    handle: "SixersWire",
    url: "https://x.com/SixersWire/status/2135435246472474967",
    at: "2026-12-22T18:00:11Z"
  },

  /* 2026-12-22 뉴욕 100 : 107 클리블랜드 — 메릴 3점 8개·시즌 최다 26점, 캐벌리어스 107-100 */
  "nba-nyk-cle-20261222|Sam Merrill": {
    text: "Sam Merrill drilled eight 3s for a season-high 26 as the Cavaliers led the Knicks wire to wire, 107-100. It was his 5th career game with at least eight, passing Kevin Love and JR Smith for 2nd most in Cavaliers history.",
    ko: "샘 메릴이 3점슛 8개를 터뜨리며 시즌 최다 26점을 올렸고, 클리블랜드 캐벌리어스는 뉴욕 닉스를 상대로 경기 내내 리드를 지키며 107-100으로 이겼다. 그는 한 경기 3점슛 8개 이상을 넣은 커리어 5번째 경기를 치러 케빈 러브와 JR 스미스를 넘어 캐벌리어스 구단 역대 단독 2위에 올랐다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135405011161186747",
    at: "2026-12-22T16:00:03Z"
  },

  /* 2026-12-22 새크라멘토 103 : 136 올랜도 — 베인 3점 7개·30점, 매직 136-103 */
  "nba-sac-orl-20261222|Desmond Bane": {
    text: "Desmond Bane went 7 of 9 from deep and scored a season-high 30 in 27 minutes. He has five games with seven or more 3s this season, tying Dennis Scott and Nick Anderson in 1995-96 for the most in a season in Magic history.",
    ko: "데스먼드 베인이 3점슛 9개 가운데 7개를 성공시키며 27분 만에 시즌 최다 30점을 올렸다. 그는 이번 시즌 3점슛 7개 이상을 넣은 5경기를 기록해 1995-96시즌 데니스 스콧과 닉 앤더슨이 세운 매직 구단 한 시즌 최다 기록과 타이를 이뤘다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135405011161186747",
    at: "2026-12-22T16:00:03Z"
  },
  "nba-sac-orl-20261222|Darius Acuff Jr.": {
    text: "Darius Acuff Jr.: 17 points (2PT 5/14, 3PT 2/5, FT 1/2) / Sacramento Kings @ Orlando Magic, Dec 21, 2026",
    ko: "다리우스 아커프 주니어: 17점 (2점슛 5/14, 3점슛 2/5, 자유투 1/2) / 새크라멘토 킹스 @ 올랜도 매직, 2026년 12월 21일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135351365409124556",
    at: "2026-12-22T12:26:53Z"
  },

  /* 2026-12-22 포틀랜드 95 : 112 브루클린 — 빌로도 커리어 최다 19점, 네츠 112-95 */
  "nba-por-bkn-20261222|Tyler Bilodeau": {
    text: "Tyler Bilodeau scored a career-high 19 on 5 of 6 shooting, and Egor Demin matched him with 19 as the Nets beat the Trail Blazers 112-95",
    ko: "타일러 빌로도가 6개 슛 가운데 5개를 성공시키며 커리어 최다 19점을 올리고, 에고르 데민도 19점으로 힘을 보태 브루클린 네츠가 포틀랜드 트레일블레이저스를 112-95로 꺾었다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135405011161186747",
    at: "2026-12-22T16:00:03Z"
  },
  "nba-por-bkn-20261222|Deni Avdija": {
    text: "Deni Avdija: 12 points (2PT 5/12, 3PT 0/8, FT 2/7) / Portland Trail Blazers @ Brooklyn Nets, Dec 21, 2026",
    ko: "데니 아브디야: 12점 (2점슛 5/12, 3점슛 0/8, 자유투 2/7) / 포틀랜드 트레일블레이저스 @ 브루클린 네츠, 2026년 12월 21일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135310276136443974",
    at: "2026-12-22T09:43:36Z"
  },

  /* 2026-12-23 토론토 102 : 109 워싱턴 — 디반차·조지 나란히 23점, 위저즈 109-102 */
  "nba-tor-was-20261223|AJ Dybantsa": {
    text: "Rookie AJ Dybantsa and Kyshawn George scored 23 apiece as the Wizards closed out the Raptors 109-102. Down seven in the 4th, Washington answered with a 16-2 run.",
    ko: "신인 AJ 디반차와 키션 조지가 각각 23점을 올리며 워싱턴 위저즈가 토론토 랩터스를 109-102로 꺾었다. 4쿼터에 7점차로 뒤지던 워싱턴은 16-2의 공세로 응수했다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135759848440492049",
    at: "2026-12-23T15:30:03Z"
  },
  "nba-tor-was-20261223|Jamal Shead": {
    text: "Jamal Shead: 8 points (2PT 2/2, 3PT 0/3, FT 4/4) / Toronto Raptors @ Washington Wizards, Dec 22, 2026",
    ko: "자말 셰드: 8점 (2점슛 2/2, 3점슛 0/3, 자유투 4/4) / 토론토 랩터스 @ 워싱턴 위저즈, 2026년 12월 22일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135671252006195203",
    at: "2026-12-23T09:37:59Z"
  },

  /* 2026-12-23 디트로이트 127 : 117 오클라호마시티 — 던컨 로빈슨 22점, 피스턴스 127-117 */
  "nba-det-okc-20261223|Duncan Robinson": {
    text: "Detroit made a season-high 20 threes to win 127-117 in Oklahoma City. Duncan Robinson scored 22, Daniss Jenkins added 21, and Isaiah Joe had 14 PTS and 8 AST in his first game back in the building where he won the 2025 title",
    ko: "디트로이트 피스턴스는 시즌 최다 3점슛 20개를 터뜨리며 오클라호마시티에서 127-117로 이겼다. 던컨 로빈슨이 22점, 대니스 젠킨스가 21점을 더했고, 아이제아 조는 2025년 우승을 차지했던 경기장에 돌아온 첫 경기에서 14점 8어시스트를 기록했다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135759848440492049",
    at: "2026-12-23T15:30:03Z"
  },
  "nba-det-okc-20261223|Kenrich Williams": {
    text: "Kenrich Williams: 14 points (2PT 4/4, 3PT 2/2, FT 0/0) / Detroit Pistons @ Oklahoma City Thunder, Dec 22, 2026",
    ko: "켄리치 윌리엄스: 14점 (2점슛 4/4, 3점슛 2/2, 자유투 0/0) / 디트로이트 피스턴스 @ 오클라호마시티 썬더, 2026년 12월 22일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135737545677791645",
    at: "2026-12-23T14:01:25Z"
  },

  /* 2026-12-23 댈러스 128 : 118 골든스테이트 — 쿠퍼 플래그 29점·8리바운드·7어시스트, 매버릭스 128-118 */
  "nba-dal-gsw-20261223|Cooper Flagg": {
    text: "One day after his 20th birthday, Cooper Flagg had 29 PTS, 8 REB, 7 AST and 2 BLK in San Francisco. He scored or assisted on Dallas' final 10 points, and the Mavericks beat the Warriors 128-118 for their 5th win in 6 games.",
    ko: "20번째 생일을 맞은 다음 날, 쿠퍼 플래그는 샌프란시스코에서 29점 8리바운드 7어시스트 2블록을 기록했다. 그는 댈러스의 마지막 10점을 직접 넣거나 어시스트했고, 댈러스 매버릭스는 골든스테이트 워리어스를 128-118로 꺾어 최근 6경기에서 5승을 거뒀다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2135759848440492049",
    at: "2026-12-23T15:30:03Z"
  },
  "nba-dal-gsw-20261223|Charles Bassey": {
    text: "Charles Bassey: 13 points (2PT 5/9, 3PT 0/0, FT 3/4) / Dallas Mavericks @ Golden State Warriors, Dec 22, 2026",
    ko: "찰스 배시: 13점 (2점슛 5/9, 3점슛 0/0, 자유투 3/4) / 댈러스 매버릭스 @ 골든스테이트 워리어스, 2026년 12월 22일",
    author: "nbavideoclips",
    handle: "nbavideoclips",
    url: "https://x.com/nbavideoclips/status/2135748929614655643",
    at: "2026-12-23T14:46:39Z"
  },

  /* 2026-12-24 덴버 132 : 110 LA 레이커스 — 머레이 39점·3점 8개, 덴버 132-110 */
  "nba-den-lal-20261224|Jamal Murray": {
    text: "Jamal Murray scored 39 on 12 of 16 shooting, went 8 of 12 from deep and added 7 REB and 7 AST in Los Angeles. The Nuggets made a season-high 22 threes and beat the Lakers 132-110",
    ko: "제이말 머레이가 LA에서 16개 중 12개를 성공시키며 39점에 3점슛 8개(12개 시도), 7리바운드 7어시스트를 더했다. 덴버는 시즌 최다 22개의 3점슛을 터뜨리며 레이커스를 132-110으로 꺾었다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2136146219420323857",
    at: "2026-12-24T17:05:21Z"
  },
  "nba-den-lal-20261224|Quentin Grimes": {
    text: "The Lakers have whiffed at least a dozen layups today, the most recent coming from Quentin Grimes, which prompted loud groans from the crowd. One fan as he walks out: \"Worst game I've ever been to.\"",
    ko: "레이커스는 오늘 최소 열두 번의 레이업을 놓쳤는데, 가장 최근 실수는 쿠엔틴 그라임스가 나와 관중의 큰 탄성을 자아냈다. 그가 빠져나갈 때 한 팬은 \"내가 본 최악의 경기\"라고 했다.",
    author: "thucnhi21",
    handle: "thucnhi21",
    url: "https://x.com/thucnhi21/status/2135966513949807091",
    at: "2026-12-24T05:11:15Z"
  },

  /* 2026-12-24 댈러스 117 : 111 새크라멘토 — 플래그 39점·15어시스트, 매버릭스 117-111 */
  "nba-dal-sac-20261224|Cooper Flagg": {
    text: "Cooper Flagg had 39 PTS, a career-high 15 AST and 7 REB in Sacramento, making him the youngest player in NBA history with at least 35 points and 15 assists in a game. Trae Young had held that mark.",
    ko: "쿠퍼 플래그는 새크라멘토에서 39점에 개인 최다 15어시스트, 7리바운드를 기록하며 한 경기에서 최소 35점 15어시스트를 올린 NBA 역사상 최연소 선수가 됐다. 이전까지 그 기록은 트레이 영이 갖고 있었다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2136146219420323857",
    at: "2026-12-24T17:05:21Z"
  },
  "nba-dal-sac-20261224|De'Andre Hunter": {
    text: "Three-pointer by De'Andre Hunter gives the Kings their first lead of the game, 69-68 with 7:27 left in the third.",
    ko: "디안드레 헌터의 3점슛으로 새크라멘토가 3쿼터 7분 27초를 남기고 69-68로 이 경기 첫 리드를 잡았다.",
    author: "ESefko",
    handle: "ESefko",
    url: "https://x.com/ESefko/status/2135960116411478078",
    at: "2026-12-24T04:45:50Z"
  },

  /* 2026-12-24 골든스테이트 109 : 114 LA 클리퍼스 — 커리 27,000점에도 클리퍼스 114-109 */
  "nba-gsw-lac-20261224|Brook Lopez": {
    text: "38 years old. 42.2% from three. And the Clippers want a first-round pick for Brook Lopez. He just dropped 18 in 22 minutes against Golden State, 5-of-7 from deep, plus-22, best on the floor.",
    ko: "38세에 3점 성공률 42.2%. 클리퍼스는 브루크 로페즈 몸값으로 1라운드 픽을 원한다. 그는 골든스테이트전에서 22분 동안 18점, 3점슛 7개 중 5개, ±+22로 코트에서 가장 좋은 활약을 펼쳤다.",
    author: "msbhje",
    handle: "msbhje",
    url: "https://x.com/msbhje/status/2136046480607883663",
    at: "2026-12-24T10:29:01Z"
  },
  "nba-gsw-lac-20261224|Yaxel Lendeborg": {
    text: "Even on a 3-for-13 night vs. the Clippers, Warriors rookie Yaxel Lendeborg posted 9 PTS, 10 REB, 8 AST, 1 TO and a team-best +9. Steve Kerr took accountability for the rough shooting night and praised his growth: “You can’t fast-track it.”",
    ko: "클리퍼스전에서 13개 중 3개만 넣는 부진한 밤에도 워리어스 신인 억셀 렌더보그는 9점 10리바운드 8어시스트, 턴오버 1개에 팀 내 최고 +9를 기록했다. 스티브 커 감독은 이날 슈팅 부진에 책임을 지며 그의 성장을 칭찬했다: \"빨리 재촉할 수는 없다.\"",
    author: "ScoopB",
    handle: "ScoopB",
    url: "https://x.com/ScoopB/status/2136146183055663127",
    at: "2026-12-24T17:05:12Z"
  },

  /* 2026-12-24 샌안토니오 94 : 90 브루클린 — 웸반야마 25점·16리바운드, 스퍼스 94-90 */
  "nba-sas-bkn-20261224|Victor Wembanyama": {
    text: "Victor Wembanyama had 25 PTS and 16 REB in Brooklyn, and Dylan Harper added 21 as the Spurs won 94-90",
    ko: "빅터 웸반야마가 브루클린에서 25점 16리바운드를 올리고 딜런 하퍼가 21점을 보태며 샌안토니오가 94-90으로 이겼다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2136146219420323857",
    at: "2026-12-24T17:05:21Z"
  },
  "nba-sas-bkn-20261224|Mikel Brown Jr.": {
    text: "Mikel Brown Jr. was due for a clunker amid his recent hot stretch. We're getting it tonight. He's 0/8 with three assists and three turnovers midway through the third quarter.",
    ko: "최근 뜨거운 흐름을 이어온 마이클 브라운 주니어가 한 번은 부진할 때가 됐다. 바로 오늘 밤이다. 3쿼터 중반까지 야투 0/8에 어시스트 3개, 턴오버 3개다.",
    author: "ErikSlater_",
    handle: "ErikSlater_",
    url: "https://x.com/ErikSlater_/status/2135922283868783074",
    at: "2026-12-24T02:15:30Z"
  },

  /* 2026-12-26 샌안토니오 93 : 91 뉴욕 — 웸반야마 41점·13리바운드, 4쿼터 18점으로 스퍼스 93-91 */
  "nba-sas-nyk-20261226|Victor Wembanyama": {
    text: "The French superstar scored 18 points in the fourth quarter to lead the Spurs to a 93-91 win in the first meeting between the teams since the 2026 NBA Finals.",
    ko: "프랑스의 슈퍼스타는 4쿼터에 18점을 몰아넣으며 스퍼스를 93-91 승리로 이끌었다. 2026 NBA 파이널 이후 두 팀이 처음 맞붙은 경기였다.",
    author: "Spurs Nation",
    handle: "Spurs_Nation",
    url: "https://x.com/Spurs_Nation/status/2136597900264161472",
    at: "2026-12-25T23:00:10Z"
  },

  /* 2026-12-26 마이애미 85 : 131 보스턴 — 테이텀 30점·9어시스트, 셀틱스 131-85 대승 */
  "nba-mia-bos-20261226|Jayson Tatum": {
    text: "The Celtics post the 2nd largest NBA Christmas Day win after a 46-point win the Heat, 131-85 🙌\n\nJayson Tatum:\n30 points\n9 assists\n4 steals\n\nDerrick White:\n20 points on 8-of-12 FG\n6 rebounds",
    ko: "셀틱스는 히트를 46점 차(131-85)로 꺾으며 NBA 크리스마스 경기 역대 두 번째로 큰 점수 차 승리를 거뒀다 🙌\n\n제이슨 테이텀:\n30점\n9어시스트\n4스틸\n\n데릭 화이트:\n야투 12개 중 8개 성공으로 20점\n6리바운드",
    author: "ClutchPoints",
    handle: "ClutchPoints",
    url: "https://x.com/ClutchPoints/status/2136585417449452028",
    at: "2026-12-25T22:10:34Z"
  },

  /* 2026-12-26 오클라호마시티 114 : 107 미네소타 — SGA 38점·7어시스트, 썬더 114-107 */
  "nba-okc-min-20261226|Shai Gilgeous-Alexander": {
    text: "Shai Gilgeous-Alexander has 240 games with 30-plus points as a Thunder, the most in the Thunder era (since 2008-09), passing Kevin Durant. SGA scored 38 in a 114-107 Christmas win at Minnesota on 15-of-23 shooting, with 7 assists, 3 steals and 3 blocks.",
    ko: "샤이 길저스-알렉산더는 썬더 소속으로 30점 이상 경기를 240회 치러 썬더 구단 역사(2008-09시즌 이후) 최다를 세우며 케빈 듀랜트를 넘어섰다. SGA는 미네소타에서 열린 크리스마스 경기에서 야투 15-23으로 38점을 넣고 7어시스트·3스틸·3블록을 더해 114-107 승리를 이끌었다.",
    author: "Cover3_mx",
    handle: "Cover3_mx",
    url: "https://x.com/Cover3_mx/status/2136933950798914041",
    at: "2026-12-26T21:15:30Z"
  },
  "nba-okc-min-20261226|Rudy Gobert": {
    text: "Minnesota Timberwolves so gostili ekipo Oklahoma City Thunder, po tekmi pa je v središču pozornosti ostal Rudy Gobert. 👀",
    ko: "미네소타 팀버울브스는 오클라호마시티 썬더를 홈으로 불러들였고, 경기 후에는 루디 고베르가 관심의 중심에 섰다. 👀",
    author: "Sport_Klub_Slo",
    handle: "Sport_Klub_Slo",
    url: "https://x.com/Sport_Klub_Slo/status/2136806663021560248",
    at: "2026-12-26T12:49:43Z"
  },

  /* 2026-12-26 덴버 116 : 108 골든스테이트 — 머리 27점·요키치 트리플더블, 덴버 116-108 */
  "nba-den-gsw-20261226|Jamal Murray": {
    text: "“Nikola Jokic is no longer the 𝑪𝑳𝑶𝑺𝑬𝑹 on this team. It’s Jamal Murray.” - @DLineCo 🗣️\n\n“He’s unflappable.”",
    ko: "“니콜라 요키치는 더 이상 이 팀의 클로저가 아니다. 잼말 머리다.” - @DLineCo 🗣️\n\n“그는 흔들리지 않는다.”",
    author: "DNVR_Nuggets",
    handle: "DNVR_Nuggets",
    url: "https://x.com/DNVR_Nuggets/status/2136889683909165394",
    at: "2026-12-26T18:19:36Z"
  },
  "nba-den-gsw-20261226|Stephen Curry": {
    text: "The Stephen Curry-Draymond Green magic was absent and the Golden State Warriors found the new-look Denver Nuggets to be formidable in a 116-108 loss at Chase Center on Friday night.",
    ko: "스테픈 커리와 드레이먼드 그린의 마법은 없었고, 골든스테이트 워리어스는 금요일 밤 체이스 센터에서 열린 116-108 패배에서 바뀐 덴버 너기츠가 만만치 않은 상대임을 실감했다.",
    author: "sfchronicle",
    handle: "sfchronicle",
    url: "https://x.com/sfchronicle/status/2136950200895771056",
    at: "2026-12-26T22:20:05Z"
  },

  /* 2026-12-27 포틀랜드 113 : 123 워싱턴 — 윌 라일리 24점·9리바운드, 위저즈 123-113 */
  "nba-por-was-20261227|Will Riley": {
    text: "AJ Dybantsa, Alex Sarr et Will Riley portent les Wizards face aux Blazers de Ja Morant, battus 123-113.",
    ko: "AJ 디반차, 알렉스 사르, 윌 라일리가 위저즈를 이끌며 자 모랜트의 블레이저스를 123-113으로 꺾었다.",
    author: "basketusa",
    handle: "basketusa",
    url: "https://x.com/basketusa/status/2136945122764026010",
    at: "2026-12-26T21:59:54Z"
  },
  "nba-por-was-20261227|Deni Avdija": {
    text: "Deni Avdija full highlights vs. Washington Wizards today (123-113 L): 9 Points on 3/11 FG (27.3%), 0/3 from 3, 3/5 from the line, 6 Rebounds (1 Off. Reb), 4 Assists (3 TOV), 2 Steals, 1 Block, 4 fouls, and a +/- of -17 (game worst) in 33:30 minutes played\n\nRegardless, he played poorly, though he had one great highlight.",
    ko: "덴니 아브디야의 오늘 워싱턴 위저즈전(123-113 패) 전체 하이라이트: 33분 30초 출전해 9점(야투 3/11, 27.3%), 3점 0/3, 자유투 3/5, 6리바운드(공격 1), 4어시스트(턴오버 3), 2스틸, 1블록, 4파울, ±-17(경기 최저).\n\n그와 별개로, 그는 멋진 장면 하나를 제외하면 부진했다.",
    author: "MrBuckBuckNBA",
    handle: "MrBuckBuckNBA",
    url: "https://x.com/MrBuckBuckNBA/status/2136953960204239167",
    at: "2026-12-26T22:35:01Z"
  },

  /* 2026-12-27 샬럿 111 : 107 애틀랜타 — 나즈 리드 31점·10리바운드, 호네츠 111-107 */
  "nba-cha-atl-20261227|Naz Reid": {
    text: "NAZ REID DOUBLE-DOUBLE ON THE ROAD, HORNETS WIN THIRD STRAIGHT.\n\n🐝 31p (11 in 4Q) I 10r I 3a I 3 threes\n\n@hornets have won 7 of their last 8!",
    ko: "나즈 리드, 원정에서 더블더블… 호네츠는 3연승.\n\n🐝 31점(4쿼터 11점) I 10리바운드 I 3어시스트 I 3점슛 3개\n\n@hornets는 최근 8경기에서 7승!",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2136964783320748174",
    at: "2026-12-26T23:18:01Z"
  },
  "nba-cha-atl-20261227|Nickeil Alexander-Walker": {
    text: "Hawks have nobody to go to for the big shot. Nickeil Alexander-Walker is 4/14.",
    ko: "호크스에는 결정타를 맡길 선수가 없다. 니킬 알렉산더-워커는 야투 4/14다.",
    author: "OhhMar24",
    handle: "OhhMar24",
    url: "https://x.com/OhhMar24/status/2136957596804301157",
    at: "2026-12-26T22:49:28Z"
  },

  /* 2026-12-27 토론토 84 : 94 올랜도 — 베인 29점, 매직 후반 51-31 역전 */
  "nba-tor-orl-20261227|Desmond Bane": {
    text: "🏀 NBA ICYMI | Dec 26\nNo Paolo, no Franz, down 10 at the half, no problem 🪄 Desmond Bane dropped 29, Anthony Black added 18, and the Magic came back to beat the Raptors 94-84.\n#Magic #DesmondBane",
    ko: "🏀 NBA ICYMI | 12월 26일\n파올로도, 프란츠도 없이, 전반을 10점 차로 뒤졌지만 문제없었다 🪄 데스몬드 베인이 29점, 앤서니 블랙이 18점을 넣으며 매직이 랩터스를 94-84로 꺾고 역전승을 거뒀다.\n#Magic #DesmondBane",
    author: "thePeachBasket_",
    handle: "thePeachBasket_",
    url: "https://x.com/thePeachBasket_/status/2137206907043549230",
    at: "2026-12-27T15:20:08Z"
  },
  "nba-tor-orl-20261227|Collin Murray-Boyles": {
    text: "🦖 Collin Murray Boyles | Year 2\n\n12 PTS | 9 REB | 4 STL | 2 BLK\n\nHe scored all 12 of his points before halftime in Orlando. His defense stayed active after that.",
    ko: "🦖 콜린 머리-보일스 | 2년 차\n\n12점 | 9리바운드 | 4스틸 | 2블록\n\n올랜도 원정에서 전반까지 12점을 모두 넣었다. 그 뒤에도 수비는 계속 살아 있었다.",
    author: "FirstFourNBA",
    handle: "FirstFourNBA",
    url: "https://x.com/FirstFourNBA/status/2137153766218498479",
    at: "2026-12-27T11:48:58Z"
  },

  /* 2026-12-27 디트로이트 115 : 106 시카고 — 아이제아 조 28점·3점 7개, 피스턴스 원정 승 */
  "nba-det-chi-20261227|Isaiah Joe": {
    text: "Isaiah Joe scored 28 points in the Detroit Pistons' win over the Bulls. \"With a lot of the firepower that we have missing right now, he's proven that he can help carry the load. And the way that he does it's not easy,\" J.B. Bickerstaff said.",
    ko: "아이제아 조가 시카고 불스를 꺾은 디트로이트 피스턴스 승리에서 28점을 넣었다. J.B. 비커스태프 감독은 \"지금 우리에게 빠진 공격력이 많은데, 그가 짐을 나눠 지는 걸 해낼 수 있다는 걸 증명했다. 그 방식이 쉽지는 않은데도 말이다\"라고 말했다.",
    author: "nbapresserwire",
    handle: "nbapresserwire",
    url: "https://x.com/nbapresserwire/status/2137226798283038907",
    at: "2026-12-27T16:39:11Z"
  },
  "nba-det-chi-20261227|Caleb Wilson": {
    text: "Caleb Wilson first game post-injury. \n\n8 PTS, 4 REB, 2 AST, 2 BLK, 3/8 FG vs Pistons",
    ko: "케일럽 윌슨, 부상 복귀 후 첫 경기.\n\n피스턴스전 8점, 4리바운드, 2어시스트, 2블록, 야투 3/8",
    author: "BullsTalkOnly",
    handle: "BullsTalkOnly",
    url: "https://x.com/BullsTalkOnly/status/2137257166939857351",
    at: "2026-12-27T18:39:51Z"
  },

  /* 2026-12-27 피닉스 109 : 117 댈러스 — 쿠퍼 플래그 41점·15어시스트, 매버릭스 4Q 역전 */
  "nba-phx-dal-20261227|Cooper Flagg": {
    text: "Cooper Flagg: 41 points, 15 assists, aged 20 years and 5 days. The youngest ever to have 40 and 15 in a game.\n\nThe record was Trae Young's, from a night that went to four overtimes. Flagg didn't need one.\n\nMavs 117-109 Suns.\n\n@dallasmavs",
    ko: "쿠퍼 플래그: 20세 5일의 나이로 41점·15어시스트. 한 경기 40점·15어시스트를 기록한 역대 최연소다.\n\n종전 기록은 4차 연장까지 갔던 밤에 트레이 영이 세운 것이었다. 플래그는 연장이 필요 없었다.\n\n매버릭스 117-109 선즈.\n\n@dallasmavs",
    author: "Ultrafanmedia",
    handle: "Ultrafanmedia",
    url: "https://x.com/Ultrafanmedia/status/2137307657866227952",
    at: "2026-12-27T22:00:29Z"
  },
  "nba-phx-dal-20261227|Ryan Dunn": {
    text: "What a sequence from Ryan Dunn 😤",
    ko: "라이언 던의 멋진 연속 장면 😤",
    author: "PHNX_Suns",
    handle: "PHNX_Suns",
    url: "https://x.com/PHNX_Suns/status/2137020907856228827",
    at: "2026-12-27T03:01:03Z"
  },

  /* 2026-12-27 멤피스 122 : 100 클리퍼스 — 캠 스펜서 20점·11어시스트, 그리즐리스 완승 */
  "nba-mem-lac-20261227|Cam Spencer": {
    text: "Taylor Hendricks scored a career-high 23 points off the bench and Cam Spencer had 20 points and 11 assists as Memphis beat the Clippers 122-100 in LA. #NBA #GrindCity #Grizzlies #Clippers",
    ko: "테일러 헨드릭스가 교체로 나와 커리어 하이 23점을 넣고 캠 스펜서가 20점·11어시스트를 기록하며 멤피스가 LA에서 클리퍼스를 122-100으로 꺾었다. #NBA #GrindCity #Grizzlies #Clippers",
    author: "jake_myhre",
    handle: "jake_myhre",
    url: "https://x.com/jake_myhre/status/2137249406915158268",
    at: "2026-12-27T18:09:01Z"
  },

  /* 2026-12-28 인디애나 102 : 125 덴버 — 제이말 머리 38점·요키치 24점 12어시스트, 너기츠 4연승 */
  "nba-ind-den-20261228|Jamal Murray": {
    text: "Jamal Murray scored 38 points, Nikola Jokic had 24 points and 12 assists as the Nuggets blew past the Pacers 125-102 in Denver on Sunday night.",
    ko: "제이말 머리가 38점을 넣고 니콜라 요키치가 24점·12어시스트를 기록하며, 너기츠가 일요일 밤 덴버에서 페이서스를 125-102로 완파했다.",
    author: "indystar",
    handle: "indystar",
    url: "https://x.com/indystar/status/2137405720559501314",
    at: "2026-12-28T04:30:09Z"
  },
  "nba-ind-den-20261228|Andrew Nembhard": {
    text: "A moment the Nembhard brothers will never forget 🥹\n\nRyan and Andrew shared the court as opponents in an NBA game for the first time ever in tonight's Pacers/Nuggets matchup!",
    ko: "넴바드 형제가 결코 잊지 못할 순간 🥹\n\n라이언과 앤드루가 오늘 페이서스/너기츠전에서 NBA 경기에서 처음으로 적으로서 같은 코트를 누볐다!",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2137391522995695819",
    at: "2026-12-28T03:33:44Z"
  },

  /* 2026-12-28 미네소타 104 : 105 골든스테이트 — 렌데보그 28점·커리 23점, 워리어스 1점차 승 */
  "nba-min-gsw-20261228|Stephen Curry": {
    text: "🏀 SUNDAY’S FINAL SCORES 🏀\n\nYaxel Lendeborg scores 16 of his 28 PTS in the 4Q to lift the @warriors to victory at home!\n\nStephen Curry: 23 PTS, 8 REB, 4 AST, 2 STL, 2 BLK, 5 3PM\nGui Santos: 14 PTS, 10 REB, 2 BLK, 4 3PM",
    ko: "🏀 일요일 최종 스코어 🏀\n\n야셀 렌데보그가 4쿼터에 28점 중 16점을 몰아넣으며 @warriors를 홈 승리로 이끌었다!\n\n스테픈 커리: 23점, 8리바운드, 4어시스트, 2스틸, 2블록, 3점슛 5개\n구이 산투스: 14점, 10리바운드, 2블록, 3점슛 4개",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2137449943921299894",
    at: "2026-12-28T07:25:53Z"
  },
  "nba-min-gsw-20261228|Ayo Dosunmu": {
    text: "Yaxel Lendeborg carries the Warriors to a win and nearly throws it away, as he hits a big clutch 3 to cut the Timberwolves' lead to 1, then a clutch block on LaMelo Ball, then makes two clutch free throws to put the Warriors up 1.\nAyo Dosunmu misses a potential game winner, and Yaxel grabs the rebound and, instead of holding the ball, passes the ball away only to get stolen by Ayo, who misses a potential game-winning heave\n\nSteve Kerr was sweating, and Yaxel apologized to his teammates - \"My bad\".",
    ko: "야셀 렌데보그가 클러치 3점으로 팀버울브스 리드를 1점 차로 좁히고, 라멜로 볼을 클러치 블록한 뒤 클러치 자유투 2개를 성공시키며 워리어스를 승리로 이끄는 듯했지만 하마터면 승리를 날릴 뻔했다.\n에이요 도순무가 잠재적인 게임 위닝샷을 놓쳤고, 렌데보그가 리바운드를 잡고 공을 붙잡고 있지 않고 패스했다가 에이요에게 스틸을 당했는데, 에이요는 잠재적인 게임 위닝 장거리슛을 놓쳤다.\n\n스티브 커 감독은 땀을 흘렸고, 렌데보그는 팀 동료들에게 \"내 잘못\"이라고 사과했다.",
    author: "MrBuckBuckNBA",
    handle: "MrBuckBuckNBA",
    url: "https://x.com/MrBuckBuckNBA/status/2137399332617744466",
    at: "2026-12-28T04:04:46Z"
  },

  /* 2026-12-28 필라델피아 119 : 117 LA 클리퍼스 — 타이리스 맥시 39점·3점 7개, 76ers 2점차 승 */
  "nba-phi-lac-20261228|Tyrese Maxey": {
    text: "Tyrese Maxey goes OFF for 39 POINTS on 15-of-24 shooting to lift the 76ers past the Clippers in a thrilling 119-117 finish! 🔥\n\n#NBAPhilippines #NBAHighlights",
    ko: "타이리스 맥시가 15-24야투로 39점을 터뜨리며 76ers가 119-117의 짜릿한 승부로 클리퍼스를 꺾었다! 🔥\n\n#NBAPhilippines #NBAHighlights",
    author: "NBA_Philippines",
    handle: "NBA_Philippines",
    url: "https://x.com/NBA_Philippines/status/2137410068916420628",
    at: "2026-12-28T04:47:26Z"
  },
  "nba-phi-lac-20261228|Cam Christie": {
    text: "Cam Christie lays the HAMMER!! 💥🔨",
    ko: "캠 크리스티, 내리꽂는 덩크!! 💥🔨",
    author: "LAClippers",
    handle: "LAClippers",
    url: "https://x.com/LAClippers/status/2137376439901311364",
    at: "2026-12-28T02:33:48Z"
  },

  /* 2026-12-28 멤피스 98 : 110 LA 레이커스 — 오스틴 리브스 40점·9어시스트, 레이커스 3Q 36-16 역전 */
  "nba-mem-lal-20261228|Austin Reaves": {
    text: "Ailing Austin Reaves scores 40 as Lakers surge to defeat Grizzlies",
    ko: "몸이 좋지 않은 와중에 오스틴 리브스가 40점을 넣으며, 레이커스가 기세를 올려 그리즐리스를 꺾었다.",
    author: "latimes",
    handle: "latimes",
    url: "https://x.com/latimes/status/2137424586928972124",
    at: "2026-12-28T05:45:07Z"
  },

  /* 2026-12-29 뉴올리언스 95 : 108 토론토 — 이매뉴얼 퀵리 23점·11어시스트, 3Q 19-2 달아난 랩터스에 펠리컨스 8연패 */
  "nba-nop-tor-20261229|Immanuel Quickley": {
    text: "RJ Barrett scored 27 points and Immanuel Quickley added 23 points and 11 assists as Toronto beat New Orleans 108-95 on Monday. It was the Pelicans' eighth straight loss.",
    ko: "RJ 배럿이 27점을 올리고 이매뉴얼 퀵리가 23점·11어시스트를 보태며 토론토가 월요일 뉴올리언스를 108-95로 꺾었다. 펠리컨스는 8연패에 빠졌다.",
    author: "jake_myhre",
    handle: "jake_myhre",
    url: "https://x.com/jake_myhre/status/2137919779402875099",
    at: "2026-12-29T14:32:50Z"
  },
  "nba-nop-tor-20261229|Zion Williamson": {
    text: "Toronto Raptors hold Zion Williamson to merely 12 points to register a dominant 108-95 win",
    ko: "토론토 랩터스가 자이언 윌리엄슨을 고작 12점으로 묶으며 108-95 완승을 거뒀다.",
    author: "AthlonSports",
    handle: "AthlonSports",
    url: "https://x.com/AthlonSports/status/2137777481813741604",
    at: "2026-12-29T05:07:24Z"
  },

  /* 2026-12-29 클리블랜드 120 : 134 보스턴 — 퍼트리처 28점·3점 7개, 4Q 39-27 몰아친 셀틱스 12연승 */
  "nba-cle-bos-20261229|Paul George": {
    text: "Best plus-minus in December:\n\n+152 — Paul George\n+144 — Derrick White\n+112 — Desmond Bane\n+104 — Stephon Castle\n\nThe Celtics are 9-0 when George plays this month.",
    ko: "12월 최다 ±:\n\n+152 — 폴 조지\n+144 — 데릭 화이트\n+112 — 데즈먼드 베인\n+104 — 스테폰 캐슬\n\n셀틱스는 이번 달 조지가 뛴 경기에서 9전 전승이다.",
    author: "statmuse",
    handle: "statmuse",
    url: "https://x.com/statmuse/status/2138042377210339639",
    at: "2026-12-29T22:40:00Z"
  },
  "nba-cle-bos-20261229|Evan Mobley": {
    text: "Evan Mobley -17, Donovan Mitchell -11 the Cleveland Cavaliers will be lucky to be a play in team, all the recent wins against bottom feeders missing their best players. The next stretch of 10 games they’ll be lucky to win 2.",
    ko: "에번 모블리 -17, 도노번 미첼 -11인 클리블랜드 캐벌리어스는 플레이인 팀이나 되는 게 다행일 것이다. 최근 승리는 모두 상대 에이스가 빠진 하위권 팀을 상대로 거둔 것뿐이다. 앞으로 10경기에서는 2승이나 하면 다행일 것이다.",
    author: "ThePh4nt0m_6",
    handle: "ThePh4nt0m_6",
    url: "https://x.com/ThePh4nt0m_6/status/2138020700208468319",
    at: "2026-12-29T21:13:52Z"
  },

  /* 2026-12-29 골든스테이트 107 : 110 피닉스 — 부커 32점·머레이 23점, 2Q 39-21 뒤집은 선즈 */
  "nba-gsw-phx-20261229|Dejounte Murray": {
    text: "Arrivé en provenance de New Orleans début décembre, Dejounte Murray a signé cette nuit son meilleur match sous le maillot des Suns. Le meneur a compilé 23 points, son record de saison, à 10/18 dont 3/6 à 3-pts, 6 passes, 3 interceptions et seulement 2 ballons perdus avec un +/- de +23 en moins de 30 minutes.",
    ko: "12월 초 뉴올리언스에서 넘어온 드존트 머레이가 이번 밤 선즈 유니폼을 입고 최고의 경기를 펼쳤다. 이 가드는 시즌 최다인 23점을 비롯해 야투 10/18(3점 3/6), 6어시스트, 3스틸에 턴오버는 2개만 기록하며 30분 미만 출전에 ± +23을 남겼다.",
    author: "Basket_Infos",
    handle: "Basket_Infos",
    url: "https://x.com/Basket_Infos/status/2137888873686396981",
    at: "2026-12-29T12:30:02Z"
  },
  "nba-gsw-phx-20261229|Yaxel Lendeborg": {
    text: "-Yaxel Lendeborg once again played an absolutely dreadful game on both ends of the floor, and he looks completely unreliable when Curry isn't available, especially on defense. He's been so bad, I am very close to actually being OUT on him - he's been THAT bad",
    ko: "-야셀 렌데보그는 이번에도 공수 양면에서 정말 형편없는 경기를 했다. 특히 커리가 없을 때 수비에서 완전히 믿을 수 없는 선수처럼 보인다. 그는 너무 못해서 내가 그를 정말 포기할 뻔했다 — 그 정도로 심각했다.",
    author: "Sheridanblog",
    handle: "Sheridanblog",
    url: "https://x.com/Sheridanblog/status/2137878756991643966",
    at: "2026-12-29T11:49:50Z"
  },

  /* 2026-12-29 미네소타 113 : 101 덴버 — 맥대니얼스 25점·고버트 17점 20리바운드, 덴버 4연승 끊어 */
  "nba-min-den-20261229|Jaden McDaniels": {
    text: "Jaden McDaniels' 25-point performance last night led the @Timberwolves in scoring for a career-best 7th time this season & tied a career-long 3-game streak with 20+ points.\n\nMcDaniels is averaging career-highs in:\n\nPPG (17.6)\nFG% (52.6)\nRPG (6.4)\nAPG (3.8)\nMPG (34.3)",
    ko: "어젯밤 제이든 맥대니얼스의 25점 활약은 이번 시즌 커리어 최다인 7번째로 @Timberwolves 팀 내 최다 득점이었고, 20점 이상 3경기 연속 기록은 커리어 최장과 타이를 이뤘다.\n\n맥대니얼스는 커리어 최고 기록을 세우는 중이다:\n\n경기당 득점 (17.6)\n야투 성공률 (52.6)\n경기당 리바운드 (6.4)\n경기당 어시스트 (3.8)\n경기당 출전시간 (34.3)",
    author: "Twolves_PR",
    handle: "Twolves_PR",
    url: "https://x.com/Twolves_PR/status/2138015598537801863",
    at: "2026-12-29T20:53:35Z"
  },

  /* 2026-12-30 휴스턴 113 : 131 레이커스 — 돈치치 복귀전 40점·10어시스트, 1Q 36-27 앞선 레이커스 승리 */
  "nba-hou-lal-20261230|Luka Doncic": {
    text: "New story: Luka returned with another 40-point night, but the Lakers had many contributions in Tuesday’s win over Houston",
    ko: "새 기사: 루카는 복귀전에서 또 40득점을 올렸고, 레이커스는 화요일 휴스턴전 승리에서 여러 선수의 활약을 받았다.",
    author: "Dave McMenamin",
    handle: "mcten",
    url: "https://x.com/mcten/status/2138278047342338290",
    at: "2026-12-30T14:16:28Z"
  },

  "nba-hou-lal-20261230|Amen Thompson": {
    text: "Amen Thompson tonight:\n\n15 PTS\n8 REB\n8 AST\n1 STL\n54% FG\n-23 (team-worst)\n\nRockets lose by almost 20 to LA.",
    ko: "오늘 아멘 톰슨:\n\n15득점\n8리바운드\n8어시스트\n1스틸\n야투 54%\n-23 (팀 내 최저)\n\n로키츠는 LA에 20점 가까이 차로 패했다.",
    author: "AmenMuse",
    handle: "_AmenMuse_",
    url: "https://x.com/_AmenMuse_/status/2138182203536257302",
    at: "2026-12-30T07:55:37Z"
  },

  /* 2026-12-30 마이애미 99 : 115 댈러스 — 플래그 39점·11리바운드·10어시스트 트리플더블, 댈러스 5연승 */
  "nba-mia-dal-20261230|Cooper Flagg": {
    text: "In a month where he’s made a habit of making history, Cooper Flagg saved his best for last.\n\nMavericks 115, Heat 99: In a showdown against a top-three team in the East, Flagg took over in all facets, posting 39 points, 11 boards, 10 dimes, 3 blocks and 3 steals – all without committing a single turnover – to power Dallas to its fifth straight dub and 12th in its last 16 games.",
    ko: "역사를 쓰는 게 습관이 된 한 달 동안, 쿠퍼 플래그는 가장 좋은 활약을 마지막에 남겼다.\n\n매버릭스 115, 히트 99: 동부 3위 팀과의 맞대결에서 플래그는 39점·11리바운드·10어시스트·3블록·3스틸을 턴오버 없이 기록하며 전방위로 경기를 장악해 댈러스의 5연승과 최근 16경기 중 12승을 이끌었다.",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2138365611810103550",
    at: "2026-12-30T20:04:25Z"
  },

  "nba-mia-dal-20261230|Giannis Antetokounmpo": {
    text: "Giannis had 12 points and 5 turnovers in Dallas while Cooper Flagg dropped 39. That's twice in three games Giannis has been outplayed by an opposing star, and the Heat can't afford it.",
    ko: "야니스는 댈러스에서 12점·5턴오버에 그친 반면 쿠퍼 플래그는 39점을 넣었다. 최근 3경기 중 두 번이나 야니스가 상대 에이스를 상대로 밀렸는데, 히트는 그럴 여유가 없다.",
    author: "Locked On Heat",
    handle: "LockedOnHeat",
    url: "https://x.com/LockedOnHeat/status/2138310287845458163",
    at: "2026-12-30T16:24:35Z"
  },

  /* 2026-12-30 밀워키 104 : 116 오클라호마시티 — 길저스-알렉산더 40점(17-25)·9어시스트, 썬더 홈 승리 */
  "nba-mil-okc-20261230|Shai Gilgeous-Alexander": {
    text: "Shai Gilgeous-Alexander drops a 40-piece with 9 AST on the side to power OKC to a W ⚡\n\n#NBAPhilippines #NBAHighlights",
    ko: "셰이 길저스-알렉산더가 40득점에 9어시스트를 보태며 OKC를 승리로 이끌었다 ⚡\n\n#NBAPhilippines #NBAHighlights",
    author: "NBA Philippines",
    handle: "NBA_Philippines",
    url: "https://x.com/NBA_Philippines/status/2138141910636417052",
    at: "2026-12-30T05:15:30Z"
  },

  /* 2026-12-30 샌안토니오 123 : 104 멤피스 — 캐슬 19점·8어시스트, 스퍼스 2Q 41-18 몰아치며 승리 */
  "nba-sas-mem-20261230|Stephon Castle": {
    text: "\"The connectedness that we’ve been playing with has definitely been helping us,\" - Stephon Castle\n\nSpurs 123, Grizzlies 104: What they said after the game",
    ko: "\"우리가 함께 플레이하면서 쌓아 온 연결감이 분명히 우리에게 도움이 되고 있습니다.\" — 스테폰 캐슬\n\n스퍼스 123, 그리즐리스 104: 경기 후 인터뷰",
    author: "JeffGSpursZone",
    handle: "JeffGSpursZone",
    url: "https://x.com/JeffGSpursZone/status/2138296572454539453",
    at: "2026-12-30T15:30:05Z"
  },

  "nba-sas-mem-20261230|Cameron Boozer": {
    text: "Welcome to the Wembanyama experience, Cameron Boozer.\n\nThe Memphis rookie went 0-for-4 from the field Tuesday night, with Victor Wembanyama blocking three of his four shot attempts.",
    ko: "웸반야마의 세계에 오신 걸 환영합니다, 캐머런 부저.\n\n멤피스의 루키는 화요일 밤 야투 4개를 모두 놓쳤고, 그중 3개를 빅터 웸반야마가 블록했다.",
    author: "SpursReporter",
    handle: "SpursReporter",
    url: "https://x.com/SpursReporter/status/2138184590585930013",
    at: "2026-12-30T08:05:06Z"
  },

  /* 2026-12-31 휴스턴 105 : 106 골든스테이트 — 포지엠스키 3점 6개·26점, 휴스턴 마지막 슛 놓치며 1점 차 승부 */
  "nba-hou-gsw-20261231|Brandin Podziemski": {
    text: "🏀 WEDNESDAY'S FINAL SCORES 🏀\n\nBrandin Podziemski fills it up from deep as the @warriors win a thriller against Houston!",
    ko: "🏀 수요일 최종 스코어 🏀\n\n브랜딘 포지엠스키가 외곽에서 득점을 쏟아내며 워리어스가 휴스턴과의 접전을 승리로 마쳤다!",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2138517030273990980",
    at: "2026-12-31T06:06:06Z"
  },

  "nba-hou-gsw-20261231|Jabari Smith Jr.": {
    text: "📊 28 PTS for Jabari in the Bay",
    ko: "📊 베이 지역 원정에서 자바리 28득점",
    author: "Houston Rockets",
    handle: "HoustonRockets",
    url: "https://x.com/HoustonRockets/status/2138510216450703678",
    at: "2026-12-31T05:39:01Z"
  },

  /* 2026-12-31 필라델피아 117 : 123 피닉스 — 브리지스 시즌 최다 33점(11-14), 북 36점과 함께 선즈 승리 */
  "nba-phi-phx-20261231|Miles Bridges": {
    text: "🏀 WEDNESDAY'S FINAL SCORES 🏀\n\nMiles Bridges, Devin Booker and the @Suns outduel Tyrese Maxey, Jaylen Brown and the Sixers in a thriller!\n\nBridges: 33 PTS, 11-14 FGM\nBooker: 36 PTS, 6 AST\nBrown: 36 PTS, 14-21 FGM\nMaxey: 34 PTS, 8 AST",
    ko: "🏀 수요일 최종 스코어 🏀\n\n마일스 브리지스와 데빈 북이 이끄는 선즈가 타이리스 맥시·제일런 브라운의 식서스를 접전 끝에 꺾었다!\n\n브리지스: 33득점, 야투 11-14\n북: 36득점, 6어시스트\n브라운: 36득점, 야투 14-21\n맥시: 34득점, 8어시스트",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2138511648482906557",
    at: "2026-12-31T05:44:43Z"
  },

  "nba-phi-phx-20261231|Anfernee Simons": {
    text: "Was fine with Nick Nurse's rotation for about 44 minutes, but did not understand closing with Anfernee Simons. I would have gone Maxey-KCP-Jaylen-Wade-Barlow.",
    ko: "닉 너스 감독의 로테이션은 44분 정도는 괜찮았지만, 경기 마무리에 안퍼니 사이먼스를 쓴 건 이해할 수 없었다. 나라면 맥시-KCP-제일런-웨이드-발로우로 갔을 것이다.",
    author: "Adam Aaronson",
    handle: "SixersAdam",
    url: "https://x.com/SixersAdam/status/2138495075751690571",
    at: "2026-12-31T04:38:52Z"
  },

  /* 2026-12-31 보스턴 115 : 100 시카고 — 프리처드 27점, 셀틱스 13연승·12월 전승 */
  "nba-bos-chi-20261231|Payton Pritchard": {
    text: "🏀 WEDNESDAY'S FINAL SCORES 🏀\n\nJayson Tatum goes off for 18 of his 24 in the 3Q, helping the @celtics win their 13TH STRAIGHT GAME and complete an undefeated December!\n\nPayton Pritchard: 27 PTS, 5 3PM\nPaul George: 25 PTS, 2 STL, 4 3PM",
    ko: "🏀 수요일 최종 스코어 🏀\n\n제이슨 테이텀이 3쿼터에 24점 중 18점을 몰아넣으며 셀틱스의 13연승과 12월 전승을 이끌었다!\n\n페이턴 프리처드: 27득점, 3점 5개\n폴 조지: 25득점, 2스틸, 3점 4개",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2138486003493118028",
    at: "2026-12-31T04:02:49Z"
  },

  "nba-bos-chi-20261231|Caleb Wilson": {
    text: "Rookie Caleb Wilson was 1-for-11 overall and 0-for-7 from 3-point range in the Chicago Bulls’ 115-100 loss to the Boston Celtics on Wednesday.",
    ko: "루키 케일럽 윌슨은 수요일 보스턴 셀틱스에 115-100으로 패한 시카고 불스전에서 야투 1-11, 3점 0-7에 그쳤다.",
    author: "Chicago Tribune",
    handle: "chicagotribune",
    url: "https://x.com/chicagotribune/status/2138705122637008948",
    at: "2026-12-31T18:33:31Z"
  },

  /* 2027-01-01 샌안토니오 115 : 93 샬럿 — 캐슬 28점·14어시스트, 웸반야마 31점·13리바운드 */
  "nba-sas-cha-20270101|Stephon Castle": {
    text: "🏀 THURSDAY’S FINAL SCORES 🏀\n\nVictor Wembanyama records his 19th consecutive game with 25+ PTS, surpassing George Gervin for the longest such streak in @spurs franchise history, as San Antonio wins their 7th straight!\n\nStephon Castle: 28 PTS, 14 AST, 3 STL, 4 3PM\nDevin Vassell: 16 PTS, 6 REB, 3 STL",
    ko: "🏀 목요일 최종 스코어 🏀\n\n빅터 웸반야마가 19경기 연속 25득점 이상을 기록하며 조지 거빈을 넘어 스퍼스 구단 최장 기록을 세웠고, 샌안토니오는 7연승을 달렸다!\n\n스테폰 캐슬: 28득점, 14어시스트, 3스틸, 3점 4개\n데빈 바셀: 16득점, 6리바운드, 3스틸",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2138739521847955783",
    at: "2026-12-31T20:50:12Z"
  },

  "nba-sas-cha-20270101|Naz Reid": {
    text: "Naz Reid small ball center has boosted Charlotte’s scoring but has struggled to slow down San Antonio on the other end. Still, a worthy swing to try and get back in the game and it looked to be working for a moment",
    ko: "스몰볼 센터 나즈 리드는 샬럿의 득점을 끌어올렸지만 반대쪽에서 샌안토니오를 막는 데는 애를 먹었다. 그래도 경기에 다시 들어붙으려는 시도로는 괜찮았고, 잠시 통하는 듯했다.",
    author: "James Plowright",
    handle: "British_Buzz",
    url: "https://x.com/British_Buzz/status/2138731641115926814",
    at: "2026-12-31T20:18:53Z"
  },

  /* 2027-01-01 LA 레이커스 116 : 111 뉴올리언스 — 리브스 33점·종료 22초 전 비하인드백 3점, 돈치치 36점·11어시스트, 레이커스 3연승 */
  "nba-lal-nop-20270101|Austin Reaves": {
    text: "\"See ya in 2027!\"\n\nAustin Reaves (33p, 8a, 2s, 4 threes) went BEHIND-THE-BACK for this CLUTCH triple to seal the @Lakers' New Year's Eve victory 🔥\n\nLos Angeles wins its 3rd straight and improves to 26-8 on the season!",
    ko: "\"2027년에 보자!\"\n\n오스틴 리브스(33득점·8어시스트·2스틸·3점 4개)가 등 뒤로 감아 던진 결정적 3점슛으로 레이커스의 새해 전날 승리를 확정지었다 🔥\n\nLA 레이커스는 3연승을 달리며 시즌 26승 8패가 됐다!",
    author: "NBA",
    handle: "NBA",
    url: "https://x.com/NBA/status/2138851563154325962",
    at: "2027-01-01T04:15:25Z"
  },

  "nba-lal-nop-20270101|Jalen Green": {
    text: "Malgré les 27 PTS, 6 REB et 5 INT de Fears et les 24 PTS de Jalen Green, New Orleans enchaîne une 10e défaite.",
    ko: "펄스의 27득점·6리바운드·5스틸과 제일런 그린의 24득점에도 뉴올리언스는 10연패를 당했다.",
    author: "Basket_Infos",
    handle: "Basket_Infos",
    url: "https://x.com/Basket_Infos/status/2138885994338267568",
    at: "2027-01-01T06:32:14Z"
  },

  /* 2027-01-01 마이애미 109 : 114 오클라호마시티 — 길저스-알렉산더 40점(4Q 14점)·썬더 5연승 */
  "nba-mia-okc-20270101|Shai Gilgeous-Alexander": {
    text: "⚡ Shai Gilgeous-Alexander scored 14 of his 40 in the 4th quarter, his second straight 40-point game, and the Thunder beat the Heat 114-109 for their 5th straight win",
    ko: "⚡ 셰이 길저스-알렉산더가 4쿼터에 40점 중 14점을 몰아넣으며 2경기 연속 40득점을 기록했고, 썬더는 히트를 114-109로 꺾고 5연승을 달렸다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2139029713817325600",
    at: "2027-01-01T16:03:19Z"
  },

  "nba-mia-okc-20270101|Davion Mitchell": {
    text: "Klay Thompson et Davion Mitchell ramènent le Heat à un point, mais SGA trouve le chemin du cercle à 26,1 secondes du buzzer.",
    ko: "클레이 톰프슨과 데이비언 미첼이 히트를 1점 차까지 따라붙게 했지만, SGA가 종료 26.1초 전에 림을 찾으며 흐름을 끊었다.",
    author: "Basket_Infos",
    handle: "Basket_Infos",
    url: "https://x.com/Basket_Infos/status/2138885994338267568",
    at: "2027-01-01T06:32:14Z"
  },

  /* 2027-01-01 뉴욕 102 : 121 피닉스 — 데빈 북 37점·9어시스트, 12월 30득점 이상 11경기 선즈 신기록 */
  "nba-nyk-phx-20270101|Devin Booker": {
    text: "☀️ Devin Booker had 37 PTS and 9 AST in a 121-102 win over the Knicks. It was his 11th game of 30 or more in December, a Suns record for a calendar month that passes the 10 he had in January 2020",
    ko: "☀️ 데빈 북은 닉스를 121-102로 꺾은 경기에서 37득점·9어시스트를 기록했다. 12월에 30득점 이상 경기를 11번 치르며 2020년 1월의 10번을 넘어 선즈의 한 달 기준 최다 기록을 세웠다.",
    author: "NBA Top Shot",
    handle: "NBATopShot",
    url: "https://x.com/NBATopShot/status/2139029713817325600",
    at: "2027-01-01T16:03:19Z"
  },

  "nba-nyk-phx-20270101|Josh Hart": {
    text: "“If Hart is only getting you two rebounds, you have no shot. KAT can't rebound for everybody.”\n\n“What are we gonna act like the Phoenix Suns got Shaquille O'Neal out there?!”\n\n@CPTheFanchise sounds off after the Knicks lose the rebounding battle 48-35 against Phoenix.",
    ko: "“하트가 리바운드를 고작 두 개만 잡아준다면 이길 가망이 없어. KAT가 모두의 리바운드를 대신 잡아줄 수는 없어.”\n\n“피닉스 선즈가 샤킬 오닐이라도 데리고 나온 줄 알아?!”\n\n@CPTheFanchise가 닉스가 피닉스에 리바운드 48-35로 밀린 뒤 작심하고 쓴소리를 쏟아냈다.",
    author: "Knicks Fan TV",
    handle: "KnicksFanTv",
    url: "https://x.com/KnicksFanTv/status/2139041464495796674",
    at: "2027-01-01T16:50:01Z"
  }

};
