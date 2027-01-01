// Wydarzenia i finały Bitwy.
//
// Wydarzenie jest zapowiadane turę wcześniej (s.soon), żeby każdy mógł się przygotować. Te z round trwają całą
// kolejkę (s.event.left), a pozostałe rozgrywają się raz, na koniec tury, gdy wszystko już się uspokoi.
// Finał zaczyna się po suddenDeathTurn i jest inny na każdej mapie: poziom wody rośnie, a na koniec każdej tury
// dzieje się to, co w SCRIPTS. Liczymy jak w silniku: bez Math.sin, Math.random i zegara.

import { W, H, length, random, randomInt } from "./liczby.js";
import { MAP } from "./mapy.js";
import { R, advance, bounce, call, damage, dig, dropCrate, explode, push, solid } from "./silnik.js";

// short: na etykietę pod zegarem.
export const EVENTS = [
  { id: "trzesienie", name: "Trzęsienie ziemi", short: "Trzęsienie", text: "Na koniec tury żuki podskoczą, miny się odpalą, a brzegi osypią." },
  { id: "tornado", name: "Tornado", short: "Tornado", text: "Na koniec tury porwie każdego, kto nie ma dachu nad głową." },
  { id: "miny", name: "Deszcz min", short: "Deszcz min", text: "Na koniec tury z góry spadnie sześć min." },
  { id: "zrzut", name: "Zrzut skrzynek", short: "Skrzynki", text: "Na koniec tury spadną cztery skrzynki, w tym jedna z czaszką." },
  { id: "mgla", name: "Mgła", short: "Mgła", text: "Przez całą kolejkę widać tylko okolice drużyny, która ma ruch.", round: true },
  { id: "podwojne", name: "Podwójne obrażenia", short: "Obrażenia ×2", text: "Przez całą kolejkę każdy cios boli dwa razy mocniej.", round: true },
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

// water: o ile na turę podnosi się woda (albo lawa). Bez tego partia mogłaby się nigdy nie skończyć.
export const FINALES = {
  wyspa: { id: "sztorm", name: "Sztorm", short: "Sztorm", text: "Pioruny biją w najwyższe miejsca, a woda się podnosi.", water: 11 },
  kanion: { id: "glazy", name: "Spadające głazy", short: "Głazy", text: "Po każdej turze z góry lecą głazy, a woda się podnosi.", water: 9 },
  lodowiec: { id: "lawina", name: "Lawina", short: "Lawina", text: "Po każdej turze przez mapę toczą się śnieżne kule, a woda się podnosi.", water: 9 },
  archipelag: { id: "przyplyw", name: "Przypływ", short: "Przypływ", text: "Woda podnosi się w oczach.", water: 20 },
  jaskinia: { id: "strop", name: "Strop się wali", short: "Strop", text: "Po każdej turze spadają stalaktyty, a lawa się podnosi.", water: 9 },
  miasto: { id: "rozbiorka", name: "Kamienice się walą", short: "Kamienice", text: "Po każdej turze sypią się domy, a woda się podnosi.", water: 9 },
  ksiezyc: { id: "meteory", name: "Deszcz meteorów", short: "Meteory", text: "Po każdej turze spadają trzy meteory, a woda się podnosi.", water: 8 },
};

// Co jest zapowiedziane na następną turę: { name, text } albo null.
export const eventNext = (s) => (s.soon === "final" ? FINALES[s.map] : (EVENT[s.soon] ?? null));
// Co działa w tej turze.
export const eventNow = (s) => (s.finale ? FINALES[s.map] : (EVENT[s.event?.id] ?? null));

const fits = (id, map) => !(id === "tornado" && (map.roof || map.calm)) && !(id === "mgla" && map.calm);

export const firstEventAt = (s) => randomInt(s, 3, 5);

// Pogoda na turę, która się zaczyna. left: ile drużyn jeszcze gra, finaleTurn: od której tury jest finał.
export function forecast(s, left, finaleTurn) {
  if (s.finale || s.soon === "final") {
    s.finale = true;
    s.soon = null;
    s.event = null;
    s.water -= FINALES[s.map].water;
    return;
  }
  if (s.event) {
    s.event.left -= 1;
    if (s.event.left <= 0) s.event = null;
  }
  if (s.soon) {
    const turns = EVENT[s.soon].round ? left : 1;
    s.event = { id: s.soon, left: turns };
    s.lastEvent = s.soon;
    s.soon = null;
    s.eventAt = s.turnNo + turns + randomInt(s, 2, 4);
  }
  if (s.turnNo >= finaleTurn - 1) s.soon = "final";
  else if (!s.event && s.turnNo + 1 >= s.eventAt) {
    const choice = EVENTS.filter((e) => e.id !== s.lastEvent && fits(e.id, MAP[s.map]));
    s.soon = choice[randomInt(s, 0, choice.length - 1)].id;
  }
}

// ---------- Na koniec tury ----------

// Zaczyna to, co ma się stać po tej turze. false, gdy nic.
export function startOmen(t) {
  if (!t.s.chaos || t.ghost || t.omened) return false;
  const now = eventNow(t.s);
  if (!now || !SCRIPTS[now.id]) return false;
  if (new Set(t.s.bugs.filter((b) => !b.dead).map((b) => b.team)).size < 2) return false; // już po bitwie
  t.omened = true;
  t.omen = { id: now.id, age: 0, dir: random(t.s) < 0.5 ? 1 : -1, hit: [] };
  if (now.id === "tornado") t.omen.x = t.omen.dir > 0 ? -60 : W + 60;
  call(t, now.id);
  return true;
}

export function stepOmen(t) {
  t.omen.age += 1;
  if (!SCRIPTS[t.omen.id](t, t.omen, t.omen.age)) t.omen = null;
}

const living = (t) => t.s.bugs.filter((b) => !b.dead);
const sound = (t, name) => t.fx.push({ type: "sound", name });
const somewhere = (t) => randomInt(t.s, 90, W - 90);

// Pierwsza ziemia pod niebem (w jaskini pod sufitem) w kolumnie x.
function surface(t, x) {
  let y = 0;
  while (y < H && solid(t.mask, x, y)) y++;
  while (y < H && !solid(t.mask, x, y)) y++;
  return y;
}

// Czy nad (x, y) nie ma żadnego dachu.
export function exposed(mask, x, y) {
  for (let up = y - R - 2; up > 0; up -= 3) if (solid(mask, x, up)) return false;
  return true;
}

// Skrypty zwracają true, dopóki trwają. age liczy kroki od 1.
const SCRIPTS = {
  trzesienie(t, omen, age) {
    if (age % 5 === 1) t.fx.push({ type: "shake", power: 9 });
    if (age % 40 === 1) sound(t, "quake");
    if (age === 20) for (const mine of t.s.mines) mine.fuse ||= randomInt(t.s, 20, 60);
    if (age === 20 || age === 55 || age === 90) {
      for (const bug of living(t)) push(bug, random(t.s) * 3.4 - 1.7, -2 - random(t.s) * 1.6);
      for (const p of t.s.props) if (!p.chute) p.vy = -1.5 - random(t.s);
    }
    if (age % 9 === 0) {
      const x = somewhere(t);
      const y = surface(t, x);
      if (y < t.s.water) dig(t, x, y, randomInt(t.s, 9, 17));
    }
    return age < 120;
  },

  tornado(t, omen, age) {
    omen.x += omen.dir * 5;
    if (age % 50 === 1) sound(t, "tornado");
    for (const bug of living(t)) {
      if (omen.hit.includes(bug.id) || Math.abs(bug.x - omen.x) > 24 || !exposed(t.mask, bug.x, bug.y)) continue;
      omen.hit.push(bug.id);
      push(bug, omen.dir * (2.5 + random(t.s) * 2), -6.5 - random(t.s) * 1.5);
    }
    for (const p of t.s.props) {
      if (p.caught || p.chute || Math.abs(p.x - omen.x) > 20 || !exposed(t.mask, p.x, p.y)) continue;
      p.caught = true;
      p.vx = omen.dir * 2.2;
      p.vy = -5.5;
    }
    return omen.x > -80 && omen.x < W + 80;
  },

  miny(t, omen, age) {
    if (age % 9 === 1 && age < 54 && t.s.mines.length < 16) {
      const x = randomInt(t.s, 120, W - 120);
      let y = 20;
      while (y < t.s.water && solid(t.mask, x, y + 6)) y++;
      if (y < t.s.water - 20 && !living(t).some((b) => Math.abs(b.x - x) < 45)) {
        t.s.mines.push({ x, y, vy: 1 });
        sound(t, "beep");
      }
    }
    return age < 70 || (age < 400 && t.s.mines.some((m) => m.vy > 0));
  },

  zrzut(t, omen, age) {
    if (age === 1) sound(t, "plane");
    if (age % 14 === 1 && age < 56 && t.s.crates.length < 12) dropCrate(t.s, t.mask, true, age === 1);
    return age < 80;
  },

  // Piorun bije w najwyższe z kilku miejsc, a żuk na szczycie też się liczy.
  sztorm(t, omen, age) {
    if (age === 25 || age === 75) {
      const spots = [1, 2, 3, 4].map(() => {
        const x = somewhere(t);
        return { x, y: surface(t, x) };
      });
      for (const bug of living(t)) if (random(t.s) < 0.5 && exposed(t.mask, bug.x, bug.y)) spots.push({ x: bug.x, y: bug.y });
      const { x, y } = spots.reduce((a, b) => (b.y < a.y ? b : a));
      t.fx.push({ type: "bolt", x, y }, { type: "sound", name: "thunder" });
      if (y < t.s.water) explode(t, x, y, 30, 32, 5.5, "ogien");
    }
    return age < 110;
  },

  glazy(t, omen, age) {
    if (age === 1) sound(t, "quake");
    if (age === 10 || age === 45 || age === 80) {
      t.projectiles.push({ kind: "boulder", x: somewhere(t), y: -30, vx: random(t.s) * 4 - 2, vy: 2, life: 280, hit: [], dents: 0, fuse: 0, age: 0 });
    }
    return age < 90 || rolling(t);
  },

  lawina(t, omen, age) {
    if (age % 45 === 1 && age < 130) sound(t, "quake");
    if (age % 5 === 1) t.fx.push({ type: "shake", power: 4 });
    if (age % 16 === 8 && age < 104) {
      t.projectiles.push({ kind: "snow", x: somewhere(t), y: -30, vx: omen.dir * 3, vy: 1, dir: omen.dir, life: 300, hit: [], fuse: 0, age: 0 });
    }
    return age < 110 || rolling(t);
  },

  strop(t, omen, age) {
    if (age === 1) sound(t, "quake");
    if (age % 16 === 8 && age < 104) {
      const x = somewhere(t);
      let y = 0;
      while (y < H && solid(t.mask, x, y)) y++;
      if (y > 4 && y < t.s.water - 60) {
        dig(t, x, y - 4, 9);
        t.projectiles.push({ kind: "spike", x, y: y + 8, vx: 0, vy: 0.5, fuse: 0, age: 0 });
      }
    }
    return age < 110 || rolling(t);
  },

  rozbiorka(t, omen, age) {
    if (age === 1) sound(t, "quake");
    if (age === 15 || age === 50 || age === 85) {
      for (let attempt = 0; attempt < 30; attempt++) {
        const x = somewhere(t);
        const y = surface(t, x);
        if (y > 590 || y > t.s.water - 20) continue; // sama ulica
        explode(t, x, y + randomInt(t.s, 10, 60), 46, 28, 5);
        break;
      }
    }
    return age < 120;
  },

  meteory(t, omen, age) {
    if (age === 5 || age === 40 || age === 75) {
      const x = somewhere(t);
      const lean = random(t.s) * 3 - 1.5;
      t.projectiles.push({ kind: "meteorite", x: x - lean * 40, y: -60, vx: lean, vy: 6.5, fuse: 0, age: 0 });
      sound(t, "meteor");
    }
    return age < 85 || t.projectiles.some((p) => p.kind === "meteorite");
  },
};

// ---------- Głazy, śnieżne kule i stalaktyty ----------

const HAZARDS = {
  boulder: { r: 11, hurt: 28, cause: "walec" },
  snow: { r: 12, hurt: 18, cause: "cios" },
  spike: { r: 6, hurt: 32, cause: "harpun" },
};
export const isHazard = (kind) => Object.hasOwn(HAZARDS, kind);
const rolling = (t) => t.projectiles.some((p) => isHazard(p.kind));

// Jeden krok; false, gdy już się rozsypał.
export function stepHazard(t, p) {
  const { r, hurt, cause } = HAZARDS[p.kind];
  const crumble = () => {
    t.fx.push({ type: "poof", x: p.x, y: p.y, color: p.kind === "snow" ? ["#F4FBFF", "#BFE3F7"] : ["#8A7A76", "#5E5256"] }, { type: "sound", name: "thud" });
    return false;
  };
  if (p.life !== undefined && p.age > p.life) return crumble();
  const edge = r * 0.7;
  const hits = (x, y) => solid(t.mask, x, y + r) || solid(t.mask, x - r, y) || solid(t.mask, x + r, y) || solid(t.mask, x, y - r)
    || solid(t.mask, x - edge, y + edge) || solid(t.mask, x + edge, y + edge);
  const speed = length(p.vx, p.vy);
  const normal = advance(t, p, hits);
  for (const bug of living(t)) {
    if (p.hit?.includes(bug.id) || length(bug.x - p.x, bug.y - p.y) > R + r) continue;
    p.hit?.push(bug.id);
    damage(t, bug, hurt, cause);
    push(bug, (p.vx > 0 ? 1 : -1) * (p.kind === "snow" ? 4.5 : 2.5), -3);
    t.fx.push({ type: "sound", name: "punch" });
    if (p.kind === "spike") return crumble();
  }
  if (!normal) return true;
  if (p.kind === "spike") {
    dig(t, p.x, p.y + r, 11);
    return crumble();
  }
  if (p.kind === "boulder" && speed > 4 && p.dents < 3) {
    p.dents += 1;
    dig(t, p.x, p.y + r, 15);
    t.fx.push({ type: "sound", name: "thud" }, { type: "shake", power: 5 });
  }
  bounce(p, normal, p.kind === "snow" ? 0.6 : 0.5);
  if (p.kind === "snow") p.vx = Math.max(-4, Math.min(4, p.vx + p.dir * 0.5));
  return true;
}
