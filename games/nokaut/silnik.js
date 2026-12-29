// Zasady walki w Nokaucie. Bez rysowania i bez zegara: step() liczy jeden krok (1/60 s) z tego, co trzymają
// gracze. Te same klawisze dają zawsze tę samą walkę, dlatego nie ma tu Math.random ani Math.sin.
//
// Arena to okrąg w metrach: x i z leżą na podłodze, y idzie w górę. Zawodnicy zawsze stoją twarzą do siebie,
// a pierwszy gracz jest zawsze po lewej stronie ekranu (kamera krąży razem z nimi).

import { FIGHTER } from "./postacie.js";

export const TPS = 60;
export const ROUND_SECONDS = 60;
export const RING = 6;           // promień areny
export const FURY_AT = 0.27;     // przy takiej części życia włącza się furia
export const START_GAP = 2.3;

// Trzymane przyciski jako bity. Strony (left, right) są ekranowe.
export const KEY = { left: 1, right: 2, up: 4, down: 8, LP: 16, PP: 32, LN: 64, PN: 128, rzut: 256, furia: 512 };
const HITS = ["LP", "PP", "LN", "PN", "rzut", "furia"];

const BUFFER = 9;        // tyle kroków cios czeka na koniec poprzedniego ruchu
const AFTER_HIT = 26;    // a po trafieniu dłużej, żeby łatwiej było ciągnąć serię po podbiciu
const TAP = 8;           // krótsze dotknięcie góry albo dołu to krok w bok
const DOUBLE = 14;       // odstęp podwójnego dotknięcia (doskok, odskok)
const CLOSEST = 0.66;    // bliżej do siebie nie podejdą
const GRAVITY = 0.0031;
const WALK = 0.031;
const SCALING = [1, 1, 0.85, 0.7, 0.6, 0.5, 0.42, 0.36, 0.3];
const INTRO = 130;       // zapowiedź rundy
const THROW_LENGTH = 84;
const THROW_HIT = 56;
const THROW_ESCAPE = 15;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function newFighter(id, side) {
  return {
    id,
    side,
    x: side === 0 ? -START_GAP / 2 : START_GAP / 2,
    y: 0,
    z: 0,
    fx: side === 0 ? 1 : -1, // kierunek patrzenia
    fz: 0,
    push: 0,        // prędkość odsuwania od przeciwnika
    vy: 0,
    vx: 0,          // prędkość w tył podczas lotu
    hp: FIGHTER[id].hp,
    state: "stand",
    t: 0,
    walk: 0,
    move: null,     // cios w toku (obiekt z postacie.js)
    landed: null,   // "hit" | "block", gdy cios już doszedł
    stun: 0,
    hurt: null,     // jak boli: "head" | "body" | "legs" | "heavy"
    dir: 0,         // strona kroku w bok albo kierunek skoku
    combo: 0,       // ile ciosów z rzędu właśnie dostał
    comboDamage: 0,
    airHits: 0,
    floorHits: 0,
    walled: false,
    furyUsed: false,
    out: false,     // znokautowany
    mask: 0,
    fwd: false,
    back: false,
    up: false,
    down: false,
    heldFor: 0,     // od ilu kroków trzyma górę albo dół
    tapF: -99,
    tapB: -99,
    dashAt: -99,
    hopAt: -99,
    stepAt: -99,
    stepDir: 0,
    press: Object.fromEntries(HITS.map((k) => [k, -99])),
    pressDir: Object.fromEntries(HITS.map((k) => [k, ""])),
    armedAt: 0,     // wciśnięcia sprzed tego kroku już zużyte
  };
}

// options: { wins, seconds (0: bez limitu), training }
export function createMatch(ids, options = {}) {
  const m = {
    ids,
    wins: options.wins ?? 2,
    seconds: options.seconds ?? ROUND_SECONDS,
    training: Boolean(options.training),
    tick: 0,
    round: 0,
    score: [0, 0],
    events: [],   // co się stało w tym kroku; czyści je ten, kto rysuje
    winner: null, // zwycięzca meczu: 0 albo 1
  };
  startRound(m);
  return m;
}

