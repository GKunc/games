import { MIEJSCA, PYTANIA, RADY_SZPIEGA } from "./miejsca.js";
import * as Z from "./zasady.js";
import { createSharedState, describeStatus } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile, qrButton } from "../../assets/js/lobby.js";

const GAME = "szpieg";
const TITLE = "Szpieg";

// ---------- Kod gry ----------

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez I, O, 0, 1
const CODE_LENGTH = 4;

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizeCode(raw) {
  const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  return [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

// ---------- Zapis w przeglądarce ----------

const stateKey = (code) => `${GAME}:${code}`;
const meKey = (code) => `${GAME}-ja:${code}`;
const NAME_KEY = "wieczor-gier:imie";

function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Brak miejsca albo tryb prywatny: gra działa dalej, tylko bez zapisu.
  }
}

function loadState(code) {
  const saved = readJson(localStorage, stateKey(code));
  return saved?.players ? { ...Z.emptyState(), ...saved } : Z.emptyState();
}

function loadMe(code) {
  return readJson(sessionStorage, meKey(code)) ?? readJson(localStorage, meKey(code));
}

function saveMe(code, me) {
  writeJson(sessionStorage, meKey(code), me);
  writeJson(localStorage, meKey(code), me);
}

// ---------- Pomocnicze ----------

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek

