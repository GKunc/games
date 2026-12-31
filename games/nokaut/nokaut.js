// Nokaut: bijatyka 3D na sześć postaci. Ten plik spina ekrany, sterowanie i walkę.
// Zasady są w silnik.js, postacie i ciosy w postacie.js, obraz w scena.js, przeciwnik w komputer.js.

import { FIGHTERS, FIGHTER, isFighter } from "./postacie.js";
import { TPS, KEY, FURY_AT, createMatch, step, startMove, canFury, isFurious, gap } from "./silnik.js";
import { LEVELS, createBot } from "./komputer.js";
import { ARENAS } from "./areny.js";
import { createStage } from "./scena.js";
import { setDuo, releaseAll, takeMask, keyDown, keyUp, readPads, padHtml, bindPads } from "./sterowanie.js";
import { play, unlockSound, isMuted, toggleMuted } from "./dzwieki.js";

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
const canvas = document.createElement("canvas");
canvas.className = "stage-canvas";
canvas.setAttribute("aria-hidden", "true");
const stage = createStage(canvas);
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

const MODES = [
  { id: "turniej", name: "Turniej", text: "Pięciu przeciwników po kolei, każdy trudniejszy. Liczy się czas." },
  { id: "walka", name: "Walka z komputerem", text: "Wybierasz zawodników, poziom i arenę." },
  { id: "dwoje", name: "We dwoje", text: "Na jednym urządzeniu: klawiatura, dwa pady albo jeden telefon trzymany poziomo." },
  { id: "trening", name: "Trening", text: "Krótka lekcja podstaw i pełna lista ciosów. Bez limitu czasu." },
];
const LADDER = ["docent", "iskra", "rusalka", "halny", "mlot", "blacha"];
const LADDER_SKILL = [0.06, 0.2, 0.38, 0.56, 0.76];
const SHOW_OFF = { halny: "ff+PN", iskra: "b+PN", mlot: "f+PP", rusalka: "f+PN", docent: "PN", blacha: "b+PP" };

const KEY_COLUMNS = ["Ruch", "LP PP", "LN PN", "Rzut, furia"];
const KEY_ROWS = [
  ["Samemu", "[WASD] lub strzałki", "[U] [I] lub [F] [G]", "[J] [K] lub [V] [B]", "[O] [L] lub [H] [N]"],
  ["Gracz 1", "[WASD]", "[F] [G]", "[V] [B]", "[H] [N]"],
  ["Gracz 2", "strzałki", "[U] [I] lub num. [4] [5]", "[J] [K] lub num. [1] [2]", "[O] [L] lub num. [6] [3]"],
];

// ---------- Zapis ----------

