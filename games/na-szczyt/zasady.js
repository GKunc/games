// Zasady gry „Na szczyt”, bez rysowania ekranu.
//
// Jedyne miejsce zmiany stanu to reduce(stan, akcja). Wywołuje je urządzenie gospodarza, więc
// losowanie i zegar też są jego. Do testów można podać własny zegar i losowanie: reduce(s, a, { now, random }).
//
// Partia: 12 rund (SCHEDULE). Każdy etap ma numer (stage) i zegar (clock). Etap kończy się, gdy
// wszyscy zrobili swoje (settle) albo gdy gospodarz zgłosi koniec czasu (akcja „czas”).
// Bez ekranu zegar stoi, a ruchy graczy są odrzucane.

import { KATEGORIE } from "../quiz/pytania.js";
import { PARY, SORTOWANIE, LUKI, NIE_PASUJE } from "./tresc.js";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const SUMMIT = 20;
export const START_STEP = 8;
export const HUTS = [5, 10, 15]; // stopnie, za które dostaje się zagrywkę
export const CLIMB = [4, 3, 2, 1]; // stopnie za kolejne dobre odpowiedzi, dalej zawsze ostatnia liczba
export const FINAL_QUESTIONS = 12;
export const MAX_POINTS = 1000;
export const MIN_POINTS = 500;

// Rodzaje rund: q – pytanie, w – wyzwanie, f – finał.
export const SCHEDULE = ["q", "q", "q", "w", "q", "q", "q", "w", "q", "q", "q", "f"];

export const READ_TIME = 4000; // samo pytanie na ekranie, bez odpowiedzi na telefonach
export const ANSWER_TIME = 15000;

// Czas etapów w milisekundach. Czas wyzwania zależy od jego rodzaju (CHALLENGES).
export const TIMES = {
  start: 7000,        // plan wyprawy
  vote: 10000,        // głosowanie na kategorię
  voted: 2200,        // wybrana kategoria
  tricks: 12000,      // wybór zagrywki
  question: READ_TIME + ANSWER_TIME,
  reveal: 5000,       // rozwiązanie
  scores: 4000,       // tabela
  brief: 9000,        // zasady wyzwania
  result: 6000,       // wyniki wyzwania
  finalBrief: 9000,   // miejsca startowe na górze
  finalTricks: 10000, // zagrywki ze schronisk
  climb: 7000,        // rozwiązanie i wspinaczka
};

export const TRICKS = {
  lod: { name: "Lód", text: "Rozbij go stukaniem, zanim odpowiesz." },
  bloto: { name: "Błoto", text: "Zetrzyj je palcem, żeby coś zobaczyć." },
  korniki: { name: "Korniki", text: "Wyjadają litery z odpowiedzi." },
  lawina: { name: "Lawina", text: "Dotknięta mina miesza odpowiedzi." },
  duet: { name: "Dwa w jednym", text: "Dwie losowe zagrywki naraz." },
  echo: { name: "Echo", text: "Punkty za to pytanie liczą się wszystkim podwójnie.", all: true },
};
const BASIC = ["lod", "bloto", "korniki", "lawina"];

export const CHALLENGES = {
  pary: { name: "Pary", time: 60000, tasks: 15, points: 100, how: "Dotknij hasła po lewej, a potem jego pary po prawej. Są trzy plansze po pięć par." },
  sortowanie: { name: "Sortowanie", time: 45000, tasks: 25, points: 60, how: "Przesuwaj hasła w lewo albo w prawo, do właściwej grupy. Możesz też dotykać nazw grup." },
  luki: { name: "Uzupełnianie luk", time: 60000, tasks: 15, points: 100, how: "Wybierz słowo, którego brakuje w zdaniu." },
  odmieniec: { name: "Co nie pasuje?", time: 60000, tasks: 15, points: 100, how: "Trzy hasła coś łączy. Dotknij tego, które nie pasuje." },
};
export const BLOCK_TIME = 1000; // po błędzie w wyzwaniu

