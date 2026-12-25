// Muzyka do Para Rira Raj: zagłusza rozmowę w słuchawkach zgadującego.
// Utwory powstają na urządzeniu (Web Audio), bez plików dźwiękowych, więc działają offline
// i nie korzystają z cudzych nagrań. Każda tura dostaje nową melodię w wybranym stylu.
//
// Utwór to osiem taktów policzonych z góry (OfflineAudioContext) i odtwarzanych w pętli.
// Dzięki temu nic nie rwie, gdy telefon jest zajęty rysowaniem ekranu. Każdy takt liczymy
// osobno, bo jeden długi utwór z tysiącami dźwięków trwa na telefonie kilka razy dłużej.

const RATE = 44100;
const BARS = 8;
const TAIL = 0.8;      // sekundy na wybrzmienie taktu, nakładane na początek następnego
const LOUDNESS = 0.32; // średnia głośność (RMS), wspólna dla wszystkich stylów

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const frequency = (note) => 440 * 2 ** ((note - 69) / 12);

// ---------- Instrumenty ----------

let noise = null;
function noiseBuffer() {
  if (!noise) {
    noise = new AudioBuffer({ length: RATE * 2, sampleRate: RATE });
    noise.copyToChannel(Float32Array.from({ length: RATE * 2 }, () => Math.random() * 2 - 1), 0);
  }
  return noise;
}

function makeBand(ctx) {
  const out = ctx.destination;
  const drive = ctx.createWaveShaper();
  drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 9));
  const cabinet = ctx.createBiquadFilter();
  cabinet.type = "lowpass";
  cabinet.frequency.value = 4200;
  const guitarOut = ctx.createGain();
  guitarOut.gain.value = 0.3;
  drive.connect(cabinet).connect(guitarOut).connect(out);

  function envelope(at, length, gain, target) {
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(gain, at + 0.006);
    amp.gain.setTargetAtTime(0, at + length, 0.025);
    amp.connect(target);
    return amp;
  }

  function tone(note, at, length, { type = "sawtooth", gain = 0.2, cutoff = 0, q = 1, detune = 0, target = out } = {}) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency(note);
    osc.detune.value = detune;
    const amp = envelope(at, length, gain, target);
    if (cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = q;
      filter.frequency.setValueAtTime(cutoff, at);
      filter.frequency.exponentialRampToValueAtTime(cutoff * 0.35, at + length);
      osc.connect(filter).connect(amp);
    } else {
      osc.connect(amp);
    }
    osc.start(at);
    osc.stop(at + length + 0.2);
  }

  function hiss(at, length, gain, type, cutoff, q = 0.8) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = cutoff;
    filter.Q.value = q;
    source.connect(filter).connect(envelope(at, length, gain, out));
    source.start(at, Math.random());
    source.stop(at + length + 0.2);
  }

  return {
    tone,
    guitar: (note, at, length, gain = 0.4) => {
      for (const part of [note, note + 7, note + 12]) tone(part, at, length, { gain: gain / 3, target: drive });
    },
    kick(at, gain = 0.9) {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(150, at);
      osc.frequency.exponentialRampToValueAtTime(45, at + 0.12);
      osc.connect(envelope(at, 0.13, gain, out));
      osc.start(at);
      osc.stop(at + 0.35);
    },
    snare(at, gain = 0.5) {
      hiss(at, 0.09, gain, "highpass", 1200);
      tone(55, at, 0.05, { type: "triangle", gain: gain * 0.7 });
    },
    clap: (at, gain = 0.6) => [0, 0.012, 0.024].forEach((d) => hiss(at + d, 0.06, gain, "bandpass", 1600)),
    hat: (at, gain = 0.2, length = 0.03) => hiss(at, length, gain, "highpass", 6500),
    // Gwar tłumu w paśmie mowy: wypełnia przerwy między dźwiękami, żeby nie przebijał się głos.
    crowd: (length, gain) => {
      hiss(0, length, gain, "bandpass", 700, 0.6);
      hiss(0, length, gain, "bandpass", 2000, 0.6);
    },
  };
}

// ---------- Style ----------
// Każdy styl gra jeden takt (4 ćwierćnuty). b: { at, beat, chord, line, bar },
// gdzie chord to nuty akordu, a line to 8 ósemek melodii (null oznacza pauzę).

const eighths = [0, 1, 2, 3, 4, 5, 6, 7];
const sixteenths = [...Array(16).keys()];
const major = (root) => [root, root + 4, root + 7];
const minor = (root) => [root, root + 3, root + 7];

