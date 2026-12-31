import * as Z from "./zasady.js";
import { createRoomGame, escape, keepAwake, playerList, plural } from "../../assets/js/room-game.js";
import { clockText } from "../../assets/js/zegar.js";

const points = (n) => `${n} ${plural(n, "punkt", "punkty", "punktów")}`;

const table = createRoomGame({
  slug: "panstwa-miasta",
  title: "Państwa-miasta",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  joinTitle: "Piszesz z nami?",
  removeNote: "Jej odpowiedzi i punkty przepadną.",
  clock: true,
  grace: 1200, // tyle gospodarz czeka na odpowiedzi wysłane w ostatniej chwili
  tick,
  renderStart,
  render,
});

keepAwake(() => Boolean(location.hash) && ["letter", "play", "review"].includes(app.dataset.phase));
const { app } = table;

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  delete root.dataset.phase;
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Państwa-miasta</h1>
      <p class="start-lede">Jedna litera, kilka kategorii i wyścig z czasem. Bez kartek i bez liczenia: punkty dodają się same, a sporne odpowiedzi rozstrzygacie głosowaniem.</p>
      ${lobbySlots}
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Wybieracie od pięciu do ośmiu kategorii. Możecie też dopisać własne.</li>
          <li>Telefon losuje literę, a każdy wpisuje po jednej odpowiedzi na kategorię.</li>
          <li>Kto ma wszystko, naciska „Stop”. Reszta ma jeszcze 10 sekund.</li>
          <li>15 punktów dostaje jedyna odpowiedź w kategorii, 10 taka, której nie ma nikt inny, a 5 powtórzona.</li>
          <li>Po rundzie przeglądacie odpowiedzi. Na każdą można zgłosić sprzeciw i wtedy głosują wszyscy poza autorem. Przy remisie odpowiedź się liczy.</li>
        </ol>
        <p class="rules-note">Laptop albo telewizor można dołączyć jako wspólny ekran z literą i zegarem.</p>
      </section>
    </section>`;
}

// ---------- Poczekalnia ----------

function renderLobby() {
  const { settings, players } = table.state;
  const count = Object.keys(players).length;
  const locked = table.isScreen || !table.online ? "disabled" : "";
  const full = settings.cats.length >= Z.MAX_CATS;
  const enoughCats = settings.cats.length >= Z.MIN_CATS;
  const pills = (name, options, label) =>
    options
      .map(
        (value) => `<label class="pill">
          <input type="radio" name="${name}" id="${name}-${value}" value="${value}" ${settings[name] === value ? "checked" : ""} ${locked}>
          <span>${label(value)}</span>
        </label>`,
      )
      .join("");
  const chips = [...Z.CATEGORIES, ...settings.own]
    .map((name, i) => {
      const on = settings.cats.includes(name);
      return `<label class="pill">
        <input type="checkbox" id="cat-${i}" data-cat="${escape(name)}" ${on ? "checked" : ""} ${!on && full ? "disabled" : locked}>
        <span>${escape(name)}</span>
      </label>`;
    })
    .join("");
  const note =
    count < 2 ? "Potrzebne są co najmniej dwie osoby." : !enoughCats ? `Wybierzcie co najmniej ${Z.MIN_CATS} kategorii.` : "Zacząć może każdy z graczy.";

  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Zaraz losujemy literę</h1>
      <div class="waiting-grid">
        ${playerList(table)}
        <form class="panel settings" novalidate>
          <fieldset class="setting">
            <legend class="field-label">Kategorie <span class="field-hint">(${settings.cats.length}, można od ${Z.MIN_CATS} do ${Z.MAX_CATS})</span></legend>
            <div class="pills pm-cats">${chips}</div>
          </fieldset>
          ${
            table.isScreen
              ? ""
              : `<div class="setting">
                  <label class="field-label" for="own">Własna kategoria</label>
                  <div class="join-row">
                    <input class="text-input" id="own" maxlength="26" autocomplete="off" placeholder="np. Wymówka na spóźnienie" ${locked}>
                    <button type="button" class="btn-quiet" id="own-add" ${locked}>Dopisz</button>
                  </div>
                </div>`
          }
          <fieldset class="setting">
            <legend class="field-label">Rundy</legend>
            <div class="pills">${pills("rounds", Z.ROUNDS, String)}</div>
          </fieldset>
          <fieldset class="setting">
            <legend class="field-label">Czas na literę</legend>
            <div class="pills">${pills("time", Z.TIMES, (s) => clockText(s * 1000))}</div>
          </fieldset>
          <label class="toggle"><input type="checkbox" id="hard" name="hard" ${settings.hard ? "checked" : ""} ${locked}>
            <span>Trudne litery: Ć, Ł, Ś, Ź i Ż</span></label>
        </form>
      </div>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${count >= 2 && enoughCats && table.online ? "" : "disabled"}>Start</button>
               <p class="start-note" role="status">${note}</p>`
        }
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();

  const form = app.querySelector(".settings");
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("change", (event) => {
    const { cat } = event.target.dataset;
    if (cat) return table.dispatch({ t: "cat", name: cat, on: event.target.checked });
    if (event.target.id === "own") return;
    table.dispatch({ t: "settings", settings: { rounds: Number(form.rounds.value), time: Number(form.time.value), hard: form.hard.checked } });
  });
  const own = form.querySelector("#own");
  const addOwn = () => {
    const name = own.value;
    own.value = "";
    if (name.trim()) table.dispatch({ t: "own", name });
  };
  form.querySelector("#own-add")?.addEventListener("click", addOwn);
  own?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addOwn();
  });
  app.querySelector("#start")?.addEventListener("click", () => table.play({ t: "start" }));
}

