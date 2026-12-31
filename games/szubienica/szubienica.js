import { CATEGORIES } from "./hasla.js";

// ---------- Ustawienia gry ----------

const ALPHABET = [..."AĄBCĆDEĘFGHIJKLŁMNŃOÓPQRSŚTUVWXYZŹŻ"];
const MAX_MISTAKES = 10;
const GAME_KEY = "szubienica:gra";
const SCORE_KEY = "szubienica:wynik";

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek

function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Bez zapisu gra działa dalej.
  }
}

const isLetter = (ch) => ALPHABET.includes(ch);
const upper = (text) => text.toLocaleUpperCase("pl");

// ---------- Stan ----------
// game: { phrase, hint, source: "random" | "custom", categoryId, guessed: [litery] }

let game = readJson(GAME_KEY);
let score = readJson(SCORE_KEY) ?? { won: 0, lost: 0 };
let lastCategory = game?.categoryId ?? "all";

function progress(g) {
  const guessed = new Set(g.guessed);
  const letters = new Set([...g.phrase].filter(isLetter));
  const wrong = g.guessed.filter((ch) => !letters.has(ch));
  const solved = [...letters].every((ch) => guessed.has(ch));
  const lost = wrong.length >= MAX_MISTAKES || g.gaveUp;
  return { guessed, wrong, solved, lost, over: solved || lost };
}

function save() {
  writeJson(GAME_KEY, game);
}

function recordResult(won) {
  if (won) score.won++;
  else score.lost++;
  writeJson(SCORE_KEY, score);
}

function randomPhrase(categoryId) {
  const pool = categoryId === "all" ? CATEGORIES : CATEGORIES.filter((c) => c.id === categoryId);
  const options = pool.flatMap((c) => c.phrases.map((phrase) => ({ phrase, hint: c.name, categoryId: c.id })));
  // Nie losujemy dwa razy z rzędu tego samego hasła.
  const fresh = options.filter((o) => o.phrase !== game?.phrase);
  const pick = fresh[Math.floor(Math.random() * fresh.length)];
  return { ...pick, categoryId };
}

function startRandom(categoryId) {
  lastCategory = categoryId;
  const pick = randomPhrase(categoryId);
  game = { phrase: pick.phrase, hint: pick.hint, source: "random", categoryId, guessed: [] };
  save();
  renderGame();
}

function startCustom(phrase, hint) {
  game = { phrase, hint, source: "custom", categoryId: null, guessed: [] };
  save();
  renderGame();
}

// ---------- Rysunek ----------
// Każdy błąd dorysowuje jeden element. Kolejność: od podstawy do nóg.

const PARTS = [
  '<line x1="20" y1="230" x2="180" y2="230"/>',
  '<line x1="60" y1="230" x2="60" y2="20"/>',
  '<line x1="58" y1="20" x2="150" y2="20"/>',
  '<line x1="60" y1="60" x2="100" y2="20"/>',
  '<line x1="150" y1="20" x2="150" y2="50"/>',
  '<circle cx="150" cy="68" r="18"/>',
  '<line x1="150" y1="86" x2="150" y2="150"/>',
  '<path d="M150 104 L124 132 M150 104 L176 132"/>',
  '<line x1="150" y1="150" x2="128" y2="190"/>',
  '<line x1="150" y1="150" x2="172" y2="190"/>',
];

