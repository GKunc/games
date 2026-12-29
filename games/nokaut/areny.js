// Areny: podłoga, niebo i klocki dookoła. Środek ringu jest w (0, 0), a kamera krąży na zewnątrz,
// dlatego wysokie rzeczy stoją dopiero od 13 metrów, a bliżej tylko niskie.

import { Parts, AXES, KIND, color as c, scale } from "./grafika.js";
import { RING } from "./silnik.js";

// Zawsze te same „losowe” liczby, żeby arena wyglądała tak samo przy każdym wejściu.
function dice(seed) {
  let s = seed;
  return (from = 0, to = 1) => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    return from + ((s >> 8) / 0x7fffff) * (to - from);
  };
}

const ring = (angle, r) => [Math.cos(angle) * r, 0, Math.sin(angle) * r];
// Osie obrócone przodem do środka areny: x patrzy na ring.
const inward = (angle) => ({ x: [-Math.cos(angle), 0, -Math.sin(angle)], y: [0, 1, 0], z: [Math.sin(angle), 0, -Math.cos(angle)] });
const local = (at, f, x, y, z) => [at[0] + f.x[0] * x + f.z[0] * z, at[1] + y, at[2] + f.x[2] * x + f.z[2] * z];

// ---------- Rzeczy ----------

function house(p, angle, r, { w, h, wall, roof, lamp, lit, gable = false }) {
  const at = ring(angle, r);
  const f = inward(angle);
  p.box(local(at, f, 0, h / 2, 0), [4, h, w], wall, { frame: f, round: 0.08 });
  p.box(local(at, f, 0.05, h + 0.08, 0), [4.3, 0.24, w + 0.3], roof, { frame: f, round: 0.06 });
  if (gable) p.box(local(at, f, 1.2, h + 0.95, 0), [1.4, 1.9, w * 0.92], wall, { frame: f, round: 0.08, taper: 0.45 });
  else p.add(f, local(at, f, 0, h + 0.9, 0), [2, 0.75, w / 2], 0.1, 0.35, roof);
  const cols = Math.max(2, Math.round(w / 1.15));
  const rows = Math.max(1, Math.round((h - 2.2) / 1.5));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const z = ((i + 0.5) / cols - 0.5) * (w - 0.5);
      const on = lit(0, 1) < 0.62;
      p.box(local(at, f, 2, 2.9 + j * 1.5, z), [0.14, 0.95, 0.62], c("#FFF4D6"), { frame: f, round: 0.03 });
      p.box(local(at, f, 2.05, 2.9 + j * 1.5, z), [0.12, 0.76, 0.44], on ? lamp : c("#2B2358"), { frame: f, round: 0.02, kind: KIND.glow });
    }
  }
  // Brama i szyld.
  p.box(local(at, f, 2, 0.95, 0), [0.14, 1.9, 1.1], c("#3A2146"), { frame: f, round: 0.04 });
  p.box(local(at, f, 2.3, 2.02, 0), [0.9, 0.12, 1.7], roof, { frame: f, round: 0.04 });
}

function spruce(p, x, z, h, leaf) {
  p.limb([x, 0, z], [x, h * 0.3, z], 0.14, 0.12, c("#5B3A2A"));
  for (let i = 0; i < 3; i++) {
    const y = h * (0.2 + i * 0.25);
    p.add(AXES, [x, y + h * 0.17, z], [0.02, h * 0.17, 0.02], h * (0.24 - i * 0.055), 0.1, i % 2 ? leaf : scale(leaf, 0.86));
  }
}

