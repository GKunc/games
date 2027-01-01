// „Na szczyt”: quiz imprezowy z jednym ekranem i telefonami graczy.
//
// Ten plik trzyma połączenie, zegar i role. Zasady są w zasady.js, treść wyzwań w tresc.js,
// widoki w ekran.js i telefon.js, przeszkody w zagrywki.js, a wyzwania w zadania.js.

import * as Z from "./zasady.js";
import { KATEGORIE } from "../quiz/pytania.js";
import { escape } from "./wspolne.js";
import { screenView } from "./ekran.js";
import { phoneView } from "./telefon.js";
import { MUSIC } from "./muzyka.js";
import { qrSvg } from "../../assets/js/qr.js";
import { createSharedState, describeStatus } from "../../assets/js/sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt } from "../../assets/js/lobby.js";

const GAME = "na-szczyt";
const TITLE = "Na szczyt";

// Serwer nie mówi, które urządzenie się rozłączyło, więc ekran co chwilę daje gospodarzowi znak.
// Znak nie zmienia stanu, więc nie jest rozsyłany do telefonów.
const PULSE_EVERY = 2500;
const PULSE_LATE = 5000;  // tyle ciszy wstrzymuje koniec etapu
const PULSE_LOST = 7000;  // po tylu gra uznaje, że ekran zniknął
const RESEND_EVERY = 2500;

// ---------- Kod gry i zapis w przeglądarce ----------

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

const stateKey = (code) => `${GAME}:${code}`;
const meKey = (code) => `${GAME}-ja:${code}`;
const NAME_KEY = "wieczor-gier:imie";
const USED_KEY = `${GAME}-zadane`; // co już było na tym urządzeniu, także w innych pokojach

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
  const fresh = Z.emptyState(readJson(localStorage, USED_KEY) ?? {});
  const saved = readJson(localStorage, stateKey(code));
  return saved?.players ? { ...fresh, ...saved } : fresh;
}

const loadMe = (code) => readJson(sessionStorage, meKey(code)) ?? readJson(localStorage, meKey(code));

function setMe(me) {
  session.me = me;
  writeJson(sessionStorage, meKey(session.code), me);
  writeJson(localStorage, meKey(session.code), me);
}

// ---------- Ekran, który nie gaśnie ----------

