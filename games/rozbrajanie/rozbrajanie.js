import * as Z from "./zasady.js";
import { LEVELS } from "./bomba.js";
import { MODULE_NAMES, PAGE_NAMES, pageMarkup, solutionMarkup } from "./instrukcja.js";
import { bindModule, frameModule, moduleMarkup, updateModule } from "./moduly.js";
import { isMuted, play as sound, toggleMuted, unlockSound } from "./dzwieki.js";
import { createRoomGame, escape, keepAwake, playerList, plural } from "../../assets/js/room-game.js";
import { clockText } from "../../assets/js/zegar.js";

const HURRY = 30_000; // tyle na zegarze: tyka szybciej i miga
const ANSWER_WAIT = 2000; // po tylu ms bez odpowiedzi z pokoju saper może próbować dalej

const table = createRoomGame({
  slug: "rozbrajanie",
  title: "Rozbrajanie",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  capacity: Z.MAX_PLAYERS,
  joinTitle: "Masz pewną rękę?",
  removeNote: "Strony instrukcji tej osoby przejdą do reszty centrali.",
  clock: true,
  grace: 300,
  tick,
  watch: (state) => (state.phase === "play" ? state.game.sapper : null),
  renderStart,
  render,
});
const { app } = table;
keepAwake(() => table.active && !table.isScreen && Z.playing(table.state, table.me?.id));
document.addEventListener("pointerdown", unlockSound);
document.addEventListener("keydown", unlockSound);

const minutes = (level) => clockText(level.time * 1000);
const modulesText = (n) => `${n} ${plural(n, "moduł", "moduły", "modułów")}`;

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Rozbrajanie</h1>
      <p class="start-lede">Jedna osoba widzi bombę, ale nie wie, jak ją rozbroić. Reszta ma instrukcję, ale nie widzi bomby. Zegar tyka, a ratuje was tylko rozmowa.</p>
      ${lobbySlots}
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Saper widzi bombę z kilkoma modułami. Centrala, czyli reszta, widzi instrukcję, a każdy ma inną jej część.</li>
          <li>Nikt nie pokazuje swojego ekranu. Można tylko mówić, także przez telefon albo w czasie rozmowy wideo.</li>
          <li>Saper opisuje, co widzi, a centrala mówi, co z tym zrobić.</li>
          <li>Bomba jest rozbrojona, gdy wszystkie moduły są zrobione przed końcem czasu. Trzeci błąd kończy grę wybuchem.</li>
          <li>Instrukcja jest za każdym razem inna, a następną bombę rozbraja ktoś inny.</li>
        </ol>
        <p class="rules-note">Gra jest dla 2–6 osób, każda na swoim telefonie.</p>
      </section>
    </section>`;
}

// ---------- Poczekalnia ----------

function renderLobby() {
  const { state } = table;
  const list = Object.entries(state.players).slice(0, Z.MAX_PLAYERS);
  const canAct = !table.isScreen && table.online;
  const sapper = Z.nextSapper(state);
  const pill = (group, value, label, note, on) => `
    <label class="pill rb-pill"><input type="radio" name="${group}" value="${escape(value)}" ${on ? "checked" : ""} ${canAct ? "" : "disabled"}><span>${label}${note ? ` <small>${note}</small>` : ""}</span></label>`;
  const { won, lost } = state.stats;
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Odprawa</h1>
      <div class="waiting-grid">
        ${playerList(table, { max: Z.MAX_PLAYERS })}
        <div class="panel">
          <fieldset class="rb-set"><legend class="panel-title">Bomba</legend>
            <div class="pills">${LEVELS.map((level, i) => pill("level", i, level.name, `${modulesText(level.modules)}, ${minutes(level)}`, state.level === i)).join("")}</div>
          </fieldset>
          <fieldset class="rb-set"><legend class="panel-title">Saperem będzie</legend>
            <div class="pills">${list.map(([id, p]) => pill("sapper", id, escape(p.name), "", id === sapper)).join("")}</div>
          </fieldset>
        </div>
      </div>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${list.length >= Z.MIN_PLAYERS && canAct ? "" : "disabled"}>Uzbrój bombę</button>
               <p class="start-note" role="status">${list.length >= Z.MIN_PLAYERS ? "Odłóżcie ekrany tak, żeby nikt inny ich nie widział." : "Potrzebne są co najmniej dwie osoby."}</p>`
        }
      </div>
      ${won + lost ? `<p class="rb-stats">Rozbrojone bomby: <strong>${won}</strong> z ${won + lost}.</p>` : ""}
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  app.querySelectorAll('[name="level"]').forEach((input) => input.addEventListener("change", () => table.dispatch({ t: "level", level: Number(input.value) })));
  app.querySelectorAll('[name="sapper"]').forEach((input) => input.addEventListener("change", () => table.dispatch({ t: "sapper", id: input.value })));
  app.querySelector("#start")?.addEventListener("click", () => table.dispatch({ t: "start" }));
}

