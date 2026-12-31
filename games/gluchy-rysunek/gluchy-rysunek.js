import * as Z from "./zasady.js";
import { COLORS, ERASER, decode, encode } from "./rysunek.js";
import { createPad, paint, replay } from "./plotno.js";
import { ZDANIA } from "./zdania.js";
import { createRoomGame, escape, keepAwake, playerList, plural, readJson, writeJson } from "../../assets/js/room-game.js";
import { pick } from "../../assets/js/losowe.js";
import { clockText } from "../../assets/js/zegar.js";

const PACE_NAMES = { fast: "Szybkie", normal: "Zwykłe", slow: "Spokojne" };
const RETRY = 2000;  // co ile ponawiamy pobranie rysunku i wysłanie po czasie
const MAX_TRIES = 4; // po tylu odpowiedziach „nie ma” uznajemy, że rysunek przepadł

const table = createRoomGame({
  slug: "gluchy-rysunek",
  title: "Głuchy rysunek",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  joinTitle: "Rysujesz z nami?",
  removeNote: "Łańcuchy ominą tę osobę i pójdą dalej.",
  clock: true,
  grace: 4000, // tyle gospodarz czeka na rysunki wysłane, gdy minął czas
  tick,
  renderStart,
  render,
});
const { app } = table;
keepAwake(() => table.active && ["work", "show"].includes(table.state.phase));

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  document.body.classList.remove("gr-full");
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Głuchy rysunek</h1>
      <p class="start-lede">Piszesz zdanie, następna osoba je rysuje, kolejna opisuje rysunek i tak dalej. Na końcu oglądacie, co po drodze stało się ze zdaniem.</p>
      ${lobbySlots}
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Każda osoba zaczyna własny łańcuch: wpisuje zdanie albo bierze wylosowane.</li>
          <li>Łańcuchy przechodzą dalej. Na zmianę rysuje się cudzy opis i opisuje cudzy rysunek.</li>
          <li>Widać tylko ostatnie ogniwo, więc nikt nie wie, od czego się zaczęło.</li>
          <li>Każdy etap ma limit czasu. Potem idzie dalej to, co jest na ekranie, choćby pusta kartka.</li>
          <li>W finale łańcuchy pokazują się po kolei na wszystkich telefonach. Tempo ustala osoba, która zaczęła dany łańcuch.</li>
        </ol>
        <p class="rules-note">Dla 4–10 osób, każda ze swoim telefonem. Nie trzeba umieć rysować, a nawet lepiej nie umieć.</p>
      </section>
    </section>`;
}

// ---------- Poczekalnia ----------

function renderLobby() {
  const { settings, players } = table.state;
  const count = Object.keys(players).length;
  const locked = table.isScreen || !table.online ? "disabled" : "";
  const noStore = table.hasItems === false;
  const pace = Z.PACES[settings.pace];
  const note =
    count < Z.MIN_PLAYERS
      ? `Potrzebne są co najmniej ${Z.MIN_PLAYERS} osoby.`
      : count > Z.MAX_PLAYERS
        ? `Gra pierwsze ${Z.MAX_PLAYERS} osób, reszta ogląda.`
        : `${count} ${plural(count, "łańcuch", "łańcuchy", "łańcuchów")} po ${count} ${plural(count, "ogniwie", "ogniwa", "ogniw")}.`;
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Zaraz temperujemy kredki</h1>
      <div class="waiting-grid">
        ${playerList(table, { max: Z.MAX_PLAYERS })}
        <fieldset class="panel gr-pace">
          <legend class="sr">Tempo</legend>
          <h2 class="panel-title" aria-hidden="true">Tempo</h2>
          <div class="pills">
            ${Object.keys(Z.PACES).map((key) => `<label class="pill"><input type="radio" name="pace" value="${key}" ${settings.pace === key ? "checked" : ""} ${locked}><span>${PACE_NAMES[key]}</span></label>`).join("")}
          </div>
          <p class="field-hint">Na rysunek ${clockText(pace.draw * 1000)}, na opis ${clockText(pace.text * 1000)}.</p>
        </fieldset>
      </div>
      ${noStore ? '<p class="panel gr-warning"><strong>Na razie nie da się zagrać.</strong> Rysunki przechodzą przez serwer pokoi, a to połączenie go nie używa. Spróbujcie później albo z innej sieci.</p>' : ""}
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któraś z osób na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${count >= Z.MIN_PLAYERS && table.online && !noStore ? "" : "disabled"}>Start</button>
               <p class="start-note" role="status">${note}</p>`
        }
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  app.querySelectorAll('[name="pace"]').forEach((input) => input.addEventListener("change", () => table.dispatch({ t: "set", pace: input.value })));
  app.querySelector("#start")?.addEventListener("click", () => table.dispatch({ t: "start" }));
}

