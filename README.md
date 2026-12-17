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
manifest.webmanifest        opis aplikacji do instalacji (nazwa, ikony, kolory)
sw.js                       service worker: zapisuje stronę na urządzeniu do gry offline
assets/icons/               ikony aplikacji
assets/css/base.css         wspólne style (kolory, czcionka, przyciski)
assets/css/home.css         style ekranu wyboru
assets/css/game.css         wspólne style stron gier (pasek górny, ekran startowy, formularze)
assets/css/team-rounds.css  style gier drużynowych na czas
assets/css/solo.css         wspólne style prostych gier jednoosobowych (wyniki, plansza, nakładka końca gry)
assets/js/catalog.js        lista gier (nazwa, opis, liczba graczy, status)
assets/js/home.js           renderowanie ekranu wyboru
assets/js/pwa.js            rejestracja service workera, dołączana do każdej strony
assets/js/sync.js           wspólny stan gry między urządzeniami (PeerJS)
assets/js/team-rounds.js    silnik gier drużynowych na czas z telefonem w obiegu
assets/js/solo.js           pomocniki gier jednoosobowych (window.Solo): zapis, rekordy, płótno, przesunięcia palcem
games/<slug>/               każda gra we własnym folderze
tools/check-sw.mjs          sprawdza, czy sw.js zna wszystkie pliki strony
```

## Gry

- **Kryptonim** – każdy gra na swoim telefonie (sync.js).
- **Szubienica** – jeden ekran, hasło losowe albo własne.
- **Statki** – z komputerem na jednym urządzeniu albo we dwoje przez sync.js. Flota zostaje na telefonie gracza, który sam odpowiada na strzały, a do wspólnego stanu trafia dopiero po końcu gry.
- **Zakazane Słowa**, **Kalambury** i **Na czole** – telefon w obiegu, oparte na team-rounds.js. Na czole używa oceny przechyleniem telefonu (opcja `tilt` silnika).
- **Rewolwer** – jeden ekran dla podpowiadających, drużyny na zmianę dają po jednym skojarzeniu.
- **Sudoku** – łamigłówka dla jednej osoby, działa bez internetu (opis niżej).
- **Saper** – łamigłówka dla jednej osoby na trzy poziomy, flagi stawia się przytrzymaniem palca. Pierwsze odkryte pole jest zawsze bezpieczne, rekordy zostają w `localStorage`.
- **2048** – łamigłówka dla jednej osoby, sterowanie przesunięciem palca albo strzałkami, z cofnięciem jednego ruchu. Stan gry i rekord zapisują się w `localStorage`.

Gry jednoosobowe na telefon (każda działa bez internetu, rekordy i postęp zostają w `localStorage`):

- **Łamigłówki:** Piętnastka, Pary, Zgaś światło, Wieże Hanoi, Szyfr, Kulki, Samotnik, Zalewanie, Obrazki logiczne, Labirynt, Zbijak, Rury, Magazynier, Skoczek.
- **Zręcznościowe:** Wąż, Cegły, Echo, Klocki, Ptaszek, Chomiki, Wieża, Rachmistrz, Kolory, Hop.
- **Planszowe z komputerem:** Czwórki, Reversi, Kalaha, Piątka, oraz Pasjans.
- **Słowne:** Słówko (zgadywanie polskiego słowa z pięciu liter).

Korzystają ze wspólnych `assets/css/solo.css` i `assets/js/solo.js`, każda ma własny folder w `games/`.

Nowa gra na team-rounds.js to tylko talia kart, wygląd karty i przyciski oceny.

## Gra na kilku urządzeniach

`assets/js/sync.js` łączy urządzenia, które otworzyły tę samą grę z tym samym kodem. Nie ma własnego serwera:

- Pierwsze urządzenie zostaje gospodarzem i trzyma stan gry. Pozostałe wysyłają mu ruchy i dostają z powrotem aktualny stan.
- Gdy gospodarz zniknie (zamknięta karta, uśpiony telefon), pozostałe urządzenia w ciągu kilku sekund wybierają nowego i grają dalej.
- Połączenie zestawia darmowy publiczny serwer PeerJS, a ruchy idą już bezpośrednio między urządzeniami (WebRTC). Gdy bezpośrednie połączenie się nie uda (częste nawet w jednym domowym Wi-Fi), ruch idzie przez serwer TURN. Darmowy TURN PeerJS bywa niedostępny, dlatego w `TURN_SERVERS` w `sync.js` można wpisać własny (np. darmowe konto Metered). Jeśli połączenia nie ma, gracz po ok. 20 s widzi komunikat o błędzie, a gra dalej próbuje w tle.

Gra podaje funkcję `reduce(stan, akcja)`, która jest jedynym miejscem zmiany stanu, i rysuje ekran w `onChange`. Przykład użycia jest w `games/kryptonim/kryptonim.js`.

## Dodawanie gry

1. Utwórz `games/<slug>/index.html`. Skopiuj nagłówek `<head>` z innej gry (manifest, ikony) i dołącz `../../assets/js/pwa.js`.
2. W `assets/js/catalog.js` zmień `status` tej gry na `"ready"`. Od tego momentu kafelek na ekranie wyboru staje się linkiem.
3. Dopisz pliki gry do `FILES` w `sw.js` i podbij `VERSION`. `node tools/check-sw.mjs` pokaże, czego brakuje.

## Publikacja na GitHub Pages

W ustawieniach repozytorium: **Settings → Pages → Deploy from a branch**, gałąź `main`, folder `/ (root)`.

## Uwaga prawna

Gry są inspirowane klasycznymi grami towarzyskimi i nie są powiązane z żadnym wydawcą. Projekt używa własnych nazw, grafik, list słów i opisów zasad.

## Aplikacja i gra bez internetu

Cała strona jest aplikacją PWA: na telefonie i komputerze można ją dodać do ekranu głównego jako „Wieczór Gier” z własną ikoną.

- **Instalacja.** W Chrome, Edge i na Androidzie ekran wyboru gry pokazuje przycisk „Zainstaluj”. Na iPhonie i iPadzie zamiast niego jest wskazówka: Udostępnij, potem „Do ekranu początkowego”.
- **Offline.** Przy pierwszej wizycie service worker (`sw.js`) zapisuje na urządzeniu wszystkie gry, czcionkę, a po pierwszym połączeniu urządzeń także bibliotekę PeerJS. Potem każda gra otwiera się bez sieci. Gry dla kilku telefonów (Kryptonim, Statki we dwoje) potrzebują jednak internetu do połączenia urządzeń; bez niego działają na jednym.
- **Aktualizacje i ruch.** Strony HTML service worker pobiera najpierw z sieci, a CSS, JS i ikony od razu z pamięci urządzenia, więc stali gracze prawie nie zużywają transferu GitHub Pages. Nowe wersje tych plików trafiają na urządzenia dopiero po zmianie `VERSION`, dlatego **po każdej zmianie CSS albo JS podbij `VERSION` w `sw.js`** (inaczej gracze zostaną przy starych plikach). Nowe pliki dopisz też do `FILES`.

Każda strona, także strona gry, wskazuje ten sam manifest, więc skądkolwiek zainstalujesz, dostajesz całą aplikację ze wszystkimi grami. Dawny `games/sudoku/sw.js` tylko usuwa się z urządzeń, które go zapisały; teraz Sudoku obsługuje wspólny `sw.js`.

### Sudoku

Sudoku da się też uruchomić z dysku: używa zwykłych skryptów zamiast modułów, więc wystarczy skopiować folder `games/sudoku/` razem z `assets/css/` i otworzyć `index.html` bez serwera.

Plansze generuje `engine.js` na urządzeniu: każda ma dokładnie jedno rozwiązanie, a poziom wynika z technik potrzebnych do jej rozwiązania (łatwy i średni: same pojedynki, trudny: pary, trójki i zablokowani kandydaci, ekspert: więcej niż to). Postęp, statystyki i ustawienia zostają w `localStorage`.
