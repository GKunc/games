// Zasady gry Pierogarnia, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "play" | "end"
//   players: { id: { name, wins } }
//   game: {
//     move (rośnie z każdym ruchem), round,
//     order: [id]     kolejność tur, order[0] zaczyna każdą rundę
//     turn: id, step: "move" | "discard" (oddaje nadmiar) | "guest" (wybiera gościa),
//     bank: [6 liczb]            składniki na stole, na końcu okrasa
//     decks: [[numer przepisu]]  stosy, wierzch jest na końcu
//     table: [[4 numery albo null]]
//     guests: [numer gościa],
//     seats: { id: { tokens: [6 liczb], cards: [numer], book: [numer], blind: [numer] (z zeszytu, wzięte w ciemno),
//              guests: [numer], turns } },
//     names: { id: imię }, log: [ostatnie ruchy], winners: [id] | null
//   }
//
// Stosy i zeszyty są we wspólnym stanie, a ekran pokazuje tylko własny zeszyt (jak w Kościach kłamcy).

import { GOSCIE, GWIAZDKI_GOSCIA, OKRASA, PRZEPISY } from "./przepisy.js";
import { shuffled } from "../../assets/js/losowe.js";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const GOAL = 15;
export const MAX_TOKENS = 10;
export const MAX_BOOK = 3;
export const SLOTS = 4;
const LOG_SIZE = 12;

const SUPPLY = { 2: 4, 3: 5, 4: 7 }; // sztuk każdego składnika
const JOKERS = 5;

const has = (object, key) => Object.hasOwn(object, key);
const cleanName = (raw) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 20) : "");
export const sum = (list) => list.reduce((a, b) => a + b, 0);
const plus = (a, b) => a.map((x, i) => x + b[i]);
const minus = (a, b) => a.map((x, i) => x - b[i]);
const isTokens = (list) => Array.isArray(list) && list.length === 6 && list.every((n) => Number.isInteger(n) && n >= 0);

export function emptyState() {
  return { phase: "lobby", players: {}, game: null };
}

export const playing = (state, id) => state.phase === "play" && has(state.game.seats, id);

// ---------- Co z czego wynika ----------

// Ilu dostawców każdego składnika ma ta kuchnia.
export function suppliers(seat) {
  const count = [0, 0, 0, 0, 0];
  for (const card of seat.cards) count[PRZEPISY[card].gives]++;
  return count;
}

export const starsOf = (seat) => sum(seat.cards.map((card) => PRZEPISY[card].stars)) + seat.guests.length * GWIAZDKI_GOSCIA;

// Ile trzeba zapłacić po zniżkach.
export function priceFor(seat, card) {
  const discount = suppliers(seat);
  return PRZEPISY[card].cost.map((n, c) => Math.max(0, n - discount[c]));
}

// Ilu składników brakuje na zapłatę, zanim pomoże okrasa.
export const missingFor = (seat, card) => priceFor(seat, card).map((n, c) => Math.max(0, n - seat.tokens[c]));

export const canAfford = (seat, card) => sum(missingFor(seat, card)) <= seat.tokens[OKRASA];

// Zapłata: najpierw składniki, okrasa tylko na braki. null: nie stać.
export function suggestPay(seat, card) {
  if (!canAfford(seat, card)) return null;
  const missing = missingFor(seat, card);
  return [...minus(priceFor(seat, card), missing), sum(missing)];
}

// Czy to dokładna zapłata, na którą stać tę kuchnię. Okrasa może zastąpić dowolny składnik.
export function validPay(seat, card, pay) {
  if (!isTokens(pay) || pay.some((n, c) => n > seat.tokens[c])) return false;
  const price = priceFor(seat, card);
  return price.every((n, c) => pay[c] <= n) && sum(pay) === sum(price);
}

const kindsOnTable = (bank) => bank.slice(0, OKRASA).filter((n) => n > 0).length;

// colors: numery składników, trzy różne (albo ile rodzajów zostało) lub dwa takie same.
export function validTake(bank, colors) {
  if (!Array.isArray(colors) || !colors.length || colors.some((c) => !Number.isInteger(c) || c < 0 || c >= OKRASA || !bank[c])) return false;
  if (colors.length === 2 && colors[0] === colors[1]) return bank[colors[0]] >= 4;
  return new Set(colors).size === colors.length && colors.length === Math.min(3, kindsOnTable(bank));
}

export const welcomes = (seat, guest) => suppliers(seat).every((n, c) => n >= GOSCIE[guest].needs[c]);
export const waitingGuests = (game, id) => game.guests.filter((guest) => welcomes(game.seats[id], guest));

const cardsInSight = (game, id) => [...game.table.flat().filter((card) => card !== null), ...game.seats[id].book];

export function canMove(game, id) {
  const seat = game.seats[id];
  return (
    kindsOnTable(game.bank) > 0 ||
    (seat.book.length < MAX_BOOK && (game.table.flat().some((card) => card !== null) || game.decks.some((deck) => deck.length))) ||
    cardsInSight(game, id).some((card) => canAfford(seat, card))
  );
}