function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function plural(n, one, few, many) {
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

function routeFromHash() {
  const code = normalizeCode(new URLSearchParams(location.hash.slice(1)).get("gra"));
  return code ? { view: "game", code } : { view: "start" };
}

// Przerysowanie całego ekranu bez gubienia fokusu, rozwiniętych list i tego, co ktoś wpisuje.
function paint(html) {
  const focusedId = document.activeElement?.id;
  const open = [...app.querySelectorAll("details[id][open]")].map((el) => el.id);
  const selects = [...app.querySelectorAll("select[id]")].map((el) => [el.id, el.value]);
  const kept = [...app.querySelectorAll("input.text-input[id]")].map((el) => ({
    id: el.id,
    value: el.value,
    start: el.selectionStart,
    end: el.selectionEnd,
  }));
  app.innerHTML = html;
  for (const id of open) document.getElementById(id)?.setAttribute("open", "");
  for (const [id, value] of selects) {
    const el = document.getElementById(id);
    if (el) el.value = value;
  }
  for (const k of kept) {
    const el = document.getElementById(k.id);
    if (!el) continue;
    el.value = k.value;
    if (k.id === focusedId) {
      el.focus();
      el.setSelectionRange(k.start, k.end);
    }
  }
  if (focusedId && !app.contains(document.activeElement)) document.getElementById(focusedId)?.focus();
}

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Szpieg</h1>
      <p class="start-lede">Wszyscy wiedzą, gdzie jesteście. Wszyscy oprócz szpiega. Pytajcie się nawzajem i znajdźcie go, zanim domyśli się miejsca.</p>

      <div class="lobby-slot"></div>

      <form class="join-code" novalidate>
        <label class="field-label" for="join-code">Masz już kod gry?</label>
        <div class="join-row">
          <input class="text-input code-input" id="join-code" name="code" autocomplete="off"
            autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="np. K7Q2"
            aria-describedby="join-error">
          <button type="submit" class="btn">Dołącz</button>
        </div>
        <p class="form-error" id="join-error" role="alert"></p>
      </form>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Każdy odkrywa kartę na swoim telefonie. Gracze widzą to samo miejsce, a szpieg tylko to, że jest szpiegiem.</li>
          <li>Pytający wybiera osobę i zadaje jej na głos jedno pytanie o miejsce. Kto odpowiada, ten pyta następny.</li>
          <li>Pytaj sprytnie: zbyt dokładne pytanie zdradzi miejsce szpiegowi, a zbyt ogólne rzuci podejrzenie na ciebie. Gdy brakuje pomysłu, telefon podsunie pytanie.</li>
          <li>Gdy minie czas albo ktoś zarządzi głosowanie, każdy wskazuje podejrzanego.</li>
          <li>Wskazany szpieg ma jeszcze jedną szansę: może zgadnąć miejsce. Może też przerwać rundę wcześniej i zgadywać od razu.</li>
        </ol>
        <h3>Punkty</h3>
        <ul>
          <li>Szpieg złapany: każdy gracz dostaje ${Z.POINTS.caught} punkt, a kto na niego głosował, jeszcze ${Z.POINTS.vote}.</li>
          <li>Szpieg złapany, ale zgadł miejsce: ${Z.POINTS.guessed} dla szpiega.</li>
          <li>Szpieg uciekł albo sam przerwał rundę i zgadł: ${Z.POINTS.escaped} dla szpiega.</li>
        </ul>
        <h3>Prowadzący</h3>
        <p>Jedna osoba może poprowadzić grę zamiast grać. Zna miejsce i szpiega, wybiera miejsce, wyświetla pytania na wszystkich telefonach, wskazuje, kto pyta, pilnuje czasu i rozstrzyga remisy. Potrzebni są wtedy prowadzący i trzech graczy. Bez prowadzącego wystarczą trzy osoby.</p>
      </section>
    </section>`;

  mountLobby(app.querySelector(".lobby-slot"), { game: GAME, newCode: randomCode });

  const form = app.querySelector(".join-code");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = normalizeCode(form.code.value);
    if (!code) {
      app.querySelector("#join-error").textContent = "Kod ma 4 znaki, na przykład K7Q2. Pokazuje go każdy, kto już jest w grze.";
      form.code.focus();
      return;
    }
    location.hash = `gra=${code}`;
  });
}

// ---------- Połączenie ----------

// Poza wspólnym stanem to urządzenie pamięta: czy karta jest odkryta (peek: numer rundy),
// podsunięte pytania (ideas), wykreślone miejsca (crossed) i wybór w głosowaniu (choice).
let session = null; // { code, room, me, naming, peek, ideas, crossed, choice, buzzed }
let syncStatus = { role: "connecting", devices: 1 };

// Bez połączenia ruch zostałby tylko na tym telefonie, a w tej grze każdy ruch dotyczy wszystkich.
const online = () => syncStatus.role === "host" || syncStatus.role === "client";
const isScreen = () => session.me?.role === "screen";

function openSession(code) {
  if (session?.code === code) return;
  const previous = session;
  if (previous) setTimeout(() => previous.room.leave(), 1500);

  const current = { code, room: null, me: loadMe(code) };
  session = current;
  syncStatus = { role: "connecting", devices: 1 };

  current.room = createSharedState({
    roomId: `${GAME}-${code}`,
    initial: loadState(code),
    reduce: Z.reduce,
    onChange: (state) => {
      if (session !== current) return;
      writeJson(localStorage, stateKey(code), state);
      syncMe();
      renderGame();
    },
    onStatus: (status) => {
      if (session !== current) return;
      const before = syncStatus.role;
      const wasOnline = online();
      syncStatus = status;
      if (!current.room) return;
      syncMe();
      if (wasOnline !== online() || (before === "locked") !== (status.role === "locked")) renderGame();
      else showStatus();
    },
  });
}

function dispatch(action) {
  if (online()) session.room.dispatch({ ...action, by: session.me?.id });
}

const play = (action) => dispatch({ ...action, r: session.room.state.round });

// Dopisuje mnie do pokoju, gdy wspólny stan mnie jeszcze nie zna.
function syncMe() {
  const { me, room } = session;
  if (!me?.id || !online() || room.state.players[me.id]?.name === me.name) return;
  dispatch({ t: "join", name: me.name });
}

const statusText = () =>
  syncStatus.role === "offline" ? "Brak połączenia. Próbuję połączyć się ponownie." : describeStatus(syncStatus);

function showStatus() {
  const el = app.querySelector(".sync-status");
  if (!el) return;
  el.dataset.role = syncStatus.role;
  el.querySelector(".sync-text").textContent = statusText();
}

const statusMarkup = () =>
  `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${statusText()}</span></p>`;

// ---------- Dołączanie ----------

function renderJoin() {
  const { code, room } = session;
  const savedName = session.me?.name ?? readJson(localStorage, NAME_KEY) ?? "";
  const names = Object.values(room.state.players).map((p) => p.name);
  document.title = `Dołącz do gry ${code} – ${TITLE}`;

  paint(`
    <section class="join">
      <p class="share-code">Gra <span class="code">${code}</span></p>
      <h1 class="join-title">Dołącz do gry</h1>
      <form class="join-form" novalidate>
        <label class="field-label" for="player-name">Twoje imię</label>
        <div class="join-row">
          <input class="text-input" id="player-name" name="name" maxlength="20" autocomplete="nickname"
            value="${escape(savedName)}" placeholder="np. Ania" aria-describedby="join-form-error">
          <button type="submit" class="btn">Dołącz</button>
        </div>
        <p class="form-error" id="join-form-error" role="alert"></p>
      </form>
      <p class="join-who">${names.length ? `W grze: ${escape(names.join(", "))}.` : "Na razie nikt nie dołączył."}</p>
      <div class="join-screen">
        <p>Ten laptop albo telewizor ma tylko pokazywać czas i wyniki?</p>
        <button type="button" class="btn-quiet" data-action="screen">Ustaw jako wspólny ekran</button>
      </div>
      ${session.me ? '<button type="button" class="btn-quiet" data-action="back">Wróć do gry</button>' : ""}
      ${statusMarkup()}
    </section>`);

  app.querySelector('[data-action="back"]')?.addEventListener("click", () => {
    session.naming = false;
    renderGame();
  });

  const form = app.querySelector(".join-form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = Z.cleanText(form.name.value, 20);
    const error = app.querySelector("#join-form-error");
    const same = (a, b) => a.toLocaleLowerCase("pl") === b.toLocaleLowerCase("pl");
    const taken = Object.entries(room.state.players).some(([id, p]) => id !== session.me?.id && same(p.name, name));
    if (!name || taken) {
      error.textContent = name
        ? "Ktoś w tej grze ma już takie imię. Dodaj inicjał albo wpisz przezwisko."
        : "Wpisz imię, żeby inni wiedzieli, kto gra.";
      form.name.focus();
      return;
    }
    writeJson(localStorage, NAME_KEY, name);
    session.naming = false;
    session.me = { id: session.me?.id ?? randomId(), name };
    saveMe(code, session.me);
    syncMe();
    renderGame();
  });

  app.querySelector('[data-action="screen"]').addEventListener("click", () => {
    const { me } = session;
    if (inRound() && room.state.game.order.includes(me?.id) && !confirm("Wychodzisz z trwającej rundy. Na pewno?")) return;
    if (me?.id) dispatch({ t: "leave" });
    session.naming = false;
    session.me = { role: "screen" };
    saveMe(code, session.me);
    renderGame();
  });
}

// ---------- Zegar ----------
// Każde urządzenie odlicza samo od chwili zapisanej przez gospodarza. Gdy zegar tego telefonu
// wyraźnie się nie zgadza, liczymy od momentu, w którym zobaczyło ono tę chwilę.

let ticker = null; // { key, since, timer, asked }

function stopClock() {
  clearInterval(ticker?.timer);
  ticker = null;
}

function runClock() {
  const { round, game } = session.room.state;
  const { clock } = game;
  const key = `${round}:${clock.since}:${clock.left}:${clock.paused}`;
  if (ticker?.key !== key) {
    stopClock();
    const now = Date.now();
    const elapsed = now - clock.since;
    const since = elapsed >= -2000 && elapsed <= clock.left + 5000 ? Math.min(now, clock.since) : now;
    ticker = { key, since, asked: 0, timer: clock.paused ? null : setInterval(tick, 250) };
  }
  tick();
}

function tick() {
  if (!session || session.room.state.phase !== "play") return stopClock();
  const { clock } = session.room.state.game;
  const now = Date.now();
  const left = Z.timeLeft({ ...clock, since: ticker.since }, now);
  const seconds = Math.ceil(left / 1000);
  const el = app.querySelector(".clock");
  if (el) {
    el.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    el.classList.toggle("is-low", seconds <= 30);
  }
  // Czas minął: prosimy gospodarza o głosowanie, co półtorej sekundy aż do skutku.
  if (left === 0 && !clock.paused && now - ticker.asked > 1500) {
    ticker.asked = now;
    play({ t: "time" });
  }
}

// ---------- Gra ----------

const inRound = () => ["play", "vote", "guess"].includes(session.room.state.phase);
const isLeader = () => Boolean(session.me?.id) && session.room.state.leader === session.me.id;
const isBoss = () => Boolean(session.me?.id) && Z.canLead(session.room.state, session.me.id);
const isSeated = () => session.room.state.game?.order.includes(session.me?.id) ?? false;
const off = () => (online() ? "" : "disabled");

const nameOf = (id) => {
  const { players, game } = session.room.state;
  return players[id]?.name ?? game?.names[id] ?? "?";
};

function on(selector, handler) {
  app.querySelectorAll(selector).forEach((el) => el.addEventListener("click", () => handler(el)));
}

function buzz(key) {
  if (session.buzzed === key) return;
  session.buzzed = key;
  navigator.vibrate?.(80);
}

function renderGame() {
  document.title = `${TITLE} ${session.code} – Wieczór Gier`;
  if (syncStatus.role === "locked") {
    app.innerHTML = passwordPrompt(session.code, syncStatus);
    bindPasswordPrompt(app, session.room);
    return;
  }
  if (!session.me || session.naming) return renderJoin();
  const { phase } = session.room.state;
  if (phase !== "play") stopClock();
  if (phase === "lobby") renderWaiting();
  else if (phase === "play") renderPlay();
  else if (phase === "vote") renderVote();
  else if (phase === "guess") renderGuess();
  else renderReveal();
}

function shareBox() {
  const { code, me, room } = session;
  const others = Object.keys(room.state.players).filter((id) => id !== me.id);
  const removal =
    others.length && !isScreen()
      ? `<details class="removal" id="removal">
          <summary>Ktoś wyszedł i blokuje grę?</summary>
          <p class="share-text">Usuń tę osobę z gry. Jeśli to szpieg, runda się skończy.</p>
          <div class="share-actions">
            ${others.map((id) => `<button type="button" class="btn-quiet btn-small" data-remove="${escape(id)}">Usuń: ${escape(nameOf(id))}</button>`).join("")}
          </div>
        </details>`
      : "";
  const role = isLeader() ? "Prowadzisz jako" : "Grasz jako";
  return `
    <aside class="share${session.room.state.phase === "lobby" && isScreen() ? " is-screen" : ""}">
      ${session.room.state.phase === "lobby" ? qrTile(code) : ""}
      <div>
        <p class="share-code">Kod gry <span class="code">${code}</span></p>
        <p class="share-text">Pozostali otwierają tę stronę na swoich telefonach i wybierają pokój z listy albo wpisują kod.</p>
        <p class="share-me">${isScreen() ? "To urządzenie jest wspólnym ekranem." : `${role} <strong>${escape(me.name)}</strong>.`}</p>
        ${statusMarkup()}
      </div>
      <div class="share-actions">
        <button type="button" class="btn-quiet" id="copy">Kopiuj link do gry</button>
        ${session.room.state.phase === "lobby" ? "" : qrButton(code)}
        <button type="button" class="btn-quiet" id="rename">${isScreen() ? "Dołącz jako gracz" : "Zmień imię"}</button>
      </div>
      ${removal}
      <p class="share-feedback" role="status" aria-live="polite"></p>
    </aside>`;
}

function bindShare() {
  on("#copy", async () => {
    const url = `${location.origin}${location.pathname}#gra=${session.code}`;
    const feedback = app.querySelector(".share-feedback");
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Skopiowano link do gry.";
    } catch {
      feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
    }
  });
  on("#rename", () => {
    if (isScreen()) session.me = null;
    session.naming = true;
    renderJoin();
  });
  on("[data-remove]", (el) => {
    const id = el.dataset.remove;
    if (confirm(`Usunąć z gry: ${nameOf(id)}?`)) dispatch({ t: "remove", id });
  });
}

