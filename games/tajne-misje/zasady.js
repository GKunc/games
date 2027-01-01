// Zasady gry Tajne misje, bez rysowania ekranu.
//
// Stan:
//   rev: numer rosnący z każdą zmianą. Pokój zapomina stan po kilku godzinach bez nikogo, a wtedy wraca on
//        z pamięci któregoś telefonu. Dzięki numerowi wygrywa najnowsza kopia (room-game.js, opcja version).
//   phase: "lobby" | "play" | "end"
//   settings: { level: "all" | "light", until: "23:30" albo "" (do odwołania) }
//   players: { id: {
//     name, score, catches (ile razy złapał), caught (ile razy dał się złapać),
//     target: id | null, last: poprzedni cel, mission: numer misji, code: „0417”,
//     swappedAt: kiedy ostatnio wymienił misję, since: kiedy dostał to zadanie,
//     answer: { id, ok, points, wait } odpowiedź na ostatnie wpisanie kodu, misses, lockedUntil
//   } }
//   used: [numer misji]     żeby misje się nie powtarzały
//   game: { startedAt, endsAt (null: do odwołania), endedAt, names: { id: imię },
//           log: [[kto, kogo, numer misji, kiedy]] }
//
// Cele, misje i kody są we wspólnym stanie, a ekran pokazuje tylko własne, i to podczas przytrzymania palca.

import { LIGHT, MISJE } from "./misje.js";
import { pick, randomInt, shuffled } from "../../assets/js/losowe.js";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 20;
export const SWAP_EVERY = 30 * 60_000;
// Zgadywanie kodów: po tylu pomyłkach z rzędu trzeba chwilę odczekać.
export const MAX_MISSES = 5;
export const LOCK_TIME = 60_000;
const MAX_LOG = 400;

const has = (object, key) => Object.hasOwn(object, key);
const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function emptyState() {
  return { rev: 0, phase: "lobby", settings: { level: "all", until: "" }, players: {}, used: [], game: null };
}

export const playing = (state, id) => state.phase === "play" && has(state.players, id);
export const pointsFor = (mission) => (mission < LIGHT ? 1 : 2);
export const swapWait = (player, now) => (player.swappedAt === null ? 0 : Math.max(0, player.swappedAt + SWAP_EVERY - now));

// ---------- Losowanie ----------

// Ile osób poluje na każdego z graczy.
export function hunters(players) {
  const count = Object.fromEntries(Object.keys(players).map((id) => [id, 0]));
  for (const { target } of Object.values(players)) if (target && has(count, target)) count[target]++;
  return count;
}

// Nowy cel: ktoś inny niż ja i niż poprzedni cel, a z reszty ten, na kogo poluje najmniej osób.
function newTarget(players, id, last) {
  const others = Object.keys(players).filter((other) => other !== id);
  const allowed = others.filter((other) => other !== last);
  const pool = allowed.length ? allowed : others;
  if (!pool.length) return null;
  const count = hunters({ ...players, [id]: { ...players[id], target: null } });
  const least = Math.min(...pool.map((other) => count[other]));
  return pick(pool.filter((other) => count[other] === least));
}

function newCode(players) {
  const taken = new Set(Object.values(players).map((p) => p.code));
  for (;;) {
    const code = String(randomInt(10_000)).padStart(4, "0");
    if (!taken.has(code)) return code;
  }
}

function drawMission(state) {
  const all = MISJE.map((_, i) => i).filter((i) => state.settings.level === "all" || i < LIGHT);
  const active = Object.values(state.players).map((p) => p.mission);
  let used = state.used;
  let pool = all.filter((i) => !used.includes(i));
  if (!pool.length) {
    used = [];
    pool = all.filter((i) => !active.includes(i));
  }
  const mission = pick(pool);
  return { mission, state: { ...state, used: [...used, mission] } };
}

const withPlayer = (state, id, change) => ({ ...state, players: { ...state.players, [id]: { ...state.players[id], ...change } } });

// Nowy cel i nowa misja, a dla złapanej osoby także nowy kod.
function assign(state, id, now, { code = false } = {}) {
  const { target, last } = state.players[id];
  const previous = target ?? last ?? null;
  const next = newTarget(state.players, id, previous);
  const drawn = drawMission(state);
  return withPlayer(drawn.state, id, {
    target: next,
    last: previous,
    mission: drawn.mission,
    since: now,
    ...(code ? { code: newCode(state.players) } : {}),
  });
}

// ---------- Przebieg ----------

const freshPlayer = (name) => ({ name, score: 0, catches: 0, caught: 0, target: null, last: null, mission: null, code: null, swappedAt: null, since: null, answer: null, misses: 0, lockedUntil: 0 });

function startGame(state, endsAt, now) {
  const ids = shuffled(Object.keys(state.players));
  // Na początku polowanie idzie w kółko, więc na każdego poluje dokładnie jedna osoba.
  let next = {
    ...state,
    phase: "play",
    players: Object.fromEntries(ids.map((id, i) => [id, { ...freshPlayer(state.players[id].name), target: ids[(i + 1) % ids.length], since: now }])),
    game: { startedAt: now, endsAt, endedAt: null, names: Object.fromEntries(ids.map((id) => [id, state.players[id].name])), log: [] },
  };
  for (const id of ids) {
    const drawn = drawMission(next);
    next = withPlayer(drawn.state, id, { mission: drawn.mission, code: newCode(next.players) });
  }
  return next;
}

const finish = (state, now) => ({ ...state, phase: "end", game: { ...state.game, endedAt: now } });

