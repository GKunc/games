import * as Z from "./zasady.js";
import { createSharedState, describeStatus } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile, qrButton } from "../../assets/js/lobby.js";

const GAME = "kosci-klamcy";
const TITLE = "Kości kłamcy";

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

const diceWord = (n) => plural(n, "kość", "kości", "kości");

const FACE_NAMES = [
  null,
  ["jedynka", "jedynki", "jedynek"],
  ["dwójka", "dwójki", "dwójek"],
  ["trójka", "trójki", "trójek"],
  ["czwórka", "czwórki", "czwórek"],
  ["piątka", "piątki", "piątek"],
  ["szóstka", "szóstki", "szóstek"],
];

const bidWords = (q, f) => `${q} ${plural(q, ...FACE_NAMES[f])}`;

function routeFromHash() {
  const code = normalizeCode(new URLSearchParams(location.hash.slice(1)).get("gra"));
  return code ? { view: "game", code } : { view: "start" };
}

// Przerysowanie całego ekranu bez gubienia fokusu i tego, co ktoś właśnie wpisuje.
function paint(html) {
  const focusedId = document.activeElement?.id;
  const kept = [...app.querySelectorAll("input.text-input[id]")].map((el) => ({
    id: el.id,
    value: el.value,
    start: el.selectionStart,
    end: el.selectionEnd,
  }));
  app.innerHTML = html;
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

// ---------- Kości ----------

const PIPS = {
  1: [[50, 50]],
  2: [[27, 27], [73, 73]],
  3: [[25, 25], [50, 50], [75, 75]],
  4: [[27, 27], [73, 27], [27, 73], [73, 73]],
  5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]],
  6: [[27, 23], [73, 23], [27, 50], [73, 50], [27, 77], [73, 77]],
};
const STAR = "50,16 60.6,38.4 85.2,41.6 67.1,58.6 71.8,83 50,71 28.2,83 32.9,58.6 14.8,41.6 39.4,38.4";

// Joker (jedynka w grze z jokerami) ma gwiazdę zamiast oczka.
function die(face, { joker = false, cls = "", style = "" } = {}) {
  const marks = joker
    ? `<polygon points="${STAR}"/>`
    : PIPS[face].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10"/>`).join("");
  return `<svg class="die ${joker ? "is-joker" : ""} ${cls}" style="${style}" viewBox="0 0 100 100" aria-hidden="true">${marks}</svg>`;
}

const isJoker = (rules, face) => rules.jokers && face === Z.JOKER;

const diceLabel = (rules, dice) => dice.map((d) => (isJoker(rules, d) ? "joker" : d)).join(", ");

const bidMarkup = (q, f) =>
  `<span class="bid-value"><span aria-hidden="true">${q}<span class="bid-times">×</span></span>${die(f)}<span class="sr">${bidWords(q, f)}</span></span>`;

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Kości kłamcy</h1>
      <p class="start-lede">Każdy widzi tylko swoje kości. Licytujcie, ile ich jest na całym stole, i łapcie się nawzajem na kłamstwie. Najlepiej gra się od trzech osób.</p>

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
          <li>Każdy ma kubek z pięcioma kośćmi na swoim telefonie. Dotknij kubka, żeby podejrzeć kości, i zakryj je, zanim ktoś zajrzy.</li>
          <li>Pierwszy gracz mówi, ile kości z daną liczbą oczek jest razem na stole, na przykład „trzy piątki”. Wlicza swoje i zgaduje cudze. Może kłamać.</li>
          <li>Następny musi przebić: podać więcej kości albo tyle samo, ale z wyższą liczbą oczek. Po trzech piątkach można więc powiedzieć „trzy szóstki” albo „cztery dwójki”.</li>
          <li>Kto nie wierzy, zamiast przebijać mówi „Sprawdzam” i wszyscy odkrywają kości. Jeśli jest ich mniej, niż padło w licytacji, kość traci ten, kto to powiedział. Jeśli tyle samo albo więcej, traci ją sprawdzający.</li>
          <li>Jedynki to jokery ★ i liczą się do każdej liczby. Można je wyłączyć przed grą.</li>
          <li>Bez kości odpadasz. Wygrywa ostatni, któremu jakaś została.</li>
        </ol>
        <p class="rules-note">Laptop albo telewizor można dołączyć jako wspólny ekran z licytacją i odkrytymi kośćmi.</p>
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