export function startRound(m) {
  m.round += 1;
  m.phase = "intro"; // intro | fight | ko | over
  m.t = 0;
  m.stop = 0;
  m.clock = m.seconds * TPS;
  m.result = null;   // { winner: 0 | 1 | null, how: "ko" | "time" | "double", perfect }
  m.f = [newFighter(m.ids[0], 0), newFighter(m.ids[1], 1)];
  m.events.push({ type: "round", round: m.round, final: m.score[0] === m.wins - 1 && m.score[1] === m.wins - 1 });
}

export const isFurious = (f) => f.hp > 0 && f.hp <= FIGHTER[f.id].hp * FURY_AT;
export const canFury = (f) => isFurious(f) && !f.furyUsed;
export const gap = (m) => Math.sqrt((m.f[0].x - m.f[1].x) ** 2 + (m.f[0].z - m.f[1].z) ** 2);
export const total = (move) => move.start + move.active + move.recover;

function go(f, state) {
  f.state = state;
  f.t = 0;
  f.walk = 0;
  if (state !== "attack") f.move = null;
}

// ---------- Sterowanie ----------

function readInput(m, f, mask) {
  if (m.phase !== "fight") mask = 0;
  const pressed = mask & ~f.mask;
  const released = f.mask & ~mask;
  const [fwd, back] = f.side === 0 ? [KEY.right, KEY.left] : [KEY.left, KEY.right];
  const wasHeld = f.heldFor;
  f.mask = mask;
  f.fwd = Boolean(mask & fwd) && !(mask & back);
  f.back = Boolean(mask & back) && !(mask & fwd);
  f.down = Boolean(mask & KEY.down);
  f.up = Boolean(mask & KEY.up) && !f.down;
  if (pressed & (KEY.up | KEY.down)) f.heldFor = 1;
  else f.heldFor = f.up || f.down ? f.heldFor + 1 : 0;

  if (pressed & fwd) {
    if (m.tick - f.tapF < DOUBLE) f.dashAt = m.tick;
    f.tapF = m.tick;
    f.tapB = -99;
  }
  if (pressed & back) {
    if (m.tick - f.tapB < DOUBLE) f.hopAt = m.tick;
    f.tapB = m.tick;
    f.tapF = -99;
  }
  if (released & (KEY.up | KEY.down) && !f.up && !f.down && wasHeld <= TAP) {
    f.stepAt = m.tick;
    // W górę: w głąb ekranu. Kamera stoi po prawej ręce pierwszego gracza.
    f.stepDir = (released & KEY.up ? -1 : 1) * (f.side === 0 ? 1 : -1);
  }
  for (const key of HITS) {
    if (!(pressed & KEY[key])) continue;
    f.press[key] = m.tick;
    f.pressDir[key] = f.down ? "d" : f.up ? "u" : f.fwd ? "f" : f.back ? "b" : "";
    if (f.up || f.down) f.heldFor = Math.max(f.heldFor, TAP + 1); // to był cios z kierunkiem, nie krok w bok
  }
}

const fresh = (m, f, key, within = BUFFER) => f.press[key] >= f.armedAt && m.tick - f.press[key] <= within;

// Zużywa wciśnięcia do podanego kroku. Późniejsze czekają dalej, więc szybko wystukana seria się nie gubi.
function useUp(m, f, upTo = m.tick) {
  f.armedAt = upTo + 1;
  f.stepAt = f.dashAt = f.hopAt = -99;
}

// Wciśnięte ciosy od najstarszego.
const queued = (m, f, within) => ["LP", "PP", "LN", "PN"].filter((key) => fresh(m, f, key, within)).sort((a, b) => f.press[a] - f.press[b]);

export function startMove(m, f, move, upTo) {
  go(f, "attack");
  f.move = move;
  f.landed = null;
  useUp(m, f, upTo);
  m.events.push({ type: "swing", who: f.side, move });
}