// ---------- Runda ----------
// Strona powstaje raz na rundę, a potem zmieniają się tylko liczniki, żeby nie przerywać pisania.

const clockMarkup = `
  <p class="pm-clock" role="timer" aria-label="Pozostały czas"><span class="pm-time"></span></p>
  <div class="pm-track" aria-hidden="true"><div class="pm-fill"></div></div>`;

function renderLetter() {
  const { game } = table.state;
  table.mount(
    `letter:${game.round}`,
    `<section class="pm-draw">
      <p class="pm-round">Runda ${game.round} z ${game.rounds}</p>
      <p class="pm-letter is-rolling" aria-live="polite"><span>${game.letter}</span></p>
      <p class="pm-draw-note">Przygotujcie się…</p>
    </section>`,
    (root) => {
      window.scrollTo(0, 0);
      const tile = root.querySelector(".pm-letter");
      const face = tile.querySelector("span");
      const stopAt = Date.now() + 1900;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return tile.classList.remove("is-rolling");
      const roll = setInterval(() => {
        if (!tile.isConnected) return clearInterval(roll);
        if (Date.now() < stopAt) {
          face.textContent = Z.LETTERS[Math.floor(Math.random() * Z.LETTERS.length)];
          return;
        }
        clearInterval(roll);
        face.textContent = game.letter;
        tile.classList.remove("is-rolling");
      }, 90);
    },
  );
}

const inputs = () => [...app.querySelectorAll(".pm-input")];

function sendAnswers() {
  const { ui, state } = table;
  if (table.isScreen || !table.online || !state.game || ui.round !== state.game.round) return;
  const list = ui.answers.map((text) => Z.cleanText(text, Z.MAX_ANSWER));
  const known = state.game.answers[table.me.id];
  if (known && list.every((text, i) => text === known[i])) return;
  table.dispatch({ t: "answers", round: state.game.round, list });
}

function renderPlay() {
  const { ui, state } = table;
  const { game } = state;
  if (ui.round !== game.round) {
    ui.round = game.round;
    ui.answers = [...(game.answers[table.me.id] ?? game.cats.map(() => ""))];
    ui.finished = false;
  }
  const mounted = table.mount(
    `play:${game.round}`,
    `<section class="pm-play ${table.isScreen ? "is-screen" : ""}">
      <div class="pm-top">
        <p class="pm-letter is-small" aria-label="Litera ${game.letter}"><span aria-hidden="true">${game.letter}</span></p>
        <div class="pm-timer">${clockMarkup}</div>
      </div>
      <p class="pm-alert" role="status"></p>
      ${
        table.isScreen
          ? `<ul class="pm-screen-cats">${game.cats.map((cat) => `<li>${escape(cat)}</li>`).join("")}</ul>`
          : `<form class="pm-form" novalidate autocomplete="off">
              ${game.cats
                .map(
                  (cat, i) => `<div class="pm-field">
                    <label class="field-label" for="odp-${i}">${escape(cat)}</label>
                    <input class="text-input pm-input" id="odp-${i}" data-i="${i}" maxlength="${Z.MAX_ANSWER}" value="${escape(ui.answers[i])}"
                      autocomplete="off" autocapitalize="sentences" spellcheck="false" enterkeyhint="${i < game.cats.length - 1 ? "next" : "done"}" aria-describedby="uwaga-${i}">
                    <span class="pm-flag" id="uwaga-${i}"></span>
                  </div>`,
                )
                .join("")}
              <button type="submit" class="btn btn-big pm-stop" disabled>Stop!</button>
            </form>`
      }
      <ul class="pm-progress" aria-label="Ile odpowiedzi mają gracze"></ul>
      ${table.shareBox()}
    </section>`,
    bindPlay,
  );
  if (mounted) window.scrollTo(0, 0);
  updatePlay();
}

