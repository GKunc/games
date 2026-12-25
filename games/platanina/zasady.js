// Zasady Plątaniny, bez rysowania ekranu i bez słownika.
//
// Stan:
//   phase: "lobby" | "play" | "results"
//   players: { id: { name, total } }   total: punkty z poprzednich rund
//   settings: { size, time }
//   game: {
//     round, move (rośnie z każdą zmianą fazy), size, limit (sekundy), grid: [litery],
//     startedAt, endedAt (zegar gospodarza), found: { id: [słowa] }, names: { id: imię }
//   }
//
// Siatkę losuje i sprawdza słownikiem telefon, który zaczyna rundę. Słowa sprawdza telefon gracza,
// a gospodarz pilnuje, czy da się je ułożyć na tej siatce i czy przyszły na czas.

import { LETTERS } from "../../assets/js/slownik.js";

export const SIZES = [4, 5];
export const TIMES = [60, 120, 180];
export const MIN_LENGTH = 3;
export const DEFAULT_SETTINGS = { size: 4, time: 120 };

const MAX_WORDS = 500;
// „Czas minął” z telefonu, którego zegar trochę się spieszy, przyjmujemy chwilę przed końcem.
const END_SLACK = 1000;
// Słowa znalezione w ostatnich sekundach mogą dojść już po końcu rundy.
const LATE_WORDS = 10000;

const POINTS = [0, 0, 0, 1, 2, 3, 5, 8, 12];
export const wordPoints = (word) => POINTS[Math.min(word.length, POINTS.length - 1)];

export function emptyState() {
  return { phase: "lobby", players: {}, settings: DEFAULT_SETTINGS, game: null };
}

export const playing = (state, id) => state.phase === "play" && Object.hasOwn(state.players, id);

const neighbours = new Map();
export function neighboursOf(size) {
  if (!neighbours.has(size)) {
    neighbours.set(
      size,
      Array.from({ length: size * size }, (_, i) => {
        const r = Math.floor(i / size);
        const c = i % size;
        const near = [];
        for (let y = Math.max(0, r - 1); y <= Math.min(size - 1, r + 1); y++) {
          for (let x = Math.max(0, c - 1); x <= Math.min(size - 1, c + 1); x++) {
            if (y !== r || x !== c) near.push(y * size + x);
          }
        }
        return near;
      }),
    );
  }
  return neighbours.get(size);
}

// Pola, po których da się ułożyć słowo, albo null.
export function findPath(grid, size, word) {
  const near = neighboursOf(size);
  const path = [];
  const walk = (i, k) => {
    if (grid[i] !== word[k] || path.includes(i)) return false;
    path.push(i);
    if (k === word.length - 1 || near[i].some((j) => walk(j, k + 1))) return true;
    path.pop();
    return false;
  };
  for (let i = 0; i < grid.length; i++) if (walk(i, 0)) return path;
  return null;
}

// Punkty za rundę: słowo znalezione przez więcej niż jedną osobę nie daje nikomu punktów.
// { id: { score, words: [{ word, points, shared }] } }, słowa od najdłuższego.
export function roundResults(game) {
  const times = new Map();
  for (const words of Object.values(game.found)) for (const word of words) times.set(word, (times.get(word) ?? 0) + 1);
  return Object.fromEntries(
    Object.entries(game.found).map(([id, words]) => {
      const list = words
        .map((word) => {
          const shared = times.get(word) > 1;
          return { word, shared, points: shared ? 0 : wordPoints(word) };
        })
        .sort((a, b) => a.shared - b.shared || b.word.length - a.word.length || a.word.localeCompare(b.word, "pl"));
      return [id, { score: list.reduce((sum, w) => sum + w.points, 0), words: list }];
    }),
  );
}

// Gracze od najlepszego: { id, score (ta runda), total (razem z nią) }.
export function standings(state) {
  const results = roundResults(state.game);
  return Object.entries(state.players)
    .map(([id, p]) => ({ id, score: results[id]?.score ?? 0, total: p.total + (results[id]?.score ?? 0) }))
    .sort((a, b) => b.total - a.total || b.score - a.score);
}

const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

function addWords(game, by, raw) {
  const mine = new Set(game.found[by] ?? []);
  const before = mine.size;
  for (const word of raw.slice(0, MAX_WORDS)) {
    if (mine.size >= MAX_WORDS || typeof word !== "string" || mine.has(word)) continue;
    if (word.length >= MIN_LENGTH && word.length <= game.grid.length && findPath(game.grid, game.size, word)) mine.add(word);
  }
  return mine.size === before ? game : { ...game, found: { ...game.found, [by]: [...mine] } };
}

function dropPlayer(state, id) {
  const { [id]: gone, ...players } = state.players;
  if (!state.game) return { ...state, players };
  const { [id]: words, ...found } = state.game.found;
  return { ...state, players, game: { ...state.game, found } };
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz, więc Date.now() to jego zegar.
export function reduce(state, action) {
  const { players, phase, game, settings } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = Object.hasOwn(players, by) ? players[by] : null;
  const current = action?.move === game?.move;

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { name, total: actor?.total ?? 0 } } };
      if (game) next.game = { ...game, names: { ...game.names, [by]: name }, found: { ...game.found, [by]: game.found[by] ?? [] } };
      return next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return actor && action.id !== by && Object.hasOwn(players, action.id) ? dropPlayer(state, action.id) : state;

    case "settings": {
      const { size, time } = action.settings ?? {};
      if (!actor || phase !== "lobby" || !SIZES.includes(size) || !TIMES.includes(time)) return state;
      return { ...state, settings: { size, time } };
    }

    case "start": {
      const { grid } = action;
      if (!actor || phase === "play" || !current) return state;
      if (!Array.isArray(grid) || grid.length !== settings.size ** 2) return state;
      if (!grid.every((ch) => typeof ch === "string" && ch.length === 1 && LETTERS.includes(ch))) return state;
      const results = phase === "results" ? roundResults(game) : {};
      const ids = Object.keys(players);
      return {
        ...state,
        phase: "play",
        players: Object.fromEntries(ids.map((id) => [id, { ...players[id], total: players[id].total + (results[id]?.score ?? 0) }])),
        game: {
          round: (game?.round ?? 0) + 1,
          move: (game?.move ?? 0) + 1,
          size: settings.size,
          limit: settings.time,
          grid,
          startedAt: Date.now(),
          endedAt: null,
          found: Object.fromEntries(ids.map((id) => [id, []])),
          names: Object.fromEntries(ids.map((id) => [id, players[id].name])),
        },
      };
    }

    case "words": {
      if (!actor || !game || action.round !== game.round || !Array.isArray(action.words)) return state;
      if (phase !== "play" && !(phase === "results" && Date.now() - game.endedAt < LATE_WORDS)) return state;
      const next = addWords(game, by, action.words);
      return next === game ? state : { ...state, game: next };
    }

    case "finish":
      if (phase !== "play" || !current || Date.now() - game.startedAt < game.limit * 1000 - END_SLACK) return state;
      return { ...state, phase: "results", game: { ...game, move: game.move + 1, endedAt: Date.now() } };

    // Od nowa: punkty wracają do zera i można zmienić ustawienia.
    case "lobby":
      if (!actor || phase !== "results" || !current) return state;
      return {
        ...state,
        phase: "lobby",
        players: Object.fromEntries(Object.entries(players).map(([id, p]) => [id, { ...p, total: 0 }])),
        game: null,
      };
  }
  return state;
}
