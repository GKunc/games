// Dźwięki walki robione w Web Audio, bez plików.

const MUTE_KEY = "rebajly:cisza";
let context = null;
let output = null;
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
    output = context.createDynamicsCompressor(); // kilka dźwięków naraz nie trzeszczy
    output.connect(context.destination);
  }
  if (context.state === "suspended") context.resume();
}

function envelope(at, seconds, volume, attack = 0.004) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(output);
  return gain;
}

function tone(from, to, seconds, { type = "square", volume = 0.1, delay = 0, attack } = {}) {
  const at = context.currentTime + delay;
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  osc.connect(envelope(at, seconds, volume, attack));
  osc.start(at);
  osc.stop(at + seconds);
}

function noise(seconds, { from = 1400, to = 80, type = "lowpass", q = 1, volume = 0.3, delay = 0, attack } = {}) {
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const at = context.currentTime + delay;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  source.buffer = noiseBuffer;
  source.loop = true;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
  source.connect(filter).connect(envelope(at, seconds, volume, attack));
  source.start(at, Math.random());
  source.stop(at + seconds);
}

// Krzyk: piła przez dwa filtry, które udają usta na „a”.
function scream(from, to, seconds, volume = 0.3, delay = 0) {
  const at = context.currentTime + delay;
  const osc = context.createOscillator();
  const shake = context.createOscillator();
  const depth = context.createGain();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(from * 0.8, at);
  osc.frequency.exponentialRampToValueAtTime(from, at + seconds * 0.15);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  shake.frequency.value = 9;
  depth.gain.value = from * 0.05;
  shake.connect(depth).connect(osc.frequency);
  const gain = envelope(at, seconds, volume, 0.03);
  for (const [frequency, q] of [[850, 6], [1250, 8]]) {
    const mouth = context.createBiquadFilter();
    mouth.type = "bandpass";
    mouth.frequency.value = frequency;
    mouth.Q.value = q;
    osc.connect(mouth).connect(gain);
  }
  osc.start(at);
  shake.start(at);
  osc.stop(at + seconds);
  shake.stop(at + seconds);
}

const clang = (pitch, volume) => {
  for (const [ratio, part] of [[1, 1], [2.76, 0.6], [5.4, 0.35]]) tone(pitch * ratio, pitch * ratio * 0.985, 0.5, { type: "triangle", volume: volume * part });
  noise(0.05, { type: "highpass", from: 5000, to: 3000, volume });
};

const squelch = (volume = 0.35) => {
  noise(0.16, { type: "bandpass", from: 900, to: 240, q: 3, volume });
  noise(0.22, { type: "bandpass", from: 380, to: 900, q: 5, volume: volume * 0.7, delay: 0.07 });
};

const SOUNDS = {
  swing: () => noise(0.18, { type: "bandpass", from: 700, to: 2600, q: 2, volume: 0.16, attack: 0.08 }),
  step: () => noise(0.05, { from: 500, volume: 0.14 }),
  jump: () => tone(210, 520, 0.16, { type: "sine", volume: 0.14 }),
  land: () => noise(0.09, { from: 420, volume: 0.24 }),
  block: () => clang(620, 0.14),
  helmet: () => clang(410, 0.16),
  plate: () => clang(250, 0.16),
  drop: () => clang(900, 0.04),
  chop: () => {
    noise(0.05, { type: "highpass", from: 4000, to: 2000, volume: 0.3 });
    squelch();
    tone(150, 50, 0.16, { type: "sine", volume: 0.3 });
  },
  scream: () => scream(330 + Math.random() * 160, 210, 0.5, 0.35, 0.08),
  behead: () => {
    noise(0.05, { type: "highpass", from: 5000, to: 2000, volume: 0.35 });
    squelch(0.45);
    tone(120, 40, 0.3, { type: "sine", volume: 0.4 });
    tone(500, 1300, 0.5, { type: "sine", volume: 0.08, delay: 0.12 }); // gwizd odlatującej głowy
  },
  spurt: () => noise(0.24, { type: "bandpass", from: 1800, to: 700, q: 2, volume: 0.07, attack: 0.05 }),
  thud: () => {
    tone(110, 45, 0.16, { type: "sine", volume: 0.3 });
    noise(0.08, { from: 500, volume: 0.18 });
  },
  kick: () => {
    tone(190, 45, 0.2, { type: "sine", volume: 0.45 });
    noise(0.08, { from: 1500, volume: 0.25 });
  },
  slap: () => {
    noise(0.07, { type: "bandpass", from: 1700, to: 700, q: 1, volume: 0.5 });
    squelch(0.15);
  },
  bump: () => tone(300, 90, 0.18, { type: "triangle", volume: 0.3 }),
  bite: () => {
    noise(0.04, { from: 2500, volume: 0.4 });
    noise(0.05, { from: 1500, volume: 0.4, delay: 0.09 });
    squelch(0.25);
  },
  stars: () => [1560, 1320, 1760, 1480].forEach((f, i) => tone(f, f, 0.12, { type: "sine", volume: 0.05, delay: i * 0.11 })),
  boing: () => {
    tone(180, 420, 0.1, { type: "sine", volume: 0.2 });
    tone(420, 160, 0.28, { type: "sine", volume: 0.18, delay: 0.1 });
  },
  fall: () => scream(520, 130, 0.9, 0.35),
  splash: () => noise(0.5, { from: 3500, to: 300, volume: 0.35, attack: 0.02 }),
  chomp: () => {
    noise(0.06, { from: 2600, volume: 0.6 });
    tone(140, 60, 0.12, { type: "square", volume: 0.2 });
    for (let i = 1; i < 4; i++) noise(0.05, { from: 1700, volume: 0.3, delay: 0.1 + i * 0.16 });
  },
  burp: () => {
    for (let i = 0; i < 9; i++) tone(96 - i * 2, 70, 0.06, { type: "sawtooth", volume: 0.16, delay: i * 0.052 });
  },
  stab: () => {
    squelch(0.5);
    tone(700, 200, 0.1, { type: "triangle", volume: 0.2 });
  },
  sizzle: () => noise(1.2, { type: "highpass", from: 3200, to: 5200, volume: 0.16, attack: 0.05 }),
  crack: () => {
    noise(0.05, { from: 2600, volume: 0.45 });
    noise(0.12, { from: 900, volume: 0.35, delay: 0.06 });
  },
  crowd: () => {
    noise(1.1, { type: "bandpass", from: 700, to: 520, q: 1.4, volume: 0.13, attack: 0.25 });
    for (let i = 0; i < 4; i++) scream(230 + i * 45, 200 + i * 38, 0.9, 0.035, i * 0.05);
  },
  fanfare: () => [392, 523, 659, 784].forEach((f, i) => tone(f, f, i === 3 ? 0.5 : 0.14, { type: "sawtooth", volume: 0.09, delay: i * 0.13 })),
  pick: () => tone(520, 640, 0.05, { type: "triangle", volume: 0.07 }),
  undo: () => tone(420, 300, 0.06, { type: "triangle", volume: 0.07 }),
  ready: () => {
    tone(330, 330, 0.08, { type: "triangle", volume: 0.12 });
    tone(495, 495, 0.14, { type: "triangle", volume: 0.12, delay: 0.09 });
  },
  message: () => {
    tone(880, 880, 0.07, { type: "sine", volume: 0.09 });
    tone(1170, 1170, 0.12, { type: "sine", volume: 0.09, delay: 0.08 });
  },
};

export function play(name) {
  if (muted || !context || context.state !== "running") return;
  SOUNDS[name]?.();
}
