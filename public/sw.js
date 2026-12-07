// 폰 푸시 알림은 2026-12-07 에 없앴다. 이 파일은 예전에 알림을 켠 브라우저에 남은 서비스 워커가
// 새 판으로 바뀌면서 구독을 풀고 스스로 지워지게 하는 용도다 (새로 등록하는 화면은 없다).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    self.registration.pushManager
      .getSubscription()
      .then((sub) => (sub ? sub.unsubscribe() : null))
      .catch(() => null)
      .then(() => self.registration.unregister()),
  );
});
