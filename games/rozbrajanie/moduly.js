// Moduły na bombie, czyli to, co widzi i czego dotyka saper. Każdy moduł ma markup(moduł) i update(element, ...),
// a dotknięcia trafiają do send(akcja). Bez zasad: o tym, co jest dobrze, decyduje zasady.js.

import { KOLORY, LIGHTS, LIGHT_COLORS, WHEEL_SIZE } from "./bomba.js";
import { MODULE_NAMES, lightShape } from "./instrukcja.js";
import { znak } from "./znaki.js";

const HOLD_AFTER = 400;      // po tylu ms trzymania zapala się pasek
const FLASH_STEP = 750;
const FLASH_ON = 430;
const FLASH_PAUSE = 1500;
const FLASH_IDLE = 3500;     // tyle po ostatnim naciśnięciu pokaz rusza od nowa

// ---------- Kable ----------

// Kabel rysuje się dwa razy: ciemny obrys i na nim kolor ze wzorem. Przecięty ma przerwę w środku.
const WHOLE = "M4 22C60 8 110 36 160 22S260 8 316 22";
const CUT = "M4 22C50 8 90 30 132 34M188 34C230 30 270 8 316 22";

const wire = (color, i) => `
  <button type="button" class="rb-wire is-${color}" data-wire="${i}" aria-label="Kabel ${i + 1}: ${KOLORY[color].name}. Przetnij.">
    <span class="rb-wire-no">${i + 1}</span>
    <svg viewBox="0 0 320 44" preserveAspectRatio="none" aria-hidden="true"><path class="edge" d="${WHOLE}"/><path class="body" d="${WHOLE}"/><path class="pattern" d="${WHOLE}"/></svg>
    <span class="rb-wire-name">${KOLORY[color].name}</span>
  </button>`;

const kable = {
  markup: (module) => `<div class="rb-wires">${module.wires.map(wire).join("")}</div>`,
  bind(root, module, { send }) {
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-wire]");
      if (button) send({ t: "cut", i: Number(button.dataset.wire) });
    });
  },
  update(root, module, { progress, off }) {
    root.querySelectorAll(".rb-wire").forEach((button, i) => {
      const cut = Boolean(progress & (1 << i));
      button.disabled = off || cut;
      if (cut && !button.classList.contains("is-cut")) {
        button.classList.add("is-cut");
        button.querySelectorAll("path").forEach((path) => path.setAttribute("d", CUT));
      }
    });
  },
};

// ---------- Przycisk ----------

const przycisk = {
  markup: (module) => `
    <div class="rb-button-row">
      <button type="button" class="rb-button is-${module.color}">${module.word}</button>
      <div class="rb-strip" role="status"><span></span></div>
    </div>
    <p class="rb-hint">Kolor przycisku: ${KOLORY[module.color].name}. Trzymanie zapala pasek.</p>`,
  bind(root, module, { send, digit, buzz }) {
    const button = root.querySelector(".rb-button");
    const strip = root.querySelector(".rb-strip");
    let held = null; // { timer, lit }
    const drop = () => {
      clearTimeout(held?.timer);
      held = null;
      button.classList.remove("is-down");
      strip.className = "rb-strip";
      strip.firstElementChild.textContent = "";
    };
    const press = () => {
      if (held || button.disabled) return;
      const mine = { lit: false };
      mine.timer = setTimeout(() => {
        mine.lit = true;
        strip.className = `rb-strip is-lit is-${module.strip}`;
        strip.firstElementChild.textContent = KOLORY[module.strip].name;
        buzz();
      }, HOLD_AFTER);
      held = mine;
      button.classList.add("is-down");
    };
    const release = () => {
      if (!held) return;
      // Liczy się cyfra, którą widać na ekranie sapera, a nie chwila dotarcia wiadomości.
      const action = { t: "button", hold: held.lit, digit: digit() };
      drop();
      if (!button.disabled) send(action);
    };
    button.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      button.setPointerCapture(event.pointerId);
      press();
    });
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", drop); // np. przychodzące połączenie: to nie jest ruch
    button.addEventListener("contextmenu", (event) => event.preventDefault());
    button.addEventListener("keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat) press();
    });
    button.addEventListener("keyup", (event) => (event.key === " " || event.key === "Enter") && release());
    button.addEventListener("blur", drop);
  },
  update(root, module, { off }) {
    root.querySelector(".rb-button").disabled = off;
  },
};

// ---------- Symbole ----------

const symbole = {
  markup: (module) => `
    <div class="rb-symbols">
      ${module.symbols.map((symbol, i) => `<button type="button" class="rb-symbol" data-symbol="${i}" aria-label="Znak ${i + 1}">${znak(symbol)}</button>`).join("")}
    </div>
    <p class="rb-hint">Naciskaj w kolejności, którą poda centrala.</p>`,
  bind(root, module, { send }) {
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-symbol]");
      if (button) send({ t: "symbol", i: Number(button.dataset.symbol) });
    });
  },
  update(root, module, { progress, off }) {
    root.querySelectorAll(".rb-symbol").forEach((button, i) => {
      const done = module.solution.indexOf(module.symbols[i]) < progress;
      button.disabled = off || done;
      button.classList.toggle("is-done", done);
    });
  },
};

// ---------- Światła ----------

