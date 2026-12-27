// Zasady i fizyka Bitwy, bez rysowania ekranu.
//
// Obie strony liczą turę same: telefon gracza, który ma ruch, wysyła tylko swoje sterowanie
// z numerem kroku, a drugi telefon odtwarza z niego dokładnie tę samą symulację. Dlatego:
// - czas płynie w stałych krokach (TPS na sekundę),
// - liczymy tylko działaniami, które każda przeglądarka wykonuje identycznie (+ - * / i Math.sqrt);
//   sinus i cosinus są tu własne, bo Math.sin może się różnić w ostatniej cyfrze,
// - losowość pochodzi z ziarna zapisanego w stanie gry.
//
// Stan między turami (snapshot) to zwykły JSON. createTurn(snapshot) zaczyna turę,
// input(turn, zdarzenie) i step(turn) ją prowadzą, a po turn.done wynik daje nextSnapshot(turn).

export const W = 1600;
export const H = 800;
export const TPS = 60;
export const R = 9;               // promień żuka
export const TEAMS = ["a", "b"];
export const PER_TEAM = 4;
export const TURN_SECONDS = 45;
export const RETREAT_SECONDS = 4;
export const SUDDEN_DEATH_TURN = 24;
export const START_HP = 100;
export const START_WATER = H - 34;
export const ROPE_MAX = 260;

const GRAVITY = 0.16;
const MAX_SPEED = 11;
const SAFE_FALL = 5.4;

export const WEAPONS = [
  { id: "rakieta", name: "Rakieta", ammo: -1, aim: true, charge: true, hint: "Przytrzymaj „Ognia”, żeby nabrać mocy. Znosi ją wiatr." },
  { id: "granat", name: "Granat", ammo: -1, aim: true, charge: true, fuse: true, hint: "Odbija się i wybucha po ustawionym czasie." },
  { id: "srutowka", name: "Śrutówka", ammo: -1, aim: true, hint: "Dwa strzały w turze, prosto do celu." },
  { id: "kopniak", name: "Kopniak", ammo: -1, hint: "Posyła stojącego obok w powietrze, najlepiej do wody." },
  { id: "szyszka", name: "Szyszka", ammo: 2, aim: true, charge: true, fuse: true, hint: "Po wybuchu rozsypuje pięć łusek." },
  { id: "dynamit", name: "Dynamit", ammo: 1, hint: "Kładziesz pod nogami i uciekasz." },
  { id: "nalot", name: "Nalot", ammo: 1, target: true, hint: "Dotknij miejsca na mapie, potem „Ognia”." },
  { id: "palnik", name: "Palnik", ammo: 3, hint: "Wypala tunel przed siebie. Celownikiem ustawisz kierunek." },
  { id: "lina", name: "Lina", ammo: 3, aim: true, tool: true, hint: "Bujaj się strzałkami, góra i dół zmieniają długość. „Ognia” puszcza." },
  { id: "plecak", name: "Plecak", ammo: 2, tool: true, hint: "Plecak rakietowy: trzymaj „Skok”, żeby lecieć w górę." },
  { id: "teleport", name: "Teleport", ammo: 2, target: true, hint: "Dotknij wolnego miejsca, potem „Ognia”." },
  { id: "pas", name: "Pas", ammo: -1, hint: "Kończy turę." },
];
const WEAPON = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

const NAMES = {
  a: ["Bronek", "Kazik", "Halina", "Zdzich"],
  b: ["Grażka", "Mietek", "Tola", "Rysiek"],
};

// ---------- Liczby ----------

const PI = 3.141592653589793;

export function sin(a) {
  a = a - 2 * PI * Math.floor((a + PI) / (2 * PI)); // do przedziału [-π, π)
  if (a > PI / 2) a = PI - a;
  else if (a < -PI / 2) a = -PI - a;
  const x = a * a;
  return a * (1 - (x / 6) * (1 - (x / 20) * (1 - (x / 42) * (1 - (x / 72) * (1 - x / 110)))));
}
export const cos = (a) => sin(a + PI / 2);

const length = (x, y) => Math.sqrt(x * x + y * y);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const round2 = (v) => Math.round(v * 100) / 100;

// mulberry32: stan losowania trzymany w obiekcie, żeby trafiał do snapshotu.
function random(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randomInt = (holder, lo, hi) => lo + Math.floor(random(holder) * (hi - lo + 1));

// ---------- Teren ----------

function fillCircle(mask, cx, cy, r, value) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) mask[y * W + x] = value;
    }
  }
}

