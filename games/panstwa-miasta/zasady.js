// Zasady gry Państwa-miasta, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "letter" (losowanie litery) | "play" | "review" (przegląd odpowiedzi) | "table" (punkty)
//   players: { id: { name, score, wins } }   score: punkty z poprzednich rund
//   settings: { cats: [nazwa], own: [nazwa], rounds, time (sekundy), hard }
//   clock: zegar etapu (assets/js/zegar.js)
//   game: {
//     move (rośnie z każdą zmianą etapu), round, rounds, limit, hard, cats, letter, used: [litera],
//     names: { id: imię }, answers: { id: [odpowiedź na każdą kategorię] },
//     stopper: id | null, endedAt, cat: numer przeglądanej kategorii,
//     votes: { "kategoria:id": { id głosującego: czy zaliczyć } },
//     same: { kategoria: [[id, id]] }    odpowiedzi uznane ręcznie za takie same
//   }
//
// Odpowiedzi innych są we wspólnym stanie, a ekran pokazuje je dopiero po rundzie (jak w Kościach kłamcy).

import { pick } from "../../assets/js/losowe.js";
import { shortenClock, startClock } from "../../assets/js/zegar.js";

export const CATEGORIES = [
  "Państwo", "Miasto", "Rzeka", "Roślina", "Zwierzę", "Imię", "Rzecz", "Zawód", "Jedzenie", "Sport", "Ubranie",
  "Sławna osoba", "Postać z bajki lub książki", "Film lub serial", "Piosenka lub zespół", "Marka", "Część ciała",
  "Owoc lub warzywo", "Ptak", "Miejscowość w Polsce", "Stolica", "Nazwisko", "Czynność", "Cecha charakteru",
  "Coś z kuchni", "Coś z łazienki", "Coś, co się psuje", "Środek transportu",
];
export const MIN_CATS = 5;
export const MAX_CATS = 8;
const MAX_OWN = 12;
export const ROUNDS = [3, 5, 8, 10];
export const TIMES = [60, 90, 120, 180];
export const DEFAULT_SETTINGS = {
  cats: ["Państwo", "Miasto", "Rzeka", "Roślina", "Zwierzę", "Imię", "Rzecz"],
  own: [],
  rounds: 5,
  time: 90,
  hard: false,
};

// Bez Ą, Ę, Ń, Ó, Q, V, X i Y, bo prawie nic się od nich nie zaczyna.
export const LETTERS = [..."ABCDEFGHIJKLMNOPRSTUWZ"];
export const HARD_LETTERS = [..."ĆŁŚŹŻ"];

export const LETTER_TIME = 3500;
export const STOP_TIME = 10_000;
export const MAX_ANSWER = 40;
const MAX_CATEGORY = 26;
// Odpowiedzi wysłane w ostatniej chwili mogą dojść już po końcu rundy.
const LATE_ANSWERS = 5000;

const has = (object, key) => Object.hasOwn(object, key);
export const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, settings: DEFAULT_SETTINGS, game: null, clock: null };
}

export const playing = (state, id) => state.phase !== "lobby" && has(state.players, id);

// Do porównywania: bez wielkości liter, polskich znaków, spacji i myślników. „Lodz” i „Łódź” to to samo.
export const plain = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ł", "l")
    .replace(/[^\p{L}\p{N}]+/gu, "");

// Łagodnie: „Lodz” pasuje do litery Ł, a „Łódź” do L.
export const fitsLetter = (text, letter) => plain(text).startsWith(plain(letter));

// ---------- Punkty ----------

// Odpowiedzi na jedną kategorię zebrane w grupy takich samych:
//   { ids, texts, letterOk, rejected, points, yes: [id], no: [id], merged }
// Sprzeciw rozstrzygają głosy wszystkich poza autorami. Przy remisie odpowiedź się liczy.
export function categoryGroups(state, cat) {
  const { game, players } = state;
  const ids = Object.keys(game.answers).filter((id) => game.answers[id][cat]);
  const leader = new Map(ids.map((id) => [id, id]));
  const find = (id) => (leader.get(id) === id ? id : find(leader.get(id)));
  const join = (a, b) => leader.has(a) && leader.has(b) && leader.set(find(b), find(a));
  const firstWith = new Map();
  for (const id of ids) {
    const key = plain(game.answers[id][cat]) || game.answers[id][cat];
    if (firstWith.has(key)) join(firstWith.get(key), id);
    else firstWith.set(key, id);
  }
  for (const [a, b] of game.same[cat] ?? []) join(a, b);

  const groups = new Map();
  for (const id of ids) {
    const top = find(id);
    if (!groups.has(top)) groups.set(top, { ids: [], texts: [], votes: {} });
    const group = groups.get(top);
    group.ids.push(id);
    const text = game.answers[id][cat];
    if (!group.texts.some((t) => plain(t) === plain(text))) group.texts.push(text);
    Object.assign(group.votes, game.votes[`${cat}:${id}`]);
  }
  const list = [...groups.values()].map(({ ids: members, texts, votes }) => {
    const voters = Object.entries(votes).filter(([id]) => has(players, id) && !members.includes(id));
    const yes = voters.filter(([, ok]) => ok).map(([id]) => id);
    const no = voters.filter(([, ok]) => !ok).map(([id]) => id);
    const letterOk = texts.some((text) => fitsLetter(text, game.letter));
    return { ids: members, texts, letterOk, yes, no, rejected: no.length > yes.length, merged: texts.length > 1, points: 0 };
  });
  const counted = list.filter((g) => g.letterOk && !g.rejected);
  const people = counted.reduce((sum, g) => sum + g.ids.length, 0);
  for (const g of counted) g.points = people === 1 ? 15 : g.ids.length === 1 ? 10 : 5;
  return list.sort((a, b) => b.points - a.points || b.letterOk - a.letterOk);
}