// Cios, o który prosi gracz, w zależności od tego, co właśnie robi.
function tryAttack(m, f, context = "", within = BUFFER) {
  const { moves } = FIGHTER[f.id];
  if (fresh(m, f, "furia") && canFury(f)) {
    f.furyUsed = true;
    startMove(m, f, moves.furia);
    m.stop = 26;
    m.events.push({ type: "fury", who: f.side });
    return true;
  }
  const together = fresh(m, f, "LP", 4) && fresh(m, f, "PP", 4) && Math.abs(f.press.LP - f.press.PP) <= 2;
  if (fresh(m, f, "rzut") || together) {
    startMove(m, f, moves.rzut);
    return true;
  }
  const [key] = queued(m, f, within);
  if (!key) return false;
  const dir = f.pressDir[key] || (f.state === "crouch" && f.down ? "d" : "");
  const move = (context && moves[`${context}+${key}`]) || (dir && moves[`${dir}+${key}`]) || moves[key];
  startMove(m, f, move, f.press[key]);
  return true;
}

function neutral(m, f, within) {
  if (tryAttack(m, f, "", within)) return;
  if (m.tick - f.stepAt <= 4) {
    useUp(m, f);
    go(f, "step");
    f.dir = f.stepDir;
    m.events.push({ type: "step", who: f.side });
    return;
  }
  if (m.tick - f.dashAt <= 4 || m.tick - f.hopAt <= 4) {
    const forward = f.dashAt > f.hopAt;
    useUp(m, f);
    go(f, forward ? "dash" : "hop");
    m.events.push({ type: "step", who: f.side });
    return;
  }
  if (f.up && f.heldFor > TAP) {
    go(f, "jump");
    f.vy = 0.088;
    f.y = 0.001;
    f.dir = f.fwd ? 1 : f.back ? -1 : 0;
    m.events.push({ type: "jump", who: f.side });
    return;
  }
  const wanted = f.down ? "crouch" : "stand";
  if (f.state !== wanted) go(f, wanted);
  f.walk = wanted === "stand" ? Number(f.fwd) - Number(f.back) : 0;
}

function control(m, f) {
  f.t += 1;
  switch (f.state) {
    case "stand":
    case "crouch":
      neutral(m, f);
      break;
    case "dash":
      // Podtrzymany kierunek zamienia doskok w bieg.
      if (f.t > 3 && tryAttack(m, f, "ff")) break;
      if (f.t > 14 && !f.fwd) go(f, "stand");
      else if (f.t > 6 && f.back) go(f, "stand");
      break;
    case "hop":
      if (f.t > 16) go(f, "stand");
      break;
    case "step":
      if (f.t > 7 && tryAttack(m, f, "ss")) break;
      if (f.t > 19) go(f, "stand");
      break;
    case "jump": {
      if (f.y <= 0 && f.t > 4) {
        go(f, "stand");
        m.events.push({ type: "land", who: f.side, x: f.x, z: f.z, soft: true });
        break;
      }
      const [key] = queued(m, f);
      if (key && f.t > 3) startMove(m, f, FIGHTER[f.id].moves[key.endsWith("P") ? "j+P" : "j+N"]);
      break;
    }
    case "attack":
      attack(m, f);
      break;
    case "block":
    case "hit":
      if (f.t >= f.stun) {
        const low = f.state === "block" && f.down;
        go(f, low ? "crouch" : "stand");
        if (tryAttack(m, f)) break;
      }
      break;
    case "wall":
      if (f.t >= f.stun) {
        go(f, "air");
        f.vy = 0.01;
        f.vx = 0;
      }
      break;
    case "down":
      if (f.out) break;
      if (f.t > 22) {
        const kick = fresh(m, f, "LN", 20) || fresh(m, f, "PN", 20);
        if (kick) {
          startMove(m, f, FIGHTER[f.id].moves.wstanie);
        } else if (f.up || f.down) {
          go(f, "rise");
          f.dir = (f.up ? -1 : 1) * (f.side === 0 ? 1 : -1);
        } else if (f.fwd || f.back || f.t > 52) {
          go(f, "rise");
          f.dir = 0;
        }
      }
      break;
    case "rise":
      if (f.t > 26) {
        useUp(m, f);
        go(f, "stand");
      }
      break;
    case "grab":
      if (f.t >= THROW_LENGTH) go(f, "stand");
      break;
    default: // grabbed, win, lose: prowadzi je kto inny
  }
}

