// Bomba, instrukcja i rozwiązania z jednego ziarna. Bez ekranu i bez stanu gry.
//
// Każdy telefon liczy to samo z numeru partii, więc przez sieć idzie tylko ziarno. Instrukcja jest za każdym
// razem inna: losują się reguły kabli i przycisku, kolumny znaków, tabela świateł i lista haseł.

import { pick, seeded, shuffled } from "../../assets/js/losowe.js";
import { ZNAKI } from "./znaki.js";

export const LEVELS = [
  { name: "Spokojna", modules: 3, time: 300 },
  { name: "Nerwowa", modules: 4, time: 300 },
  { name: "Szalona", modules: 6, time: 300 },
];

// Kolory mają odmianę do reguł, a na bombie także wzór i podpis, żeby dało się grać bez rozróżniania barw.
export const KOLORY = {
  r: { name: "czerwony", of: "czerwonego", many: "czerwone", locative: "czerwonym" },
  b: { name: "niebieski", of: "niebieskiego", many: "niebieskie", locative: "niebieskim" },
  y: { name: "żółty", of: "żółtego", many: "żółte", locative: "żółtym" },
  g: { name: "zielony", of: "zielonego", many: "zielone", locative: "zielonym" },
  w: { name: "biały", of: "białego", many: "białe", locative: "białym" },
};
export const WIRE_COLORS = ["r", "b", "y", "g", "w"];
export const BUTTON_COLORS = ["r", "b", "y", "g"];
export const STRIP_COLORS = ["r", "b", "y", "w"];
export const BUTTON_WORDS = ["NACIŚNIJ", "TRZYMAJ", "PUŚĆ", "STOP"];
export const LIGHTS = {
  r: { name: "czerwone koło" },
  b: { name: "niebieski kwadrat" },
  y: { name: "żółty trójkąt" },
  g: { name: "zielony romb" },
};
export const LIGHT_COLORS = ["r", "b", "y", "g"];

export const COLUMNS = 6;
export const COLUMN_SIZE = 7;
export const WORDS_SHOWN = 24;
export const WHEEL_SIZE = 6;

// Słowa bez polskich znaków, bo przez telefon „A z ogonkiem” ginie w hałasie.
export const SLOWA = `
  balon banan bajka baran basen beret bilet bluza broda burak burza butla chata chleb dywan farba flaga fotel
  glina gofry gumka hamak hotel igloo jacht jajko kabel kakao karta kasza kawka klapa klops klucz kobra kogut
  komar komin koral korba korek kotek kowal kozak krata kreda kubek kurek kurka lalka lampa laska lista lizak
  makak mango mapka marsz maska metro mleko motor motyl musli narta nerka nitka numer nutka obraz ocean oliwa
  opona palec palma panda parka pasta piana pilot pirat pizza plama polka poncz praca pudel radar robot rolka
  rower rybak salon samba sanki serek sitko skarb sport stado szafa sznur szopa szyba tango tarka teatr tempo
  tenis torba trawa tukan wafel walec wanna watra wazon wiatr widok worek wrona wyspa zamek zebra zegar zupka
`
  .trim()
  .split(/\s+/)
  .map((word) => word.toUpperCase());

// ---------- Warunki reguł ----------
// Reguła: { when: warunek | null, ... }. null: „w każdym innym razie”.

const letters = "ABCDEFGHJKLMNOPRSTUWZ";
const isVowel = (ch) => "AEIOU".includes(ch);

export function holds(when, bomb, module) {
  if (!when) return true;
  const count = (c) => module.wires.filter((x) => x === c).length;
  switch (when.kind) {
    case "none": return count(when.color) === 0;
    case "one": return count(when.color) === 1;
    case "many": return count(when.color) >= 2;
    case "first": return module.wires[0] === when.color;
    case "last": return module.wires.at(-1) === when.color;
    case "odd": return Number(bomb.number.at(-1)) % 2 === 1;
    case "even": return Number(bomb.number.at(-1)) % 2 === 0;
    case "vowel": return isVowel(bomb.number[0]);
    case "batteries": return bomb.batteries > when.n;
    case "color": return module.color === when.color;
    case "word": return module.word === when.word;
    case "and": return when.all.every((one) => holds(one, bomb, module));
  }
  throw new Error(`Nieznany warunek: ${when.kind}`);
}

// Dla polecenia cut: który kabel (od zera).
export function wireAt(cut, wires) {
  if (cut.kind === "nth") return cut.n;
  if (cut.kind === "end") return wires.length - 1;
  return cut.kind === "firstOf" ? wires.indexOf(cut.color) : wires.lastIndexOf(cut.color);
}

const aboutBomb = (int) => pick([{ kind: "odd" }, { kind: "even" }, { kind: "vowel" }, { kind: "batteries", n: 1 + int(3) }], int);

// ---------- Instrukcja ----------

