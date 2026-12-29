// Dźwięki walki robione w Web Audio, bez plików.

const MUTE_KEY = "nokaut:cisza";
let context = null;
let out = null;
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
  if (!context) {
    context = new Audio();
    // Kompresor pilnuje, żeby kilka ciosów naraz nie trzeszczało.
    out = context.createDynamicsCompressor();
    out.threshold.value = -14;
    out.connect(context.destination);
  }
  if (context.state === "suspended") context.resume();
}

function tone(from, to, seconds, { type = "square", volume = 0.1, delay = 0, attack = 0.002 } = {}) {
  const at = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

function noise(seconds, from, to, { volume = 0.2, delay = 0, type = "lowpass", q = 0.8, attack = 0.002 } = {}) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = context.currentTime + delay;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = noiseBuffer;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0008, at + seconds);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, Math.random());
  source.stop(at + seconds + 0.02);
}

// Dzwon ringowy: kilka nierównych składowych.
function bell(volume = 0.16, delay = 0) {
  for (const [ratio, part, long] of [[1, 1, 1.4], [2.76, 0.5, 0.9], [5.4, 0.3, 0.5], [0.5, 0.4, 1.2]]) {
    tone(620 * ratio, 612 * ratio, long, { type: "sine", volume: volume * part, delay });
  }
}

const SOUNDS = {
  // power: siła ciosu z postacie.js, mniej więcej 6–34.
  hit: (power = 12) => {
    const k = Math.min(1, power / 28);
    noise(0.05 + 0.05 * k, 3800, 500, { volume: 0.34 + 0.2 * k });
    noise(0.12 + 0.16 * k, 900, 90, { volume: 0.3 + 0.35 * k });
    tone(190 - 60 * k, 42, 0.13 + 0.17 * k, { type: "sine", volume: 0.4 + 0.35 * k });
  },
  counter: () => tone(1250, 620, 0.18, { type: "triangle", volume: 0.14 }),
  block: (power = 12) => {
    noise(0.07, 1700, 420, { volume: 0.22 });
    tone(240, 130, 0.08 + power * 0.002, { type: "triangle", volume: 0.2 });
  },
  parry: () => {
    tone(1500, 1480, 0.4, { type: "sine", volume: 0.14 });
    tone(2300, 2250, 0.3, { type: "sine", volume: 0.09 });
    noise(0.06, 6000, 2000, { volume: 0.2 });
  },
  swing: ({ heavy, delay }) => noise(heavy ? 0.2 : 0.13, heavy ? 500 : 900, heavy ? 1500 : 2400, { type: "bandpass", q: 1.6, volume: heavy ? 0.22 : 0.13, delay, attack: 0.05 }),
  grab: () => noise(0.12, 1200, 500, { volume: 0.2, type: "bandpass" }),
  free: () => {
    tone(320, 640, 0.1, { type: "triangle", volume: 0.16 });
    noise(0.08, 2600, 900, { volume: 0.16 });
  },
  land: () => {
    noise(0.22, 420, 70, { volume: 0.4 });
    tone(95, 40, 0.2, { type: "sine", volume: 0.4 });
  },
  step: () => noise(0.07, 520, 200, { volume: 0.09 }),
  jump: () => noise(0.14, 400, 1100, { volume: 0.09, type: "bandpass", attack: 0.03 }),
  wall: () => {
    noise(0.4, 1400, 60, { volume: 0.55 });
    tone(80, 32, 0.4, { type: "sine", volume: 0.55 });
  },
  quake: () => {
    noise(0.6, 300, 45, { volume: 0.6 });
    tone(64, 28, 0.6, { type: "sine", volume: 0.6 });
  },
  steam: () => noise(0.7, 7000, 2600, { volume: 0.2, type: "highpass", attack: 0.03 }),
  fury: () => {
    tone(110, 440, 0.5, { type: "sawtooth", volume: 0.16, attack: 0.05 });
    tone(165, 660, 0.5, { type: "sawtooth", volume: 0.1, attack: 0.05 });
    noise(0.55, 300, 4200, { volume: 0.2, attack: 0.2 });
  },
  ko: () => {
    noise(0.7, 1800, 45, { volume: 0.6 });
    tone(130, 26, 0.9, { type: "sine", volume: 0.7 });
    bell(0.12, 0.35);
    bell(0.12, 0.62);
    bell(0.12, 0.89);
  },
  round: () => {
    tone(196, 196, 0.16, { type: "triangle", volume: 0.18 });
    tone(294, 294, 0.3, { type: "triangle", volume: 0.18, delay: 0.16 });
  },
  fight: () => {
    bell(0.17);
    noise(0.2, 2400, 300, { volume: 0.18 });
  },
  time: () => bell(0.16),
  tick: () => tone(880, 860, 0.05, { type: "square", volume: 0.05 }),
  win: () => [392, 494, 587, 784].forEach((f, i) => tone(f, f, i === 3 ? 0.5 : 0.14, { type: "triangle", volume: 0.17, delay: i * 0.12 })),
  lose: () => [392, 349, 294, 220].forEach((f, i) => tone(f, f * 0.98, i === 3 ? 0.6 : 0.18, { type: "triangle", volume: 0.15, delay: i * 0.17 })),
  pick: () => {
    tone(330, 330, 0.06, { type: "square", volume: 0.05 });
    tone(495, 495, 0.09, { type: "square", volume: 0.05, delay: 0.06 });
  },
};

export function play(name, arg) {
  if (muted || !context || context.state !== "running") return;
  SOUNDS[name]?.(arg);
}
