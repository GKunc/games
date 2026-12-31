import * as Z from "./zasady.js";
import { LEVELS, chooseMove } from "./komputer.js";
import { LETTERS, loadDictionary } from "../../assets/js/slownik.js";
import { LOCAL_ID, createRoomGame, escape, playerList, plural, readJson, writeJson } from "../../assets/js/room-game.js";

const COMPUTER = "komputer";
const LEVEL_KEY = "literowka-poziom";
const LEVEL_NOTES = {
  easy: "Krótkie, znane słowa za kilka punktów.",
  medium: "Gra jak ktoś, kto lubi takie gry. Zna tylko popularne słowa.",
  hard: "Zna cały słownik i nie odpuszcza żadnej premii.",
};
const BONUS_NAMES = { S3: "potrójne słowo", S2: "podwójne słowo", L3: "potrójna litera", L2: "podwójna litera" };
const PROBLEMS = {
  line: "Płytki muszą leżeć w jednym rzędzie albo jednej kolumnie.",
  gap: "Między płytkami jest przerwa.",
  center: "Pierwsze słowo musi przejść przez gwiazdkę na środku.",
  touch: "Nowe słowo musi dotykać tych, które już leżą.",
  short: "Słowo musi mieć co najmniej dwie litery.",
};

const points = (n) => `${n} ${plural(n, "punkt", "punkty", "punktów")}`;
const tilesWord = (n) => `${n} ${plural(n, "płytka", "płytki", "płytek")}`;
const savedLevel = () => {
  const level = readJson(localStorage, LEVEL_KEY);
  return Object.hasOwn(LEVELS, level) ? level : "medium";
};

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
  slug: "literowka",
  title: "Literówka",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  capacity: Z.MAX_PLAYERS,
  joinTitle: "Siadasz do planszy?",
  removeNote: "Jej płytki wrócą do woreczka, a reszta gra dalej.",
  renderStart,
  render,
  local: { hash: "komputer", open: openLocal },
  onLeave: () => table.ui.unbind?.(),
});

function openLocal(fresh, saved) {
  if (!fresh && saved?.game && saved.level) return saved;
  let state = { ...Z.emptyState(), level: savedLevel() };
  state = Z.reduce(state, { t: "join", by: LOCAL_ID, name: "Ty" });
  state = Z.reduce(state, { t: "join", by: COMPUTER, name: "Komputer" });
  return Z.reduce(state, { t: "start", by: LOCAL_ID });
}

// ---------- Ekran startowy ----------

function tileMarkup(ch, { cls = "", points: shown = true } = {}) {
  const blank = ch === Z.BLANK;
  const letter = blank ? "" : ch.toUpperCase();
  const value = shown && !blank ? `<span class="tile-points" aria-hidden="true">${Z.pointsFor(ch) || ""}</span>` : "";
  return `<span class="lt-tile ${blank || Z.isBlankTile(ch) ? "is-blank" : ""} ${cls}">${letter}${value}</span>`;
}

