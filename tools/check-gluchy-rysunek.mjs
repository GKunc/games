// Sprawdza zasady, zapis rysunków i zdania gry Głuchy rysunek. Uruchom z dowolnego katalogu: node tools/check-gluchy-rysunek.mjs

import assert from "node:assert/strict";
import * as R from "../games/gluchy-rysunek/rysunek.js";
import * as Z from "../games/gluchy-rysunek/zasady.js";
import { ZDANIA } from "../games/gluchy-rysunek/zdania.js";
import { seeded } from "../assets/js/losowe.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

const people = (n) => Array.from({ length: n }, (_, i) => `os${i}`);
const begin = (n) => {
  const ids = people(n);
  return makeRoom(Z, ids).do("start", ids[0]);
};
const send = (r, id, extra = {}) => r.do("link", id, { game: r.state.game.id, step: r.state.game.step, text: `opis ${id} ${r.state.game.step}`, ...extra });
const stepOnce = (r) => {
  for (const id of Z.pending(r.state)) send(r, id);
};
// Kolejne ogniwa na przemian, żadna osoba dwa razy, rysunek pod właściwym kluczem.
function checkChains(game) {
  game.chains.forEach((chain, c) => {
    const real = Z.links(game, c);
    real.forEach((link, i) => assert.equal(link.kind, i % 2 ? "draw" : "text"));
    assert.equal(new Set(real.map((link) => link.by)).size, real.length);
    chain.forEach((link, step) => link && assert.equal(link.by, Z.personAt(game, c, step)));
    chain.forEach((link, step) => link?.key && assert.equal(link.key, `${game.id}-${c}-${step}`));
  });
}

const wave = (n, seed = 1) => {
  const int = seeded(seed);
  let [x, y] = [500, 500];
  return Array.from({ length: n }, () => [(x = Math.min(999, Math.max(0, x + int(41) - 20))), (y = Math.min(999, Math.max(0, y + int(41) - 20)))]);
};

