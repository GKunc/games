import * as Z from "./zasady.js";
import { SKALE } from "./skale.js";
import { dialMarkup, setNeedle, valueAt, zonesMarkup } from "./tarcza.js";
import { createRoomGame, escape, keepAwake, plural, readJson, writeJson } from "../../assets/js/room-game.js";

const SEEN_KEY = "na-skali-pokazane"; // skale, które były już na tym telefonie, także w innych pokojach
const SEND_EVERY = 250; // co ile telefon wysyła położenie wskazówki w czasie przesuwania
const OF_TEAM = ["Lisów", "Żab"];
const points = (n) => `${n} ${plural(n, "punkt", "punkty", "punktów")}`;

const table = createRoomGame({
  slug: "na-skali",
  title: "Na skali",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  joinTitle: "Na jakiej fali nadajesz?",
  removeNote: "Jeśli w drużynie zostanie jedna osoba, wrócicie do poczekalni.",
  renderStart,
  render,
});
const { app } = table;
keepAwake(() => app.dataset.view?.startsWith("round"));

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Na skali</h1>
      <p class="start-lede">Gdzieś między „zimne” a „gorące” jest ukryty punkt. Jedna osoba go widzi i podaje jedno hasło, a drużyna kłóci się, jak gorąca jest właściwie zupa.</p>
      ${lobbySlots}
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Gracie w dwóch drużynach, po co najmniej dwie osoby. W każdej rundzie podpowiada ktoś inny.</li>
          <li>Podpowiadający widzi skalę i ukryty cel. Podaje jedno hasło, które jego zdaniem leży dokładnie w tym miejscu.</li>
          <li>Drużyna naradza się na głos, przesuwa wskazówkę i zatwierdza.</li>
          <li>Druga drużyna obstawia, czy cel jest na lewo, czy na prawo od wskazówki.</li>
          <li>Za trafienie są 4, 3 albo 2 punkty, zależnie od odległości. Druga drużyna dostaje 1 punkt za dobrą stronę, chyba że padło trafienie za 4.</li>
          <li>Gracie do ${Z.GOAL} punktów.</li>
        </ol>
        <p class="rules-note">Laptop albo telewizor można dołączyć jako wspólny ekran z dużą tarczą.</p>
      </section>
    </section>`;
}

// ---------- Poczekalnia ----------

function renderLobby() {
  const { state, me } = table;
  const count = Object.keys(state.players).length;
  const canAct = !table.isScreen && table.online;
  const team = (t) => {
    const ids = Z.teamOf(state, t);
    return `
      <section class="panel ns-team is-${t ? "b" : "a"}">
        <h2 class="panel-title">${Z.TEAMS[t]} <span class="panel-count">${ids.length}</span></h2>
        <ul class="ns-members">
          ${
            ids
              .map(
                (id) => `<li><span>${escape(state.players[id].name)}${id === me.id ? ' <span class="tag">ty</span>' : ""}</span>
                  ${canAct ? `<button type="button" class="btn-quiet btn-small" data-move-to="${1 - t}" data-id="${escape(id)}">do ${OF_TEAM[1 - t]}</button>` : ""}</li>`,
              )
              .join("") || '<li class="muted">Nikogo tu nie ma.</li>'
          }
        </ul>
      </section>`;
  };
  const ready = Z.teamsReady(state);
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Dzielcie się na drużyny</h1>
      <div class="ns-teams">${team(0)}${team(1)}</div>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${ready && canAct ? "" : "disabled"}>Start</button>
               <button type="button" class="btn-quiet" id="shuffle" ${count > 2 && canAct ? "" : "disabled"}>Losuj drużyny</button>
               <p class="start-note" role="status">${ready ? "Zacząć może każdy z graczy." : "W każdej drużynie muszą być co najmniej dwie osoby."}</p>`
        }
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  app.querySelectorAll("[data-move-to]").forEach((button) =>
    button.addEventListener("click", () => table.dispatch({ t: "team", id: button.dataset.id, team: Number(button.dataset.moveTo) })),
  );
  app.querySelector("#start")?.addEventListener("click", () => table.play({ t: "start", seen: readJson(localStorage, SEEN_KEY) ?? [] }));
  app.querySelector("#shuffle")?.addEventListener("click", () => table.dispatch({ t: "shuffle" }));
}

// ---------- Runda ----------
// Strona powstaje raz na skalę. Potem zmienia się tylko to, co trzeba, żeby wskazówka szła płynnie,
// a pisane hasło nie znikało.

const scoreMarkup = (game) => `
  ${[0, 1].map((t) => `<p class="ns-score is-${t ? "b" : "a"} ${game.team === t ? "is-now" : ""}"><span>${Z.TEAMS[t]}</span> <strong>${game.scores[t]}</strong></p>`).join("")}`;