// Gospodarz kończy etap chwilę po czasie, żeby zdążyły dojść odpowiedzi wysłane w ostatniej sekundzie.
const GRACE = { question: 400, challenge: 1500 };
const RESUME_MIN = 3000; // po powrocie ekranu zostaje co najmniej tyle czasu
const TAKEOVER_MIN = 4000; // tak samo po zmianie gospodarza

// ---------- Pomocnicze ----------

export const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");
const lower = (text) => text.toLocaleLowerCase("pl");
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const int = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const pick = (list, random) => list[Math.floor(random() * list.length)];

export function emptyState(used = {}) {
  return { phase: "lobby", stage: 0, now: 0, epoch: "", players: {}, left: {}, out: [], screen: null, used, clock: null, game: null };
}

export const isRunning = (state) => state.phase !== "lobby" && state.phase !== "end";
export const hasScreen = (state) => Boolean(state.screen && !state.screen.gone);
export const isPaused = (state) => Boolean(state.clock?.paused);

// Ile zostało do końca etapu (ujemne: ile minęło po czasie).
export const remaining = (clock, now) => (!clock ? 0 : clock.paused ? clock.left : clock.left - Math.max(0, now - clock.since));

// Czy gospodarz może już zakończyć etap.
export const isDue = (state, now) => isRunning(state) && !isPaused(state) && remaining(state.clock, now) <= -(GRACE[state.phase] ?? 0);

// Osoby biorące udział w bieżącej rundzie: były w grze na jej początku i nadal są.
export const inRound = (state) => (state.game?.who ?? []).filter((id) => has(state.players, id));

export function points(ms) {
  const left = Math.max(0, Math.min(1, 1 - ms / ANSWER_TIME));
  return Math.round((MIN_POINTS + (MAX_POINTS - MIN_POINTS) * left) / 10) * 10;
}

export const isFinal = (state) => SCHEDULE[state.game?.round] === "f";

// Kolejność w tabeli: w finale liczy się stopień, a przy tym samym stopniu punkty sprzed finału.
export function ranking(state) {
  const final = isFinal(state) && state.phase !== "scores";
  return Object.entries(state.players)
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (final ? b.step - a.step : 0) || b.score - a.score || a.name.localeCompare(b.name, "pl"));
}

// Miejsca z remisami: 1, 2, 2, 4…
export function places(sorted, same = (a, b) => a.score === b.score) {
  const out = [];
  sorted.forEach((p, i) => out.push(i && same(sorted[i - 1], p) ? out[i - 1] : i + 1));
  return out;
}

// Stopnie na początku finału. Przy samych zerach wszyscy prowadzą, więc wszyscy zaczynają na ósmym.
export function startSteps(players) {
  const best = Math.max(0, ...Object.values(players).map((p) => p.score));
  return Object.fromEntries(
    Object.entries(players).map(([id, p]) => [id, p.score === best ? START_STEP : Math.floor((START_STEP * p.score) / best)]),
  );
}

// ---------- Losowanie treści ----------
// used pamięta numery zadanych pytań i zadań. Gdy pula się skończy, zaczyna się od początku.

function draw(used, key, total, count, random) {
  const seen = new Set(used[key] ?? []);
  let fresh = [];
  for (let n = 0; n < total; n++) if (!seen.has(n)) fresh.push(n);
  let kept = used[key] ?? [];
  const picked = shuffle(fresh, random).slice(0, count);
  if (picked.length < count) {
    kept = [];
    const rest = [...Array(total).keys()].filter((n) => !picked.includes(n));
    picked.push(...shuffle(rest, random).slice(0, count - picked.length));
  }
  return [picked, { ...used, [key]: [...kept, ...picked] }];
}

function drawQuestion(used, catId, random) {
  const cat = KATEGORIE.find((k) => k.id === catId);
  const [[n], nextUsed] = draw(used, cat.id, cat.pytania.length, 1, random);
  const [, q, ...a] = cat.pytania[n];
  const order = shuffle([0, 1, 2, 3], random);
  return [{ cat: cat.id, q, a: order.map((k) => a[k]), ok: order.indexOf(0) }, nextUsed];
}

