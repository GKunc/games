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

// Podbij, gdy zmienią się mapy, bronie albo fizyka. Zaraz po aktualizacji strony jeden telefon może mieć
// jeszcze poprzednią wersję z pamięci. Taka para gra na pierwszej mapie i pierwszym zestawem broni,
// które obie wersje liczą tak samo.
export const RULES = 2;
export const MAX_TEXT = 120;
const MAX_CHAT = 40;

export const emptyRoom = () => ({ players: {}, snapshot: null, live: null, last: null, match: 0, map: "losowa", chat: [] });

// Sam tekst w jednej linii, bez emotek (z całymi sekwencjami: odcienie skóry, flagi, złączenia).
const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0e\ufe0f\u{e0020}-\u{e007f}]/gu;
export const withoutEmoji = (text) => String(text ?? "").replace(EMOJI, "");
export const cleanText = (text) => [...withoutEmoji(text).replace(/[\s\p{Cc}]+/gu, " ").trim()].slice(0, MAX_TEXT).join("");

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
      const text = cleanText(action.text);
      const chat = state.chat ?? [];
      // Ta sama wiadomość może przyjść dwa razy, bo telefon powtarza ją do skutku.
      if (!seat || !text || chat.some((m) => m.id === action.id)) return state;
      return { ...state, chat: [...chat, { id: String(action.id).slice(0, 20), seat, text }].slice(-MAX_CHAT) };
    }
    default:
      return state;
  }
}
