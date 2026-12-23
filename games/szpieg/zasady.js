// Zasady Szpiega, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "play" | "vote" | "guess" | "reveal"
//   players: { id: { name, score } }   wszyscy w pokoju
//   leader: id prowadzącego | null     nie gra, zna miejsce i szpiega
//   settings: { minutes, roles }
//   used: [id miejsca]                 żeby miejsca się nie powtarzały
//   round: numer ostatniej rundy
//   game: {
//     place, spy, order: [id], names: { id: imię }, roles: { id: numer roli },
//     asker, prev (kto pytał przed nim), prompt (pytanie do wszystkich),
//     clock: { left, since, paused }, votes: { id: na kogo }, tie: [id] | null, result
//   }
//
// Miejsce i szpieg są we wspólnym stanie, a każdy ekran pokazuje tylko to, co jego gracz ma
// wiedzieć (tak samo jak w Kościach kłamcy).

import { MIEJSCA } from "./miejsca.js";

export const MINUTES = [4, 6, 8, 10];
export const MIN_PLAYERS = 3;
export const DEFAULT_SETTINGS = { minutes: 6, roles: true };
export const POINTS = { escaped: 3, guessed: 2, caught: 1, vote: 1 };
const EXTRA = 60_000;
const MAX_LEFT = 30 * 60_000;
// Zegary telefonów trochę się różnią, więc „czas minął” przyjmujemy chwilę wcześniej.
const TIME_SLACK = 1500;

const has = (object, key) => Object.hasOwn(object, key);

export const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export const placeById = (id) => MIEJSCA.find((m) => m.id === id) ?? null;

export function emptyState() {
  return { phase: "lobby", players: {}, leader: null, settings: DEFAULT_SETTINGS, used: [], round: 0, game: null };
}

const running = (state) => state.phase !== "lobby" && state.phase !== "reveal";

// Kto weźmie udział w rundzie: wszyscy poza prowadzącym.
export const seated = (state) => Object.keys(state.players).filter((id) => id !== state.leader);

// Rundą steruje prowadzący, a gdy go nie ma, każdy gracz.
export const canLead = (state, id) => (state.leader ? id === state.leader : has(state.players, id));

// Kogo może teraz zapytać pytający. Przy czterech i więcej osobach nie odpytuje się tego, kto pytał przed chwilą.
export function askable(game) {
  const others = game.order.filter((id) => id !== game.asker);
  return game.order.length >= 4 ? others.filter((id) => id !== game.prev) : others;
}

export const timeLeft = (clock, now) => Math.max(0, clock.paused ? clock.left : clock.left - (now - clock.since));

function random(n) {
  return crypto.getRandomValues(new Uint32Array(1))[0] % n;
}

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- Przebieg ----------

function startRound(state, wanted) {
  const order = seated(state);
  let used = state.used;
  let place = placeById(wanted);
  if (!place) {
    let pool = MIEJSCA.filter((m) => !used.includes(m.id));
    if (!pool.length) {
      used = [];
      pool = MIEJSCA;
    }
    place = pool[random(pool.length)];
  }
  // Role się nie powtarzają, dopóki starcza ich dla wszystkich.
  const roles = shuffled(place.role.map((_, n) => n));
  return {
    ...state,
    phase: "play",
    round: state.round + 1,
    used: [...used.filter((id) => id !== place.id), place.id],
    game: {
      place: place.id,
      spy: order[random(order.length)],
      order,
      names: Object.fromEntries(Object.entries(state.players).map(([id, p]) => [id, p.name])),
      roles: state.settings.roles ? Object.fromEntries(order.map((id, i) => [id, roles[i % roles.length]])) : {},
      asker: order[random(order.length)],
      prev: null,
      prompt: "",
      clock: { left: state.settings.minutes * 60_000, since: Date.now(), paused: false },
      votes: {},
      tie: null,
      result: null,
    },
  };
}

