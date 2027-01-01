import { createSharedState, describeStatus } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile } from "../../assets/js/lobby.js";
import { mountChat, createOutbox } from "../../assets/js/chat.js";
import * as S from "./silnik.js";
import { MAPS, MAP, isMap } from "./mapy.js";
import { CODES, CODE, findCode } from "./kody.js";
import { emptyRoom, reduce, isOutdated, canJoin, canStart, RULES, MAX_PLAYERS } from "./pokoj.js";
import { createTerrain, createEffects, addEffect, stepEffects, draw, mapPreview } from "./rysowanie.js";
import { TEAM_COLOR } from "./zuk.js";
import { iconSvg } from "./ikony.js";
import { play, unlockSound, listenForTouch, isMuted, toggleMuted } from "./dzwieki.js";
import { CALLS, say, hush, primeVoice } from "./spiker.js";
import { eventNext, eventNow } from "./wydarzenia.js";
import { hauntsOn } from "./duch.js";

// ---------- Pomocnicze ----------

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const NAME_KEY = "wieczor-gier:imie";
const LOCAL_KEY = "bitwa:jeden-telefon";
const MAP_KEY = "bitwa:mapa";       // mapa wybrana do gry na jednym urządzeniu
const COUNT_KEY = "bitwa:ile-osob"; // i ile osób w nią gra
const TEAM_NAME = { a: "Pomarańczowi", b: "Zieloni", c: "Fioletowi", d: "Żółci" };
const SEND_EVERY = 600;       // jak często wysyłamy nowe sterowanie
const PING_EVERY = 1000;      // jak często dajemy znać, że tura trwa, gdy nic nie klikamy
const NOTICE_FOR = 4000;      // jak długo widać napis o rzuconym kodzie (przy kilku kodach dłużej)
const SKIP_AFTER = 40000;     // po takim czasie bez wieści można pominąć turę przeciwnika
const SKIP_AWAY = 12000;      // a po takim, gdy poprzednią też przespał
const SKIP_GHOST = 9000;      // tura ducha mija sama, gdy jego telefon śpi: po takim czasie
const SKIP_GHOST_AWAY = 2500; // albo po takim, gdy spał już poprzednio
const CALL_FOR = 1700;        // jak długo widać zawołanie spikera
const CALL_RUSH = 900;        // i jak długo, gdy czeka już następne

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const randomCode = () => [...randomBytes(4)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
const randomId = () => [...randomBytes(8)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomSeed = () => crypto.getRandomValues(new Int32Array(1))[0];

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
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Bez zapisu gra działa dalej.
  }
}

// ---------- Rozgrywka na tym urządzeniu ----------
// game: { mode: "local" | "online", code, me, room, view, outbox }
// outbox: wiadomości czatu, których nie ma jeszcze w stanie pokoju (chat.js)
// view: symulacja bieżącej tury i kamera (null przed bitwą)

let game = null;
let syncStatus = { role: "connecting", devices: 1 };

function closeGame() {
  game?.room?.leave();
  game = null;
}

// Jeden telefon: te same zasady pokoju, a ruch zawsze należy do drużyny, która ma turę.
function openLocal(fresh) {
  closeGame();
  const current = { mode: "local", code: null, me: null, view: null };
  game = current;
  let state = fresh ? null : readJson(localStorage, LOCAL_KEY);
  const old = state?.snapshot && !state.snapshot.winner;
  if (!old) state = emptyRoom();
  // W zapisie z poprzedniej wersji gry gracze mają jeszcze tamten numer zasad.
  for (const id of old ? Object.keys(state.players) : S.TEAMS.slice(0, localCount())) {
    state = reduce(state, { t: "join", player: { id, name: TEAM_NAME[id], v: RULES } });
  }
  if (!old) {
    state = reduce(state, { t: "map", by: "a", map: localMap() });
    state = reduce(state, { t: "new", by: "a", seed: randomSeed() });
  }
  current.room = {
    get state() {
      return state;
    },
    dispatch(action) {
      const next = reduce(state, action);
      if (next === state) return;
      state = next;
      writeJson(localStorage, LOCAL_KEY, state);
      if (game === current) update();
    },
    leave() {},
  };
  writeJson(localStorage, LOCAL_KEY, state);
}

function localMap() {
  const saved = readJson(localStorage, MAP_KEY);
  return isMap(saved) ? saved : "losowa";
}

function localCount() {
  const saved = readJson(localStorage, COUNT_KEY);
  return TOGETHER[saved] ? saved : 2;
}

function openOnline(code) {
  if (game?.mode === "online" && game.code === code) return;
  closeGame();
  const meKey = `bitwa-ja:${code}`;
  const stateKey = `bitwa:${code}`;
  const current = { mode: "online", code, me: readJson(sessionStorage, meKey) ?? readJson(localStorage, meKey), view: null, announced: false };
  current.outbox = createOutbox((message) => current.room.dispatch({ t: "chat", by: current.me.id, ...message }));
  game = current;
  syncStatus = { role: "connecting", devices: 1 };
  const saved = readJson(localStorage, stateKey);
  current.room = createSharedState({
    roomId: `bitwa-${code}`,
    initial: saved?.players ? saved : emptyRoom(),
    reduce,
    onChange: (state) => {
      if (game !== current || !current.room) return;
      if (state.snapshot) writeJson(localStorage, stateKey, state);
      ensureJoined();
      update();
    },
    onStatus: (status) => {
      if (game !== current) return;
      syncStatus = status;
      current.announced = false;
      if (!current.room) return;
      ensureJoined();
      update();
    },
  });
}

function saveMe(code, me) {
  writeJson(sessionStorage, `bitwa-ja:${code}`, me);
  writeJson(localStorage, `bitwa-ja:${code}`, me);
}

function ensureJoined() {
  if (game?.mode !== "online" || !game.room || !game.me || syncStatus.role === "connecting" || syncStatus.role === "locked") return;
  const listed = game.room.state.players[game.me.id];
  if (!listed && !canJoin(game.room.state)) return; // trwa partia albo jest komplet
  if (listed?.name === game.me.name) {
    // Gospodarz ze starszą wersją gry nie zapisze mojego numeru zasad, więc nie powtarzamy tego w kółko.
    if (!isOutdated(listed) || game.announced) return;
    game.announced = true;
  }
  game.room.dispatch({ t: "join", player: { ...game.me, v: RULES } });
}

// ---------- Czat ----------

function updateChat(chat) {
  // Najpierw powtórki, bo u gospodarza od razu zmieniają stan pokoju.
  if (["host", "client"].includes(syncStatus.role)) game.outbox.flush(game.room.state.chat ?? []);
  const seat = mySeat();
  chat.update({
    messages: game.room.state.chat ?? [],
    pending: game.outbox.waiting,
    canWrite: Boolean(seat),
    author: (message) => {
      const from = message ? message.seat : seat;
      return { name: message?.name ?? nameOf(from), color: TEAM_COLOR[from], mine: from === seat };
    },
  });
}

// ---------- Wybór mapy ----------

const mapName = (id) => MAP[id]?.name ?? "Losowa";

function mapPicker(selected) {
  const tile = (id) => `
    <button type="button" class="map" data-map="${id}" aria-pressed="${id === selected}">
      ${id === "losowa" ? '<span class="map-any" aria-hidden="true">?</span>' : `<img data-preview="${id}" alt="" width="240" height="120">`}
      <span>${mapName(id)}</span>
    </button>`;
  return `
    <div class="maps" role="group" aria-label="Mapa">
      <div class="map-list">${["losowa", ...MAPS.map((m) => m.id)].map(tile).join("")}</div>
      <p class="map-text">${mapText(selected)}</p>
    </div>`;
}

