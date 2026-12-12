import { WORDS } from "./words.js";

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
// Zapisujemy tylko listę zdarzeń (odkrycie karty, koniec tury).
// Stan wyliczamy od nowa, dzięki czemu cofanie to po prostu usunięcie ostatniego zdarzenia.

const storageKey = (code) => `kryptonim:${code}`;
const keyStorageKey = (code) => `kryptonim-klucz:${code}`;

function loadList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Brak miejsca albo tryb prywatny: gra działa dalej, tylko bez zapisu.
  }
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

// ---------- Plansza na wspólny ekran ----------

let selected = null;      // karta wskazana raz, czeka na potwierdzenie
let justRevealed = null;  // karta do animacji odkrycia
let showAll = false;      // po końcu gry: odsłoń całą planszę

function renderBoard(code) {
  const board = makeBoard(code);
  const events = loadList(storageKey(code));
  const state = derive(board, events);
  const over = Boolean(state.winner);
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
      if (i === justRevealed) classes.push("is-flipping");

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
          <p class="share-text">Kapitanowie: otwórzcie tę stronę na telefonie, wpiszcie kod i wybierzcie widok kapitana. Albo wyślijcie sobie link.</p>
        </div>
        <div class="share-actions">
          <button type="button" class="btn-quiet" data-action="copy">Kopiuj link dla kapitanów</button>
          ${over ? "" : '<button type="button" class="btn-quiet" data-action="new">Nowa gra</button>'}
        </div>
        <p class="share-feedback" role="status" aria-live="polite"></p>
      </aside>
    </section>`;

  justRevealed = null;

  const commit = (next) => {
    saveList(storageKey(code), next);
    renderBoard(code);
  };

  app.querySelector(".board").addEventListener("click", (event) => {
    const button = event.target.closest(".card");
    if (!button || button.disabled) return;
    const i = Number(button.dataset.i);
    if (selected === i) {
      selected = null;
      justRevealed = i;
      commit([...events, { t: "reveal", i }]);
      app.querySelector(`.card[data-i="${i}"]`)?.focus();
    } else {
      selected = i;
      renderBoard(code);
      app.querySelector(`.card[data-i="${i}"]`)?.focus();
    }
  });

  app.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "pass") {
        selected = null;
        commit([...events, { t: "pass" }]);
      } else if (action === "undo") {
        selected = null;
        showAll = false;
        commit(events.slice(0, -1));
      } else if (action === "toggle-all") {
        showAll = !showAll;
        renderBoard(code);
      } else if (action === "new") {
        if (!over && events.length && !confirm("Zacząć nową grę? Ta plansza zostanie porzucona.")) return;
        selected = null;
        showAll = false;
        go(`gra=${randomCode()}`);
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

function renderKey(code) {
  const board = makeBoard(code);
  const marked = new Set(loadList(keyStorageKey(code)));
  document.title = `Kapitan ${code} – Kryptonim`;

  const cells = board.words
    .map((word, i) => {
      const role = board.roles[i];
      const done = marked.has(i);
      return `<button type="button" class="card is-revealed role-${role} ${done ? "is-done" : ""}" data-i="${i}"
          aria-pressed="${done}" aria-label="${escape(`${word}, ${ROLE_NAMES[role]}${done ? ", odkryta" : ""}`)}">
          <span class="card-word" style="--len:${[...word].length}">${escape(word)}</span>
        </button>`;
    })
    .join("");

  app.innerHTML = `
    <section class="key">
      <p class="key-warning">Ten ekran widzą tylko kapitanowie. Trzymajcie telefon tak, żeby drużyna go nie zobaczyła.</p>
      <div class="key-head">
        <p class="share-code">Kod gry <span class="code">${code}</span></p>
        <p class="key-first">Zaczynają <strong>${TEAMS[board.first].name}</strong> (9 kart)</p>
      </div>
      <ul class="legend">
        <li><span class="swatch role-a"></span>Lisy</li>
        <li><span class="swatch role-b"></span>Żaby</li>
        <li><span class="swatch role-n"></span>Przechodnie</li>
        <li><span class="swatch role-x"></span>Zabójca</li>
      </ul>
      <div class="board board-key" role="group" aria-label="Klucz kapitana">${cells}</div>
      <p class="board-hint">Dotknij karty, którą drużyny już odkryły, żeby ją przygasić.</p>
      <a class="btn-quiet" href="#gra=${code}">Pokaż planszę dla wszystkich</a>
    </section>`;

  app.querySelector(".board").addEventListener("click", (event) => {
    const button = event.target.closest(".card");
    if (!button) return;
    const i = Number(button.dataset.i);
    if (marked.has(i)) marked.delete(i);
    else marked.add(i);
    saveList(keyStorageKey(code), [...marked]);
    renderKey(code);
    app.querySelector(`.card[data-i="${i}"]`)?.focus();
  });
}

// ---------- Routing ----------

function render() {
  const route = routeFromHash();
  selected = null;
  showAll = false;
  if (route.view === "board") renderBoard(route.code);
  else if (route.view === "key") renderKey(route.code);
  else renderStart();
  window.scrollTo(0, 0);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selected !== null) {
    const route = routeFromHash();
    selected = null;
    if (route.view === "board") renderBoard(route.code);
  }
});

window.addEventListener("hashchange", render);
render();
