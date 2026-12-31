import { WORDS } from "./words.js";
import { createSharedState, describeStatus, copyRoomAccess } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile, qrButton } from "../../assets/js/lobby.js";

// ---------- Drużyny i role ----------

const TEAMS = {
  a: { name: "Lisy", genitive: "Lisów" },
  b: { name: "Żaby", genitive: "Żab" },
};
const CARD_ROLES = { a: "Lisy", b: "Żaby", n: "Przechodzień", x: "Zabójca" };
const PLAYER_ROLES = { captain: "kapitan", agent: "agent" };
const other = (team) => (team === "a" ? "b" : "a");

// ---------- Kod gry i losowanie planszy ----------
// Plansza wynika w całości z kodu, więc każde urządzenie wylicza ją samo.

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

function hashString(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  return h1 >>> 0;
}

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function makeBoard(code) {
  const rng = mulberry32(hashString(`kryptonim:${code}`));
  const words = shuffle([...WORDS], rng).slice(0, 25);
  const first = rng() < 0.5 ? "a" : "b";
  const roles = shuffle(
    [...Array(9).fill(first), ...Array(8).fill(other(first)), ...Array(7).fill("n"), "x"],
    rng,
  );
  return { code, words, roles, first };
}

// ---------- Zapis w przeglądarce ----------

const stateKey = (code) => `kryptonim:${code}`;
const meKey = (code) => `kryptonim-ja:${code}`;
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

function loadState(code) {
  const saved = readJson(localStorage, stateKey(code));
  return {
    events: Array.isArray(saved?.events) ? saved.events : [],
    players: saved?.players && typeof saved.players === "object" ? saved.players : {},
    next: saved?.next ?? null,
  };
}

// Kim jestem w tej grze. Karta przeglądarki pamięta to w sessionStorage,
// a localStorage pozwala wrócić do gry po zamknięciu karty.
function loadMe(code) {
  return readJson(sessionStorage, meKey(code)) ?? readJson(localStorage, meKey(code));
}

function saveMe(code, me) {
  writeJson(sessionStorage, meKey(code), me);
  writeJson(localStorage, meKey(code), me);
}

// ---------- Zasady ----------
// Wspólny stan: zdarzenia (podpowiedź, odkrycie karty, koniec tury), gracze i kod następnej gry.
// Przebieg gry wyliczamy ze zdarzeń, więc cofanie to usunięcie ostatniego z nich.

function derive(board, events) {
  const revealed = new Set();
  const clues = [];
  let turn = board.first;
  let clue = null;
  let guesses = 0;
  let winner = null;
  let reason = null;

  const left = (team) =>
    board.roles.filter((role, i) => role === team && !revealed.has(i)).length;
  const endTurn = () => {
    turn = other(turn);
    clue = null;
    guesses = 0;
  };

  for (const event of events) {
    if (winner) break;
    if (event.t === "clue") {
      if (clue) continue;
      clue = { word: event.word, count: event.count, team: turn };
      clues.push(clue);
    } else if (event.t === "pass") {
      if (clue && guesses > 0) endTurn();
    } else if (event.t === "reveal") {
      if (!clue || revealed.has(event.i)) continue;
      revealed.add(event.i);
      guesses++;
      const role = board.roles[event.i];
      if (role === "x") {
        winner = other(turn);
        reason = "assassin";
      } else if (role !== "n" && left(role) === 0) {
        winner = role;
        reason = role === turn ? "cleared" : "cleared-by-rival";
      } else if (role !== turn) {
        endTurn();
      } else if (clue.count > 0 && guesses >= clue.count + 1) {
        endTurn();
      }
    }
  }

  const guessesLeft = !clue ? 0 : clue.count === 0 ? Infinity : clue.count + 1 - guesses;
  return { revealed, turn, clue, guesses, guessesLeft, clues, winner, reason, left: { a: left("a"), b: left("b") } };
}

function cleanPlayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" ? raw.id.slice(0, 40) : "";
  const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 20) : "";
  if (!id || !name || !TEAMS[raw.team] || !PLAYER_ROLES[raw.role]) return null;
  return { id, name, team: raw.team, role: raw.role };
}

function cleanClueWord(raw) {
  return typeof raw === "string" ? raw.trim().toLocaleUpperCase("pl") : "";
}