// Reguły dla jednej liczby kabli. Kolor w poleceniu pada tylko wtedy, gdy warunek gwarantuje, że taki kabel jest.
function wireRules(count, int) {
  const colors = shuffled(WIRE_COLORS, int);
  const kinds = shuffled(["none", "one", "many", "first", "last", "bomb"], int).slice(0, count < 5 ? 3 : 4);
  const rules = kinds.map((kind, i) => {
    const color = colors[i];
    const when = kind === "bomb" ? { kind: "and", all: [aboutBomb(int), { kind: pick(["one", "last"], int), color }] } : { kind, color };
    const cuts = [{ kind: "nth", n: int(count - 1) }, { kind: "end" }];
    if (kind === "many") cuts.push({ kind: "firstOf", color }, { kind: "lastOf", color });
    if (kind === "one" || kind === "bomb") cuts.push({ kind: "lastOf", color });
    return { when, cut: pick(cuts, int) };
  });
  rules.push({ when: null, cut: { kind: "nth", n: int(count) } });
  return rules;
}

const sameCut = (a, b) => a.kind === b.kind && a.n === b.n && a.color === b.color;

function wiresManual(int) {
  return Object.fromEntries(
    [3, 4, 5, 6].map((count) => {
      let rules;
      do rules = wireRules(count, int);
      while (rules.some((rule, i) => i && sameCut(rule.cut, rules[i - 1].cut)));
      return [count, rules];
    }),
  );
}

function buttonManual(int) {
  const colors = shuffled(BUTTON_COLORS, int);
  const words = shuffled(BUTTON_WORDS, int);
  const conditions = shuffled(
    [
      { kind: "and", all: [{ kind: "color", color: colors[0] }, { kind: "word", word: words[0] }] },
      { kind: "and", all: [aboutBomb(int), { kind: "word", word: words[1] }] },
      { kind: "and", all: [aboutBomb(int), { kind: "color", color: colors[1] }] },
      { kind: "color", color: colors[2] },
    ],
    int,
  );
  const first = int(2) === 1;
  const rules = conditions.map((when, i) => ({ when, hold: (i % 2 === 0) === first }));
  rules.push({ when: null, hold: int(3) > 0 });
  const digits = shuffled([1, 2, 3, 4, 5, 6], int);
  return { rules, release: Object.fromEntries(shuffled(STRIP_COLORS, int).map((color, i) => [color, digits[i]])) };
}

const symbolsManual = (int) => Array.from({ length: COLUMNS }, () => shuffled(ZNAKI.map((_, i) => i), int).slice(0, COLUMN_SIZE));

// Dla każdej liczby błędów inna zamiana: co błysnęło → co nacisnąć.
function lightsManual(int) {
  const rows = [];
  while (rows.length < 3) {
    const to = shuffled(LIGHT_COLORS, int);
    const same = LIGHT_COLORS.filter((color, i) => color === to[i]).length;
    if (same > 1 || rows.some((row) => LIGHT_COLORS.every((color, i) => row[color] === to[i]))) continue;
    rows.push(Object.fromEntries(LIGHT_COLORS.map((color, i) => [color, to[i]])));
  }
  return rows;
}

const wordsManual = (int) => shuffled(SLOWA, int).slice(0, WORDS_SHOWN).sort((a, b) => a.localeCompare(b, "pl"));

// ---------- Moduły ----------

function makeWires(bomb, int, count = 3 + int(4)) {
  const wires = Array.from({ length: count }, () => pick(WIRE_COLORS, int));
  const module = { type: "kable", wires };
  const rule = bomb.manual.kable[count].find(({ when }) => holds(when, bomb, module));
  return { ...module, solution: wireAt(rule.cut, wires), page: count < 5 ? "kable-1" : "kable-2" };
}

function makeButton(bomb, int) {
  const module = { type: "przycisk", color: pick(BUTTON_COLORS, int), word: pick(BUTTON_WORDS, int), strip: pick(STRIP_COLORS, int) };
  const { hold } = bomb.manual.przycisk.rules.find(({ when }) => holds(when, bomb, module));
  return { ...module, solution: { hold, digit: hold ? bomb.manual.przycisk.release[module.strip] : null } };
}

const columnsWith = (columns, symbols) => columns.map((column, i) => (symbols.every((s) => column.includes(s)) ? i : -1)).filter((i) => i >= 0);

function makeSymbols(bomb, int) {
  const columns = bomb.manual.symbole;
  for (;;) {
    const column = int(COLUMNS);
    const symbols = shuffled(columns[column], int).slice(0, 4);
    if (columnsWith(columns, symbols).length !== 1) continue;
    return { type: "symbole", symbols, solution: columns[column].filter((s) => symbols.includes(s)), page: column < COLUMNS / 2 ? "symbole-1" : "symbole-2" };
  }
}

