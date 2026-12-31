import { createSharedState, describeStatus, copyRoomAccess } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile, qrButton } from "../../assets/js/lobby.js";
import { mountChat, createOutbox } from "../../assets/js/chat.js";
import * as Z from "./zasady.js";
import { createLayer } from "./wybuchy.js";

// ---------- Pomocnicze ----------

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const NAME_KEY = "wieczor-gier:imie";
const COMPUTER_ID = "komputer";
const LOCAL_ME = { id: "ja", name: "Ty" };
const SEAT_COLOR = { a: "var(--team-a)", b: "var(--team-b)" }; // imiona na czacie
const FLIGHT = 450;          // ile ms pocisk leci do celu
const COMPUTER_THINKS = 900; // po takim czasie komputer strzela, żeby było widać poprzedni wybuch

function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizeCode(raw) {
  const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code.length === 4 && [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

function writeJson(storage, key, value) {
  try {
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // Bez zapisu gra działa dalej.
  }
}

// ---------- Stan rozgrywki na tym urządzeniu ----------
// game: {
//   mode: "local" | "online", code, room,
//   me: { id, name } | null,
//   fleet: [statki] | null     – moja flota po zatwierdzeniu,
//   draft: { ships: [..|null], selected, vertical } – ustawianie floty,
//   aiFleet                    – flota komputera (tylko gra z komputerem),
//   before                     – stan pokoju przed ostatnią zmianą,
//   flight: { index, timer }   – strzał, którego pocisk jeszcze leci,
//   outbox, announced          – czat i zgłoszenie wersji (tylko gra we dwoje)
// }

let game = null;
let aiTimer = null;
const sentAt = new Map(); // ostatnie wysłanie odpowiedzi/odsłonięcia, żeby nie dublować

const localKey = "statki:komputer";
const fleetKey = (g) => (g.mode === "local" ? "statki-flota:komputer" : `statki-flota:${g.code}:${g.me?.id ?? "-"}`);
const meKey = (code) => `statki-ja:${code}`;

function emptyDraft() {
  return { ships: Z.FLEET.map(() => null), selected: 0, vertical: false };
}

function loadFleet(g) {
  const saved = readJson(localStorage, fleetKey(g));
  g.fleet = Array.isArray(saved?.fleet) ? saved.fleet : null;
  g.draft = saved?.draft?.ships?.length === Z.FLEET.length ? saved.draft : emptyDraft();
}

function saveFleet() {
  writeJson(localStorage, fleetKey(game), { fleet: game.fleet, draft: game.draft });
}

function mySeat() {
  return game.me ? game.room.state.players[game.me.id]?.seat ?? null : null;
}

function nameOf(seat) {
  const entry = Object.values(game.room.state.players).find((p) => p.seat === seat);
  return entry?.name ?? null;
}

// Pokój bez sieci: ta sama funkcja zasad, stan tylko na tym urządzeniu.
function createLocalRoom({ initial, reduce, onChange }) {
  let state = initial;
  return {
    get state() {
      return state;
    },
    dispatch(action) {
      const next = reduce(state, action);
      if (next === state) return;
      state = next;
      onChange(state);
    },
    leave() {},
  };
}

// ---------- Rozpoczęcie gry ----------

function openLocal(fresh = false) {
  closeGame();
  let saved = fresh ? null : readJson(localStorage, localKey);
  if (!saved?.state || !saved?.aiFleet) {
    let state = Z.emptyState();
    state = Z.reduce(state, { t: "join", player: LOCAL_ME });
    state = Z.reduce(state, { t: "join", player: { id: COMPUTER_ID, name: "Komputer" } });
    state = Z.reduce(state, { t: "ready", by: COMPUTER_ID });
    saved = { state, aiFleet: Z.randomFleet() };
    writeJson(localStorage, localKey, saved);
    writeJson(localStorage, "statki-flota:komputer", null);
  }
  const current = { mode: "local", code: null, me: LOCAL_ME, aiFleet: saved.aiFleet };
  game = current;
  loadFleet(current);
  current.room = createLocalRoom({
    initial: saved.state,
    reduce: (state, action) => Z.reduce(state, action),
    onChange: (state) => {
      if (game !== current) return;
      writeJson(localStorage, localKey, { state, aiFleet: current.aiFleet });
      stateChanged();
    },
  });
  current.before = current.room.state;
}

// Ekran, animacje i automatyczne odpowiedzi po zmianie stanu pokoju.
function stateChanged() {
  const { before } = game;
  const state = (game.before = game.room.state);
  updateChat();
  // Wiadomość nie zmienia bitwy, więc nie przerysowujemy planszy, na której ktoś może właśnie celować.
  const newMessage = before.chat?.at(-1)?.id !== state.chat?.at(-1)?.id;
  if (newMessage && JSON.stringify({ ...before, chat: null }) === JSON.stringify({ ...state, chat: null })) return;
  followShots(before, state);
  render();
  autoplay();
}

let syncStatus = { role: "connecting", devices: 1 };

function openOnline(code) {
  if (game?.mode === "online" && game.code === code) return;
  const previous = game;
  if (previous?.mode === "online") setTimeout(() => previous.room.leave(), 1500);
  else closeGame();

  const stateKey = `statki:${code}`;
  const saved = readJson(localStorage, stateKey);
  const me = readJson(sessionStorage, meKey(code)) ?? readJson(localStorage, meKey(code));
  const current = { mode: "online", code, me, announced: false };
  current.outbox = createOutbox((message) => current.room.dispatch({ t: "chat", by: current.me.id, ...message }));
  // Na rewanż rozmowa przechodzi razem z graczami.
  const rematch = previous?.mode === "online" && previous.room.state.next === code;
  if (rematch) current.outbox.waiting = previous.outbox.waiting;
  const empty = { ...Z.emptyState(), chat: (rematch && previous.room.state.chat) || [] };
  clearTimeout(previous?.flight?.timer);
  game = current;
  loadFleet(current);
  syncStatus = { role: "connecting", devices: 1 };

  current.room = createSharedState({
    roomId: `statki-${code}`,
    initial: saved?.shots ? saved : empty,
    reduce: (state, action) => Z.reduce(state, action, normalizeCode),
    onChange: (state) => {
      if (game !== current || !current.room) return;
      writeJson(localStorage, stateKey, state);
      if (state.next && state.next !== code) {
        // Rewanż w nowym pokoju z tą samą nazwą i hasłem.
        if (current.me) saveMe(state.next, current.me);
        copyRoomAccess(`statki-${code}`, `statki-${state.next}`);
        location.hash = `gra=${state.next}`;
        return;
      }
      ensureJoined();
      stateChanged();
    },
    onStatus: (status) => {
      if (game !== current) return;
      const wasLocked = syncStatus.role === "locked";
      syncStatus = status;
      current.announced = false;
      if (!current.room) return;
      updateChat();
      // Odmowa wejścia albo jej koniec zmienia cały ekran, nie tylko napis o połączeniu.
      if (wasLocked || status.role === "locked") return render();
      ensureJoined();
      const el = app.querySelector(".sync-status");
      if (el) {
        el.dataset.role = status.role;
        el.querySelector(".sync-text").textContent = describeStatus(status);
      }
      autoplay();
    },
  });
  current.before = current.room.state;
}

function saveMe(code, me) {
  writeJson(sessionStorage, meKey(code), me);
  writeJson(localStorage, meKey(code), me);
}

function ensureJoined() {
  if (game?.mode !== "online" || !game.room || !game.me || syncStatus.role === "connecting" || syncStatus.role === "locked") return;
  const listed = game.room.state.players[game.me.id];
  if (listed && listed.name === game.me.name) {
    // Gospodarz ze starszą wersją gry nie zapisze mojej wersji, więc nie powtarzamy tego w kółko.
    if (listed.v === Z.VERSION || game.announced) return;
    game.announced = true;
  }
  game.room.dispatch({ t: "join", player: { ...game.me, v: Z.VERSION } });
}

function closeGame() {
  clearTimeout(aiTimer);
  aiTimer = null;
  clearTimeout(game?.flight?.timer);
  game?.room?.leave();
  game = null;
}

// ---------- Czat (gra we dwoje) ----------

let chat = null; // { root, view, timer }: poza #app, żeby przerysowanie planszy nie przerywało pisania

function updateChat() {
  // Najpierw powtórki, bo u gospodarza od razu zmieniają stan pokoju.
  if (game?.mode === "online" && game.room && ["host", "client"].includes(syncStatus.role)) game.outbox.flush(game.room.state.chat ?? []);
  const state = game?.mode === "online" && syncStatus.role !== "locked" ? game.room?.state : null;
  if (!state || Object.keys(state.players).length < 2) return closeChat();
  if (!chat) {
    const root = document.createElement("div");
    root.className = "chat-dock";
    document.body.append(root);
    document.body.classList.add("has-chat");
    // Zegar powtarza wiadomości, które nie dotarły.
    chat = { root, view: mountChat({ root, tools: root, send: say }), timer: setInterval(updateChat, 1000) };
  }
  const seat = mySeat();
  const rival = seat && Object.values(state.players).find((p) => p.seat !== seat);
  chat.view.update({
    messages: state.chat ?? [],
    pending: game.outbox.waiting,
    canWrite: Boolean(seat),
    author: (message) => {
      const id = message ? message.by : game.me.id;
      const player = state.players[id];
      return { name: player?.name ?? message.name, color: SEAT_COLOR[player?.seat] ?? "var(--team-c)", mine: id === game.me?.id };
    },
    note: rival && rival.v !== Z.VERSION ? `${rival.name} ma starszą wersję gry, w której nie ma czatu. Niech odświeży stronę.` : "",
  });
}

function say(text) {
  game.outbox.add(text);
  updateChat();
}

function closeChat() {
  if (!chat) return;
  clearInterval(chat.timer);
  chat.root.remove();
  document.body.classList.remove("has-chat");
  chat = null;
}

// ---------- Strzały na ekranie ----------
// Pocisk leci chwilę do celu, a dopiero potem widać wynik i wybuch. Reguły gry na to nie czekają:
// opóźniony jest tylko ekran (shownState).

const seas = { a: createLayer(), b: createLayer() }; // animacje nad morzem gracza a i b
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

function followShots(before, state) {
  const index = state.shots.length - 1;
  const shot = state.shots[index];
  const added = state.shots.length - before.shots.length;
  // Cofnięcie albo przeskok o kilka strzałów (np. po uśpieniu telefonu): pokazujemy od razu wynik.
  if (!shot || added < 0 || added > 1 || calm.matches || document.hidden) return endFlight();
  if (added === 1) {
    const late = game.flight && before.shots[game.flight.index];
    endFlight();
    if (late?.result) impact(late, before);
    seas[Z.other(shot.seat)].shell(shot.x, shot.y, FLIGHT / 1000, shot.seat === mySeat() ? -1 : 1);
    const current = game;
    game.flight = {
      index,
      timer: setTimeout(() => {
        if (game !== current) return;
        game.flight = null;
        const landed = game.room.state.shots[index];
        if (!landed?.result) return; // wybuchnie, gdy przyjdzie odpowiedź
        impact(landed, game.room.state);
        render();
      }, FLIGHT),
    };
  } else if (shot.result && !before.shots[index].result && !game.flight) {
    impact(shot, state);
  }
}

function endFlight() {
  clearTimeout(game.flight?.timer);
  game.flight = null;
}

function impact(shot, state) {
  const sea = seas[Z.other(shot.seat)];
  if (shot.result === "miss") sea.splash(shot.x, shot.y);
  else if (shot.result === "hit") sea.hit(shot.x, shot.y);
  else sea.sink(shot.sunk);
  if (state.winner) sea.finale(Z.seaKnowledge(state, shot.seat).sunkShips.flat());
}

// Stan do narysowania: dopóki pocisk leci, taki jak przed odpowiedzią na strzał.
function shownState() {
  const { state } = game.room;
  const last = state.shots.at(-1);
  if (!last?.result || game.flight?.index !== state.shots.length - 1) return state;
  return {
    ...state,
    shots: [...state.shots.slice(0, -1), { ...last, result: null, sunk: undefined }],
    turn: last.seat,
    winner: null,
    fleets: { a: null, b: null },
  };
}

// Po przerysowaniu strony płótna wracają nad nowe plansze.
function attachSeas() {
  for (const seat of ["a", "b"]) seas[seat].attach(app.querySelector(`[data-sea="${seat}"] .sea-grid`));
}

// ---------- Automatyczne odpowiedzi i ruchy komputera ----------

function sendOnce(key, action, delay) {
  const last = sentAt.get(key);
  if (last && Date.now() - last < 3000) return;
  sentAt.set(key, Date.now());
  const current = game;
  setTimeout(() => {
    if (game === current) current.room.dispatch(action);
  }, delay);
}

function autoplay() {
  // Sieć może zgłosić stan, zanim pokój zostanie przypisany do gry.
  if (!game?.room) return;
  const state = game.room.state;
  const agents = [];
  const seat = mySeat();
  if (seat && game.fleet) agents.push({ id: game.me.id, seat, fleet: game.fleet, delay: 150 });
  if (game.mode === "local") agents.push({ id: COMPUTER_ID, seat: "b", fleet: game.aiFleet, delay: 300 });

  const pending = Z.pendingShot(state);
  const index = state.shots.length - 1;
  for (const agent of agents) {
    if (pending && Z.other(pending.seat) === agent.seat) {
      sendOnce(`${game.code}:${agent.id}:answer:${index}`, { t: "answer", by: agent.id, shot: index, ...Z.answerShot(agent.fleet, state.shots, index) }, agent.delay);
    }
    if (state.winner && !state.fleets[agent.seat]) {
      sendOnce(`${game.code}:${agent.id}:reveal`, { t: "reveal", by: agent.id, fleet: agent.fleet }, 200);
    }
  }

  if (game.mode === "local" && state.ready.a && state.ready.b && !state.winner && state.turn === "b" && !pending && !aiTimer) {
    const current = game;
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (game !== current) return;
      const [x, y] = Z.computerShot(current.room.state, "b");
      current.room.dispatch({ t: "shot", by: COMPUTER_ID, x, y });
    }, COMPUTER_THINKS);
  }
}

