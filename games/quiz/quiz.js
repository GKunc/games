import { KATEGORIE } from "./pytania.js";
import { createSharedState, describeStatus } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile, qrButton } from "../../assets/js/lobby.js";

// ---------- Ustawienia ----------

const LETTERS = ["A", "B", "C", "D"];
const COUNTS = [10, 15, 20, 30];
const LIMITS = [10, 20, 30];
const LEVELS = {
  mix: { label: "Mieszane", note: "wszystkie poziomy", levels: [1, 2, 3] },
  easy: { label: "Łatwe", note: "na rozgrzewkę", levels: [1] },
  hard: { label: "Trudne", note: "dla wymiataczy", levels: [2, 3] },
};
// Ile ostatnio zadanych pytań pamięta pokój. Lista jest we wspólnym stanie, a serwer pokojów
// odrzuca wiadomości powyżej 64 KB, więc najstarsze pytania z czasem wracają do puli.
const MAX_USED = 600;
const DEFAULT_SETTINGS = { count: 15, limit: 20, level: "mix", cats: KATEGORIE.map((k) => k.id) };
const MAX_CUSTOM = 60;
const MAX_POINTS = 1000;
const MIN_POINTS = 500;
// Gospodarz przyjmuje „czas minął” chwilę przed końcem, bo zegary telefonów trochę się różnią.
const REVEAL_SLACK = 1500;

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

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// ---------- Zapis w przeglądarce ----------

const stateKey = (code) => `quiz:${code}`;
const meKey = (code) => `quiz-ja:${code}`;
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
    if (value === null) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify(value));
  } catch {
    // Brak miejsca albo tryb prywatny: gra działa dalej, tylko bez zapisu.
  }
}

function emptyState() {
  return { phase: "lobby", players: {}, custom: [], settings: DEFAULT_SETTINGS, used: [], game: null };
}

function loadState(code) {
  const saved = readJson(localStorage, stateKey(code));
  return saved && typeof saved === "object" && saved.players ? { ...emptyState(), ...saved } : emptyState();
}

function loadMe(code) {
  return readJson(sessionStorage, meKey(code)) ?? readJson(localStorage, meKey(code));
}

function saveMe(code, me) {
  writeJson(sessionStorage, meKey(code), me);
  writeJson(localStorage, meKey(code), me);
}

// ---------- Sprawdzanie danych od graczy ----------

const cleanText = (raw, max) => (typeof raw === "string" ? raw.replace(/\s+/g, " ").trim().slice(0, max) : "");

function cleanSettings(raw) {
  if (!raw || typeof raw !== "object") return null;
  const count = COUNTS.includes(raw.count) ? raw.count : null;
  const limit = LIMITS.includes(raw.limit) ? raw.limit : null;
  const level = LEVELS[raw.level] ? raw.level : null;
  const known = KATEGORIE.map((k) => k.id);
  const cats = Array.isArray(raw.cats) ? known.filter((id) => raw.cats.includes(id)) : null;
  if (!count || !limit || !level || !cats) return null;
  return { count, limit, level, cats };
}

// Pytanie: tekst, cztery różne odpowiedzi (pierwsza dobra w pytaniu własnym).
function cleanCustom(raw, by) {
  if (!raw || typeof raw !== "object") return null;
  const q = cleanText(raw.q, 200);
  const a = Array.isArray(raw.a) ? raw.a.slice(0, 4).map((x) => cleanText(x, 80)) : [];
  if (!q || a.length !== 4 || a.some((x) => !x)) return null;
  if (new Set(a.map((x) => x.toLocaleLowerCase("pl"))).size !== 4) return null;
  const id = typeof raw.id === "string" ? raw.id.slice(0, 20) : "";
  return id ? { id, q, a, by } : null;
}

function cleanQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const q = cleanText(raw.q, 200);
  const a = Array.isArray(raw.a) ? raw.a.slice(0, 4).map((x) => cleanText(x, 80)) : [];
  const ok = raw.ok;
  if (!q || a.length !== 4 || a.some((x) => !x) || !Number.isInteger(ok) || ok < 0 || ok > 3) return null;
  return {
    q,
    a,
    ok,
    cat: cleanText(raw.cat, 40),
    key: typeof raw.key === "string" ? raw.key.slice(0, 40) : null,
    by: typeof raw.by === "string" ? raw.by.slice(0, 40) : null,
  };
}

// ---------- Zasady ----------

// Kto odpowiada na pytanie: wszyscy gracze poza autorem pytania własnego.
const answerers = (players, question) => Object.keys(players).filter((id) => id !== question.by);