// Wyspa z pagórkami, kilkoma jaskiniami i wiszącymi skałami. Ta sama dla tego samego ziarna.
export function generateTerrain(seed) {
  const g = { rng: seed | 0 };
  const mask = new Uint8Array(W * H);
  const waves = [
    [70 + random(g) * 50, 0.004 + random(g) * 0.003, random(g) * 6],
    [30 + random(g) * 40, 0.009 + random(g) * 0.006, random(g) * 6],
    [8 + random(g) * 14, 0.025 + random(g) * 0.02, random(g) * 6],
  ];
  const base = 440 + random(g) * 80;
  for (let x = 0; x < W; x++) {
    let top = base;
    for (const [amp, freq, phase] of waves) top += amp * sin(x * freq + phase);
    // Brzegi schodzą do morza.
    const edge = Math.min(x, W - 1 - x);
    if (edge < 190) top += ((190 - edge) * (190 - edge)) / 80;
    for (let y = Math.max(150, Math.round(top)); y < H; y++) mask[y * W + x] = 1;
  }
  const islands = randomInt(g, 3, 5);
  for (let i = 0; i < islands; i++) {
    let x = 220 + random(g) * (W - 440);
    const y = 180 + random(g) * 130;
    const blobs = randomInt(g, 3, 7);
    for (let j = 0; j < blobs; j++) {
      fillCircle(mask, x, y + random(g) * 14 - 7, 14 + random(g) * 20, 1);
      x += 18 + random(g) * 14;
    }
  }
  const caves = randomInt(g, 4, 7);
  for (let i = 0; i < caves; i++) {
    let x = 200 + random(g) * (W - 400);
    let y = 500 + random(g) * 200;
    for (let j = 0; j < 4; j++) {
      fillCircle(mask, x, y, 18 + random(g) * 28, 0);
      x += random(g) * 60 - 30;
      y += random(g) * 30 - 15;
    }
  }
  return mask;
}

export function carve(mask, [x, y, r]) {
  fillCircle(mask, x, y, r, 0);
}

export function solid(mask, x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (xi < 0 || xi >= W || yi < 0 || yi >= H) return false;
  return mask[yi * W + xi] === 1;
}

const RING = Array.from({ length: 16 }, (_, i) => {
  const a = (i * PI) / 8;
  return [Math.round(cos(a) * R * 1000) / 1000, Math.round(sin(a) * R * 1000) / 1000];
});

// Czy żuk stojący środkiem w (x, y) wchodzi w teren.
function blocked(mask, x, y) {
  if (solid(mask, x, y)) return true;
  for (const [dx, dy] of RING) if (solid(mask, x + dx, y + dy)) return true;
  return false;
}
const grounded = (mask, bug) => blocked(mask, bug.x, bug.y + 1);

// ---------- Stan między turami ----------

export function newGame(seed) {
  const s = {
    seed: seed | 0,
    rng: (seed | 0) ^ 0x5bd1e995,
    craters: [],
    bugs: [],
    crates: [],
    ammo: { a: startAmmo(), b: startAmmo() },
    water: START_WATER,
    turnNo: 0,
    team: "a",
    activeId: 0,
    nextIdx: { a: 0, b: 0 },
    wind: 0,
    winner: null,
  };
  const mask = generateTerrain(s.seed);
  // Żuki stają na przemian w równo rozłożonych miejscach.
  const slots = PER_TEAM * 2;
  const order = [];
  for (let i = 0; i < slots; i++) order.push(i);
  for (let i = slots - 1; i > 0; i--) {
    const j = randomInt(s, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < slots; i++) {
    const team = i < PER_TEAM ? "a" : "b";
    const index = i % PER_TEAM;
    const center = 150 + ((order[i] + 0.5) * (W - 300)) / slots;
    const spot = findSpot(s, mask, center, (W - 300) / slots / 2 - 14, s.bugs);
    s.bugs.push({ id: i, team, name: NAMES[team][index], x: spot.x, y: spot.y, hp: START_HP, dead: false, facing: spot.x < W / 2 ? 1 : -1 });
  }
  s.wind = randomInt(s, -10, 10);
  s.activeId = 0;
  s.nextIdx.a = 1;
  return s;
}

function startAmmo() {
  return Object.fromEntries(WEAPONS.filter((w) => w.ammo >= 0).map((w) => [w.id, w.ammo]));
}

function findSpot(holder, mask, center, spread, others) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const x = Math.round(clamp(center + (random(holder) * 2 - 1) * spread * (attempt > 60 ? 4 : 1), 60, W - 60));
    let y = 40 + Math.floor(random(holder) * 380);
    if (blocked(mask, x, y)) continue;
    while (y < START_WATER - 20 && !blocked(mask, x, y + 1)) y++;
    if (y >= START_WATER - 20) continue;
    if (others.some((o) => length(o.x - x, o.y - y) < 40)) continue;
    return { x, y };
  }
  // Bardzo mało miejsca: zrzut z góry, pofrunie na dół w pierwszej turze.
  return { x: Math.round(clamp(center, 60, W - 60)), y: 60 };
}

