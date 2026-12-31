import * as Z from "./zasady.js";
import { createSim } from "./symulacja.js";
import { createArena } from "./arena.js";
import { LOCAL_ID, createRoomGame, escape, keepAwake, plural } from "../../assets/js/room-game.js";

const NEXT_AFTER = 5000;    // tyle widać wynik rundy, zanim zacznie się następna
const TAKE_EVERY = 3000;    // co ile ekran ponawia prośbę o rolę gospodarza
const TAKE_OVER_WAIT = 6000; // tyle dotychczasowy ekran czeka, aż inny odbierze mu arenę
const PINGS = 8;
const PING_WAIT = 1500;
const SLOW_LINK = 110;      // od tylu ms opóźnienia radzimy wolniejsze tempo

const KEYS = [
  { left: "ArrowLeft", right: "ArrowRight", text: "← →" },
  { left: "KeyQ", right: "KeyW", text: "Q W" },
  { left: "KeyV", right: "KeyB", text: "V B" },
  { left: "KeyO", right: "KeyP", text: "O P" },
];
const SPEED_NAMES = { slow: "Spokojne", normal: "Zwykłe", fast: "Szybkie" };
const LENGTH_NAMES = { 3: "Krótka", 5: "Zwykła", 10: "Długa" };
const points = (n) => `${n} ${plural(n, "punkt", "punkty", "punktów")}`;
const upperFirst = (text) => text[0].toUpperCase() + text.slice(1);

// Runda, którą liczy to urządzenie: { key, sim, arena }. Tylko na ekranie.
let runner = null;

// Sterowanie idzie do gospodarza jak każda akcja, ale trafia prosto do symulacji. Stan zostaje ten sam,
// więc nic nie jest rozsyłane.
function reduce(state, action) {
  if (action?.t !== "k") return Z.reduce(state, action);
  runner?.sim.steer(action.by, action.d);
  return state;
}

function openLocal(fresh, saved) {
  if (!fresh && saved?.players && saved.screen?.id === LOCAL_ID) return { ...Z.emptyState(), ...saved };
  let state = { ...Z.emptyState(), screen: { id: LOCAL_ID, live: true } };
  for (let i = 0; i < 2; i++) state = Z.reduce(state, localJoin(i));
  return state;
}
const localJoin = (i) => ({ t: "join", by: `p${i}`, name: upperFirst(Z.KOLORY[i].name) });

const table = createRoomGame({
  slug: "kreski",
  title: "Kreski",
  emptyState: Z.emptyState,
  reduce,
  playing: Z.playing,
  joinTitle: "Telefon zamienia się w pada",
  removeNote: "Jego kreska zostanie na arenie jako przeszkoda.",
  screenHost: true,
  onStatus: syncScreen,
  onScreenLeave() {
    steppedDown = table.me.id;
    table.dispatch({ t: "screenoff" });
  },
  onLeave: stopRound,
  local: { hash: "klawiatura", open: openLocal },
  renderStart,
  render,
});
const { app } = table;

// To urządzenie pokazuje arenę: ekran w pokoju albo gra na jednej klawiaturze.
const isStage = () => table.isLocal || (table.isScreen && table.state.screen?.id === table.me.id);
keepAwake(() => table.active && ["play", "round"].includes(table.state.phase));

// ---------- Kto jest ekranem i kto trzyma pokój ----------

let askedAt = 0;
let waitingFor = null; // { id, since } inny ekran, który zgłosił się po arenę
let steppedDown = null; // ten ekran właśnie dołącza jako gracz

function syncScreen() {
  if (!table.active || table.isLocal || !table.online) return;
  const { screen } = table.state;
  const { me } = table;
  if (!table.isScreen) {
    // Gospodarzem został telefon, więc ekranu nie ma w pokoju.
    if (table.role === "host" && screen?.live) table.dispatch({ t: "gone" });
    return;
  }
  if (me.id === steppedDown) return;
  if (table.role !== "host") {
    if (screen?.id === me.id) {
      if (Date.now() - askedAt < TAKE_EVERY) return;
      askedAt = Date.now();
      table.room.takeHost();
    } else if (!screen?.live) table.dispatch({ t: "screen", live: false });
    return;
  }
  if (screen && screen.id !== me.id) {
    // Rolę gospodarza dostaje się po zniknięciu poprzedniego, czyli tamten ekran już nie działa.
    if (screen.live) return table.dispatch({ t: "gone" });
    // Inny ekran zgłosił się i zaraz odbierze pokój. Gdy nie przyjdzie, arena zostaje tutaj.
    if (waitingFor?.id !== screen.id) waitingFor = { id: screen.id, since: Date.now() };
    if (Date.now() - waitingFor.since < TAKE_OVER_WAIT) return;
  }
  waitingFor = null;
  if (screen?.id !== me.id || !screen.live) table.dispatch({ t: "screen", live: true });
}

