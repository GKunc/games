// Ruch, przerwy i zderzenia kresek. Bez rysowania i bez sieci: liczy to tylko ekran z areną.
//
//   const sim = createSim(["id1", "id2"], { speed: 170, int });
//   sim.steer("id1", -1);        // -1 w lewo, 0 prosto, 1 w prawo
//   const out = sim.step();      // jeden krok (STEP sekundy); lista osób, które właśnie odpadły
//
// Arena ma stałe wymiary, a rysunek dopasowuje się do ekranu. Zajęte miejsca trzyma siatka 1 × 1.

import { randomInt } from "../../assets/js/losowe.js";

export const WIDTH = 1600;
export const HEIGHT = 900;
export const STEP = 1 / 60;
export const RADIUS = 5;      // połowa grubości kreski
const TURN_RADIUS = 58;       // promień najciaśniejszego skrętu, taki sam przy każdym tempie
const GAP_LENGTH = 50;
const GAP_EVERY = [240, 520]; // co ile pikseli przerwa: od, do
const OWN_TAIL = 14;          // tyle ostatnich kroków własnej kreski nie jest przeszkodą dla jej głowy
const MARGIN = 180;           // start nie bliżej ściany
const APART = 220;            // i nie bliżej innych, jeśli się da
const LOOK = [-1.1, -0.55, 0, 0.55, 1.1]; // punkty z przodu głowy, w których sprawdzamy zderzenie

// Ile miejsca jest w tym kierunku, zanim na drodze stanie druga osoba. Szeroko, bo ona też jedzie.
function clearance(snake, dir, other) {
  const dx = other.x - snake.x;
  const dy = other.y - snake.y;
  const ahead = dx * Math.cos(dir) + dy * Math.sin(dir);
  const aside = Math.abs(dy * Math.cos(dir) - dx * Math.sin(dir));
  return ahead > 0 && aside < ahead ? Math.hypot(dx, dy) : Infinity;
}

const DISC = [];
for (let y = -RADIUS; y <= RADIUS; y++) for (let x = -RADIUS; x <= RADIUS; x++) if (x * x + y * y <= RADIUS * RADIUS) DISC.push([x, y]);

export function createSim(ids, { speed = 170, int = randomInt } = {}) {
  const owner = new Uint8Array(WIDTH * HEIGHT); // 0: wolne, inaczej numer kreski + 1
  const born = new Uint16Array(WIDTH * HEIGHT); // w którym kroku miejsce zostało zajęte
  const between = (from, to) => from + int(Math.round(to - from) + 1);
  let tick = 0;

  const snakes = [];
  for (const id of ids) {
    // Miejsce jak najdalej od pozostałych: przy ośmiu osobach nie zawsze da się zachować pełny odstęp.
    let best = null;
    for (let i = 0; i < 40; i++) {
      const spot = { x: between(MARGIN, WIDTH - MARGIN), y: between(MARGIN, HEIGHT - MARGIN) };
      spot.room = Math.min(APART, ...snakes.map((s) => Math.hypot(s.x - spot.x, s.y - spot.y)));
      if (!best || spot.room > best.room) best = spot;
      if (best.room >= APART) break;
    }
    snakes.push({ id, x: best.x, y: best.y, dir: 0, turn: 0, alive: true, gap: 0, solid: between(...GAP_EVERY) });
  }
  for (const snake of snakes) {
    // Pierwsze sekundy jedzie się mniej więcej w stronę środka, a nie prosto w ścianę ani w sąsiada.
    const inward = Math.atan2(HEIGHT / 2 - snake.y, WIDTH / 2 - snake.x);
    let clearest = -1;
    for (let i = 0; i < 12; i++) {
      const dir = inward + (between(-90, 90) * Math.PI) / 180;
      const clear = Math.min(...snakes.filter((other) => other !== snake).map((other) => clearance(snake, dir, other)), 500);
      if (clear <= clearest) continue;
      clearest = clear;
      snake.dir = dir;
    }
  }
  const byId = new Map(snakes.map((snake) => [snake.id, snake]));

  function crashed(snake, index) {
    for (const angle of LOOK) {
      const x = Math.round(snake.x + Math.cos(snake.dir + angle) * RADIUS);
      const y = Math.round(snake.y + Math.sin(snake.dir + angle) * RADIUS);
      if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return true;
      const at = y * WIDTH + x;
      if (owner[at] && (owner[at] !== index + 1 || tick - born[at] > OWN_TAIL)) return true;
    }
    return false;
  }

  function stamp(snake, index) {
    const cx = Math.round(snake.x);
    const cy = Math.round(snake.y);
    for (const [dx, dy] of DISC) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) continue;
      const at = y * WIDTH + x;
      if (owner[at]) continue;
      owner[at] = index + 1;
      born[at] = tick;
    }
  }

  return {
    snakes,
    get tick() {
      return tick;
    },
    get alive() {
      return snakes.filter((snake) => snake.alive).length;
    },
    steer(id, turn) {
      const snake = byId.get(id);
      if (snake && [-1, 0, 1].includes(turn)) snake.turn = turn;
    },
    // Ktoś wyszedł z gry w trakcie rundy: jego kreska zostaje jako przeszkoda.
    kill(id) {
      const snake = byId.get(id);
      if (snake) snake.alive = false;
    },
    // Najpierw wszyscy jadą, potem sprawdzamy zderzenia, a dopiero na końcu zajmujemy miejsca.
    // Dzięki temu przy zderzeniu czołowym odpadają obie osoby, niezależnie od kolejności na liście.
    step() {
      tick++;
      const length = speed * STEP;
      const moving = snakes.map((snake, index) => ({ snake, index })).filter(({ snake }) => snake.alive);
      for (const { snake } of moving) {
        snake.dir += snake.turn * (length / TURN_RADIUS);
        snake.x += Math.cos(snake.dir) * length;
        snake.y += Math.sin(snake.dir) * length;
        if (snake.gap > 0) {
          snake.gap -= length;
          if (snake.gap <= 0) snake.solid = between(...GAP_EVERY);
        } else {
          snake.solid -= length;
          if (snake.solid <= 0) snake.gap = GAP_LENGTH;
        }
      }
      const out = moving.filter(({ snake, index }) => crashed(snake, index));
      for (const { snake } of out) snake.alive = false;
      for (const { snake, index } of moving) if (snake.gap <= 0) stamp(snake, index);
      return out.map(({ snake }) => snake.id);
    },
  };
}
