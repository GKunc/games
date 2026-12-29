// Zasady i fizyka Bitwy, bez rysowania ekranu.
//
// Obie strony liczą turę same: telefon gracza, który ma ruch, wysyła tylko swoje sterowanie
// z numerem kroku, a drugi telefon odtwarza z niego dokładnie tę samą symulację. Dlatego:
// - czas płynie w stałych krokach (TPS na sekundę),
// - liczymy tylko działaniami, które każda przeglądarka wykonuje identycznie (+ - * / i Math.sqrt);
//   sinus i cosinus są własne (liczby.js), bo Math.sin może się różnić w ostatniej cyfrze,
// - losowość pochodzi z ziarna zapisanego w stanie gry.
//
// Stan między turami (snapshot) to zwykły JSON. createTurn(snapshot) zaczyna turę,
// input(turn, zdarzenie) i step(turn) ją prowadzą, a po turn.done wynik daje nextSnapshot(turn).

import { W, H, PI, sin, cos, length, clamp, round2, random, randomInt, fillCircle, fillBeam, toSegment } from "./liczby.js";
import { MAP, generateTerrain } from "./mapy.js";
import { CODE } from "./kody.js";

export { W, H };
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

// ammo: -1 bez limitu, 0 tylko ze skrzynek. sky: spada z nieba, więc nie działa pod sufitem.
export const WEAPONS = [
  { id: "rakieta", name: "Rakieta", ammo: -1, aim: true, charge: true, hint: "Przytrzymaj „Ognia”, żeby nabrać mocy. Znosi ją wiatr." },
  { id: "granat", name: "Granat", ammo: -1, aim: true, charge: true, fuse: true, hint: "Odbija się i wybucha po ustawionym czasie." },
  { id: "srutowka", name: "Śrutówka", ammo: -1, aim: true, hint: "Dwa strzały w turze, prosto do celu." },
  { id: "kopniak", name: "Kopniak", ammo: -1, hint: "Posyła stojącego obok w powietrze, najlepiej do wody." },
  { id: "noz", name: "Nóż", ammo: 1, hint: "Podejdź tuż do żuka. Odcina głowę, ile by nie miał życia." },
  { id: "karabin", name: "Karabin", ammo: 2, aim: true, hint: "Seria dziesięciu strzałów. W trakcie możesz ruszać celownikiem." },
  { id: "packa", name: "Packa", ammo: 1, aim: true, hint: "Wybija stojącego obok bardzo daleko, tam gdzie celujesz." },
  { id: "koktajl", name: "Koktajl", ammo: 2, aim: true, charge: true, hint: "Rozlewa ogień, który parzy każdego, kto w nim stoi. Znosi go wiatr." },
  { id: "szyszka", name: "Szyszka", ammo: 2, aim: true, charge: true, fuse: true, hint: "Po wybuchu rozsypuje pięć łusek." },
  { id: "wiertlo", name: "Wiertło", ammo: 2, aim: true, charge: true, hint: "Wwierca się w ziemię i wybucha dopiero w środku." },
  { id: "mina", name: "Mina", ammo: 2, hint: "Zostaje na mapie. Wybucha, gdy ktoś podejdzie, ty też." },
  { id: "dynamit", name: "Dynamit", ammo: 1, hint: "Kładziesz pod nogami i uciekasz." },
  { id: "mrowka", name: "Mrówka", ammo: 1, hint: "Biegnie przed siebie z ładunkiem. Drugie „Ognia” ją wysadza." },
  { id: "szerszen", name: "Szerszeń", ammo: 1, aim: true, target: true, hint: "Dotknij celu na mapie, potem „Ognia”. Sam do niego doleci." },
  { id: "nalot", name: "Nalot", ammo: 1, target: true, sky: true, hint: "Dotknij miejsca na mapie, potem „Ognia”." },
  { id: "meteor", name: "Meteor", ammo: 0, target: true, sky: true, hint: "Dotknij miejsca na mapie, potem „Ognia”. I uciekaj." },
  { id: "palnik", name: "Palnik", ammo: 3, hint: "Wypala tunel przed siebie. Celownikiem ustawisz kierunek." },
  { id: "lina", name: "Lina", ammo: 3, aim: true, tool: true, hint: "Bujaj się strzałkami, góra i dół zmieniają długość. „Ognia” puszcza." },
  { id: "plecak", name: "Plecak", ammo: 2, tool: true, hint: "Plecak rakietowy: trzymaj „Skok”, żeby lecieć w górę." },
  { id: "kladka", name: "Kładka", ammo: 2, target: true, tool: true, hint: "Dotknij miejsca, strzałki góra i dół ją przechylają, „Ognia” stawia." },
  { id: "teleport", name: "Teleport", ammo: 2, target: true, hint: "Dotknij wolnego miejsca, potem „Ognia”." },
  { id: "pas", name: "Pas", ammo: -1, hint: "Kończy turę." },
];
const WEAPON = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

