import * as Z from "./zasady.js";
import { makeGrid, solve } from "./siatka.js";
import { LETTERS, loadDictionary } from "../../assets/js/slownik.js";
import { LOCAL_ID, createRoomGame, escape, playerList, plural, readJson, writeJson } from "../../assets/js/room-game.js";

const SOLO_SETTINGS = "platanina-ustawienia";
const recordKey = (game) => `platanina-rekord:${game.size}:${game.limit}`;
const SEND_EVERY = 4000; // co ile telefon wysyła znalezione słowa w trakcie rundy
const MISSED_SHOWN = 24;

const points = (n) => `${n} ${plural(n, "punkt", "punkty", "punktów")}`;
const wordsCount = (n) => `${n} ${plural(n, "słowo", "słowa", "słów")}`;
const timeLabel = (s) => `${s / 60} ${plural(s / 60, "minuta", "minuty", "minut")}`;

let dictionary = null;
let dictionaryFailed = false;

function wantDictionary() {
  if (dictionary) return Promise.resolve(dictionary);
  dictionaryFailed = false;
  return loadDictionary().then(
    (loaded) => (dictionary = loaded),
    () => {
      dictionaryFailed = true;
      return null;
    },
  );
}

const table = createRoomGame({
  slug: "platanina",
  title: "Plątanina",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  joinTitle: "Szukasz z nami?",
  removeNote: "Jej słowa z tej rundy przepadną.",
  renderStart,
  render,
  local: { hash: "solo", open: openSolo },
  onLeave: () => table.ui.stop?.(),
});

function openSolo(fresh, saved) {
  if (!fresh && saved?.players?.[LOCAL_ID]) return saved;
  const state = Z.reduce(Z.emptyState(), { t: "join", by: LOCAL_ID, name: "Ty" });
  return Z.reduce(state, { t: "settings", by: LOCAL_ID, settings: readJson(localStorage, SOLO_SETTINGS) });
}

// ---------- Ekran startowy ----------

