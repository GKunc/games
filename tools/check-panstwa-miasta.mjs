// Sprawdza zasady gry Państwa-miasta. Uruchom z dowolnego katalogu: node tools/check-panstwa-miasta.mjs

import assert from "node:assert/strict";
import * as Z from "../games/panstwa-miasta/zasady.js";
import { timeLeft } from "../assets/js/zegar.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

const room = (ids = ["a", "b", "c"]) => makeRoom(Z, ids);
// Runda z podaną literą. answers: { id: odpowiedź na pierwszą kategorię }
function round(answers, letter = "K") {
  const r = room(Object.keys(answers)).do("start", "a").do("czas");
  r.state = { ...r.state, game: { ...r.state.game, letter } };
  for (const [id, text] of Object.entries(answers)) r.do("answers", id, { round: 1, list: [text] });
  return r.do("czas");
}
const pointsOf = (r, cat = 0) => {
  const out = {};
  for (const g of Z.categoryGroups(r.state, cat)) for (const id of g.ids) out[id] = g.points;
  return out;
};

runTests("Państwa-miasta", {
  "punkty: 15 za jedyną odpowiedź, 10 za niepowtórzoną, 5 za powtórzoną"() {
    assert.deepEqual(pointsOf(round({ a: "Kenia", b: "", c: "" })), { a: 15 });
    assert.deepEqual(pointsOf(round({ a: "Kenia", b: "Kuba", c: "kuba" })), { a: 10, b: 5, c: 5 });
    assert.deepEqual(pointsOf(round({ a: "Kenia", b: "Francja", c: "" })), { a: 15, b: 0 });
  },
  "powtórki bez wielkości liter, polskich znaków, spacji i myślników"() {
    for (const [x, y] of [["Lodz", "Łódź"], ["Nowy Jork", "nowy-jork"], ["ŻÓŁW", "zolw"]]) assert.equal(Z.plain(x), Z.plain(y));
    assert(Z.fitsLetter("Lodz", "Ł") && Z.fitsLetter("  żaba", "Z") && !Z.fitsLetter("Kraków", "L") && !Z.fitsLetter("", "L"));
  },
  "litery nie powtarzają się w partii"() {
    for (let i = 0; i < 40; i++) {
      const r = room().do("settings", "a", { settings: { rounds: 10, time: 60, hard: i % 2 === 0 } }).do("start", "a");
      while (!Z.isLastRound(r.state) || r.state.phase !== "table") {
        if (r.state.clock) r.do("czas");
        else r.do("next", "b");
      }
      const { used } = r.state.game;
      assert.equal(new Set(used).size, 10);
      if (i % 2) assert(used.every((l) => Z.LETTERS.includes(l)));
    }
  },
  "sprzeciw: głosują wszyscy poza autorem, przy remisie odpowiedź się liczy"() {
    const r = round({ a: "Kenia", b: "Kuba", c: "" });
    r.do("vote", "a", { cat: 0, id: "a", ok: false });
    assert.equal(pointsOf(r).a, 10);
    r.do("vote", "b", { cat: 0, id: "a", ok: false });
    assert.deepEqual(pointsOf(r), { a: 0, b: 15 });
    r.do("vote", "c", { cat: 0, id: "a", ok: true });
    assert.equal(pointsOf(r).a, 10);
    r.do("vote", "c", { cat: 0, id: "a", ok: false }).do("vote", "b", { cat: 0, id: "a", ok: null });
    assert.equal(pointsOf(r).a, 0);
    r.do("vote", "c", { cat: 0, id: "a", ok: null });
    assert.equal(pointsOf(r).a, 10);
  },
  "połączone odpowiedzi są powtórzone, a sprzeciw dotyczy wszystkich naraz"() {
    const r = round({ a: "Kraków", b: "Krakuf", c: "Kair", d: "" });
    r.do("vote", "c", { cat: 0, id: "b", ok: false }).do("same", "d", { cat: 0, a: "a", b: "b" });
    assert.deepEqual(pointsOf(r), { a: 0, b: 0, c: 15 });
    r.do("vote", "c", { cat: 0, id: "a", ok: null });
    assert.deepEqual(pointsOf(r), { a: 5, b: 5, c: 10 });
    r.do("split", "d", { cat: 0, id: "b" });
    assert.deepEqual(pointsOf(r), { a: 10, b: 10, c: 10 });
  },
  "stop skraca czas do 10 sekund, ale tylko komuś, kto ma wszystko"() {
    const r = room().do("start", "a").do("czas");
    const full = r.state.game.cats.map(() => "x");
    r.do("stop", "a", { round: 1, list: full.with(2, "  ") });
    assert.equal(r.state.game.stopper, null);
    r.wait(5000).do("stop", "a", { round: 1, list: full });
    assert.equal(r.state.game.stopper, "a");
    assert.equal(timeLeft(r.state.clock, r.now), Z.STOP_TIME);
    const late = room().do("start", "a").do("czas").wait(85_000);
    late.do("stop", "a", { round: 1, list: full });
    assert.equal(timeLeft(late.state.clock, late.now), 5000);
  },
  "spóźniona odpowiedź liczy się tylko przez chwilę"() {
    const r = round({ a: "Kenia", b: "" });
    r.wait(3000).do("answers", "b", { round: 1, list: ["Kuba"] });
    assert.deepEqual(pointsOf(r), { a: 10, b: 10 });
    r.wait(3000).do("answers", "b", { round: 1, list: ["Kanada"] });
    assert.equal(r.state.game.answers.b[0], "Kuba");
  },
  "punkty sumują się między rundami, a powrót do odpowiedzi ich nie podwaja"() {
    const r = round({ a: "Kenia", b: "" });
    while (r.state.phase === "review") r.do("next", "a");
    r.do("back", "a").do("next", "a").do("next", "a");
    assert.equal(r.state.phase, "letter");
    assert.equal(r.state.players.a.score, 15);
  },
  "podwójne dotknięcie przesuwa przegląd o jedną kategorię"() {
    const r = round({ a: "Kenia", b: "" });
    const { move } = r.state.game;
    r.do("next", "a", { move }).do("next", "b", { move });
    assert.equal(r.state.game.cat, 1);
  },
  "kategorie: od pięciu do ośmiu, własne bez powtórek"() {
    const r = room().do("own", "a", { name: " państwo " }).do("own", "a", { name: "Wymówka" }).do("cat", "b", { name: "Sport", on: true });
    assert.equal(r.state.settings.cats.length, 8);
    assert.deepEqual(r.state.settings.own, ["Wymówka"]);
    for (const name of r.state.settings.cats.slice(0, 4)) r.do("cat", "a", { name, on: false });
    assert.equal(r.do("start", "a").state.phase, "lobby");
  },
  "wyjście gracza w trakcie i dołączenie w trakcie"() {
    const r = room().do("start", "a").do("czas").do("leave", "c").do("join", "d", { name: "d" });
    r.do("answers", "d", { round: 1, list: ["coś"] }).do("czas");
    assert.deepEqual(Object.keys(r.state.game.answers), ["a", "b", "d"]);
    assert.equal(r.state.game.answers.d[0], "coś");
    r.do("leave", "a").do("leave", "b").do("leave", "d");
    assert.equal(r.state.phase, "lobby");
  },
  "śmieciowe akcje nie psują stanu"() {
    const r = round({ a: "Kenia", b: "Kuba" });
    for (const action of [...JUNK, { t: "vote", by: "a", cat: 99, id: "b", ok: true }, { t: "same", by: "a", cat: 0, a: "a", b: "zzz" }, { t: "answers", by: "a", round: 7, list: ["x"] }])
      assert.equal(Z.reduce(r.state, action, r.now), r.state);
  },
});