function renderStart(app, { lobbySlots }) {
  const saved = readJson(localStorage, "literowka:komputer");
  const inProgress = saved?.phase === "play";
  const level = savedLevel();
  const byPoints = new Map();
  for (const [ch, [, value]] of Object.entries(Z.TILES)) {
    if (ch !== Z.BLANK) byPoints.set(value, [...(byPoints.get(value) ?? []), ch]);
  }

  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Literówka</h1>
      <p class="start-lede">Układaj słowa z siedmiu liter, krzyżuj je z tymi, które już leżą, i poluj na pola z premią. Słowa sprawdza telefon.</p>

      <div class="modes">
        <section class="mode" aria-labelledby="mode-cpu">
          <h2 class="mode-title" id="mode-cpu">Z komputerem</h2>
          <p class="mode-text" id="level-note">${LEVEL_NOTES[level]}</p>
          <div class="pills" role="radiogroup" aria-label="Poziom komputera">
            ${Object.entries(LEVELS)
              .map(
                ([id, name]) => `<label class="pill">
                  <input type="radio" name="level" value="${id}" ${id === level ? "checked" : ""}>
                  <span>${name}</span>
                </label>`,
              )
              .join("")}
          </div>
          <div class="mode-actions">
            ${inProgress ? '<a class="btn btn-big" href="#komputer">Wróć do gry</a><a class="btn-quiet" href="#komputer-nowa">Nowa gra</a>' : '<a class="btn btn-big" href="#komputer-nowa">Graj z komputerem</a>'}
          </div>
        </section>

        <section class="mode" aria-labelledby="mode-room">
          <h2 class="mode-title" id="mode-room">Na kilku telefonach</h2>
          <p class="mode-text">Od dwóch do czterech osób. Każdy widzi na swoim telefonie planszę i tylko swoje litery.</p>
          ${lobbySlots}
        </section>
      </div>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Stuknij pole na planszy, a potem kolejne litery: same ułożą się w rzędzie. Drugie stuknięcie w to samo pole zmienia kierunek. Litery można też przeciągać.</li>
          <li>Pierwsze słowo przechodzi przez gwiazdkę. Każde następne musi dotykać tych, które już leżą, a wszystkie litery, które się zetkną, muszą tworzyć słowa.</li>
          <li>Zanim zatwierdzisz, widzisz punkty i to, czy słowo jest w słowniku. Za błędne słowo nie tracisz kolejki, po prostu nie da się go zatwierdzić.</li>
          <li>Premie działają tylko dla świeżo położonych płytek: 2L i 3L mnożą literę, 2S i 3S całe słowo. Za wyłożenie wszystkich siedmiu płytek naraz jest 50 punktów więcej.</li>
          <li>Pusta płytka udaje dowolną literę, ale jest warta zero.</li>
          <li>Zamiast układać możesz wymienić litery, dopóki w woreczku jest co najmniej siedem płytek, albo spasować.</li>
          <li>Gra kończy się, gdy ktoś wyłoży ostatnią płytkę przy pustym woreczku albo wszyscy spasują dwa razy z rzędu. Płytki, które zostały na ręce, odejmują punkty.</li>
        </ol>
        <h3 class="lt-values-title">Ile są warte litery</h3>
        <dl class="lt-values">
          ${[...byPoints]
            .sort(([a], [b]) => a - b)
            .map(([value, letters]) => `<div><dt>${points(value)}</dt><dd>${letters.map((ch) => tileMarkup(ch, { points: false })).join("")}</dd></div>`)
            .join("")}
        </dl>
        <p class="rules-note">Laptop albo telewizor można dołączyć jako wspólny ekran z planszą i wynikami.</p>
      </section>
      <p class="source">Słowa: <a href="https://sjp.pl/sl/growy/" rel="noopener">słownik do gier SJP.PL</a>, licencja CC BY 4.0. Popularność słów: wordfreq, licencja CC BY-SA 4.0.</p>
    </section>`;

  app.querySelector(".pills").addEventListener("change", (event) => {
    writeJson(localStorage, LEVEL_KEY, event.target.value);
    app.querySelector("#level-note").textContent = LEVEL_NOTES[event.target.value];
  });
  wantDictionary();
}

// ---------- Poczekalnia ----------

function renderWaiting() {
  const count = Object.keys(table.state.players).length;
  const ready = count >= 2 && table.online;
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Przy planszy</h1>
      <div class="waiting-grid">
        ${playerList(table, { max: Z.MAX_PLAYERS })}
        <div class="panel">
          <h2 class="panel-title">Zanim zaczniecie</h2>
          <p class="panel-note">Kolejność graczy wylosuje telefon. Gra we dwoje trwa około pół godziny, we czworo godzinę. Może grać najwyżej ${Z.MAX_PLAYERS} osób, reszta ogląda.</p>
        </div>
      </div>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${ready ? "" : "disabled"}>Losujemy litery</button>
               <p class="start-note">${count < 2 ? "Potrzebne są co najmniej dwie osoby." : "Zacząć może każdy z graczy."}</p>`
        }
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  table.app.querySelector("#start")?.addEventListener("click", () => table.dispatch({ t: "start" }));
}

// ---------- Moje płytki ----------
// table.ui.slots to moje litery w kolejności, w jakiej leżą na podstawce:
//   { id, ch, at: pole, na którym próbnie leży, albo null, as: litera pustej płytki }
// Wspólny stan zna tylko zatwierdzone ruchy, a próbne ułożenie widzi tylko ten telefon.

const myRack = (game) => game.racks[table.me.id];
const isMyTurn = (game) => table.state.phase === "play" && game.turn === table.me.id;
const placedSlots = (ui) => ui.slots.filter((slot) => slot.at !== null).sort((a, b) => a.order - b.order);
const tileOn = (ui, i) => ui.slots.find((slot) => slot.at === i);
const tilesToPlay = (ui) => placedSlots(ui).map((slot) => ({ i: slot.at, ch: slot.as ?? slot.ch }));

function lift(slot) {
  slot.at = null;
  slot.as = null;
}

function syncSlots(ui, game) {
  const rack = myRack(game) ?? [];
  ui.slots ??= [];
  const same = [...rack].sort().join() === ui.slots.map((slot) => slot.ch).sort().join();
  if (same) {
    // Przeciwnik mógł zająć pole, na którym coś szykuję.
    for (const slot of ui.slots) if (slot.at !== null && game.board[slot.at]) lift(slot);
    return;
  }
  // Mój ruch przeszedł: zostawiam litery, które wciąż mam (najpierw te z podstawki), i dokładam nowe.
  const left = [...rack];
  const keep = new Set();
  for (const slot of [...ui.slots.filter((s) => s.at === null), ...placedSlots(ui)]) {
    const at = left.indexOf(slot.ch);
    if (at < 0) continue;
    left.splice(at, 1);
    keep.add(slot);
  }
  ui.slots = ui.slots.filter((slot) => keep.has(slot));
  ui.slots.forEach(lift);
  ui.nextId ??= 0;
  for (const ch of left) ui.slots.push({ id: ui.nextId++, ch, at: null, as: null, order: 0 });
  ui.selected = null;
  ui.cursor = null;
  ui.swapping = null;
}

