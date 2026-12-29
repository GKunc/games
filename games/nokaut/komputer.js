// Gracz komputerowy. Widzi to samo co człowiek i wciska te same przyciski, tylko z opóźnieniem: im niższy
// poziom, tym później zauważa cios, rzadziej się broni i krócej ciągnie serie.

import { FIGHTER } from "./postacie.js";
import { KEY, gap, canFury, total } from "./silnik.js";

export const LEVELS = [
  { id: "latwy", name: "Łatwy", skill: 0.12 },
  { id: "sredni", name: "Średni", skill: 0.45 },
  { id: "trudny", name: "Trudny", skill: 0.85 },
];

const mix = (a, b, k) => a + (b - a) * k;

export function createBot(side, skill, random = Math.random) {
  const habits = {
    react: Math.round(mix(26, 12, skill)),    // po ilu krokach zauważa cios
    guard: mix(0.25, 0.8, skill),             // jak często się wtedy zasłania
    guardLow: mix(0.12, 0.6, skill),          // i czy pozna niski cios
    step: mix(0.03, 0.16, skill),             // albo schodzi w bok
    punish: mix(0.1, 0.85, skill),            // oddaje, gdy przeciwnik się odsłoni
    juggle: mix(0.12, 0.95, skill),           // dobija w powietrzu
    string: mix(0.3, 0.85, skill),            // ciągnie serię dalej
    escape: mix(0.08, 0.55, skill),           // wyrywa się z rzutu
    think: mix(46, 15, skill),                // co ile kroków podejmuje decyzję
    attack: mix(0.4, 0.68, skill),            // jak chętnie atakuje z bliska
  };
  const fwd = side === 0 ? KEY.right : KEY.left;
  const back = side === 0 ? KEY.left : KEY.right;
  const chance = (p) => random() < p;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const DIR = { f: fwd, b: back, d: KEY.down, u: KEY.up };

  let plan = null;       // { kind: "keys", list: [[maska, kroki], ...] } albo { kind: "move", tokens, i, held }
  let nextThought = 20;
  let seen = null;       // cios przeciwnika, na który już zareagował
  let answer = 0;        // i co wtedy trzyma
  let grabbedAt = -1;
  let wokenAt = -1;
  let kinds = null;
  let wary = false;      // czeka z gardą

  function learn(id) {
    if (kinds?.id === id) return kinds;
    const list = FIGHTER[id].list.filter((mv) => !mv.hidden && !/^(j|ss|ff)\+/.test(mv.input) && mv.level !== "parry" && mv.input !== "furia");
    const roots = list.filter((mv) => !mv.input.includes(" "));
    kinds = {
      id,
      strings: list.filter((mv) => mv.input.includes(" ") && !mv.next),
      quick: roots.filter((mv) => mv.start <= 15 && mv.level !== "low" && mv.level !== "throw"),
      power: roots.filter((mv) => mv.start > 15 && mv.level !== "low" && !mv.far),
      low: roots.filter((mv) => mv.level === "low"),
      launch: roots.filter((mv) => mv.pop?.[0] > 0.08),
      far: roots.filter((mv) => mv.far),
      rush: FIGHTER[id].list.filter((mv) => mv.input.startsWith("ff+")),
    };
    return kinds;
  }

  const keys = (...list) => (plan = { kind: "keys", list });
  const strike = (input) => (plan = { kind: "move", tokens: input.split(" "), i: 0, held: 0, age: 0 });
  const toMask = (token) => {
    if (token === "rzut" || token === "furia") return KEY[token];
    const [dir, key] = token.includes("+") ? token.split("+") : ["", token];
    return KEY[key] | (DIR[dir] ?? 0);
  };

  function follow(m, f) {
    if (plan.kind === "keys") {
      const now = plan.list[0];
      if (--now[1] <= 0) plan.list.shift();
      if (!plan.list.length) plan = null;
      return now[0];
    }
    plan.age += 1;
    if (plan.held > 0) {
      plan.held -= 1;
      return toMask(plan.tokens[plan.i - 1]);
    }
    if (plan.i >= plan.tokens.length || plan.age > 90 || ["hit", "air", "grabbed", "down"].includes(f.state)) {
      plan = null;
      return 0;
    }
    const ready = plan.i === 0 || (f.state === "attack" && f.move.input === plan.tokens.slice(0, plan.i).join(" ") && f.t > 4);
    if (!ready) return 0;
    if (plan.i > 0 && !chance(habits.string)) {
      plan = null;
      return 0;
    }
    plan.i += 1;
    plan.held = 2;
    return toMask(plan.tokens[plan.i - 1]);
  }

  // Cios, który właśnie leci w moją stronę, zauważony z opóźnieniem.
  function defend(m, f, o, d) {
    const coming = o.state === "attack" && o.move.level !== "parry" && o.t < o.move.start + o.move.active;
    if (!coming || d > o.move.reach + o.move.adv + 0.35) {
      if (o.state !== "attack") seen = null;
      return null;
    }
    const inString = o.move.input.includes(" ") && f.state === "block";
    if (o.t < (inString ? habits.react * 0.6 : habits.react)) return null;
    if (seen !== o.move) {
      seen = o.move;
      const low = o.move.level === "low";
      if (chance(low ? habits.guardLow : habits.guard)) answer = low ? KEY.down : o.move.level === "throw" ? KEY.down : back;
      else if (o.move.width < 0.6 && chance(habits.step)) answer = "step";
      else answer = 0;
      if (answer === "step") {
        keys([chance(0.5) ? KEY.up : KEY.down, 3], [0, 12]);
        answer = 0;
      }
    }
    return answer || null;
  }

  function attackPlan(f, o) {
    const k = learn(f.id);
    const roll = random();
    if (o.state === "crouch") return strike(pick(roll < 0.5 ? k.launch : k.power).input);
    const turtle = o.state === "block" || o.back;
    if (roll < (turtle ? 0.24 : 0.1)) return strike("rzut");
    if (roll < (turtle ? 0.52 : 0.3)) return strike(pick(k.low).input);
    if (roll < 0.68) return strike(pick(k.strings).input);
    if (roll < 0.84) return strike(pick(k.quick).input);
    if (roll < 0.95) return strike(pick(k.power).input);
    return strike(pick(k.launch).input);
  }

  function decide(m, f, o, d) {
    const k = learn(f.id);
    if (canFury(f) && d < 1.7 && o.state !== "down" && chance(0.35)) return strike("furia");
    if (o.state === "down" || o.state === "rise") {
      if (d < 1.3 && o.state === "down" && o.floorHits < 1 && chance(habits.punish * 0.5)) return strike(pick(k.low).input);
      if (d > 1.7) return keys([fwd, 14]);
      return keys(chance(0.5) ? [back, 16] : [0, 12]);
    }
    if (d > 2.5) {
      if (k.far.length && d < 3.2 && chance(0.3)) return strike(pick(k.far).input);
      return chance(0.45) ? keys([fwd, 3], [0, 3], [fwd, 12]) : keys([fwd, 26]);
    }
    if (d > 1.45) {
      const roll = random();
      if (roll < 0.36) return keys([fwd, 14]);
      if (roll < 0.36 + 0.14 * habits.attack && k.rush.length) {
        const rush = pick(k.rush).input.split("+")[1];
        return keys([fwd, 3], [0, 3], [fwd, 6], [fwd | KEY[rush], 3], [0, 10]);
      }
      const reaching = [...k.power, ...k.quick, ...k.far].filter((mv) => mv.reach + mv.adv > d);
      if (roll < 0.62) return reaching.length ? strike(pick(reaching).input) : keys([fwd, 16]);
      if (roll < 0.74) return keys([chance(0.5) ? KEY.up : KEY.down, 4], [0, 14]);
      if (roll < 0.8) return keys([back, 12]);
      return keys([fwd, 10]);
    }
    if (chance(habits.attack)) return attackPlan(f, o);
    const roll = random();
    if (roll < 0.55) return keys([back, 14 + Math.floor(random() * 14)]);
    if (roll < 0.7) return keys([KEY.down, 14]);
    if (roll < 0.85) return keys([chance(0.5) ? KEY.up : KEY.down, 4], [0, 14]);
    return keys([back, 3], [0, 3], [back, 3], [0, 14]);
  }

  // Zwraca maskę przycisków trzymanych w tym kroku.
  return function think(m) {
    if (m.phase !== "fight") {
      plan = null;
      return 0;
    }
    const f = m.f[side];
    const o = m.f[1 - side];
    const d = gap(m);

    if (f.state === "grabbed") {
      if (grabbedAt < 0) grabbedAt = chance(habits.escape) ? 6 + Math.floor(random() * 6) : 999;
      return f.t === grabbedAt ? KEY.LP : 0;
    }
    grabbedAt = -1;
    if (f.state === "down") {
      if (wokenAt < 0) wokenAt = 24 + Math.floor(random() * 30);
      if (f.t < wokenAt) return 0;
      return pick([KEY.up, KEY.down, back, back, KEY.LN]);
    }
    wokenAt = -1;

    const busy = ["hit", "air", "wall", "rise", "grab"].includes(f.state);
    if (busy) {
      plan = null;
      return f.state === "hit" || f.state === "rise" ? (chance(habits.guard) ? back : 0) : 0;
    }
    if (plan?.kind !== "move") {
      const guard = defend(m, f, o, d);
      if (guard) {
        plan = null;
        return guard;
      }
    }
    if (plan) return follow(m, f);
    if (f.state === "attack") return 0;
    if (f.state === "block") return seen?.level === "low" ? KEY.down : back;

    if (o.state === "air" && o.y < 1.15 && d < 1.5) {
      if (o.vy > 0.02) return d > 1 ? fwd : 0;
      if (o.airHits < 4 && o.y > 0.25 && nextThought !== -1) {
        nextThought = -1; // jedna próba na podbicie
        if (chance(habits.juggle)) {
          strike(pick(FIGHTER[f.id].combo));
          return follow(m, f);
        }
      }
      return 0;
    }
    if (nextThought === -1) nextThought = 8;
    const open = o.state === "attack" && o.t > o.move.start + o.move.active && total(o.move) - o.t > 9;
    if (open && d < 1.35) {
      if (chance(habits.punish / 4)) {
        strike(pick([...learn(f.id).launch, ...learn(f.id).strings, ...learn(f.id).quick]).input);
        return follow(m, f);
      }
    }
    // Czekając w zasięgu, czasem trzyma gardę na zapas, bo na szybkie ciosy nie da się zareagować.
    if (--nextThought > 0) return wary && d < 1.9 && o.state !== "down" ? back : 0;
    wary = chance(habits.guard * 0.7);
    nextThought = Math.round(habits.think * (0.5 + random()));
    decide(m, f, o, d);
    return plan ? follow(m, f) : 0;
  };
}
