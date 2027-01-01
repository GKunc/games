// Muzyka i dźwięki wspólnego ekranu. Telefony milczą.
//
// Wszystko powstaje na urządzeniu (Web Audio), z własnych melodii i bez plików, więc działa offline.
// Utwór to osiem taktów policzonych z góry i granych w pętli, dzięki czemu nic nie rwie, gdy ekran
// jest zajęty rysowaniem. Takty liczymy osobno, bo jeden długi utwór trwa kilka razy dłużej.
//
//   MUSIC.follow(stan)     dobiera utwór do etapu gry i gra dźwięk przejścia
//   MUSIC.tick(sekundy)    tykanie w ostatnich pięciu sekundach
//   MUSIC.unlock()         po dotknięciu i po powrocie na stronę: przeglądarka może grać
//   MUSIC.stop()           koniec roli ekranu

import { setSession, wake } from "../../assets/js/dzwiek.js";

const RATE = 44100;
const BARS = 8;
const TAIL = 0.9; // sekundy na wybrzmienie taktu, nakładane na początek następnego
const ROOT = 62;  // D
const KEY = "na-szczyt-muzyka";

const frequency = (note) => 440 * 2 ** ((note - 69) / 12);
const major = (n) => [n, n + 4, n + 7];
const minor = (n) => [n, n + 3, n + 7];
const _ = null;

// ---------- Instrumenty ----------

let noise = null;
function noiseBuffer() {
  if (!noise) {
    noise = new AudioBuffer({ length: RATE, sampleRate: RATE });
    noise.copyToChannel(Float32Array.from({ length: RATE }, () => Math.random() * 2 - 1), 0);
  }
  return noise;
}

function makeBand(ctx, out = ctx.destination) {
  // Dźwięk szarpany: szybki atak i samo wybrzmienie.
  function pluck(note, at, { type = "triangle", gain = 0.3, decay = 0.25 } = {}) {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency(note);
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.008 + decay);
    osc.connect(amp).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  }
  function rustle(at, { type = "highpass", cutoff = 6000, gain = 0.1, decay = 0.04 } = {}) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, at);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    source.connect(filter).connect(amp).connect(out);
    source.start(at, 0, decay + 0.02);
  }
  return {
    pluck,
    rustle,
    // Dzwonek: ton podstawowy i cichy, nieharmoniczny alikwot, jak dzwonek na hali.
    bell(note, at, gain = 0.2, decay = 0.8) {
      pluck(note, at, { type: "sine", gain, decay });
      pluck(note + 19.1, at, { type: "sine", gain: gain * 0.35, decay: decay * 0.5 });
    },
    drum(at, gain = 0.6, note = 38) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.frequency.setValueAtTime(frequency(note + 14), at);
      osc.frequency.exponentialRampToValueAtTime(frequency(note), at + 0.09);
      amp.gain.setValueAtTime(gain, at);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      osc.connect(amp).connect(out);
      osc.start(at);
      osc.stop(at + 0.32);
    },
  };
}

// ---------- Utwory ----------
// chords: akord na takt, line: melodia ósemkami (null to pauza), w półtonach od D.