// ---------- Rysunki ze schowka pokoju ----------

const drawings = new Map(); // klucz → { strokes: kreski albo null, gdy przepadł, busy, tries, at }

function remember(key, strokes) {
  drawings.set(key, { strokes, busy: false, tries: 0, at: 0 });
}

async function fetchDrawing(key) {
  const entry = drawings.get(key) ?? { strokes: undefined, busy: false, tries: 0, at: 0 };
  drawings.set(key, entry);
  if (entry.strokes !== undefined || entry.busy || !table.online || Date.now() - entry.at < RETRY) return;
  entry.busy = true;
  entry.at = Date.now();
  try {
    const text = await table.room.getItem(key);
    if (text !== null) entry.strokes = decode(text);
    else if (++entry.tries >= MAX_TRIES) entry.strokes = null;
  } catch {
    // Brak połączenia: spróbujemy jeszcze raz.
  }
  entry.busy = false;
  if (entry.strokes !== undefined) showDrawings();
}

// Kartka z rysunkiem. live: rysuje się na oczach.
const paper = (key, label, live = false) => `
  <div class="gr-paper">
    <canvas class="gr-pic" data-key="${escape(key)}" ${live ? "data-live" : ""} role="img" aria-label="${escape(label)}"></canvas>
    <p class="gr-paper-note" role="status">Wczytuję rysunek…</p>
  </div>`;
const blankPaper = '<div class="gr-paper is-blank"><p class="gr-paper-note">Pusta kartka</p></div>';

// Maluje wszystkie kartki na ekranie, które czekały na swój rysunek.
function showDrawings() {
  for (const canvas of app.querySelectorAll("canvas[data-key]:not(.is-ready)")) {
    const entry = drawings.get(canvas.dataset.key);
    const note = canvas.nextElementSibling;
    if (entry?.strokes === undefined) fetchDrawing(canvas.dataset.key);
    else if (entry.strokes === null) note.textContent = "Ten rysunek przepadł po drodze.";
    else {
      canvas.classList.add("is-ready");
      note.hidden = true;
      if ("live" in canvas.dataset) replay(canvas, entry.strokes);
      else paint(canvas, entry.strokes);
    }
  }
}

// ---------- Szkic: to, co jest teraz na ekranie ----------

const draftKey = () => `gluchy-rysunek-szkic:${table.code}`;
const stepKey = (game) => `${game.id}:${game.step}`;

function draft() {
  const { ui, state } = table;
  const key = stepKey(state.game);
  if (ui.draft?.key !== key) {
    const saved = readJson(sessionStorage, draftKey());
    ui.draft = saved?.key === key ? { key, text: String(saved.text ?? ""), strokes: decode(saved.strokes) } : { key, text: "", strokes: [] };
    ui.sending = false;
    ui.problem = "";
    ui.triedAt = 0;
  }
  return ui.draft;
}

function keepDraft(change) {
  const mine = Object.assign(draft(), change);
  writeJson(sessionStorage, draftKey(), { key: mine.key, text: mine.text, strokes: encode(mine.strokes) });
  updateWork();
}

