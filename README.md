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
assets/js/catalog.js        lista gier (nazwa, opis, słowa kluczowe, liczba graczy, status)
assets/js/home.js           renderowanie ekranu wyboru: skróty na górze, pole szukania i filtry
assets/js/search.js         wyszukiwarka gier (opis niżej)
assets/js/pwa.js            rejestracja service workera i liczenie, w co się gra, dołączane do każdej strony
assets/js/sync.js           wspólny stan gry między urządzeniami (serwer pokojów, zapasowo PeerJS)
assets/js/lobby.js          lista otwartych pokoi, zakładanie pokoju z hasłem lub bez, formularz hasła
assets/js/qr.js             kod QR rysowany na urządzeniu; zaproszenie do pokoju z kodem jest w lobby.js (qrTile, qrButton)
assets/js/chat.js           czat w pokoju gry na kilku telefonach (Bitwa, Statki, Rębajły)
assets/css/chat.css         wygląd czatu
assets/js/team-rounds.js    silnik gier drużynowych na czas z telefonem w obiegu
assets/js/room-game.js      gry w pokoju albo na jednym urządzeniu: ekran startowy, dołączanie, udostępnianie, zegar etapów (Literówka, Plątanina, Rębajły, Państwa-miasta, Na skali, Tajne misje, Rozbrajanie, Pierogarnia, Kreski, Głuchy rysunek)
assets/js/dzwiek.js         odblokowanie dźwięku dotknięciem, powrót po przerwie i wyciszenie (Bitwa, Rębajły, Nokaut, Rozbrajanie, Na szczyt)
assets/js/zegar.js          zegar etapu gry w pokoju: czyste funkcje, bez ekranu
assets/js/losowe.js         losowanie, także z ziarna, z którego każdy telefon liczy to samo
assets/js/slownik.js        słownik gier słownych: czy słowo istnieje, przeszukiwanie litera po literze
assets/slownik/             spakowany słownik (opis niżej)
assets/css/room-game.css    style gier na room-game.js
assets/js/solo.js           pomocniki gier jednoosobowych (window.Solo): zapis, rekordy, płótno, przesunięcia palcem
assets/podglad/             obrazki podglądu linków, po jednym na grę (tools/podglad.mjs)
games/<slug>/               każda gra we własnym folderze
quiz-na-impreze/            wyłączona oferta quizu na wesele, panieński i integrację (opis niżej)
sitemap.xml, robots.txt     dla wyszukiwarek (sitemap.xml tworzy tools/strony.mjs)
tools/check-sw.mjs          sprawdza, czy sw.js zna wszystkie pliki strony
tools/check-search.mjs      sprawdza, czy wyszukiwarka trafia we właściwe gry
tools/check-na-szczyt.mjs    sprawdza zasady i treść wyzwań gry Na szczyt
tools/check-<slug>.mjs      to samo dla gier: panstwa-miasta, na-skali, tajne-misje, rozbrajanie, pierogarnia, kreski, gluchy-rysunek, bitwa
tools/testy.mjs             wspólne dla tych skryptów: uruchamianie testów i pokój bez sieci
tools/strony.mjs            wpisuje do HTML podgląd linku, opisy gier i listę gier, tworzy sitemap.xml
tools/opisy.mjs             treść opisów gier i tytuły stron dla wyszukiwarek
tools/podglad.mjs           rysuje obrazki podglądu linków
tools/slownik.mjs           buduje słownik z listy słów SJP.PL
tools/ule.mjs               wybiera plansze do Ula
server/                     serwer pokojów gry i licznik odsłon (Cloudflare Workers), nie jest częścią strony
```

## Gry

- **Kryptonim** – każdy gra na swoim telefonie (sync.js).
- **Szubienica** – jeden ekran, hasło losowe albo własne.
- **Literówka** – układanie słów na planszy 15×15, z komputerem (trzy poziomy, bez internetu) albo do czterech osób przez sync.js. Zasady, płytki i układ premii są w `games/literowka/zasady.js`, gracz komputerowy w `komputer.js`: przegląda wszystkie dozwolone ruchy, a poziom decyduje, które słowa zna i jak mocno gra. Próbne ułożenie widzi tylko telefon gracza. Litery graczy są we wspólnym stanie, a ekran ukrywa cudze tak jak w Kościach kłamcy.
- **Plątanina** – szukanie słów w siatce liter na czas, samemu albo w kilka osób przez sync.js. Siatkę losuje telefon, który zaczyna rundę, i sprawdza, czy jest na niej dość popularnych słów (`siatka.js`). Słowa znalezione przez kilka osób nie dają punktów, a po rundzie widać te, których nikt nie znalazł.
- **Ul** – słowa z siedmiu liter z obowiązkową literą w środku, dla jednej osoby. Plansze są w `games/ul/ule.js` (tworzy je `tools/ule.mjs`), ranga zależy od punktów za popularne słowa.
- **Bitwa** – turowa artyleria dla dwóch, trzech albo czterech osób, na kilku telefonach (sync.js) albo na jednym urządzeniu: każda osoba ma swoją drużynę (we dwoje po cztery żuki, w trzy i cztery osoby po trzy), siedem map, niszczony teren, wiatr, woda, skrzynki i czat. Skład ustala się w poczekalni przed partią (`pokoj.js`), a kto przyjdzie później, ogląda. Zasady, bronie i fizyka są w `games/bitwa/silnik.js`, bez rysowania ekranu, kształty map w `mapy.js`, a ich barwy i tło w `motywy.js`. Ekran rysuje `rysowanie.js`, samego żuka `zuk.js`, a sceny śmierci `smierc.js` (co się w nich dzieje i jak długo trwają, liczy silnik: `DEATHS`, `DYING`, `SCRIPT`, a w wodzie `SINKING` i `SINK_SCRIPT`). Przez sieć idzie tylko sterowanie gracza, który ma turę, z numerem kroku symulacji, a pozostałe telefony liczą z niego to samo, dlatego w silniku i w mapach nie wolno używać `Math.sin`, `Math.random` ani zegara (są zamienniki w `liczby.js`). Po zmianie map, broni, fizyki albo kodów podbij `RULES` w `pokoj.js`: jeśli jeden z telefonów ma jeszcze starą wersję z pamięci, partia jest tylko we dwoje, na pierwszej mapie i z pierwszym zestawem broni, bez kodów. Magiczne kody (np. KOMAR: każdy cios zabiera 1 punkt życia) wpisuje się na początku tury. Ich lista jest w `games/bitwa/kody.js`, a działanie w `castCode` w silniku. Kod idzie przez sieć razem ze sterowaniem tury. Beczki i trampoliny są w `przedmioty.js`, wydarzenia i finały map w `wydarzenia.js`, a tura ducha (w trzy i cztery osoby, dla drużyny bez żuków) w `duch.js`: też bez rysowania i z tymi samymi ograniczeniami co silnik. Ich rysunki są w `dodatki.js`. Wydarzenie jest zapowiadane turę wcześniej (`soon` w stanie) i rozgrywa się na koniec tury albo trwa kolejkę. Silnik zgłasza zawołania spikera przez `call`, a napisy, sygnały i czytanie na głos (polski głos z telefonu, jeśli jest) są w `spiker.js`. Śpiącego ducha pozostałe telefony pomijają same. Po zmianie zasad uruchom `node tools/check-bitwa.mjs`: rozgrywa losowe partie na wszystkich mapach i sprawdza, czy każda tura się kończy i czy dwa telefony liczą to samo. Cięcie nożem i lot głowy liczy silnik (`stepCut`, `stepHead`), a krew jest tylko na ekranie. Po turze wysyłany jest cały stan, więc ewentualna różnica nie przenosi się dalej.
- **Rębajły** – pojedynek dwóch rycerzy na pomoście, na dwóch telefonach (room-game.js) albo na jednym urządzeniu. Obie osoby planują w tajemnicy po trzy ruchy, a potem ruchy wykonują się jednocześnie. Odcięte kończyny zmieniają to, co rycerz potrafi. Zasady są w `games/rebajly/zasady.js`, bez rysowania ekranu. Turę rozstrzyga telefon gospodarza i wysyła jej gotowy przebieg (`last` w stanie), a scena (`scena.js`, z rycerzami z `rycerz.js` i pozami z `ruchy.js`) tylko go odtwarza. Plan przeciwnika jest we wspólnym stanie, a ekran go nie pokazuje, tak jak w Kościach kłamcy. Odzywki i napisy są w `teksty.js`, a imiona graczy nie są w nich odmieniane.
- **Nokaut** – bijatyka 3D dla jednej osoby (turniej, walka z komputerem, trening) albo dwóch na jednym urządzeniu. Sześć postaci z własnymi listami ciosów jest w `games/nokaut/postacie.js`: czasy, zasięg i obrażenia można tam zmieniać bez ruszania reszty. Zasady liczy `silnik.js`, krok po kroku (60 na sekundę) i bez rysowania. Te same klawisze dają zawsze tę samą walkę, więc nie wolno tam używać `Math.random`, `Math.sin` ani zegara. Obraz to mały silnik na WebGL 2 bez bibliotek (`grafika.js`): wszystko składa się z zaokrąglonych klocków. Animacje w `ruchy.js` to pozy (gdzie są dłonie, stopy i biodra), a łokcie i kolana wylicza `szkielet.js`. Wygląd postaci jest w `figury.js`, areny w `areny.js`, kamera i efekty w `scena.js`. Gracz komputerowy (`komputer.js`) wciska te same przyciski co człowiek, tylko z opóźnieniem zależnym od poziomu.
- **Statki** – z komputerem na jednym urządzeniu albo we dwoje przez sync.js. Flota zostaje na telefonie gracza, który sam odpowiada na strzały, a do wspólnego stanu trafia dopiero po końcu gry. We dwoje można do siebie pisać na czacie, a rozmowa przechodzi na rewanż. Pocisk, plusk i wybuchy rysuje `games/statki/wybuchy.js` na płótnie nad planszą. Wynik strzału widać dopiero, gdy pocisk doleci (`shownState` w `statki.js`), a przy ograniczonych animacjach w systemie od razu.
- **Zakazane Słowa**, **Kalambury** i **Na czole** – telefon w obiegu, oparte na team-rounds.js. Na czole używa oceny przechyleniem telefonu (opcja `tilt` silnika). Silnik zapamiętuje w `localStorage` pokazane hasła, także między grami, i losuje je ponownie dopiero po przejściu całej talii. Hasła do Zakazanych Słów są w `games/zakazane-slowa/karty.js`, po jednym w linii.
- **Para Rira Raj** – czytanie hasła z ruchu warg, telefon w obiegu, też na team-rounds.js. Muzyka leci z telefonu do słuchawek zgadującego (opcja `music` silnika). Utwory układa na urządzeniu `games/para-rira-raj/muzyka.js` przez Web Audio, więc nie ma plików dźwiękowych. Hasła są w `games/para-rira-raj/hasla.js`, każde ma co najmniej pięć słów.
- **Rewolwer** – jeden ekran dla podpowiadających, drużyny na zmianę dają po jednym skojarzeniu.
- **Quiz** – każdy odpowiada na swoim telefonie (sync.js). Pytania ABCD z bazy w `games/quiz/pytania.js` (ponad 1100 pytań w dziesięciu kategoriach, na trzech poziomach trudności), punkty za trafienie i szybkość. Nowe pytania dopisuj na końcu kategorii, bo gra pamięta zadane pytania po ich numerze na liście. Gracze mogą przed grą dopisać własne pytania. Czas odpowiedzi mierzy zegar gospodarza pokoju.
- **Na szczyt** – quiz imprezowy na 2–8 telefonów i jeden wspólny ekran (sync.js). Ekran (telewizor, laptop) jest osobną rolą: pokazuje pytania i wyniki, nie gra, a bez niego partia stoi. Partia ma 12 rund: dziewięć pytań z głosowaniem na kategorię i zagrywkami, dwa wyzwania i finał, czyli wspinaczkę na górę. Zasady są w `games/na-szczyt/zasady.js`, bez rysowania ekranu, widoki w `ekran.js` i `telefon.js`, przeszkody w `zagrywki.js`, wyzwania w `zadania.js`, a ich treść w `tresc.js`. Muzykę i dźwięki układa na ekranie `muzyka.js` przez Web Audio, bez plików dźwiękowych, a telefony milczą. Czas etapów jest w `TIMES` w zasadach. Pytania ABCD gra bierze z `games/quiz/pytania.js`, więc nowe pytania w Quizie trafiają też tutaj. Przeszkody i wyzwania liczy telefon gracza, a przez sieć idzie tylko odpowiedź i zbiorczy postęp. Serwer nie mówi, które urządzenie się rozłączyło, dlatego ekran co 2,5 s daje znak gospodarzowi, a po 7 s ciszy zegar staje. Odpowiedzi są we wspólnym stanie, a ekran pokazuje je dopiero przy rozwiązaniu. Po zmianie zasad albo treści uruchom `node tools/check-na-szczyt.mjs`.
- **Państwa-miasta** – litera, od pięciu do ośmiu kategorii i czas, każdy na swoim telefonie (room-game.js, z zegarem). Zasady i punkty są w `games/panstwa-miasta/zasady.js`. Porównywanie odpowiedzi pomija wielkość liter, polskie znaki i myślniki, a „Łódź” pasuje i do Ł, i do L. Odpowiedzi trafiają do wspólnego stanu w trakcie pisania, a ekran pokazuje je dopiero po rundzie. Sprawdza: `node tools/check-panstwa-miasta.mjs`.
- **Na skali** – dwie drużyny, jedno hasło i ukryty punkt na skali. Skale są w `games/na-skali/skale.js`, tarcza w `tarcza.js`. Przeciąganą wskazówkę telefon wysyła kilka razy na sekundę, a u siebie pokazuje ją od razu. Sprawdza: `node tools/check-na-skali.mjs`.
- **Tajne misje** – gra w tle na cały wieczór: cel, misja i czterocyfrowy kod, który złapana osoba podaje na głos. Misje są w `games/tajne-misje/misje.js`. Pokój bez nikogo zapomina stan po kilku godzinach, dlatego stan ma numer (`rev`), a telefon z nowszą kopią odsyła ją do pokoju. Można też wrócić z innego telefonu, wpisując swój kod. Sprawdza: `node tools/check-tajne-misje.mjs`.
- **Rozbrajanie** – saper widzi bombę, reszta różne strony instrukcji. Bomba, instrukcja i rozwiązania wynikają z jednego ziarna (`games/rozbrajanie/bomba.js`), więc we wspólnym stanie jest tylko ono i postęp. Moduły rysuje `moduly.js`, strony instrukcji `instrukcja.js`, a dźwięki układa `dzwieki.js`. Gdy telefon sapera zniknie, zegar staje. Po zmianie generatora uruchom `node tools/check-rozbrajanie.mjs`: rozwiązuje tysiące bomb samą instrukcją i sprawdza, czy wynik jest jednoznaczny.
- **Pierogarnia** – zbieranie składników i kupowanie przepisów, 2–4 osoby. Przepisy i goście są w `games/pierogarnia/przepisy.js`, zasady w `zasady.js`, rysunki dań w `rysunki.js`. Stosy i zeszyty są we wspólnym stanie, a ekran pokazuje tylko własny zeszyt. `node tools/check-pierogarnia.mjs` rozgrywa też tysiące losowych partii.
- **Kreski** – zręcznościowa na 2–8 osób: arena na wspólnym ekranie, telefony jako pady, albo do czterech osób na jednej klawiaturze bez internetu. Ruch, przerwy i zderzenia liczy `games/kreski/symulacja.js`, bez rysowania i bez sieci, 60 kroków na sekundę. Robi to tylko ekran i dlatego musi być gospodarzem pokoju: skręt telefonu trafia prosto do symulacji i nic nie jest rozsyłane, a do wspólnego stanu idzie dopiero to, kto odpadł. Ekran, który wrócił po zerwaniu połączenia, odbiera rolę gospodarza (`takeHost`), a przerwana runda zaczyna się od nowa z tymi samymi punktami. W poczekalni telefon mierzy opóźnienie sterowania. Sprawdza: `node tools/check-kreski.mjs`.
- **Głuchy rysunek** – zdanie, rysunek, opis, rysunek… dla 4–10 osób. Przydział łańcuchów jest w `games/gluchy-rysunek/zasady.js` (`shift`), zdania startowe w `zdania.js`. Rysunek to lista kresek (`rysunek.js`), a nie obrazek. Leży w schowku pokoju (opis niżej), a we wspólnym stanie jest tylko jego klucz, bo wszystkie rysunki nie zmieściłyby się w jednej wiadomości. Przez zapasowe PeerJS schowka nie ma, więc gra mówi wtedy, że potrzebuje serwera. Sprawdza: `node tools/check-gluchy-rysunek.mjs`.
- **Kości kłamcy** – licytacja i blef na kości, każdy na swoim telefonie (sync.js), od dwóch osób. Zasady są w `games/kosci-klamcy/zasady.js`, bez rysowania ekranu. Kości rzuca telefon gospodarza i są we wspólnym stanie, a każdy ekran pokazuje tylko kości swojego gracza. Dzięki temu uśpiony telefon nie blokuje rundy, ale ktoś z narzędziami programisty mógłby podejrzeć cudze.
- **Szpieg** – każdy na swoim telefonie (sync.js), od trzech graczy. Prowadzący jest nieobowiązkową rolą z poczekalni: nie gra, zna miejsce i szpiega, wybiera miejsce, wyświetla pytania wszystkim, steruje czasem i rozstrzyga remisy. Bez niego rundą steruje każdy. Miejsca, role i pytania pomocnicze są w `games/szpieg/miejsca.js`, zasady w `games/szpieg/zasady.js`. Miejsce i szpieg są we wspólnym stanie, a ekran ukrywa je tak jak w Kościach kłamcy.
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

## Skróty na ekranie wyboru

**Najczęściej grane** to do sześciu gier, w które najczęściej gra się na danym urządzeniu. Liczy je `assets/js/pwa.js`, więc nowa gra nie wymaga niczego poza dołączeniem tego pliku i paskiem z klasą `topbar`. Punkt daje pierwsze dotknięcie gry (najwyżej jeden na pół godziny), a punkty tracą połowę wagi co 30 dni. Dane są tylko w `localStorage`, pod kluczem `wieczor-gier:grane`.

**Najnowsze gry** to gry z najpóźniejszą datą `added` w `assets/js/catalog.js`: sześć na szerokim ekranie, cztery na telefonie. Gra bez daty jest traktowana jak najnowsza.

## Wyszukiwarka

`assets/js/search.js` szuka po nazwie, słowach kluczowych, rodzaju, liczbie graczy i opisie. Słowa kluczowe (`keywords` w `assets/js/catalog.js`) to oryginalne i obcojęzyczne nazwy, podobne gry i tematyka: „tetris” znajduje Klocki, „tajniacy” Kryptonim, a „bomby” Sapera. Nie widać ich na stronie. Wyszukiwarka sama radzi sobie z odmianą, brakiem polskich znaków, literówkami, pisownią łączną i zdaniami w rodzaju „gra podobna do scrabble na 4 osoby”. Literówki sprawdza dopiero wtedy, gdy słowo nigdzie nie pasuje.

Po zmianie słów kluczowych albo wyszukiwarki uruchom `node tools/check-search.mjs`. Lista zapytań i oczekiwanych gier jest w tym pliku.

## Wyszukiwarki i podgląd linków

Ekrany startowe części gier rysuje JavaScript, więc bez opisu ich strony mają w HTML samą nazwę. `node tools/strony.mjs` wpisuje do każdej strony adres kanoniczny i podgląd linku (Open Graph), a grom z listy w `tools/opisy.mjs` także tytuł i opis pod ekranem startowym, niewidoczny w czasie gry. Na ekran wyboru trafia lista gier widoczna bez JavaScriptu, a do `sitemap.xml` wszystkie adresy.

Skrypt zmienia tylko tytuł, listę gier na ekranie wyboru i to, co jest między jego komentarzami. Uruchom go po zmianie katalogu, opisów albo `meta description`. `node tools/strony.mjs --check` sprawdza, czy strony są aktualne. Obrazek nowej gry rysuje `node tools/podglad.mjs` (potrzebny Playwright).

W tytułach i opisach nie używaj nazw handlowych cudzych gier.

## Licznik i panel

- **Licznik.** `assets/js/pwa.js` wysyła na serwer nazwę strony i rodzaj zdarzenia: odsłonę albo zagranie (pierwsze dotknięcie gry, najwyżej jedno na pół godziny). Serwer zapisuje same sumy dzienne, bez ciasteczek, adresów IP i identyfikatorów, więc nie wiadomo, ile było osób. Liczy się tylko ruch z `wieczor-gier.pl` i tylko przy połączeniu z internetem. Każde zdarzenie zużywa jedno zapytanie z tego samego dziennego limitu co pokoje gier. Pusty `COUNTER_URL` wyłącza licznik.
- **Panel.** Statystyki są pod adresem serwera z końcówką `/panel`. Hasło ustawia się raz, poleceniem `npx wrangler secret put ADMIN_KEY` w `server/` (co najmniej 20 znaków, np. z `openssl rand -hex 24`). Nazwa użytkownika może być dowolna.

Kod jest w `server/src/biuro.js`. Do testów lokalnych wpisz `ADMIN_KEY="..."` w `server/.dev.vars` (plik jest w `.gitignore`).

### Oferta quizu na imprezy (wyłączona)

Folder `quiz-na-impreze/` to gotowa, ale wyłączona strona z płatną ofertą i formularzem zapytania. Nie prowadzi do niej żaden link, nie ma jej w `sitemap.xml`, adres `/quiz-na-impreze/` nie działa, a serwer nie przyjmuje zapytań.

Żeby ją włączyć:

1. Zmień nazwę `quiz-na-impreze/oferta-wylaczona.html` na `index.html`.
2. Odkomentuj miejsca, które pokaże `grep -rn "OFERTA WYŁĄCZONA" . --exclude-dir=node_modules`, a w `tools/check-sw.mjs` usuń wskazaną linię.
3. Wpisz administratora danych i publiczny adres e-mail w `quiz-na-impreze/ustawienia.js`. Bez nich formularz się nie pokaże.
4. Podbij `VERSION` w `sw.js`, uruchom `node tools/strony.mjs` i wdróż serwer.

Zapytania widać potem w panelu. Usuwają się same po ok. 90 dniach, a serwer przyjmuje najwyżej 50 na dobę. Powiadomień o nowych nie ma.

## Słownik

Literówka, Plątanina i Ul sprawdzają słowa na urządzeniu, bez serwera. `assets/slownik/` zawiera dwa pliki:

- `slowa-DATA.bin` – 3,27 mln form dopuszczalnych w grach słownych (do 15 liter), ok. 1 MB. Źródło: [słownik do gier SJP.PL](https://sjp.pl/sl/growy/), licencja [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (do wyboru także GPL 2), spakowany do automatu.
- `popularne-DATA.bin` – ok. 97 tys. słów, które większość ludzi zna, bez wulgaryzmów, ok. 160 KB. To część wspólna powyższej listy i częstości z [wordfreq](https://github.com/rspeer/wordfreq) (Robyn Speer), dlatego ten plik jest na licencji [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Z niego korzystają łatwy i średni poziom komputera, rangi w Ulu i dobór siatek w Plątaninie.

Aktualizacja słownika:

1. Pobierz i rozpakuj listę ze strony SJP.PL. Z paczki `wordfreq` (`pip download wordfreq --no-deps`, to zwykły zip) wyjmij `wordfreq/data/large_pl.msgpack.gz`.
2. `node tools/slownik.mjs slowa.txt large_pl.msgpack.gz DATA`, a potem usuń stare pliki.
3. Wpisz nową datę w `VERSION` w `assets/js/slownik.js` i na liście `DICTIONARY` w `sw.js`, podbij `VERSION` w `sw.js`.
4. `node tools/ule.mjs`, żeby plansze Ula pasowały do nowych słów.

Service worker trzyma słownik w osobnej pamięci, więc zwykłe aktualizacje strony go nie pobierają.

## Gra na kilku urządzeniach

`assets/js/sync.js` łączy urządzenia, które otworzyły tę samą grę z tym samym kodem:

- Na ekranie startowym gry jest lista otwartych pokoi (`assets/js/lobby.js`), odświeżana co 5 s. Kod gry nie jest potrzebny: jedna osoba zakłada pokój, reszta wybiera go z listy. Link `#gra=KOD` i pole „Masz kod gry?” dalej działają, także wtedy, gdy lista jest niedostępna.
- Przy zakładaniu pokoju można podać nazwę i hasło (oba nieobowiązkowe). Pokój z hasłem ma na liście kłódkę, a kto go wybierze, musi wpisać hasło. Hasło nie opuszcza telefonu: serwer dostaje i porównuje tylko jego skrót SHA-256, a urządzenie pamięta ten skrót przez 7 dni, żeby po zamknięciu karty nie pytać znowu. Nowa gra w tym samym gronie („Nowa gra”, rewanż w Statkach) przechodzi do nowego pokoju z tą samą nazwą i hasłem.
- Na liście są tylko pokoje, w których ktoś jest. Pokój znika z niej, gdy wszyscy wyjdą, a porzucony (uśpiony telefon) najpóźniej po ok. 30 s.

