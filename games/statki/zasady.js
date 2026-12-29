// Zasady Statków: plansza, flota, przebieg bitwy i komputerowy przeciwnik.
// Żadna flota nie trafia do wspólnego stanu w trakcie gry: każde urządzenie zna tylko swoją
// i samo odpowiada na strzały („pudło”, „trafiony”, „zatopiony”). Floty są odsłaniane na końcu.

import { addMessage } from "../../assets/js/chat.js";

export const SIZE = 10;
export const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
export const COLS = "ABCDEFGHIJ";
export const SHIP_NAMES = { 4: "czteromasztowiec", 3: "trójmasztowiec", 2: "dwumasztowiec", 1: "jednomasztowiec" };

export const coord = (x, y) => `${COLS[x]}${y + 1}`;
export const cellKey = (x, y) => y * SIZE + x;
export const other = (seat) => (seat === "a" ? "b" : "a");
const inBounds = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < SIZE && y < SIZE;

// ---------- Flota ----------

export function shipCells(x, y, length, vertical) {
  return Array.from({ length }, (_, i) => (vertical ? [x, y + i] : [x + i, y]));
}

// Statek mieści się na planszy i nie dotyka żadnego innego, nawet rogiem.
export function canPlace(ships, cells) {
  return cells.every(
    ([x, y]) =>
      inBounds(x, y) &&
      ships.every((ship) => ship.cells.every(([sx, sy]) => Math.abs(sx - x) > 1 || Math.abs(sy - y) > 1)),
  );
}

export function randomFleet() {
  for (let attempt = 0; attempt < 500; attempt++) {
    const ships = [];
    for (const length of FLEET) {
      let placed = false;
      for (let tries = 0; tries < 300 && !placed; tries++) {
        const vertical = Math.random() < 0.5;
        const x = Math.floor(Math.random() * (SIZE - (vertical ? 0 : length - 1)));
        const y = Math.floor(Math.random() * (SIZE - (vertical ? length - 1 : 0)));
        const cells = shipCells(x, y, length, vertical);
        if (canPlace(ships, cells)) {
          ships.push({ cells });
          placed = true;
        }
      }
      if (!placed) break;
    }
    if (ships.length === FLEET.length) return ships;
  }
  throw new Error("Nie udało się rozstawić floty");
}

export function neighbours(cells) {
  const own = new Set(cells.map(([x, y]) => cellKey(x, y)));
  const around = new Map();
  for (const [x, y] of cells) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const nx = x + dx;
        const ny = y + dy;
        if (inBounds(nx, ny) && !own.has(cellKey(nx, ny))) around.set(cellKey(nx, ny), [nx, ny]);
      }
    }
  }
  return [...around.values()];
}

// ---------- Wspólny stan ----------
// state: {
//   players: { id: { name, seat, v } },  seat "a" albo "b", v to VERSION telefonu tego gracza
//   ready: { a, b },                  kto ustawił flotę
//   shots: [{ seat, x, y, result, sunk }], result: null (czeka na odpowiedź) | miss | hit | sunk
//   turn, winner, fleets: { a, b } (odsłonięte po końcu), next,
//   chat: [{ id, by, name, text }]    ostatnie wiadomości, od najstarszej; by to id gracza, bo rewanż
//                                     zabiera je do nowego pokoju, a tam miejsca mogą się zamienić
// }

// Po tym telefony poznają, czy przeciwnik ma już wersję strony z czatem.
export const VERSION = 2;

export function emptyState() {
  return { players: {}, ready: { a: false, b: false }, shots: [], turn: "a", winner: null, fleets: { a: null, b: null }, next: null, chat: [] };
}

export const pendingShot = (state) => {
  const last = state.shots[state.shots.length - 1];
  return last && !last.result ? last : null;
};

const validCells = (cells) => Array.isArray(cells) && cells.length >= 1 && cells.length <= 4 && cells.every((c) => Array.isArray(c) && inBounds(c[0], c[1]));