function attack(m, f) {
  const { move } = f;
  const { moves } = FIGHTER[f.id];
  // Dwa przyciski rzadko trafiają w ten sam krok, więc świeży cios można jeszcze zamienić na rzut.
  if (f.t <= 2 && !move.air && (move.input.endsWith("LP") || move.input.endsWith("PP")) && !move.input.includes(" ")) {
    const other = move.input.endsWith("LP") ? "PP" : "LP";
    if (fresh(m, f, other, 1)) return startMove(m, f, moves.rzut);
  }
  if (move.hop) {
    const from = move.start * 0.35;
    const p = clamp((f.t - from) / (total(move) - move.recover * 0.45 - from), 0, 1);
    f.y = 4 * move.hop * p * (1 - p);
  }
  if (move.auto && f.landed === "hit" && f.t >= move.start + move.active + 2) return startMove(m, f, moves[move.auto]);
  const chainFrom = move.start + move.active + 1;
  if (move.next && f.t >= chainFrom && f.t <= chainFrom + 9) {
    // Następny cios serii można wcisnąć dużo wcześniej.
    for (const key of queued(m, f, 24)) {
      const next = move.next[`${f.pressDir[key]}+${key}`] ?? move.next[key];
      if (next) return startMove(m, f, moves[next], f.press[key]);
    }
  }
  if (move.air) {
    if (f.y <= 0) {
      go(f, "stand");
      m.events.push({ type: "land", who: f.side, x: f.x, z: f.z, soft: true });
    }
  } else if (f.t >= total(move)) {
    f.y = 0;
    go(f, move.crouch && f.down ? "crouch" : "stand");
    neutral(m, f, f.landed === "hit" ? AFTER_HIT : BUFFER);
  }
}

// ---------- Ruch ----------

function travel(m, f) {
  const speed = FIGHTER[f.id].walk;
  let ahead = 0; // w stronę przeciwnika
  let aside = 0; // w prawo względem zawodnika
  switch (f.state) {
    case "stand":
      ahead = f.walk > 0 ? WALK * speed : f.walk < 0 ? -WALK * 0.62 * speed : 0;
      break;
    case "dash":
      ahead = (f.t < 15 ? 0.082 : 0.066) * speed;
      break;
    case "hop":
      ahead = f.t < 12 ? -0.098 * speed : -0.02;
      break;
    case "step":
      aside = f.dir * (f.t < 14 ? 0.07 : 0.02) * (0.5 + speed / 2);
      break;
    case "jump":
      ahead = f.dir * 0.042;
      break;
    case "attack": {
      const { move } = f;
      const from = Math.floor(move.start * 0.35);
      if (f.t > from && f.t <= move.start) ahead = move.adv / (move.start - from);
      if (move.air) ahead = f.dir * 0.036;
      break;
    }
    case "rise":
      if (f.dir && f.t < 20) aside = f.dir * 0.055;
      break;
    case "air":
      ahead = -f.vx;
      break;
    default:
  }
  ahead -= f.push;
  f.push *= 0.84;
  if (f.push < 0.0005) f.push = 0;
  f.x += f.fx * ahead - f.fz * aside;
  f.z += f.fz * ahead + f.fx * aside;

  const flying = f.state === "jump" || f.state === "air" || (f.state === "attack" && f.move.air);
  if (flying) {
    f.y += f.vy;
    f.vy -= GRAVITY * (f.state === "air" ? 1 + f.airHits * 0.09 : 1.15);
    if (f.y <= 0) {
      f.y = 0;
      if (f.state === "air" && f.vy < 0) {
        go(f, "down");
        f.vx = 0;
        m.events.push({ type: "land", who: f.side, x: f.x, z: f.z });
      }
    }
  }
}

const loose = (f) => ["stand", "crouch", "dash", "hop", "step", "block", "jump"].includes(f.state);