// ---------- Gra ----------

function render() {
  const { phase, game } = table.state;
  if (phase === "lobby") return renderWaiting();
  const { ui } = table;
  if (!ui.root?.isConnected) mount(ui);
  syncSlots(ui, game);
  if (ui.sent !== undefined && ui.sent !== game.move) {
    ui.sent = undefined;
    if (ui.zoom) setZoom(ui, false);
  }
  if (isMyTurn(game) && ui.buzzed !== game.move) {
    ui.buzzed = game.move;
    if (game.log.length) navigator.vibrate?.(60);
  }
  update();
  letComputerPlay();
}

function mount(ui) {
  const { app } = table;
  ui.unbind?.();
  app.innerHTML = `
    <section class="lt ${table.isScreen ? "is-screen" : ""}">
      <div class="lt-main">
        <div class="lt-end" hidden></div>
        <ol class="lt-scores" aria-label="Wyniki"></ol>
        <div class="lt-stage">
          <div class="lt-scroll"><div class="lt-board" role="group" aria-label="Plansza 15 na 15">${Z.BONUS.map(
            (bonus, i) => `<button type="button" class="lt-cell ${bonus ? `is-${bonus}` : ""}" data-i="${i}" tabindex="-1"></button>`,
          ).join("")}</div></div>
        </div>
        <div class="lt-hand">
          <div class="lt-bar">
            <p class="lt-msg" role="status"></p>
            <button type="button" class="lt-zoom" aria-pressed="false">Przybliż</button>
          </div>
          <div class="lt-rack" role="group" aria-label="Twoje litery"></div>
          <div class="lt-actions"></div>
        </div>
      </div>
      <div class="lt-side">
        <section class="lt-log-box" aria-labelledby="log-title">
          <h2 class="lt-log-title" id="log-title">Przebieg gry <span class="lt-bag"></span></h2>
          <ol class="lt-log"></ol>
        </section>
        <div class="lt-share"></div>
      </div>
      <dialog class="lt-letters" aria-labelledby="letters-title">
        <h2 id="letters-title">Jaką literę udaje pusta płytka?</h2>
        <div class="lt-letters-grid">${[...LETTERS].map((ch) => `<button type="button" class="lt-letter" data-ch="${ch}">${ch.toUpperCase()}</button>`).join("")}</div>
        <button type="button" class="btn-quiet" data-ch="">Anuluj</button>
      </dialog>
    </section>`;
  ui.root = app.querySelector(".lt");
  ui.cells = [...app.querySelectorAll(".lt-cell")];
  ui.zoom = false;
  // Kolejna partia liczy ruchy od początku, więc zapominam, na które już zareagowałem.
  ui.share = ui.sent = ui.buzzed = ui.thinking = ui.ended = undefined;
  bindBoard(ui);
  wantDictionary().then(() => table.isCurrent(ui) && ui.root.isConnected && update());
}

const find = (selector) => table.ui.root.querySelector(selector);

function logText(entry) {
  const name = escape(table.nameOf(entry.by));
  if (entry.kind === "swap") return `${name}: wymiana, ${tilesWord(entry.count)}`;
  if (entry.kind === "pass") return `${name}: pas`;
  if (entry.kind === "left") return `${name} wychodzi z gry`;
  const words = entry.words
    .map((word) => `<a href="https://sjp.pl/${encodeURIComponent(word)}" target="_blank" rel="noopener" title="Znaczenie w sjp.pl">${escape(word)}</a>`)
    .join(", ");
  return `${name}: ${words}${entry.all ? " (wszystkie płytki!)" : ""}`;
}

