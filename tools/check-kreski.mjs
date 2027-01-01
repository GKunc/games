// Sprawdza symulację i zasady gry Kreski. Uruchom z dowolnego katalogu: node tools/check-kreski.mjs

import assert from "node:assert/strict";
import * as Z from "../games/kreski/zasady.js";
import { HEIGHT, RADIUS, STEP, WIDTH, createSim } from "../games/kreski/symulacja.js";
import { seeded } from "../assets/js/losowe.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

// Kreski ustawione ręcznie: [x, y, kierunek w stopniach], bez przerw.
function place(spots, speed = 165) {
  const sim = createSim(spots.map((_, i) => String(i)), { speed, int: seeded(1) });
  spots.forEach(([x, y, deg], i) => Object.assign(sim.snakes[i], { x, y, dir: (deg * Math.PI) / 180, solid: 1e9, gap: 0 }));
  return sim;
}
// Jedzie, aż ktoś odpadnie, najwyżej tyle sekund.
function until(sim, seconds) {
  for (let i = 0; i < seconds / STEP; i++) {
    const out = sim.step();
    if (out.length) return { out, at: i * STEP };
  }
  return null;
}

const room = (ids = ["a", "b", "c"]) => {
  const r = makeRoom(Z, ids);
  return r.do("screen", "tv", { live: true });
};
const crash = (r, ...ids) => r.do("out", "tv", { key: Z.roundKey(r.state.game), ids });

