// Zasady gry Rozbrajanie, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "play" | "end"
//   players: { id: { name, turns (ile razy w roli sapera) } }
//   level: numer poziomu z bomba.js, sapper: id | null (kto będzie saperem w następnej partii)
//   stats: { won, lost }
//   clock: zegar bomby (assets/js/zegar.js)
//   game: {
//     move (rośnie z każdym ruchem sapera), seed, level, staff (ile osób liczyła centrala na początku),
//     sapper, names: { id: imię }, pages: { id: [strona instrukcji] },
//     strikes, solved: [czy moduł zrobiony], progress: [liczba, zależnie od modułu],
//     last: { m, ok } | null   ostatni ruch sapera: który moduł i czy bez błędu
//     result: null | "won" | "strikes" | "time", left (ile zostało na zegarze)
//   }
//   progress: kable: maska bitowa przeciętych, symbole: ile naciśniętych, światła: etap * 10 + ile w etapie
//
// Bomba, instrukcja i rozwiązania wynikają z seed (bomba.js). Są w każdym telefonie, a ekran sapera pokazuje
// tylko bombę, a ekrany centrali tylko własne strony instrukcji.

import { LEVELS, dealPages, lightFor, makeBomb } from "./bomba.js";
import { randomInt } from "../../assets/js/losowe.js";
import { startClock, timeLeft } from "../../assets/js/zegar.js";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const MAX_STRIKES = 3;

const has = (object, key) => Object.hasOwn(object, key);
const replaceAt = (list, index, value) => list.map((old, i) => (i === index ? value : old));
const cleanName = (raw) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 20) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, level: 0, sapper: null, stats: { won: 0, lost: 0 }, clock: null, game: null };
}

export const bombOf = (game) => makeBomb(game.seed, game.level, game.staff);

// Czy ta osoba bierze udział w bieżącej partii: jako saper albo ze stronami instrukcji.
export const playing = (state, id) => state.phase === "play" && (state.game.sapper === id || has(state.game.pages, id));

// Kto powinien być saperem: wskazana osoba, a bez wskazania ta, która była nim najmniej razy.
export function nextSapper(state) {
  const ids = Object.keys(state.players).slice(0, MAX_PLAYERS);
  if (ids.includes(state.sapper)) return state.sapper;
  return ids.reduce((best, id) => (best === null || state.players[id].turns < state.players[best].turns ? id : best), null);
}

function startGame(state, now) {
  const sapper = nextSapper(state);
  const ids = Object.keys(state.players).slice(0, MAX_PLAYERS);
  const staff = ids.filter((id) => id !== sapper);
  const seed = randomInt(2 ** 31);
  const bomb = makeBomb(seed, state.level, staff.length);
  return {
    ...state,
    phase: "play",
    sapper: null,
    players: { ...state.players, [sapper]: { ...state.players[sapper], turns: state.players[sapper].turns + 1 } },
    clock: startClock(LEVELS[state.level].time * 1000, now),
    game: {
      move: (state.game?.move ?? 0) + 1,
      seed,
      level: state.level,
      staff: staff.length,
      sapper,
      names: Object.fromEntries(ids.map((id) => [id, state.players[id].name])),
      pages: dealPages(bomb, staff, randomInt),
      strikes: 0,
      solved: bomb.modules.map(() => false),
      progress: bomb.modules.map(() => 0),
      last: null,
      result: null,
      left: null,
    },
  };
}

function finish(state, result, now) {
  const won = result === "won";
  return {
    ...state,
    phase: "end",
    clock: null,
    stats: { won: state.stats.won + (won ? 1 : 0), lost: state.stats.lost + (won ? 0 : 1) },
    game: { ...state.game, result, left: Math.max(0, timeLeft(state.clock, now)) },
  };
}

// ---------- Ruchy sapera ----------
// Każdy zwraca null (nic się nie dzieje) albo { ok, progress, solved }.

