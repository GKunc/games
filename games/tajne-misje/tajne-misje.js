import * as Z from "./zasady.js";
import { MISJE } from "./misje.js";
import { createRoomGame, escape, playerList, plural, randomId, readJson, writeJson } from "../../assets/js/room-game.js";

const RESEND_EVERY = 3000; // co ile telefon powtarza wysłane złapanie, dopóki pokój go nie potwierdzi
const points = (n) => `${n} ${plural(n, "punkt", "punkty", "punktów")}`;
const timeOf = (at) => new Date(at).toLocaleTimeString("pl", { hour: "2-digit", minute: "2-digit" });

const table = createRoomGame({
  slug: "tajne-misje",
  title: "Tajne misje",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  version: (state) => state.rev,
  joinTitle: "Przyjmujesz misję?",
  removeNote: "Kto na nią polował, dostanie nowy cel.",
  joinExtra,
  renderStart,
  render,
});
const { app } = table;

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Tajne misje</h1>
      <p class="start-lede">Gra toczy się w tle przez cały wieczór. Masz swój cel i zadanie, na przykład „spraw, żeby cel powiedział słowo «żyrafa»”. Ktoś inny ma na oku ciebie.</p>
      ${lobbySlots}
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Telefon losuje każdemu cel i misję. Zobaczysz je tylko ty, dopóki trzymasz palec na karcie.</li>
          <li>Gdy misja się uda, mówisz „mam cię”. Cel podaje swój czterocyfrowy kod, a ty wpisujesz go u siebie.</li>
          <li>Lekka misja daje punkt, a odważniejsza dwa. Złapana osoba niczego nie traci i gra dalej.</li>
          <li>Obie osoby dostają nowe cele i misje, a złapana także nowy kod.</li>
          <li>Misję, której nie da się wykonać, możesz wymienić raz na pół godziny.</li>
          <li>Telefon może leżeć w kieszeni, a spóźnieni dołączają, kiedy chcą. Wygrywa osoba z największą liczbą punktów.</li>
        </ol>
        <p class="rules-note">Potrzebne są co najmniej ${Z.MIN_PLAYERS} osoby, a zmieści się ${Z.MAX_PLAYERS}. Nikogo do niczego nie zmuszajcie i nie grajcie z kimś, kto o grze nie wie.</p>
      </section>
    </section>`;
}

// ---------- Powrót z innego telefonu ----------

function joinExtra() {
  const { ui, state } = table;
  if (state.phase !== "play") return null;
  const list = Object.entries(state.players);
  if (!list.length) return null;
  return {
    html: `
      <details class="tm-back" ${ui.backOpen ? "open" : ""}>
        <summary>Grasz już, tylko na innym telefonie albo w innej przeglądarce?</summary>
        <form class="tm-back-form" novalidate>
          <label class="field-label" for="back-who">Twoje imię w grze</label>
          <select class="text-input" id="back-who">${list.map(([id, p]) => `<option value="${escape(id)}" ${ui.backWho === id ? "selected" : ""}>${escape(p.name)}</option>`).join("")}</select>
          <label class="field-label" for="back-code">Twój czterocyfrowy kod</label>
          <div class="join-row">
            <input class="text-input tm-code-input" id="back-code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000" aria-describedby="back-error">
            <button type="submit" class="btn">Wracam</button>
          </div>
          <p class="form-error" id="back-error" role="alert"></p>
        </form>
      </details>`,
    bind(root) {
      const box = root.querySelector(".tm-back");
      const form = root.querySelector(".tm-back-form");
      const who = form.querySelector("#back-who");
      box.addEventListener("toggle", () => (ui.backOpen = box.open));
      who.addEventListener("change", () => (ui.backWho = who.value));
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const player = table.state.players[who.value];
        if (player && form.querySelector("#back-code").value.trim() === player.code) table.become({ id: who.value, name: player.name });
        else form.querySelector("#back-error").textContent = "Ten kod nie pasuje do tej osoby. Kod zmienia się po każdym złapaniu.";
      });
    },
  };
}

// ---------- Poczekalnia ----------

function renderLobby() {
  const { settings, players } = table.state;
  const count = Object.keys(players).length;
  const locked = table.isScreen || !table.online ? "disabled" : "";
  const level = (value, label) => `<label class="pill">
      <input type="radio" name="level" id="level-${value}" value="${value}" ${settings.level === value ? "checked" : ""} ${locked}><span>${label}</span>
    </label>`;
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Zbieramy agentów</h1>
      <div class="waiting-grid">
        ${playerList(table)}
        <form class="panel settings" novalidate>
          <fieldset class="setting">
            <legend class="field-label">Misje</legend>
            <div class="pills">${level("all", "Lekkie i odważniejsze")}${level("light", "Tylko lekkie")}</div>
          </fieldset>
          <div class="setting">
            <label class="field-label" for="until">Koniec gry o godzinie <span class="field-hint">(pusta: do odwołania)</span></label>
            <div class="join-row">
              <input class="text-input" type="time" id="until" value="${settings.until}" ${locked}>
              ${settings.until && !locked ? '<button type="button" class="btn-quiet btn-small" id="until-clear">Bez godziny</button>' : ""}
            </div>
          </div>
        </form>
      </div>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${count >= Z.MIN_PLAYERS && !locked ? "" : "disabled"}>Rozdaj misje</button>
               <p class="start-note" role="status">${count < Z.MIN_PLAYERS ? `Potrzebne są co najmniej ${Z.MIN_PLAYERS} osoby.` : "Zacząć może każdy z graczy, a spóźnieni dołączą później."}</p>`
        }
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  const form = app.querySelector(".settings");
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", (event) => {
    if (event.target.name === "level") table.dispatch({ t: "level", level: event.target.value });
    else table.dispatch({ t: "until", until: event.target.value });
  });
  app.querySelector("#until-clear")?.addEventListener("click", () => {
    app.querySelector("#until").value = "";
    table.dispatch({ t: "until", until: "" });
  });
  app.querySelector("#start")?.addEventListener("click", () => table.dispatch({ t: "start", endsAt: nextTime(settings.until) }));
}