function bindPlay(root) {
  table.bindShare();
  const form = root.querySelector(".pm-form");
  if (!form) return;
  const { ui } = table;
  if (matchMedia("(pointer: fine)").matches) form.querySelector(".pm-input").focus();
  form.addEventListener("input", (event) => {
    ui.answers[event.target.dataset.i] = event.target.value;
    updateForm();
  });
  form.addEventListener("focusout", sendAnswers);
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !event.target.matches(".pm-input")) return;
    event.preventDefault();
    const all = inputs();
    const next = all[all.indexOf(event.target) + 1] ?? all.find((input) => !input.value.trim());
    if (next) next.focus();
    else event.target.blur();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    table.dispatch({ t: "stop", round: table.state.game.round, list: ui.answers.map((text) => Z.cleanText(text, Z.MAX_ANSWER)) });
  });
  updateForm();
}

function updateForm() {
  const { ui, state } = table;
  const { game } = state;
  for (const input of inputs()) {
    const text = input.value.trim();
    const wrong = text !== "" && !Z.fitsLetter(text, game.letter);
    input.classList.toggle("is-wrong", wrong);
    app.querySelector(`#uwaga-${input.dataset.i}`).textContent = wrong ? `Nie na ${game.letter}` : "";
  }
  const button = app.querySelector(".pm-stop");
  if (!button) return;
  const all = ui.answers.every((text) => text.trim());
  button.disabled = !all || Boolean(game.stopper) || !table.online || ui.finished;
  button.textContent = game.stopper ? "Ostatnie sekundy!" : "Stop!";
}

function updatePlay() {
  const { ui, state } = table;
  const { game, players } = state;
  const mine = table.me.id;
  const alert = app.querySelector(".pm-alert");
  alert.textContent = !table.online
    ? "Brak połączenia. Pisz dalej, odpowiedzi wyślą się po powrocie."
    : game.stopper
      ? game.stopper === mine
        ? "Masz wszystko! Reszta kończy pisać."
        : `${table.nameOf(game.stopper)} ma już wszystko. Kończcie pisać!`
      : "";
  alert.hidden = !alert.textContent;
  app.querySelector(".pm-progress").innerHTML = Object.keys(game.answers)
    .filter((id) => players[id] && id !== mine)
    .map((id) => `<li>${escape(players[id].name)} <strong>${game.answers[id].filter(Boolean).length}/${game.cats.length}</strong></li>`)
    .join("");
  if (table.isScreen) return;
  updateForm();
  // Po zerwaniu połączenia pokój mógł nie dostać tego, co jest na ekranie.
  if (table.online && !ui.finished && !app.contains(document.activeElement)) sendAnswers();
}

function tick(_, left) {
  if (!table.state.clock) return;
  const time = app.querySelector(".pm-time");
  if (!time) return;
  const { clock, phase } = table.state;
  const shown = Math.max(0, left);
  time.textContent = clockText(shown);
  app.querySelector(".pm-fill").style.transform = `scaleX(${shown / clock.total})`;
  app.querySelector(".pm-play")?.classList.toggle("is-low", shown <= 10_000);
  const { ui } = table;
  if (phase !== "play" || table.isScreen || left > 0 || ui.finished) return;
  // Czas minął: wysyłamy to, co jest na ekranie, i zamykamy pola.
  ui.finished = true;
  sendAnswers();
  navigator.vibrate?.(200);
  for (const input of inputs()) input.readOnly = true;
  updateForm();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && app.dataset.phase === "play") sendAnswers();
});

// ---------- Przegląd odpowiedzi ----------

const names = (ids) => ids.map((id) => escape(table.nameOf(id))).join(", ");