// ---------- Tura ----------

export function createTurn(snapshot, mask) {
  const s = JSON.parse(JSON.stringify(snapshot));
  if (!mask) {
    mask = generateTerrain(s.seed);
    for (const crater of s.craters) carve(mask, crater);
  }
  for (const bug of s.bugs) {
    bug.vx = 0;
    bug.vy = 0;
    bug.moving = !bug.dead && !grounded(mask, bug);
    bug.peak = 0;
  }
  return {
    s,
    mask,
    tick: 0,
    phase: "aim",           // aim (czas na ruch) | retreat (ucieczka) | settle (wszystko opada) | done
    timer: TURN_SECONDS * TPS,
    keys: {},
    weapon: "rakieta",
    aim: 20,                // stopnie nad poziomem, w stronę, w którą patrzy żuk
    fuse: 3,
    charging: false,
    power: 0,
    target: null,
    shots: 0,               // strzały śrutówki
    shot: false,            // w tej turze już użyto broni
    hurt: false,            // aktywny żuk oberwał: koniec jego ruchu
    projectiles: [],
    rope: null,
    jet: 0,                 // paliwo plecaka
    jetOn: false,
    torch: null,
    plane: null,
    quiet: 0,
    done: false,
    fx: [],                 // zdarzenia dla ekranu (wybuchy, napisy, dźwięki), nie wpływają na grę
  };
}

export const activeBug = (t) => t.s.bugs[t.s.activeId];
const controllable = (t) => {
  const bug = activeBug(t);
  return !bug.dead && !t.hurt && (t.phase === "aim" || t.phase === "retreat");
};

export function ammoLeft(t, id, team = t.s.team) {
  return WEAPON[id].ammo < 0 ? -1 : t.s.ammo[team][id];
}

// Sterowanie: [nazwa, wartość, wartość2]. Ta sama kolejność zdarzeń daje tę samą turę.
export function input(t, [name, a, b]) {
  if (t.done) return;
  if (name === "down" || name === "up") {
    const down = name === "down";
    t.keys[a] = down;
    if (a === "fire") return down ? firePressed(t) : fireReleased(t);
    if (!down || !controllable(t)) return;
    if (a === "jump") jump(t, false);
    if (a === "flip") jump(t, true);
    return;
  }
  if (!controllable(t)) return;
  if (name === "weapon") {
    const weapon = WEAPON[a];
    if (!weapon || t.phase !== "aim" || t.charging || t.torch || t.plane || ammoLeft(t, a) === 0) return;
    if (t.shots > 0) return; // zaczęta śrutówka musi się skończyć
    t.weapon = a;
    t.target = null;
  } else if (name === "fuse") {
    t.fuse = clamp(Math.round(a), 1, 5);
  } else if (name === "aim") {
    if (b === 1 || b === -1) activeBug(t).facing = b;
    t.aim = clamp(Math.round(a), -90, 90);
  } else if (name === "target") {
    if (WEAPON[t.weapon].target && t.phase === "aim") t.target = [clamp(Math.round(a), 0, W - 1), clamp(Math.round(b), 0, H - 1)];
  }
}

function jump(t, backwards) {
  const bug = activeBug(t);
  if (t.rope || t.jetOn || bug.moving || t.torch || !grounded(t.mask, bug)) return;
  bug.moving = true;
  bug.vx = bug.facing * (backwards ? -1.1 : 2.1);
  bug.vy = backwards ? -4.6 : -3.2;
  bug.y -= 1;
  t.fx.push({ type: "sound", name: "jump" });
}

function spend(t, id) {
  if (WEAPON[id].ammo >= 0) t.s.ammo[t.s.team][id] -= 1;
}

function aimVector(t) {
  const a = (t.aim * PI) / 180;
  return [cos(a) * activeBug(t).facing, -sin(a)];
}

function firePressed(t) {
  if (t.rope) return releaseRope(t);
  if (!controllable(t) || t.phase !== "aim" || t.torch || t.plane) return;
  const weapon = WEAPON[t.weapon];
  if (ammoLeft(t, weapon.id) === 0) return;
  if (weapon.charge) {
    t.charging = true;
    t.power = 0;
  } else {
    use(t, weapon.id);
  }
}

function fireReleased(t) {
  if (!t.charging) return;
  t.charging = false;
  if (controllable(t) && t.phase === "aim") launch(t);
}

