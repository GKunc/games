// Wyszukiwarka gier na ekranie wyboru. Szuka po nazwie, słowach kluczowych (w tym oryginalnych nazwach gier),
// rodzaju, liczbie graczy i opisie. Rozumie odmianę („tetrisa”), brak polskich znaków („zgas swiatlo”),
// pisownię łączną i rozdzielną („flappybird”, „code names”), literówki („scrable”) i całe zdania
// („gra podobna do scrabble na 4 osoby”). Sprawdza ją tools/check-search.mjs.

import { categories, games, modes } from "./catalog.js";

// Słowa bez wielkich liter i polskich znaków, żeby „zgas swiatlo” znalazło „Zgaś światło”.
// Litera ł nie rozkłada się w Unicode na l i znak, więc zamieniamy ją osobno.
function toWords(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ł", "l")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

// Słowa, które nic nie mówią o grze. Pomijamy je, a gdy nie ma innych, porównujemy tylko z nazwami („Na czole”).
const FILLER = new Set(
  toWords(`gra gre gry gier grac gierka gierki w we na z ze do dla i a o po co cos jak to jest lub albo oraz sie
    jakas jakis jakies taka taki takie typu podobna podobne podobny podobnego ktora ktore gdzie chce`),
);

// ---------- Liczba graczy ----------

const NUMBERS = { jedna: 1, jednej: 1, dwie: 2, dwoch: 2, trzy: 3, trzech: 3, cztery: 4, czterech: 4, piec: 5, pieciu: 5, szesc: 6, szesciu: 6, osiem: 8, osmiu: 8, dziesiec: 10, dziesieciu: 10 };

// „osób”, „osobowa”, „graczy”, także niedokończone („4 oso”).
const isPlayersWord = (word) => ["osob", "gracz"].some((stem) => word.startsWith(stem) || (word.length > 1 && stem.startsWith(word)));

// „4 osoby”, „czterech graczy” i „4-osobowa” to jedno słowo „4osob”. Takie samo mają gry na tyle osób.
function joinPlayerCounts(words) {
  const result = [];
  for (const word of words) {
    const count = NUMBERS[result.at(-1)] ?? result.at(-1);
    if (isPlayersWord(word) && /^\d+$/.test(count)) result[result.length - 1] = `${count}osob`;
    else result.push(word);
  }
  return result;
}

// players ma postać „2”, „1–4” albo „4+”.
function playerWords(players) {
  const [min, max = players.endsWith("+") ? 20 : min] = players.split("–").map((n) => parseInt(n, 10));
  const words = Array.from({ length: max - min + 1 }, (_, i) => `${min + i}osob`);
  if (min === 1) words.push(...toWords("sam sama samemu jednoosobowa"));
  if (min <= 2 && max >= 2) words.push(...toWords("dwoje dwojga dwojka dwojke dwoch dwuosobowa"));
  if (max >= 4) words.push(...toWords("grupa ekipa znajomi wieloosobowa"));
  return words;
}

// ---------- Indeks ----------

const phrasesOf = (keywords = "") => keywords.split(",").map(toWords).filter((words) => words.length);

const index = games.map((game) => {
  const category = categories.find((c) => c.id === game.category);
  const mode = modes[game.mode];
  const keywords = phrasesOf(game.keywords);
  const name = toWords(game.name);
  return {
    game,
    name,
    keywords: [...new Set(keywords.flat())],
    labels: [
      ...toWords([category.label, category.keywords, mode.label, mode.keywords].join(" ")),
      ...playerWords(game.players),
    ],
    pitch: toWords(game.pitch),
    // Całe nazwy bez odstępów: „flappybird” i „flappy bird” to to samo.
    fullName: name.join(""),
    fullKeywords: keywords.map((words) => words.join("")),
  };
});

// ---------- Dopasowanie słowa ----------

// Wynik 0 to najlepsze trafienie, Infinity oznacza, że słowo nie pasuje.
const matchStart = (target, word) => (target.startsWith(word) ? 0 : Infinity);

// Dodatkowo 0.5 za inną odmianę tego samego słowa („tetrisa” i „tetris”, „bombami” i „bomby”):
// wspólny początek i krótkie, różne końcówki.
function matchInflected(target, word) {
  if (target.startsWith(word)) return 0;
  let common = 0;
  while (common < word.length && target[common] === word[common]) common += 1;
  if (common < 4 || target.length - common > 3) return Infinity;
  const ending = word.slice(common);
  return ending.length <= 2 || /^(i?ami|i?ach|iem|owi|ego|emu|[iy]mi)$/.test(ending) ? 0.5 : Infinity;
}

// Poprawne nazwy gier, których tu nie ma, a różnią się jedną literą od czyjegoś słowa kluczowego
// („poker” i „power” z oryginalnej nazwy „Na szczyt”). Nie traktujemy ich jak literówki.
const NOT_A_TYPO = new Set(["poker"]);

// Liczba literówek (zła, brakująca, zbędna albo przestawiona litera) między wpisanym tekstem a początkiem słowa.
// Początkiem, bo ktoś może jeszcze pisać. Krótkie słowa i liczby muszą się zgadzać dokładnie,
// a w średnich pierwsza litera, inaczej „bingo” znalazłoby „lingo”.
function matchWithTypos(target, word) {
  const allowed = /\d/.test(word) || word.length < 5 ? 0 : word.length < 8 ? 1 : 2;
  if (!allowed || NOT_A_TYPO.has(word) || target.length < word.length - allowed) return Infinity;
  if (allowed === 1 && target[0] !== word[0]) return Infinity;
  let before = [];
  let last = Array.from({ length: target.length + 1 }, (_, i) => i);
  for (let i = 1; i <= word.length; i++) {
    const row = [i];
    for (let j = 1; j <= target.length; j++) {
      const same = word[i - 1] === target[j - 1];
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (same ? 0 : 1));
      if (i > 1 && j > 1 && word[i - 1] === target[j - 2] && word[i - 2] === target[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    before = last;
    last = row;
  }
  const typos = Math.min(...last);
  return typos <= allowed ? typos / 4 : Infinity;
}

const bestOf = (targets, word, compare) => Math.min(Infinity, ...targets.map((target) => compare(target, word)));

// Im mniej, tym lepsze trafienie: początek nazwy, dalsze słowo nazwy, słowo kluczowe, środek słowa w nazwie,
// rodzaj gry, opis. Poza nazwą liczą się tylko początki słów, inaczej krótkie zapytania łapałyby pół katalogu.
function rank(entry, word, match) {
  return Math.min(
    match(entry.name[0], word),
    1 + bestOf(entry.name, word, match),
    2 + bestOf(entry.keywords, word, match),
    entry.name.some((w) => w.includes(word)) ? 3 : Infinity,
    4 + bestOf(entry.labels, word, match),
    5 + bestOf(entry.pitch, word, match),
  );
}

// Bez opisu, bo z literówkami łapałby przypadkowe słowa.
function rankWithTypos(entry, word) {
  return Math.min(
    bestOf(entry.name, word, matchWithTypos),
    2 + bestOf(entry.keywords, word, matchWithTypos),
    4 + bestOf(entry.labels, word, matchWithTypos),
  );
}

// ---------- Wyszukiwanie ----------

// Gry pasujące do zapytania, od najlepszych. Bez zapytania cały katalog.
export function searchGames(query) {
  const typed = toWords(query);
  if (!typed.length) return [...games];
  const phrase = typed.join("");
  const useful = typed.filter((word) => !FILLER.has(word));
  if (!useful.length) {
    const named = index.filter((entry) => entry.fullName.startsWith(phrase)).map((entry) => entry.game);
    return named.length ? named : [...games];
  }
  const words = joinPlayerCounts(useful);

  // Przy dokładnym tytule („wordle”, „kółko i krzyżyk”) nie zgadujemy odmiany, bo dokładałaby przypadkowe gry.
  // Literówek szukamy tylko w słowach, które nigdzie nie pasują.
  const isTitle = index.some((entry) => entry.fullName === phrase || entry.fullKeywords.includes(phrase));
  const ranks = words.map((word) => {
    const exact = index.map((entry) => rank(entry, word, isTitle ? matchStart : matchInflected));
    return exact.some(Number.isFinite) ? exact : index.map((entry) => rankWithTypos(entry, word));
  });
  const results = index.map((entry, i) => {
    const found = ranks.map((r) => r[i]).filter(Number.isFinite);
    return { entry, missing: words.length - found.length, score: found.reduce((sum, r) => sum + r, 0) };
  });

  // Całe zapytanie jako jedna nazwa. Z literówkami dopiero wtedy, gdy nic nie pasuje dokładnie.
  const matchPhrase = (compare) => {
    for (const result of results) {
      const score = Math.min(compare(result.entry.fullName, phrase), 2 + bestOf(result.entry.fullKeywords, phrase, compare));
      if (score < Infinity) Object.assign(result, { missing: 0, score: result.missing ? score : Math.min(score, result.score) });
    }
  };
  matchPhrase(matchStart);
  if (results.every((r) => r.missing)) matchPhrase(matchWithTypos);

  // Zwykle gry, w których jest każde słowo. Gdy takich nie ma, te, w których jest ich najwięcej.
  const missing = Math.min(...results.map((r) => r.missing));
  if (missing === words.length) return [];
  return results
    .filter((r) => r.missing === missing)
    .sort((a, b) => a.score - b.score)
    .map((r) => r.entry.game);
}