function points(ms, limit) {
  const left = Math.max(0, Math.min(1, 1 - ms / (limit * 1000)));
  return Math.round((MIN_POINTS + (MAX_POINTS - MIN_POINTS) * left) / 10) * 10;
}

function reveal(state) {
  const { game, players } = state;
  const question = game.questions[game.i];
  const gains = {};
  const nextPlayers = { ...players };
  for (const [id, answer] of Object.entries(game.answers)) {
    const gain = answer.c === question.ok ? points(answer.ms, game.limit) : 0;
    gains[id] = gain;
    if (gain && nextPlayers[id]) nextPlayers[id] = { ...nextPlayers[id], score: nextPlayers[id].score + gain };
  }
  return { ...state, phase: "reveal", players: nextPlayers, game: { ...game, gains } };
}

// Pytanie kończy się od razu, gdy odpowiedzieli wszyscy, którzy mogą (także gdy nie ma nikogo takiego).
function settle(state) {
  if (state.phase !== "question") return state;
  const { game, players } = state;
  const everyone = answerers(players, game.questions[game.i]).every((id) => game.answers[id]);
  return everyone ? reveal(state) : state;
}

function startQuestion(state, i) {
  return settle({ ...state, phase: "question", game: { ...state.game, i, startedAt: Date.now(), answers: {}, gains: {} } });
}

// Jedyne miejsce, w którym zmienia się stan. Wywołuje je gospodarz, więc Date.now()
// to zawsze jego zegar: czas odpowiedzi liczy się tak samo dla wszystkich.
function reduce(state, action) {
  const { players, phase, game } = state;
  const by = typeof action?.by === "string" ? action.by : "";
  const actor = players[by];

  switch (action?.t) {
    case "join": {
      const name = cleanText(action.name, 20);
      if (!by || !name) return state;
      if (actor?.name === name) return state;
      return { ...state, players: { ...players, [by]: { name, score: actor?.score ?? 0 } } };
    }

    case "leave": {
      if (!actor) return state;
      const next = { ...players };
      delete next[by];
      return settle({ ...state, players: next });
    }

    case "settings": {
      const settings = cleanSettings(action.settings);
      if (!actor || phase !== "lobby" || !settings) return state;
      return { ...state, settings };
    }

    case "add": {
      const question = cleanCustom(action.question, by);
      if (!actor || !question || state.custom.length >= MAX_CUSTOM) return state;
      if (state.custom.some((c) => c.id === question.id)) return state;
      return { ...state, custom: [...state.custom, question] };
    }

    case "remove": {
      if (!actor) return state;
      return { ...state, custom: state.custom.filter((c) => !(c.id === action.id && c.by === by)) };
    }

    case "start": {
      if (!actor || (phase !== "lobby" && phase !== "end")) return state;
      const questions = Array.isArray(action.questions) ? action.questions.slice(0, 100).map(cleanQuestion) : [];
      if (!questions.length || questions.some((q) => !q)) return state;
      const limit = LIMITS.includes(action.limit) ? action.limit : DEFAULT_SETTINGS.limit;
      const usedCustom = new Set(Array.isArray(action.customIds) ? action.customIds : []);
      const resetUsed = Boolean(action.resetUsed);
      const keys = questions.map((q) => q.key).filter(Boolean);
      const zeroed = Object.fromEntries(Object.entries(players).map(([id, p]) => [id, { ...p, score: 0 }]));
      return startQuestion(
        {
          ...state,
          players: zeroed,
          custom: state.custom.filter((c) => !usedCustom.has(c.id)),
          used: [...(resetUsed ? [] : state.used), ...keys].slice(-MAX_USED),
          game: { questions, limit },
        },
        0,
      );
    }

    case "answer": {
      if (!actor || phase !== "question" || action.q !== game.i) return state;
      const question = game.questions[game.i];
      const c = action.c;
      if (question.by === by || game.answers[by] || !Number.isInteger(c) || c < 0 || c > 3) return state;
      const ms = Math.max(0, Math.min(game.limit * 1000, Date.now() - game.startedAt));
      return settle({ ...state, game: { ...game, answers: { ...game.answers, [by]: { c, ms } } } });
    }

    case "reveal": {
      if (phase !== "question" || action.q !== game.i) return state;
      if (Date.now() - game.startedAt < game.limit * 1000 - REVEAL_SLACK) return state;
      return reveal(state);
    }

    case "next": {
      if (phase !== "reveal" || action.q !== game.i) return state;
      if (game.i + 1 >= game.questions.length) return { ...state, phase: "end" };
      return startQuestion(state, game.i + 1);
    }

    case "lobby": {
      if (phase !== "end") return state;
      return { ...state, phase: "lobby", game: null };
    }
  }
  return state;
}