function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(`nokaut:${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    if (value === null) localStorage.removeItem(`nokaut:${key}`);
    else localStorage.setItem(`nokaut:${key}`, JSON.stringify(value));
  } catch {
    // Prywatna karta: wybór zostanie do jej zamknięcia.
  }
}

const saved = load("wybor", {});
const choice = {
  p1: isFighter(saved.p1) ? saved.p1 : "halny",
  p2: isFighter(saved.p2) || saved.p2 === "losowy" ? saved.p2 : "blacha",
  level: LEVELS.some((l) => l.id === saved.level) ? saved.level : "latwy",
  arena: ARENAS.some((a) => a.id === saved.arena) ? saved.arena : "domowa",
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function tournament() {
  const t = load("turniej", null);
  return t && isFighter(t.id) && t.index >= 0 && t.index < 5 ? t : null;
}
const records = () => load("rekordy", {});
const ladderOf = (id) => LADDER.filter((other) => other !== id);

// ---------- Drobiazgi ----------

const plural = (n, one, few, many) => {
  if (n === 1) return one;
  const tens = n % 100;
  const ones = n % 10;
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? few : many;
};
const clockText = (ticks) => {
  const s = Math.round(ticks / TPS);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
const LEVEL_NAME = { high: "wysoki", mid: "średni", low: "niski", throw: "rzut", parry: "odbicie" };
const ARROW = { f: "→", b: "←", d: "↓", u: "↑" };

// „d+LN PN” zamienia na klawisze: ↓ LN, PN.
function inputHtml(input) {
  const chip = (text, cls = "") => `<kbd class="${cls}">${text}</kbd>`;
  if (input === "rzut") return chip("LP", "k-LP") + chip("PP", "k-PP");
  if (input === "furia") return chip("Furia", "k-furia");
  return input.split(" ").map((part) => {
    const [dir, key] = part.includes("+") ? part.split("+") : ["", part];
    const lead = { ff: chip("→") + chip("→"), ss: chip("krok w bok"), j: chip("wyskok") }[dir] ?? (dir ? chip(ARROW[dir]) : "");
    const name = key === "P" ? "pięść" : key === "N" ? "noga" : key;
    return `<span class="keys">${lead}${chip(name, `k-${key}`)}</span>`;
  }).join("");
}

function movesHtml(id) {
  const { list, combo, moves } = FIGHTER[id];
  const shown = list.filter((move) => !move.hidden);
  const launcher = shown.find((move) => move.pop?.[0] > 0.08);
  const groups = [
    ["Proste i serie", (move) => /^(LP|PP|LN|PN)/.test(move.input)],
    ["Z kierunkiem", (move) => /^[fbdu]\+/.test(move.input)],
    ["Z doskoku, z boku i z powietrza", (move) => /^(ff|ss|j)\+/.test(move.input)],
    ["Rzut i furia", (move) => move.input === "rzut" || move.input === "furia"],
  ];
  const row = (move) => `<tr><th scope="row">${move.name}</th><td>${inputHtml(move.input)}</td><td class="move-level">${LEVEL_NAME[move.level]}${move.pop?.[0] > 0.08 ? ", podbija" : ""}${move.armor && move.input !== "furia" ? ", z pancerzem" : ""}</td></tr>`;
  return `
    <p class="moves-combo">Na dobry początek: ${inputHtml(launcher.input)} <i>a gdy leci,</i> ${combo.map((input) => inputHtml(input)).join(" <i>potem</i> ")}</p>
    ${groups.map(([title, test]) => `<table class="moves"><caption>${title}</caption><tbody>${shown.filter(test).map(row).join("")}</tbody></table>`).join("")}
    <p class="moves-note">Strzałka → to ruch w stronę przeciwnika, a ← od niego. Wysokie ciosy przelatują nad kucającym, średnie w niego trafiają, a niskie blokuje się tylko na kucąco.${Object.values(moves).some((move) => move.level === "parry") ? " Odbicie oddaje cios, jeśli trafisz w moment uderzenia." : ""}</p>`;
}

// ---------- Portrety ----------

const pictures = new Map();
const waiting = [];

function picture(key, make) {
  if (!pictures.has(key)) {
    pictures.set(key, "");
    waiting.push([key, make]);
  }
  return pictures.get(key);
}

const portrait = (id, alt = false) => `<img class="face" data-picture="${id}${alt ? ":alt" : ""}" src="${picture(`${id}${alt ? ":alt" : ""}`, () => stage.portrait(id, alt)) || BLANK}" alt="" style="background:${FIGHTER[id].color}">`;
const postcard = (id) => `<img data-picture="arena:${id}" src="${picture(`arena:${id}`, () => stage.postcard(id)) || BLANK}" alt="">`;
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

// Po jednym obrazku na klatkę, żeby ekran się nie zacinał.
function paintWaiting() {
  const next = waiting.shift();
  if (!next) return;
  const url = next[1]();
  pictures.set(next[0], url);
  for (const img of document.querySelectorAll(`[data-picture="${next[0]}"]`)) img.src = url;
}

// ---------- Ekrany ----------

let view = null; // { match, control(m), onEvent?, afterStep?, paused, ... }

function route() {
  const [mode, sub] = location.hash.slice(1).split("/");
  releaseAll();
  document.body.classList.remove("is-playing");
  document.title = START_TITLE;
  view = null;
  stage?.setShift(0, 0);
  if (!stage) return noGraphics();
  if (!MODES.some((m) => m.id === mode)) home();
  else if (sub === "gra") begin(mode);
  else choose(mode);
}

function noGraphics() {
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Nokaut</h1>
      <p class="start-lede">Ta gra rysuje w 3D i potrzebuje WebGL 2, a ta przeglądarka go nie udostępnia. Spróbuj w aktualnym Chromie, Firefoksie albo Safari. W ustawieniach przeglądarki może być też wyłączona akceleracja sprzętowa.</p>
      <a class="btn" href="../../">Wszystkie gry</a>
    </section>`;
}