- Pierwsze urządzenie zostaje gospodarzem i trzyma stan gry. Pozostałe wysyłają mu ruchy i dostają z powrotem aktualny stan.
- Gdy gospodarz zniknie (zamknięta karta, uśpiony telefon), rolę przejmuje następne urządzenie i gra toczy się dalej.
- Gość może poprosić o rolę gospodarza: `room.takeHost()`. Jest to dla gier, w których stan musi liczyć konkretne urządzenie, np. telewizor z symulacją na żywo, który wrócił po zerwaniu połączenia. Dotychczasowy gospodarz zostaje gościem, a stan gry się nie zmienia. Przez serwer trwa to ułamek sekundy, przez zapasowe PeerJS telefony łączą się na nowo przez ok. 5 s. Prosić może tylko jedno urządzenie w pokoju, bo dwa odbierałyby sobie rolę bez końca. Wymaga serwera wdrożonego z tą zmianą: starszy pomija prośbę.
- Pokój ma schowek na dane za duże na wspólny stan, np. rysunki: `room.putItem(klucz, tekst)`, `room.getItem(klucz)` i `room.clearItems(początek)`, którym gospodarz usuwa wpisy z poprzednich partii. Wpis ma najwyżej 60 tys. znaków, a wpisów jest najwyżej 120 na pokój. Schowek działa tylko przez serwer wdrożony z tą zmianą. Czy jest dostępny, mówi `items` w `onStatus`, a w grach na room-game.js `table.hasItems`.
- Ruchy idą przez mały serwer pokojów (folder `server/`, darmowy plan Cloudflare). Działa w każdej sieci z internetem, Wi-Fi albo danych komórkowych, bez względu na to, czy telefony są w jednej sieci. Serwer nie zna zasad gier, tylko przekazuje ruchy i pamięta ostatni stan, więc nowa gra nie wymaga zmian po stronie serwera.
- Adres serwera jest w `SERVER_URL` w `sync.js`. Gdy jest pusty albo serwer nie odpowiada (np. po wyczerpaniu dziennego limitu), urządzenia łączą się zapasowo bezpośrednio przez WebRTC z darmowym serwerem PeerJS. To połączenie bywa zawodne: gdy się nie uda, ruch idzie przez serwer TURN, a własny można wpisać w `TURN_SERVERS`. Jeśli połączenia nie ma, gracz po ok. 20 s widzi komunikat o błędzie, a gra dalej próbuje w tle.