function sheep(p, x, z, angle) {
  const f = { x: [Math.cos(angle), 0, Math.sin(angle)], y: [0, 1, 0], z: [-Math.sin(angle), 0, Math.cos(angle)] };
  const at = [x, 0, z];
  p.add(f, local(at, f, 0, 0.56, 0), [0.16, 0.04, 0.06], 0.26, 1, c("#FFF8EA"), KIND.soft);
  for (const [a, b] of [[-0.2, 0.12], [0.12, -0.14], [0.02, 0.16], [-0.12, -0.12]]) p.ball(local(at, f, a, 0.7, b), 0.17, c("#FFFDF5"), KIND.soft);
  p.add(f, local(at, f, 0.46, 0.68, 0), [0.07, 0.02, 0.01], 0.11, 0.9, c("#3B2F46"));
  p.ball(local(at, f, 0.38, 0.82, 0), 0.12, c("#FFFDF5"), KIND.soft);
  for (const z2 of [-0.12, 0.12]) {
    p.limb(local(at, f, 0.38, 0.72, z2 * 0.7), local(at, f, 0.36, 0.7, z2 * 1.9), 0.04, 0.03, c("#3B2F46"));
    p.ball(local(at, f, 0.55, 0.72, z2 * 0.55), 0.022, c("#FFFFFF"), KIND.glow);
    for (const x2 of [-0.2, 0.2]) p.limb(local(at, f, x2, 0.36, z2), local(at, f, x2, 0.02, z2), 0.045, 0.04, c("#3B2F46"));
  }
}

function lamppost(p, at, glow, h = 3.4) {
  const [x, , z] = at;
  p.limb([x, 0, z], [x, h, z], 0.07, 0.045, c("#241D3F"));
  p.box([x, 0.12, z], [0.36, 0.24, 0.36], c("#241D3F"), { round: 0.05 });
  p.ball([x, h + 0.16, z], 0.2, glow, KIND.glow);
  p.add(AXES, [x, h + 0.36, z], [0, 0.03, 0], 0.16, 0.4, c("#241D3F"));
}

function crate(p, at, size, wood, angle = 0) {
  const f = inward(angle);
  p.box([at[0], at[1] + size / 2, at[2]], [size, size, size], wood, { frame: f, round: 0.04 });
  for (const y of [0.12, 0.88]) p.box([at[0], at[1] + size * y, at[2]], [size * 1.05, size * 0.14, size * 1.05], scale(wood, 0.78), { frame: f, round: 0.02 });
}

function barrel(p, x, z, body, hoop, h = 0.95) {
  p.limb([x, 0.16, z], [x, h - 0.16, z], 0.32, 0.32, body);
  for (const y of [0.22, h - 0.22]) p.add(AXES, [x, y, z], [0.18, 0.02, 0.18], 0.17, 1, hoop, KIND.metal);
}

// ---------- Areny ----------