// Bronie z pierwszej wersji gry. Tylko z nich korzysta partia z telefonem, który ma jeszcze starą wersję.
const FIRST_ARSENAL = ["szyszka", "dynamit", "nalot", "palnik", "lina", "plecak", "teleport"];

// Pocisk danej broni i siła jego wybuchu: [promień, obrażenia, odrzut].
const SHELL = { rakieta: "rocket", granat: "grenade", szyszka: "cone", koktajl: "bottle", wiertlo: "drill" };
const BLAST = {
  rocket: [38, 48, 6],
  bomb: [26, 26, 4.5],
  grenade: [36, 45, 5.5],
  cone: [28, 28, 5.5],
  shard: [20, 18, 4],
  dynamite: [62, 70, 8],
  drill: [46, 52, 6.5],
  hornet: [34, 42, 6],
  ant: [48, 58, 7.5],
  mine: [36, 42, 6.5],
  meteor: [80, 65, 9],
};
const BULLETS = 10;
const HORNET_TIRED = 8 * TPS;     // przelot przez całą mapę trwa ok. 5 s
export const PLANK = 46;          // połowa długości kładki
const PLANK_R = 6;
const MINE_REACH = 30;
// Nóż, w krokach od chwycenia ofiary: kolejne pociągnięcia ostrzem, odcięcie głowy, koniec sceny.
export const CUT = { strokes: [16, 28, 39, 49, 58], off: 66, end: 190 };
export const SLUMP = 100;         // tyle kroków ciało bez głowy jeszcze stoi i pada
const HEAD_R = 5;
const blast = (t, kind, x, y) => explode(t, x, y, ...BLAST[kind]);
const FUSED = ["grenade", "cone", "dynamite"]; // wybuchają po czasie
const HAT = ["rocket", "grenade", "cone", "bottle", "drill", "dynamite", "bomb", "ant"]; // co może wylecieć po kodzie KAPELUSZ
const MAX_CRATES = 12;            // więcej skrzynek kod MIKOŁAJ nie zrzuci

const NAMES = {
  a: ["Bronek", "Kazik", "Halina", "Zdzich"],
  b: ["Grażka", "Mietek", "Tola", "Rysiek"],
};

// ---------- Teren ----------

// Zmiana terenu: [x, y, promień] to krater, a [x0, y0, promień, x1, y1] postawiona kładka.
export function carve(mask, [x, y, r, x1, y1]) {
  if (x1 === undefined) fillCircle(mask, x, y, r, 0);
  else fillBeam(mask, x, y, x1, y1, r, 1);
}