// ---------- Losowanie pytań ----------

function pickQuestions(state) {
  const { settings, custom, used } = state;
  const levels = LEVELS[settings.level].levels;
  const pool = [];
  for (const kat of KATEGORIE) {
    if (!settings.cats.includes(kat.id)) continue;
    kat.pytania.forEach((p, n) => {
      if (levels.includes(p[0])) pool.push({ key: `${kat.id}:${n}`, cat: kat.nazwa, q: p[1], a: p.slice(2) });
    });
  }

  const ownCustom = custom.slice(0, 100);
  const needed = Math.max(0, settings.count - ownCustom.length);
  const usedSet = new Set(used);
  let fresh = pool.filter((p) => !usedSet.has(p.key));
  // Gdy nowych pytań brakuje, zaczynamy od początku całą pulę.
  const resetUsed = fresh.length < needed;
  if (resetUsed) fresh = pool;

  const picked = [
    ...shuffle(fresh).slice(0, needed),
    ...ownCustom.map((c) => ({ key: null, cat: "Pytanie od gracza", q: c.q, a: c.a, by: c.by })),
  ];

  const questions = shuffle(picked).map((p) => {
    const order = shuffle([0, 1, 2, 3]);
    return { q: p.q, a: order.map((k) => p.a[k]), ok: order.indexOf(0), cat: p.cat, key: p.key, by: p.by ?? null };
  });
  return { questions, customIds: ownCustom.map((c) => c.id), resetUsed };
}

function poolSize(settings) {
  const levels = LEVELS[settings.level].levels;
  return KATEGORIE.filter((k) => settings.cats.includes(k.id)).reduce(
    (sum, k) => sum + k.pytania.filter((p) => levels.includes(p[0])).length,
    0,
  );
}

// ---------- Pomocnicze ----------

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek

function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function go(hash) {
  location.hash = hash;
}

function plural(n, one, few, many) {
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

const fmt = (n) => n.toLocaleString("pl-PL");

function routeFromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const code = normalizeCode(params.get("gra"));
  return code ? { view: "game", code } : { view: "start" };
}

