// Dawny service worker Sudoku. Teraz całą stronę, razem z Sudoku, obsługuje wspólny ../../sw.js.
// Ten plik zostaje tylko po to, żeby telefony, które go zapisały, same go usunęły
// i oddały stronę wspólnemu service workerowi.

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("sudoku-")).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  );
});