// Teren na początek tury: mapa z ziarna i wszystko, co się z nią od tego czasu stało.
export function buildMask(s) {
  const mask = generateTerrain(s.seed, s.map);
  for (const change of s.craters) carve(mask, change);
  return mask;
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

// first: tylko to, co było w pierwszej wersji gry (patrz pokoj.js).
export function newGame(seed, map = "wyspa", first = false) {
  const s = {
    seed: seed | 0,
    map,
    rng: (seed | 0) ^ 0x5bd1e995,
    craters: [],
    bugs: [],
    crates: [],
    mines: [],
    ammo: { a: startAmmo(map, first), b: startAmmo(map, first) },
    water: START_WATER,
    turnNo: 0,
    team: "a",
    activeId: 0,
    nextIdx: { a: 0, b: 0 },
    wind: 0,
    winner: null,
    codes: [],            // działające magiczne kody (kody.js)
  };
  const mask = buildMask(s);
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
  s.wind = rollWind(s);
  s.activeId = 0;
  s.nextIdx.a = 1;
  return s;
}

function startAmmo(map, first) {
  const usable = WEAPONS.filter((w) => w.ammo >= 0 && !(w.sky && MAP[map].roof) && (!first || FIRST_ARSENAL.includes(w.id)));
  return Object.fromEntries(usable.map((w) => [w.id, w.ammo]));
}

function rollWind(s) {
  const wind = randomInt(s, -10, 10);
  return MAP[s.map]?.calm ? 0 : wind;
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
  mask ??= buildMask(s);
  s.mines ??= [];
  s.codes ??= [];
  for (const bug of s.bugs) {
    bug.vx = 0;
    bug.vy = 0;
    bug.moving = !bug.dead && !grounded(mask, bug);
    bug.peak = 0;
  }
  return {
    s,
    mask,
    gravity: gravityOf(s),
    cast: [],               // jednorazowe kody użyte w tej turze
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
    burst: null,            // seria z karabinu
    cut: null,              // cięcie nożem: { victim, age }
    quiet: 0,
    done: false,
    fx: [],                 // zdarzenia dla ekranu (wybuchy, napisy, dźwięki), nie wpływają na grę
  };
}

const gravityOf = (s) => (MAP[s.map]?.gravity ?? GRAVITY) * (s.codes.includes("piorko") ? 0.5 : 1);

export const activeBug = (t) => t.s.bugs[t.s.activeId];
const controllable = (t) => {
  const bug = activeBug(t);
  return !bug.dead && !t.hurt && !t.cut && (t.phase === "aim" || t.phase === "retreat");
};

export function ammoLeft(t, id, team = t.s.team) {
  return WEAPON[id].ammo < 0 ? -1 : (t.s.ammo[team][id] ?? 0);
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
  if (name === "code") return castCode(t, a);
  if (!controllable(t)) return;
  if (name === "weapon") {
    const weapon = WEAPON[a];
    if (!weapon || t.phase !== "aim" || t.charging || t.torch || t.plane || t.burst || ammoLeft(t, a) === 0) return;
    if (t.shots > 0) return; // zaczęta śrutówka musi się skończyć
    t.weapon = a;
    t.target = null;
    if (a === "kladka") t.aim = 0;
  } else if (name === "fuse") {
    t.fuse = clamp(Math.round(a), 1, 5);
  } else if (name === "aim") {
    if (b === 1 || b === -1) activeBug(t).facing = b;
    t.aim = clamp(Math.round(a), -90, 90);
  } else if (name === "target") {
    if (WEAPON[t.weapon].target && t.phase === "aim") t.target = [clamp(Math.round(a), 0, W - 1), clamp(Math.round(b), 0, H - 1)];
  }
}

// Magiczny kod, tylko zanim ruszy czas tury. Zwykły włącza się albo wyłącza, jednorazowy działa od razu.
function castCode(t, id) {
  if (!CODE[id] || t.tick > 0 || t.cast.includes(id)) return;
  const { s } = t;
  const on = !s.codes.includes(id);
  t.fx.push({ type: "code", id, on }, { type: "sound", name: "magic" });
  if (id === "hokuspokus") swapBugs(t);
  if (id === "mikolaj") for (let i = 0; i < 6 && s.crates.length < MAX_CRATES; i++) dropCrate(s, t.mask, true);
  if (CODE[id].once) t.cast.push(id);
  else s.codes = on ? [...s.codes, id] : s.codes.filter((c) => c !== id);
  t.gravity = gravityOf(s);
}

// Każdy żywy żuk trafia na miejsce innego.
function swapBugs(t) {
  const bugs = t.s.bugs.filter((b) => !b.dead);
  for (let i = bugs.length - 1; i > 0; i--) {
    const j = randomInt(t.s, 0, i);
    [bugs[i], bugs[j]] = [bugs[j], bugs[i]];
  }
  const spots = bugs.map((b) => [b.x, b.y]);
  bugs.forEach((bug, i) => {
    [bug.x, bug.y] = spots[(i + 1) % spots.length];
    bug.moving = !grounded(t.mask, bug);
    t.fx.push({ type: "poof", x: bug.x, y: bug.y });
  });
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

function aimVector(t, degrees = t.aim) {
  const a = (degrees * PI) / 180;
  return [cos(a) * activeBug(t).facing, -sin(a)];
}

function firePressed(t) {
  const ant = t.projectiles.find((p) => p.kind === "ant" && p.age > 10);
  if (ant) {
    ant.fuse = 1;
    return;
  }
  if (t.rope) return releaseRope(t);
  if (!controllable(t) || t.phase !== "aim" || t.torch || t.plane || t.burst) return;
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
  let kind = SHELL[t.weapon];
  if (t.s.codes.includes("kapelusz")) {
    const others = HAT.filter((k) => k !== kind);
    kind = others[randomInt(t.s, 0, others.length - 1)];
  }
  spend(t, t.weapon);
  t.projectiles.push({
    kind,
    x: bug.x + dx * (R + 3),
    y: bug.y + dy * (R + 3),
    vx: dx * speed,
    vy: dy * speed,
    fuse: FUSED.includes(kind) ? t.fuse * TPS : 0,
    age: 0,
    ...(kind === "drill" ? { left: 10, digging: 0 } : {}),
    ...(kind === "ant" ? { dir: bug.facing, stuck: 0, fuse: 8 * TPS } : {}),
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

// Strzał po linii prostej, z wybuchem w miejscu trafienia.
function shootRay(t, degrees, radius, power, knock) {
  const bug = activeBug(t);
  const [dx, dy] = aimVector(t, degrees);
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
  if (steps < 700 && y <= t.s.water) explode(t, x, y, radius, power, knock);
}

function use(t, id) {
  const bug = activeBug(t);
  const [dx, dy] = aimVector(t);
  if (id === "srutowka") {
    shootRay(t, t.aim, 17, 25, 4);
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
  } else if (id === "noz") {
    const victim = knifeTarget(t);
    if (!victim) return t.fx.push({ type: "sound", name: "miss" }); // nóż zostaje na później
    spend(t, id);
    t.shot = true;
    t.cut = { victim: victim.id, age: 0 };
    t.fx.push({ type: "sound", name: "grab" });
  } else if (id === "karabin") {
    spend(t, id);
    t.shot = true;
    t.burst = { left: BULLETS, wait: 0 };
  } else if (id === "packa") {
    spend(t, id);
    for (const other of t.s.bugs) {
      if (other.dead || other === bug) continue;
      const ox = other.x - bug.x;
      const oy = other.y - bug.y;
      if (length(ox, oy) > R * 3.6 || ox * bug.facing < -4) continue;
      damage(t, other, 15);
      push(other, dx * 10, dy * 10 - 1.5);
    }
    t.fx.push({ type: "punch", x: bug.x + dx * R * 2.4, y: bug.y + dy * R * 2.4 }, { type: "sound", name: "swat" });
    finishAttack(t);
  } else if (id === "mina") {
    spend(t, id);
    t.s.mines.push({ x: bug.x + bug.facing * 8, y: bug.y + 3, vy: 0, fresh: true });
    t.fx.push({ type: "sound", name: "beep" });
    finishAttack(t);
  } else if (id === "mrowka") {
    spend(t, id);
    t.projectiles.push({ kind: "ant", x: bug.x + bug.facing * 6, y: bug.y, vx: bug.facing * 1.4, vy: -1.5, dir: bug.facing, stuck: 0, fuse: 8 * TPS, age: 0 });
    t.fx.push({ type: "sound", name: "ant" });
    finishAttack(t);
  } else if (id === "szerszen") {
    if (!t.target) return;
    spend(t, id);
    t.projectiles.push({ kind: "hornet", x: bug.x + dx * (R + 3), y: bug.y + dy * (R + 3), vx: dx * 4.5, vy: dy * 4.5, goal: t.target, fuse: 0, age: 0 });
    t.target = null;
    t.fx.push({ type: "sound", name: "buzz" });
    finishAttack(t);
  } else if (id === "meteor") {
    if (!t.target) return;
    spend(t, id);
    const [gx, gy] = t.target;
    const lean = -bug.facing * 0.35;
    const span = length(lean, 1);
    t.projectiles.push({ kind: "meteor", x: gx + lean * (gy + 90), y: -90, vx: (-lean / span) * 8, vy: 8 / span, fuse: 0, age: 0 });
    t.target = null;
    t.fx.push({ type: "sound", name: "meteor" });
    finishAttack(t);
  } else if (id === "kladka") {
    if (!t.target) return;
    const [x, y] = t.target;
    const beam = [Math.round(x - dx * PLANK), Math.round(y - dy * PLANK), PLANK_R, Math.round(x + dx * PLANK), Math.round(y + dy * PLANK)];
    const taken = (o, r) => toSegment(o.x, o.y, beam[0], beam[1], beam[3], beam[4]) < PLANK_R + r;
    if (t.s.bugs.some((o) => !o.dead && taken(o, R + 2)) || t.s.mines.some((m) => taken(m, 6))) return t.fx.push({ type: "sound", name: "miss" });
    spend(t, id);
    t.s.craters.push(beam);
    carve(t.mask, beam);
    t.fx.push({ type: "build", x, y, r: PLANK + PLANK_R }, { type: "sound", name: "build" });
    t.target = null;
    if (ammoLeft(t, id) === 0) t.weapon = "rakieta";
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

const inKnifeReach = (bug, other) => {
  const front = (other.x - bug.x) * bug.facing;
  return !other.dead && other !== bug && front >= -4 && front <= R * 3 && Math.abs(other.y - bug.y) <= R * 2;
};

// Kogo dosięgnie nóż: najbliższy przeciwnik przed żukiem, a gdy go nie ma, to własny.
export function knifeTarget(t) {
  const bug = activeBug(t);
  if (bug.dead || bug.moving) return null;
  const rank = (other) => (other.team === bug.team ? 1000 : 0) + length(other.x - bug.x, other.y - bug.y);
  return t.s.bugs.filter((other) => inKnifeReach(bug, other)).sort((a, b) => rank(a) - rank(b))[0] ?? null;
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
  if (t.s.codes.includes("komar")) amount = 1;
  bug.hp = Math.max(0, bug.hp - amount);
  t.fx.push({ type: "text", x: bug.x, y: bug.y - R - 12, text: `-${amount}`, team: bug.team });
  if (bug.id === t.s.activeId) endMove(t);
}

// Aktywny żuk oberwał albo utonął: koniec jego ruchu.
function endMove(t) {
  t.hurt = true;
  dropGear(t);
  if (t.phase !== "done") t.phase = "settle";
}

function dropGear(t) {
  t.charging = false;
  t.rope = null;
  t.jetOn = false;
  t.torch = null;
  t.burst = null;
  t.cut = null;
}

export function explode(t, x, y, radius, power, knock) {
  if (t.s.codes.includes("bum")) radius *= 1.6;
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
  // Mina w zasięgu wybuchu odpala się chwilę później.
  for (const mine of t.s.mines) if (!mine.fuse && length(mine.x - x, mine.y - y) < radius + 10) mine.fuse = 14;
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
  if (bug.id === t.s.activeId) endMove(t);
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
  if (bug.beheaded) return stepCorpse(t, bug);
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
      } else if (active && !t.torch && !t.charging && !t.burst) {
        const dir = (t.keys.right ? 1 : 0) - (t.keys.left ? 1 : 0);
        if (dir) walk(t, bug, dir);
      }
      if (!bug.moving) return;
    }
  }
  bug.vy = Math.min(MAX_SPEED, bug.vy + t.gravity);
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
  const rubber = t.s.codes.includes("guma");
  const normal = advance(t, bug, (x, y) => blocked(t.mask, x, y));
  if (normal) {
    const impact = Math.max(0, -(bug.vx * normal[0] + bug.vy * normal[1]));
    if (roped) {
      bounce(bug, normal, 0.4);
    } else {
      // Obrażenia od upadku.
      if (impact > SAFE_FALL && !t.jetOn && !rubber) damage(t, bug, Math.min(45, Math.round((impact - SAFE_FALL) * 7) + 2));
      if (speed < 2.2 || impact < 1.6) {
        if (normal[1] < -0.5 && grounded(t.mask, bug)) {
          bug.vx = 0;
          bug.vy = 0;
          bug.moving = false;
        } else {
          bounce(bug, normal, 0.35);
        }
      } else {
        bounce(bug, normal, rubber ? 0.72 : 0.3);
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

const CONTACT = ["rocket", "bomb", "bottle", "drill", "hornet", "meteor"]; // wybuchają przy trafieniu
const WEIGHTLESS = ["hornet", "meteor"];

// Jeden krok pocisku; false, gdy już go nie ma.
function stepProjectile(t, p) {
  p.age += 1;
  if (p.kind === "rocket" || p.kind === "bottle") p.vx += t.s.wind * 0.0045;
  if (p.kind === "hornet") {
    // Cel w powietrzu okrążałby bez końca i tura by się nie skończyła.
    if (p.age > HORNET_TIRED) {
      blast(t, "hornet", p.x, p.y);
      return false;
    }
    steerHornet(p);
  }
  if (p.digging > 0) p.digging -= 1;
  else if (!WEIGHTLESS.includes(p.kind)) p.vy = Math.min(MAX_SPEED + 2, p.vy + (p.kind === "flame" ? t.gravity * 0.7 : t.gravity));

  let flying;
  if (CONTACT.includes(p.kind)) flying = flyToHit(t, p);
  else if (p.kind === "flame") flying = stepFlame(t, p);
  else if (p.kind === "ant") flying = stepAnt(t, p);
  else flying = stepBouncing(t, p);
  if (!flying) return false;

  if (p.y > t.s.water) {
    t.fx.push({ type: "splash", x: p.x, y: t.s.water }, { type: "sound", name: "splash" });
    return false;
  }
  return p.x > -400 && p.x < W + 400;
}

const touchesBug = (t, p) => t.s.bugs.some((b) => !b.dead && length(b.x - p.x, b.y - p.y) <= R + 2);

function flyToHit(t, p) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) / 2));
  for (let i = 0; i < steps; i++) {
    p.x += p.vx / steps;
    p.y += p.vy / steps;
    const onBug = t.s.bugs.some((b) => !b.dead && length(b.x - p.x, b.y - p.y) <= R + 2 && !(p.age < 6 && b.id === t.s.activeId));
    const inside = solid(t.mask, p.x, p.y);
    if (!onBug && inside && p.kind === "drill" && drillOn(t, p)) return true;
    if (onBug || inside) {
      if (p.kind === "bottle") shatter(t, p);
      else blast(t, p.kind, p.x, p.y);
      return false;
    }
  }
  return true;
}

// Wiertło trafiło w ziemię: wybiera ją i leci dalej prosto, dopóki starczy mu napędu.
function drillOn(t, p) {
  p.left -= 1;
  if (p.left <= 0) return false;
  const hole = [Math.round(p.x), Math.round(p.y), 7];
  t.s.craters.push(hole);
  carve(t.mask, hole);
  const speed = length(p.vx, p.vy) || 1;
  p.vx = (p.vx / speed) * 3;
  p.vy = (p.vy / speed) * 3;
  if (p.digging <= 0) t.fx.push({ type: "sound", name: "drill" });
  p.digging = 8;
  t.fx.push({ type: "dig", x: hole[0], y: hole[1], r: hole[2] });
  return true;
}

// Szerszeń najpierw leci tam, gdzie celował żuk, a potem skręca do celu.
function steerHornet(p) {
  if (p.age < 24) return;
  const dx = p.goal[0] - p.x;
  const dy = p.goal[1] - p.y;
  const dist = length(dx, dy) || 1;
  p.vx += ((dx / dist) * 5.4 - p.vx) * 0.07;
  p.vy += ((dy / dist) * 5.4 - p.vy) * 0.07;
}

function shatter(t, p) {
  const speed = length(p.vx, p.vy) || 1;
  const x = p.x - (p.vx / speed) * 6;
  const y = p.y - (p.vy / speed) * 6;
  for (let i = 0; i < 12; i++) {
    t.projectiles.push({ kind: "flame", x, y, vx: (i - 5.5) * 0.34 + random(t.s) - 0.5, vy: -1.4 - random(t.s) * 1.8, life: 150 + randomInt(t.s, 0, 40), landed: false, fuse: 0, age: 0 });
  }
  t.fx.push({ type: "poof", x, y, color: ["#FFC93C", "#FF8A5B"] }, { type: "sound", name: "glass" });
}

function stepFlame(t, p) {
  if (p.age > p.life) return false;
  if (solid(t.mask, p.x, p.y + 2)) {
    p.vx = 0;
    p.vy = 0;
    if (!p.landed) {
      // Płomień wypala małą dziurkę w miejscu, w które spadł.
      p.landed = true;
      const hole = [Math.round(p.x), Math.round(p.y + 2), 5];
      t.s.craters.push(hole);
      carve(t.mask, hole);
      t.fx.push({ type: "dig", x: hole[0], y: hole[1], r: hole[2] });
    }
    return true;
  }
  if (advance(t, p, (x, y) => solid(t.mask, x, y))) p.vx = 0;
  return true;
}

// Ogień parzy trzy razy na sekundę, tak samo mocno bez względu na liczbę płomieni.
function burnBugs(t) {
  if (t.tick % 20) return;
  for (const bug of t.s.bugs) {
    if (bug.dead) continue;
    if (!t.projectiles.some((p) => p.kind === "flame" && p.age > 8 && Math.abs(p.x - bug.x) < R + 4 && Math.abs(p.y - bug.y) < R * 2.4)) continue;
    damage(t, bug, 5);
    t.fx.push({ type: "sound", name: "burn" });
  }
}

// Mrówka biegnie po ziemi, przeskakuje przeszkody, a gdy się nie da, zawraca.
function stepAnt(t, p) {
  p.fuse -= 1;
  if (p.fuse <= 0) {
    blast(t, "ant", p.x, p.y);
    return false;
  }
  const body = (x, y) => solid(t.mask, x, y) || solid(t.mask, x, y + 4) || solid(t.mask, x - 4, y) || solid(t.mask, x + 4, y) || solid(t.mask, x, y - 4);
  if (p.vy >= 0 && body(p.x, p.y + 1)) {
    p.vx = 0;
    p.vy = 0;
    for (let up = 0; up <= 6; up++) {
      if (body(p.x + p.dir, p.y - up)) continue;
      p.x += p.dir;
      p.y -= up;
      p.stuck = 0;
      for (let down = 0; down < 5 && !body(p.x, p.y + 1); down++) p.y += 1;
      return true;
    }
    if (p.stuck) {
      p.dir = -p.dir;
      p.stuck = 0;
    } else {
      p.stuck = 1;
      p.vx = p.dir * 1.4;
      p.vy = -4;
      t.fx.push({ type: "sound", name: "jump" });
    }
    return true;
  }
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) / 2));
  for (let i = 0; i < steps; i++) {
    if (!body(p.x + p.vx / steps, p.y)) p.x += p.vx / steps;
    if (!body(p.x, p.y + p.vy / steps)) p.y += p.vy / steps;
    else p.vy = Math.max(0, p.vy);
  }
  return true;
}

// Granaty, szyszki i ich łuski oraz dynamit.
function stepBouncing(t, p) {
  const hitsTerrain = (x, y) => solid(t.mask, x, y) || solid(t.mask, x, y + 3) || solid(t.mask, x - 3, y) || solid(t.mask, x + 3, y);
  const normal = advance(t, p, hitsTerrain);
  if (p.kind === "shard") {
    if (!normal && !(p.age > 8 && touchesBug(t, p))) return true;
    blast(t, "shard", p.x, p.y);
    return false;
  }
  if (normal && p.kind === "dynamite") {
    p.vx = 0;
    p.vy = 0;
  } else if (normal) {
    if (length(p.vx, p.vy) > 2) t.fx.push({ type: "sound", name: "tick" });
    bounce(p, normal, 0.55);
  }
  p.fuse -= 1;
  if (p.fuse > 0) return true;
  blast(t, p.kind, p.x, p.y);
  if (p.kind === "cone") {
    for (let i = 0; i < 5; i++) {
      t.projectiles.push({ kind: "shard", x: p.x, y: p.y - 6, vx: (i - 2) * 1.2 + random(t.s) - 0.5, vy: -3.5 - random(t.s) * 2, fuse: 0, age: 0 });
    }
  }
  return false;
}

function stepBurst(t) {
  t.burst.wait -= 1;
  if (t.burst.wait > 0) return;
  t.burst.wait = 5;
  t.burst.left -= 1;
  const last = t.burst.left <= 0;
  shootRay(t, t.aim + (random(t.s) * 2 - 1) * 4, 7, 5, 1.2);
  if (last && !t.hurt) {
    t.burst = null;
    finishAttack(t);
  }
}

// Miny leżą między turami. Świeżo położona uzbraja się, gdy skończy się czas na ucieczkę.
function stepMines(t) {
  const { mines } = t.s;
  if (!mines.length) return;
  for (const mine of mines) {
    if (!solid(t.mask, mine.x, mine.y + 5)) {
      mine.vy = Math.min(6, (mine.vy ?? 0) + t.gravity);
      for (let d = 0; d < mine.vy && !solid(t.mask, mine.x, mine.y + 5); d++) mine.y += 1;
    } else {
      mine.vy = 0;
    }
    if (mine.fuse) {
      mine.fuse -= 1;
      if (mine.fuse % 15 === 0) t.fx.push({ type: "sound", name: "beep" });
    } else if (!(mine.fresh && t.phase !== "settle") && t.s.bugs.some((b) => !b.dead && length(b.x - mine.x, b.y - mine.y) < MINE_REACH)) {
      mine.fuse = 75;
      t.fx.push({ type: "sound", name: "beep" });
    }
  }
  t.s.mines = mines.filter((m) => m.y < t.s.water && m.fuse !== 0);
  for (const mine of mines) if (mine.fuse === 0) blast(t, "mine", mine.x, mine.y);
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

// Cięcie nożem. Napastnik stoi w miejscu, czas tury czeka, a po wszystkim zostaje chwila na ucieczkę.
function stepCut(t) {
  const { cut } = t;
  const bug = activeBug(t);
  const victim = t.s.bugs[cut.victim];
  cut.age += 1;
  if (cut.age <= CUT.off && !inKnifeReach(bug, victim)) {
    // Coś odrzuciło ofiarę (np. mina) i nóż trafił w powietrze.
    t.cut = null;
    return finishAttack(t);
  }
  if (CUT.strokes.includes(cut.age)) {
    const first = cut.age === CUT.strokes[0];
    blood(t, victim.x + victim.facing * 3, victim.y - 5, bug.facing * 1.5, -1.6, first ? 16 : 10);
    t.fx.push({ type: "sound", name: first ? "stab" : "saw" });
    if (first) t.fx.push({ type: "sound", name: "scream" });
  }
  if (cut.age === CUT.off) behead(t, victim, bug.facing);
  if (cut.age >= CUT.end) {
    t.cut = null;
    finishAttack(t);
  }
}

const blood = (t, x, y, vx, vy, n) => t.fx.push({ type: "blood", x, y, vx, vy, n });

function behead(t, victim, dir) {
  Object.assign(victim, { hp: 0, dead: true, beheaded: true, moving: false, slump: SLUMP });
  victim.head = { x: victim.x + victim.facing * 5, y: victim.y - 5, vx: dir * 1.1, vy: -3.3, a: 0, moving: true };
  activeBug(t).bloody = true;
  blood(t, victim.x + victim.facing * 3, victim.y - 5, dir * 1.2, -3.4, 70);
  t.fx.push({ type: "gore" }, { type: "sound", name: "behead" });
}

// Ciało bez głowy chwilę stoi i tryska, potem pada. Razem z głową zostaje na mapie do końca partii.
function stepCorpse(t, bug) {
  if (bug.head) stepHead(t, bug);
  if (bug.drowned) return;
  if (!grounded(t.mask, bug)) {
    bug.y += 1;
    if (!grounded(t.mask, bug)) bug.y += 1;
    if (bug.y > t.s.water) {
      bug.slump = 0; // inaczej tura czekałaby na upadek bez końca
      return drown(t, bug);
    }
  }
  if (!bug.slump) return;
  bug.slump -= 1;
  const age = SLUMP - bug.slump;
  // Tryska w rytm serca, coraz słabiej.
  if (age < 74 && age % 2 === 0) {
    const beat = age % 18 < 9 ? 1 : 0.45;
    blood(t, bug.x + bug.facing * 3, bug.y - 6, bug.facing * 0.5, -4.2 * beat * (1 - age / 110), beat === 1 ? 5 : 2);
  }
  if (age === 18 || age === 36 || age === 54) t.fx.push({ type: "sound", name: "gush" });
  if (age === 82) {
    t.fx.push({ type: "sound", name: "thud" });
    blood(t, bug.x, bug.y + 4, 0, -1.2, 14);
  }
  // Kałuża rośnie jeszcze po upadku.
  if (age > 20 && age % 10 === 0) t.fx.push({ type: "pool", x: bug.x, y: bug.y + R, r: 5 + age / 7 });
}

function stepHead(t, bug) {
  const { head } = bug;
  const hits = (x, y) => solid(t.mask, x, y + HEAD_R) || solid(t.mask, x - HEAD_R, y) || solid(t.mask, x + HEAD_R, y) || solid(t.mask, x, y - HEAD_R);
  if (!head.moving) {
    if (hits(head.x, head.y + 1)) return;
    Object.assign(head, { moving: true, vx: 0, vy: 0 });
  }
  head.vy = Math.min(MAX_SPEED, head.vy + t.gravity * 0.6);
  const speed = length(head.vx, head.vy);
  const normal = advance(t, head, hits);
  head.a += head.vx * 0.13;
  if (normal) {
    if (speed < 0.8) {
      head.moving = false;
    } else {
      bounce(head, normal, 0.5);
      if (speed > 1.4) {
        blood(t, head.x, head.y + HEAD_R - 1, 0, -1.4, 8);
        t.fx.push({ type: "pool", x: head.x, y: head.y + HEAD_R, r: 6 }, { type: "sound", name: "thud" });
      }
    }
  } else if (t.tick % 2 === 0 && speed > 1) {
    blood(t, head.x, head.y, head.vx * 0.3, head.vy * 0.3, 2);
  }
  if (head.y > t.s.water) {
    t.fx.push({ type: "splash", x: head.x, y: t.s.water }, { type: "sound", name: "splash" });
    bug.head = null;
  } else if (head.x < -40 || head.x > W + 40) {
    bug.head = null;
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
  if (t.burst) stepBurst(t);
  if (t.cut) stepCut(t);
  for (const other of t.s.bugs) stepBug(t, other);
  collectCrates(t);
  // Odłamki dodane w trakcie tego kroku zaczynają lecieć od następnego.
  const flying = t.projectiles;
  t.projectiles = [];
  for (const p of flying) if (stepProjectile(t, p)) t.projectiles.push(p);
  burnBugs(t);
  stepMines(t);
  stepCrates(t);

  if (t.phase === "aim" || t.phase === "retreat") {
    if (t.phase === "aim" && !t.torch && !t.cut) t.timer -= 1;
    if (t.phase === "retreat") t.timer -= 1;
    if (t.timer <= 0) {
      t.phase = "settle";
      dropGear(t);
    } else if (bug.dead) {
      t.phase = "settle";
    }
  } else if (t.phase === "settle") {
    settle(t);
  }
}

function settle(t) {
  const busy = t.projectiles.length || t.plane || t.s.mines.some((m) => m.fuse) || t.s.bugs.some((b) => (!b.dead && b.moving) || b.slump || b.head?.moving);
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
  s.bugs = s.bugs.map(({ id, team, name, x, y, hp, dead, drowned, facing, bloody, beheaded, head }) => ({
    id, team, name, x: round2(x), y: round2(y), hp, dead, facing, ...(drowned ? { drowned } : {}), ...(bloody ? { bloody } : {}),
    ...(beheaded ? { beheaded, head: head && { x: round2(head.x), y: round2(head.y), a: round2(head.a) } } : {}),
  }));
  s.crates = s.crates.map((c) => ({ x: c.x, y: c.y, gift: c.gift }));
  s.mines = s.mines.map((m) => ({ x: round2(m.x), y: m.y }));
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
  s.wind = rollWind(s);
  if (s.turnNo >= SUDDEN_DEATH_TURN) s.water -= 14;
  if (s.turnNo >= 2 && s.crates.length < 3 && random(s) < 0.35) dropCrate(s, mask);
  return s;
}

// falling: skrzynka zaczyna na górze i opada na spadochronie, zamiast od razu stać na ziemi.
function dropCrate(s, mask, falling = false) {
  // Tylko to, czego da się użyć na tej mapie i w tej partii.
  const gifts = ["hp", "hp", "hp", "hp", "hp", ...Object.keys(s.ammo.a)];
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = randomInt(s, 120, W - 120);
    let y = 20;
    while (y < s.water && solid(mask, x, y + 8)) y++; // pod sufit
    const top = y;
    while (y < s.water && !solid(mask, x, y + 8)) y++;
    if (y >= s.water - 10 || solid(mask, x, y)) continue;
    if (s.bugs.some((b) => !b.dead && length(b.x - x, b.y - y) < 40)) continue;
    s.crates.push({ x, y: falling ? top : y, gift: gifts[randomInt(s, 0, gifts.length - 1)] });
    return;
  }
}

// Przeciwnik zniknął: tura przepada bez ruchu.
export function skipTurn(snapshot) {
  const turn = createTurn(snapshot);
  return nextSnapshot(turn);
}