export const categoryName = (id) => KATEGORIE.find((k) => k.id === id)?.nazwa ?? "";

function drawChallenge(used, kind, random) {
  const { tasks } = CHALLENGES[kind];
  if (kind === "pary") {
    const [[n], next] = draw(used, kind, PARY.length, 1, random);
    const pairs = shuffle(PARY[n].pary, random).slice(0, tasks);
    const boards = [];
    for (let i = 0; i < tasks; i += 5) {
      const board = pairs.slice(i, i + 5);
      // order[k]: którą parę widać po prawej na miejscu k.
      boards.push({ pairs: board, order: shuffle([0, 1, 2, 3, 4], random) });
    }
    return [{ kind, title: PARY[n].tytul, boards }, next];
  }
  if (kind === "sortowanie") {
    const [[n], next] = draw(used, kind, SORTOWANIE.length, 1, random);
    const set = SORTOWANIE[n];
    const items = shuffle(set.hasla.flatMap((list, g) => list.map((text) => [text, g])), random).slice(0, tasks);
    return [{ kind, title: set.tytul, groups: set.grupy, items }, next];
  }
  const source = kind === "luki" ? LUKI : NIE_PASUJE;
  const [numbers, next] = draw(used, kind, source.length, tasks, random);
  const items = numbers.map((n) => {
    const [label, ...words] = source[n];
    const right = kind === "luki" ? 0 : 3;
    const order = shuffle([...words.keys()], random);
    return { label, options: order.map((k) => words[k]), ok: order.indexOf(right) };
  });
  return [{ kind, title: "", items }, next];
}

// ---------- Etapy ----------

function enter(state, phase, time, ctx, game = {}) {
  return {
    ...state,
    phase,
    stage: state.stage + 1,
    clock: { total: time, left: time, since: ctx.now, paused: !hasScreen(state) },
    game: { ...state.game, ready: {}, ...game },
  };
}

const everyone = (state) => Object.keys(state.players);

function startRound(state, round, ctx) {
  const kind = SCHEDULE[round];
  const who = everyone(state);
  const base = { ...state, game: { ...state.game, round, who } };
  if (kind === "w") {
    const nth = SCHEDULE.slice(0, round).filter((k) => k === "w").length;
    const [challenge, used] = drawChallenge(state.used, state.game.challenges[nth], ctx.random);
    return enter({ ...base, used }, "brief", TIMES.brief, ctx, { challenge, progress: {}, gains: {} });
  }
  if (kind === "f") {
    const steps = startSteps(state.players);
    const players = Object.fromEntries(who.map((id) => [id, { ...state.players[id], step: steps[id], items: [] }]));
    return enter({ ...base, players }, "finalBrief", TIMES.finalBrief, ctx, { final: 0, challenge: null });
  }
  // Kategoria z poprzedniego pytania się nie powtarza.
  const cats = shuffle(KATEGORIE.map((k) => k.id).filter((id) => id !== state.game.cat), ctx.random).slice(0, 4);
  return enter(base, "vote", TIMES.vote, ctx, { cats, votes: {}, cat: null, challenge: null });
}

function closeVote(state, ctx) {
  const { cats, votes } = state.game;
  const counts = cats.map((_, c) => inRound(state).filter((id) => votes[id] === c).length);
  const best = Math.max(...counts);
  const top = cats.filter((_, c) => counts[c] === best);
  return enter(state, "voted", TIMES.voted, ctx, { cat: pick(top, ctx.random), tie: top.length > 1 });
}

function dealTricks(state, ctx) {
  const hands = Object.fromEntries(
    inRound(state).map((id) => [id, shuffle(Object.keys(TRICKS), ctx.random).slice(0, 3)]),
  );
  return enter(state, "tricks", TIMES.tricks, ctx, { hands, plays: {} });
}

