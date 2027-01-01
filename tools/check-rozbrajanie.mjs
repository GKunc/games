// Losuje kilka tysięcy bomb gry Rozbrajanie i sprawdza, czy każdy moduł ma dokładnie jedno rozwiązanie, które
// wynika z instrukcji. Uruchom z dowolnego katalogu: node tools/check-rozbrajanie.mjs

import assert from "node:assert/strict";
import * as B from "../games/rozbrajanie/bomba.js";
import * as Z from "../games/rozbrajanie/zasady.js";
import { MODULE_NAMES, PAGE_NAMES, pageMarkup, solutionMarkup } from "../games/rozbrajanie/instrukcja.js";
import { ZNAKI } from "../games/rozbrajanie/znaki.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

const BOMBS = 4500;
const NAMES = ["a", "b", "c", "d", "e", "f"];
const everyBomb = (check) => {
  for (let i = 0; i < BOMBS; i++) check(B.makeBomb(i * 104729 + 7, i % 3, 1 + (i % 5)), 1 + (i % 5), i % 3);
};

// ---------- Drugie, niezależne czytanie instrukcji ----------
// Nie korzysta z holds() i wireAt() z generatora, żeby błąd w nich wyszedł na jaw.

function agrees(when, bomb, module) {
  if (when === null) return true;
  const same = (module.wires ?? []).filter((x) => x === when.color).length;
  const lastDigit = Number(bomb.number.slice(-1));
  const answers = {
    none: () => same === 0,
    one: () => same === 1,
    many: () => same > 1,
    first: () => module.wires.indexOf(when.color) === 0,
    last: () => module.wires[module.wires.length - 1] === when.color,
    odd: () => [1, 3, 5, 7, 9].includes(lastDigit),
    even: () => [0, 2, 4, 6, 8].includes(lastDigit),
    vowel: () => /^[AEIOUY]/.test(bomb.number),
    batteries: () => bomb.batteries > when.n,
    color: () => module.color === when.color,
    word: () => module.word === when.word,
    and: () => !when.all.some((one) => !agrees(one, bomb, module)),
  };
  return answers[when.kind]();
}

function wireFromManual(bomb, module) {
  const { cut } = bomb.manual.kable[module.wires.length].find(({ when }) => agrees(when, bomb, module));
  const reds = module.wires.map((x, i) => (x === cut.color ? i : -1)).filter((i) => i >= 0);
  return { nth: cut.n, end: module.wires.length - 1, firstOf: reds[0], lastOf: reds[reds.length - 1] }[cut.kind];
}

// Partia z jedną bombą: b jest saperem.
function game(seed, level, staff) {
  const r = makeRoom(Z, NAMES.slice(0, staff + 1)).do("level", "a", { level }).do("sapper", "a", { id: "b" }).do("start", "a");
  const bomb = B.makeBomb(seed, level, staff);
  r.state = { ...r.state, game: { ...r.state.game, seed, solved: bomb.modules.map(() => false), progress: bomb.modules.map(() => 0) } };
  return { r, bomb };
}
const accepts = (r, t, extra) => {
  const next = Z.reduce(r.state, { t, by: "b", move: r.state.game.move, ...extra }, r.now);
  return next !== r.state && next.game.strikes === r.state.game.strikes;
};

// Rozbraja cały moduł tak, jak każe instrukcja.
function solve(r, bomb, m) {
  const module = bomb.modules[m];
  if (module.type === "kable") r.do("cut", "b", { m, i: module.solution });
  if (module.type === "przycisk") r.do("button", "b", { m, ...module.solution });
  if (module.type === "symbole") for (const symbol of module.solution) r.do("symbol", "b", { m, i: module.symbols.indexOf(symbol) });
  if (module.type === "haslo") r.do("word", "b", { m, word: module.solution });
  if (module.type === "swiatla")
    for (let stage = 0; stage < module.stages; stage++)
      for (let i = 0; i <= stage; i++) r.do("light", "b", { m, color: B.lightFor(bomb, module.flashes[i], r.state.game.strikes) });
}

