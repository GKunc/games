// Scena walki na płótnie: pomost nad fosą, dwaj rycerze, odcięte kawałki, krew, kamera i napisy.
//
//   const scene = createScene();
//   scene.load({ lo, hi, turn, fighters }, "krokodyle");       // stan bez animacji
//   scene.play(last, { onBeat(beat), onLanded(beat), onDone() }); // odtwarza turę z zasady.js: początek ruchu, po ciosie, koniec
//   scene.update(sekundy); scene.draw(ctx, szerokość, wysokość, zasłoniętyDół);
//
// Zasad tu nie ma: scena tylko pokazuje przebieg tury policzony przez gospodarza.
// Świat: deska ma PLANK jednostek, wierzch pomostu to y = 0, y rośnie w dół.

import { MOVES, PLANKS, SEATS, armsOf, crumblesAfter, legsOf, other } from "./zasady.js";
import { BLOOD, BLOOD_DARK, INK, PIECE_RADIUS, TEAM, drawKnight, drawPiece, hipHeight, skeleton } from "./rycerz.js";
import { HIT, IDLE, THROW_HIT, idlePose, poseFor } from "./ruchy.js";
import { WORDS, say } from "./teksty.js";
import { play as sound } from "./dzwieki.js";

const PLANK = 80;
const SURFACE = 170;    // lustro wody albo lawy
const BEAT = 1.25;      // sekund na jeden ruch
const GRAVITY = 1500;
const MAX_DROPS = 420;
const MAX_STAINS = 260;
const TAU = Math.PI * 2;
const FONT = '"Bricolage Grotesque", system-ui, sans-serif';

const FACING = { a: 1, b: -1 };
const X = (pos) => (pos - (PLANKS - 1) / 2) * PLANK;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const random = (from, to) => from + Math.random() * (to - from);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
// Stałe „losowe” liczby dla tła, żeby nie drgało między klatkami.
const fixed = (n) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

const LOOK = {
  krokodyle: { sky: ["#3A2E86", "#C9688A", "#FFB27A"], hill: "#6A4A8E", wall: "#6C6399", brick: "#5C5389", pit: "#174F4A", pitDeep: "#0C2F35", front: "#2C8C72", shine: "#7FE0B8" },
  kolce: { sky: ["#14194F", "#33499C", "#7C9BE8"], hill: "#2B3A80", wall: "#59639E", brick: "#4B548C", pit: "#2A2350", pitDeep: "#17122F", front: "#3B3268", shine: "#9AA3D8" },
  lawa: { sky: ["#1E0B33", "#7A1F3D", "#F06A3A"], hill: "#4A1838", wall: "#6B3A5C", brick: "#5A2E4F", pit: "#B32A1C", pitDeep: "#5E1016", front: "#FF7A2E", shine: "#FFD65C" },
};

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

