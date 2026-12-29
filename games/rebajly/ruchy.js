// Animacje ruchów: pozy rycerza w kolejnych chwilach jednego ruchu.
//
// Poza (kąty jak w rycerz.js, w stopniach):
//   x, y           przesunięcie całej postaci (y w górę jest ujemne)
//   lean, head     pochylenie tułowia i głowy do przodu
//   su, sf, sw     ręka z mieczem: ramię, przedramię, ostrze
//   hu, hf         druga ręka
//   ft, fs, bt, bs przednia noga (udo, goleń) i tylna
//   spin, topple   obrót w powietrzu i przewrócenie się na ziemię
// Czas ruchu t biegnie od 0 do 1, a cios trafia w chwili HIT.

export const HIT = 0.42;
export const THROW_HIT = 0.62; // kończyna musi jeszcze dolecieć

export const IDLE = {
  x: 0, y: 0, lean: 4, head: 0,
  su: 30, sf: 95, sw: 158, hu: 22, hf: 78,
  ft: 16, fs: -2, bt: -15, bs: -27,
  spin: 0, topple: 0,
};
const KEYS = Object.keys(IDLE);

const smooth = (t) => t * t * (3 - 2 * t);
const wave = (t, turns) => Math.sin(t * turns * Math.PI * 2);
const LUNGE = { ft: 38, fs: 2, bt: -34, bs: -48 };