// ---------- Plansza ----------

const CELL_TEXT = {
  ship: "statek",
  miss: "pudło",
  hit: "trafiony",
  sunk: "zatopiony",
  near: "puste",
  pending: "strzał",
};

function boardHtml({ cells, clickable = () => false, label, extra = "" }) {
  let html = `<div class="sea-grid ${extra}" role="grid" aria-label="${escape(label)}"><span class="corner"></span>`;
  for (let x = 0; x < Z.SIZE; x++) html += `<span class="axis">${Z.COLS[x]}</span>`;
  for (let y = 0; y < Z.SIZE; y++) {
    html += `<span class="axis">${y + 1}</span>`;
    for (let x = 0; x < Z.SIZE; x++) {
      const states = cells.get(Z.cellKey(x, y)) ?? [];
      const text = states.map((s) => CELL_TEXT[s]).filter(Boolean).join(", ");
      const can = clickable(x, y);
      html += `<button type="button" class="cell ${states.map((s) => `is-${s}`).join(" ")}" data-x="${x}" data-y="${y}" ${can ? "" : "disabled"} aria-label="${Z.coord(x, y)}${text ? `, ${text}` : ""}"></button>`;
    }
  }
  return `${html}</div>`;
}

function addState(map, x, y, state) {
  const key = Z.cellKey(x, y);
  map.set(key, [...(map.get(key) ?? []), state]);
}

