// Przedmioty na mapie Bitwy: beczki z paliwem, beczki z kwasem i trampoliny.
//
// Leżą między turami w s.props: { kind, x, y }. Beczka wybucha od wybuchu, strzału, ognia, rozjechania
// albo upadku z wysoka i odpala sąsiednie. Trampolina wybija każdego, kto na nią wejdzie albo spadnie.
// Liczymy jak w silniku: bez Math.sin, Math.random i zegara.

import { W, length, random, randomInt, round2 } from "./liczby.js";
import { R, activeBug, blast, call, controllable, flames, solid, spill } from "./silnik.js";

export const isBarrel = (prop) => prop.kind !== "trampolina";

const SET = ["paliwo", "paliwo", "paliwo", "paliwo", "kwas", "kwas", "trampolina", "trampolina", "trampolina"];
const FOOT = 8;            // tyle od środka przedmiotu do ziemi
const HARD_LANDING = 5;    // od tej prędkości beczka wybucha przy upadku
const SPRING_HEIGHT = 170; // na tyle pikseli wybija trampolina, na każdej mapie tak samo
const MAX_HOPS = 3;        // tyle razy odbija się żuk, którym nikt nie steruje; inaczej tura by się nie skończyła
const NEW_BARREL = 0.25;   // szansa na turę, że spadnie nowa beczka, gdy na mapie jest ich już mało
const FEW_BARRELS = 3;

// Wolne miejsce na ziemi, z dala od żuków i innych przedmiotów. flat: po obu stronach musi być równo.
function freeSpot(s, mask, flat) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const x = randomInt(s, 110, W - 110);
    let y = randomInt(s, 40, 600);
    if (solid(mask, x, y) || solid(mask, x, y - 12)) continue;
    while (y < s.water && !solid(mask, x, y + FOOT)) y++;
    if (y > s.water - 30) continue;
    if (flat && [-9, 9].some((d) => !solid(mask, x + d, y + FOOT + 5) || solid(mask, x + d, y + 1))) continue;
    if (s.bugs.some((b) => !b.dead && length(b.x - x, b.y - y) < 65)) continue;
    if (s.props.some((p) => length(p.x - x, p.y - y) < 45)) continue;
    return { x, y };
  }
  return null;
}

export function placeProps(s, mask) {
  s.props = [];
  for (const kind of SET) {
    const spot = freeSpot(s, mask, kind === "trampolina");
    if (spot) s.props.push({ kind, ...spot });
  }
}

// Między turami: gdy beczek zostało mało, czasem spada nowa na spadochronie.
export function supplyProps(s, mask) {
  if (s.props.filter(isBarrel).length >= FEW_BARRELS || random(s) >= NEW_BARREL) return;
  const spot = freeSpot(s, mask, false);
  if (!spot) return;
  while (spot.y > 20 && !solid(mask, spot.x, spot.y - 10)) spot.y -= 1;
  s.props.push({ kind: random(s) < 0.65 ? "paliwo" : "kwas", ...spot, chute: true });
}

export const snapshotProps = (props) => props.map((p) => ({ kind: p.kind, x: round2(p.x), y: round2(p.y), ...(p.chute ? { chute: true } : {}) }));

export const propsBusy = (t) => Boolean(t.s.props?.some((p) => p.fuse || p.vy));

// Beczka, w którą trafia coś lecącego przez (x, y).
export const barrelAt = (t, x, y) => t.s.props?.find((p) => isBarrel(p) && Math.abs(p.x - x) < 9 && Math.abs(p.y - y) < 11);

// Wybuch obok: beczka odpala się chwilę później, żeby było widać reakcję łańcuchową, a trampolina przepada.
export function shakeProps(t, x, y, radius) {
  if (!t.s.props?.length) return;
  for (const [i, p] of t.s.props.entries()) {
    if (isBarrel(p) && !p.fuse && length(p.x - x, p.y - y) < radius + 12) p.fuse = 9 + ((i * 5) % 11);
  }
  t.s.props = t.s.props.filter((p) => isBarrel(p) || length(p.x - x, p.y - y) >= radius);
}

// Co przy zetknięciu odpala beczkę i po ilu krokach.
const SPARKS = { flame: 24, roller: 1, harpoon: 1, boulder: 1, snow: 1, spike: 1 };