// Od najlepszego: { id, stars, cards, place }. Przy remisie lepszy jest ten, kto kupił mniej przepisów.
export function standings(game) {
  const rows = Object.entries(game.seats).map(([id, seat]) => ({ id, stars: starsOf(seat), cards: seat.cards.length }));
  rows.sort((a, b) => b.stars - a.stars || a.cards - b.cards || game.order.indexOf(a.id) - game.order.indexOf(b.id));
  for (const row of rows) row.place = rows.findIndex((other) => other.stars === row.stars && other.cards === row.cards) + 1;
  return rows;
}

// ---------- Przebieg ----------

function startGame(state) {
  const ids = Object.keys(state.players).slice(0, MAX_PLAYERS);
  const decks = [0, 1, 2].map((level) => shuffled(PRZEPISY.map((_, i) => i).filter((i) => PRZEPISY[i].level === level)));
  const table = decks.map((deck) => Array.from({ length: SLOTS }, () => deck.pop()));
  const order = shuffled(ids);
  return {
    ...state,
    phase: "play",
    game: {
      move: (state.game?.move ?? 0) + 1,
      round: 1,
      order,
      turn: order[0],
      step: "move",
      bank: [...Array(5).fill(SUPPLY[ids.length]), JOKERS],
      decks,
      table,
      guests: shuffled(GOSCIE.map((_, i) => i)).slice(0, ids.length + 1),
      seats: Object.fromEntries(ids.map((id) => [id, { tokens: [0, 0, 0, 0, 0, 0], cards: [], book: [], blind: [], guests: [], turns: 0 }])),
      names: Object.fromEntries(ids.map((id) => [id, state.players[id].name])),
      log: [],
      winners: null,
    },
  };
}

function finish(state) {
  const winners = standings(state.game).filter((row) => row.place === 1).map((row) => row.id);
  const players = Object.fromEntries(Object.entries(state.players).map(([id, p]) => [id, winners.includes(id) ? { ...p, wins: (p.wins ?? 0) + 1 } : p]));
  return { ...state, phase: "end", players, game: { ...state.game, winners } };
}

const withSeat = (game, id, change) => ({ ...game, seats: { ...game.seats, [id]: { ...game.seats[id], ...change } } });
const logged = (game, entry) => ({ ...game, log: [...game.log, { n: game.move, ...entry }].slice(-LOG_SIZE) });
const winning = (game) => Object.values(game.seats).some((seat) => starsOf(seat) >= GOAL);

// Oddaje turę osobie na miejscu index w kolejności. Kto nie ma żadnego ruchu, ten czeka. Gdy kolejka wraca
// do osoby, która zaczynała, runda jest pełna, i dopiero wtedy gra może się skończyć.
function passTurn(state, index) {
  let { game } = state;
  for (let skipped = 0; skipped <= game.order.length; skipped++) {
    if (index >= game.order.length) {
      if (winning(game)) return finish({ ...state, game });
      index = 0;
      game = { ...game, round: game.round + 1 };
    }
    const id = game.order[index];
    game = { ...game, turn: id, step: "move" };
    if (canMove(game, id)) return { ...state, game };
    game = logged(withSeat(game, id, { turns: game.seats[id].turns + 1 }), { id, t: "pass" });
    index++;
  }
  return finish({ ...state, game }); // nikt nie może się ruszyć
}

// Po ruchu: oddanie nadmiaru, potem gość, a na końcu następna osoba.
function settle(state) {
  const { game } = state;
  const { turn } = game;
  const seat = game.seats[turn];
  if (sum(seat.tokens) > MAX_TOKENS) return { ...state, game: { ...game, step: "discard" } };
  const guests = waitingGuests(game, turn);
  if (guests.length > 1) return { ...state, game: { ...game, step: "guest" } };
  return endTurn(guests.length ? { ...state, game: welcome(game, guests[0]) } : state);
}

function welcome(game, guest) {
  const { turn } = game;
  const next = withSeat(game, turn, { guests: [...game.seats[turn].guests, guest] });
  return logged({ ...next, guests: game.guests.filter((other) => other !== guest) }, { id: turn, t: "guest", guest });
}

function endTurn(state) {
  const { game } = state;
  const { turn } = game;
  return passTurn({ ...state, game: withSeat(game, turn, { turns: game.seats[turn].turns + 1 }) }, game.order.indexOf(turn) + 1);
}

// Zabiera przepis ze stołu i od razu dokłada następny z tego samego stosu.
function fromTable(game, card) {
  const level = PRZEPISY[card].level;
  const slot = game.table[level].indexOf(card);
  if (slot < 0) return null;
  const deck = [...game.decks[level]];
  const next = deck.pop() ?? null;
  return {
    ...game,
    decks: game.decks.map((old, i) => (i === level ? deck : old)),
    table: game.table.map((row, i) => (i === level ? row.map((old, s) => (s === slot ? next : old)) : row)),
  };
}