// Co mówi gra pod planszą. ok: ruch można zatwierdzić.
function judge(ui, game) {
  const tiles = tilesToPlay(ui);
  if (dictionaryFailed) return { text: "Nie udało się wczytać słownika. Sprawdź internet albo zaktualizuj przeglądarkę.", retry: true };
  if (ui.swapping) {
    return { text: ui.swapping.size ? `Do wymiany: ${tilesWord(ui.swapping.size)}.` : "Zaznacz litery, które chcesz oddać do woreczka." };
  }
  if (!tiles.length) {
    const last = game.log.at(-1);
    const mine = isMyTurn(game);
    const news = last && last.by !== table.me.id ? `${logText(last)}${last.kind === "play" ? `, +${last.score}` : ""}. ` : "";
    if (mine) return { html: `${news}<strong>Twoja kolej.</strong>` };
    return { html: `${news}Teraz ${escape(table.nameOf(game.turn))}${game.turn === COMPUTER ? " myśli…" : "."}` };
  }
  const result = Z.checkPlay(game.board, tiles);
  if (result.error) return { text: PROBLEMS[result.error] ?? "Tak się nie da.", bad: false };
  if (!dictionary) return { text: "Wczytuję słownik…" };
  const wrong = result.words.filter((word) => !dictionary.has(word.text));
  if (wrong.length) {
    return {
      text: `Nie ma w słowniku: ${wrong.map((word) => `„${word.text}”`).join(", ")}.`,
      cells: new Set(wrong.flatMap((word) => word.cells)),
      bad: true,
    };
  }
  const words = result.words.map((word) => word.text.toUpperCase()).join(" + ");
  return {
    ok: true,
    score: result.score,
    text: `${words}: ${points(result.score)}${result.all ? ", w tym 50 za wszystkie płytki" : ""}.${isMyTurn(game) ? "" : " Zatwierdzisz w swojej kolejce."}`,
  };
}

function update() {
  const { ui, state } = table;
  const { game, phase } = state;
  const over = phase === "end";
  const verdict = judge(ui, game);
  const last = new Set(game.last);

  ui.root.classList.toggle("is-over", over);
  find(".lt-scores").innerHTML = (over ? Z.standings(game) : game.order)
    .map((id) => {
      const left = game.racks[id].length;
      return `<li class="lt-score ${!over && id === game.turn ? "is-turn" : ""}" ${!over && id === game.turn ? 'aria-current="true"' : ""}>
        <span class="lt-score-name">${escape(id === LOCAL_ID ? "Ty" : table.nameOf(id))}${id === table.me.id && !table.isLocal ? ' <span class="tag">ty</span>' : ""}</span>
        <span class="lt-score-value">${game.scores[id]}</span>
        ${!over && !game.bag.length ? `<span class="lt-score-left">${tilesWord(left)}</span>` : ""}
      </li>`;
    })
    .join("");

  ui.cells.forEach((el, i) => {
    const slot = over ? null : tileOn(ui, i);
    const ch = game.board[i] || (slot ? (slot.as ?? slot.ch) : "");
    const cursor = !over && ui.cursor?.i === i ? ui.cursor.dir : 0;
    const classes = ["lt-cell"];
    if (Z.BONUS[i]) classes.push(`is-${Z.BONUS[i]}`);
    if (ch) classes.push("has-tile");
    if (slot) classes.push("is-mine", verdict.ok ? "is-ok" : verdict.bad ? "is-bad" : "is-draft");
    else if (verdict.cells?.has(i)) classes.push("is-bad");
    if (last.has(i)) classes.push("is-last");
    if (cursor) classes.push(cursor === 1 ? "is-right" : "is-down");
    const key = `${classes.join(" ")}|${ch}`;
    if (el.dataset.key === key) return;
    el.dataset.key = key;
    el.className = classes.join(" ");
    const bonus = Z.BONUS[i];
    el.innerHTML = ch
      ? tileMarkup(ch)
      : cursor
        ? `<span class="lt-arrow" aria-hidden="true">${cursor === 1 ? "→" : "↓"}</span>`
        : i === Z.CENTER
          ? '<span aria-hidden="true">★</span>'
          : bonus
            ? `<span aria-hidden="true">${bonus[1]}${bonus[0]}</span>`
            : "";
    const place = `Wiersz ${Math.floor(i / Z.SIZE) + 1}, kolumna ${(i % Z.SIZE) + 1}`;
    el.setAttribute("aria-label", `${place}: ${ch ? ch.toUpperCase() : bonus ? BONUS_NAMES[bonus] : "puste"}`);
  });

  find(".lt-bag").textContent = game.bag.length ? `W woreczku: ${tilesWord(game.bag.length)}` : "Woreczek jest pusty";
  find(".lt-log").innerHTML =
    [...game.log]
      .reverse()
      .map((entry) => `<li><span class="lt-log-text">${logText(entry)}</span>${entry.kind === "play" ? `<span class="lt-log-score">+${entry.score}</span>` : ""}</li>`)
      .join("") || '<li class="muted">Jeszcze nikt nie ułożył słowa.</li>';

  updateHand(ui, game, verdict, over);
  updateEnd(ui, game, over);

  // Bez przerysowania, gdy nic się nie zmieniło, żeby nie zamykać rozwiniętych szczegółów.
  const share = table.shareBox();
  if (ui.share !== share) {
    ui.share = share;
    find(".lt-share").innerHTML = share;
    table.bindShare();
  }
}

