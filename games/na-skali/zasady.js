// Zasady gry Na skali, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "clue" (hasło) | "guess" (wskazówka) | "bet" (obstawianie strony) | "reveal" | "end"
//   players: { id: { name, team: 0 | 1 } }
//   used: [numer skali]                żeby skale się nie powtarzały
//   game: {
//     move (rośnie z każdą zmianą etapu), round, team (która drużyna zgaduje), giver (kto podpowiada),
//     lastGiver: [id, id]              kto ostatnio podpowiadał w każdej drużynie
//     scale: numer skali, target: środek celu, needle: wskazówka, mover: kto ją ostatnio ruszył,
//     clue, swapped (skala była już wymieniona), side: "left" | "right" | null, scores: [n, n],
//     gain: { points, other } | null, names: { id: imię }
//   }
//
// Cel i wskazówka to liczby od 0 (lewy koniec skali) do 100 (prawy). Cel jest we wspólnym stanie,
// a pokazuje go tylko ekran podpowiadającego (tak samo jak w Kościach kłamcy).

import { SKALE } from "./skale.js";
import { pick, randomInt, shuffled } from "../../assets/js/losowe.js";

export const TEAMS = ["Lisy", "Żaby"];
export const GOAL = 10;
export const MIN_TEAM = 2;
export const MAX_CLUE = 60;
// Do tylu od środka celu sięgają strefy za 4, 3 i 2 punkty. Każda jest tak samo szeroka.
export const ZONES = [[2.5, 4], [7.5, 3], [12.5, 2]];
// Cel nie leży na samym końcu skali, żeby było widać całą najważniejszą strefę.
const EDGE = 4;

const has = (object, key) => Object.hasOwn(object, key);
const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, used: [], game: null };
}

export const playing = (state, id) => state.phase !== "lobby" && state.phase !== "end" && has(state.players, id);

export const teamOf = (state, team) => Object.keys(state.players).filter((id) => state.players[id].team === team);
export const teamsReady = (state) => [0, 1].every((team) => teamOf(state, team).length >= MIN_TEAM);

export function pointsFor(target, needle) {
  const away = Math.abs(target - needle);
  return ZONES.find(([reach]) => away <= reach)?.[1] ?? 0;
}

// Co ta osoba może teraz robić.
export const canAim = (state, id) => state.phase === "guess" && state.players[id]?.team === state.game.team && id !== state.game.giver;
export const canBet = (state, id) => state.phase === "bet" && has(state.players, id) && state.players[id].team !== state.game.team;
export const canGive = (state, id) => state.phase === "clue" && state.game.giver === id;

// ---------- Przebieg ----------

function drawScale(used) {
  const all = SKALE.map((_, i) => i);
  const left = all.filter((i) => !used.includes(i));
  // Po przejściu całej listy zaczynamy od nowa, ale nie od skal sprzed chwili.
  const pool = left.length ? left : all.filter((i) => !used.slice(-20).includes(i));
  const scale = pick(pool);
  return { scale, used: left.length ? [...used, scale] : [...used.slice(-20), scale] };
}

// Następna osoba w drużynie po tej, która podpowiadała ostatnio.
function nextGiver(state, team, last) {
  const ids = teamOf(state, team);
  return ids[(ids.indexOf(last) + 1) % ids.length];
}

function startRound(state, team, scores) {
  const { game } = state;
  const lastGiver = [...(game?.lastGiver ?? [null, null])];
  const giver = nextGiver(state, team, lastGiver[team]);
  lastGiver[team] = giver;
  const { scale, used } = drawScale(state.used);
  return {
    ...state,
    phase: "clue",
    used,
    game: {
      move: (game?.move ?? 0) + 1,
      round: (game?.round ?? 0) + 1,
      team,
      giver,
      lastGiver,
      scale,
      target: EDGE + randomInt(101 - 2 * EDGE),
      needle: 50,
      mover: null,
      clue: "",
      swapped: false,
      side: null,
      scores,
      gain: null,
      names: Object.fromEntries(Object.entries(state.players).map(([id, p]) => [id, p.name])),
    },
  };
}