const STYLES = {
  // Weselna polka: bas i akord na zmianę, akordeon na wierzchu.
  wesele: {
    bpm: 136,
    scale: [0, 2, 4, 7, 9],
    songs: [
      [major(0), major(0), major(7), major(7), major(7), major(7), major(0), major(0)],
      [major(0), major(5), major(7), major(0), major(0), major(5), major(7), major(0)],
      [major(0), minor(9), major(5), major(7), major(0), minor(9), major(7), major(0)],
    ],
    crowd: 0.16,
    play(band, { at, beat, root, chord, line }) {
      for (const i of [0, 1, 2, 3]) {
        const t = at + i * beat;
        band.kick(t, 0.7);
        band.tone(root - 24 + chord[i % 2 ? 2 : 0], t, beat * 0.4, { gain: 0.5, cutoff: 900 });
        band.snare(t + beat / 2, 0.35);
        for (const n of chord) band.tone(root + n, t + beat / 2, beat * 0.3, { type: "square", gain: 0.13 });
      }
      eighths.forEach((i) => {
        if (line[i] === null) return;
        const t = at + (i * beat) / 2;
        for (const detune of [-14, 0, 14]) band.tone(root + 12 + line[i], t, beat * 0.42, { gain: 0.17, detune });
        band.tone(root + line[i], t, beat * 0.42, { type: "square", gain: 0.1 });
      });
    },
  },
  // Disco: stopa na każdą ćwierćnutę, bas skacze o oktawę.
  disco: {
    bpm: 122,
    scale: [0, 3, 5, 7, 10],
    songs: [
      [minor(0), minor(0), major(8), major(8), major(3), major(3), major(10), major(10)],
      [minor(0), major(10), major(8), major(10), minor(0), major(10), major(8), major(10)],
      [minor(0), minor(5), major(10), major(3), major(8), minor(5), major(7), major(7)],
    ],
    crowd: 0.14,
    play(band, { at, beat, root, chord, line }) {
      for (const i of [0, 1, 2, 3]) {
        band.kick(at + i * beat);
        if (i % 2) band.clap(at + i * beat);
        band.hat(at + (i + 0.5) * beat, 0.35, 0.09);
      }
      eighths.forEach((i) => {
        const t = at + (i * beat) / 2;
        band.tone(root - 24 + chord[0] + (i % 2 ? 12 : 0), t, beat * 0.35, { gain: 0.45, cutoff: 1400, q: 4 });
        if (line[i] !== null) band.tone(root + 12 + line[i], t, beat * 0.4, { type: "square", gain: 0.2, cutoff: 5000 });
      });
      for (const s of [0, 3, 6, 8, 11, 14]) {
        for (const n of chord) band.tone(root + n, at + (s * beat) / 4, beat * 0.3, { gain: 0.13, detune: 8 });
      }
    },
  },
  // Rock: przesterowane gitary przez cały czas, najgęstsza ściana dźwięku.
  rock: {
    bpm: 148,
    scale: [0, 3, 5, 7, 10],
    songs: [
      [minor(0), minor(0), major(8), major(10), minor(0), minor(0), major(8), major(10)],
      [minor(0), major(3), major(10), minor(5), minor(0), major(3), major(10), major(10)],
      [minor(0), minor(0), minor(5), minor(5), major(8), major(10), minor(0), minor(0)],
    ],
    crowd: 0.1,
    play(band, { at, beat, root, chord, line, bar }) {
      if (bar % 4 === 0) band.hat(at, 0.5, 0.6);
      for (const i of [0, 1, 2, 3]) {
        if (i % 2) band.snare(at + i * beat, 0.8);
        else band.kick(at + i * beat);
      }
      band.kick(at + beat * 2.5, 0.7);
      eighths.forEach((i) => {
        const t = at + (i * beat) / 2;
        band.hat(t, 0.25, 0.04);
        band.guitar(root - 12 + chord[0], t, beat * 0.46);
        band.tone(root - 24 + chord[0], t, beat * 0.4, { gain: 0.35, cutoff: 700 });
        if (line[i] !== null) band.tone(root + 12 + line[i], t, beat * 0.46, { gain: 0.22, cutoff: 6000, q: 3 });
      });
    },
  },
  // Techno: szesnastki na basie i talerzach.
  techno: {
    bpm: 134,
    scale: [0, 3, 5, 7, 10],
    songs: [
      [minor(0), minor(0), minor(0), minor(0), minor(3), minor(3), minor(0), minor(0)],
      [minor(0), minor(0), major(8), major(8), minor(0), minor(0), major(10), major(10)],
    ],
    crowd: 0.16,
    play(band, { at, beat, root, chord, line }) {
      for (const i of [0, 1, 2, 3]) {
        band.kick(at + i * beat, 1);
        if (i % 2) band.clap(at + i * beat, 0.5);
      }
      sixteenths.forEach((s) => {
        const t = at + (s * beat) / 4;
        band.hat(t, s % 4 === 2 ? 0.4 : 0.18, s % 4 === 2 ? 0.08 : 0.03);
        const step = line[(s * 3) % 8] ?? 0;
        band.tone(root - 12 + step, t, beat * 0.2, { gain: 0.32, cutoff: 2600, q: 9 });
      });
      for (const s of [0, 3, 6, 10, 12]) {
        for (const n of chord) band.tone(root + 12 + n, at + (s * beat) / 4, beat * 0.22, { gain: 0.14, detune: -8 });
      }
    },
  },
};