function launch(t) {
  const bug = activeBug(t);
  const [dx, dy] = aimVector(t);
  const speed = 3 + t.power * 9.5;
  const kind = t.weapon === "rakieta" ? "rocket" : t.weapon === "granat" ? "grenade" : "cone";
  spend(t, t.weapon);
  t.projectiles.push({
    kind,
    x: bug.x + dx * (R + 3),
    y: bug.y + dy * (R + 3),
    vx: dx * speed,
    vy: dy * speed,
    fuse: kind === "rocket" ? 0 : t.fuse * TPS,
    age: 0,
  });
  t.power = 0;
  t.fx.push({ type: "sound", name: "shot" });
  finishAttack(t);
}

function finishAttack(t) {
  t.shot = true;
  t.phase = "retreat";
  t.timer = RETREAT_SECONDS * TPS;
  t.charging = false;
  if (t.rope) t.rope = null;
}

function use(t, id) {
  const bug = activeBug(t);
  const [dx, dy] = aimVector(t);
  if (id === "srutowka") {
    let x = bug.x + dx * (R + 2);
    let y = bug.y + dy * (R + 2);
    let steps = 0;
    for (; steps < 700; steps++) {
      if (solid(t.mask, x, y) || y > t.s.water) break;
      if (t.s.bugs.some((o) => !o.dead && o !== bug && length(o.x - x, o.y - y) <= R + 1)) break;
      x += dx * 2;
      y += dy * 2;
    }
    t.fx.push({ type: "beam", x0: bug.x, y0: bug.y, x1: x, y1: y });
    t.fx.push({ type: "sound", name: "shot" });
    if (steps < 700 && y <= t.s.water) explode(t, x, y, 17, 25, 4);
    t.shots += 1;
    if (t.shots >= 2 || t.hurt) finishAttack(t);
  } else if (id === "kopniak") {
    for (const other of t.s.bugs) {
      if (other.dead || other === bug) continue;
      const front = (other.x - bug.x) * bug.facing;
      if (front < -4 || front > R * 3 || other.y - bug.y > R * 2 || bug.y - other.y > R * 2) continue;
      damage(t, other, 30);
      push(other, bug.facing * 6.5, -4);
    }
    t.fx.push({ type: "punch", x: bug.x + bug.facing * R * 2, y: bug.y });
    t.fx.push({ type: "sound", name: "punch" });
    finishAttack(t);
  } else if (id === "dynamit") {
    spend(t, id);
    t.projectiles.push({ kind: "dynamite", x: bug.x + bug.facing * 6, y: bug.y, vx: 0, vy: 0, fuse: 5 * TPS, age: 0 });
    finishAttack(t);
  } else if (id === "nalot") {
    if (!t.target) return;
    spend(t, id);
    const dir = bug.facing;
    t.plane = { x: t.target[0] - dir * 340, dir, drops: 0, goal: t.target[0] };
    t.target = null;
    t.fx.push({ type: "sound", name: "plane" });
    finishAttack(t);
  } else if (id === "palnik") {
    if (bug.moving) return;
    spend(t, id);
    const a = (clamp(t.aim, -45, 45) * PI) / 180;
    t.torch = { dx: cos(a) * bug.facing, dy: -sin(a), left: 100 };
    t.shot = true;
    t.fx.push({ type: "sound", name: "torch" });
  } else if (id === "lina") {
    let x = bug.x;
    let y = bug.y;
    let dist = 0;
    for (; dist < ROPE_MAX; dist += 2) {
      x = bug.x + dx * dist;
      y = bug.y + dy * dist;
      if (solid(t.mask, x, y)) break;
    }
    if (dist >= ROPE_MAX || dist < R) return t.fx.push({ type: "sound", name: "miss" });
    spend(t, id);
    t.rope = { x, y, len: dist };
    bug.moving = true;
    t.fx.push({ type: "sound", name: "rope" });
  } else if (id === "plecak") {
    if (t.jetOn) {
      t.jetOn = false;
      t.weapon = "rakieta";
      return;
    }
    spend(t, id);
    t.jetOn = true;
    t.jet = 4 * TPS;
  } else if (id === "teleport") {
    if (!t.target) return;
    const [x, y] = t.target;
    if (x < R || x > W - R || y > t.s.water - R || blocked(t.mask, x, y)) return t.fx.push({ type: "sound", name: "miss" });
    spend(t, id);
    t.fx.push({ type: "poof", x: bug.x, y: bug.y }, { type: "poof", x, y }, { type: "sound", name: "teleport" });
    Object.assign(bug, { x, y, vx: 0, vy: 0, peak: 0, moving: true });
    t.target = null;
    finishAttack(t);
  } else if (id === "pas") {
    t.shot = true;
    t.phase = "settle";
  }
}