// ---------- Wspólny pasek: zegar, błędy, postęp ----------

const crosses = (n) => Array.from({ length: Z.MAX_STRIKES }, (_, i) => `<i class="${i < n ? "is-on" : ""}"></i>`).join("");

const headMarkup = (extra = "") => `
  <div class="rb-head">
    <p class="rb-clock" role="timer" aria-label="Zegar bomby">–:––</p>
    <div class="rb-facts">
      <p class="rb-errors"><span>Błędy</span> <b></b> <span class="rb-crosses" aria-hidden="true"></span></p>
      <p class="rb-solved"></p>
    </div>
    ${extra}
  </div>
  <p class="rb-notice" role="status" hidden></p>`;

function updateHead() {
  const { state } = table;
  const { game } = state;
  const done = game.solved.filter(Boolean).length;
  app.querySelector(".rb-errors b").textContent = game.strikes;
  app.querySelector(".rb-crosses").innerHTML = crosses(game.strikes);
  app.querySelector(".rb-solved").textContent = `Moduły: ${done} z ${game.solved.length}`;
  drawClock();
  const mine = table.me.id === game.sapper;
  notice(
    !table.online
      ? "Brak połączenia. Zegar zaraz stanie i poczeka."
      : state.away && !mine
        ? "Telefon sapera się rozłączył. Zegar stoi i czeka."
        : "",
    "is-calm",
  );
}

function notice(text, kind = "") {
  const el = app.querySelector(".rb-notice");
  if (!el || (!text && !el.classList.contains("is-calm"))) return;
  el.textContent = text;
  el.className = `rb-notice ${kind}`;
  el.hidden = !text;
}

function drawClock() {
  const el = app.querySelector(".rb-clock");
  if (!el || !table.online) return;
  const left = table.timeLeft();
  el.textContent = clockText(left);
  el.classList.toggle("is-hurry", left < HURRY);
}

function tick(_, left) {
  const { ui, state } = table;
  if (state.phase !== "play" || !app.querySelector(".rb-clock")) return;
  drawClock();
  if (table.me?.id !== state.game.sapper || state.away || left <= 0) return;
  const beat = Math.ceil(left / (left < HURRY ? 500 : 1000));
  if (beat === ui.beat) return;
  ui.beat = beat;
  sound("tick", beat % 2);
}

// ---------- Saper ----------

function renderBomb() {
  const { ui, state } = table;
  const { game } = state;
  const bomb = Z.bombOf(game);
  const mounted = table.mount(
    `bomb:${game.seed}`,
    `<section class="rb is-bomb">
      ${headMarkup('<button type="button" class="btn-quiet btn-small rb-mute"></button>')}
      <div class="rb-case">
        <div class="rb-plate">
          <p>Numer bomby <strong>${bomb.number}</strong></p>
          <p>Baterie <strong>${bomb.batteries}</strong> <span class="rb-batteries" aria-hidden="true">${"<i></i>".repeat(bomb.batteries)}</span></p>
        </div>
        <div class="rb-modules">${bomb.modules.map(moduleMarkup).join("")}</div>
      </div>
      <p class="rb-hint">Trzymasz bombę. Opisuj, co widzisz, i słuchaj centrali. Nie pokazuj ekranu.</p>
      <div class="rb-leave"><button type="button" class="btn-quiet btn-small" id="stop">Przerwij grę</button></div>
    </section>`,
    (root) => {
      const tools = {
        digit: () => Number(root.querySelector(".rb-clock").textContent.at(-1)),
        buzz: () => navigator.vibrate?.(30),
        tone: (i) => sound("lamp", i),
        click: () => sound("click"),
      };
      bomb.modules.forEach((module, m) => bindModule(root.querySelector(`[data-module="${m}"]`), module, { ...tools, send: (action) => send({ ...action, m }) }));
      bindCommon(root);
      const mute = root.querySelector(".rb-mute");
      const label = () => (mute.textContent = isMuted() ? "Włącz dźwięk" : "Wycisz");
      label();
      mute.addEventListener("click", () => {
        toggleMuted();
        label();
      });
    },
  );
  if (mounted) {
    Object.assign(ui, { queue: [], waiting: null, seenMove: game.move });
    startFrames(ui, bomb);
    window.scrollTo(0, 0);
  }
  if (ui.seenMove !== game.move) {
    ui.seenMove = game.move;
    showResult(game);
  }
  bomb.modules.forEach((module, m) =>
    updateModule(app.querySelector(`[data-module="${m}"]`), module, { progress: game.progress[m], solved: game.solved[m], off: !table.online }),
  );
  updateHead();
  pump();
}

