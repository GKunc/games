// Wspólna obsługa gier, w które gra się w pokoju (każdy na swoim telefonie) albo samemu na jednym
// urządzeniu: ekran startowy z listą pokoi, dołączanie, stan połączenia, udostępnianie, zapis.
// Korzystają z niej Literówka, Plątanina i Rębajły. Styl: assets/css/room-game.css.
//
//   const table = createRoomGame({
//     slug: "literowka", title: "Literówka",
//     emptyState, reduce,                  // zasady: stan ma phase, players i game (z polem move)
//     playing: (stan, id) => bool,         // czy ta osoba gra teraz w partii (nie tylko ogląda)
//     capacity: 4,                         // ile osób mieści gra (0: bez ograniczeń)
//     joinTitle: "Siadasz do stołu?",
//     removeNote: "Jego płytki wrócą do woreczka.",
//     renderStart(app, { lobbySlots }),    // rysuje ekran startowy, lobbySlots to gotowy HTML pokoi
//     render(table),                       // rysuje bieżącą fazę gry w table.app
//     local: { hash: "komputer", open(nowaGra) => stan },  // gra na jednym urządzeniu pod #komputer
//   });
//   table.run();
//
// Stan lokalny gry (podniesiona płytka, szkic ruchu) trzyma table.ui: pusty obiekt na każdą sesję.

import { createSharedState, describeStatus } from "./sync.js";
import { mountLobby, passwordPrompt, bindPasswordPrompt, qrTile, qrButton } from "./lobby.js";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez I, O, 0, 1
const CODE_LENGTH = 4;
const NAME_KEY = "wieczor-gier:imie";
export const LOCAL_ID = "ja";