const mapText = (id) => MAP[id]?.text ?? "Za każdym razem inna.";

// Miniatury liczymy po jednej, żeby nie blokować ekranu.
async function paintPreviews(root) {
  for (const image of root.querySelectorAll("img[data-preview]")) {
    await new Promise((resolve) => setTimeout(resolve));
    image.src = mapPreview(image.dataset.preview);
  }
}

function pressedMap(root, id) {
  for (const button of root.querySelectorAll("[data-map]")) button.setAttribute("aria-pressed", String(button.dataset.map === id));
  root.querySelector(".map-text").textContent = mapText(id);
}

const mySeat = () => (game.mode === "local" ? game.room.state.snapshot?.team : game.room.state.players[game.me?.id]?.seat) ?? null;
const myId = () => (game.mode === "local" ? game.room.state.snapshot.team : game.me.id);

function nameOf(seat) {
  if (game.mode === "local") return TEAM_NAME[seat];
  return Object.values(game.room.state.players).find((p) => p.seat === seat)?.name ?? TEAM_NAME[seat];
}

// ---------- Ekran startowy ----------

const TOGETHER = { 2: "we dwoje", 3: "we troje", 4: "we czworo" };
const people = (n) => `${n} osoby`; // od 2 do 4

function renderStart() {
  document.title = START_TITLE;
  const local = readJson(localStorage, LOCAL_KEY);
  const inProgress = local?.snapshot && !local.snapshot.winner && local.snapshot.turnNo > 0;

  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Bitwa</h1>
      <p class="start-lede">Od dwóch do czterech drużyn żuków, siedem map i coraz więcej dziur. Na zmianę ruszacie się, celujecie i strzelacie, aż zostanie jedna drużyna.</p>

      <section class="mode" aria-labelledby="mode-phones">
        <h2 id="mode-phones" class="mode-title">Na kilku telefonach</h2>
        <p class="mode-text">Od dwóch do czterech osób. Jedna zakłada pokój, reszta wybiera go z listy. Najwygodniej grać z telefonem poziomo.</p>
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

      <section class="mode" aria-labelledby="mode-one">
        <h2 id="mode-one" class="mode-title">Na jednym urządzeniu</h2>
        <p class="mode-text">Podajecie sobie telefon albo siedzicie przy jednym komputerze.${inProgress ? " Liczba osób i mapa dotyczą nowej gry." : ""}</p>
        <div class="counts" role="group" aria-label="Ile osób gra">
          ${Object.keys(TOGETHER).map((n) => `<button type="button" class="count" data-count="${n}" aria-pressed="${Number(n) === localCount()}">${people(n)}</button>`).join("")}
        </div>
        ${mapPicker(localMap())}
        <div class="mode-actions">
          <a class="btn btn-big" id="local-start" href="#razem">${inProgress ? "Wróć do bitwy" : `Graj ${TOGETHER[localCount()]}`}</a>
          ${inProgress ? '<a class="btn-quiet" href="#razem-nowa">Nowa gra</a>' : ""}
        </div>
      </section>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Każda osoba ma swoją drużynę: we dwoje po cztery żuki, w trzy i cztery osoby po trzy. Żuk ma ${S.START_HP} punktów życia, a w turze steruje się jednym, po kolei.</li>
          <li>Masz ${S.TURN_SECONDS} sekund: chodź, skacz, wybierz broń, wyceluj i strzel. Po strzale zostają ${S.RETREAT_SECONDS} sekundy na ucieczkę.</li>
          <li>Wybuchy niszczą teren i odrzucają. Upadek z wysoka boli, a woda kończy grę żuka od razu. Jeśli oberwiesz we własnej turze, tracisz resztę ruchu.</li>
          <li>Zbieraj skrzynki: leczą albo dokładają broń, także taką, której nie ma na początku. Czerwone beczki wybuchają, zielone rozlewają kwas, a trampoliny wybijają w górę.</li>
          <li>Każde stracone życie napełnia pasek furii drużyny. Pełny daje Furię, czyli osiem wściekłych os naraz.</li>
          <li>Co kilka tur coś się dzieje: tornado, trzęsienie ziemi, deszcz min, mgła. Zapowiedź widać turę wcześniej, pod zegarem.</li>
          <li>Po ${S.suddenDeathTurn(2)} turach zaczyna się finał (we troje po ${S.suddenDeathTurn(3)}, we czworo po ${S.suddenDeathTurn(4)}), na każdej mapie inny. Wtedy podnosi się też woda.</li>
          <li>W trzy i cztery osoby ten, kto stracił wszystkie żuki, gra dalej jako duch. Raz na kolejkę zrzuca minę albo skrzynkę albo zmienia wiatr.</li>
          <li>Sterowanie: przyciski na ekranie albo klawiatura (strzałki, Enter skok, Backspace salto, spacja ogień, Q broń, 1–5 czas lontu, T czat). Dotknij mapy, żeby wycelować, przeciągnij, żeby się rozejrzeć.</li>
          <li>Na kilku telefonach możecie do siebie pisać. Czat otwiera dymek z prawej strony, a nowa wiadomość na chwilę pojawia się na mapie.</li>
        </ol>
        <details class="codes">
          <summary>Magiczne kody</summary>
          <p>Kod wpisujesz na początku swojej tury, zanim klikniesz „Do boju”. Działa dla wszystkich drużyn do końca partii, a wpisany drugi raz przestaje działać. Dwa ostatnie działają od razu, raz na turę.</p>
          <dl>${CODES.map((c) => `<div><dt>${c.name}</dt><dd>${c.text}</dd></div>`).join("")}</dl>
        </details>
      </section>
    </section>`;

  mountLobby(app.querySelector(".lobby-slot"), { game: "bitwa", newCode: randomCode, capacity: MAX_PLAYERS });
  const counts = app.querySelector(".counts");
  counts.addEventListener("click", (event) => {
    const count = Number(event.target.closest("[data-count]")?.dataset.count);
    if (!count) return;
    writeJson(localStorage, COUNT_KEY, count);
    for (const button of counts.children) button.setAttribute("aria-pressed", String(Number(button.dataset.count) === count));
    if (!inProgress) app.querySelector("#local-start").textContent = `Graj ${TOGETHER[count]}`;
  });
  const maps = app.querySelector(".maps");
  maps.addEventListener("click", (event) => {
    const id = event.target.closest("[data-map]")?.dataset.map;
    if (!id) return;
    writeJson(localStorage, MAP_KEY, id);
    pressedMap(maps, id);
  });
  paintPreviews(maps);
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

// ---------- Dołączanie i poczekalnia ----------

const statusMarkup = () =>
  `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${describeStatus(syncStatus)}</span></p>`;

let screenKey = "";

// Ekrany przed bitwą przerysowujemy tylko, gdy coś się zmieniło, żeby nie kasować wpisywanego imienia.
function show(key, html, bind) {
  document.body.classList.remove("is-playing");
  if (key !== screenKey) {
    screenKey = key;
    app.innerHTML = html;
    bind?.();
  }
  const status = app.querySelector(".sync-status");
  if (status) {
    status.dataset.role = syncStatus.role;
    status.querySelector(".sync-text").textContent = describeStatus(syncStatus);
  }
}

function renderJoin() {
  const names = Object.values(game.room.state.players).map((p) => p.name);
  document.title = `Dołącz do gry ${game.code} – Bitwa`;
  show(
    `join:${game.code}`,
    `<section class="join">
      <p class="share-code">Gra <span class="code">${game.code}</span></p>
      <h1 class="join-title">Dołącz do bitwy</h1>
      <p class="intro-line"></p>
      <form class="join-form" novalidate>
        <label class="field-label" for="player-name">Twoje imię</label>
        <div class="join-row">
          <input class="text-input" id="player-name" name="name" maxlength="20" autocomplete="nickname" value="${escape(readJson(localStorage, NAME_KEY) ?? "")}" placeholder="np. Ania">
          <button type="submit" class="btn">Dołącz</button>
        </div>
        <p class="form-error" id="join-form-error" role="alert"></p>
      </form>
      ${statusMarkup()}
    </section>`,
    () => {
      app.querySelector(".join-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const name = event.currentTarget.name.value.trim();
        if (!name) {
          app.querySelector("#join-form-error").textContent = "Wpisz imię, żeby inni wiedzieli, z kim grają.";
          return;
        }
        unlockSound();
        writeJson(localStorage, NAME_KEY, name);
        game.me = { id: randomId(), name };
        saveMe(game.code, game.me);
        ensureJoined();
        update();
      });
    },
  );
  // Osobno, bo ktoś może dołączyć w chwili, gdy ja wpisuję imię.
  setText(
    app.querySelector(".intro-line"),
    names.length ? `${names.length > 1 ? "Czekają" : "Czeka"} na ciebie: ${names.join(", ")}.` : "Na razie nikogo tu nie ma. Po dołączeniu podaj kod pozostałym.",
  );
}

// Komplet w poczekalni, a ja jestem piąty.
function renderFull() {
  document.title = `Gra ${game.code} – Bitwa`;
  show(
    `full:${game.code}`,
    `<section class="join">
      <p class="share-code">Gra <span class="code">${game.code}</span></p>
      <h1 class="join-title">Jest już komplet</h1>
      <p class="intro-line">W jednej bitwie mieszczą się ${people(MAX_PLAYERS)}. Gdy zaczną, zobaczysz ją tutaj, a jeśli ktoś zrezygnuje, będzie można dołączyć.</p>
      <a class="btn-quiet" href="#">Wróć do listy pokoi</a>
      ${statusMarkup()}
    </section>`,
  );
}

function squadMarkup() {
  const players = Object.entries(game.room.state.players);
  const rows = S.TEAMS.map((team) => {
    const player = players.find(([, p]) => p.seat === team);
    if (!player) return `<li class="is-free" style="--team:${TEAM_COLOR[team]}">Wolne miejsce</li>`;
    const [id, { name }] = player;
    const mine = id === game.me.id;
    return `<li style="--team:${TEAM_COLOR[team]}"><span class="squad-name">${escape(name)}${mine ? " <small>(ty)</small>" : ""}</span>${
      mine ? "" : `<button type="button" class="btn-quiet btn-small" data-remove="${escape(id)}" aria-label="Usuń z pokoju: ${escape(name)}">Usuń</button>`
    }</li>`;
  });
  return `<ol class="squad">${rows.join("")}</ol>`;
}

function waitNote() {
  const { players } = game.room.state;
  const count = Object.keys(players).length;
  if (count < 2) return "Potrzebne są co najmniej dwie osoby.";
  if (!canStart(game.room.state)) {
    const old = Object.values(players).filter(isOutdated).map((p) => p.name);
    return `Starszą wersję gry, tylko dla dwóch osób, ma jeszcze: ${escape(old.join(", "))}. Trzeba tam odświeżyć stronę.`;
  }
  const squads = `${TOGETHER[count]}, po ${S.bugsPerTeam(count)} żuki w drużynie.`;
  return `Zacząć może każdy. ${count < MAX_PLAYERS ? `Na razie gracie ${squads} Kto przyjdzie po starcie, będzie oglądać.` : `Gracie ${squads}`}`;
}

function renderWaiting() {
  const { players } = game.room.state;
  const ready = canStart(game.room.state);
  document.title = `Gra ${game.code} – Bitwa`;
  show(
    `wait:${game.code}:${JSON.stringify(players)}`,
    `<section class="join">
      <h1 class="join-title">Kto gra?</h1>
      ${squadMarkup()}
      <div class="mode-actions"><button type="button" class="btn btn-big" data-action="new" ${ready ? "" : "disabled"}>Zaczynamy</button></div>
      <p class="squad-note">${waitNote()}</p>
      <aside class="share">
        ${qrTile(game.code)}
        <div>
          <p class="share-code">Kod gry <span class="code">${game.code}</span></p>
          <p class="share-text">Pozostali otwierają Bitwę na swoich telefonach i wybierają pokój z listy albo wpisują kod.</p>
          ${statusMarkup()}
        </div>
        <div class="share-actions"><button type="button" class="btn-quiet" data-action="copy">Kopiuj link do gry</button></div>
        <p class="share-feedback" role="status" aria-live="polite"></p>
      </aside>
      <h2 class="mode-title">Mapa</h2>
      ${mapPicker(game.room.state.map ?? "losowa")}
    </section>`,
    () => {
      const maps = app.querySelector(".maps");
      paintPreviews(maps);
      maps.addEventListener("click", (event) => {
        const id = event.target.closest("[data-map]")?.dataset.map;
        if (id) game.room.dispatch({ t: "map", by: game.me.id, map: id });
      });
      app.querySelector('[data-action="new"]').addEventListener("click", () => {
        unlockSound();
        game.room.dispatch({ t: "new", by: game.me.id, seed: randomSeed() });
      });
      app.querySelector(".squad").addEventListener("click", (event) => {
        const id = event.target.closest("[data-remove]")?.dataset.remove;
        if (id) game.room.dispatch({ t: "remove", by: game.me.id, id });
      });
      app.querySelector('[data-action="copy"]').addEventListener("click", async () => {
        const url = `${location.origin}${location.pathname}#gra=${game.code}`;
        const feedback = app.querySelector(".share-feedback");
        try {
          await navigator.clipboard.writeText(url);
          feedback.textContent = "Skopiowano link do gry.";
        } catch {
          feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
        }
      });
    },
  );
  pressedMap(app, game.room.state.map ?? "losowa");
}

