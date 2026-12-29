// Wspólny stan pokoju Bitwy (dla sync.js). Czyste funkcje, bez ekranu.
//
// players: { id: { name, seat, v } } – seat "a" albo "b", v to RULES telefonu tego gracza
// seed, snapshot                     – stan na początek bieżącej tury (null, póki nie ma dwóch graczy)
// live: { turnNo, events, upTo }     – sterowanie bieżącej tury: [krok, nazwa, ...] i do którego kroku doszła
// last: { turnNo, events, upTo }     – sterowanie poprzedniej tury, żeby drugi telefon dokończył ją oglądać
// match                              – numer partii w tym pokoju
// map                                – mapa następnej partii: id z mapy.js albo "losowa"
// chat: [{ id, seat, text }]         – ostatnie wiadomości, od najstarszej

import { newGame, skipTurn } from "./silnik.js";
import { isMap, pickMap } from "./mapy.js";
import { addMessage } from "../../assets/js/chat.js";

// Podbij, gdy zmienią się mapy, bronie, fizyka albo magiczne kody. Zaraz po aktualizacji strony jeden telefon może mieć
// jeszcze poprzednią wersję z pamięci. Taka para gra na pierwszej mapie i pierwszym zestawem broni,
// które obie wersje liczą tak samo, i bez kodów.
export const RULES = 3;

export const emptyRoom = () => ({ players: {}, snapshot: null, live: null, last: null, match: 0, map: "losowa", chat: [] });

export const isOutdated = (player) => player.v !== RULES;

const fresh = (turnNo) => ({ turnNo, events: [], upTo: 0 });

function start(state, seed) {
  const first = Object.values(state.players).some(isOutdated);
  const map = first ? "wyspa" : pickMap(seed, state.map, state.snapshot?.map);
  return { ...state, snapshot: newGame(seed, map, first), live: fresh(0), last: null, match: state.match + 1 };
}

const seatOf = (state, id) => state.players[id]?.seat;

export function reduce(state, action) {
  switch (action?.t) {
    case "join": {
      const known = state.players[action.player.id];
      if (known) {
        const { name, v } = action.player;
        if (known.name === name && known.v === v) return state;
        return { ...state, players: { ...state.players, [action.player.id]: { ...known, name, v } } };
      }
      const taken = Object.values(state.players).map((p) => p.seat);
      const seat = ["a", "b"].find((s) => !taken.includes(s));
      if (!seat) return state;
      const next = { ...state, players: { ...state.players, [action.player.id]: { name: action.player.name, seat, v: action.player.v } } };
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
    case "map":
      if (!seatOf(state, action.by) || (state.snapshot && !state.snapshot.winner) || state.map === action.map) return state;
      return isMap(action.map) || action.map === "losowa" ? { ...state, map: action.map } : state;
    case "chat": {
      const seat = seatOf(state, action.by);
      const before = state.chat ?? [];
      const chat = seat ? addMessage(before, { id: action.id, seat, text: action.text }) : before;
      return chat === before ? state : { ...state, chat };
    }
    default:
      return state;
  }
}
