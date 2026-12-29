// Szkielet zawodnika. Poza to lista liczb: gdzie są biodra, dłonie i stopy oraz jak skręcony jest tułów.
// Łokcie i kolana wyliczają się same, więc stopa stoi na podłodze, a pięść trafia tam, gdzie ma trafić.
//
// Układ zawodnika: x w przód (do przeciwnika), y w górę, z w jego prawo. Metry dla wzrostu 1,78 m.
// Obroty: [skręt w prawo, pochylenie w przód, przechył w prawo] w radianach.

import { add, scale, sub, dot, cross, unit, length, lerp } from "./grafika.js";

const CHANNELS = {
  hip: 3,  // środek bioder
  hr: 3,   // obrót bioder
  cr: 3,   // obrót klatki względem bioder
  hd: 3,   // obrót głowy względem klatki
  lh: 3,   // lewa dłoń
  rh: 3,
  lf: 3,   // lewa stopa (podeszwa)
  rf: 3,
  lt: 2,   // stopa: skręt i pochylenie palców w dół
  rt: 2,
  rot: 3,  // obrót całego ciała wokół bioder (piruety, salta, leżenie)
  le: 3,   // w którą stronę zgina się łokieć
  re: 3,
  lk: 3,   // w którą stronę zgina się kolano
  rk: 3,
  long: 1, // o ile metrów wyjeżdża prawa pięść (Blacha)
};

export const AT = {};
export let SIZE = 0;
for (const [name, size] of Object.entries(CHANNELS)) {
  AT[name] = SIZE;
  SIZE += size;
}

// Poza bazowa z podmienionymi częściami.
export function pose(base, changes) {
  const out = Float64Array.from(base);
  for (const [name, values] of Object.entries(changes)) {
    for (let i = 0; i < values.length; i++) out[AT[name] + i] = values[i];
  }
  return out;
}

export function blend(from, to, k, out = new Float64Array(SIZE)) {
  for (let i = 0; i < SIZE; i++) out[i] = lerp(from[i], to[i], k);
  return out;
}

const PAIRS = [["lh", "rh"], ["lf", "rf"], ["lt", "rt"], ["le", "re"], ["lk", "rk"]];

// Odbicie lustrzane: drugi gracz stoi w odwrotnej postawie, żeby obaj byli bokiem do kamery.
export function mirror(p, out = new Float64Array(SIZE)) {
  out.set(p);
  for (const [l, r] of PAIRS) {
    for (let i = 0; i < CHANNELS[l]; i++) {
      out[AT[l] + i] = p[AT[r] + i];
      out[AT[r] + i] = p[AT[l] + i];
    }
  }
  for (const name of ["hip", "lh", "rh", "lf", "rf", "le", "re", "lk", "rk"]) out[AT[name] + 2] *= -1;
  for (const name of ["hr", "cr", "hd", "rot"]) {
    out[AT[name]] *= -1;
    out[AT[name] + 2] *= -1;
  }
  out[AT.lt] *= -1;
  out[AT.rt] *= -1;
  return out;
}

// Pełne obroty nic nie zmieniają w wyglądzie, ale popsułyby przejście do następnej pozy.
export function unwind(p) {
  const turn = Math.PI * 2;
  for (let i = 0; i < 3; i++) p[AT.rot + i] -= Math.round(p[AT.rot + i] / turn) * turn;
  return p;
}

// ---------- Osie ----------

function turned(base, yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const { x, y, z } = base;
  const mixAxes = (a, b, c) => [
    x[0] * a + y[0] * b + z[0] * c,
    x[1] * a + y[1] * b + z[1] * c,
    x[2] * a + y[2] * b + z[2] * c,
  ];
  // Kolumny iloczynu: skręt · pochylenie · przechył.
  const px = [cy * cp, -sp, sy * cp];
  const py = [cy * sp, cp, sy * sp];
  const pz = [-sy, 0, cy];
  return {
    x: mixAxes(px[0], px[1], px[2]),
    y: mixAxes(py[0] * cr + pz[0] * sr, py[1] * cr + pz[1] * sr, py[2] * cr + pz[2] * sr),
    z: mixAxes(pz[0] * cr - py[0] * sr, pz[1] * cr - py[1] * sr, pz[2] * cr - py[2] * sr),
  };
}

