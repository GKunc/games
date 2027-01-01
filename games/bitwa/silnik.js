// Zasady i fizyka Bitwy, bez rysowania ekranu.
//
// Każdy telefon liczy turę sam: ten, na którym gra gracz mający ruch, wysyła tylko jego sterowanie
// z numerem kroku, a pozostałe odtwarzają z niego dokładnie tę samą symulację. Dlatego:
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
import { barrelAt, placeProps, propsBusy, shakeProps, snapshotProps, stepProps, supplyProps } from "./przedmioty.js";
import { EVENT, firstEventAt, forecast, isHazard, startOmen, stepHazard, stepOmen } from "./wydarzenia.js";
import { GHOST_SECONDS, createGhost, ghostInput, stepGhost } from "./duch.js";

export { W, H };
export const TPS = 60;
export const R = 9;               // promień żuka
export const TEAMS = ["a", "b", "c", "d"]; // każda osoba ma swoją drużynę, gra od dwóch do czterech
export const bugsPerTeam = (teams) => (teams > 2 ? 3 : 4);
export const TURN_SECONDS = 45;
export const RETREAT_SECONDS = 4;
export const suddenDeathTurn = (teams) => 3 * teams * bugsPerTeam(teams); // po trzy tury na żuka
export const START_HP = 100;
export const START_WATER = H - 34;
export const ROPE_MAX = 260;
export const FURY_FULL = 140;     // tyle musi się uzbierać z utraconych punktów życia, żeby dostać Furię
const FURY_FOR_BUG = 30;          // tyle dokłada strata żuka

const GRAVITY = 0.16;
const MAX_SPEED = 11;
const SAFE_FALL = 5.4;

// ammo: -1 bez limitu, 0 tylko ze skrzynek. sky: spada z nieba, więc nie działa pod sufitem.
// extra: tylko ze skrzynki z czaszką, w zwykłych jej nie ma. fury: dostępna, gdy pasek furii jest pełny.
export const WEAPONS = [
  { id: "furia", name: "Furia", ammo: 0, fury: true, target: true, hint: "Dotknij celu na mapie, potem „Ognia”. Osiem os pogoni stojących tam przeciwników." },
  { id: "rakieta", name: "Rakieta", ammo: -1, aim: true, charge: true, hint: "Przytrzymaj „Ognia”, żeby nabrać mocy. Znosi ją wiatr." },
  { id: "granat", name: "Granat", ammo: -1, aim: true, charge: true, fuse: true, hint: "Odbija się i wybucha po ustawionym czasie." },
  { id: "srutowka", name: "Śrutówka", ammo: -1, aim: true, hint: "Dwa strzały w turze, prosto do celu." },
  { id: "kopniak", name: "Kopniak", ammo: -1, hint: "Posyła stojącego obok w powietrze, najlepiej do wody." },
  { id: "noz", name: "Nóż", ammo: 1, hint: "Podejdź tuż do żuka. Odcina głowę, ile by nie miał życia." },
  { id: "pila", name: "Piła", ammo: 0, extra: true, hint: "Biegniesz z nią przed siebie i przecinasz na pół pierwszego, kogo spotkasz. Uważaj na krawędzie." },
  { id: "harpun", name: "Harpun", ammo: 0, extra: true, aim: true, hint: "Nadziewa każdego po drodze i ciągnie, aż wbije się w ziemię." },
  { id: "karabin", name: "Karabin", ammo: 2, aim: true, hint: "Seria dziesięciu strzałów. W trakcie możesz ruszać celownikiem." },
  { id: "packa", name: "Packa", ammo: 1, aim: true, hint: "Wybija stojącego obok bardzo daleko, tam gdzie celujesz." },
  { id: "koktajl", name: "Koktajl", ammo: 2, aim: true, charge: true, hint: "Rozlewa ogień, który parzy każdego, kto w nim stoi. Znosi go wiatr." },
  { id: "kwas", name: "Kwas", ammo: 0, extra: true, aim: true, charge: true, hint: "Rozpuszcza ziemię i każdego, kto w nim stoi. Znosi go wiatr." },
  { id: "szyszka", name: "Szyszka", ammo: 2, aim: true, charge: true, fuse: true, hint: "Po wybuchu rozsypuje pięć łusek." },
  { id: "wiertlo", name: "Wiertło", ammo: 2, aim: true, charge: true, hint: "Wwierca się w ziemię i wybucha dopiero w środku." },
  { id: "mina", name: "Mina", ammo: 2, hint: "Zostaje na mapie. Wybucha, gdy ktoś podejdzie, ty też." },
  { id: "dynamit", name: "Dynamit", ammo: 1, hint: "Kładziesz pod nogami i uciekasz." },
  { id: "mrowka", name: "Mrówka", ammo: 1, hint: "Biegnie przed siebie z ładunkiem. Drugie „Ognia” ją wysadza." },
  { id: "walec", name: "Walec", ammo: 0, extra: true, hint: "Jedzie przed siebie, rozjeżdża wszystkich i na końcu wybucha." },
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
const SHELL = { rakieta: "rocket", granat: "grenade", szyszka: "cone", koktajl: "bottle", wiertlo: "drill", kwas: "acid" };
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
  roller: [32, 30, 5.5],
  wasp: [22, 18, 3.6],
  barrel: [44, 42, 7],
  vat: [26, 20, 4],
  meteorite: [44, 38, 7],
};
const BULLETS = 10;
const WASPS = 8;
const WASP_SIGHT = 140;           // osa goni przeciwnika, który stoi tak blisko wskazanego miejsca
const WASP_TIRED = 4 * TPS;
const WASP_RISE = 24;             // tyle kroków osa wzbija się, nie zważając na ziemię, żeby nie wybuchła strzelcowi pod nogami
const APPLAUSE = 25;              // o tyle kroków dłużej trwa koniec tury, gdy spiker coś zawołał
const HORNET_TIRED = 8 * TPS;     // przelot przez całą mapę trwa ok. 5 s
export const PLANK = 46;          // połowa długości kładki
const PLANK_R = 6;
const MINE_REACH = 30;
// Nóż, w krokach od chwycenia ofiary: kolejne pociągnięcia ostrzem, odcięcie głowy, koniec sceny.
export const CUT = { strokes: [16, 28, 39, 49, 58], off: 66, end: 190 };
export const SLUMP = 100;         // tyle kroków ciało bez głowy jeszcze stoi i pada
const HEAD_R = 5;
export const SAW = { off: 62, end: 150 }; // piła: kroki do przecięcia i do końca sceny
const RUN = 150;                  // tyle kroków trwa bieg z piłą
const ROLLER_R = 11;
const FLAT = 80;                  // tyle kroków rozjechany żuk, który przeżył, wraca do kształtu
// Śmierć w wodzie: ile kroków trwa każda scena. W jaskini zamiast wody jest lawa.
export const SINKING = { piranie: 130, rekin: 160, macka: 170, babelki: 178, lawa: 130 };
const IN_WATER = ["piranie", "rekin", "macka", "babelki"];
// Najważniejsze chwile tych scen, w krokach od wpadnięcia do wody. Według nich rysuje też smierc.js.
export const SHARK = { up: 50, bite: 64, fall: 84, down: 100, burp: 134 };
export const TENTACLE = { taps: [46, 56], grab: 66, lift: 80, squeezes: [102, 112], slam: 118, down: 128, wave: 138 };
export const BUBBLES = { sink: 74, ghost: 116 };