function reveal(state) {
  const { game } = state;
  const points = pointsFor(game.target, game.needle);
  const side = game.target < game.needle ? "left" : "right";
  // Przy trafieniu za 4 obstawianie nic nie daje.
  const other = points !== 4 && game.side === side ? 1 : 0;
  const scores = [...game.scores];
  scores[game.team] += points;
  scores[1 - game.team] += other;
  return { ...state, phase: "reveal", game: { ...game, move: game.move + 1, scores, gain: { points, other } } };
}

export function winner({ scores }) {
  return Math.max(...scores) >= GOAL && scores[0] !== scores[1] ? (scores[0] > scores[1] ? 0 : 1) : null;
}

function dropPlayer(state, id) {
  const { [id]: gone, ...players } = state.players;
  const next = { ...state, players };
  if (state.phase === "lobby" || state.phase === "end") return next;
  // Bez dwóch osób w każdej drużynie nie ma jak grać dalej.
  if (!teamsReady(next)) return { ...next, phase: "lobby", game: null };
  if (state.game.giver !== id || state.phase === "reveal") return next;
  // Podpowiadający wyszedł, zanim padło hasło: runda od nowa z następną osobą. Po haśle gra toczy się dalej.
  return state.phase === "clue" ? startRound(next, state.game.team, state.game.scores) : next;
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz.
export function reduce(state, action) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;
  const current = action?.move === game?.move;

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      const team = actor?.team ?? (teamOf(state, 1).length < teamOf(state, 0).length ? 1 : 0);
      const next = { ...state, players: { ...players, [by]: { name, team } } };
      if (game) next.game = { ...game, names: { ...game.names, [by]: name } };
      return next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return actor && action.id !== by && has(players, action.id) ? dropPlayer(state, action.id) : state;

    case "team": {
      const id = action.id ?? by;
      if (!actor || phase !== "lobby" || !has(players, id) || ![0, 1].includes(action.team) || players[id].team === action.team) return state;
      return { ...state, players: { ...players, [id]: { ...players[id], team: action.team } } };
    }

    case "shuffle": {
      if (!actor || phase !== "lobby") return state;
      const order = shuffled(Object.keys(players));
      return { ...state, players: Object.fromEntries(order.map((id, i) => [id, { ...players[id], team: i % 2 }])) };
    }

    // seen: skale pokazane wcześniej na tym telefonie, także w innych pokojach.
    case "start": {
      if (!actor || phase !== "lobby" || !teamsReady(state)) return state;
      const seen = Array.isArray(action.seen) ? action.seen.filter((i) => Number.isInteger(i) && i >= 0 && i < SKALE.length) : [];
      return startRound({ ...state, used: [...new Set([...state.used, ...seen])] }, randomInt(2), [0, 0]);
    }

    case "swap": {
      if (!canGive(state, by) || game.swapped || !current) return state;
      const { scale, used } = drawScale(state.used);
      return { ...state, used, game: { ...game, move: game.move + 1, scale, swapped: true, target: EDGE + randomInt(101 - 2 * EDGE) } };
    }

    // Puste hasło: podpowiadający mówi je na głos.
    case "clue":
      if (!canGive(state, by) || !current) return state;
      return { ...state, phase: "guess", game: { ...game, move: game.move + 1, clue: cleanText(action.text, MAX_CLUE) } };

    // Liczy się ostatni ruch, a ekran pokazuje, kto go zrobił.
    case "aim": {
      if (!canAim(state, by) || !Number.isFinite(action.at) || action.round !== game.round) return state;
      const needle = Math.round(Math.min(100, Math.max(0, action.at)) * 10) / 10;
      return needle === game.needle && game.mover === by ? state : { ...state, game: { ...game, needle, mover: by } };
    }

    case "lock":
      if (!canAim(state, by) || !current) return state;
      return { ...state, phase: "bet", game: { ...game, move: game.move + 1 } };

    case "side":
      if (!canBet(state, by) || !["left", "right"].includes(action.side) || game.side === action.side) return state;
      return { ...state, game: { ...game, side: action.side } };

    case "reveal":
      return canBet(state, by) && current && game.side ? reveal(state) : state;

    case "next":
      if (!actor || phase !== "reveal" || !current) return state;
      if (winner(game) !== null) return { ...state, phase: "end", game: { ...game, move: game.move + 1 } };
      return startRound(state, 1 - game.team, game.scores);

    case "lobby":
      return actor && phase === "end" && current ? { ...state, phase: "lobby", game: null } : state;
  }
  return state;
}