// ---------- Ekran bitwy ----------

const ARENA = `
  <section class="arena">
    <canvas aria-label="Pole bitwy"></canvas>
    <div class="hud">
      <div class="hud-side"></div>
      <div class="hud-middle"><span class="hud-time"></span><span class="hud-wind"></span><span class="hud-omens"><span class="hud-omen" hidden></span><span class="hud-omen is-next" hidden></span></span></div>
      <div class="hud-side"></div>
    </div>
    <p class="hud-message" role="status"></p>
    <p class="hud-call" role="status"></p>
    <div class="tools">
      <a class="round" href="#" aria-label="Wyjdź z bitwy">✕</a>
      <button type="button" class="round" data-tool="sound"></button>
      <button type="button" class="round" data-tool="zoom" aria-label="Cała mapa albo z bliska">⤢</button>
    </div>
    <div class="pad">
      <div class="pad-group pad-move">
        <button type="button" class="key is-arrow" data-key="aimUp" aria-label="Celuj wyżej">▲</button>
        <button type="button" class="key is-arrow" data-key="aimDown" aria-label="Celuj niżej">▼</button>
        <button type="button" class="key is-arrow" data-key="left" aria-label="W lewo">◀</button>
        <button type="button" class="key is-arrow" data-key="right" aria-label="W prawo">▶</button>
      </div>
      <div class="pad-group pad-act">
        <button type="button" class="key key-weapon" data-tool="weapons"></button>
        <button type="button" class="key" data-key="jump">Skok</button>
        <button type="button" class="key key-fire" data-key="fire">Ognia</button>
        <button type="button" class="key" data-key="flip">Salto</button>
      </div>
    </div>
    <div class="weapons" hidden></div>
    <div class="overlay" hidden></div>
  </section>`;