function releaseRope(t) {
  t.rope = null;
  if (ammoLeft(t, "lina") === 0) t.weapon = "rakieta";
}

function push(bug, vx, vy) {
  bug.vx = clamp(bug.vx + vx, -MAX_SPEED, MAX_SPEED);
  bug.vy = clamp(bug.vy + vy, -MAX_SPEED, MAX_SPEED);
  bug.moving = true;
  bug.peak = 0;
}

function damage(t, bug, amount) {
  if (bug.dead || amount <= 0) return;
  bug.hp = Math.max(0, bug.hp - amount);
  t.fx.push({ type: "text", x: bug.x, y: bug.y - R - 12, text: `-${amount}`, team: bug.team });
  if (bug.id === t.s.activeId) {
    t.hurt = true;
    t.charging = false;
    t.rope = null;
    t.jetOn = false;
    t.torch = null;
    if (t.phase !== "done") t.phase = "settle";
  }
}

export function explode(t, x, y, radius, power, knock) {
  const crater = [Math.round(x), Math.round(y), Math.round(radius)];
  t.s.craters.push(crater);
  carve(t.mask, crater);
  t.fx.push({ type: "boom", x: crater[0], y: crater[1], r: crater[2] }, { type: "sound", name: "boom", r: radius });
  const reach = radius * 1.7;
  for (const bug of t.s.bugs) {
    if (bug.dead) continue;
    const dx = bug.x - x;
    const dy = bug.y - y;
    const dist = length(dx, dy);
    if (dist >= reach) continue;
    const force = 1 - (dist > R ? dist - R : 0) / reach;
    damage(t, bug, Math.round(power * force));
    const d = dist || 1;
    push(bug, (dx / d) * knock * force, (dy / d) * knock * force - knock * 0.45 * force);
  }
  for (const p of t.projectiles) {
    const dx = p.x - x;
    const dy = p.y - y;
    const dist = length(dx, dy);
    if (dist > 0 && dist < reach) {
      p.vx += (dx / dist) * 3;
      p.vy += (dy / dist) * 3 - 1;
    }
  }
  const hit = t.s.crates.filter((c) => length(c.x - x, c.y - y) < radius + 8);
  if (hit.length) t.s.crates = t.s.crates.filter((c) => !hit.includes(c));
}

// ---------- Ruch ----------

function walk(t, bug, dir) {
  bug.facing = dir;
  if (t.tick % 2) return;
  const x = bug.x + dir;
  if (x < R || x > W - R) return;
  // Wejście na stopień do 7 px albo zejście do 6 px; niżej to już spadanie.
  for (let dy = 0; dy <= 7; dy++) {
    if (!blocked(t.mask, x, bug.y - dy)) {
      bug.x = x;
      bug.y -= dy;
      let down = 0;
      while (down < 6 && !blocked(t.mask, bug.x, bug.y + 1)) {
        bug.y += 1;
        down++;
      }
      if (!grounded(t.mask, bug)) {
        bug.moving = true;
        bug.vx = dir * 0.8;
        bug.vy = 0;
        bug.peak = 0;
      }
      return;
    }
  }
}

function drown(t, bug) {
  bug.dead = true;
  bug.hp = 0;
  bug.moving = false;
  bug.drowned = true;
  t.fx.push({ type: "splash", x: bug.x, y: t.s.water }, { type: "sound", name: "splash" });
  if (bug.id === t.s.activeId) {
    t.hurt = true;
    t.rope = null;
    t.jetOn = false;
    t.phase = "settle";
  }
}

// Przesuwa ciało o (vx, vy) małymi krokami; zwraca normalną terenu przy zderzeniu.
function advance(t, body, radiusBlocked) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(body.vx), Math.abs(body.vy))));
  for (let i = 0; i < steps; i++) {
    const x = body.x + body.vx / steps;
    const y = body.y + body.vy / steps;
    if (radiusBlocked(x, y)) return normalAt(t.mask, x, y);
    body.x = x;
    body.y = y;
  }
  return null;
}

function normalAt(mask, x, y) {
  let nx = 0;
  let ny = 0;
  for (const [dx, dy] of RING) {
    if (solid(mask, x + dx, y + dy)) {
      nx -= dx;
      ny -= dy;
    }
  }
  const d = length(nx, ny);
  return d > 0.01 ? [nx / d, ny / d] : [0, -1];
}

