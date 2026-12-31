// Sprawdza zasady i listę skal gry Na skali. Uruchom z dowolnego katalogu: node tools/check-na-skali.mjs

import assert from "node:assert/strict";
import * as Z from "../games/na-skali/zasady.js";
import { SKALE } from "../games/na-skali/skale.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

const room = (ids = ["a", "b", "c", "d"]) => makeRoom(Z, ids);
const mates = (r) => Z.teamOf(r.state, r.state.game.team).filter((id) => id !== r.state.game.giver);
const rivals = (r) => Z.teamOf(r.state, 1 - r.state.game.team);
// Cała runda: wskazówka w odległości off od celu i obstawiona strona.
function round(r, off, side = "left") {
  r.do("clue", r.state.game.giver, { text: "hasło" });
  r.state = { ...r.state, game: { ...r.state.game, target: 50 } };
  r.do("aim", mates(r)[0], { at: 50 + off, round: r.state.game.round }).do("lock", mates(r)[0]);
  return r.do("side", rivals(r)[0], { side }).do("reveal", rivals(r)[0]);
}

runTests("Na skali", {
  "lista skal: co najmniej 120, bez powtórek i pustych końców"() {
    assert(SKALE.length >= 120);
    const seen = new Set();
    for (const pair of SKALE) {
      assert.equal(pair.length, 2);
      assert(pair.every((end) => end === end.trim() && end && end.length <= 40), pair.join(" – "));
      const key = [...pair].sort().join("|").toLowerCase();
      assert(!seen.has(key), key);
      seen.add(key);
    }
  },
  "punkty zależą od odległości"() {
    for (const [off, points] of [[0, 4], [2.5, 4], [-2.6, 3], [7.5, 3], [7.6, 2], [-12.5, 2], [12.6, 0]]) assert.equal(Z.pointsFor(50, 50 + off), points);
  },
  "druga drużyna dostaje punkt za dobrą stronę, ale nie przy trafieniu za 4"() {
    const gain = (off, side) => round(room().do("start", "a"), off, side).state.game.gain;
    assert.deepEqual(gain(5, "left"), { points: 3, other: 1 });
    assert.deepEqual(gain(5, "right"), { points: 3, other: 0 });
    assert.deepEqual(gain(-30, "right"), { points: 0, other: 1 });
    assert.deepEqual(gain(1, "left"), { points: 4, other: 0 });
  },
  "drużyny zgadują na zmianę, a w drużynie podpowiada za każdym razem ktoś inny"() {
    const r = room(["a", "b", "c", "d", "e", "f"]).do("start", "a");
    const givers = [];
    for (let i = 0; i < 6; i++) {
      givers.push(r.state.game.giver);
      round(r, 40, "right").do("next", "a");
    }
    assert.equal(new Set(givers).size, 6);
    givers.forEach((id, i) => assert.equal(r.state.players[id].team, r.state.players[givers[i % 2]].team));
  },
  "gra kończy się przy 10 punktach, a remis gra dalej"() {
    const r = room().do("start", "a");
    r.state = { ...r.state, game: { ...r.state.game, scores: r.state.game.team ? [9, 7] : [7, 9] } };
    round(r, 5, "left"); // 7 + 3 i 9 + 1
    assert.deepEqual(r.state.game.scores, [10, 10]);
    assert.equal(r.do("next", "a").state.phase, "clue");
    round(r, 0).do("next", "a");
    assert.equal(r.state.phase, "end");
  },
  "wskazówkę rusza tylko zgadująca drużyna bez podpowiadającego, a liczy się ostatni ruch"() {
    const r = room(["a", "b", "c", "d", "e", "f"]).do("start", "a");
    r.do("clue", r.state.game.giver, { text: "" });
    const [x, y] = mates(r);
    const at = (id, value) => r.do("aim", id, { at: value, round: 1 }).state.game;
    at(x, 20);
    assert.equal(at(y, 200).needle, 100);
    assert.equal(at(r.state.game.giver, 5).needle, 100);
    assert.equal(at(rivals(r)[0], 5).mover, y);
  },
  "skalę można wymienić raz na rundę"() {
    const r = room().do("start", "a");
    const { giver, scale } = r.state.game;
    r.do("swap", giver);
    assert.notEqual(r.state.game.scale, scale);
    const second = r.state.game.scale;
    assert.equal(r.do("swap", giver).state.game.scale, second);
  },
  "skale nie powtarzają się, dopóki nie przejdziecie całej listy"() {
    const seen = SKALE.map((_, i) => i).slice(0, SKALE.length - 3);
    const r = room().do("start", "a", { seen });
    const shown = [r.state.game.scale];
    for (let i = 0; i < 2; i++) shown.push(round(r, 40, "right").do("next", "a").state.game.scale);
    assert.deepEqual([...shown].sort((a, b) => a - b), [SKALE.length - 3, SKALE.length - 2, SKALE.length - 1]);
    assert(!shown.includes(round(r, 40, "right").do("next", "a").state.game.scale));
  },
  "wyjście podpowiadającego i zbyt mała drużyna"() {
    const r = room(["a", "b", "c", "d", "e", "f"]).do("start", "a");
    const first = r.state.game.giver;
    r.do("leave", first);
    assert.equal(r.state.phase, "clue");
    assert.notEqual(r.state.game.giver, first);
    r.do("leave", mates(r)[0]);
    assert.equal(r.state.phase, "lobby");
  },
  "śmieciowe akcje nie psują stanu"() {
    const r = room().do("start", "a");
    for (const action of [...JUNK, { t: "aim", by: "a", at: "x", round: 1 }, { t: "reveal", by: "a" }, { t: "clue", by: "a", move: 99 }]) assert.equal(Z.reduce(r.state, action), r.state);
  },
});
