// Zasady Literówki, bez rysowania ekranu i bez słownika.
//
// Stan:
//   phase: "lobby" | "play" | "end"
//   players: { id: { name, wins } }   wszyscy w pokoju, także ci, którzy tylko oglądają
//   game: {
//     order: [id], names: { id: imię }, racks: { id: [płytki] }, scores: { id: punkty },
//     bag: [płytki], board: [225 pól], turn: id, move (rośnie z każdym ruchem),
//     passes: ile pasów z rzędu, last: [pola ostatniego ruchu],
//     log: [{ by, kind: "play" | "swap" | "pass" | "left", words, score, count, all }], winners: [id], final
//   }
//
// Płytka to mała litera albo "?" (pusta). Pole planszy to "" albo litera: mała to zwykła płytka,
// wielka to pusta płytka, która udaje tę literę i jest warta 0 punktów.
//
// Woreczek i litery graczy są we wspólnym stanie, a każdy ekran pokazuje tylko swoje. Dzięki temu
// uśpiony albo odświeżony telefon nie blokuje gry. Słowa sprawdza urządzenie gracza przed
// wysłaniem ruchu, a gospodarz pilnuje reszty: kolejki, płytek, ułożenia i punktów.

export const SIZE = 15;
export const CELLS = SIZE * SIZE;
export const CENTER = (CELLS - 1) / 2;
export const RACK = 7;
export const MAX_PLAYERS = 4;
export const ALL_TILES_BONUS = 50;
export const BLANK = "?";

// Litera: [ile płytek, ile punktów]. Liczby wynikają z tego, jak często litery trafiają się
// w polskich słowach do siedmiu liter.
export const TILES = {
  a: [9, 1], ą: [2, 4], b: [2, 3], c: [3, 2], ć: [1, 6], d: [3, 2], e: [6, 1], ę: [1, 5],
  f: [1, 5], g: [2, 3], h: [1, 4], i: [7, 1], j: [2, 3], k: [4, 2], l: [3, 2], ł: [2, 3],
  m: [4, 2], n: [4, 1], ń: [1, 7], o: [7, 1], ó: [1, 5], p: [3, 2], r: [4, 1], s: [4, 1],
  ś: [1, 5], t: [3, 2], u: [3, 2], w: [4, 1], y: [4, 1], z: [4, 1], ź: [1, 8], ż: [1, 4],
  [BLANK]: [2, 0],
};

// Premie: S mnoży całe słowo, L literę. Klucz to odległość pola od środka (dalsza oś, bliższa oś),
// więc układ jest taki sam z każdej strony planszy.
const BONUS_AT = {
  "0,0": "S2", "4,4": "S2", "6,6": "S2", "6,2": "S2", "7,4": "S3",
  "2,2": "L2", "4,0": "L2", "5,3": "L2", "7,0": "L2", "3,1": "L3", "5,5": "L3", "7,7": "L3",
};

export const BONUS = Array.from({ length: CELLS }, (_, i) => {
  const dr = Math.abs(Math.floor(i / SIZE) - 7);
  const dc = Math.abs((i % SIZE) - 7);
  return BONUS_AT[`${Math.max(dr, dc)},${Math.min(dr, dc)}`] ?? "";
});

export const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, game: null };
}

// ---------- Pytania o stan ----------

export const isBlankTile = (cell) => cell !== "" && cell !== cell.toLowerCase();
export const pointsFor = (cell) => (cell && !isBlankTile(cell) ? (TILES[cell]?.[1] ?? 0) : 0);

export const playing = (state, id) => state.phase === "play" && state.game.order.includes(id);
export const canSwap = (game) => game.bag.length >= RACK;

export function standings(game) {
  return [...game.order].sort((a, b) => game.scores[b] - game.scores[a]);
}

