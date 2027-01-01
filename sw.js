// Service worker całej strony: zapisuje wszystkie gry na urządzeniu, żeby działały bez internetu.
// Po dodaniu albo zmianie plików dopisz je do FILES i podbij VERSION
// (node tools/check-sw.mjs pokaże, czego brakuje na liście).

const VERSION = "wieczor-gier-v70";
const EXTERNAL = "wieczor-gier-external";

// Słownik gier słownych waży ponad 1 MB i rzadko się zmienia. Ma osobną pamięć i datę w nazwie pliku,
// więc podbicie VERSION nie pobiera go od nowa.
const DICTIONARY_CACHE = "wieczor-gier-slownik";
const DICTIONARY = ["assets/slownik/slowa-20261204.bin", "assets/slownik/popularne-20261204.bin"];

const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "assets/icons/icon.svg",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/css/base.css",
  "assets/css/chat.css",
  "assets/css/game.css",
  "assets/css/home.css",
  "assets/css/room-game.css",
  "assets/css/solo.css",
  "assets/css/team-rounds.css",
  "assets/js/catalog.js",
  "assets/js/chat.js",
  "assets/js/dzwiek.js",
  "assets/js/lobby.js",
  "assets/js/losowe.js",
  "assets/js/qr.js",
  "assets/js/home.js",
  "assets/js/pwa.js",
  "assets/js/room-game.js",
  "assets/js/search.js",
  "assets/js/slownik.js",
  "assets/js/solo.js",
  "assets/js/sync.js",
  "assets/js/team-rounds.js",
  "assets/js/zegar.js",

  // OFERTA WYŁĄCZONA (README, „Oferta quizu na imprezy”)
  // "quiz-na-impreze/",
  // "quiz-na-impreze/index.html",
  // "quiz-na-impreze/oferta.css",
  // "quiz-na-impreze/ustawienia.js",
  // "quiz-na-impreze/zapytanie.js",

  "games/2048/",
  "games/2048/index.html",
  "games/2048/2048.css",
  "games/2048/2048.js",

  "games/kalambury/",
  "games/kalambury/index.html",
  "games/kalambury/kalambury.css",
  "games/kalambury/kalambury.js",
  "games/kalambury/hasla.js",

  "games/kryptonim/",
  "games/kryptonim/index.html",
  "games/kryptonim/kryptonim.css",
  "games/kryptonim/kryptonim.js",
  "games/kryptonim/words.js",

  "games/na-czole/",
  "games/na-czole/index.html",
  "games/na-czole/na-czole.css",
  "games/na-czole/na-czole.js",
  "games/na-czole/hasla.js",

  "games/para-rira-raj/",
  "games/para-rira-raj/index.html",
  "games/para-rira-raj/para-rira-raj.css",
  "games/para-rira-raj/para-rira-raj.js",
  "games/para-rira-raj/hasla.js",
  "games/para-rira-raj/muzyka.js",

  "games/rebajly/",
  "games/rebajly/index.html",
  "games/rebajly/rebajly.css",
  "games/rebajly/rebajly.js",
  "games/rebajly/zasady.js",
  "games/rebajly/scena.js",
  "games/rebajly/rycerz.js",
  "games/rebajly/ruchy.js",
  "games/rebajly/teksty.js",
  "games/rebajly/ikony.js",
  "games/rebajly/dzwieki.js",

  "games/rewolwer/",
  "games/rewolwer/index.html",
  "games/rewolwer/rewolwer.css",
  "games/rewolwer/rewolwer.js",
  "games/rewolwer/hasla.js",

  "games/na-szczyt/",
  "games/na-szczyt/index.html",
  "games/na-szczyt/na-szczyt.css",
  "games/na-szczyt/na-szczyt.js",
  "games/na-szczyt/zasady.js",
  "games/na-szczyt/tresc.js",
  "games/na-szczyt/wspolne.js",
  "games/na-szczyt/ekran.js",
  "games/na-szczyt/telefon.js",
  "games/na-szczyt/gora.js",
  "games/na-szczyt/muzyka.js",
  "games/na-szczyt/zagrywki.js",
  "games/na-szczyt/zadania.js",
  "games/quiz/",
  "games/quiz/index.html",
  "games/quiz/quiz.css",
  "games/quiz/quiz.js",
  "games/quiz/pytania.js",

  "games/kosci-klamcy/",
  "games/kosci-klamcy/index.html",
  "games/kosci-klamcy/kosci-klamcy.css",
  "games/kosci-klamcy/kosci-klamcy.js",
  "games/kosci-klamcy/zasady.js",

  "games/szpieg/",
  "games/szpieg/index.html",
  "games/szpieg/szpieg.css",
  "games/szpieg/szpieg.js",
  "games/szpieg/miejsca.js",
  "games/szpieg/zasady.js",

  "games/saper/",
  "games/saper/index.html",
  "games/saper/saper.css",
  "games/saper/saper.js",

  "games/statki/",
  "games/statki/index.html",
  "games/statki/statki.css",
  "games/statki/statki.js",
  "games/statki/wybuchy.js",
  "games/statki/zasady.js",

  "games/sudoku/",
  "games/sudoku/index.html",
  "games/sudoku/sudoku.css",
  "games/sudoku/engine.js",
  "games/sudoku/sudoku.js",
  "games/sudoku/icon.svg",

  "games/szubienica/",
  "games/szubienica/index.html",
  "games/szubienica/szubienica.css",
  "games/szubienica/szubienica.js",
  "games/szubienica/hasla.js",

  "games/zakazane-slowa/",
  "games/zakazane-slowa/index.html",
  "games/zakazane-slowa/zakazane-slowa.css",
  "games/zakazane-slowa/zakazane-slowa.js",
  "games/zakazane-slowa/karty.js",

  "games/waz/",
  "games/waz/index.html",
  "games/waz/waz.js",

  "games/pietnastka/",
  "games/pietnastka/index.html",
  "games/pietnastka/pietnastka.css",
  "games/pietnastka/pietnastka.js",

  "games/pary/",
  "games/pary/index.html",
  "games/pary/pary.css",
  "games/pary/pary.js",

  "games/cegly/",
  "games/cegly/index.html",
  "games/cegly/cegly.js",

  "games/echo/",
  "games/echo/index.html",
  "games/echo/echo.css",
  "games/echo/echo.js",

  "games/zgas-swiatlo/",
  "games/zgas-swiatlo/index.html",
  "games/zgas-swiatlo/zgas-swiatlo.css",
  "games/zgas-swiatlo/zgas-swiatlo.js",

  "games/hanoi/",
  "games/hanoi/index.html",
  "games/hanoi/hanoi.css",
  "games/hanoi/hanoi.js",

  "games/szyfr/",
  "games/szyfr/index.html",
  "games/szyfr/szyfr.css",
  "games/szyfr/szyfr.js",

  "games/klocki/",
  "games/klocki/index.html",
  "games/klocki/klocki.css",
  "games/klocki/klocki.js",

  "games/ptaszek/",
  "games/ptaszek/index.html",
  "games/ptaszek/ptaszek.js",

  "games/kulki/",
  "games/kulki/index.html",
  "games/kulki/kulki.css",
  "games/kulki/kulki.js",

  "games/samotnik/",
  "games/samotnik/index.html",
  "games/samotnik/samotnik.css",
  "games/samotnik/samotnik.js",

  "games/zalewanie/",
  "games/zalewanie/index.html",
  "games/zalewanie/zalewanie.css",
  "games/zalewanie/zalewanie.js",

  "games/chomiki/",
  "games/chomiki/index.html",
  "games/chomiki/chomiki.css",
  "games/chomiki/chomiki.js",

  "games/wieza/",
  "games/wieza/index.html",
  "games/wieza/wieza.js",

  "games/czworki/",
  "games/czworki/index.html",
  "games/czworki/czworki.css",
  "games/czworki/czworki.js",

  "games/obrazki/",
  "games/obrazki/index.html",
  "games/obrazki/obrazki.css",
  "games/obrazki/obrazki.js",

  "games/pasjans/",
  "games/pasjans/index.html",
  "games/pasjans/pasjans.css",
  "games/pasjans/pasjans.js",

  "games/reversi/",
  "games/reversi/index.html",
  "games/reversi/reversi.css",
  "games/reversi/reversi.js",

  "games/slowko/",
  "games/slowko/index.html",
  "games/slowko/slowko.css",
  "games/slowko/slowko.js",
  "games/slowko/hasla.js",

  "games/labirynt/",
  "games/labirynt/index.html",
  "games/labirynt/labirynt.js",

  "games/zbijak/",
  "games/zbijak/index.html",
  "games/zbijak/zbijak.js",

  "games/rury/",
  "games/rury/index.html",
  "games/rury/rury.js",

  "games/rachmistrz/",
  "games/rachmistrz/index.html",
  "games/rachmistrz/rachmistrz.css",
  "games/rachmistrz/rachmistrz.js",

  "games/magazynier/",
  "games/magazynier/index.html",
  "games/magazynier/magazynier.css",
  "games/magazynier/magazynier.js",

  "games/kalaha/",
  "games/kalaha/index.html",
  "games/kalaha/kalaha.css",
  "games/kalaha/kalaha.js",

  "games/skoczek/",
  "games/skoczek/index.html",
  "games/skoczek/skoczek.css",
  "games/skoczek/skoczek.js",

  "games/kolory/",
  "games/kolory/index.html",
  "games/kolory/kolory.css",
  "games/kolory/kolory.js",

  "games/hop/",
  "games/hop/index.html",
  "games/hop/hop.js",

  "games/piatka/",
  "games/piatka/index.html",
  "games/piatka/piatka.css",
  "games/piatka/piatka.js",

  "games/literowka/",
  "games/literowka/index.html",
  "games/literowka/literowka.css",
  "games/literowka/literowka.js",
  "games/literowka/zasady.js",
  "games/literowka/komputer.js",

  "games/platanina/",
  "games/platanina/index.html",
  "games/platanina/platanina.css",
  "games/platanina/platanina.js",
  "games/platanina/zasady.js",
  "games/platanina/siatka.js",

  "games/ul/",
  "games/ul/index.html",
  "games/ul/ul.css",
  "games/ul/ul.js",
  "games/ul/ule.js",

  "games/bitwa/",
  "games/bitwa/index.html",
  "games/bitwa/bitwa.css",
  "games/bitwa/bitwa.js",
  "games/bitwa/silnik.js",
  "games/bitwa/pokoj.js",
  "games/bitwa/rysowanie.js",
  "games/bitwa/zuk.js",
  "games/bitwa/smierc.js",
  "games/bitwa/dodatki.js",
  "games/bitwa/duch.js",
  "games/bitwa/dzwieki.js",
  "games/bitwa/ikony.js",
  "games/bitwa/kody.js",
  "games/bitwa/liczby.js",
  "games/bitwa/mapy.js",
  "games/bitwa/motywy.js",
  "games/bitwa/przedmioty.js",
  "games/bitwa/spiker.js",
  "games/bitwa/wydarzenia.js",
  "games/nokaut/",
  "games/nokaut/index.html",
  "games/nokaut/nokaut.css",
  "games/nokaut/nokaut.js",
  "games/nokaut/postacie.js",
  "games/nokaut/silnik.js",
  "games/nokaut/komputer.js",
  "games/nokaut/sterowanie.js",
  "games/nokaut/scena.js",
  "games/nokaut/grafika.js",
  "games/nokaut/szkielet.js",
  "games/nokaut/ruchy.js",
  "games/nokaut/figury.js",
  "games/nokaut/areny.js",
  "games/nokaut/dzwieki.js",

  "games/gluchy-rysunek/",
  "games/gluchy-rysunek/index.html",
  "games/gluchy-rysunek/gluchy-rysunek.css",
  "games/gluchy-rysunek/gluchy-rysunek.js",
  "games/gluchy-rysunek/plotno.js",
  "games/gluchy-rysunek/rysunek.js",
  "games/gluchy-rysunek/zasady.js",
  "games/gluchy-rysunek/zdania.js",

  "games/kreski/",
  "games/kreski/index.html",
  "games/kreski/kreski.css",
  "games/kreski/kreski.js",
  "games/kreski/arena.js",
  "games/kreski/symulacja.js",
  "games/kreski/zasady.js",

  "games/na-skali/",
  "games/na-skali/index.html",
  "games/na-skali/na-skali.css",
  "games/na-skali/na-skali.js",
  "games/na-skali/skale.js",
  "games/na-skali/tarcza.js",
  "games/na-skali/zasady.js",

  "games/panstwa-miasta/",
  "games/panstwa-miasta/index.html",
  "games/panstwa-miasta/panstwa-miasta.css",
  "games/panstwa-miasta/panstwa-miasta.js",
  "games/panstwa-miasta/zasady.js",

  "games/pierogarnia/",
  "games/pierogarnia/index.html",
  "games/pierogarnia/pierogarnia.css",
  "games/pierogarnia/pierogarnia.js",
  "games/pierogarnia/przepisy.js",
  "games/pierogarnia/rysunki.js",
  "games/pierogarnia/zasady.js",

  "games/rozbrajanie/",
  "games/rozbrajanie/index.html",
  "games/rozbrajanie/rozbrajanie.css",
  "games/rozbrajanie/rozbrajanie.js",
  "games/rozbrajanie/bomba.js",
  "games/rozbrajanie/dzwieki.js",
  "games/rozbrajanie/instrukcja.js",
  "games/rozbrajanie/moduly.js",
  "games/rozbrajanie/zasady.js",
  "games/rozbrajanie/znaki.js",

  "games/tajne-misje/",
  "games/tajne-misje/index.html",
  "games/tajne-misje/tajne-misje.css",
  "games/tajne-misje/tajne-misje.js",
  "games/tajne-misje/misje.js",
  "games/tajne-misje/zasady.js",
];