// Przerysowanie całego ekranu bez gubienia tego, co ktoś właśnie wpisuje.
function paint(html) {
  const focusedId = document.activeElement?.id;
  const kept = [...app.querySelectorAll("input[id], textarea[id]")].map((el) => ({
    id: el.id,
    value: el.value,
    type: el.type,
    start: el.selectionStart,
    end: el.selectionEnd,
  }));
  app.innerHTML = html;
  for (const k of kept) {
    if (k.type === "radio" || k.type === "checkbox") continue; // te ustawia wspólny stan
    const el = app.querySelector(`#${k.id}`);
    if (!el) continue;
    el.value = k.value;
    if (k.id === focusedId) {
      el.focus();
      try {
        el.setSelectionRange(k.start, k.end);
      } catch {
        // Nie każde pole ma zaznaczenie tekstu.
      }
    }
  }
  if (focusedId && !app.contains(document.activeElement)) app.querySelector(`#${focusedId}`)?.focus();
}

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  const total = KATEGORIE.reduce((sum, k) => sum + k.pytania.length, 0);
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Quiz</h1>
      <p class="start-lede">Pytanie, cztery odpowiedzi i tykający zegar. Każdy klika na swoim telefonie, a punkty są za trafienie i za szybkość.</p>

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
          <li>Jedna osoba zakłada pokój, a pozostali wybierają go z listy albo wpisują kod. Każdy gra na swoim telefonie.</li>
          <li>Przed startem wybieracie kategorie, trudność, liczbę pytań i czas na odpowiedź. Każdy może też dopisać własne pytania, na przykład o solenizancie.</li>
          <li>Wszyscy widzą to samo pytanie i wybierają jedną z czterech odpowiedzi. Zmienić zdania się nie da.</li>
          <li>Dobra odpowiedź daje od ${MIN_POINTS} do ${fmt(MAX_POINTS)} punktów: im szybciej, tym więcej. Zła odpowiedź albo brak odpowiedzi to zero.</li>
          <li>Na własne pytanie autor nie odpowiada, bo zna wynik. Wygrywa ten, kto po ostatnim pytaniu ma najwięcej punktów.</li>
        </ol>
        <p class="rules-note">W bazie jest ${total} pytań w ${KATEGORIE.length} kategoriach. Laptop albo telewizor można dołączyć jako wspólny ekran z pytaniami i wynikami.</p>
        <p class="rules-note">Część pytań powstała na podstawie baz <a href="https://huggingface.co/datasets/ipipan/polqa">PolQA</a> (P. Rybak, P. Przybyła, M. Ogrodniczuk) i <a href="https://opentdb.com">Open Trivia DB</a>. Zostały przerobione i są na licencji <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pl">CC BY-SA 4.0</a>.</p>
      </section>
    </section>`;

  mountLobby(app.querySelector(".lobby-slot"), { game: "quiz", newCode: randomCode });

  const form = app.querySelector(".join-code");
  const error = app.querySelector("#join-error");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = normalizeCode(form.code.value);
    if (!code) {
      error.textContent = "Kod ma 4 znaki, na przykład K7Q2. Pokazuje go każdy, kto już jest w grze.";
      form.code.focus();
      return;
    }
    go(`gra=${code}`);
  });
}

// ---------- Połączenie ----------

let session = null; // { code, room, me, naming }
let syncStatus = { role: "connecting", devices: 1 };
let clock = null;   // { key, start, timer } odliczanie bieżącego pytania na tym urządzeniu

function openSession(code) {
  if (session?.code === code) return session;
  const previous = session;
  if (previous) setTimeout(() => previous.room.leave(), 1500);

  const current = { code, room: null, me: loadMe(code) };
  session = current;
  syncStatus = { role: "connecting", devices: 1 };

  current.room = createSharedState({
    roomId: `quiz-${code}`,
    initial: loadState(code),
    reduce,
    onChange: (state) => {
      if (session !== current) return;
      writeJson(localStorage, stateKey(code), state);
      syncMe();
      renderGame();
    },
    onStatus: (status) => {
      if (session !== current) return;
      const wasLocked = syncStatus.role === "locked";
      syncStatus = status;
      if ((wasLocked || status.role === "locked") && current.room) return renderGame();
      syncMe();
      showStatus();
    },
  });
  return current;
}

function dispatch(action) {
  session.room.dispatch({ ...action, by: session.me?.id });
}

function syncMe() {
  const { me, room } = session;
  if (!me || me.role === "screen" || syncStatus.role === "connecting" || syncStatus.role === "locked") return;
  if (room.state.players[me.id]?.name === me.name) return;
  room.dispatch({ t: "join", by: me.id, name: me.name });
}

function showStatus() {
  const el = app.querySelector(".sync-status");
  if (!el) return;
  el.dataset.role = syncStatus.role;
  el.querySelector(".sync-text").textContent = describeStatus(syncStatus);
}

const statusMarkup = () =>
  `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${describeStatus(syncStatus)}</span></p>`;

// ---------- Odliczanie ----------
// Każde urządzenie liczy czas samo. Start bierzemy z zegara gospodarza, jeśli zgadza się
// z naszym, a gdy nie (np. po odświeżeniu strony z innym zegarem), od chwili zobaczenia pytania.

function stopClock() {
  if (clock) clearInterval(clock.timer);
  clock = null;
}

function runClock(game) {
  const key = `${game.startedAt}:${game.i}`;
  if (clock?.key !== key) {
    stopClock();
    const now = Date.now();
    const sinceStart = now - game.startedAt;
    const start = sinceStart >= -2000 && sinceStart <= game.limit * 1000 ? Math.min(now, game.startedAt) : now;
    clock = { key, start, timer: null, asked: 0 };
    clock.timer = setInterval(() => tick(game), 200);
  }
  tick(game);
}

function tick(game) {
  if (!clock) return;
  const total = game.limit * 1000;
  const left = Math.max(0, total - (Date.now() - clock.start));
  const bar = app.querySelector(".timer-fill");
  const num = app.querySelector(".timer-num");
  if (bar) bar.style.transform = `scaleX(${left / total})`;
  if (num) num.textContent = Math.ceil(left / 1000);
  app.querySelector(".timer")?.classList.toggle("is-low", left <= 5000);
  // Czas minął: prosimy gospodarza o pokazanie odpowiedzi, co półtorej sekundy aż do skutku.
  if (left === 0 && Date.now() - clock.asked > 1500) {
    clock.asked = Date.now();
    session.room.dispatch({ t: "reveal", q: game.i });
  }
}

// ---------- Dołączanie ----------

function renderJoin() {
  const { code, room } = session;
  const savedName = session.me?.name ?? readJson(localStorage, NAME_KEY) ?? "";
  const names = Object.values(room.state.players).map((p) => p.name);
  document.title = `Dołącz do gry ${code} – Quiz`;

  paint(`
    <section class="join">
      <p class="share-code">Gra <span class="code">${code}</span></p>
      <h1 class="join-title">Dołącz do quizu</h1>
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
        <p>Ten laptop albo telewizor ma tylko pokazywać pytania i wyniki?</p>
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
    const name = cleanText(form.name.value, 20);
    const error = app.querySelector("#join-form-error");
    if (!name) {
      error.textContent = "Wpisz imię, żeby inni wiedzieli, kto gra.";
      form.name.focus();
      return;
    }
    const taken = Object.entries(room.state.players).some(
      ([id, p]) => id !== session.me?.id && p.name.toLocaleLowerCase("pl") === name.toLocaleLowerCase("pl"),
    );
    if (taken) {
      error.textContent = "Ktoś w tej grze ma już takie imię. Dodaj inicjał albo wpisz przezwisko.";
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
    if (session.me?.id) dispatch({ t: "leave" });
    session.naming = false;
    session.me = { role: "screen" };
    saveMe(code, session.me);
    renderGame();
  });
}