// Podpowiedź dla prowadzącego, co teraz powiedzieć albo zrobić.
const sayBox = (text) => (isLeader() ? `<p class="say"><strong>Prowadzący:</strong> ${text}</p>` : "");

const placeOptions = () =>
  [...MIEJSCA]
    .sort((a, b) => a.nazwa.localeCompare(b.nazwa, "pl"))
    .map((m) => `<option value="${m.id}">${m.nazwa}</option>`)
    .join("");

// Przycisk nowej rundy, u prowadzącego z wyborem miejsca.
function startControls(label) {
  const { state } = session.room;
  const n = Z.seated(state).length;
  const enough = n >= Z.MIN_PLAYERS;
  if (!isBoss()) {
    const who = state.leader ? `Rundę zaczyna ${escape(nameOf(state.leader))}.` : "Rundę zaczyna któryś z graczy na swoim telefonie.";
    return `<div class="start-bar"><p class="start-note">${who}</p></div>`;
  }
  const missing = Z.MIN_PLAYERS - n;
  const note = enough
    ? state.leader
      ? ""
      : "Zacząć może każdy z graczy."
    : `${plural(missing, "Brakuje", "Brakują", "Brakuje")} ${missing} ${plural(missing, "gracza", "graczy", "graczy")}: ${
        state.leader ? "potrzebny jest prowadzący i trzy osoby." : "potrzebne są trzy osoby."
      }`;
  return `
    ${
      isLeader()
        ? `<div class="place-pick">
            <label class="field-label" for="place">Miejsce</label>
            <select class="text-input" id="place"><option value="">Wylosuj</option>${placeOptions()}</select>
          </div>`
        : ""
    }
    <div class="start-bar">
      <button type="button" class="btn btn-big" id="start" ${enough ? off() : "disabled"}>${label}</button>
      ${note ? `<p class="start-note">${note}</p>` : ""}
    </div>`;
}