// Moje morze: moje statki i strzały przeciwnika.
function myWaters(fleet, state, seat) {
  const cells = new Map();
  for (const ship of fleet ?? []) for (const [x, y] of ship.cells) addState(cells, x, y, "ship");
  const enemy = Z.seaKnowledge(state, Z.other(seat));
  for (const [key, result] of enemy.cells) {
    if (result === "near") continue;
    addState(cells, key % Z.SIZE, Math.floor(key / Z.SIZE), result);
  }
  markLast(cells, state, Z.other(seat));
  return cells;
}

// Morze przeciwnika: to, co wiem z moich strzałów, a po końcu gry także jego flota.
function enemyWaters(state, seat) {
  const cells = new Map();
  const known = Z.seaKnowledge(state, seat);
  for (const [key, result] of known.cells) addState(cells, key % Z.SIZE, Math.floor(key / Z.SIZE), result);
  const revealed = state.fleets[Z.other(seat)];
  if (revealed) {
    for (const ship of revealed) for (const [x, y] of ship.cells) {
      const states = cells.get(Z.cellKey(x, y)) ?? [];
      if (!states.includes("hit") && !states.includes("sunk")) addState(cells, x, y, "ship");
    }
  }
  markLast(cells, state, seat);
  return { cells, known };
}