function renderStart(app, { lobbySlots }) {
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Plątanina</h1>
      <p class="start-lede">Jedna siatka liter, jeden zegar i mnóstwo ukrytych słów. Prowadź palcem od litery do litery i znajdź ich więcej niż reszta.</p>

      <div class="modes">
        <section class="mode" aria-labelledby="mode-solo">
          <h2 class="mode-title" id="mode-solo">Samemu</h2>
          <p class="mode-text">Pobij swój rekord. Działa bez internetu.</p>
          <div class="mode-actions"><a class="btn btn-big" href="#solo-nowa">Graj</a></div>
        </section>

        <section class="mode" aria-labelledby="mode-room">
          <h2 class="mode-title" id="mode-room">Na kilku telefonach</h2>
          <p class="mode-text">Od dwóch osób. Wszyscy szukają na takiej samej siatce, każdy na swoim telefonie.</p>
          ${lobbySlots}
        </section>
      </div>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Przesuń palcem po sąsiednich literach, w dowolną stronę i po skosie, a potem go podnieś. Możesz też stukać litery po kolei i zatwierdzić przyciskiem, a na komputerze po prostu pisać.</li>
          <li>Jednego pola nie wolno użyć w słowie dwa razy. Słowo ma co najmniej trzy litery i może być odmienione: liczy się i „kot”, i „kotami”.</li>
          <li>Im dłuższe słowo, tym więcej punktów: trzy litery to 1, cztery 2, pięć 3, sześć 5, siedem 8, a osiem i więcej 12.</li>
          <li>W kilka osób słowo, które znalazł ktoś jeszcze, nie daje punktów nikomu. Opłaca się szukać nieoczywistych.</li>
          <li>Po rundzie zobaczysz słowa wszystkich graczy i te, których nikt nie znalazł.</li>
        </ol>
        <p class="rules-note">Laptop albo telewizor można dołączyć jako wspólny ekran z siatką i zegarem.</p>
      </section>
      <p class="source">Słowa: <a href="https://sjp.pl/sl/growy/" rel="noopener">słownik do gier SJP.PL</a>, licencja CC BY 4.0. Popularność słów: wordfreq, licencja CC BY-SA 4.0.</p>
    </section>`;
  wantDictionary();
}

// ---------- Poczekalnia i ustawienia ----------

function startRound() {
  if (dictionary) table.play({ t: "start", grid: makeGrid(dictionary, table.state.settings.size) });
}

function renderSetup() {
  const { settings, players } = table.state;
  const count = Object.keys(players).length;
  const locked = table.isScreen || !table.online ? "disabled" : "";
  const pills = (name, options, label) =>
    options
      .map(
        (value) => `<label class="pill">
          <input type="radio" name="${name}" id="${name}-${value}" value="${value}" ${settings[name] === value ? "checked" : ""} ${locked}>
          <span>${label(value)}</span>
        </label>`,
      )
      .join("");
  const enough = table.isLocal || count >= 2;
  const note = dictionaryFailed
    ? "Nie udało się wczytać słownika. Sprawdź internet albo zaktualizuj przeglądarkę."
    : !dictionary
      ? "Wczytuję słownik…"
      : table.isLocal
        ? ""
        : count < 2
          ? "Potrzebne są co najmniej dwie osoby."
          : "Zacząć może każdy z graczy.";

  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">${table.isLocal ? "Przed rundą" : "Zaraz szukamy"}</h1>
      <div class="${table.isLocal ? "" : "waiting-grid"}">
        ${table.isLocal ? "" : playerList(table)}
        <form class="panel settings" novalidate>
          <fieldset class="setting">
            <legend class="field-label">Siatka</legend>
            <div class="pills">${pills("size", Z.SIZES, (n) => `${n}×${n}`)}</div>
          </fieldset>
          <fieldset class="setting">
            <legend class="field-label">Czas rundy</legend>
            <div class="pills">${pills("time", Z.TIMES, timeLabel)}</div>
          </fieldset>
        </form>
      </div>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Rundę zaczyna któryś z graczy na swoim telefonie.</p>'
            : dictionaryFailed
              ? '<button type="button" class="btn btn-big" id="retry">Spróbuj ponownie</button>'
              : `<button type="button" class="btn btn-big" id="start" ${enough && table.online && dictionary ? "" : "disabled"}>Start</button>`
        }
        <p class="start-note" role="status">${table.isScreen ? "" : note}</p>
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();

  table.app.querySelector(".settings").addEventListener("change", (event) => {
    const form = event.currentTarget;
    const next = { size: Number(form.size.value), time: Number(form.time.value) };
    if (table.isLocal) writeJson(localStorage, SOLO_SETTINGS, next);
    table.dispatch({ t: "settings", settings: next });
  });
  table.app.querySelector("#start")?.addEventListener("click", startRound);
  table.app.querySelector("#retry")?.addEventListener("click", () => {
    wantDictionary().then(render);
    render();
  });
}

function render() {
  const { ui, state } = table;
  if (!dictionary && !dictionaryFailed && !ui.waiting) {
    ui.waiting = true;
    wantDictionary().then(() => {
      ui.waiting = false;
      if (table.isCurrent(ui)) table.render();
    });
  }
  if (state.phase !== "play") ui.stop?.();
  // Przejście z innej fazy na naszych oczach: runda zaczyna się dla nas dokładnie teraz.
  ui.saw = ui.phase !== undefined && ui.phase !== "play" && state.phase === "play";
  ui.phase = state.phase;
  if (state.phase === "lobby") renderSetup();
  else if (state.phase === "play") renderPlay();
  else renderResults();
}

// ---------- Runda ----------
// table.ui trzyma to, co widzi tylko ten telefon: moje słowa (mine), ścieżkę palca (path) i zegar.

function renderPlay() {
  const { ui, state } = table;
  const { game } = state;
  if (ui.round !== game.round || !ui.root?.isConnected) mountPlay(ui, game);
  updateCounts();
}

function mountPlay(ui, game) {
  ui.stop?.();
  ui.round = game.round;
  ui.mine = [...(game.found[table.me.id] ?? [])];
  ui.sent = ui.mine.length;
  ui.path = [];
  ui.typed = "";
  const watching = table.isScreen;

  table.app.innerHTML = `
    <section class="pl ${watching ? "is-screen" : ""}">
      <div class="pl-top">
        <p class="pl-clock" role="timer" aria-label="Pozostały czas"><span class="pl-time"></span></p>
        <div class="pl-track" aria-hidden="true"><div class="pl-fill"></div></div>
        ${watching ? "" : '<p class="pl-sum"><span class="pl-points">0</span> pkt</p>'}
      </div>
      <p class="pl-word" role="status">${watching ? "Szukajcie słów!" : ""}</p>
      ${gridMarkup(game)}
      ${
        watching
          ? ""
          : `<div class="pl-buttons">
              <button type="button" class="btn-quiet" id="clear">Wyczyść</button>
              <button type="button" class="btn" id="submit">Dodaj słowo</button>
            </div>
            <ul class="pl-mine" aria-label="Znalezione słowa"></ul>`
      }
      <ul class="pl-others" aria-label="Ile słów mają gracze"></ul>
      <div class="pl-share">${table.shareBox()}</div>
    </section>`;
  table.bindShare();
  ui.root = table.app.querySelector(".pl");
  if (!watching) bindGrid(ui, game);

  // Każdy telefon liczy czas sam. Kto był przy starcie, liczy od tej chwili, a kto dołączył później
  // albo odświeżył stronę, bierze start z zegara gospodarza, o ile wygląda sensownie.
  const now = Date.now();
  const limit = game.limit * 1000;
  const since = now - game.startedAt;
  const start = ui.saw || since < -2000 || (!table.isLocal && since > limit) ? now : Math.min(now, game.startedAt);
  let asked = 0;
  let sentAt = now;
  const tick = () => {
    const left = Math.max(0, limit - (Date.now() - start));
    const seconds = Math.ceil(left / 1000);
    ui.root.querySelector(".pl-time").textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    ui.root.querySelector(".pl-fill").style.transform = `scaleX(${left / limit})`;
    ui.root.classList.toggle("is-low", left <= 10000);
    if (left > 0) {
      if (Date.now() - sentAt > SEND_EVERY) {
        sentAt = Date.now();
        sendWords(ui, game);
      }
      return;
    }
    // Czas minął: wysyłamy resztę słów i prosimy gospodarza o wyniki, co półtorej sekundy aż do skutku.
    if (!ui.done) {
      ui.done = true;
      ui.path = [];
      drawPath(ui, game);
      sendWords(ui, game);
      navigator.vibrate?.(200);
    }
    if (Date.now() - asked > 1500) {
      asked = Date.now();
      table.play({ t: "finish" });
    }
  };
  ui.done = false;
  const timer = setInterval(tick, 200);
  ui.stop = () => {
    clearInterval(timer);
    ui.stop = null;
    if (table.state?.game?.round === game.round) sendWords(ui, game);
  };
  tick();
  if (!watching) showMine(ui);
}

const tilesMarkup = (grid) =>
  grid.map((ch, i) => `<span class="pl-cell" data-i="${i}" aria-hidden="true"><span>${ch.toUpperCase()}</span></span>`).join("");

function gridMarkup({ grid, size }) {
  const rows = Array.from({ length: size }, (_, r) => grid.slice(r * size, (r + 1) * size).join(" ").toUpperCase());
  return `
    <div class="pl-grid" style="--n:${size}" role="img" aria-label="Siatka liter: ${rows.join(", ")}">
      ${tilesMarkup(grid)}
      <svg class="pl-line" viewBox="0 0 ${size} ${size}" aria-hidden="true"><polyline points=""/></svg>
    </div>`;
}

function markPath(root, size, path) {
  root.querySelectorAll(".pl-cell").forEach((el, i) => el.classList.toggle("is-on", path.includes(i)));
  root.querySelector("polyline").setAttribute("points", path.map((i) => `${(i % size) + 0.5},${Math.floor(i / size) + 0.5}`).join(" "));
}

function sendWords(ui, game) {
  if (!ui.mine || ui.sent === ui.mine.length || !table.online || table.isScreen) return;
  table.dispatch({ t: "words", round: game.round, words: ui.mine.slice(ui.sent) });
  ui.sent = ui.mine.length;
}

function updateCounts() {
  const { ui, state } = table;
  const { game, players } = state;
  const list = Object.entries(players).filter(([id]) => id !== table.me.id);
  ui.root.querySelector(".pl-others").innerHTML = list
    .map(([id, p]) => `<li>${escape(p.name)} <strong>${game.found[id]?.length ?? 0}</strong></li>`)
    .join("");
  // Gospodarz mógł zniknąć razem ze słowami, które do niego nie dotarły: wysyłamy je jeszcze raz.
  const known = game.found[table.me.id];
  if (known && ui.mine && ui.sent === ui.mine.length && known.length < ui.sent && table.online) {
    const missing = ui.mine.filter((word) => !known.includes(word));
    const key = `${known.length}:${ui.mine.length}`;
    if (missing.length && ui.resent !== key) {
      ui.resent = key;
      setTimeout(() => table.isCurrent(ui) && ui.round === game.round && table.dispatch({ t: "words", round: game.round, words: missing }), 1500);
    }
  }
}

function showMine(ui) {
  const total = ui.mine.reduce((sum, word) => sum + Z.wordPoints(word), 0);
  ui.root.querySelector(".pl-points").textContent = total;
  ui.root.querySelector(".pl-mine").innerHTML = [...ui.mine].reverse().map((word) => `<li>${escape(word)}</li>`).join("");
}

function say(ui, text, kind = "") {
  const el = ui.root.querySelector(".pl-word");
  el.textContent = text;
  el.className = `pl-word ${kind}`;
}

function drawPath(ui, game) {
  markPath(ui.root, game.size, ui.path);
}

function showWord(ui, game) {
  drawPath(ui, game);
  say(ui, (ui.typed || ui.path.map((i) => game.grid[i]).join("")).toUpperCase());
}

function submit(ui, game) {
  const word = ui.typed || ui.path.map((i) => game.grid[i]).join("");
  ui.path = [];
  ui.typed = "";
  drawPath(ui, game);
  if (!word || ui.done) return;
  const shown = word.toUpperCase();
  if (word.length < Z.MIN_LENGTH) return say(ui, word.length > 1 ? `${shown}: za krótkie` : "", "is-bad");
  if (!dictionary) return say(ui, "Wczytuję słownik…");
  if (!Z.findPath(game.grid, game.size, word)) return say(ui, `${shown}: nie da się połączyć`, "is-bad");
  if (ui.mine.includes(word)) return say(ui, `${shown}: już masz`, "is-old");
  if (!dictionary.has(word)) return say(ui, `${shown}: nie ma w słowniku`, "is-bad");
  ui.mine.push(word);
  say(ui, `${shown} +${Z.wordPoints(word)}`, "is-good");
  navigator.vibrate?.(30);
  showMine(ui);
  if (table.isLocal) sendWords(ui, game);
}

// Palcem: przesuwanie po literach i podniesienie palca. Stukaniem: litera po literze i przycisk
// albo drugie stuknięcie w ostatnią literę.
function bindGrid(ui, game) {
  const { size, grid } = game;
  const el = ui.root.querySelector(".pl-grid");
  const near = Z.neighboursOf(size);
  let pointer = null; // { id, x, y, fresh: czy to stuknięcie zaczęło ścieżkę, moved }

  // Pole pod palcem. Rogi pól się nie liczą, żeby dało się iść po skosie bez zahaczania o sąsiadów.
  const cellAt = (x, y) => {
    const box = el.getBoundingClientRect();
    const step = box.width / size;
    const c = Math.floor((x - box.left) / step);
    const r = Math.floor((y - box.top) / step);
    if (c < 0 || r < 0 || c >= size || r >= size) return -1;
    const away = Math.hypot(x - box.left - (c + 0.5) * step, y - box.top - (r + 0.5) * step);
    return away < step * 0.42 ? r * size + c : -1;
  };

  const extend = (i) => {
    const { path } = ui;
    if (i < 0 || i === path.at(-1)) return false;
    if (i === path.at(-2)) path.pop(); // powrót palcem kasuje ostatnią literę
    else if (path.includes(i) || !near[path.at(-1)].includes(i)) return false;
    else path.push(i);
    return true;
  };

  el.addEventListener("pointerdown", (event) => {
    if (event.button || ui.done || pointer) return;
    const i = cellAt(event.clientX, event.clientY);
    if (i < 0) return;
    event.preventDefault();
    el.setPointerCapture(event.pointerId);
    const last = ui.path.at(-1);
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, again: last === i, moved: false };
    ui.typed = "";
    if (last === undefined || !(last === i || (near[last].includes(i) && !ui.path.includes(i)))) ui.path = [i];
    else if (last !== i) ui.path.push(i);
    showWord(ui, game);
  });

  el.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointer?.id || ui.done) return;
    // Przy szybkim ruchu przeglądarka pomija punkty po drodze, więc sprawdzamy cały odcinek.
    const step = el.clientWidth / size / 5;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    const parts = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
    let changed = false;
    for (let k = 1; k <= parts; k++) changed = extend(cellAt(pointer.x + (dx * k) / parts, pointer.y + (dy * k) / parts)) || changed;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (!changed) return;
    pointer.moved = true;
    showWord(ui, game);
  });

  const release = (event) => {
    if (event.pointerId !== pointer?.id) return;
    const { moved, again } = pointer;
    pointer = null;
    if (event.type === "pointercancel") {
      ui.path = [];
      return showWord(ui, game);
    }
    if (moved || (again && ui.path.length > 1)) submit(ui, game);
  };
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);

  ui.root.querySelector("#submit").addEventListener("click", () => submit(ui, game));
  ui.root.querySelector("#clear").addEventListener("click", () => {
    ui.path = [];
    ui.typed = "";
    showWord(ui, game);
  });
}

document.addEventListener("keydown", (event) => {
  // Prawy Alt (ą, ć, ę) na Windows zgłasza się jako Ctrl+Alt.
  if (((event.ctrlKey || event.metaKey) && !event.altKey) || event.target.closest?.("input, textarea")) return;
  if (!location.hash || !document.querySelector("#submit")) return;
  const { ui, state } = table;
  const { game } = state;
  if (state.phase !== "play" || ui.done) return;
  const letter = event.key.toLowerCase();
  if (event.key === "Enter") {
    if (!ui.typed && !ui.path.length) return;
    event.preventDefault();
    return submit(ui, game);
  }
  if (event.key === "Escape") ui.typed = "";
  else if (event.key === "Backspace") ui.typed = (ui.typed || ui.path.map((i) => game.grid[i]).join("")).slice(0, -1);
  else if (event.key.length === 1 && LETTERS.includes(letter)) ui.typed += letter;
  else return;
  event.preventDefault();
  ui.path = (ui.typed && Z.findPath(game.grid, game.size, ui.typed)) || [];
  showWord(ui, game);
});

// ---------- Wyniki ----------

function renderResults() {
  const { ui, state } = table;
  const { game, players } = state;
  // Słowa z ostatnich sekund, które nie zdążyły dojść przed końcem rundy.
  if (ui.round === game.round) sendWords(ui, game);
  const results = Z.roundResults(game);
  const ranking = Z.standings(state);
  const solo = table.isLocal;
  const mine = results[table.me.id];

  let title;
  let lede;
  if (solo) {
    const saved = readJson(localStorage, recordKey(game));
    const best = Number.isFinite(saved?.score) ? saved.score : 0;
    const isNew = mine.score > best || (saved?.round === game.startedAt && mine.score === best && best > 0);
    if (mine.score > best) writeJson(localStorage, recordKey(game), { score: mine.score, round: game.startedAt });
    title = isNew ? "Nowy rekord!" : "Koniec czasu";
    lede = `${points(mine.score)}, ${wordsCount(mine.words.length)}. ${isNew ? "" : `Rekord dla siatki ${game.size}×${game.size} (${timeLabel(game.limit)}): ${best}.`}`;
  } else {
    const top = [...ranking].sort((a, b) => b.score - a.score);
    const best = top.filter((p) => p.score === top[0]?.score);
    title = !top[0]?.score ? "Runda bez punktów" : best.length > 1 ? "Remis w rundzie!" : best[0].id === table.me.id ? "Wygrywasz rundę!" : `Rundę wygrywa ${escape(table.nameOf(best[0].id))}`;
    lede = `Runda ${game.round}. Przekreślone słowa znalazło więcej osób, więc nie dają punktów.`;
  }

  const wordList = (words) =>
    words.length
      ? `<ul class="pl-found">${words
          .map(
            ({ word, points: n, shared }) =>
              `<li><button type="button" class="pl-chip ${shared ? "is-shared" : ""}" data-word="${escape(word)}">${escape(word)}${shared ? '<span class="sr"> (bez punktów)</span>' : ` <small>${n}</small>`}</button></li>`,
          )
          .join("")}</ul>`
      : '<p class="muted">Ani jednego słowa.</p>';

  table.paint(`
    <section class="pl-results ${table.isScreen ? "is-screen" : ""}">
      <h1 class="end-title">${title}</h1>
      <p class="end-lede">${lede}</p>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Następną rundę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="next" ${dictionary && table.online ? "" : "disabled"}>${solo ? "Jeszcze raz" : "Następna runda"}</button>
               <button type="button" class="btn-quiet" id="reset" ${table.online ? "" : "disabled"}>${solo ? "Zmień ustawienia" : "Od nowa, od zera"}</button>`
        }
      </div>
      <div class="pl-columns">
        <div class="pl-players">
          ${ranking
            .map(({ id, score, total }, i) =>
              solo
                ? `<section class="panel"><h2 class="panel-title">Twoje słowa</h2>${wordList(results[id]?.words ?? [])}</section>`
                : `<section class="panel ${id === table.me.id ? "is-me" : ""}">
                    <h2 class="panel-title pl-player"><span>${i + 1}. ${escape(players[id].name)}${id === table.me.id ? ' <span class="tag">ty</span>' : ""}</span>
                      <span class="pl-total">${total}<small> pkt${game.round > 1 ? `, w tej rundzie ${score}` : ""}</small></span></h2>
                    ${wordList(results[id]?.words ?? [])}
                  </section>`,
            )
            .join("")}
        </div>
        <div class="pl-board">
          ${gridMarkup(game)}
          <p class="pl-hint">Stuknij słowo, żeby zobaczyć je na siatce.</p>
          <section class="panel"><h2 class="panel-title">${solo ? "Zostało na siatce" : "Tego nikt nie znalazł"}</h2><div class="pl-missed"><p class="muted">Wczytuję słownik…</p></div></section>
        </div>
      </div>
      ${table.shareBox()}
    </section>`);

  table.bindShare();
  if (dictionary) showMissed(game);
  const root = table.app.querySelector(".pl-results");
  if (ui.shownWord?.round === game.round) highlight(root, game, ui.shownWord.word);
  root.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-word]");
    if (!chip) return;
    ui.shownWord = { round: game.round, word: chip.dataset.word };
    highlight(root, game, chip.dataset.word);
  });
  root.querySelector("#next")?.addEventListener("click", startRound);
  root.querySelector("#reset")?.addEventListener("click", () => table.play({ t: "lobby" }));
  if (ui.ended !== game.round) {
    ui.ended = game.round;
    window.scrollTo(0, 0);
  }
}

function highlight(root, game, word) {
  markPath(root, game.size, Z.findPath(game.grid, game.size, word) ?? []);
  root.querySelectorAll("[data-word]").forEach((el) => el.classList.toggle("is-on", el.dataset.word === word));
}

// Najdłuższe z popularnych słów, których nikt nie wpisał.
function showMissed(game) {
  const found = new Set(Object.values(game.found).flat());
  const all = solve(dictionary.all, game.grid, game.size);
  const missed = all
    .filter((word) => dictionary.isCommon(word) && !found.has(word))
    .sort((a, b) => b.length - a.length || a.localeCompare(b, "pl"))
    .slice(0, MISSED_SHOWN);
  table.app.querySelector(".pl-missed").innerHTML = `
    ${missed.length ? `<ul class="pl-found">${missed.map((word) => `<li><button type="button" class="pl-chip" data-word="${escape(word)}">${escape(word)} <small>${Z.wordPoints(word)}</small></button></li>`).join("")}</ul>` : ""}
    <p class="panel-note">Na tej siatce ${plural(all.length, "było", "były", "było")} ${wordsCount(all.length)} ze słownika. ${missed.length ? "Powyżej najdłuższe z tych znanych." : ""}</p>`;
}

table.run();
