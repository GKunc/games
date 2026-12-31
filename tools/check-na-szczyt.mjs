// Sprawdza grę „Na szczyt”: treść wyzwań (liczby, powtórki, jednoznaczność) i zasady
// (punkty, remisy, finał, wyjście gracza, zniknięcie ekranu, zmiana gospodarza).
// Uruchom z dowolnego katalogu: node tools/check-na-szczyt.mjs

import assert from "node:assert/strict";
import { PARY, SORTOWANIE, LUKI, NIE_PASUJE } from "../games/na-szczyt/tresc.js";
import { KATEGORIE } from "../games/quiz/pytania.js";
import * as Z from "../games/na-szczyt/zasady.js";

const low = (text) => text.toLocaleLowerCase("pl").trim();
const unique = (list, where) => {
  const seen = new Set();
  for (const item of list.map(low)) {
    assert(!seen.has(item), `powtórka w „${where}”: ${item}`);
    seen.add(item);
  }
};
const short = (text, max, where) => assert(text && text === text.trim() && text.length <= max, `zły tekst w „${where}”: „${text}”`);

// ---------- Treść wyzwań ----------

assert(PARY.length >= 10, "za mało zestawów par");
unique(PARY.map((s) => s.tytul), "tytuły par");
for (const { tytul, pary } of PARY) {
  assert(pary.length >= 15, `za mało par: ${tytul}`);
  // Każdy element występuje raz w całym zestawie, więc ma dokładnie jedną parę.
  unique(pary.flat(), tytul);
  for (const pair of pary) {
    assert.equal(pair.length, 2);
    for (const side of pair) short(side, 22, tytul);
  }
}

assert(SORTOWANIE.length >= 10, "za mało zestawów sortowania");
unique(SORTOWANIE.map((s) => s.tytul), "tytuły sortowania");
for (const { tytul, grupy, hasla } of SORTOWANIE) {
  assert.equal(grupy.length, 2);
  assert.equal(hasla.length, 2);
  unique(hasla.flat(), tytul);
  for (const list of hasla) {
    assert(list.length >= 13, `za mało haseł: ${tytul}`);
    for (const text of list) short(text, 26, tytul);
  }
  assert(hasla.flat().every((text) => (text.match(/_/g) ?? []).length === (hasla.flat()[0].includes("_") ? 1 : 0)), `luki: ${tytul}`);
}
// Działania da się policzyć: grupa musi się zgadzać.
const sums = SORTOWANIE.find((s) => s.grupy[0].startsWith("Mniej niż"));
sums.hasla.forEach((list, g) =>
  list.forEach((text) => {
    const [a, op, b] = text.split(" ");
    const value = { "×": a * b, "−": a - b, "+": +a + +b, ":": a / b }[op];
    assert(g ? value > 50 : value < 50, `złe działanie: ${text} = ${value}`);
  }),
);

assert(LUKI.length > 100, "za mało zdań z luką");
unique(LUKI.map((t) => t[0]), "luki");
for (const [text, ...words] of LUKI) {
  assert.equal(text.split("___").length, 2, `jedna luka: ${text}`);
  assert.equal(words.length, 3, text);
  unique(words, text);
  short(text, 90, "luki");
  words.forEach((w) => short(w, 18, text));
}

assert(NIE_PASUJE.length > 100, "za mało zadań „Co nie pasuje”");
unique(NIE_PASUJE.map((t) => t[0]), "co nie pasuje");
unique(NIE_PASUJE.map((t) => [...t.slice(1)].sort().join("|")), "co nie pasuje: zestawy");
for (const [label, ...words] of NIE_PASUJE) {
  assert.equal(words.length, 4, label);
  unique(words, label);
  short(label, 45, "co nie pasuje");
  words.forEach((w) => short(w, 24, label));
}
console.log(`Treść: ${PARY.length} zestawów par, ${SORTOWANIE.length} sortowania, ${LUKI.length} luk, ${NIE_PASUJE.length} „Co nie pasuje”.`);

// ---------- Zasady ----------