function home() {
  const run = tournament();
  app.innerHTML = `
    <section class="home">
      <div class="home-head">
        <h1 class="start-title">Nokaut</h1>
        <p class="start-lede">Sześcioro zawodników, pięć aren i cztery przyciski: dwa na pięści, dwa na nogi. Podbij przeciwnika, dobij go w powietrzu i zejdź z ringu bez zadrapania.</p>
      </div>
      <div class="home-stage"></div>
      <nav class="modes" aria-label="Tryby gry">
        ${MODES.map((m) => `<a class="mode-card mode-${m.id}" href="#${m.id}"><b>${m.name}</b><span>${m.id === "turniej" && run ? `W toku: ${FIGHTER[run.id].name}, walka ${run.index + 1} z 5.` : m.text}</span></a>`).join("")}
      </nav>
      <section class="rules">
        <h2>Jak się bije</h2>
        <ol>
          <li><b>Cztery przyciski.</b> LP i PP to lewa i prawa pięść, LN i PN to nogi. Wciskane po kolei układają się w serie, a z kierunkiem dają inne ciosy.</li>
          <li><b>Blok.</b> Trzymaj kierunek od przeciwnika, a zasłonisz się przed wysokimi i średnimi ciosami. Na niskie trzeba kucnąć.</li>
          <li><b>Ruch.</b> Dwa razy w przód to doskok, dwa razy w tył odskok. Krótko w górę albo w dół to krok w bok, a przytrzymanie góry to wyskok.</li>
          <li><b>Podbicie.</b> Dół i PP wyrzuca przeciwnika w powietrze. Zanim spadnie, zdążysz dołożyć jeszcze kilka ciosów.</li>
          <li><b>Rzut.</b> LP i PP razem. Blok przed nim nie chroni, ale można się wyrwać, wciskając pięść zaraz po chwycie.</li>
          <li><b>Furia.</b> Gdy zostaje mało życia, raz na rundę odpala się jeden bardzo mocny atak.</li>
        </ol>
        <h3>Klawiatura</h3>
        <table class="keyboard">
          <thead><tr><td></td>${KEY_COLUMNS.map((name) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
          <tbody>
            ${KEY_ROWS.map(([who, ...cells]) => `<tr><th scope="row">${who}</th>${cells.map((cell, i) => `<td data-label="${KEY_COLUMNS[i]}">${cell.replace(/\[(\w+)\]/g, "<kbd>$1</kbd>")}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
        <p>Na telefonie przyciski są na ekranie. Pad też działa, wystarczy go podłączyć.</p>
      </section>
    </section>`;
  app.querySelector(".home-stage").append(canvas);
  spar();
}

// Pokazowa walka komputera z komputerem na ekranie startowym.
function spar() {
  const first = pick(FIGHTERS).id;
  const second = pick(FIGHTERS.filter((f) => f.id !== first)).id;
  const match = createMatch([first, second], { wins: 1, seconds: 0 });
  match.phase = "fight";
  match.events.length = 0;
  const bots = [createBot(0, 0.65), createBot(1, 0.65)];
  view = {
    match,
    silent: true,
    control: (m) => (calm.matches ? [0, 0] : [bots[0](m), bots[1](m)]),
    onEvent: (event) => event.type === "over" && spar(),
  };
  stage.show(match, FIGHTER[pick([first, second])].arena);
}

// ---------- Wybór zawodników ----------

function choose(mode) {
  const { name } = MODES.find((m) => m.id === mode);
  const run = mode === "turniej" ? tournament() : null;
  if (run) choice.p1 = run.id;
  const duel = mode !== "turniej";
  const labels = mode === "dwoje" ? ["Gracz 1", "Gracz 2"] : ["Ty", "Przeciwnik"];
  const roster = (side, extra = "") => `
    <fieldset class="roster" data-side="${side}">
      <legend>${labels[side]}</legend>
      <div class="roster-list">${FIGHTERS.map((f) => `<button type="button" class="pick" data-fighter="${f.id}">${portrait(f.id)}<span>${f.name}</span></button>`).join("")}${extra}</div>
      <div class="about" aria-live="polite"></div>
    </fieldset>`;
  app.innerHTML = `
    <section class="choose choose-${mode}">
      <h1 class="choose-title">${name}</h1>
      <div class="choose-stage"><div class="name-tag name-0"></div><div class="name-tag name-1"></div></div>
      ${run ? "" : `<div class="rosters">
        ${roster(0)}
        ${duel ? roster(1, mode === "walka" ? '<button type="button" class="pick pick-any" data-fighter="losowy"><b aria-hidden="true">?</b><span>Losowy</span></button>' : "") : ""}
      </div>`}
      ${mode === "turniej" ? '<ol class="ladder" aria-label="Kolejni przeciwnicy"></ol>' : ""}
      <div class="options">
      ${mode === "walka" ? `<fieldset class="levels"><legend>Poziom</legend>${LEVELS.map((l) => `<button type="button" class="level" data-level="${l.id}">${l.name}</button>`).join("")}</fieldset>` : ""}
      ${duel ? `<fieldset class="arenas"><legend>Arena</legend>
        <button type="button" class="arena-pick arena-home" data-arena="domowa"><b aria-hidden="true">⌂</b><span>${mode === "dwoje" ? "Losowa" : "Przeciwnika"}</span></button>
        ${ARENAS.map((a) => `<button type="button" class="arena-pick" data-arena="${a.id}">${postcard(a.id)}<span>${a.name}</span></button>`).join("")}</fieldset>` : ""}
      </div>
      <div class="choose-go">
        <a class="btn btn-big" href="#${mode}/gra">${run ? `Walka ${run.index + 1} z 5` : mode === "trening" ? "Zacznij trening" : mode === "turniej" ? "Zacznij turniej" : "Do walki"}</a>
        ${run ? '<button type="button" class="btn-quiet" data-action="reset">Zacznij od nowa</button>' : ""}
        <a class="btn-quiet" href="#">Menu</a>
      </div>
    </section>`;
  const root = app.firstElementChild;
  root.querySelector(".choose-stage").prepend(canvas);

  const update = (moved = -1) => {
    save("wybor", choice);
    root.querySelectorAll(".roster").forEach((el) => {
      const side = Number(el.dataset.side);
      const id = side === 0 ? choice.p1 : choice.p2;
      for (const button of el.querySelectorAll(".pick")) button.setAttribute("aria-pressed", String(button.dataset.fighter === id));
      el.querySelector(".about").innerHTML = aboutHtml(id);
    });
    for (const button of root.querySelectorAll(".level")) button.setAttribute("aria-pressed", String(button.dataset.level === choice.level));
    for (const button of root.querySelectorAll(".arena-pick")) button.setAttribute("aria-pressed", String(button.dataset.arena === choice.arena));
    const ladder = root.querySelector(".ladder");
    if (ladder) {
      ladder.innerHTML = ladderOf(choice.p1).map((id, i) => {
        const state = run && i < run.index ? "is-beaten" : i === (run?.index ?? 0) ? "is-next" : "";
        return `<li class="${state}">${portrait(id)}<span>${FIGHTER[id].name}</span>${state === "is-beaten" ? '<em class="sr">pokonany</em>' : ""}</li>`;
      }).join("");
    }
    preview(root, mode, run, moved);
  };

  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return unlockSound();
    unlockSound();
    play("pick");
    if (button.dataset.fighter) {
      const side = Number(button.closest(".roster").dataset.side);
      choice[side === 0 ? "p1" : "p2"] = button.dataset.fighter;
      update(side);
    } else if (button.dataset.level) {
      choice.level = button.dataset.level;
      update();
    } else if (button.dataset.arena) {
      choice.arena = button.dataset.arena;
      update();
    } else if (button.dataset.action === "reset") {
      save("turniej", null);
      choose(mode);
    }
  });
  if (mode !== "walka" && choice.p2 === "losowy") choice.p2 = "blacha";
  update();
}