function rynek() {
  const p = new Parts(700);
  const r = dice(7);
  const walls = ["#F2B56B", "#E27D60", "#8FC1B5", "#F6D186", "#C38BC9", "#7FA8D9", "#E8A0A0"].map(c);
  const roofs = ["#7A2E3A", "#8C3B3B", "#5A2A4C"].map(c);
  const lamp = c("#FFD98A");
  let angle = 0;
  let i = 0;
  while (angle < Math.PI * 2 - 0.12) {
    const w = r(4.2, 5.6);
    const wide = (w + 0.12) / 18;
    if (i !== 5) house(p, angle + wide / 2, 19, { w, h: r(5, 8.4), wall: walls[i % walls.length], roof: roofs[i % roofs.length], lamp, lit: r, gable: i % 3 === 1 });
    else {
      // Ratusz z wieżą i zegarem.
      const at = ring(angle + wide / 2, 19.5);
      const f = inward(angle + wide / 2);
      p.box(local(at, f, 0, 6, 0), [3.6, 12, 3.6], c("#D9895B"), { frame: f, round: 0.1 });
      p.add(f, local(at, f, 0, 13.6, 0), [1.8, 1.5, 1.8], 0.15, 0.08, c("#3F7F78"));
      p.add({ x: f.y, y: f.x, z: scale(f.z, -1) }, local(at, f, 1.82, 10, 0), [0, 0.04, 0], 1.05, 1, c("#FFF4D6"), KIND.glow);
      p.limb(local(at, f, 1.95, 10, 0), local(at, f, 1.95, 10.7, 0), 0.06, 0.04, c("#241D3F"));
      p.limb(local(at, f, 1.95, 10, 0), local(at, f, 1.95, 10.2, 0.45), 0.06, 0.05, c("#241D3F"));
    }
    angle += wide;
    i += 1;
  }
  for (let k = 0; k < 8; k++) lamppost(p, ring(k * 0.785 + 0.3, 11.4), lamp);
  // Stragany w paski.
  for (let k = 0; k < 5; k++) {
    const a = k * 1.257 + 0.75;
    const at = ring(a, 13);
    const f = inward(a);
    const cloth = [c("#D93A3F"), c("#2C7BC9"), c("#3DA66B"), c("#E08A1E"), c("#8E44AD")][k];
    p.box(local(at, f, 0, 0.5, 0), [1, 1, 2.6], c("#9B6A43"), { frame: f, round: 0.05 });
    for (const z of [-1.25, 1.25]) p.limb(local(at, f, 0.4, 0, z), local(at, f, 0.4, 2.2, z), 0.05, 0.05, c("#5B3A2A"));
    for (let s = 0; s < 6; s++) p.box(local(at, f, 0.15, 2.3, -1.2 + s * 0.48), [1.6, 0.14, 0.48], s % 2 ? c("#FFF4D6") : cloth, { frame: f, round: 0.03 });
    for (let s = 0; s < 6; s++) p.ball(local(at, f, 0.2 + (s % 2) * 0.24, 1.1, -1 + s * 0.4), 0.15, [c("#F0504B"), c("#F2BC3D"), c("#7CC75B")][s % 3]);
  }
  return {
    parts: p,
    floor: { pattern: 1, a: c("#C08F73"), b: c("#A9745E"), line: c("#6B4152") },
    sky: {
      sun: [0.5, 0.85, 0.6], top: c("#3B2A7A"), low: c("#FFA36B"), far: c("#8A4A78"), near: c("#5A3168"), lamp: c("#FFD27A"),
      disc: c("#FFEDB8"), discAt: [-0.75, 0.42, -0.8, 0.07], skyline: 1, stars: 0.35, fog: [...c("#E88F72"), 0.012], shade: [0.6, 0.48, 0.76], glow: scale(c("#FFB070"), 0.4),
    },
  };
}

function hala() {
  const p = new Parts(700);
  const r = dice(21);
  // Płot z żerdzi, za nim owce, siano, smreki i bacówka.
  const posts = 22;
  for (let i = 0; i < posts; i++) {
    const a = (i / posts) * Math.PI * 2;
    const b = ((i + 1) / posts) * Math.PI * 2;
    const at = ring(a, 8.4);
    const to = ring(b, 8.4);
    p.limb(at, [at[0], 1.02 + r(-0.06, 0.08), at[2]], 0.08, 0.06, c("#8A5B3A"));
    if (i % 11 === 4) continue;
    for (const y of [0.42, 0.8]) p.limb([at[0], y + r(-0.05, 0.05), at[2]], [to[0], y + r(-0.05, 0.05), to[2]], 0.05, 0.045, c("#A8754A"));
  }
  for (let i = 0; i < 9; i++) {
    const at = ring(i * 0.7 + r(0, 0.4), r(9.8, 13));
    sheep(p, at[0], at[2], r(0, 6.28));
  }
  for (let i = 0; i < 5; i++) {
    const at = ring(i * 1.257 + 0.35, r(14.5, 17));
    p.add(AXES, [at[0], 0.9, at[2]], [0.02, 0.7, 0.02], 0.95, 0.42, c("#E8C15A"), KIND.soft);
    p.limb([at[0], 1.6, at[2]], [at[0], 2.7, at[2]], 0.05, 0.03, c("#8A5B3A"));
  }
  for (let i = 0; i < 46; i++) {
    const at = ring(r(0, 6.28), r(18, 34));
    spruce(p, at[0], at[2], r(3, 5.6), c("#2F6B4F"));
  }
  const a = 4.3;
  const at = ring(a, 16);
  const f = inward(a);
  for (let i = 0; i < 6; i++) p.box(local(at, f, 0, 0.22 + i * 0.4, 0), [3.6, 0.42, 5.2], i % 2 ? c("#8A5B3A") : c("#9C6A44"), { frame: f, round: 0.16 });
  p.add(f, local(at, f, 0, 3.7, 0), [2.1, 1.3, 2.9], 0.12, 0.12, c("#5E4636"));
  p.box(local(at, f, 1.8, 0.95, 0.4), [0.14, 1.8, 1], c("#3E2A1E"), { frame: f, round: 0.03 });
  p.box(local(at, f, 1.85, 1.4, -1.4), [0.12, 0.7, 0.7], c("#FFE08A"), { frame: f, round: 0.03, kind: KIND.glow });
  for (let i = 0; i < 26; i++) {
    // Kwiatki, niskie, więc mogą rosnąć tuż za ringiem.
    const q = ring(r(0, 6.28), r(6.7, 11));
    p.limb(q, [q[0], 0.16, q[2]], 0.012, 0.01, c("#3F8F4E"));
    p.ball([q[0], 0.19, q[2]], 0.05, [c("#FFFFFF"), c("#FFC93C"), c("#B66BD9")][i % 3]);
  }
  return {
    parts: p,
    floor: { pattern: 0, a: c("#7DBB55"), b: c("#67A849"), line: c("#B69A62") },
    sky: {
      sun: [0.45, 0.95, 0.5], top: c("#3E8FE0"), low: c("#CDEBFA"), far: c("#7F9CC4"), near: c("#4E8767"), lamp: c("#FFFFFF"),
      disc: c("#FFF8D8"), discAt: [0.7, 0.75, -0.7, 0.07], skyline: 0, stars: 0, fog: [...c("#BFE3F2"), 0.014], shade: [0.62, 0.66, 0.84], glow: scale(c("#FFFFFF"), 0.24),
    },
  };
}