function updateHand(ui, game, verdict, over) {
  const hand = find(".lt-hand");
  const plays = !over && Boolean(myRack(game));
  hand.classList.toggle("is-watching", !plays);
  hand.hidden = over;
  if (over) return;

  const msg = find(".lt-msg");
  msg.className = `lt-msg ${verdict.ok ? "is-ok" : verdict.bad ? "is-bad" : ""}`;
  if (verdict.html) msg.innerHTML = verdict.html;
  else msg.textContent = verdict.text;
  if (!plays) return;

  find(".lt-rack").innerHTML = ui.slots
    .map((slot, k) => {
      const label = slot.ch === Z.BLANK ? "Pusta płytka" : `${slot.ch.toUpperCase()}, ${points(Z.pointsFor(slot.ch))}`;
      const marked = ui.swapping?.has(slot.id);
      return slot.at !== null
        ? `<span class="lt-gap" data-slot="${k}"></span>`
        : `<button type="button" class="lt-pick ${ui.selected === slot.id ? "is-selected" : ""} ${marked ? "is-marked" : ""}" id="slot-${slot.id}"
            data-slot="${k}" aria-pressed="${ui.selected === slot.id || Boolean(marked)}" aria-label="${label}">${tileMarkup(slot.ch)}</button>`;
    })
    .join("");

  const mine = isMyTurn(game);
  const waiting = ui.sent === game.move;
  const some = placedSlots(ui).length > 0;
  const act = (id, label, { off = false, cls = "btn-quiet" } = {}) =>
    `<button type="button" class="${cls}" id="${id}" ${off ? "disabled" : ""}>${label}</button>`;
  const focused = document.activeElement?.id;
  find(".lt-actions").innerHTML = verdict.retry
    ? act("retry", "Spróbuj ponownie", { cls: "btn" })
    : ui.swapping
      ? act("swap-go", "Wymień", { cls: "btn lt-commit", off: !ui.swapping.size || !mine || waiting || !table.online }) + act("swap-off", "Anuluj", { cls: "btn-quiet lt-second" })
      : act("commit", verdict.ok ? `Zatwierdź +${verdict.score}` : "Zatwierdź", {
          cls: "btn lt-commit",
          off: !verdict.ok || !mine || waiting || !table.online,
        }) +
        (some ? act("recall", "Zbierz", { cls: "btn-quiet lt-second" }) : act("mix", "Mieszaj", { cls: "btn-quiet lt-second" })) +
        act("swap", "Wymień", { off: !mine || some || !Z.canSwap(game) }) +
        act("pass", "Pas", { off: !mine || some || waiting || !table.online });
  if (focused && !document.activeElement?.id) document.getElementById(focused)?.focus({ preventScroll: true });
}

function updateEnd(ui, game, over) {
  const box = find(".lt-end");
  box.hidden = !over;
  if (!over) return;
  const won = game.winners.includes(table.me.id);
  const names = game.winners.map((id) => escape(table.nameOf(id)));
  const title = game.winners.length > 1 ? "Remis!" : won ? "Wygrywasz!" : `Wygrywa ${names[0]}`;
  const changes = game.order
    .filter((id) => game.final?.[id])
    .map((id) => `${escape(table.nameOf(id))} ${game.final[id] > 0 ? "+" : "−"}${Math.abs(game.final[id])}`);
  box.innerHTML = `
    <h1 class="end-title">${title}</h1>
    ${changes.length ? `<p class="end-lede">Za płytki, które zostały na ręce: ${changes.join(", ")}.</p>` : ""}
    <div class="next-bar">
      <button type="button" class="btn btn-big" id="again" ${table.online && !table.isScreen ? "" : "disabled"}>Zagrajmy jeszcze raz</button>
      ${table.isLocal ? '<a class="btn-quiet" href="#">Zmień poziom</a>' : ""}
    </div>`;
  if (ui.ended !== game.move) {
    ui.ended = game.move;
    if (ui.zoom) setZoom(ui, false);
    window.scrollTo({ top: 0 });
  }
}

// ---------- Ruchy gracza ----------

const nextCell = (i, dir) => (dir === 1 ? (i % Z.SIZE < Z.SIZE - 1 ? i + 1 : -1) : i + Z.SIZE < Z.CELLS ? i + Z.SIZE : -1);
const isFree = (ui, i) => !table.state.game.board[i] && !tileOn(ui, i);

function advance(ui, i, dir) {
  let j = nextCell(i, dir);
  while (j >= 0 && !isFree(ui, j)) j = nextCell(j, dir);
  ui.cursor = j >= 0 ? { i: j, dir } : null;
}