const swiatla = {
  markup: (module) => `
    <div class="rb-lights">
      ${LIGHT_COLORS.map((color) => `<button type="button" class="rb-light" data-light="${color}" aria-label="${LIGHTS[color].name}">${lightShape(color)}<span>${LIGHTS[color].name.split(" ")[0]}</span></button>`).join("")}
    </div>
    <p class="rb-hint"><span class="rb-stage"></span> <span class="rb-dots" aria-hidden="true"></span></p>`,
  bind(root, module, { send, tone }) {
    const lamps = Object.fromEntries(LIGHT_COLORS.map((color) => [color, root.querySelector(`[data-light="${color}"]`)]));
    root.show = { from: Date.now(), length: 1, on: null };
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-light]");
      if (!button) return;
      const { light } = button.dataset;
      root.show.from = Date.now() + FLASH_IDLE;
      root.flash(null);
      button.classList.add("is-lit");
      setTimeout(() => root.show.on !== light && button.classList.remove("is-lit"), 200);
      tone(LIGHT_COLORS.indexOf(light));
      send({ t: "light", color: light });
    });
    root.flash = (color) => {
      if (root.show.on === color) return;
      if (root.show.on) lamps[root.show.on].classList.remove("is-lit");
      if (color) lamps[color].classList.add("is-lit");
      root.show.on = color;
    };
  },
  update(root, module, { progress, off, solved }) {
    const stage = Math.floor(progress / 10);
    root.querySelectorAll(".rb-light").forEach((button) => (button.disabled = off));
    if (root.show.stage !== stage) {
      // Nowy etap: chwila oddechu i pokaz od początku.
      Object.assign(root.show, { stage, length: Math.min(module.stages, stage + 1), from: Date.now() + (stage ? 900 : 300) });
    }
    root.show.over = solved;
    root.querySelector(".rb-stage").textContent = solved ? "Wszystkie etapy zrobione." : `Etap ${stage + 1} z ${module.stages}. Naciśnięte: ${progress % 10} z ${stage + 1}.`;
  },
  // Wołane co 50 ms: która lampka ma teraz świecić.
  frame(root, module, now) {
    const { from, length, over } = root.show;
    if (over || now < from) return root.flash(null);
    const at = (now - from) % (length * FLASH_STEP + FLASH_PAUSE);
    const index = Math.floor(at / FLASH_STEP);
    root.flash(index < length && at % FLASH_STEP < FLASH_ON ? module.flashes[index] : null);
  },
};

// ---------- Hasło ----------

const haslo = {
  markup: (module) => `
    <div class="rb-wheels">
      ${module.wheels
        .map(
          (wheel, i) => `
          <div class="rb-wheel" role="group" aria-label="Koło ${i + 1}">
            <button type="button" data-turn="-1" data-wheel="${i}" aria-label="Poprzednia litera, koło ${i + 1}"><svg viewBox="0 0 24 14" aria-hidden="true"><path d="M3 11 12 3l9 8"/></svg></button>
            <output class="rb-letter" aria-live="polite">${wheel[0]}</output>
            <button type="button" data-turn="1" data-wheel="${i}" aria-label="Następna litera, koło ${i + 1}"><svg viewBox="0 0 24 14" aria-hidden="true"><path d="M3 3 12 11l9-8"/></svg></button>
          </div>`,
        )
        .join("")}
    </div>
    <p class="rb-hint">Na każdym kole jest ${WHEEL_SIZE} liter.</p>
    <button type="button" class="btn" data-check>Sprawdź hasło</button>`,
  bind(root, module, { send, click }) {
    const at = module.wheels.map(() => 0);
    const letters = root.querySelectorAll(".rb-letter");
    root.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      if ("check" in button.dataset) return send({ t: "word", word: module.wheels.map((wheel, i) => wheel[at[i]]).join("") });
      const i = Number(button.dataset.wheel);
      at[i] = (at[i] + Number(button.dataset.turn) + WHEEL_SIZE) % WHEEL_SIZE;
      letters[i].textContent = module.wheels[i][at[i]];
      click();
    });
  },
  update(root, module, { off, solved }) {
    root.querySelectorAll("button").forEach((button) => (button.disabled = off));
    if (solved) root.querySelectorAll(".rb-letter").forEach((letter, i) => (letter.textContent = module.solution[i]));
  },
};

const MODULES = { kable, przycisk, symbole, swiatla, haslo };


export const moduleMarkup = (module, m) => `
  <section class="rb-module" data-module="${m}" aria-labelledby="modul-${m}">
    <h2 id="modul-${m}">${MODULE_NAMES[module.type]} <span class="rb-done" hidden>gotowe</span></h2>
    <div class="rb-module-body">${MODULES[module.type].markup(module)}</div>
  </section>`;

export function bindModule(section, module, tools) {
  MODULES[module.type].bind(section.querySelector(".rb-module-body"), module, tools);
}

export function updateModule(section, module, { progress, solved, off }) {
  section.classList.toggle("is-solved", solved);
  section.querySelector(".rb-done").hidden = !solved;
  MODULES[module.type].update(section.querySelector(".rb-module-body"), module, { progress, solved, off: off || solved });
}

export const frameModule = (section, module, now) => MODULES[module.type].frame?.(section.querySelector(".rb-module-body"), module, now);

