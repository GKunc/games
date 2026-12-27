// Wspólny stan pokoju Bitwy (dla sync.js). Czyste funkcje, bez ekranu.
//
// players: { id: { name, seat } }    – seat "a" albo "b"
// seed, snapshot                     – stan na początek bieżącej tury (null, póki nie ma dwóch graczy)
// live: { turnNo, events, upTo }     – sterowanie bieżącej tury: [krok, nazwa, ...] i do którego kroku doszła
// last: { turnNo, events, upTo }     – sterowanie poprzedniej tury, żeby drugi telefon dokończył ją oglądać
// match                              – numer partii w tym pokoju

import { newGame, skipTurn } from "./silnik.js";

export const emptyRoom = () => ({ players: {}, snapshot: null, live: null, last: null, match: 0 });

const fresh = (turnNo) => ({ turnNo, events: [], upTo: 0 });

function start(state, seed) {
  return { ...state, snapshot: newGame(seed), live: fresh(0), last: null, match: state.match + 1 };
}

const seatOf = (state, id) => state.players[id]?.seat;

export function reduce(state, action) {
  switch (action?.t) {
    case "join": {
      const known = state.players[action.player.id];
      if (known) {
        if (known.name === action.player.name) return state;
        return { ...state, players: { ...state.players, [action.player.id]: { ...known, name: action.player.name } } };
      }
      const taken = Object.values(state.players).map((p) => p.seat);
      const seat = ["a", "b"].find((s) => !taken.includes(s));
      if (!seat) return state;
      const next = { ...state, players: { ...state.players, [action.player.id]: { name: action.player.name, seat } } };
      return taken.length === 1 && !state.snapshot ? start(next, action.seed) : next;
    }
    case "input": {
      // from: ile zdarzeń wysyłający widział już w stanie. Powtórki pomijamy, dziur nie przyjmujemy.
      const { live, snapshot } = state;
      if (!snapshot || snapshot.winner || action.turnNo !== live.turnNo || seatOf(state, action.by) !== snapshot.team) return state;
      if (action.from > live.events.length) return state;
      const added = action.events.slice(live.events.length - action.from);
      const upTo = Math.max(live.upTo, action.upTo);
      if (!added.length && upTo === live.upTo) return state;
      return { ...state, live: { ...live, events: [...live.events, ...added], upTo } };
    }
    case "end": {
      const { live, snapshot } = state;
      if (!snapshot || action.turnNo !== live.turnNo || seatOf(state, action.by) !== snapshot.team) return state;
      return {
        ...state,
        snapshot: action.snapshot,
        last: { turnNo: live.turnNo, events: action.events, upTo: action.upTo },
        live: fresh(live.turnNo + 1),
      };
    }
    case "skip": {
      const { live, snapshot } = state;
      const seat = seatOf(state, action.by);
      if (!snapshot || snapshot.winner || action.turnNo !== live.turnNo || !seat || seat === snapshot.team) return state;
      return { ...state, snapshot: skipTurn(snapshot), last: null, live: fresh(live.turnNo + 1) };
    }
    case "new":
      return state.snapshot?.winner && seatOf(state, action.by) ? start(state, action.seed) : state;
    default:
      return state;
  }
}