// Kierunek pisania podpowiadają sąsiednie litery.
function guessDirection(ui, i) {
  const taken = (j) => j >= 0 && j < Z.CELLS && !isFree(ui, j);
  const across = (i % Z.SIZE > 0 && taken(i - 1)) || (i % Z.SIZE < Z.SIZE - 1 && taken(i + 1));
  const down = taken(i - Z.SIZE) || taken(i + Z.SIZE);
  if (across !== down) return across ? 1 : Z.SIZE;
  return ui.direction ?? 1;
}

function askLetter() {
  const dialog = find(".lt-letters");
  return new Promise((resolve) => {
    const done = (value) => {
      dialog.removeEventListener("click", onClick);
      dialog.removeEventListener("close", onClose);
      if (dialog.open) dialog.close();
      resolve(value);
    };
    const onClick = (event) => {
      const button = event.target.closest("[data-ch]");
      if (button) done(button.dataset.ch || null);
      else if (event.target === dialog) done(null);
    };
    const onClose = () => done(null);
    dialog.addEventListener("click", onClick);
    dialog.addEventListener("close", onClose);
    dialog.showModal();
  });
}

// Kładzie płytkę na polu. as: litera pustej płytki, gdy już wiadomo (pisanie na klawiaturze).
async function place(slot, i, { as = null, follow = false } = {}) {
  const { ui } = table;
  if (ui.swapping || table.state.phase !== "play" || !isFree(ui, i)) return;
  if (slot.ch === Z.BLANK && !as && !slot.as) {
    as = await askLetter();
    if (!as || !table.isCurrent(ui) || !ui.slots.includes(slot) || !isFree(ui, i)) return update();
  }
  slot.at = i;
  if (as) slot.as = as.toUpperCase();
  ui.placedCount = (ui.placedCount ?? 0) + 1;
  slot.order = ui.placedCount;
  ui.selected = null;
  if (follow && ui.cursor) advance(ui, i, ui.cursor.dir);
  else if (ui.cursor?.i === i) ui.cursor = null;
  reveal(ui, ui.cursor?.i ?? i);
  update();
}

function tapSlot(slot) {
  const { ui } = table;
  if (ui.swapping) {
    if (!ui.swapping.delete(slot.id)) ui.swapping.add(slot.id);
  } else if (ui.cursor) {
    return place(slot, ui.cursor.i, { follow: true });
  } else {
    ui.selected = ui.selected === slot.id ? null : slot.id;
  }
  update();
}

function tapCell(i) {
  const { ui } = table;
  if (ui.swapping || table.state.phase !== "play" || !myRack(table.state.game)) return;
  const slot = tileOn(ui, i);
  if (slot) {
    lift(slot);
  } else if (isFree(ui, i)) {
    const selected = ui.slots.find((s) => s.id === ui.selected);
    if (selected) return place(selected, i);
    const dir = ui.cursor?.i === i ? (ui.cursor.dir === 1 ? Z.SIZE : 1) : guessDirection(ui, i);
    ui.cursor = { i, dir };
    ui.direction = dir;
    reveal(ui, i);
  }
  update();
}

function commit() {
  const { ui, state } = table;
  const { game } = state;
  if (!judge(ui, game).ok || !isMyTurn(game) || ui.sent === game.move) return;
  const { move } = game;
  ui.sent = move;
  table.play({ t: "play", tiles: tilesToPlay(ui) });
  // Ruch mógł zginąć razem z połączeniem: po chwili pozwalamy wysłać go jeszcze raz.
  setTimeout(() => {
    if (!table.isCurrent(ui) || ui.sent !== move) return;
    ui.sent = undefined;
    update();
  }, 4000);
  if (ui.sent !== undefined) update();
}

function onAction(id) {
  const { ui, state } = table;
  const { game } = state;
  if (id === "commit") return commit();
  if (id === "retry") return wantDictionary().then(() => table.isCurrent(ui) && render());
  if (id === "recall") {
    ui.slots.forEach(lift);
    ui.cursor = null;
  } else if (id === "mix") {
    for (let k = ui.slots.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [ui.slots[k], ui.slots[j]] = [ui.slots[j], ui.slots[k]];
    }
  } else if (id === "swap") {
    ui.swapping = new Set();
    ui.selected = ui.cursor = null;
  } else if (id === "swap-off") {
    ui.swapping = null;
  } else if (id === "swap-go") {
    const tiles = ui.slots.filter((slot) => ui.swapping.has(slot.id)).map((slot) => slot.ch);
    ui.swapping = null;
    ui.sent = game.move;
    return table.play({ t: "swap", tiles });
  } else if (id === "pass") {
    if (!confirm("Oddajesz kolejkę bez układania słowa?")) return;
    return table.play({ t: "pass" });
  } else if (id === "again") {
    table.play({ t: "lobby" });
    if (table.isLocal) table.dispatch({ t: "start" });
    return;
  }
  update();
}

// ---------- Przybliżanie ----------
// Na telefonie pole ma ok. 23 px, więc przy układaniu plansza rośnie prawie dwa razy i daje się przewijać.