function bounce(body, [nx, ny], keep) {
  const dot = body.vx * nx + body.vy * ny;
  body.vx = (body.vx - 2 * dot * nx) * keep;
  body.vy = (body.vy - 2 * dot * ny) * keep;
}

function stepBug(t, bug) {
  if (bug.dead) return;
  const active = bug.id === t.s.activeId && controllable(t);
  const roped = active && t.rope;
  if (!bug.moving) {
    if (!grounded(t.mask, bug)) {
      bug.moving = true;
      bug.vx = 0;
      bug.vy = 0;
      bug.peak = 0;
    } else {
      if (active && t.jetOn && t.keys.jump && t.jet > 0) {
        bug.moving = true;
        bug.y -= 1;
      } else if (active && !t.torch && !t.charging) {
        const dir = (t.keys.right ? 1 : 0) - (t.keys.left ? 1 : 0);
        if (dir) walk(t, bug, dir);
      }
      if (!bug.moving) return;
    }
  }
  bug.vy = Math.min(MAX_SPEED, bug.vy + GRAVITY);
  if (active && t.jetOn && t.jet > 0) {
    const side = (t.keys.right ? 1 : 0) - (t.keys.left ? 1 : 0);
    if (t.keys.jump) {
      bug.vy = Math.max(-3.2, bug.vy - 0.34);
      t.jet -= 1;
    }
    if (side) {
      bug.facing = side;
      bug.vx = clamp(bug.vx + side * 0.09, -3, 3);
      t.jet -= 0.5;
    }
  }
  if (roped) {
    const side = (t.keys.right ? 1 : 0) - (t.keys.left ? 1 : 0);
    if (side) {
      bug.facing = side;
      bug.vx += side * 0.07;
    }
    if (t.keys.aimUp) t.rope.len = Math.max(20, t.rope.len - 1.8);
    if (t.keys.aimDown) t.rope.len = Math.min(ROPE_MAX, t.rope.len + 1.8);
    bug.vx *= 0.996;
    bug.vy *= 0.996;
    const nx = bug.x + bug.vx;
    const ny = bug.y + bug.vy;
    const dx = nx - t.rope.x;
    const dy = ny - t.rope.y;
    const d = length(dx, dy);
    if (d > t.rope.len) {
      // Lina jest napięta: ściągamy żuka na okrąg i zostawiamy tylko ruch po nim.
      const pull = d - t.rope.len;
      bug.vx -= (dx / d) * pull;
      bug.vy -= (dy / d) * pull;
    }
  }
  const speed = length(bug.vx, bug.vy);
  const normal = advance(t, bug, (x, y) => blocked(t.mask, x, y));
  if (normal) {
    const impact = Math.max(0, -(bug.vx * normal[0] + bug.vy * normal[1]));
    if (roped) {
      bounce(bug, normal, 0.4);
    } else {
      // Obrażenia od upadku.
      if (impact > SAFE_FALL && !t.jetOn) damage(t, bug, Math.min(45, Math.round((impact - SAFE_FALL) * 7) + 2));
      if (speed < 2.2 || impact < 1.6) {
        if (normal[1] < -0.5 && grounded(t.mask, bug)) {
          bug.vx = 0;
          bug.vy = 0;
          bug.moving = false;
        } else {
          bounce(bug, normal, 0.35);
        }
      } else {
        bounce(bug, normal, 0.3);
      }
    }
  }
  // Zakleszczony w szczelinie: po chwili bezruchu uznajemy, że stoi.
  if (!roped && bug.moving) {
    bug.peak = length(bug.vx, bug.vy) < 0.6 || speed < 0.6 ? bug.peak + 1 : 0;
    if (bug.peak > 40) {
      bug.moving = false;
      bug.vx = 0;
      bug.vy = 0;
      while (!grounded(t.mask, bug) && bug.y < t.s.water) bug.y += 1;
    }
  }
  if (bug.y > t.s.water || bug.x < -40 || bug.x > W + 40) drown(t, bug);
}