function bindStart() {
  on("#start", () => play({ t: "start", place: app.querySelector("#place")?.value || null }));
}

// ---------- Poczekalnia ----------

function renderWaiting() {
  const { room, me } = session;
  const { players, settings, leader } = room.state;
  const list = Object.entries(players);
  const disabled = isBoss() && online() ? "" : "disabled";
  const scored = list.some(([, p]) => p.score);

  paint(`
    <section class="waiting">
      <h1 class="waiting-title">Poczekalnia</h1>
      <div class="waiting-grid">
        <div class="panel">
          <h2 class="panel-title">W pokoju <span class="panel-count">${list.length}</span></h2>
          <ol class="player-list">
            ${
              list
                .map(
                  ([id, p]) => `<li>${escape(p.name)}${id === me.id ? ' <span class="tag">ty</span>' : ""}${
                    id === leader ? ' <span class="tag tag-lead">prowadzi</span>' : ""
                  }${p.score ? ` <span class="wins">${p.score} pkt</span>` : ""}</li>`,
                )
                .join("") || '<li class="muted">Nikt jeszcze nie dołączył.</li>'
            }
          </ol>
          ${scored && isBoss() ? `<button type="button" class="btn-quiet btn-small" id="zero" ${off()}>Wyzeruj punkty</button>` : ""}
        </div>

        <div class="panel">
          <h2 class="panel-title">Prowadzący</h2>
          <p class="panel-text">${
            isLeader()
              ? "Prowadzisz grę. Nie dostajesz karty, za to znasz miejsce i szpiega, podsuwasz pytania i pilnujesz czasu."
              : leader
                ? `Prowadzi ${escape(nameOf(leader))}.`
                : "Nikt nie prowadzi, więc wszyscy grają, a rundą steruje każdy. Prowadzący nie gra, ale zna miejsce i szpiega, podsuwa pytania i pilnuje czasu."
          }</p>
          ${
            isScreen()
              ? ""
              : `<button type="button" class="btn-quiet" id="lead" ${off()}>${
                  isLeader() ? "Wolę grać" : leader ? "Przejmuję prowadzenie" : "Chcę prowadzić"
                }</button>`
          }
        </div>

        <form class="panel settings" novalidate>
          <h2 class="panel-title">Ustawienia</h2>
          <fieldset class="setting">
            <legend class="field-label">Czas rundy</legend>
            <div class="pills">${Z.MINUTES.map(
              (n) => `<label class="pill">
                <input type="radio" name="minutes" id="minutes-${n}" value="${n}" ${settings.minutes === n ? "checked" : ""} ${disabled}>
                <span>${n} min</span>
              </label>`,
            ).join("")}</div>
          </fieldset>
          <label class="toggle">
            <input type="checkbox" id="set-roles" name="roles" ${settings.roles ? "checked" : ""} ${disabled}>
            <span><strong>Role.</strong> Każdy gracz dostaje postać z tego miejsca, na przykład kelnera na weselu, i odpowiada jak ona.</span>
          </label>
        </form>
      </div>
      ${startControls("Zaczynamy")}
      ${shareBox()}
    </section>`);

  bindShare();
  bindStart();
  on("#lead", () => dispatch({ t: "lead", on: !isLeader() }));
  on("#zero", () => dispatch({ t: "zero" }));
  app.querySelector(".settings").addEventListener("change", (event) => {
    const form = event.currentTarget;
    dispatch({ t: "settings", settings: { minutes: Number(form.minutes.value), roles: form.roles.checked } });
  });
}