function markLast(cells, state, shooterSeat) {
  const last = state.shots[state.shots.length - 1];
  if (last && last.seat === shooterSeat) addState(cells, last.x, last.y, "last");
}

function fleetStatus(sunkShips) {
  const sunkSizes = sunkShips.map((s) => s.length);
  return `<ul class="fleet-status" aria-label="Flota przeciwnika">${Z.FLEET.map((size) => {
    const at = sunkSizes.indexOf(size);
    const sunk = at !== -1;
    if (sunk) sunkSizes.splice(at, 1);
    return `<li class="${sunk ? "is-sunk" : ""}" title="${Z.SHIP_NAMES[size]}${sunk ? ", zatopiony" : ""}">${'<span class="mast"></span>'.repeat(size)}</li>`;
  }).join("")}</ul>`;
}

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  const localSaved = readJson(localStorage, localKey);
  const inProgress = localSaved?.state && !localSaved.state.winner && localSaved.state.shots.length > 0;

  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Statki</h1>
      <p class="start-lede">Ustaw flotę na morzu 10 na 10 i zatop statki przeciwnika, zanim on zatopi twoje.</p>

      <section class="mode" aria-labelledby="mode-cpu">
        <h2 id="mode-cpu" class="mode-title">Z komputerem</h2>
        <p class="mode-text">Grasz sam na tym urządzeniu.</p>
        <div class="mode-actions">
          <a class="btn btn-big" href="#komputer">${inProgress ? "Wróć do bitwy" : "Graj z komputerem"}</a>
          ${inProgress ? '<a class="btn-quiet" href="#komputer-nowa">Nowa gra</a>' : ""}
        </div>
      </section>

      <section class="mode" aria-labelledby="mode-duo">
        <h2 id="mode-duo" class="mode-title">We dwoje</h2>
        <p class="mode-text">Każdy gra na swoim telefonie. Jedna osoba zakłada pokój, druga wybiera go z listy.</p>
        <div class="lobby-slot"></div>
        <form class="join-code" novalidate>
          <label class="field-label" for="join-code">Masz kod gry?</label>
          <div class="join-row">
            <input class="text-input code-input" id="join-code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="np. K7Q2">
            <button type="submit" class="btn-quiet">Dołącz</button>
          </div>
          <p class="form-error" id="join-error" role="alert"></p>
        </form>
      </section>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Każdy ustawia 10 statków: jeden czteromasztowiec, dwa trójmasztowce, trzy dwumasztowce i cztery jednomasztowce. Statki stoją prosto i nie mogą się stykać, nawet rogami.</li>
          <li>Gracze strzelają na zmianę, wskazując pole na morzu przeciwnika.</li>
          <li>Trafienie daje kolejny strzał. Pudło oddaje ruch.</li>
          <li>Statek trafiony na wszystkich polach jest zatopiony. Pola wokół niego zaznaczają się same jako puste.</li>
          <li>Wygrywa ten, kto pierwszy zatopi całą flotę przeciwnika.</li>
          <li>Na dwóch telefonach możecie do siebie pisać. Czat otwiera dymek w prawym dolnym rogu.</li>
        </ol>
      </section>
    </section>`;

  mountLobby(app.querySelector(".lobby-slot"), { game: "statki", newCode: randomCode, capacity: 2 });
  const form = app.querySelector(".join-code");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = normalizeCode(form.code.value);
    if (!code) {
      app.querySelector("#join-error").textContent = "Kod ma 4 znaki, na przykład K7Q2.";
      form.code.focus();
      return;
    }
    location.hash = `gra=${code}`;
  });
}

// ---------- Dołączanie (gra we dwoje) ----------

function renderJoin() {
  const state = game.room.state;
  const players = Object.values(state.players);
  document.title = `Dołącz do gry ${game.code} – Statki`;

  if (players.length >= 2) return renderSpectator();

  app.innerHTML = `
    <section class="join">
      <p class="share-code">Gra <span class="code">${game.code}</span></p>
      <h1 class="join-title">Dołącz do bitwy</h1>
      <p class="intro-line">${players.length ? `Czeka na ciebie: <strong>${escape(players[0].name)}</strong>.` : "Jesteś pierwszy. Po dołączeniu podaj kod drugiej osobie."}</p>
      <form class="join-form" novalidate>
        <label class="field-label" for="player-name">Twoje imię</label>
        <div class="join-row">
          <input class="text-input" id="player-name" name="name" maxlength="20" autocomplete="nickname" value="${escape(readJson(localStorage, NAME_KEY) ?? "")}" placeholder="np. Ania">
          <button type="submit" class="btn">Dołącz</button>
        </div>
        <p class="form-error" id="join-form-error" role="alert"></p>
      </form>
      ${statusMarkup()}
    </section>`;

  app.querySelector(".join-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = event.currentTarget.name.value.trim();
    if (!name) {
      app.querySelector("#join-form-error").textContent = "Wpisz imię, żeby przeciwnik wiedział, z kim gra.";
      return;
    }
    writeJson(localStorage, NAME_KEY, name);
    game.me = { id: randomId(), name };
    saveMe(game.code, game.me);
    loadFleet(game);
    ensureJoined();
    render();
  });
}

function renderSpectator() {
  const state = shownState();
  const seas = ["a", "b"]
    .map((seat) => {
      const { cells } = enemyWaters(state, Z.other(seat));
      return `<div class="sea" data-sea="${seat}"><h2 class="sea-title">Morze: ${escape(nameOf(seat) ?? "?")}</h2>${boardHtml({ cells, label: `Morze ${nameOf(seat)}` })}</div>`;
    })
    .join("");
  app.innerHTML = `
    <section class="battle">
      <p class="banner">Ta gra ma już dwóch graczy: ${escape(nameOf("a"))} i ${escape(nameOf("b"))}. Możesz oglądać bitwę.</p>
      <div class="seas">${seas}</div>
      ${statusMarkup()}
      <a class="btn-quiet" href="#">Wróć do menu</a>
    </section>`;
}

const statusMarkup = () =>
  game?.mode === "online"
    ? `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${describeStatus(syncStatus)}</span></p>`
    : "";

function shareMarkup(extra = "") {
  if (game.mode !== "online") return extra ? `<div class="share-actions">${extra}</div>` : "";
  const waiting = Object.keys(game.room.state.players).length < 2;
  return `
    <aside class="share">
      ${waiting ? qrTile(game.code) : ""}
      <div>
        <p class="share-code">Kod gry <span class="code">${game.code}</span></p>
        <p class="share-text">Druga osoba otwiera tę stronę na swoim telefonie i wpisuje kod.</p>
        ${statusMarkup()}
      </div>
      <div class="share-actions">
        <button type="button" class="btn-quiet" data-action="copy">Kopiuj link do gry</button>
        ${waiting ? "" : qrButton(game.code)}
        ${extra}
      </div>
      <p class="share-feedback" role="status" aria-live="polite"></p>
    </aside>`;
}

function bindShare() {
  app.querySelector('[data-action="copy"]')?.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#gra=${game.code}`;
    const feedback = app.querySelector(".share-feedback");
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Skopiowano link do gry.";
    } catch {
      feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
    }
  });
}