// Klatki kluczowe: [chwila, zmiany względem IDLE]. x to część wypadu (patrz lunge w pose).
const CLIPS = {
  high: [
    [0.2, { su: 140, sf: 205, sw: 262, lean: -14, head: 4, hu: 50, hf: 70, x: -0.3 }],
    [0.3, { su: 145, sf: 210, sw: 268, lean: -17, head: 6, hu: 55, hf: 70, x: -0.3 }],
    [HIT, { su: 106, sf: 98, sw: 92, lean: 15, hu: -20, hf: 20, x: 1, ...LUNGE }],
    [0.6, { su: 62, sf: 40, sw: 34, lean: 20, hu: -30, hf: 10, x: 1, ...LUNGE }],
    [0.92, {}],
  ],
  mid: [
    [0.22, { su: -45, sf: 55, sw: 92, lean: -10, x: -0.4 }],
    [0.32, { su: -50, sf: 50, sw: 92, lean: -13, x: -0.4 }],
    [HIT, { su: 88, sf: 90, sw: 90, lean: 13, hu: -30, hf: 10, x: 1, ...LUNGE }],
    [0.62, { su: 80, sf: 86, sw: 88, lean: 11, hu: -30, hf: 10, x: 0.9, ...LUNGE }],
    [0.92, {}],
  ],
  low: [
    [0.22, { su: -80, sf: -50, sw: -70, lean: 8, ft: 50, fs: -30, bt: -10, bs: -60, x: -0.2 }],
    [0.32, { su: -86, sf: -58, sw: -80, lean: 10, ft: 54, fs: -34, bt: -10, bs: -64, x: -0.2 }],
    [HIT, { su: 52, sf: 66, sw: 74, lean: 24, head: -14, hu: -40, hf: -10, ft: 66, fs: 0, bt: -50, bs: -66, x: 1 }],
    [0.6, { su: 96, sf: 120, sw: 132, lean: 16, head: -8, hu: -40, hf: -10, ft: 60, fs: 0, bt: -44, bs: -60, x: 0.9 }],
    [0.92, {}],
  ],
  shield: [
    [0.16, { hu: 72, hf: 112, lean: -4, head: 6, su: -24, sf: 40, sw: 128, ft: 30, fs: -16, bt: -26, bs: -44 }],
    [0.78, { hu: 74, hf: 114, lean: -2, head: 8, su: -26, sf: 40, sw: 128, ft: 32, fs: -18, bt: -26, bs: -46 }],
    [0.95, {}],
  ],
  parry: [
    [0.16, { su: 72, sf: 128, sw: 196, lean: -8, ft: 28, fs: -14, bt: -26, bs: -42 }],
    [0.78, { su: 74, sf: 130, sw: 198, lean: -7, ft: 30, fs: -16, bt: -26, bs: -44 }],
    [0.95, {}],
  ],
  jump: [
    [0.14, { ft: 62, fs: -46, bt: 26, bs: -66, lean: 16, su: -20, sf: 30, sw: 120, hu: -40, hf: 0 }],
    [0.28, { y: -62, ft: 60, fs: -30, bt: 34, bs: -60, lean: 2, su: 110, sf: 150, sw: 185, hu: 110, hf: 150 }],
    [HIT, { y: -96, ft: 78, fs: -44, bt: 52, bs: -80, lean: 4, su: 130, sf: 160, sw: 195, hu: 130, hf: 165 }],
    [0.58, { y: -72, ft: 58, fs: -16, bt: 30, bs: -44, lean: 4, su: 110, sf: 140, sw: 180, hu: 110, hf: 140 }],
    [0.72, { ft: 56, fs: -42, bt: 18, bs: -62, lean: 14 }],
    [0.92, {}],
  ],
  kick: [
    [0.22, { ft: 74, fs: -56, bt: -4, bs: -8, lean: -4, x: -0.2 }],
    [0.32, { ft: 84, fs: -50, bt: -4, bs: -8, lean: -8, x: -0.2 }],
    [HIT, { ft: 98, fs: 94, bt: -10, bs: -14, lean: -30, head: 14, su: -10, sf: 60, sw: 130, hu: -50, hf: 0, x: 1 }],
    [0.6, { ft: 94, fs: 88, bt: -10, bs: -14, lean: -26, head: 12, su: -10, sf: 60, sw: 130, hu: -50, hf: 0, x: 0.9 }],
    [0.92, {}],
  ],
  butt: [
    [0.24, { lean: -28, head: -22, x: -0.4, ft: 24, fs: -10 }],
    [0.32, { lean: -32, head: -26, x: -0.4, ft: 24, fs: -10 }],
    [HIT, { lean: 58, head: 18, x: 1, ...LUNGE }],
    [0.58, { lean: 40, head: 0, x: 0.8, ...LUNGE }],
    [0.92, {}],
  ],
  bite: [
    [0.24, { lean: -24, head: -14, x: -0.3 }],
    [0.34, { lean: 10, head: -30, x: 0.5, y: -34 }],
    [HIT, { lean: 52, head: -34, x: 1, y: -12 }],
    [0.62, { lean: 46, head: -10, x: 0.9 }],
    [0.92, {}],
  ],
  throw: [
    [0.14, { lean: 48, su: 44, sf: 20, sw: 0, ft: 50, fs: -36, bt: 0, bs: -60 }],
    [0.3, { su: 150, sf: 215, sw: 260, lean: -20, hu: 60, hf: 80 }],
    [0.42, { su: 104, sf: 92, sw: 90, lean: 22, hu: -30, hf: 10, ...LUNGE }],
    [0.62, { su: 50, sf: 30, sw: 30, lean: 22, hu: -30, hf: 10, ...LUNGE }],
    [0.92, {}],
  ],
  bump: [
    [0.3, { x: 1, lean: 14 }],
    [0.4, { x: 0.6, lean: -22, head: -24, su: 100, hu: 100 }],
    [0.7, { x: 0.1, lean: -10, head: 8 }],
    [0.95, {}],
  ],
};

function sample(frames, t, lunge) {
  let before = [0, {}];
  let after = [1, {}];
  for (const frame of frames) {
    if (frame[0] <= t) before = frame;
    else {
      after = frame;
      break;
    }
  }
  const span = after[0] - before[0];
  const raw = span > 0 ? (t - before[0]) / span : 1;
  const k = after[0] === HIT ? raw * raw : smooth(raw); // cios przyspiesza do samego końca
  const pose = {};
  for (const key of KEYS) {
    const scale = key === "x" ? lunge : 1;
    const from = (before[1][key] ?? (key === "x" ? 0 : IDLE[key])) * scale;
    const to = (after[1][key] ?? (key === "x" ? 0 : IDLE[key])) * scale;
    pose[key] = from + (to - from) * k;
  }
  return pose;
}