// Sprawdza ułożenie płytek i liczy punkty, bez zaglądania do słownika.
// tiles: [{ i: pole, ch: litera }]. Zwraca { error } albo { words: [{ text, cells, score }], score, all }.
// error: "none" | "line" | "gap" | "center" | "touch" | "short" | "bad"
export function checkPlay(board, tiles) {
  if (!tiles.length) return { error: "none" };
  const placed = new Map();
  for (const { i, ch } of tiles) {
    if (!Number.isInteger(i) || i < 0 || i >= CELLS || board[i] || placed.has(i) || !TILES[ch.toLowerCase()] || ch === BLANK) {
      return { error: "bad" };
    }
    placed.set(i, ch);
  }

  const at = (i) => placed.get(i) ?? board[i];
  const cells = [...placed.keys()].sort((a, b) => a - b);
  const row = (i) => Math.floor(i / SIZE);
  const col = (i) => i % SIZE;
  const sameRow = cells.every((i) => row(i) === row(cells[0]));
  const sameCol = cells.every((i) => col(i) === col(cells[0]));
  if (!sameRow && !sameCol) return { error: "line" };

  const next = (i, step) => {
    if (step === 1) return col(i) < SIZE - 1 ? i + 1 : -1;
    if (step === -1) return col(i) > 0 ? i - 1 : -1;
    const j = i + step;
    return j >= 0 && j < CELLS ? j : -1;
  };
  // Całe słowo przechodzące przez pole w poziomie (step 1) albo w pionie (step SIZE).
  const wordAt = (i, step) => {
    let first = i;
    for (let j = next(first, -step); j >= 0 && at(j); j = next(j, -step)) first = j;
    const line = [];
    for (let j = first; j >= 0 && at(j); j = next(j, step)) line.push(j);
    return line;
  };

  // Jedna płytka: kierunek wyznacza sąsiad, a gdy są z obu stron, powstają dwa słowa.
  const step = cells.length > 1 ? (sameRow ? 1 : SIZE) : wordAt(cells[0], 1).length > 1 ? 1 : SIZE;
  const main = wordAt(cells[0], step);
  if (!cells.every((i) => main.includes(i))) return { error: "gap" };

  if (board.every((cell) => !cell)) {
    if (cells.length < 2) return { error: "short" };
    if (!placed.has(CENTER)) return { error: "center" };
  } else if (!cells.some((i) => [1, -1, SIZE, -SIZE].some((d) => next(i, d) >= 0 && board[next(i, d)]))) {
    return { error: "touch" };
  }

  const across = step === 1 ? SIZE : 1;
  const lines = [main, ...cells.map((i) => wordAt(i, across))].filter((line) => line.length > 1);
  const words = lines.map((line) => {
    let sum = 0;
    let times = 1;
    for (const i of line) {
      const bonus = placed.has(i) ? BONUS[i] : "";
      sum += pointsFor(at(i)) * (bonus[0] === "L" ? Number(bonus[1]) : 1);
      if (bonus[0] === "S") times *= Number(bonus[1]);
    }
    return { text: line.map((i) => at(i).toLowerCase()).join(""), cells: line, score: sum * times };
  });
  const all = tiles.length === RACK;
  return { words, all, score: words.reduce((sum, w) => sum + w.score, 0) + (all ? ALL_TILES_BONUS : 0) };
}

// ---------- Przebieg ----------

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const fullBag = () => shuffle(Object.entries(TILES).flatMap(([ch, [count]]) => Array(count).fill(ch)));

// Zabiera podane płytki z ręki. null, gdy którejś nie ma.
function take(rack, tiles) {
  const left = [...rack];
  for (const tile of tiles) {
    const at = left.indexOf(tile);
    if (at < 0) return null;
    left.splice(at, 1);
  }
  return left;
}

const nextPlayer = (order, id) => order[(order.indexOf(id) + 1) % order.length];

// Koniec: każdy traci punkty za płytki, które mu zostały, a kto wyłożył wszystkie, dostaje je do swoich.
// Gdy przy stole została jedna osoba, bo reszta wyszła, nie traci nic.
function finish(state, game) {
  const alone = game.order.length < 2;
  const left = Object.fromEntries(
    game.order.map((id) => [id, alone ? 0 : game.racks[id].reduce((sum, ch) => sum + pointsFor(ch), 0)]),
  );
  const total = Object.values(left).reduce((sum, n) => sum + n, 0);
  const out = game.order.find((id) => !game.racks[id].length);
  const change = Object.fromEntries(game.order.map((id) => [id, id === out ? total : 0 - left[id]]));
  const scores = Object.fromEntries(game.order.map((id) => [id, game.scores[id] + change[id]]));
  const best = Math.max(...Object.values(scores));
  const winners = game.order.filter((id) => scores[id] === best);
  const players = { ...state.players };
  for (const id of winners) if (players[id]) players[id] = { ...players[id], wins: players[id].wins + 1 };
  return { ...state, phase: "end", players, game: { ...game, move: game.move + 1, scores, winners, final: change } };
}