runTests("Głuchy rysunek", {
  "przydział dla 4–10 osób: każdy łańcuch u każdej osoby raz, a w etapie każdy ma jeden"() {
    for (let n = 4; n <= 10; n++) {
      const game = { order: people(n) };
      const steps = [...Array(n).keys()];
      for (const c of steps) assert.equal(new Set(steps.map((s) => Z.personAt(game, c, s))).size, n);
      for (const s of steps) assert.equal(new Set(steps.map((c) => Z.personAt(game, c, s))).size, n);
      for (const id of game.order) for (const s of steps) assert.equal(Z.personAt(game, Z.chainOf(game, id, s), s), id);
      for (const c of steps) assert.equal(Z.personAt(game, c, 0), game.order[c]);
      // Przy parzystej liczbie osób nikt nie dostaje dwa razy czegoś od tej samej osoby.
      const pairs = new Set(steps.flatMap((c) => steps.slice(1).map((s) => `${Z.personAt(game, c, s - 1)}>${Z.personAt(game, c, s)}`)));
      if (n % 2 === 0) assert.equal(pairs.size, n * (n - 1));
    }
  },
  "cała gra: tyle ogniw, ile osób, na przemian tekst i rysunek, a potem finał"() {
    for (let n = 4; n <= 10; n++) {
      const r = begin(n);
      for (let step = 0; step < n; step++) {
        assert.equal(r.state.game.step, step);
        assert(Object.keys(r.state.players).every((id) => Z.taskOf(r.state, id).kind === (step % 2 ? "draw" : "text")));
        stepOnce(r);
      }
      assert.equal(r.state.phase, "show");
      checkChains(r.state.game);
      assert(r.state.game.chains.every((chain) => chain.length === n));
      let presses = 0;
      while (r.state.phase === "show") {
        const { chain, links } = r.state.game.show;
        r.do("more", r.state.game.order[chain], { chain, links });
        assert(++presses <= n * n);
      }
      assert.equal(presses, n * n);
      assert.equal(r.state.phase, "end");
      assert(JSON.stringify(r.state).length < 25_000);
      assert.equal(r.do("lobby", "os1").state.phase, "lobby");
    }
  },
  "do rysowania widać zdanie, a do opisania rysunek z poprzedniego etapu"() {
    const r = begin(5);
    stepOnce(r);
    for (const id of r.state.game.order) {
      const { chain, from } = Z.taskOf(r.state, id);
      assert.equal(from.text, `opis ${r.state.game.order[chain]} 0`);
      assert.notEqual(from.by, id);
    }
    stepOnce(r);
    for (const id of r.state.game.order) assert.equal(Z.taskOf(r.state, id).from.key, Z.itemKey(r.state.game, Z.taskOf(r.state, id).chain, 1));
  },
  "koniec czasu: szkic idzie dalej, a bez szkicu pusta kartka"() {
    const r = begin(4);
    const [a, b, c] = r.state.game.order;
    send(r, a).do("czas", b);
    // Bez pierwszego zdania łańcuch dostaje wylosowane.
    assert(r.state.game.chains.every((chain) => chain[0].text));
    assert(ZDANIA.includes(r.state.game.chains[1][0].text));
    assert.equal(r.state.game.step, 1);
    send(r, b, { draft: true });
    assert.equal(Z.pending(r.state).length, 4);
    send(r, c).do("czas", a);
    const at = (id) => r.state.game.chains[Z.chainOf(r.state.game, id, 1)][1];
    assert.equal(at(b).key, Z.itemKey(r.state.game, Z.chainOf(r.state.game, b, 1), 1));
    assert(at(c).key && !at(c).blank);
    assert.deepEqual(at(a), { by: a, kind: "draw", blank: true });
    assert.deepEqual(r.state.game.drafts, {});
    // Po pustej kartce kolej na tekst, tak jak po zwykłym rysunku.
    assert(r.state.game.order.every((id) => Z.taskOf(r.state, id).kind === "text"));
  },
  "czas etapu zależy od zadania i od tempa"() {
    const r = makeRoom(Z, people(4)).do("set", "os1", { pace: "slow" }).do("start", "os1");
    assert.equal(r.state.clock.left, 90_000);
    stepOnce(r);
    assert.equal(r.state.clock.left, 150_000);
    stepOnce(r);
    assert.equal(r.state.clock.left, 80_000);
  },
  "poprawianie: ogniwo wraca, a gdy zabraknie czasu, liczy się poprzednia wersja"() {
    const r = begin(4);
    const [a, b, c, d] = r.state.game.order;
    send(r, a, { text: "Pierwsza wersja." }).do("redo", a, { step: 0 });
    assert.equal(Z.taskOf(r.state, a).done, false);
    send(r, b);
    send(r, c);
    send(r, d);
    assert.equal(r.state.game.step, 0);
    r.do("czas", b);
    assert.equal(r.state.game.chains[0][0].text, "Pierwsza wersja.");
  },
  "spóźnione, cudze i puste odpowiedzi nic nie zmieniają"() {
    const r = begin(4);
    const [a] = r.state.game.order;
    send(r, a, { text: "   " });
    assert.equal(Z.pending(r.state).length, 4);
    stepOnce(r);
    const before = r.state;
    send(r, a, { step: 0 });
    send(r, a, { game: "inna" });
    send(r, "obcy");
    r.do("redo", a, { step: 1 }).do("more", a, { chain: 0, links: 1 }).do("lobby", a).do("set", a, { pace: "fast" });
    assert.equal(r.state, before);
  },
  "wyjścia w trakcie: gra idzie dalej, a łańcuchy nadal są na przemian"() {
    for (let seed = 0; seed < 400; seed++) {
      const int = seeded(seed);
      const n = 4 + int(7);
      const r = begin(n);
      let left = 0;
      while (r.state.phase === "work") {
        const ids = Z.pending(r.state);
        const id = ids[int(ids.length)];
        const what = int(12);
        if (what === 0) {
          r.do("leave", id);
          left++;
        } else if (what === 1) {
          // Ktoś wraca albo dosiada się nowa osoba.
          const back = r.state.game.order.find((other) => !r.state.players[other]) ?? "nowa";
          r.do("join", back, { name: back });
        } else if (what === 2) r.do("czas", id);
        else send(r, id, { draft: int(5) === 0 });
      }
      if (r.state.phase === "lobby") {
        assert(left >= n - 1);
        continue;
      }
      checkChains(r.state.game);
      while (r.state.phase === "show") {
        const { chain, links } = r.state.game.show;
        const presser = Object.keys(r.state.players).find((id) => Z.canReveal(r.state, id));
        if (presser) r.do("more", presser, { chain, links });
        else r.do("czas", "nikt");
      }
      assert.equal(r.state.phase, "end");
    }
  },
  "finał: tempo ustala właściciel łańcucha, a gdy milczy, każdy"() {
    const r = begin(4);
    for (let i = 0; i < 4; i++) stepOnce(r);
    const [a, b] = r.state.game.order;
    r.do("more", b, { chain: 0, links: 1 });
    assert.equal(r.state.game.show.links, 1);
    r.do("more", a, { chain: 0, links: 1 }).do("more", a, { chain: 0, links: 1 }); // podwójne dotknięcie
    assert.equal(r.state.game.show.links, 2);
    r.do("czas", b).do("more", b, { chain: 0, links: 2 });
    assert.deepEqual(r.state.game.show, { chain: 0, links: 3, open: false });
    r.do("leave", a);
    assert(Z.canReveal(r.state, b));
    assert.equal(r.state.phase, "show");
  },
  "rysunek: zapis i odczyt dają to samo"() {
    const strokes = [
      { color: 0, width: 0, points: [[0, 0], [999, 999]] },
      { color: 7, width: 1, points: [[500, 1]] },
      { color: R.ERASER, width: 2, points: wave(50) },
    ];
    assert.deepEqual(R.decode(R.encode(strokes)), strokes);
    assert.deepEqual(R.decode(""), []);
    for (const junk of [null, 5, "xx", "00", "00abc", "9000000000", "0<script>"]) assert.deepEqual(R.decode(junk), []);
    assert.equal(R.decode("000000.zzz.01zzzz").length, 2);
    assert.deepEqual(R.decode("01zzzz")[0].points, [[999, 999]]);
  },
  "rysunek: upraszczanie zostawia kształt, a wielki rysunek mieści się w schowku"() {
    const line = Array.from({ length: 200 }, (_, i) => [i * 4, i * 2]);
    assert.deepEqual(R.simplify(line), [line[0], line[199]]);
    const circle = Array.from({ length: 400 }, (_, i) => [500 + 300 * Math.cos(i / 63.6), 500 + 300 * Math.sin(i / 63.6)]);
    const simple = R.simplify(circle);
    assert(simple.length > 15 && simple.length < 60, String(simple.length));
    assert(simple.every(([x, y]) => Math.abs(Math.hypot(x - 500, y - 500) - 300) < 0.01));
    const huge = Array.from({ length: 150 }, (_, i) => ({ color: i % 9, width: i % 3, points: wave(400, i + 1) }));
    const text = R.encode(huge);
    assert(text.length <= R.MAX_TEXT, String(text.length));
    assert(R.decode(text).length > 100);
  },
  "zdania: co najmniej 150, bez powtórek, krótkie i porządnie zapisane"() {
    assert(ZDANIA.length >= 150, String(ZDANIA.length));
    assert.equal(new Set(ZDANIA.map((s) => s.toLowerCase())).size, ZDANIA.length);
    for (const s of ZDANIA) assert(/^\p{Lu}[^.]{12,99}\.$/u.test(s) && s === Z.cleanText(s), s);
  },
  "akcje bez sensu nic nie zmieniają"() {
    const r = begin(4);
    const before = r.state;
    for (const action of [...JUNK, { t: "link", by: "os0" }, { t: "redo", by: "os0", step: 0 }]) assert.equal(Z.reduce(r.state, action, r.now), before);
  },
});