const MOVES = {
  cut(module, progress, { i }) {
    if (module.type !== "kable" || !Number.isInteger(i) || i < 0 || i >= module.wires.length || progress & (1 << i)) return null;
    const ok = i === module.solution;
    return { ok, progress: progress | (1 << i), solved: ok };
  },
  button(module, progress, { hold, digit }) {
    if (module.type !== "przycisk" || typeof hold !== "boolean") return null;
    const ok = hold === module.solution.hold && (!hold || digit === module.solution.digit);
    return { ok, progress, solved: ok };
  },
  symbol(module, progress, { i }) {
    const { symbols, solution } = module;
    if (module.type !== "symbole" || !has(symbols, i) || solution.indexOf(symbols[i]) < progress) return null;
    const ok = solution[progress] === symbols[i];
    return { ok, progress: progress + (ok ? 1 : 0), solved: ok && progress + 1 === symbols.length };
  },
  light(module, progress, { color }, bomb, strikes) {
    if (module.type !== "swiatla" || !"rbyg".includes(color) || color.length !== 1) return null;
    const stage = Math.floor(progress / 10);
    const at = progress % 10;
    // Po pomyłce ten sam etap zaczyna się od nowa, a obowiązuje już inny wiersz tabeli.
    if (lightFor(bomb, module.flashes[at], strikes) !== color) return { ok: false, progress: stage * 10, solved: false };
    if (at < stage) return { ok: true, progress: progress + 1, solved: false };
    return { ok: true, progress: (stage + 1) * 10, solved: stage + 1 === module.stages };
  },
  word(module, progress, { word }) {
    if (module.type !== "haslo" || typeof word !== "string" || word.length !== module.wheels.length) return null;
    const ok = word === module.solution;
    return { ok, progress, solved: ok };
  },
};

function sapperMove(state, action, now) {
  const { game } = state;
  const { m } = action;
  const bomb = bombOf(game);
  if (action.move !== game.move || !Number.isInteger(m) || !bomb.modules[m] || game.solved[m]) return state;
  const done = MOVES[action.t](bomb.modules[m], game.progress[m], action, bomb, game.strikes);
  if (!done) return state;
  const next = {
    ...state,
    game: {
      ...game,
      move: game.move + 1,
      strikes: game.strikes + (done.ok ? 0 : 1),
      progress: replaceAt(game.progress, m, done.progress),
      solved: replaceAt(game.solved, m, done.solved),
      last: { m, ok: done.ok },
    },
  };
  if (next.game.strikes >= MAX_STRIKES) return finish(next, "strikes", now);
  return next.game.solved.every(Boolean) ? finish(next, "won", now) : next;
}

// ---------- Wyjścia ----------

function dropPlayer(state, id) {
  const { [id]: gone, ...players } = state.players;
  const next = { ...state, players, sapper: state.sapper === id ? null : state.sapper };
  if (!playing(state, id)) return next;
  const { game } = state;
  const staff = Object.keys(game.pages).filter((other) => other !== id);
  if (!staff.length) return { ...next, phase: "lobby", clock: null, game: null };
  // Bez sapera nikt nie widzi bomby, więc przejmuje ją osoba z centrali, która była saperem najmniej razy.
  const sapper = game.sapper === id ? nextSapper({ players: Object.fromEntries(staff.map((other) => [other, players[other]])), sapper: null }) : game.sapper;
  const rest = staff.filter((other) => other !== sapper);
  if (!rest.length) return { ...next, phase: "lobby", clock: null, game: null };
  return { ...next, game: { ...game, move: game.move + 1, sapper, pages: movePages(game, rest) } };
}

// Strony osób, których już nie ma w centrali, idą do tych, które mają ich najmniej.
function movePages(game, staff) {
  const pages = Object.fromEntries(staff.map((id) => [id, [...game.pages[id]]]));
  const loose = Object.keys(game.pages).filter((id) => !staff.includes(id)).flatMap((id) => game.pages[id]);
  for (const page of loose) {
    const least = staff.reduce((best, id) => (pages[id].length < pages[best].length ? id : best));
    pages[least].push(page);
  }
  return pages;
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz, now to jego zegar.
export function reduce(state, action, now = Date.now()) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;

  switch (action?.t) {
    case "join": {
      const name = cleanName(action.name);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { turns: 0, ...actor, name } } };
      return game && has(game.names, by) ? { ...next, game: { ...game, names: { ...game.names, [by]: name } } } : next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return actor && has(players, action.id) ? dropPlayer(state, action.id) : state;

    case "level":
      if (!actor || phase !== "lobby" || !LEVELS[action.level] || state.level === action.level) return state;
      return { ...state, level: action.level };

    case "sapper":
      return actor && phase === "lobby" && has(players, action.id) && state.sapper !== action.id ? { ...state, sapper: action.id } : state;

    case "start":
      return actor && phase === "lobby" && Object.keys(players).length >= MIN_PLAYERS ? startGame(state, now) : state;

    case "czas":
      return phase === "play" ? finish(state, "time", now) : state;

    case "cut":
    case "button":
    case "symbol":
    case "light":
    case "word":
      return phase === "play" && by === game.sapper ? sapperMove(state, action, now) : state;

    case "stop":
      return actor && playing(state, by) ? { ...state, phase: "lobby", clock: null, game: null } : state;

    case "lobby":
      return actor && phase === "end" ? { ...state, phase: "lobby" } : state;
  }
  return state;
}