function createView() {
  app.innerHTML = ARENA;
  screenKey = "arena";
  document.body.classList.add("is-playing");
  const root = app.querySelector(".arena");
  const view = {
    root,
    canvas: root.querySelector("canvas"),
    match: -1,
    turnNo: -1,
    turn: null,
    terrain: null,
    effects: createEffects(),
    camera: { x: S.W / 2, y: S.H / 2, scale: 1, zoom: null, free: 0, overview: false },
    events: [],       // moje sterowanie w tej turze (gdy gram)
    applied: 0,       // ile z nich (albo cudzych) już weszło do symulacji
    started: false,
    sentAt: 0,
    sentTick: -1,
    ended: false,
    heardAt: performance.now(),
    heard: "",
    overlay: "",
    codesOpen: false, // pole na magiczny kod na początku tury
    codeNote: "",     // co zrobił ostatni kod
    notice: null,     // { text, until }: napis o kodzie, widoczny u wszystkich graczy
    calls: [],        // zawołania spikera, które czekają na swoją kolej: { text, say, sound, team }
    callSince: 0,     // od kiedy widać obecne
    skippedAt: 0,     // kiedy ostatnio pominęliśmy śpiącego ducha
    chat: game.mode === "online" ? mountChat({ root, tools: root.querySelector(".tools"), send: (text) => game.outbox.add(text), onMessage: () => play("message") }) : null,
  };
  bindArena(view);
  bindCodes(view);
  return view;
}

// Czy ten telefon prowadzi bieżącą turę.
function iPlay(view) {
  const state = game.room.state;
  return !state.snapshot.winner && view.turnNo === state.live.turnNo && mySeat() === state.snapshot.team;
}

// Paski życia drużyn, w kolejności tur, po połowie z każdej strony ekranu.
function buildHud(view, teams) {
  const half = Math.ceil(teams.length / 2);
  const boxes = (side) => side.map((team) => `<div class="hud-team" data-team="${team}"></div>`).join("");
  const [left, right] = view.root.querySelectorAll(".hud-side");
  left.innerHTML = boxes(teams.slice(0, half));
  right.innerHTML = boxes(teams.slice(half));
  view.root.classList.toggle("is-crowd", teams.length > 2);
}

// Ustawia symulację na początek tury `turnNo` ze stanu `snapshot`.
function loadTurn(view, snapshot, turnNo, match) {
  // Teren po poprzedniej turze jest już właściwy, więc nie budujemy go od nowa.
  const same = view.turn && view.match === match && view.turn.s.craters.length === snapshot.craters.length
    && view.turn.s.craters.every((c, i) => c.join() === snapshot.craters[i].join());
  view.turn = S.createTurn(snapshot, same ? view.turn.mask : undefined);
  if (!same) {
    view.terrain = createTerrain(view.turn.mask, snapshot.seed, snapshot.map);
    for (const bug of snapshot.bugs) if ((bug.beheaded || (bug.death && bug.death !== "spalony")) && !bug.drowned) view.terrain.pool([bug.x, bug.y + S.R, 18]);
  }
  if (view.match !== match) {
    buildHud(view, S.teamsOf(snapshot));
    view.effects = createEffects();
    view.calls = [];
  } else if (snapshot.winner) {
    announce(view, "wygrana");
  }
  view.match = match;
  view.turnNo = turnNo;
  view.events = [];
  view.applied = 0;
  view.started = false;
  view.ended = false;
  view.sentAt = 0;
  view.sentTick = -1;
  view.heardAt = performance.now();
  view.camera.free = 0;
  view.codesOpen = false;
  view.codeNote = "";
  view.root.querySelector(".weapons").hidden = true;
}

// Po zmianie stanu pokoju: nowa gra, dołączenie w trakcie albo przeskok o więcej niż jedną turę.
function syncView(view) {
  const { snapshot, live, last, match, chat = [] } = game.room.state;
  const behindOne = view.match === match && view.turnNo === live.turnNo - 1 && last?.turnNo === view.turnNo;
  if (view.match !== match || (view.turnNo !== live.turnNo && !behindOne)) {
    if (view.match !== match) view.turn = null;
    loadTurn(view, snapshot, live.turnNo, match);
  }
  // Wróciłem w środku swojej tury (odświeżona strona): odtwarzam to, co już zrobiłem.
  if (game.mode === "online" && view.turnNo === live.turnNo && !view.started && live.upTo > view.turn.tick && mySeat() === snapshot.team) {
    view.events = [...live.events];
    while (view.turn.tick < live.upTo && !view.turn.done) advanceTurn(view, view.events, false);
    view.started = true;
  }
  // Kto pisze na czacie, ten jest, nawet jeśli jeszcze się nie ruszył.
  const heard = `${live.turnNo}:${live.upTo}:${live.events.length}:${chat.findLast((m) => m.seat === snapshot.team)?.id}`;
  if (heard !== view.heard) {
    view.heard = heard;
    view.heardAt = performance.now();
  }
}

// Jeden krok symulacji: najpierw sterowanie przypisane do tego kroku.
function advanceTurn(view, events, loud = true) {
  applyInputs(view, events);
  S.step(view.turn);
  showFx(view, loud);
}

function applyInputs(view, events) {
  while (view.applied < events.length && events[view.applied][0] <= view.turn.tick) {
    const [, ...command] = events[view.applied++];
    S.input(view.turn, command);
  }
}

// Spiker: napis na środku, sygnał i głos. Zawołania idą po kolei, a gdy jest ich za dużo, przepadają najstarsze.
function announce(view, id, team) {
  const { text, say: spoken, sound } = CALLS[id];
  view.calls.push({ text: text.replace("{kto}", team ? nameOf(team) : ""), say: spoken ?? text, sound, team });
  if (view.calls.length > 3) view.calls.shift();
}

function showCalls(view, now) {
  const age = now - view.callSince;
  const el = view.root.querySelector(".hud-call");
  if (!view.calls.length) {
    if (age > CALL_FOR && el.textContent) el.textContent = "";
    return;
  }
  if (age < CALL_RUSH) return;
  const call = view.calls.shift();
  view.callSince = now;
  el.textContent = call.text;
  el.style.setProperty("--team", call.team ? TEAM_COLOR[call.team] : "var(--team-d)");
  // Animacja od nowa, także gdy poprzedni napis jeszcze wisi.
  el.classList.remove("is-new");
  void el.offsetWidth;
  el.classList.add("is-new");
  play(call.sound);
  if (!isMuted()) say(call.say);
}