export function reduce(state, action, normalizeCode = () => null) {
  const { players } = state;
  const actor = players[action?.by];

  switch (action?.t) {
    case "join": {
      const id = typeof action.player?.id === "string" ? action.player.id.slice(0, 40) : "";
      const name = typeof action.player?.name === "string" ? action.player.name.trim().slice(0, 20) : "";
      const v = Number.isInteger(action.player?.v) ? action.player.v : 1;
      if (!id || !name) return state;
      const existing = players[id];
      if (existing) {
        return existing.name === name && existing.v === v ? state : { ...state, players: { ...players, [id]: { ...existing, name, v } } };
      }
      const seats = Object.values(players).map((p) => p.seat);
      if (seats.length >= 2) return state; // gra jest pełna
      const seat = seats.includes("a") ? "b" : "a";
      return { ...state, players: { ...players, [id]: { name, seat, v } } };
    }

    case "chat": {
      const before = state.chat ?? [];
      const chat = actor ? addMessage(before, { id: action.id, by: action.by, name: actor.name, text: action.text }) : before;
      return chat === before ? state : { ...state, chat };
    }

    case "new":
      return normalizeCode(action.code) ? { ...state, next: action.code } : state;

    case "ready":
      if (!actor || state.ready[actor.seat]) return state;
      return { ...state, ready: { ...state.ready, [actor.seat]: true } };

    case "shot": {
      const { x, y } = action;
      if (!actor || state.winner || !state.ready.a || !state.ready.b) return state;
      if (state.turn !== actor.seat || pendingShot(state) || !inBounds(x, y)) return state;
      if (state.shots.some((s) => s.seat === actor.seat && s.x === x && s.y === y)) return state;
      return { ...state, shots: [...state.shots, { seat: actor.seat, x, y, result: null }] };
    }

    case "answer": {
      const index = state.shots.length - 1;
      const shot = state.shots[index];
      if (!actor || !shot || shot.result || action.shot !== index || other(shot.seat) !== actor.seat) return state;
      if (!["miss", "hit", "sunk"].includes(action.result)) return state;
      if (action.result === "sunk" && !validCells(action.cells)) return state;
      const shots = [...state.shots];
      shots[index] = { ...shot, result: action.result, ...(action.result === "sunk" ? { sunk: action.cells } : {}) };
      const turn = action.result === "miss" ? other(shot.seat) : state.turn;
      const winner = action.result === "sunk" && action.last ? shot.seat : null;
      return { ...state, shots, turn, winner };
    }

    case "reveal":
      if (!actor || !state.winner || state.fleets[actor.seat]) return state;
      if (!Array.isArray(action.fleet) || !action.fleet.every((s) => validCells(s?.cells))) return state;
      return { ...state, fleets: { ...state.fleets, [actor.seat]: action.fleet.map((s) => ({ cells: s.cells })) } };

    default:
      return state;
  }
}

// Odpowiedź obrońcy na ostatni strzał. Liczy ją urządzenie, które zna flotę.
export function answerShot(fleet, shots, index) {
  const shot = shots[index];
  const hits = new Set(shots.filter((s) => s.seat === shot.seat).map((s) => cellKey(s.x, s.y)));
  const ship = fleet.find((s) => s.cells.some(([x, y]) => x === shot.x && y === shot.y));
  if (!ship) return { result: "miss" };
  if (!ship.cells.every(([x, y]) => hits.has(cellKey(x, y)))) return { result: "hit" };
  const last = fleet.every((s) => s.cells.every(([x, y]) => hits.has(cellKey(x, y))));
  return { result: "sunk", cells: ship.cells, last };
}

// Co gracz na danym miejscu wie o morzu przeciwnika: strzały, zatopione statki i puste pola wokół nich.
export function seaKnowledge(state, shooterSeat) {
  const cells = new Map(); // key -> "miss" | "hit" | "sunk" | "near" | "pending"
  const sunkShips = [];
  for (const s of state.shots) {
    if (s.seat !== shooterSeat) continue;
    cells.set(cellKey(s.x, s.y), s.result ?? "pending");
    if (s.result === "sunk") sunkShips.push(s.sunk);
  }
  for (const ship of sunkShips) {
    for (const [x, y] of ship) cells.set(cellKey(x, y), "sunk");
    for (const [x, y] of neighbours(ship)) if (!cells.has(cellKey(x, y))) cells.set(cellKey(x, y), "near");
  }
  return { cells, sunkShips };
}

// ---------- Komputer ----------
// Szuka statków co drugie pole (szachownica), a po trafieniu dobija statek wzdłuż linii.

export function computerShot(state, seat) {
  const { cells } = seaKnowledge(state, seat);
  const free = (x, y) => inBounds(x, y) && !cells.has(cellKey(x, y));

  // Trafione, ale jeszcze nie zatopione pola.
  const open = state.shots.filter((s) => s.seat === seat && s.result === "hit" && cells.get(cellKey(s.x, s.y)) === "hit").map((s) => [s.x, s.y]);
  // Pola po skosie od trafień na pewno są puste (statki się nie stykają).
  const diagonalBlocked = new Set();
  for (const [x, y] of open) for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) diagonalBlocked.add(cellKey(x + dx, y + dy));

  if (open.length) {
    let candidates = [];
    if (open.length >= 2) {
      const vertical = open[0][0] === open[1][0];
      const line = open.map(([x, y]) => (vertical ? y : x));
      const fixed = vertical ? open[0][0] : open[0][1];
      const min = Math.min(...line);
      const max = Math.max(...line);
      candidates = vertical ? [[fixed, min - 1], [fixed, max + 1]] : [[min - 1, fixed], [max + 1, fixed]];
    } else {
      const [x, y] = open[0];
      candidates = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    }
    candidates = candidates.filter(([x, y]) => free(x, y));
    if (candidates.length) return candidates[Math.floor(Math.random() * candidates.length)];
  }

  const all = [];
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) if (free(x, y) && !diagonalBlocked.has(cellKey(x, y))) all.push([x, y]);
  const parity = all.filter(([x, y]) => (x + y) % 2 === 0);
  const pool = parity.length ? parity : all;
  return pool[Math.floor(Math.random() * pool.length)];
}