const isSmall = (ui) => ui.root.querySelector(".lt-scroll").clientWidth < 440;

function setZoom(ui, on) {
  ui.zoom = on;
  ui.root.querySelector(".lt-stage").classList.toggle("is-zoomed", on);
  const button = ui.root.querySelector(".lt-zoom");
  button.textContent = on ? "Cała plansza" : "Przybliż";
  button.setAttribute("aria-pressed", on);
}

function reveal(ui, i) {
  const fresh = !ui.zoom;
  if (fresh && isSmall(ui)) setZoom(ui, true);
  if (!ui.zoom) return;
  const scroll = ui.root.querySelector(".lt-scroll");
  const el = ui.cells[i];
  const margin = el.offsetWidth * 1.5;
  const x = el.offsetLeft - scroll.scrollLeft;
  const y = el.offsetTop - scroll.scrollTop;
  const inside = x > margin && y > margin && x + el.offsetWidth + margin < scroll.clientWidth && y + el.offsetHeight + margin < scroll.clientHeight;
  if (inside && !fresh) return;
  scroll.scrollTo({
    left: el.offsetLeft + el.offsetWidth / 2 - scroll.clientWidth / 2,
    top: el.offsetTop + el.offsetHeight / 2 - scroll.clientHeight / 2,
    behavior: fresh ? "instant" : "smooth",
  });
}

// ---------- Dotyk, mysz, klawiatura ----------