let wakeLock = null;
async function keepAwake() {
  if (!session?.me || document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
  if (wakeLock && !wakeLock.released) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch {
    wakeLock = null; // np. oszczędzanie baterii
  }
}
document.addEventListener("visibilitychange", keepAwake);
document.addEventListener("click", keepAwake);

// ---------- Połączenie ----------

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
const epoch = randomId(); // odróżnia zegar tego urządzenia od zegarów innych gospodarzy

let session = null; // { code, room, me, naming, notice, acted, … }
let syncStatus = { role: "connecting", devices: 1 };

const online = () => syncStatus.role === "host" || syncStatus.role === "client";
const isHost = () => syncStatus.role === "host";
const isScreen = () => session.me?.role === "screen";
const current = () => session.room.state;

function send(action) {
  if (online()) session.room.dispatch({ s: current().stage, ...action, by: session.me?.id });
}

// Ruch w etapie: widać go od razu, a dopóki gospodarz go nie potwierdzi, telefon go ponawia.
function act(action) {
  session.acted = { ...action, s: current().stage, at: Date.now() };
  send(action);
  render();
}
const pending = () => (session.acted?.s === current().stage ? session.acted : null);

// Stan zmienia tylko Z.reduce. Gospodarz dodatkowo pamięta, kiedy ostatnio odezwał się ekran.
let screenSeen = 0;
function reduce(state, action) {
  if (action?.by && action.by === state.screen?.id) screenSeen = Date.now();
  if (action?.t === "puls") {
    return state.screen?.id === action.by && state.screen.gone ? Z.reduce(state, { t: "ekran", by: action.by }) : state;
  }
  return Z.reduce(state, action);
}

// Różnica między tym zegarem a zegarem gospodarza. Każdy stan niesie chwilę wysłania, więc
// najmniejsza zauważona różnica to przesunięcie zegarów i najkrótsza droga przez sieć.
const clock = { epoch: "", offset: null };
function syncClock(state) {
  if (state.epoch !== clock.epoch) {
    clock.epoch = state.epoch;
    clock.offset = null;
  }
  const sample = Date.now() - state.now;
  clock.offset = state.epoch === epoch ? 0 : clock.offset === null ? sample : Math.min(clock.offset, sample);
}
const timeLeft = (state) => Z.remaining(state.clock, Date.now() - (clock.offset ?? 0));

function openSession(code) {
  if (session?.code === code) return;
  closeSession();
  const mine = { code, room: null, me: loadMe(code), acted: null, asked: 0, pulsed: 0, claimed: 0 };
  session = mine;
  syncStatus = { role: "connecting", devices: 1 };
  clock.offset = null;

  mine.room = createSharedState({
    roomId: `${GAME}-${code}`,
    initial: loadState(code),
    reduce,
    onChange: (state) => {
      if (session !== mine) return;
      writeJson(localStorage, stateKey(code), state);
      writeJson(localStorage, USED_KEY, state.used);
      syncClock(state);
      syncMe();
      render();
    },
    onStatus: (status) => {
      if (session !== mine) return;
      const before = syncStatus.role;
      syncStatus = status;
      if (!mine.room) return;
      if (status.role !== before) {
        if (status.role === "host") {
          screenSeen = Date.now();
          const state = current();
          mine.room.dispatch({ t: "gospodarz", epoch, left: state.clock && clock.offset !== null ? timeLeft(state) : null });
        }
        if (status.role === "client") send({ t: "hej" });
      }
      syncMe();
      render();
    },
  });
}

function closeSession() {
  if (!session) return;
  unmount();
  MUSIC.stop();
  if (isScreen()) send({ t: "ekran-koniec" });
  session.room.leave();
  session = null;
}

// Dopisuje to urządzenie do pokoju, gdy wspólny stan go nie zna, albo zabiera mu rolę.
function syncMe() {
  const { me } = session;
  if (!me?.id || !online()) return;
  const state = current();
  const again = Date.now() - session.claimed > 1500;
  if (isScreen()) {
    if (state.screen?.id === me.id && !state.screen.gone) return;
    if (Z.hasScreen(state)) {
      setMe(null);
      session.notice = "Ten pokój ma już ekran na innym urządzeniu.";
    } else if (again) {
      session.claimed = Date.now();
      send({ t: "ekran" });
    }
    return;
  }
  const known = state.players[me.id];
  if (known) {
    if (known.name !== me.name && again) {
      session.claimed = Date.now();
      send({ t: "join", name: me.name });
    }
    return;
  }
  if (state.out.includes(me.id)) {
    setMe(null);
    session.notice = "Ktoś usunął cię z wyprawy. Możesz dołączyć jeszcze raz.";
  } else if (Object.keys(state.players).length >= Z.MAX_PLAYERS) {
    setMe(null);
    session.notice = `Na wyprawie jest już ${Z.MAX_PLAYERS} osób.`;
  } else if (Object.values(state.players).some((p) => same(p.name, me.name))) {
    setMe(null);
    session.notice = "Ktoś w tej grze ma już takie imię.";
  } else if (again) {
    session.claimed = Date.now();
    send({ t: "join", name: me.name });
  }
}
const same = (a, b) => a.toLocaleLowerCase("pl") === b.toLocaleLowerCase("pl");

// ---------- Zegar ----------

let lastBeat = Date.now();
function beat() {
  const now = Date.now();
  const gap = now - lastBeat;
  lastBeat = now;
  if (!session?.room) return;
  const state = current();

  if (online()) {
    if (isScreen() && now - session.pulsed > PULSE_EVERY) {
      session.pulsed = now;
      send({ t: "puls" });
    }
    if (isHost()) {
      // To urządzenie samo spało: cisza ekranu nic nie znaczy.
      if (gap > 2000) screenSeen = now;
      const silence = now - screenSeen;
      if (Z.hasScreen(state) && silence > PULSE_LOST) send({ t: "brak-ekranu", lost: silence });
      else if (Z.isDue(state, now) && silence < PULSE_LATE) send({ t: "czas" });
    } else if (Z.isRunning(state) && !Z.isPaused(state)) {
      // Gospodarz milczy: przypominamy mu o końcu etapu, najpierw ekran, potem telefony.
      if (timeLeft(state) < (isScreen() ? -3000 : -6000) && now - session.asked > 3000) {
        session.asked = now;
        send({ t: "czas" });
      }
    }
    const waiting = pending();
    if (waiting && now - waiting.at > RESEND_EVERY && !Z.isPaused(state) && Z.waitingFor(state)?.includes(session.me?.id)) {
      const { at, ...action } = waiting;
      session.acted = { ...waiting, at: now };
      send(action);
    }
    if (session.me && now - session.claimed > 3000) syncMe();
  }

  // U gospodarza powyższe ruchy mogły już zmienić etap, więc czas liczymy z nowego stanu.
  if (session) showTime(current());
}

function showTime(state) {
  const running = state.clock;
  if (!running) return;
  const left = timeLeft(state);
  // W pytaniu pasek pokazuje czas na odpowiedź, a podczas czytania stoi pełny.
  const total = state.phase === "question" ? Z.ANSWER_TIME : running.total;
  const shown = Math.max(0, Math.min(total, left));
  const fill = app.querySelector(".timer-fill");
  if (fill) {
    fill.style.transform = `scaleX(${shown / total})`;
    const text = String(Math.ceil(shown / 1000));
    const num = app.querySelector(".timer-num");
    if (num.textContent !== text) num.textContent = text;
    app.querySelector(".timer").classList.toggle("is-low", shown <= 5000);
  }
  if (Z.isPaused(state)) return;
  mounted?.tick?.(left);
  if (isScreen() && (state.phase === "question" || state.phase === "challenge")) MUSIC.tick(Math.ceil(left / 1000));
}
setInterval(beat, 100);

// ---------- Rysowanie ----------

let shown = null;   // klucz widoku na stronie
let mounted = null; // to, co zwróciło bind: { tick?, destroy? }

function unmount() {
  mounted?.destroy?.();
  mounted = null;
  shown = null;
}

function show(view) {
  if (view.key !== shown) {
    const focused = document.activeElement?.id;
    unmount();
    app.innerHTML = view.html;
    shown = view.key;
    mounted = view.bind?.(app) ?? null;
    if (focused) document.getElementById(focused)?.focus();
    if (!view.keepScroll) window.scrollTo(0, 0);
  }
  view.update?.(app);
}

const statusText = () =>
  syncStatus.role === "offline" ? "Brak połączenia. Próbuję połączyć się ponownie." : describeStatus(syncStatus);
const statusMarkup = () =>
  `<p class="sync-status" data-role="${syncStatus.role}"><span class="sync-dot" aria-hidden="true"></span><span class="sync-text">${statusText()}</span></p>`;

function render() {
  if (!session?.room) return;
  const { code, me } = session;
  const state = current();
  document.title = `${TITLE} ${code} – Wieczór Gier`;
  const screen = isScreen();
  const inGame = Boolean(me) && !session.naming && syncStatus.role !== "locked" && (screen ? state.screen?.id === me.id : Boolean(state.players[me.id]));
  document.body.classList.toggle("is-tv", inGame && screen);
  document.body.classList.toggle("is-phone", inGame && !screen);
  showOverlay(inGame && !screen);
  if (!inGame || !screen) MUSIC.stop();

  if (syncStatus.role === "locked") {
    show({
      key: `locked:${syncStatus.wrongPassword}`,
      html: passwordPrompt(code, syncStatus),
      bind: () => void bindPasswordPrompt(app, session.room),
    });
  } else if (!me || session.naming) {
    show(joinView(state));
  } else if (!inGame) {
    show({
      key: "entering",
      html: `<section class="join"><h1 class="join-title">Wchodzimy do pokoju…</h1>${statusMarkup()}<button type="button" class="btn-quiet" data-role-reset>Zmień rolę</button></section>`,
      update: showStatus,
    });
  } else if (screen) {
    show(screenView(state, { code, link: roomLink() }));
    MUSIC.follow(state);
    showMusicButton();
  } else {
    show(phoneView(state, { code, id: me.id, act, send, acted: pending() }));
  }
}

function showMusicButton() {
  const button = app.querySelector("[data-music]");
  if (button && button.textContent !== MUSIC.label) button.textContent = MUSIC.label;
}
MUSIC.onChange = showMusicButton;

function showStatus(root = app) {
  const el = root.querySelector(".sync-status");
  if (!el) return;
  el.dataset.role = syncStatus.role;
  el.querySelector(".sync-text").textContent = statusText();
}

// Nakładka na telefonie: gra stoi, bo nie ma ekranu, albo telefon nie ma połączenia.
const overlay = document.createElement("div");
overlay.className = "overlay";
overlay.hidden = true;
document.body.append(overlay);

function showOverlay(allowed) {
  const lost = allowed && Z.isPaused(current());
  const alone = allowed && !lost && !online();
  overlay.hidden = !lost && !alone;
  overlay.classList.toggle("is-thin", alone);
  app.inert = lost;
  const kind = lost ? "lost" : alone ? "alone" : "";
  if (overlay.dataset.kind === kind && kind !== "alone") return;
  overlay.dataset.kind = kind;
  overlay.innerHTML = lost
    ? `<div class="overlay-box" role="alert"><h1>Gra czeka na ekran</h1>
        <p>Zegar stoi. Włącz ekran ponownie albo otwórz ten pokój na innym urządzeniu i wybierz „Jestem ekranem”.</p>
        <p>Kod pokoju <span class="code">${session.code}</span></p>
        <button type="button" class="btn-quiet" data-become-screen>Zrób ekran z tego telefonu</button></div>`
    : alone
      ? `<p role="status">${escape(statusText())}</p>`
      : "";
}

// ---------- Wejście do pokoju: wybór roli ----------

function joinView(state) {
  const { code, me } = session;
  const names = Object.values(state.players).map((p) => p.name);
  const taken = Z.hasScreen(state) && state.screen.id !== me?.id;
  const savedName = (isScreen() ? null : me?.name) ?? readJson(localStorage, NAME_KEY) ?? "";
  return {
    key: `join:${session.notice ?? ""}:${Boolean(me)}`,
    html: `
      <section class="join">
        <p class="share-code">Gra <span class="code">${code}</span></p>
        <h1 class="join-title">Co robi to urządzenie?</h1>
        ${session.notice ? `<p class="join-notice" role="alert">${escape(session.notice)}</p>` : ""}
        <div class="roles">
          <form class="role join-form" novalidate>
            <h2>Gram</h2>
            <p>Telefon z odpowiedziami i zagrywkami.</p>
            <label class="field-label" for="player-name">Twoje imię</label>
            <input class="text-input" id="player-name" name="name" maxlength="16" autocomplete="nickname" value="${escape(savedName)}" placeholder="np. Ania" aria-describedby="join-form-error">
            <p class="form-error" id="join-form-error" role="alert"></p>
            <button type="submit" class="btn">Gram</button>
          </form>
          <div class="role">
            <h2>Jestem ekranem</h2>
            <p>Telewizor albo laptop, który widzą wszyscy. Pokazuje pytania i wyniki, sam nie gra.</p>
            <p class="role-note"></p>
            <button type="button" class="btn" data-be-screen>Jestem ekranem</button>
          </div>
        </div>
        <p class="join-who"></p>
        ${me ? '<button type="button" class="btn-quiet" data-back>Wróć do gry</button>' : ""}
        ${statusMarkup()}
      </section>`,
    bind(root) {
      const form = root.querySelector(".join-form");
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const name = Z.cleanText(form.name.value, 16);
        const mine = isScreen() ? null : session.me;
        const others = Object.entries(current().players).filter(([id]) => id !== mine?.id);
        const error = !name
          ? "Wpisz imię, żeby inni wiedzieli, kto gra."
          : others.some(([, p]) => same(p.name, name))
            ? "Ktoś w tej grze ma już takie imię. Dodaj inicjał albo wpisz przezwisko."
            : others.length >= Z.MAX_PLAYERS
              ? `Na wyprawie jest już ${Z.MAX_PLAYERS} osób. Możesz popatrzeć na ekran.`
              : "";
        if (error) {
          root.querySelector("#join-form-error").textContent = error;
          form.name.focus();
          return;
        }
        if (isScreen()) send({ t: "ekran-koniec", forget: true });
        writeJson(localStorage, NAME_KEY, name);
        enterAs({ id: mine?.id ?? randomId(), name });
      });
    },
    update(root) {
      root.querySelector("[data-be-screen]").disabled = taken;
      root.querySelector(".role-note").textContent = taken ? "Ekran już jest w tym pokoju." : "";
      root.querySelector(".join-who").textContent = names.length ? `Na wyprawie: ${names.join(", ")}.` : "Na razie nikt nie dołączył.";
      showStatus(root);
    },
  };
}

