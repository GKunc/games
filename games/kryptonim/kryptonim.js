import { WORDS } from "./words.js";
import { createSharedState, describeStatus } from "../../assets/js/sync.js";

// ---------- Drużyny i role kart ----------

const TEAMS = {
  a: { name: "Lisy", genitive: "Lisów" },
  b: { name: "Żaby", genitive: "Żab" },
};
const ROLE_NAMES = { a: "Lisy", b: "Żaby", n: "Przechodzień", x: "Zabójca" };
const other = (team) => (team === "a" ? "b" : "a");

// ---------- Kod gry i losowanie planszy ----------
// Plansza wynika w całości z kodu, więc ekran główny i telefony kapitanów
// pokazują to samo bez żadnego serwera.

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez I, O, 0, 1
const CODE_LENGTH = 4;

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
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

// ---------- Stan rozgrywki ----------
// Wspólny stan to lista zdarzeń (odkrycie karty, koniec tury) i ewentualny kod następnej gry.
// Resztę (czyja tura, kto wygrał) wyliczamy od nowa, więc cofanie to usunięcie ostatniego zdarzenia.

const storageKey = (code) => `kryptonim:${code}`;
const marksKey = (code) => `kryptonim-klucz:${code}`;

function loadJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Brak miejsca albo tryb prywatny: gra działa dalej, tylko bez zapisu.
  }
}

function loadState(code) {
  const saved = loadJson(storageKey(code));
  if (Array.isArray(saved)) return { events: saved, next: null }; // zapis ze starszej wersji
  if (saved && Array.isArray(saved.events)) return { events: saved.events, next: saved.next ?? null };
  return { events: [], next: null };
}

function derive(board, events) {
  const revealed = new Set();
  let turn = board.first;
  let winner = null;
  let reason = null;

  const left = (team) =>
    board.roles.filter((role, i) => role === team && !revealed.has(i)).length;

  for (const event of events) {
    if (winner) break;
    if (event.t === "pass") {
      turn = other(turn);
      continue;
    }
    const i = event.i;
    if (revealed.has(i)) continue;
    revealed.add(i);
    const role = board.roles[i];

    if (role === "x") {
      winner = other(turn);
      reason = "assassin";
    } else if (role !== "n" && left(role) === 0) {
      winner = role;
      reason = role === turn ? "cleared" : "cleared-by-rival";
    } else if (role !== turn) {
      turn = other(turn);
    }
  }

  return { revealed, turn, winner, reason, left: { a: left("a"), b: left("b") } };
}

// Ta sama funkcja działa u gospodarza i offline, więc każdy ruch jest sprawdzany w jednym miejscu.
function reduce(board, state, action) {
  const { events } = state;
  if (action?.t === "new") {
    return normalizeCode(action.code) ? { ...state, next: action.code } : state;
  }
  if (action?.t === "undo") {
    return events.length ? { ...state, events: events.slice(0, -1) } : state;
  }
  const current = derive(board, events);
  if (current.winner) return state;
  if (action?.t === "pass") {
    return { ...state, events: [...events, { t: "pass" }] };
  }
  if (action?.t === "reveal") {
    const i = action.i;
    if (!Number.isInteger(i) || i < 0 || i >= 25 || current.revealed.has(i)) return state;
    return { ...state, events: [...events, { t: "reveal", i }] };
  }
  return state;
}

// ---------- Pomocnicze ----------

const app = document.getElementById("app");

