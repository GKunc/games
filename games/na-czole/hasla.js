// Hasła do gry Na czole. Część kategorii pochodzi z Kalamburów, reszta jest pisana dla tej gry.
// Postacie to osoby historyczne i bohaterowie polskich legend (domena publiczna).

import { CATEGORIES as CHARADES } from "../kalambury/hasla.js";

const list = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

// Z Kalamburów bierzemy tylko krótkie hasła: długie opisy sytuacji pasują do pokazywania, nie do zgadywania.
const fromCharades = (id) => {
  const source = CHARADES.find((c) => c.id === id);
  return { id, name: source.name, words: source.words.filter((w) => w.split(" ").length <= 2) };
};

export const CATEGORIES = [
  fromCharades("zwierzeta"),
  {
    id: "jedzenie",
    name: "Jedzenie",
    words: list(`
      Pierogi
      Bigos
      Rosół
      Schabowy
      Pączek
      Sernik
      Pizza
      Sushi
      Hamburger
      Frytki
      Naleśniki
      Gofry
      Lody
      Popcorn
      Arbuz
      Banan
      Cytryna
      Ogórek kiszony
      Jajecznica
      Kanapka
      Spaghetti
      Żurek
      Gołąbki
      Kebab
      Czekolada
      Miód
      Ser żółty
      Obwarzanek
      Makowiec
      Kisiel
    `),
  },
  fromCharades("zawody"),
  fromCharades("przedmioty"),
  {
    id: "postacie",
    name: "Postacie",
    words: list(`
      Mikołaj Kopernik
      Maria Skłodowska-Curie
      Fryderyk Chopin
      Adam Mickiewicz
      Juliusz Słowacki
      Tadeusz Kościuszko
      Józef Piłsudski
      Mieszko I
      Bolesław Chrobry
      Kazimierz Wielki
      Jan III Sobieski
      Królowa Jadwiga
      Smok Wawelski
      Syrenka warszawska
      Pan Twardowski
      Lajkonik
      Leonardo da Vinci
      Napoleon
      Kleopatra
      Juliusz Cezar
      Albert Einstein
      Krzysztof Kolumb
      Wolfgang Amadeusz Mozart
      Ludwig van Beethoven
      Isaac Newton
      Galileusz
      Joanna d'Arc
      Robin Hood
      Święty Mikołaj
      Wilhelm Tell
    `),
  },
  {
    id: "miejsca",
    name: "Miejsca",
    words: list(`
      Lotnisko
      Szpital
      Biblioteka
      Kino
      Zoo
      Plaża
      Dworzec
      Basen
      Cmentarz
      Apteka
      Kościół
      Zamek
      Wieża Eiffla
      Piramidy
      Wawel
      Morskie Oko
      Bałtyk
      Sahara
      Antarktyda
      Las
      Jaskinia
      Wulkan
      Statek kosmiczny
      Łódź podwodna
      Więzienie
      Siłownia
      Poczta
      Stadion
      Cyrk
      Wesołe miasteczko
    `),
  },
  fromCharades("sport"),
];