// Melodia: kilka losowych motywów w układzie A B A C A B A D, żeby wpadała w ucho.
function makeMelody(scale) {
  let step = 2 + Math.floor(Math.random() * 3);
  const motif = () =>
    eighths.map((i) => {
      step = Math.min(8, Math.max(0, step + pick([-2, -1, -1, 0, 1, 1, 2])));
      if (i % 2 && Math.random() < 0.2) return null;
      return scale[step % scale.length] + 12 * Math.floor(step / scale.length);
    });
  const [a, b, c, d] = [motif(), motif(), motif(), motif()];
  return [a, b, a, c, a, b, a, d];
}

async function compose(styleId) {
  const style = STYLES[styleId];
  const beat = 60 / style.bpm;
  const barLength = beat * 4;
  const root = 57 + Math.floor(Math.random() * 6);
  const song = pick(style.songs);
  const melody = makeMelody(style.scale);
  const mix = new Float32Array(Math.round(BARS * barLength * RATE));

  for (let bar = 0; bar < BARS; bar++) {
    const ctx = new OfflineAudioContext(1, Math.ceil((barLength + TAIL) * RATE), RATE);
    const band = makeBand(ctx);
    style.play(band, { at: 0, beat, root, bar, chord: song[bar], line: melody[bar] });
    band.crowd(barLength, style.crowd);
    const rendered = (await ctx.startRendering()).getChannelData(0);
    // Wybrzmienie ostatniego taktu trafia na początek utworu, więc pętli nie słychać.
    const offset = Math.round(bar * barLength * RATE);
    for (let i = 0; i < rendered.length; i++) mix[(offset + i) % mix.length] += rendered[i];
  }

  let sum = 0;
  for (const x of mix) sum += x * x;
  const gain = LOUDNESS / Math.sqrt(sum / mix.length);
  const buffer = new AudioBuffer({ length: mix.length, sampleRate: RATE });
  buffer.copyToChannel(mix.map((x) => Math.tanh(x * gain)), 0);
  return buffer;
}

// ---------- Odtwarzanie ----------

const RANDOM = "losowa";
const SILENT = "wlasna";

let audio = null;
let piece = null;   // { id, track } ostatnio przygotowany utwór
let playing = null; // { id, source, fade }

function openAudio() {
  if (!audio) {
    // iPhone: „playback” gra także przy włączonym trybie cichym.
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    audio = new AudioContext();
    // Po odświeżeniu strony przeglądarka czeka z dźwiękiem na pierwsze dotknięcie ekranu.
    document.addEventListener("pointerdown", () => playing && audio.resume());
  }
  audio.resume();
}

function prepare(track, key) {
  const id = `${track}:${key}`;
  if (piece?.id !== id) piece = { id, track: compose(track === RANDOM ? pick(Object.keys(STYLES)) : track) };
  return piece;
}

async function play(track, key) {
  if (track === SILENT) return;
  const { id, track: composing } = prepare(track, key);
  if (playing?.id === id) return;
  stop();
  const current = (playing = { id, source: null, fade: null });
  try {
    openAudio();
    const buffer = await composing;
    if (playing !== current) return;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const fade = audio.createGain();
    fade.gain.setValueAtTime(0, audio.currentTime);
    fade.gain.linearRampToValueAtTime(1, audio.currentTime + 0.25);
    source.connect(fade).connect(audio.destination);
    source.start();
    Object.assign(current, { source, fade });
  } catch {
    // Bez muzyki gra działa dalej: można ją puścić z innego urządzenia.
    if (playing === current) playing = null;
  }
}

function stop() {
  const old = playing;
  playing = null;
  if (!old?.source) return;
  old.fade.gain.cancelScheduledValues(audio.currentTime);
  old.fade.gain.setTargetAtTime(0, audio.currentTime, 0.02);
  old.source.stop(audio.currentTime + 0.15);
}

export const MUSIC = {
  tracks: [
    { id: RANDOM, name: "Losowa" },
    { id: "wesele", name: "Weselna" },
    { id: "disco", name: "Disco" },
    { id: "rock", name: "Rock" },
    { id: "techno", name: "Techno" },
    { id: SILENT, name: "Własna, z innego telefonu" },
  ],
  silent: SILENT,
  prepare,
  play,
  stop,
};
