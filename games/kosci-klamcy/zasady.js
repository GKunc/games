// Zasady Kości kłamcy, bez rysowania ekranu.
//
// Stan:
//   phase: "lobby" | "bid" | "reveal" | "end"
//   players: { id: { name, wins } }   wszyscy w pokoju, także ci, którzy tylko oglądają
//   settings: { dice, jokers, exact }
//   game: {
//     rules, order: [id], names: { id: imię }, count: { id: ile kości zostało },
//     out: [id] w kolejności odpadania, round, move (rośnie z każdym ruchem),
//     dice: { id: [1–6] }, turn: id, bid: { q, f, by } | null, bids: { id: { q, f } },
//     note, result, winner
//   }
//
// Kości rzuca urządzenie gospodarza i trafiają one do wspólnego stanu. Każdy ekran pokazuje
// tylko kości swojego gracza. Dzięki temu uśpiony albo odświeżony telefon nie blokuje rundy.

export const DICE_OPTIONS = [3, 4, 5];
export const DEFAULT_SETTINGS = { dice: 5, jokers: true, exact: false };
export const JOKER = 1;

export const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function emptyState() {
  return { phase: "lobby", players: {}, settings: DEFAULT_SETTINGS, game: null };
}

function cleanSettings(raw) {
  if (!raw || typeof raw !== "object" || !DICE_OPTIONS.includes(raw.dice)) return null;
  return { dice: raw.dice, jokers: Boolean(raw.jokers), exact: Boolean(raw.exact) };
}

function rollDie() {
  // 252 dzieli się przez 6, więc odrzucenie reszty daje równe szanse każdej ścianki.
  const byte = new Uint8Array(1);
  do crypto.getRandomValues(byte);
  while (byte[0] >= 252);
  return (byte[0] % 6) + 1;
}

// ---------- Pytania o stan ----------

export const alive = (game) => game.order.filter((id) => game.count[id] > 0);

export const totalDice = (game) => Object.values(game.count).reduce((sum, n) => sum + n, 0);

// Przy jokerach nie licytuje się jedynek, bo i tak liczą się do wszystkiego.
export const faces = (rules) => (rules.jokers ? [2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]);

// Najmniejsza liczba, którą wolno podać dla ścianki: tyle samo przy wyższej, o jeden więcej przy reszcie.
export function minQuantity(bid, face) {
  if (!bid) return 1;
  return face > bid.f ? bid.q : bid.q + 1;
}

export function canBid(game, q, f) {
  return (
    Number.isInteger(q) && faces(game.rules).includes(f) && q >= minQuantity(game.bid, f) && q <= totalDice(game)
  );
}

export const matches = (rules, die, face) => die === face || (rules.jokers && die === JOKER);

export function countFace(game, face) {
  return Object.values(game.dice)
    .flat()
    .filter((die) => matches(game.rules, die, face)).length;
}

// Następny grający po podanym (także gdy on sam już odpadł).
export function nextAlive(game, id) {
  const { order, count } = game;
  const from = order.indexOf(id);
  for (let i = 1; i <= order.length; i++) {
    const next = order[(from + i) % order.length];
    if (count[next] > 0) return next;
  }
  return null;
}

// Od zwycięzcy do pierwszego, który odpadł.
export function standings(game) {
  return [...(game.winner ? [game.winner] : []), ...[...game.out].reverse()];
}

// ---------- Przebieg ----------

function startRound(game, turn, note = null) {
  const dice = {};
  for (const id of alive(game)) dice[id] = Array.from({ length: game.count[id] }, rollDie).sort((a, b) => a - b);
  return { ...game, round: game.round + 1, move: game.move + 1, dice, turn, bid: null, bids: {}, note, result: null };
}

function finish(state, game) {
  const [winner = null] = alive(game);
  const players = { ...state.players };
  if (players[winner]) players[winner] = { ...players[winner], wins: players[winner].wins + 1 };
  return { ...state, phase: "end", players, game: { ...game, move: game.move + 1, winner } };
}