// Zamienia zagrania na przeszkody: hits[osoba] = [{ k, by }]. „Dwa w jednym” to dwie różne losowe.
function resolveTricks(state, ctx) {
  const plays = state.game.plays ?? {};
  const present = new Set(inRound(state));
  const hits = {};
  const echo = [];
  for (const [by, play] of Object.entries(plays)) {
    if (!play.k) continue;
    if (play.k === "echo") echo.push(by);
    else if (present.has(play.target)) {
      const kinds = play.k === "duet" ? shuffle(BASIC, ctx.random).slice(0, 2) : [play.k];
      (hits[play.target] ??= []).push(...kinds.map((k) => ({ k, by, duet: play.k === "duet" })));
    }
  }
  return { hits, echo, seed: Math.floor(ctx.random() * 1e9) };
}

function askQuestion(state, catId, ctx, game = {}) {
  const [question, used] = drawQuestion(state.used, catId, ctx.random);
  return enter({ ...state, used }, "question", TIMES.question, ctx, { question, answers: {}, ...game });
}

function closeQuestion(state, ctx) {
  const { question, answers, echo } = state.game;
  const gains = {};
  const players = { ...state.players };
  for (const id of inRound(state)) {
    const answer = answers[id];
    gains[id] = answer?.c === question.ok ? points(answer.ms) * (echo.length ? 2 : 1) : 0;
    players[id] = { ...players[id], score: players[id].score + gains[id] };
  }
  return enter({ ...state, players }, "reveal", TIMES.reveal, ctx, { gains });
}

function closeChallenge(state, ctx) {
  const { challenge, progress } = state.game;
  const gains = {};
  const players = { ...state.players };
  for (const id of inRound(state)) {
    gains[id] = (progress[id]?.good ?? 0) * CHALLENGES[challenge.kind].points;
    players[id] = { ...players[id], score: players[id].score + gains[id] };
  }
  return enter({ ...state, players }, "result", TIMES.result, ctx, { gains });
}

// Finał: kolejne pytanie, a przed nim zagrywki, jeśli ktoś je ma.
function nextFinal(state, ctx) {
  const who = everyone(state);
  const base = { ...state, game: { ...state.game, who, final: state.game.final + 1 } };
  const holders = who.filter((id) => state.players[id].items.length);
  if (!holders.length || who.length < 2) return askFinal(base, ctx, { plays: {}, hits: {}, echo: [], seed: 0 });
  const hands = Object.fromEntries(holders.map((id) => [id, state.players[id].items]));
  return enter(base, "finalTricks", TIMES.finalTricks, ctx, { hands, plays: {} });
}

function askFinal(state, ctx, game) {
  // Zagrywki ze schronisk wykorzystuje się od razu albo przepadają.
  const players = Object.fromEntries(Object.entries(state.players).map(([id, p]) => [id, p.items.length ? { ...p, items: [] } : p]));
  // Każda kategoria wraca dopiero wtedy, gdy były już wszystkie.
  let left = KATEGORIE.map((k) => k.id).filter((id) => !(state.game.finalCats ?? []).includes(id));
  const reset = !left.length;
  if (reset) left = KATEGORIE.map((k) => k.id);
  const cat = pick(left, ctx.random);
  return askQuestion({ ...state, players }, cat, ctx, { ...game, finalCats: [...(reset ? [] : state.game.finalCats ?? []), cat] });
}

function closeFinalQuestion(state, ctx) {
  const { question, answers } = state.game;
  const right = inRound(state)
    .filter((id) => answers[id]?.c === question.ok)
    .sort((a, b) => answers[a].ms - answers[b].ms || answers[a].n - answers[b].n);
  const gains = {};
  const from = {};
  const found = {};
  const players = { ...state.players };
  for (const id of everyone(state)) from[id] = players[id].step;
  right.forEach((id, place) => {
    const step = Math.min(SUMMIT, from[id] + (CLIMB[place] ?? CLIMB.at(-1)));
    gains[id] = step - from[id];
    const items = HUTS.filter((hut) => from[id] < hut && step >= hut).map(() => pick([...BASIC, "duet"], ctx.random));
    if (items.length) found[id] = items;
    players[id] = { ...players[id], step, items };
  });
  const winner = right.find((id) => players[id].step >= SUMMIT) ?? null;
  return enter({ ...state, players }, "climb", TIMES.climb, ctx, { gains, from, found, order: right, winner });
}