export function createScene() {
  let arena = "krokodyle";
  let look = LOOK[arena];
  let clock = 0;          // zegar sceny, zwalnia w zwolnionym tempie
  let slowUntil = 0;      // prawdziwy czas, do którego trwa zwolnienie
  let real = 0;
  let freeze = 0;         // krótkie zatrzymanie po mocnym ciosie
  let shake = 0;
  let excite = 0;         // jak bardzo szaleje widownia
  let lo = 0;
  let hi = PLANKS - 1;
  let warn = false;       // skrajne deski zaraz odpadną
  let timers = [];
  let drops = [];
  let stains = [];
  let pieces = [];
  let words = [];
  let puffs = [];         // iskry, gwiazdki, plusk, bąble, ogień
  let jump = null;        // wyskakujący krokodyl
  let flying = null;      // rzucona kończyna w locie
  let running = false;
  let path = null;        // zaplanowane kroki: { seat, stops }
  const camera = { x: 0, scale: 0.6, drop: 0, ready: false };
  const F = {};

  // ---------- Stan rycerzy na ekranie ----------

  function makeFighter(seat, f) {
    return {
      seat,
      k: { seat, parts: { ...f.parts }, helmet: f.helmet, plate: f.plate, cut: null },
      x: X(f.pos), y: 0, vy: 0,
      state: f.dead ? "gone" : "stand", // stand | fall | impaled | sink | gone
      move: null, start: 0, from: X(f.pos), to: X(f.pos), lunge: 0,
      slide: null, whirl: null, topple: null,
      hitAt: -9, hipNow: null, headless: false, spin: 0,
      dizzy: f.stun, mood: null, moodUntil: 0,
      soak: 0, bloody: 0, bleeding: [], bubble: null, cheer: false, hold: null,
    };
  }

  function load(bout, nextArena) {
    arena = nextArena;
    look = LOOK[arena];
    lo = bout.lo;
    hi = bout.hi;
    warn = crumblesAfter(bout.turn);
    timers = [];
    drops = [];
    stains = [];
    pieces = [];
    words = [];
    puffs = [];
    jump = flying = path = null;
    running = false;
    for (const seat of SEATS) F[seat] = makeFighter(seat, bout.fighters[seat]);
  }

  const at = (delay, run) => timers.push({ time: clock + delay, run });
  const body = (f) => ({ arms: armsOf(f.k), legs: legsOf(f.k) });

  function poseOf(f) {
    let pose;
    const legs = legsOf(f.k);
    if (f.state === "fall") {
      const s = Math.sin(clock * 22);
      pose = { ...IDLE, su: 150 + s * 30, sf: 170 + s * 30, sw: 120 + s * 60, hu: 150 - s * 30, hf: 170 - s * 30, ft: 40 + s * 35, fs: 10 + s * 30, bt: -30 - s * 35, bs: -40 - s * 20, spin: f.spin };
    } else if (f.state === "impaled") {
      pose = { ...IDLE, su: 175, sf: 185, sw: 150, hu: 160, hf: 172, ft: -20, fs: -10, bt: 10, bs: 20, spin: f.spin, lean: -12, head: -30 };
    } else if (f.state === "sink") {
      pose = { ...IDLE, su: 176, sf: 180, sw: 180, hu: 176, hf: 180, lean: 0 };
    } else if (f.headless || f.k.cut) {
      // Kurczak bez głowy: chwilę biega, zanim się przewróci.
      const s = f.topple ? 0 : Math.sin(clock * 17);
      pose = { ...IDLE, su: 70 + s * 50, sf: 100 + s * 60, sw: 120 + s * 40, hu: 70 - s * 50, hf: 100 - s * 60, ft: 10 + s * 38, fs: -8 - Math.max(0, -s) * 44, bt: -8 - s * 38, bs: -20 - Math.max(0, s) * 44, lean: 4 + s * 6, y: -Math.abs(s) * 6 };
    } else if (f.cheer) {
      const s = Math.abs(Math.sin(clock * 7));
      pose = { ...IDLE, su: 160, sf: 176, sw: 180 + Math.sin(clock * 14) * 20, hu: 150, hf: 170, y: -s * (legs ? 26 : 12), ft: 16 + s * 12, bt: -15 - s * 12, lean: -4, head: -8 };
    } else if (f.move) {
      const t = (clock - f.start) / BEAT;
      pose = t >= 1 ? idlePose(clock, legs) : poseFor(f.move, t, body(f), f.lunge, clock);
    } else {
      pose = f.dizzy ? poseFor("stun", 0, body(f), 0, clock) : idlePose(clock + (f.seat === "b" ? 1.3 : 0), legs);
    }
    if (f.state === "stand") {
      const hurt = Math.max(0, 1 - (clock - f.hitAt) / 0.4);
      if (hurt > 0) {
        pose.lean -= 24 * hurt * hurt;
        pose.head -= 20 * hurt * hurt;
        pose.x -= 12 * hurt * hurt;
      }
      if (f.whirl !== null) {
        const t = (clock - f.whirl) / 0.5;
        if (t < 1) {
          pose.spin += 360 * smooth(t);
          pose.y -= 46 * Math.sin(t * Math.PI);
        } else f.whirl = null;
      }
      if (f.topple !== null) pose.topple = -90 * Math.min(1, ((clock - f.topple) / 0.38) ** 2);
    }
    return pose;
  }

  const world = (f, [x, y]) => [f.x + FACING[f.seat] * x, f.y + y];

  function jointsOf(f) {
    const pose = poseOf(f);
    return skeleton(f.k.parts, pose, f.hipNow ?? undefined).points;
  }

  // ---------- Krew ----------

  function spurt(x, y, count, { angle = -Math.PI / 2, spread = 1.2, speed = 420, size = 1 } = {}) {
    for (let i = 0; i < count && drops.length < MAX_DROPS; i++) {
      const a = angle + random(-spread, spread);
      const v = speed * random(0.25, 1);
      drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: random(1.6, 4.6) * size, dark: Math.random() < 0.3 });
    }
  }

  function stain(x, r) {
    if (!onDeck(x)) return;
    stains.push({ x, y: random(-5, 11), rx: r * random(1.4, 2.6), ry: r * random(0.5, 0.8), drip: Math.random() < 0.22 ? random(6, 20) : 0, dark: Math.random() < 0.4 });
    if (stains.length > MAX_STAINS) stains.shift();
  }

  const onDeck = (x) => x > X(lo) - PLANK / 2 && x < X(hi) + PLANK / 2;

  function bleed(f, dt) {
    if (f.state === "gone" || f.state === "sink" || f.y > SURFACE - 30) return;
    const points = f.bleeding.length ? jointsOf(f) : null;
    for (const wound of f.bleeding) {
      const age = clock - wound.since;
      // Najpierw fontanna w rytmie serca, potem już tylko kapie.
      const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(clock * 9)) ** 2;
      const flow = wound.power * (age < wound.lasts ? pulse * (1 - (0.75 * age) / wound.lasts) : 0.03);
      wound.debt += flow * 110 * dt;
      const [x, y] = world(f, points[wound.at]);
      while (wound.debt >= 1) {
        wound.debt -= 1;
        const strong = age < wound.lasts;
        spurt(x, y, 1, { angle: wound.up ? -Math.PI / 2 : Math.PI / 2 - FACING[f.seat] * wound.side * 1.1, spread: wound.up ? 0.22 : 0.5, speed: strong ? (wound.up ? 720 : 330) : 40, size: wound.up ? 1.15 : 0.9 });
      }
    }
  }

  function openWound(f, at, { power = 1, lasts = 1.6, up = false, side = 1 } = {}) {
    f.bleeding.push({ at, power, lasts, up, side, since: clock, debt: 0 });
  }

  // ---------- Kawałki ----------

  function toss(type, seat, x, y, vx, vy, extra = {}) {
    const piece = { type, seat, x, y, vx, vy, rot: random(-0.4, 0.4), vr: random(5, 11) * Math.sign(vx || 1), floor: random(-3, 8), rest: false, ...extra };
    pieces.push(piece);
    return piece;
  }

  function sever(f, part) {
    const points = jointsOf(f);
    const isArm = part === "sword" || part === "shield";
    const [x, y] = world(f, points[part]);
    const away = -FACING[f.seat];
    const kind = f.k.parts[part];
    const hadBoth = armsOf(f.k) === 2;
    f.k.parts[part] = null;
    toss(isArm ? "arm" : "leg", f.seat, x, y + 20, away * random(40, 190), random(-620, -440), { kind });
    if (isArm) {
      const [hx, hy] = world(f, points.handShield);
      const [sx, sy] = world(f, points.handSword);
      if (hadBoth) toss("shield", f.seat, hx, hy, away * random(-60, 90), -260);
      else toss("sword", f.seat, part === "sword" ? sx : hx, part === "sword" ? sy : hy, away * random(-120, 60), -420);
    }
    spurt(x, y, 34, { angle: isArm ? -Math.PI / 2 + away * 0.5 : -Math.PI / 2 + away * 0.9, spread: 0.9, speed: 520 });
    openWound(f, part, { side: isArm ? 1 : 0.4, power: isArm ? 1 : 0.8 });
    f.soak = Math.min(8, f.soak + 1.6);
  }

  function dropArmor(f, what) {
    const points = jointsOf(f);
    const [x, y] = world(f, what === "helmet" ? points.head : points.neck);
    f.k[what] = false;
    toss(what, f.seat, x, y, -FACING[f.seat] * random(80, 200), random(-560, -420));
  }

  // ---------- Napisy, iskry, dymki ----------

  function shout(key, x, y, number, big = false) {
    const list = WORDS[key];
    words.push({ text: list[number % list.length], x, y, born: real, life: big ? 1.5 : 0.85, big, tilt: random(-0.16, 0.16) });
  }

  function speak(f, key, number, piece = null) {
    f.bubble = { text: say(key, number), until: real + 2.1, born: real, piece };
  }

  function sparks(x, y, count, colors, speed = 380) {
    for (let i = 0; i < count; i++) {
      const a = random(0, TAU);
      puffs.push({ type: "spark", x, y, vx: Math.cos(a) * speed * random(0.3, 1), vy: Math.sin(a) * speed * random(0.3, 1), life: random(0.2, 0.45), age: 0, color: pick(colors), size: random(6, 14) });
    }
  }

  function splash(x, count = 26, color = look.shine) {
    for (let i = 0; i < count; i++) {
      puffs.push({ type: "drop", x: x + random(-24, 24), y: SURFACE, vx: random(-170, 170), vy: random(-560, -160), life: 1.4, age: 0, color, size: random(3, 7) });
    }
  }

  function jolt(amount, stop = 0.06) {
    if (!calm.matches) shake = Math.max(shake, amount);
    freeze = Math.max(freeze, stop);
  }

  const slowMotion = (seconds) => {
    if (!calm.matches) slowUntil = real + seconds;
  };

  const setMood = (f, mood, seconds) => {
    f.mood = mood;
    f.moodUntil = clock + seconds;
  };

  // ---------- Przebieg tury ----------

  function playTurn(last, { onBeat, onLanded, onDone }) {
    path = null;
    running = true;
    timers = [];
    lo = last.before.lo;
    hi = last.before.hi;
    for (const seat of SEATS) F[seat].bubble = null;
    const finish = () => {
      running = false;
      onDone();
    };
    const next = (i) => {
      if (i < last.beats.length) return runBeat(last, i, () => next(i + 1), onBeat, onLanded);
      if (last.crumble) return runCrumble(last, finish);
      finish();
    };
    next(0);
  }

  function runBeat(last, i, then, onBeat, onLanded) {
    const beat = last.beats[i];
    const number = last.no * 31 + i * 7;
    const gap = Math.abs(X(beat.to.b) - X(beat.to.a));
    onBeat(beat);
    // Opis dopiero po ciosie, żeby nie zdradzał wyniku.
    at(BEAT * 0.66, () => onLanded(beat));

    for (const seat of SEATS) {
      const f = F[seat];
      const did = beat.did[seat];
      f.dizzy = did === "stun";
      f.move = beat.bump && did === "fwd" ? "bump" : did;
      f.start = clock;
      f.from = f.x;
      f.to = X(beat.to[seat]);
      f.slide = null;
      f.lunge = { kick: clamp(gap - 76, -8, 40), butt: clamp(gap - 80, -6, 44), bite: clamp(gap - 46, 0, 44), bump: 16 }[f.move] ?? clamp(gap - 108, -26, 54);
      if (did === "stun") speak(f, "stun", number + (seat === "b" ? 3 : 0));
      if (did === "flail") {
        speak(f, "flail", number + (seat === "b" ? 3 : 0));
        setMood(f, "shock", 1);
      } else if (MOVES[did]?.zone) setMood(f, "angry", BEAT * 0.6);
      if (["high", "mid", "low"].includes(did)) at(BEAT * 0.3, () => sound("swing"));
      if (did === "jump") {
        at(BEAT * 0.14, () => sound("jump"));
        at(BEAT * 0.7, () => sound("land"));
      }
      if ((did === "fwd" || did === "back") && f.move !== "bump") [0.1, 0.26, 0.4].forEach((t) => at(BEAT * t, () => sound("step")));
      if (did === "throw") pickUp(f);
      if (beat.to[seat] < last.before.lo || beat.to[seat] > last.before.hi) at(BEAT * 0.36, () => tumble(f, -FACING[seat], number));
    }
    if (beat.bump) {
      at(BEAT * 0.3, () => {
        const x = (F.a.x + F.b.x) / 2;
        shout("bump", x, -190, i);
        sound("bump");
        jolt(4, 0.03);
        speak(beat.did.a === "fwd" ? F.a : F.b, "bump", number);
      });
    }
    for (const hit of beat.hits) at(BEAT * (hit.move === "throw" ? THROW_HIT : HIT), () => land(hit, beat, number));

    const dead = beat.after.a.dead || beat.after.b.dead;
    const cut = beat.hits.some((hit) => hit.result === "hit");
    const pushed = beat.hits.some((hit) => hit.result === "push");
    at(BEAT + (dead ? 3 : cut ? 0.45 : pushed ? 0.2 : 0), () => {
      for (const seat of SEATS) settle(F[seat], beat.after[seat]);
      then();
    });
  }

  // Po ruchu ekran zgadza się dokładnie z tym, co policzył gospodarz.
  function settle(f, after) {
    f.move = null;
    f.dizzy = after.stun;
    if (after.dead) return;
    f.x = X(after.pos);
    f.k = { ...f.k, parts: { ...after.parts }, helmet: after.helmet, plate: after.plate };
  }

  function land(hit, beat, number) {
    const attacker = F[hit.by];
    const target = F[other(hit.by)];
    const forward = FACING[hit.by];
    const salt = number + (hit.by === "a" ? 0 : 2);
    const points = jointsOf(target);
    const height = { high: -150, butt: -150, throw: -150, mid: -112, kick: -90, low: -42, bite: -30 }[hit.move] + (legsOf(target.k) ? 0 : 52);
    const spot = [target.x - forward * 14, Math.min(-22, height) + (target.move === "jump" ? -70 : 0)];
    const above = target.y - (legsOf(target.k) ? 226 : 172);
    // Napis za plecami trafionego, żeby nie zasłaniał rany.
    const label = [target.x + forward * 56, spot[1] - 26];
    if (hit.move === "throw") releaseThrown(hit.result !== "miss", forward);

    switch (hit.result) {
      case "miss":
        if (attacker.state !== "stand" || attacker.headless) break;
        if (beat.hits.length === 1 || Math.random() < 0.5) shout("miss", attacker.x + forward * 90, -150, salt);
        if (!attacker.bubble && salt % 3 === 0) speak(attacker, "miss", salt);
        break;
      case "block":
        shout("block", ...label, salt);
        sparks(...spot, 16, ["#FFC93C", "#FFF4D6", "#FFFFFF"]);
        sound("block");
        jolt(7);
        excite = Math.max(excite, 0.5);
        speak(target, "block", salt);
        if (hit.stun) {
          attacker.hitAt = clock;
          daze(attacker);
        }
        break;
      case "dodge":
        shout("dodge", target.x, above - 60, salt);
        sound("boing");
        speak(target, "dodge", salt);
        attacker.whirl = clock;
        if (hit.stun) daze(attacker);
        break;
      case "over":
        shout("over", target.x, -190, salt);
        speak(target, "over", salt);
        attacker.whirl = clock;
        break;
      case "push": {
        shout("push", ...label, salt);
        sparks(...spot, 10, ["#FFF4D6", "#FFC93C"]);
        sound("kick");
        jolt(12, 0.09);
        excite = 1;
        setMood(target, "shock", 1);
        target.hitAt = clock;
        const pos = beat.after[target.seat].pos;
        const falls = beat.after[target.seat].dead === "pit";
        target.slide = { start: clock, from: target.x, to: X(pos), high: 46 };
        target.move = null;
        if (falls) at(0.3, () => tumble(target, forward, salt));
        else {
          speak(target, "push", salt);
          at(0.42, () => sound("land"));
        }
        break;
      }
      case "bonk":
        shout("bonk", ...label, salt);
        sound("slap");
        jolt(6);
        spurt(spot[0], spot[1], 14, { speed: 300 });
        target.hitAt = clock;
        target.soak = Math.min(8, target.soak + 1);
        if (hit.part) {
          dropArmor(target, "helmet");
          sound("helmet");
        }
        daze(target);
        speak(target, "bonk", salt);
        excite = Math.max(excite, 0.8);
        break;
      case "hit":
        wound(hit, attacker, target, points, spot, label, salt, forward);
        break;
    }
  }

  function daze(f) {
    f.dizzy = true;
    setMood(f, "dizzy", 9);
    sound("stars");
  }

  function wound(hit, attacker, target, points, spot, label, salt, forward) {
    const { part } = hit;
    target.hitAt = clock;
    setMood(target, "shock", 1.1);
    excite = 1;
    if (hit.move === "bite") sound("bite");
    if (part === "helmet" || part === "plate") {
      dropArmor(target, part);
      sparks(...spot, 14, ["#FFFFFF", "#B9BDD1", "#FFC93C"]);
      sound(part);
      jolt(8, 0.07);
      shout(part, ...label, salt);
      speak(target, part, salt);
      return;
    }
    attacker.bloody = 1;
    attacker.soak = Math.min(8, attacker.soak + 1.1);

    if (part === "head") {
      const [x, y] = world(target, points.head);
      // Głowa spada między rycerzy, pod nogi zwycięzcy, bo ciało przewraca się w drugą stronę.
      const piece = toss("head", target.seat, x, y, -forward * clamp(Math.abs(target.x - attacker.x) * 0.34, 20, 70), -860, { kind: target.k.parts.head, floor: 2 });
      piece.vr = -forward * 7;
      target.headless = true;
      openWound(target, "neck", { power: 1.9, lasts: 3.4, up: true });
      spurt(x, y + 20, 60, { spread: 0.8, speed: 760, size: 1.2 });
      sound("behead");
      shout("head", x, 78, salt, true);
      speak(target, "head", salt, piece);
      jolt(16, 0.14);
      slowMotion(1.1);
      collapse(target, 1.45);
      return;
    }
    if (part === "half") {
      const [x, y] = world(target, points.hip);
      const top = { ...target.k, cut: "lower", parts: { ...target.k.parts } };
      const pose = { ...IDLE, su: 120, sf: 150, hu: 120, hf: 150, lean: 0 };
      const piece = toss("plank", target.seat, x, y - 20, forward * 95, -640, {
        floor: -6,
        paint: (ctx) => {
          ctx.translate(0, 34);
          drawKnight(ctx, top, pose, { mood: "shock", mouth: 0.8, soak: 5, bloody: 0, time: clock }, 0);
        },
        radius: 26,
      });
      piece.vr = -forward * 5;
      target.k.cut = "upper";
      openWound(target, "hip", { power: 1.8, lasts: 3, up: true });
      spurt(x, y, 70, { spread: 1.3, speed: 640, size: 1.2 });
      sound("behead");
      shout("half", x, 78, salt, true);
      speak(target, "half", salt, piece);
      jolt(16, 0.14);
      slowMotion(1.1);
      collapse(target, 1.3);
      return;
    }

    sever(target, part);
    sound("chop");
    sound("scream");
    jolt(11, 0.09);
    shout(hit.move === "bite" ? "bite" : part === "sword" || part === "shield" ? "arm" : "leg", ...label, salt);
    if (part === "sword" || part === "shield") speak(target, armsOf(target.k) ? "arm" : "lastArm", salt);
    else speak(target, legsOf(target.k) ? "leg" : "lastLeg", salt);
    if (hit.move === "bite") speak(attacker, "bite", salt);
  }

  // Ciało przewraca się po chwili, a zwycięzca zaczyna się cieszyć.
  function collapse(f, delay) {
    at(delay, () => {
      if (f.state !== "stand") return;
      f.topple = clock;
      at(0.36, () => {
        sound("thud");
        jolt(6, 0);
        for (let i = 0; i < 16; i++) stain(f.x - FACING[f.seat] * random(0, 120), random(3, 8));
      });
    });
    at(0.9, () => triumph(other(f.seat)));
  }

  function triumph(seat) {
    const f = F[seat];
    if (f.state !== "stand" || f.headless || f.k.cut) return;
    f.cheer = true;
    f.dizzy = false;
    setMood(f, "smug", 9);
    excite = 1;
    sound("crowd");
  }

  // ---------- Rzut kończyną ----------

  function pickUp(f) {
    at(BEAT * 0.14, () => {
      if (f.state !== "stand") return;
      const mine = pieces.filter((p) => p.seat === f.seat && (p.type === "arm" || p.type === "leg") && !p.used);
      const nearest = mine.sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      const held = nearest ? { type: nearest.type, kind: nearest.kind, seat: f.seat } : { type: "arm", kind: "own", seat: f.seat };
      pieces = pieces.filter((p) => p !== nearest);
      f.hold = (ctx) => {
        ctx.translate(0, 34);
        drawPiece(ctx, held);
      };
      at(BEAT * 0.28, () => {
        f.hold = null;
        sound("swing");
        const points = jointsOf(f);
        const [x, y] = world(f, f.k.parts.sword ? points.handSword : points.handShield);
        const target = F[other(f.seat)];
        flying = { ...held, by: f.seat, x0: x, y0: y, target, start: clock, lasts: BEAT * (THROW_HIT - HIT) };
      });
    });
  }

  function releaseThrown(hits, forward) {
    if (!flying) return;
    const { type, kind, seat, target } = flying;
    toss(type, seat, target.x - forward * 20, target.y - (legsOf(target.k) ? 150 : 100), hits ? -forward * random(60, 150) : forward * 320, hits ? -320 : -60, { kind, used: true });
    flying = null;
  }

  // ---------- Upadek do fosy ----------

  function tumble(f, direction, number) {
    if (f.state !== "stand") return;
    f.state = "fall";
    f.slide = null;
    f.move = null;
    f.dizzy = false;
    f.vx = direction * 90;
    f.vy = -170;
    f.fallAt = clock;
    f.turn = direction * FACING[f.seat] * 260;
    setMood(f, "shock", 9);
    speak(f, arena, number);
    sound("fall");
    excite = 1;
    slowMotion(0.5);
    if (arena === "krokodyle") jump = { x: f.x, start: clock + 0.35, caught: null, victim: f };
    at(1.1, () => triumph(other(f.seat)));
  }

  function hitBottom(f) {
    const number = Math.round(f.fallAt * 10);
    if (arena === "krokodyle") {
      f.state = "gone";
      jump.caught = clock;
      sound("chomp");
      sound("splash");
      splash(f.x, 34);
      spurt(f.x, SURFACE - 70, 50, { spread: 1.4, speed: 520, size: 1.2 });
      shout("krokodyle", f.x, SURFACE - 150, number, true);
      jolt(12, 0.1);
      for (let i = 1; i < 4; i++) at(0.1 + i * 0.16, () => spurt(f.x, SURFACE - 80, 22, { spread: 1.5, speed: 420 }));
      at(1.35, () => {
        sound("burp");
        for (let i = 0; i < 12; i++) puffs.push({ type: "bubble", x: f.x + random(-20, 20), y: SURFACE + 6, vx: random(-10, 10), vy: random(-40, -10), life: random(0.5, 1.1), age: -random(0, 0.5), color: look.shine, size: random(4, 10) });
        if (f.k.helmet) toss("helmet", f.seat, f.x, SURFACE - 10, random(-40, 40), -620, { deep: true });
      });
    } else if (arena === "kolce") {
      f.state = "impaled";
      f.y = SURFACE + 40;
      f.vy = 0;
      f.spin = f.turn > 0 ? 82 : -82;
      setMood(f, "dead", 99);
      sound("stab");
      spurt(f.x, SURFACE - 70, 80, { spread: 1.1, speed: 620, size: 1.2 });
      shout("kolce", f.x, SURFACE - 130, number, true);
      jolt(14, 0.12);
    } else {
      f.state = "sink";
      f.vy = 0;
      f.y = SURFACE - 40;
      f.spin = 0;
      sound("sizzle");
      splash(f.x, 40, "#FFC93C");
      shout("lawa", f.x, SURFACE - 210, number, true);
      jolt(8, 0.06);
      setMood(f, "smug", 99);
    }
  }

  // ---------- Kruszenie pomostu ----------

  function runCrumble(last, then) {
    const { crumble } = last;
    const doomed = [lo, hi];
    sound("crack");
    jolt(8, 0);
    at(0.35, () => {
      sound("crack");
      for (const pos of doomed) {
        const x = X(pos);
        stains = stains.filter((s) => Math.abs(s.x - x) > PLANK / 2);
        toss("plank", "a", x, 6, random(-30, 30), 40, { rot: 0, vr: random(-2, 2), paint: (ctx) => plank(ctx, -PLANK / 2, pos, false), radius: 8 });
      }
      lo = crumble.lo;
      hi = crumble.hi;
      for (const piece of pieces) piece.rest = false;
      for (const seat of SEATS) if (crumble.after[seat].dead) tumble(F[seat], F[seat].x < 0 ? -1 : 1, last.no * 31);
    });
    const dead = crumble.after.a.dead || crumble.after.b.dead;
    at(dead ? 3.6 : 1.1, then);
  }

  // ---------- Krok animacji ----------

  function update(seconds) {
    real += seconds;
    if (freeze > 0) {
      freeze -= seconds;
      return;
    }
    const dt = seconds * (real < slowUntil ? 0.32 : 1);
    clock += dt;
    shake *= Math.exp(-seconds * 9);
    excite *= Math.exp(-seconds * 0.9);

    // Zdarzenia po kolei, bo jedno może dodać następne.
    for (let guard = 0; guard < 50; guard++) {
      timers.sort((a, b) => a.time - b.time);
      if (!timers.length || timers[0].time > clock) break;
      timers.shift().run();
    }

    for (const seat of SEATS) updateFighter(F[seat], dt);
    updateDrops(dt);
    updatePieces(dt);
    for (const puff of puffs) {
      puff.age += dt;
      if (puff.age < 0) continue;
      puff.x += puff.vx * dt;
      puff.y += puff.vy * dt;
      if (puff.type === "drop") puff.vy += GRAVITY * dt;
      if (puff.type === "drop" && puff.vy > 0 && puff.y > SURFACE) puff.age = puff.life;
    }
    puffs = puffs.filter((puff) => puff.age < puff.life);
    words = words.filter((word) => real - word.born < word.life);
    if (arena === "lawa" && Math.random() < dt * 7) puffs.push({ type: "ember", x: random(-600, 600), y: SURFACE, vx: random(-14, 14), vy: random(-90, -40), life: random(1.2, 2.6), age: 0, color: pick(["#FFC93C", "#FF8A5B"]), size: random(2, 4.5) });
    if (jump?.caught && clock - jump.caught > 1.2) jump = null;
  }

  function updateFighter(f, dt) {
    if (f.moodUntil < clock) f.mood = null;
    if (f.bubble && f.bubble.until < real) f.bubble = null;
    if (f.state === "fall") {
      f.x += f.vx * dt;
      f.vy += GRAVITY * 0.62 * dt;
      f.y += f.vy * dt;
      f.spin += f.turn * dt;
      if (f.y > SURFACE + (arena === "kolce" ? 0 : -30)) hitBottom(f);
    } else if (f.state === "sink") {
      f.y += 62 * dt;
      if (Math.random() < dt * 30) puffs.push({ type: "flame", x: f.x + random(-26, 26), y: SURFACE - random(0, 50), vx: random(-10, 10), vy: random(-150, -60), life: random(0.3, 0.7), age: 0, color: pick(["#FFC93C", "#FF8A5B", "#FF4D2E"]), size: random(9, 20) });
      if (f.y > SURFACE + 230) f.state = "gone";
    } else if (f.state === "stand") {
      if (f.slide) {
        const t = Math.min(1, (clock - f.slide.start) / 0.42);
        f.x = mix(f.slide.from, f.slide.to, 1 - (1 - t) ** 2);
        f.y = -f.slide.high * Math.sin(t * Math.PI);
        if (t >= 1) {
          f.slide = null;
          f.y = 0;
        }
      } else if (f.move) {
        const t = Math.min(1, (clock - f.start) / (BEAT * 0.42));
        f.x = mix(f.from, f.to, smooth(t));
      }
      // Bez głowy biega się w kółko.
      if (f.headless && f.topple === null && !f.move?.length) f.x += Math.cos(clock * 5) * 60 * dt;
      const pose = poseOf(f);
      const hip = hipHeight(f.k.parts, pose);
      // Po utracie nogi tułów opada, a nie przeskakuje.
      f.hipNow = f.hipNow === null || hip > f.hipNow ? hip : Math.max(hip, f.hipNow - 420 * dt);
    }
    bleed(f, dt);
  }

  function updateDrops(dt) {
    drops = drops.filter((d) => {
      d.vy += GRAVITY * dt;
      const before = d.y;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y >= 0 && before < 6 && onDeck(d.x)) {
        stain(d.x, d.r);
        return false;
      }
      return d.y < SURFACE + 10;
    });
  }

  function updatePieces(dt) {
    pieces = pieces.filter((p) => {
      if (p.rest) return true;
      const r = p.radius ?? PIECE_RADIUS[p.type];
      const before = p.y;
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const ground = p.floor - r;
      if (p.vy > 0 && p.y >= ground && before <= ground + 24 && onDeck(p.x)) {
        p.y = ground;
        const hard = p.vy;
        p.vy *= -0.36;
        p.vx *= 0.6;
        p.vr *= 0.45;
        if (hard > 260 && !p.deep) {
          sound(["helmet", "plate", "shield", "sword"].includes(p.type) ? "drop" : "thud");
          if (["arm", "leg", "head"].includes(p.type)) stain(p.x, 5);
        }
        if (Math.abs(p.vy) < 70) {
          p.vy = 0;
          p.vx *= 0.9;
          // Długie kawałki kładą się na płask, a głowa zatrzymuje się, jak stanie.
          const flat = p.type === "head" ? p.rot : (Math.round(p.rot / Math.PI - 0.5) + 0.5) * Math.PI;
          p.rot = mix(p.rot, flat, Math.min(1, dt * 14));
          if (Math.abs(p.vx) < 6 && Math.abs(p.rot - flat) < 0.03) p.rest = true;
        }
      }
      if (p.y > SURFACE && p.vy > 0) {
        if (before <= SURFACE) {
          splash(p.x, 8);
          sound(arena === "lawa" ? "sizzle" : "splash");
        }
        return p.y < SURFACE + 120 && arena === "kolce";
      }
      return true;
    });
  }

  // ---------- Kamera ----------

  function aim(width, height, inset, seconds) {
    const visible = height - inset;
    const close = running || F.a.cheer || F.b.cheer;
    const falling = SEATS.map((seat) => F[seat]).find((f) => f.state !== "stand" && f.state !== "gone") ?? (jump ? { x: jump.x, y: SURFACE - 40 } : null);
    let x = (X(lo) + X(hi)) / 2;
    let span = (hi - lo + 1) * PLANK + 130;
    let tall = 330;
    let drop = 0;
    if (close) {
      // W kadrze mieszczą się obaj, a leżące ciało na całej długości.
      let xs = SEATS.map((seat) => F[seat]).filter((f) => f.state === "stand").flatMap((f) => (f.topple === null ? [f.x] : [f.x, f.x - FACING[f.seat] * 110]));
      if (falling) {
        xs = xs.filter((other) => Math.abs(other - falling.x) < 330);
        xs.push(falling.x);
        drop = clamp(falling.y, 0, SURFACE) * 0.7;
      }
      if (xs.length) {
        x = (Math.min(...xs) + Math.max(...xs)) / 2;
        span = clamp(Math.max(...xs) - Math.min(...xs) + (falling ? 230 : 300), 430, 980);
      }
      tall = 360;
      if (real < slowUntil && !falling) span *= 0.88;
    }
    const scale = Math.min(width / span, visible / tall, 2.2);
    const k = camera.ready ? 1 - Math.exp(-seconds * (close ? 6 : 4)) : 1;
    camera.ready = true;
    camera.x = mix(camera.x, x, k);
    camera.scale = mix(camera.scale, scale, k);
    camera.drop = mix(camera.drop, drop, k);
    camera.inset = mix(camera.inset ?? inset, inset, k);
  }

  // ---------- Rysowanie ----------

  let lastDraw = 0;

  function draw(ctx, width, height, inset) {
    aim(width, height, inset, Math.min(0.1, real - lastDraw));
    lastDraw = real;
    const { scale } = camera;
    const visible = height - camera.inset;
    const ground = visible * 0.76;
    const sx = calm.matches ? 0 : random(-shake, shake) * scale;
    const sy = calm.matches ? 0 : random(-shake, shake) * scale;
    const place = (parallax = 1) => ctx.setTransform(scale * density, 0, 0, scale * density, (width / 2 - camera.x * scale * parallax + sx) * density, (ground - camera.drop * scale * parallax + sy) * density);
    const density = ctx.canvas.width / width;
    const half = width / 2 / scale;
    const top = -(ground / scale) - 40 + camera.drop;
    const bottom = (height - ground) / scale + camera.drop + 40;
    ctx.lineCap = ctx.lineJoin = "round";

    // Niebo, wzgórza z zamkiem.
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, ground));
    look.sky.forEach((color, i) => sky.addColorStop(i / 2, color));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    place(0.35);
    paintDistance(ctx, half * 1.2 + Math.abs(camera.x));
    place(0.8);
    paintWall(ctx, half + Math.abs(camera.x) + 80, bottom);

    place();
    paintPitBack(ctx, half, bottom);
    paintDeck(ctx, bottom);
    for (const f of [F.a, F.b]) if (f.state === "impaled" || f.state === "sink" || f.state === "fall") paintFighter(ctx, f);
    if (jump) paintJump(ctx);
    paintPitFront(ctx, half, bottom);

    // Kto właśnie bije, ten jest na wierzchu.
    const order = SEATS.map((seat) => F[seat]).filter((f) => f.state === "stand").sort((a, b) => (MOVES[a.move]?.zone ? 1 : 0) - (MOVES[b.move]?.zone ? 1 : 0));
    for (const piece of pieces) if (piece.rest) paintPiece(ctx, piece);
    for (const f of order) paintFighter(ctx, f);
    for (const piece of pieces) if (!piece.rest) paintPiece(ctx, piece);
    paintFlying(ctx);
    paintDrops(ctx);
    paintPuffs(ctx);

    // Napisy mają stałą wielkość na ekranie, bez względu na przybliżenie.
    ctx.setTransform(density, 0, 0, density, 0, 0);
    const toScreen = (x, y) => [width / 2 + (x - camera.x) * scale, ground + (y - camera.drop) * scale];
    if (path && !running) paintPath(ctx, toScreen, visible);
    for (const seat of SEATS) paintBubble(ctx, F[seat], toScreen, width);
    words.sort((a, b) => a.big - b.big);
    for (const word of words) paintWord(ctx, word, toScreen, width);
  }

  function paintDistance(ctx, half) {
    ctx.fillStyle = "rgb(255 244 214 / 0.9)";
    ctx.beginPath();
    ctx.arc(210, -420, 44, 0, TAU);
    ctx.fill();
    ctx.fillStyle = look.hill;
    ctx.beginPath();
    ctx.moveTo(-half - 50, 200);
    for (let x = -half - 50; x <= half + 50; x += 40) ctx.lineTo(x, -190 - Math.sin(x / 130) * 38 - Math.sin(x / 47) * 12);
    ctx.lineTo(half + 50, 200);
    ctx.fill();
    // Zamek z wieżami.
    for (const [x, w, h] of [[-190, 46, 190], [-140, 90, 130], [-60, 40, 210], [-250, 36, 120]]) {
      ctx.fillRect(x, -200 - h, w, h + 60);
      for (let i = 0; i * 15 < w - 6; i++) ctx.fillRect(x + i * 15, -210 - h, 9, 12);
    }
    ctx.fillStyle = look.shine;
    ctx.globalAlpha = 0.7;
    for (const [x, y] of [[-172, -330], [-45, -360], [-110, -270], [-85, -270], [-238, -270]]) ctx.fillRect(x, y, 8, 14);
    ctx.globalAlpha = 1;
  }

  // Mur z widownią. Im mocniejszy cios, tym wyżej skaczą.
  function paintWall(ctx, half, bottom) {
    const crest = -214;
    const first = Math.floor(-half / 36);
    for (let i = first; i * 36 < half; i++) {
      const r = fixed(i);
      const x = i * 36 + r * 12;
      const hop = Math.abs(Math.sin(clock * (5 + r * 4) + r * 20)) * (3 + excite * 30);
      const y = crest - 13 - r * 8 - hop;
      const coat = ["#8A5A34", "#4C6FBF", "#A5476B", "#5F8F4E", "#B98B3E"][Math.floor(r * 5)];
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(x, y + 26, 16, 20, 0, 0, TAU);
      ctx.fill();
      if (excite > 0.35 && r > 0.35) {
        ctx.strokeStyle = coat;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x - 12, y + 18);
        ctx.lineTo(x - 19, y - 14 - hop * 0.3);
        ctx.moveTo(x + 12, y + 18);
        ctx.lineTo(x + 19, y - 14 - hop * 0.3);
        ctx.stroke();
      }
      ctx.fillStyle = ["#E9B48C", "#C98B62", "#F0C7A2"][Math.floor(r * 17) % 3];
      ctx.beginPath();
      ctx.arc(x, y, 11.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = ["#5A3A22", "#D9C48F", "#7A2E3A", "#2E2A55"][Math.floor(r * 23) % 4];
      ctx.beginPath();
      ctx.arc(x, y - 3, 12, Math.PI, TAU);
      if (r > 0.6) ctx.lineTo(x, y - 25);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(x - 4, y, 1.7, 0, TAU);
      ctx.arc(x + 4, y, 1.7, 0, TAU);
      if (excite > 0.3) ctx.ellipse(x, y + 6, 3, 3.6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = look.wall;
    ctx.fillRect(-half, crest, half * 2, bottom - crest + 200);
    for (let x = Math.floor(-half / 74) * 74; x < half; x += 74) ctx.fillRect(x, crest - 20, 42, 24);
    ctx.fillStyle = look.brick;
    for (let row = 0; row < 11; row++) {
      for (let x = Math.floor(-half / 96) * 96; x < half; x += 96) {
        const r = fixed(row * 131 + x);
        if (r > 0.42) ctx.fillRect(x + (row % 2) * 48 + r * 10, crest + 18 + row * 34, 38 + r * 26, 13);
      }
    }
    // Chorągwie obu rycerzy.
    for (const [x, seat] of [[-300, "a"], [300, "b"]]) {
      const sway = Math.sin(clock * 1.7 + x) * 5;
      ctx.fillStyle = TEAM[seat];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 24, crest + 14);
      ctx.lineTo(x + 24, crest + 14);
      ctx.lineTo(x + 24 + sway, crest + 104);
      ctx.lineTo(x + sway, crest + 86);
      ctx.lineTo(x - 24 + sway, crest + 104);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function wavy(ctx, half, y, height, speed, bottom) {
    ctx.beginPath();
    ctx.moveTo(camera.x - half - 30, bottom + 40);
    for (let x = Math.floor((camera.x - half - 30) / 20) * 20; x <= camera.x + half + 40; x += 20) ctx.lineTo(x, y + Math.sin(x / 34 + clock * speed) * height);
    ctx.lineTo(camera.x + half + 60, bottom + 40);
    ctx.closePath();
  }

  function paintSpikes(ctx, half, y, tall, step, color, offset) {
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    for (let x = Math.floor((camera.x - half) / step) * step + offset; x < camera.x + half + step; x += step) {
      const h = tall * (0.85 + fixed(x) * 0.3);
      ctx.beginPath();
      ctx.moveTo(x - 11, y);
      ctx.lineTo(x, y - h);
      ctx.lineTo(x + 11, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function paintPitBack(ctx, half, bottom) {
    const left = camera.x - half - 40;
    const shade = ctx.createLinearGradient(0, SURFACE - 50, 0, SURFACE + 190);
    shade.addColorStop(0, look.pit);
    shade.addColorStop(1, look.pitDeep);
    ctx.fillStyle = shade;
    ctx.fillRect(left, SURFACE - 50, half * 2 + 80, bottom - SURFACE + 100);
    ctx.fillStyle = "rgb(18 15 61 / 0.35)";
    ctx.fillRect(left, SURFACE - 56, half * 2 + 80, 10);
    if (arena === "kolce") paintSpikes(ctx, half, SURFACE + 40, 88, 36, "#7F85A8", 18);
  }

  const CROCS = [[-330, 0.24], [40, 0.31], [360, 0.19]];

  function paintPitFront(ctx, half, bottom) {
    if (arena === "kolce") {
      // Czubek kolca, który wyszedł na wylot.
      for (const seat of SEATS) {
        const f = F[seat];
        if (f.state !== "impaled") continue;
        const base = SURFACE - 54;
        for (const dx of [-20, 16]) {
          for (const [color, height, wide] of [["#B9BDD1", 50, 9], [BLOOD, 27, 9]]) {
            ctx.fillStyle = color;
            ctx.strokeStyle = INK;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(f.x + dx - wide, base);
            ctx.lineTo(f.x + dx - (height < 40 ? 4.4 : 0), base - height);
            if (height < 40) ctx.lineTo(f.x + dx + 4.4, base - height);
            ctx.lineTo(f.x + dx + wide, base);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.fillStyle = BLOOD;
          ctx.beginPath();
          ctx.ellipse(f.x + dx, base + 1, 14, 6, 0, 0, TAU);
          ctx.fill();
        }
      }
      paintSpikes(ctx, half, SURFACE + 74, 78, 36, "#B9BDD1", 0);
      ctx.fillStyle = look.pitDeep;
      ctx.fillRect(camera.x - half - 40, SURFACE + 72, half * 2 + 80, bottom - SURFACE + 60);
      return;
    }
    if (arena === "krokodyle") {
      for (const [x, speed] of CROCS) paintSwimmer(ctx, x + Math.sin(clock * speed) * 150, Math.cos(clock * speed) > 0 ? 1 : -1);
    }
    ctx.globalAlpha = arena === "lawa" ? 1 : 0.82;
    ctx.fillStyle = look.front;
    wavy(ctx, half, SURFACE, 4, arena === "lawa" ? 1 : 2.2, bottom);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = look.shine;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = look.shine;
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 16; i++) {
      const x = -640 + i * 86 + Math.sin(clock * 0.6 + i) * 14;
      ctx.beginPath();
      ctx.ellipse(x, SURFACE + 30 + fixed(i) * 90, 16 + fixed(i + 5) * 18, 2.6, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Płynący krokodyl: z wody wystają tylko oczy, nos i grzbiet.
  function paintSwimmer(ctx, x, dir) {
    ctx.save();
    ctx.translate(x, SURFACE + Math.sin(clock * 2 + x) * 2);
    ctx.scale(dir, 1);
    ctx.fillStyle = "#4E9A45";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-74, 8);
    for (let i = 0; i < 6; i++) {
      ctx.lineTo(-66 + i * 13, -9);
      ctx.lineTo(-59 + i * 13, 0);
    }
    ctx.quadraticCurveTo(22, -20, 32, -6);
    ctx.lineTo(62, -5);
    ctx.quadraticCurveTo(72, -13, 77, 0);
    ctx.lineTo(77, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFF4D6";
    ctx.beginPath();
    ctx.arc(23, -11, 6, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(25, -11, 1.7, 4, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // Krokodyl wyskakuje pionowo i zamyka paszczę na rycerzu.
  function paintJump(ctx) {
    const since = clock - jump.start;
    if (since < 0) return;
    if (!jump.caught) jump.x = jump.victim.x;
    const rise = jump.caught ? Math.max(0, 1 - Math.max(0, clock - jump.caught - 0.35) / 0.7) : Math.min(1, since / 0.28);
    const chewing = jump.caught ? Math.abs(Math.sin((clock - jump.caught) * 18)) * 7 : 0;
    const open = jump.caught ? 3 + chewing : 38 * Math.min(1, since / 0.2);
    ctx.save();
    ctx.translate(jump.x, SURFACE + 90 - smooth(rise) * 110);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    ctx.fillStyle = "#4E9A45";
    ctx.beginPath();
    ctx.roundRect(-34, -6, 68, 190, 24);
    ctx.fill();
    ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.rotate((open * Math.PI) / 180);
      ctx.fillStyle = side < 0 ? "#4E9A45" : "#8CC46A";
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -106);
      ctx.quadraticCurveTo(26, -112, 26, -86);
      ctx.quadraticCurveTo(26, -40, 38, 0);
      ctx.quadraticCurveTo(30, 20, 0, 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFF4D6";
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(1, -98 + i * 14);
        ctx.lineTo(-9, -92 + i * 14);
        ctx.lineTo(1, -86 + i * 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.lineWidth = 3.4;
      if (side < 0) {
        ctx.beginPath();
        ctx.arc(33, -18, 12, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.ellipse(35, -20, 3, 7, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    // Z paszczy wystaje but.
    if (jump.caught && rise > 0.3) {
      ctx.save();
      ctx.translate(2, -118);
      ctx.rotate(Math.PI + Math.sin(clock * 20) * 0.3);
      ctx.scale(0.9, 0.9);
      drawPiece(ctx, { type: "leg", kind: jump.victim.k.parts.front ?? "own", seat: jump.victim.seat });
      ctx.restore();
    }
    ctx.restore();
  }

  const WOOD = ["#B5763F", "#A86B38", "#BD8149", "#A06433"];

  function plank(ctx, left, pos, cracked) {
    ctx.fillStyle = WOOD[pos % 4];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(left + 1.5, -9, PLANK - 3, 25, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#7A4A24";
    ctx.beginPath();
    ctx.roundRect(left + 1.5, 15, PLANK - 3, 15, 3);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgb(18 15 61 / 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 12, -1 + (pos % 3));
    ctx.lineTo(left + 48, 1 - (pos % 2));
    ctx.moveTo(left + 30, 8);
    ctx.lineTo(left + 68, 7);
    ctx.stroke();
    ctx.fillStyle = INK;
    for (const x of [8, PLANK - 8]) {
      ctx.beginPath();
      ctx.arc(left + x, 22, 2.2, 0, TAU);
      ctx.fill();
    }
    if (cracked) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(left + 34, -9);
      ctx.lineTo(left + 42, 0);
      ctx.lineTo(left + 32, 8);
      ctx.lineTo(left + 45, 17);
      ctx.lineTo(left + 37, 30);
      ctx.moveTo(left + 42, 0);
      ctx.lineTo(left + 56, 4);
      ctx.moveTo(left + 32, 8);
      ctx.lineTo(left + 18, 12);
      ctx.stroke();
    }
  }

  function paintDeck(ctx, bottom) {
    // Słup i belka pod pomostem.
    ctx.fillStyle = "#6B4120";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.rect(-19, 40, 38, bottom);
    ctx.fill();
    ctx.stroke();
    const left = X(lo) - PLANK / 2 + 14;
    const right = X(hi) + PLANK / 2 - 14;
    if (hi - lo >= 2) {
      ctx.lineWidth = 15;
      for (const pass of [INK, "#6B4120"]) {
        ctx.strokeStyle = pass;
        ctx.beginPath();
        ctx.moveTo(Math.max(left, -150), 40);
        ctx.lineTo(-8, 132);
        ctx.moveTo(Math.min(right, 150), 40);
        ctx.lineTo(8, 132);
        ctx.stroke();
        ctx.lineWidth = 9;
      }
    }
    ctx.fillStyle = "#8A5A34";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(left, 28, right - left, 14);
    ctx.fill();
    ctx.stroke();
    for (let pos = lo; pos <= hi; pos++) {
      const loose = warn && (pos === lo || pos === hi);
      ctx.save();
      if (loose) {
        ctx.translate(X(pos), 0);
        ctx.rotate(Math.sin(clock * 13 + pos) * 0.012 + (pos === lo ? -0.03 : 0.03));
        plank(ctx, -PLANK / 2, pos, true);
      } else plank(ctx, X(pos) - PLANK / 2, pos, false);
      ctx.restore();
    }
    for (const s of stains) {
      ctx.fillStyle = s.dark ? BLOOD_DARK : BLOOD;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx, s.ry, 0, 0, TAU);
      ctx.fill();
      if (s.drip) {
        ctx.beginPath();
        ctx.roundRect(s.x - 1.8, 12, 3.6, s.drip, 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function moodOf(f) {
    if (f.dizzy) return "dizzy";
    return f.mood ?? (armsOf(f.k) + legsOf(f.k) < 2 ? "angry" : "normal");
  }

  function paintFighter(ctx, f) {
    const pose = poseOf(f);
    if (f.state === "stand" && f.y > -60 && onDeck(f.x)) {
      ctx.fillStyle = "rgb(18 15 61 / 0.28)";
      ctx.beginPath();
      ctx.ellipse(f.x + FACING[f.seat] * pose.x, 3, 34, 6, 0, 0, TAU);
      ctx.fill();
    }
    const mood = moodOf(f);
    const talking = f.bubble && !f.bubble.piece && real - f.bubble.born < 1.1;
    const mouth = f.state === "fall" ? 1 : talking ? 0.25 + Math.abs(Math.sin(real * 16)) * 0.6 : mood === "shock" ? 0.8 : f.move === "bite" && clock - f.start < BEAT * HIT ? 1.2 : 0;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(FACING[f.seat], 1);
    drawKnight(ctx, f.k, pose, { mood, mouth, soak: f.soak, bloody: f.bloody, guard: f.move === "shield", time: clock, headless: f.headless, hold: f.hold }, f.state === "stand" ? f.hipNow ?? undefined : undefined);
    // Ostatnie pożegnanie z lawy: kciuk w górę.
    if (f.state === "sink" && armsOf(f.k)) {
      const { points } = skeleton(f.k.parts, pose);
      const [x, y] = f.k.parts.shield ? points.handShield : points.handSword;
      ctx.fillStyle = "#7F85A8";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x - 4, y - 20, 8, 16, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    if (f.dizzy && f.state === "stand") {
      const [hx, hy] = world(f, skeleton(f.k.parts, pose, f.hipNow ?? undefined).points.head);
      for (let i = 0; i < 4; i++) {
        const a = clock * 5 + (i * TAU) / 4;
        star(ctx, hx + Math.cos(a) * 36, hy - 44 + Math.sin(a) * 9, 8.5, "#FFC93C");
      }
    }
  }

  function star(ctx, x, y, r, color) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const d = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function paintPiece(ctx, piece) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rot);
    if (piece.type !== "plank" && FACING[piece.seat] < 0) ctx.scale(-1, 1);
    if (piece.type === "head") piece.mood = piece.rest ? "dead" : "shock";
    drawPiece(ctx, piece);
    ctx.restore();
  }

  function paintFlying(ctx) {
    if (!flying) return;
    const t = clamp((clock - flying.start) / flying.lasts, 0, 1);
    const x = mix(flying.x0, flying.target.x, t);
    const y = mix(flying.y0, flying.target.y - 150, t) - Math.sin(t * Math.PI) * 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 12 * FACING[flying.by]);
    drawPiece(ctx, flying);
    ctx.restore();
  }

  function paintDrops(ctx) {
    for (const dark of [false, true]) {
      ctx.fillStyle = dark ? BLOOD_DARK : BLOOD;
      ctx.beginPath();
      for (const d of drops) {
        if (d.dark !== dark) continue;
        ctx.moveTo(d.x + d.r, d.y);
        ctx.ellipse(d.x, d.y, d.r, d.r * (1 + Math.min(1.4, Math.abs(d.vy) / 500)), Math.atan2(d.vy, d.vx) - Math.PI / 2, 0, TAU);
      }
      ctx.fill();
    }
  }

  function paintPuffs(ctx) {
    for (const p of puffs) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      ctx.globalAlpha = 1 - t * t;
      ctx.fillStyle = ctx.strokeStyle = p.color;
      ctx.beginPath();
      if (p.type === "spark") {
        const a = Math.atan2(p.vy, p.vx);
        ctx.lineWidth = 3.4 * (1 - t);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(a) * p.size, p.y - Math.sin(a) * p.size);
        ctx.stroke();
      } else if (p.type === "bubble") {
        ctx.lineWidth = 2.4;
        ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.6), 0, TAU);
        ctx.stroke();
      } else {
        ctx.arc(p.x, p.y, Math.max(0.1, p.size * (p.type === "flame" ? 1 - t : 1)), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Napisy ----------

  // Numery ruchów pod deskami. Kilka ruchów na jednej desce dzieli jedną plakietkę.
  function paintPath(ctx, toScreen, visible) {
    const spots = new Map();
    path.stops.forEach((pos, i) => spots.set(pos, [...(spots.get(pos) ?? []), i + 1]));
    for (const [pos, numbers] of spots) {
      const safe = pos >= lo && pos <= hi;
      const labels = safe ? numbers.map(String) : ["!"];
      const [x, y] = toScreen(X(clamp(pos, lo - 1, hi + 1)), 46);
      const cy = Math.min(y + 12, visible - 14);
      const reach = (labels.length - 1) * 6.5;
      ctx.beginPath();
      ctx.arc(x - reach, cy, 11, Math.PI / 2, -Math.PI / 2);
      ctx.arc(x + reach, cy, 11, -Math.PI / 2, Math.PI / 2);
      ctx.closePath();
      ctx.fillStyle = safe ? TEAM[path.seat] : BLOOD;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = safe ? INK : "#FFF4D6";
      ctx.font = `800 14px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      labels.forEach((label, i) => ctx.fillText(label, x - reach + i * 13, cy + 1));
    }
  }

  function paintWord(ctx, word, toScreen, width) {
    const t = (real - word.born) / word.life;
    const pop = t < 0.18 ? 0.4 + (t / 0.18) * 0.8 : 1.2 - Math.min(0.2, (t - 0.18) * 0.6);
    const size = (word.big ? 54 : 34) * clamp(width / 520, 0.8, 1.35);
    ctx.save();
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const room = ctx.measureText(word.text).width * 0.62;
    const [x, y] = toScreen(word.x, word.y);
    ctx.translate(clamp(x, room, width - room), Math.max(size + 64, y - t * 26));
    ctx.rotate(word.tilt);
    ctx.scale(pop, pop);
    ctx.globalAlpha = t > 0.75 ? (1 - t) * 4 : 1;
    ctx.lineJoin = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = size * 0.24;
    ctx.strokeText(word.text, 0, 0);
    ctx.fillStyle = word.big ? "#FF4D6D" : "#FFC93C";
    ctx.fillText(word.text, 0, 0);
    ctx.restore();
  }

  function paintBubble(ctx, f, toScreen, width) {
    const { bubble } = f;
    if (!bubble) return;
    if (!bubble.piece && f.state === "gone") return;
    const spot = bubble.piece ? [bubble.piece.x, bubble.piece.y - 30] : null;
    const head = spot ?? world(f, jointsOf(f).head);
    const [hx, hy] = toScreen(head[0], head[1] - (spot ? 0 : f.k.helmet ? 58 : 34));
    const size = clamp(width / 30, 14, 18);
    ctx.font = `700 ${size}px ${FONT}`;
    const lines = wrap(ctx, bubble.text, Math.min(190, width * 0.42));
    const w = Math.max(...lines.map((text) => ctx.measureText(text).width)) + 20;
    const h = lines.length * size * 1.2 + 12;
    // Dymek lewego rycerza idzie w lewo, prawego w prawo, żeby się nie zasłaniały.
    const out = -FACING[f.seat];
    const x = clamp(hx + out * (w / 2 - 6) - w / 2, 6, width - w - 6);
    const y = Math.max(66, hy - h - 14);
    const grow = Math.min(1, (real - bubble.born) / 0.12);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (bubble.until - real) * 5) * grow;
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 11);
    ctx.fill();
    ctx.stroke();
    const tail = clamp(hx, x + 14, x + w - 14);
    if (hy > y + h) {
      ctx.beginPath();
      ctx.moveTo(tail - 7, y + h - 1.5);
      ctx.lineTo(hx, Math.min(hy, y + h + 14));
      ctx.lineTo(tail + 7, y + h - 1.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(tail - 6, y + h - 4, 12, 3);
    }
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((text, i) => ctx.fillText(text, x + w / 2, y + 7 + size * (0.6 + i * 1.2)));
    ctx.restore();
  }

  function wrap(ctx, text, max) {
    const lines = [""];
    for (const word of text.split(" ")) {
      const longer = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
      if (ctx.measureText(longer).width > max && lines[lines.length - 1]) lines.push(word);
      else lines[lines.length - 1] = longer;
    }
    return lines;
  }

  return {
    load,
    play: playTurn,
    update,
    draw,
    // Zaplanowane kroki na deskach (null: bez podpowiedzi).
    showPath(next) {
      path = next;
    },
    setWarn(turn) {
      warn = crumblesAfter(turn);
    },
  };
}