function walk(t, legs, arms, forward) {
  const pose = { ...IDLE };
  const moving = t < 0.42 ? 1 : Math.max(0, 1 - (t - 0.42) / 0.12);
  const s = wave(t / 0.42, 1) * moving * (forward ? 1 : -1);
  if (legs === 2) {
    pose.ft += s * 34;
    pose.fs += Math.min(0, s) * 34;
    pose.bt -= s * 34;
    pose.bs += Math.min(0, -s) * 34;
    pose.y = -Math.abs(s) * 5;
    pose.lean += forward ? 8 * moving : -8 * moving;
  } else if (legs === 1) {
    const hop = Math.abs(wave(t / 0.42, 1)) * moving;
    pose.y = -hop * 30;
    pose.ft = pose.bt = 8 + hop * 30;
    pose.fs = pose.bs = -8 - hop * 40;
    pose.lean += wave(t / 0.42, 1) * 10 * moving;
  } else if (arms) {
    // Podciąga się na rękach.
    pose.lean = 4 + (forward ? 34 : -22) * Math.abs(wave(t / 0.42, 0.5)) * moving;
    pose.su += 40 * moving;
    pose.hu += 60 * moving;
    pose.y = -8 * Math.abs(wave(t / 0.42, 1)) * moving;
  } else {
    // Bez rąk i nóg zostaje turlanie.
    pose.spin = t < 0.42 ? (forward ? 360 : -360) * smooth(t / 0.42) : 0;
    pose.y = -48 * Math.sin(Math.min(1, t / 0.42) * Math.PI);
  }
  return pose;
}

function dizzy(t, clock) {
  return {
    ...IDLE,
    lean: Math.sin(clock * 5) * 11,
    head: Math.cos(clock * 6) * 16,
    x: Math.sin(clock * 5) * 6,
    su: 8 + Math.sin(clock * 5) * 14, sf: 20, sw: 30,
    hu: 8 - Math.sin(clock * 5) * 14, hf: 18,
    ft: 14, fs: -10, bt: -10, bs: -20,
  };
}

function flail(t, clock) {
  const s = Math.sin(clock * 26) * (t < 0.85 ? 1 : 0);
  return { ...IDLE, su: 80 + s * 40, sf: 100 + s * 60, hu: 80 - s * 40, hf: 100 - s * 60, lean: 4 + s * 7, head: 10 - s * 12, y: -Math.abs(s) * 6 };
}

export function idlePose(clock, legs) {
  const breath = Math.sin(clock * 2.6);
  const pose = { ...IDLE, lean: IDLE.lean + breath * 1.6, su: IDLE.su + breath * 3, sf: IDLE.sf + breath * 4, sw: IDLE.sw + breath * 5, hu: IDLE.hu - breath * 3, hf: IDLE.hf + breath * 3, head: Math.sin(clock * 1.3) * 3 };
  if (legs === 1) {
    pose.lean += Math.sin(clock * 3.4) * 5;
    pose.y = -Math.max(0, Math.sin(clock * 6.8)) * 7;
  }
  return pose;
}

// Poza w chwili t ruchu. body: { arms, legs }, lunge: na ile rycerz wyskakuje do ciosu, clock: zegar sceny w sekundach.
export function poseFor(move, t, body, lunge, clock) {
  if (move === "fwd" || move === "back") return walk(t, body.legs, body.arms, move === "fwd");
  if (move === "stun") return dizzy(t, clock);
  if (move === "flail") return flail(t, clock);
  const clip = CLIPS[move === "shield" && body.arms < 2 ? "parry" : move];
  if (!clip) return idlePose(clock, body.legs);
  // Pierwszy odcinek startuje z oddychania, więc nic nie przeskakuje.
  const pose = sample(clip, t, lunge);
  if (t < clip[0][0] || t > 0.92) {
    const rest = idlePose(clock, body.legs);
    const k = t < clip[0][0] ? 1 - t / clip[0][0] : (t - 0.92) / 0.08;
    for (const key of KEYS) pose[key] += (rest[key] - IDLE[key]) * k;
  }
  return pose;
}