// how: "done" – przycisk Gotowe, "late" – minął czas, "draft" – telefon zasypia.
// Wiadomości idą po kolei, więc przy pośpiechu nie czekamy na potwierdzenie, że rysunek dotarł.
async function submit(how) {
  const { ui, state, me } = table;
  const task = state.game && Z.taskOf(state, me.id);
  if (!task || task.done || ui.sending || !table.online) return;
  const { game } = state;
  const { text, strokes } = draft();
  const action = { t: "link", game: game.id, step: game.step, ...(how === "draft" ? { draft: true } : {}) };
  if (task.kind === "text") {
    if (Z.cleanText(text)) table.dispatch({ ...action, text: Z.cleanText(text) });
    return;
  }
  if (!strokes.length) return;
  const key = Z.itemKey(game, task.chain);
  remember(key, strokes);
  const stored = table.room.putItem(key, encode(strokes));
  if (how !== "done") {
    stored.catch(() => {});
    return table.dispatch(action);
  }
  ui.sending = true;
  ui.problem = "";
  updateWork();
  try {
    await stored;
    if (table.isCurrent(ui)) table.dispatch(action);
  } catch {
    ui.problem = "Nie udało się wysłać rysunku. Spróbuj jeszcze raz.";
  }
  ui.sending = false;
  if (table.isCurrent(ui) && table.state.phase === "work") updateWork();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden" || !table.active || !table.me?.id || table.state.phase !== "work") return;
  pad?.finish();
  submit("draft");
});

// ---------- Etapy ----------

let pad = null;

const headMarkup = (game) => `
  <header class="gr-head">
    <p class="gr-step">Etap ${game.step + 1} z ${game.order.length}</p>
    <p class="gr-clock" role="timer" aria-label="Pozostały czas"></p>
  </header>`;

function renderWrite(task) {
  const { game } = table.state;
  const first = !task.from;
  const mounted = table.mount(
    `write:${stepKey(game)}`,
    `<section class="gr-write">
      ${headMarkup(game)}
      <h1 class="gr-title">${first ? "Napisz zdanie" : task.from.blank ? "Co tu mogło być?" : "Co widać na rysunku?"}</h1>
      ${first ? '<p class="gr-lede">Następna osoba je narysuje. Najlepiej, żeby działo się w nim coś dziwnego.</p>' : task.from.blank ? blankPaper : paper(task.from.key, "Rysunek do opisania")}
      <form class="gr-form" novalidate autocomplete="off">
        <label class="field-label" for="sentence">${first || task.from.blank ? "Twoje zdanie" : "Opisz go jednym zdaniem"}</label>
        <textarea class="text-input gr-input" id="sentence" rows="2" maxlength="${Z.MAX_SENTENCE}" enterkeyhint="done" autocapitalize="sentences"
          placeholder="${first ? "np. Kura czeka na windę." : ""}">${escape(draft().text)}</textarea>
        <p class="form-error gr-problem" role="alert"></p>
        <div class="gr-actions">
          <button type="submit" class="btn btn-big gr-done">Gotowe</button>
          ${first ? '<button type="button" class="btn-quiet" id="idea">Wylosuj zdanie</button>' : ""}
        </div>
      </form>
    </section>`,
    (root) => {
      const input = root.querySelector("#sentence");
      const form = root.querySelector(".gr-form");
      input.addEventListener("input", () => keepDraft({ text: input.value }));
      input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.isComposing) return;
        event.preventDefault();
        form.requestSubmit();
      });
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        submit("done");
      });
      root.querySelector("#idea")?.addEventListener("click", () => {
        input.value = pick(ZDANIA.filter((text) => text !== input.value));
        keepDraft({ text: input.value });
      });
      if (matchMedia("(pointer: fine)").matches) input.focus();
    },
  );
  if (mounted) window.scrollTo(0, 0);
  document.body.classList.remove("gr-full");
  updateWork();
}