const TRACKS = {
  // Marsz na szlaku: poczekalnia, głosowanie, zagrywki, tabela.
  szlak: {
    bpm: 108,
    loudness: 0.1,
    chords: [major(0), major(0), major(5), major(7), major(0), minor(9), major(5), major(7)],
    line: [
      [7, _, 4, 7, 9, _, 7, _], [4, _, 2, 4, 0, _, _, _], [5, _, 9, 12, 9, _, 7, _], [7, _, 11, 9, 7, _, _, _],
      [7, _, 4, 7, 9, _, 12, _], [9, _, 12, 9, 4, _, _, _], [5, _, 9, 7, 5, _, 4, _], [2, _, 4, 2, 7, _, _, _],
    ],
    play(band, { beat, chord, line }) {
      for (const i of [0, 1, 2, 3]) {
        band.pluck(ROOT - 24 + chord[i % 2 ? 2 : 0], i * beat, { gain: 0.5, decay: 0.32 });
        for (const n of chord) band.pluck(ROOT + n, (i + 0.5) * beat, { gain: 0.11, decay: 0.14 });
        band.rustle((i + 0.5) * beat, { gain: 0.09 });
      }
      band.drum(0, 0.35);
      band.drum(2 * beat, 0.25);
      line.forEach((n, i) => {
        if (n === _) return;
        band.pluck(ROOT + 12 + n, (i * beat) / 2, { gain: 0.3, decay: 0.34 });
        band.bell(ROOT + 24 + n, (i * beat) / 2, 0.05, 0.5);
      });
    },
  },
  // Namysł: cicho pod pytaniem, żeby dało się je przeczytać na głos.
  namysl: {
    bpm: 92,
    loudness: 0.05,
    chords: [minor(0), minor(0), major(8), major(8), minor(5), minor(5), major(7), major(7)],
    play(band, { beat, chord }) {
      for (const i of [0, 1, 2, 3]) {
        band.pluck(ROOT - 24 + chord[0], i * beat, { gain: i ? 0.25 : 0.4, decay: 0.4 });
        band.rustle(i * beat, { type: "bandpass", cutoff: 1900, gain: 0.12, decay: 0.03 });
      }
      [0, 1, 2, 1, 0, 1, 2, 1].forEach((k, i) => band.pluck(ROOT + chord[k], (i * beat) / 2, { gain: 0.14, decay: 0.3 }));
    },
  },
  // Wyzwanie: szybko i wesoło, z podwyższoną kwartą jak w muzyce Podhala.
  wyzwanie: {
    bpm: 144,
    loudness: 0.11,
    chords: [major(0), major(0), major(2), major(0), minor(9), major(2), major(7), major(7)],
    line: [
      [0, 4, 7, 4, 9, 7, 4, _], [0, 4, 7, 9, 12, _, 9, 7], [2, 6, 9, 6, 11, 9, 6, _], [7, 4, 2, 4, 0, _, _, _],
      [9, 12, 9, 4, 9, 12, 16, _], [14, 9, 6, 9, 2, _, 6, _], [7, 11, 14, 11, 7, 11, 14, _], [14, 11, 9, 7, 2, _, 7, _],
    ],
    play(band, { beat, chord, line }) {
      for (const i of [0, 1, 2, 3]) {
        band.pluck(ROOT - 24 + chord[i % 2 ? 2 : 0], i * beat, { gain: 0.5, decay: 0.24 });
        for (const n of chord) band.pluck(ROOT + n, (i + 0.5) * beat, { type: "square", gain: 0.04, decay: 0.1 });
        band.drum(i * beat, i % 2 ? 0.25 : 0.45);
        band.rustle((i + 0.5) * beat, { gain: 0.14 });
      }
      line.forEach((n, i) => {
        if (n === _) return;
        for (const detune of [0, 0.08]) band.pluck(ROOT + 12 + n + detune, (i * beat) / 2, { type: "sawtooth", gain: 0.09, decay: 0.2 });
        band.pluck(ROOT + 12 + n, (i * beat) / 2, { gain: 0.2, decay: 0.24 });
      });
    },
  },
  // Wspinaczka: bębny i mollowa melodia.
  wspinaczka: {
    bpm: 122,
    loudness: 0.12,
    chords: [minor(0), major(8), major(10), minor(0), minor(5), major(8), major(7), major(7)],
    line: [
      [0, _, _, 3, 7, _, 5, 3], [8, _, _, 7, 3, _, 0, _], [5, _, _, 3, 2, _, 5, _], [7, _, 3, _, 0, _, _, _],
      [5, _, _, 8, 12, _, 10, 8], [12, _, _, 10, 8, _, 3, _], [7, _, _, 11, 14, _, 11, 7], [11, _, 7, _, 11, 12, 14, _],
    ],
    play(band, { beat, chord, line }) {
      for (const [at, gain] of [[0, 0.7], [0.75, 0.35], [1.5, 0.45], [2, 0.6], [2.75, 0.35], [3.5, 0.45]]) band.drum(at * beat, gain, 34);
      for (const i of [1, 3]) band.rustle(i * beat, { cutoff: 1800, gain: 0.22, decay: 0.1 });
      for (let i = 0; i < 8; i++) {
        band.pluck(ROOT - 24 + chord[0], (i * beat) / 2, { type: "sawtooth", gain: 0.12, decay: 0.16 });
        band.pluck(ROOT + chord[i % 3], (i * beat) / 2, { gain: 0.1, decay: 0.16 });
      }
      line.forEach((n, i) => {
        if (n === _) return;
        band.pluck(ROOT + 12 + n, (i * beat) / 2, { gain: 0.32, decay: 0.5 });
        band.pluck(ROOT + n, (i * beat) / 2, { type: "sawtooth", gain: 0.06, decay: 0.4 });
      });
    },
  },
};

