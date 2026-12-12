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
index.html            ekran wyboru gry
assets/css/base.css   wspólne style (kolory, czcionka, przyciski)
assets/css/home.css   style ekranu wyboru
assets/js/catalog.js  lista gier (nazwa, opis, liczba graczy, status)
assets/js/home.js     renderowanie ekranu wyboru
games/<slug>/         każda gra we własnym folderze
```

## Dodawanie gry

1. Utwórz `games/<slug>/index.html`.
2. W `assets/js/catalog.js` zmień `status` tej gry na `"ready"`. Od tego momentu kafelek na ekranie wyboru staje się linkiem.

## Publikacja na GitHub Pages

W ustawieniach repozytorium: **Settings → Pages → Deploy from a branch**, gałąź `main`, folder `/ (root)`.

## Uwaga prawna

Gry są inspirowane klasycznymi grami towarzyskimi i nie są powiązane z żadnym wydawcą. Projekt używa własnych nazw, grafik, list słów i opisów zasad.