function showFx(view, loud = true) {
  const turn = view.turn;
  const spells = []; // na inne telefony kilka kodów dociera naraz
  for (const fx of turn.fx) {
    if (fx.type === "boom" || fx.type === "dig" || fx.type === "build") view.terrain.update([fx.x, fx.y, fx.r]);
    if (fx.type === "pool") view.terrain.pool([fx.x, fx.y, fx.r]);
    if (!loud) continue;
    if (fx.type === "sound") play(fx.name, fx.r);
    else if (fx.type === "call") announce(view, fx.id, fx.team);
    else if (fx.type === "code") spells.push(codeText(fx.id, fx.on));
    else if (fx.type === "skull") {
      const now = performance.now();
      if (!(view.notice?.until > now)) view.notice = { text: "Spada skrzynka z czaszką!", until: now + NOTICE_FOR };
    }
    else addEffect(view.effects, fx, turn.s.map);
  }
  turn.fx.length = 0;
  if (spells.length) view.notice = { text: spells.join(" "), until: performance.now() + NOTICE_FOR * spells.length };
  if (turn.torch && turn.tick % 4 === 0) view.terrain.update([turn.s.bugs[turn.s.activeId].x, turn.s.bugs[turn.s.activeId].y, 30]);
}

// Moje kliknięcie w mojej turze: zapisuję z numerem kroku, symulacja weźmie je przy następnym.
function command(...parts) {
  const view = game?.view;
  if (!view || !iPlay(view) || view.turn.done) return;
  view.started = true;
  view.events.push([view.turn.tick, ...parts]);
}

const codeText = (id, on) => (on ? `${CODE[id].name}! ${CODE[id].text}` : `Kod ${CODE[id].name} przestaje działać.`);

// Magiczny kod wpisany przed ruszeniem czasu. Idzie razem ze sterowaniem tej tury, więc inne telefony
// policzą go tak samo. Zwraca, dlaczego nic się nie stało, albo pusty napis.
function castCode(view, text) {
  if (!iPlay(view) || view.started) return "";
  const code = findCode(text);
  if (!code) return "Nic się nie stało. Nie ma takiego kodu.";
  if (view.turn.cast.includes(code.id)) return `${code.name} działa raz na turę.`;
  view.events.push([view.turn.tick, "code", code.id]);
  applyInputs(view, view.events);
  view.codeNote = codeText(code.id, code.once || view.turn.s.codes.includes(code.id));
  showFx(view);
  return "";
}

function flush(view, now) {
  if (!view.started || view.ended || game.mode === "local") return;
  const live = game.room.state.live;
  const pending = view.events.length > live.events.length;
  if (view.turn.tick === view.sentTick || now - view.sentAt < (pending ? SEND_EVERY : PING_EVERY)) return;
  view.sentAt = now;
  view.sentTick = view.turn.tick;
  game.room.dispatch({
    t: "input",
    by: myId(),
    turnNo: view.turnNo,
    from: live.events.length,
    events: view.events.slice(live.events.length),
    upTo: view.turn.tick,
  });
}

function finishTurn(view, now) {
  // Powtarzamy, dopóki pokój nie potwierdzi (np. po zerwanym połączeniu).
  if (view.ended && now - view.sentAt < 3000) return;
  view.ended = true;
  view.sentAt = now;
  const snapshot = S.nextSnapshot(view.turn);
  const action = { t: "end", by: myId(), turnNo: view.turnNo, snapshot, events: view.events, upTo: view.turn.tick };
  if (game.mode === "local") {
    game.room.dispatch(action);
    loadTurn(view, snapshot, view.turnNo + 1, view.match);
    if (!snapshot.winner) play("turn");
  } else {
    game.room.dispatch(action);
  }
}

// Ile kroków symulacji zrobić w tej klatce.
function simulate(view, steps, now) {
  const state = game.room.state;
  if (view.turnNo === state.live.turnNo) {
    if (state.snapshot.winner) return;
    if (mySeat() === state.snapshot.team) {
      // Gram. Czas rusza dopiero po pierwszym dotknięciu, żeby nikt nie tracił tury z uśpionym telefonem.
      // Duch na swoim telefonie rusza od razu, żeby pozostali nie czekali na kogoś, kto już odpadł.
      if (!view.started && view.turn.ghost && game.mode === "online") view.started = true;
      if (!view.started) return;
      for (let i = 0; i < steps && !view.turn.done; i++) advanceTurn(view, view.events);
      if (view.turn.done) finishTurn(view, now);
      else flush(view, now);
    } else {
      replay(view, state.live, steps);
      skipGhost(view, now);
    }
  } else if (state.last?.turnNo === view.turnNo) {
    // Przeciwnik skończył turę: dooglądamy ją i przechodzimy do następnej.
    replay(view, state.last, steps);
    if (view.turn.done || view.turn.tick >= state.last.upTo) {
      loadTurn(view, state.snapshot, state.live.turnNo, state.match);
      if (!state.snapshot.winner && mySeat() === state.snapshot.team) play("turn");
    }
  }
}

// Śpiącego ducha pomijamy bez pytania. Gdy zrobi to kilka telefonów naraz, pokój przyjmie tylko pierwsze pominięcie.
function skipGhost(view, now) {
  const state = game.room.state;
  if (!view.turn.ghost || !mySeat() || now - view.skippedAt < 3000) return;
  if (now - view.heardAt < (state.away?.includes(state.snapshot.team) ? SKIP_GHOST_AWAY : SKIP_GHOST)) return;
  view.skippedAt = now;
  game.room.dispatch({ t: "skip", by: game.me.id, turnNo: view.turnNo });
}

function replay(view, log, steps) {
  // Mała zwłoka względem nadającego wygładza obraz; gdy jesteśmy daleko w tyle, przyspieszamy.
  const behind = log.upTo - view.turn.tick;
  const count = behind > 120 ? steps * 3 : steps;
  for (let i = 0; i < count && view.turn.tick < log.upTo && !view.turn.done; i++) advanceTurn(view, log.events);
}

// ---------- Kamera ----------

function moveCamera(view) {
  const { camera, canvas, turn } = view;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const fit = Math.min(width / S.W, height / S.H);
  const close = Math.min(1.8, Math.max(fit, Math.min(width / 620, height / 340)));
  const flying = turn.projectiles[turn.projectiles.length - 1] ?? turn.s.mines.find((m) => m.fuse);
  // Cięcie oglądamy z bardzo bliska, a gdy głowa odleci, kawałek dalej. Tak samo każdą inną śmierć.
  const prey = turn.cut ? turn.s.bugs[turn.cut.victim] : flying ? null : turn.s.bugs.find((b) => b.dying || b.sinking || b.slump);
  const closeUp = Math.max(close, !prey?.dead ? Math.min(5, height / 125, width / 110) : Math.min(4, height / 165, width / 150));
  const chase = Math.max(close, Math.min(2.6, height / 240, width / 230)); // bieg z piłą, walec i lot z harpunem
  const gory = turn.run || ["roller", "puddle"].includes(flying?.kind) || flying?.hooked?.length;
  const wide = Math.max(fit, close * 0.55); // wydarzenia i finał dzieją się na całej mapie
  const scale = prey ? closeUp : turn.omen ? wide : gory ? chase : camera.overview ? fit : (camera.zoom ?? close);
  camera.scale += (scale - camera.scale) * 0.15;

  let target;
  if (prey) {
    // Patrzymy między ciało a głowę, ale nie gonimy głowy, która spada z dachu.
    const head = prey.head ?? prey;
    const between = (from, to) => from + Math.max(-28, Math.min(28, (to - from) / 2));
    target = { x: between(prey.x, head.x), y: prey.sinking ? turn.s.water - 8 : between(prey.y, head.y) - 8 };
    camera.free = 0;
  } else if (turn.omen?.id === "tornado") target = { x: turn.omen.x, y: S.H / 2 };
  else if (turn.omen && !flying) target = { x: view.effects.bolts[0]?.x ?? camera.x, y: S.H / 2 };
  else if (camera.overview && !gory) target = { x: S.W / 2, y: S.H / 2 };
  else if (turn.ghost && !flying) target = turn.ghost;
  else if (flying) target = flying;
  else if (turn.plane) target = { x: turn.plane.goal, y: 300 };
  else if (camera.free > 0) camera.free -= 1;
  else if (turn.phase === "settle") target = turn.s.bugs.find((b) => !b.dead && b.moving);
  else target = turn.s.bugs[turn.s.activeId];
  if (flying || turn.plane) camera.free = 0;
  if (target) {
    camera.x += (target.x - camera.x) * 0.1;
    camera.y += (target.y - camera.y) * 0.1;
  }
  // Nie odjeżdżamy za mapę.
  const halfW = width / 2 / camera.scale;
  const halfH = height / 2 / camera.scale;
  const limit = (v, half, size) => (half * 2 >= size + 200 ? size / 2 : Math.max(half - 100, Math.min(size - half + 100, v)));
  camera.x = limit(camera.x, halfW, S.W);
  camera.y = limit(camera.y, halfH, S.H);
}