function renderDraw(task) {
  const { game } = table.state;
  table.mount(
    `draw:${stepKey(game)}`,
    `<section class="gr-draw">
      <div class="gr-top">
        ${headMarkup(game)}
        <h1 class="gr-task">${task.from.blank ? "Pusta kartka. Narysuj, co chcesz." : `<span class="gr-do">Narysuj:</span> ${escape(task.from.text)}`}</h1>
      </div>
      <div class="gr-sheet"><canvas class="gr-canvas" aria-label="Miejsce na rysunek"></canvas></div>
      <div class="gr-tools">
        <div class="gr-colors" role="group" aria-label="Kolor">
          ${COLORS.map(({ name, hex }, i) => `<button type="button" class="gr-color" data-color="${i}" style="--c:${hex}" aria-label="${name}"></button>`).join("")}
        </div>
        <div class="gr-row">
          <button type="button" class="gr-tool" data-width="0" aria-label="Cienka kreska"><span class="gr-dot"></span></button>
          <button type="button" class="gr-tool" data-width="1" aria-label="Gruba kreska"><span class="gr-dot is-thick"></span></button>
          <button type="button" class="gr-tool" data-erase>Gumka</button>
          <button type="button" class="gr-tool" data-undo>Cofnij</button>
          <button type="button" class="btn gr-done">Gotowe</button>
        </div>
        <p class="form-error gr-problem" role="alert"></p>
      </div>
    </section>`,
    (root) => {
      pad = createPad(root.querySelector(".gr-canvas"), { strokes: draft().strokes, onChange: (strokes) => keepDraft({ strokes }) });
      let pen = { color: 0, width: 0 }; // do czego wracamy po gumce
      const choose = (next) => {
        pad.use(next);
        const { color, width, erasing } = pad.tool;
        if (!erasing) pen = { color, width };
        const press = (el, on) => el.setAttribute("aria-pressed", on);
        root.querySelectorAll("[data-color]").forEach((el) => press(el, !erasing && Number(el.dataset.color) === color));
        root.querySelectorAll("[data-width]").forEach((el) => press(el, !erasing && Number(el.dataset.width) === width));
        press(root.querySelector("[data-erase]"), erasing);
        root.querySelector(".gr-tools").style.setProperty("--pen", COLORS[pen.color].hex);
      };
      choose(pen);
      root.querySelector(".gr-tools").addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        const { color, width } = button.dataset;
        if (color) choose({ ...pen, color: Number(color) });
        else if (width) choose({ ...pen, width: Number(width) });
        else if ("erase" in button.dataset) choose({ color: ERASER, width: 2 });
        else if ("undo" in button.dataset) pad.undo();
        else submit("done");
      });
    },
  );
  document.body.classList.add("gr-full");
  updateWork();
}

// Przyciski i komunikaty zmieniają się bez przerysowywania strony.
function updateWork() {
  const { ui, state } = table;
  const button = app.querySelector(".gr-done");
  if (!button || state.phase !== "work") return;
  const mine = draft();
  const drawing = Boolean(app.querySelector(".gr-canvas"));
  button.disabled = !table.online || ui.sending || !(drawing ? mine.strokes.length : Z.cleanText(mine.text));
  button.textContent = ui.sending ? "Wysyłam…" : "Gotowe";
  const undo = app.querySelector("[data-undo]");
  if (undo) undo.disabled = !mine.strokes.length;
  const problem = app.querySelector(".gr-problem");
  problem.textContent = !table.online ? "Brak połączenia. Rób swoje, wyśle się po powrocie." : ui.problem;
  problem.hidden = !problem.textContent;
}

const waitingFor = () => Z.pending(table.state).map((id) => escape(table.nameOf(id)));