function groupMarkup(group, groups) {
  const { ui, state } = table;
  const me = table.me.id;
  const mine = group.ids.includes(me);
  const key = group.ids[0];
  const disputed = group.no.length > 0;
  const voters = Object.keys(state.players).filter((id) => !group.ids.includes(id));
  const waiting = voters.filter((id) => !group.yes.includes(id) && !group.no.includes(id));
  const myVote = group.yes.includes(me) ? true : group.no.includes(me) ? false : null;
  const canAct = !table.isScreen && table.online;
  const status = !group.letterOk ? "zła litera" : group.rejected ? "nie zaliczona" : "";

  let actions = "";
  if (canAct && group.letterOk) {
    if (ui.merging && ui.merging !== key) {
      actions = `<button type="button" class="btn-quiet btn-small" data-merge="${escape(key)}">To jest to samo</button>`;
    } else if (ui.merging === key) {
      actions = '<button type="button" class="btn-quiet btn-small" data-merge-stop>Anuluj</button>';
    } else {
      const others = groups.filter((g) => g !== group && g.letterOk).length;
      actions = `
        ${!disputed && !mine ? `<button type="button" class="btn-quiet btn-small" data-vote="no" data-id="${escape(key)}">Sprzeciw</button>` : ""}
        ${others ? `<button type="button" class="btn-quiet btn-small" data-merge-start="${escape(key)}">To samo co…</button>` : ""}
        ${group.merged ? `<button type="button" class="btn-quiet btn-small" data-split="${escape(key)}">Rozdziel</button>` : ""}`;
    }
  }
  const vote = disputed
    ? `<div class="pm-vote">
        <p><strong>Sprzeciw.</strong> Zaliczyć? Tak: ${group.yes.length}, nie: ${group.no.length}.${waiting.length ? ` Czekamy na: ${names(waiting)}.` : ""}</p>
        ${
          canAct && !mine
            ? `<div class="pm-vote-buttons">
                <button type="button" class="btn-quiet btn-small ${myVote === true ? "is-on" : ""}" data-vote="yes" data-id="${escape(key)}" aria-pressed="${myVote === true}">Zalicz</button>
                <button type="button" class="btn-quiet btn-small ${myVote === false ? "is-on" : ""}" data-vote="${myVote === false ? "none" : "no"}" data-id="${escape(key)}" aria-pressed="${myVote === false}">${myVote === false ? "Wycofaj sprzeciw" : "Nie zaliczaj"}</button>
              </div>`
            : mine
              ? "<p>Autor nie głosuje, ale może się bronić na głos.</p>"
              : ""
        }
      </div>`
    : "";
  return `
    <li class="pm-answer ${group.points ? "" : "is-zero"} ${ui.merging === key ? "is-picked" : ""}">
      <div class="pm-answer-main">
        <p class="pm-text">${group.texts.map(escape).join(" / ")}</p>
        <p class="pm-who">${names(group.ids)}${status ? ` · ${status}` : ""}</p>
      </div>
      <p class="pm-points" aria-label="${points(group.points)}">${group.points}</p>
      ${actions.trim() ? `<div class="pm-actions">${actions}</div>` : ""}
      ${vote}
    </li>`;
}