// Kolejne dotknięcia czekają na odpowiedź pokoju, więc szybkie naciskanie znaków niczego nie gubi.
// Po błędzie reszta przepada, bo była wciśnięta w ciemno.
function send(action) {
  table.ui.queue.push(action);
  pump();
}

function pump() {
  const { ui, state } = table;
  if (ui.waiting && (ui.waiting.move !== state.game.move || Date.now() - ui.waiting.at > ANSWER_WAIT)) ui.waiting = null;
  if (!table.online) ui.queue.length = 0;
  if (ui.waiting || !ui.queue.length) return;
  const action = ui.queue.shift();
  ui.waiting = { move: state.game.move, at: Date.now() };
  table.play(action);
}

function showResult({ last, solved }) {
  if (!last) return;
  const name = MODULE_NAMES[Z.bombOf(table.state.game).modules[last.m].type];
  if (!last.ok) {
    table.ui.queue.length = 0;
    navigator.vibrate?.([120, 60, 120]);
    sound("bad");
    const card = app.querySelector(`[data-module="${last.m}"]`);
    card.classList.remove("is-wrong");
    void card.offsetWidth; // animacja od nowa przy każdym błędzie
    card.classList.add("is-wrong");
    flashNotice(`Błąd! ${name}.`, "is-bad");
  } else if (solved[last.m]) {
    sound("good");
    flashNotice(`${name}: gotowe!`, "is-good");
  }
}

function flashNotice(text, kind) {
  const { ui } = table;
  notice(text, kind);
  clearTimeout(ui.noticeTimer);
  ui.noticeTimer = setTimeout(() => {
    const el = app.querySelector(".rb-notice");
    if (el?.textContent === text) {
      el.hidden = true;
      el.className = "rb-notice is-calm";
    }
  }, 2500);
}

// Błyskanie lampek. Działa, dopóki na ekranie jest ta bomba.
function startFrames(ui, bomb) {
  const lamps = bomb.modules.map((module, m) => ({ module, section: app.querySelector(`[data-module="${m}"]`) })).filter(({ module }) => module.type === "swiatla");
  if (!lamps.length) return;
  const timer = setInterval(() => {
    if (!table.isCurrent(ui) || !lamps[0].section.isConnected) return clearInterval(timer);
    for (const { module, section } of lamps) frameModule(section, module, Date.now());
  }, 50);
}

// ---------- Centrala ----------

function renderManual() {
  const { state, me } = table;
  const { game } = state;
  const bomb = Z.bombOf(game);
  const pages = game.pages[me.id];
  const mounted = table.mount(
    `manual:${game.seed}:${pages.join()}`,
    `<section class="rb is-manual">
      ${headMarkup()}
      <p class="rb-role">Jesteś w centrali. Bombę widzi tylko <strong>${escape(table.nameOf(game.sapper))}</strong>.</p>
      ${pages.length > 1 ? `<nav class="rb-toc" aria-label="Twoje strony">${pages.map((page) => `<button type="button" class="btn-quiet btn-small" data-page="${page}">${PAGE_NAMES[page]}</button>`).join("")}</nav>` : ""}
      ${pages.map((page) => pageMarkup(page, bomb)).join("")}
      <div class="rb-others"></div>
      <div class="rb-leave"><button type="button" class="btn-quiet btn-small" id="stop">Przerwij grę</button></div>
      ${table.shareBox()}
    </section>`,
    (root) => {
      bindCommon(root);
      root.querySelectorAll("[data-page]").forEach((button) =>
        button.addEventListener("click", () => document.getElementById(`strona-${button.dataset.page}`).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })),
      );
      // Skreślanie słów to pomoc dla jednej osoby, więc zostaje na jej telefonie.
      root.querySelectorAll(".rb-words button").forEach((button) =>
        button.addEventListener("click", () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"))),
      );
    },
  );
  if (mounted) window.scrollTo(0, 0);
  const others = Object.keys(game.pages).filter((id) => id !== me.id && game.pages[id].length);
  app.querySelector(".rb-others").innerHTML = others.length
    ? `<h2>Reszta instrukcji</h2><ul>${others.map((id) => `<li><strong>${escape(table.nameOf(id))}</strong>: ${game.pages[id].map((page) => PAGE_NAMES[page]).join(", ")}</li>`).join("")}</ul>`
    : "";
  updateHead();
}