// ---------- Pytania pomocnicze ----------

// Podsuwa pytania bez powtórek, dopóki starcza puli. Gracz znający miejsce dostaje jedno pytanie
// o to miejsce i dwa ogólne, prowadzący wszystkie trzy o miejsce i trzy ogólne, a szpieg same ogólne.
function ideas(more = false) {
  const { round, game } = session.room.state;
  const spy = game.spy === session.me.id;
  const own = spy ? [] : Z.placeById(game.place).pytania;
  if (session.ideas?.round !== round) session.ideas = { round, general: [], own: [], list: [] };
  const bag = session.ideas;
  if (!more && bag.list.length) return bag.list;

  const draw = (key, source, n) => {
    const out = [];
    while (out.length < n && source.length) {
      if (!bag[key].length) bag[key] = [...source].sort(() => Math.random() - 0.5);
      const text = bag[key].pop();
      if (!out.some((x) => x.text === text)) out.push({ text, own: key === "own" });
    }
    return out;
  };
  const ownCount = isLeader() ? 3 : 1;
  bag.list = [...draw("own", own, ownCount), ...draw("general", PYTANIA, isLeader() ? 3 : spy ? 3 : 2)];
  // U gracza kolejność losowa, żeby po układzie nie było widać, kto nie jest szpiegiem.
  if (!isLeader()) bag.list.sort(() => Math.random() - 0.5);
  return bag.list;
}

function playerIdeas() {
  return `
    <details class="fold" id="ideas">
      <summary>Podpowiedz pytanie</summary>
      <ul class="idea-list">${ideas().map((q) => `<li>${q.text}</li>`).join("")}</ul>
      <button type="button" class="btn-quiet btn-small" id="more-ideas">Inne pytania</button>
    </details>`;
}

// ---------- Lista miejsc: każdy może wykreślać na swoim telefonie ----------

function placeList() {
  const { round } = session.room.state;
  if (session.crossed?.round !== round) session.crossed = { round, ids: new Set() };
  const { ids } = session.crossed;
  const items = [...MIEJSCA].sort((a, b) => a.nazwa.localeCompare(b.nazwa, "pl"));
  return `
    <details class="fold" id="places" ${isScreen() ? "open" : ""}>
      <summary>Lista miejsc (${items.length})</summary>
      ${isScreen() ? "" : '<p class="fold-note">Dotknij miejsca, żeby je u siebie wykreślić.</p>'}
      <div class="places">${items
        .map((m) =>
          isScreen()
            ? `<span class="place">${m.nazwa}</span>`
            : `<button type="button" class="place" id="place-${m.id}" data-cross="${m.id}" aria-pressed="${ids.has(m.id)}">${m.nazwa}</button>`,
        )
        .join("")}</div>
    </details>`;
}

function bindPlaces() {
  on("[data-cross]", (el) => {
    const { ids } = session.crossed;
    const id = el.dataset.cross;
    if (!ids.delete(id)) ids.add(id);
    el.setAttribute("aria-pressed", ids.has(id));
  });
}

// ---------- Karta gracza ----------

const guessForm = (label) => `
  <div class="guess">
    <label class="field-label" for="guess-place">Które to miejsce?</label>
    <div class="join-row">
      <select class="text-input" id="guess-place"><option value="">Wybierz</option>${placeOptions()}</select>
      <button type="button" class="btn" id="guess" ${off()}>${label}</button>
    </div>
  </div>`;

function bindGuess() {
  on("#guess", () => {
    const select = app.querySelector("#guess-place");
    const place = Z.placeById(select.value);
    if (!place) return select.focus();
    if (confirm(`Zgadujesz: ${place.nazwa}? Runda od razu się skończy.`)) play({ t: "guess", place: place.id });
  });
}