function drawing(mistakes, lost) {
  const parts = PARTS.map((part, i) => `<g class="part ${i < mistakes ? "is-drawn" : ""} ${i === mistakes - 1 ? "is-new" : ""}">${part}</g>`).join("");
  return `<svg class="gallows ${lost ? "is-lost" : ""}" viewBox="0 0 200 250" role="img" aria-label="Szubienica: ${mistakes} z ${MAX_MISTAKES} elementów">${parts}</svg>`;
}

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  const chips = [{ id: "all", name: "Wszystkie" }, ...CATEGORIES]
    .map((c) => `<button type="button" class="pick ${c.id === lastCategory ? "is-active" : ""}" data-category="${c.id}" aria-pressed="${c.id === lastCategory}">${escape(c.name)}</button>`)
    .join("");

  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Szubienica</h1>
      <p class="start-lede">Zgadujcie litery hasła. Każda chybiona dorysowuje kawałek szubienicy. Macie ${MAX_MISTAKES} pomyłek.</p>

      <section class="panel" aria-labelledby="random-title">
        <h2 id="random-title" class="panel-title">Losowe hasło</h2>
        <p class="panel-text">Wybierz kategorię. Nazwa kategorii będzie podpowiedzią.</p>
        <div class="picks">${chips}</div>
        <button type="button" class="btn btn-big" data-action="random">Losuj hasło</button>
      </section>

      <section class="panel" aria-labelledby="custom-title">
        <h2 id="custom-title" class="panel-title">Własne hasło</h2>
        <p class="panel-text">Jedna osoba wpisuje hasło, reszta nie patrzy. Potem zgadują wszyscy pozostali.</p>
        <form class="custom-form" novalidate>
          <label class="field-label" for="custom-phrase">Hasło</label>
          <div class="join-row">
            <input class="text-input secret" id="custom-phrase" name="phrase" type="password" maxlength="60" autocomplete="off" spellcheck="false" placeholder="Słowo albo krótkie zdanie">
            <label class="reveal-toggle"><input type="checkbox" name="show"> Pokaż</label>
          </div>
          <label class="field-label" for="custom-hint">Podpowiedź (nieobowiązkowa)</label>
          <input class="text-input wide" id="custom-hint" name="hint" maxlength="40" autocomplete="off" placeholder="np. film, zwierzę, coś z kuchni">
          <p class="form-error" id="custom-error" role="alert"></p>
          <button type="submit" class="btn">Zacznij zgadywanie</button>
        </form>
      </section>

      ${score.won + score.lost ? `<p class="tally">Na tym urządzeniu: wygrane ${score.won}, przegrane ${score.lost}.</p>` : ""}
    </section>`;

  app.querySelectorAll("[data-category]").forEach((button) => {
    button.addEventListener("click", () => {
      lastCategory = button.dataset.category;
      app.querySelectorAll("[data-category]").forEach((b) => {
        const on = b === button;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
    });
  });
  app.querySelector('[data-action="random"]').addEventListener("click", () => startRandom(lastCategory));

  const form = app.querySelector(".custom-form");
  form.show.addEventListener("change", () => {
    form.phrase.type = form.show.checked ? "text" : "password";
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const error = app.querySelector("#custom-error");
    const phrase = upper(form.phrase.value).replace(/\s+/g, " ").trim();
    const letters = [...phrase].filter(isLetter);
    if (letters.length < 2) {
      error.textContent = "Hasło musi mieć co najmniej dwie litery.";
      form.phrase.focus();
      return;
    }
    if (![...phrase].every((ch) => isLetter(ch) || " -,.!?'".includes(ch))) {
      error.textContent = "Hasło może mieć litery, spacje i znaki , . - ! ? (bez cyfr).";
      form.phrase.focus();
      return;
    }
    startCustom(phrase, form.hint.value.trim());
  });
}

// ---------- Gra ----------

function renderGame() {
  const p = progress(game);
  const mistakes = Math.min(p.wrong.length, MAX_MISTAKES);
  document.title = "Szubienica – Wieczór Gier";

  const words = game.phrase
    .split(" ")
    .map(
      (word) =>
        `<span class="word">${[...word]
          .map((ch) => {
            if (!isLetter(ch)) return `<span class="mark">${escape(ch)}</span>`;
            const shown = p.guessed.has(ch) || p.over;
            const missed = p.over && !p.guessed.has(ch);
            return `<span class="slot ${shown ? "is-shown" : ""} ${missed ? "is-missed" : ""}">${shown ? ch : ""}</span>`;
          })
          .join("")}</span>`,
    )
    .join("");

  const keys = ALPHABET.map((ch) => {
    const used = p.guessed.has(ch);
    const hit = used && game.phrase.includes(ch);
    const state = !used ? "" : hit ? "is-hit" : "is-miss";
    const label = !used ? ch : hit ? `${ch}, trafiona` : `${ch}, chybiona`;
    return `<button type="button" class="key ${state}" data-letter="${ch}" ${used || p.over ? "disabled" : ""} aria-label="${label}">${ch}</button>`;
  }).join("");

  let status;
  if (p.solved) {
    status = `<div class="result is-won" role="status"><p><strong>Brawo, hasło odgadnięte.</strong> ${mistakes ? `Pomyłki: ${mistakes}.` : "Bez ani jednej pomyłki."}</p></div>`;
  } else if (p.lost) {
    status = `<div class="result is-lost" role="status"><p><strong>Szubienica gotowa.</strong> Litery, których zabrakło, są podświetlone w haśle.</p></div>`;
  } else {
    status = `<p class="mistakes" aria-live="polite">Pomyłki: <strong>${mistakes}</strong> z ${MAX_MISTAKES}${p.wrong.length ? `<span class="wrong-list">${p.wrong.join(" ")}</span>` : ""}</p>`;
  }

  const actions = p.over
    ? `<button type="button" class="btn" data-action="next">${game.source === "random" ? "Następne hasło" : "Nowe hasło"}</button>
       <button type="button" class="btn-quiet" data-action="menu">Zmień ustawienia</button>`
    : `<button type="button" class="btn-quiet" data-action="give-up">Poddaję się</button>
       <button type="button" class="btn-quiet" data-action="menu">Zmień ustawienia</button>`;

  app.innerHTML = `
    <section class="hangman">
      <div class="stage">${drawing(mistakes, p.lost)}</div>
      <div class="play-area">
        ${game.hint ? `<p class="hint">Podpowiedź: <strong>${escape(game.hint)}</strong></p>` : ""}
        <p class="phrase" aria-label="Hasło">${words}</p>
        ${status}
        <div class="keyboard" role="group" aria-label="Litery">${keys}</div>
        <p class="kb-note">Możesz też pisać na klawiaturze komputera, z polskimi znakami.</p>
        <div class="actions">${actions}</div>
      </div>
    </section>`;

  app.querySelector(".keyboard").addEventListener("click", (event) => {
    const key = event.target.closest(".key");
    if (key && !key.disabled) guess(key.dataset.letter);
  });

  app.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.action;
      if (action === "next") {
        if (game.source === "random") startRandom(game.categoryId ?? "all");
        else {
          game = null;
          save();
          renderStart();
        }
      } else if (action === "menu") {
        if (!progress(game).over && game.guessed.length && !confirm("Przerwać to hasło?")) return;
        game = null;
        save();
        renderStart();
      } else if (action === "give-up") {
        if (!confirm("Odsłonić hasło? Zostanie liczone jako przegrana.")) return;
        game.gaveUp = true;
        recordResult(false);
        save();
        renderGame();
      }
    });
  });
}

function guess(letter) {
  if (!game || !isLetter(letter) || game.guessed.includes(letter)) return;
  if (progress(game).over) return;
  game.guessed.push(letter);
  const after = progress(game);
  if (after.solved) recordResult(true);
  else if (after.lost) recordResult(false);
  save();
  renderGame();
  app.querySelector(`.key[data-letter="${letter}"]`)?.blur();
}

document.addEventListener("keydown", (event) => {
  if (!game || event.ctrlKey || event.metaKey || event.altKey && !/[ąćęłńóśźż]/i.test(event.key)) return;
  if (event.target.closest?.("input, textarea")) return;
  const letter = upper(event.key ?? "");
  if (letter.length === 1 && isLetter(letter)) {
    event.preventDefault();
    guess(letter);
  }
});

if (game) renderGame();
else renderStart();
