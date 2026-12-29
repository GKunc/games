// Klawiatura, dotyk i pady. Każdy gracz ma maskę bitów z KEY (silnik.js), którą walka czyta co krok.

import { KEY } from "./silnik.js";

const ARROWS = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
const WASD = { KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down" };
const RIGHT_HAND = { KeyU: "LP", KeyI: "PP", KeyJ: "LN", KeyK: "PN", KeyO: "rzut", KeyL: "furia" };
const LEFT_HAND = { KeyF: "LP", KeyG: "PP", KeyV: "LN", KeyB: "PN", KeyH: "rzut", KeyN: "furia" };
const NUMPAD = { Numpad4: "LP", Numpad5: "PP", Numpad1: "LN", Numpad2: "PN", Numpad6: "rzut", Numpad3: "furia" };

const SOLO = [{ ...ARROWS, ...WASD, ...RIGHT_HAND, ...LEFT_HAND, ...NUMPAD }, {}];
const DUO = [{ ...WASD, ...LEFT_HAND }, { ...ARROWS, ...RIGHT_HAND, ...NUMPAD }];

// Pad w układzie standardowym: krzyżak i lewa gałka, cztery przyciski jak na liście ciosów.
const PAD = { 2: "LP", 3: "PP", 0: "LN", 1: "PN", 4: "rzut", 5: "rzut", 6: "furia", 7: "furia", 12: "up", 13: "down", 14: "left", 15: "right" };
const PAD_START = 9;

const players = [0, 1].map(() => ({ keys: new Set(), touch: 0, pad: 0, tapped: 0 }));
let duo = false;
let startHeld = false;

export function setDuo(on) {
  duo = on;
  releaseAll();
}

export function releaseAll() {
  for (const p of players) {
    p.keys.clear();
    p.touch = p.pad = p.tapped = 0;
  }
}

const keysMask = (p) => [...p.keys].reduce((mask, name) => mask | KEY[name.split(":")[1]], 0);

// Maska na ten krok. Dotknięcie krótsze niż klatka też się liczy.
export function takeMask(i) {
  const p = players[i];
  const mask = keysMask(p) | p.touch | p.pad | p.tapped;
  p.tapped = 0;
  return mask;
}

// true, jeśli klawisz należy do walki.
export function keyDown(event) {
  const maps = duo ? DUO : SOLO;
  let used = false;
  maps.forEach((map, i) => {
    const name = map[event.code];
    if (!name) return;
    used = true;
    if (event.repeat) return;
    players[i].keys.add(`${event.code}:${name}`);
    players[i].tapped |= KEY[name];
  });
  return used;
}

export function keyUp(event) {
  for (const p of players) for (const held of [...p.keys]) if (held.startsWith(`${event.code}:`)) p.keys.delete(held);
}

// Pady odpytuje się co klatkę. Zwraca true w chwili wciśnięcia Start.
export function readPads() {
  const pads = [...(navigator.getGamepads?.() ?? [])].filter((pad) => pad?.connected);
  let start = false;
  players.forEach((p, i) => {
    let mask = 0;
    // Samemu gra każdy podłączony pad, we dwoje każdy ma swój.
    for (const pad of duo ? pads.slice(i, i + 1) : i === 0 ? pads : []) {
      for (const [index, name] of Object.entries(PAD)) if (pad.buttons[index]?.pressed) mask |= KEY[name];
      const [x = 0, y = 0] = pad.axes;
      if (x < -0.5) mask |= KEY.left;
      if (x > 0.5) mask |= KEY.right;
      if (y < -0.6) mask |= KEY.up;
      if (y > 0.6) mask |= KEY.down;
      if (pad.buttons[PAD_START]?.pressed) start = true;
    }
    p.pad = mask;
  });
  const fresh = start && !startHeld;
  startHeld = start;
  return fresh;
}

// ---------- Przyciski na ekranie ----------

const FIST = '<path d="M5 9.5c0-1.2.9-2 2-2s1.7.5 2 1.1c.2-1 1-1.6 2-1.6s1.8.6 2 1.5c.3-.7 1-1.1 1.8-1.1 1.2 0 2.2.9 2.2 2.2v4.9c0 2.6-1.9 4.5-4.5 4.5h-3C6.8 19 5 17.2 5 14.5z"/><path d="M5.5 12.5h5.5c1 0 1.6.7 1.6 1.5s-.6 1.5-1.6 1.5H9" fill="none"/>';
const BOOT = '<path d="M8 4h6v7c1.6 1.7 4.5 1.8 5.5 3.4.4.7.5 2 .5 3.6H8c-.6-4-.6-9 0-14z"/><path d="M8 15.5h11.5" fill="none"/>';
const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" stroke="var(--edge)" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${paths}</svg>`;

const BUTTONS = [
  ["rzut", "Rzut", ""],
  ["furia", "Furia", ""],
  ["LP", "Lewa pięść", icon(FIST)],
  ["PP", "Prawa pięść", icon(FIST)],
  ["LN", "Lewa noga", icon(BOOT)],
  ["PN", "Prawa noga", icon(BOOT)],
];

export const padHtml = (player) => `
  <div class="pad" data-player="${player}">
    <div class="stick" role="group" aria-label="Ruch"><i></i><i></i><i></i><i></i><b></b></div>
    <div class="hits">${BUTTONS.map(([key, label, svg]) => `<button type="button" class="hit hit-${key}" data-key="${key}" aria-label="${label}">${svg}<span>${svg ? key : label}</span></button>`).join("")}</div>
  </div>`;

export function bindPads(root) {
  for (const pad of root.querySelectorAll(".pad")) {
    const p = players[Number(pad.dataset.player)];
    const stick = pad.querySelector(".stick");
    const knob = stick.querySelector("b");
    let finger = null;
    let dirs = 0;

    const aim = (event) => {
      const box = stick.getBoundingClientRect();
      const x = (event.clientX - box.left - box.width / 2) / (box.width / 2);
      const y = (event.clientY - box.top - box.height / 2) / (box.height / 2);
      const far = Math.hypot(x, y);
      let next = 0;
      if (far > 0.2) {
        // Osiem kierunków; skosy trochę węższe, żeby marsz nie zamieniał się w kucanie.
        const ax = Math.abs(x) / far;
        const ay = Math.abs(y) / far;
        if (ax > 0.46) next |= x < 0 ? KEY.left : KEY.right;
        if (ay > 0.52) next |= y < 0 ? KEY.up : KEY.down;
      }
      const k = Math.min(1, 0.62 / (far || 1));
      knob.style.transform = `translate(${x * k * 100}%, ${y * k * 100}%)`;
      p.touch = (p.touch & ~dirs) | next;
      p.tapped |= next & ~dirs;
      dirs = next;
    };
    const letGo = (event) => {
      if (event.pointerId !== finger) return;
      finger = null;
      p.touch &= ~dirs;
      dirs = 0;
      knob.style.transform = "";
    };
    stick.addEventListener("pointerdown", (event) => {
      if (finger !== null) return;
      event.preventDefault();
      finger = event.pointerId;
      stick.setPointerCapture(finger);
      aim(event);
    });
    stick.addEventListener("pointermove", (event) => event.pointerId === finger && aim(event));
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) stick.addEventListener(type, letGo);

    for (const button of pad.querySelectorAll("[data-key]")) {
      const bit = KEY[button.dataset.key];
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        p.touch |= bit;
        p.tapped |= bit;
        button.classList.add("is-down");
      });
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        button.addEventListener(type, () => {
          p.touch &= ~bit;
          button.classList.remove("is-down");
        });
      }
    }
    pad.addEventListener("contextmenu", (event) => event.preventDefault());
  }
}