function secretCard() {
  const { round, game } = session.room.state;
  const open = session.peek === round;
  let body = "";
  if (open && game.spy === session.me.id) {
    body = `
      <p class="card-label">Twoja karta</p>
      <p class="card-main">Jesteś szpiegiem</p>
      <p class="card-text">${RADY_SZPIEGA[round % RADY_SZPIEGA.length]}</p>
      ${guessForm("Zgaduję")}`;
  } else if (open) {
    const place = Z.placeById(game.place);
    const role = place.role[game.roles[session.me.id]];
    body = `
      <p class="card-label">Jesteście tutaj</p>
      <p class="card-main">${place.nazwa}</p>
      ${role ? `<p class="card-text">Twoja rola: <strong>${role}</strong></p>` : ""}
      <p class="card-text">Szpieg nie zna tego miejsca. Nie zdradź go pytaniem.</p>`;
  }
  return `
    <div class="card ${open ? "is-open" : ""}">
      ${body ? `<div class="card-body">${body}</div>` : ""}
      <button type="button" class="card-toggle" id="card" aria-expanded="${open}">${open ? "Zakryj kartę" : "Dotknij, żeby zobaczyć swoją kartę"}</button>
    </div>`;
}

// ---------- Rozmowa ----------

function leaderPanel() {
  const { round, game } = session.room.state;
  const place = Z.placeById(game.place);
  const open = session.peek === round;
  const roles = game.order
    .filter((id) => id !== game.spy && place.role[game.roles[id]])
    .map((id) => `<li>${escape(nameOf(id))}: ${place.role[game.roles[id]]}</li>`)
    .join("");
  return `
    <div class="card ${open ? "is-open" : ""}">
      ${
        open
          ? `<div class="card-body">
              <p class="card-label">Tylko dla prowadzącego</p>
              <p class="card-main">${place.nazwa}</p>
              <p class="card-text">Szpieg: <strong>${escape(nameOf(game.spy))}</strong></p>
              ${roles ? `<ul class="card-roles">${roles}</ul>` : ""}
            </div>`
          : ""
      }
      <button type="button" class="card-toggle" id="card" aria-expanded="${open}">${open ? "Zakryj" : "Dotknij, żeby zobaczyć miejsce i szpiega"}</button>
    </div>
    <section class="panel questions" aria-labelledby="q-title">
      <h2 class="panel-title" id="q-title">Pytania pomocnicze</h2>
      <p class="panel-text">Dotknij pytania, żeby pokazać je na wszystkich telefonach. Odpowiadają wtedy wszyscy po kolei.</p>
      <div class="question-list">
        ${
          open
            ? ideas()
                .map(
                  (q, n) => `<button type="button" class="question" id="q-${n}" data-prompt="${escape(q.text)}" aria-pressed="${game.prompt === q.text}" ${off()}>${q.text}${
                    q.own ? ' <span class="hint-tag">o tym miejscu</span>' : ""
                  }</button>`,
                )
                .join("")
            : '<p class="muted">Pytania zobaczysz po odkryciu karty, bo część z nich dotyczy miejsca.</p>'
        }
      </div>
      ${open ? '<button type="button" class="btn-quiet btn-small" id="more-ideas">Inne pytania</button>' : ""}
      <form class="own-question" novalidate>
        <label class="field-label" for="own-question">Własne pytanie</label>
        <div class="join-row">
          <input class="text-input" id="own-question" name="q" maxlength="160" autocomplete="off" placeholder="np. Kto tu płaci?">
          <button type="submit" class="btn" ${off()}>Pokaż</button>
        </div>
      </form>
    </section>`;
}