const along = (at, frame, [x, y, z], s) => [
  at[0] + (frame.x[0] * x + frame.y[0] * y + frame.z[0] * z) * s,
  at[1] + (frame.x[1] * x + frame.y[1] * y + frame.z[1] * z) * s,
  at[2] + (frame.x[2] * x + frame.y[2] * y + frame.z[2] * z) * s,
];
export const from = along;

// Dwie kości: gdzie jest zgięcie i gdzie naprawdę kończy się ręka albo noga.
function bend(root, goal, first, second, pole) {
  const line = sub(goal, root);
  const far = length(line) || 0.001;
  const d = Math.min(Math.max(far, Math.abs(first - second) + 0.02), first + second - 0.002);
  const dir = scale(line, 1 / far);
  const a = (first * first - second * second + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, first * first - a * a));
  let side = sub(pole, scale(dir, dot(pole, dir)));
  side = length(side) < 0.001 ? cross(dir, [0, 1, 0]) : side;
  return { joint: add(add(root, scale(dir, a)), scale(unit(side), h)), end: add(root, scale(dir, d)) };
}

const get = (p, name) => [p[AT[name]], p[AT[name] + 1], p[AT[name] + 2]];

export const BONES = { arm: 0.27, forearm: 0.26, thigh: 0.43, shin: 0.43, ankle: 0.08 };

// Położenie wszystkich stawów na arenie. at: gdzie stoi zawodnik, facing: [fx, fz], s: wzrost względem 1,78 m.
export function solve(p, at, facing, s) {
  const ground = { x: [facing[0], 0, facing[1]], y: [0, 1, 0], z: [-facing[1], 0, facing[0]] };
  const hip = get(p, "hip");
  const pivot = along(at, ground, hip, s);
  const whole = turned(ground, ...get(p, "rot"));
  const place = (name) => along(pivot, whole, sub(get(p, name), hip), s);
  const way = (name) => {
    const [x, y, z] = get(p, name);
    return along([0, 0, 0], whole, [x, y, z], 1);
  };

  const hips = turned(whole, ...get(p, "hr"));
  const chest = turned(hips, ...get(p, "cr"));
  const head = turned(chest, ...get(p, "hd"));
  const waist = along(pivot, hips, [0, 0.12, 0], s);
  const chestAt = along(waist, chest, [0, 0.19, 0], s);
  const neck = along(chestAt, chest, [0, 0.19, 0], s);
  const headAt = along(neck, head, [0.015, 0.185, 0], s);

  const k = { s, ground, whole, hips, chest, head, pivot, waist, chestAt, neck, headAt };
  for (const [side, sign] of [["l", -1], ["r", 1]]) {
    const shoulder = along(chestAt, chest, [0, 0.11, 0.185 * sign], s);
    const arm = bend(shoulder, place(`${side}h`), BONES.arm * s, BONES.forearm * s, way(`${side}e`));
    k[`${side}Shoulder`] = shoulder;
    k[`${side}Elbow`] = arm.joint;
    k[`${side}Hand`] = arm.end;
    const socket = along(pivot, hips, [0, -0.05, 0.095 * sign], s);
    const foot = turned(whole, p[AT[`${side}t`]], p[AT[`${side}t`] + 1], 0);
    const ankle = along(place(`${side}f`), foot, [0, BONES.ankle, 0], s);
    const leg = bend(socket, ankle, BONES.thigh * s, BONES.shin * s, way(`${side}k`));
    k[`${side}Socket`] = socket;
    k[`${side}Knee`] = leg.joint;
    k[`${side}Ankle`] = leg.end;
    k[`${side}Foot`] = foot;
  }
  k.long = p[AT.long] * s;
  k.wrist = k.rHand;
  if (k.long > 0.01) k.rHand = add(k.rHand, scale(ground.x, k.long));
  return k;
}