// Który utwór gra w którym etapie. W finale marsz zastępuje wspinaczka.
const SCENES = {
  lobby: "szlak", start: "szlak", vote: "szlak", voted: "szlak", tricks: "szlak", reveal: "szlak", scores: "szlak", brief: "szlak", result: "szlak", end: "szlak",
  question: "namysl", challenge: "wyzwanie", finalBrief: "wspinaczka", finalTricks: "wspinaczka", climb: "wspinaczka",
};

// Krótkie dźwięki: [przesunięcie w sekundach, nuta od D]. Grane dzwonkami na tle muzyki.
const JINGLES = {
  voted: [[0, 7], [0.12, 12]],
  reveal: [[0, 0], [0.1, 4], [0.2, 7], [0.32, 12]],
  challenge: [[0, 12], [0.14, 12], [0.28, 19]],
  result: [[0, 4], [0.12, 7], [0.24, 12]],
  climb: [[0, 0], [0.1, 4], [0.2, 7], [0.32, 12]],
  end: [[0, 0], [0.16, 4], [0.32, 7], [0.48, 12], [0.8, 7], [0.96, 12], [0.96, 16], [0.96, 19]],
};

// Liczy pętlę utworu. Eksportowane, żeby dało się ją sprawdzić bez głośników.
export async function compose(id) {
  const track = TRACKS[id];
  const beat = 60 / track.bpm;
  const bar = beat * 4;
  const mix = new Float32Array(Math.round(BARS * bar * RATE));
  for (let n = 0; n < BARS; n++) {
    const ctx = new OfflineAudioContext(1, Math.ceil((bar + TAIL) * RATE), RATE);
    track.play(makeBand(ctx), { beat, chord: track.chords[n], line: track.line?.[n] });
    const rendered = (await ctx.startRendering()).getChannelData(0);
    // Wybrzmienie ostatniego taktu trafia na początek utworu, więc pętli nie słychać.
    const offset = Math.round(n * bar * RATE);
    for (let i = 0; i < rendered.length; i++) mix[(offset + i) % mix.length] += rendered[i];
  }
  let sum = 0;
  for (const x of mix) sum += x * x;
  const gain = track.loudness / Math.sqrt(sum / mix.length);
  const buffer = new AudioBuffer({ length: mix.length, sampleRate: RATE });
  buffer.copyToChannel(mix.map((x) => Math.tanh(x * gain)), 0);
  return buffer;
}
export const TRACK_IDS = Object.keys(TRACKS);

// ---------- Odtwarzanie ----------

let audio = null;
let master = null;
let on = true;
try {
  on = localStorage.getItem(KEY) !== "0";
} catch {
  // Bez pamięci muzyka jest włączona.
}
const ready = {};     // utwór -> obietnica z pętlą
const position = {};  // utwór -> miejsce, w którym ucichł, żeby nie zaczynał ciągle od początku
let playing = null;   // { id, source, fade, since, from }
let wanted = null;
let lastStage = null;
let lastTick = null;
let onChange = () => {};

