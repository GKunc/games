// Krótkie dźwięki robione w Web Audio, bez plików.

const MUTE_KEY = "bitwa:cisza";
let context = null;
let noiseBuffer = null;
let muted = false;
try {
  muted = localStorage.getItem(MUTE_KEY) === "1";
} catch {
  // Bez zapisu dźwięk jest włączony.
}

export const isMuted = () => muted;

export function toggleMuted() {
  muted = !muted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Ustawienie zostanie do zamknięcia karty.
  }
  return muted;
}

// Przeglądarka pozwala grać dopiero po dotknięciu ekranu.
export function unlockSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  if (context.state === "suspended") context.resume();
}

function tone(from, to, seconds, type = "square", volume = 0.08, delay = 0) {
  const at = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(at);
  osc.stop(at + seconds);
}

function noise(seconds, cutoff, volume, delay = 0) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = context.currentTime + delay;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noiseBuffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, at);
  filter.frequency.exponentialRampToValueAtTime(80, at + seconds);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
  source.stop(at + seconds);
}

const SOUNDS = {
  boom: (r = 36) => noise(0.25 + r / 120, 1400, Math.min(0.5, r / 90)),
  shot: () => noise(0.12, 3000, 0.2),
  punch: () => tone(180, 60, 0.15, "sawtooth", 0.15),
  jump: () => tone(260, 520, 0.12, "sine"),
  splash: () => noise(0.35, 5000, 0.14),
  tick: () => tone(900, 700, 0.04, "square", 0.04),
  pickup: () => {
    tone(520, 520, 0.08);
    tone(780, 780, 0.12, "square", 0.08, 0.08);
  },
  teleport: () => tone(200, 1400, 0.35, "sine", 0.1),
  plane: () => tone(90, 70, 1.6, "sawtooth", 0.06),
  torch: () => noise(1.6, 900, 0.12),
  swat: () => {
    noise(0.1, 4000, 0.3);
    tone(500, 90, 0.2, "sawtooth", 0.12);
  },
  glass: () => {
    noise(0.18, 9000, 0.22);
    tone(2100, 1300, 0.1, "triangle", 0.08);
  },
  burn: () => noise(0.14, 1800, 0.1),
  drill: () => tone(130, 210, 0.45, "sawtooth", 0.09),
  beep: () => tone(1500, 1500, 0.06, "square", 0.05),
  ant: () => {
    tone(620, 760, 0.07, "square", 0.05);
    tone(620, 760, 0.07, "square", 0.05, 0.1);
  },
  buzz: () => tone(190, 250, 1.1, "sawtooth", 0.06),
  meteor: () => tone(900, 70, 1.3, "sine", 0.14),
  build: () => {
    tone(220, 160, 0.07, "square", 0.1);
    tone(260, 180, 0.08, "square", 0.1, 0.12);
  },
  message: () => {
    tone(880, 880, 0.07, "sine", 0.09);
    tone(1170, 1170, 0.12, "sine", 0.09, 0.08);
  },
  magic: () => [523, 659, 784, 1047, 1319].forEach((note, i) => tone(note, note, 0.22, "triangle", 0.09, i * 0.07)),
  grab: () => tone(240, 120, 0.12, "square", 0.08),
  stab: () => {
    noise(0.09, 5000, 0.35);
    tone(260, 60, 0.14, "sawtooth", 0.14);
  },
  scream: () => {
    tone(700, 1300, 0.12, "sawtooth", 0.07);
    for (let i = 0; i < 6; i++) tone(1300 - i * 90, 1080 - i * 90, 0.1, "sawtooth", 0.07, 0.12 + i * 0.09);
  },
  saw: () => {
    noise(0.09, 3200, 0.22);
    noise(0.1, 1800, 0.26, 0.09);
    tone(95, 70, 0.17, "sawtooth", 0.07);
  },
  behead: () => {
    noise(0.12, 9000, 0.4);
    noise(0.5, 1300, 0.4, 0.06);
    tone(150, 38, 0.35, "sine", 0.32, 0.04);
  },
  gush: () => noise(0.32, 1100, 0.14),
  thud: () => {
    tone(120, 45, 0.13, "sine", 0.28);
    noise(0.08, 700, 0.2);
  },
  saw_start: () => {
    for (let i = 0; i < 3; i++) tone(60, 95, 0.12, "sawtooth", 0.12, i * 0.13);
    tone(90, 240, 0.4, "sawtooth", 0.12, 0.4);
  },
  saw_run: () => {
    tone(150, 140, 0.18, "sawtooth", 0.09);
    tone(227, 215, 0.18, "square", 0.03);
  },
  saw_cut: () => {
    tone(210, 120, 0.15, "sawtooth", 0.12);
    noise(0.14, 4200, 0.26);
  },
  harpoon: () => {
    noise(0.16, 6000, 0.26);
    tone(420, 110, 0.18, "triangle", 0.16);
  },
  impale: () => {
    noise(0.1, 6500, 0.4);
    noise(0.35, 900, 0.32, 0.05);
    tone(170, 48, 0.22, "sine", 0.3);
  },
  engine: () => {
    for (let i = 0; i < 4; i++) tone(74, 52, 0.08, "sawtooth", 0.11, i * 0.085);
  },
  crunch: () => {
    for (let i = 0; i < 6; i++) noise(0.05, 2600 + (i % 3) * 1400, 0.3, i * 0.045);
    noise(0.45, 800, 0.4, 0.12);
    tone(110, 36, 0.3, "sine", 0.3);
  },
  sizzle: () => noise(0.7, 9000, 0.1),
  inflate: () => tone(140, 620, 0.6, "triangle", 0.12),
  splat: () => {
    noise(0.1, 5200, 0.42);
    noise(0.45, 1000, 0.42, 0.04);
    tone(240, 40, 0.25, "sine", 0.28);
  },
  melt: () => {
    noise(0.55, 2600, 0.14);
    for (let i = 0; i < 4; i++) tone(170 + (i % 2) * 90, 90, 0.09, "sine", 0.13, i * 0.11);
  },
  bones: () => {
    for (let i = 0; i < 5; i++) tone(980 - i * 110, 760 - i * 90, 0.05, "triangle", 0.15, i * 0.06);
  },
  bite: () => {
    noise(0.05, 5000, 0.32);
    noise(0.06, 3000, 0.28, 0.08);
    noise(0.2, 4200, 0.09, 0.1);
  },
  // Dwie nuty, które znaczą, że coś płynie.
  shark: () => {
    tone(82, 80, 0.16, "sawtooth", 0.16);
    tone(87, 85, 0.16, "sawtooth", 0.16, 0.2);
  },
  burp: () => {
    tone(125, 58, 0.5, "sawtooth", 0.16);
    tone(88, 70, 0.4, "square", 0.05, 0.05);
  },
  tap: () => tone(340, 210, 0.06, "sine", 0.22),
  bubble: () => tone(260 + Math.random() * 160, 760, 0.09, "sine", 0.09),
  angel: () => [784, 988, 1175, 1568].forEach((note, i) => tone(note, note, 0.4, "triangle", 0.07, i * 0.11)),
  skull: () => {
    [220, 208, 147].forEach((note, i) => tone(note, note * 0.97, 0.3, "sawtooth", 0.08, i * 0.16));
    tone(73, 55, 0.8, "sine", 0.22, 0.32);
  },
  rope: () => tone(700, 300, 0.1, "triangle", 0.1),
  miss: () => tone(200, 140, 0.18, "square", 0.06),
  turn: () => {
    tone(440, 440, 0.1, "triangle", 0.12);
    tone(660, 660, 0.18, "triangle", 0.12, 0.12);
  },
};

export function play(name, arg) {
  if (muted || !context || context.state !== "running") return;
  SOUNDS[name]?.(arg);
}