function dropPlayer(state, id, now) {
  const { [id]: gone, ...players } = state.players;
  let next = { ...state, players };
  if (state.phase !== "play") return next;
  if (Object.keys(players).length < 2) return finish(next, now);
  // Kto polował na tę osobę, dostaje nowy cel. Misja zostaje, bo nie zależy od celu.
  for (const hunter of Object.keys(players)) {
    if (next.players[hunter].target !== id) continue;
    next = withPlayer(next, hunter, { target: newTarget(next.players, hunter, id), last: id, since: now });
  }
  return next;
}

function catchTarget(state, by, action, now) {
  const me = state.players[by];
  const answerId = String(action.id ?? "").slice(0, 20);
  // Telefon powtarza wysyłkę do potwierdzenia, więc ta sama może przyjść dwa razy.
  if (!answerId || me.answer?.id === answerId) return state;
  if (now < me.lockedUntil) return withPlayer(state, by, { answer: { id: answerId, ok: false, wait: me.lockedUntil } });
  const target = state.players[me.target];
  if (!target || String(action.code) !== target.code) {
    const misses = me.misses + 1;
    const locked = misses >= MAX_MISSES;
    return withPlayer(state, by, {
      answer: { id: answerId, ok: false, wait: locked ? now + LOCK_TIME : 0 },
      misses: locked ? 0 : misses,
      lockedUntil: locked ? now + LOCK_TIME : 0,
    });
  }
  const points = pointsFor(me.mission);
  const caughtId = me.target;
  let next = withPlayer(state, by, { score: me.score + points, catches: me.catches + 1, misses: 0, answer: { id: answerId, ok: true, points, who: target.name } });
  next = withPlayer(next, caughtId, { caught: target.caught + 1 });
  next = { ...next, game: { ...next.game, log: [...next.game.log, [by, caughtId, me.mission, now]].slice(-MAX_LOG) } };
  next = assign(next, by, now);
  return assign(next, caughtId, now, { code: true });
}

// Osoby od najlepszej: { id, name, score, catches, caught, place }.
export function standings(state) {
  const list = Object.entries(state.players)
    .map(([id, p]) => ({ id, name: p.name, score: p.score, catches: p.catches, caught: p.caught }))
    .sort((a, b) => b.score - a.score || a.caught - b.caught || a.name.localeCompare(b.name, "pl"));
  for (const row of list) row.place = list.findIndex((other) => other.score === row.score) + 1;
  return list;
}

function change(state, action, now) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;
  const over = phase === "play" && game.endsAt !== null && now >= game.endsAt;

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      if (actor) return { ...withPlayer(state, by, { name }), game: game && { ...game, names: { ...game.names, [by]: name } } };
      if (Object.keys(players).length >= MAX_PLAYERS) return state;
      const next = { ...state, players: { ...players, [by]: freshPlayer(name) } };
      if (phase !== "play") return next;
      const joined = { ...next, game: { ...game, names: { ...game.names, [by]: name } } };
      return assign(joined, by, now, { code: true });
    }

    case "leave":
      return actor ? dropPlayer(state, by, now) : state;

    case "remove":
      return actor && action.id !== by && has(players, action.id) ? dropPlayer(state, action.id, now) : state;

    case "level":
      if (!actor || phase !== "lobby" || !["all", "light"].includes(action.level) || state.settings.level === action.level) return state;
      return { ...state, settings: { ...state.settings, level: action.level } };

    // Godzina końca jest tekstem, a chwilę wylicza z niej telefon, który zaczyna grę.
    case "until":
      if (!actor || phase !== "lobby" || !/^([01]\d|2[0-3]):[0-5]\d$|^$/.test(action.until) || state.settings.until === action.until) return state;
      return { ...state, settings: { ...state.settings, until: action.until } };

    case "start": {
      if (!actor || phase !== "lobby" || Object.keys(players).length < MIN_PLAYERS) return state;
      const endsAt = Number.isFinite(action.endsAt) && action.endsAt > now ? action.endsAt : null;
      return startGame(state, endsAt, now);
    }

    // Godzina końca minęła. Sprawdza to każdy telefon, który ma akurat otwartą grę.
    case "czas":
      return over ? finish(state, game.endsAt) : state;

    case "catch":
      if (!actor || phase !== "play") return state;
      return over ? finish(state, game.endsAt) : catchTarget(state, by, action, now);

    case "swap": {
      if (!actor || phase !== "play" || over || swapWait(actor, now) > 0 || action.mission !== actor.mission) return state;
      const drawn = drawMission(state);
      return withPlayer(drawn.state, by, { mission: drawn.mission, swappedAt: now });
    }

    case "end":
      return actor && phase === "play" ? finish(state, now) : state;

    case "lobby":
      if (!actor || phase !== "end") return state;
      return { ...state, phase: "lobby", game: null, players: Object.fromEntries(Object.entries(players).map(([id, p]) => [id, freshPlayer(p.name)])) };
  }
  return state;
}

// Kopia z telefonu, który pamięta więcej niż pokój. Kto zdążył w międzyczasie dołączyć, zostaje.
function restore(state, copy, now) {
  if (!Number.isInteger(copy?.rev) || copy.rev <= state.rev || !copy.players || !["lobby", "play", "end"].includes(copy.phase)) return state;
  let next = { ...emptyState(), ...copy };
  for (const [id, p] of Object.entries(state.players)) {
    const gameNames = next.game?.names ?? {};
    // Kto wyszedł z gry w nowszej kopii, nie wraca przez starszą.
    if (!has(next.players, id) && !has(gameNames, id)) next = change(next, { t: "join", by: id, name: p.name }, now);
  }
  return { ...next, rev: copy.rev + 1 };
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz, now to jego zegar.
export function reduce(state, action, now = Date.now()) {
  if (action?.t === "restore") return restore(state, action.state, now);
  const next = change(state, action, now);
  return next === state ? state : { ...next, rev: state.rev + 1 };
}