// Światła zależą od liczby błędów w chwili naciskania, więc rozwiązania pilnuje lightFor.
const makeLights = (bomb, int, stages) => ({ type: "swiatla", stages, flashes: Array.from({ length: stages }, () => pick(LIGHT_COLORS, int)) });

export const lightFor = (bomb, color, strikes) => bomb.manual.swiatla[Math.min(strikes, 2)][color];

// Słowa z listy, które da się ułożyć z liter na kołach.
export const wordsFrom = (wheels, words) => words.filter((word) => wheels.every((wheel, i) => wheel.includes(word[i])));

function makeWord(bomb, int) {
  const words = bomb.manual.haslo;
  const all = [...new Set(words.join(""))];
  for (;;) {
    const solution = pick(words, int);
    const wheels = [...solution].map((letter) => shuffled([letter, ...shuffled(all.filter((x) => x !== letter), int).slice(0, WHEEL_SIZE - 1)], int));
    // Pierwsze ustawienie kół nie może być od razu rozwiązaniem.
    if (wordsFrom(wheels, words).length !== 1 || wheels.every((wheel, i) => wheel[0] === solution[i])) continue;
    return { type: "haslo", wheels, solution, page: words.indexOf(solution) < WORDS_SHOWN / 2 ? "haslo-1" : "haslo-2" };
  }
}

const MAKERS = {
  kable: (bomb, int) => makeWires(bomb, int),
  przycisk: makeButton,
  symbole: makeSymbols,
  swiatla: (bomb, int) => makeLights(bomb, int, bomb.level === 2 ? 4 : 3),
  haslo: makeWord,
};

// Które rodzaje modułów są na bombie. Na najłatwiejszej zawsze te same trzy, żeby było się od czego uczyć.
function moduleTypes(level, count, int) {
  const base = ["kable", "przycisk", "symbole"];
  if (level === 0) return [...base, "kable", "symbole"].slice(0, count);
  const extra = shuffled(["swiatla", "haslo"], int);
  return [...base, ...extra, ...shuffled(["kable", "symbole"], int)].slice(0, count);
}

export const PAGES = {
  kable: ["kable-1", "kable-2"],
  przycisk: ["przycisk-1", "przycisk-2"],
  symbole: ["symbole-1", "symbole-2"],
  swiatla: ["swiatla"],
  haslo: ["haslo-1", "haslo-2"],
};

// Strony instrukcji, bez których tej bomby nie da się rozbroić.
function neededPages(modules) {
  const pages = new Set();
  for (const module of modules) {
    if (module.page) pages.add(module.page);
    if (module.type === "swiatla") pages.add("swiatla");
    if (module.type === "przycisk") {
      pages.add("przycisk-1");
      if (module.solution.hold) pages.add("przycisk-2");
    }
  }
  return [...pages];
}

function buildBomb(seed, level, count) {
  const int = seeded(seed);
  const bomb = {
    level,
    number: `${letters[int(letters.length)]}${letters[int(letters.length)]}-${1 + int(9)}${int(10)}${int(10)}`,
    batteries: int(5),
    manual: { kable: wiresManual(int), przycisk: buttonManual(int), symbole: symbolsManual(int), swiatla: lightsManual(int), haslo: wordsManual(int) },
  };
  bomb.modules = shuffled(moduleTypes(level, count, int), int).map((type) => MAKERS[type](bomb, int));
  bomb.needed = neededPages(bomb.modules);
  bomb.pages = Object.keys(PAGES).filter((type) => bomb.modules.some((m) => m.type === type)).flatMap((type) => PAGES[type]);
  return bomb;
}

// Bomba dla centrali liczącej staff osób. Potrzebnych stron jest co najmniej tyle co osób, więc nikt się nie nudzi.
const cache = new Map();
export function makeBomb(seed, level, staff) {
  const key = `${seed}:${level}:${staff}`;
  if (!cache.has(key)) {
    const count = Math.max(LEVELS[level].modules, staff - 1);
    let bomb;
    for (let i = 0; !bomb || bomb.needed.length < staff; i++) bomb = buildBomb((seed + i * 7919) >>> 0, level, count);
    if (cache.size > 20) cache.clear();
    cache.set(key, bomb);
  }
  return cache.get(key);
}

// Rozdaje strony osobom z centrali: najpierw potrzebne, po równo, a potem resztę tym, którzy mają najmniej.
export function dealPages(bomb, ids, int) {
  const hands = Object.fromEntries(ids.map((id) => [id, []]));
  const order = shuffled(ids, int);
  const give = (page) => {
    const least = order.reduce((best, id) => (hands[id].length < hands[best].length ? id : best));
    hands[least].push(page);
  };
  shuffled(bomb.needed, int).forEach(give);
  shuffled(bomb.pages.filter((page) => !bomb.needed.includes(page)), int).forEach(give);
  for (const id of ids) hands[id].sort((a, b) => bomb.pages.indexOf(a) - bomb.pages.indexOf(b));
  return hands;
}