function enterAs(me) {
  session.naming = false;
  session.notice = null;
  session.claimed = 0;
  setMe(me);
  syncMe();
  keepAwake();
  render();
}

function becomeScreen() {
  if (isScreen()) {
    session.naming = false;
    return render();
  }
  MUSIC.unlock(); // póki trwa kliknięcie, bo ekranu może już nikt nie dotknąć
  if (session.me?.id) send({ t: "leave" });
  enterAs({ id: randomId(), role: "screen" });
}

// ---------- Menu ----------

const menu = document.createElement("dialog");
menu.className = "menu";
document.body.append(menu);

function openMenu() {
  const state = current();
  const others = Object.entries(state.players).filter(([id]) => id !== session.me.id);
  const screen = isScreen();
  menu.innerHTML = `
    <h2>Menu</h2>
    <p>Kod pokoju <span class="code">${session.code}</span></p>
    <div class="menu-qr">${qrSvg(roomLink(), "Kod QR z linkiem do pokoju")}<p>Kto chce dołączyć, skanuje ten kod aparatem telefonu.</p></div>
    ${statusMarkup()}
    <div class="menu-actions">
      ${screen && document.fullscreenEnabled ? `<button type="button" class="btn-quiet" data-full>${document.fullscreenElement ? "Zamknij pełny ekran" : "Pełny ekran"}</button>` : ""}
      <button type="button" class="btn-quiet" data-copy>Kopiuj link do gry</button>
      <button type="button" class="btn-quiet" data-role-change>${screen ? "Zmień rolę" : "Zmień imię albo rolę"}</button>
      ${screen ? "" : '<button type="button" class="btn-quiet" data-leave>Wyjdź z gry</button>'}
      ${state.phase !== "lobby" ? '<button type="button" class="btn-quiet" data-stop>Zakończ partię</button>' : ""}
    </div>
    <p class="share-feedback" role="status" aria-live="polite"></p>
    ${others.length ? `<h3>Ktoś zniknął na dobre?</h3><div class="menu-actions">${others.map(([id, p]) => `<button type="button" class="btn-quiet btn-small" data-kick="${escape(id)}">Usuń: ${escape(p.name)}</button>`).join("")}</div>` : ""}
    <p class="menu-source">Pytania ABCD pochodzą z Quizu na tej stronie. Część powstała na podstawie baz <a href="https://huggingface.co/datasets/ipipan/polqa" target="_blank" rel="noopener">PolQA</a> i <a href="https://opentdb.com" target="_blank" rel="noopener">Open Trivia DB</a> i jest na licencji <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pl" target="_blank" rel="noopener">CC BY-SA 4.0</a>.</p>
    <button type="button" class="btn" data-close>Wróć do gry</button>`;
  menu.showModal();
}