// Śmierć zależy od tego, co zabrało ostatnie życie. Gdy jest kilka możliwości, losujemy.
const DEATHS = {
  wybuch: ["strzepy", "strzepy", "polowy", "glowa", "szkielet"],
  kula: ["krwotok", "krwotok", "glowa"],
  cios: ["krwotok", "glowa", "strzepy"],
  upadek: ["placek", "placek", "krwotok"],
  ogien: ["spalony", "spalony", "szkielet"],
  kwas: ["roztopiony", "roztopiony", "szkielet"],
  walec: ["placek"],
  harpun: ["krwotok"],
};
// Ile kroków trwa każda z nich. Potem na mapie zostają zwłoki.
export const DYING = { strzepy: 70, polowy: 100, glowa: 46, szkielet: 130, spalony: 130, krwotok: 120, placek: 60, roztopiony: 130, przybity: 80 };
export const blast = (t, kind, x, y) => explode(t, x, y, ...BLAST[kind]);
const FUSED = ["grenade", "cone", "dynamite"]; // wybuchają po czasie
const HAT = ["rocket", "grenade", "cone", "bottle", "drill", "dynamite", "bomb", "ant", "acid"]; // co może wylecieć po kodzie KAPELUSZ
const CRATE_LIMIT = 3;            // tyle zwykłych skrzynek może czekać na mapie
const SKULL_CHANCE = 0.7;         // na turę, od drugiej tury
const SKULL_LIMIT = 3;            // tyle skrzynek z czaszką może czekać na mapie, osobno od zwykłych
const MAX_CRATES = 12;            // więcej skrzynek kod MIKOŁAJ nie zrzuci

