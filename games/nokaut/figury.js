// Wygląd zawodników: z czego zbudowana jest postać i jak się rusza między pozami.

import { Parts, KIND, color, add, scale, sub, unit, cross, length, mixVec, dot } from "./grafika.js";
import { solve, blend, mirror, unwind, from, AT, SIZE } from "./szkielet.js";
import { STANCES, ANIMS, targetPose, blendTime, phaseOf } from "./ruchy.js";
import { FIGHTER } from "./postacie.js";
import { canFury, isFurious, gap } from "./silnik.js";

const C = (palette) => Object.fromEntries(Object.entries(palette).map(([name, hex]) => [name, color(hex)]));

// Kolory postaci. alt: gdy obaj gracze wybiorą tę samą.
const PALETTES = {
  halny: {
    main: C({ skin: "#E2A877", wool: "#F4EBD6", vest: "#7A4327", trim: "#F4EBD6", belt: "#4A2616", brass: "#F2BC3D", hat: "#1E1B33", hair: "#4B2A18", red: "#D93A3F", blue: "#2C56C9", shoe: "#8A5530" }),
    alt: C({ vest: "#2F5D50", wool: "#D9DCE6", red: "#E08A1E", blue: "#7B3FA6", hair: "#B0692B", hat: "#4A1F2B" }),
  },
  iskra: {
    main: C({ skin: "#B9764A", top: "#14B8A6", trim: "#FFE14D", shorts: "#241F4F", glove: "#F0354B", hair: "#F2542D", shoe: "#FFF4D6", wrap: "#FFF4D6" }),
    alt: C({ top: "#8E44E0", trim: "#7CF29C", shorts: "#3B1030", glove: "#2F7BFF", hair: "#F1C40F" }),
  },
  mlot: {
    main: C({ skin: "#D99A78", apron: "#6B3F2A", shirt: "#8E2F2F", trousers: "#38405E", boot: "#241D30", beard: "#5A5563", glove: "#3A2A26", brass: "#E0A63A" }),
    alt: C({ apron: "#3D4A3A", shirt: "#C99A2E", trousers: "#4B3246", beard: "#A8542A", glove: "#5C5F73" }),
  },
  rusalka: {
    main: C({ skin: "#BFE3C6", dress: "#2FA7B8", hem: "#7BE0D0", hair: "#2E7D4F", dark: "#1D5A45", lily: "#FFF7F0", core: "#FFC93C", weed: "#3F8F4E" }),
    alt: C({ skin: "#CFC8F0", dress: "#B8488F", hem: "#F7A8D8", hair: "#5B3E9E", dark: "#3E2A73", weed: "#7C5AC9", lily: "#FFE6A8" }),
  },
  docent: {
    main: C({ skin: "#EDC3A2", tweed: "#8C6A46", patch: "#54371F", vest: "#C9A15A", shirt: "#FBF6E6", tie: "#C1272D", trousers: "#5B6078", shoe: "#3B2418", hair: "#F1F1F5", glass: "#1E1B33" }),
    alt: C({ tweed: "#4C6A8C", patch: "#22364F", vest: "#7F9FC0", tie: "#E0A63A", trousers: "#3C3A4E", hair: "#8C8794" }),
  },
  blacha: {
    main: C({ steel: "#9FB0C3", dark: "#56657C", rust: "#C6612E", paint: "#E8A21C", glow: "#6FF3FF", rubber: "#2B2A3C", copper: "#D98A4B" }),
    alt: C({ steel: "#B7B2A4", dark: "#6B6558", rust: "#3F8F6B", paint: "#D8434B", glow: "#FFE14D", copper: "#C9C36A" }),
  },
};

const INK = color("#17133F");
const WHITE = color("#FFFDF5");
const MOUTH = color("#7A1F33");

// Głowy trochę większe niż w naturze, żeby na telefonie było widać miny.
const HEAD = 1.14;

// ---------- Wspólne części ----------

function fist(p, at, frame, r, rgb, kind) {
  p.add(frame, at, [r * 0.34, r * 0.3, r * 0.42], r * 0.72, 1, rgb, kind);
  // Kciuk.
  p.limb(from(at, frame, [-r * 0.3, r * 0.75, 0], 1), from(at, frame, [r * 0.55, r * 0.95, 0], 1), r * 0.34, r * 0.28, rgb, kind);
}

// Osie dłoni: palce w przedłużeniu przedramienia.
function handFrame(elbow, hand, chest) {
  const x = unit(sub(hand, elbow));
  let z = sub(chest.z, scale(x, dot(chest.z, x)));
  z = length(z) < 0.05 ? cross(x, [0, 1, 0]) : z;
  z = unit(z);
  return { x, y: cross(z, x), z };
}

function legs(p, k, { thigh, shin, foot, bulk = 1, calf = bulk, kindThigh = 0, kindShin = 0, kindFoot = 0, bare = false }) {
  const { s } = k;
  for (const side of ["l", "r"]) {
    const knee = k[`${side}Knee`];
    const ankle = k[`${side}Ankle`];
    p.limb(k[`${side}Socket`], knee, 0.104 * s * bulk, 0.074 * s * bulk, thigh, kindThigh);
    p.limb(knee, ankle, 0.076 * s * calf, 0.05 * s * calf, shin, kindShin);
    const frame = k[`${side}Foot`];
    p.add(frame, from(ankle, frame, [bare ? 0.055 : 0.06, -0.032, 0], s), [0.088 * s, 0, 0.012 * s], (bare ? 0.042 : 0.052) * s, 0.86, foot, kindFoot);
  }
}

function arms(p, k, { sleeve, forearm, glove, hand = 0.082, bulk = 1, kindArm = 0, kindFore = 0, kindHand = KIND.skin }) {
  const { s } = k;
  for (const side of ["l", "r"]) {
    const shoulder = k[`${side}Shoulder`];
    const elbow = k[`${side}Elbow`];
    const end = side === "r" ? k.wrist : k.lHand;
    p.ball(shoulder, 0.088 * s * bulk, sleeve, kindArm);
    p.limb(shoulder, elbow, 0.072 * s * bulk, 0.058 * s * bulk, sleeve, kindArm);
    p.limb(elbow, end, 0.06 * s * bulk, 0.046 * s * bulk, forearm, kindFore);
    fist(p, side === "r" ? k.rHand : k.lHand, handFrame(elbow, end, k.chest), hand * s, glove, kindHand);
  }
}

