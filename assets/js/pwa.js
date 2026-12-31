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

// Licznik odsłon i zagrań dla właściciela strony. Wysyła tylko nazwę strony i rodzaj zdarzenia, bez ciasteczek
// i identyfikatorów, a serwer (server/src/biuro.js) zapisuje same sumy dzienne.
// Działa tylko pod właściwą domeną, więc testy lokalne niczego nie nabijają.

(() => {
  // Ten sam serwer co SERVER_URL w sync.js. Pusty adres wyłącza licznik.
  const COUNTER_URL = "https://wieczor-gier.rozbieganekobiety.workers.dev/licz";
  const DOMAIN = "wieczor-gier.pl";

  const root = new URL("../../", document.currentScript.src).pathname;
  // „/” to start, „/games/quiz/” to quiz, a „/quiz-na-impreze/” to quiz-na-impreze.
  const path = location.pathname.slice(root.length).replace(/^games\//, "").replace(/(^|\/)(index\.html)?$/, "");
  const page = path || "start";

  window.countEvent = (kind) => {
    if (!COUNTER_URL || location.hostname !== DOMAIN) return;
    // Tekst zamiast application/json: przeglądarka nie musi wtedy pytać serwera o zgodę osobnym zapytaniem.
    navigator.sendBeacon?.(COUNTER_URL, JSON.stringify({ strona: page, co: kind }));
  };
  window.countEvent("wejscie");
})();

// Liczy, w co gra się na tym urządzeniu, żeby ekran wyboru pokazał najczęstsze gry na górze.
// Jest w tym pliku, bo dołącza go każda gra. Dane zostają w localStorage.
// Punkt daje dotknięcie gry (samo wejście i powrót nie), najwyżej jeden na pół godziny,
// więc odświeżenie strony niczego nie nabija. Z czasem punkty tracą wagę (połowę co 30 dni),
// żeby dawne ulubione gry ustępowały tym, w które gra się teraz.

(() => {
  const KEY = "wieczor-gier:grane"; // { slug: { points, last } }, last to czas ostatniego punktu
  const SESSION = 30 * 60 * 1000;
  const HALF_LIFE = 30 * 24 * 60 * 60 * 1000;

  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  }

  const pointsNow = (entry, now) => (entry ? entry.points * 0.5 ** (Math.max(0, now - entry.last) / HALF_LIFE) : 0);

  // Foldery gier, od najczęściej granej.
  window.mostPlayed = () => {
    const now = Date.now();
    const played = load();
    return Object.keys(played).sort((a, b) => pointsNow(played[b], now) - pointsNow(played[a], now));
  };

  const gamesRoot = new URL("../../games/", document.currentScript.src).href;
  const here = location.href.split(/[?#]/)[0];
  if (!here.startsWith(gamesRoot)) return;
  const slug = here.slice(gamesRoot.length).split("/")[0];
  let counted = load()[slug]?.last ?? 0;

  function count(event) {
    const now = Date.now();
    if (Math.abs(now - counted) < SESSION) return;
    if (event.target.closest?.(".topbar")) return; // pasek z powrotem do listy to jeszcze nie gra
    counted = now;
    const played = load();
    played[slug] = { points: pointsNow(played[slug], now) + 1, last: now };
    window.countEvent("gra");
    try {
      localStorage.setItem(KEY, JSON.stringify(played));
    } catch {
      // Tryb prywatny albo brak miejsca: gra działa dalej, tylko bez liczenia.
    }
  }

  // Na window i w fazie przechwytywania, żeby gra nie mogła zatrzymać zdarzenia wcześniej.
  window.addEventListener("pointerdown", count, { capture: true, passive: true });
  window.addEventListener("keydown", count, { capture: true });
})();