const NAMES = {
  a: ["Bronek", "Kazik", "Halina", "Zdzich"],
  b: ["Grażka", "Mietek", "Tola", "Rysiek"],
  c: ["Czesiek", "Jadzia", "Wacek"],
  d: ["Bożena", "Genek", "Lodzia"],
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
export function blocked(mask, x, y) {
  if (solid(mask, x, y)) return true;
  for (const [dx, dy] of RING) if (solid(mask, x + dx, y + dy)) return true;
  return false;
}
const grounded = (mask, bug) => blocked(mask, bug.x, bug.y + 1);

// ---------- Stan między turami ----------

// Drużyny tej partii, w kolejności tur.
export const teamsOf = (s) => Object.keys(s.ammo);

// count: ile drużyn, first: tylko to, co było w pierwszej wersji gry (patrz pokoj.js).
export function newGame(seed, map = "wyspa", count = 2, first = false) {
  const teams = TEAMS.slice(0, count);
  const perTeam = bugsPerTeam(count);
  const s = {
    seed: seed | 0,
    map,
    rng: (seed | 0) ^ 0x5bd1e995,
    craters: [],
    bugs: [],
    crates: [],
    mines: [],
    ammo: Object.fromEntries(teams.map((team) => [team, startAmmo(map, first)])),
    water: START_WATER,
    turnNo: 0,
    team: "a",
    activeId: 0,
    nextIdx: Object.fromEntries(teams.map((team) => [team, 0])),
    wind: 0,
    winner: null,
    codes: [],            // działające magiczne kody (kody.js)
    ...(first ? {} : { gore: true }), // śmierci z DEATHS; bez tego pola żuki wybuchają jak w pierwszej wersji gry
    // Przedmioty, furia, wydarzenia, finały i duchy. Bez tego pola nie ma żadnej z tych rzeczy.
    ...(first ? {} : { chaos: true, fury: Object.fromEntries(teams.map((team) => [team, 0])), soon: null, event: null }),
  };
  const mask = buildMask(s);
  // Żuki stają na przemian w równo rozłożonych miejscach.
  const slots = perTeam * count;
  const order = [];
  for (let i = 0; i < slots; i++) order.push(i);
  for (let i = slots - 1; i > 0; i--) {
    const j = randomInt(s, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (let i = 0; i < slots; i++) {
    const team = teams[Math.floor(i / perTeam)];
    const index = i % perTeam;
    const center = 150 + ((order[i] + 0.5) * (W - 300)) / slots;
    const spot = findSpot(s, mask, center, (W - 300) / slots / 2 - 14, s.bugs);
    s.bugs.push({ id: i, team, name: NAMES[team][index], x: spot.x, y: spot.y, hp: START_HP, dead: false, facing: spot.x < W / 2 ? 1 : -1 });
  }
  s.wind = rollWind(s);
  s.activeId = 0;
  s.nextIdx.a = 1;
  if (s.chaos) {
    placeProps(s, mask);
    s.eventAt = firstEventAt(s);
  }
  return s;
}

function startAmmo(map, first) {
  const usable = WEAPONS.filter((w) => w.ammo >= 0 && !w.fury && !(w.sky && MAP[map].roof) && (!first || FIRST_ARSENAL.includes(w.id)));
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
  const ghost = s.ghost ? createGhost(s) : null;
  return {
    s,
    mask,
    ghost,                  // duch, gdy drużyna nie ma już żuków (duch.js)
    gravity: gravityOf(s),
    cast: [],               // jednorazowe kody użyte w tej turze
    tick: 0,
    phase: "aim",           // aim (czas na ruch) | retreat (ucieczka) | settle (wszystko opada) | done
    timer: (ghost ? GHOST_SECONDS : TURN_SECONDS) * TPS,
    keys: {},
    weapon: ghost ? "mina" : "rakieta",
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
    swarm: null,            // wylatujące osy Furii: { left, wait, goal }
    omen: null,             // wydarzenie albo finał na koniec tury (wydarzenia.js)
    omened: false,          // w tej turze już było
    judged: false,          // spiker już ocenił tę turę
    // Co się w tej turze stało, dla spikera: { id żuka: utracone życie }, zabici przeciwnicy, beczki.
    tally: { lost: {}, kills: 0, barrels: 0, clumsy: false, wet: false, fresh: s.bugs.every((b) => !b.dead && b.hp >= START_HP) },
    cut: null,              // cięcie nożem albo piłą: { saw, victim, age }
    run: 0,                 // tyle kroków jeszcze biegnie z piłą
    quiet: 0,
    done: false,
    fx: [],                 // zdarzenia dla ekranu (wybuchy, napisy, dźwięki), nie wpływają na grę
  };
}

const gravityOf = (s) => (MAP[s.map]?.gravity ?? GRAVITY) * (s.codes.includes("piorko") ? 0.5 : 1);

export const activeBug = (t) => t.s.bugs[t.s.activeId];
export const controllable = (t) => {
  const bug = activeBug(t);
  return !bug.dead && !t.hurt && !t.cut && !t.run && (t.phase === "aim" || t.phase === "retreat");
};

export function ammoLeft(t, id, team = t.s.team) {
  if (WEAPON[id].fury) return (t.s.fury?.[team] ?? 0) >= FURY_FULL ? 1 : 0;
  return WEAPON[id].ammo < 0 ? -1 : (t.s.ammo[team][id] ?? 0);
}

// Sterowanie: [nazwa, wartość, wartość2]. Ta sama kolejność zdarzeń daje tę samą turę.
export function input(t, [name, a, b]) {
  if (t.done) return;
  if (t.ghost) return ghostInput(t, [name, a, b]);
  if (name === "down" || name === "up") {
    const down = name === "down";
    t.keys[a] = down;
    if (a === "fire") return down ? firePressed(t) : fireReleased(t);
    if (down && t.run && a === "jump") return jump(t, false);
    if (!down || !controllable(t)) return;
    if (a === "jump") jump(t, false);
    if (a === "flip") jump(t, true);
    return;
  }
  if (name === "code") return castCode(t, a);
  if (!controllable(t)) return;
  if (name === "weapon") {
    const weapon = WEAPON[a];
    if (!weapon || t.phase !== "aim" || t.charging || t.torch || t.plane || t.burst || t.swarm || ammoLeft(t, a) === 0) return;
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
  if (id === "mikolaj") for (let i = 0; i < 6 && s.crates.length < MAX_CRATES; i++) dropCrate(s, t.mask, true, s.gore && i === 5);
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
  if (WEAPON[id].fury) t.s.fury[t.s.team] = 0;
  else if (WEAPON[id].ammo >= 0) t.s.ammo[t.s.team][id] -= 1;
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
  if (!controllable(t) || t.phase !== "aim" || t.torch || t.plane || t.burst || t.swarm) return;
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
    if (barrelAt(t, x, y)) break;
    x += dx * 2;
    y += dy * 2;
  }
  t.fx.push({ type: "beam", x0: bug.x, y0: bug.y, x1: x, y1: y });
  t.fx.push({ type: "sound", name: "shot" });
  if (steps < 700 && y <= t.s.water) explode(t, x, y, radius, power, knock, "kula");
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
      damage(t, other, 30, "cios");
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
    t.cut = { saw: false, victim: victim.id, age: 0 };
    t.fx.push({ type: "sound", name: "grab" });
  } else if (id === "pila") {
    if (bug.moving) return;
    spend(t, id);
    t.shot = true;
    t.run = RUN;
    t.fx.push({ type: "sound", name: "saw_start" });
  } else if (id === "harpun") {
    spend(t, id);
    t.projectiles.push({ kind: "harpoon", x: bug.x + dx * (R + 3), y: bug.y + dy * (R + 3), vx: dx * 11, vy: dy * 11, ux: dx, uy: dy, hooked: [], fuse: 0, age: 0 });
    t.fx.push({ type: "sound", name: "harpoon" });
    finishAttack(t);
  } else if (id === "walec") {
    const x = bug.x + bug.facing * 24;
    let y = bug.y - 2;
    while (y > bug.y - 14 && rollerBlocked(t.mask, x, y)) y -= 1;
    if (rollerBlocked(t.mask, x, y)) return t.fx.push({ type: "sound", name: "miss" });
    spend(t, id);
    t.projectiles.push({ kind: "roller", x, y, vx: 0, vy: 0, dir: bug.facing, hit: [bug.id], bloody: 0, fuse: 4 * TPS, age: 0 });
    t.fx.push({ type: "sound", name: "engine" });
    finishAttack(t);
  } else if (id === "karabin") {
    spend(t, id);
    t.shot = true;
    t.burst = { left: BULLETS, wait: 0 };
  } else if (id === "furia") {
    if (!t.target) return;
    spend(t, id);
    t.shot = true;
    t.swarm = { left: WASPS, wait: 0, goal: t.target };
    bug.facing = t.target[0] < bug.x ? -1 : 1;
    t.timer = Math.max(t.timer, 3 * TPS); // żeby zdążyły wylecieć wszystkie
    t.target = null;
    t.fx.push({ type: "sound", name: "fury" });
    call(t, "furia");
  } else if (id === "packa") {
    spend(t, id);
    for (const other of t.s.bugs) {
      if (other.dead || other === bug) continue;
      const ox = other.x - bug.x;
      const oy = other.y - bug.y;
      if (length(ox, oy) > R * 3.6 || ox * bug.facing < -4) continue;
      damage(t, other, 15, "cios");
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

export function push(bug, vx, vy) {
  bug.soft = false;
  bug.vx = clamp(bug.vx + vx, -MAX_SPEED, MAX_SPEED);
  bug.vy = clamp(bug.vy + vy, -MAX_SPEED, MAX_SPEED);
  bug.moving = true;
  bug.peak = 0;
}

// cause: klucz z DEATHS. Liczy się cios, który zabrał ostatnie życie, a nie upadek po nim.
export function damage(t, bug, amount, cause = "wybuch") {
  if (bug.dead || amount <= 0) return;
  if (t.s.event?.id === "podwojne") amount *= 2;
  if (t.s.codes.includes("komar")) amount = 1;
  if (bug.hp > 0) bug.cause = cause;
  hurtBy(t, bug, Math.min(amount, bug.hp));
  if (cause === "upadek" && bug.id === t.s.activeId) t.tally.clumsy = true;
  bug.hp = Math.max(0, bug.hp - amount);
  t.fx.push({ type: "text", x: bug.x, y: bug.y - R - 12, text: `-${amount}`, team: bug.team });
  if (bug.id === t.s.activeId) endMove(t);
}

// Utracone życie: dla spikera i na pasek furii drużyny.
function hurtBy(t, bug, lost) {
  if (lost <= 0) return;
  t.tally.lost[bug.id] = (t.tally.lost[bug.id] ?? 0) + lost;
  anger(t, bug.team, lost);
}

function anger(t, team, points) {
  const { fury } = t.s;
  if (!fury || fury[team] >= FURY_FULL) return;
  fury[team] = Math.min(FURY_FULL, fury[team] + points);
  // Drużynie, której nikt nie został, furia już się nie przyda.
  if (fury[team] >= FURY_FULL && t.s.bugs.some((b) => b.team === team && !b.dead && b.hp > 0)) call(t, "pelna", team);
}

// Żuk właśnie ginie. how: "woda" albo nic.
function fell(t, bug, how) {
  if (how === "woda") {
    t.tally.wet = true;
    anger(t, bug.team, bug.hp);
  } else {
    hurtBy(t, bug, bug.hp);
  }
  anger(t, bug.team, FURY_FOR_BUG);
  const left = t.s.bugs.filter((b) => b.team === bug.team && !b.dead && b !== bug).length;
  if (bug.team !== t.s.team && !t.ghost) t.tally.kills += 1;
  if (t.tally.kills >= 2 && bug.team !== t.s.team) call(t, t.tally.kills === 2 ? "dwa" : "masakra");
  else if (how === "woda") call(t, "burta");
  if (left === 0) call(t, "odpada", bug.team);
  else if (left === 1) call(t, "ostatni", bug.team);
}

// Zawołanie spikera (spiker.js). Na grę nie wpływa.
export const call = (t, id, team) => t.fx.push({ type: "call", id, ...(team ? { team } : {}) });

// Po tych broniach spiker nie woła „Pudło”.
const PEACEFUL = ["pas", "teleport", "palnik", "mina", "kladka", "lina", "plecak"];

// Ocena tury, gdy wszystko już wylądowało, a pokonani jeszcze stoją. Zwraca true, gdy spiker coś zawołał.
function judge(t) {
  if (t.judged || t.ghost || !t.s.chaos) return false;
  t.judged = true;
  const verdict = verdictOf(t);
  if (verdict) call(t, verdict);
  return Boolean(verdict);
}

function verdictOf(t) {
  const { lost, kills, clumsy, wet, fresh, barrels } = t.tally;
  const hurt = Object.keys(lost).map((id) => t.s.bugs[id]);
  const foes = hurt.filter((b) => b.team !== t.s.team);
  const own = hurt.filter((b) => b.team === t.s.team && b.id !== t.s.activeId);
  const sum = (bugs) => bugs.reduce((all, b) => all + lost[b.id], 0);
  if (sum(own) > sum(foes)) return "swoi";
  if (foes.length >= 3) return "potrojne";
  if (foes.length === 2) return "podwojnie";
  if (foes.length && fresh) return "krew";
  if (sum(foes) >= 60) return "bomba";
  if (foes.length || kills || wet) return null;
  if (lost[t.s.activeId]) return clumsy ? "ladowanie" : "sam";
  return t.shot && !barrels && !PEACEFUL.includes(t.weapon) ? "pudlo" : null;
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
  t.swarm = null;
  t.cut = null;
  t.run = 0;
}

// Dołek bez wybuchu.
export function dig(t, x, y, r, color) {
  const hole = [Math.round(x), Math.round(y), r];
  t.s.craters.push(hole);
  carve(t.mask, hole);
  t.fx.push({ type: "dig", x: hole[0], y: hole[1], r, ...(color ? { color } : {}) });
}

export function explode(t, x, y, radius, power, knock, cause) {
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
    damage(t, bug, Math.round(power * force), cause);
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
  shakeProps(t, x, y, radius);
  const hit = t.s.crates.filter((c) => length(c.x - x, c.y - y) < radius + 8);
  if (hit.length) t.s.crates = t.s.crates.filter((c) => !hit.includes(c));
}

// ---------- Ruch ----------

function walk(t, bug, dir) {
  bug.facing = dir;
  if (t.tick % 2 === 0) stride(t, bug, dir);
}

function stride(t, bug, dir) {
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
  const corpse = bug.dead;
  if (!corpse) fell(t, bug, "woda");
  bug.dead = true;
  bug.hp = 0;
  bug.moving = false;
  bug.drowned = true;
  bug.dying = 0; // inaczej tura czekałaby na koniec sceny, której już nie będzie
  bug.slump = 0;
  if (t.s.gore && !corpse && bug.x > -80 && bug.x < W + 80) {
    // Za krawędzią mapy przepada jeszcze w powietrzu, więc scena czeka, aż spadnie. Dalej kamera nie sięga.
    const kinds = IN_WATER.filter((kind) => kind !== t.s.sink); // dwa razy z rzędu nie ma tej samej
    bug.sink = MAP[t.s.map]?.lava ? "lawa" : kinds[randomInt(t.s, 0, kinds.length - 1)];
    t.s.sink = bug.sink;
    bug.sinking = SINKING[bug.sink] + (bug.y > t.s.water ? 0 : 40);
  }
  t.fx.push({ type: "splash", x: bug.x, y: t.s.water }, { type: "sound", name: "splash" });
  if (bug.id === t.s.activeId) endMove(t);
}

// Przesuwa ciało o (vx, vy) małymi krokami; zwraca normalną terenu przy zderzeniu.
export function advance(t, body, radiusBlocked) {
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

export function bounce(body, [nx, ny], keep) {
  const dot = body.vx * nx + body.vy * ny;
  body.vx = (body.vx - 2 * dot * nx) * keep;
  body.vy = (body.vy - 2 * dot * ny) * keep;
}

function stepBug(t, bug) {
  if (bug.sinking) return stepSinking(t, bug);
  if (bug.beheaded) return stepCorpse(t, bug);
  if (bug.death) return stepDeath(t, bug);
  if (bug.dead || bug.held) return;
  if (bug.flat) bug.flat -= 1;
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
      } else if (active && !t.torch && !t.charging && !t.burst && !t.swarm) {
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
      if (impact > SAFE_FALL && !t.jetOn && !rubber && !bug.soft) damage(t, bug, Math.min(45, Math.round((impact - SAFE_FALL) * 7) + 2), "upadek");
      if (normal[1] < -0.5) bug.soft = false;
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

const CONTACT = ["rocket", "bomb", "bottle", "acid", "drill", "hornet", "wasp", "meteor", "meteorite"]; // wybuchają przy trafieniu
const WEIGHTLESS = ["hornet", "wasp", "meteor", "meteorite"];

// Jeden krok pocisku; false, gdy już go nie ma.
function stepProjectile(t, p) {
  p.age += 1;
  if (["rocket", "bottle", "acid"].includes(p.kind)) p.vx += t.s.wind * 0.0045;
  if (p.kind === "hornet" || p.kind === "wasp") {
    // Cel w powietrzu okrążałby bez końca i tura by się nie skończyła.
    const arrived = p.kind === "wasp" && chase(t, p);
    if (arrived || p.age > (p.kind === "wasp" ? WASP_TIRED : HORNET_TIRED)) {
      blast(t, p.kind, p.x, p.y);
      return false;
    }
    steerHornet(p);
  }
  if (p.digging > 0) p.digging -= 1;
  else if (!WEIGHTLESS.includes(p.kind)) p.vy = Math.min(MAX_SPEED + 2, p.vy + t.gravity * (p.kind === "flame" ? 0.7 : p.kind === "harpoon" ? (p.hooked.length ? 0.8 : 0.2) : 1)); // nadziany żuk ciąży

  let flying;
  if (CONTACT.includes(p.kind)) flying = flyToHit(t, p);
  else if (p.kind === "flame") flying = stepFlame(t, p);
  else if (p.kind === "ant") flying = stepAnt(t, p);
  else if (p.kind === "harpoon") flying = flyHarpoon(t, p);
  else if (p.kind === "roller") flying = stepRoller(t, p);
  else if (p.kind === "puddle") flying = stepPuddle(t, p);
  else if (isHazard(p.kind)) flying = stepHazard(t, p);
  else flying = stepBouncing(t, p);
  if (!flying) return false;

  if (p.y > t.s.water) {
    t.fx.push({ type: "splash", x: p.x, y: t.s.water }, { type: "sound", name: "splash" });
    letGo(t, p);
    return false;
  }
  if (p.x > -400 && p.x < W + 400) return true;
  letGo(t, p);
  return false;
}

const touchesBug = (t, p) => t.s.bugs.some((b) => !b.dead && length(b.x - p.x, b.y - p.y) <= R + 2);

function flyToHit(t, p) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(p.vx), Math.abs(p.vy)) / 2));
  for (let i = 0; i < steps; i++) {
    p.x += p.vx / steps;
    p.y += p.vy / steps;
    if (p.kind === "wasp" && p.age < WASP_RISE) continue;
    const onBug = t.s.bugs.some((b) => !b.dead && length(b.x - p.x, b.y - p.y) <= R + 2 && !(p.age < 6 && b.id === t.s.activeId)) || Boolean(barrelAt(t, p.x, p.y));
    const inside = solid(t.mask, p.x, p.y);
    if (!onBug && inside && p.kind === "drill" && drillOn(t, p)) return true;
    if (onBug || inside) {
      if (p.kind === "bottle") shatter(t, p);
      else if (p.kind === "acid") spill(t, p);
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

// Osa goni swojego żuka, a gdy go nie ma, leci w jedno miejsce. Zwraca true, gdy tam dotarła.
function chase(t, p) {
  const prey = t.s.bugs[p.prey];
  if (prey && !prey.dead) p.goal = [prey.x, prey.y];
  return p.age > WASP_RISE && length(p.goal[0] - p.x, p.goal[1] - p.y) < 9;
}

function shatter(t, p) {
  const speed = length(p.vx, p.vy) || 1;
  const x = p.x - (p.vx / speed) * 6;
  const y = p.y - (p.vy / speed) * 6;
  flames(t, x, y, 12);
  t.fx.push({ type: "poof", x, y, color: ["#FFC93C", "#FF8A5B"] }, { type: "sound", name: "glass" });
}

export function flames(t, x, y, count) {
  for (let i = 0; i < count; i++) {
    t.projectiles.push({ kind: "flame", x, y, vx: (i - (count - 1) / 2) * 0.34 + random(t.s) - 0.5, vy: -1.4 - random(t.s) * 1.8, life: 150 + randomInt(t.s, 0, 40), landed: false, fuse: 0, age: 0 });
  }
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
    damage(t, bug, 5, "ogien");
    t.fx.push({ type: "sound", name: "burn" });
  }
}

// Harpun przebija żuka i ciągnie go za sobą, aż grot albo żuk trafi w ziemię.
function flyHarpoon(t, p) {
  const steps = Math.max(1, Math.ceil(length(p.vx, p.vy)));
  const speed = length(p.vx, p.vy) || 1;
  p.ux = p.vx / speed;
  p.uy = p.vy / speed;
  for (let i = 0; i < steps; i++) {
    p.x += p.vx / steps;
    p.y += p.vy / steps;
    let stuck = solid(t.mask, p.x, p.y);
    for (const bug of t.s.bugs) {
      if (bug.dead || bug.held || p.hooked.includes(bug.id) || (p.age < 6 && bug.id === t.s.activeId) || length(bug.x - p.x, bug.y - p.y) > R + 1) continue;
      p.hooked.push(bug.id);
      bug.held = true;
      damage(t, bug, 45, "harpun");
      blood(t, p.x, p.y, p.ux * 2.4, p.uy * 2.4 - 0.8, 26);
      t.fx.push({ type: "sound", name: "impale" });
      p.vx *= 0.8;
      p.vy *= 0.8;
    }
    for (const id of p.hooked) {
      const bug = t.s.bugs[id];
      // Najpierw grot przechodzi na wylot, dopiero potem zabiera żuka.
      const ahead = (p.x - bug.x) * p.ux + (p.y - bug.y) * p.uy;
      if (ahead < 8 + p.hooked.indexOf(id) * 14) continue;
      const x = bug.x + p.vx / steps;
      const y = bug.y + p.vy / steps;
      const lift = [0, 1, 2, 3].find((up) => !blocked(t.mask, x, y - up));
      if (lift === undefined) stuck = true;
      else Object.assign(bug, { x, y: y - lift });
    }
    if (stuck) {
      t.fx.push({ type: "sound", name: "thud" });
      letGo(t, p, true);
      return false;
    }
  }
  if (p.hooked.length && t.tick % 2 === 0) blood(t, p.x, p.y, p.vx * 0.2, p.vy * 0.2, 3);
  return true;
}

// Koniec lotu harpuna. pinned: wbił się, więc zabici zostają na nim, a ranni spadają.
function letGo(t, p, pinned = false) {
  const hooked = (p.hooked ?? []).map((id) => t.s.bugs[id]);
  const last = hooked.findLast((bug) => !bug.dead && bug.hp <= 0);
  for (const bug of hooked) {
    bug.held = false;
    if (bug.dead) continue;
    if (pinned && bug.hp <= 0 && t.s.gore) {
      // n: ilu żuków przebija harpun. Rysujemy go raz, z ostatnim z nich.
      bug.pin = { x: p.x, y: p.y, ux: p.ux, uy: p.uy, n: bug === last ? hooked.indexOf(bug) + 1 : 0 };
      die(t, bug, "przybity");
    } else {
      push(bug, -p.ux * 1.2, -1.6);
    }
  }
}

const rollerBlocked = (mask, x, y) => solid(mask, x, y) || RING.some(([dx, dy]) => solid(mask, x + (dx * ROLLER_R) / R, y + (dy * ROLLER_R) / R));

// Walec toczy się po ziemi, wjeżdża na stopnie i zostawia za sobą krwawy ślad.
function stepRoller(t, p) {
  p.fuse -= 1;
  const free = (x, y) => !rollerBlocked(t.mask, x, y);
  let stuck = false;
  if (free(p.x, p.y + 1)) {
    for (let i = 0; i < p.vy && free(p.x, p.y + 1); i++) p.y += 1;
    if (free(p.x + p.dir, p.y)) p.x += p.dir;
  } else {
    p.vy = 0;
    for (let i = t.tick % 2; i < 2 && !stuck; i++) {
      const up = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => free(p.x + p.dir, p.y - n));
      if (up === undefined) stuck = true;
      else {
        p.x += p.dir;
        p.y -= up;
        for (let down = 0; down < 5 && free(p.x, p.y + 1); down++) p.y += 1;
      }
    }
  }
  if (p.fuse <= 0 || stuck) {
    blast(t, "roller", p.x, p.y);
    return false;
  }
  if (p.age % 20 === 0) t.fx.push({ type: "sound", name: "engine" });
  for (const bug of t.s.bugs) {
    if (bug.dead || p.hit.includes(bug.id) || Math.abs(bug.x - p.x) > ROLLER_R + 5 || Math.abs(bug.y - p.y) > ROLLER_R + 7) continue;
    p.hit.push(bug.id);
    p.bloody = 90;
    bug.flat = FLAT;
    damage(t, bug, 60, "walec");
    blood(t, bug.x, bug.y + 4, p.dir * 1.5, -1.6, 44);
    t.fx.push({ type: "sound", name: "crunch" });
    if (bug.hp <= 0 && t.s.gore) die(t, bug, "placek");
  }
  if (p.bloody > 0) {
    p.bloody -= 1;
    if (p.bloody % 9 === 0) t.fx.push({ type: "pool", x: p.x, y: p.y + ROLLER_R, r: 2 + p.bloody / 18 });
  }
  return true;
}

export function spill(t, p) {
  t.fx.push({ type: "poof", x: p.x, y: p.y, color: ["#B6F23C", "#6FBF1F"] }, { type: "sound", name: "glass" }, { type: "sound", name: "sizzle" });
  for (const bug of t.s.bugs) if (!bug.dead && length(bug.x - p.x, bug.y - p.y) < 34) damage(t, bug, 28, "kwas");
  t.projectiles.push({ kind: "puddle", x: p.x, y: p.y, vx: 0, vy: 0, life: 150, fuse: 0, age: 0 });
}

// Kałuża kwasu wyżera pod sobą dół i parzy każdego, kto w nią wpadł.
function stepPuddle(t, p) {
  p.vy = 0;
  if (p.age > p.life) return false;
  for (let i = 0; i < 3 && !solid(t.mask, p.x, p.y + 1); i++) p.y += 1;
  if (p.age % 9 === 0) {
    const hole = [Math.round(p.x + random(t.s) * 14 - 7), Math.round(p.y + 2), 11];
    t.s.craters.push(hole);
    carve(t.mask, hole);
    t.fx.push({ type: "dig", x: hole[0], y: hole[1], r: hole[2], color: ["#B6F23C", "#6FBF1F"] });
  }
  if (p.age % 45 === 0) t.fx.push({ type: "sound", name: "sizzle" });
  if (p.age % 25 === 0) {
    for (const bug of t.s.bugs) if (!bug.dead && Math.abs(bug.x - p.x) < 19 && Math.abs(bug.y - p.y) < 22) damage(t, bug, 7, "kwas");
  }
  return true;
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

// Furia: osy wylatują jedna po drugiej w górę, trochę w różne strony, a potem skręcają do celu.
function stepSwarm(t) {
  const { swarm } = t;
  swarm.wait -= 1;
  if (swarm.wait > 0) return;
  swarm.wait = 7;
  swarm.left -= 1;
  const bug = activeBug(t);
  const [dx, dy] = aimVector(t, 45 + random(t.s) * 70);
  const goal = [swarm.goal[0] + random(t.s) * 44 - 22, swarm.goal[1] + random(t.s) * 24 - 12];
  const far = (b) => length(b.x - swarm.goal[0], b.y - swarm.goal[1]);
  const foes = t.s.bugs.filter((b) => !b.dead && b.team !== bug.team && far(b) < WASP_SIGHT).sort((a, b) => far(a) - far(b) || a.id - b.id);
  const prey = foes.length ? foes[swarm.left % foes.length].id : -1;
  t.projectiles.push({ kind: "wasp", prey, x: bug.x + dx * (R + 3), y: bug.y + dy * (R + 3), vx: dx * 4.8, vy: dy * 4.8, goal, fuse: 0, age: 0 });
  t.fx.push({ type: "sound", name: "wasp" });
  if (swarm.left <= 0) {
    t.swarm = null;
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
      damage(t, other, 15, "ogien");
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

// Bieg z piłą: prosto przed siebie, „Skok” działa, a pierwszy napotkany żuk idzie pod ostrze.
function stepRun(t) {
  const bug = activeBug(t);
  t.run -= 1;
  if (t.run % 10 === 0) t.fx.push({ type: "sound", name: "saw_run" });
  if (!bug.moving) {
    stride(t, bug, bug.facing);
    if (t.tick % 2 === 0 && !bug.moving) stride(t, bug, bug.facing);
    if (bug.moving) bug.vx = bug.facing * 1.6;
  }
  const near = (other) => {
    const front = (other.x - bug.x) * bug.facing;
    return !other.dead && other !== bug && front >= -4 && front <= R * 2.4 && Math.abs(other.y - bug.y) <= R * 2;
  };
  const victim = t.s.bugs.filter(near).sort((a, b) => Math.abs(a.x - bug.x) - Math.abs(b.x - bug.x))[0];
  if (victim) {
    t.run = 0;
    t.cut = { saw: true, victim: victim.id, age: 0 };
    t.fx.push({ type: "sound", name: "scream" });
  } else if (t.run <= 0) {
    finishAttack(t);
  }
}

function stepSaw(t) {
  const { cut } = t;
  const victim = t.s.bugs[cut.victim];
  const dir = activeBug(t).facing;
  cut.age += 1;
  if (cut.age < SAW.off) {
    if (victim.dead) cut.age = SAW.off; // np. utonął, zanim piła skończyła
    else if (cut.age > 8) {
      // Łańcuch wyrzuca wszystko za siebie.
      if (cut.age % 2 === 0) blood(t, victim.x - dir * 2, victim.y - 4, -dir * 2.6, -2.2, 5);
      if (cut.age % 14 === 0) gibs(t, victim, 3, 2.6, ["meat", "gut", "shell"]);
      if (cut.age % 8 === 0) t.fx.push({ type: "sound", name: "saw_cut" });
    }
  } else if (cut.age === SAW.off && !victim.dead) {
    activeBug(t).bloody = true;
    t.fx.push({ type: "gore" }, { type: "sound", name: "behead" });
    die(t, victim, "polowy");
  }
  if (cut.age >= SAW.end) {
    t.cut = null;
    finishAttack(t);
  }
}

const gibs = (t, bug, n, power, kinds) => t.fx.push({ type: "gibs", x: bug.x, y: bug.y - 2, n, power, kinds, team: bug.team });

function die(t, bug, kind) {
  fell(t, bug);
  Object.assign(bug, { hp: 0, dead: true, moving: false, flat: 0, death: kind, dying: DYING[kind] });
  t.fx.push({ type: "sound", name: "scream" });
  if (bug.id === t.s.activeId) endMove(t);
}

// Co dzieje się w kolejnych krokach śmierci (age od 1). Wygląd rysuje smierc.js.
const SCRIPT = {
  // Puchnie i rozrywa go na kawałki. Tylko ta śmierć rani stojących obok.
  strzepy(t, bug, age) {
    if (age === 6) t.fx.push({ type: "sound", name: "inflate" });
    if (age !== 36) return;
    explode(t, bug.x, bug.y, 24, 20, 4);
    gibs(t, bug, 26, 6.5);
    blood(t, bug.x, bug.y, 0, -3.2, 110);
    t.fx.push({ type: "gore" }, { type: "sound", name: "splat" });
  },
  // Głowa rośnie jak balon i pęka. Dalej jest już zwykłe ciało bez głowy.
  glowa(t, bug, age) {
    if (age === 4) t.fx.push({ type: "sound", name: "inflate" });
    if (age !== DYING.glowa) return;
    delete bug.death;
    Object.assign(bug, { beheaded: true, head: null, slump: SLUMP });
    gibs(t, { ...bug, x: bug.x + bug.facing * 6, y: bug.y - 8 }, 13, 5, ["eye", "eye", "meat", "bone", "meat", "gut"]);
    blood(t, bug.x + bug.facing * 5, bug.y - 6, 0, -2.6, 80);
    t.fx.push({ type: "gore" }, { type: "sound", name: "splat" });
  },
  // Chwila ciszy, czerwona kreska i dwie połówki leżą po bokach.
  polowy(t, bug, age) {
    if (age === 2) t.fx.push({ type: "sound", name: "stab" });
    if (age === 24) {
      blood(t, bug.x, bug.y - 4, 0, -3.4, 60);
      gibs(t, bug, 7, 3, ["gut", "gut", "meat", "bone"]);
      t.fx.push({ type: "sound", name: "splat" });
    }
    if (age > 24 && age < 60 && age % 3 === 0) blood(t, bug.x, bug.y - 2, 0, -2.4 * (1 - age / 80), 4);
    if (age === 50) t.fx.push({ type: "sound", name: "thud" });
    puddle(t, bug, age, 40);
  },
  // Ciało spływa z kości, szkielet jeszcze stoi, a potem się rozsypuje.
  szkielet(t, bug, age) {
    if (age > 8 && age < 62 && age % 5 === 0) {
      const y = bug.y - 14 + (age - 8) * 0.42;
      gibs(t, { ...bug, y }, 1, 1.8, ["meat", "shell", "gut"]);
      blood(t, bug.x, y, 0, -0.8, 7);
    }
    if (age === 10 || age === 34) t.fx.push({ type: "sound", name: "melt" });
    if (age === 72 || age === 92) t.fx.push({ type: "sound", name: "bones" });
    puddle(t, bug, age, 30);
  },
  spalony(t, bug, age) {
    if (age < 80 && age % 12 === 0) t.fx.push({ type: "sound", name: "burn" });
    if (age === 40) t.fx.push({ type: "sound", name: "scream" });
    if (age === 92) t.fx.push({ type: "sound", name: "bones" }, { type: "poof", x: bug.x, y: bug.y, color: ["#2B2530", "#5A5060"] });
  },
  // Tryska z kilku ran naraz i pada na plecy.
  krwotok(t, bug, age) {
    if (age < 78 && age % 2 === 0) {
      const wound = (age / 2) % 3;
      blood(t, bug.x + bug.facing * (wound * 5 - 7), bug.y - 3 + wound, bug.facing * (wound - 1) * 2.2, -2.8 * (1 - age / 120), 4);
    }
    if (age % 20 === 5 && age < 70) t.fx.push({ type: "sound", name: "gush" });
    if (age === 82) t.fx.push({ type: "sound", name: "thud" });
    puddle(t, bug, age, 40);
  },
  placek(t, bug, age) {
    if (age === 4) {
      blood(t, bug.x - 6, bug.y + 6, -2.6, -1.2, 30);
      blood(t, bug.x + 6, bug.y + 6, 2.6, -1.2, 30);
      gibs(t, bug, 5, 3, ["gut", "meat"]);
      t.fx.push({ type: "sound", name: "splat" });
    }
    puddle(t, bug, age, 4);
  },
  roztopiony(t, bug, age) {
    if (age % 32 === 4) t.fx.push({ type: "sound", name: "melt" });
    if (age < 100 && age % 6 === 0) blood(t, bug.x, bug.y, 0, -0.9, 3);
    puddle(t, bug, age, 50);
  },
  przybity(t, bug, age) {
    if (age % 8 === 0) blood(t, bug.x, bug.y + 5, 0, 0.4, 4);
    if (age === 1) gibs(t, bug, 4, 2.5, ["gut", "meat"]);
  },
};

function puddle(t, bug, age, from) {
  if (age >= from && age % 10 === 0) t.fx.push({ type: "pool", x: bug.x, y: bug.y + R, r: 5 + Math.min(14, (age - from) / 4) });
}

function stepDeath(t, bug) {
  if (bug.drowned) return;
  // Przybity wisi, dopóki trzyma go ziemia wokół grota.
  const hangs = bug.pin && [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dy]) => solid(t.mask, bug.pin.x + dx, bug.pin.y + dy));
  if (!hangs && fallCorpse(t, bug)) return;
  if (!bug.dying) return;
  bug.dying -= 1;
  const age = DYING[bug.death] - bug.dying;
  if (age > 0) SCRIPT[bug.death](t, bug, age);
}

// Zwłoki spadają, gdy zniknie pod nimi ziemia. Zwraca true, gdy wpadły do wody.
function fallCorpse(t, bug) {
  for (let i = 0; i < 2 && !grounded(t.mask, bug); i++) {
    bug.y += 1;
    if (bug.pin) bug.pin.y += 1;
  }
  if (bug.y <= t.s.water) return false;
  drown(t, bug);
  return true;
}

function stepSinking(t, bug) {
  bug.sinking -= 1;
  const age = SINKING[bug.sink] - bug.sinking;
  if (age === 0) splash(t, bug.x);
  if (age > 0) SINK_SCRIPT[bug.sink](t, bug, age);
}

// wide: duży plusk, szeroki na całego rekina
function splash(t, x, wide = false) {
  for (const dx of wide ? [-14, 0, 14] : [0]) t.fx.push({ type: "splash", x: x + dx, y: t.s.water });
  t.fx.push({ type: "sound", name: "splash" });
}

// Co dzieje się w kolejnych krokach śmierci w wodzie (age od 1). Wygląd rysuje smierc.js.
const SINK_SCRIPT = {
  // Obgryzają go do kości.
  piranie(t, bug, age) {
    if (age % 13 === 6 && age < 85) t.fx.push({ type: "sound", name: "bite" });
    if (age > 8 && age < 85 && age % 4 === 0) blood(t, bug.x + (age % 3) * 6 - 6, t.s.water - 1, 0, -2.6, 5);
    if (age === 30 || age === 55 || age === 75) gibs(t, { ...bug, y: t.s.water - 1 }, 3, 4.5, ["bone", "meat", "shell"]);
  },
  // Płetwa zatacza koło, rekin wyskakuje pionowo i połyka go w całości.
  rekin(t, bug, age) {
    if (age === 6 || age === 28) t.fx.push({ type: "sound", name: "shark" });
    if (age === SHARK.up - 4) t.fx.push({ type: "sound", name: "scream" });
    if (age === SHARK.up + 4) splash(t, bug.x, true);
    if (age === SHARK.bite) {
      blood(t, bug.x, t.s.water - 38, 0, -2.4, 70);
      gibs(t, { ...bug, y: t.s.water - 36 }, 4, 5, ["leg", "shell", "leg", "meat"]);
      t.fx.push({ type: "gore" }, { type: "sound", name: "crunch" });
    }
    if (age === SHARK.bite + 9 || age === SHARK.bite + 17) t.fx.push({ type: "sound", name: "bite" });
    if (age === SHARK.down) splash(t, bug.x + bug.facing * 14, true);
    if (age === SHARK.burp) {
      t.fx.push({ type: "text", x: bug.x + bug.facing * 38, y: t.s.water - 20, text: "Bek!", team: bug.team }, { type: "sound", name: "burp" });
    }
  },
  // Macka puka go w plecy, owija, ściska i wciąga pod wodę, a na koniec macha na pożegnanie.
  macka(t, bug, age) {
    if (age === 26) splash(t, bug.x - bug.facing * 26);
    if (TENTACLE.taps.includes(age)) t.fx.push({ type: "sound", name: "tap" });
    if (age === TENTACLE.grab) t.fx.push({ type: "sound", name: "grab" }, { type: "sound", name: "scream" });
    if (TENTACLE.squeezes.includes(age)) {
      blood(t, bug.x, t.s.water - 42, 0, -2.6, 26);
      gibs(t, { ...bug, y: t.s.water - 40 }, 2, 4, ["gut", "eye"]);
      t.fx.push({ type: "sound", name: "splat" });
    }
    if (age === TENTACLE.down) splash(t, bug.x, true);
    if (age > TENTACLE.down && age < 150 && age % 7 === 0) t.fx.push({ type: "sound", name: "bubble" });
  },
  // Dwa razy wypływa, poddaje się, a potem zostają po nim bąbelki i duszek.
  babelki(t, bug, age) {
    if (age === 18 || age === 60) t.fx.push({ type: "sound", name: "splash" });
    if (age % 9 === 4 && age < BUBBLES.ghost) t.fx.push({ type: "sound", name: "bubble" });
    if (age === BUBBLES.ghost) t.fx.push({ type: "sound", name: "angel" });
  },
  lawa(t, bug, age) {
    if (age % 13 === 6 && age < 85) t.fx.push({ type: "sound", name: "burn" });
  },
};

// Cięcie nożem. Napastnik stoi w miejscu, czas tury czeka, a po wszystkim zostaje chwila na ucieczkę.
function stepCut(t) {
  const { cut } = t;
  if (cut.saw) return stepSaw(t);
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
  fell(t, victim);
  Object.assign(victim, { hp: 0, dead: true, beheaded: true, moving: false, slump: SLUMP });
  victim.head = { x: victim.x + victim.facing * 5, y: victim.y - 5, vx: dir * 1.1, vy: -3.3, a: 0, moving: true };
  activeBug(t).bloody = true;
  blood(t, victim.x + victim.facing * 3, victim.y - 5, dir * 1.2, -3.4, 70);
  t.fx.push({ type: "gore" }, { type: "sound", name: "behead" });
}

// Ciało bez głowy chwilę stoi i tryska, potem pada. Razem z głową zostaje na mapie do końca partii.
function stepCorpse(t, bug) {
  if (bug.head) stepHead(t, bug);
  if (bug.drowned || fallCorpse(t, bug) || !bug.slump) return;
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
    t.fx.push({ type: "sound", name: isSkull(crate) ? "skull" : "pickup" });
    return false;
  });
}

// Skrzynka z czaszką: w środku losowa broń z extra, ale jaka, wiadomo dopiero po otwarciu.
export const isSkull = (crate) => Boolean(WEAPON[crate.gift]?.extra);

function stepCrates(t) {
  if (t.tick === 1 && t.s.crates.some((c) => c.fresh)) t.fx.push({ type: "skull" }, { type: "sound", name: "skull" });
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
  if (t.swarm) stepSwarm(t);
  if (t.ghost) stepGhost(t);
  if (t.omen) stepOmen(t);
  if (t.run) stepRun(t);
  if (t.cut) stepCut(t);
  for (const other of t.s.bugs) stepBug(t, other);
  collectCrates(t);
  // Odłamki dodane w trakcie tego kroku zaczynają lecieć od następnego.
  const flying = t.projectiles;
  t.projectiles = [];
  for (const p of flying) if (stepProjectile(t, p)) t.projectiles.push(p);
  burnBugs(t);
  stepMines(t);
  stepProps(t);
  stepCrates(t);

  if (t.phase === "aim" || t.phase === "retreat") {
    if (t.phase === "aim" && !t.torch && !t.cut && !t.run) t.timer -= 1;
    if (t.phase === "retreat") t.timer -= 1;
    if (t.timer <= 0) {
      t.phase = "settle";
      dropGear(t);
    } else if (bug.dead && !t.ghost) {
      t.phase = "settle";
    }
  } else if (t.phase === "settle") {
    settle(t);
  }
}

function settle(t) {
  const busy = t.projectiles.length || t.plane || t.omen || propsBusy(t) || t.s.mines.some((m) => m.fuse) || t.s.bugs.some((b) => (!b.dead && b.moving) || b.held || b.slump || b.dying || b.sinking || b.head?.moving);
  t.quiet = busy ? 0 : t.quiet + 1;
  if (t.quiet < TPS * 0.75) return;
  if (judge(t)) {
    t.quiet = -APPLAUSE;
    return;
  }
  // Pokonane żuki giną po kolei.
  const fallen = t.s.bugs.find((b) => !b.dead && b.hp <= 0);
  if (fallen && t.s.gore) {
    const kinds = DEATHS[fallen.cause ?? "wybuch"];
    die(t, fallen, kinds[randomInt(t.s, 0, kinds.length - 1)]);
    fallen.dying += 24; // tyle ma kamera na dojazd
    t.quiet = TPS / 4;
    return;
  }
  if (fallen) {
    fallen.dead = true;
    explode(t, fallen.x, fallen.y, 24, 20, 4);
    t.quiet = 0;
    return;
  }
  if (startOmen(t)) {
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
  s.bugs = s.bugs.map(({ id, team, name, x, y, hp, dead, drowned, facing, bloody, beheaded, head, death, pin }) => ({
    id, team, name, x: round2(x), y: round2(y), hp, dead, facing, ...(drowned ? { drowned } : {}), ...(bloody ? { bloody } : {}),
    ...(beheaded ? { beheaded, head: head && { x: round2(head.x), y: round2(head.y), a: round2(head.a) } } : {}),
    ...(death ? { death } : {}), ...(death && pin ? { pin: { x: round2(pin.x), y: round2(pin.y), ux: round2(pin.ux), uy: round2(pin.uy), n: pin.n } } : {}),
  }));
  s.crates = s.crates.map((c) => ({ x: c.x, y: c.y, gift: c.gift }));
  s.mines = s.mines.map((m) => ({ x: round2(m.x), y: m.y }));
  if (s.props) s.props = snapshotProps(s.props);
  s.turnNo += 1;
  return passTurn(s, t.mask);
}

function passTurn(s, mask) {
  const teams = teamsOf(s);
  const left = teams.filter((team) => alive(s, team).length);
  if (left.length < 2) {
    s.winner = left[0] ?? "remis";
    return s;
  }
  // Kolejna drużyna, która ma jeszcze jakiegoś żuka. W trzy i cztery osoby także ta bez żuków, jako duch.
  do s.team = teams[(teams.indexOf(s.team) + 1) % teams.length];
  while (!left.includes(s.team) && !(s.chaos && teams.length > 2));
  if (s.chaos) s.ghost = !left.includes(s.team);
  if (s.ghost) {
    s.activeId = s.bugs.find((b) => b.team === s.team).id;
    if (s.event && !EVENT[s.event.id].round) s.event = null; // już się rozegrało
    return s;
  }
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
  if (s.gust) s.wind = s.gust; // wicher ducha
  delete s.gust;
  if (s.chaos) forecast(s, left.length, suddenDeathTurn(teams.length));
  else if (s.turnNo >= suddenDeathTurn(teams.length)) s.water -= 14;
  const skulls = s.crates.filter(isSkull).length;
  if (s.turnNo >= 2 && s.crates.length - skulls < CRATE_LIMIT && random(s) < 0.35) dropCrate(s, mask);
  if (s.gore && skulls < SKULL_LIMIT && random(s) < SKULL_CHANCE) dropCrate(s, mask, true, true);
  if (s.chaos) supplyProps(s, mask);
  return s;
}

// falling: skrzynka zaczyna na górze i opada na spadochronie, zamiast od razu stać na ziemi.
export function dropCrate(s, mask, falling = false, skull = false) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const x = randomInt(s, 120, W - 120);
    let y = 20;
    while (y < s.water && solid(mask, x, y + 8)) y++; // pod sufit
    const top = y;
    while (y < s.water && !solid(mask, x, y + 8)) y++;
    if (y >= s.water - 10 || solid(mask, x, y)) continue;
    if (s.bugs.some((b) => !b.dead && length(b.x - x, b.y - y) < 40)) continue;
    s.crates.push({ x, y: falling ? top : y, gift: giftFor(s, skull), ...(skull ? { fresh: true } : {}) }); // fresh: tylko w pierwszej turze
    return;
  }
}

// Zawartość skrzynki: tylko to, czego da się użyć na tej mapie i w tej partii.
export function giftFor(s, skull) {
  const weapons = Object.keys(s.ammo.a).filter((id) => Boolean(WEAPON[id].extra) === skull);
  const gifts = skull ? weapons : ["hp", "hp", "hp", "hp", "hp", ...weapons];
  return gifts[randomInt(s, 0, gifts.length - 1)];
}

// Przeciwnik zniknął: tura przepada bez ruchu.
export function skipTurn(snapshot) {
  const turn = createTurn(snapshot);
  return nextSnapshot(turn);
}