function torso(p, k, { hips, belly, chest, wide = 1, deep = 1, fat = 0, kind = 0 }) {
  const { s } = k;
  p.add(k.hips, from(k.pivot, k.hips, [0, 0.0, 0], s), [0.012 * s * deep, 0.02 * s, 0.05 * s * wide], 0.108 * s * deep, 1, hips, kind);
  p.add(k.chest, from(mixVec(k.waist, k.pivot, 0.1), k.hips, [0.01 + fat * 0.3, 0.03, 0], s), [0.012 * s, 0.04 * s, 0.045 * s * wide], (0.1 + fat) * s * deep, 1.04, belly, kind);
  p.add(k.chest, from(k.chestAt, k.chest, [0.008, 0.01, 0], s), [0.018 * s * deep, 0.075 * s, 0.082 * s * wide], 0.1 * s * deep, 1.1, chest, kind);
}

function skull(p, k, skin, { width = 1, jaw = 1, kind = KIND.skin } = {}) {
  const { head, headAt } = k;
  const h = k.s * HEAD;
  p.limb(k.neck, headAt, 0.058 * h, 0.052 * h, skin, kind);
  p.add(head, from(headAt, head, [0.008, 0.02, 0], h), [0.006 * h, 0.022 * h, 0.008 * h * width], 0.128 * h, 1, skin, kind);
  p.add(head, from(headAt, head, [0.034, -0.065, 0], h), [0.012 * h, 0.008 * h, 0.022 * h * jaw], 0.076 * h, 1, skin, kind);
  for (const z of [-1, 1]) p.add(head, from(headAt, head, [-0.005, -0.005, 0.135 * z * width], h), [0.006 * h, 0.012 * h, 0], 0.024 * h, 1, skin, kind);
}

// Twarz: mood "calm" | "fight" | "hurt" | "out" | "happy".
function face(p, k, mood, { brow, brows = 0.012, lash = false, nose, eyes = INK, wide = 1 }) {
  const { head, headAt } = k;
  const s = k.s * HEAD;
  const at = (x, y, z) => from(headAt, head, [x, y, z], s);
  for (const z of [-1, 1]) {
    const c = 0.05 * z * wide;
    if (mood === "out") {
      p.limb(at(0.128, 0.042, c - 0.02), at(0.133, 0.004, c + 0.02), 0.008 * s, 0.008 * s, INK, KIND.glow);
      p.limb(at(0.133, 0.004, c - 0.02), at(0.128, 0.042, c + 0.02), 0.008 * s, 0.008 * s, INK, KIND.glow);
    } else if (mood === "hurt" || mood === "happy") {
      const bow = mood === "happy" ? 0.014 : -0.012;
      p.limb(at(0.13, 0.024, c - 0.022), at(0.136, 0.024 + bow, c), 0.007 * s, 0.007 * s, INK, KIND.glow);
      p.limb(at(0.136, 0.024 + bow, c), at(0.13, 0.024, c + 0.022), 0.007 * s, 0.007 * s, INK, KIND.glow);
    } else {
      p.add(head, at(0.112, 0.024, c), [0, 0.006 * s, 0.002 * s], 0.026 * s, 1, WHITE, KIND.glow);
      p.add(head, at(0.13, 0.022, c * 0.92), [0, 0.004 * s, 0], 0.0135 * s, 1, eyes, KIND.glow);
      if (lash) p.limb(at(0.128, 0.046, c - 0.026 * z), at(0.112, 0.052, c + 0.034 * z), 0.007 * s, 0.004 * s, INK, KIND.glow);
    }
    const angry = mood === "fight" ? 0.016 : mood === "hurt" ? -0.012 : 0.003;
    p.limb(at(0.13, 0.066 - angry, c - 0.026 * z), at(0.118, 0.068 + angry * 0.6, c + 0.032 * z), brows * s, brows * 0.7 * s, brow);
  }
  if (nose) p.add(head, at(0.142, -0.012, 0), [0.004 * s, 0.01 * s, 0], 0.019 * s, 0.7, nose, KIND.skin);
  const open = mood === "hurt" || mood === "out" ? 0.018 : mood === "fight" ? 0.006 : 0;
  if (mood === "happy") {
    p.limb(at(0.115, -0.058, -0.03), at(0.12, -0.072, 0), 0.008 * s, 0.01 * s, MOUTH, KIND.glow);
    p.limb(at(0.12, -0.072, 0), at(0.115, -0.058, 0.03), 0.01 * s, 0.008 * s, MOUTH, KIND.glow);
  } else {
    p.add(head, at(0.115, -0.066, 0), [0, open * s, 0.018 * s], 0.009 * s, 1, MOUTH, KIND.glow);
  }
}

// Luźne włosy, krawat, wstążki: łańcuszek punktów, który ciągnie się za ciałem.
function chainPoints(count) {
  return { points: Array.from({ length: count }, () => null) };
}

function moveChain(chain, anchor, lengthOf, drift, body, radius, floor = 0.03) {
  const { points } = chain;
  if (!points[0] || length(sub(points[0].at, anchor)) > 1.2) {
    for (let i = 0; i < points.length; i++) {
      const at = add(anchor, add(scale(drift, i * 0.02), [0, -i * lengthOf, 0]));
      points[i] = { at, old: at };
    }
  }
  points[0].old = points[0].at = anchor;
  for (let i = 1; i < points.length; i++) {
    const q = points[i];
    const speed = scale(sub(q.at, q.old), 0.86);
    q.old = q.at;
    q.at = add(add(q.at, speed), add([0, -0.0032, 0], scale(drift, 0.0007)));
  }
  for (let round = 0; round < 3; round++) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1].at;
      let b = points[i].at;
      const away = sub(b, body);
      const near = length(away);
      if (near < radius) b = add(body, scale(away, radius / (near || 1)));
      const line = sub(b, a);
      b = add(a, scale(line, lengthOf / (length(line) || 1)));
      if (b[1] < floor) b[1] = floor;
      points[i].at = b;
    }
  }
}