// Poza wspólnym stanem to urządzenie pamięta: czy kubek jest podniesiony (peek: numer rundy),
// szykowane przebicie (draft) i na który ruch już zareagowało (buzzed, shown).
let session = null; // { code, room, me, naming, peek, draft, buzzed, shown }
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

const play = (action) => dispatch({ ...action, move: session.room.state.game.move });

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
      <h1 class="join-title">Siadasz do stołu?</h1>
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
        <p>Ten laptop albo telewizor ma tylko pokazywać stół?</p>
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
    const { game, phase } = room.state;
    const playing = (phase === "bid" || phase === "reveal") && game.count[me?.id] > 0;
    if (playing && !confirm("Wychodzisz z trwającej partii. Na pewno?")) return;
    if (me?.id) dispatch({ t: "leave" });
    session.naming = false;
    session.me = { role: "screen" };
    saveMe(code, session.me);
    renderGame();
  });
}

// ---------- Gra ----------

function renderGame() {
  document.title = `${TITLE} ${session.code} – Wieczór Gier`;
  if (syncStatus.role === "locked") {
    app.innerHTML = passwordPrompt(session.code, syncStatus);
    bindPasswordPrompt(app, session.room);
    return;
  }
  if (!session.me || session.naming) return renderJoin();
  const { phase } = session.room.state;
  if (phase === "lobby") renderWaiting();
  else if (phase === "bid") renderBid();
  else if (phase === "reveal") renderReveal();
  else renderEnd();
}

const nameOf = (id) => {
  const { players, game } = session.room.state;
  return players[id]?.name ?? game?.names[id] ?? "?";
};

function shareBox() {
  const { code, me, room } = session;
  const { phase, game } = room.state;
  const others = phase === "bid" || phase === "reveal" ? Z.alive(game).filter((id) => id !== me.id) : [];
  const removal =
    others.length && !isScreen()
      ? `<details class="removal">
          <summary>Ktoś wyszedł i blokuje grę?</summary>
          <p class="share-text">Usuń tę osobę z partii. Pozostali rzucą od nowa.</p>
          <div class="share-actions">
            ${others.map((id) => `<button type="button" class="btn-quiet btn-small" data-remove="${escape(id)}">Usuń: ${escape(nameOf(id))}</button>`).join("")}
          </div>
        </details>`
      : "";
  return `
    <aside class="share${session.room.state.phase === "lobby" && isScreen() ? " is-screen" : ""}">
      ${session.room.state.phase === "lobby" ? qrTile(code) : ""}
      <div>
        <p class="share-code">Kod gry <span class="code">${code}</span></p>
        <p class="share-text">Pozostali otwierają tę stronę na swoich telefonach i wybierają pokój z listy albo wpisują kod.</p>
        <p class="share-me">${isScreen() ? "To urządzenie jest wspólnym ekranem." : `Grasz jako <strong>${escape(me.name)}</strong>.`}</p>
        ${statusMarkup()}
      </div>
      <div class="share-actions">
        <button type="button" class="btn-quiet" data-action="copy">Kopiuj link do gry</button>
        ${session.room.state.phase === "lobby" ? "" : qrButton(code)}
        <button type="button" class="btn-quiet" data-action="rename">${isScreen() ? "Dołącz jako gracz" : "Zmień imię"}</button>
      </div>
      ${removal}
      <p class="share-feedback" role="status" aria-live="polite"></p>
    </aside>`;
}

