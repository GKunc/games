// Sprawdza zasady Bitwy: rozgrywa losowe partie na wszystkich mapach, każdą turę liczy dwa razy (oba telefony muszą
// dostać to samo) i testuje przedmioty, furię, wydarzenia, finały i duchy.
// Uruchom z dowolnego katalogu: node tools/check-bitwa.mjs

import assert from "node:assert/strict";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import * as S from "../games/bitwa/silnik.js";
import { MAPS } from "../games/bitwa/mapy.js";
import { EVENTS, EVENT, FINALES, eventNext } from "../games/bitwa/wydarzenia.js";
import { HAUNTS } from "../games/bitwa/duch.js";
import { emptyRoom, reduce, RULES } from "../games/bitwa/pokoj.js";
import { CALLS } from "../games/bitwa/spiker.js";
import { random } from "../games/bitwa/liczby.js";
import { runTests } from "./testy.mjs";

const LONGEST = 90 * S.TPS; // tyle kroków może najwyżej trwać tura
const WEAPON_IDS = S.WEAPONS.map((w) => w.id);

// ---------- Losowe sterowanie ----------

const roll = (g, n) => Math.floor(random(g) * n);
const pick = (g, list) => list[roll(g, list.length)];

function randomTurn(g, ghost) {
  const events = [];
  let at = roll(g, 20);
  for (let i = 0; i < (ghost ? 3 : 7); i++) {
    const what = random(g);
    if (what < 0.3) {
      const key = pick(g, ["left", "right", "aimUp", "aimDown"]);
      events.push([at, "down", key]);
      at += roll(g, 70);
      events.push([at, "up", key]);
    } else if (what < 0.42) {
      const key = pick(g, ["jump", "flip"]);
      events.push([at, "down", key], [at + 3, "up", key]);
      at += 3;
    } else {
      events.push([at, "weapon", ghost ? pick(g, HAUNTS).id : pick(g, WEAPON_IDS)]);
      events.push([at, "aim", roll(g, 180) - 90, random(g) < 0.5 ? -1 : 1], [at, "fuse", 1 + roll(g, 5)]);
      events.push([at, "target", roll(g, S.W), roll(g, 700)]);
      at += ghost ? 30 : 1;
      events.push([at, "down", "fire"]);
      at += 2 + roll(g, 80);
      events.push([at, "up", "fire"]);
    }
    at += roll(g, 40);
  }
  return events;
}

// Rozgrywa turę i zwraca { turn, fx }. fx: wszystko, co dostał ekran.
function play(snapshot, events = [], watch = () => {}, mask = undefined) {
  const turn = S.createTurn(snapshot, mask);
  const fx = [];
  for (let next = 0; !turn.done; ) {
    while (next < events.length && events[next][0] <= turn.tick) S.input(turn, events[next++].slice(1));
    S.step(turn);
    watch(turn);
    fx.push(...turn.fx.splice(0));
    if (turn.tick > LONGEST) throw new Error(`tura się nie kończy: mapa ${snapshot.map}, ${JSON.stringify({ omen: turn.omen, pociski: turn.projectiles.map((p) => p.kind) })}`);
  }
  return { turn, fx };
}
const calls = (fx) => fx.filter((f) => f.type === "call").map((f) => f.id);
const pass = [[0, "weapon", "pas"], [1, "down", "fire"]];

// ---------- Stan do testów: płaska ziemia, żuki tam, gdzie chcemy ----------

// Płaski teren robi kładka w poprzek mapy, daleko nad resztą ziemi.
const FLOOR = 200;
function arena(count = 2, changes = {}) {
  const s = S.newGame(11, "wyspa", count);
  s.craters = [[800, 100, 1700], [0, FLOOR, 12, S.W, FLOOR]];
  s.bugs.forEach((b, i) => Object.assign(b, { x: 120 + i * 130, y: FLOOR - 12 - S.R - 1 }));
  return Object.assign(s, { props: [], crates: [], wind: 0, eventAt: 999 }, changes);
}
// Strzelec w x = 560, a reszta daleko.
function shooter(props) {
  const s = arena(2, { props });
  s.bugs.forEach((b, i) => (b.x = i ? 940 + i * 50 : 560));
  return s;
}
const ground = FLOOR - 12 - 9; // środek skrzynki, beczki i trampoliny stojącej na ziemi
const barrel = (x, kind = "paliwo") => ({ kind, x, y: ground });

