// Zasady gry Kreski, bez rysowania ekranu i bez ruchu kresek (ten liczy symulacja.js na ekranie z areną).
//
// Stan:
//   phase: "lobby" | "play" | "round" (wynik rundy) | "end"
//   players: { id: { name, color (numer z KOLORY) } }
//   settings: { speed: "slow" | "normal" | "fast", length: 3 | 5 | 10 (cel to length × liczba osób) }
//   screen: { id, live } | null    ekran z areną; live: false, gdy zniknął albo dopiero przejmuje pokój
//   pong: { id, n } | null         odpowiedź na pomiar opóźnienia w poczekalni
//   game: {
//     move, round, attempt (która próba tej rundy: przerwana zaczyna się od nowa), goal,
//     order: [id]                osoby w tej rundzie
//     out: [[id]]                kto odpadł, po kolei; zderzeni w tej samej chwili są razem
//     scores: { id: punkty }, gained: { id: punkty z ostatniej rundy }, names: { id: imię }, colors: { id: numer }
//   }
//
// Sterowania (akcja „k”) tu nie ma: ekran przekazuje je prosto do symulacji i stan się nie zmienia.

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const KOLORY = [
  { name: "żółty", hex: "#FFD23F" },
  { name: "błękitny", hex: "#3CD8F0" },
  { name: "czerwony", hex: "#FF5A5A" },
  { name: "zielony", hex: "#5BE37D" },
  { name: "biały", hex: "#FFFFFF" },
  { name: "fioletowy", hex: "#B884FF" },
  { name: "pomarańczowy", hex: "#FF9A3D" },
  { name: "różowy", hex: "#FF8AD8" },
];
export const SPEEDS = { slow: 125, normal: 165, fast: 215 };
export const LENGTHS = [3, 5, 10];

const has = (object, key) => Object.hasOwn(object, key);
const cleanName = (raw) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, 20) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, settings: { speed: "normal", length: 5 }, screen: null, pong: null, game: null };
}

export const playing = (state, id) => state.phase !== "lobby" && has(state.players, id) && state.game.order.includes(id);
export const roundKey = (game) => `${game.round}:${game.attempt}`;
export const isOut = (game, id) => game.out.some((group) => group.includes(id));

function freeColor(players) {
  const taken = Object.values(players).map((p) => p.color);
  const free = KOLORY.findIndex((_, i) => !taken.includes(i));
  return free < 0 ? null : free;
}

// Osoby na najbliższą rundę: pierwsze osiem, które mają kolor.
const lineup = (state) => Object.keys(state.players).filter((id) => state.players[id].color !== null).slice(0, MAX_PLAYERS);

// Punkty za rundę: jeden za każdą osobę, która odpadła wcześniej. Kto został, dostaje za wszystkich.
export function roundPoints({ order, out }) {
  const points = {};
  let before = 0;
  for (const group of out) {
    for (const id of group) points[id] = before;
    before += group.length;
  }
  for (const id of order) points[id] ??= before;
  return points;
}

export function standings(game) {
  const rows = game.order.map((id) => ({ id, score: game.scores[id] ?? 0, gained: game.gained[id] ?? 0 }));
  rows.sort((a, b) => b.score - a.score || b.gained - a.gained);
  for (const row of rows) row.place = rows.findIndex((other) => other.score === row.score) + 1;
  return rows;
}

// Jedyna osoba na szczycie, która ma już cel. Przy remisie gra się dalej.
export function winner(game) {
  const [first, second] = standings(game);
  return first && first.score >= game.goal && first.score > (second?.score ?? -1) ? first.id : null;
}

function openRound(state, order, base) {
  const { players } = state;
  const pickFrom = (key) => Object.fromEntries(order.map((id) => [id, players[id][key]]));
  return {
    ...state,
    phase: "play",
    pong: null,
    game: {
      ...base,
      round: base.round + 1,
      attempt: 1,
      order,
      out: [],
      gained: {},
      scores: Object.fromEntries(order.map((id) => [id, base.scores[id] ?? 0])),
      names: pickFrom("name"),
      colors: pickFrom("color"),
    },
  };
}

const restartRound = (state) => (state.phase === "play" ? { ...state, game: { ...state.game, attempt: state.game.attempt + 1, out: [] } } : state);

// Gdy została najwyżej jedna osoba, runda jest skończona.
function settle(state) {
  const { game } = state;
  if (state.phase !== "play" || game.out.flat().length < game.order.length - 1) return state;
  const gained = roundPoints(game);
  const scores = Object.fromEntries(game.order.map((id) => [id, game.scores[id] + gained[id]]));
  const next = { ...game, gained, scores };
  return { ...state, phase: winner(next) ? "end" : "round", game: next };
}