function open() {
  if (audio) return;
  audio = new AudioContext();
  master = audio.createGain();
  master.gain.value = on ? 1 : 0;
  master.connect(audio.destination);
  audio.addEventListener("statechange", () => onChange());
  prepareAll();
}

function silence() {
  if (!playing) return;
  const { id, source, fade, since, from } = playing;
  playing = null;
  position[id] = (from + audio.currentTime - since) % source.buffer.duration;
  fade.gain.setTargetAtTime(0, audio.currentTime, 0.12);
  source.stop(audio.currentTime + 0.7);
}

async function play(id) {
  if (wanted === id) return;
  wanted = id;
  silence();
  if (!id) return;
  try {
    const buffer = await (ready[id] ??= compose(id));
    // W czasie liczenia mógł się zmienić etap.
    if (wanted !== id || playing) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const fade = audio.createGain();
    fade.gain.setValueAtTime(0, audio.currentTime);
    fade.gain.linearRampToValueAtTime(1, audio.currentTime + 0.4);
    source.connect(fade).connect(master);
    const from = position[id] ?? 0;
    source.start(0, from);
    playing = { id, source, fade, since: audio.currentTime, from };
  } catch {
    wanted = null; // bez muzyki gra działa dalej
  }
}

// Utwory liczą się z wyprzedzeniem, jeden po drugim, żeby zmiana etapu nie czekała na wolny telewizor.
async function prepareAll() {
  for (const id of TRACK_IDS) await (ready[id] ??= compose(id)).catch(() => {});
}

function jingle(notes, delay = 0) {
  if (!on || audio?.state !== "running") return;
  const band = makeBand(audio, master);
  for (const [at, note] of notes) band.bell(ROOT + 12 + note, audio.currentTime + 0.03 + delay + at, 0.16, 0.9);
}

export const MUSIC = {
  follow(state) {
    try {
      open();
    } catch {
      return; // przeglądarka bez Web Audio
    }
    const paused = Boolean(state.clock?.paused);
    play(paused ? null : SCENES[state.phase]);
    // Dźwięk przejścia tylko raz na etap i nie po odświeżeniu strony.
    if (lastStage !== null && lastStage !== state.stage && JINGLES[state.phase]) jingle(JINGLES[state.phase]);
    lastStage = state.stage;
  },
  tick(seconds) {
    if (seconds === lastTick) return;
    lastTick = seconds;
    if (seconds >= 1 && seconds <= 5 && on && audio?.state === "running") {
      makeBand(audio, master).pluck(ROOT + (seconds === 1 ? 24 : 19), audio.currentTime + 0.01, { gain: 0.16, decay: 0.09 });
    }
  },
  stop() {
    lastStage = null;
    if (audio) play(null);
  },
  // Przeglądarka pozwala na dźwięk dopiero po pierwszym dotknięciu strony, np. po jej odświeżeniu.
  unlock() {
    setSession(on ? "playback" : "auto");
    try {
      open();
    } catch {
      return; // przeglądarka bez Web Audio
    }
    wake(audio);
  },
  toggle() {
    // Gdy dźwięk stoi, przycisk „Włącz dźwięk” tylko go przywraca.
    on = audio && audio.state !== "running" ? true : !on;
    this.unlock();
    if (master) master.gain.setTargetAtTime(on ? 1 : 0, audio.currentTime, 0.05);
    try {
      localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      // Ustawienie zostaje do zamknięcia strony.
    }
    onChange();
  },
  get label() {
    if (!on) return "Włącz muzykę";
    return audio?.state === "running" ? "Wycisz muzykę" : "Włącz dźwięk";
  },
  // Do testów: co gra i czy przeglądarka pozwoliła na dźwięk.
  get now() {
    return { on, id: playing?.id ?? null, state: audio?.state ?? null, output: master, audio };
  },
  set onChange(handler) {
    onChange = handler;
  },
};
