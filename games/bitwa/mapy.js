// Mapy Bitwy: kształt terenu z ziarna. Barwy i tło są w motywy.js.
// Liczymy tylko tym, co jest w liczby.js, bo oba telefony muszą dostać dokładnie tę samą mapę.
//
// gravity – przyciąganie, calm – bez wiatru, roof – sufit nad mapą (bez broni spadających z nieba)

import { W, H, sin, random, randomInt, fillCircle, fillRect, fillBeam } from "./liczby.js";

export const MAPS = [
  { id: "wyspa", name: "Wyspa", text: "Pagórki, jaskinie i wiszące skały." },
  { id: "kanion", name: "Kanion", text: "Skalne stoły, urwiska i kamienny most." },
  { id: "lodowiec", name: "Lodowiec", text: "Ostre szczyty i tunele w lodzie." },
  { id: "archipelag", name: "Archipelag", text: "Małe wyspy, dużo wody." },
  { id: "jaskinia", name: "Jaskinia", text: "Sufit nad głową, lawa pod nogami. Bez nalotów.", roof: true, lava: true },
  { id: "miasto", name: "Miasto", text: "Kamienice z pokojami i kanałami." },
  { id: "ksiezyc", name: "Księżyc", text: "Słabe przyciąganie i brak wiatru.", gravity: 0.085, calm: true },
];
export const MAP = Object.fromEntries(MAPS.map((m) => [m.id, m]));
export const isMap = (id) => MAPS.some((m) => m.id === id);

// Mapa nowej gry: wybrana albo losowa, ale inna niż poprzednia.
export function pickMap(seed, wanted, previous) {
  if (isMap(wanted)) return wanted;
  const choice = MAPS.filter((m) => m.id !== previous);
  return choice[(seed >>> 0) % choice.length].id;
}

const between = (g, lo, hi) => lo + random(g) * (hi - lo);

// Brzegi mapy schodzą do morza.
function shore(x, width, steep) {
  const edge = Math.min(x, W - 1 - x);
  return edge < width ? ((width - edge) * (width - edge)) / steep : 0;
}

const column = (mask, x, top, bottom, value) => {
  for (let y = Math.max(0, Math.round(top)); y < Math.min(H, Math.round(bottom)); y++) mask[y * W + x] = value;
};