// Punkty za rundę: { id: { sum, by: [punkty za każdą kategorię] } }
export function roundScores(state) {
  const { game } = state;
  const scores = Object.fromEntries(Object.keys(game.answers).map((id) => [id, { sum: 0, by: game.cats.map(() => 0) }]));
  game.cats.forEach((_, cat) => {
    for (const group of categoryGroups(state, cat)) {
      for (const id of group.ids) {
        scores[id].by[cat] = group.points;
        scores[id].sum += group.points;
      }
    }
  });
  return scores;
}

// Tabela od najlepszej osoby: { id, place, total, round, by }. Równe wyniki mają to samo miejsce.
export function standings(state) {
  const scores = roundScores(state);
  const list = Object.entries(state.players)
    .map(([id, p]) => ({ id, round: scores[id]?.sum ?? 0, by: scores[id]?.by ?? [], total: p.score + (scores[id]?.sum ?? 0) }))
    .sort((a, b) => b.total - a.total || b.round - a.round);
  for (const row of list) row.place = list.findIndex((other) => other.total === row.total) + 1;
  return list;
}

export const isLastRound = (state) => state.game.round >= state.game.rounds;

// ---------- Przebieg ----------

function startRound(state, now) {
  const { players, settings, game } = state;
  const scores = game ? roundScores(state) : {};
  const setup = game ?? { move: 0, round: 0, rounds: settings.rounds, limit: settings.time, hard: settings.hard, cats: settings.cats, used: [] };
  const letters = setup.hard ? [...LETTERS, ...HARD_LETTERS] : LETTERS;
  const letter = pick(letters.filter((l) => !setup.used.includes(l)));
  const ids = Object.keys(players);
  return {
    ...state,
    phase: "letter",
    clock: startClock(LETTER_TIME, now),
    players: Object.fromEntries(ids.map((id) => [id, { ...players[id], score: players[id].score + (scores[id]?.sum ?? 0) }])),
    game: {
      ...setup,
      move: setup.move + 1,
      round: setup.round + 1,
      letter,
      used: [...setup.used, letter],
      names: Object.fromEntries(ids.map((id) => [id, players[id].name])),
      answers: Object.fromEntries(ids.map((id) => [id, setup.cats.map(() => "")])),
      stopper: null,
      endedAt: null,
      cat: 0,
      votes: {},
      same: {},
    },
  };
}

function backToLobby(state) {
  const winners = state.phase === "table" && isLastRound(state) ? standings(state).filter((row) => row.place === 1 && row.total > 0).map((row) => row.id) : [];
  return {
    ...state,
    phase: "lobby",
    clock: null,
    players: Object.fromEntries(
      Object.entries(state.players).map(([id, p]) => [id, { ...p, score: 0, wins: (p.wins ?? 0) + (winners.includes(id) ? 1 : 0) }]),
    ),
    game: null,
  };
}

function dropPlayer(state, id) {
  const { [id]: gone, ...players } = state.players;
  if (!Object.keys(players).length) return { ...emptyState(), settings: state.settings };
  if (!state.game) return { ...state, players };
  const { [id]: answers, ...rest } = state.game.answers;
  const same = Object.fromEntries(Object.entries(state.game.same).map(([cat, pairs]) => [cat, pairs.filter((pair) => !pair.includes(id))]));
  return { ...state, players, game: { ...state.game, answers: rest, same } };
}

function withAnswers(state, by, list) {
  const { game } = state;
  if (!Array.isArray(list) || !has(game.answers, by)) return state;
  const next = game.cats.map((_, i) => cleanText(list[i], MAX_ANSWER));
  if (next.every((text, i) => text === game.answers[by][i])) return state;
  return { ...state, game: { ...game, answers: { ...game.answers, [by]: next } } };
}

