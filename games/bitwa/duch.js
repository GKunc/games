// Duch w Bitwie: w trzy i cztery osoby ten, kto stracił wszystkie żuki, raz na kolejkę ma krótką turę.
// Lata nad mapą (także przez skały) i robi jedną rzecz z HAUNTS. Liczymy jak w silniku.

import { W, clamp } from "./liczby.js";
import { MAP } from "./mapy.js";
import { call, giftFor, solid, TPS } from "./silnik.js";

export const GHOST_SECONDS = 15;
const SPEED = 5;
const KEEP_AWAY = 50; // tak daleko od żuków musi spaść mina, bo nie mają jak uciec
const GUST = 10;      // najmocniejszy wiatr w grze

export const HAUNTS = [
  { id: "mina", name: "Mina", hint: "Dotknij mapy, żeby tam polecieć. „Ognia” zrzuca minę, byle nie na żuka." },
  { id: "skrzynka", name: "Skrzynka", hint: "Dotknij mapy, żeby tam polecieć. „Ognia” zrzuca skrzynkę." },
  { id: "wicher", name: "Wicher", hint: "„Ognia” dmucha tam, gdzie patrzysz. W następnej turze będzie wiało najmocniej." },
  { id: "pas", name: "Pas", hint: "Kończy turę ducha." },
];
const HAUNT = Object.fromEntries(HAUNTS.map((h) => [h.id, h]));

// Na Księżycu nie ma wiatru.
export const hauntsOn = (map) => HAUNTS.filter((h) => !(h.id === "wicher" && MAP[map]?.calm));

// Zjawia się nad miejscem, w którym zginął ostatni żuk drużyny.
export function createGhost(s) {
  const bug = s.bugs[s.activeId];
  return { x: clamp(bug.x, 60, W - 60), y: clamp(bug.y - 70, 60, s.water - 120), facing: bug.facing, goal: null, gone: 0 };
}

export function ghostInput(t, [name, a, b]) {
  if (name === "down" || name === "up") {
    t.keys[a] = name === "down";
    if (a === "fire" && name === "down") haunt(t);
  } else if (t.phase !== "aim") {
    // Już po wszystkim.
  } else if (name === "weapon") {
    if (HAUNT[a]) t.weapon = a;
  } else if (name === "target") {
    t.ghost.goal = [clamp(Math.round(a), 20, W - 20), clamp(Math.round(b), 20, t.s.water - 20)];
  }
}

export function stepGhost(t) {
  const { ghost, keys } = t;
  if (t.phase !== "aim") {
    ghost.gone += 1;
    return;
  }
  const side = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  const rise = (keys.aimDown ? 1 : 0) - (keys.aimUp ? 1 : 0);
  if (side || rise) ghost.goal = null;
  let [dx, dy] = [side * SPEED, rise * SPEED];
  if (ghost.goal) {
    dx = clamp(ghost.goal[0] - ghost.x, -SPEED * 1.6, SPEED * 1.6);
    dy = clamp(ghost.goal[1] - ghost.y, -SPEED * 1.6, SPEED * 1.6);
    if (!dx && !dy) ghost.goal = null;
  }
  if (dx) ghost.facing = dx > 0 ? 1 : -1;
  ghost.x = clamp(ghost.x + dx, 20, W - 20);
  ghost.y = clamp(ghost.y + dy, 20, t.s.water - 20);
}

function haunt(t) {
  if (t.phase !== "aim") return;
  const { ghost, s } = t;
  const { x, y } = ghost;
  const refuse = (text) => t.fx.push({ type: "text", x, y: y - 20, text, team: s.team }, { type: "sound", name: "miss" });
  if (t.weapon === "mina") {
    if (solid(t.mask, x, y + 5)) return refuse("Tu jest ziemia");
    if (s.bugs.some((b) => !b.dead && Math.abs(b.x - x) < KEEP_AWAY)) return refuse("Za blisko żuka");
    s.mines.push({ x: Math.round(x), y: Math.round(y), vy: 0 });
  } else if (t.weapon === "skrzynka") {
    if (solid(t.mask, x, y + 8) || solid(t.mask, x, y)) return refuse("Tu jest ziemia");
    s.crates.push({ x: Math.round(x), y: Math.round(y), gift: giftFor(s, false) });
  } else if (t.weapon === "wicher") {
    if (MAP[s.map]?.calm) return refuse("Tu nie wieje");
    s.gust = ghost.facing * GUST;
    t.fx.push({ type: "gust", x, y, dir: ghost.facing });
  }
  if (t.weapon !== "pas") {
    call(t, "zemsta");
    t.fx.push({ type: "sound", name: "ghost" });
  }
  t.phase = "settle";
}