function dach() {
  const p = new Parts(500);
  const r = dice(5);
  const concrete = c("#5E5A86");
  // Murek dookoła dachu.
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const f = inward(a);
    const at = ring(a, 12.6);
    p.box(local(at, f, 0, 0.45, 0), [0.5, 0.9, 25.6], concrete, { frame: f, round: 0.04 });
    p.box(local(at, f, 0, 0.94, 0), [0.72, 0.14, 25.8], c("#8A86B8"), { frame: f, round: 0.04 });
  }
  // Klimatyzatory, rury, kominy.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.2;
    const at = ring(a, r(9.4, 11));
    const f = inward(a);
    p.box(local(at, f, 0, 0.5, 0), [1, 1, 1.5], c("#A9B4CC"), { frame: f, round: 0.06, kind: KIND.metal });
    p.add({ x: f.y, y: f.x, z: scale(f.z, -1) }, local(at, f, 0.5, 0.52, 0), [0, 0.02, 0], 0.36, 1, c("#2B2A4A"));
    for (let k = 0; k < 3; k++) {
      const s = (k * Math.PI) / 3;
      p.limb(local(at, f, 0.56, 0.52 - 0.3 * Math.cos(s), -0.3 * Math.sin(s)), local(at, f, 0.56, 0.52 + 0.3 * Math.cos(s), 0.3 * Math.sin(s)), 0.02, 0.02, c("#8A95B0"));
    }
  }
  // Zbiornik na wodę.
  const tank = ring(3.9, 15);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) p.limb([tank[0] + x, -1, tank[2] + z], [tank[0] + x * 0.8, 2.8, tank[2] + z * 0.8], 0.1, 0.1, c("#3B3565"));
  p.limb([tank[0], 3.6, tank[2]], [tank[0], 5.6, tank[2]], 1.5, 1.5, c("#A9623E"));
  p.add(AXES, [tank[0], 7.3, tank[2]], [0, 0.4, 0], 1.6, 0.1, c("#5A2F48"));
  // Neony na sąsiednich budynkach.
  const neons = ["#FF4F8B", "#3DE0FF", "#FFD23F", "#8CFF6B", "#C77DFF"].map(c);
  for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + 0.3;
    const at = ring(a, r(19, 25));
    const f = inward(a);
    const h = r(3, 9);
    const w = r(4, 6.5);
    p.box(local(at, f, 0, h / 2 - 3, 0), [4, h + 6, w], c(["#3A2F6E", "#2F2A63", "#47367A"][i % 3]), { frame: f, round: 0.06 });
    const glow = neons[i % neons.length];
    for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) if (r() < 0.55) p.box(local(at, f, 2.02, h - 1.2 - j * 1.3, (k - 1) * w * 0.3), [0.08, 0.7, 0.6], c("#FFD98A"), { frame: f, round: 0.02, kind: KIND.glow });
    if (i % 2 === 0) {
      p.box(local(at, f, 1.4, h + 1, 0), [0.2, 1.5, w * 0.8], c("#1C1840"), { frame: f, round: 0.05 });
      for (let k = 0; k < 4; k++) p.box(local(at, f, 1.56, h + 1, (k - 1.5) * w * 0.18), [0.1, k % 2 ? 0.95 : 0.6, 0.16], glow, { frame: f, round: 0.04, kind: KIND.glow });
      p.box(local(at, f, 1.56, h + 0.38, 0), [0.1, 0.1, w * 0.68], glow, { frame: f, round: 0.03, kind: KIND.glow });
    }
  }
  for (const a of [0.78, 2.35, 3.92, 5.5]) {
    const at = ring(a, 9);
    p.limb(at, [at[0], 0.5, at[2]], 0.05, 0.05, c("#2B2A4A"));
    p.ball([at[0], 0.6, at[2]], 0.13, c("#FF5A6E"), KIND.glow);
  }
  return {
    parts: p,
    floor: { pattern: 2, a: c("#4B4878"), b: c("#5B5689"), line: c("#FFD23F") },
    sky: {
      sun: [0.5, 0.9, 0.55], top: c("#0F0C33"), low: c("#7A3B8F"), far: c("#352A6B"), near: c("#1F1A4A"), lamp: c("#FFD27A"),
      disc: c("#FFF6DC"), discAt: [0.7, 0.5, -0.75, 0.06], skyline: 1, stars: 0.9, fog: [...c("#57327F"), 0.012], shade: [0.52, 0.48, 0.86], glow: scale(c("#FF6FC8"), 0.42),
    },
  };
}