function dropPlayer(state, id) {
  const { [id]: gone, ...players } = state.players;
  const next = { ...state, players };
  if (!playing(state, id)) return next;
  if (state.phase === "end") return next;
  const { game } = state;
  const order = game.order.filter((other) => other !== id);
  if (order.length < MIN_PLAYERS) return { ...next, phase: "lobby", game: null };
  // Punkty należą się za osoby, które odpadły w tej grze, więc wyjście nikomu ich nie dodaje.
  return settle({ ...next, game: { ...game, order, out: game.out.map((group) => group.filter((other) => other !== id)).filter((group) => group.length) } });
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz.
export function reduce(state, action) {
  const { players, phase, game, screen, settings } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = has(players, by) ? players[by] : null;
  const isScreen = Boolean(by) && screen?.id === by;
  const allowed = actor || isScreen;

  switch (action?.t) {
    case "join": {
      const name = cleanName(action.name);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { color: freeColor(players), ...actor, name } } };
      return game && has(game.names, by) ? { ...next, game: { ...game, names: { ...game.names, [by]: name } } } : next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    case "remove":
      return allowed && has(players, action.id) ? dropPlayer(state, action.id) : state;

    // Każde dotknięcie bierze następny wolny kolor.
    case "color": {
      if (!actor || phase !== "lobby") return state;
      const taken = Object.values(players).map((p) => p.color);
      const from = actor.color ?? -1;
      for (let i = 1; i <= KOLORY.length; i++) {
        const color = (from + i) % KOLORY.length;
        if (!taken.includes(color)) return { ...state, players: { ...players, [by]: { ...actor, color } } };
      }
      return state;
    }

    case "set": {
      const { speed = settings.speed, length = settings.length } = action;
      if (!allowed || phase !== "lobby" || !has(SPEEDS, speed) || !LENGTHS.includes(length)) return state;
      return speed === settings.speed && length === settings.length ? state : { ...state, settings: { speed, length } };
    }

    // Pomiar opóźnienia: telefon wysyła numer i czeka, aż zobaczy go w stanie.
    case "ping":
      return actor && phase === "lobby" && Number.isInteger(action.n) ? { ...state, pong: { id: by, n: action.n } } : state;

    // ---------- Ekran ----------

    // live: false – urządzenie zgłasza się jako ekran, live: true – trzyma już pokój i może liczyć ruch.
    case "screen": {
      if (!by || actor || typeof action.live !== "boolean") return state;
      if (screen?.id === by && screen.live === action.live) return state;
      // Działającego ekranu nikt nie zastępuje przypadkiem, tylko przyciskiem (force).
      if (screen && screen.id !== by && screen.live && !action.force) return state;
      const next = { ...state, screen: { id: by, live: action.live } };
      return action.live ? restartRound(next) : next;
    }

    // Gospodarzem został telefon, czyli ekranu nie ma.
    case "gone":
      return screen?.live ? { ...state, screen: { ...screen, live: false } } : state;

    case "screenoff":
      return isScreen ? { ...state, screen: null } : state;

    // Ekran otwarty od nowa nie pamięta kresek, więc runda musi zacząć się od początku.
    case "restart":
      return isScreen && phase === "play" && action.key === roundKey(game) ? restartRound(state) : state;

    case "out": {
      if (!isScreen || phase !== "play" || action.key !== roundKey(game) || !Array.isArray(action.ids)) return state;
      const ids = action.ids.filter((id) => game.order.includes(id) && !isOut(game, id));
      return ids.length ? settle({ ...state, game: { ...game, out: [...game.out, ids] } }) : state;
    }

    // ---------- Przebieg ----------

    case "start": {
      const order = lineup(state);
      if (!allowed || phase !== "lobby" || !screen || order.length < MIN_PLAYERS) return state;
      return openRound(state, order, { move: (game?.move ?? 0) + 1, round: 0, goal: settings.length * order.length, scores: {} });
    }

    case "next": {
      const order = lineup(state);
      if (!allowed || phase !== "round" || action.round !== game.round) return state;
      return order.length < MIN_PLAYERS ? { ...state, phase: "lobby", game: null } : openRound(state, order, game);
    }

    case "stop":
      return allowed && ["play", "round"].includes(phase) ? { ...state, phase: "lobby", game: null } : state;

    case "lobby":
      return allowed && phase === "end" ? { ...state, phase: "lobby", game: null } : state;
  }
  return state;
}