function renderPlay() {
  const { room, me } = session;
  const { game, round, leader } = room.state;
  const seat = isSeated();
  const lead = isLeader();
  const myAsk = game.asker === me.id;
  const asker = escape(nameOf(game.asker));
  buzz(`start:${round}`);
  if (myAsk) buzz(`ask:${round}:${game.prev}`);

  let targets = [];
  let askText = `Teraz pyta <strong>${asker}</strong>`;
  if (myAsk) {
    askText = "<strong>Twoja kolej.</strong> Zapytaj na głos i dotknij imienia osoby, którą pytasz:";
    targets = Z.askable(game);
  } else if (lead) {
    askText += ". Możesz oddać głos komuś innemu:";
    targets = game.order.filter((id) => id !== game.asker);
  } else askText += ".";

  const say =
    game.prev === null && !game.prompt
      ? `powiedz „Sprawdźcie swoje karty i zakryjcie telefony. Zaczyna ${asker} i pyta, kogo chce”.`
      : "pilnuj, żeby odpowiedzi były krótkie. Gdy rozmowa siada, pokaż pytanie wszystkim albo oddaj głos komuś, kto milczy.";

  const boss = isBoss()
      ? `<div class="boss">
          <button type="button" class="btn btn-big" id="voting" ${off()}>Głosujemy</button>
          <button type="button" class="btn-quiet" id="pause" ${off()}>${game.clock.paused ? "Wznów czas" : "Zatrzymaj czas"}</button>
          <button type="button" class="btn-quiet" id="extend" ${off()}>+1 minuta</button>
        </div>`
      : leader
        ? `<p class="start-note">Czasem i głosowaniem steruje ${escape(nameOf(leader))}.</p>`
        : "";

  paint(`
    <section class="play ${isScreen() ? "is-screen" : ""}">
      <div class="clock-row">
        <p class="clock" role="timer" aria-label="Pozostały czas"></p>
        ${game.clock.paused ? '<p class="clock-note">Pauza</p>' : ""}
      </div>
      ${sayBox(say)}
      ${
        game.prompt
          ? `<div class="prompt" role="status">
              <p class="prompt-label">Pytanie do wszystkich, odpowiadacie po kolei</p>
              <p class="prompt-text">${escape(game.prompt)}</p>
              ${lead ? `<button type="button" class="btn-quiet btn-small" id="unprompt" ${off()}>Schowaj pytanie</button>` : ""}
            </div>`
          : ""
      }
      ${lead ? boss : ""}
      <div class="ask">
        <p class="ask-text">${askText}</p>
        ${
          targets.length
            ? `<div class="names">${targets.map((id) => `<button type="button" class="btn-quiet" id="ask-${escape(id)}" data-ask="${escape(id)}" ${off()}>${escape(nameOf(id))}</button>`).join("")}</div>`
            : ""
        }
      </div>
      ${seat ? secretCard() + playerIdeas() : lead ? leaderPanel() : isScreen() ? "" : '<p class="muted">Ta runda już trwa. Wejdziesz do następnej.</p>'}
      ${placeList()}
      ${lead ? "" : boss}
      ${shareBox()}
    </section>`);

  runClock();
  bindShare();
  bindPlaces();
  bindGuess();
  on("#card", () => {
    session.peek = session.peek === round ? null : round;
    renderPlay();
  });
  on("#more-ideas", () => {
    ideas(true);
    renderPlay();
  });
  on("[data-ask]", (el) => play({ t: "ask", id: el.dataset.ask }));
  on("[data-prompt]", (el) => play({ t: "prompt", text: el.dataset.prompt }));
  on("#unprompt", () => play({ t: "prompt", text: "" }));
  on("#pause", () => play({ t: "pause", on: !game.clock.paused }));
  on("#extend", () => play({ t: "extend" }));
  on("#voting", () => {
    if (confirm("Kończycie rozmowę i głosujecie?")) play({ t: "voting" });
  });
  app.querySelector(".own-question")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = event.currentTarget.q;
    const text = Z.cleanText(input.value, 160);
    if (!text) return input.focus();
    input.value = "";
    play({ t: "prompt", text });
  });
}

// ---------- Głosowanie ----------

function renderVote() {
  const { room, me } = session;
  const { game, round, leader } = room.state;
  const seat = isSeated();
  const mine = game.votes[me.id];
  const done = game.order.filter((id) => game.votes[id]);
  const waiting = game.order.filter((id) => !game.votes[id]);
  buzz(`vote:${round}`);
  if (session.choice?.round !== round) session.choice = { round, id: null };
  const { choice } = session;
  if (choice.id && !game.order.includes(choice.id)) choice.id = null;

  let body;
  if (game.tie) {
    const names = game.tie.map((id) => escape(nameOf(id))).join(", ");
    body = isLeader()
      ? `<p class="vote-text">Remis. Kogo oskarżacie?</p>
         <div class="names">${game.tie.map((id) => `<button type="button" class="btn" data-decide="${escape(id)}" ${off()}>${escape(nameOf(id))}</button>`).join("")}</div>`
      : `<p class="vote-text">Remis: ${names}. Decyduje ${escape(nameOf(leader))}.</p>`;
  } else if (seat && !mine) {
    body = `
      <p class="vote-text">Kto jest szpiegiem? Nikt nie zobaczy twojego głosu przed końcem.</p>
      <div class="suspects">${game.order
        .filter((id) => id !== me.id)
        .map((id) => `<button type="button" class="suspect" id="s-${escape(id)}" data-suspect="${escape(id)}" aria-pressed="${choice.id === id}">${escape(nameOf(id))}</button>`)
        .join("")}</div>
      <button type="button" class="btn btn-big" id="vote" ${choice.id ? off() : "disabled"}>${choice.id ? `Głosuję: ${escape(nameOf(choice.id))}` : "Wybierz osobę"}</button>`;
  } else {
    body = `<p class="vote-text">${mine ? `Twój głos: <strong>${escape(nameOf(mine))}</strong>. ` : ""}Czekamy na: ${waiting.map((id) => escape(nameOf(id))).join(", ")}.</p>`;
  }

  paint(`
    <section class="play ${isScreen() ? "is-screen" : ""}">
      <h1 class="phase-title">Głosowanie</h1>
      ${sayBox(
        game.tie
          ? "daj wskazanym osobom po jednym zdaniu obrony, a potem zdecyduj."
          : "powiedz „Każdy wskazuje szpiega w swoim telefonie. Bez podpowiadania”.",
      )}
      ${body}
      ${game.tie ? "" : `<p class="vote-count" role="status">Oddane głosy: ${done.length} z ${game.order.length}</p>`}
      ${
        isLeader() && !game.tie
          ? `<button type="button" class="btn-quiet" id="count" ${done.length ? off() : "disabled"}>Policz głosy bez czekania</button>`
          : ""
      }
      ${shareBox()}
    </section>`);

  bindShare();
  on("[data-suspect]", (el) => {
    choice.id = el.dataset.suspect;
    renderVote();
  });
  on("#vote", () => play({ t: "vote", id: choice.id }));
  on("#count", () => play({ t: "count" }));
  on("[data-decide]", (el) => play({ t: "decide", id: el.dataset.decide }));
}