// Powtarzalne losowanie, żeby błąd dało się odtworzyć.
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pokój z zegarem, który przesuwa test.
function room(names, seed = 1) {
  const random = seeded(seed);
  const r = {
    now: 1_000_000,
    state: Z.emptyState(),
    do(t, by, extra = {}) {
      r.state = Z.reduce(r.state, { t, by, s: r.state.stage, ...extra }, { now: r.now, random });
      return r;
    },
    wait(ms) {
      r.now += ms;
      return r;
    },
    // Czas etapu mija do końca.
    timeout() {
      r.wait(Z.remaining(r.state.clock, r.now) + 1500);
      return r.do("czas", "x");
    },
    until(phase, limit = 200) {
      while (r.state.phase !== phase) {
        assert(limit-- > 0, `nie doszło do etapu ${phase}`);
        r.timeout();
      }
      return r;
    },
    // Odpowiedź po podanym czasie od pokazania odpowiedzi.
    answer(id, ms, good = true) {
      const { ok } = r.state.game.question;
      const spent = r.state.clock.total - Z.remaining(r.state.clock, r.now) - Z.READ_TIME;
      r.wait(ms - spent);
      return r.do("odpowiedz", id, { c: good ? ok : (ok + 1) % 4 });
    },
    ready() {
      for (const id of Z.inRound(r.state)) r.do("gotowe", id);
      return r;
    },
  };
  r.do("ekran", "tv");
  for (const name of names) r.do("join", name, { name });
  return r;
}
// Ustawia wynik i przeskakuje do finału, żeby nie grać dziewięciu pytań w każdym teście.
function atFinal(scores, seed) {
  const r = room(Object.keys(scores), seed);
  r.do("start", "tv").until("scores");
  const players = Object.fromEntries(Object.entries(r.state.players).map(([id, p]) => [id, { ...p, score: scores[id] }]));
  r.state = { ...r.state, players, game: { ...r.state.game, round: 10 } };
  return r.until("finalBrief");
}
const steps = (r) => Object.fromEntries(Object.entries(r.state.players).map(([id, p]) => [id, p.step]));