function bindBoard(ui) {
  const { root } = ui;
  const rack = root.querySelector(".lt-rack");
  let drag = null; // { slot, source: element, z którego wzięto płytkę, id, x, y, ghost, up, over }
  let dragged = false; // przeglądarka po przeciągnięciu wysyła jeszcze kliknięcie: pomijamy je

  root.addEventListener("click", (event) => {
    if (dragged) {
      dragged = false;
      return;
    }
    const button = event.target.closest("button");
    if (!button || button.closest("dialog")) return;
    if (button.classList.contains("lt-cell")) tapCell(Number(button.dataset.i));
    else if (button.classList.contains("lt-pick")) tapSlot(ui.slots[Number(button.dataset.slot)]);
    else if (button.classList.contains("lt-zoom")) setZoom(ui, !ui.zoom);
    else if (button.closest(".lt-actions, .lt-end")) onAction(button.id);
  });

  root.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (event.button || ui.swapping || table.state.phase !== "play") return;
    const pick = event.target.closest(".lt-pick");
    const cell = event.target.closest(".lt-cell.is-mine");
    const slot = pick ? ui.slots[Number(pick.dataset.slot)] : cell ? tileOn(ui, Number(cell.dataset.i)) : null;
    if (!slot) return;
    // Pod palcem płytki nie widać, więc unosi się nad nim, a pole wskazuje jej środek.
    drag = { slot, source: pick ?? cell, id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null, up: event.pointerType === "touch" ? 44 : 0, over: null };
  });

  const target = (event) => {
    const el = document.elementFromPoint(event.clientX, event.clientY - drag.up);
    const cell = el?.closest(".lt-cell");
    if (cell && root.contains(cell)) return { cell, i: Number(cell.dataset.i) };
    return { cell: null, i: -1, rack: Boolean(el?.closest(".lt-hand") || document.elementFromPoint(event.clientX, event.clientY)?.closest(".lt-hand")) };
  };

  const onMove = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 8) return;
      drag.ghost = document.createElement("div");
      drag.ghost.className = "lt-ghost";
      drag.ghost.innerHTML = tileMarkup(drag.slot.as ?? drag.slot.ch);
      root.append(drag.ghost);
      root.classList.add("is-dragging");
      drag.source.classList.add("is-lifted");
    }
    const { cell, i } = target(event);
    drag.over?.classList.remove("is-target");
    drag.over = cell && (isFree(ui, i) || drag.slot.at === i) ? cell : null;
    drag.over?.classList.add("is-target");
    // Nad planszą płytka maleje i robi się przezroczysta, żeby było widać, na które pole trafi.
    const scale = drag.over ? Math.min(1, (drag.over.offsetWidth * 1.35) / drag.ghost.offsetWidth) : 1;
    drag.ghost.classList.toggle("is-over", Boolean(drag.over));
    drag.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY - drag.up}px) translate(-50%, -50%) scale(${scale})`;
  };
  // Bez tego przeglądarka bierze szybki ruch palca za przewijanie i połyka następne stuknięcie.
  const onTouch = (event) => {
    if (drag?.ghost && event.cancelable) event.preventDefault();
  };

  const onUp = (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const { slot, source, ghost, over } = drag;
    const spot = ghost ? target(event) : null;
    drag = null;
    over?.classList.remove("is-target");
    if (!ghost) return;
    ghost.remove();
    source.classList.remove("is-lifted");
    root.classList.remove("is-dragging");
    dragged = true;
    setTimeout(() => (dragged = false), 50);
    if (event.type === "pointercancel" || !ui.slots.includes(slot)) return update();

    if (over) {
      if (spot.i !== slot.at) {
        slot.at = null;
        ui.cursor = null;
        return place(slot, spot.i);
      }
    } else if (spot.rack || spot.cell === null) {
      lift(slot);
      if (spot.rack) reorder(ui, slot, rack, event.clientX);
    }
    update();
  };

  // Słuchamy na oknie, bo podstawka przerysowuje się w trakcie i zgubiłaby wskaźnik.
  window.addEventListener("pointermove", onMove);
  window.addEventListener("touchmove", onTouch, { passive: false });
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  ui.unbind = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("touchmove", onTouch);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
  };
}

function reorder(ui, slot, rack, x) {
  const spots = [...rack.children].map((el) => {
    const box = el.getBoundingClientRect();
    return box.left + box.width / 2;
  });
  const from = ui.slots.indexOf(slot);
  ui.slots.splice(from, 1);
  let to = spots.filter((center) => center < x).length;
  if (to > from) to--;
  ui.slots.splice(to, 0, slot);
}

document.addEventListener("keydown", (event) => {
  // Prawy Alt (ą, ć, ę) na Windows zgłasza się jako Ctrl+Alt.
  if (((event.ctrlKey || event.metaKey) && !event.altKey) || event.target.closest?.("input, textarea, dialog")) return;
  if (!location.hash || !document.querySelector(".lt")) return;
  const { ui, state } = table;
  if (state.phase !== "play" || !myRack(state.game) || ui.swapping || find(".lt-letters").open) return;

  const arrows = { ArrowRight: [1, 1], ArrowLeft: [-1, 1], ArrowDown: [Z.SIZE, Z.SIZE], ArrowUp: [-Z.SIZE, Z.SIZE] };
  if (arrows[event.key]) {
    if (!ui.cursor && event.target.closest?.(".lt-rack, .lt-actions")) return;
    event.preventDefault();
    const [step, dir] = arrows[event.key];
    if (!ui.cursor) {
      ui.cursor = { i: Z.CENTER, dir: 1 };
    } else if (ui.cursor.dir !== dir) {
      ui.cursor.dir = dir; // pierwsze naciśnięcie obraca kierunek pisania
    } else {
      let j = ui.cursor.i;
      do {
        const inRow = Math.floor(j / Z.SIZE) === Math.floor((j + step) / Z.SIZE);
        j += step;
        if (j < 0 || j >= Z.CELLS || (dir === 1 && !inRow)) return;
      } while (!isFree(ui, j));
      ui.cursor.i = j;
    }
    ui.direction = ui.cursor.dir;
    return update();
  }

  if (event.key === "Escape") return onAction("recall");
  if (event.key === "Backspace") {
    const slot = placedSlots(ui).at(-1);
    if (!slot) return;
    event.preventDefault();
    ui.cursor = { i: slot.at, dir: ui.cursor?.dir ?? ui.direction ?? 1 };
    lift(slot);
    return update();
  }
  if (event.key === "Enter") {
    // Po kliknięciu fokus zostaje na polu albo płytce, a Enter ma wtedy zatwierdzać gotowe słowo.
    const other = event.target.closest?.("button, a, summary");
    if (other && !(other.matches(".lt-cell, .lt-pick") && judge(ui, state.game).ok)) return;
    event.preventDefault();
    return commit();
  }

  const letter = event.key.toLowerCase();
  if (event.key.length !== 1 || !LETTERS.includes(letter)) return;
  ui.cursor ??= state.game.board[Z.CENTER] ? null : { i: Z.CENTER, dir: 1 };
  if (!ui.cursor || !isFree(ui, ui.cursor.i)) return;
  const free = ui.slots.filter((slot) => slot.at === null);
  const slot = free.find((s) => s.ch === letter) ?? free.find((s) => s.ch === Z.BLANK);
  if (!slot) return;
  event.preventDefault();
  place(slot, ui.cursor.i, { as: slot.ch === Z.BLANK ? letter : null, follow: true });
});

// ---------- Komputer ----------

async function letComputerPlay() {
  const { ui, state } = table;
  const { game, phase, level } = state;
  if (!table.isLocal || phase !== "play" || game.turn !== COMPUTER || ui.thinking === game.move) return;
  ui.thinking = game.move;
  const pause = new Promise((resolve) => setTimeout(resolve, 900));
  const words = await wantDictionary();
  await pause;
  if (!table.isCurrent(ui)) return;
  if (!words) {
    ui.thinking = null;
    return update();
  }
  table.dispatch({ ...chooseMove(words, game, COMPUTER, level), by: COMPUTER, move: game.move });
}

table.run();