function stepProjectile(t, p) {
  p.age += 1;
  if (p.kind === "rocket") p.vx += t.s.wind * 0.0045;
  p.vy = Math.min(MAX_SPEED + 2, p.vy + GRAVITY);
  const hitsTerrain = (x, y) => solid(t.mask, x, y) || solid(t.mask, x, y + 3) || solid(t.mask, x - 3, y) || solid(t.mask, x + 3, y);
  const contact = p.kind === "rocket" || p.kind === "bomb";

  if (contact) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) / 2));
    for (let i = 0; i < steps; i++) {
      p.x += p.vx / steps;
      p.y += p.vy / steps;
      const onBug = t.s.bugs.some((b) => !b.dead && length(b.x - p.x, b.y - p.y) <= R + 2 && !(p.age < 6 && b.id === t.s.activeId));
      if (onBug || solid(t.mask, p.x, p.y)) {
        explode(t, p.x, p.y, p.kind === "bomb" ? 26 : 38, p.kind === "bomb" ? 26 : 48, p.kind === "bomb" ? 4.5 : 6);
        return false;
      }
    }
  } else {
    const normal = advance(t, p, hitsTerrain);
    if (normal) {
      if (p.kind === "shard") {
        explode(t, p.x, p.y, 20, 18, 4);
        return false;
      }
      if (p.kind === "dynamite") {
        p.vx = 0;
        p.vy = 0;
      } else {
        if (length(p.vx, p.vy) > 2) t.fx.push({ type: "sound", name: "tick" });
        bounce(p, normal, 0.55);
      }
    }
    if (p.kind === "shard") {
      if (p.age > 8 && t.s.bugs.some((b) => !b.dead && length(b.x - p.x, b.y - p.y) <= R + 2)) {
        explode(t, p.x, p.y, 20, 18, 4);
        return false;
      }
    } else {
      p.fuse -= 1;
      if (p.fuse <= 0) {
        if (p.kind === "dynamite") explode(t, p.x, p.y, 62, 70, 8);
        else explode(t, p.x, p.y, p.kind === "cone" ? 28 : 36, p.kind === "cone" ? 28 : 45, 5.5);
        if (p.kind === "cone") {
          for (let i = 0; i < 5; i++) {
            t.projectiles.push({ kind: "shard", x: p.x, y: p.y - 6, vx: (i - 2) * 1.2 + random(t.s) - 0.5, vy: -3.5 - random(t.s) * 2, fuse: 0, age: 0 });
          }
        }
        return false;
      }
    }
  }
  if (p.y > t.s.water) {
    t.fx.push({ type: "splash", x: p.x, y: t.s.water }, { type: "sound", name: "splash" });
    return false;
  }
  return p.x > -400 && p.x < W + 400;
}

function stepPlane(t) {
  const plane = t.plane;
  plane.x += plane.dir * 5;
  const next = plane.goal - plane.dir * (150 - plane.drops * 28);
  if (plane.drops < 5 && (plane.x - next) * plane.dir >= 0) {
    t.projectiles.push({ kind: "bomb", x: plane.x, y: 16, vx: plane.dir * 2.4, vy: 1, fuse: 0, age: 0 });
    plane.drops += 1;
  }
  if ((plane.x - plane.goal) * plane.dir > 420) t.plane = null;
}

function stepTorch(t) {
  const bug = activeBug(t);
  const torch = t.torch;
  torch.left -= 1;
  if (torch.left % 4 === 0) {
    const crater = [Math.round(bug.x + torch.dx * 8), Math.round(bug.y + torch.dy * 8), R + 4];
    t.s.craters.push(crater);
    carve(t.mask, crater);
    for (const other of t.s.bugs) {
      if (other === bug || other.dead || length(other.x - bug.x, other.y - bug.y) > R * 2.4 || torch.hit?.includes(other.id)) continue;
      (torch.hit ??= []).push(other.id);
      damage(t, other, 15);
      push(other, torch.dx * 3, -2.5);
    }
  }
  const x = bug.x + torch.dx * 0.8;
  const y = bug.y + torch.dy * 0.8;
  if (x > R && x < W - R && !blocked(t.mask, x, y)) {
    bug.x = x;
    bug.y = y;
    bug.moving = false;
  }
  if (torch.left <= 0) {
    t.torch = null;
    finishAttack(t);
  }
}

function collectCrates(t) {
  const bug = activeBug(t);
  if (bug.dead) return;
  t.s.crates = t.s.crates.filter((crate) => {
    if (length(crate.x - bug.x, crate.y - bug.y) > R + 10) return true;
    if (crate.gift === "hp") {
      bug.hp += 30;
      t.fx.push({ type: "text", x: bug.x, y: bug.y - R - 12, text: "+30", team: bug.team });
    } else {
      t.s.ammo[bug.team][crate.gift] += 1;
      t.fx.push({ type: "text", x: bug.x, y: bug.y - R - 12, text: `+1 ${WEAPON[crate.gift].name}`, team: bug.team });
    }
    t.fx.push({ type: "sound", name: "pickup" });
    return false;
  });
}

function stepCrates(t) {
  for (const crate of t.s.crates) {
    if (!solid(t.mask, crate.x, crate.y + 8)) crate.y += 1;
  }
  t.s.crates = t.s.crates.filter((c) => c.y < t.s.water);
}