const roomLink = () => `${location.origin}${location.pathname}#gra=${session.code}`;

async function copyLink(root) {
  const url = roomLink();
  const feedback = root.querySelector(".share-feedback");
  try {
    await navigator.clipboard.writeText(url);
    feedback.textContent = "Skopiowano link do gry.";
  } catch {
    feedback.textContent = `Skopiuj ten link ręcznie: ${url}`;
  }
}

menu.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button || !session) return;
  const { dataset } = button;
  if ("copy" in dataset) return copyLink(menu);
  if ("full" in dataset) {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    else await document.documentElement.requestFullscreen().catch(() => {});
  }
  if ("leave" in dataset) {
    if (!confirm("Wychodzisz z gry. Wynik wróci, jeśli dołączysz jeszcze raz pod tym samym imieniem.")) return;
    send({ t: "leave" });
    setMe(null);
  }
  if ("stop" in dataset) {
    if (!confirm("Zakończyć partię dla wszystkich i wrócić do bazy?")) return;
    send({ t: "koniec" });
  }
  if ("roleChange" in dataset) session.naming = true;
  if (dataset.kick) send({ t: "kick", id: dataset.kick });
  menu.close();
  render();
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  // Każde dotknięcie ekranu odblokowuje dźwięk; przycisk muzyki robi to sam.
  if (session?.me && isScreen() && !(button && "music" in button.dataset)) MUSIC.unlock();
  if (!button || !session || menu.contains(button)) return;
  const { dataset } = button;
  if ("music" in dataset) MUSIC.toggle();
  if ("menu" in dataset) openMenu();
  if ("copy" in dataset) copyLink(app);
  if ("start" in dataset) send({ t: "start" });
  if ("beScreen" in dataset) becomeScreen();
  if ("becomeScreen" in dataset && confirm("To urządzenie przestanie grać i zostanie ekranem. Na pewno?")) becomeScreen();
  if ("back" in dataset) {
    session.naming = false;
    render();
  }
  if ("roleReset" in dataset) {
    setMe(null);
    render();
  }
});