function changeCategories(state, action) {
  const { settings } = state;
  const name = cleanText(action.name, MAX_CATEGORY);
  const all = [...CATEGORIES, ...settings.own];
  if (action.t === "cat") {
    if (!all.includes(name) || settings.cats.includes(name) === Boolean(action.on)) return state;
    if (action.on && settings.cats.length >= MAX_CATS) return state;
    const cats = action.on ? [...settings.cats, name] : settings.cats.filter((c) => c !== name);
    // Kolejność w grze jest taka jak na liście, a nie według dotknięć.
    return { ...state, settings: { ...settings, cats: all.filter((c) => cats.includes(c)) } };
  }
  if (!plain(name) || settings.own.length >= MAX_OWN || all.some((c) => plain(c) === plain(name))) return state;
  const cats = settings.cats.length < MAX_CATS ? [...settings.cats, name] : settings.cats;
  return { ...state, settings: { ...settings, own: [...settings.own, name], cats } };
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz, now to jego zegar.
export function reduce(state, action, now = Date.now()) {
  const { players, phase, game, settings } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;
  const current = action?.move === game?.move;

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { score: 0, wins: 0, ...actor, name } } };
      if (game) {
        next.game = { ...game, names: { ...game.names, [by]: name } };
        // Kto dołączy w trakcie rundy, od razu pisze, tylko ma mniej czasu.
        if ((phase === "letter" || phase === "play") && !has(game.answers, by)) next.game.answers = { ...game.answers, [by]: game.cats.map(() => "") };
      }
      return next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return actor && action.id !== by && has(players, action.id) ? dropPlayer(state, action.id) : state;

    case "cat":
    case "own":
      return actor && phase === "lobby" ? changeCategories(state, action) : state;

    case "settings": {
      const { rounds, time, hard } = action.settings ?? {};
      if (!actor || phase !== "lobby" || !ROUNDS.includes(rounds) || !TIMES.includes(time)) return state;
      return { ...state, settings: { ...settings, rounds, time, hard: Boolean(hard) } };
    }

    case "start":
      if (!actor || phase !== "lobby" || Object.keys(players).length < 2) return state;
      if (settings.cats.length < MIN_CATS || settings.cats.length > MAX_CATS) return state;
      return startRound(state, now);

    case "czas":
      if (phase === "letter") return { ...state, phase: "play", clock: startClock(game.limit * 1000, now), game: { ...game, move: game.move + 1 } };
      if (phase === "play") return { ...state, phase: "review", clock: null, game: { ...game, move: game.move + 1, endedAt: now } };
      return state;

    case "answers": {
      if (!actor || !game || action.round !== game.round) return state;
      if (phase !== "play" && !(phase === "review" && now - game.endedAt < LATE_ANSWERS)) return state;
      return withAnswers(state, by, action.list);
    }

    // Kto ma wszystko, zatrzymuje rundę. Reszta ma jeszcze chwilę.
    case "stop": {
      if (!actor || phase !== "play" || game.stopper || action.round !== game.round) return state;
      const next = withAnswers(state, by, action.list);
      if (!next.game.answers[by]?.every(Boolean)) return next;
      return { ...next, clock: shortenClock(state.clock, STOP_TIME, now), game: { ...next.game, stopper: by } };
    }

    // ---------- Przegląd odpowiedzi ----------

    case "vote": {
      const { cat, id, ok } = action;
      if (!actor || phase !== "review" || !game.cats[cat] || !game.answers[id]?.[cat]) return state;
      const group = categoryGroups(state, cat).find((g) => g.ids.includes(id));
      if (group.ids.includes(by)) return state;
      // Głos dotyczy całej grupy takich samych odpowiedzi, więc zapisujemy go raz, przy pierwszej.
      const votes = { ...game.votes };
      for (const member of group.ids) {
        const key = `${cat}:${member}`;
        if (votes[key] && has(votes[key], by)) {
          const { [by]: old, ...rest } = votes[key];
          votes[key] = rest;
        }
      }
      if (typeof ok === "boolean") {
        const key = `${cat}:${group.ids[0]}`;
        votes[key] = { ...votes[key], [by]: ok };
      }
      return { ...state, game: { ...game, votes } };
    }

    case "same": {
      const { cat, a, b } = action;
      if (!actor || phase !== "review" || !game.answers[a]?.[cat] || !game.answers[b]?.[cat] || a === b) return state;
      return { ...state, game: { ...game, same: { ...game.same, [cat]: [...(game.same[cat] ?? []), [a, b]].slice(-40) } } };
    }

    case "split": {
      const { cat, id } = action;
      const pairs = game?.same[cat];
      if (!actor || phase !== "review" || !pairs) return state;
      const group = categoryGroups(state, cat).find((g) => g.ids.includes(id));
      if (!group) return state;
      return { ...state, game: { ...game, same: { ...game.same, [cat]: pairs.filter(([a]) => !group.ids.includes(a)) } } };
    }

    case "next":
      if (!actor || !current) return state;
      if (phase === "review") {
        const last = game.cat >= game.cats.length - 1;
        return { ...state, phase: last ? "table" : "review", game: { ...game, move: game.move + 1, cat: last ? game.cat : game.cat + 1 } };
      }
      if (phase === "table" && !isLastRound(state)) return startRound(state, now);
      return state;

    case "back":
      if (!actor || !current) return state;
      if (phase === "table") return { ...state, phase: "review", game: { ...game, move: game.move + 1 } };
      if (phase === "review" && game.cat > 0) return { ...state, game: { ...game, move: game.move + 1, cat: game.cat - 1 } };
      return state;

    // Od nowa: punkty wracają do zera i można zmienić kategorie.
    case "lobby":
      return actor && phase === "table" && current ? backToLobby(state) : state;
  }
  return state;
}