function renderRound() {
  const { ui, state } = table;
  const { game } = state;
  const [left, right] = SKALE[game.scale];
  const mounted = table.mount(
    `round:${game.round}:${game.scale}`,
    `<section class="ns ${table.isScreen ? "is-screen" : ""}">
      <div class="ns-scores" aria-label="Punkty, gra się do ${Z.GOAL}"></div>
      <p class="ns-status" role="status"></p>
      <p class="ns-clue"></p>
      ${dialMarkup()}
      <div class="ns-ends"><p><span aria-hidden="true">←</span> ${escape(left)}</p><p>${escape(right)} <span aria-hidden="true">→</span></p></div>
      <p class="ns-mover"></p>
      <div class="ns-controls"></div>
      ${table.shareBox()}
    </section>`,
    (root) => {
      table.bindShare();
      bindDial(root.querySelector(".ns-dial"));
      root.querySelector(".ns-controls").addEventListener("click", onControl);
      root.querySelector(".ns-controls").addEventListener("submit", onClue);
    },
  );
  if (mounted) {
    ui.controls = null;
    ui.drag = null;
    ui.needle = null;
    window.scrollTo(0, 0);
  }
  updateRound();
}

function updateRound() {
  const { ui, state, me } = table;
  const { game, phase } = state;
  const root = app.querySelector(".ns");
  const svg = root.querySelector(".ns-dial");
  const giver = escape(table.nameOf(game.giver));
  const mine = table.isScreen ? null : state.players[me.id]?.team;
  const isGiver = me.id === game.giver;
  const aiming = Z.canAim(state, me.id) && table.online;
  const team = Z.TEAMS[game.team];
  const rival = Z.TEAMS[1 - game.team];

  root.querySelector(".ns-scores").innerHTML = scoreMarkup(game);
  root.querySelector(".ns-status").innerHTML = {
    clue: isGiver ? "Tylko ty widzisz cel. Wymyśl hasło, które leży dokładnie tam." : `Podpowiada <strong>${giver}</strong> (${team}).`,
    guess: isGiver
      ? "Teraz nic nie mów i nie rób min."
      : mine === game.team
        ? "Naradźcie się na głos i ustawcie wskazówkę."
        : `${team} ustawiają wskazówkę. Zaraz obstawicie stronę.`,
    bet: mine === 1 - game.team ? "Cel jest na lewo czy na prawo od wskazówki?" : `${rival} obstawiają, po której stronie jest cel.`,
    reveal: phase === "reveal" && revealText(game),
  }[phase];
  const clue = root.querySelector(".ns-clue");
  clue.innerHTML = phase === "clue" ? "" : game.clue ? `<span class="ns-word">${escape(game.clue)}</span>` : `<span class="ns-aloud">Hasło padło na głos</span>`;
  clue.hidden = phase === "clue";

  // Cel: u podpowiadającego od początku, u reszty dopiero po odsłonięciu.
  const open = phase === "reveal" || isGiver;
  const zones = root.querySelector(".ns-zones");
  const wanted = open ? String(game.target) : "";
  if (zones.dataset.target !== wanted) {
    zones.innerHTML = open ? zonesMarkup(game.target) : "";
    zones.dataset.target = wanted;
  }
  svg.classList.toggle("is-open", open);
  svg.classList.toggle("is-aiming", aiming);
  svg.classList.toggle("has-needle", phase !== "clue");
  svg.tabIndex = aiming ? 0 : -1;
  svg.setAttribute("aria-disabled", String(!aiming));
  svg.setAttribute("aria-valuetext", `${Math.round(game.needle)} na skali od „${SKALE[game.scale][0]}” do „${SKALE[game.scale][1]}”`);
  // Własny ruch jest na ekranie od razu, więc jego spóźnione echo pomijamy.
  const echo = game.mover === me.id && Date.now() - (ui.movedAt ?? 0) < 1200;
  if (!ui.drag && !echo && ui.needle !== game.needle) {
    ui.needle = game.needle;
    setNeedle(svg, game.needle);
  }
  root.querySelector(".ns-mover").textContent =
    phase === "guess" && game.mover ? `Ostatni ruch: ${game.mover === me.id ? "ty" : table.nameOf(game.mover)}` : "";

  const key = [phase, isGiver, mine, game.side, game.swapped, table.online].join();
  if (ui.controls !== key) {
    ui.controls = key;
    root.querySelector(".ns-controls").innerHTML = controls();
  }
}

function revealText({ gain, team, scores }) {
  const hit = gain.points ? `<strong>${points(gain.points)} dla ${OF_TEAM[team]}!</strong>` : `<strong>Pudło.</strong> ${Z.TEAMS[team]} bez punktów.`;
  const other = gain.other ? ` ${Z.TEAMS[1 - team]} dobrze obstawiły stronę: 1 punkt.` : "";
  return `${hit}${other}${Math.max(...scores) >= Z.GOAL && scores[0] === scores[1] ? " Remis, więc gracie dalej." : ""}`;
}