// ---------- Gra ----------

function renderLocked() {
  document.title = `Quiz ${session.code} – Wieczór Gier`;
  app.innerHTML = passwordPrompt(session.code, syncStatus);
  bindPasswordPrompt(app, session.room);
}

function renderGame() {
  if (syncStatus.role === "locked") return renderLocked();
  if (!session.me || session.naming) return renderJoin();
  const { phase } = session.room.state;
  document.title = `Quiz ${session.code} – Wieczór Gier`;
  if (phase !== "question") stopClock();
  if (phase === "lobby") renderWaiting();
  else if (phase === "question" || phase === "reveal") renderQuestion();
  else renderEnd();
}

const isScreen = () => session.me?.role === "screen";

function shareBox(extra = "") {
  const { code, me } = session;
  const who = isScreen() ? "To urządzenie jest wspólnym ekranem." : `Grasz jako <strong>${escape(me.name)}</strong>.`;
  return `
    <aside class="share${session.room.state.phase === "lobby" && isScreen() ? " is-screen" : ""}">
      ${session.room.state.phase === "lobby" ? qrTile(code) : ""}
      <div>
        <p class="share-code">Kod gry <span class="code">${code}</span></p>
        <p class="share-text">Pozostali otwierają tę stronę na swoich telefonach i wpisują kod.</p>
        <p class="share-me">${who}</p>
        ${statusMarkup()}
      </div>
      <div class="share-actions">
        <button type="button" class="btn-quiet" data-action="copy">Kopiuj link do gry</button>
        ${session.room.state.phase === "lobby" ? "" : qrButton(code)}
        <button type="button" class="btn-quiet" data-action="rename">${isScreen() ? "Dołącz jako gracz" : "Zmień imię"}</button>
        ${extra}
      </div>
      <p class="share-feedback" role="status" aria-live="polite"></p>
    </aside>`;
}

function bindShare() {
  app.querySelector('[data-action="copy"]')?.addEventListener("click", async () => {
    const url = `${location.origin}${location.pathname}#gra=${session.code}`;
    const feedback = app.querySelector(".share-feedback");
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = "Skopiowano link do gry.";
    } catch {
      feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
    }
  });
  app.querySelector('[data-action="rename"]')?.addEventListener("click", () => {
    if (isScreen()) session.me = null;
    session.naming = true;
    renderJoin();
  });
}

function playerList(players, meId) {
  const list = Object.entries(players).sort(([, a], [, b]) => a.name.localeCompare(b.name, "pl"));
  if (!list.length) return '<li class="muted">Nikt jeszcze nie dołączył.</li>';
  return list.map(([id, p]) => `<li>${escape(p.name)}${id === meId ? ' <span class="tag">ty</span>' : ""}</li>`).join("");
}

// ---------- Poczekalnia: ustawienia i własne pytania ----------