### Serwer pokojów (Cloudflare)

Każdy pokój gry to osobny Durable Object, z którym urządzenia łączą się przez WebSocket. Darmowy plan Cloudflare daje 100 000 zapytań dziennie, przy czym 20 wiadomości od urządzeń liczy się jak jedno zapytanie. Sprawdzanie, czy telefon jest połączony („ping”), nie zużywa limitu. Wieczór gry na kilku telefonach to kilka procent dziennego limitu. Po jego przekroczeniu Cloudflare nie nalicza opłat, tylko odrzuca połączenia do końca dnia, a strona przechodzi na PeerJS.

Wdrożenie (raz, potem po każdej zmianie w `server/`):

1. Załóż darmowe konto na [dash.cloudflare.com](https://dash.cloudflare.com) i wybierz w nim subdomenę `workers.dev`.
2. W folderze `server/` zainstaluj narzędzia, zaloguj się i wdróż:

   ```bash
   cd server
   npm install
   npx wrangler login
   npx wrangler deploy
   ```

3. Wpisz adres pokazany przez `wrangler deploy` w `SERVER_URL` w `assets/js/sync.js`, zamieniając `https://` na `wss://`, np. `wss://wieczor-gier.twoja-nazwa.workers.dev`. Ten sam adres, z `https://` i końcówką `/licz`, wpisz w `COUNTER_URL` w `assets/js/pwa.js`. Podbij `VERSION` w `sw.js`.

Jeden obiekt `Lobby` trzyma listę otwartych pokoi wszystkich gier (`GET /rooms?gra=<gra>`). Pokoje same się na niej wpisują i wypisują. Nowa gra trafia na listę, gdy jej `roomId` ma postać `<gra>-<kod>` i ekran startowy wywołuje `mountLobby` z tą samą nazwą gry.

Serwer przyjmuje połączenia tylko ze stron z `ALLOWED_ORIGINS` w `server/wrangler.toml` (teraz `https://wieczor-gier.pl` i `https://gkunc.github.io`) i z `localhost`. Przy zmianie domeny dopisz ją tam i wdróż ponownie.

Do testów lokalnych: `npm run dev` w `server/` uruchamia serwer pod `ws://localhost:8787`.

Gra podaje funkcję `reduce(stan, akcja)`, która jest jedynym miejscem zmiany stanu, i rysuje ekran w `onChange`. Przykład użycia jest w `games/kryptonim/kryptonim.js`.

Nowej grze w pokoju wystarczy zwykle `createRoomGame` z `assets/js/room-game.js`: ma ekran startowy, dołączanie, udostępnianie i zapis. Opcje dla gier z etapami na czas, z urządzeniem, bez którego gra musi się zatrzymać, i z obowiązkowym wspólnym ekranem opisuje komentarz na początku tego pliku.

## Dodawanie gry

1. Utwórz `games/<slug>/index.html`. Skopiuj nagłówek `<head>` z innej gry (manifest, ikony) i dołącz `../../assets/js/pwa.js`.
2. W `assets/js/catalog.js` zmień `status` tej gry na `"ready"` i wpisz w `added` dzisiejszą datę, a w `keywords` słowa, pod którymi ktoś mógłby jej szukać. Od tego momentu kafelek na ekranie wyboru staje się linkiem.
3. Dopisz pliki gry do `FILES` w `sw.js` i podbij `VERSION`. `node tools/check-sw.mjs` pokaże, czego brakuje.
4. Jeśli ekran startowy rysuje JavaScript, dodaj opis w `tools/opisy.mjs`. Potem uruchom `node tools/podglad.mjs` i `node tools/strony.mjs`.

## Publikacja na GitHub Pages

W ustawieniach repozytorium: **Settings → Pages → Deploy from a branch**, gałąź `main`, folder `/ (root)`.

### Domena wieczor-gier.pl

1. Wdróż serwer pokojów z nową domeną w `ALLOWED_ORIGINS` (`npx wrangler deploy` w `server/`). Bez tego gry na kilku telefonach nie połączą się z serwerem.
2. W **Settings → Pages → Custom domain** wpisz `wieczor-gier.pl` i zapisz. GitHub sam doda do gałęzi `main` plik `CNAME`: nie usuwaj go. Błąd sprawdzania DNS jest na tym etapie normalny.
3. Od razu potem u rejestratora domeny usuń domyślne rekordy `A`, `AAAA` i `CNAME` dla `@` i `www`, a potem dodaj te poniżej. Dopóki nie zaczną działać, strona może być niedostępna także pod starym adresem. Odwrotna kolejność (najpierw DNS) pozwoliłaby komuś innemu podpiąć domenę pod swoją stronę na GitHubie.

   | Typ | Nazwa | Wartość |
   |---|---|---|
   | A | `@` | `185.199.108.153` |
   | A | `@` | `185.199.109.153` |
   | A | `@` | `185.199.110.153` |
   | A | `@` | `185.199.111.153` |
   | CNAME | `www` | `gkunc.github.io` |

4. Gdy GitHub wystawi certyfikat (do 24 godzin), zaznacz **Enforce HTTPS**.

Stary adres przekierowuje na nowy razem ze ścieżką. Rekordy, zapisane gry i skróty do najczęstszych gier są w przeglądarce osobno dla każdej domeny, więc pod nowym adresem zaczynają się od zera.

## Uwaga prawna

Gry są inspirowane klasycznymi grami towarzyskimi i nie są powiązane z żadnym wydawcą. Projekt używa własnych nazw, grafik, list słów i opisów zasad. Nazwy oryginalnych gier są tylko w słowach kluczowych wyszukiwarki.

Wyjątkiem jest część pytań w Quizie, z których korzysta też gra Na szczyt. Powstały na podstawie dwóch otwartych baz na licencji [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pl):

- [PolQA](https://huggingface.co/datasets/ipipan/polqa) (Piotr Rybak, Piotr Przybyła, Maciej Ogrodniczuk),
- [Open Trivia Database](https://opentdb.com).

Pytania są przetłumaczone, przeredagowane i uzupełnione o złe odpowiedzi. Te przeróbki też są na licencji CC BY-SA 4.0, więc kto je kopiuje, musi podać źródła i zachować tę samą licencję. W `games/quiz/pytania.js` komentarz nad każdą grupą mówi, skąd pochodzi. Źródła i licencję podają ekrany startowe obu gier, a w Na szczyt także menu. Treść wyzwań w `games/na-szczyt/tresc.js` jest własna.

## Aplikacja i gra bez internetu

Cała strona jest aplikacją PWA: na telefonie i komputerze można ją dodać do ekranu głównego jako „Wieczór Gier” z własną ikoną.

- **Instalacja.** W Chrome, Edge i na Androidzie ekran wyboru gry pokazuje przycisk „Zainstaluj”. Na iPhonie i iPadzie zamiast niego jest wskazówka: Udostępnij, potem „Do ekranu początkowego”.
- **Offline.** Przy pierwszej wizycie service worker (`sw.js`) zapisuje na urządzeniu wszystkie gry, czcionkę, a po pierwszym połączeniu urządzeń także bibliotekę PeerJS. Potem każda gra otwiera się bez sieci. Gry dla kilku telefonów (np. Kryptonim, Statki we dwoje, Literówka w kilka osób) potrzebują jednak internetu do połączenia urządzeń przez serwer pokojów; bez niego działają na jednym.
- **Aktualizacje i ruch.** Strony HTML service worker pobiera najpierw z sieci, a CSS, JS i ikony od razu z pamięci urządzenia, więc stali gracze prawie nie zużywają transferu GitHub Pages. Nowe wersje tych plików trafiają na urządzenia dopiero po zmianie `VERSION`, dlatego **po każdej zmianie CSS albo JS podbij `VERSION` w `sw.js`** (inaczej gracze zostaną przy starych plikach). Nowe pliki dopisz też do `FILES`.

Każda strona, także strona gry, wskazuje ten sam manifest, więc skądkolwiek zainstalujesz, dostajesz całą aplikację ze wszystkimi grami. Dawny `games/sudoku/sw.js` tylko usuwa się z urządzeń, które go zapisały; teraz Sudoku obsługuje wspólny `sw.js`.

### Sudoku

Sudoku da się też uruchomić z dysku: używa zwykłych skryptów zamiast modułów, więc wystarczy skopiować folder `games/sudoku/` razem z `assets/css/` i otworzyć `index.html` bez serwera.

Plansze generuje `engine.js` na urządzeniu: każda ma dokładnie jedno rozwiązanie, a poziom wynika z technik potrzebnych do jej rozwiązania (łatwy i średni: same pojedynki, trudny: pary, trójki i zablokowani kandydaci, ekspert: więcej niż to). Postęp, statystyki i ustawienia zostają w `localStorage`.