function toWorld(view, clientX, clientY) {
  const rect = view.canvas.getBoundingClientRect();
  return [
    (clientX - rect.left - rect.width / 2) / view.camera.scale + view.camera.x,
    (clientY - rect.top - rect.height / 2) / view.camera.scale + view.camera.y,
  ];
}

// Dotknięcie mapy: cel dla nalotu i teleportu, a dla pozostałych broni kierunek strzału.
function tapMap(view, clientX, clientY) {
  if (!iPlay(view)) return;
  const [x, y] = toWorld(view, clientX, clientY);
  if (view.turn.ghost) return command("target", Math.round(x), Math.round(y));
  const weapon = S.WEAPONS.find((w) => w.id === view.turn.weapon);
  if (weapon.target) return command("target", Math.round(x), Math.round(y));
  if (view.turn.rope) return;
  const bug = view.turn.s.bugs[view.turn.s.activeId];
  const dx = x - bug.x;
  const angle = (Math.atan2(bug.y - y, Math.abs(dx)) * 180) / Math.PI;
  command("aim", Math.round(angle), dx < 0 ? -1 : 1);
}

// ---------- Sterowanie ----------

const held = new Set();

function press(key) {
  if (held.has(key)) return;
  held.add(key);
  unlockSound();
  command("down", key);
}

function release(key) {
  if (!held.delete(key)) return;
  command("up", key);
}

const releaseAll = () => [...held].forEach(release);

function bindArena(view) {
  const root = view.root;

  for (const button of root.querySelectorAll("[data-key]")) {
    const key = button.dataset.key;
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      button.classList.add("is-held");
      press(key);
    });
    const up = () => {
      button.classList.remove("is-held");
      release(key);
    };
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
    button.addEventListener("lostpointercapture", up);
    button.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  const weapons = root.querySelector(".weapons");
  root.querySelector('[data-tool="weapons"]').addEventListener("click", () => toggleWeapons(view));
  weapons.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.weapon) {
      command("weapon", button.dataset.weapon);
      weapons.hidden = true;
    } else if (button.dataset.fuse) {
      command("fuse", Number(button.dataset.fuse));
      weapons.querySelectorAll("[data-fuse]").forEach((b) => b.setAttribute("aria-pressed", b === button));
    }
  });

  const sound = root.querySelector('[data-tool="sound"]');
  const paintSound = () => {
    sound.textContent = isMuted() ? "🔇" : "🔊";
    sound.setAttribute("aria-label", isMuted() ? "Włącz dźwięk" : "Wycisz");
  };
  sound.addEventListener("click", () => {
    if (toggleMuted()) hush();
    unlockSound();
    paintSound();
  });
  paintSound();
  root.querySelector('[data-tool="zoom"]').addEventListener("click", () => {
    view.camera.overview = !view.camera.overview;
  });

  // Mapa: dotknięcie celuje, przeciągnięcie przesuwa widok, dwa palce przybliżają.
  const pointers = new Map();
  let moved = 0;
  let pinch = 0;
  view.canvas.addEventListener("pointerdown", (event) => {
    unlockSound();
    view.canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    if (pointers.size === 1) moved = 0;
    pinch = 0;
    weapons.hidden = true;
    view.chat?.toggle(false);
  });
  view.canvas.addEventListener("pointermove", (event) => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    const dx = event.clientX - before[0];
    const dy = event.clientY - before[1];
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const spread = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomBy(view, spread / pinch);
      pinch = spread;
      moved = 100;
    } else if (moved > 10) {
      view.camera.overview = false;
      view.camera.x -= dx / view.camera.scale;
      view.camera.y -= dy / view.camera.scale;
      view.camera.free = 180;
    }
  });
  const lift = (event) => {
    if (!pointers.delete(event.pointerId)) return;
    if (event.type === "pointerup" && moved <= 10 && !pointers.size) tapMap(view, event.clientX, event.clientY);
  };
  view.canvas.addEventListener("pointerup", lift);
  view.canvas.addEventListener("pointercancel", lift);
  view.canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomBy(view, event.deltaY < 0 ? 1.1 : 1 / 1.1);
  }, { passive: false });

  root.querySelector(".overlay").addEventListener("click", (event) => {
    const map = event.target.closest("[data-map]")?.dataset.map;
    if (map) return game.room.dispatch({ t: "map", by: myId(), map });
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (!action) return;
    unlockSound();
    if (action === "start") {
      view.started = true;
    } else if (action === "rest") {
      command("weapon", "pas");
      command("down", "fire");
    } else if (action === "codes") {
      view.codesOpen = true;
      updateHud(view, performance.now());
      root.querySelector("#magic-code").focus();
    } else if (action === "skip") {
      game.room.dispatch({ t: "skip", by: game.me.id, turnNo: view.turnNo });
    } else if (action === "rematch") {
      game.room.dispatch({ t: "new", by: myId(), seed: randomSeed() });
    } else if (action === "lobby") {
      game.room.dispatch({ t: "lobby", by: myId() });
    }
  });
}

function bindCodes(view) {
  view.root.querySelector(".overlay").addEventListener("submit", (event) => {
    event.preventDefault();
    unlockSound();
    const field = event.target.elements.code;
    const problem = castCode(view, field.value);
    if (!problem) return; // okno przerysuje się samo
    event.target.nextElementSibling.textContent = problem;
    field.select();
  });
}

function zoomBy(view, factor) {
  view.camera.overview = false;
  view.camera.zoom = Math.max(0.25, Math.min(3, view.camera.scale * factor));
  view.camera.scale = view.camera.zoom;
}

