# games

Zestaw gier towarzyskich w przeglądarce: słownych, imprezowych i dedukcyjnych. W część gra się przy jednym ekranie, w inne z telefonem przekazywanym z rąk do rąk.

Strona jest statyczna (HTML, CSS, JavaScript bez kroku budowania), więc działa od razu na GitHub Pages.

## Uruchomienie lokalnie

Moduły JavaScript nie działają przy otwieraniu pliku bezpośrednio z dysku, więc potrzebny jest prosty serwer:

```bash
python3 -m http.server 8000
```

Potem otwórz http://localhost:8000.

## Struktura

```
index.html                  ekran wyboru gry
assets/css/base.css         wspólne style (kolory, czcionka, przyciski)
assets/css/home.css         style ekranu wyboru
assets/css/game.css         wspólne style stron gier (pasek górny, ekran startowy, formularze)
assets/css/team-rounds.css  style gier drużynowych na czas
assets/js/catalog.js        lista gier (nazwa, opis, liczba graczy, status)
assets/js/home.js           renderowanie ekranu wyboru
assets/js/sync.js           wspólny stan gry między urządzeniami (PeerJS)
assets/js/team-rounds.js    silnik gier drużynowych na czas z telefonem w obiegu
games/<slug>/               każda gra we własnym folderze
```

## Gry

- **Kryptonim** – każdy gra na swoim telefonie (sync.js).
- **Szubienica** – jeden ekran, hasło losowe albo własne.
- **Statki** – z komputerem na jednym urządzeniu albo we dwoje przez sync.js. Flota zostaje na telefonie gracza, który sam odpowiada na strzały, a do wspólnego stanu trafia dopiero po końcu gry.
- **Zakazane Słowa**, **Kalambury** i **Na czole** – telefon w obiegu, oparte na team-rounds.js. Na czole używa oceny przechyleniem telefonu (opcja `tilt` silnika).
- **Rewolwer** – jeden ekran dla podpowiadających, drużyny na zmianę dają po jednym skojarzeniu.
- **Sudoku** – łamigłówka dla jednej osoby, działa bez internetu (opis niżej).

Nowa gra na team-rounds.js to tylko talia kart, wygląd karty i przyciski oceny.

## Gra na kilku urządzeniach

`assets/js/sync.js` łączy urządzenia, które otworzyły tę samą grę z tym samym kodem. Nie ma własnego serwera:

- Pierwsze urządzenie zostaje gospodarzem i trzyma stan gry. Pozostałe wysyłają mu ruchy i dostają z powrotem aktualny stan.
- Gdy gospodarz zniknie (zamknięta karta, uśpiony telefon), pozostałe urządzenia w ciągu kilku sekund wybierają nowego i grają dalej.
- Połączenie zestawia darmowy publiczny serwer PeerJS, a ruchy idą już bezpośrednio między urządzeniami (WebRTC). W niektórych sieciach, np. firmowych, połączenie może się nie udać. Wtedy gra działa dalej na jednym urządzeniu.

Gra podaje funkcję `reduce(stan, akcja)`, która jest jedynym miejscem zmiany stanu, i rysuje ekran w `onChange`. Przykład użycia jest w `games/kryptonim/kryptonim.js`.

## Dodawanie gry

1. Utwórz `games/<slug>/index.html`.
2. W `assets/js/catalog.js` zmień `status` tej gry na `"ready"`. Od tego momentu kafelek na ekranie wyboru staje się linkiem.

## Publikacja na GitHub Pages

W ustawieniach repozytorium: **Settings → Pages → Deploy from a branch**, gałąź `main`, folder `/ (root)`.

## Uwaga prawna

Gry są inspirowane klasycznymi grami towarzyskimi i nie są powiązane z żadnym wydawcą. Projekt używa własnych nazw, grafik, list słów i opisów zasad.

## Sudoku offline

`games/sudoku/` działa bez internetu na dwa sposoby:

- **Ze strony.** Przy pierwszej wizycie service worker (`sw.js`) zapisuje pliki gry i czcionkę na urządzeniu. Potem gra otwiera się także bez sieci, a na telefonie można ją dodać do ekranu głównego jako osobną aplikację (`manifest.webmanifest`). Po zmianie plików gry podbij `VERSION` w `sw.js`.
- **Z dysku.** Gra używa zwykłych skryptów zamiast modułów, więc wystarczy skopiować folder `games/sudoku/` razem z `assets/css/` i otworzyć `index.html` bez serwera.

Plansze generuje `engine.js` na urządzeniu: każda ma dokładnie jedno rozwiązanie, a poziom wynika z technik potrzebnych do jej rozwiązania (łatwy i średni: same pojedynki, trudny: pary, trójki i zablokowani kandydaci, ekspert: więcej niż to). Postęp, statystyki i ustawienia zostają w `localStorage`.
