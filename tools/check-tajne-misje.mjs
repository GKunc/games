// Sprawdza zasady i listę misji gry Tajne misje. Uruchom z dowolnego katalogu: node tools/check-tajne-misje.mjs

import assert from "node:assert/strict";
import * as Z from "../games/tajne-misje/zasady.js";
import { LIGHT, MISJE } from "../games/tajne-misje/misje.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

const room = (ids = ["a", "b", "c", "d", "e"]) => makeRoom(Z, ids);
let sent = 0;
const goodCode = (r, by) => r.state.players[r.state.players[by].target].code;
const grab = (r, by, code = goodCode(r, by), id = `w${sent++}`) => r.do("catch", by, { id, code });
const badCode = (r) => ["0000", "0001", "0002", "0003", "0004", "0005", "0006", "0007"].find((code) => !Object.values(r.state.players).some((p) => p.code === code));

// To, co musi być prawdą po każdym ruchu.
function checkTable(r) {
  const { players } = r.state;
  const ids = Object.keys(players);
  const codes = ids.map((id) => players[id].code);
  assert.equal(new Set(codes).size, ids.length, "kody się powtarzają");
  assert(codes.every((code) => /^\d{4}$/.test(code)));
  for (const id of ids) {
    assert(ids.includes(players[id].target) && players[id].target !== id, "zły cel");
    assert(MISJE[players[id].mission]);
  }
}