function bindShare() {
  app.querySelector('[data-action="copy"]').addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#gra=${session.code}`;
    const feedback = app.querySelector(".share-feedback");
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Skopiowano link do gry.";
    } catch {
      feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
    }
  });
  app.querySelector('[data-action="rename"]').addEventListener("click", () => {
    if (isScreen()) session.me = null;
    session.naming = true;
    renderJoin();
  });
  app.querySelectorAll("[data-remove]").forEach((button) =>
    button.addEventListener("click", () => {
      const id = button.dataset.remove;
      if (confirm(`Usunąć z partii: ${nameOf(id)}?`)) dispatch({ t: "remove", id });
    }),
  );
}

// ---------- Poczekalnia ----------

function renderWaiting() {
  const { room, me } = session;
  const { players, settings } = room.state;
  const list = Object.entries(players);
  const screen = isScreen();
  const disabled = screen || !online() ? "disabled" : "";

  const toggle = (name, label, note) => `
    <label class="toggle">
      <input type="checkbox" id="set-${name}" name="${name}" ${settings[name] ? "checked" : ""} ${disabled}>
      <span><strong>${label}</strong> ${note}</span>
    </label>`;

  paint(`
    <section class="waiting">
      <h1 class="waiting-title">Przy stole</h1>
      <div class="waiting-grid">
        <div class="panel">
          <h2 class="panel-title">Gracze <span class="panel-count">${list.length}</span></h2>
          <ol class="player-list">
            ${
              list
                .map(
                  ([id, p]) => `<li>${escape(p.name)}${id === me.id ? ' <span class="tag">ty</span>' : ""}${
                    p.wins ? ` <span class="wins">wygrane: ${p.wins}</span>` : ""
                  }</li>`,
                )
                .join("") || '<li class="muted">Nikt jeszcze nie dołączył.</li>'
            }
          </ol>
          <p class="panel-note">Licytujecie w tej kolejności.</p>
        </div>

        <form class="panel settings" novalidate>
          <h2 class="panel-title">Ustawienia</h2>
          <fieldset class="setting">
            <legend class="field-label">Kości na start</legend>
            <div class="pills">${Z.DICE_OPTIONS.map(
              (n) => `<label class="pill">
                <input type="radio" name="dice" id="dice-${n}" value="${n}" ${settings.dice === n ? "checked" : ""} ${disabled}>
                <span>${n}${n === 3 ? " <small>krócej</small>" : ""}</span>
              </label>`,
            ).join("")}</div>
          </fieldset>
          ${toggle("jokers", "Jokery ★.", "Jedynki liczą się do każdej liczby.")}
          ${toggle("exact", "„Co do sztuki”.", "Kto trafi dokładną liczbę, odzyskuje kość. Kto nie trafi, traci.")}
        </form>
      </div>

      <div class="start-bar">
        ${
          screen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${list.length >= 2 && online() ? "" : "disabled"}>Rzucamy kości</button>
               <p class="start-note">${list.length < 2 ? "Potrzebne są co najmniej dwie osoby, najlepiej trzy." : "Zacząć może każdy z graczy."}</p>`
        }
      </div>
      ${shareBox()}
    </section>`);

  bindShare();
  app.querySelector(".settings").addEventListener("change", (event) => {
    const form = event.currentTarget;
    dispatch({
      t: "settings",
      settings: { dice: Number(form.dice.value), jokers: form.jokers.checked, exact: form.exact.checked },
    });
  });
  app.querySelector("#start")?.addEventListener("click", () => dispatch({ t: "start" }));
}

// ---------- Licytacja ----------

function seats(game, meId) {
  return `
    <ol class="seats" aria-label="Gracze przy stole">
      ${game.order
        .map((id) => {
          const n = game.count[id];
          const bid = game.bids[id];
          const classes = ["seat"];
          if (id === game.turn) classes.push("is-turn");
          if (!n) classes.push("is-out");
          return `<li class="${classes.join(" ")}" ${id === game.turn ? 'aria-current="true"' : ""}>
            <span class="seat-name">${escape(nameOf(id))}${id === meId ? ' <span class="tag">ty</span>' : ""}</span>
            <span class="seat-dice"><span class="sr">${n ? `${n} ${diceWord(n)}` : ""}</span>${'<i aria-hidden="true"></i>'.repeat(n)}${n ? "" : "odpada"}</span>
            <span class="seat-bid">${bid ? bidMarkup(bid.q, bid.f) : ""}</span>
          </li>`;
        })
        .join("")}
    </ol>`;
}

function cup(game, meId) {
  const dice = game.dice[meId];
  if (!dice) return "";
  const open = session.peek === game.round;
  return `
    <button type="button" class="cup ${open ? "is-open" : ""}" id="cup" aria-expanded="${open}">
      <span class="cup-dice">${dice.map((d) => die(d, { joker: isJoker(game.rules, d) })).join("")}</span>
      <svg class="cup-shell" viewBox="0 0 200 150" aria-hidden="true">
        <path class="cup-body" d="M48 8h104l28 124H20z"/>
        <path class="cup-band" d="M41 40h118l5 22H36z"/>
        <rect class="cup-rim" x="12" y="126" width="176" height="18" rx="9"/>
      </svg>
      <span class="cup-hint">${cupHint(game, dice, open)}</span>
    </button>`;
}

const cupHint = (game, dice, open) =>
  open
    ? `<span class="sr">Twoje kości: ${diceLabel(game.rules, dice)}. </span>Dotknij, żeby zakryć`
    : "Dotknij kubka, żeby podejrzeć swoje kości";

// Przebicie, które gracz właśnie ustawia. Zaczyna od najniższego dozwolonego.
function draftFor(game) {
  const total = Z.totalDice(game);
  const open = Z.faces(game.rules).filter((f) => Z.minQuantity(game.bid, f) <= total);
  if (!open.length) return null;
  if (session.draft?.move !== game.move) {
    const f = game.bid && open.includes(game.bid.f) ? game.bid.f : open[0];
    session.draft = { move: game.move, f, q: Z.minQuantity(game.bid, f) };
  }
  return session.draft;
}

function controls(game) {
  const draft = draftFor(game);
  const total = Z.totalDice(game);
  const off = online() ? "" : "disabled";
  const picker = draft
    ? `<div class="picker">
        <div class="stepper" role="group" aria-label="Ile kości">
          <button type="button" class="step" id="less" aria-label="Mniej" ${draft.q <= Z.minQuantity(game.bid, draft.f) ? "disabled" : ""}>−</button>
          <output class="step-value" aria-live="polite">${draft.q}</output>
          <button type="button" class="step" id="more" aria-label="Więcej" ${draft.q >= total ? "disabled" : ""}>+</button>
        </div>
        <div class="faces" role="group" aria-label="Liczba oczek">
          ${Z.faces(game.rules)
            .map(
              (f) => `<button type="button" class="face" id="face-${f}" data-face="${f}" aria-pressed="${f === draft.f}"
                aria-label="${FACE_NAMES[f][1]}" ${Z.minQuantity(game.bid, f) > total ? "disabled" : ""}>${die(f)}</button>`,
            )
            .join("")}
        </div>
      </div>
      <button type="button" class="btn btn-big btn-bid" id="bid" ${off}>${game.bid ? "Przebijam" : "Licytuję"}: ${bidWords(draft.q, draft.f)}</button>`
    : '<p class="picker-note">Wyżej się nie da. Zostaje tylko sprawdzić.</p>';
  const calls = game.bid
    ? `<div class="calls">
        <button type="button" class="btn btn-big btn-check" id="check" ${off}>Sprawdzam!</button>
        ${game.rules.exact ? `<button type="button" class="btn" id="exact" ${off}>Co do sztuki: ${game.bid.q}</button>` : ""}
      </div>`
    : "";
  return `<div class="controls">${calls}${picker}</div>`;
}

function renderBid() {
  const { room, me } = session;
  const { game } = room.state;
  const myTurn = game.turn === me.id;
  const total = Z.totalDice(game);
  const turnName = escape(nameOf(game.turn));

  if (myTurn && session.buzzed !== game.move) {
    session.buzzed = game.move;
    navigator.vibrate?.(80);
  }
  if (myTurn) document.title = `Twoja kolej – ${TITLE}`;

  const claim = game.bid
    ? `<p class="claim-who">${game.bid.by === me.id ? "Twierdzisz" : `${escape(nameOf(game.bid.by))} twierdzi`}, że na stole jest co najmniej</p>
       <p class="claim-bid">${bidMarkup(game.bid.q, game.bid.f)}</p>`
    : `<p class="claim-who">Nowe rozdanie</p>
       <p class="claim-open">${myTurn ? "Zaczynasz licytację" : `Zaczyna ${turnName}`}</p>`;

  let status;
  if (myTurn) status = game.bid ? "Twoja kolej: przebij albo sprawdź." : "Twoja kolej: powiedz, ile czego jest na stole.";
  else if (isScreen()) status = `Kolej: ${turnName}`;
  else if (game.dice[me.id]) status = `Teraz ${turnName}.`;
  else if (game.order.includes(me.id)) status = `Nie masz już kości, ale możesz kibicować. Teraz ${turnName}.`;
  else status = `Ta partia już trwa. Wejdziesz do następnej. Teraz ${turnName}.`;

  paint(`
    <section class="play ${isScreen() ? "is-screen" : ""}">
      ${game.note ? `<p class="note" role="status">${escape(game.note)}</p>` : ""}
      <div class="claim">
        ${claim}
        <p class="claim-total">Razem w grze: ${total} ${diceWord(total)}${game.rules.jokers ? ". Jokery ★ też się liczą" : ""}.</p>
      </div>
      ${seats(game, me.id)}
      <p class="turn ${myTurn ? "is-mine" : ""}" role="status">${status}</p>
      ${cup(game, me.id)}
      ${myTurn ? controls(game) : ""}
      ${shareBox()}
    </section>`);

  bindShare();

  const cupEl = app.querySelector("#cup");
  cupEl?.addEventListener("click", () => {
    const open = session.peek !== game.round;
    session.peek = open ? game.round : null;
    cupEl.classList.toggle("is-open", open);
    cupEl.setAttribute("aria-expanded", open);
    cupEl.querySelector(".cup-hint").innerHTML = cupHint(game, game.dice[me.id], open);
  });

  if (!myTurn) return;
  const { draft } = session;
  const redraw = (change) => {
    Object.assign(draft, change);
    renderBid();
  };
  app.querySelector("#less")?.addEventListener("click", () => redraw({ q: draft.q - 1 }));
  app.querySelector("#more")?.addEventListener("click", () => redraw({ q: draft.q + 1 }));
  app.querySelectorAll("[data-face]").forEach((button) =>
    button.addEventListener("click", () => {
      const f = Number(button.dataset.face);
      redraw({ f, q: Math.max(draft.q, Z.minQuantity(game.bid, f)) });
    }),
  );
  app.querySelector("#bid")?.addEventListener("click", () => play({ t: "bid", q: draft.q, f: draft.f }));
  app.querySelector("#check")?.addEventListener("click", () => play({ t: "call", kind: "check" }));
  app.querySelector("#exact")?.addEventListener("click", () => play({ t: "call", kind: "exact" }));
}

// ---------- Odkrycie kości ----------

function renderReveal() {
  const { room, me } = session;
  const { game } = room.state;
  const { bid, result, rules } = game;
  const caller = escape(nameOf(result.by));
  const bidder = escape(nameOf(bid.by));
  const n = result.actual;
  const jokers = rules.jokers ? Object.values(game.dice).flat().filter((d) => d === Z.JOKER).length : 0;

  const found = n
    ? `Na stole ${plural(n, "jest", "są", "jest")} ${bidWords(n, bid.f)}`
    : `Na stole nie ma ani jednej ${FACE_NAMES[bid.f][1]}`;

  let verdict;
  if (result.loser === null) {
    verdict = result.gained ? `Co do sztuki! ${caller} odzyskuje kość.` : `Co do sztuki! ${caller} ma już komplet kości, więc nic nie zyskuje.`;
  } else {
    const loser = escape(nameOf(result.loser));
    verdict = result.eliminated ? `${loser} traci ostatnią kość i odpada.` : `${loser} traci kość.`;
  }
  const last = Z.alive(game).length < 2;
  // Kości wyskakują tylko przy pierwszym pokazaniu, nie przy każdym odświeżeniu ekranu.
  const fresh = session.shown !== game.round;
  session.shown = game.round;
  let hit = 0;

  const rows = Object.entries(game.dice)
    .map(
      ([id, dice]) => `<li class="hand ${id === result.loser ? "is-loser" : ""}">
        <span class="hand-name">${escape(nameOf(id))}${id === me.id ? ' <span class="tag">ty</span>' : ""}</span>
        <span class="hand-dice"><span class="sr">${diceLabel(rules, dice)}</span>${dice
          .map((d) => {
            const match = Z.matches(rules, d, bid.f);
            return die(d, { joker: isJoker(rules, d), cls: match ? "is-hit" : "is-miss", style: match ? `--n:${hit++}` : "" });
          })
          .join("")}</span>
      </li>`,
    )
    .join("");

  paint(`
    <section class="play reveal ${isScreen() ? "is-screen" : ""} ${fresh ? "is-fresh" : ""}">
      <p class="claim-who">${bidder}: „co najmniej ${bidWords(bid.q, bid.f)}”. ${caller}: „${result.kind === "exact" ? "co do sztuki" : "sprawdzam"}!”</p>
      <h1 class="reveal-title">${found}${jokers ? ` <small>(w tym jokery: ${jokers})</small>` : ""}</h1>
      <ol class="hands">${rows}</ol>
      <p class="verdict" role="status">${verdict}</p>
      <div class="next-bar">
        <button type="button" class="btn btn-big" id="next" ${online() ? "" : "disabled"}>${last ? "Pokaż wyniki" : "Następna runda"}</button>
        ${last ? "" : `<p class="start-note">Zaczyna ${escape(nameOf(result.starter))}.</p>`}
      </div>
      ${shareBox()}
    </section>`);

  bindShare();
  app.querySelector("#next").addEventListener("click", () => play({ t: "next" }));
}

// ---------- Koniec gry ----------

function renderEnd() {
  const { room, me } = session;
  const { players, game } = room.state;
  const title = !game.winner ? "Koniec gry" : game.winner === me.id ? "Wygrywasz!" : `Wygrywa ${escape(nameOf(game.winner))}!`;

  paint(`
    <section class="play end">
      <h1 class="end-title">${title}</h1>
      <p class="end-lede">Rund: ${game.round}. Kolejność przy stole na koniec:</p>
      <ol class="standings">
        ${Z.standings(game)
          .map(
            (id, i) => `<li class="${id === me.id ? "is-me" : ""}">
              <span class="st-place">${i + 1}.</span>
              <span class="st-name">${escape(nameOf(id))}</span>
              <span class="st-wins">${players[id]?.wins ? `wygrane: ${players[id].wins}` : ""}</span>
            </li>`,
          )
          .join("")}
      </ol>
      <div class="next-bar"><button type="button" class="btn btn-big" id="again" ${online() ? "" : "disabled"}>Zagrajmy jeszcze raz</button></div>
      ${shareBox()}
    </section>`);

  bindShare();
  app.querySelector("#again").addEventListener("click", () => play({ t: "lobby" }));
}

// ---------- Routing ----------

function render() {
  const route = routeFromHash();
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
  session?.room.leave();
  session = null;
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) render();
});

window.addEventListener("hashchange", render);
render();