// Zwraca opis błędu albo null, gdy podpowiedź jest poprawna.
function clueProblem(board, revealed, word, count) {
  if (!word) return "Wpisz słowo podpowiedzi.";
  if (!/^[\p{L}-]+$/u.test(word)) return "Podpowiedź to jedno słowo, bez spacji i cyfr.";
  if (word.length > 24) return "To słowo jest za długie.";
  if (board.words.some((w, i) => w === word && !revealed.has(i))) return "Nie można podać słowa, które leży na planszy.";
  if (!Number.isInteger(count) || count < 0 || count > 9) return "Wybierz liczbę od 1 do 9 albo bez limitu.";
  return null;
}

// Jedyne miejsce, w którym zmienia się stan. Gospodarz sprawdza tu każdy ruch,
// więc nikt nie odkryje karty poza swoją turą ani w cudzej roli.
function reduce(board, state, action) {
  const { events, players } = state;
  const actor = players[action?.by];

  if (action?.t === "join") {
    const p = cleanPlayer(action.player);
    if (!p) return state;
    const current = players[p.id];
    if (current && current.name === p.name && current.team === p.team && current.role === p.role) return state;
    const next = { ...players };
    // W drużynie jest jeden kapitan. Nowy kapitan przejmuje rolę, poprzedni zostaje agentem.
    if (p.role === "captain") {
      for (const [id, q] of Object.entries(next)) {
        if (id !== p.id && q.team === p.team && q.role === "captain") next[id] = { ...q, role: "agent" };
      }
    }
    next[p.id] = { name: p.name, team: p.team, role: p.role };
    return { ...state, players: next };
  }

  if (action?.t === "leave") {
    if (!actor) return state;
    const next = { ...players };
    delete next[action.by];
    return { ...state, players: next };
  }

  if (action?.t === "new") {
    return normalizeCode(action.code) ? { ...state, next: action.code } : state;
  }

  if (action?.t === "undo") {
    const last = events[events.length - 1];
    if (!actor || !last || last.team !== actor.team) return state;
    return { ...state, events: events.slice(0, -1) };
  }

  const now = derive(board, events);
  if (now.winner || !actor || actor.team !== now.turn) return state;
  const stamp = { team: actor.team, by: action.by };

  if (action.t === "clue") {
    const word = cleanClueWord(action.word);
    if (actor.role !== "captain" || now.clue || clueProblem(board, now.revealed, word, action.count)) return state;
    return { ...state, events: [...events, { t: "clue", word, count: action.count, ...stamp }] };
  }

  if (action.t === "reveal") {
    const i = action.i;
    if (actor.role !== "agent" || !now.clue) return state;
    if (!Number.isInteger(i) || i < 0 || i >= 25 || now.revealed.has(i)) return state;
    return { ...state, events: [...events, { t: "reveal", i, ...stamp }] };
  }

  if (action.t === "pass") {
    if (actor.role !== "agent" || !now.clue || now.guesses === 0) return state;
    return { ...state, events: [...events, { t: "pass", ...stamp }] };
  }

  return state;
}

// ---------- Pomocnicze ----------

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek

// Bezpieczne wstawianie tekstu do HTML, także do atrybutów (imiona wpisują gracze).
function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function pageUrl(hash) {
  return `${location.origin}${location.pathname}#${hash}`;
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

function routeFromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const code = normalizeCode(params.get("gra")) ?? normalizeCode(params.get("kapitan"));
  return code ? { view: "game", code } : { view: "start" };
}

