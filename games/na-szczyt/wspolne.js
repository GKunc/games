// Drobiazgi wspólne dla ekranu i telefonów.

import { SCHEDULE } from "./zasady.js";

export const LETTERS = ["A", "B", "C", "D"];

export function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

export function plural(n, one, few, many) {
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

export const fmt = (n) => n.toLocaleString("pl-PL");
export const pts = (n) => `${fmt(n)} ${plural(n, "punkt", "punkty", "punktów")}`;
export const steps = (n) => `${n} ${plural(n, "stopień", "stopnie", "stopni")}`;

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Powtarzalne losowanie: przeszkody wyglądają tak samo po odświeżeniu strony.
export function seeded(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Odpowiedzi i kategorie są oznaczone jak szlaki: kolorowy pasek między dwoma białymi.
export const mark = (n, letter = "") => `<span class="mark mark-${n}" aria-hidden="true">${letter}</span>`;

// Osoba: kolorowe kółko z dwiema pierwszymi literami imienia.
export const initials = (name) => {
  const [a = "?", b = ""] = [...name.replace(/\s/g, "")];
  return a.toLocaleUpperCase("pl") + b.toLocaleLowerCase("pl");
};
export const badge = (p) => `<span class="badge c${p?.color ?? 0}" aria-hidden="true">${escape(initials(p?.name ?? "?"))}</span>`;

const ICONS = {
  lod: '<path d="M16 3v26M5 9.5l22 13M27 9.5l-22 13M16 8l-3-3M16 8l3-3M16 24l-3 3M16 24l3 3M9 12l-4 1M9 12l-1-4M23 20l4-1M23 20l1 4M23 12l1-4M23 12l4 1M9 20l-4-1M9 20l-1 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  bloto: '<path d="M4 17c0-4 3-5 5-5 0-4 3-7 7-7 3 0 5 2 6 5 4 0 6 3 6 6 0 4-3 5-5 5v5a2 2 0 0 1-4 0v-4h-3v2a2 2 0 0 1-4 0v-2H9c-3 0-5-2-5-5z" fill="currentColor"/>',
  korniki: '<ellipse cx="17" cy="16" rx="9" ry="6" fill="currentColor"/><circle cx="6.5" cy="16" r="4" fill="currentColor"/><path d="M12 11l-3-5M17 10V5M22 11l3-5M12 21l-3 5M17 22v5M22 21l3 5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  lawina: '<circle cx="19" cy="20" r="9" fill="currentColor"/><circle cx="8" cy="12" r="4" fill="currentColor"/><circle cx="17" cy="6" r="3" fill="currentColor"/><path d="M3 28h26" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  duet: '<rect x="4" y="8" width="13" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="14" y="5" width="13" height="17" rx="2.5" fill="currentColor"/>',
  echo: '<path d="M7 11v10M7 12l6-5v18l-6-5M18 12c2 2 2 6 0 8M22 8.5c4 4 4 11 0 15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
};
export const icon = (k) => `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${ICONS[k]}</svg>`;

// Szlak przez 12 rund: kropka to pytanie, romb wyzwanie, szczyt finał.
export function trail(round) {
  const names = { q: "pytanie", w: "wyzwanie", f: "finał" };
  const shape = { q: '<circle cx="12" cy="12" r="6"/>', w: '<path d="M12 3l9 9-9 9-9-9z"/>', f: '<path d="M1 21L12 3l11 18z"/>' };
  const label = round >= 0 ? `Runda ${round + 1} z ${SCHEDULE.length}, ${names[SCHEDULE[round]]}` : "Plan partii";
  return `<div class="trail" role="img" aria-label="${label}">${SCHEDULE.map(
    (kind, n) => `<svg viewBox="0 0 24 24" class="${n < round ? "is-past" : n === round ? "is-now" : ""}">${shape[kind]}</svg>`,
  ).join("")}</div>`;
}

export const timer = () =>
  '<div class="timer" role="timer" aria-label="Pozostały czas"><div class="timer-track"><div class="timer-fill"></div></div><span class="timer-num"></span></div>';