function drawChain(p, chain, r0, r1, rgb, kind = 0) {
  const { points } = chain;
  if (!points[0]) return;
  const n = points.length - 1;
  for (let i = 0; i < n; i++) p.limb(points[i].at, points[i + 1].at, r0 + ((r1 - r0) * i) / n, r0 + ((r1 - r0) * (i + 1)) / n, rgb, kind);
}

// Spódnica: stożek między biodrami a kolanami.
function skirt(p, k, rgb, hem, reach, wide) {
  const { s } = k;
  const mid = mixVec(mixVec(k.lSocket, k.lKnee, reach), mixVec(k.rSocket, k.rKnee, reach), 0.5);
  const top = from(k.pivot, k.hips, [0, 0.05, 0], s);
  const y = unit(sub(top, mid));
  let z = sub(k.hips.z, scale(y, dot(k.hips.z, y)));
  z = unit(z);
  const x = cross(y, z);
  const spread = Math.min(0.075, length(sub(k.lKnee, k.rKnee)) * 0.18) + wide * s;
  const tall = length(sub(top, mid));
  p.add({ x, y, z }, mixVec(top, mid, 0.5), [spread * 0.16, tall / 2, spread * 0.3], spread * 0.74, 0.6, rgb);
  p.add({ x, y, z }, mixVec(top, mid, 1.02), [spread * 0.18, 0.004 * s, spread * 0.32], spread * 0.76, 0.97, hem);
}

// ---------- Postacie ----------