runTests("Kreski", {
  "kreska jedzie prosto z zadaną prędkością i odpada na ścianie"() {
    const sim = place([[200, 450, 0], [200, 800, 0]]);
    for (let i = 0; i < 60; i++) sim.step();
    assert(Math.abs(sim.snakes[0].x - 365) < 0.01 && Math.abs(sim.snakes[0].y - 450) < 0.01);
    const { out, at } = until(sim, 60);
    assert.deepEqual(out, ["0", "1"]);
    assert(Math.abs(at - (WIDTH - RADIUS - 365) / 165) < 0.1);
  },
  "skręt w lewo i w prawo to okrąg o tym samym promieniu przy każdym tempie"() {
    for (const speed of Object.values(Z.SPEEDS)) {
      const sim = place([[800, 450, 0]], speed);
      sim.steer("0", 1);
      let [top, bottom] = [450, 450];
      for (let i = 0; i < 2.1 / STEP; i++) {
        if (sim.step().length) break;
        bottom = Math.max(bottom, sim.snakes[0].y);
        top = Math.min(top, sim.snakes[0].y);
      }
      assert(bottom > 540 && bottom < 575 && top > 440, `${speed}: ${top} ${bottom}`);
    }
  },
  "własna kreska jest przeszkodą, ale samo skręcanie nikogo nie zabija"() {
    const sim = place([[800, 450, 0]]);
    sim.steer("0", -1);
    const { at } = until(sim, 10);
    const lap = (2 * Math.PI * 58) / 165;
    assert(at > lap * 0.85 && at < lap * 1.05, String(at));
    const zigzag = place([[200, 450, 0]]);
    for (let i = 0; i < 6 / STEP; i++) {
      zigzag.steer("0", i % 40 < 20 ? 1 : -1);
      assert.deepEqual(zigzag.step(), []);
    }
  },
  "wjazd w cudzą kreskę kończy jazdę, a właściciel jedzie dalej"() {
    const sim = place([[300, 450, 0], [700, 250, 90]], 165);
    const { out } = until(sim, 10);
    // Pionowa kreska przecina drogę pierwszej, zanim ta tam dojedzie.
    assert.deepEqual(out, ["0"]);
    assert(sim.snakes[1].alive);
  },
  "zderzenie czołowe: odpadają obie osoby, niezależnie od kolejności"() {
    for (const spots of [[[600, 450, 0], [1000, 450, 180]], [[1000, 450, 180], [600, 450, 0]]]) assert.deepEqual(until(place(spots), 5).out, ["0", "1"]);
  },
  "przez przerwę da się przejechać"() {
    // Pozioma kreska z jedną przerwą, a druga osoba przecina ją dokładnie w tym miejscu.
    const through = (offset) => {
      const sim = place([[300, 450, 0], [100, 100, 0]]);
      sim.snakes[0].solid = 300;
      while (sim.snakes[0].x < 1200) sim.step();
      Object.assign(sim.snakes[1], { x: 600 + offset, y: 380, dir: Math.PI / 2, alive: true });
      for (let i = 0; i < 1 / STEP; i++) if (sim.step().includes("1")) return false;
      return sim.snakes[1].y > 500;
    };
    assert(through(24));
    assert(!through(-60));
    assert(!through(110));
  },
  "przerwy powstają co jakiś czas, a po każdej kreska rysuje się dalej"() {
    const sim = createSim(["0"], { int: seeded(5) });
    Object.assign(sim.snakes[0], { x: 800, y: 450 });
    let gaps = 0;
    let was = false;
    for (let i = 0; i < 40 / STEP; i++) {
      sim.snakes[0].x = 800; // w miejscu, żeby nie wyjechać z areny
      sim.snakes[0].alive = true;
      sim.step();
      const now = sim.snakes[0].gap > 0;
      if (now && !was) gaps++;
      was = now;
    }
    assert(gaps >= 9 && gaps <= 28, String(gaps));
  },
  "start: osiem osób daleko od ścian i od siebie, a przez pierwszą sekundę nikt nie odpada"() {
    for (let seed = 0; seed < 150; seed++) {
      const sim = createSim(["1", "2", "3", "4", "5", "6", "7", "8"], { speed: Z.SPEEDS.fast, int: seeded(seed) });
      for (const s of sim.snakes) {
        assert(s.x >= 180 && s.x <= WIDTH - 180 && s.y >= 180 && s.y <= HEIGHT - 180);
        for (const other of sim.snakes) if (other !== s) assert(Math.hypot(s.x - other.x, s.y - other.y) > 100);
      }
      for (let i = 0; i < 40; i++) assert.deepEqual(sim.step(), [], `ziarno ${seed}, krok ${i}`);
    }
  },
  "300 losowych rund: każda się kończy, a symulacja zdąża liczyć na żywo"() {
    const started = performance.now();
    let steps = 0;
    for (let seed = 0; seed < 300; seed++) {
      const int = seeded(seed + 1000);
      const count = 2 + (seed % 7);
      const sim = createSim(Array.from({ length: count }, (_, i) => String(i)), { int });
      while (sim.alive > 1) {
        if (int(20) === 0) sim.steer(String(int(count)), int(3) - 1);
        sim.step();
        assert(++steps < 5_000_000);
      }
    }
    const perStep = (performance.now() - started) / steps;
    assert(perStep < 2, `${perStep} ms na krok`);
  },
  "punkty: jeden za każdą osobę, która odpadła wcześniej"() {
    const points = (order, out) => Z.roundPoints({ order: [...order], out });
    assert.deepEqual(points("abcd", [["c"], ["a"], ["d"]]), { c: 0, a: 1, d: 2, b: 3 });
    assert.deepEqual(points("abcd", [["c", "a"], ["d"]]), { c: 0, a: 0, d: 2, b: 3 });
    assert.deepEqual(points("abc", [["b"], ["a", "c"]]), { b: 0, a: 1, c: 1 });
  },
  "partia: rundy do celu, przy remisie na szczycie gra się dalej"() {
    const r = room().do("set", "a", { length: 3 }).do("start", "a");
    assert.equal(r.state.game.goal, 9);
    for (let i = 1; i <= 4; i++) {
      crash(r, "c");
      assert.equal(r.state.phase, "play");
      crash(r, i % 2 ? "b" : "a");
      if (i < 4) {
        assert.equal(r.state.phase, "round");
        r.do("next", "a", { round: i }).do("next", "b", { round: i }); // drugie „dalej” nie przeskakuje rundy
        assert.equal(r.state.game.round, i + 1);
      }
    }
    assert.deepEqual(r.state.game.scores, { a: 6, b: 6, c: 0 });
    r.state = { ...r.state, game: { ...r.state.game, scores: { a: 8, b: 8, c: 0 } } };
    r.do("next", "a", { round: 4 });
    crash(r, "a", "b"); // odpadają razem, więc nadal remis
    assert.equal(r.state.phase, "round");
    r.do("next", "a", { round: 5 });
    crash(r, "c");
    crash(r, "a");
    assert.equal(r.state.phase, "end");
    assert.equal(Z.winner(r.state.game), "b");
    r.do("lobby", "a");
    assert.equal(r.state.phase, "lobby");
  },
  "o tym, kto odpadł, mówi tylko ekran, i tylko o bieżącej próbie"() {
    const r = room().do("start", "a");
    const before = r.state;
    r.do("out", "a", { key: "1:1", ids: ["b"] }).do("out", "tv", { key: "1:2", ids: ["b"] }).do("out", "tv", { key: "1:1", ids: ["x"] });
    assert.equal(r.state, before);
  },
  "ekran znika i wraca: punkty zostają, a runda zaczyna się od nowa"() {
    const r = room().do("start", "a");
    crash(r, "a");
    crash(r, "b");
    r.do("next", "a", { round: 1 });
    crash(r, "c");
    const { scores } = r.state.game;
    r.do("gone", "a");
    assert.deepEqual(r.state.screen, { id: "tv", live: false });
    r.do("screen", "tv", { live: true });
    assert.equal(Z.roundKey(r.state.game), "2:2");
    assert.deepEqual(r.state.game.out, []);
    assert.deepEqual(r.state.game.scores, scores);
    // Odświeżony ekran, zanim ktokolwiek zauważył.
    r.do("restart", "tv", { key: "2:1" });
    assert.equal(r.state.game.attempt, 2);
    r.do("restart", "tv", { key: "2:2" });
    assert.equal(r.state.game.attempt, 3);
  },
  "drugi ekran nie zabiera areny przypadkiem"() {
    const r = room().do("start", "a");
    const before = r.state;
    r.do("screen", "drugi", { live: false }).do("screen", "drugi", { live: true }).do("screen", "a", { live: true });
    assert.equal(r.state, before);
    r.do("screen", "drugi", { live: false, force: true });
    assert.deepEqual(r.state.screen, { id: "drugi", live: false });
    r.do("screenoff", "tv").do("screenoff", "drugi");
    assert.equal(r.state.screen, null);
    assert.equal(makeRoom(Z, ["a", "b"]).do("start", "a").state.phase, "lobby");
  },
  "wyjście w trakcie: runda toczy się dalej, a przy jednej osobie wraca poczekalnia"() {
    const r = room(["a", "b", "c", "d"]).do("start", "a");
    crash(r, "a");
    r.do("leave", "b");
    assert.equal(r.state.phase, "play");
    crash(r, "c");
    assert.equal(r.state.phase, "round");
    assert.deepEqual(r.state.game.gained, { a: 0, c: 1, d: 2 });
    r.do("join", "e", { name: "Ela" }).do("next", "a", { round: 1 });
    assert.deepEqual(r.state.game.order, ["a", "c", "d", "e"]);
    assert.equal(r.state.game.scores.e, 0);
    r.do("leave", "a").do("leave", "c").do("remove", "tv", { id: "d" });
    assert.equal(r.state.phase, "lobby");
  },
  "osiem różnych kolorów, a dziewiąta osoba czeka na wolny"() {
    const ids = [..."abcdefghi"];
    const r = room(ids);
    const colors = ids.map((id) => r.state.players[id].color);
    assert.deepEqual(colors, [0, 1, 2, 3, 4, 5, 6, 7, null]);
    assert.equal(r.do("start", "a").state.game.order.length, 8);
    r.do("stop", "a").do("leave", "c").do("color", "i");
    assert.equal(r.state.players.i.color, 2);
    r.do("leave", "a").do("color", "b");
    assert.equal(r.state.players.b.color, 0);
  },
  "akcje bez sensu nic nie zmieniają"() {
    const r = room().do("start", "a");
    const before = r.state;
    for (const action of [...JUNK, { t: "k", by: "a", d: 1 }, { t: "set", by: "a", speed: "x" }, { t: "screen", by: "tv" }]) assert.equal(Z.reduce(r.state, action), before);
  },
});