// ---------- Ostatnia szansa szpiega ----------

function renderGuess() {
  const { room, me } = session;
  const { game, round } = room.state;
  const spy = game.spy === me.id;
  buzz(`guess:${round}`);
  paint(`
    <section class="play ${isScreen() ? "is-screen" : ""}">
      <h1 class="phase-title">${spy ? "Mają cię!" : `Szpieg złapany: ${escape(nameOf(game.spy))}`}</h1>
      ${sayBox("zapytaj „To gdzie jesteśmy?” i nie pozwól nikomu podpowiadać.")}
      ${
        spy
          ? `<p class="vote-text">Masz jedną szansę. Jeśli zgadniesz miejsce, dostaniesz ${Z.POINTS.guessed} punkty.</p>
             <div class="card is-open"><div class="card-body">${guessForm("Zgaduję")}</div></div>`
          : '<p class="vote-text">Teraz szpieg zgaduje miejsce. Nie podpowiadajcie.</p>'
      }
      ${shareBox()}
    </section>`);
  bindShare();
  bindGuess();
}

// ---------- Wynik rundy ----------

function verdict(result) {
  const guess = result.guess ? `„${Z.placeById(result.guess).nazwa}”` : "";
  switch (result.kind) {
    case "escaped":
      return result.accused
        ? `Oskarżacie niewłaściwą osobę: ${escape(nameOf(result.accused))}. Szpieg ucieka.`
        : "Głosy się podzieliły, więc szpieg ucieka.";
    case "caught":
      return guess ? `Szpieg złapany. Zgaduje ${guess} i się myli.` : "Szpieg złapany.";
    case "guessed":
      return "Szpieg złapany, ale zgaduje miejsce i ratuje część punktów.";
    case "hit":
      return "Szpieg sam przerywa rundę i zgaduje miejsce!";
    case "miss":
      return `Szpieg sam przerywa rundę, zgaduje ${guess} i się myli.`;
    default:
      return "Runda nieważna, bo ktoś wyszedł z gry. Nikt nie dostaje punktów.";
  }
}

function renderReveal() {
  const { room, me } = session;
  const { game, players, leader, round } = room.state;
  const { result } = game;
  const place = Z.placeById(game.place);
  buzz(`reveal:${round}`);

  const votes = Object.entries(game.votes)
    .map(([from, to]) => `<li>${escape(nameOf(from))} → ${escape(nameOf(to))}${to === game.spy ? ' <span class="tag">trafiony</span>' : ""}</li>`)
    .join("");
  const ranking = Object.entries(players)
    .filter(([id, p]) => id !== leader || p.score)
    .sort(([, a], [, b]) => b.score - a.score || a.name.localeCompare(b.name, "pl"));

  paint(`
    <section class="play ${isScreen() ? "is-screen" : ""}">
      <h1 class="phase-title">Szpieg: ${escape(nameOf(game.spy))}</h1>
      <p class="reveal-place">Miejsce: <strong>${place.nazwa}</strong></p>
      <p class="verdict" role="status">${verdict(result)}</p>
      ${votes ? `<h2 class="sub-title">Kto na kogo głosował</h2><ul class="vote-list">${votes}</ul>` : ""}
      <h2 class="sub-title">Punkty</h2>
      <ol class="scores">
        ${ranking
          .map(
            ([id, p]) => `<li class="${id === me.id ? "is-me" : ""}">
              <span class="score-name">${escape(p.name)}</span>
              <span class="score-gain">${result.gains[id] ? `+${result.gains[id]}` : ""}</span>
              <span class="score-sum">${p.score}</span>
            </li>`,
          )
          .join("")}
      </ol>
      ${startControls("Następna runda")}
      ${isBoss() ? `<button type="button" class="btn-quiet to-lobby" id="to-lobby" ${off()}>Zmień prowadzącego albo ustawienia</button>` : ""}
      ${shareBox()}
    </section>`);

  bindShare();
  bindStart();
  on("#to-lobby", () => play({ t: "lobby" }));
}

// ---------- Routing ----------

function render() {
  const route = routeFromHash();
  stopClock();
  if (route.view === "start") {
    session?.room.leave();
    session = null;
    renderStart();
  } else {
    openSession(route.code);
    renderGame();
  }
  window.scrollTo(0, 0);
}

// Zamknięcie karty od razu zwalnia miejsce gospodarza, żeby inne urządzenie mogło je przejąć.
window.addEventListener("pagehide", () => {
  stopClock();
  session?.room.leave();
  session = null;
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) render();
});

window.addEventListener("hashchange", render);
render();