// Losowe partie na jednej mapie. Zwraca, co się w nich zdarzyło.
function randomGames(m) {
  const map = MAPS[m];
  const seen = { map: map.id, events: [], calls: [], finale: false, ghosts: 0, barrels: 0, fury: 0 };
  for (let game = 0; game < 5; game++) {
    const g = { rng: m * 1000 + game };
    let s = S.newGame(m * 131 + game * 17, map.id, 2 + (game % 3));
    if (game === 3) while (!s.finale) s = S.skipTurn(s); // losowi gracze rzadko dożywają finału
    let mask;
    for (let n = 0; !s.winner; n++) {
      assert.ok(n < 260, `partia się nie kończy: ${map.id}`);
      const events = randomTurn(g, s.ghost);
      // Pierwszy telefon zachowuje teren z poprzedniej tury, a drugi dostaje stan i sterowanie jako JSON i buduje go od nowa.
      const { turn, fx } = play(s, events, undefined, mask);
      mask = turn.mask;
      const after = S.nextSnapshot(turn);
      const copy = play(JSON.parse(JSON.stringify(s)), JSON.parse(JSON.stringify(events)));
      assert.deepEqual(S.nextSnapshot(copy.turn), after);
      assert.deepEqual(JSON.parse(JSON.stringify(after)), after);
      seen.calls.push(...calls(fx));
      if (s.event) seen.events.push(s.event.id);
      seen.finale ||= Boolean(s.finale);
      seen.ghosts += s.ghost ? 1 : 0;
      seen.barrels += turn.tally.barrels;
      seen.fury += calls(fx).includes("furia") ? 1 : 0;
      if (n % 5 === 0) S.skipTurn(s); // pominięcie tury działa w każdym stanie
      s = after;
    }
  }
  return seen;
}

// Mapy nie zależą od siebie, więc każda liczy się w osobnym wątku.
if (!isMainThread) {
  parentPort.postMessage(randomGames(workerData));
  process.exit(0);
}
const played = await Promise.allSettled(MAPS.map((_, m) => new Promise((resolve, reject) => {
  new Worker(new URL(import.meta.url), { workerData: m }).on("message", resolve).on("error", reject).on("exit", () => reject(new Error("wątek skończył się bez wyniku")));
})));
const games = played.filter((p) => p.status === "fulfilled").map((p) => p.value);
const all = (key) => games.flatMap((game) => game[key]);
const total = (key) => games.reduce((sum, game) => sum + game[key], 0);