const SHAPES = {
  // Pagórki, kilka jaskiń i wiszących skał.
  wyspa(mask, g) {
    const waves = [
      [70 + random(g) * 50, 0.004 + random(g) * 0.003, random(g) * 6],
      [30 + random(g) * 40, 0.009 + random(g) * 0.006, random(g) * 6],
      [8 + random(g) * 14, 0.025 + random(g) * 0.02, random(g) * 6],
    ];
    const base = 440 + random(g) * 80;
    for (let x = 0; x < W; x++) {
      let top = base;
      for (const [amp, freq, phase] of waves) top += amp * sin(x * freq + phase);
      column(mask, x, Math.max(150, Math.round(top + shore(x, 190, 80))), H, 1);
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
  },

  // Płaskie stoły na przemian z dolinami, pośrodku wąwóz do samej wody z mostem nad nim.
  kanion(mask, g) {
    const parts = [];
    let high = random(g) < 0.5;
    for (let x = 90; x < W - 90; high = !high) {
      const width = high ? between(g, 150, 250) : between(g, 110, 190);
      parts.push({ from: x, to: Math.min(W - 90, x + width), high, level: high ? between(g, 310, 430) : between(g, 560, 640) });
      x += width;
    }
    const top = new Float64Array(W).fill(H);
    for (const p of parts) for (let x = Math.round(p.from); x < p.to; x++) top[x] = p.level;
    // Jedna ściana doliny jest pionowa, druga daje się wejść.
    for (const [i, p] of parts.entries()) {
      if (p.high || i === 0 || i === parts.length - 1) continue;
      const slope = between(g, 1.6, 2.6);
      const leftwards = random(g) < 0.5;
      const wall = leftwards ? parts[i - 1].level : parts[i + 1].level;
      for (let d = 0; d < (p.level - wall) / slope; d++) {
        const x = Math.round(leftwards ? p.from + d : p.to - 1 - d);
        if (x > 0 && x < W) top[x] = Math.min(top[x], wall + d * slope);
      }
    }
    const phase = random(g) * 6;
    for (let x = 0; x < W; x++) if (top[x] < H) column(mask, x, top[x] + 5 * sin(x * 0.05 + phase) + shore(x, 150, 90), H, 1);
    const valleys = parts.filter((p, i) => !p.high && i > 0 && i < parts.length - 1);
    const gorge = valleys.reduce((a, b) => (Math.abs(a.from + a.to - W) <= Math.abs(b.from + b.to - W) ? a : b));
    const middle = (gorge.from + gorge.to) / 2;
    const half = between(g, 42, 60);
    for (let x = Math.round(middle - half); x < middle + half; x++) column(mask, x, 480, H, 0);
    const [left, right] = [parts[parts.indexOf(gorge) - 1], parts[parts.indexOf(gorge) + 1]];
    for (let i = 0; i <= 40; i++) {
      const k = i / 40;
      const x = left.to - 25 + (right.from - left.to + 50) * k;
      fillCircle(mask, x, left.level + 16 + (right.level - left.level) * k - 26 * sin(k * 3.14), 13, 1);
    }
    const ledges = randomInt(g, 2, 4);
    for (let i = 0; i < ledges; i++) {
      const x = between(g, 200, W - 320);
      const y = between(g, 190, 260);
      fillBeam(mask, x, y, x + between(g, 50, 120), y + between(g, -8, 8), 13, 1);
    }
  },

  // Szczyty jak zęby, długi tunel i półki z soplami.
  lodowiec(mask, g) {
    const peaks = [];
    const count = randomInt(g, 5, 6);
    for (let i = 0; i < count; i++) {
      peaks.push([170 + ((i + between(g, 0.25, 0.75)) * (W - 340)) / count, between(g, 130, 300), between(g, 100, 170)]);
    }
    const phase = random(g) * 6;
    for (let x = 0; x < W; x++) {
      let rise = 0;
      for (const [center, height, width] of peaks) {
        const k = 1 - Math.abs(x - center) / width;
        if (k > 0) rise = Math.max(rise, height * k * (0.55 + 0.45 * k));
      }
      column(mask, x, 590 + 14 * sin(x * 0.021 + phase) + 4 * sin(x * 0.11) - rise + shore(x, 170, 90), H, 1);
    }
    const tunnels = randomInt(g, 2, 3);
    for (let i = 0; i < tunnels; i++) {
      let x = 150 + ((i + random(g) * 0.4) * (W - 300)) / tunnels;
      let y = between(g, 520, 590);
      const tilt = between(g, -1.2, 1.2);
      const steps = randomInt(g, 22, 36);
      for (let j = 0; j < steps; j++) {
        fillCircle(mask, x, y, 19 + 4 * sin(j * 0.7), 0);
        x += 11;
        y = Math.min(690, y + tilt + 3 * sin(j * 0.5 + phase));
      }
    }
    const shelves = randomInt(g, 3, 5);
    for (let i = 0; i < shelves; i++) {
      const x = 200 + ((i + random(g) * 0.6) * (W - 500)) / shelves;
      const y = between(g, 170, 270);
      const width = between(g, 80, 150);
      fillBeam(mask, x, y, x + width, y, 10, 1);
      for (let d = 6; d < width - 4; d += 20) spike(mask, x + d, y, between(g, 6, 10), between(g, 20, 46), 1);
    }
  },

  // Grzybowate wyspy na słupach i kładki z kamieni nad wodą.
  archipelag(mask, g) {
    const count = randomInt(g, 5, 6);
    const step = (W - 160) / count;
    for (let i = 0; i < count; i++) {
      const center = 80 + (i + 0.5) * step + between(g, -18, 18);
      const half = between(g, 0.32, 0.4) * step;
      const level = between(g, 420, 610);
      const phase = random(g) * 6;
      for (let x = Math.round(center - half); x <= center + half; x++) {
        const d = (x - center) / half;
        const top = level + 46 * d * d * d * d + 9 * sin(x * 0.045 + phase);
        const trunk = Math.abs(d) < 0.42 + 0.06 * sin(x * 0.2);
        column(mask, x, top, trunk ? H : top + 34 + 120 * (1 - d * d) * (1 - Math.abs(d)), 1);
      }
      if (i > 0) {
        const x = 80 + i * step;
        const y = between(g, 260, 400);
        const reach = between(g, 22, 48);
        fillBeam(mask, x - reach, y, x + reach, y + between(g, -10, 10), between(g, 11, 16), 1);
      }
      if (random(g) < 0.5) {
        const y = level - between(g, 150, 210);
        fillBeam(mask, center - 34, y, center + 34, y, 12, 1);
      }
    }
  },

  // Grota: sufit ze stalaktytami, półki i szczeliny do lawy.
  jaskinia(mask, g) {
    mask.fill(1);
    const [p1, p2, p3] = [random(g) * 6, random(g) * 6, random(g) * 6];
    const roof = (x) => 112 + 26 * sin(x * 0.007 + p1) + 9 * sin(x * 0.031 + p2);
    const floor = (x) => 596 + 38 * sin(x * 0.0085 + p3) + 10 * sin(x * 0.037 + p1);
    for (let x = 0; x < W; x++) {
      const edge = Math.min(x, W - 1 - x);
      if (edge < 34) continue;
      const wall = edge < 90 ? ((90 - edge) * (90 - edge)) / 18 : 0;
      column(mask, x, roof(x) + wall * 0.6, floor(x) - wall * 0.6, 0);
    }
    for (let i = 0; i < 3; i++) {
      const center = (W * (i + 1)) / 4 + between(g, -90, 90);
      const half = between(g, 42, 66);
      for (let x = Math.round(center - half - 26); x < center + half + 26; x++) {
        const over = Math.abs(x - center) - half;
        column(mask, x, 480, over > 0 ? floor(x) + 60 - over * 2.3 : H, 0);
        if (over > 0) column(mask, x, floor(x) + 60 - over * 2.3, H, 1);
      }
    }
    const teeth = randomInt(g, 9, 13);
    for (let i = 0; i < teeth; i++) {
      const x = 110 + ((i + random(g)) * (W - 220)) / teeth;
      spike(mask, x, roof(x) - 8, between(g, 11, 24), between(g, 50, 140), 1);
    }
    const ledges = randomInt(g, 7, 9);
    for (let i = 0; i < ledges; i++) {
      const x = 130 + ((i + random(g) * 0.7) * (W - 330)) / ledges;
      const y = i % 2 ? between(g, 290, 360) : between(g, 410, 480);
      fillBeam(mask, x, y, x + between(g, 70, 150), y + between(g, -14, 14), between(g, 10, 14), 1);
    }
  },

  // Kamienice o kilku piętrach: do środka wchodzi się drzwiami, oknami albo dziurą po rakiecie.
  // rooms (nieobowiązkowe): druga maska, w której zaznaczamy wnętrza, żeby ekran narysował tylną ścianę.
  miasto(mask, g, rooms) {
    const STOREY = 62;
    const STREET = 630;
    const WALL = 12;
    for (let x = 0; x < W; x++) column(mask, x, STREET + shore(x, 110, 60), H, 1);
    const houses = [];
    let before = 0;
    for (let x = 130; x < W - 240; ) {
      const width = Math.min(between(g, 130, 200), W - 130 - x);
      let storeys = randomInt(g, 2, 6);
      if (storeys === before) storeys = storeys > 3 ? storeys - 2 : storeys + 2;
      before = storeys;
      houses.push({ x, width, roof: STREET - storeys * STOREY, storeys });
      x += width + between(g, 46, 92);
    }
    for (const { x, width, roof, storeys } of houses) {
      fillRect(mask, x, roof - WALL, x + width, STREET, 1);
      for (let i = 0; i < storeys; i++) {
        const top = roof + i * STOREY;
        const ground = i === storeys - 1;
        const bottom = ground ? STREET : top + STOREY - WALL;
        fillRect(mask, x + WALL, top, x + width - WALL, bottom, 0);
        if (rooms) fillRect(rooms, x, top - WALL, x + width, bottom, 1);
        if (ground || random(g) < 0.65) fillRect(mask, x - 1, bottom - 32, x + WALL + 1, bottom, 0);
        if (ground || random(g) < 0.65) fillRect(mask, x + width - WALL - 1, bottom - 32, x + width + 1, bottom, 0);
        // Dziura w stropie: przejście na niższe piętro.
        if (!ground) {
          const hole = between(g, x + 26, x + width - 66);
          fillRect(mask, hole, bottom - 1, hole + 38, bottom + WALL + 1, 0);
        }
      }
      // Komin na dachu.
      if (random(g) < 0.6) {
        const at = between(g, x + 14, x + width - 38);
        fillRect(mask, at, roof - WALL - between(g, 16, 32), at + 22, roof - WALL, 1);
      }
    }
    for (let i = 0; i + 1 < houses.length; i++) {
      const from = houses[i].x + houses[i].width;
      const to = houses[i + 1].x;
      if (i % 2 === 0) fillRect(mask, from + 9, 600, to - 9, H, 0); // kanał
      const rise = Math.abs(houses[i].roof - houses[i + 1].roof);
      // Deska między dachami.
      if (rise <= 2 * STOREY && random(g) < 0.6) fillBeam(mask, from - 6, houses[i].roof - 6, to + 6, houses[i + 1].roof - 6, 6, 1);
    }
    const holes = randomInt(g, 2, 4);
    for (let i = 0; i < holes; i++) fillCircle(mask, between(g, 160, W - 160), between(g, 330, 600), between(g, 18, 32), 0);
  },

  // Łagodne wzgórza z kraterami i dryfujące skały.
  ksiezyc(mask, g) {
    const [p1, p2] = [random(g) * 6, random(g) * 6];
    const top = (x) => 520 + 62 * sin(x * 0.0055 + p1) + 20 * sin(x * 0.017 + p2);
    for (let x = 0; x < W; x++) column(mask, x, top(x) + shore(x, 140, 60), H, 1);
    const craters = randomInt(g, 7, 10);
    for (let i = 0; i < craters; i++) {
      const x = 150 + ((i + random(g)) * (W - 300)) / craters;
      const r = between(g, 28, 74);
      fillCircle(mask, x, top(x) - r * 0.35, r, 0);
    }
    const rocks = randomInt(g, 6, 9);
    for (let i = 0; i < rocks; i++) {
      const x = 150 + ((i + random(g)) * (W - 300)) / rocks;
      const y = between(g, 150, 330);
      const r = between(g, 20, 42);
      fillCircle(mask, x, y, r, 1);
      fillCircle(mask, x + r * 0.7, y + r * 0.25, r * 0.7, 1);
      fillCircle(mask, x + r * 0.2, y - r * 1.1, r * 0.55, 0);
    }
  },
};

// Sopel (w dół) o podstawie 2 × half.
function spike(mask, cx, y, half, size, value) {
  for (let x = Math.round(cx - half); x <= cx + half; x++) {
    if (x >= 0 && x < W) column(mask, x, y, y + size * (1 - Math.abs(x - cx) / half), value);
  }
}

export function generateTerrain(seed, map = "wyspa", rooms) {
  const mask = new Uint8Array(W * H);
  SHAPES[map](mask, { rng: seed | 0 }, rooms);
  return mask;
}