// Koniec partii. Zwycięzca z wejścia na szczyt jest jeden; bez niego wygrywa najwyższy stopień,
// potem punkty sprzed finału, a gdy i one są równe, wygrywają obie osoby.
function finish(state) {
  const { winner } = state.game;
  const sorted = ranking(state);
  const same = (a, b) => a.step === b.step && a.score === b.score;
  let table = sorted.map((p, i) => ({ ...p, place: places(sorted, same)[i] }));
  if (winner && has(state.players, winner)) {
    const rest = sorted.filter((p) => p.id !== winner);
    const restPlaces = places(rest, same);
    table = [{ ...sorted.find((p) => p.id === winner), place: 1 }, ...rest.map((p, i) => ({ ...p, place: restPlaces[i] + 1 }))];
  }
  const result = table.map(({ id, name, color, score, step, place }) => ({ id, name, color, score, step, place }));
  return { ...state, phase: "end", stage: state.stage + 1, clock: null, game: { round: state.game.round, summit: Boolean(winner && has(state.players, winner)), result } };
}

// Przejście do następnego etapu, gdy bieżący się skończył.
function advance(state, ctx) {
  const { game } = state;
  switch (state.phase) {
    case "start":
      return startRound(state, 0, ctx);
    case "vote":
      return closeVote(state, ctx);
    case "voted":
      return dealTricks(state, ctx);
    case "tricks":
      return askQuestion(state, game.cat, ctx, resolveTricks(state, ctx));
    case "question":
      return isFinal(state) ? closeFinalQuestion(state, ctx) : closeQuestion(state, ctx);
    case "reveal":
      return enter(state, "scores", TIMES.scores, ctx);
    case "brief":
      return enter(state, "challenge", CHALLENGES[game.challenge.kind].time, ctx);
    case "challenge":
      return closeChallenge(state, ctx);
    case "scores":
    case "result":
      return startRound(state, game.round + 1, ctx);
    case "finalBrief":
      return nextFinal(state, ctx);
    case "finalTricks":
      return askFinal(state, ctx, resolveTricks(state, ctx));
    case "climb":
      return game.winner || game.final >= FINAL_QUESTIONS ? finish(state) : nextFinal(state, ctx);
  }
  return state;
}

// Kto jeszcze nie skończył bieżącego etapu.
export function waitingFor(state) {
  const { game } = state;
  const who = inRound(state);
  switch (state.phase) {
    case "start":
    case "brief":
    case "finalBrief":
      return who.filter((id) => !game.ready[id]);
    case "vote":
      return who.filter((id) => !has(game.votes, id));
    case "tricks":
    case "finalTricks":
      return who.filter((id) => game.hands[id] && !game.plays[id]);
    case "question":
      return who.filter((id) => !game.answers[id]);
    case "challenge":
      return who.filter((id) => !game.progress[id]?.end);
  }
  return null; // etap bez czynności graczy, trwa do końca czasu
}

function settle(state, ctx) {
  if (!isRunning(state) || isPaused(state)) return state;
  return waitingFor(state)?.length === 0 ? advance(state, ctx) : state;
}

// ---------- Gracze ----------

function freeColor(players) {
  const taken = new Set(Object.values(players).map((p) => p.color));
  for (let c = 0; c < MAX_PLAYERS; c++) if (!taken.has(c)) return c;
  return 0;
}