function toggleWeapons(view) {
  const panel = view.root.querySelector(".weapons");
  if (!panel.hidden || !iPlay(view) || view.turn.phase !== "aim") {
    panel.hidden = true;
    return;
  }
  const { turn } = view;
  panel.classList.toggle("is-short", Boolean(turn.ghost));
  if (turn.ghost) {
    panel.innerHTML = `<div class="weapon-list">${hauntsOn(turn.s.map).map((h) => `<button type="button" class="weapon" data-weapon="${h.id}" aria-pressed="${h.id === turn.weapon}">${iconSvg(h.id)}${h.name}</button>`).join("")}</div>`;
    panel.hidden = false;
    return;
  }
  panel.innerHTML = `
    <div class="weapon-list">${S.WEAPONS.filter((w) => !w.fury || turn.s.fury).map((w) => {
      const left = S.ammoLeft(turn, w.id);
      const count = w.fury ? `${furyPercent(turn.s, turn.s.team)}%` : left < 0 ? "∞" : w.extra && !left && turn.s.gore ? iconSvg("czaszka") : left;
      return `<button type="button" class="weapon${w.fury ? " is-fury" : ""}" data-weapon="${w.id}" aria-pressed="${w.id === turn.weapon}" ${left === 0 ? "disabled" : ""}>${iconSvg(w.id)}${w.name}<small>${count}</small></button>`;
    }).join("")}</div>
    ${turn.s.gore ? `<p class="weapon-note">${iconSvg("czaszka")} Tylko ze skrzynki z czaszką. Często spada z nieba.</p>` : ""}
    <div class="fuses">Lont:${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="weapon" data-fuse="${n}" aria-pressed="${n === turn.fuse}">${n} s</button>`).join("")}</div>`;
  panel.hidden = false;
}

// ---------- Napisy na ekranie ----------

const furyPercent = (s, team) => Math.floor((100 * (s.fury?.[team] ?? 0)) / S.FURY_FULL);

const setText = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};

// Broń w łapkach albo to, co wybrał duch.
const heldWeapon = (turn) => (turn.ghost ? hauntsOn(turn.s.map) : S.WEAPONS).find((w) => w.id === turn.weapon);

function updateHud(view, now) {
  const { root, turn } = view;
  const state = game.room.state;
  const s = turn.s;
  const playing = iPlay(view);

  for (const el of root.querySelectorAll(".hud-team")) {
    const team = el.dataset.team;
    const squad = s.bugs.filter((b) => b.team === team);
    const hp = squad.reduce((sum, b) => sum + (b.dead ? 0 : b.hp), 0);
    const html = `<span style="color:${TEAM_COLOR[team]}">${escape(nameOf(team))}</span><div class="hud-bar"><i style="width:${Math.min(100, (100 * hp) / (squad.length * S.START_HP))}%;background:${TEAM_COLOR[team]}"></i></div>${s.fury ? `<div class="hud-fury" title="Furia"><i style="width:${furyPercent(s, team)}%"></i></div>` : ""}`;
    if (el.dataset.html !== html) el.innerHTML = el.dataset.html = html;
    el.classList.toggle("is-turn", team === s.team);
    el.classList.toggle("is-out", squad.every((b) => b.dead));
    el.classList.toggle("is-furious", furyPercent(s, team) >= 100);
  }

  const time = root.querySelector(".hud-time");
  const seconds = turn.phase === "settle" || turn.phase === "done" ? "–" : String(Math.ceil(turn.timer / S.TPS));
  setText(time, seconds);
  time.classList.toggle("is-low", turn.phase === "retreat" || (turn.phase === "aim" && turn.timer <= 10 * S.TPS));
  const arrows = s.wind === 0 ? "cisza" : (s.wind > 0 ? "▶" : "◀").repeat(Math.ceil(Math.abs(s.wind) / 3.5));
  setText(root.querySelector(".hud-wind"), `Wiatr ${arrows}`);
  // Co trwa i co będzie za turę.
  const omens = s.winner ? [] : [eventNow(s)?.short, eventNext(s) && `Za turę: ${eventNext(s).short}`];
  for (const [i, el] of root.querySelectorAll(".hud-omen").entries()) {
    setText(el, omens[i] || "");
    el.hidden = !omens[i];
  }
  root.dataset.omens = omens.filter(Boolean).length;
  showCalls(view, now);

  const weapon = heldWeapon(turn);
  const left = turn.ghost ? -1 : S.ammoLeft(turn, weapon.id);
  const current = root.querySelector('[data-tool="weapons"]');
  const currentHtml = `${iconSvg(weapon.id)}<span>${weapon.name}${left < 0 ? "" : ` (${left})`}${weapon.fuse ? ` · ${turn.fuse} s` : ""} ▾</span>`;
  if (current.dataset.html !== currentHtml) current.innerHTML = current.dataset.html = currentHtml;
  root.querySelector(".pad").classList.toggle("is-off", !playing);
  root.querySelector(".pad").classList.toggle("is-ghost", Boolean(turn.ghost));
  if (!playing || turn.phase !== "aim") root.querySelector(".weapons").hidden = true;

  let message = "";
  const bug = s.bugs[s.activeId];
  if (game.mode === "online" && !["host", "client"].includes(syncStatus.role)) message = describeStatus(syncStatus);
  else if (s.winner) message = "";
  else if (view.notice?.until > now && !turn.cut) message = view.notice.text; // sceny cięcia nie zasłaniamy
  else if (!playing) message = view.turnNo === state.live.turnNo ? `Ruch: ${nameOf(s.team)} (${turn.ghost ? "duch" : bug.name})` : "";
  else if (turn.ghost) message = view.started && turn.phase === "aim" ? weapon.hint : "";
  else if (turn.cut) message = "";
  else if (turn.run) message = "„Skok” działa.";
  else if (view.started && turn.phase === "aim") message = turn.shots === 1 ? "Jeszcze jeden strzał." : weapon.hint;
  else if (view.started && turn.projectiles.some((p) => p.kind === "ant")) message = "„Ognia” wysadza mrówkę.";
  else if (view.started && turn.phase === "retreat") message = "Uciekaj!";
  setText(root.querySelector(".hud-message"), message);

  if (view.chat) updateChat(view.chat);

  updateOverlay(view, now, playing);
}

function updateOverlay(view, now, playing) {
  const state = game.room.state;
  const s = view.turn.s;
  const overlay = view.root.querySelector(".overlay");
  let html = "";
  if (s.winner && view.turnNo === state.live.turnNo) {
    const title = s.winner === "remis" ? "Remis!" : `${game.mode === "local" ? "Wygrywają" : "Wygrywa"} ${escape(nameOf(s.winner))}!`;
    html = `<h2>${title}</h2><p>${s.winner === "remis" ? "Nie został ani jeden żuk." : `${TEAM_NAME[s.winner]} zostają na placu boju.`}</p>
      ${mySeat() ? mapPicker(state.map ?? "losowa") : '<p class="overlay-note">Dołączysz, gdy gracze wybiorą „Zmień skład”.</p>'}${outdatedNote()}
      <div class="mode-actions">${mySeat() ? '<button type="button" class="btn" data-action="rematch">Rewanż</button>' : ""}${
        mySeat() && game.mode === "online" ? '<button type="button" class="btn-quiet" data-action="lobby">Zmień skład</button>' : ""
      }<a class="btn-quiet" href="#">Menu</a></div>`;
  } else if (playing && !view.started && view.turn.ghost) {
    html = game.mode === "online" ? "" : `<h2 style="color:${TEAM_COLOR[s.team]}">${TEAM_NAME[s.team]} zza grobu</h2>
      <p>Nie macie już żuków, ale wasz duch może raz na kolejkę zrzucić minę albo skrzynkę albo zmienić wiatr.</p>
      <div class="mode-actions"><button type="button" class="btn btn-big" data-action="start">Strasz</button><button type="button" class="btn-quiet" data-action="rest">Pomiń</button></div>`;
  } else if (playing && !view.started) {
    const bug = s.bugs[s.activeId];
    html = `<h2 style="color:${TEAM_COLOR[s.team]}">${game.mode === "local" ? `${TEAM_NAME[s.team]}, wasza tura` : "Twoja tura"}</h2>
      <p>${s.turnNo < S.teamsOf(s).length && s.map ? `Mapa: ${mapName(s.map)}. ` : ""}Ruszasz żukiem ${bug.name}. Czas ruszy po dotknięciu.</p>
      ${forecastMarkup(s)}${s.turnNo < 2 ? outdatedNote() : ""}${codesMarkup(view)}
      <div class="mode-actions"><button type="button" class="btn btn-big" data-action="start">Do boju</button>${
        view.codesOpen || !codesWork() ? "" : '<button type="button" class="btn-quiet" data-action="codes">Magiczny kod</button>'
      }</div>`;
  } else if (!playing && mySeat() && view.turnNo === state.live.turnNo && now - view.heardAt > (state.away?.includes(s.team) ? SKIP_AWAY : SKIP_AFTER)) {
    html = `<p>${escape(nameOf(s.team))} nie daje znaku życia.</p>
      <div class="mode-actions"><button type="button" class="btn" data-action="skip">Pomiń tę turę</button></div>`;
  }
  if (html !== view.overlay) {
    view.overlay = html;
    overlay.innerHTML = html;
    overlay.hidden = !html;
    paintPreviews(overlay);
  }
}

// Co się dzieje w tej turze, co będzie w następnej i czy Furia jest gotowa.
function forecastMarkup(s) {
  const line = (label, event) => (event ? `<p class="overlay-note"><strong>${label}${event.name}.</strong> ${event.text}</p>` : "");
  const ready = furyPercent(s, s.team) >= 100 ? '<p class="overlay-note is-fury"><strong>Furia gotowa!</strong> Jest na początku listy broni.</p>' : "";
  return ready + line(s.finale ? "Finał: " : "Teraz: ", eventNow(s)) + line("Za turę: ", eventNext(s));
}

// Telefon ze starszą wersją gry nie zna kodów i policzyłby turę inaczej.
const codesWork = () => !Object.values(game.room.state.players).some(isOutdated);

function codesMarkup(view) {
  const { codes } = view.turn.s;
  const active = codes.length ? `<p class="overlay-note">Działa: <strong>${codes.map((id) => CODE[id]?.name).filter(Boolean).join(", ")}</strong></p>` : "";
  if (!view.codesOpen) return active;
  return `${active}
      <form class="code-form" novalidate>
        <label class="sr" for="magic-code">Magiczny kod</label>
        <input class="text-input" id="magic-code" name="code" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="Wpisz kod">
        <button type="submit" class="btn">Czaruj</button>
      </form>
      <p class="code-note" role="status">${view.codeNote}</p>`;
}

// Drugi telefon ma jeszcze poprzednią wersję strony z pamięci (patrz RULES w pokoj.js).
function outdatedNote() {
  if (game.mode === "local" || !mySeat()) return "";
  const other = Object.entries(game.room.state.players).find(([id, player]) => id !== game.me.id && isOutdated(player));
  if (!other) return "";
  return `<p class="overlay-note">${escape(other[1].name)} ma starszą wersję gry, dlatego nie działają nowe mapy, nowe bronie ani magiczne kody. Niech odświeży stronę, a w następnej partii już będą.</p>`;
}

// ---------- Pętla ----------

let previous = 0;
let debt = 0;

function frame(now) {
  requestAnimationFrame(frame);
  // Po uśpieniu karty nie nadrabiamy zaległości skokiem.
  debt = Math.min(debt + (now - (previous || now)), 250);
  previous = now;
  const steps = Math.floor(debt / (1000 / S.TPS));
  debt -= steps * (1000 / S.TPS);

  const view = game?.view;
  if (!view?.turn || !view.root.isConnected) return;
  simulate(view, steps, now);
  if (game?.view !== view) return;
  for (let i = 0; i < steps; i++) {
    stepEffects(view.effects, view.terrain);
    moveCamera(view);
  }
  const canvas = view.canvas;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const turn = view.turn;
  const aimable = !turn.ghost && heldWeapon(turn).aim && turn.phase === "aim" && !turn.rope && !turn.s.winner;
  draw(canvas.getContext("2d"), { turn, terrain: view.terrain, effects: view.effects, camera: view.camera, width, height, time: now, aiming: aimable });
  updateHud(view, now);
}

// ---------- Który ekran ----------

function update() {
  if (!game?.room) return;
  if (game.mode === "online" && syncStatus.role === "locked") {
    document.title = `Gra ${game.code} – Bitwa`;
    game.view = null;
    return show(`locked:${game.code}:${syncStatus.wrongPassword}`, passwordPrompt(game.code, syncStatus), () => bindPasswordPrompt(app, game.room));
  }
  const state = game.room.state;
  if (game.mode === "online") {
    // Trwającą partię widzi każdy, a do poczekalni wchodzi się z imieniem.
    if (!state.snapshot) {
      game.view = null;
      if (state.players[game.me?.id]) return renderWaiting();
      if (!canJoin(state)) return renderFull();
      if (game.me) return show(`joining:${game.code}`, `<section class="join"><p class="intro-line">Łączenie z grą ${game.code}…</p>${statusMarkup()}</section>`);
      return renderJoin();
    }
  }
  document.title = "Bitwa – Wieczór Gier";
  if (!game.view?.root.isConnected) game.view = createView();
  syncView(game.view);
}

function route() {
  const hash = location.hash.slice(1);
  window.scrollTo(0, 0);
  releaseAll();
  screenKey = "";
  if (hash === "razem" || hash === "razem-nowa") {
    openLocal(hash === "razem-nowa");
    if (hash === "razem-nowa") history.replaceState(null, "", "#razem");
  } else {
    const code = normalizeCode(new URLSearchParams(hash).get("gra"));
    if (code) openOnline(code);
    else closeGame();
  }
  if (!game) {
    document.body.classList.remove("is-playing");
    return renderStart();
  }
  game.view = null;
  ensureJoined();
  update();
}

const KEYS = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "aimUp",
  ArrowDown: "aimDown",
  Enter: "jump",
  Backspace: "flip",
  " ": "fire",
};

window.addEventListener("keydown", (event) => {
  const view = game?.view;
  if (!view?.root.isConnected || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest("input")) return; // pisanie na czacie
  if (event.target.closest("a, .overlay button, .chat button") && (event.key === "Enter" || event.key === " ")) return;
  const key = KEYS[event.key];
  if (key) {
    event.preventDefault();
    if (iPlay(view) && !view.turn.s.winner) view.started = true;
    if (!event.repeat) press(key);
  } else if (event.key === "q" || event.key === "Q") {
    toggleWeapons(view);
  } else if ((event.key === "t" || event.key === "T") && view.chat) {
    event.preventDefault(); // żeby litera nie wpadła do pola
    view.chat.toggle(true);
  } else if (event.key >= "1" && event.key <= "5") {
    command("fuse", Number(event.key));
  }
});
window.addEventListener("keyup", (event) => {
  const key = KEYS[event.key];
  if (key) release(key);
});
window.addEventListener("blur", releaseAll);
listenForTouch(primeVoice);
// Klawisz trzymany w chwili otwarcia czatu nie może zostać wciśnięty na stałe.
window.addEventListener("focusin", (event) => event.target.closest("input") && releaseAll());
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
requestAnimationFrame(frame);
