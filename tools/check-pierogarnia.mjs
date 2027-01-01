// Sprawdza proporcje kart gry Pierogarnia i rozgrywa kilka tysięcy losowych partii.
// Uruchom z dowolnego katalogu: node tools/check-pierogarnia.mjs

import assert from "node:assert/strict";
import * as Z from "../games/pierogarnia/zasady.js";
import { GOSCIE, OKRASA, POZIOMY, PRZEPISY } from "../games/pierogarnia/przepisy.js";
import { seeded } from "../assets/js/losowe.js";
import { JUNK, makeRoom, runTests } from "./testy.mjs";

const GAMES = 3000;
const NAMES = ["a", "b", "c", "d"];
const { sum } = Z;
const SUPPLY = { 2: 4, 3: 5, 4: 7 };

// Wszystko, co wolno zrobić w tej chwili. Policzone tu osobno, bez validTake i validPay.
function moves(game) {
  const id = game.turn;
  const seat = game.seats[id];
  const list = [];
  if (game.step === "guest") return Z.waitingGuests(game, id).map((guest) => ({ t: "guest", guest }));
  const kinds = [0, 1, 2, 3, 4].filter((c) => game.bank[c] > 0);
  for (const a of kinds) {
    if (game.bank[a] >= 4) list.push({ t: "take", colors: [a, a] });
    if (kinds.length === 1) list.push({ t: "take", colors: [a] });
    for (const b of kinds.filter((c) => c > a)) {
      if (kinds.length === 2) list.push({ t: "take", colors: [a, b] });
      for (const c of kinds.filter((x) => x > b)) list.push({ t: "take", colors: [a, b, c] });
    }
  }
  const open = game.table.flat().filter((card) => card !== null);
  if (seat.book.length < 3) {
    for (const card of open) list.push({ t: "book", card });
    game.decks.forEach((deck, level) => deck.length && list.push({ t: "book", level }));
  }
  const have = [0, 1, 2, 3, 4].map((c) => seat.cards.filter((card) => PRZEPISY[card].gives === c).length);
  for (const card of [...open, ...seat.book]) {
    const pay = PRZEPISY[card].cost.map((n, c) => Math.min(seat.tokens[c], Math.max(0, n - have[c])));
    const joker = sum(PRZEPISY[card].cost.map((n, c) => Math.max(0, n - have[c]))) - sum(pay);
    if (joker <= seat.tokens[OKRASA]) list.push({ t: "buy", card, pay: [...pay, joker] });
  }
  return list;
}

function randomDiscard(tokens, int) {
  const left = [...tokens];
  const out = [0, 0, 0, 0, 0, 0];
  while (sum(left) > 10) {
    const c = int(6);
    if (!left[c]) continue;
    left[c]--;
    out[c]++;
  }
  return out;
}

// To, co musi być prawdą po każdym ruchu.
function checkGame(game, supply, gone = 0) {
  const seats = Object.values(game.seats);
  for (let c = 0; c < 6; c++) {
    assert(game.bank[c] >= 0);
    assert.equal(game.bank[c] + sum(seats.map((seat) => seat.tokens[c])), c === OKRASA ? 5 : supply, "składniki się nie zgadzają");
  }
  const cards = [...game.decks.flat(), ...game.table.flat().filter((card) => card !== null), ...seats.flatMap((seat) => [...seat.cards, ...seat.book])];
  assert.equal(new Set(cards).size, cards.length, "przepis jest w dwóch miejscach");
  assert.equal(cards.length, 90 - gone);
  game.table.forEach((row, level) => row.forEach((card) => assert(card === null ? !game.decks[level].length : PRZEPISY[card].level === level)));
  for (const [id, seat] of Object.entries(game.seats)) {
    assert(seat.book.length <= 3);
    assert(seat.blind.every((card) => seat.book.includes(card)));
    if (id !== game.turn || game.step !== "discard") assert(sum(seat.tokens) <= 10, "ktoś ma więcej niż 10 składników");
  }
}

