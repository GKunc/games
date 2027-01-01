// Dźwięki bomby zrobione w Web Audio, bez plików. Gra je tylko telefon sapera.

import { readJson, writeJson } from "../../assets/js/room-game.js";

const MUTE_KEY = "rozbrajanie:cisza";
let context = null;
let muted = Boolean(readJson(localStorage, MUTE_KEY));

export const isMuted = () => muted;

export function toggleMuted() {
  muted = !muted;
  writeJson(localStorage, MUTE_KEY, muted);
}

// Przeglądarka pozwala grać dopiero po dotknięciu ekranu.
export function unlockSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  context ??= new Audio();
  if (context.state === "suspended") context.resume().catch(() => {});
}

function tone(from, to, seconds, type, volume, delay = 0) {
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

function noise(seconds, cutoff, volume) {
  const at = context.currentTime;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, at);
  filter.frequency.exponentialRampToValueAtTime(60, at + seconds);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
}

const LAMP_TONES = [330, 415, 494, 622];
const SOUNDS = {
  tick: (odd) => tone(odd ? 1050 : 900, 700, 0.04, "square", 0.05),
  click: () => tone(500, 300, 0.03, "square", 0.04),
  lamp: (i) => tone(LAMP_TONES[i], LAMP_TONES[i], 0.22, "triangle", 0.15),
  good: () => [523, 784].forEach((f, i) => tone(f, f, 0.14, "triangle", 0.16, i * 0.1)),
  bad: () => tone(170, 90, 0.45, "sawtooth", 0.2),
  boom: () => {
    noise(1.8, 1600, 0.6);
    tone(110, 28, 1.2, "sine", 0.5);
  },
  won: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.24, "triangle", 0.18, i * 0.13)),
};

export function play(name, value) {
  if (!muted && context?.state === "running") SOUNDS[name](value);
}
