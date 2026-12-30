// Wspólny stan pokoju Bitwy (dla sync.js). Czyste funkcje, bez ekranu.
//
// players: { id: { name, seat, v } } – seat to drużyna ("a"–"d", bez dziur), v to RULES telefonu tego gracza
// seed, snapshot                     – stan na początek bieżącej tury (null w poczekalni)
// live: { turnNo, events, upTo }     – sterowanie bieżącej tury: [krok, nazwa, ...] i do którego kroku doszła
// last: { turnNo, events, upTo }     – sterowanie poprzedniej tury, żeby inne telefony dokończyły ją oglądać
// match                              – numer partii w tym pokoju
// map                                – mapa następnej partii: id z mapy.js albo "losowa"
// played                             – mapa ostatniej partii, żeby losowa nie wypadła dwa razy z rzędu
// away: [seat]                       – kto przespał swoją turę, więc na następną nie czekamy już tak długo
// chat: [{ id, seat, name, text }]   – ostatnie wiadomości, od najstarszej

import { newGame, skipTurn, TEAMS } from "./silnik.js";
import { isMap, pickMap } from "./mapy.js";
import { addMessage } from "../../assets/js/chat.js";

// Podbij, gdy zmienią się mapy, bronie, fizyka, magiczne kody albo liczba drużyn. Zaraz po aktualizacji strony
// jeden telefon może mieć jeszcze poprzednią wersję z pamięci. Taka para gra na pierwszej mapie i pierwszym
// zestawem broni, które obie wersje liczą tak samo, i bez kodów. W trzy i cztery osoby grają tylko nowe wersje.
export const RULES = 8;

export const MAX_PLAYERS = TEAMS.length;

export const emptyRoom = () => ({ players: {}, snapshot: null, live: null, last: null, match: 0, map: "losowa", away: [], chat: [] });

export const isOutdated = (player) => player.v !== RULES;

const list = (state) => Object.values(state.players);

// Do pokoju dołącza się tylko w poczekalni, bo drużyny trwającej partii są już ustalone.
export const canJoin = (state) => !state.snapshot && list(state).length < MAX_PLAYERS;

export const canStart = (state) => list(state).length >= 2 && (list(state).length === 2 || !list(state).some(isOutdated));

const fresh = (turnNo) => ({ turnNo, events: [], upTo: 0 });

function start(state, seed) {
  const first = list(state).some(isOutdated);
  const map = first ? "wyspa" : pickMap(seed, state.map, state.played);
  const snapshot = newGame(seed, map, list(state).length, first);
  return { ...state, snapshot, live: fresh(0), last: null, match: state.match + 1, played: map, away: [] };
}

const seatOf = (state, id) => state.players[id]?.seat;

const present = (state, seat) => (state.away ?? []).filter((other) => other !== seat);

export function reduce(state, action) {
  const seat = seatOf(state, action?.by);
  switch (action?.t) {
    case "join": {
      const { id, name, v } = action.player;
      const known = state.players[id];
      if (known ? known.name === name && known.v === v : !canJoin(state)) return state;
      return { ...state, players: { ...state.players, [id]: { name, seat: known?.seat ?? TEAMS[list(state).length], v } } };
    }
    // Ktoś wyszedł, zanim zaczęła się partia. Pozostali przesuwają się na wolne miejsce.
    case "remove": {
      if (!seat || state.snapshot || !state.players[action.id]) return state;
      const left = Object.entries(state.players).filter(([id]) => id !== action.id);
      return { ...state, players: Object.fromEntries(left.map(([id, player], i) => [id, { ...player, seat: TEAMS[i] }])) };
    }
    case "input": {
      // from: ile zdarzeń wysyłający widział już w stanie. Powtórki pomijamy, dziur nie przyjmujemy.
      const { live, snapshot } = state;
      if (!snapshot || snapshot.winner || action.turnNo !== live.turnNo || seat !== snapshot.team) return state;
      if (action.from > live.events.length) return state;
      const added = action.events.slice(live.events.length - action.from);
      const upTo = Math.max(live.upTo, action.upTo);
      if (!added.length && upTo === live.upTo) return state;
      return { ...state, live: { ...live, events: [...live.events, ...added], upTo }, away: present(state, seat) };
    }
    case "end": {
      const { live, snapshot } = state;
      if (!snapshot || action.turnNo !== live.turnNo || seat !== snapshot.team) return state;
      return {
        ...state,
        snapshot: action.snapshot,
        last: { turnNo: live.turnNo, events: action.events, upTo: action.upTo },
        live: fresh(live.turnNo + 1),
        away: present(state, seat),
      };
    }
    case "skip": {
      const { live, snapshot } = state;
      if (!snapshot || snapshot.winner || action.turnNo !== live.turnNo || !seat || seat === snapshot.team) return state;
      const away = [...present(state, snapshot.team), snapshot.team];
      return { ...state, snapshot: skipTurn(snapshot), last: null, live: fresh(live.turnNo + 1), away };
    }
    // Pierwsza partia albo rewanż w tym samym składzie.
    case "new":
      return seat && (!state.snapshot || state.snapshot.winner) && canStart(state) ? start(state, action.seed) : state;
    // Po partii z powrotem do poczekalni, żeby ktoś mógł dojść albo odejść.
    case "lobby":
      return seat && state.snapshot?.winner ? { ...state, snapshot: null, live: null, last: null } : state;
    case "map":
      if (!seat || (state.snapshot && !state.snapshot.winner) || state.map === action.map) return state;
      return isMap(action.map) || action.map === "losowa" ? { ...state, map: action.map } : state;
    case "chat": {
      const before = state.chat ?? [];
      const chat = seat ? addMessage(before, { id: action.id, seat, name: state.players[action.by].name, text: action.text }) : before;
      return chat === before ? state : { ...state, chat };
    }
    default:
      return state;
  }
}