// ---------- Ustawianie floty ----------

function draftShips() {
  return game.draft.ships.filter(Boolean);
}

function renderPlacement() {
  const draft = game.draft;
  const placedAll = draft.ships.every(Boolean);
  const cells = new Map();
  draft.ships.forEach((ship, i) => ship?.cells.forEach(([x, y]) => addState(cells, x, y, `ship ship-${i}`)));
  document.title = "Ustaw statki – Statki";

  const dock = Z.FLEET.map((size, i) => {
    const placed = Boolean(draft.ships[i]);
    const active = i === draft.selected && !placed;
    return `<li><button type="button" class="dock-ship ${placed ? "is-placed" : ""} ${active ? "is-active" : ""}" data-ship="${i}" aria-pressed="${active}"
      aria-label="${Z.SHIP_NAMES[size]}${placed ? ", ustawiony, kliknij, żeby zdjąć" : ""}">${'<span class="mast"></span>'.repeat(size)}</button></li>`;
  }).join("");

  app.innerHTML = `
    <section class="placement">
      <h1 class="join-title">Ustaw swoją flotę</h1>
      <p class="intro-line">Wybierz statek z listy i kliknij pole na planszy. Kliknięcie ustawionego statku zdejmuje go z morza. Statki nie mogą się stykać, nawet rogami.</p>
      <div class="placement-body">
        <div class="placement-board">${boardHtml({ cells, clickable: () => true, label: "Twoje morze", extra: "is-placing" })}</div>
        <div class="dock">
          <ul class="dock-list">${dock}</ul>
          <div class="dock-actions">
            <button type="button" class="btn-quiet" data-action="rotate">Obróć: ${draft.vertical ? "pionowo" : "poziomo"}</button>
            <button type="button" class="btn-quiet" data-action="random">Losuj ustawienie</button>
            <button type="button" class="btn-quiet" data-action="clear">Wyczyść</button>
          </div>
          <p class="form-error" id="place-error" role="alert"></p>
          <button type="button" class="btn btn-big" data-action="ready" ${placedAll ? "" : "disabled"}>Gotowe, do boju</button>
        </div>
      </div>
      ${shareMarkup()}
    </section>`;

  const grid = app.querySelector(".sea-grid");
  const error = app.querySelector("#place-error");

  const previewAt = (x, y) => {
    grid.querySelectorAll(".is-preview, .is-preview-bad").forEach((c) => c.classList.remove("is-preview", "is-preview-bad"));
    if (draft.ships[draft.selected] || draft.selected == null) return;
    const shipAt = draft.ships.findIndex((s) => s?.cells.some(([sx, sy]) => sx === x && sy === y));
    if (shipAt !== -1) return;
    const cellsToPlace = Z.shipCells(x, y, Z.FLEET[draft.selected], draft.vertical);
    const ok = Z.canPlace(draftShips(), cellsToPlace);
    for (const [cx, cy] of cellsToPlace) grid.querySelector(`[data-x="${cx}"][data-y="${cy}"]`)?.classList.add(ok ? "is-preview" : "is-preview-bad");
  };

  grid.addEventListener("pointerover", (event) => {
    const cell = event.target.closest(".cell");
    if (cell) previewAt(Number(cell.dataset.x), Number(cell.dataset.y));
  });
  grid.addEventListener("focusin", (event) => {
    const cell = event.target.closest(".cell");
    if (cell) previewAt(Number(cell.dataset.x), Number(cell.dataset.y));
  });
  grid.addEventListener("pointerleave", () => previewAt(-9, -9));

  grid.addEventListener("click", (event) => {
    const cell = event.target.closest(".cell");
    if (!cell) return;
    const x = Number(cell.dataset.x);
    const y = Number(cell.dataset.y);
    const shipAt = draft.ships.findIndex((s) => s?.cells.some(([sx, sy]) => sx === x && sy === y));
    if (shipAt !== -1) {
      draft.ships[shipAt] = null;
      draft.selected = shipAt;
    } else {
      if (draft.selected == null || draft.ships[draft.selected]) {
        error.textContent = "Wszystkie statki są już na morzu. Kliknij statek, żeby go przestawić.";
        return;
      }
      const cellsToPlace = Z.shipCells(x, y, Z.FLEET[draft.selected], draft.vertical);
      if (!Z.canPlace(draftShips(), cellsToPlace)) {
        error.textContent = `${Z.coord(x, y)}: tu ${Z.SHIP_NAMES[Z.FLEET[draft.selected]]} się nie zmieści albo dotyka innego statku.`;
        return;
      }
      draft.ships[draft.selected] = { cells: cellsToPlace };
      const next = draft.ships.findIndex((s) => !s);
      draft.selected = next === -1 ? null : next;
    }
    saveFleet();
    renderPlacement();
    app.querySelector(`.cell[data-x="${x}"][data-y="${y}"]`)?.focus();
  });

  app.querySelector(".dock-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-ship]");
    if (!button) return;
    const i = Number(button.dataset.ship);
    if (draft.ships[i]) draft.ships[i] = null;
    draft.selected = i;
    saveFleet();
    renderPlacement();
  });

  app.querySelectorAll("[data-action]").forEach((button) =>
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "rotate") draft.vertical = !draft.vertical;
      else if (action === "random") {
        draft.ships = Z.randomFleet();
        draft.selected = null;
      } else if (action === "clear") game.draft = emptyDraft();
      else if (action === "ready") {
        game.fleet = draftShips();
        saveFleet();
        game.room.dispatch({ t: "ready", by: game.me.id });
        render();
        autoplay();
        return;
      } else return;
      saveFleet();
      renderPlacement();
    }),
  );
  bindShare();
}