function faceEachOther(m) {
  const [a, b] = m.f;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.sqrt(dx * dx + dz * dz) || 1;
  for (const f of m.f) {
    const sign = f.side === 0 ? 1 : -1;
    const tx = (sign * dx) / d;
    const tz = (sign * dz) / d;
    // Cios śledzi przeciwnika tylko na początku. Potem krok w bok go omija.
    const tracks = f.state === "attack" ? f.t < Math.max(2, f.move.start - 9) || f.move.sure : loose(f);
    if (tracks || f.state === "down" || f.state === "rise" || f.state === "hit") {
      f.fx = tx;
      f.fz = tz;
    }
  }
}

function keepApart(m) {
  const [a, b] = m.f;
  if (a.state === "grab" || b.state === "grab") return;
  if (Math.abs(a.y - b.y) > 1.1) return;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.sqrt(dx * dx + dz * dz) || 0.001;
  const least = a.state === "down" || b.state === "down" ? 0.5 : CLOSEST;
  if (d >= least) return;
  const half = (least - d) / 2 / d;
  a.x -= dx * half;
  a.z -= dz * half;
  b.x += dx * half;
  b.z += dz * half;
}

function keepInside(m) {
  for (const f of m.f) {
    const d = Math.sqrt(f.x * f.x + f.z * f.z);
    if (d <= RING) continue;
    f.x *= RING / d;
    f.z *= RING / d;
    const o = m.f[1 - f.side];
    // Odrzucony na ścianę wisi na niej przez chwilę i można go dobić.
    const slammed = (f.state === "air" && f.vx > 0.05) || (f.state === "hit" && f.push > 0.05);
    if (slammed && !f.walled && !f.out) {
      f.walled = true;
      go(f, "wall");
      f.stun = 38;
      f.push = 0;
      f.y = Math.min(f.y, 0.5);
      harm(m, f, 6);
      m.stop = 6;
      m.events.push({ type: "wall", who: f.side, x: f.x, y: f.y + 1, z: f.z });
    } else if (f.push > 0 && o.state === "attack") {
      // Przy ścianie cofa się bijący, żeby nie dało się dusić bez końca.
      o.push = Math.max(o.push, f.push * 0.8);
      f.push = 0;
    }
  }
}

// ---------- Trafienia ----------

const ducking = (o) =>
  o.state === "crouch" || (o.state === "attack" && o.move.crouch) || (o.state === "block" && o.low);

function guardOf(o) {
  if (o.state === "crouch") return "low";
  if (o.state === "block") return o.down ? "low" : "high";
  if (o.state === "stand" && o.back) return "high";
  return null;
}

// Czy cios dochodzi i z jakim skutkiem: null | "hit" | "block" | "parry" | "throw".
function contact(m, f, o) {
  const { move } = f;
  if (["rise", "grab", "grabbed", "win", "lose"].includes(o.state) || o.out) return null;
  if (move.sure) return "hit";
  const dx = o.x - f.x;
  const dz = o.z - f.z;
  const ahead = dx * f.fx + dz * f.fz;
  const aside = Math.abs(dz * f.fx - dx * f.fz);
  if (ahead < 0 || ahead > move.reach || aside > move.width) return null;

  if (o.state === "down") return (move.ground || move.level === "low") && o.floorHits < 1 && o.t > 3 ? "hit" : null;
  if (move.level === "throw") {
    return ["stand", "block", "dash", "attack"].includes(o.state) && o.y < 0.1 && !ducking(o) ? "throw" : null;
  }
  if (o.state === "air") return move.level === "low" ? (o.y < 0.35 ? "hit" : null) : o.y < 1.5 ? "hit" : null;
  if (move.level === "high" && ducking(o)) return null;
  if (move.level === "low" && o.y > 0.2) return null;
  if (o.state === "attack" && o.move.level === "parry" && move.level !== "low" && o.t >= o.move.start && o.t < o.move.start + o.move.active) return "parry";
  const guard = guardOf(o);
  if (guard === "high" && move.level !== "low") return "block";
  if (guard === "low" && move.level === "low") return "block";
  return "hit";
}

const HEIGHT = { high: 1.52, mid: 1.12, low: 0.35 };