// Po blokadzie ekranu albo wyjściu do innej aplikacji dźwięk sam nie wraca.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && session?.me && isScreen()) MUSIC.unlock();
});

// ---------- Ekran startowy ----------

function renderStart() {
  document.title = START_TITLE;
  document.body.classList.remove("is-tv", "is-phone");
  overlay.hidden = true;
  app.inert = false;
  unmount();
  const total = KATEGORIE.reduce((sum, k) => sum + k.pytania.length, 0);
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Na szczyt</h1>
      <p class="start-lede">Quiz na jeden telewizor i 2–8 telefonów. Odpowiadajcie szybko, utrudniajcie sobie drogę i zdobądźcie górę przed innymi.</p>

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
          <li>Załóżcie pokój i otwórzcie go na telewizorze albo laptopie jako ekran. Ekran pokazuje pytania i wyniki, ale nie gra. Pozostali dołączają na telefonach, najszybciej skanując z ekranu kod QR. Z ekranu gra też muzyka, którą można wyciszyć.</li>
          <li>Przed każdym pytaniem głosujecie na jedną z czterech kategorii, a potem wybieracie zagrywkę i osobę, której ma utrudnić odpowiedź.</li>
          <li>Pytanie jest na ekranie, odpowiedzi na telefonach. Dobra odpowiedź daje od ${Z.MIN_POINTS} do ${Z.MAX_POINTS} punktów: im szybciej, tym więcej.</li>
          <li>Dwa razy w partii czeka was wyzwanie na czas: Pary, Sortowanie, Uzupełnianie luk albo Co nie pasuje.</li>
          <li>Na koniec wspinaczka. Kto ma najwięcej punktów, zaczyna na ${Z.START_STEP}. stopniu z ${Z.SUMMIT}. Najszybsza dobra odpowiedź to 4 stopnie w górę. Wygrywa pierwsza osoba na szczycie.</li>
        </ol>
        <h3>Zagrywki</h3>
        <ul>${Object.values(Z.TRICKS).map((t) => `<li><strong>${t.name}.</strong> ${t.text}</li>`).join("")}</ul>
        <p class="rules-note">Partia trwa około 15 minut. Pytania ABCD (${total}) są te same co w Quizie. Część powstała na podstawie baz <a href="https://huggingface.co/datasets/ipipan/polqa">PolQA</a> (P. Rybak, P. Przybyła, M. Ogrodniczuk) i <a href="https://opentdb.com">Open Trivia DB</a>. Zostały przerobione i są na licencji <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pl">CC BY-SA 4.0</a>.</p>
      </section>
    </section>`;

  mountLobby(app.querySelector(".lobby-slot"), { game: GAME, newCode: randomCode });

  const form = app.querySelector(".join-code");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = normalizeCode(form.code.value);
    if (!code) {
      app.querySelector("#join-error").textContent = "Kod ma 4 znaki, na przykład K7Q2. Pokazuje go ekran i każdy telefon w grze.";
      form.code.focus();
      return;
    }
    location.hash = `gra=${code}`;
  });
}

function route() {
  const code = normalizeCode(new URLSearchParams(location.hash.slice(1)).get("gra"));
  if (menu.open) menu.close();
  if (code) {
    openSession(code);
    render();
  } else {
    closeSession();
    renderStart();
  }
  window.scrollTo(0, 0);
}

window.addEventListener("pagehide", closeSession);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) route();
});
window.addEventListener("hashchange", route);
route();