function renderReview() {
  const { ui, state } = table;
  const { game } = state;
  const place = `${game.round}:${game.cat}`;
  const moved = ui.place !== place;
  if (moved) {
    ui.place = place;
    ui.merging = null;
  }
  const groups = Z.categoryGroups(state, game.cat);
  if (ui.merging && !groups.some((g) => g.ids[0] === ui.merging)) ui.merging = null;
  const empty = Object.keys(game.answers).filter((id) => !game.answers[id][game.cat]);
  const last = game.cat === game.cats.length - 1;
  const off = table.online ? "" : "disabled";
  table.paint(`
    <section class="pm-review ${table.isScreen ? "is-screen" : ""}">
      <div class="pm-review-head">
        <p class="pm-letter is-small" aria-label="Litera ${game.letter}"><span aria-hidden="true">${game.letter}</span></p>
        <div>
          <p class="pm-round">Kategoria ${game.cat + 1} z ${game.cats.length}</p>
          <h1 class="pm-cat">${escape(game.cats[game.cat])}</h1>
        </div>
      </div>
      ${ui.merging ? '<p class="pm-hint" role="status">Wskaż odpowiedź, która znaczy to samo.</p>' : ""}
      <ul class="pm-answers">${groups.map((g) => groupMarkup(g, groups)).join("") || '<li class="pm-answer is-zero"><p class="pm-text">Nikt nic nie wpisał</p></li>'}</ul>
      ${groups.length && empty.length ? `<p class="pm-empty">Bez odpowiedzi: ${names(empty)}.</p>` : ""}
      ${
        table.isScreen
          ? ""
          : `<div class="next-bar">
              ${game.cat > 0 ? `<button type="button" class="btn-quiet" id="back" ${off}>Wstecz</button>` : ""}
              <button type="button" class="btn btn-big" id="next" ${off}>${last ? "Punkty" : "Następna kategoria"}</button>
            </div>`
      }
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  if (moved) window.scrollTo(0, 0);
  bindNext();
  const root = app.querySelector(".pm-answers");
  root.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { vote, id, merge, mergeStart, mergeStop, split } = button.dataset;
    const { cat } = game;
    if (vote) table.dispatch({ t: "vote", cat, id, ok: vote === "none" ? null : vote === "yes" });
    else if (split) table.dispatch({ t: "split", cat, id: split });
    else if (merge) {
      const a = ui.merging;
      ui.merging = null;
      table.dispatch({ t: "same", cat, a, b: merge });
    } else {
      ui.merging = mergeStop === undefined ? mergeStart : null;
      renderReview();
    }
  });
}

function bindNext() {
  app.querySelector("#next")?.addEventListener("click", () => table.play({ t: "next" }));
  app.querySelector("#back")?.addEventListener("click", () => table.play({ t: "back" }));
  app.querySelector("#lobby")?.addEventListener("click", () => {
    if (Z.isLastRound(table.state) || confirm("Zakończyć grę przed ostatnią rundą? Punkty wrócą do zera.")) table.play({ t: "lobby" });
  });
}

// ---------- Punkty ----------

function renderTable() {
  const { ui, state } = table;
  const { game } = state;
  const rows = Z.standings(state);
  const last = Z.isLastRound(state);
  const best = rows.filter((row) => row.place === 1);
  const mine = table.me.id;
  const title = !last
    ? `Po rundzie ${game.round} z ${game.rounds}`
    : best.length > 1
      ? "Remis!"
      : best[0]?.id === mine
        ? "Wygrywasz!"
        : `Wygrywa ${escape(table.nameOf(best[0]?.id))}`;
  const off = table.online ? "" : "disabled";
  table.paint(`
    <section class="pm-table">
      <h1 class="end-title">${title}</h1>
      <ol class="standings">
        ${rows
          .map(
            (row) => `<li class="${row.id === mine ? "is-me" : ""}">
              <span class="st-place">${row.place}.</span>
              <span class="st-name">${escape(table.nameOf(row.id))}</span>
              <span>${row.total} <small class="pm-plus">+${row.round}</small></span>
            </li>`,
          )
          .join("")}
      </ol>
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Dalej prowadzi któryś z graczy na swoim telefonie.</p>'
            : last
              ? `<button type="button" class="btn btn-big" id="lobby" ${off}>Nowa gra</button><button type="button" class="btn-quiet" id="back" ${off}>Wróć do odpowiedzi</button>`
              : `<button type="button" class="btn btn-big" id="next" ${off}>Następna litera</button>
                 <button type="button" class="btn-quiet" id="back" ${off}>Wróć do odpowiedzi</button>
                 <button type="button" class="btn-quiet" id="lobby" ${off}>Zakończ grę</button>`
        }
      </div>
      <h2 class="pm-sub">Litera ${game.letter}</h2>
      <div class="pm-scroll" tabindex="0" role="region" aria-label="Punkty w tej rundzie">
        <table class="pm-grid">
          <thead><tr><th scope="col">Kategoria</th>${rows.map((row) => `<th scope="col">${escape(table.nameOf(row.id))}</th>`).join("")}</tr></thead>
          <tbody>
            ${game.cats
              .map(
                (cat, i) => `<tr><th scope="row">${escape(cat)}</th>${rows
                  .map((row) => `<td class="${row.by[i] ? "" : "is-zero"}">${escape(game.answers[row.id]?.[i] || "–")} <strong>${row.by[i] ?? 0}</strong></td>`)
                  .join("")}</tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  bindNext();
  if (ui.place !== `table:${game.round}`) {
    ui.place = `table:${game.round}`;
    window.scrollTo(0, 0);
  }
}

function render() {
  const { phase, game } = table.state;
  // Odpowiedzi, które nie zdążyły dojść przed końcem rundy.
  if (phase === "review" && table.ui.round === game.round && !table.ui.late) {
    table.ui.late = true;
    sendAnswers();
  }
  if (phase === "letter") table.ui.late = false;
  app.dataset.phase = phase;
  if (phase === "lobby") renderLobby();
  else if (phase === "letter") renderLetter();
  else if (phase === "play") renderPlay();
  else if (phase === "review") renderReview();
  else renderTable();
}

table.run();