function spot(f, o, level) {
  const low = o.state === "down" ? 0.2 : HEIGHT[level] ?? 1.2;
  return { x: o.x + o.fx * 0.18, y: Math.min(low, o.state === "air" ? 0.9 : 9) + o.y, z: o.z + o.fz * 0.18 };
}

function harm(m, o, dmg) {
  const real = Math.min(o.hp, Math.max(1, Math.round(dmg)));
  o.hp -= real;
  o.comboDamage += real;
  if (m.training && o.hp < 1) o.hp = 1;
  if (o.hp <= 0) knockOut(m, o);
  return real;
}

function knockOut(m, o) {
  if (o.out) return;
  o.out = true;
  if (m.phase === "fight") {
    m.phase = "ko";
    m.t = 0;
  }
}

function fly(o, [vy, vx]) {
  if (o.state !== "air") go(o, "air");
  o.t = 0;
  o.y = Math.max(o.y, 0.02);
  o.vy = vy;
  o.vx = vx;
  o.push = 0;
}

function apply(m, f, how) {
  const o = m.f[1 - f.side];
  const { move } = f;
  const at = spot(f, o, move.level);

  if (how === "parry") {
    f.landed = "block";
    const counter = FIGHTER[o.id].moves[o.move.auto];
    go(f, "hit");
    f.stun = 44;
    f.hurt = "heavy";
    startMove(m, o, counter);
    o.landed = null;
    m.stop = 12;
    m.events.push({ type: "parry", who: o.side, ...at });
    return;
  }

  if (how === "throw") {
    f.landed = "hit";
    go(f, "grab");
    go(o, "grabbed");
    o.push = f.push = 0;
    o.combo = 0;
    o.comboDamage = 0;
    m.events.push({ type: "grab", who: f.side, ...at });
    return;
  }

  const left = total(move) - f.t;
  if (how === "block") {
    f.landed = "block";
    const low = move.level === "low";
    go(o, "block");
    o.low = low;
    o.stun = Math.max(6, left + move.block);
    o.push = move.push * 0.16 * 1.1;
    if (move.armor || move.dmg >= 20) harmChip(m, o, move.dmg * 0.1);
    m.stop = move.dmg >= 18 ? 6 : 4;
    m.events.push({ type: "block", who: f.side, move, power: move.dmg, ...at });
    return;
  }

  // Pancerz: furia i uparte ciosy nie przerywają się po trafieniu.
  if (o.state === "attack" && o.move.armor && o.t < o.move.start + o.move.active && !move.sure) {
    f.landed = "block";
    const dmg = harm(m, o, move.dmg * 0.7);
    if (o.out) fly(o, [0.055, 0.05]);
    m.stop = 5;
    m.events.push({ type: "armor", who: f.side, dmg, ...at });
    return;
  }

  f.landed = "hit";
  const down = o.state === "down";
  const air = o.state === "air" || o.y > 0.12;
  const counter = !move.sure && o.state === "attack" && o.t < o.move.start + o.move.active;
  if (!["hit", "air", "down", "wall"].includes(o.state)) {
    o.combo = 0;
    o.comboDamage = 0;
    o.airHits = 0;
  }
  const scale = move.sure ? 1 : SCALING[Math.min(o.combo, SCALING.length - 1)];
  let dmg = move.dmg * scale * (counter ? 1.2 : 1) * (isFurious(f) ? 1.1 : 1);
  if (down) dmg *= 0.5;
  o.combo += 1;
  const dealt = harm(m, o, dmg);

  if (down) {
    o.floorHits += 1;
    o.t = Math.min(o.t, 8);
  } else if (move.hold && !o.out) {
    if (o.y > 0) fly(o, [0.03, 0]);
    else go(o, "hit");
    o.stun = move.hold;
    o.hurt = move.level === "high" ? "head" : "body";
  } else if (o.out) {
    fly(o, move.pop && move.pop[1] > 0.03 ? move.pop : [0.058, 0.05]);
  } else if (air || o.state === "wall") {
    o.airHits += 1;
    if (move.pop && move.pop[1] > 0.03) fly(o, [move.pop[0] * 0.8, move.pop[1]]);
    else {
      // Podbija tylko do wysokości, na której dosięgnie go następny cios.
      const lift = Math.sqrt(2 * GRAVITY * Math.max(0, 1.3 - o.y));
      fly(o, [Math.max(0.02, Math.min(lift, 0.058 - o.airHits * 0.0065)), 0.01 + move.push * 0.012]);
    }
  } else if (move.pop || (counter && move.dmg >= 19)) {
    fly(o, move.pop ?? [0.046, 0.04]);
  } else {
    go(o, "hit");
    o.stun = Math.max(10, left + move.hit + (counter ? 6 : 0));
    o.hurt = move.dmg >= 17 ? "heavy" : move.level === "high" ? "head" : move.level === "low" ? "legs" : "body";
    o.push = move.push * 0.16;
  }
  const heavy = dealt >= 16 || Boolean(move.pop);
  m.stop = o.out ? 16 : move.hold ? 5 : heavy ? 9 : 6;
  m.events.push({
    type: "hit", who: f.side, move, level: move.level, dmg: dealt, power: move.dmg, heavy, counter,
    combo: o.combo, comboDamage: o.comboDamage, ...at,
  });
  if (move.pop && move.pop[0] > 0.08) m.events.push({ type: "launch", who: f.side });
}