function join(state, by, rawName) {
  const name = cleanText(rawName, 16);
  const { players } = state;
  if (!by || !name || state.out.includes(by)) return state;
  if (Object.entries(players).some(([id, p]) => id !== by && lower(p.name) === lower(name))) return state;
  if (has(players, by)) {
    return players[by].name === name ? state : { ...state, players: { ...players, [by]: { ...players[by], name } } };
  }
  const others = Object.values(players);
  if (others.length >= MAX_PLAYERS || state.screen?.id === by) return state;
  // Kto wyszedł i wraca pod tym samym imieniem, odzyskuje wynik. Nowa osoba w trakcie partii
  // zaczyna z wynikiem ostatniej osoby w tabeli.
  const running = isRunning(state);
  const back = running ? state.left[lower(name)] : null;
  const score = back?.score ?? (running && others.length ? Math.min(...others.map((p) => p.score)) : 0);
  const step = back?.step ?? (running && others.length ? Math.min(...others.map((p) => p.step)) : 0);
  const left = { ...state.left };
  delete left[lower(name)];
  return { ...state, left, players: { ...players, [by]: { name, color: freeColor(players), score, step, items: [] } } };
}

function remove(state, id, ctx) {
  if (!has(state.players, id)) return state;
  const players = { ...state.players };
  const { name, score, step } = players[id];
  delete players[id];
  const left = isRunning(state) ? { ...state.left, [lower(name)]: { score, step } } : state.left;
  if (isRunning(state) && !Object.keys(players).length) return toLobby({ ...state, players });
  return settle({ ...state, players, left }, ctx);
}

const toLobby = (state) => ({ ...state, phase: "lobby", stage: state.stage + 1, clock: null, game: null, left: {} });

// ---------- Ekran i zegar ----------

function pause(state, lost, ctx) {
  if (!state.clock || state.clock.paused) return state;
  const { clock } = state;
  const left = Math.min(clock.total, Math.max(0, remaining(clock, ctx.now)) + Math.max(0, lost || 0));
  return { ...state, clock: { ...clock, left, since: ctx.now, paused: true } };
}

function resume(state, ctx) {
  if (!state.clock?.paused) return state;
  const { clock } = state;
  const left = Math.min(clock.total, Math.max(RESUME_MIN, clock.left));
  return settle({ ...state, clock: { ...clock, left, since: ctx.now, paused: false } }, ctx);
}

export const canStart = (state) =>
  (state.phase === "lobby" || state.phase === "end") && hasScreen(state) && Object.keys(state.players).length >= MIN_PLAYERS;

// ---------- Akcje ----------