function renderWait(task) {
  const { state, me } = table;
  const { game } = state;
  const link = game.chains[task.chain][game.step];
  document.body.classList.remove("gr-full");
  const mounted = table.mount(
    `wait:${stepKey(game)}`,
    `<section class="gr-wait">
      ${headMarkup(game)}
      <h1 class="gr-title">Poszło dalej</h1>
      <p class="gr-lede" role="status"><span id="who"></span></p>
      ${link.kind === "draw" ? paper(link.key, "Twój rysunek") : `<p class="gr-quote">${escape(link.text)}</p>`}
      <p><button type="button" class="btn-quiet" id="redo">Popraw</button></p>
      <div id="share"></div>
    </section>`,
    (root) => root.querySelector("#redo").addEventListener("click", () => table.dispatch({ t: "redo", step: table.state.game.step })),
  );
  if (mounted) window.scrollTo(0, 0);
  const names = waitingFor();
  app.querySelector("#who").innerHTML = names.length ? `Czekamy jeszcze na: <strong>${names.join(", ")}</strong>.` : "";
  app.querySelector("#redo").disabled = !table.online;
  updateShare(`${Object.keys(state.players).join()}:${me.name}`);
  showDrawings();
}

// Kod gry pod spodem przerysowuje się tylko wtedy, gdy zmieni się skład, żeby nie zamykać listy osób.
function updateShare(key) {
  const box = app.querySelector("#share");
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML = table.shareBox();
  table.bindShare();
}