function huta() {
  const p = new Parts(500);
  const r = dice(11);
  const steel = c("#6B6F8C");
  const hot = c("#FFB03A");
  // Kadzie z płynnym metalem.
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.5;
    const at = ring(a, 14.5);
    p.add(AXES, [at[0], 1.7, at[2]], [0.3, 1, 0.3], 1.1, 1.2, c("#4A4560"), KIND.metal);
    p.add(AXES, [at[0], 2.86, at[2]], [0.45, 0.02, 0.45], 0.95, 1, hot, KIND.glow);
    for (const y of [0.9, 2.1]) p.add(AXES, [at[0], y, at[2]], [1.05, 0.05, 1.05], 0.42, 1, c("#8A5A3C"), KIND.metal);
    for (const s of [-1, 1]) {
      const f = inward(a);
      p.limb(local(at, f, 0, 0, 2 * s), local(at, f, 0, 5.4, 2 * s), 0.16, 0.16, steel, KIND.metal);
    }
    const f = inward(a);
    p.box(local(at, f, 0, 5.5, 0), [0.5, 0.5, 4.6], c("#C8862B"), { frame: f, round: 0.05 });
    p.limb(local(at, f, 0, 5.3, 0), local(at, f, 0, 3.4, 0), 0.05, 0.05, c("#2B2740"));
  }
  // Rury i słupy hali.
  for (let i = 0; i < 12; i++) {
    const a = i * 0.5236;
    const at = ring(a, 20);
    const f = inward(a);
    p.box(local(at, f, 0, 4.5, 0), [0.8, 9, 0.8], c("#4A3F63"), { frame: f, round: 0.06 });
    p.box(local(at, f, 0.44, 5.5, 0), [0.1, 0.5, 0.5], hot, { frame: f, round: 0.03, kind: KIND.glow });
    const to = ring(a + 0.5236, 20);
    p.limb([at[0], 7.6, at[2]], [to[0], 7.6, to[2]], 0.28, 0.28, c("#8A5A3C"), KIND.metal);
    p.limb([at[0], 1.4, at[2]], [to[0], 1.4, to[2]], 0.2, 0.2, c("#58607F"), KIND.metal);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.1;
    const at = ring(a, r(9.6, 11.4));
    if (i % 3 === 0) crate(p, at, r(0.8, 1.1), c("#8A6242"), a);
    else if (i % 3 === 1) barrel(p, at[0], at[2], [c("#B5432E"), c("#3F6E8C")][i % 2], c("#D9C48F"));
    else {
      // Kowadło na pniu.
      p.limb([at[0], 0.2, at[2]], [at[0], 0.4, at[2]], 0.34, 0.34, c("#7A4F33"));
      p.box([at[0], 0.92, at[2]], [0.3, 0.24, 0.3], c("#3A3850"), { frame: inward(a), round: 0.04, taper: 1.2, kind: KIND.metal });
      p.box([at[0], 1.12, at[2]], [0.34, 0.22, 0.9], c("#4C4A66"), { frame: inward(a), round: 0.06, kind: KIND.metal });
    }
  }
  // Zębatki na ścianie.
  for (const a of [0, 2.1, 4.2]) {
    const at = ring(a + 0.26, 19);
    const f = inward(a + 0.26);
    p.add({ x: f.y, y: scale(f.x, 0.16), z: scale(f.z, -1) }, local(at, f, 0, 4.2, 0), [0, 0, 0], 1.55, 1, c("#C8862B"), KIND.metal);
    for (let k = 0; k < 10; k++) {
      const s = k * 0.628;
      p.box(local(at, f, 0, 4.2 + 1.6 * Math.cos(s), 1.6 * Math.sin(s)), [0.3, 0.42, 0.42], c("#C8862B"), { frame: f, round: 0.05, kind: KIND.metal });
    }
    p.ball(local(at, f, 0.3, 4.2, 0), 0.34, c("#6B4A2B"), KIND.metal);
  }
  return {
    parts: p,
    floor: { pattern: 3, a: c("#565272"), b: c("#48456A"), line: c("#FF8A2B") },
    sky: {
      sun: [0.4, 0.95, 0.5], top: c("#1D1433"), low: c("#B5432E"), far: c("#4A2440"), near: c("#2C1833"), lamp: c("#FFB03A"),
      disc: c("#FF9A4A"), discAt: [0, -1, 0, 0.01], skyline: 2, stars: 0, fog: [...c("#7A2F35"), 0.014], shade: [0.6, 0.42, 0.62], glow: scale(c("#FF8A2B"), 0.55),
    },
  };
}