// Najbliższa chwila, w której zegar pokaże tę godzinę: dziś albo już po północy.
function nextTime(text) {
  if (!text) return null;
  const [hours, minutes] = text.split(":").map(Number);
  const at = new Date();
  at.setHours(hours, minutes, 0, 0);
  if (at <= new Date()) at.setDate(at.getDate() + 1);
  return at.getTime();
}

// ---------- Wysłane złapanie ----------
// Zostaje w pamięci telefonu, dopóki pokój go nie potwierdzi: telefon mógł zgasnąć tuż po wpisaniu kodu.

const pendingKey = () => `tajne-misje-wysylka:${table.code}`;
const pending = () => readJson(localStorage, pendingKey());
function setPending(value) {
  if (value) writeJson(localStorage, pendingKey(), value);
  else localStorage.removeItem(pendingKey());
}

function sendCatch() {
  const waiting = pending();
  if (!waiting || !table.online || table.isScreen) return;
  table.ui.sentAt = Date.now();
  table.dispatch({ t: "catch", id: waiting.id, code: waiting.code });
}

// Odpowiedź pokoju na wpisany kod.
function readAnswer(player) {
  const waiting = pending();
  if (!waiting || player.answer?.id !== waiting.id) return;
  setPending(null);
  table.ui.result = { ...player.answer };
  if (player.answer.ok) navigator.vibrate?.([80, 60, 160]);
}

function resultText(result) {
  if (!result) return "";
  if (result.ok) return `Udało się! Złapana osoba: ${escape(result.who)}. Masz ${points(result.points)} więcej, nowy cel i nową misję.`;
  if (result.wait) return "Za dużo pomyłek. Spróbuj ponownie za minutę.";
  return "Ten kod nie pasuje do twojego celu. Kod zmienia się po każdym złapaniu, więc poproś o aktualny.";
}

// ---------- Gra ----------

const seenKey = () => `tajne-misje-widziane:${table.code}`;

// Co zmieniło się od ostatniego razu: ktoś mnie złapał albo mam inny cel. Komunikat czeka, aż ktoś go zamknie.
function newsText(player) {
  const seen = readJson(localStorage, seenKey());
  const now = { caught: player.caught, since: player.since };
  if (!seen || seen.game !== table.state.game.startedAt) {
    writeJson(localStorage, seenKey(), { ...now, game: table.state.game.startedAt });
    return "";
  }
  if (player.caught > seen.caught) return "Ktoś cię złapał! Masz nowy cel, nową misję i nowy kod.";
  if (player.since !== seen.since && !table.ui.result?.ok) return "Masz nowy cel, bo poprzedni wyszedł z gry.";
  return "";
}

function markSeen() {
  const player = table.state.players[table.me.id];
  writeJson(localStorage, seenKey(), { caught: player.caught, since: player.since, game: table.state.game.startedAt });
}

const scoreList = (rows) => `
  <ol class="standings">
    ${rows
      .map(
        (row) => `<li class="${row.id === table.me.id ? "is-me" : ""}">
          <span class="st-place">${row.place}.</span><span class="st-name">${escape(row.name)}</span><span>${points(row.score)}</span>
        </li>`,
      )
      .join("")}
  </ol>`;