function bindCommon(root) {
  table.bindShare();
  root.querySelector("#stop").addEventListener("click", () => confirm("Przerwać grę dla wszystkich?") && table.dispatch({ t: "stop" }));
}

// ---------- Wspólny ekran i osoby, które doszły w trakcie ----------

function renderWatch() {
  const { game } = table.state;
  table.mount(
    `watch:${game.seed}`,
    `<section class="rb is-watch">
      ${headMarkup()}
      <p class="rb-role">${table.isScreen ? "" : "Dołączysz do następnej bomby. "}Bombę trzyma <strong class="rb-sapper"></strong>, a reszta czyta instrukcję.</p>
      ${table.shareBox()}
    </section>`,
    () => table.bindShare(),
  );
  app.querySelector(".rb-sapper").textContent = table.nameOf(game.sapper);
  updateHead();
}

// ---------- Koniec ----------

function renderEnd() {
  const { state, ui, me } = table;
  const { game } = state;
  const bomb = Z.bombOf(game);
  const won = game.result === "won";
  const why = {
    won: `Na zegarze zostało ${clockText(game.left)}, a błędów było ${game.strikes}.`,
    strikes: `Trzeci błąd: ${game.last ? MODULE_NAMES[bomb.modules[game.last.m].type].toLowerCase() : ""}. Na zegarze było jeszcze ${clockText(game.left)}.`,
    time: `Skończył się czas. Zrobione moduły: ${game.solved.filter(Boolean).length} z ${game.solved.length}.`,
  }[game.result];
  const fresh = ui.ended !== game.seed && app.dataset.view && !app.dataset.view.startsWith("end");
  ui.ended = game.seed;
  table.paint(`
    <section class="rb-end ${won ? "is-won" : "is-lost"} ${fresh ? "is-fresh" : ""}">
      <h1 class="end-title">${won ? "Bomba rozbrojona!" : "Bum!"}</h1>
      <p class="end-lede">${why}</p>
      <div class="start-bar">
        ${table.isScreen ? '<p class="start-note">Następną bombę wybiera któryś z graczy na swoim telefonie.</p>' : `<button type="button" class="btn btn-big" id="lobby" ${table.online ? "" : "disabled"}>Następna bomba</button>`}
      </div>
      <h2 class="rb-sub">Co było na bombie</h2>
      <ul class="rb-solutions">
        ${bomb.modules
          .map((module, m) => `<li class="${game.solved[m] ? "is-solved" : ""}"><p><strong>${MODULE_NAMES[module.type]}</strong> <span class="tag">${game.solved[m] ? "zrobione" : "niezrobione"}</span></p><p>${solutionMarkup(module)}</p></li>`)
          .join("")}
      </ul>
      <p class="rb-stats">Rozbrojone bomby: <strong>${state.stats.won}</strong> z ${state.stats.won + state.stats.lost}. Następnym saperem będzie ${escape(table.nameOf(Z.nextSapper(state)))}.</p>
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  app.querySelector("#lobby")?.addEventListener("click", () => table.dispatch({ t: "lobby" }));
  if (!fresh) return;
  window.scrollTo(0, 0);
  if (me.id !== game.sapper) return;
  sound(won ? "won" : "boom");
  navigator.vibrate?.(won ? [40, 60, 40] : [400, 80, 300]);
}

function render() {
  const { state, me } = table;
  if (state.phase === "lobby") renderLobby();
  else if (state.phase === "end") renderEnd();
  else if (me.id === state.game.sapper) renderBomb();
  else if (state.game.pages[me.id]) renderManual();
  else renderWatch();
}

table.run();