// ---------- Cztery ruchy ----------
// Każdy zwraca grę po ruchu albo null, gdy tak nie wolno.

const MOVES = {
  take(game, id, { colors }) {
    if (!validTake(game.bank, colors)) return null;
    const taken = [0, 0, 0, 0, 0, 0];
    for (const c of colors) taken[c]++;
    const next = withSeat({ ...game, bank: minus(game.bank, taken) }, id, { tokens: plus(game.seats[id].tokens, taken) });
    return logged(next, { id, t: "take", colors });
  },

  // card: przepis ze stołu, a bez niego level: w ciemno z wierzchu stosu.
  book(game, id, { card, level }) {
    const seat = game.seats[id];
    if (seat.book.length >= MAX_BOOK) return null;
    const blind = card === undefined;
    let next = game;
    if (blind) {
      if (!game.decks[level]?.length) return null;
      card = game.decks[level].at(-1);
      next = { ...game, decks: game.decks.map((deck, i) => (i === level ? deck.slice(0, -1) : deck)) };
    } else {
      if (!PRZEPISY[card]) return null;
      next = fromTable(game, card);
      if (!next) return null;
    }
    const joker = [0, 0, 0, 0, 0, game.bank[OKRASA] ? 1 : 0];
    next = withSeat({ ...next, bank: minus(game.bank, joker) }, id, {
      tokens: plus(seat.tokens, joker),
      book: [...seat.book, card],
      blind: blind ? [...seat.blind, card] : seat.blind,
    });
    // Przepisu wziętego w ciemno nikt inny nie widział, więc w historii jest sam poziom.
    return logged(next, { id, t: "book", joker: joker[OKRASA] === 1, ...(blind ? { level } : { card }) });
  },

  buy(game, id, { card, pay }) {
    const seat = game.seats[id];
    if (!PRZEPISY[card] || !validPay(seat, card, pay)) return null;
    const own = seat.book.includes(card);
    const next = own ? game : fromTable(game, card);
    if (!next) return null;
    return logged(
      withSeat({ ...next, bank: plus(next.bank, pay) }, id, {
        tokens: minus(seat.tokens, pay),
        cards: [...seat.cards, card],
        book: seat.book.filter((other) => other !== card),
        blind: seat.blind.filter((other) => other !== card),
      }),
      { id, t: "buy", card, own },
    );
  },
};

function dropPlayer(state, id) {
  const { [id]: gone, ...players } = state.players;
  const next = { ...state, players };
  if (!playing(state, id)) return next;
  const { game } = state;
  const { [id]: seat, ...seats } = game.seats;
  const index = game.order.indexOf(id);
  const order = game.order.filter((other) => other !== id);
  const left = {
    ...game,
    move: game.move + 1,
    order,
    seats,
    bank: plus(game.bank, seat.tokens),
    // Przepisy z zeszytu wracają na spód swoich stosów. Kupione znikają razem z pierogarnią.
    decks: game.decks.map((deck, level) => [...seat.book.filter((card) => PRZEPISY[card].level === level), ...deck]),
  };
  if (order.length < 2) return finish({ ...next, game: left });
  return game.turn === id ? passTurn({ ...next, game: left }, index) : { ...next, game: left };
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz.
export function reduce(state, action) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;
  // Numer ruchu nie pozwala wykonać tego samego dwa razy, np. po podwójnym dotknięciu.
  const myStep = phase === "play" && game.turn === by && action?.move === game.move ? game.step : null;
  const moved = (next) => ({ ...state, game: { ...next, move: game.move + 1 } });

  switch (action?.t) {
    case "join": {
      const name = cleanName(action.name);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { wins: 0, ...actor, name } } };
      return game && has(game.names, by) ? { ...next, game: { ...game, names: { ...game.names, [by]: name } } } : next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return actor && has(players, action.id) ? dropPlayer(state, action.id) : state;

    case "start":
      return actor && phase !== "play" && Object.keys(players).length >= MIN_PLAYERS ? startGame(state) : state;

    case "take":
    case "book":
    case "buy": {
      const next = myStep === "move" ? MOVES[action.t](game, by, action) : null;
      return next ? settle(moved(next)) : state;
    }

    case "discard": {
      const seat = game?.seats[by];
      const { tokens } = action;
      if (myStep !== "discard" || !isTokens(tokens) || tokens.some((n, c) => n > seat.tokens[c]) || sum(tokens) !== sum(seat.tokens) - MAX_TOKENS) return state;
      const next = withSeat({ ...game, bank: plus(game.bank, tokens) }, by, { tokens: minus(seat.tokens, tokens) });
      return settle(moved(logged(next, { id: by, t: "discard", tokens })));
    }

    case "guest":
      return myStep === "guest" && waitingGuests(game, by).includes(action.guest) ? endTurn(moved(welcome(game, action.guest))) : state;

    case "lobby":
      return actor && phase === "end" ? { ...state, phase: "lobby" } : state;
  }
  return state;
}