// ---------- Oczekiwanie i bitwa ----------

function renderBattle() {
  const state = shownState();
  const seat = mySeat();
  const enemy = Z.other(seat);
  const enemyName = nameOf(enemy);
  const bothReady = state.ready.a && state.ready.b;
  const pending = Z.pendingShot(state);
  const myTurn = bothReady && !state.winner && state.turn === seat && !pending;
  const { cells: enemyCells, known } = enemyWaters(state, seat);
  document.title = myTurn ? "Twój strzał – Statki" : "Statki – Wieczór Gier";

  let banner;
  let bannerClass = "";
  if (!bothReady) {
    banner = enemyName
      ? `Twoja flota jest gotowa. Czekamy, aż ${escape(enemyName)} ustawi statki.`
      : "Twoja flota jest gotowa. Czekamy, aż dołączy druga osoba: podaj jej kod gry.";
  } else if (state.winner) {
    const won = state.winner === seat;
    bannerClass = won ? "is-won" : "is-lost";
    banner = won ? "<strong>Wygrywasz!</strong> Cała flota przeciwnika poszła na dno." : `<strong>Wygrywa ${escape(enemyName)}.</strong> Twoja flota poszła na dno.`;
  } else if (pending) {
    banner = pending.seat === seat ? `Strzał w ${Z.coord(pending.x, pending.y)}…` : `${escape(enemyName)} strzela w ${Z.coord(pending.x, pending.y)}…`;
  } else if (myTurn) {
    bannerClass = "is-mine";
    banner = "<strong>Twój strzał.</strong> Wybierz pole na morzu przeciwnika.";
  } else {
    banner = `Strzela ${escape(enemyName)}.`;
  }

  const lastDone = [...state.shots].reverse().find((s) => s.result);
  // Pusta linijka od początku bitwy, żeby pierwszy wynik nie przesunął planszy w trakcie wybuchu.
  let lastLine = bothReady ? '<p class="last-shot"></p>' : "";
  if (lastDone && bothReady) {
    const who = lastDone.seat === seat ? "Twój strzał" : escape(nameOf(lastDone.seat));
    const what = { miss: "pudło", hit: "trafiony", sunk: `trafiony, zatopiony ${Z.SHIP_NAMES[lastDone.sunk?.length]}` }[lastDone.result];
    lastLine = `<p class="last-shot">${who}, ${Z.coord(lastDone.x, lastDone.y)}: <strong>${what}</strong>${lastDone.result !== "miss" && !state.winner ? ". Kolejny strzał." : "."}</p>`;
  }

  const rematch = state.winner
    ? `<button type="button" class="btn" data-action="rematch">${game.mode === "local" ? "Nowa gra" : "Rewanż"}</button>`
    : "";

  app.innerHTML = `
    <section class="battle">
      <p class="banner ${bannerClass}" role="status">${banner}</p>
      ${lastLine}
      <div class="seas">
        <div class="sea sea-enemy" data-sea="${enemy}">
          <h2 class="sea-title">Morze: ${escape(enemyName ?? "przeciwnik")}</h2>
          ${boardHtml({
            cells: enemyCells,
            clickable: (x, y) => myTurn && !enemyCells.has(Z.cellKey(x, y)),
            label: "Morze przeciwnika",
            extra: myTurn ? "is-aiming" : "",
          })}
          ${fleetStatus(known.sunkShips)}
        </div>
        <div class="sea sea-mine" data-sea="${seat}">
          <h2 class="sea-title">Twoje morze</h2>
          ${boardHtml({ cells: myWaters(game.fleet, state, seat), label: "Twoje morze" })}
        </div>
      </div>
      ${state.winner && game.mode === "local" ? `<div class="share-actions">${rematch}<a class="btn-quiet" href="#">Menu</a></div>` : ""}
      ${game.mode === "online" ? shareMarkup(rematch) : ""}
    </section>`;

  app.querySelector(".sea-enemy .sea-grid").addEventListener("click", (event) => {
    const cell = event.target.closest(".cell");
    if (!cell || cell.disabled) return;
    game.room.dispatch({ t: "shot", by: game.me.id, x: Number(cell.dataset.x), y: Number(cell.dataset.y) });
  });

  app.querySelector('[data-action="rematch"]')?.addEventListener("click", () => {
    if (game.mode === "local") {
      openLocal(true);
      render();
    } else {
      game.room.dispatch({ t: "new", code: randomCode(), by: game.me.id });
    }
  });
  bindShare();
}