function renderWaiting() {
  const { room, me } = session;
  const { players, settings, custom } = room.state;
  const screen = isScreen();
  const count = Object.keys(players).length;
  const pool = poolSize(settings);
  const mine = custom.filter((c) => c.by === me.id);
  const others = custom.length - mine.length;
  const disabled = screen ? "disabled" : "";
  const canStart = !screen && count > 0 && (pool > 0 || custom.length > 0);

  const option = (name, value, label, checked, note = "") => `
    <label class="pill">
      <input type="radio" name="${name}" id="${name}-${value}" value="${value}" ${checked ? "checked" : ""} ${disabled}>
      <span>${label}${note ? ` <small>${note}</small>` : ""}</span>
    </label>`;

  const customList = mine.length
    ? `<ul class="custom-list">${mine
        .map(
          (c) => `<li><span class="custom-q">${escape(c.q)}</span> <span class="custom-a">${escape(c.a[0])}</span>
            <button type="button" class="btn-quiet btn-small" data-remove="${escape(c.id)}" aria-label="Usuń pytanie: ${escape(c.q)}">Usuń</button></li>`,
        )
        .join("")}</ul>`
    : "";

  paint(`
    <section class="waiting">
      <h1 class="waiting-title">Poczekalnia</h1>
      <div class="waiting-grid">
        <div class="panel">
          <h2 class="panel-title">Gracze <span class="panel-count">${count}</span></h2>
          <ul class="player-list">${playerList(players, me.id)}</ul>
        </div>

        <form class="panel settings" novalidate>
          <h2 class="panel-title">Ustawienia</h2>
          <fieldset class="setting">
            <legend class="field-label">Kategorie</legend>
            <div class="pills">
              ${KATEGORIE.map(
                (k) => `<label class="pill">
                  <input type="checkbox" name="cats" id="cat-${k.id}" value="${k.id}" ${settings.cats.includes(k.id) ? "checked" : ""} ${disabled}>
                  <span>${k.nazwa}</span>
                </label>`,
              ).join("")}
            </div>
          </fieldset>
          <fieldset class="setting">
            <legend class="field-label">Trudność</legend>
            <div class="pills">${Object.entries(LEVELS).map(([id, l]) => option("level", id, l.label, settings.level === id)).join("")}</div>
          </fieldset>
          <fieldset class="setting">
            <legend class="field-label">Liczba pytań</legend>
            <div class="pills">${COUNTS.map((n) => option("count", n, n, settings.count === n)).join("")}</div>
          </fieldset>
          <fieldset class="setting">
            <legend class="field-label">Czas na odpowiedź</legend>
            <div class="pills">${LIMITS.map((n) => option("limit", n, `${n} s`, settings.limit === n)).join("")}</div>
          </fieldset>
          <p class="setting-note">${
            pool
              ? `Do wylosowania: ${pool} ${plural(pool, "pytanie", "pytania", "pytań")}.`
              : custom.length
                ? "Bez kategorii zagracie tylko własnymi pytaniami."
                : "Wybierz co najmniej jedną kategorię albo dopisz własne pytania."
          }</p>
        </form>

        <div class="panel custom">
          <h2 class="panel-title">Własne pytania <span class="panel-count">${custom.length}</span></h2>
          <p class="panel-note">Wszystkie trafią do najbliższej gry, a resztę dolosujemy z bazy. Pozostali nie widzą ich przed grą, a autor na swoje pytanie nie odpowiada.${others ? ` Inni gracze dopisali już ${others} ${plural(others, "pytanie", "pytania", "pytań")}.` : ""}</p>
          ${customList}
          ${
            screen
              ? ""
              : `<form class="custom-form" novalidate>
            <label class="field-label" for="cq">Pytanie</label>
            <textarea class="text-input" id="cq" name="q" rows="2" maxlength="200" placeholder="np. Gdzie Ania była na Erasmusie?"></textarea>
            <label class="field-label" for="ca0">Dobra odpowiedź</label>
            <input class="text-input" id="ca0" name="a0" maxlength="80" autocomplete="off">
            <span class="field-label">Złe odpowiedzi</span>
            <div class="custom-wrong">
              ${[1, 2, 3].map((n) => `<input class="text-input" id="ca${n}" name="a${n}" maxlength="80" autocomplete="off" aria-label="Zła odpowiedź ${n}">`).join("")}
            </div>
            <p class="form-error" id="custom-error" role="alert"></p>
            <button type="submit" class="btn">Dodaj pytanie</button>
          </form>`
          }
        </div>
      </div>

      <div class="start-bar">
        ${
          screen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" data-action="start" ${canStart ? "" : "disabled"}>Zaczynamy</button>
               <p class="start-note">${count < 2 ? "Poczekaj, aż dołączą inni, albo zagraj w pojedynkę." : "Zacząć może każdy z graczy."}</p>`
        }
      </div>
      ${shareBox()}
    </section>`);

  bindShare();

  app.querySelector(".settings").addEventListener("change", (event) => {
    const form = event.currentTarget;
    const cats = [...form.querySelectorAll('input[name="cats"]:checked')].map((el) => el.value);
    dispatch({
      t: "settings",
      settings: { cats, level: form.level.value, count: Number(form.count.value), limit: Number(form.limit.value) },
    });
  });

  app.querySelector(".custom-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const error = app.querySelector("#custom-error");
    const q = cleanText(form.q.value, 200);
    const a = [0, 1, 2, 3].map((n) => cleanText(form[`a${n}`].value, 80));
    if (!q) {
      error.textContent = "Wpisz treść pytania.";
      form.q.focus();
      return;
    }
    const empty = a.findIndex((x) => !x);
    if (empty >= 0) {
      error.textContent = empty === 0 ? "Wpisz dobrą odpowiedź." : "Wpisz wszystkie trzy złe odpowiedzi.";
      form[`a${empty}`].focus();
      return;
    }
    if (new Set(a.map((x) => x.toLocaleLowerCase("pl"))).size !== 4) {
      error.textContent = "Odpowiedzi muszą się od siebie różnić.";
      return;
    }
    if (custom.length >= MAX_CUSTOM) {
      error.textContent = `Na jedną grę mieści się ${MAX_CUSTOM} własnych pytań.`;
      return;
    }
    form.reset();
    dispatch({ t: "add", question: { id: randomId(), q, a } });
    form.q.focus();
  });

  app.querySelectorAll("[data-remove]").forEach((button) =>
    button.addEventListener("click", () => dispatch({ t: "remove", id: button.dataset.remove })),
  );

  app.querySelector('[data-action="start"]')?.addEventListener("click", () => {
    const { questions, customIds, resetUsed } = pickQuestions(room.state);
    if (!questions.length) return;
    dispatch({ t: "start", questions, customIds, resetUsed, limit: room.state.settings.limit });
  });
}

// ---------- Pytanie i odpowiedź ----------

function ranking(players) {
  return Object.entries(players).sort(([, a], [, b]) => b.score - a.score || a.name.localeCompare(b.name, "pl"));
}

// Miejsca z remisami: 1, 2, 2, 4…
function places(sorted) {
  let last = null;
  let place = 0;
  return sorted.map(([, p], i) => {
    if (p.score !== last) place = i + 1;
    last = p.score;
    return place;
  });
}

function renderQuestion() {
  const { room, me } = session;
  const { players, phase, game } = room.state;
  const question = game.questions[game.i];
  const revealed = phase === "reveal";
  const screen = isScreen();
  const mine = question.by && question.by === me.id;
  const myAnswer = game.answers[me.id];
  const canAnswer = !revealed && !screen && !mine && !myAnswer && Boolean(players[me.id]);
  const eligible = answerers(players, question);
  const answeredCount = eligible.filter((id) => game.answers[id]).length;
  const author = question.by ? players[question.by]?.name : null;
  const last = game.i + 1 >= game.questions.length;

  const counts = [0, 0, 0, 0];
  for (const a of Object.values(game.answers)) counts[a.c]++;

  const answers = question.a
    .map((text, k) => {
      const classes = ["answer", `answer-${k}`];
      if (myAnswer?.c === k) classes.push("is-mine");
      if (revealed) classes.push(k === question.ok ? "is-right" : "is-wrong");
      const count = revealed ? `<span class="answer-count">${counts[k]}</span>` : "";
      const label = revealed
        ? `${LETTERS[k]}: ${text}${k === question.ok ? ", dobra odpowiedź" : ""}, ${counts[k]} ${plural(counts[k], "głos", "głosy", "głosów")}`
        : `${LETTERS[k]}: ${text}`;
      return `<button type="button" class="${classes.join(" ")}" data-c="${k}" ${canAnswer ? "" : "disabled"} aria-label="${escape(label)}">
          <span class="answer-letter" aria-hidden="true">${LETTERS[k]}</span>
          <span class="answer-text">${escape(text)}</span>${count}
        </button>`;
    })
    .join("");

  // Pasek pod odpowiedziami
  let status;
  if (!revealed) {
    const waiting = `Odpowiedzi: ${answeredCount} z ${eligible.length}.`;
    if (mine) status = `To Twoje pytanie, więc tym razem nie odpowiadasz. ${waiting}`;
    else if (myAnswer) status = `Odpowiedź zapisana: ${LETTERS[myAnswer.c]}. ${waiting}`;
    else if (screen || !players[me.id]) status = waiting;
    else status = "Wybierz odpowiedź. Zmienić jej się nie da.";
  } else if (screen || mine || !players[me.id]) {
    status = `Dobra odpowiedź: <strong>${LETTERS[question.ok]}. ${escape(question.a[question.ok])}</strong>`;
  } else if (!myAnswer) {
    status = "Brak odpowiedzi, zero punktów.";
  } else if (myAnswer.c === question.ok) {
    status = `<strong>Dobrze!</strong> +${fmt(game.gains[me.id] ?? 0)} pkt, odpowiedź w ${(myAnswer.ms / 1000).toFixed(1).replace(".", ",")} s.`;
  } else {
    status = `<strong>Źle.</strong> Dobra odpowiedź to ${LETTERS[question.ok]}. ${escape(question.a[question.ok])}.`;
  }

  // Ranking po odpowiedzi
  let board = "";
  if (revealed) {
    const sorted = ranking(players);
    const place = places(sorted);
    board = `
      <ol class="scoreboard">
        ${sorted
          .map(([id, p], n) => {
            const gain = game.gains[id];
            return `<li class="${id === me.id ? "is-me" : ""}">
              <span class="sb-place">${place[n]}.</span>
              <span class="sb-name">${escape(p.name)}</span>
              <span class="sb-gain">${gain ? `+${fmt(gain)}` : ""}</span>
              <span class="sb-score">${fmt(p.score)}</span>
            </li>`;
          })
          .join("")}
      </ol>`;
  }

  paint(`
    <section class="play ${screen ? "is-screen" : ""}">
      <div class="q-head">
        <p class="q-num">Pytanie ${game.i + 1} z ${game.questions.length}</p>
        <p class="q-cat">${escape(question.cat)}${author ? `: ${escape(author)}` : ""}</p>
      </div>
      ${
        revealed
          ? ""
          : `<div class="timer" role="timer" aria-label="Pozostały czas">
              <div class="timer-track"><div class="timer-fill"></div></div>
              <span class="timer-num">${game.limit}</span>
            </div>`
      }
      <h1 class="q-text">${escape(question.q)}</h1>
      <div class="answers" role="group" aria-label="Odpowiedzi">${answers}</div>
      <p class="q-status ${revealed && myAnswer ? (myAnswer.c === question.ok ? "is-good" : "is-bad") : ""}" role="status">${status}</p>
      ${
        revealed
          ? `<div class="next-bar"><button type="button" class="btn btn-big" data-action="next">${last ? "Pokaż wyniki" : "Następne pytanie"}</button></div>${board}`
          : ""
      }
      ${shareBox()}
    </section>`);

  bindShare();
  if (!revealed) runClock(game);

  app.querySelector(".answers").addEventListener("click", (event) => {
    const button = event.target.closest(".answer");
    if (!button || button.disabled) return;
    dispatch({ t: "answer", q: game.i, c: Number(button.dataset.c) });
  });
  app.querySelector('[data-action="next"]')?.addEventListener("click", () => dispatch({ t: "next", q: game.i }));
}

// ---------- Koniec gry ----------

function renderEnd() {
  const { room, me } = session;
  const { players } = room.state;
  const sorted = ranking(players);
  const place = places(sorted);
  const winners = sorted.filter((_, n) => place[n] === 1).map(([, p]) => p.name);
  const myPlace = place[sorted.findIndex(([id]) => id === me.id)];

  const podium = sorted
    .slice(0, 3)
    .map(
      ([id, p], n) => `<li class="podium-${place[n]} ${id === me.id ? "is-me" : ""}">
        <span class="podium-place">${place[n]}</span>
        <span class="podium-name">${escape(p.name)}</span>
        <span class="podium-score">${fmt(p.score)} pkt</span>
      </li>`,
    )
    .join("");

  const rest = sorted
    .slice(3)
    .map(
      ([id, p], n) => `<li class="${id === me.id ? "is-me" : ""}">
        <span class="sb-place">${place[n + 3]}.</span>
        <span class="sb-name">${escape(p.name)}</span>
        <span class="sb-gain"></span>
        <span class="sb-score">${fmt(p.score)}</span>
      </li>`,
    )
    .join("");

  paint(`
    <section class="play end">
      <h1 class="end-title">${
        winners.length > 1 ? `Remis! Wygrywają ${escape(winners.join(" i "))}` : winners.length ? `Wygrywa ${escape(winners[0])}!` : "Koniec gry"
      }</h1>
      ${myPlace ? `<p class="end-me">Twoje miejsce: ${myPlace}. z ${sorted.length}.</p>` : ""}
      <ol class="podium">${podium}</ol>
      ${rest ? `<ol class="scoreboard">${rest}</ol>` : ""}
      ${
        isScreen()
          ? ""
          : `<div class="next-bar"><button type="button" class="btn btn-big" data-action="lobby">Zagrajmy jeszcze raz</button></div>`
      }
      ${shareBox()}
    </section>`);

  bindShare();
  app.querySelector('[data-action="lobby"]')?.addEventListener("click", () => dispatch({ t: "lobby" }));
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