const LOOKS = {
  halny: {
    draw(p, k, c, mood) {
      const { s, chest, chestAt, hips, pivot, head, headAt } = k;
      const h = s * HEAD;
      legs(p, k, { thigh: c.wool, shin: c.wool, foot: c.shoe, bulk: 1.12, calf: 1.12 });
      torso(p, k, { hips: c.wool, belly: c.wool, chest: c.wool, wide: 1.15, deep: 1.06 });
      arms(p, k, { sleeve: c.wool, forearm: c.wool, glove: c.skin, hand: 0.088, bulk: 1.12 });
      // Serdak z kożuszkiem na brzegach, rozpięty z przodu.
      p.add(chest, from(chestAt, chest, [-0.03, -0.005, 0], s), [0.02 * s, 0.09 * s, 0.1 * s], 0.108 * s, 1.08, c.vest);
      for (const z of [-1, 1]) p.add(chest, from(chestAt, chest, [0.055, -0.005, 0.125 * z], s), [0.03 * s, 0.1 * s, 0.018 * s], 0.052 * s, 1.05, c.vest);
      for (const z of [-1, 1]) {
        p.limb(from(chestAt, chest, [0.128, 0.14, 0.09 * z], s), from(chestAt, chest, [0.142, -0.11, 0.078 * z], s), 0.026 * s, 0.026 * s, c.trim, KIND.soft);
        p.ball(from(chestAt, chest, [0.146, 0.03, 0.125 * z], s), 0.024 * s, c.red);
        p.ball(from(chestAt, chest, [0.142, -0.045, 0.125 * z], s), 0.02 * s, c.blue);
      }
      // Szeroki pas z mosiężnymi klamrami.
      p.add(hips, from(pivot, hips, [0, 0.105, 0], s), [0.024 * s, 0.05 * s, 0.066 * s], 0.118 * s, 1, c.belt);
      for (const y of [0.07, 0.135]) p.box(from(pivot, hips, [0.148, y, 0], s), [0.022 * s, 0.036 * s, 0.06 * s], c.brass, { frame: hips, round: 0.008 * s, kind: KIND.metal });
      // Parzenice na udach i lampas.
      for (const [side, z] of [["l", -1], ["r", 1]]) {
        const frame = handFrame(k[`${side}Socket`], k[`${side}Knee`], hips);
        const out = add(scale(hips.x, 0.1 * s), scale(hips.z, 0.024 * s * z));
        const at = mixVec(k[`${side}Socket`], k[`${side}Knee`], 0.32);
        p.add(frame, add(at, out), [0.045 * s, 0, 0.004 * s], 0.026 * s, 1, c.blue);
        p.add(frame, add(add(at, out), scale(hips.x, 0.014 * s)), [0.02 * s, 0, 0], 0.018 * s, 1, c.red);
        const shin = k[`${side}Knee`];
        p.limb(add(shin, scale(hips.z, 0.07 * s * z)), add(k[`${side}Ankle`], scale(hips.z, 0.05 * s * z)), 0.013 * s, 0.013 * s, c.blue);
      }
      skull(p, k, c.skin, { jaw: 1.25 });
      face(p, k, mood, { brow: c.hair, brows: 0.018, nose: c.skin });
      // Sumiasty wąs, włosy i kapelusz z piórem.
      for (const z of [-1, 1]) {
        p.limb(from(headAt, head, [0.13, -0.038, 0.012 * z], h), from(headAt, head, [0.105, -0.075, 0.085 * z], h), 0.024 * h, 0.01 * h, c.hair);
        p.limb(from(headAt, head, [-0.03, 0.03, 0.12 * z], h), from(headAt, head, [-0.06, -0.08, 0.105 * z], h), 0.036 * h, 0.026 * h, c.hair);
      }
      p.add(head, from(headAt, head, [-0.05, -0.01, 0], h), [0.01 * h, 0.05 * h, 0.03 * h], 0.09 * h, 1, c.hair);
      p.add(head, from(headAt, head, [-0.022, 0.08, 0], h), [0.012 * h, 0.012 * h, 0.014 * h], 0.126 * h, 1, c.hair);
      // Rondo to spłaszczona kula, więc lekko opada na boki.
      p.add({ x: head.x, y: scale(head.y, 0.13), z: head.z }, from(headAt, head, [-0.012, 0.13, 0], h), [0.02 * h, 0, 0.02 * h], 0.2 * h, 1, c.hat);
      p.add(head, from(headAt, head, [-0.012, 0.16, 0], h), [0.056 * h, 0.012 * h, 0.056 * h], 0.074 * h, 1, c.brass, KIND.metal);
      p.add(head, from(headAt, head, [-0.012, 0.19, 0], h), [0.056 * h, 0.028 * h, 0.056 * h], 0.07 * h, 0.86, c.hat);
      p.limb(from(headAt, head, [-0.03, 0.17, 0.125], h), from(headAt, head, [-0.17, 0.38, 0.16], h), 0.022 * h, 0.006 * h, WHITE);
    },
  },

  iskra: {
    chains: [
      { count: 6, gap: 0.075, anchor: (k) => from(k.headAt, k.head, [-0.13, 0.13, 0], k.s * HEAD), r: [0.06, 0.02], color: "hair" },
      { count: 4, gap: 0.07, anchor: (k) => from(k.headAt, k.head, [-0.13, 0.05, 0.02], k.s * HEAD), r: [0.02, 0.014], color: "trim" },
    ],
    draw(p, k, c, mood) {
      const { s, chest, chestAt, hips, pivot, head, headAt } = k;
      const h = s * HEAD;
      legs(p, k, { thigh: c.skin, shin: c.skin, foot: c.shoe, bulk: 0.94, calf: 0.94, kindThigh: KIND.skin, kindShin: KIND.skin });
      for (const side of ["l", "r"]) {
        // Spodenki, ochraniacze i skarpety.
        const knee = k[`${side}Knee`];
        const ankle = k[`${side}Ankle`];
        const socket = k[`${side}Socket`];
        p.limb(socket, mixVec(socket, knee, 0.46), 0.118 * s, 0.108 * s, c.shorts);
        p.limb(mixVec(socket, knee, 0.45), mixVec(socket, knee, 0.5), 0.111 * s, 0.111 * s, c.trim);
        p.limb(mixVec(knee, ankle, 0.42), mixVec(knee, ankle, 0.96), 0.068 * s, 0.056 * s, c.glove);
        p.limb(mixVec(knee, ankle, 0.36), mixVec(knee, ankle, 0.42), 0.073 * s, 0.072 * s, c.trim);
      }
      torso(p, k, { hips: c.shorts, belly: c.skin, chest: c.top, wide: 0.88, deep: 0.9, kind: 0 });
      p.add({ x: hips.x, y: scale(hips.y, 0.2), z: hips.z }, from(pivot, hips, [0, 0.07, 0], s), [0.012 * s, 0.05 * s, 0.046 * s], 0.107 * s, 1, c.trim);
      for (const z of [-1, 1]) p.ball(from(chestAt, chest, [0.066, 0.012, 0.062 * z], s), 0.066 * s, c.top);
      p.add({ x: chest.x, y: scale(chest.y, 0.2), z: chest.z }, from(chestAt, chest, [0.004, -0.1, 0], s), [0.016 * s, 0.02 * s, 0.062 * s], 0.1 * s, 1, c.trim);
      arms(p, k, { sleeve: c.skin, forearm: c.wrap, glove: c.glove, hand: 0.102, bulk: 0.86, kindArm: KIND.skin, kindHand: 0 });
      skull(p, k, c.skin, { width: 0.96, jaw: 0.75 });
      face(p, k, mood, { brow: c.hair, brows: 0.011, lash: true, nose: c.skin });
      p.add(head, from(headAt, head, [-0.03, 0.055, 0], h), [0.01 * h, 0.015 * h, 0.012 * h], 0.135 * h, 1, c.hair);
      p.add({ x: head.x, y: scale(head.y, 0.17), z: head.z }, from(headAt, head, [0.004, 0.085, 0], h), [0.004 * h, 0.006 * h, 0.006 * h], 0.143 * h, 1, c.trim);
      for (const [y, z, l] of [[0.1, -0.05, 0.06], [0.11, 0.01, 0.05], [0.098, 0.06, 0.065]]) {
        p.limb(from(headAt, head, [0.09, y + 0.02, z], h), from(headAt, head, [0.142, y - l + 0.02, z * 1.25], h), 0.034 * h, 0.01 * h, c.hair);
      }
      p.ball(from(headAt, head, [-0.115, 0.12, 0], h), 0.046 * h, c.trim);
    },
  },

  mlot: {
    draw(p, k, c, mood) {
      const { s, chest, chestAt, hips, pivot, head, headAt } = k;
      const h = s * HEAD;
      legs(p, k, { thigh: c.trousers, shin: c.trousers, foot: c.boot, bulk: 1.22, calf: 1.16 });
      for (const side of ["l", "r"]) p.limb(mixVec(k[`${side}Knee`], k[`${side}Ankle`], 0.5), k[`${side}Ankle`], 0.088 * s, 0.076 * s, c.boot);
      torso(p, k, { hips: c.trousers, belly: c.shirt, chest: c.shirt, wide: 1.42, deep: 1.22, fat: 0.045 });
      arms(p, k, { sleeve: c.skin, forearm: c.skin, glove: c.glove, hand: 0.118, bulk: 1.42, kindArm: KIND.skin, kindFore: KIND.skin, kindHand: 0 });
      for (const side of ["l", "r"]) {
        p.ball(k[`${side}Shoulder`], 0.132 * s, c.shirt);
        const end = side === "r" ? k.wrist : k.lHand;
        p.limb(mixVec(k[`${side}Elbow`], end, 0.55), mixVec(k[`${side}Elbow`], end, 0.9), 0.082 * s, 0.09 * s, c.glove);
      }
      // Skórzany fartuch na piersi i poła do kolan.
      p.add(chest, from(chestAt, chest, [0.125, -0.02, 0], s), [0.012 * s, 0.09 * s, 0.075 * s], 0.055 * s, 0.86, c.apron);
      const flap = mixVec(mixVec(k.lSocket, k.lKnee, 0.62), mixVec(k.rSocket, k.rKnee, 0.62), 0.5);
      const top = from(pivot, hips, [0.1, 0.1, 0], s);
      const low = add(flap, scale(hips.x, 0.12 * s));
      const y = unit(sub(top, low));
      const z = unit(sub(hips.z, scale(y, dot(hips.z, y))));
      p.add({ x: cross(y, z), y, z }, mixVec(top, low, 0.5), [0.004 * s, length(sub(top, low)) / 2, 0.115 * s], 0.045 * s, 1, c.apron);
      p.add(hips, from(pivot, hips, [0.012, 0.115, 0], s), [0.03 * s, 0.02 * s, 0.075 * s], 0.142 * s, 1, c.boot);
      p.box(from(pivot, hips, [0.19, 0.115, 0], s), [0.03 * s, 0.07 * s, 0.09 * s], c.brass, { frame: hips, round: 0.012 * s, kind: KIND.metal });
      for (const side of [-1, 1]) p.limb(from(chestAt, chest, [0.165, 0.07, 0.08 * side], s), from(chestAt, chest, [0.0, 0.215, 0.115 * side], s), 0.022 * s, 0.02 * s, c.apron);
      // Kark, łysina i broda jak miotła.
      p.limb(k.neck, headAt, 0.1 * h, 0.085 * h, c.skin, KIND.skin);
      skull(p, k, c.skin, { width: 1.02, jaw: 1.35 });
      face(p, k, mood, { brow: c.beard, brows: 0.021, nose: c.skin });
      p.add(head, from(headAt, head, [0.03, -0.085, 0], h), [0.014 * h, 0.012 * h, 0.03 * h], 0.09 * h, 0.9, c.beard);
      for (const [y1, z] of [[-0.21, -0.045], [-0.25, 0], [-0.21, 0.045]]) p.limb(from(headAt, head, [0.085, -0.1, z], h), from(headAt, head, [0.105, y1, z * 1.2], h), 0.052 * h, 0.018 * h, c.beard);
      for (const side of [-1, 1]) {
        p.limb(from(headAt, head, [0.132, -0.036, 0.01 * side], h), from(headAt, head, [0.105, -0.085, 0.08 * side], h), 0.026 * h, 0.014 * h, c.beard);
        p.limb(from(headAt, head, [0.0, -0.01, 0.126 * side], h), from(headAt, head, [0.03, -0.09, 0.105 * side], h), 0.03 * h, 0.045 * h, c.beard);
      }
      if (mood === "calm" || mood === "fight") p.add(head, from(headAt, head, [0.134, -0.066, 0], h), [0, 0, 0.012 * h], 0.01 * h, 1, MOUTH, KIND.glow);
    },
  },

  rusalka: {
    chains: [-0.09, -0.035, 0.035, 0.09].map((z, i) => ({
      count: 8, gap: 0.09, anchor: (k) => from(k.headAt, k.head, [-0.1, 0.05 - Math.abs(z) * 0.3, z], k.s * HEAD), r: [0.062, 0.022], color: i % 2 ? "hair" : "dark",
    })),
    draw(p, k, c, mood) {
      const { s, chest, chestAt, head, headAt, hips, pivot } = k;
      const h = s * HEAD;
      legs(p, k, { thigh: c.skin, shin: c.skin, foot: c.skin, bulk: 0.9, calf: 0.88, kindThigh: KIND.skin, kindShin: KIND.skin, kindFoot: KIND.skin, bare: true });
      torso(p, k, { hips: c.dress, belly: c.dress, chest: c.dress, wide: 0.86, deep: 0.88 });
      skirt(p, k, c.dress, c.hem, 0.72, 0.15);
      for (const z of [-1, 1]) p.ball(from(chestAt, chest, [0.064, 0.008, 0.06 * z], s), 0.064 * s, c.dress);
      p.add(chest, from(chestAt, chest, [0.008, 0.085, 0], s), [0.014 * s, 0.022 * s, 0.075 * s], 0.09 * s, 1, c.skin, KIND.skin);
      p.add(hips, from(pivot, hips, [0, 0.12, 0], s), [0.01 * s, 0.01 * s, 0.035 * s], 0.102 * s, 1, c.weed);
      arms(p, k, { sleeve: c.skin, forearm: c.skin, glove: c.skin, hand: 0.072, bulk: 0.8, kindArm: KIND.skin, kindFore: KIND.skin });
      for (const side of ["l", "r"]) {
        const end = side === "r" ? k.wrist : k.lHand;
        // Wodorosty na nadgarstkach i kostkach.
        p.limb(mixVec(k[`${side}Elbow`], end, 0.62), mixVec(k[`${side}Elbow`], end, 0.78), 0.056 * s, 0.054 * s, c.weed);
        p.limb(mixVec(k[`${side}Knee`], k[`${side}Ankle`], 0.8), mixVec(k[`${side}Knee`], k[`${side}Ankle`], 0.94), 0.062 * s, 0.058 * s, c.weed);
        p.limb(mixVec(k[`${side}Shoulder`], k[`${side}Elbow`], 0.35), mixVec(k[`${side}Shoulder`], k[`${side}Elbow`], 0.46), 0.066 * s, 0.064 * s, c.hem);
      }
      skull(p, k, c.skin, { width: 0.95, jaw: 0.7 });
      face(p, k, mood, { brow: c.dark, brows: 0.009, lash: true, nose: c.skin, eyes: c.dark });
      p.add(head, from(headAt, head, [-0.032, 0.05, 0], h), [0.012 * h, 0.022 * h, 0.014 * h], 0.137 * h, 1, c.hair);
      for (const z of [-1, 1]) {
        p.limb(from(headAt, head, [0.1, 0.13, 0.02 * z], h), from(headAt, head, [0.075, 0.0, 0.122 * z], h), 0.036 * h, 0.024 * h, c.hair);
        p.limb(from(headAt, head, [0.075, 0.0, 0.122 * z], h), from(headAt, head, [0.04, -0.13, 0.12 * z], h), 0.024 * h, 0.012 * h, c.hair);
      }
      // Wianek z lilii.
      for (let i = 0; i < 7; i++) {
        const a = -1.5 + i * 0.5;
        const at = from(headAt, head, [0.118 * Math.cos(a), 0.122 - 0.012 * Math.abs(a), 0.142 * Math.sin(a)], h);
        p.ball(at, 0.032 * s, i % 2 ? c.weed : c.lily);
        if (i % 2 === 0) p.ball(from(at, head, [0.008 * Math.cos(a), 0.024, 0.008 * Math.sin(a)], s), 0.015 * s, c.core);
      }
    },
  },

  docent: {
    chains: [{ count: 4, gap: 0.075, anchor: (k) => from(k.chestAt, k.chest, [0.128, 0.1, 0], k.s), r: [0.018, 0.032], color: "tie", body: false }],
    draw(p, k, c, mood) {
      const { s, chest, chestAt, head, headAt, hips, pivot } = k;
      const h = s * HEAD;
      legs(p, k, { thigh: c.trousers, shin: c.trousers, foot: c.shoe, bulk: 0.98, calf: 1.05 });
      torso(p, k, { hips: c.trousers, belly: c.vest, chest: c.vest, wide: 0.98, deep: 1 });
      arms(p, k, { sleeve: c.tweed, forearm: c.tweed, glove: c.skin, hand: 0.078, bulk: 1 });
      for (const side of ["l", "r"]) {
        const end = side === "r" ? k.wrist : k.lHand;
        p.limb(mixVec(k[`${side}Elbow`], end, 0.8), mixVec(k[`${side}Elbow`], end, 0.9), 0.056 * s, 0.056 * s, c.shirt);
        const back = unit(sub(k[`${side}Elbow`], mixVec(k[`${side}Shoulder`], end, 0.5)));
        p.ball(add(k[`${side}Elbow`], scale(back, 0.022 * s)), 0.054 * s, c.patch);
      }
      // Marynarka: tył i dwie poły, z przodu widać kamizelkę i koszulę.
      p.add(chest, from(chestAt, chest, [-0.034, 0, 0], s), [0.02 * s, 0.085 * s, 0.092 * s], 0.106 * s, 1.06, c.tweed);
      for (const z of [-1, 1]) {
        p.limb(from(chestAt, chest, [0.08, 0.11, 0.1 * z], s), from(chestAt, chest, [0.072, -0.13, 0.11 * z], s), 0.056 * s, 0.056 * s, c.tweed);
        p.limb(from(chestAt, chest, [0.12, 0.14, 0.06 * z], s), from(chestAt, chest, [0.134, 0.0, 0.082 * z], s), 0.026 * s, 0.012 * s, c.patch);
        const hem = mixVec(k[z < 0 ? "lSocket" : "rSocket"], k[z < 0 ? "lKnee" : "rKnee"], 0.24);
        p.limb(from(pivot, hips, [-0.03, 0.14, 0.09 * z], s), add(hem, add(scale(hips.x, -0.035 * s), scale(hips.z, 0.02 * z * s))), 0.092 * s, 0.112 * s, c.tweed);
      }
      p.add(chest, from(chestAt, chest, [0.088, 0.125, 0], s), [0.004 * s, 0.03 * s, 0.018 * s], 0.032 * s, 1.3, c.shirt);
      for (const y of [-0.01, -0.06, -0.11]) p.ball(from(chestAt, chest, [0.128, y - 0.02, 0.035], s), 0.01 * s, c.patch);
      p.limb(from(k.neck, chest, [0.03, -0.01, 0], s), from(k.neck, chest, [0.03, 0.025, 0], s), 0.066 * s, 0.062 * s, c.shirt);
      skull(p, k, c.skin, { jaw: 0.85 });
      face(p, k, mood, { brow: c.hair, brows: 0.017, nose: c.skin });
      // Okulary, kępki włosów po bokach, bródka.
      for (const z of [-1, 1]) {
        const ring = 7;
        for (let i = 0; i < ring; i++) {
          const a = (i / ring) * 6.283;
          const b = ((i + 1) / ring) * 6.283;
          p.limb(from(headAt, head, [0.146, 0.022 + 0.036 * Math.sin(a), 0.052 * z + 0.038 * Math.cos(a)], h), from(headAt, head, [0.146, 0.022 + 0.036 * Math.sin(b), 0.052 * z + 0.038 * Math.cos(b)], h), 0.0042 * h, 0.0042 * h, c.glass, KIND.glow);
        }
        p.limb(from(headAt, head, [0.142, 0.03, 0.092 * z], h), from(headAt, head, [0.0, 0.03, 0.15 * z], h), 0.005 * h, 0.005 * h, c.glass, KIND.glow);
        for (const [x, y, r] of [[-0.03, 0.03, 0.055], [-0.08, 0.05, 0.06], [-0.06, -0.03, 0.055], [-0.04, 0.085, 0.04]]) p.ball(from(headAt, head, [x, y, 0.118 * z], h), r * h, c.hair, KIND.soft);
        p.limb(from(headAt, head, [0.132, -0.042, 0.006 * z], h), from(headAt, head, [0.118, -0.052, 0.045 * z], h), 0.015 * h, 0.008 * h, c.hair);
      }
      p.ball(from(headAt, head, [-0.1, 0.02, 0], h), 0.075 * h, c.hair, KIND.soft);
      p.limb(from(headAt, head, [0.098, -0.1, 0], h), from(headAt, head, [0.11, -0.17, 0], h), 0.034 * h, 0.01 * h, c.hair);
    },
  },

  blacha: {
    draw(p, k, c, mood) {
      const { s, chest, chestAt, head, headAt, hips, pivot } = k;
      const h = s * HEAD;
      const M = KIND.metal;
      // Nogi z rur, kolana jak przeguby.
      for (const side of ["l", "r"]) {
        const [socket, knee, ankle] = [k[`${side}Socket`], k[`${side}Knee`], k[`${side}Ankle`]];
        p.limb(socket, knee, 0.062 * s, 0.056 * s, c.dark, M);
        p.limb(mixVec(socket, knee, 0.15), mixVec(socket, knee, 0.72), 0.098 * s, 0.088 * s, c.steel, M);
        p.ball(knee, 0.082 * s, c.copper, M);
        p.limb(mixVec(knee, ankle, 0.22), mixVec(knee, ankle, 0.92), 0.086 * s, 0.108 * s, c.rust, M);
        const frame = k[`${side}Foot`];
        p.box(from(ankle, frame, [0.05, -0.025, 0], s), [0.32 * s, 0.11 * s, 0.17 * s], c.dark, { frame, round: 0.03 * s, taper: 0.8, kind: M });
        const shoulder = k[`${side}Shoulder`];
        const elbow = k[`${side}Elbow`];
        const wrist = side === "r" ? k.wrist : k.lHand;
        const hand = side === "r" ? k.rHand : k.lHand;
        p.ball(shoulder, 0.128 * s, c.paint, M);
        p.limb(shoulder, elbow, 0.05 * s, 0.05 * s, c.rubber);
        for (const t of [0.45, 0.62, 0.79]) p.limb(mixVec(shoulder, elbow, t), mixVec(shoulder, elbow, t + 0.05), 0.066 * s, 0.066 * s, c.copper, M);
        p.ball(elbow, 0.07 * s, c.dark, M);
        p.limb(mixVec(elbow, wrist, 0.12), mixVec(elbow, wrist, 0.82), 0.076 * s, 0.096 * s, c.steel, M);
        if (side === "r" && k.long > 0.03) {
          // Sprężyna wystrzelonej pięści.
          const turns = Math.min(30, Math.max(8, Math.round(k.long * 13)));
          let last = null;
          for (let i = 0; i <= turns; i++) {
            const at = add(mixVec(wrist, hand, i / turns), [0, 0.06 * s * Math.cos(i * 2.1), 0]);
            const q = add(at, scale(hips.z, 0.06 * s * Math.sin(i * 2.1)));
            if (last) p.limb(last, q, 0.018 * s, 0.018 * s, c.copper, M);
            last = q;
          }
        }
        fist(p, hand, handFrame(elbow, wrist, chest), 0.128 * s, c.paint, M);
      }
      // Kocioł, pas i miednica.
      p.add(hips, from(pivot, hips, [0, 0.0, 0], s), [0.02 * s, 0.03 * s, 0.07 * s], 0.1 * s, 1, c.dark, M);
      p.add(chest, mixVec(k.waist, pivot, 0.25), [0.01 * s, 0.05 * s, 0.02 * s], 0.09 * s, 1, c.rubber);
      p.add(chest, from(chestAt, chest, [0, 0.0, 0], s), [0.05 * s, 0.1 * s, 0.11 * s], 0.115 * s, 1.08, c.steel, M);
      p.add(chest, from(chestAt, chest, [0, 0.1, 0], s), [0.055 * s, 0.012 * s, 0.118 * s], 0.128 * s, 1, c.rust, M);
      p.add(chest, from(chestAt, chest, [0, -0.1, 0], s), [0.05 * s, 0.012 * s, 0.105 * s], 0.122 * s, 1, c.rust, M);
      // Reflektor z traktora i nity.
      const lamp = { x: chest.y, y: chest.x, z: scale(chest.z, -1) };
      p.add(lamp, from(chestAt, chest, [0.165, 0.0, 0.0], s), [0, 0.012 * s, 0], 0.075 * s, 1, c.dark, M);
      p.add(lamp, from(chestAt, chest, [0.192, 0.0, 0.0], s), [0, 0.004 * s, 0], 0.058 * s, 1, c.glow, KIND.glow);
      for (const z of [-0.17, 0.17]) for (const y of [-0.05, 0.05]) p.ball(from(chestAt, chest, [0.12, y, z], s), 0.017 * s, c.copper, M);
      // Komin na plecach.
      p.limb(from(chestAt, chest, [-0.15, 0.02, 0.09], s), from(chestAt, chest, [-0.17, 0.42, 0.1], s), 0.045 * s, 0.045 * s, c.dark, M);
      p.limb(from(chestAt, chest, [-0.17, 0.4, 0.1], s), from(chestAt, chest, [-0.17, 0.45, 0.1], s), 0.06 * s, 0.06 * s, c.rust, M);
      // Głowa z wiadra: szczelina ze świecącymi oczami i krata zamiast ust.
      p.limb(k.neck, headAt, 0.06 * h, 0.06 * h, c.rubber);
      p.add(head, from(headAt, head, [0, 0.0, 0], h), [0.055 * h, 0.075 * h, 0.06 * h], 0.075 * h, 0.86, c.steel, M);
      p.add(head, from(headAt, head, [0, -0.1, 0], h), [0.07 * h, 0.008 * h, 0.075 * h], 0.078 * h, 1, c.paint, M);
      p.box(from(headAt, head, [0.105, 0.035, 0], h), [0.07 * h, 0.07 * h, 0.2 * h], INK, { frame: head, round: 0.02 * h, kind: KIND.glow });
      for (const z of [-1, 1]) {
        const tall = mood === "hurt" || mood === "out" ? 0.004 : mood === "fight" ? 0.016 : 0.022;
        const at = from(headAt, head, [0.138, 0.036, 0.05 * z], h);
        if (mood === "out") p.box(at, [0.02 * s, 0.008 * s, 0.05 * s], c.dark, { frame: head, round: 0.004 * s, kind: KIND.glow });
        else p.box(at, [0.022 * s, tall * 2 * s, 0.052 * s], c.glow, { frame: head, round: 0.004 * s, kind: KIND.glow });
        p.limb(from(headAt, head, [0, 0.0, 0.135 * z], h), from(headAt, head, [0, 0.0, 0.165 * z], h), 0.04 * h, 0.032 * h, c.copper, M);
      }
      for (const z of [-0.045, -0.015, 0.015, 0.045]) p.box(from(headAt, head, [0.132, -0.05, z], h), [0.02 * h, 0.05 * h, 0.014 * h], c.dark, { frame: head, round: 0.004 * h });
      p.limb(from(headAt, head, [-0.03, 0.14, -0.06], h), from(headAt, head, [-0.05, 0.27, -0.08], h), 0.01 * h, 0.008 * h, c.dark, M);
      p.ball(from(headAt, head, [-0.05, 0.28, -0.08], h), 0.024 * h, mood === "hurt" ? c.paint : c.glow, KIND.glow);
    },
  },
};