// Przerysowanie całego ekranu bez gubienia tego, co ktoś właśnie wpisuje.
function paint(html) {
  const focusedId = document.activeElement?.id;
  const kept = [...app.querySelectorAll("input[id], select[id]")].map((el) => ({
    id: el.id,
    value: el.value,
    checked: el.checked,
    start: el.selectionStart,
    end: el.selectionEnd,
  }));
  app.innerHTML = html;
  for (const k of kept) {
    const el = app.querySelector(`#${k.id}`);
    if (!el) continue;
    if (el.type === "radio" || el.type === "checkbox") el.checked = k.checked;
    else el.value = k.value;
    if (k.id === focusedId) {
      el.focus();
      try {
        el.setSelectionRange(k.start, k.end);
      } catch {
        // Nie każde pole ma zaznaczenie tekstu.
      }
    }
  }
}

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Kryptonim</h1>
      <p class="start-lede">Dwie drużyny, 25 słów na stole i dwóch kapitanów, którzy jako jedyni wiedzą, gdzie ukryli się ich agenci.</p>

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
          <li>Jedna osoba zakłada pokój, a pozostali wybierają go z listy otwartych pokoi. Każdy dołącza ze swojego telefonu: wpisuje imię, wybiera drużynę (Lisy albo Żaby) i rolę.</li>
          <li>Każda drużyna ma jednego kapitana. Kapitan widzi, które słowa należą do której drużyny. Pozostali są agentami i widzą tylko słowa.</li>
          <li>Kapitan drużyny, która ma turę, wpisuje podpowiedź: jedno słowo i liczbę, na przykład „morze 2”. Słowo ma pasować do tylu kart jego drużyny.</li>
          <li>Agenci tej drużyny odkrywają karty. Mogą odkryć najwyżej o jedną więcej, niż mówi liczba, albo wcześniej zakończyć turę.</li>
          <li>Przechodzień albo karta rywali kończą turę. Zabójca kończy całą grę porażką drużyny, która go odkryła.</li>
          <li>Wygrywa drużyna, która pierwsza odkryje wszystkie swoje karty. Zaczyna ta, która ma ich 9.</li>
        </ol>
        <p class="rules-note">Laptop albo telewizor można dołączyć jako wspólny ekran. Pokazuje planszę i podpowiedzi, ale nic się na nim nie klika.</p>
      </section>
    </section>`;

  mountLobby(app.querySelector(".lobby-slot"), { game: "kryptonim", newCode: randomCode });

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

// ---------- Połączenie z innymi urządzeniami ----------

let session = null; // { code, board, room, me }
let syncStatus = { role: "connecting", devices: 1 };
let lastRevealed = new Set();
let selected = null; // karta wskazana raz, czeka na potwierdzenie

function openSession(code) {
  if (session?.code === code) return session;

  // Stary pokój zamykamy z opóźnieniem, żeby zdążył rozesłać informację o nowej grze.
  const previous = session;
  if (previous) setTimeout(() => previous.room.leave(), 1500);

  const board = makeBoard(code);
  const initial = loadState(code);
  const current = { code, board, room: null, me: loadMe(code) };
  session = current;
  selected = null;
  syncStatus = { role: "connecting", devices: 1 };
  lastRevealed = derive(board, initial.events).revealed;

  current.room = createSharedState({
    roomId: `kryptonim-${code}`,
    initial,
    reduce: (state, action) => reduce(board, state, action),
    onChange: (state) => {
      if (session !== current) return;
      writeJson(localStorage, stateKey(code), state);
      if (state.next && state.next !== code) {
        followTo(state.next);
        return;
      }
      syncMe();
      renderGame();
    },
    onStatus: (status) => {
      if (session !== current) return;
      const wasLocked = syncStatus.role === "locked";
      syncStatus = status;
      // Odmowa wejścia albo jej koniec zmienia cały ekran, nie tylko napis o połączeniu.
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

// Pilnuje, żeby ten gracz był na liście graczy we wspólnym stanie.
function syncMe() {
  const { me, room, code } = session;
  if (!me || me.role === "screen" || syncStatus.role === "connecting") return;
  const listed = room.state.players[me.id];
  if (listed && listed.team === me.team && listed.name === me.name) {
    // Inny gracz mógł przejąć rolę kapitana. Przyjmujemy to, zamiast walczyć o nią w kółko.
    if (listed.role !== me.role) {
      session.me = { ...me, role: listed.role };
      saveMe(code, session.me);
    }
    return;
  }
  room.dispatch({ t: "join", player: me });
}

function followTo(code) {
  // Do nowej gry przechodzimy z tą samą drużyną i rolą, a pokój zachowuje nazwę i hasło.
  if (session?.me) saveMe(code, session.me);
  if (session) copyRoomAccess(`kryptonim-${session.code}`, `kryptonim-${code}`);
  go(`gra=${code}`);
}

function showStatus() {
  const el = app.querySelector(".sync-status");
  if (!el) return;
  el.dataset.role = syncStatus.role;
  el.querySelector(".sync-text").textContent = describeStatus(syncStatus);
}

const statusMarkup = () =>
  `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${describeStatus(syncStatus)}</span></p>`;

// Karty odkryte od ostatniego rysowania dostają animację, także te odkryte na innym urządzeniu.
function newlyRevealed(revealed) {
  const fresh = [...revealed].filter((i) => !lastRevealed.has(i));
  lastRevealed = revealed;
  return new Set(fresh);
}

// ---------- Dołączanie do gry ----------

function renderJoin() {
  const { code, room } = session;
  const players = Object.entries(room.state.players);
  const savedName = readJson(localStorage, NAME_KEY) ?? "";
  document.title = `Dołącz do gry ${code} – Kryptonim`;

  const captainOf = (team) => players.find(([, p]) => p.team === team && p.role === "captain")?.[1];
  const roster = (team) => {
    const names = players.filter(([, p]) => p.team === team).map(([, p]) => p.name + (p.role === "captain" ? " (kapitan)" : ""));
    return names.length ? escape(names.join(", ")) : "Na razie nikogo.";
  };

  paint(`
    <section class="join">
      <p class="share-code">Gra <span class="code">${code}</span></p>
      <h1 class="join-title">Dołącz do gry</h1>

      <form class="join-form" novalidate>
        <label class="field-label" for="player-name">Twoje imię</label>
        <input class="text-input" id="player-name" name="name" maxlength="20" autocomplete="nickname"
          value="${escape(savedName)}" placeholder="np. Ania">

        <fieldset class="choice">
          <legend class="field-label">Drużyna</legend>
          <div class="choice-row">
            ${["a", "b"]
              .map(
                (team) => `
              <label class="option option-${team}">
                <input type="radio" name="team" id="team-${team}" value="${team}">
                <span class="option-name">${TEAMS[team].name}</span>
                <span class="option-note">${roster(team)}</span>
              </label>`,
              )
              .join("")}
          </div>
        </fieldset>

        <fieldset class="choice">
          <legend class="field-label">Rola</legend>
          <div class="choice-row">
            <label class="option">
              <input type="radio" name="role" id="role-agent" value="agent" checked>
              <span class="option-name">Agent</span>
              <span class="option-note">Zgadujesz i odkrywasz karty w turze swojej drużyny.</span>
            </label>
            <label class="option">
              <input type="radio" name="role" id="role-captain" value="captain">
              <span class="option-name">Kapitan</span>
              <span class="option-note" id="captain-note">Widzisz kolory kart i podajesz podpowiedzi. Nie odkrywasz kart.</span>
            </label>
          </div>
        </fieldset>

        <p class="form-error" id="join-form-error" role="alert"></p>
        <button type="submit" class="btn btn-big">Dołącz</button>
      </form>

      <div class="join-screen">
        <p>Ten laptop albo telewizor ma tylko pokazywać planszę wszystkim?</p>
        <button type="button" class="btn-quiet" data-action="screen">Ustaw jako wspólny ekran</button>
      </div>
      ${statusMarkup()}
    </section>`);

  const form = app.querySelector(".join-form");
  const note = app.querySelector("#captain-note");
  const updateCaptainNote = () => {
    const team = form.team.value;
    const captain = team && captainOf(team);
    note.textContent = captain
      ? `${TEAMS[team].name} mają już kapitana: ${captain.name}. Jeśli wybierzesz tę rolę, przejmiesz ją, a ${captain.name} zostanie agentem.`
      : "Widzisz kolory kart i podajesz podpowiedzi. Nie odkrywasz kart.";
  };
  form.addEventListener("change", updateCaptainNote);
  updateCaptainNote();

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = app.querySelector("#join-form-error");
    const name = form.name.value.trim();
    if (!name) {
      error.textContent = "Wpisz imię, żeby inni wiedzieli, kto gra.";
      form.name.focus();
      return;
    }
    if (!form.team.value) {
      error.textContent = "Wybierz drużynę: Lisy albo Żaby.";
      return;
    }
    writeJson(localStorage, NAME_KEY, name);
    session.me = { id: session.me?.id ?? randomId(), name, team: form.team.value, role: form.role.value };
    saveMe(code, session.me);
    syncMe();
    renderGame();
  });

  app.querySelector('[data-action="screen"]').addEventListener("click", () => {
    session.me = { role: "screen" };
    saveMe(code, session.me);
    renderGame();
  });
}

// ---------- Gra ----------

function renderLocked() {
  document.title = `Kryptonim ${session.code} – Wieczór Gier`;
  app.innerHTML = passwordPrompt(session.code, syncStatus);
  bindPasswordPrompt(app, session.room);
}

function renderGame() {
  if (syncStatus.role === "locked") return renderLocked();
  if (!session.me) return renderJoin();

  const { code, board, room, me } = session;
  const { events, players } = room.state;
  const state = derive(board, events);
  const flipping = newlyRevealed(state.revealed);
  const over = Boolean(state.winner);
  const isScreen = me.role === "screen";
  const isCaptain = me.role === "captain";
  const myTurn = !over && !isScreen && me.team === state.turn;
  const canReveal = myTurn && me.role === "agent" && Boolean(state.clue);
  if (!canReveal || state.revealed.has(selected)) selected = null;
  document.title = `Kryptonim ${code} – Wieczór Gier`;

  const roster = Object.entries(players);
  const captainOf = (team) => roster.find(([, p]) => p.team === team && p.role === "captain")?.[1];

  // Karty
  const cards = board.words
    .map((word, i) => {
      const role = board.roles[i];
      const isRevealed = state.revealed.has(i);
      const showsColor = isRevealed || isCaptain || over;
      const classes = ["card"];
      if (showsColor) classes.push(`role-${role}`);
      if (isRevealed) classes.push("is-revealed");
      if (isRevealed && isCaptain) classes.push("is-done");
      if (!isRevealed && over && !isCaptain) classes.push("is-ghost");
      if (i === selected) classes.push("is-selected");
      if (flipping.has(i)) classes.push("is-flipping");

      const label = showsColor ? `${word}, ${CARD_ROLES[role]}${isRevealed ? ", odkryta" : ""}` : i === selected ? `${word}, kliknij jeszcze raz, żeby odkryć` : word;
      const disabled = canReveal && !isRevealed ? "" : "disabled";
      return `<button type="button" class="${classes.join(" ")}" data-i="${i}" ${disabled} aria-label="${escape(label)}">
          <span class="card-word" style="--len:${[...word].length}">${escape(word)}</span>
          ${i === selected ? '<span class="card-confirm" aria-hidden="true">Odkryj</span>' : ""}
        </button>`;
    })
    .join("");

  // Wynik
  const score = (team) => `
    <div class="score score-${team} ${!over && state.turn === team ? "is-turn" : ""}">
      <span class="score-name">${TEAMS[team].name}</span>
      <span class="score-num">${state.left[team]}</span>
      <span class="score-note">${board.first === team ? "zaczynają, " : ""}zostało do odkrycia</span>
    </div>`;

  // Pasek tury
  const last = events[events.length - 1];
  const canUndo = !isScreen && last && last.team === me.team;
  const undoButton = canUndo ? `<button type="button" class="btn-quiet on-team" data-action="undo">Cofnij ostatni ruch</button>` : "";
  let turnBody;
  let turnActions = "";

  if (over) {
    const loser = other(state.winner);
    const why = {
      assassin: `${TEAMS[loser].name} trafiły na zabójcę.`,
      cleared: "Odkryły wszystkie swoje karty.",
      "cleared-by-rival": `${TEAMS[loser].name} odkryły im ostatnią kartę.`,
    }[state.reason];
    turnBody = `<p class="turn-text"><strong>Wygrywają ${TEAMS[state.winner].name}.</strong> ${why}</p>`;
    turnActions = `<button type="button" class="btn" data-action="new">Nowa gra</button>${undoButton}`;
  } else if (!state.clue) {
    const captain = captainOf(state.turn);
    if (isCaptain && myTurn) {
      turnBody = `
        <form class="clue-form" novalidate>
          <p class="turn-text">Twoja kolej. Podaj podpowiedź dla ${TEAMS[me.team].genitive}.</p>
          <div class="clue-row">
            <label class="sr" for="clue-word">Słowo</label>
            <input class="text-input" id="clue-word" name="word" maxlength="24" autocomplete="off" spellcheck="false" placeholder="Jedno słowo">
            <label class="sr" for="clue-count">Liczba kart</label>
            <select class="text-input clue-count-select" id="clue-count" name="count">
              ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}">${n}</option>`).join("")}
              <option value="0">bez limitu</option>
            </select>
            <button type="submit" class="btn">Podaj podpowiedź</button>
          </div>
          <p class="form-error" id="clue-error" role="alert"></p>
        </form>`;
    } else if (!captain) {
      turnBody = `<p class="turn-text">Tura ${TEAMS[state.turn].genitive}. Drużyna nie ma kapitana: ktoś z ${TEAMS[state.turn].genitive} musi dołączyć jako kapitan.</p>`;
    } else {
      turnBody = `<p class="turn-text">Tura ${TEAMS[state.turn].genitive}. ${escape(captain.name)} wymyśla podpowiedź.</p>`;
    }
    turnActions = undoButton;
  } else {
    const count = state.clue.count === 0 ? "∞" : state.clue.count;
    const left = state.guessesLeft === Infinity
      ? "Bez limitu prób."
      : `${plural(state.guessesLeft, "Została", "Zostały", "Zostało")} ${state.guessesLeft} ${plural(state.guessesLeft, "próba", "próby", "prób")}.`;
    turnBody = `
      <div class="clue">
        <p class="clue-label">Podpowiedź dla ${TEAMS[state.turn].genitive}</p>
        <p class="clue-main"><span class="clue-word">${escape(state.clue.word)}</span><span class="clue-count">${count}</span></p>
        <p class="clue-left">${left}</p>
      </div>`;
    if (canReveal) {
      turnActions = `<button type="button" class="btn" data-action="pass" ${state.guesses ? "" : "disabled"}>Koniec tury</button>${undoButton}`;
    } else {
      turnActions = undoButton;
    }
  }

  // Podpowiedź pod planszą: co ten gracz może teraz zrobić
  let hint = "";
  if (!over) {
    if (isScreen) hint = "Wspólny ekran: plansza do podglądu. Karty odkrywają agenci na swoich telefonach.";
    else if (canReveal) hint = state.guesses === 0
      ? "Kliknij kartę, a potem jeszcze raz, żeby ją odkryć. Esc anuluje wybór. Trzeba odkryć co najmniej jedną kartę."
      : "Kliknij kartę dwa razy, żeby ją odkryć, albo zakończ turę.";
    else if (isCaptain && myTurn && state.clue) hint = "Twoja drużyna zgaduje. Kapitan nie może podpowiadać ani odkrywać kart.";
    else if (isCaptain) hint = "Widzisz kolory wszystkich kart. Nie pokazuj tego ekranu drużynie.";
    else if (myTurn) hint = "Czekacie na podpowiedź kapitana.";
    else hint = `Teraz grają ${TEAMS[state.turn].name}. Poczekaj na swoją turę.`;
  }

  // Drużyny
  const teamPanel = (team) => {
    const members = roster
      .filter(([, p]) => p.team === team)
      .sort(([, a], [, b]) => (a.role === "captain" ? -1 : b.role === "captain" ? 1 : a.name.localeCompare(b.name, "pl")));
    const list = members.length
      ? members
          .map(([id, p]) => `<li>${escape(p.name)}${p.role === "captain" ? ' <span class="tag">kapitan</span>' : ""}${id === me.id ? ' <span class="tag tag-me">ty</span>' : ""}</li>`)
          .join("")
      : '<li class="muted">Nikt jeszcze nie dołączył.</li>';
    const clues = state.clues.filter((c) => c.team === team);
    return `
      <div class="team team-${team}">
        <h2 class="team-name">${TEAMS[team].name}</h2>
        <ul class="team-list">${list}</ul>
        ${clues.length ? `<p class="team-clues">Podpowiedzi: ${clues.map((c) => `${escape(c.word)} ${c.count === 0 ? "∞" : c.count}`).join(", ")}</p>` : ""}
      </div>`;
  };

  const whoAmI = isScreen
    ? "To urządzenie jest wspólnym ekranem."
    : `Grasz jako <strong>${escape(me.name)}</strong>: ${TEAMS[me.team].name}, ${PLAYER_ROLES[me.role]}.`;

  // Kod QR widać od razu, dopóki w którejś drużynie brakuje kapitana albo agenta.
  const hasRole = (team, role) => roster.some(([, p]) => p.team === team && p.role === role);
  const waiting = !events.length && !["a", "b"].every((team) => hasRole(team, "captain") && hasRole(team, "agent"));

  paint(`
    <section class="play ${isCaptain ? "is-captain" : ""}">
      ${isCaptain ? '<p class="key-warning">Widok kapitana: widzisz kolory kart. Trzymaj telefon tak, żeby drużyna go nie zobaczyła.</p>' : ""}
      <div class="scores">${score("a")}${score("b")}</div>
      <div class="turn role-${over ? state.winner : state.turn}" role="status">
        <div class="turn-body">${turnBody}</div>
        ${turnActions ? `<div class="turn-actions">${turnActions}</div>` : ""}
      </div>
      ${isCaptain ? `<ul class="legend">
        <li><span class="swatch role-a"></span>Lisy</li>
        <li><span class="swatch role-b"></span>Żaby</li>
        <li><span class="swatch role-n"></span>Przechodnie</li>
        <li><span class="swatch role-x"></span>Zabójca</li>
      </ul>` : ""}
      <div class="board ${isCaptain ? "board-key" : ""} ${isScreen ? "board-screen" : ""}" role="group" aria-label="Plansza">${cards}</div>
      <p class="board-hint">${hint}</p>

      <div class="teams">${teamPanel("a")}${teamPanel("b")}</div>

      <aside class="share${waiting && isScreen ? " is-screen" : ""}">
        ${waiting ? qrTile(code) : ""}
        <div>
          <p class="share-code">Kod gry <span class="code">${code}</span></p>
          <p class="share-text">Pozostali gracze otwierają tę stronę na swoich telefonach, wpisują kod i wybierają drużynę.</p>
          <p class="share-me">${whoAmI}</p>
          ${statusMarkup()}
        </div>
        <div class="share-actions">
          <button type="button" class="btn-quiet" data-action="copy">Kopiuj link do gry</button>
          ${waiting ? "" : qrButton(code)}
          <button type="button" class="btn-quiet" data-action="switch">Zmień drużynę lub rolę</button>
          ${over ? "" : '<button type="button" class="btn-quiet" data-action="new">Nowa gra</button>'}
        </div>
        <p class="share-feedback" role="status" aria-live="polite"></p>
      </aside>
    </section>`);

  app.querySelector(".board").addEventListener("click", (event) => {
    const button = event.target.closest(".card");
    if (!button || button.disabled) return;
    const i = Number(button.dataset.i);
    if (selected === i) {
      selected = null;
      dispatch({ t: "reveal", i });
    } else {
      selected = i;
      renderGame();
    }
    app.querySelector(`.card[data-i="${i}"]`)?.focus();
  });

  app.querySelector(".clue-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const word = cleanClueWord(form.word.value);
    const count = Number(form.count.value);
    const problem = clueProblem(board, state.revealed, word, count);
    if (problem) {
      app.querySelector("#clue-error").textContent = problem;
      form.word.focus();
      return;
    }
    form.word.value = "";
    dispatch({ t: "clue", word, count });
  });

  app.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "pass") {
        selected = null;
        dispatch({ t: "pass" });
      } else if (action === "undo") {
        selected = null;
        dispatch({ t: "undo" });
      } else if (action === "new") {
        if (!over && events.length && !confirm("Zacząć nową grę? Ta plansza zostanie porzucona na wszystkich urządzeniach.")) return;
        dispatch({ t: "new", code: randomCode() });
      } else if (action === "switch") {
        if (me.id) dispatch({ t: "leave" });
        session.me = null;
        saveMe(code, null);
        renderJoin();
      } else if (action === "copy") {
        copyGameLink(code);
      }
    });
  });
}

async function copyGameLink(code) {
  const url = pageUrl(`gra=${code}`);
  const feedback = app.querySelector(".share-feedback");
  try {
    await navigator.clipboard.writeText(url);
    feedback.textContent = "Skopiowano link do gry.";
  } catch {
    feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
  }
}

// ---------- Routing ----------

function render() {
  const route = routeFromHash();
  if (route.view === "start") {
    session?.room.leave();
    session = null;
    renderStart();
  } else {
    if (location.hash.includes("kapitan=")) {
      // Stare linki do widoku kapitana prowadzą teraz do dołączania.
      history.replaceState(null, "", `#gra=${route.code}`);
    }
    openSession(route.code);
    renderGame();
  }
  window.scrollTo(0, 0);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selected !== null && session) {
    selected = null;
    renderGame();
  }
});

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