function harmChip(m, o, dmg) {
  // Blok nie kończy rundy: zostaje choć jeden punkt życia.
  o.hp = Math.max(1, o.hp - Math.round(dmg));
}

function strikes(m) {
  const landed = m.f.map((f) => {
    const { move } = f;
    if (f.state !== "attack" || f.landed || move.level === "parry") return null;
    if (f.t < move.start || f.t >= move.start + move.active) return null;
    return contact(m, f, m.f[1 - f.side]);
  });
  // Dwa rzuty naraz odbijają się od siebie.
  if (landed[0] === "throw" && landed[1] === "throw") return breakThrow(m, m.f[0], m.f[1]);
  if (landed[0] && landed[0] !== "throw") apply(m, m.f[0], landed[0]);
  // Drugi cios z tego samego kroku też dochodzi, nawet jeśli pierwszy już trafił (wymiana).
  if (landed[1] && (landed[1] !== "throw" || !landed[0])) {
    const f = m.f[1];
    if (f.state === "attack") apply(m, f, landed[1]);
  }
  if (landed[0] === "throw" && m.f[0].state === "attack" && !landed[1]) apply(m, m.f[0], "throw");
  for (const f of m.f) {
    if (f.state === "attack" && f.move.quake && f.t === f.move.start) m.events.push({ type: "quake", who: f.side, x: f.x + f.fx * 0.6, z: f.z + f.fz * 0.6 });
    if (f.state === "attack" && f.move.steam && f.t === f.move.start) m.events.push({ type: "steam", who: f.side });
  }
}

// ---------- Rzuty ----------

function breakThrow(m, f, o) {
  for (const one of [f, o]) {
    go(one, "hit");
    one.stun = 20;
    one.hurt = "body";
    one.push = 0.07;
  }
  m.events.push({ type: "break", who: o.side, x: (f.x + o.x) / 2, y: 1.3, z: (f.z + o.z) / 2 });
}

function throws(m) {
  for (const f of m.f) {
    if (f.state !== "grab") continue;
    const o = m.f[1 - f.side];
    if (o.state !== "grabbed") {
      if (f.t > THROW_HIT) continue;
      go(f, "stand");
      continue;
    }
    // Przytrzymuje przeciwnika tuż przed sobą.
    const goal = 0.7;
    const d = Math.max(0.001, Math.sqrt((o.x - f.x) ** 2 + (o.z - f.z) ** 2));
    const now = d + (goal - d) * 0.25;
    o.x = f.x + ((o.x - f.x) / d) * now;
    o.z = f.z + ((o.z - f.z) / d) * now;
    const fighting = ["LP", "PP", "rzut"].some((k) => m.tick - f.t - o.press[k] <= 5 || m.tick - o.press[k] < 2);
    if (f.t <= THROW_ESCAPE && fighting && m.phase === "fight") {
      breakThrow(m, f, o);
      return;
    }
    if (f.t === THROW_HIT) {
      const move = FIGHTER[f.id].moves.rzut;
      go(o, "down");
      o.floorHits = 1; // po rzucie nie ma darmowego dobijania
      o.combo = 1;
      o.comboDamage = 0;
      const dealt = harm(m, o, move.dmg * (isFurious(f) ? 1.1 : 1));
      o.push = 0.12;
      m.stop = 10;
      m.events.push({
        type: "hit", who: f.side, move, level: "throw", dmg: dealt, power: 34, heavy: true, counter: false, combo: 1, comboDamage: dealt,
        x: o.x, y: 0.2, z: o.z,
      });
    }
  }
}

