// Sprawdza wyszukiwarkę gier (assets/js/search.js): czy typowe zapytania trafiają we właściwą grę
// i czy każda gra ma słowa kluczowe. Uruchom z dowolnego katalogu: node tools/check-search.mjs

import { games } from "../assets/js/catalog.js";
import { searchGames } from "../assets/js/search.js";

// Zapytanie i gra, która ma być pierwsza na liście.
const first = {
  // oryginalne nazwy
  scrabble: "literowka", literaki: "literowka", boggle: "platanina", codenames: "kryptonim", tajniacy: "kryptonim",
  hangman: "szubienica", taboo: "zakazane-slowa", tabu: "zakazane-slowa", charades: "kalambury", pictionary: "kalambury",
  "heads up": "na-czole", "whisper challenge": "para-rira-raj", password: "rewolwer", kahoot: "quiz", "wiedza to potęga": "na-szczyt", "knowledge is power": "na-szczyt", "liar's dice": "kosci-klamcy",
  perudo: "kosci-klamcy", spyfall: "szpieg", battleship: "statki", minesweeper: "saper", threes: "2048", snake: "waz",
  "15 puzzle": "pietnastka", memory: "pary", arkanoid: "cegly", "simon says": "echo", "lights out": "zgas-swiatlo",
  "tower of hanoi": "hanoi", mastermind: "szyfr", tetris: "klocki", "flappy bird": "ptaszek", "color lines": "kulki",
  "peg solitaire": "samotnik", "flood it": "zalewanie", "whack a mole": "chomiki", stack: "wieza", "connect 4": "czworki",
  "cztery w linii": "czworki", nonogram: "obrazki", picross: "obrazki", klondike: "pasjans", othello: "reversi", "spelling bee": "ul",
  wordle: "slowko", maze: "labirynt", "same game": "zbijak", "candy crush": "zbijak", "pipe mania": "rury", sokoban: "magazynier",
  mancala: "kalaha", "knight's tour": "skoczek", stroop: "kolory", "doodle jump": "hop", gomoku: "piatka",
  "kółko i krzyżyk": "piatka", worms: "bitwa", toribash: "rebajly", tekken: "nokaut", "mortal kombat": "nokaut",
  "gartic phone": "gluchy-rysunek", telestrations: "gluchy-rysunek", scattergories: "panstwa-miasta", assassin: "tajne-misje", wavelength: "na-skali",
  "achtung die kurve": "kreski", "curve fever": "kreski", "keep talking and nobody explodes": "rozbrajanie", splendor: "pierogarnia",
  // literówki, brak polskich znaków, pisownia łączna i rozdzielna
  scrable: "literowka", tetirs: "klocki", sapper: "saper", kodenames: "kryptonim", "majster mind": "szyfr", "flapy bird": "ptaszek",
  "zgas swiatlo": "zgas-swiatlo", "code names": "kryptonim", flappybird: "ptaszek", connect4: "czworki", kolkoikrzyzyk: "piatka",
  // odmiana, tematyka i całe zdania
  "podobne do tetrisa": "klocki", "gra w statki": "statki", "gra z bombami": "saper", "gra z wężem": "waz", szachy: "skoczek",
  matematyka: "rachmistrz", rycerze: "rebajly", "gry karciane": "pasjans", "gra podobna do scrabble na 4 osoby": "literowka",
  na: "na-czole", "quiz na telewizorze": "na-szczyt", wspinaczka: "na-szczyt",
  "panstwa miasta": "panstwa-miasta", inteligencja: "panstwa-miasta", "gra w tle na wesele": "tajne-misje",
  telepatia: "na-skali", "telefon jako pad": "kreski", "rozbrajanie bomby": "rozbrajanie", "escape room": "rozbrajanie", pierogi: "pierogarnia", restauracja: "pierogarnia",
};

// Zapytanie o rodzaj albo liczbę graczy: wszystkie znalezione gry mają spełniać warunek.
const players = (count) => (g) => {
  const [min, max = g.players.endsWith("+") ? Infinity : min] = g.players.split("–").map((n) => parseInt(n, 10));
  return min <= count && count <= max;
};
const every = {
  "gry logiczne": (g) => g.category === "puzzle",
  "na imprezę": (g) => g.category === "party",
  "gra na 4 osoby": players(4),
  "dla dwóch osób": players(2),
  "we dwoje": players(2),
  "10 graczy": players(10),
  "4 oso": players(4),
};

// Tych gier tu nie ma, więc lista ma być pusta, a nie przypadkowa.
const nothing = ["monopoly", "bingo", "poker", "warcaby", "minecraft", "xyz"];

const errors = [];
for (const game of games) {
  if (!game.keywords) errors.push(`brak słów kluczowych: ${game.slug}`);
  if (searchGames(game.name)[0] !== game) errors.push(`własna nazwa nie jest pierwsza: ${game.name}`);
}
for (const [query, slug] of Object.entries(first)) {
  const got = searchGames(query)[0]?.slug ?? "nic";
  if (got !== slug) errors.push(`„${query}”: jest ${got}, miało być ${slug}`);
}
for (const [query, test] of Object.entries(every)) {
  const found = searchGames(query);
  if (!found.length) errors.push(`„${query}”: nic nie znaleziono`);
  for (const game of found.filter((g) => !test(g))) errors.push(`„${query}”: nie pasuje ${game.slug}`);
}
for (const query of nothing) {
  const found = searchGames(query);
  if (found.length) errors.push(`„${query}”: miało nie być nic, jest ${found.map((g) => g.slug).join(", ")}`);
}
for (const query of ["", "gry", "jakaś gra"]) {
  if (searchGames(query).length !== games.length) errors.push(`„${query}”: miał być cały katalog`);
}

for (const error of errors) console.log(error);
if (errors.length) process.exit(1);
console.log(`Wyszukiwarka: wszystkie zapytania trafiają (${Object.keys(first).length + Object.keys(every).length + nothing.length + 3}).`);