// ---------- Zawodnik na scenie ----------

export class Figure {
  constructor(id, { alt = false, flip = false } = {}) {
    this.id = id;
    this.look = LOOKS[id];
    this.colors = { ...PALETTES[id].main, ...(alt ? PALETTES[id].alt : {}) };
    this.flip = flip;
    this.size = FIGHTER[id].size;
    this.parts = new Parts(220);
    this.pose = Float64Array.from(STANCES[id]);
    this.start = Float64Array.from(this.pose);
    this.mirrored = new Float64Array(SIZE);
    this.key = "";
    this.lastT = 0;
    this.held = 0;
    this.walked = 0;
    this.chains = (this.look.chains ?? []).map((spec) => ({ ...spec, ...chainPoints(spec.count) }));
    this.tint = [1, 1, 1, 0];
    this.bones = null;
  }

  // Jeden krok animacji. m: stan walki, f: ten zawodnik.
  update(f, m, clock) {
    const o = m.f[1 - f.side];
    const key = `${f.state}:${f.move?.input ?? ""}:${f.hurt ?? ""}`;
    if (key !== this.key || f.t < this.lastT) {
      this.start.set(unwind(this.pose));
      this.key = key;
      this.held = 0;
    }
    // W stop-klatce po trafieniu ciało już się wygina, choć walka stoi.
    if (m.stop && ["hit", "air", "block", "wall"].includes(f.state)) this.held = Math.min(4, this.held + 1);
    this.lastT = f.t;
    if (this.at) this.walked += Math.hypot(f.x - this.at[0], f.z - this.at[1]);
    this.at = [f.x, f.z];

    const kind = FIGHTER[(f.state === "grabbed" ? o : f).id].thrown;
    const goal = Float64Array.from(targetPose(f, kind, clock, this.walked));
    if (f.state === "attack") this.reach(goal, f, o, m);
    const k = Math.min(1, (f.t + this.held) / blendTime(f));
    // Po leżeniu i saltach wracamy krótszą drogą.
    blend(this.start, goal, k * (2 - k), this.pose);
    this.place(f.x, f.y, f.z, f.fx, f.fz, m);
    this.mood = f.out ? "out" : ["hit", "air", "down", "wall", "grabbed"].includes(f.state) ? "hurt" : f.state === "win" ? "happy" : f.state === "lose" ? "hurt" : m.phase === "intro" ? "calm" : "fight";
    // Furia: zawodnik pulsuje na czerwono.
    const hot = isFurious(f) && m.phase === "fight" ? 0.16 + 0.14 * Math.sin(clock * 9) : 0;
    this.tint = [1, 0.2, 0.1, canFury(f) ? hot : hot * 0.4];
  }