// ---------- Runda na ekranie ----------

function stopRound() {
  runner?.arena.destroy();
  runner = null;
}

function syncRound() {
  const { state } = table;
  const { game, phase } = state;
  if (phase !== "play" || !isStage()) {
    // Po rundzie obraz zostaje pod wynikiem, a znika dopiero z nową rundą albo widokiem.
    if (!["play", "round"].includes(phase) || !isStage()) stopRound();
    return;
  }
  const key = `${table.code}:${game.move}:${Z.roundKey(game)}`;
  if (runner?.key !== key) {
    stopRound();
    // Ta strona nie widziała początku rundy, więc nie zna kresek.
    if (game.out.length) return table.dispatch({ t: "restart", key: Z.roundKey(game) });
    if (!table.isLocal && table.role !== "host") return;
    const sim = createSim(game.order, { speed: Z.SPEEDS[state.settings.speed] });
    const looks = Object.fromEntries(game.order.map((id) => [id, { name: game.names[id], color: Z.KOLORY[game.colors[id]].hex }]));
    const canvas = app.querySelector(".kr-canvas");
    runner = { key, sim, arena: createArena(canvas, { sim, looks, onOut: (ids) => table.dispatch({ t: "out", key: Z.roundKey(game), ids }) }) };
  }
  for (const snake of runner.sim.snakes) if (snake.alive && !game.order.includes(snake.id)) runner.sim.kill(snake.id);
  runner.arena.pause(!table.online);
}

// Następna runda zaczyna się sama, a nieudane prośby o pokój się powtarzają.
setInterval(() => {
  if (!table.active) return;
  syncScreen();
  const { ui, state } = table;
  if (state.phase === "round" && isStage() && ui.nextAt && Date.now() > ui.nextAt) table.dispatch({ t: "next", round: state.game.round });
}, 400);

// ---------- Klawiatura ----------