function step(state, action, ctx) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const playing = isRunning(state) && !isPaused(state) && action?.s === state.stage && inRound(state).includes(by);

  switch (action?.t) {
    // Nowe urządzenie prosi o świeży stan (z niego wylicza różnicę zegarów).
    case "hej":
      return { ...state };

    // Urządzenie zostało gospodarzem: od teraz liczy się jego zegar. left to pozostały czas według niego.
    case "gospodarz": {
      const next = { ...state, epoch: cleanText(action.epoch, 40) };
      if (!state.clock) return next;
      let left = Number.isFinite(action.left) ? action.left : remaining(state.clock, state.now);
      if (!state.clock.paused) left = Math.max(left, TAKEOVER_MIN);
      return { ...next, clock: { ...state.clock, left: Math.min(state.clock.total, left), since: ctx.now } };
    }

    case "join":
      return join(state, by, action.name);

    case "leave":
      return remove(state, by, ctx);

    // Usunięta osoba trafia na listę out, żeby jej telefon nie dopisał się sam z powrotem.
    case "kick":
      if (typeof action.id !== "string" || !has(players, action.id) || !(has(players, by) || state.screen?.id === by)) return state;
      return remove({ ...state, out: [...state.out, action.id].slice(-20) }, action.id, ctx);

    // Urządzenie chce być ekranem. Zajętej roli nie da się przejąć.
    case "ekran": {
      if (!by || (hasScreen(state) && state.screen.id !== by)) return state;
      if (hasScreen(state)) return state;
      const base = has(players, by) ? remove(state, by, ctx) : state;
      return resume({ ...base, screen: { id: by, gone: false } }, ctx);
    }

    case "ekran-koniec":
      return state.screen?.id === by && !state.screen.gone ? pause({ ...state, screen: action.forget ? null : { id: by, gone: true } }, 0, ctx) : state;

    // Gospodarz od dawna nie słyszy ekranu. lost: ile czasu minęło od ostatniego znaku.
    case "brak-ekranu":
      return hasScreen(state) ? pause({ ...state, screen: { ...state.screen, gone: true } }, action.lost, ctx) : state;

    case "start": {
      if (!canStart(state) || !(has(players, by) || state.screen.id === by)) return state;
      const fresh = Object.fromEntries(Object.entries(players).map(([id, p]) => [id, { ...p, score: 0, step: 0, items: [] }]));
      const challenges = shuffle(Object.keys(CHALLENGES), ctx.random).slice(0, 2);
      return enter({ ...state, players: fresh, left: {}, game: { challenges, round: 0, who: Object.keys(fresh) } }, "start", TIMES.start, ctx);
    }

    case "koniec":
      return phase !== "lobby" && (has(players, by) || state.screen?.id === by) ? toLobby(state) : state;

    case "czas":
      return action.s === state.stage && isDue(state, ctx.now) ? advance(state, ctx) : state;

    case "gotowe":
      if (!playing || !["start", "brief", "finalBrief"].includes(phase) || game.ready[by]) return state;
      return settle({ ...state, game: { ...game, ready: { ...game.ready, [by]: true } } }, ctx);

    case "glos":
      if (!playing || phase !== "vote" || has(game.votes, by) || !int(action.c, 0, 3)) return state;
      return settle({ ...state, game: { ...game, votes: { ...game.votes, [by]: action.c } } }, ctx);

    // k: nazwa zagrywki albo null (pas).
    case "zagrywka": {
      if (!playing || (phase !== "tricks" && phase !== "finalTricks") || !game.hands[by] || game.plays[by]) return state;
      const { k = null, target = null } = action;
      if (k !== null) {
        if (!game.hands[by].includes(k)) return state;
        if (!TRICKS[k].all && (target === by || !inRound(state).includes(target))) return state;
      }
      const play = k === null ? { k: null } : TRICKS[k].all ? { k } : { k, target };
      return settle({ ...state, game: { ...game, plays: { ...game.plays, [by]: play } } }, ctx);
    }

    case "odpowiedz": {
      if (!playing || phase !== "question" || game.answers[by] || !int(action.c, 0, 3)) return state;
      const elapsed = state.clock.total - remaining(state.clock, ctx.now) - READ_TIME;
      if (elapsed < -300) return state; // odpowiedzi jeszcze nie widać
      const ms = Math.max(0, Math.min(ANSWER_TIME, Math.round(elapsed)));
      const answers = { ...game.answers, [by]: { c: action.c, ms, n: Object.keys(game.answers).length } };
      return settle({ ...state, game: { ...game, answers } }, ctx);
    }

    // Zbiorczy postęp w wyzwaniu: done – zrobione zadania, good – dobrze, end – to już wszystko.
    case "postep": {
      if (!playing || phase !== "challenge") return state;
      const max = CHALLENGES[game.challenge.kind].tasks;
      const before = game.progress[by] ?? { done: 0, good: 0, end: false };
      const { done, good } = action;
      if (before.end || !int(done, before.done, max) || !int(good, before.good, done)) return state;
      const end = Boolean(action.end) || done === max;
      if (done === before.done && good === before.good && !end) return state;
      return settle({ ...state, game: { ...game, progress: { ...game.progress, [by]: { done, good, end } } } }, ctx);
    }
  }
  return state;
}

export function reduce(state, action, env = {}) {
  const ctx = { now: env.now ?? Date.now(), random: env.random ?? Math.random };
  const next = step(state, action, ctx);
  return next === state ? state : { ...next, now: ctx.now };
}