function endTurn(state, game, by, entry) {
  const next = {
    ...game,
    move: game.move + 1,
    turn: nextPlayer(game.order, by),
    log: [...game.log, { by, ...entry }].slice(-80),
  };
  const out = !next.bag.length && !next.racks[by].length;
  const stuck = next.passes >= 2 * next.order.length;
  return out || stuck ? finish(state, next) : { ...state, game: next };
}

function dropPlayer(state, id) {
  const players = { ...state.players };
  delete players[id];
  const next = { ...state, players };
  if (!playing(state, id)) return next;

  const { game } = state;
  const order = game.order.filter((other) => other !== id);
  const { [id]: rack, ...racks } = game.racks;
  const { [id]: points, ...scores } = game.scores;
  const without = {
    ...game,
    order,
    racks,
    scores,
    bag: shuffle([...game.bag, ...rack]),
    move: game.move + 1,
    turn: game.turn === id ? nextPlayer(game.order, id) : game.turn,
    passes: 0,
    log: [...game.log, { by: id, kind: "left", score: points }].slice(-80),
  };
  return order.length < 2 ? finish(next, without) : { ...next, game: without };
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz pokoju.
// Ruchy niosą numer `move`, więc podwójne kliknięcie albo spóźniony ruch nic nie psuje.
export function reduce(state, action) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = Object.hasOwn(players, by) ? players[by] : null;
  const myTurn = phase === "play" && action?.move === game.move && game.turn === by;

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name || actor?.name === name) return state;
      const next = { ...state, players: { ...players, [by]: { name, wins: actor?.wins ?? 0 } } };
      if (game?.names[by]) next.game = { ...game, names: { ...game.names, [by]: name } };
      return next;
    }

    case "leave":
      return actor ? dropPlayer(state, by) : state;

    // Ktoś wyszedł z telefonem: pozostali mogą grać dalej bez niego.
    case "remove":
      return actor && action.id !== by && Object.hasOwn(players, action.id) ? dropPlayer(state, action.id) : state;

    case "start": {
      const order = shuffle(Object.keys(players).slice(0, MAX_PLAYERS));
      if (!actor || phase !== "lobby" || order.length < 2) return state;
      const bag = fullBag();
      return {
        ...state,
        phase: "play",
        game: {
          order,
          names: Object.fromEntries(order.map((id) => [id, players[id].name])),
          racks: Object.fromEntries(order.map((id) => [id, bag.splice(0, RACK)])),
          scores: Object.fromEntries(order.map((id) => [id, 0])),
          bag,
          board: Array(CELLS).fill(""),
          turn: order[0],
          move: 1,
          passes: 0,
          last: [],
          log: [],
          winners: [],
          final: null,
        },
      };
    }

    case "play": {
      const tiles = Array.isArray(action.tiles) ? action.tiles.filter((x) => typeof x?.ch === "string" && x.ch.length === 1) : [];
      if (!myTurn || tiles.length !== action.tiles?.length) return state;
      const rack = take(game.racks[by], tiles.map(({ ch }) => (isBlankTile(ch) ? BLANK : ch)));
      const result = checkPlay(game.board, tiles);
      if (!rack || result.error) return state;

      const board = [...game.board];
      for (const { i, ch } of tiles) board[i] = ch;
      const drawn = game.bag.slice(0, tiles.length);
      const next = {
        ...game,
        board,
        bag: game.bag.slice(drawn.length),
        racks: { ...game.racks, [by]: [...rack, ...drawn] },
        scores: { ...game.scores, [by]: game.scores[by] + result.score },
        passes: 0,
        last: tiles.map(({ i }) => i),
      };
      return endTurn(state, next, by, {
        kind: "play",
        words: result.words.map((w) => w.text),
        score: result.score,
        all: result.all,
      });
    }

    case "swap": {
      const tiles = Array.isArray(action.tiles) ? action.tiles : [];
      if (!myTurn || !tiles.length || !canSwap(game)) return state;
      const rack = take(game.racks[by], tiles);
      if (!rack) return state;
      const drawn = game.bag.slice(0, tiles.length);
      const next = {
        ...game,
        bag: shuffle([...game.bag.slice(drawn.length), ...tiles]),
        racks: { ...game.racks, [by]: [...rack, ...drawn] },
        passes: 0,
      };
      return endTurn(state, next, by, { kind: "swap", count: tiles.length, score: 0 });
    }

    case "pass":
      return myTurn ? endTurn(state, { ...game, passes: game.passes + 1 }, by, { kind: "pass", score: 0 }) : state;

    case "lobby":
      return phase === "end" && actor && action.move === game.move ? { ...state, phase: "lobby", game: null } : state;
  }
  return state;
}