// Koniec licytacji: "check" (sprawdzam) albo "exact" (co do sztuki).
function call(state, by, kind) {
  const { game } = state;
  const { bid, rules } = game;
  const actual = countFace(game, bid.f);
  const count = { ...game.count };
  let loser = null;
  let gained = false;

  if (kind === "exact" && actual === bid.q) {
    gained = count[by] < rules.dice;
    if (gained) count[by] += 1;
  } else {
    loser = kind === "check" && actual < bid.q ? bid.by : by;
    count[loser] -= 1;
  }
  const eliminated = loser !== null && count[loser] === 0;
  const next = { ...game, count, move: game.move + 1, out: eliminated ? [...game.out, loser] : game.out };
  // Następną rundę zaczyna ten, kto stracił kość, a gdy odpadł, gracz po nim.
  const starter = loser === null ? by : eliminated ? nextAlive(next, loser) : loser;
  return { ...state, phase: "reveal", game: { ...next, result: { kind, by, actual, loser, gained, eliminated, starter } } };
}

function dropPlayer(state, id) {
  const players = { ...state.players };
  delete players[id];
  const { game, phase } = state;
  const next = { ...state, players };
  if ((phase !== "bid" && phase !== "reveal") || !(game.count[id] > 0)) return next;
  // Został sam przy stole i wychodzi, zanim ktoś pokazał wyniki: wygrana i tak jest jego.
  if (alive(game).length < 2) return finish(next, game);

  const without = { ...game, count: { ...game.count, [id]: 0 }, out: [...game.out, id] };
  if (alive(without).length < 2) return finish(next, without);
  if (phase === "reveal") {
    const { result } = game;
    const starter = result.starter === id ? nextAlive(without, id) : result.starter;
    return { ...next, game: { ...without, result: { ...result, starter } } };
  }
  // W trakcie licytacji zmienia się liczba kości na stole, więc wszyscy rzucają od nowa.
  const turn = game.turn === id ? nextAlive(without, id) : game.turn;
  return { ...next, game: startRound(without, turn, `${game.names[id]} wychodzi z gry, więc wszyscy rzucają od nowa.`) };
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz pokoju.
// Ruchy w grze niosą numer `move`, więc podwójne kliknięcie albo spóźniony ruch nic nie psuje.
export function reduce(state, action) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by.slice(0, 40) : "";
  const actor = Object.hasOwn(players, by) ? players[by] : null;
  const current = game && action?.move === game.move;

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

    case "settings": {
      const settings = cleanSettings(action.settings);
      return actor && phase === "lobby" && settings ? { ...state, settings } : state;
    }

    case "start": {
      const order = Object.keys(players);
      if (!actor || phase !== "lobby" || order.length < 2) return state;
      const fresh = {
        rules: state.settings,
        order,
        names: Object.fromEntries(order.map((id) => [id, players[id].name])),
        count: Object.fromEntries(order.map((id) => [id, state.settings.dice])),
        out: [],
        round: 0,
        move: 0,
        winner: null,
      };
      return { ...state, phase: "bid", game: startRound(fresh, order[Math.floor(Math.random() * order.length)]) };
    }

    case "bid": {
      if (phase !== "bid" || !current || game.turn !== by || !canBid(game, action.q, action.f)) return state;
      const { q, f } = action;
      return {
        ...state,
        game: {
          ...game,
          move: game.move + 1,
          bid: { q, f, by },
          bids: { ...game.bids, [by]: { q, f } },
          turn: nextAlive(game, by),
          note: null,
        },
      };
    }

    case "call": {
      if (phase !== "bid" || !current || game.turn !== by || !game.bid) return state;
      if (action.kind !== "check" && !(action.kind === "exact" && game.rules.exact)) return state;
      return call(state, by, action.kind);
    }

    case "next": {
      if (phase !== "reveal" || !current) return state;
      if (alive(game).length < 2) return finish(state, game);
      return { ...state, phase: "bid", game: startRound(game, game.result.starter) };
    }

    case "lobby":
      return phase === "end" && current ? { ...state, phase: "lobby", game: null } : state;
  }
  return state;
}