function escape(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function pageUrl(hash) {
  return `${location.origin}${location.pathname}#${hash}`;
}

function go(hash) {
  location.hash = hash;
}

function routeFromHash() {
  const params = new URLSearchParams(location.hash.slice(1));
  const boardCode = normalizeCode(params.get("gra"));
  if (boardCode) return { view: "board", code: boardCode };
  const keyCode = normalizeCode(params.get("kapitan"));
  if (keyCode) return { view: "key", code: keyCode };
  return { view: "start" };
}

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = "Kryptonim – Wieczór Gier";
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Kryptonim</h1>
      <p class="start-lede">Dwie drużyny, 25 słów na stole i dwóch kapitanów, którzy jako jedyni wiedzą, gdzie ukryli się ich agenci.</p>

      <div class="start-actions">
        <button type="button" class="btn btn-big" data-action="new">Nowa gra</button>
      </div>

      <form class="join" novalidate>
        <label class="join-label" for="join-code">Masz już kod gry?</label>
        <div class="join-row">
          <input class="join-input" id="join-code" name="code" inputmode="text" autocomplete="off"
            autocapitalize="characters" spellcheck="false" maxlength="6" placeholder="np. K7Q2"
            aria-describedby="join-error">
          <button type="submit" class="btn" name="target" value="key">Widok kapitana</button>
          <button type="submit" class="btn-quiet" name="target" value="board">Otwórz planszę</button>
        </div>
        <p class="join-error" id="join-error" role="alert"></p>
      </form>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Podzielcie się na Lisy i Żaby. Każda drużyna wybiera kapitana.</li>
          <li>Plansza trafia na wspólny ekran. Kapitanowie wpisują kod gry na swoich telefonach i wybierają widok kapitana. Widzą w nim, które słowa należą do której drużyny.</li>
          <li>Kapitan drużyny, która ma turę, podaje jedno słowo i liczbę, na przykład „morze 2”. Słowo ma pasować do tylu kart jego drużyny.</li>
          <li>Drużyna wskazuje karty po kolei. Może zgadywać do skutku, maksymalnie o jedną kartę więcej niż liczba z podpowiedzi.</li>
          <li>Przechodzień albo karta rywali kończą turę. Zabójca kończy całą grę porażką drużyny, która go odkryła.</li>
          <li>Wygrywa drużyna, która pierwsza odkryje wszystkie swoje karty. Zaczyna ta, która ma ich 9.</li>
        </ol>
      </section>
    </section>`;

  app.querySelector('[data-action="new"]').addEventListener("click", () => go(`gra=${randomCode()}`));

  const form = app.querySelector(".join");
  const error = app.querySelector("#join-error");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = normalizeCode(form.code.value);
    if (!code) {
      error.textContent = "Kod ma 4 znaki, na przykład K7Q2. Znajdziesz go pod planszą.";
      form.code.focus();
      return;
    }
    const target = event.submitter?.value === "board" ? "gra" : "kapitan";
    go(`${target}=${code}`);
  });
}

// ---------- Połączenie z innymi urządzeniami ----------

let session = null; // { code, board, room }
let syncStatus = { role: "connecting", devices: 1 };
let lastRevealed = new Set();

function openSession(code) {
  if (session?.code === code) return session;

  // Stary pokój zamykamy z opóźnieniem, żeby zdążył rozesłać informację o nowej grze.
  const previous = session;
  if (previous) setTimeout(() => previous.room.leave(), 1500);

  const board = makeBoard(code);
  const current = { code, board, room: null };
  session = current;
  lastRevealed = derive(board, loadState(code).events).revealed;

  current.room = createSharedState({
    roomId: `kryptonim-${code}`,
    initial: loadState(code),
    reduce: (state, action) => reduce(board, state, action),
    onChange: (state) => {
      if (session !== current) return;
      saveJson(storageKey(code), state);
      if (state.next && state.next !== code) {
        followTo(state.next);
        return;
      }
      rerender();
    },
    onStatus: (status) => {
      if (session !== current) return;
      syncStatus = status;
      showStatus();
    },
  });
  return current;
}

function followTo(code) {
  const route = routeFromHash();
  go(route.view === "key" ? `kapitan=${code}` : `gra=${code}`);
}

function showStatus() {
  const el = app.querySelector(".sync-status");
  if (!el) return;
  el.dataset.role = syncStatus.role;
  el.querySelector(".sync-text").textContent = describeStatus(syncStatus);
}

const statusMarkup = () =>
  `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${describeStatus(syncStatus)}</span></p>`;

function rerender() {
  const route = routeFromHash();
  if (!session || route.code !== session.code) return;
  if (route.view === "board") renderBoard();
  else if (route.view === "key") renderKey();
}

// Karty odkryte od ostatniego rysowania dostają animację, także te odkryte na innym urządzeniu.
function newlyRevealed(revealed) {
  const fresh = [...revealed].filter((i) => !lastRevealed.has(i));
  lastRevealed = revealed;
  return new Set(fresh);
}

// ---------- Plansza na wspólny ekran ----------

let selected = null; // karta wskazana raz, czeka na potwierdzenie
let showAll = false; // po końcu gry: odsłoń całą planszę

function renderBoard() {
  const { code, board, room } = session;
  const { events } = room.state;
  const state = derive(board, events);
  const flipping = newlyRevealed(state.revealed);
  const over = Boolean(state.winner);
  if (selected !== null && (state.revealed.has(selected) || over)) selected = null;
  document.title = `Kryptonim ${code} – Wieczór Gier`;

  const cards = board.words
    .map((word, i) => {
      const role = board.roles[i];
      const isRevealed = state.revealed.has(i);
      const isGhost = over && showAll && !isRevealed;
      const classes = ["card"];
      if (isRevealed) classes.push("is-revealed", `role-${role}`);
      if (isGhost) classes.push("is-ghost", `role-${role}`);
      if (i === selected) classes.push("is-selected");
      if (flipping.has(i)) classes.push("is-flipping");

      const label = isRevealed
        ? `${word}, ${ROLE_NAMES[role]}`
        : i === selected
          ? `${word}, kliknij jeszcze raz, żeby odkryć`
          : word;
      const disabled = isRevealed || over ? "disabled" : "";
      return `<button type="button" class="${classes.join(" ")}" data-i="${i}" ${disabled} aria-label="${escape(label)}">
          <span class="card-word" style="--len:${[...word].length}">${escape(word)}</span>
          ${i === selected ? '<span class="card-confirm" aria-hidden="true">Odkryj</span>' : ""}
        </button>`;
    })
    .join("");

  const score = (team) => `
    <div class="score score-${team} ${!over && state.turn === team ? "is-turn" : ""}">
      <span class="score-name">${TEAMS[team].name}</span>
      <span class="score-num">${state.left[team]}</span>
      <span class="score-note">${board.first === team ? "zaczynają, " : ""}zostało do odkrycia</span>
    </div>`;

  let status;
  if (over) {
    const loser = other(state.winner);
    const why = {
      assassin: `${TEAMS[loser].name} trafiły na zabójcę.`,
      cleared: `Odkryły wszystkie swoje karty.`,
      "cleared-by-rival": `${TEAMS[loser].name} odkryły im ostatnią kartę.`,
    }[state.reason];
    status = `
      <div class="turn turn-over role-${state.winner}" role="status">
        <p class="turn-text"><strong>Wygrywają ${TEAMS[state.winner].name}.</strong> ${why}</p>
        <div class="turn-actions">
          <button type="button" class="btn" data-action="new">Nowa gra</button>
          <button type="button" class="btn-quiet on-team" data-action="toggle-all">${showAll ? "Ukryj nieodkryte" : "Pokaż całą planszę"}</button>
          <button type="button" class="btn-quiet on-team" data-action="undo">Cofnij ruch</button>
        </div>
      </div>`;
  } else {
    status = `
      <div class="turn role-${state.turn}" role="status">
        <p class="turn-text">Zgadują <strong>${TEAMS[state.turn].name}</strong></p>
        <div class="turn-actions">
          <button type="button" class="btn" data-action="pass">Koniec tury</button>
          <button type="button" class="btn-quiet on-team" data-action="undo" ${events.length ? "" : "disabled"}>Cofnij</button>
        </div>
      </div>`;
  }

  app.innerHTML = `
    <section class="play">
      <div class="scores">${score("a")}${score("b")}</div>
      ${status}
      <div class="board" role="group" aria-label="Plansza">${cards}</div>
      <p class="board-hint">${over ? "" : "Kliknij kartę, a potem jeszcze raz, żeby ją odkryć. Esc anuluje wybór."}</p>

      <aside class="share">
        <div>
          <p class="share-code">Kod gry <span class="code">${code}</span></p>
          <p class="share-text">Kapitanowie: otwórzcie tę stronę na telefonie, wpiszcie kod i wybierzcie widok kapitana. Odkryte karty przygasną u was same. Plansza otwarta z tym kodem na innym urządzeniu też pokazuje wszystkie ruchy, więc da się grać zdalnie.</p>
          ${statusMarkup()}
        </div>
        <div class="share-actions">
          <button type="button" class="btn-quiet" data-action="copy">Kopiuj link dla kapitanów</button>
          ${over ? "" : '<button type="button" class="btn-quiet" data-action="new">Nowa gra</button>'}
        </div>
        <p class="share-feedback" role="status" aria-live="polite"></p>
      </aside>
    </section>`;

  app.querySelector(".board").addEventListener("click", (event) => {
    const button = event.target.closest(".card");
    if (!button || button.disabled) return;
    const i = Number(button.dataset.i);
    if (selected === i) {
      selected = null;
      room.dispatch({ t: "reveal", i });
    } else {
      selected = i;
      renderBoard();
    }
    app.querySelector(`.card[data-i="${i}"]`)?.focus();
  });

  app.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "pass") {
        selected = null;
        room.dispatch({ t: "pass" });
      } else if (action === "undo") {
        selected = null;
        showAll = false;
        room.dispatch({ t: "undo" });
      } else if (action === "toggle-all") {
        showAll = !showAll;
        renderBoard();
      } else if (action === "new") {
        if (!over && events.length && !confirm("Zacząć nową grę? Ta plansza zostanie porzucona na wszystkich urządzeniach.")) return;
        selected = null;
        showAll = false;
        room.dispatch({ t: "new", code: randomCode() });
      } else if (action === "copy") {
        copyCaptainLink(code);
      }
    });
  });
}

async function copyCaptainLink(code) {
  const url = pageUrl(`kapitan=${code}`);
  const feedback = app.querySelector(".share-feedback");
  try {
    await navigator.clipboard.writeText(url);
    feedback.textContent = "Skopiowano link. Wyślijcie go tylko kapitanom.";
  } catch {
    feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
  }
}

// ---------- Widok kapitana ----------

function renderKey() {
  const { code, board, room } = session;
  const state = derive(board, room.state.events);
  const flipping = newlyRevealed(state.revealed);
  const marked = new Set(loadJson(marksKey(code)) ?? []);
  document.title = `Kapitan ${code} – Kryptonim`;

  const cells = board.words
    .map((word, i) => {
      const role = board.roles[i];
      const done = state.revealed.has(i) || marked.has(i);
      const classes = ["card", "is-revealed", `role-${role}`];
      if (done) classes.push("is-done");
      if (flipping.has(i)) classes.push("is-flipping");
      return `<button type="button" class="${classes.join(" ")}" data-i="${i}"
          aria-pressed="${done}" aria-label="${escape(`${word}, ${ROLE_NAMES[role]}${done ? ", odkryta" : ""}`)}">
          <span class="card-word" style="--len:${[...word].length}">${escape(word)}</span>
        </button>`;
    })
    .join("");

  const progress = state.winner
    ? `<strong>Wygrywają ${TEAMS[state.winner].name}.</strong>`
    : `Zgadują <strong>${TEAMS[state.turn].name}</strong>. Zostało: Lisy ${state.left.a}, Żaby ${state.left.b}.`;

  app.innerHTML = `
    <section class="key">
      <p class="key-warning">Ten ekran widzą tylko kapitanowie. Trzymajcie telefon tak, żeby drużyna go nie zobaczyła.</p>
      <div class="key-head">
        <p class="share-code">Kod gry <span class="code">${code}</span></p>
        <p class="key-first">Zaczynają <strong>${TEAMS[board.first].name}</strong> (9 kart)</p>
      </div>
      <p class="key-progress">${progress}</p>
      <ul class="legend">
        <li><span class="swatch role-a"></span>Lisy</li>
        <li><span class="swatch role-b"></span>Żaby</li>
        <li><span class="swatch role-n"></span>Przechodnie</li>
        <li><span class="swatch role-x"></span>Zabójca</li>
      </ul>
      <div class="board board-key" role="group" aria-label="Klucz kapitana">${cells}</div>
      ${statusMarkup()}
      <p class="board-hint">Odkryte karty przygasają same, gdy telefon jest połączony z planszą. Bez połączenia dotknij karty, żeby przygasić ją ręcznie.</p>
      <a class="btn-quiet" href="#gra=${code}">Pokaż planszę dla wszystkich</a>
    </section>`;

  app.querySelector(".board").addEventListener("click", (event) => {
    const button = event.target.closest(".card");
    if (!button) return;
    const i = Number(button.dataset.i);
    if (state.revealed.has(i)) return; // odkrytej na planszy nie da się „odznaczyć”
    if (marked.has(i)) marked.delete(i);
    else marked.add(i);
    saveJson(marksKey(code), [...marked]);
    renderKey();
    app.querySelector(`.card[data-i="${i}"]`)?.focus();
  });
}

// ---------- Routing ----------

function render() {
  const route = routeFromHash();
  selected = null;
  showAll = false;
  if (route.view === "start") {
    if (session) {
      session.room.leave();
      session = null;
    }
    renderStart();
  } else {
    // Ta sama gra w innym widoku zachowuje połączenie.
    openSession(route.code);
    if (route.view === "board") renderBoard();
    else renderKey();
  }
  window.scrollTo(0, 0);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selected !== null && routeFromHash().view === "board") {
    selected = null;
    renderBoard();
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