runTests("Rozbrajanie", {
  [`${BOMBS} bomb: rozwiązania zgadzają się z instrukcją i są jedyne`]() {
    everyBomb((bomb) => {
      for (const module of bomb.modules) {
        if (module.type === "kable") {
          assert.equal(module.solution, wireFromManual(bomb, module));
          assert(module.solution >= 0 && module.solution < module.wires.length);
        }
        if (module.type === "przycisk") {
          const { hold } = bomb.manual.przycisk.rules.find(({ when }) => agrees(when, bomb, module));
          assert.equal(module.solution.hold, hold);
          if (hold) assert.equal(module.solution.digit, bomb.manual.przycisk.release[module.strip]);
        }
        if (module.type === "symbole") {
          const fits = bomb.manual.symbole.filter((column) => module.symbols.every((s) => column.includes(s)));
          assert.equal(fits.length, 1);
          assert.deepEqual(module.solution, [...module.symbols].sort((x, y) => fits[0].indexOf(x) - fits[0].indexOf(y)));
        }
        if (module.type === "haslo") {
          const fits = bomb.manual.haslo.filter((word) => [...word].every((letter, i) => module.wheels[i].includes(letter)));
          assert.deepEqual(fits, [module.solution]);
          assert.notEqual(module.wheels.map((wheel) => wheel[0]).join(""), module.solution);
          for (const wheel of module.wheels) assert.equal(new Set(wheel).size, B.WHEEL_SIZE);
        }
        if (module.type === "swiatla") assert.equal(module.flashes.length, module.stages);
      }
    });
  },
  "instrukcja: każda reguła ma sens, a tabele nie mają powtórek"() {
    everyBomb(({ manual }) => {
      for (const count of [3, 4, 5, 6]) {
        const rules = manual.kable[count];
        assert.equal(rules.at(-1).when, null);
        assert.equal(rules.filter((rule) => rule.when === null).length, 1);
        for (const { when, cut } of rules) {
          if (cut.kind === "nth") assert(cut.n < count);
          // Kolor w poleceniu musi wynikać z warunku, inaczej takiego kabla mogłoby nie być.
          if (cut.color) assert([when, ...(when.all ?? [])].some((one) => ["one", "many", "last"].includes(one.kind) && one.color === cut.color));
        }
      }
      assert.equal(new Set(manual.przycisk.rules.map((rule) => rule.hold)).size, 2);
      assert.equal(new Set(Object.values(manual.przycisk.release)).size, B.STRIP_COLORS.length);
      for (const column of manual.symbole) assert.equal(new Set(column).size, B.COLUMN_SIZE);
      for (const row of manual.swiatla) assert.deepEqual(Object.values(row).sort(), [...B.LIGHT_COLORS].sort());
      assert.equal(new Set(manual.haslo).size, B.WORDS_SHOWN);
    });
  },
  "zasady przyjmują tylko dobre rozwiązanie, a po nich bomba jest rozbrojona"() {
    for (let i = 0; i < 600; i++) {
      const { r, bomb } = game(i * 7717 + 3, i % 3, 1 + (i % 5));
      bomb.modules.forEach((module, m) => {
        const good = [];
        if (module.type === "kable") module.wires.forEach((_, w) => accepts(r, "cut", { m, i: w }) && good.push(w));
        if (module.type === "przycisk") for (const hold of [true, false]) for (let digit = 0; digit < 10; digit++) if (accepts(r, "button", { m, hold, digit })) good.push(hold ? digit : "od razu");
        if (module.type === "symbole") module.symbols.forEach((_, s) => accepts(r, "symbol", { m, i: s }) && good.push(s));
        if (module.type === "swiatla") for (const color of B.LIGHT_COLORS) if (accepts(r, "light", { m, color })) good.push(color);
        if (module.type === "haslo") for (const word of bomb.manual.haslo) if (accepts(r, "word", { m, word })) good.push(word);
        assert.equal(new Set(good).size, 1, module.type);
        solve(r, bomb, m);
        assert.equal(r.state.game.solved[m], true, module.type);
      });
      assert.equal(r.state.phase, "end");
      assert.equal(r.state.game.result, "won");
      assert.equal(r.state.game.strikes, 0);
    }
  },
  "każdy telefon liczy tę samą bombę, a różne partie mają różne instrukcje"() {
    const again = (seed) => JSON.stringify(B.makeBomb(seed, 2, 3));
    const first = again(12345);
    for (let i = 0; i < 30; i++) again(i); // wypycha bombę z pamięci podręcznej
    assert.equal(again(12345), first);
    assert.notEqual(again(12346), first);
  },
  "każda osoba w centrali ma stronę, bez której bomby nie da się rozbroić"() {
    everyBomb((bomb, staff) => {
      const ids = NAMES.slice(0, staff);
      const hands = B.dealPages(bomb, ids, (n) => (bomb.batteries * 7 + 3) % n);
      assert.deepEqual(Object.values(hands).flat().sort(), [...bomb.pages].sort());
      for (const id of ids) assert(hands[id].some((page) => bomb.needed.includes(page)));
      const sizes = Object.values(hands).map((pages) => pages.length);
      assert(Math.max(...sizes) - Math.min(...sizes) <= 1);
    });
  },
  "strony instrukcji i opisy rozwiązań nie mają dziur"() {
    for (let i = 0; i < 300; i++) {
      const bomb = B.makeBomb(i * 31, i % 3, 1 + (i % 5));
      for (const text of [...bomb.pages.map((page) => pageMarkup(page, bomb)), ...bomb.modules.map(solutionMarkup)]) assert(!/undefined|null|NaN|Jeśli :/.test(text), text);
    }
    for (const page of Object.values(B.PAGES).flat()) assert(PAGE_NAMES[page]);
    for (const type of Object.keys(B.PAGES)) assert(MODULE_NAMES[type]);
    assert.equal(new Set(ZNAKI).size, ZNAKI.length);
  },
  "słowa mają po pięć liter bez polskich znaków i bez powtórek"() {
    assert(B.SLOWA.length >= 100);
    assert.equal(new Set(B.SLOWA).size, B.SLOWA.length);
    for (const word of B.SLOWA) assert(/^[A-Z]{5}$/.test(word), word);
  },
  "trzeci błąd to wybuch, a przecięty kabel nie liczy się drugi raz"() {
    const seed = [...Array(500).keys()].find((s) => B.makeBomb(s, 0, 2).modules.some((module) => module.type === "kable" && module.wires.length >= 5));
    const { r, bomb } = game(seed, 0, 2);
    const m = bomb.modules.findIndex((module) => module.type === "kable");
    const wrong = bomb.modules[m].wires.map((_, i) => i).filter((i) => i !== bomb.modules[m].solution);
    r.do("cut", "b", { m, i: wrong[0] }).do("cut", "b", { m, i: wrong[0] });
    assert.equal(r.state.game.strikes, 1);
    r.do("cut", "b", { m, i: wrong[1] }).do("cut", "b", { m, i: wrong[2] });
    assert.equal(r.state.phase, "end");
    assert.equal(r.state.game.result, "strikes");
    assert.deepEqual(r.state.stats, { won: 0, lost: 1 });
  },
  "po błędzie w światłach etap zaczyna się od nowa z innym wierszem tabeli"() {
    const seed = [...Array(500).keys()].find((s) => B.makeBomb(s, 1, 1).modules.some((module) => module.type === "swiatla"));
    const { r, bomb } = game(seed, 1, 1);
    const m = bomb.modules.findIndex((module) => module.type === "swiatla");
    const { flashes } = bomb.modules[m];
    const press = (color) => r.do("light", "b", { m, color });
    press(B.lightFor(bomb, flashes[0], 0));
    assert.equal(r.state.game.progress[m], 10);
    press(B.lightFor(bomb, flashes[0], 0));
    press(B.LIGHT_COLORS.find((color) => color !== B.lightFor(bomb, flashes[1], 0)));
    assert.equal(r.state.game.strikes, 1);
    assert.equal(r.state.game.progress[m], 10);
    for (let stage = 1; stage < flashes.length; stage++) for (let i = 0; i <= stage; i++) press(B.lightFor(bomb, flashes[i], 1));
    assert.equal(r.state.game.solved[m], true);
    assert.equal(r.state.game.strikes, 1);
  },
  "bombę rusza tylko saper, i tylko z aktualnym numerem ruchu"() {
    const { r, bomb } = game(11, 0, 2);
    const m = bomb.modules.findIndex((module) => module.type === "kable");
    const before = r.state;
    r.do("cut", "a", { m, i: bomb.modules[m].solution });
    r.do("cut", "b", { m, i: bomb.modules[m].solution, move: 0 });
    r.do("cut", "b", { m: 99, i: 0 }).do("symbol", "b", { m, i: 0 }).do("cut", "b", { m, i: 1.5 });
    assert.equal(r.state, before);
  },
  "koniec czasu to wybuch, a saper zmienia się co partię"() {
    const r = makeRoom(Z, ["a", "b", "c"]);
    const sappers = [];
    for (let i = 0; i < 6; i++) {
      r.do("start", "a");
      sappers.push(r.state.game.sapper);
      r.wait(300_000).do("czas", "a");
      assert.equal(r.state.game.result, "time");
      assert.equal(r.state.game.left, 0);
      r.do("lobby", "c");
    }
    assert.deepEqual(sappers, ["a", "b", "c", "a", "b", "c"]);
  },
  "gdy ktoś z centrali wychodzi, jego strony przechodzą dalej, a po saperze bombę bierze następna osoba"() {
    const { r, bomb } = game(5, 2, 3);
    r.state = { ...r.state, game: { ...r.state.game, pages: B.dealPages(bomb, ["a", "c", "d"], () => 0) } };
    r.do("leave", "c");
    assert.deepEqual(Object.values(r.state.game.pages).flat().sort(), [...bomb.pages].sort());
    r.do("leave", "b");
    assert.equal(r.state.phase, "play");
    const { sapper, pages } = r.state.game;
    assert(["a", "d"].includes(sapper) && !pages[sapper]);
    assert.deepEqual(Object.values(pages).flat().sort(), [...bomb.pages].sort());
    r.do("remove", sapper, { id: Object.keys(pages)[0] });
    assert.equal(r.state.phase, "lobby");
  },
  "akcje bez sensu nic nie zmieniają"() {
    const { r } = game(5, 2, 3);
    const before = r.state;
    for (const action of [...JUNK, { t: "cut", by: "b" }, { t: "word", by: "b", m: 0, word: 5 }]) assert.equal(Z.reduce(r.state, action, r.now), before);
  },
});