// Koniec rundy. kind:
//   "escaped"  szpieg nie został wskazany        "caught"  wskazany i nie zgadł miejsca
//   "guessed"  wskazany, ale zgadł miejsce       "void"    runda nieważna (za mało osób)
//   "hit" / "miss"  sam przerwał rundę i zgadł / nie zgadł
function finish(state, kind, extra = {}) {
  const { game } = state;
  const gains = {};
  if (kind === "escaped" || kind === "hit") gains[game.spy] = POINTS.escaped;
  if (kind === "guessed") gains[game.spy] = POINTS.guessed;
  if (kind === "caught" || kind === "miss") {
    for (const id of game.order) {
      if (id !== game.spy) gains[id] = POINTS.caught + (game.votes[id] === game.spy ? POINTS.vote : 0);
    }
  }
  const players = { ...state.players };
  for (const [id, gain] of Object.entries(gains)) {
    if (players[id]) players[id] = { ...players[id], score: players[id].score + gain };
  }
  return { ...state, phase: "reveal", players, game: { ...game, tie: null, result: { kind, accused: null, guess: null, gains, ...extra } } };
}

const startVote = (state) => ({ ...state, phase: "vote", game: { ...state.game, votes: {}, tie: null, prompt: "" } });

function accuse(state, id) {
  if (id !== state.game.spy) return finish(state, "escaped", { accused: id });
  return { ...state, phase: "guess", game: { ...state.game, tie: null } };
}

export function tally(game) {
  const counts = {};
  for (const id of Object.values(game.votes)) counts[id] = (counts[id] ?? 0) + 1;
  const best = Math.max(0, ...Object.values(counts));
  return { counts, top: Object.keys(counts).filter((id) => counts[id] === best) };
}

function countVotes(state) {
  const { top } = tally(state.game);
  if (top.length === 1) return accuse(state, top[0]);
  // Remis rozstrzyga prowadzący. Bez niego szpieg ucieka.
  if (top.length > 1 && state.leader) return { ...state, game: { ...state.game, tie: top } };
  return finish(state, "escaped");
}

const settleVote = (state) =>
  state.phase === "vote" && !state.game.tie && state.game.order.every((id) => state.game.votes[id]) ? countVotes(state) : state;