const tests = {
  "punkty: od 1000 do 500"() {
    assert.equal(Z.points(0), 1000);
    assert.equal(Z.points(Z.ANSWER_TIME / 2), 750);
    assert.equal(Z.points(Z.ANSWER_TIME), 500);
  },

  "start wymaga ekranu i dwóch osób"() {
    const r = room(["ala"]);
    assert.equal(r.do("start", "ala").state.phase, "lobby");
    r.do("join", "ola", { name: "ola" }).do("ekran-koniec", "tv");
    assert.equal(r.do("start", "ala").state.phase, "lobby");
    r.do("ekran", "tv").do("start", "ala");
    assert.equal(r.state.phase, "start");
  },

  "najwyżej 8 osób, imiona bez powtórek, ekran nie gra"() {
    const r = room([..."abcdefghi"]);
    assert.equal(Object.keys(r.state.players).length, 8);
    assert.equal(new Set(Object.values(r.state.players).map((p) => p.color)).size, 8);
    const s = room(["ala"]);
    s.do("join", "x", { name: "ALA" }).do("join", "tv", { name: "Telewizor" }).do("ekran", "drugi");
    assert.deepEqual(Object.keys(s.state.players), ["ala"]);
    assert.equal(s.state.screen.id, "tv");
  },

  "głosowanie: większość, remis i brak głosów"() {
    for (let seed = 1; seed <= 20; seed++) {
      const r = room(["a", "b", "c"], seed).do("start", "tv").ready();
      assert.equal(r.state.phase, "vote");
      assert.equal(new Set(r.state.game.cats).size, 4);
      const { cats } = r.state.game;
      r.do("glos", "a", { c: 2 }).do("glos", "a", { c: 0 }).do("glos", "b", { c: 1 }).do("glos", "c", { c: 2 });
      assert.equal(r.state.phase, "voted");
      assert.equal(r.state.game.cat, cats[2]);

      const tie = room(["a", "b"], seed).do("start", "tv").ready();
      tie.do("glos", "a", { c: 0 }).do("glos", "b", { c: 3 });
      assert(tie.state.game.tie && [cats[0], cats[3]].length === 2);
      assert([tie.state.game.cats[0], tie.state.game.cats[3]].includes(tie.state.game.cat));

      const none = room(["a", "b"], seed).do("start", "tv").ready().timeout();
      assert(none.state.game.cats.includes(none.state.game.cat));
    }
  },

  "zagrywki: tylko z ręki, nie w siebie, kumulują się"() {
    const r = room(["a", "b", "c"]).do("start", "tv").ready().until("tricks");
    for (const hand of Object.values(r.state.game.hands)) assert.equal(new Set(hand).size, 3);
    r.state = { ...r.state, game: { ...r.state.game, hands: { a: ["lod", "echo", "bloto"], b: ["lod", "bloto", "duet"], c: ["duet", "lod", "echo"] } } };
    r.do("zagrywka", "a", { k: "lawina", target: "b" }).do("zagrywka", "a", { k: "lod", target: "a" });
    assert.deepEqual(r.state.game.plays, {});
    r.do("zagrywka", "a", { k: "lod", target: "c" }).do("zagrywka", "b", { k: "lod", target: "c" }).do("zagrywka", "c", { k: "duet", target: "a" });
    assert.equal(r.state.phase, "question");
    assert.deepEqual(r.state.game.hits.c.map((h) => h.k), ["lod", "lod"]);
    assert.equal(r.state.game.hits.a.length, 2);
    assert.notEqual(r.state.game.hits.a[0].k, r.state.game.hits.a[1].k);
    assert.equal(r.state.game.hits.b, undefined);
  },

  "echo podwaja punkty wszystkim, dwa echa nie dają więcej"() {
    const r = room(["a", "b", "c"]).do("start", "tv").ready().until("tricks");
    r.state = { ...r.state, game: { ...r.state.game, hands: { a: ["echo"], b: ["echo"], c: ["lod"] } } };
    r.do("zagrywka", "a", { k: "echo" }).do("zagrywka", "b", { k: "echo" }).do("zagrywka", "c");
    r.answer("a", 0).answer("b", 7500).answer("c", 9000, false);
    assert.equal(r.state.phase, "reveal");
    assert.deepEqual(r.state.game.gains, { a: 2000, b: 1500, c: 0 });
  },

  "odpowiedź: nie przed czasem, tylko raz, brak odpowiedzi to zero"() {
    const r = room(["a", "b"]).do("start", "tv").ready().until("question");
    r.wait(2000).do("odpowiedz", "a", { c: 0 });
    assert.deepEqual(r.state.game.answers, {});
    r.answer("a", 3000).do("odpowiedz", "a", { c: 0 });
    assert.equal(Object.keys(r.state.game.answers).length, 1);
    r.timeout();
    assert.deepEqual(r.state.game.gains, { a: 900, b: 0 });
  },

  "czas: za wczesne zgłoszenie i zgłoszenie z poprzedniego etapu nic nie zmienia"() {
    const r = room(["a", "b"]).do("start", "tv").ready();
    const before = r.state;
    assert.equal(r.wait(5000).do("czas", "a").state, before);
    assert.equal(r.wait(6000).do("czas", "a", { s: before.stage - 1 }).state, before);
    assert.notEqual(r.do("czas", "a").state, before);
  },

  "12 rund w dobrej kolejności, dwa różne wyzwania, stan poniżej 64 KB"() {
    for (let seed = 1; seed <= 30; seed++) {
      const r = room([..."abcdefgh"], seed).do("start", "tv");
      const seen = {};
      let biggest = 0;
      for (let i = 0; i < 400 && r.state.phase !== "end"; i++) {
        const { round } = r.state.game;
        seen[round] ??= r.state.phase === "start" ? undefined : r.state.phase;
        biggest = Math.max(biggest, JSON.stringify({ type: "state", state: r.state }).length);
        r.timeout();
      }
      assert.equal(r.state.phase, "end");
      assert.deepEqual(Object.values(seen), ["vote", "vote", "vote", "brief", "vote", "vote", "vote", "brief", "vote", "vote", "vote", "finalBrief"]);
      assert(biggest < 20_000, `duży stan: ${biggest}`);
    }
    const r = room(["a", "b"]).do("start", "tv");
    assert.notEqual(r.state.game.challenges[0], r.state.game.challenges[1]);
  },

  "wyzwania: każde da się rozwiązać, a postęp nie może się cofać"() {
    const kinds = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const r = room(["a", "b"], seed).do("start", "tv").until("brief");
      const { challenge } = r.state.game;
      const { tasks, points } = Z.CHALLENGES[challenge.kind];
      kinds.add(challenge.kind);
      if (challenge.kind === "pary") {
        assert.equal(challenge.boards.length, 3);
        for (const b of challenge.boards) assert.deepEqual([...b.order].sort(), [0, 1, 2, 3, 4]);
      } else {
        assert.equal(challenge.items.length, tasks);
        if (challenge.kind === "luki")
          for (const i of challenge.items) assert(LUKI.some((l) => l[0] === i.label && l[1] === i.options[i.ok]));
        if (challenge.kind === "odmieniec")
          for (const i of challenge.items) assert(NIE_PASUJE.some((l) => l[0] === i.label && l[4] === i.options[i.ok]));
        if (challenge.kind === "sortowanie") {
          const set = SORTOWANIE.find((s) => s.tytul === challenge.title);
          for (const [text, g] of challenge.items) assert(set.hasla[g].includes(text));
        }
      }
      r.ready();
      assert.equal(r.state.phase, "challenge");
      const start = r.state.players.a.score;
      r.do("postep", "a", { done: 5, good: 4 }).do("postep", "a", { done: 4, good: 4 }).do("postep", "a", { done: 6, good: 7 }).do("postep", "a", { done: 999, good: 5 });
      assert.deepEqual(r.state.game.progress.a, { done: 5, good: 4, end: false });
      r.do("postep", "b", { done: tasks, good: tasks }).do("postep", "a", { done: 6, good: 5, end: true });
      assert.equal(r.state.phase, "result");
      assert.equal(r.state.players.a.score, start + 5 * points);
      assert.equal(r.state.game.gains.b, tasks * points);
    }
    assert.equal(kinds.size, 4);
  },

  "pytania nie wracają, dopóki są nowe"() {
    const r = room(["a", "b"], 5);
    const asked = [];
    for (let game = 0; game < 5; game++) {
      r.do("start", "tv");
      let last = null;
      for (let i = 0; i < 400 && r.state.phase !== "end"; i++) {
        const q = r.state.game.question;
        if (r.state.phase === "question" && q !== last) asked.push((last = q).cat + q.q);
        r.timeout();
      }
    }
    assert.equal(asked.length, 5 * (9 + Z.FINAL_QUESTIONS));
    assert.equal(new Set(asked).size, asked.length);
    // Wyczerpana kategoria zaczyna się od nowa zamiast blokować grę.
    const cat = KATEGORIE[0];
    r.state = { ...r.state, used: { ...r.state.used, ...Object.fromEntries(KATEGORIE.map((k) => [k.id, k.pytania.map((_, n) => n)])) } };
    r.do("start", "tv").until("question");
    assert(cat && r.state.game.question.q);
  },

  "finał: miejsca startowe proporcjonalne, same zera na ósmym stopniu"() {
    assert.deepEqual(Z.startSteps({ a: { score: 8000 }, b: { score: 7999 }, c: { score: 4000 }, d: { score: 0 } }), { a: 8, b: 7, c: 4, d: 0 });
    assert.deepEqual(Z.startSteps({ a: { score: 0 }, b: { score: 0 } }), { a: 8, b: 8 });
    assert.deepEqual(steps(atFinal({ a: 9000, b: 4500, c: 0 })), { a: 8, b: 4, c: 0 });
  },

  "finał: 4, 3, 2, 1, 1 stopień według szybkości i zagrywki ze schronisk"() {
    const r = atFinal({ a: 8000, b: 4000, c: 4000, d: 4000, e: 4000, f: 4000 }).ready();
    assert.equal(r.state.phase, "question");
    r.answer("b", 1000).answer("a", 2000).answer("c", 3000).answer("d", 4000).answer("e", 5000).answer("f", 6000, false);
    assert.equal(r.state.phase, "climb");
    assert.deepEqual(steps(r), { a: 11, b: 8, c: 6, d: 5, e: 5, f: 4 });
    assert.deepEqual(Object.keys(r.state.game.found).sort(), ["a", "b", "c", "d", "e"]);
    assert(Object.values(r.state.game.found).flat().every((k) => k !== "echo"));
    r.timeout();
    assert.equal(r.state.phase, "finalTricks");
    const [k] = r.state.game.hands.a;
    r.do("zagrywka", "f", { k, target: "a" });
    assert.equal(r.state.game.plays.f, undefined);
    r.do("zagrywka", "a", { k, target: "f" }).timeout();
    assert.equal(r.state.phase, "question");
    assert(r.state.game.hits.f.length >= 1);
    assert(Object.values(r.state.players).every((p) => !p.items.length));
    assert.deepEqual(r.state.game.echo, []);
  },

  "finał: kilka osób na szczycie w tym samym pytaniu, wygrywa najszybsza"() {
    const r = atFinal({ a: 100, b: 100, c: 100 }).ready();
    const at = (step) => Object.fromEntries(Object.entries(r.state.players).map(([id, p]) => [id, { ...p, step }]));
    r.state = { ...r.state, players: at(19) };
    r.answer("c", 1000).answer("a", 1200).answer("b", 1300);
    assert.deepEqual(steps(r), { a: 20, b: 20, c: 20 });
    r.timeout();
    assert.equal(r.state.phase, "end");
    assert.deepEqual(r.state.game.result.map((p) => [p.id, p.place]), [["c", 1], ["a", 2], ["b", 2]]);
    assert(r.state.game.summit);
  },

  "finał: po 12 pytaniach wygrywa najwyżej stojąca osoba, remis rozstrzygają punkty"() {
    const r = atFinal({ a: 5000, b: 5000, c: 4999 });
    let asked = 0;
    while (r.state.phase !== "end") {
      if (r.state.phase === "question") asked++;
      r.timeout();
    }
    assert.equal(asked, Z.FINAL_QUESTIONS);
    assert.deepEqual(r.state.game.result.map((p) => [p.id, p.place]), [["a", 1], ["b", 1], ["c", 3]]);
    assert(!r.state.game.summit);
  },

  "wyjście gracza domyka etap, a powrót pod tym samym imieniem oddaje wynik"() {
    const r = room(["a", "b", "c"]).do("start", "tv").ready().until("question");
    r.answer("a", 0).answer("b", 0).do("leave", "c");
    assert.equal(r.state.phase, "reveal");
    r.do("leave", "a");
    r.do("join", "nowe-a", { name: "A" });
    assert.equal(r.state.players["nowe-a"].score, 1000);
    r.do("leave", "nowe-a").do("leave", "b");
    assert.equal(r.state.phase, "lobby");
    assert.equal(r.state.game, null);
  },

  "cel zagrywki wyszedł, gra toczy się dalej"() {
    const r = room(["a", "b", "c"]).do("start", "tv").ready().until("tricks");
    r.state = { ...r.state, game: { ...r.state.game, hands: { a: ["lod"], b: ["lod"], c: ["lod"] } } };
    r.do("zagrywka", "a", { k: "lod", target: "b" }).do("leave", "b").do("zagrywka", "c");
    assert.equal(r.state.phase, "question");
    assert.deepEqual(r.state.game.hits, {});
  },

  "usunięta osoba nie wraca sama"() {
    const r = room(["a", "b"]).do("kick", "a", { id: "b" }).do("join", "b", { name: "b" });
    assert.deepEqual(Object.keys(r.state.players), ["a"]);
  },

  "spóźniona osoba czeka do następnej rundy i ma wynik ostatniej osoby"() {
    const r = room(["a", "b"]).do("start", "tv").ready().until("question");
    r.do("join", "z", { name: "z" });
    r.wait(5000).do("odpowiedz", "z", { c: 0 });
    assert.deepEqual(r.state.game.answers, {});
    r.answer("a", 6000).answer("b", 6000);
    assert.equal(r.state.phase, "reveal");
    r.do("join", "y", { name: "y" });
    assert.equal(r.state.players.y.score, 0);
    r.until("vote").do("glos", "z", { c: 1 });
    assert.equal(r.state.game.votes.z, 1);
    const f = atFinal({ a: 100, b: 50 }).ready();
    f.do("join", "z", { name: "z" });
    assert.equal(f.state.players.z.step, 4);
    f.until("climb").until("end");
    assert.equal(f.state.game.result.length, 3);
  },

  "zniknięcie ekranu zatrzymuje zegar i ruchy"() {
    const r = room(["a", "b"]).do("start", "tv").ready();
    r.wait(6000).do("brak-ekranu", "a", { lost: 5000 });
    assert(Z.isPaused(r.state));
    assert.equal(r.state.clock.left, 9000);
    r.wait(600_000).do("czas", "a").do("glos", "a", { c: 1 });
    assert.equal(r.state.phase, "vote");
    assert.deepEqual(r.state.game.votes, {});
    r.do("ekran", "tv");
    assert.equal(Z.remaining(r.state.clock, r.now), 9000);
    assert.equal(r.do("glos", "a", { c: 1 }).state.game.votes.a, 1);
  },

  "rolę ekranu przejmuje inne urządzenie, także gracz"() {
    const r = room(["a", "b", "c"]).do("start", "tv").ready().until("question");
    r.wait(6000).do("ekran-koniec", "tv").do("ekran", "c");
    assert.equal(r.state.screen.id, "c");
    assert.deepEqual(Object.keys(r.state.players), ["a", "b"]);
    assert(!Z.isPaused(r.state));
    r.do("ekran", "tv");
    assert.equal(r.state.screen.id, "c");
    r.answer("a", 7000).answer("b", 7000);
    assert.equal(r.state.phase, "reveal");
  },

  "ktoś wychodzi, gdy nie ma ekranu: etap domyka się po jego powrocie"() {
    const r = room(["a", "b", "c"]).do("start", "tv").ready();
    r.do("glos", "a", { c: 1 }).do("glos", "b", { c: 1 }).do("ekran-koniec", "tv").do("leave", "c");
    assert.equal(r.state.phase, "vote");
    assert.equal(r.do("ekran", "tv").state.phase, "voted");
  },

  "zmiana gospodarza: liczy się jego zegar, a czasu nie ubywa"() {
    const r = room(["a", "b"]).do("start", "tv").ready();
    r.wait(4000).do("glos", "a", { c: 1 });
    r.now -= 3_600_000; // nowe urządzenie ma zegar cofnięty o godzinę
    r.do("gospodarz", "b", { epoch: "b" });
    assert.equal(Z.remaining(r.state.clock, r.now), 6000);
    r.do("gospodarz", "b", { epoch: "b", left: -20 });
    assert.equal(Z.remaining(r.state.clock, r.now), 4000);
    r.wait(4000).do("czas", "b");
    assert.equal(r.state.phase, "voted");
  },

  "śmieciowe akcje nie psują stanu"() {
    const r = room(["a", "b"]).do("start", "tv").ready();
    const before = r.state;
    for (const action of [null, {}, { t: "join" }, { t: "glos", by: "a", s: before.stage, c: "1" }, { t: "zagrywka", by: "a", s: before.stage, k: "x" }, { t: "kick", by: "obcy", id: "a" }, { t: "koniec", by: "obcy" }])
      assert.equal(Z.reduce(before, action, { now: r.now }), before);
  },
};

let failed = 0;
for (const [name, test] of Object.entries(tests)) {
  try {
    test();
  } catch (error) {
    failed++;
    console.log(`BŁĄD: ${name}\n  ${error.message}\n  ${error.stack.split("\n").find((l) => l.includes("check-na-szczyt.mjs:"))?.trim()}`);
  }
}
if (failed) process.exit(1);
console.log(`Zasady: ${Object.keys(tests).length} testów przechodzi.`);