// Zewnętrzne pliki, które warto mieć pod ręką offline: czcionka i biblioteka PeerJS.
const EXTERNAL_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net"];

// Pobiera brakujące pliki słownika i usuwa stare. Gdy się nie uda, reszta strony i tak się zapisze,
// a słownik dojdzie przy pierwszym otwarciu gry słownej.
async function saveDictionary() {
  const cache = await caches.open(DICTIONARY_CACHE);
  const wanted = DICTIONARY.map((f) => new URL(f, self.registration.scope).href);
  for (const request of await cache.keys()) if (!wanted.includes(request.url)) await cache.delete(request);
  await Promise.all(wanted.map(async (url) => (await cache.match(url)) || cache.add(url)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(VERSION).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))),
      saveDictionary().catch(() => {}),
    ]).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            // Stare wersje i pamięć dawnego service workera Sudoku.
            .filter((k) => (k.startsWith("wieczor-gier-v") && k !== VERSION) || k.startsWith("sudoku-"))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Strona po pierwszym załadowaniu podaje adresy zewnętrznych plików, które już pobrała
// (zanim service worker zaczął ją obsługiwać).
self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache-external") return;
  const urls = (event.data.urls || []).filter((url) => EXTERNAL_HOSTS.includes(new URL(url).hostname));
  event.waitUntil(
    caches.open(EXTERNAL).then((cache) =>
      Promise.all(
        urls.map(async (url) => {
          if (await cache.match(url)) return;
          // Arkusz czcionek strona ładuje bez CORS, a pliki czcionek i skrypty z CORS.
          const mode = new URL(url).hostname === "fonts.googleapis.com" ? "no-cors" : "cors";
          const response = await fetch(url, { mode }).catch(() => null);
          if (response && (response.ok || response.type === "opaque")) await cache.put(url, response);
        }),
      ),
    ),
  );
});

