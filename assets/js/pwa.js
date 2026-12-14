// Rejestruje service worker całej strony (sw.js w katalogu głównym), żeby gry działały offline
// i dało się je zainstalować jako aplikację. Zwykły skrypt, nie moduł: dołącza go każda strona.
// Wynik rejestracji jest w window.pwaReady (Promise z rejestracją albo błędem).
// Prośbę o instalację (Chrome, Edge, Android) odkłada do window.pwaInstallPrompt
// i ogłasza zdarzeniem "pwa-installable", żeby strona mogła pokazać własny przycisk.

(() => {
  window.pwaInstallPrompt = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    // Własny przycisk ma tylko ekran wyboru gry; na pozostałych stronach przeglądarka sama proponuje instalację.
    if (!document.getElementById("install")) return;
    event.preventDefault();
    window.pwaInstallPrompt = event;
    window.dispatchEvent(new Event("pwa-installable"));
  });
  window.addEventListener("appinstalled", () => {
    window.pwaInstallPrompt = null;
    window.dispatchEvent(new Event("pwa-installable"));
  });

  if (location.protocol === "file:" || !("serviceWorker" in navigator)) {
    window.pwaReady = Promise.reject(new Error("unsupported"));
    window.pwaReady.catch(() => {});
    return;
  }

  // Katalog główny strony liczony od adresu tego pliku (assets/js/pwa.js), żeby działało
  // także pod podścieżką, np. na GitHub Pages.
  const root = new URL("../../", document.currentScript.src);

  const isExternal = (url) => /^https:\/\/(fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net)\//.test(url);

  function sendExternal(registration) {
    const urls = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter(isExternal);
    if (urls.length && registration.active) registration.active.postMessage({ type: "cache-external", urls });
  }

  window.pwaReady = navigator.serviceWorker
    .getRegistrations()
    // Dawniej Sudoku miało własny service worker. Wyrejestrowujemy go, żeby nie zasłaniał wspólnego.
    .then((list) => Promise.all(list.filter((r) => r.scope !== root.href).map((r) => r.unregister())))
    .catch(() => {})
    .then(() => navigator.serviceWorker.register(new URL("sw.js", root), { scope: root.href }))
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      sendExternal(registration);
      // PeerJS ładuje się dopiero przy łączeniu urządzeń: dosyłamy go, gdy się pojawi.
      if ("PerformanceObserver" in window) {
        new PerformanceObserver((list) => {
          if (list.getEntries().some((entry) => isExternal(entry.name))) sendExternal(registration);
        }).observe({ type: "resource" });
      }
      return registration;
    });
  window.pwaReady.catch(() => {});
})();