export const THROW = { length: THROW_LENGTH, hit: THROW_HIT, escape: THROW_ESCAPE };

// ---------- Runda ----------

function finishRound(m, winner, how) {
  m.result = { winner, how, perfect: winner !== null && m.f[winner].hp === FIGHTER[m.f[winner].id].hp };
  if (winner !== null) m.score[winner] += 1;
  m.events.push({ type: "result", ...m.result });
}

function referee(m) {
  m.t += 1;
  if (m.phase === "intro") {
    if (m.t === INTRO - 34) m.events.push({ type: "fight" });
    if (m.t >= INTRO) {
      m.phase = "fight";
      m.t = 0;
    }
    return;
  }
  if (m.phase === "fight") {
    if (m.seconds) m.clock -= 1;
    if (m.training) {
      // Na treningu życie wraca, gdy przeciwnik stanie na nogi.
      for (const f of m.f) if (loose(f) && f.t > 20 && !m.f.some((o) => o.furyUsed && o.state === "attack")) f.hp = Math.min(FIGHTER[f.id].hp, f.hp + 3);
      for (const f of m.f) if (loose(f) && f.hp === FIGHTER[f.id].hp) f.furyUsed = false;
    }
    if (m.seconds && m.clock <= 0) {
      m.clock = 0;
      m.phase = "ko";
      m.t = 0;
      m.timeUp = true;
    }
    return;
  }
  if (m.phase === "ko") {
    // Chwila na upadek, potem wynik rundy i gesty zawodników.
    if (m.t === 70) {
      const [a, b] = m.f.map((f) => f.hp / FIGHTER[f.id].hp);
      const both = m.f.every((f) => f.out);
      const winner = both || a === b ? null : a > b ? 0 : 1;
      finishRound(m, winner, m.f.some((f) => f.out) ? (both ? "double" : "ko") : "time");
      m.timeUp = false;
    }
    if (m.t >= 70 && m.result) {
      for (const f of m.f) {
        if (f.out || !["stand", "crouch"].includes(f.state)) continue;
        go(f, m.result.winner === f.side ? "win" : "lose");
      }
    }
    if (m.t >= 250) {
      const winner = m.score.findIndex((s) => s >= m.wins);
      if (winner >= 0) {
        m.phase = "over";
        m.winner = winner;
        m.t = 0;
        m.events.push({ type: "over", winner });
      } else {
        startRound(m);
      }
    }
  }
}

// inputs: [maska pierwszego, maska drugiego], bity z KEY.
export function step(m, inputs) {
  m.tick += 1;
  m.f.forEach((f, i) => readInput(m, f, inputs[i] | 0));
  if (m.stop > 0) {
    // Zatrzymanie przy trafieniu, żeby cios było czuć. Wciśnięcia czekają razem z walką.
    m.stop -= 1;
    for (const f of m.f) {
      for (const key of HITS) f.press[key] += 1;
      for (const wish of ["armedAt", "stepAt", "dashAt", "hopAt", "tapF", "tapB"]) f[wish] += 1;
    }
    return;
  }
  for (const f of m.f) control(m, f);
  for (const f of m.f) travel(m, f);
  throws(m);
  keepApart(m);
  keepInside(m);
  faceEachOther(m);
  strikes(m);
  for (const f of m.f) {
    if (["stand", "crouch", "block"].includes(f.state)) {
      f.airHits = 0;
      f.floorHits = 0;
      f.walled = false;
    }
  }
  referee(m);
}