export function stepProps(t) {
  if (!t.s.props?.length) return;
  for (const p of t.s.props) {
    fall(t, p);
    if (!isBarrel(p)) {
      bounceOff(t, p);
      continue;
    }
    if (p.fuse) p.fuse -= 1;
    else {
      const spark = t.projectiles.find((o) => SPARKS[o.kind] && length(o.x - p.x, o.y - p.y) < (o.kind === "flame" ? 13 : 20));
      if (spark) p.fuse = SPARKS[spark.kind];
    }
  }
  const sunk = t.s.props.filter((p) => p.y > t.s.water);
  for (const p of sunk) t.fx.push({ type: "splash", x: p.x, y: t.s.water }, { type: "sound", name: "splash" });
  const blown = t.s.props.filter((p) => p.fuse === 0 && !sunk.includes(p));
  t.s.props = t.s.props.filter((p) => !sunk.includes(p) && !blown.includes(p));
  for (const p of blown) burst(t, p);
}

function burst(t, p) {
  t.tally.barrels += 1;
  t.fx.push({ type: "sound", name: "barrel" });
  if (p.kind === "paliwo") {
    blast(t, "barrel", p.x, p.y);
    flames(t, p.x, p.y - 4, 6);
  } else {
    blast(t, "vat", p.x, p.y);
    spill(t, p);
    for (const side of [-16, 16]) t.projectiles.push({ kind: "puddle", x: p.x + side, y: p.y, vx: 0, vy: 0, life: 120, fuse: 0, age: 0 });
  }
  if (t.tally.barrels === 3) call(t, "lancuch");
}

function fall(t, p) {
  if (p.chute) {
    if (solid(t.mask, p.x, p.y + FOOT)) p.chute = false;
    else p.y += 1;
    return;
  }
  const resting = solid(t.mask, p.x, p.y + FOOT);
  if (resting && !(p.vy < 0)) {
    if (p.vy > HARD_LANDING && isBarrel(p)) p.fuse = 1;
    else if (p.vy > 2) t.fx.push({ type: "sound", name: "clank" });
    p.vy = 0;
    p.vx = 0;
    return;
  }
  p.vy = Math.min(9, (p.vy ?? 0) + t.gravity);
  const steps = Math.ceil(Math.abs(p.vy)) || 1;
  for (let i = 0; i < steps; i++) {
    const y = p.y + p.vy / steps;
    if (p.vy > 0 && solid(t.mask, p.x, y + FOOT - 1)) break;
    if (p.vy < 0 && solid(t.mask, p.x, y - 9)) {
      p.vy = 0;
      break;
    }
    p.y = y;
  }
  if (p.vx && !solid(t.mask, p.x + p.vx, p.y)) p.x += p.vx;
}

// Żuki i granaty na trampolinie.
function bounceOff(t, spring) {
  const on = (o, reach) => Math.abs(o.x - spring.x) < reach && Math.abs(o.y - spring.y) < 9;
  const lift = Math.sqrt(2 * t.gravity * SPRING_HEIGHT);
  for (const bug of t.s.bugs) {
    if (bug.dead || bug.held || !on(bug, 11)) continue;
    const mine = bug === activeBug(t) && controllable(t);
    if (mine && (t.rope || t.jetOn || t.torch)) continue;
    const walking = mine && (t.keys.left || t.keys.right || t.run);
    if (bug.moving ? bug.vy < 1 : !walking) continue;
    if (!mine) {
      if (bug.hops >= MAX_HOPS) continue;
      bug.hops = (bug.hops ?? 0) + 1;
    }
    bug.vx = bug.moving ? Math.max(-4, Math.min(4, bug.vx)) : bug.facing * 1.9;
    bug.vy = -lift;
    bug.moving = true;
    bug.peak = 0;
    bug.soft = true; // pierwsze lądowanie po trampolinie nie boli
    bug.y = Math.min(bug.y, spring.y - R + 7);
    boing(t, spring);
  }
  for (const p of t.projectiles) {
    if (!["grenade", "cone"].includes(p.kind) || p.vy < 1 || !on(p, 11)) continue;
    p.vy = -lift;
    boing(t, spring);
  }
}

const boing = (t, spring) => t.fx.push({ type: "spring", x: spring.x, y: spring.y }, { type: "sound", name: "boing" });