  // Dociąga cios do przeciwnika: pięść nie przechodzi przez głowę ani nie zatrzymuje się przed nią.
  reach(p, f, o, m) {
    const anim = ANIMS[f.move.anim];
    const phase = phaseOf(f.move, f.t);
    if (f.move.far) {
      // Pięść na sprężynie zatrzymuje się na przeciwniku, a pudło leci do końca.
      if (f.landed) p[AT.long] = Math.max(0, Math.min(p[AT.long], (gap(m) - 0.2) / this.size - p[AT.rh]));
      return;
    }
    const weight = phase < 0.7 ? 0 : phase < 1 ? (phase - 0.7) / 0.3 : phase < 2 ? 1 : Math.max(0, 1 - (phase - 2) * 2.5);
    if (!weight || f.move.air) return;
    const d = gap(m);
    if (d > f.move.reach + 0.12) return;
    const surface = (d - (o.state === "down" ? 0.05 : 0.2)) / this.size;
    if (anim.strike === "body") {
      p[AT.hip] += weight * Math.max(-0.2, Math.min(0.16, surface - 0.62));
      return;
    }
    if (Math.abs(p[AT.rot + 1]) > 0.5) return;
    const shift = weight * Math.max(-0.5, Math.min(0.24, surface - p[AT[anim.strike]]));
    const lift = o.state === "air" ? weight * Math.max(-0.4, Math.min(0.45, o.y + 0.55 - p[AT[anim.strike] + 1])) : 0;
    for (const limb of anim.both ? ["lh", "rh"] : [anim.strike]) {
      p[AT[limb]] += shift;
      p[AT[limb] + 1] += lift;
    }
    if (shift > 0) p[AT.hip] += shift * 0.7;
  }