function controls() {
  const { state, me } = table;
  const { game, phase } = state;
  if (table.isScreen) return "";
  const off = table.online ? "" : "disabled";
  if (Z.canGive(state, me.id)) {
    return `
      <form class="ns-form" novalidate>
        <label class="field-label" for="clue">Twoje hasło <span class="field-hint">(puste: powiesz je na głos)</span></label>
        <div class="join-row">
          <input class="text-input" id="clue" maxlength="${Z.MAX_CLUE}" autocomplete="off" enterkeyhint="done" placeholder="np. letnia herbata">
          <button type="submit" class="btn" ${off}>Podaję</button>
        </div>
        <p class="ns-tip-text">Bez liczb, bez słów ze skali i bez „prawie” ani „trochę”.</p>
        ${game.swapped ? '<p class="ns-tip-text">Skala była już wymieniona w tej rundzie.</p>' : `<button type="button" class="btn-quiet" data-do="swap" ${off}>Nie mam pomysłu, wymień skalę</button>`}
      </form>`;
  }
  if (Z.canAim(state, me.id)) return `<button type="button" class="btn btn-big" data-do="lock" ${off}>Zatwierdzamy</button>`;
  if (Z.canBet(state, me.id)) {
    const side = (value, label) =>
      `<button type="button" class="btn ns-side ${game.side === value ? "is-on" : ""}" data-side="${value}" aria-pressed="${game.side === value}" ${off}>${label}</button>`;
    return `
      <div class="ns-sides">${side("left", "← Na lewo")}${side("right", "Na prawo →")}</div>
      <button type="button" class="btn btn-big" data-do="reveal" ${game.side && table.online ? "" : "disabled"}>Odsłaniamy</button>`;
  }
  if (phase === "reveal") return `<button type="button" class="btn btn-big" data-do="next" ${off}>${Z.winner(game) === null ? "Następna runda" : "Zobacz wynik"}</button>`;
  return "";
}

function onControl(event) {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.side) table.dispatch({ t: "side", side: button.dataset.side });
  else if (button.dataset.do) table.play({ t: button.dataset.do });
}

function onClue(event) {
  event.preventDefault();
  table.play({ t: "clue", text: event.target.querySelector("#clue").value });
}

// ---------- Przesuwanie wskazówki ----------

function bindDial(svg) {
  const { ui } = table;
  let sentAt = 0;
  let timer = null;
  const send = () => {
    clearTimeout(timer);
    timer = null;
    sentAt = Date.now();
    if (table.isCurrent(ui) && table.state.phase === "guess") table.dispatch({ t: "aim", at: ui.needle, round: table.state.game.round });
  };
  // Każda akcja rozsyła cały stan do wszystkich, więc w czasie ruchu wystarczą cztery na sekundę.
  const move = (value) => {
    ui.needle = Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
    ui.movedAt = Date.now();
    setNeedle(svg, ui.needle);
    timer ??= setTimeout(send, Math.max(0, SEND_EVERY - (Date.now() - sentAt)));
  };
  const active = () => svg.classList.contains("is-aiming");

  svg.addEventListener("pointerdown", (event) => {
    if (!active() || event.button) return;
    event.preventDefault();
    svg.focus({ preventScroll: true });
    svg.setPointerCapture(event.pointerId);
    ui.drag = event.pointerId;
    svg.classList.add("is-dragging");
    move(valueAt(svg, event.clientX, event.clientY));
  });
  svg.addEventListener("pointermove", (event) => {
    if (ui.drag !== event.pointerId) return;
    if (active()) move(valueAt(svg, event.clientX, event.clientY));
  });
  const release = (event) => {
    if (ui.drag !== event.pointerId) return;
    ui.drag = null;
    svg.classList.remove("is-dragging");
    if (active()) send();
  };
  svg.addEventListener("pointerup", release);
  svg.addEventListener("pointercancel", release);
  svg.addEventListener("keydown", (event) => {
    if (!active()) return;
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5, Home: -100, End: 100 }[event.key];
    if (!step) return;
    event.preventDefault();
    move((ui.needle ?? table.state.game.needle) + step);
  });
}

// ---------- Koniec ----------

function renderEnd() {
  const { game } = table.state;
  const won = Z.winner(game) ?? 0;
  const mine = table.isScreen ? null : table.state.players[table.me.id]?.team;
  table.paint(`
    <section class="ns-end">
      <h1 class="end-title">${mine === won ? "Wygrywacie!" : `Wygrywają ${Z.TEAMS[won]}`}</h1>
      <p class="end-lede">Po ${game.round} ${plural(game.round, "rundzie", "rundach", "rundach")}.</p>
      <div class="ns-scores is-final">${scoreMarkup({ ...game, team: won })}</div>
      <div class="start-bar">
        ${table.isScreen ? '<p class="start-note">Nową grę zaczyna któryś z graczy na swoim telefonie.</p>' : `<button type="button" class="btn btn-big" id="lobby" ${table.online ? "" : "disabled"}>Jeszcze raz</button>`}
      </div>
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  app.querySelector("#lobby")?.addEventListener("click", () => table.play({ t: "lobby" }));
}

function rememberScales() {
  const { used } = table.state;
  const seen = readJson(localStorage, SEEN_KEY) ?? [];
  if (used.every((i) => seen.includes(i))) return;
  const all = [...new Set([...seen, ...used])];
  writeJson(localStorage, SEEN_KEY, all.length >= SKALE.length ? used : all);
}

function render() {
  const { phase } = table.state;
  rememberScales();
  if (phase === "lobby") renderLobby();
  else if (phase === "end") renderEnd();
  else renderRound();
}

table.run();