// ---------- Routing ----------

function render() {
  renderScreen();
  attachSeas();
}

function renderScreen() {
  if (!game) return renderStart();
  if (game.mode === "online" && syncStatus.role === "locked") {
    document.title = `Gra ${game.code} – Statki`;
    app.innerHTML = passwordPrompt(game.code, syncStatus);
    return bindPasswordPrompt(app, game.room);
  }
  const state = game.room.state;
  if (game.mode === "online" && (!game.me || !state.players[game.me.id])) {
    // Czekamy na potwierdzenie dołączenia albo pokazujemy formularz.
    if (game.me && syncStatus.role === "connecting") {
      app.innerHTML = `<section class="join"><p class="intro-line">Łączenie z grą ${game.code}…</p>${statusMarkup()}</section>`;
      return;
    }
    if (game.me && Object.keys(state.players).length < 2) {
      app.innerHTML = `<section class="join"><p class="intro-line">Dołączanie do gry ${game.code}…</p>${statusMarkup()}</section>`;
      return;
    }
    return renderJoin();
  }
  const seat = mySeat();
  if (!state.ready[seat] || !game.fleet) {
    if (state.ready[seat] && !game.fleet) {
      app.innerHTML = `<section class="join"><p class="intro-line">Ta przeglądarka nie pamięta twojej floty z tej gry. Otwórz grę na urządzeniu, na którym ustawiłeś statki, albo załóż nową grę.</p><a class="btn" href="#">Menu</a></section>`;
      return;
    }
    return renderPlacement();
  }
  renderBattle();
}

function route() {
  const hash = location.hash.slice(1);
  window.scrollTo(0, 0);
  if (hash === "komputer" || hash === "komputer-nowa") {
    openLocal(hash === "komputer-nowa");
    if (hash === "komputer-nowa") history.replaceState(null, "", "#komputer");
  } else {
    const code = normalizeCode(new URLSearchParams(hash).get("gra"));
    if (code) openOnline(code);
    else closeGame();
  }
  seas.a.clear();
  seas.b.clear();
  ensureJoined();
  render();
  updateChat();
  autoplay();
}

window.addEventListener("hashchange", route);
window.addEventListener("pagehide", () => {
  if (game?.mode === "online") game.room.leave();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    game = null;
    route();
  }
});
route();