runTests("Tajne misje", {
  "lista misji: co najmniej 100, bez powtórek, dwa poziomy"() {
    assert(MISJE.length >= 100);
    assert(LIGHT >= 40 && MISJE.length - LIGHT >= 30);
    assert.equal(new Set(MISJE.map((m) => m.toLowerCase())).size, MISJE.length);
    for (const text of MISJE) assert(text === text.trim() && /[.!?”]$/.test(text) && text.length <= 140, text);
    assert.equal(Z.pointsFor(0), 1);
    assert.equal(Z.pointsFor(LIGHT), 2);
  },
  "na początku na każdego poluje dokładnie jedna osoba, a misje są różne"() {
    assert.equal(room(["a", "b", "c"]).do("start", "a").state.phase, "lobby");
    const r = room().do("start", "a");
    checkTable(r);
    assert(Object.values(Z.hunters(r.state.players)).every((n) => n === 1));
    assert.equal(new Set(Object.values(r.state.players).map((p) => p.mission)).size, 5);
  },
  "poziom lekki daje tylko lekkie misje"() {
    const r = room().do("level", "a", { level: "light" }).do("start", "a");
    for (let i = 0; i < 100; i++) {
      grab(r, "abcde"[i % 5]);
      assert(Object.values(r.state.players).every((p) => p.mission < LIGHT));
    }
  },
  "złapanie: punkty, nowy cel dla obu osób i nowy kod tylko dla złapanej"() {
    const r = room().do("start", "a");
    const before = r.state.players;
    const caught = before.a.target;
    grab(r, "a");
    const { a, [caught]: victim } = r.state.players;
    assert.equal(a.score, Z.pointsFor(before.a.mission));
    assert.equal(a.code, before.a.code);
    assert.notEqual(a.target, caught);
    assert.notEqual(a.mission, before.a.mission);
    assert.equal(victim.caught, 1);
    assert.notEqual(victim.code, before[caught].code);
    assert.notEqual(victim.target, before[caught].target);
    assert.deepEqual(r.state.game.log.map((row) => row.slice(0, 3)), [["a", caught, before.a.mission]]);
  },
  "w długiej grze cele się nie powtarzają pod rząd, a nikt nie jest celem wszystkich"() {
    const r = room(["a", "b", "c", "d", "e", "f"]).do("start", "a");
    for (let i = 0; i < 2000; i++) {
      const by = "abcdef"[(i * 7 + (i >> 3)) % 6];
      const before = r.state.players;
      grab(r, by);
      checkTable(r);
      for (const id of [by, before[by].target]) assert.notEqual(r.state.players[id].target, before[id].target);
      assert(Math.max(...Object.values(Z.hunters(r.state.players))) <= 3);
    }
    assert(r.state.game.log.length <= 400);
    assert(JSON.stringify(r.state).length < 30_000);
  },
  "ta sama wysyłka przychodzi dwa razy, a liczy się raz"() {
    const r = room().do("start", "a");
    const code = goodCode(r, "a");
    grab(r, "a", code, "x1");
    const after = r.state;
    grab(r, "a", code, "x1");
    assert.equal(r.state, after);
  },
  "po pięciu pomyłkach trzeba odczekać minutę"() {
    const r = room().do("start", "a");
    for (let i = 0; i < Z.MAX_MISSES; i++) grab(r, "a", badCode(r));
    grab(r, "a");
    assert.equal(r.state.players.a.score, 0);
    assert(r.state.players.a.answer.wait > r.now);
    r.wait(Z.LOCK_TIME);
    grab(r, "a");
    assert(r.state.players.a.score > 0);
  },
  "wymiana misji najwyżej raz na pół godziny"() {
    const r = room().do("start", "a");
    const swap = () => r.do("swap", "a", { mission: r.state.players.a.mission });
    const { mission, target } = r.state.players.a;
    swap();
    const second = r.state.players.a.mission;
    assert.notEqual(second, mission);
    assert.equal(r.state.players.a.target, target);
    assert.equal(swap().state.players.a.mission, second);
    r.wait(Z.SWAP_EVERY - 1);
    assert.equal(swap().state.players.a.mission, second);
    r.wait(1);
    assert.notEqual(swap().state.players.a.mission, second);
  },
  "kto wychodzi, przestaje być celem, a przy jednej osobie gra się kończy"() {
    const r = room().do("start", "a");
    const hunter = Object.keys(r.state.players).find((id) => r.state.players[id].target === "c");
    const { mission } = r.state.players[hunter];
    r.do("leave", "c");
    checkTable(r);
    assert.equal(r.state.players[hunter].mission, mission);
    r.do("remove", "a", { id: "b" }).do("leave", "d");
    checkTable(r);
    assert.equal(r.do("leave", "e").state.phase, "end");
  },
  "spóźniona osoba dostaje cel, misję i kod"() {
    const r = room().do("start", "a").do("join", "z", { name: "Zosia" });
    checkTable(r);
    assert.equal(r.state.game.names.z, "Zosia");
  },
  "o ustalonej godzinie gra się kończy i nie przyjmuje złapań"() {
    const r = room();
    r.do("start", "a", { endsAt: r.now + 1000 });
    r.do("czas", "a");
    assert.equal(r.state.phase, "play");
    r.wait(1000);
    grab(r, "a");
    assert.equal(r.state.phase, "end");
    assert.equal(r.state.players.a.score, 0);
    r.do("lobby", "b");
    assert.equal(r.state.phase, "lobby");
    assert.equal(r.state.game, null);
  },
  "miejsca: więcej punktów wyżej, przy remisie to samo miejsce"() {
    const r = room(["a", "b", "c", "d"]).do("start", "a");
    grab(r, "a");
    const rows = Z.standings(r.state);
    assert.equal(rows[0].id, "a");
    assert.deepEqual(rows.map((row) => row.place), [1, 2, 2, 2]);
  },
  "nowsza kopia z telefonu wygrywa ze starszą, a starsza nic nie psuje"() {
    const r = room().do("start", "a");
    const old = r.state;
    grab(r, "a");
    const newer = r.state;
    assert.equal(r.do("restore", "a", { state: old }).state, newer);
    r.state = Z.emptyState();
    r.do("join", "nowa", { name: "Nowa" }).do("restore", "a", { state: newer });
    assert.equal(r.state.players.a.score, newer.players.a.score);
    assert(r.state.rev > newer.rev);
    assert.equal(r.state.players.nowa.name, "Nowa");
    checkTable(r);
  },
  "akcje bez sensu nic nie zmieniają"() {
    const r = room().do("start", "a");
    const before = r.state;
    for (const action of JUNK) assert.equal(Z.reduce(r.state, action, r.now), before);
  },
});