runTests("Bitwa", {
  "losowe partie: każda tura się kończy, a oba telefony liczą to samo"() {
    for (const p of played) if (p.status === "rejected") throw p.reason;
  },

  "w losowych partiach zdarzyło się wszystko"() {
    assert.deepEqual([...new Set(all("events"))].sort(), EVENTS.map((e) => e.id).sort());
    assert.deepEqual(games.filter((game) => game.finale).map((game) => game.map), MAPS.map((m) => m.id));
    for (const [key, least] of [["ghosts", 10], ["barrels", 50], ["fury", 3]]) assert.ok(total(key) > least, `${key}: ${total(key)}`);
  },

  "spiker zna każde zawołanie silnika, każde wydarzenie i każdy finał"() {
    for (const id of all("calls")) assert.ok(CALLS[id], id);
    for (const { id } of [...EVENTS.filter((e) => !e.round), ...Object.values(FINALES).filter((f) => f.id !== "przyplyw")]) assert.ok(CALLS[id], id);
  },

  "beczki odpalają się jedna od drugiej"() {
    const s = shooter([barrel(700), barrel(745), barrel(790), barrel(1400)]);
    const { turn, fx } = play(s, [[0, "weapon", "srutowka"], [0, "aim", 0, 1], [5, "down", "fire"]]);
    assert.equal(turn.tally.barrels, 3);
    assert.ok(calls(fx).includes("lancuch"));
    assert.deepEqual(turn.s.props.map((p) => p.x), [1400]);
  },

  "beczka z kwasem się rozlewa"() {
    const s = shooter([barrel(700, "kwas")]);
    let puddles = 0;
    play(s, [[0, "weapon", "srutowka"], [0, "aim", 0, 1], [5, "down", "fire"]], (t) => {
      puddles = Math.max(puddles, t.projectiles.filter((p) => p.kind === "puddle").length);
    });
    assert.equal(puddles, 3);
  },

  "trampolina wybija wysoko, a lądowanie po niej nie boli"() {
    const s = arena(2, { props: [{ kind: "trampolina", x: 300, y: ground }] });
    s.bugs[0].x = 285;
    s.bugs.slice(1).forEach((b, i) => (b.x = 900 + i * 60));
    let top = 999;
    const { turn } = play(s, [[0, "down", "right"], [20, "up", "right"]], (t) => (top = Math.min(top, t.s.bugs[0].y)));
    assert.ok(top < ground - 140, `najwyżej na ${top}`);
    assert.equal(turn.s.bugs[0].hp, S.START_HP);
  },

  "furia rośnie od utraconego życia i daje jeden atak"() {
    const s = arena();
    s.bugs[4].x = s.bugs[0].x + 200;
    const shot = play(s, [[0, "weapon", "srutowka"], [0, "aim", 0, 1], [5, "down", "fire"]]).turn;
    const lost = S.START_HP * 8 - shot.s.bugs.reduce((sum, b) => sum + b.hp, 0);
    assert.ok(lost > 0);
    assert.equal(Object.values(shot.s.fury).reduce((a, b) => a + b), lost);

    const calm = S.createTurn(s);
    assert.equal(S.ammoLeft(calm, "furia"), 0);
    s.fury.a = S.FURY_FULL;
    assert.equal(S.ammoLeft(S.createTurn(s), "furia"), 1);
    let wasps = new Set();
    const attack = play(s, [[0, "weapon", "furia"], [0, "target", 700, ground], [5, "down", "fire"]], (t) => {
      for (const p of t.projectiles) if (p.kind === "wasp") wasps.add(p);
    });
    assert.equal(wasps.size, 8);
    // Z ośmiu os większość dolatuje do celu, nawet gdy pierwsze wyrwą mu ziemię spod nóg.
    const target = arena(2, { fury: { a: S.FURY_FULL, b: 0 } });
    target.bugs.forEach((b, i) => (b.x = i ? 900 + i * 90 : 300));
    Object.assign(target.bugs[4], { x: 600, hp: 200 });
    const hit = play(target, [[0, "weapon", "furia"], [0, "target", 610, ground], [5, "down", "fire"]]).turn;
    const harm = 200 - hit.s.bugs[4].hp;
    assert.ok(harm >= 80, `osy zabrały tylko ${harm}`);
    assert.equal(attack.turn.s.fury.a < S.FURY_FULL, true);
  },

  "skrzynki nigdy nie dają Furii"() {
    const s = arena();
    for (let i = 0; i < 400; i++) assert.notEqual(S.giftFor(s, i % 2 === 0), "furia");
  },

  "wydarzenie jest zapowiedziane turę wcześniej, a całokolejkowe trwa kolejkę"() {
    for (let seed = 0; seed < 30; seed++) {
      let s = S.newGame(seed, MAPS[seed % MAPS.length].id, 2 + (seed % 3));
      for (let turn = 0; turn < 18 && !s.winner; turn++) {
        const before = s;
        s = S.skipTurn(s);
        if (s.event && s.event.id !== before.event?.id) {
          assert.equal(before.soon, s.event.id);
          if (EVENT[s.event.id].round) {
            assert.equal(s.event.left, S.teamsOf(s).length);
            let after = s;
            for (let i = 1; i < S.teamsOf(s).length; i++) assert.equal((after = S.skipTurn(after)).event?.id, s.event.id);
            assert.equal(S.skipTurn(after).event, null);
          }
        }
        if (s.soon) assert.ok(eventNext(s).text);
      }
    }
  },

  "podwójne obrażenia bolą dwa razy mocniej"() {
    const shoot = [[0, "weapon", "srutowka"], [0, "aim", 0, 1], [5, "down", "fire"]];
    const s = arena();
    s.bugs[1].x = s.bugs[0].x + 90;
    const once = S.START_HP - play(s, shoot).turn.s.bugs[1].hp;
    const twice = S.START_HP - play({ ...s, event: { id: "podwojne", left: 2 } }, shoot).turn.s.bugs[1].hp;
    assert.ok(once > 0);
    assert.equal(twice, once * 2);
  },

  "tornado porywa tylko tych bez dachu"() {
    const s = arena(2, { event: { id: "tornado", left: 1 } });
    s.craters.push([s.bugs[3].x - 40, 100, 8, s.bugs[3].x + 40, 100]);
    const highest = s.bugs.map((b) => b.y);
    play(s, pass, (t) => t.s.bugs.forEach((b, i) => (highest[i] = Math.min(highest[i], b.y))));
    s.bugs.forEach((b, i) => assert.equal(highest[i] < b.y - 50, i !== 3, `żuk ${i}`));
  },

  "finał zaczyna się we właściwej turze i jest zapowiedziany"() {
    for (const { id } of MAPS) {
      let s = S.newGame(3, id, 2);
      while (!s.finale) {
        const before = s;
        s = S.skipTurn(s);
        if (s.finale) assert.equal(before.soon, "final");
        else assert.equal(s.water, S.START_WATER);
      }
      assert.equal(s.turnNo, S.suddenDeathTurn(2));
      assert.equal(s.water, S.START_WATER - FINALES[id].water);
    }
  },

  "duch ma turę tylko w trzy i cztery osoby"() {
    const without = (count) => {
      const s = arena(count);
      for (const b of s.bugs) if (b.team === "b") Object.assign(b, { dead: true, hp: 0 });
      return S.skipTurn(s);
    };
    assert.equal(without(2).winner, "a");
    const s = without(3);
    assert.deepEqual([s.team, s.ghost], ["b", true]);
    const next = S.skipTurn(s);
    assert.deepEqual([next.team, next.ghost], ["c", false]);
  },

  "duch zrzuca minę z dala od żuków, skrzynkę i dmucha"() {
    const s = Object.assign(arena(3), { team: "b", ghost: true, activeId: 3 });
    for (const b of s.bugs) if (b.team === "b") Object.assign(b, { dead: true, hp: 0 });
    const haunt = (weapon, x) => play(s, [[0, "weapon", weapon], [0, "target", x, 100], [170, "down", "fire"]]).turn;
    const far = 1450;
    assert.equal(haunt("mina", far).s.mines.length, 1);
    assert.equal(haunt("mina", s.bugs[0].x).s.mines.length, 0);
    assert.equal(haunt("skrzynka", far).s.crates.length, 1);
    const blown = S.nextSnapshot(haunt("wicher", far));
    assert.equal(Math.abs(blown.wind), 10);
    assert.equal("gust" in blown, false);
    // Nic nie robi: tura i tak mija sama, i to szybko.
    assert.ok(play(s).turn.tick < 18 * S.TPS);
  },

  "partia ze starszą wersją gry jest bez nowości"() {
    const s = S.newGame(1, "wyspa", 2, true);
    for (const key of ["chaos", "props", "fury", "soon", "event", "eventAt"]) assert.equal(key in s, false, key);
    const later = S.skipTurn(s);
    for (const key of ["chaos", "props", "ghost", "event"]) assert.equal(key in later, false, key);
    let room = reduce(emptyRoom(), { t: "join", player: { id: "x", name: "X", v: RULES } });
    room = reduce(room, { t: "join", player: { id: "y", name: "Y", v: RULES - 1 } });
    room = reduce(room, { t: "new", by: "x", seed: 4 });
    assert.equal("chaos" in room.snapshot, false);
  },
});