runTests("Pierogarnia", {
  "90 przepisów w zadanych proporcjach, każdy z własną nazwą"() {
    assert.equal(PRZEPISY.length, 90);
    assert.equal(new Set(PRZEPISY.map((card) => card.name)).size, 90);
    const rules = [[8, 3, 5, 0, 1], [6, 5, 8, 1, 3], [4, 7, 14, 3, 5]];
    POZIOMY.forEach((_, level) => {
      const [each, minCost, maxCost, minStars, maxStars] = rules[level];
      const cards = PRZEPISY.filter((card) => card.level === level);
      for (let c = 0; c < 5; c++) assert.equal(cards.filter((card) => card.gives === c).length, each);
      const costs = cards.map((card) => sum(card.cost));
      const stars = cards.map((card) => card.stars);
      assert.deepEqual([Math.min(...costs), Math.max(...costs), Math.min(...stars), Math.max(...stars)], [minCost, maxCost, minStars, maxStars]);
      // Każdy składnik jest tak samo potrzebny.
      const demand = [0, 1, 2, 3, 4].map((c) => sum(cards.map((card) => card.cost[c])));
      assert.equal(new Set(demand).size, 1);
    });
  },
  "dziesięcioro gości: pięcioro chce 4 + 4, pięcioro 3 + 3 + 3"() {
    const needs = GOSCIE.map((guest) => guest.needs.filter(Boolean).join("+"));
    assert.equal(needs.filter((n) => n === "4+4").length, 5);
    assert.equal(needs.filter((n) => n === "3+3+3").length, 5);
    assert.equal(new Set(GOSCIE.map((guest) => guest.needs.join())).size, 10);
  },
  [`${GAMES} losowych partii: składniki się zgadzają, limit 10 obowiązuje, a runda jest dograna`]() {
    const int = seeded(20260731);
    let turns = 0;
    let ties = 0;
    for (let i = 0; i < GAMES; i++) {
      const count = 2 + (i % 3);
      const r = makeRoom(Z, NAMES.slice(0, count)).do("start", "a");
      assert.equal(r.state.game.guests.length, count + 1);
      while (r.state.phase === "play") {
        const { game } = r.state;
        checkGame(game, SUPPLY[count]);
        assert(game.move < 3000, "partia się nie kończy");
        const before = r.state;
        if (game.step === "discard") r.do("discard", game.turn, { tokens: randomDiscard(game.seats[game.turn].tokens, int) });
        else {
          const all = moves(game);
          assert(all.length, "tura bez ruchu");
          // Kupowanie częściej niż inne ruchy, bo inaczej partie ciągną się bez końca.
          const buys = all.filter((move) => move.t === "buy");
          const { t, ...rest } = buys.length && int(4) ? buys[int(buys.length)] : all[int(all.length)];
          r.do(t, game.turn, rest);
        }
        assert.notEqual(r.state, before, "dozwolony ruch odrzucony");
        assert(r.state.game.move > game.move);
      }
      const { game } = r.state;
      checkGame(game, SUPPLY[count]);
      const seats = Object.values(game.seats);
      assert.equal(new Set(seats.map((seat) => seat.turns)).size, 1, "nie każdy miał tyle samo tur");
      assert(seats.some((seat) => Z.starsOf(seat) >= Z.GOAL) || !Object.keys(game.seats).some((id) => Z.canMove(game, id)));
      const best = Math.max(...seats.map(Z.starsOf));
      const fewest = Math.min(...seats.filter((seat) => Z.starsOf(seat) === best).map((seat) => seat.cards.length));
      for (const [id, seat] of Object.entries(game.seats)) assert.equal(game.winners.includes(id), Z.starsOf(seat) === best && seat.cards.length === fewest);
      for (const seat of seats) for (const guest of seat.guests) assert(Z.welcomes(seat, guest));
      ties += game.winners.length > 1;
      turns += seats[0].turns;
    }
    assert(turns / GAMES > 15 && turns / GAMES < 80, `średnio ${turns / GAMES} tur`);
    assert(ties < GAMES / 10);
  },
  "branie składników: trzy różne, dwa takie same tylko z czterech, mniej tylko z braku"() {
    assert(Z.validTake([4, 4, 4, 4, 4, 5], [0, 1, 2]));
    assert(Z.validTake([4, 4, 4, 4, 4, 5], [3, 3]));
    for (const colors of [[0, 1], [0], [], [0, 0, 1], [0, 1, 2, 3], [5], [0, 1, 5], [0, 1, 9], "012", null]) assert(!Z.validTake([4, 4, 4, 4, 4, 5], colors), String(colors));
    assert(!Z.validTake([3, 4, 4, 4, 4, 5], [0, 0]));
    assert(Z.validTake([1, 0, 0, 2, 0, 5], [0, 3]));
    assert(!Z.validTake([1, 0, 0, 2, 0, 5], [0]));
    assert(Z.validTake([0, 0, 0, 2, 0, 5], [3]));
  },
  "zapłata: okrasa zastępuje dowolny składnik, ale nie da się przepłacić"() {
    const card = PRZEPISY.findIndex((c) => c.cost.join() === "0,1,1,1,1");
    const seat = { tokens: [1, 1, 1, 1, 0, 2], cards: [], book: [], guests: [] };
    assert.deepEqual(Z.suggestPay(seat, card), [0, 1, 1, 1, 0, 1]);
    assert(Z.validPay(seat, card, [0, 1, 1, 0, 0, 2]));
    assert(!Z.validPay(seat, card, [1, 1, 1, 1, 0, 0]));
    assert(!Z.validPay(seat, card, [0, 1, 1, 1, 0, 2]));
    assert(!Z.validPay(seat, card, [0, 1, 1, 1, 1, 0]));
    assert.equal(Z.suggestPay({ ...seat, tokens: [0, 1, 0, 0, 0, 2] }, card), null);
    const free = PRZEPISY.map((_, i) => i).filter((i) => PRZEPISY[i].gives > 0 && PRZEPISY[i].level === 0);
    assert.deepEqual(Z.suggestPay({ ...seat, tokens: [0, 0, 0, 0, 0, 0], cards: free }, card), [0, 0, 0, 0, 0, 0]);
  },
  "zeszyt: trzy miejsca, okrasa do pięciu sztuk, a w ciemno nikt nie widzi karty"() {
    const r = makeRoom(Z, ["a", "b"]).do("start", "a");
    const [first, second] = r.state.game.order;
    for (let i = 0; i < 3; i++) {
      r.do("book", first, { card: r.state.game.table[0][0] });
      r.do("book", second, { level: 2 });
    }
    const { bank, seats, log } = r.state.game;
    assert.equal(bank[OKRASA], 0);
    assert.equal(seats[first].tokens[OKRASA] + seats[second].tokens[OKRASA], 5);
    assert(log.filter((entry) => entry.id === second).every((entry) => entry.level === 2 && !("card" in entry)));
    assert.deepEqual(seats[second].blind, seats[second].book);
    const before = r.state;
    assert.equal(r.do("book", first, { level: 0 }).state, before);
  },
  "dwóch gości naraz: wybiera gracz, a na turę przychodzi jeden"() {
    const r = makeRoom(Z, ["a", "b"]).do("start", "a");
    const { game } = r.state;
    const id = game.turn;
    const cards = [0, 1, 2, 3, 4].flatMap((c) => PRZEPISY.map((_, i) => i).filter((i) => PRZEPISY[i].gives === c && PRZEPISY[i].stars === 0).slice(0, 4));
    r.state = { ...r.state, game: { ...game, guests: [0, 6, 3], seats: { ...game.seats, [id]: { ...game.seats[id], cards } } } };
    r.do("take", id, { colors: [0, 1, 2] });
    assert.equal(r.state.game.step, "guest");
    assert.equal(r.state.game.turn, id);
    r.do("guest", id, { guest: 9 });
    assert.equal(r.state.game.step, "guest");
    r.do("guest", id, { guest: 6 });
    assert.deepEqual(r.state.game.seats[id].guests, [6]);
    assert.deepEqual(r.state.game.guests, [0, 3]);
    assert.notEqual(r.state.game.turn, id);
  },
  "wyjście: składniki wracają na stół, zeszyt na spód stosów, a kolejność się nie psuje"() {
    const int = seeded(7);
    for (let i = 0; i < 400; i++) {
      const r = makeRoom(Z, NAMES).do("start", "a");
      let steps = int(60);
      const step = () => {
        const { game } = r.state;
        if (game.step === "discard") return r.do("discard", game.turn, { tokens: randomDiscard(game.seats[game.turn].tokens, int) });
        const all = moves(game);
        const { t, ...rest } = all[int(all.length)];
        return r.do(t, game.turn, rest);
      };
      while (steps-- && r.state.phase === "play") step();
      if (r.state.phase !== "play") continue;
      const { game } = r.state;
      const out = NAMES[int(4)];
      const gone = game.seats[out].cards.length;
      r.do(int(2) ? "leave" : "remove", out, int(2) ? { id: out } : { id: out });
      if (r.state.phase !== "play") continue;
      checkGame(r.state.game, 7, gone);
      assert(!r.state.game.order.includes(out));
      for (const book of game.seats[out].book) assert(r.state.game.decks[PRZEPISY[book].level].slice(0, 3).includes(book));
      let guard = 0;
      while (r.state.phase === "play" && guard++ < 3000) step();
      assert.equal(r.state.phase, "end");
      // Kto był w grze do końca, miał tyle samo tur. Różnicy nie robi też wyjście osoby, która zaczynała.
      const turns = Object.values(r.state.game.seats).map((seat) => seat.turns);
      assert.equal(Math.max(...turns) - Math.min(...turns), 0);
    }
    const two = makeRoom(Z, ["a", "b"]).do("start", "a").do("leave", "a");
    assert.equal(two.state.phase, "end");
    assert.deepEqual(two.state.game.winners, ["b"]);
  },
  "bez żadnego ruchu tura przechodzi dalej"() {
    const r = makeRoom(Z, ["a", "b"]).do("start", "a");
    const { game } = r.state;
    const [first, second] = game.order;
    const dear = PRZEPISY.map((_, i) => i).filter((i) => PRZEPISY[i].level === 2).slice(0, 3);
    // Druga osoba ma pełny zeszyt i puste ręce, a na stole nic nie zostało.
    r.state = {
      ...r.state,
      game: {
        ...game, bank: [0, 0, 0, 0, 0, 0], decks: [[], [], []], table: [[5, null, null, null], [null, null, null, null], [null, null, null, null]],
        seats: { [first]: { ...game.seats[first], tokens: [2, 2, 2, 2, 2, 0] }, [second]: { ...game.seats[second], book: dear } },
      },
    };
    r.do("book", first, { card: 5 });
    assert.equal(r.state.game.turn, first);
    assert.equal(r.state.game.round, 2);
    assert.deepEqual(r.state.game.log.at(-1), { n: r.state.game.move, id: second, t: "pass" });
    assert.equal(r.state.game.seats[second].turns, 1);
  },
  "ruch wykonuje się raz i tylko w swojej turze"() {
    const r = makeRoom(Z, ["a", "b"]).do("start", "a");
    const { turn, order, move } = r.state.game;
    const other = order.find((id) => id !== turn);
    const before = r.state;
    r.do("take", other, { colors: [0, 1, 2] }).do("take", turn, { colors: [0, 1, 2], move: move - 1 });
    assert.equal(r.state, before);
    r.do("take", turn, { colors: [0, 1, 2] });
    const after = r.state;
    r.do("take", turn, { colors: [0, 1, 2], move });
    assert.equal(r.state, after);
    for (const action of [...JUNK, { t: "discard", by: other }, { t: "buy", by: other, card: 500, pay: [] }, { t: "book", by: other, level: 9 }]) {
      assert.equal(Z.reduce(r.state, action && { move: r.state.game.move, ...action }), after);
    }
  },
});