const held = new Set();
function onKey(event) {
  if (!table.active || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  const { state } = table;
  const player = table.isLocal ? KEYS.findIndex(({ left, right }) => [left, right].includes(event.code)) : event.code.startsWith("Arrow") ? 0 : -1;
  if (player < 0 || state.phase !== "play") return;
  event.preventDefault();
  if (event.type === "keydown") held.add(event.code);
  else held.delete(event.code);
  const { left, right } = KEYS[player];
  const turn = (held.has(right) ? 1 : 0) - (held.has(left) ? 1 : 0);
  if (table.isLocal) runner?.sim.steer(`p${player}`, turn);
  else if (!table.isScreen) steer(turn);
}
document.addEventListener("keydown", onKey);
document.addEventListener("keyup", onKey);
window.addEventListener("blur", () => held.clear());

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  document.body.classList.remove("kr-full");
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Kreski</h1>
      <p class="start-lede">Twoja kreska cały czas rośnie, a ty tylko skręcasz. Wjedziesz w ścianę albo w czyjąś kreskę i odpadasz. Arena jest na wspólnym ekranie, a telefon ma dwa przyciski: w lewo i w prawo.</p>
      <div class="modes">
        <section class="mode">
          <h2 class="mode-title">Wspólny ekran i telefony</h2>
          <p class="mode-text">Od 2 do 8 osób. Otwórz tę stronę na telewizorze albo laptopie i tam załóż pokój: to urządzenie pokaże arenę. Telefony dołączają kodem QR.</p>
          ${lobbySlots}
        </section>
        <section class="mode">
          <h2 class="mode-title">Jedna klawiatura</h2>
          <p class="mode-text">Dla 2–4 osób przy jednym komputerze. Działa bez internetu.</p>
          <a class="btn" href="#klawiatura-nowa">Gramy na klawiaturze</a>
        </section>
      </div>
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Wszyscy ruszają naraz z losowych miejsc. Przed startem widać imiona i strzałki.</li>
          <li>Kreska jedzie sama ze stałą prędkością. Trzymaj lewą albo prawą połowę telefonu, żeby skręcać.</li>
          <li>Co jakiś czas w kresce powstaje przerwa, przez którą da się prześlizgnąć.</li>
          <li>Za każdą osobę, która odpadła przed tobą, dostajesz punkt. Runda trwa, aż zostanie jedna osoba.</li>
          <li>Wygrywa, kto pierwszy dobije do celu, zwykle 5 punktów razy liczba osób.</li>
        </ol>
      </section>
    </section>`;
}

// ---------- Poczekalnia ----------

const chip = (color) => `<span class="kr-chip" style="--c:${Z.KOLORY[color]?.hex ?? "transparent"}"></span>`;

function playersPanel() {
  const { state, me } = table;
  const list = Object.entries(state.players);
  return `
    <div class="panel">
      <h2 class="panel-title">Gracze <span class="panel-count">${list.length}</span></h2>
      <ol class="kr-players">
        ${
          list
            .map(([id, p], i) => `<li>${chip(p.color)}<span>${escape(p.name)}${id === me.id ? ' <span class="tag">ty</span>' : ""}</span><span class="kr-note">${table.isLocal ? `klawisze ${KEYS[i].text}` : (Z.KOLORY[p.color]?.name ?? "czeka na miejsce")}</span></li>`)
            .join("") || '<li class="muted">Nikt jeszcze nie dołączył.</li>'
        }
      </ol>
      ${
        table.isLocal
          ? `<div class="pills kr-count" role="group" aria-label="Liczba osób">${[2, 3, 4].map((n) => `<label class="pill"><input type="radio" name="count" value="${n}" ${list.length === n ? "checked" : ""}><span>${n} osoby</span></label>`).join("")}</div>`
          : !table.isScreen && state.players[me.id]
            ? '<button type="button" class="btn-quiet btn-small" id="color">Zmień mój kolor</button>'
            : ""
      }
    </div>`;
}

function renderLobby() {
  document.body.classList.remove("kr-full");
  const { state, ui } = table;
  const { settings, screen } = state;
  const count = Object.values(state.players).filter((p) => p.color !== null).length;
  const can = table.online && (table.isLocal || !table.isScreen || isStage());
  const enough = count >= Z.MIN_PLAYERS;
  const set = (name, value, label, on) => `<label class="pill"><input type="radio" name="${name}" value="${value}" ${on ? "checked" : ""} ${can ? "" : "disabled"}><span>${label}</span></label>`;
  const goal = settings.length * Math.max(count, Z.MIN_PLAYERS);
  const note = !screen?.live
    ? table.isScreen
      ? "Łączę ekran z pokojem…"
      : "Brakuje wspólnego ekranu. Otwórzcie grę na telewizorze albo laptopie, wpiszcie kod i wybierzcie „Ustaw jako wspólny ekran”."
    : enough
      ? `Gracie do ${points(goal)}.`
      : "Potrzebne są co najmniej dwie osoby.";
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">${table.isLocal ? "Ręce na klawiaturę" : "Zbieramy kreski"}</h1>
      <div class="waiting-grid">
        ${playersPanel()}
        <div class="panel">
          <fieldset class="kr-set"><legend class="panel-title">Tempo</legend><div class="pills">${Object.keys(Z.SPEEDS).map((key) => set("speed", key, SPEED_NAMES[key], settings.speed === key)).join("")}</div></fieldset>
          <fieldset class="kr-set"><legend class="panel-title">Partia</legend><div class="pills">${Z.LENGTHS.map((n) => set("length", n, LENGTH_NAMES[n], settings.length === n)).join("")}</div></fieldset>
        </div>
      </div>
      <div class="start-bar">
        <button type="button" class="btn btn-big" id="start" ${enough && can && screen?.live ? "" : "disabled"}>Start</button>
        <p class="start-note" role="status">${note}</p>
      </div>
      ${otherScreenNote()}
      ${
        !table.isLocal && !table.isScreen && screen?.live
          ? `<div class="kr-probe"><button type="button" class="btn-quiet btn-small" id="probe" ${ui.probe || !table.online ? "disabled" : ""}>Sprawdź opóźnienie</button><p role="status">${probeText()}</p></div>`
          : ""
      }
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  bindTakeover();
  app.querySelector("#start").addEventListener("click", () => table.dispatch({ t: "start" }));
  app.querySelector("#color")?.addEventListener("click", () => table.dispatch({ t: "color" }));
  app.querySelector("#probe")?.addEventListener("click", startProbe);
  app.querySelectorAll('[name="speed"]').forEach((input) => input.addEventListener("change", () => table.dispatch({ t: "set", speed: input.value })));
  app.querySelectorAll('[name="length"]').forEach((input) => input.addEventListener("change", () => table.dispatch({ t: "set", length: Number(input.value) })));
  app.querySelectorAll('[name="count"]').forEach((input) =>
    input.addEventListener("change", () => {
      const wanted = Number(input.value);
      for (let i = 2; i < 4; i++) {
        const here = Boolean(table.state.players[`p${i}`]);
        if (i < wanted && !here) table.dispatch(localJoin(i));
        if (i >= wanted && here) table.dispatch({ t: "remove", id: `p${i}` });
      }
    }),
  );
}

// ---------- Pomiar opóźnienia ----------
// Telefon → serwer → ekran → serwer → telefon. Skręt pokonuje tylko pierwszą połowę tej drogi.

function startProbe() {
  const { ui } = table;
  ui.probe = { n: Math.floor(Math.random() * 1e6), samples: [], sent: 0 };
  ui.latency = null;
  sendPing(ui);
}

function sendPing(ui) {
  const { probe } = ui;
  probe.n++;
  probe.sent = performance.now();
  clearTimeout(probe.timer);
  probe.timer = setTimeout(() => table.isCurrent(ui) && finishProbe(ui), PING_WAIT);
  table.dispatch({ t: "ping", n: probe.n });
}

function checkProbe() {
  const { ui, state, me } = table;
  const { probe } = ui;
  if (!probe || state.pong?.id !== me.id || state.pong.n !== probe.n) return;
  probe.samples.push(performance.now() - probe.sent);
  if (probe.samples.length < PINGS) sendPing(ui);
  else finishProbe(ui);
}

function finishProbe(ui) {
  const samples = ui.probe.samples.sort((a, b) => a - b);
  clearTimeout(ui.probe.timer);
  ui.latency = samples.length ? Math.round(samples[samples.length >> 1] / 2) : -1;
  ui.probe = null;
  queueMicrotask(() => table.isCurrent(ui) && table.state.phase === "lobby" && table.render());
}

function probeText() {
  const { ui } = table;
  if (ui.probe) return "Mierzę…";
  if (ui.latency === undefined || ui.latency === null) return "";
  if (ui.latency < 0) return "Ekran nie odpowiedział. Spróbuj jeszcze raz.";
  return `Od dotknięcia do skrętu mija ok. ${ui.latency} ms. ${ui.latency > SLOW_LINK ? "To sporo, więc lepsze będzie spokojne tempo." : "Można grać."}`;
}

// ---------- Drugi ekran ----------

function otherScreenNote() {
  if (!table.isScreen || isStage()) return "";
  return `<div class="panel kr-other"><p>Arenę pokazuje inny ekran w tym pokoju.</p><button type="button" class="btn" id="takeover" ${table.online ? "" : "disabled"}>Pokazuj tutaj</button></div>`;
}

function bindTakeover() {
  app.querySelector("#takeover")?.addEventListener("click", () => {
    askedAt = 0;
    table.dispatch({ t: "screen", live: false, force: true });
  });
}

// ---------- Arena ----------

function renderStage() {
  const { state, ui } = table;
  const { game, phase } = state;
  document.body.classList.add("kr-full");
  table.mount(
    `stage:${table.code}`,
    `<section class="kr-stage">
      <div class="kr-bar"><ol class="kr-board"></ol>
        <div class="kr-tools">
          ${document.fullscreenEnabled ? '<button type="button" class="btn-quiet btn-small" id="full">Pełny ekran</button>' : ""}
          <button type="button" class="btn-quiet btn-small" id="stop">Zakończ</button>
        </div>
      </div>
      <div class="kr-arena"><canvas class="kr-canvas" aria-label="Arena"></canvas><div class="kr-over" role="status"></div></div>
    </section>`,
    (root) => {
      root.querySelector("#stop").addEventListener("click", () => confirm("Zakończyć partię dla wszystkich?") && table.dispatch({ t: "stop" }));
      root.querySelector("#full")?.addEventListener("click", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
    },
  );
  if (phase === "round" && ui.shown !== game.round) {
    ui.shown = game.round;
    ui.nextAt = Date.now() + NEXT_AFTER;
  }
  if (phase === "play") ui.shown = ui.nextAt = null;

  app.querySelector(".kr-board").innerHTML = Z.standings(game)
    .map(({ id, score }) => `<li class="${phase === "play" && Z.isOut(game, id) ? "is-out" : ""}">${chip(game.colors[id])}<span>${escape(game.names[id])}</span><b>${score}</b></li>`)
    .join("") + `<li class="kr-goal">do ${game.goal}</li>`;
  const over = app.querySelector(".kr-over");
  over.innerHTML = !table.online
    ? '<p class="kr-card"><strong>Brak połączenia</strong> Gra czeka, aż wróci.</p>'
    : phase === "round"
      ? `<div class="kr-card"><h2>Runda ${game.round}</h2><ol>${Z.standings(game).map(({ id, score, gained }) => `<li>${chip(game.colors[id])}<span>${escape(game.names[id])}</span><em>+${gained}</em><b>${score}</b></li>`).join("")}</ol><p>Zaraz następna runda. Gracie do ${game.goal}.</p></div>`
      : "";
  syncRound();
}

// ---------- Telefon jako pad ----------

let sentTurn = 0;
function steer(turn) {
  if (turn === sentTurn) return;
  sentTurn = turn;
  table.dispatch({ t: "k", d: turn });
}

function bindPad(pad) {
  const fingers = new Map(); // który palec trzyma którą stronę, ostatni wygrywa
  const update = () => {
    const turn = [...fingers.values()].at(-1) ?? 0;
    pad.dataset.turn = turn;
    steer(turn);
  };
  const side = (event) => (event.clientX < pad.clientWidth / 2 ? -1 : 1);
  pad.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button, a")) return;
    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    fingers.delete(event.pointerId);
    fingers.set(event.pointerId, side(event));
    update();
  });
  pad.addEventListener("pointermove", (event) => {
    if (!fingers.has(event.pointerId) || fingers.get(event.pointerId) === side(event)) return;
    fingers.set(event.pointerId, side(event));
    update();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    pad.addEventListener(type, (event) => fingers.delete(event.pointerId) && update());
  pad.addEventListener("contextmenu", (event) => event.preventDefault());
}

function renderPad() {
  const { state, ui, me } = table;
  const { game, phase, screen } = state;
  document.body.classList.add("kr-full");
  const color = Z.KOLORY[game.colors[me.id]] ?? Z.KOLORY[0];
  const mounted = table.mount(
    `pad:${table.code}`,
    `<section class="kr-pad" data-turn="0">
      <div class="kr-pad-top"><p class="kr-pad-name"></p><p class="kr-pad-score"></p></div>
      <div class="kr-half is-left" aria-hidden="true"><svg viewBox="0 0 60 60"><path d="M40 8 16 30l24 22"/></svg></div>
      <div class="kr-half is-right" aria-hidden="true"><svg viewBox="0 0 60 60"><path d="m20 8 24 22-24 22"/></svg></div>
      <div class="kr-pad-note" role="status"></div>
    </section>`,
    (root) => bindPad(root.querySelector(".kr-pad")),
  );
  if (mounted) {
    sentTurn = 0;
    ui.outSeen = null;
  }
  const pad = app.querySelector(".kr-pad");
  const inRound = game.order.includes(me.id);
  const out = inRound && Z.isOut(game, me.id);
  const waiting = !screen?.live;
  pad.style.setProperty("--c", color.hex);
  pad.classList.toggle("is-idle", waiting || !table.online || phase !== "play" || !inRound || out);
  app.querySelector(".kr-pad-name").textContent = table.nameOf(me.id);
  app.querySelector(".kr-pad-score").textContent = inRound ? `${points(game.scores[me.id])} z ${game.goal}` : "";

  const roundId = Z.roundKey(game);
  if (out && ui.outSeen !== roundId) {
    ui.outSeen = roundId;
    navigator.vibrate?.(220);
  }
  const place = game.order.length - game.out.slice(0, game.out.findIndex((group) => group.includes(me.id)) + 1).flat().length + 1;
  const note = !table.online
    ? "<strong>Brak połączenia</strong><span>Łączę się ponownie…</span>"
    : waiting
      ? `<strong>Gra czeka na ekran</strong><span>Punkty zostają, a przerwana runda zacznie się od nowa. Jeśli tamto urządzenie nie wróci, otwórzcie grę na innym, wpiszcie kod <b>${table.code}</b> i ustawcie je jako wspólny ekran.</span><button type="button" class="btn" data-do="stop">Zakończ partię</button>`
      : !inRound
        ? "<strong>Wchodzisz od następnej rundy</strong><span>Na razie patrz na ekran.</span>"
        : phase === "round"
          ? `<strong>+${points(game.gained[me.id])}</strong><span>${Z.standings(game).map(({ id, score }) => `${escape(game.names[id])} ${score}`).join(" · ")}</span><button type="button" class="btn" data-do="next">Następna runda</button>`
          : out
            ? `<strong>Odpadasz na ${place}. miejscu</strong><span>${points(game.out.slice(0, game.out.findIndex((group) => group.includes(me.id))).flat().length)} w tej rundzie. Patrz, co się dzieje na ekranie.</span>`
            : "";
  const box = app.querySelector(".kr-pad-note");
  if (box.dataset.html !== note) {
    box.dataset.html = note;
    box.innerHTML = note;
    box.querySelector('[data-do="next"]')?.addEventListener("click", () => table.dispatch({ t: "next", round: table.state.game.round }));
    box.querySelector('[data-do="stop"]')?.addEventListener("click", () => confirm("Zakończyć partię dla wszystkich?") && table.dispatch({ t: "stop" }));
  }
  box.hidden = !note;
}

// ---------- Koniec ----------

function renderEnd() {
  document.body.classList.remove("kr-full");
  const { state, me } = table;
  const { game } = state;
  const won = Z.winner(game) ?? Z.standings(game)[0].id;
  const can = table.online && (table.isLocal || !table.isScreen || isStage());
  table.paint(`
    <section class="kr-end">
      <h1 class="end-title">${won === me.id ? "Wygrywasz!" : `Wygrywa ${escape(table.nameOf(won))}`}</h1>
      <p class="end-lede">Po ${game.round} ${plural(game.round, "rundzie", "rundach", "rundach")}, do ${points(game.goal)}.</p>
      <ol class="standings">
        ${Z.standings(game).map(({ id, score, place }) => `<li class="${id === me.id ? "is-me" : ""}"><span class="st-place">${place}.</span><span class="st-name">${chip(game.colors[id])} ${escape(table.nameOf(id))}</span><strong>${points(score)}</strong></li>`).join("")}
      </ol>
      <div class="start-bar"><button type="button" class="btn btn-big" id="lobby" ${can ? "" : "disabled"}>Jeszcze raz</button></div>
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  app.querySelector("#lobby").addEventListener("click", () => table.dispatch({ t: "lobby" }));
}

// Ekran, który nie pokazuje areny, bo robi to inny.
function renderSpare() {
  document.body.classList.remove("kr-full");
  table.paint(`<section class="waiting"><h1 class="waiting-title">Gra trwa</h1>${otherScreenNote()}${table.shareBox()}</section>`);
  table.bindShare();
  bindTakeover();
}

function render() {
  const { phase } = table.state;
  checkProbe();
  syncScreen();
  if (phase === "lobby") renderLobby();
  else if (phase === "end") renderEnd();
  else if (isStage()) renderStage();
  else if (table.isScreen) renderSpare();
  else renderPad();
  if (phase !== "play") syncRound();
}

table.run();