function dropPlayer(state, id) {
  const players = { ...state.players };
  delete players[id];
  const wasLeader = state.leader === id;
  let next = { ...state, players, leader: wasLeader ? null : state.leader };
  if (!running(state)) return next;
  const { game } = state;
  if (wasLeader) return game.tie ? finish(next, "escaped") : next;
  if (!game.order.includes(id)) return next;

  if (id === game.spy) return finish(next, state.phase === "guess" ? "caught" : "void", state.phase === "guess" ? { accused: id } : {});
  const order = game.order.filter((x) => x !== id);
  // Zgadywanie szpiega może się dokończyć nawet w dwie osoby.
  if (order.length < MIN_PLAYERS && state.phase !== "guess") return finish(next, "void");
  const votes = Object.fromEntries(Object.entries(game.votes).filter(([from, to]) => from !== id && to !== id));
  const asker = game.asker === id ? order[random(order.length)] : game.asker;
  next = { ...next, game: { ...game, order, votes, asker, prev: game.prev === id ? null : game.prev } };
  if (game.tie) {
    const tie = game.tie.filter((x) => x !== id);
    return tie.length === 1 ? accuse(next, tie[0]) : { ...next, game: { ...next.game, tie } };
  }
  return settleVote(next);
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz pokoju, więc Date.now() to zawsze
// jego zegar. Ruchy w rundzie niosą jej numer `r`, żeby spóźniony ruch nie trafił do następnej.
export function reduce(state, action) {
  const { players, phase, game, settings } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;
  const current = Boolean(game) && action?.r === state.round;
  const boss = Boolean(actor) && canLead(state, by);
  const seat = Boolean(game) && game.order.includes(by);

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { name, score: actor?.score ?? 0 } } };
      if (game && has(game.names, by)) next.game = { ...game, names: { ...game.names, [by]: name } };
      return next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return actor && action.id !== by && has(players, action.id) ? dropPlayer(state, action.id) : state;

    // Rolę prowadzącego bierze się i oddaje między rundami.
    case "lead": {
      if (!actor || running(state)) return state;
      const leader = action.on ? by : state.leader === by ? null : state.leader;
      return leader === state.leader ? state : { ...state, leader };
    }

    case "settings": {
      const raw = action.settings;
      if (!boss || phase !== "lobby" || !raw || !MINUTES.includes(raw.minutes)) return state;
      return { ...state, settings: { minutes: raw.minutes, roles: Boolean(raw.roles) } };
    }

    case "zero": {
      if (!boss || phase !== "lobby") return state;
      return { ...state, players: Object.fromEntries(Object.entries(players).map(([id, p]) => [id, { ...p, score: 0 }])) };
    }

    case "start": {
      if (!boss || running(state) || action.r !== state.round || seated(state).length < MIN_PLAYERS) return state;
      // Miejsce może wybrać tylko prowadzący, bo gracz znałby je z góry.
      return startRound(state, by === state.leader ? action.place : null);
    }

    case "lobby":
      return boss && phase === "reveal" && current ? { ...state, phase: "lobby", game: null } : state;
  }

  if (!current || !running(state)) return state;

  switch (action.t) {
    // Pytający wskazuje, kogo pyta, i ta osoba pyta następna. Prowadzący może wskazać kogokolwiek.
    case "ask": {
      if (phase !== "play" || action.id === game.asker || !game.order.includes(action.id)) return state;
      const mine = by === game.asker && askable(game).includes(action.id);
      if (!mine && !(actor && by === state.leader)) return state;
      return { ...state, game: { ...game, asker: action.id, prev: mine ? by : null } };
    }

    case "prompt": {
      if (phase !== "play" || !actor || by !== state.leader) return state;
      return { ...state, game: { ...game, prompt: cleanText(action.text, 160) } };
    }

    case "pause": {
      if (phase !== "play" || !boss || Boolean(action.on) === game.clock.paused) return state;
      const now = Date.now();
      return { ...state, game: { ...game, clock: { left: timeLeft(game.clock, now), since: now, paused: Boolean(action.on) } } };
    }

    case "extend": {
      if (phase !== "play" || !boss) return state;
      const now = Date.now();
      const left = Math.min(MAX_LEFT, timeLeft(game.clock, now) + EXTRA);
      return { ...state, game: { ...game, clock: { ...game.clock, left, since: now } } };
    }

    case "time":
      return phase === "play" && !game.clock.paused && timeLeft(game.clock, Date.now()) <= TIME_SLACK ? startVote(state) : state;

    case "voting":
      return phase === "play" && boss ? startVote(state) : state;

    case "vote": {
      if (phase !== "vote" || game.tie || !seat || game.votes[by] || action.id === by || !game.order.includes(action.id)) return state;
      return settleVote({ ...state, game: { ...game, votes: { ...game.votes, [by]: action.id } } });
    }

    // Prowadzący nie musi czekać na spóźnialskich.
    case "count":
      return phase === "vote" && !game.tie && actor && by === state.leader && Object.keys(game.votes).length ? countVotes(state) : state;

    case "decide":
      return phase === "vote" && game.tie?.includes(action.id) && actor && by === state.leader ? accuse(state, action.id) : state;

    case "guess": {
      if (by !== game.spy || !actor || !placeById(action.place) || (phase !== "play" && phase !== "guess")) return state;
      const right = action.place === game.place;
      const early = phase === "play";
      return finish(state, early ? (right ? "hit" : "miss") : right ? "guessed" : "caught", {
        guess: action.place,
        accused: early ? null : by,
      });
    }
  }
  return state;
}
