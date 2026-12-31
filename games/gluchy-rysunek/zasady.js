// Zasady gry Głuchy rysunek, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "work" (pisanie i rysowanie) | "show" (finał) | "end" (łańcuchy do obejrzenia jeszcze raz)
//   players: { id: { name } }
//   settings: { pace: "fast" | "normal" | "slow" }
//   clock: zegar etapu (assets/js/zegar.js)
//   game: {
//     move (rośnie z każdą zmianą etapu), id: początek kluczy tej partii w schowku pokoju,
//     order: [id], names: { id: imię }, step (0 … liczba osób − 1),
//     chains: [[ogniwo albo null]]     chains[łańcuch][etap], null: osoby nie było, więc łańcuch poczekał
//     drafts: { łańcuch: ogniwo }      niedokończone, wchodzą dopiero, gdy minie czas
//     show: { chain, links, open }     finał: który łańcuch, ile ogniw widać, czy dalej może nacisnąć każdy
//   }
//   ogniwo: { by, kind: "text", text } | { by, kind: "draw", key }, a gdy ktoś nie zdążył: { by, kind, blank: true }
//
// Rysunki są za duże na wspólny stan, więc leżą w schowku pokoju (sync.js), a tutaj są tylko ich klucze.
// Zdania i opisy innych są we wspólnym stanie, a ekran pokazuje tylko ostatnie ogniwo (jak w Kościach kłamcy).

import { pick, randomInt, shuffled } from "../../assets/js/losowe.js";
import { startClock } from "../../assets/js/zegar.js";
import { ZDANIA } from "./zdania.js";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const MAX_SENTENCE = 100;
// Sekundy na etap: pierwsze zdanie, rysunek, opis rysunku.
export const PACES = {
  fast: { first: 45, draw: 60, text: 35 },
  normal: { first: 60, draw: 90, text: 50 },
  slow: { first: 90, draw: 150, text: 80 },
};
export const IDLE = 20_000; // po takiej ciszy łańcuch w finale może przesuwać każdy

const has = (object, key) => Object.hasOwn(object, key);
export const cleanText = (raw, max = MAX_SENTENCE) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, settings: { pace: "normal" }, game: null, clock: null };
}

export const playing = (state, id) => state.phase !== "lobby" && has(state.players, id) && state.game.order.includes(id);

// ---------- Przydział ----------

// O ile miejsc przy stole przesuwa się łańcuch w danym etapie: 0, 1, −1, 2, −2… Każdy łańcuch odwiedza każdą
// osobę dokładnie raz, w każdym etapie każda osoba ma jeden łańcuch, a rysunki przychodzą wciąż od kogoś innego.
export const shift = (step, count) => (step % 2 ? (step + 1) / 2 : (count - step / 2) % count);
export const personAt = (game, chain, step) => game.order[(chain + shift(step, game.order.length)) % game.order.length];

export function chainOf(game, id, step = game.step) {
  const seat = game.order.indexOf(id);
  const count = game.order.length;
  return seat < 0 ? -1 : (seat - shift(step, count) + count) % count;
}

export const itemKey = (game, chain, step = game.step) => `${game.id}-${chain}-${step}`;
export const links = (game, chain) => game.chains[chain].filter(Boolean);

// Ostatnie ogniwo przed bieżącym etapem, czyli to, co widzi następna osoba.
export const previous = (game, chain) => game.chains[chain].slice(0, game.step).filter(Boolean).at(-1) ?? null;

// Po tekście jest rysunek, po rysunku tekst, także wtedy, gdy po drodze kogoś zabrakło.
export const kindOf = (game, chain) => (previous(game, chain)?.kind === "text" ? "draw" : "text");

// Zadanie osoby w bieżącym etapie: { chain, kind, from (ogniwo do przerobienia albo null), done }.
export function taskOf(state, id) {
  const { game } = state;
  if (state.phase !== "work" || !playing(state, id)) return null;
  const chain = chainOf(game, id);
  return { chain, kind: kindOf(game, chain), from: previous(game, chain), done: Boolean(game.chains[chain][game.step]) };
}

export const activePlayers = (state) => state.game.order.filter((id) => has(state.players, id));
export const pending = (state) => activePlayers(state).filter((id) => !taskOf(state, id).done);

// ---------- Etapy ----------

function stepTime(state) {
  const pace = PACES[state.settings.pace];
  if (state.game.step === 0) return pace.first;
  return activePlayers(state).some((id) => taskOf(state, id).kind === "draw") ? pace.draw : pace.text;
}

const openStep = (state, now) => ({ ...state, clock: startClock(stepTime(state) * 1000, now) });

function openShow(state, now) {
  const { game } = state;
  const first = game.chains.findIndex((_, chain) => links(game, chain).length);
  if (first < 0) return { ...state, phase: "lobby", game: null, clock: null };
  return { ...state, phase: "show", clock: startClock(IDLE, now), game: { ...game, move: game.move + 1, show: { chain: first, links: 1, open: false } } };
}