// Wspólny ekran i osoby, które dosiadły się w trakcie.
function renderWatch() {
  const { state } = table;
  const { game } = state;
  document.body.classList.remove("gr-full");
  const kinds = new Set(Z.activePlayers(state).map((id) => Z.taskOf(state, id).kind));
  table.paint(`
    <section class="gr-wait${table.isScreen ? " is-screen" : ""}">
      ${headMarkup(game)}
      <h1 class="gr-title">${game.step === 0 ? "Wszyscy piszą zdania" : kinds.size > 1 ? "Jedni rysują, inni opisują" : kinds.has("draw") ? "Wszyscy rysują" : "Wszyscy opisują rysunki"}</h1>
      <ul class="gr-ready">
        ${Z.activePlayers(state)
          .map((id) => {
            const { done } = Z.taskOf(state, id);
            return `<li class="${done ? "is-done" : ""}">${escape(table.nameOf(id))} <span>${done ? "gotowe" : "pracuje…"}</span></li>`;
          })
          .join("")}
      </ul>
      ${table.isScreen ? "" : '<p class="gr-lede">Tę partię oglądasz. Finał zobaczysz razem z resztą, a zagrasz od następnej.</p>'}
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  tick(table, table.timeLeft());
}

function tick(_, left) {
  const { ui, state } = table;
  if (state.phase === "work" && state.clock) {
    const clock = app.querySelector(".gr-clock");
    if (clock) {
      clock.textContent = clockText(left);
      clock.classList.toggle("is-low", left <= 10_000);
    }
    if (left <= 0 && table.me?.id && !table.isScreen && Date.now() - (ui.triedAt ?? 0) > RETRY) {
      draft();
      ui.triedAt = Date.now();
      pad?.finish();
      submit("late");
    }
  }
  if (app.querySelector("canvas[data-key]:not(.is-ready)")) showDrawings();
}

// ---------- Finał ----------

function linkMarkup(link, live) {
  const name = escape(table.nameOf(link.by));
  const body = link.blank ? blankPaper : link.kind === "draw" ? paper(link.key, `Rysunek: ${table.nameOf(link.by)}`, live) : `<p class="gr-quote">${escape(link.text)}</p>`;
  return `<li class="gr-link"><p class="gr-who"><strong>${name}</strong> ${link.kind === "draw" ? "rysuje" : "pisze"}</p>${body}</li>`;
}

// Rysunki, które zaraz będą potrzebne, żeby finał nie czekał na sieć.
function preload(game, chain) {
  if (chain >= 0) for (const link of Z.links(game, chain)) if (link.key) fetchDrawing(link.key);
}

function renderShow() {
  const { state, me } = table;
  const { game } = state;
  const { chain, links: shown, open } = game.show;
  const list = Z.links(game, chain);
  const owner = game.order[chain];
  document.body.classList.remove("gr-full");
  const mounted = table.mount(
    `show:${game.id}:${chain}`,
    `<section class="gr-show${table.isScreen ? " is-screen" : ""}">
      <p class="gr-step">Łańcuch ${chain + 1} z ${game.order.length}</p>
      <h1 class="gr-title">Zaczyna ${escape(table.nameOf(owner))}</h1>
      <ol class="gr-chain" aria-live="polite"></ol>
      <div class="gr-bar"></div>
    </section>`,
  );
  const feed = app.querySelector(".gr-chain");
  for (let i = feed.children.length; i < shown; i++) feed.insertAdjacentHTML("beforeend", linkMarkup(list[i], i === shown - 1));
  if (mounted && shown === 1) window.scrollTo(0, 0);
  else if (feed.dataset.shown !== String(shown)) feed.lastElementChild.scrollIntoView({ block: "center", behavior: mounted || matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  feed.dataset.shown = shown;

  const next = Z.nextChain(game);
  const label = shown < list.length ? "Dalej" : next >= 0 ? `Następny łańcuch: ${escape(table.nameOf(game.order[next]))}` : "Koniec";
  const bar = app.querySelector(".gr-bar");
  bar.innerHTML =
    Z.canReveal(state, me.id) && !table.isScreen
      ? `<button type="button" class="btn btn-big" id="more" ${table.online ? "" : "disabled"}>${label}</button>`
      : `<p>${open || !state.players[owner] ? "Dalej może nacisnąć każda z osób." : `Tempo ustala ${escape(table.nameOf(owner))}.`}</p>`;
  bar.querySelector("#more")?.addEventListener("click", () => table.dispatch({ t: "more", chain, links: shown }));
  preload(game, chain);
  preload(game, next);
  showDrawings();
}

function renderEnd() {
  const { state, ui } = table;
  const { game } = state;
  document.body.classList.remove("gr-full");
  const chains = game.order.map((_, chain) => chain).filter((chain) => Z.links(game, chain).length);
  if (!chains.includes(ui.browse)) ui.browse = chains[0];
  table.paint(`
    <section class="gr-show${table.isScreen ? " is-screen" : ""}">
      <h1 class="end-title">I tak to się rozeszło</h1>
      <p class="end-lede">Każdy łańcuch możesz jeszcze raz obejrzeć u siebie.</p>
      <div class="pills gr-browse" role="group" aria-label="Łańcuch">
        ${chains.map((chain) => `<label class="pill"><input type="radio" name="chain" id="chain-${chain}" value="${chain}" ${chain === ui.browse ? "checked" : ""}><span>${escape(table.nameOf(game.order[chain]))}</span></label>`).join("")}
      </div>
      <ol class="gr-chain">${Z.links(game, ui.browse).map((link) => linkMarkup(link, false)).join("")}</ol>
      ${table.isScreen ? "" : `<div class="start-bar"><button type="button" class="btn btn-big" id="lobby" ${table.online ? "" : "disabled"}>Jeszcze raz</button></div>`}
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  app.querySelectorAll('[name="chain"]').forEach((input) =>
    input.addEventListener("change", () => {
      ui.browse = Number(input.value);
      renderEnd();
    }),
  );
  app.querySelector("#lobby")?.addEventListener("click", () => table.dispatch({ t: "lobby" }));
  showDrawings();
}

function render() {
  const { state, me, ui } = table;
  const { game, phase } = state;
  // Rysunki z poprzednich partii tylko zajmowałyby miejsce.
  if (game && table.role === "host" && ui.cleared !== game.id) {
    ui.cleared = game.id;
    table.room.clearItems(`${game.id}-`);
  }
  const task = phase === "work" ? Z.taskOf(state, me.id) : null;
  if (task?.kind !== "draw" || task.done) pad = null;
  if (phase === "lobby") {
    document.body.classList.remove("gr-full");
    renderLobby();
  } else if (phase === "show") renderShow();
  else if (phase === "end") renderEnd();
  else if (!task) renderWatch();
  else if (task.done) renderWait(task);
  else if (task.kind === "draw") renderDraw(task);
  else renderWrite(task);
  if (phase === "work" && task) tick(table, table.timeLeft());
  if (phase === "work" && task) preloadFrom(task);
}

const preloadFrom = ({ from }) => from?.key && fetchDrawing(from.key);

table.run();