export function step(t) {
  if (t.done) return;
  t.tick += 1;
  const bug = activeBug(t);

  if (controllable(t)) {
    if (!t.rope) {
      if (t.keys.aimUp) t.aim = Math.min(90, t.aim + 1);
      if (t.keys.aimDown) t.aim = Math.max(-90, t.aim - 1);
    }
    if (t.charging) {
      t.power = Math.min(1, t.power + 1 / 80);
      if (t.power >= 1) fireReleased(t);
    }
    if (t.jetOn && (t.jet <= 0 || (!bug.moving && !t.keys.jump && t.jet < 4 * TPS))) {
      t.jetOn = false;
      t.weapon = "rakieta";
    }
  }
  if (t.torch) stepTorch(t);
  if (t.plane) stepPlane(t);
  for (const other of t.s.bugs) stepBug(t, other);
  collectCrates(t);
  // Odłamki dodane w trakcie tego kroku zaczynają lecieć od następnego.
  const flying = t.projectiles;
  t.projectiles = [];
  for (const p of flying) if (stepProjectile(t, p)) t.projectiles.push(p);
  stepCrates(t);

  if (t.phase === "aim" || t.phase === "retreat") {
    if (t.phase === "aim" && !t.torch) t.timer -= 1;
    if (t.phase === "retreat") t.timer -= 1;
    if (t.timer <= 0) {
      t.phase = "settle";
      t.charging = false;
      t.rope = null;
      t.jetOn = false;
      t.torch = null;
    } else if (bug.dead) {
      t.phase = "settle";
    }
  } else if (t.phase === "settle") {
    settle(t);
  }
}

function settle(t) {
  const busy = t.projectiles.length || t.plane || t.s.bugs.some((b) => !b.dead && b.moving);
  t.quiet = busy ? 0 : t.quiet + 1;
  if (t.quiet < TPS * 0.75) return;
  // Pokonane żuki wybuchają po kolei i zostawiają kamień.
  const fallen = t.s.bugs.find((b) => !b.dead && b.hp <= 0);
  if (fallen) {
    fallen.dead = true;
    explode(t, fallen.x, fallen.y, 24, 20, 4);
    t.quiet = 0;
    return;
  }
  t.done = true;
  t.phase = "done";
}

const alive = (s, team) => s.bugs.filter((b) => b.team === team && !b.dead);

// Stan na początek następnej tury: kto gra, którym żukiem, jaki wiatr, skrzynki i woda.
export function nextSnapshot(t) {
  const s = JSON.parse(JSON.stringify(t.s));
  s.bugs = s.bugs.map(({ id, team, name, x, y, hp, dead, drowned, facing }) => ({
    id, team, name, x: round2(x), y: round2(y), hp, dead, facing, ...(drowned ? { drowned } : {}),
  }));
  s.crates = s.crates.map((c) => ({ x: c.x, y: c.y, gift: c.gift }));
  s.turnNo += 1;
  return passTurn(s, t.mask);
}

function passTurn(s, mask) {
  const left = TEAMS.filter((team) => alive(s, team).length);
  if (left.length < 2) {
    s.winner = left[0] ?? "remis";
    return s;
  }
  s.team = s.team === "a" ? "b" : "a";
  const squad = s.bugs.filter((b) => b.team === s.team);
  for (let i = 0; i < squad.length; i++) {
    const index = (s.nextIdx[s.team] + i) % squad.length;
    if (!squad[index].dead) {
      s.activeId = squad[index].id;
      s.nextIdx[s.team] = (index + 1) % squad.length;
      break;
    }
  }
  s.wind = randomInt(s, -10, 10);
  if (s.turnNo >= SUDDEN_DEATH_TURN) s.water -= 14;
  if (s.turnNo >= 2 && s.crates.length < 3 && random(s) < 0.35) dropCrate(s, mask);
  return s;
}

function dropCrate(s, mask) {
  const gifts = ["hp", "hp", "szyszka", "dynamit", "nalot", "palnik", "lina", "plecak", "teleport"];
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = randomInt(s, 120, W - 120);
    let y = 20;
    while (y < s.water && !solid(mask, x, y + 8)) y++;
    if (y >= s.water - 10 || solid(mask, x, y)) continue;
    if (s.bugs.some((b) => !b.dead && length(b.x - x, b.y - y) < 40)) continue;
    s.crates.push({ x, y, gift: gifts[randomInt(s, 0, gifts.length - 1)] });
    return;
  }
}

// Przeciwnik zniknął: tura przepada bez ruchu.
export function skipTurn(snapshot) {
  const turn = createTurn(snapshot);
  return nextSnapshot(turn);
}