  // Ustawia kości i wlokące się części.
  place(x, y, z, fx, fz) {
    const shown = this.flip ? mirror(this.pose, this.mirrored) : this.pose;
    this.bones = solve(shown, [x, y, z], [fx, fz], this.size);
    const { bones } = this;
    for (const chain of this.chains) {
      const drift = chain.body === false ? scale(bones.chest.x, 0.4) : scale(bones.head.x, -1);
      const near = chain.body === false ? bones.chestAt : from(bones.chestAt, bones.chest, [-0.01, 0.05, 0], bones.s);
      moveChain(chain, chain.anchor(bones), chain.gap * bones.s, drift, near, (chain.body === false ? 0.142 : 0.17) * bones.s);
    }
  }

  // Składa klocki. shake: drżenie po trafieniu.
  build(shake = 0) {
    const { parts, bones, colors } = this;
    parts.clear();
    this.look.draw(parts, bones, colors, this.mood ?? "calm");
    for (const chain of this.chains) drawChain(parts, chain, chain.r[0] * bones.s, chain.r[1] * bones.s, colors[chain.color]);
    if (shake) {
      for (let i = 0; i < parts.count; i++) {
        parts.data[i * 24 + 9] += bones.ground.x[0] * shake;
        parts.data[i * 24 + 11] += bones.ground.x[2] * shake;
      }
    }
    return parts;
  }

  // Kończyna, która bije: [koniec, staw przed nim]. Do smugi za ciosem.
  blade(name) {
    const swap = { lh: "rh", rh: "lh", lf: "rf", rf: "lf" };
    const { bones } = this;
    switch (this.flip ? swap[name] : name) {
      case "lh": return [bones.lHand, bones.lElbow];
      case "rh": return [bones.rHand, bones.rElbow];
      case "lf": return [bones.lAnkle, bones.lKnee];
      default: return [bones.rAnkle, bones.rKnee];
    }
  }
}