export function escape(text) {
  return String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

export function plural(n, one, few, many) {
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

export function readJson(storage, key) {
  try {
    return JSON.parse(storage.getItem(key));
  } catch {
    return null;
  }
}

export function writeJson(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Brak miejsca albo tryb prywatny: gra działa dalej, tylko bez zapisu.
  }
}

const cleanName = (raw) => raw.replace(/\s+/g, " ").trim().slice(0, 20);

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

// Gra na jednym urządzeniu: ten sam interfejs co pokój z sync.js, ale bez sieci.
function createLocalState({ initial, reduce, onChange }) {
  let state = initial;
  return {
    dispatch(action) {
      const next = reduce(state, action);
      if (next === state) return;
      state = next;
      onChange(state);
    },
    get state() {
      return state;
    },
    unlock() {},
    leave() {},
  };
}

export function createRoomGame(config) {
  const { slug, title, reduce, playing, capacity = 0, local } = config;
  const app = document.getElementById("app");
  const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
  const stateKey = (code) => `${slug}:${code}`;
  const meKey = (code) => `${slug}-ja:${code}`;

  let session = null; // { code (null: gra na jednym urządzeniu), room, me, naming, ui }
  let syncStatus = { role: "connecting", devices: 1 };

  const table = {
    app,
    get state() {
      return session.room.state;
    },
    get me() {
      return session.me;
    },
    get ui() {
      return session.ui;
    },
    get code() {
      return session.code;
    },
    get isLocal() {
      return session.code === null;
    },
    get isScreen() {
      return session.me?.role === "screen";
    },
    // Rozłączony telefon zmieniałby stan tylko u siebie, więc wtedy nie przyjmujemy ruchów.
    get online() {
      return table.isLocal || syncStatus.role === "host" || syncStatus.role === "client";
    },
    // Czy ta sesja wciąż jest na ekranie (dla opóźnionych działań).
    isCurrent: (ui) => session?.ui === ui,
    nameOf(id) {
      const { players, game } = session.room.state;
      return players[id]?.name ?? game?.names?.[id] ?? "?";
    },
    dispatch(action) {
      if (table.online) session.room.dispatch({ by: session.me?.id, ...action });
    },
    play: (action) => table.dispatch({ ...action, move: session.room.state.game?.move }),
    render: () => renderGame(),
    paint,
    shareBox,
    bindShare,
    run() {
      window.addEventListener("pagehide", () => {
        // Zamknięcie karty od razu zwalnia miejsce gospodarza, żeby inne urządzenie mogło je przejąć.
        config.onLeave?.(table);
        session?.room.leave();
        session = null;
      });
      window.addEventListener("pageshow", (event) => event.persisted && route());
      window.addEventListener("hashchange", route);
      route();
    },
  };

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

  // ---------- Ekran startowy ----------

  function renderStart() {
    document.title = START_TITLE;
    config.renderStart(app, {
      lobbySlots: `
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
        </form>`,
    });
    mountLobby(app.querySelector(".lobby-slot"), { game: slug, newCode: randomCode, capacity });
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

  function closeSession() {
    if (!session) return;
    config.onLeave?.(table);
    session.room.leave();
    session = null;
  }

  function openLocal(fresh) {
    closeSession();
    const current = { code: null, room: null, me: { id: LOCAL_ID, name: "Ty" }, ui: {} };
    session = current;
    const key = stateKey(local.hash);
    current.room = createLocalState({
      initial: local.open(fresh, readJson(localStorage, key)),
      reduce,
      onChange(state) {
        if (session !== current) return;
        writeJson(localStorage, key, state);
        renderGame();
      },
    });
    writeJson(localStorage, key, current.room.state);
  }

  function openSession(code) {
    if (session?.code === code) return;
    closeSession();
    const me = readJson(sessionStorage, meKey(code)) ?? readJson(localStorage, meKey(code));
    const saved = readJson(localStorage, stateKey(code));
    const current = { code, room: null, me, ui: {} };
    session = current;
    syncStatus = { role: "connecting", devices: 1 };
    current.room = createSharedState({
      roomId: `${slug}-${code}`,
      initial: saved?.players ? { ...config.emptyState(), ...saved } : config.emptyState(),
      reduce,
      onChange(state) {
        if (session !== current) return;
        writeJson(localStorage, stateKey(code), state);
        syncMe();
        renderGame();
      },
      onStatus(status) {
        if (session !== current) return;
        const before = syncStatus.role;
        const wasOnline = table.online;
        syncStatus = status;
        if (!current.room) return;
        syncMe();
        if (wasOnline !== table.online || (before === "locked") !== (status.role === "locked")) renderGame();
        else showStatus();
      },
    });
  }

  function saveMe(me) {
    session.me = me;
    writeJson(sessionStorage, meKey(session.code), me);
    writeJson(localStorage, meKey(session.code), me);
  }

  // Dopisuje mnie do pokoju, gdy wspólny stan mnie jeszcze nie zna.
  function syncMe() {
    const { me, room } = session;
    if (!me?.id || !table.online || room.state.players[me.id]?.name === me.name) return;
    table.dispatch({ t: "join", name: me.name });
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
    document.title = `Dołącz do gry ${code} – ${title}`;

    paint(`
      <section class="join">
        <p class="share-code">Gra <span class="code">${code}</span></p>
        <h1 class="join-title">${config.joinTitle}</h1>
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
          <p>Ten laptop albo telewizor ma tylko pokazywać grę?</p>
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
      const name = cleanName(form.name.value);
      const same = (a, b) => a.toLocaleLowerCase("pl") === b.toLocaleLowerCase("pl");
      const taken = Object.entries(session.room.state.players).some(([id, p]) => id !== session.me?.id && same(p.name, name));
      if (!name || taken) {
        app.querySelector("#join-form-error").textContent = name
          ? "Ktoś w tej grze ma już takie imię. Dodaj inicjał albo wpisz przezwisko."
          : "Wpisz imię, żeby inni wiedzieli, kto gra.";
        form.name.focus();
        return;
      }
      writeJson(localStorage, NAME_KEY, name);
      session.naming = false;
      saveMe({ id: session.me?.id ?? randomId(), name });
      syncMe();
      renderGame();
    });

    app.querySelector('[data-action="screen"]').addEventListener("click", () => {
      const { me } = session;
      if (me?.id && playing(session.room.state, me.id) && !confirm("Wychodzisz z trwającej partii. Na pewno?")) return;
      if (me?.id) table.dispatch({ t: "leave" });
      session.naming = false;
      saveMe({ role: "screen" });
      renderGame();
    });
  }

  // ---------- Kod gry, link i osoby, które wyszły ----------

  // waiting: gra czeka na graczy, więc kod QR widać od razu.
  function shareBox({ waiting = false } = {}) {
    if (table.isLocal) return "";
    const { code, me, room } = session;
    const others = Object.keys(room.state.players).filter((id) => id !== me.id && playing(room.state, id));
    const removal =
      others.length && !table.isScreen
        ? `<details class="removal">
            <summary>Ktoś wyszedł i blokuje grę?</summary>
            <p class="share-text">Usuń tę osobę z partii. ${config.removeNote ?? ""}</p>
            <div class="share-actions">
              ${others.map((id) => `<button type="button" class="btn-quiet btn-small" data-remove="${escape(id)}">Usuń: ${escape(table.nameOf(id))}</button>`).join("")}
            </div>
          </details>`
        : "";
    return `
      <aside class="share${waiting && table.isScreen ? " is-screen" : ""}">
        ${waiting ? qrTile(code) : ""}
        <div>
          <p class="share-code">Kod gry <span class="code">${code}</span></p>
          <p class="share-text">Pozostali otwierają tę stronę na swoich telefonach i wybierają pokój z listy albo wpisują kod.</p>
          <p class="share-me">${table.isScreen ? "To urządzenie jest wspólnym ekranem." : `Grasz jako <strong>${escape(me.name)}</strong>.`}</p>
          ${statusMarkup()}
        </div>
        <div class="share-actions">
          <button type="button" class="btn-quiet" data-action="copy">Kopiuj link do gry</button>
          ${waiting ? "" : qrButton(code)}
          <button type="button" class="btn-quiet" data-action="rename">${table.isScreen ? "Dołącz jako gracz" : "Zmień imię"}</button>
        </div>
        ${removal}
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
      if (table.isScreen) session.me = null;
      session.naming = true;
      renderJoin();
    });
    app.querySelectorAll("[data-remove]").forEach((button) =>
      button.addEventListener("click", () => {
        const id = button.dataset.remove;
        if (confirm(`Usunąć z partii: ${table.nameOf(id)}?`)) table.dispatch({ t: "remove", id });
      }),
    );
  }

  // ---------- Rysowanie ----------

  function renderGame() {
    document.title = table.isLocal ? `${title} – Wieczór Gier` : `${title} ${session.code} – Wieczór Gier`;
    if (!table.isLocal && syncStatus.role === "locked") {
      app.innerHTML = passwordPrompt(session.code, syncStatus);
      bindPasswordPrompt(app, session.room);
      return;
    }
    if (!session.me || session.naming) return renderJoin();
    config.render(table);
  }

  function route() {
    const hash = location.hash.slice(1);
    const code = normalizeCode(new URLSearchParams(hash).get("gra"));
    const fresh = hash === `${local?.hash}-nowa`;
    if (local && (hash === local.hash || fresh)) {
      openLocal(fresh);
      if (fresh) history.replaceState(null, "", `#${local.hash}`);
      renderGame();
    } else if (code) {
      openSession(code);
      renderGame();
    } else {
      closeSession();
      renderStart();
    }
    window.scrollTo(0, 0);
  }

  return table;
}

// Lista graczy w poczekalni.
export function playerList(table, { max = 0 } = {}) {
  const list = Object.entries(table.state.players);
  return `
    <div class="panel">
      <h2 class="panel-title">Gracze <span class="panel-count">${list.length}</span></h2>
      <ol class="player-list">
        ${
          list
            .map(
              ([id, p], i) => `<li class="${max && i >= max ? "muted" : ""}">${escape(p.name)}${
                id === table.me.id ? ' <span class="tag">ty</span>' : ""
              }${p.wins ? ` <span class="wins">wygrane: ${p.wins}</span>` : ""}${max && i >= max ? ' <span class="wins">ogląda</span>' : ""}</li>`,
            )
            .join("") || '<li class="muted">Nikt jeszcze nie dołączył.</li>'
        }
      </ol>
    </div>`;
}