// Zamyka etap. Kto nie skończył, oddaje to, co ma na ekranie, a bez niczego pustą kartkę.
function closeStep(state, now) {
  const { game, players } = state;
  const chains = game.chains.map((chain, c) => {
    const by = personAt(game, c, game.step);
    const kind = kindOf(game, c);
    const link = chain[game.step] ?? game.drafts[c] ?? null;
    if (link) return [...chain.slice(0, game.step), link];
    // Osoby nie ma, więc łańcuch po prostu poczeka na następną.
    if (!has(players, by)) return [...chain.slice(0, game.step), null];
    // Pierwsze zdanie nie może być puste, bo cały łańcuch nie miałby od czego zacząć.
    const blank = previous(game, c) ? { by, kind, blank: true } : { by, kind, text: pick(ZDANIA) };
    return [...chain.slice(0, game.step), blank];
  });
  const next = { ...state, game: { ...game, move: game.move + 1, chains, drafts: {}, step: game.step + 1 } };
  return next.game.step >= game.order.length ? openShow(next, now) : openStep(next, now);
}

const settle = (state, now) => (state.phase === "work" && !pending(state).length ? closeStep(state, now) : state);

const setLink = (game, chain, link) => ({ ...game, chains: game.chains.map((list, c) => (c === chain ? Object.assign([...list], { [game.step]: link }) : list)) });

function dropPlayer(state, id, now) {
  const { [id]: gone, ...players } = state.players;
  const next = { ...state, players };
  if (state.phase !== "work" || !playing(state, id)) return next;
  if (activePlayers(next).length >= 2) return settle(next, now);
  // Nie ma już komu podawać dalej: pokazujemy, co powstało.
  return next.game.step > 1 ? openShow(next, now) : { ...next, phase: "lobby", game: null, clock: null };
}

// Kto w finale naciska „dalej”: właściciel łańcucha, a gdy go nie ma albo milczy, każdy z graczy.
export function canReveal(state, id) {
  const { game, players } = state;
  if (state.phase !== "show" || !has(players, id)) return false;
  const owner = game.order[game.show.chain];
  return id === owner || game.show.open || !has(players, owner);
}

// Następny łańcuch w finale, w którym cokolwiek powstało.
export function nextChain(game) {
  for (let chain = game.show.chain + 1; chain < game.chains.length; chain++) if (links(game, chain).length) return chain;
  return -1;
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz.
export function reduce(state, action, now = Date.now()) {
  const { players, phase, game, settings } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { ...actor, name } } };
      return game && has(game.names, by) ? { ...next, game: { ...game, names: { ...game.names, [by]: name } } } : next;
    }

    case "leave":
      return actor ? dropPlayer(state, by, now) : state;

    case "remove":
      return actor && has(players, action.id) ? dropPlayer(state, action.id, now) : state;

    case "set":
      return actor && phase === "lobby" && has(PACES, action.pace) && action.pace !== settings.pace ? { ...state, settings: { pace: action.pace } } : state;

    case "start": {
      const ids = Object.keys(players).slice(0, MAX_PLAYERS);
      if (!actor || phase !== "lobby" || ids.length < MIN_PLAYERS) return state;
      const order = shuffled(ids);
      const next = {
        ...state,
        phase: "work",
        game: {
          move: 1,
          id: `g${randomInt(1_000_000_000).toString(36)}`,
          order,
          names: Object.fromEntries(order.map((id) => [id, players[id].name])),
          step: 0,
          chains: order.map(() => []),
          drafts: {},
          show: null,
        },
      };
      return openStep(next, now);
    }

    // Gotowe ogniwo, a z draft: true to, co ktoś miał na ekranie, gdy telefon zasypiał.
    case "link": {
      const task = taskOf(state, by);
      if (!task || task.done || action.game !== game.id || action.step !== game.step) return state;
      const text = cleanText(action.text);
      if (task.kind === "text" && !text) return state;
      const link = task.kind === "text" ? { by, kind: "text", text } : { by, kind: "draw", key: itemKey(game, task.chain) };
      if (action.draft) return { ...state, game: { ...game, drafts: { ...game.drafts, [task.chain]: link } } };
      return settle({ ...state, game: setLink(game, task.chain, link) }, now);
    }

    // „Popraw”: ogniwo wraca do osoby, ale gdy czas minie, i tak pójdzie dalej.
    case "redo": {
      const task = taskOf(state, by);
      if (!task?.done || action.step !== game.step) return state;
      const link = game.chains[task.chain][game.step];
      return { ...state, game: { ...setLink(game, task.chain, undefined), drafts: { ...game.drafts, [task.chain]: link } } };
    }

    case "czas":
      if (phase === "work") return closeStep(state, now);
      return phase === "show" ? { ...state, clock: null, game: { ...game, show: { ...game.show, open: true } } } : state;

    // ---------- Finał ----------

    case "more": {
      if (!canReveal(state, by) || action.chain !== game.show.chain || action.links !== game.show.links) return state;
      const { chain, links: shown } = game.show;
      if (shown < links(game, chain).length) return { ...state, clock: startClock(IDLE, now), game: { ...game, show: { chain, links: shown + 1, open: false } } };
      const next = nextChain(game);
      if (next < 0) return { ...state, phase: "end", clock: null, game: { ...game, move: game.move + 1 } };
      return { ...state, clock: startClock(IDLE, now), game: { ...game, show: { chain: next, links: 1, open: false } } };
    }

    case "lobby":
      return actor && phase === "end" ? { ...state, phase: "lobby", game: null, clock: null } : state;
  }
  return state;
}