function renderPlay() {
  const { ui, state, me } = table;
  // Przerysowanie zabrałoby kartę spod palca. Zmiany pokażą się po puszczeniu.
  if (ui.held) return void (ui.dirty = true);
  const { game } = state;
  const player = table.isScreen ? null : state.players[me.id];
  if (!table.isScreen && !player) return renderEntering();
  if (player) readAnswer(player);
  const off = table.online ? "" : "disabled";
  const until = game.endsAt ? `Gra trwa do ${timeOf(game.endsAt)}.` : "Gra trwa, dopóki ktoś jej nie zakończy.";
  const news = player ? newsText(player) : "";
  const waiting = player ? pending() : null;
  const minutes = player ? Math.ceil(Z.swapWait(player, Date.now()) / 60_000) : 0;

  table.paint(`
    <section class="tm">
      ${
        player
          ? `
        ${news ? `<div class="tm-news" role="status"><p>${news}</p><button type="button" class="btn-quiet btn-small" id="seen">Jasne</button></div>` : ""}
        ${ui.result ? `<div class="tm-news ${ui.result.ok ? "is-good" : "is-bad"}" role="status"><p>${resultText(ui.result)}</p><button type="button" class="btn-quiet btn-small" id="result-close">Zamknij</button></div>` : ""}
        ${table.online ? "" : '<p class="tm-offline" role="status">Brak połączenia. Kartę i kod możesz obejrzeć, a resztę po powrocie sieci.</p>'}
        <button type="button" class="tm-card" data-hold="mission" aria-label="Cel i misja. Przytrzymaj, żeby zobaczyć.">
          <span class="tm-card-back"><strong>Cel i misja</strong><span>Przytrzymaj palec, żeby zobaczyć</span></span>
        </button>
        <form class="tm-catch panel" novalidate>
          <label class="field-label" for="code">Udało się? Powiedz „mam cię” i wpisz kod celu</label>
          <div class="join-row">
            <input class="text-input tm-code-input" id="code" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="0000" ${waiting || !table.online ? "disabled" : ""}>
            <button type="submit" class="btn" ${waiting || !table.online ? "disabled" : ""}>${waiting ? "Wysyłam…" : "Mam cię!"}</button>
          </div>
        </form>
        <button type="button" class="tm-card is-small" data-hold="code" aria-label="Mój kod. Przytrzymaj, żeby zobaczyć.">
          <span class="tm-card-back"><strong>Mój kod</strong><span>Pokaż go osobie, która cię złapie</span></span>
        </button>
        <div class="tm-actions">
          <button type="button" class="btn-quiet" id="swap" ${minutes || off ? "disabled" : ""}>${minutes ? `Wymiana misji za ${minutes} min` : "Nie da się? Wymień misję"}</button>
        </div>`
          : `<h1 class="waiting-title">Misje w toku</h1>`
      }
      <h2 class="tm-sub">Punkty</h2>
      ${scoreList(Z.standings(state))}
      <p class="tm-until">${until}</p>
      ${
        player
          ? `<div class="tm-actions">
              <button type="button" class="btn-quiet btn-small" id="end" ${off}>Zakończ grę dla wszystkich</button>
              <button type="button" class="btn-quiet btn-small" id="leave" ${off}>Wychodzę z gry</button>
            </div>`
          : ""
      }
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  if (!player) return;
  app.querySelectorAll("[data-hold]").forEach(bindHold);
  app.querySelector("#seen")?.addEventListener("click", () => {
    markSeen();
    render();
  });
  app.querySelector("#result-close")?.addEventListener("click", () => {
    ui.result = null;
    markSeen();
    render();
  });
  app.querySelector(".tm-catch").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = app.querySelector("#code");
    const code = input.value.replace(/\D/g, "");
    if (code.length !== 4 || !table.online) return void input.focus();
    ui.result = null;
    input.value = "";
    setPending({ id: randomId(), code });
    sendCatch();
    render();
  });
  app.querySelector("#swap").addEventListener("click", () => {
    if (confirm("Wymienić misję na inną? Następna wymiana będzie możliwa dopiero za pół godziny.")) table.dispatch({ t: "swap", mission: table.state.players[me.id].mission });
  });
  app.querySelector("#end").addEventListener("click", () => {
    if (confirm("Zakończyć grę dla wszystkich i pokazać wyniki?")) table.dispatch({ t: "end" });
  });
  app.querySelector("#leave").addEventListener("click", () => {
    if (!confirm("Wyjść z gry? Twoje punkty przepadną.")) return;
    table.dispatch({ t: "leave" });
    table.become(null);
  });
}

function renderEntering() {
  const full = Object.keys(table.state.players).length >= Z.MAX_PLAYERS;
  table.paint(`
    <section class="join">
      <h1 class="join-title">${full ? "Komplet" : "Wchodzimy do gry…"}</h1>
      ${full ? `<p>W tej grze jest już ${Z.MAX_PLAYERS} osób.</p>` : ""}
      ${table.shareBox()}
    </section>`);
  table.bindShare();
}

// Karta odsłonięta tylko podczas przytrzymania.
function bindHold(card) {
  const { ui, me } = table;
  const show = () => {
    if (ui.held) return;
    const player = table.state.players[me.id];
    if (!player) return;
    ui.held = card;
    const front = document.createElement("span");
    front.className = "tm-card-front";
    front.innerHTML =
      card.dataset.hold === "code"
        ? `<span>Twój kod</span><strong class="tm-code">${player.code}</strong>`
        : `<span>Twój cel</span><strong class="tm-target">${escape(player.target ? table.nameOf(player.target) : "czekasz na nową osobę")}</strong>
           <span class="tm-mission">${escape(MISJE[player.mission])}</span><span class="tm-worth">${points(Z.pointsFor(player.mission))}</span>`;
    card.append(front);
    card.classList.add("is-open");
  };
  const hide = () => {
    if (ui.held !== card) return;
    ui.held = null;
    card.classList.remove("is-open");
    card.querySelector(".tm-card-front")?.remove();
    if (ui.dirty) {
      ui.dirty = false;
      if (table.active && table.isCurrent(ui)) table.render();
    }
  };
  card.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    card.setPointerCapture(event.pointerId);
    show();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) card.addEventListener(type, hide);
  card.addEventListener("contextmenu", (event) => event.preventDefault());
  card.addEventListener("keydown", (event) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    show();
  });
  card.addEventListener("keyup", hide);
  card.hide = hide;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && table.active) table.ui.held?.hide();
});

// ---------- Koniec ----------

function renderEnd() {
  const { ui, state, me } = table;
  ui.held = null;
  setPending(null);
  const { game } = state;
  const rows = Z.standings(state);
  const best = rows.filter((row) => row.place === 1);
  const title = !best[0]?.score ? "Koniec, nikt nic nie zdobył" : best.length > 1 ? "Remis na szczycie!" : best[0].id === me.id ? "Wygrywasz!" : `Wygrywa ${escape(best[0].name)}`;
  const free = game.log.length ? rows.filter((row) => !row.caught) : [];
  table.paint(`
    <section class="tm">
      <h1 class="end-title">${title}</h1>
      ${free.length ? `<p class="end-lede">Ani razu nie dali się złapać: ${escape(free.map((row) => row.name).join(", "))}.</p>` : ""}
      ${scoreList(rows)}
      <div class="start-bar">
        ${table.isScreen ? "" : `<button type="button" class="btn btn-big" id="again" ${table.online ? "" : "disabled"}>Nowa gra</button>`}
      </div>
      <h2 class="tm-sub">Co się naprawdę działo</h2>
      ${
        game.log.length
          ? `<ol class="tm-log">${game.log
              .map(([by, who, mission, at]) => `<li><p class="tm-log-head"><strong>${escape(table.nameOf(by))} → ${escape(table.nameOf(who))}</strong> <span>${timeOf(at)}</span></p><p>${escape(MISJE[mission] ?? "")}</p></li>`)
              .join("")}</ol>`
          : "<p>Żadna misja się nie udała. Następnym razem więcej śmiałości.</p>"
      }
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  app.querySelector("#again")?.addEventListener("click", () => table.dispatch({ t: "lobby" }));
  if (ui.ended !== game.startedAt) {
    ui.ended = game.startedAt;
    window.scrollTo(0, 0);
  }
}

// ---------- Co sekundę ----------

let drawnAt = 0;
setInterval(() => {
  if (!table.active) return;
  const { state, ui } = table;
  if (state.phase !== "play") return;
  const now = Date.now();
  if (state.game.endsAt && now >= state.game.endsAt && table.online && now - (ui.askedAt ?? 0) > 5000) {
    ui.askedAt = now;
    table.dispatch({ t: "czas" });
  }
  if (pending() && now - (ui.sentAt ?? 0) > RESEND_EVERY) sendCatch();
  // Odświeża czas do wymiany misji.
  if (now - drawnAt > 30_000) {
    drawnAt = now;
    if (app.querySelector(".tm")) renderPlay();
  }
}, 1000);

function render() {
  const { phase } = table.state;
  if (phase === "lobby") renderLobby();
  else if (phase === "play") renderPlay();
  else renderEnd();
}

table.run();