function pomost() {
  const p = new Parts(700);
  const r = dice(33);
  const wood = c("#8A5F4A");
  const half = RING + 1;
  // Słupki i liny na brzegu pomostu, z latarenkami w rogach.
  for (let side = 0; side < 4; side++) {
    const a = (side * Math.PI) / 2;
    const f = inward(a);
    const at = ring(a, half);
    for (let i = 0; i < 5; i++) {
      const z = (i - 2) * (half / 2) + (i === 0 ? 0.1 : i === 4 ? -0.1 : 0);
      p.limb(local(at, f, 0, -0.4, z), local(at, f, 0, 0.72, z), 0.11, 0.1, wood);
      if (i < 4) {
        const next = z + half / 2;
        p.limb(local(at, f, 0, 0.62, z), local(at, f, 0, 0.44, (z + next) / 2), 0.03, 0.03, c("#E8D3A0"));
        p.limb(local(at, f, 0, 0.44, (z + next) / 2), local(at, f, 0, 0.62, next), 0.03, 0.03, c("#E8D3A0"));
      }
    }
    const corner = local(at, f, 0, 0, half);
    p.limb(corner, [corner[0], 1.7, corner[2]], 0.08, 0.06, wood);
    p.ball([corner[0], 1.84, corner[2]], 0.17, c("#FFE08A"), KIND.glow);
  }
  // Lilie i trzciny.
  for (let i = 0; i < 40; i++) {
    const at = ring(r(0, 6.28), r(10.8, 24));
    const size = r(0.35, 0.7);
    p.add({ x: AXES.x, y: [0, 0.1, 0], z: AXES.z }, [at[0], 0.04, at[2]], [0, 0, 0], size, 1, c("#3F8F5E"));
    if (i % 3 === 0) {
      p.ball([at[0], 0.14, at[2]], size * 0.36, [c("#FFFFFF"), c("#FFB3DC")][i % 2]);
      p.ball([at[0], 0.14 + size * 0.3, at[2]], size * 0.16, c("#FFC93C"));
    }
  }
  for (let i = 0; i < 70; i++) {
    const at = ring(Math.floor(r(0, 9)) * 0.7 + r(-0.12, 0.12), r(13.5, 17));
    const h = r(1.4, 2.8);
    const lean = r(-0.25, 0.25);
    p.limb(at, [at[0] + lean, h, at[2] + lean], 0.035, 0.015, c("#4F8F5B"));
    if (i % 3 === 0) p.limb([at[0] + lean * 0.8, h * 0.8, at[2] + lean * 0.8], [at[0] + lean, h, at[2] + lean], 0.075, 0.07, c("#6B3F2A"));
  }
  // Wierzby.
  for (let i = 0; i < 7; i++) {
    const at = ring(i * 0.9 + 0.45, r(19, 24));
    const h = r(4.5, 6.5);
    p.limb([at[0], -0.2, at[2]], [at[0] + 0.3, h, at[2]], 0.5, 0.28, c("#4B3A4E"));
    p.add(AXES, [at[0] + 0.3, h + 0.5, at[2]], [0.7, 0.1, 0.7], 1.2, 0.8, c("#2F6E5B"));
    for (let k = 0; k < 11; k++) {
      const s = k * 0.571;
      const x = at[0] + 0.3 + Math.cos(s) * 1.9;
      const z = at[2] + Math.sin(s) * 1.9;
      p.limb([x, h + 0.3, z], [x + Math.cos(s) * 0.5, h - r(2.2, 3.8), z + Math.sin(s) * 0.5], 0.34, 0.1, k % 2 ? c("#2F6E5B") : c("#3A8069"));
    }
  }
  // Świetliki.
  for (let i = 0; i < 40; i++) {
    const at = ring(r(0, 6.28), r(9.5, 20));
    p.ball([at[0], r(0.5, 3.4), at[2]], 0.03, c("#E8FF8A"), KIND.glow);
  }
  return {
    parts: p,
    floor: { pattern: 4, a: c("#A8785A"), b: c("#8F6350"), line: c("#1F5F7A") },
    sky: {
      sun: [-0.45, 0.9, 0.55], top: c("#0E1B4D"), low: c("#4FA3A5"), far: c("#1F4F5F"), near: c("#17394A"), lamp: c("#E8FF8A"),
      disc: c("#FFFBE0"), discAt: [-0.55, 0.42, -0.85, 0.1], skyline: 3, stars: 0.8, fog: [...c("#3B7F8C"), 0.018], shade: [0.5, 0.6, 0.84], glow: scale(c("#9FF5E0"), 0.4),
    },
  };
}

export const ARENAS = [
  { id: "rynek", name: "Rynek", build: rynek },
  { id: "hala", name: "Hala", build: hala },
  { id: "dach", name: "Dach", build: dach },
  { id: "huta", name: "Huta", build: huta },
  { id: "pomost", name: "Pomost", build: pomost },
];

const built = new Map();

// Arena budowana dopiero przy pierwszym użyciu.
export function arena(id) {
  if (!built.has(id)) {
    const spec = ARENAS.find((a) => a.id === id) ?? ARENAS[0];
    built.set(id, { id: spec.id, name: spec.name, ring: RING, ...spec.build() });
  }
  return built.get(id);
}