// Strony HTML: najpierw sieć (świeża wersja), a gdy jej nie ma albo odpowiada zbyt długo, pamięć.
async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  const fromNetwork = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  const timeout = new Promise((resolve) => setTimeout(resolve, 3000));
  try {
    const response = await Promise.race([fromNetwork, timeout]);
    if (response) return response;
  } catch {
    // Brak sieci: sięgamy do pamięci.
  }
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return fromNetwork;
}

// CSS, JS i ikony strony: najpierw pamięć, bez pytania GitHuba przy każdym otwarciu gry.
// Świeże wersje przychodzą razem z nowym VERSION: instalacja nowego service workera
// pobiera wtedy całą listę FILES od nowa.
async function cacheFirstLocal(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

// Czcionki, biblioteki z CDN i słownik mają wersję w adresie, więc nie zmieniają się: najpierw pamięć.
async function cacheFirst(request, name) {
  const cache = await caches.open(name);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === "opaque") cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (EXTERNAL_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(request, EXTERNAL));
    return;
  }
  if (DICTIONARY.some((f) => url.href === new URL(f, self.registration.scope).href)) {
    event.respondWith(cacheFirst(request, DICTIONARY_CACHE));
    return;
  }
  if (url.origin === self.location.origin) {
    // Strony HTML z sieci (mają mały rozmiar, a dzięki temu nowy sw.js szybko się wykrywa),
    // reszta z pamięci, żeby stali gracze prawie nie zużywali transferu GitHub Pages.
    const isPage = request.mode === "navigate" || request.destination === "document";
    event.respondWith(isPage ? networkFirst(request) : cacheFirstLocal(request));
  }
});
