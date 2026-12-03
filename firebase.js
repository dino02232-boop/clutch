(function () {
  if (!window.firebase || !window.CLUTCH_FIREBASE_CONFIG) return;
  if (!firebase.apps.length) firebase.initializeApp(window.CLUTCH_FIREBASE_CONFIG);
  window.clutchAuth = firebase.auth();
  window.clutchDb = firebase.firestore();
  /* 로그인 유지 — 새로고침·재방문(아이폰 사파리 포함)에도 로그인이 남도록 저장 위치를
     브라우저 로컬(localStorage)로 명시한다. 브라우저가 저장소를 막아 실패해도 로그인 자체는
     그대로 진행한다(그래서 catch 로 삼킨다). auth.js 는 이 약속이 끝난 뒤 리다이렉트 결과를
     받아, 세션이 저장되는 중에 결과를 읽어 풀리는 일이 없게 한다. */
  try {
    var Persist = (firebase.auth.Auth && firebase.auth.Auth.Persistence) || {};
    window.clutchAuthReady = window.clutchAuth
      .setPersistence(Persist.LOCAL || 'local')
      .catch(function () { /* 저장소 차단·이전 세션 — 세션 저장 없이 계속한다 */ });
  } catch (e) {
    window.clutchAuthReady = Promise.resolve();
  }
})();