function aboutHtml(id) {
  if (id === "losowy") return "<p>Przeciwnik wyjdzie na ring dopiero po gongu.</p>";
  const { style, text, stats } = FIGHTER[id];
  const best = records()[id];
  const bar = (label, value) => `<div class="stat"><dt>${label}</dt><dd aria-label="${value} z 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= value ? "is-on" : ""}"></i>`).join("")}</dd></div>`;
  return `<p><b>${style}.</b> ${text}</p>
    <dl class="stats">${bar("Siła", stats.sila)}${bar("Szybkość", stats.szybkosc)}${bar("Zasięg", stats.zasieg)}</dl>
    ${best ? `<p class="best">Najlepszy czas turnieju: ${clockText(best)}</p>` : ""}`;
}

// Podgląd na scenie. Wybrany właśnie zawodnik pokazuje swój popisowy cios.
function preview(root, mode, run, moved) {
  const foe = mode === "turniej" ? ladderOf(choice.p1)[run?.index ?? 0] : choice.p2 === "losowy" ? pick(FIGHTERS).id : choice.p2;
  const ids = [choice.p1, foe];
  const match = createMatch(ids, { training: true, seconds: 0 });
  match.phase = "fight";
  match.events.length = 0;
  match.f[0].x = -1.5;
  match.f[1].x = 1.5;
  root.querySelectorAll(".name-tag").forEach((el, i) => {
    const hidden = i === 1 && choice.p2 === "losowy" && mode === "walka";
    el.innerHTML = hidden ? "?" : FIGHTER[ids[i]].name;
    el.style.setProperty("--mine", hidden ? "#F2F4FF" : FIGHTER[ids[i]].color);
  });
  stage.show(match, mode !== "turniej" && choice.arena !== "domowa" ? choice.arena : FIGHTER[foe].arena);
  view = { match, silent: true, control: () => [0, 0] };
  if (moved >= 0 && !calm.matches) {
    const f = match.f[moved];
    startMove(match, f, FIGHTER[f.id].moves[SHOW_OFF[f.id]]);
    f.landed = "hit"; // na pokaz: cios nikogo nie dosięga
    match.events.length = 0;
  }
}

// ---------- Walka ----------

function begin(mode) {
  const run = mode === "turniej" ? tournament() ?? { id: choice.p1, index: 0, ticks: 0, losses: 0 } : null;
  let ids;
  let skill = LEVELS.find((l) => l.id === choice.level).skill;
  if (run) {
    ids = [run.id, ladderOf(run.id)[run.index]];
    skill = LADDER_SKILL[run.index];
  } else {
    ids = [choice.p1, choice.p2 === "losowy" ? pick(FIGHTERS.filter((f) => f.id !== choice.p1)).id : choice.p2];
  }
  const place = !run && choice.arena !== "domowa" ? choice.arena : mode === "dwoje" ? pick(ARENAS).id : FIGHTER[ids[1]].arena;
  const training = mode === "trening";
  const duo = mode === "dwoje";
  const match = createMatch(ids, { training, seconds: training ? 0 : undefined });
  if (training) match.phase = "fight";
  setDuo(duo);
  document.body.classList.add("is-playing");
  document.title = `${FIGHTER[ids[0]].name} kontra ${FIGHTER[ids[1]].name} – Nokaut`;

  const side = (i) => `
    <div class="side side-${i}" style="--mine:${FIGHTER[ids[i]].color}">
      ${portrait(ids[i], i === 1 && ids[0] === ids[1])}
      <div class="side-main">
        <div class="bar" role="img" aria-label="Życie"><i class="bar-ghost"></i><i class="bar-life"></i></div>
        <div class="side-row"><b class="side-name">${FIGHTER[ids[i]].name}</b><span class="pips">${training ? "" : "<i></i>".repeat(match.wins)}</span><span class="fury-tag" hidden>Furia!</span></div>
      </div>
    </div>`;
  app.innerHTML = `
    <div class="arena ${duo ? "is-duo" : ""} ${touching ? "is-touch" : ""}">
      <div class="hud">
        ${side(0)}
        <div class="middle"><div class="timer">${training ? "∞" : match.seconds}</div><button type="button" class="round" data-action="pause" aria-label="Pauza">❚❚</button></div>
        ${side(1)}
      </div>
      <div class="combo combo-0"></div>
      <div class="combo combo-1"></div>
      ${training ? '<div class="lesson" aria-live="polite"></div>' : ""}
      <div class="shout" aria-live="assertive"></div>
      <div class="pads">${padHtml(0)}${duo ? padHtml(1) : ""}</div>
      <p class="turn-phone">Obróćcie telefon poziomo, żeby zmieściły się przyciski dla obojga.</p>
      <div class="overlay" hidden></div>
    </div>`;
  const root = app.firstElementChild;
  root.prepend(canvas);
  bindPads(root);

  const bot = createBot(1, skill);
  view = {
    mode, match, run, root, duo, training, bot,
    ghost: match.f.map((f) => f.hp),
    comboLeft: [0, 0],
    dummy: "stoi",
    low: false,
    lesson: training ? createLesson() : null,
    played: true,
    control: (m) => {
      const mine = takeMask(0);
      if (duo) return [mine, takeMask(1)];
      if (training) return [mine, dummyMask(m)];
      return [mine, bot(m)];
    },
    onEvent: onFightEvent,
    afterStep: afterFightStep,
  };
  stage.show(match, place);
  root.addEventListener("click", onFightClick);
  layout();
  if (training) shout("Trening");
}

function dummyMask(m) {
  const { dummy, lesson, bot } = view;
  if (lesson?.mask) return lesson.mask(m);
  if (dummy === "kuca") return KEY.down;
  if (dummy === "blokuje") return KEY.right;
  if (dummy === "walczy") return bot(m);
  return 0;
}

function onFightEvent(event) {
  const { root, match, mode, comboLeft } = view;
  switch (event.type) {
    case "round":
      view.ghost = match.f.map((f) => f.hp);
      if (!view.training) shout(event.final ? "Ostatnia runda" : `Runda ${event.round}`);
      break;
    case "fight":
      shout("Walka!", "is-big");
      break;
    case "hit": {
      if (event.combo >= 2) {
        const el = root.querySelector(`.combo-${event.who}`);
        el.innerHTML = `<b>${event.combo}</b> ${plural(event.combo, "cios", "ciosy", "ciosów")}<small>${event.comboDamage} pkt</small>`;
        pop(el);
        comboLeft[event.who] = 80;
      } else if (event.counter) {
        note(event.who, "Kontra!");
      }
      break;
    }
    case "parry":
      note(event.who, "Odbicie!");
      break;
    case "break":
      note(event.who, "Wyrwanie!");
      break;
    case "armor":
      note(1 - event.who, "Pancerz!");
      break;
    case "result": {
      const text = event.how === "double" ? "Podwójne K.O." : event.how === "time" ? (event.winner === null ? "Remis" : "Koniec czasu") : event.perfect ? "Bez draśnięcia!" : "";
      if (text) shout(text);
      break;
    }
    case "over":
      finish(mode, event.winner);
      break;
    default:
  }
  view.lesson?.see(event, match);
}

function afterFightStep(m) {
  if (m.phase === "fight" && !m.stop) {
    if (view.run) view.run.ticks += 1;
    if (m.seconds && m.clock % TPS === 0 && m.clock <= 5 * TPS && m.clock > 0) play("tick");
  }
  // K.O. widać w chwili uderzenia, zanim sędzia ogłosi wynik.
  if (m.phase === "ko" && m.t === 1) {
    if (m.f.some((f) => f.out)) {
      shout("K.O.", "is-big");
      play("ko");
    } else {
      play("time");
    }
  }
  if (view.training) {
    for (const f of m.f) {
      const limit = Math.floor(FIGHTER[f.id].hp * FURY_AT);
      if (f.side === 0 && view.low && f.hp > limit) f.hp = limit;
      if (f.side === 0 && view.low && f.state !== "attack") f.furyUsed = false;
    }
    view.lesson?.watch(m);
  }
  view.comboLeft.forEach((left, i) => {
    if (left && --view.comboLeft[i] === 0) view.root.querySelector(`.combo-${i}`).innerHTML = "";
  });
  m.f.forEach((f, i) => {
    // Jasny ślad na pasku pokazuje, ile zabrała cała seria, i znika dopiero po niej.
    const caught = ["hit", "air", "wall", "down", "grabbed"].includes(f.state) && !f.out;
    if (f.hp > view.ghost[i]) view.ghost[i] = f.hp;
    else if (!caught) view.ghost[i] = Math.max(f.hp, view.ghost[i] - 1.1);
  });
}

// Napis na środku ekranu.
function shout(text, cls = "") {
  const el = view?.root?.querySelector(".shout");
  if (!el) return;
  el.innerHTML = `<span class="${cls}">${text}</span>`;
}

function note(side, text) {
  const el = view.root.querySelector(`.combo-${side}`);
  el.innerHTML = `<i>${text}</i>`;
  pop(el);
  view.comboLeft[side] = 60;
}

function pop(el) {
  el.classList.remove("is-pop");
  void el.offsetWidth;
  el.classList.add("is-pop");
}

function updateHud() {
  const { root, match: m, ghost } = view;
  root.querySelectorAll(".side").forEach((el, i) => {
    const f = m.f[i];
    const full = FIGHTER[f.id].hp;
    el.querySelector(".bar-life").style.transform = `scaleX(${f.hp / full})`;
    el.querySelector(".bar-ghost").style.transform = `scaleX(${ghost[i] / full})`;
    el.classList.toggle("is-low", isFurious(f));
    const fury = m.phase === "fight" && canFury(f);
    el.querySelector(".fury-tag").hidden = !fury;
    root.querySelector(`.pad[data-player="${i}"] .hit-furia`)?.classList.toggle("is-ready", fury);
    el.querySelectorAll(".pips i").forEach((pip, n) => pip.classList.toggle("is-won", n < m.score[i]));
  });
  if (m.seconds) {
    const timer = root.querySelector(".timer");
    const left = Math.ceil(m.clock / TPS);
    setText(timer, String(left));
    timer.classList.toggle("is-low", left <= 10);
  }
}

// ---------- Lekcja podstaw ----------

const TASKS = [
  { text: "Traf serią", input: "LP PP", see: (e) => e.type === "hit" && e.who === 0 && e.combo >= 2 },
  { text: "Kopnij nisko", input: "d+LN", see: (e) => e.type === "hit" && e.who === 0 && e.level === "low" },
  { text: "Doskocz: dwa razy w przód", input: "", keys: "→ →", watch: (m) => m.f[0].state === "dash" },
  { text: "Zejdź w bok: krótko w górę albo w dół", input: "", keys: "↑ albo ↓", see: (e, m) => e.type === "step" && e.who === 0 && m.f[0].state === "step" },
  { text: "Zablokuj cios: trzymaj kierunek od przeciwnika", input: "", keys: "←", attacker: true, see: (e) => e.type === "block" && e.who === 1 },
  { text: "Rzuć przeciwnikiem z bliska", input: "rzut", see: (e) => e.type === "hit" && e.who === 0 && e.level === "throw" },
  { text: "Podbij przeciwnika", input: "d+PP", see: (e) => e.type === "launch" && e.who === 0 },
  { text: "Podbij go i dołóż dwa ciosy, zanim spadnie", input: "d+PP", keys: "LP PP", see: (e) => e.type === "hit" && e.who === 0 && e.combo >= 3 },
  { text: "Masz mało życia, więc odpal furię", input: "furia", low: true, see: (e) => e.type === "fury" && e.who === 0 },
];

function createLesson() {
  let index = 0;
  let pause = 0;
  let last = "";
  const lesson = {
    mask: null,
    draw() {
      const el = view.root.querySelector(".lesson");
      if (!el) return;
      const task = TASKS[index];
      const html = task
        ? `<p class="${pause ? "is-done" : ""}"><small>${pause ? "Dobrze!" : `Zadanie ${index + 1} z ${TASKS.length}`}</small>${task.text} ${task.input ? inputHtml(task.input) : ""}${task.keys ? `<kbd>${task.keys}</kbd>` : ""}</p>${pause ? "" : '<button type="button" class="btn-quiet" data-action="skip">Pomiń</button>'}`
        : last;
      if (el.dataset.html !== html) el.innerHTML = el.dataset.html = html;
    },
    prepare() {
      const task = TASKS[index];
      view.low = Boolean(task?.low);
      // Do nauki bloku przeciwnik podchodzi i co chwilę bije.
      lesson.mask = task?.attacker ? (m) => (gap(m) > 1.1 ? KEY.left : m.tick % 75 < 3 ? KEY.PP : 0) : null;
      lesson.draw();
    },
    next() {
      index += 1;
      pause = 0;
      if (index >= TASKS.length) last = '<p class="is-done"><small>Koniec lekcji</small>Podstawy już masz. Pełna lista ciosów jest w pauzie.</p>';
      lesson.prepare();
    },
    see(event, m) {
      const task = TASKS[index];
      if (!task && event.type === "hit" && event.who === 0) {
        // Po lekcji: opis ostatniego ciosu.
        last = `<p><small>${LEVEL_NAME[event.level]}, ${event.dmg} pkt</small>${event.move.name || "Furia"}</p>`;
        lesson.draw();
      } else if (task && !pause && task.see?.(event, m)) {
        lesson.done();
      }
    },
    watch(m) {
      if (pause && --pause === 0) lesson.next();
      else if (!pause && TASKS[index]?.watch?.(m)) lesson.done();
    },
    done() {
      pause = 75;
      play("free");
      lesson.draw();
    },
    skip: () => lesson.next(),
  };
  queueMicrotask(() => view?.lesson === lesson && lesson.prepare());
  return lesson;
}

// ---------- Pauza i koniec walki ----------

function panel(html, cls = "") {
  const overlay = view.root.querySelector(".overlay");
  overlay.className = `overlay ${cls}`;
  overlay.innerHTML = `<div class="panel">${html}</div>`;
  overlay.hidden = false;
  view.root.querySelector(".shout").innerHTML = "";
  overlay.querySelector(".btn")?.focus({ preventScroll: true });
}

function pause() {
  if (!view?.played || view.finished) return;
  view.paused = true;
  releaseAll();
  const segment = (name, value, options) => `<div class="segment" role="group" aria-label="${name}"><span>${name}</span>${options.map((o) => `<button type="button" data-set="${name}" data-value="${o}" aria-pressed="${o === value}">${o}</button>`).join("")}</div>`;
  panel(`
    <h2>Pauza</h2>
    ${view.training ? segment("Przeciwnik", view.dummy, ["stoi", "kuca", "blokuje", "walczy"]) + segment("Twoje życie", view.low ? "na furię" : "pełne", ["pełne", "na furię"]) : ""}
    <div class="panel-actions">
      <button type="button" class="btn" data-action="resume">Wracam do walki</button>
      <button type="button" class="btn-quiet" data-action="moves">Lista ciosów</button>
      <button type="button" class="btn-quiet" data-action="sound">${isMuted() ? "Włącz dźwięk" : "Wycisz dźwięk"}</button>
      ${view.run ? "" : `<a class="btn-quiet" href="#${view.mode}">Zmień zawodników</a>`}
      <a class="btn-quiet" href="#">Menu</a>
    </div>`);
}

function resume() {
  if (!view?.played || view.finished) return;
  view.paused = false;
  view.root.querySelector(".overlay").hidden = true;
  view.lesson?.draw();
}

function showMoves(who = 0) {
  const { ids } = view.match;
  const id = ids[who];
  panel(`
    <div class="moves-head"><h2>${FIGHTER[id].name}: ciosy</h2>
      ${view.duo && ids[0] !== ids[1] ? `<button type="button" class="btn-quiet" data-action="moves" data-who="${1 - who}">${FIGHTER[ids[1 - who]].name}</button>` : ""}
      <button type="button" class="btn" data-action="pause">Wróć</button></div>
    ${movesHtml(id)}`, "is-long");
}

function finish(mode, winner) {
  const { match, run, duo } = view;
  view.finished = true;
  releaseAll();
  const hero = FIGHTER[match.ids[winner]];
  const score = `${match.score[0]}:${match.score[1]}`;
  const won = winner === 0;
  const bye = '<a class="btn-quiet" href="#">Menu</a>';
  play(duo || won ? "win" : "lose");
  let html = "";
  if (run) {
    if (won) {
      const next = run.index + 1;
      if (next >= 5) {
        const all = records();
        const better = !all[run.id] || run.ticks < all[run.id];
        if (better) save("rekordy", { ...all, [run.id]: run.ticks });
        save("turniej", null);
        html = `<h2>${hero.name} wygrywa turniej</h2><p class="quote">„${hero.quote}”</p>
          <p>Cały turniej w ${clockText(run.ticks)}${run.losses ? `, po drodze ${run.losses} ${plural(run.losses, "porażka", "porażki", "porażek")}` : " i bez jednej porażki"}.${better ? " To twój najlepszy czas tą postacią." : ` Rekord tej postaci to ${clockText(all[run.id])}.`}</p>
          <div class="panel-actions"><a class="btn" href="#turniej">Jeszcze raz</a>${bye}</div>`;
      } else {
        save("turniej", { ...run, index: next });
        const foe = FIGHTER[ladderOf(run.id)[next]];
        html = `<h2>Wygrana ${score}</h2><p class="quote">„${hero.quote}”</p>
          <div class="next-foe">${portrait(foe.id)}<p><small>Walka ${next + 1} z 5</small><b>${foe.name}</b>${foe.style}</p></div>
          <div class="panel-actions"><button type="button" class="btn" data-action="again">Następna walka</button>${bye}</div>`;
      }
    } else {
      save("turniej", { ...run, losses: run.losses + 1 });
      html = `<h2>Porażka ${score}</h2><p class="quote">${hero.name}: „${hero.quote}”</p><p>Turniej czeka, a czas liczy się dalej od następnego gongu.</p>
        <div class="panel-actions"><button type="button" class="btn" data-action="again">Rewanż</button>${bye}</div>`;
    }
  } else {
    const title = duo ? `Wygrywa ${match.ids[0] === match.ids[1] ? `gracz ${winner + 1}` : hero.name}` : won ? "Wygrana" : "Porażka";
    html = `<h2>${title} ${score}</h2><p class="quote">${duo || won ? "" : `${hero.name}: `}„${hero.quote}”</p>
      <div class="panel-actions"><button type="button" class="btn" data-action="again">Rewanż</button><a class="btn-quiet" href="#${mode}">Zmień zawodników</a>${bye}</div>`;
  }
  panel(html, "is-result");
  layout();
}

function onFightClick(event) {
  unlockSound();
  const button = event.target.closest("button");
  if (!button) return;
  const { action, set, value, who } = button.dataset;
  if (set === "Przeciwnik") {
    view.dummy = value;
    pause();
  } else if (set === "Twoje życie") {
    view.low = value === "na furię";
    pause();
  } else if (action === "pause") {
    pause();
  } else if (action === "resume") {
    resume();
  } else if (action === "moves") {
    showMoves(Number(who ?? 0));
  } else if (action === "sound") {
    toggleMuted();
    pause();
  } else if (action === "skip") {
    view.lesson?.skip();
  } else if (action === "again") {
    begin(view.mode);
  }
}

// ---------- Układ ekranu ----------

let touching = window.matchMedia("(pointer: coarse)").matches;

function setTouching(on) {
  if (touching === on) return;
  touching = on;
  view?.root?.classList.toggle("is-touch", on);
  layout();
}

// Obie osoby na telefonie trzymanym pionowo nie zmieszczą się z przyciskami.
const tooNarrow = () => Boolean(view?.duo) && touching && window.innerWidth < 640 && window.innerHeight > window.innerWidth;

function layout() {
  if (!view?.played) return;
  const tall = window.innerHeight > window.innerWidth;
  if (view.finished) stage.setShift(tall ? 0 : -0.32, tall ? 0.34 : 0);
  else stage.setShift(0, touching && tall ? 0.24 : 0);
}

// ---------- Pętla ----------

const STEP = 1000 / TPS;
let last = 0;
let debt = 0;

function sound(event) {
  switch (event.type) {
    case "swing": return play("swing", { heavy: event.move.dmg >= 17, delay: Math.max(0, (event.move.start - 6) / TPS) });
    case "hit":
      if (event.counter) play("counter");
      return play("hit", event.power);
    case "block": return play("block", event.power);
    case "armor": return play("block", 20);
    case "break": return play("free");
    case "land": return play(event.soft ? "step" : "land");
    default: return play(event.type); // parry, grab, wall, quake, steam, fury, step, jump, round, fight
  }
}

function advance() {
  const { match } = view;
  step(match, view.control(match));
  const events = match.events.splice(0);
  stage.tick(match, events);
  const current = view;
  for (const event of events) {
    if (!view.silent) sound(event);
    view.onEvent?.(event);
    if (view !== current) return false; // zaczęła się inna walka
  }
  view.afterStep?.(match);
  return true;
}

// Zwolnione tempo zaraz po nokaucie.
const pace = (m) => (!calm.matches && m.phase === "ko" && m.t < 34 && m.f.some((f) => f.out) ? 0.32 : 1);

function frame(now) {
  requestAnimationFrame(frame);
  const passed = Math.min(250, now - last);
  last = now;
  if (!view?.match || !canvas.isConnected) return;
  if (readPads()) {
    if (view.paused) resume();
    else pause();
  }
  const running = !view.paused && !tooNarrow();
  if (running) {
    debt += passed * pace(view.match);
    while (debt >= STEP) {
      debt -= STEP;
      if (!advance()) {
        debt = 0;
        break;
      }
    }
  }
  const box = canvas.getBoundingClientRect();
  if (box.bottom > 0 && box.top < window.innerHeight) stage.draw(Math.min(1, debt / STEP), running ? passed : 0);
  if (view.root) updateHud();
  paintWaiting();
}

// ---------- Zdarzenia ----------

window.addEventListener("keydown", (event) => {
  if (!view?.played || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === "Escape" || event.code === "KeyP") {
    event.preventDefault();
    if (event.repeat) return;
    if (view.paused) resume();
    else pause();
    return;
  }
  if (view.paused || view.finished) return; // strzałki i litery należą wtedy do panelu
  if (keyDown(event)) {
    event.preventDefault();
    unlockSound();
    setTouching(false);
  }
});
window.addEventListener("keyup", keyUp);
window.addEventListener("pointerdown", (event) => {
  unlockSound();
  if (event.pointerType === "touch") setTouching(true);
}, { capture: true });
window.addEventListener("blur", releaseAll);
window.addEventListener("resize", layout);
document.addEventListener("visibilitychange", () => document.hidden && !view?.paused && pause());
window.addEventListener("hashchange", () => {
  route();
  window.scrollTo(0, 0);
});

route();
requestAnimationFrame(frame);
