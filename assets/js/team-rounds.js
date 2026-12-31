// Wspólny silnik gier drużynowych na czas, w których telefon krąży między graczami
// (Zakazane Słowa, Kalambury). Gra podaje talię kart, wygląd karty i przyciski oceny,
// a silnik zajmuje się drużynami, kolejnością tur, zegarem, punktami i podsumowaniem.
//
// startTeamRounds({
//   gameId, title, lede, rules: [..], note,
//   categories: [{ id, name }]            // opcjonalnie: wybór kategorii kart
//   buildDeck(categoryIds) => [{ id, ... }]
//   renderCard(card) => html
//   cardLabel(card) => tekst w podsumowaniu tury
//   actions: [{ id, label, points, kind: "good" | "skip" | "bad" }]
//   intro(teamName, settings) => tekst przed turą
//   tilt: { down: actionId, up: actionId } // opcjonalnie: ocena przechyleniem telefonu (Na czole)
//   music: { tracks: [{ id, name }], silent, prepare(track, key), play(track, key), stop() }
//                                         // opcjonalnie: muzyka w trakcie tury (Para Rira Raj).
//                                         // key to numer tury: ten sam klucz to ten sam utwór,
//                                         // silent to id ścieżki bez dźwięku
// });

const TEAM_DEFAULTS = ["Lisy", "Żaby", "Sowy", "Jeże"];
const TEAM_COLORS = ["var(--team-a)", "var(--team-b)", "var(--team-c)", "var(--team-d)"];
const SECONDS = [30, 45, 60, 90];
const ROUNDS = [2, 3, 4, 5, 6];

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

function plural(n, one, few, many) {
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

const pointsText = (n) => `${n} ${plural(Math.abs(n), "punkt", "punkty", "punktów")}`;

// ---------- Dźwięk, wibracja, wygaszanie ekranu ----------

let audio = null;
function beep(frequency = 880, duration = 0.18, volume = 0.25) {
  try {
    audio ??= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + duration);
  } catch {
    // Brak dźwięku nie przeszkadza w grze.
  }
}

let wakeLock = null;
async function keepScreenOn(on) {
  try {
    if (on && !wakeLock && "wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}

// ---------- Przechylanie telefonu ----------
// Liczymy, gdzie patrzy ekran: składowa pionowa wektora prostopadłego do ekranu to cos(beta)·cos(gamma).
// 0 – telefon stoi pionowo (przy czole), dodatnia – ekran patrzy w sufit, ujemna – w podłogę.
// Działa tak samo w pionie i w poziomie, na iOS i Androidzie.

const RAD = Math.PI / 180;
function screenFacing(event) {
  if (event.beta == null || event.gamma == null) return null;
  return Math.cos(event.beta * RAD) * Math.cos(event.gamma * RAD);
}

async function askForMotion() {
  try {
    if (typeof DeviceOrientationEvent?.requestPermission === "function") {
      return (await DeviceOrientationEvent.requestPermission()) === "granted";
    }
    return "DeviceOrientationEvent" in window;
  } catch {
    return false;
  }
}

// ---------- Silnik ----------

export function startTeamRounds(config) {
  const app = document.getElementById("app");
  const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
  const stateKey = `${config.gameId}:stan`;
  const settingsKey = `${config.gameId}:ustawienia`;
  const seenKey = `${config.gameId}:widziane`;
  const actionById = Object.fromEntries(config.actions.map((a) => [a.id, a]));
  const timeoutAction = { id: "timeout", label: "Koniec czasu", points: 0, kind: "skip" };

  let settings = readJson(settingsKey) ?? {
    teams: TEAM_DEFAULTS.slice(0, 2),
    seconds: 60,
    rounds: 3,
    categories: config.categories?.map((c) => c.id) ?? [],
    music: config.music?.tracks[0].id,
  };
  let state = readJson(stateKey);
  let deck = state ? config.buildDeck(state.settings.categories) : [];
  // Karty pokazane na tym urządzeniu, od najdawniejszej. Lista zostaje po końcu gry,
  // żeby następna zaczynała od haseł, których jeszcze nie było.
  let seen = readJson(seenKey) ?? [];
  let ticker = null;
  let tiltArmed = false; // przechylenie liczy się dopiero po powrocie telefonu do pionu
  let tiltSeen = false;

  const save = () => writeJson(stateKey, state);
  const teamOf = (s) => s.turnIndex % s.settings.teams.length;
  const roundOf = (s) => Math.floor(s.turnIndex / s.settings.teams.length) + 1;
  const cardById = (id) => deck.find((c) => c.id === id);
  const teamStyle = (i) => `style="--team-color:${TEAM_COLORS[i]}"`;

  function drawCard() {
    const seenIds = new Set(seen);
    let fresh = deck.filter((c) => !seenIds.has(c.id));
    if (!fresh.length) {
      // Cała talia już była: wraca jej dawniejsza połowa, a ostatnio widziane hasła jeszcze czekają.
      const deckIds = new Set(deck.map((c) => c.id));
      const back = new Set(seen.filter((id) => deckIds.has(id)).slice(0, Math.ceil(deck.length / 2)));
      seen = seen.filter((id) => !back.has(id));
      fresh = deck.filter((c) => back.has(c.id));
    }
    const { id } = fresh[Math.floor(Math.random() * fresh.length)];
    seen.push(id);
    writeJson(seenKey, seen);
    return id;
  }

  // Po aktualizacji strony hasła z przerwanej tury może już nie być w talii. Wtedy tura dostaje nowe.
  if (state?.phase === "turn" && !cardById(state.turn.card)) {
    state.turn.card = drawCard();
    save();
  }

  function timeLeft() {
    const turn = state.turn;
    if (!turn) return 0;
    if (turn.pausedLeft != null) return turn.pausedLeft;
    return Math.max(0, turn.endsAt - Date.now());
  }

  const playMusic = () => config.music?.play(state.settings.music, state.turnIndex);
  const stopMusic = () => config.music?.stop();

  function stopTicker() {
    clearInterval(ticker);
    ticker = null;
  }

  // ---------- Ustawienia ----------

  function renderSetup() {
    stopTicker();
    keepScreenOn(false);
    document.title = START_TITLE;

    const teamFields = settings.teams
      .map(
        (name, i) => `
        <div class="team-field" ${teamStyle(i)}>
          <label class="sr" for="team-${i}">Nazwa drużyny ${i + 1}</label>
          <input class="text-input" id="team-${i}" name="team" maxlength="20" value="${escape(name)}" autocomplete="off">
          ${settings.teams.length > 2 ? `<button type="button" class="btn-quiet small" data-remove="${i}" aria-label="Usuń drużynę ${escape(name)}">Usuń</button>` : ""}
        </div>`,
      )
      .join("");

    const options = (values, current, name, label) =>
      values
        .map(
          (v) => `<label class="seg"><input type="radio" name="${name}" value="${v}" ${v === current ? "checked" : ""}><span>${label(v)}</span></label>`,
        )
        .join("");

    const categoryChecks = config.categories
      ? `<fieldset class="setting">
          <legend class="field-label">Kategorie haseł</legend>
          <div class="segs">${config.categories
            .map(
              (c) => `<label class="seg"><input type="checkbox" name="category" value="${c.id}" ${settings.categories.includes(c.id) ? "checked" : ""}><span>${escape(c.name)}</span></label>`,
            )
            .join("")}</div>
        </fieldset>`
      : "";

    const musicChoice = config.music
      ? `<fieldset class="setting">
          <legend class="field-label">Muzyka w słuchawkach</legend>
          <div class="segs">${config.music.tracks
            .map(
              (t) => `<label class="seg"><input type="radio" name="music" value="${t.id}" ${t.id === settings.music ? "checked" : ""}><span>${escape(t.name)}</span></label>`,
            )
            .join("")}</div>
        </fieldset>`
      : "";

    app.innerHTML = `
      <section class="start">
        <h1 class="start-title">${escape(config.title)}</h1>
        <p class="start-lede">${config.lede}</p>

        <form class="setup" novalidate>
          <fieldset class="setting">
            <legend class="field-label">Drużyny</legend>
            <div class="team-fields">${teamFields}</div>
            ${settings.teams.length < 4 ? '<button type="button" class="btn-quiet small" data-action="add-team">Dodaj drużynę</button>' : ""}
          </fieldset>

          <fieldset class="setting">
            <legend class="field-label">Czas na turę</legend>
            <div class="segs">${options(SECONDS, settings.seconds, "seconds", (v) => `${v} s`)}</div>
          </fieldset>

          <fieldset class="setting">
            <legend class="field-label">Liczba tur każdej drużyny</legend>
            <div class="segs">${options(ROUNDS, settings.rounds, "rounds", (v) => v)}</div>
          </fieldset>

          ${musicChoice}
          ${categoryChecks}

          <p class="form-error" id="setup-error" role="alert"></p>
          <button type="submit" class="btn btn-big">Zaczynamy</button>
        </form>

        <section class="rules" aria-labelledby="rules-title">
          <h2 id="rules-title">Jak grać</h2>
          <ol>${config.rules.map((r) => `<li>${r}</li>`).join("")}</ol>
          ${config.note ? `<p class="rules-note">${config.note}</p>` : ""}
        </section>
      </section>`;

    const form = app.querySelector(".setup");
    const readForm = () => {
      settings = {
        teams: [...form.querySelectorAll('[name="team"]')].map((input, i) => input.value.trim() || TEAM_DEFAULTS[i]),
        seconds: Number(form.seconds.value),
        rounds: Number(form.rounds.value),
        categories: [...form.querySelectorAll('[name="category"]:checked')].map((c) => c.value),
        music: form.music?.value,
      };
    };

    app.querySelector('[data-action="add-team"]')?.addEventListener("click", () => {
      readForm();
      settings.teams.push(TEAM_DEFAULTS[settings.teams.length]);
      renderSetup();
      app.querySelector(`#team-${settings.teams.length - 1}`)?.select();
    });
    app.querySelectorAll("[data-remove]").forEach((button) =>
      button.addEventListener("click", () => {
        readForm();
        settings.teams.splice(Number(button.dataset.remove), 1);
        renderSetup();
      }),
    );

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      readForm();
      if (config.categories && !settings.categories.length) {
        app.querySelector("#setup-error").textContent = "Zaznacz co najmniej jedną kategorię haseł.";
        return;
      }
      writeJson(settingsKey, settings);
      deck = config.buildDeck(settings.categories);
      state = {
        phase: "intro",
        settings: structuredClone(settings),
        scores: settings.teams.map(() => 0),
        turnIndex: 0,
        turn: null,
      };
      save();
      render();
    });
  }

  // ---------- Przed turą ----------

  function scoreboard(highlight) {
    const ranked = state.settings.teams.map((name, i) => ({ name, i, score: state.scores[i] }));
    return `<ul class="scoreboard">${ranked
      .map(
        (t) => `<li class="${t.i === highlight ? "is-next" : ""}" ${teamStyle(t.i)}><span class="sb-name">${escape(t.name)}</span><span class="sb-score">${t.score}</span></li>`,
      )
      .join("")}</ul>`;
  }

  function renderIntro() {
    stopTicker();
    keepScreenOn(false);
    const team = teamOf(state);
    const name = state.settings.teams[team];
    const hasMusic = config.music && state.settings.music !== config.music.silent;
    // Utwór powstaje chwilę wcześniej, żeby ruszył równo z zegarem.
    if (hasMusic) config.music.prepare(state.settings.music, state.turnIndex);
    app.innerHTML = `
      <section class="intro" ${teamStyle(team)}>
        <p class="round-label">Tura ${roundOf(state)} z ${state.settings.rounds}</p>
        <h1 class="intro-title">Teraz grają ${escape(name)}</h1>
        <p class="intro-text">${config.intro(escape(name), state.settings)}</p>
        ${hasMusic ? '<button type="button" class="btn-quiet sound-check" data-action="sound" aria-pressed="false">Sprawdź słuchawki</button>' : ""}
        <button type="button" class="btn btn-big" data-action="go">Start, ${state.settings.seconds} sekund</button>
        ${scoreboard(team)}
        <button type="button" class="btn-quiet small" data-action="quit">Przerwij grę</button>
      </section>`;

    app.querySelector('[data-action="sound"]')?.addEventListener("click", (event) => {
      const button = event.currentTarget;
      const on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", on);
      button.textContent = on ? "Zatrzymaj muzykę" : "Sprawdź słuchawki";
      if (on) playMusic();
      else stopMusic();
    });
    app.querySelector('[data-action="go"]').addEventListener("click", async () => {
      beep(660, 0.12, 0.15);
      if (config.tilt) {
        await askForMotion();
        tiltArmed = false;
        tiltSeen = false;
      }
      state.phase = "turn";
      state.turn = { endsAt: Date.now() + state.settings.seconds * 1000, pausedLeft: null, card: drawCard(), log: [] };
      save();
      render();
    });
    app.querySelector('[data-action="quit"]').addEventListener("click", quit);
  }

  // ---------- Tura ----------

  function renderTurn() {
    const team = teamOf(state);
    const card = cardById(state.turn.card);
    const paused = state.turn.pausedLeft != null;
    keepScreenOn(!paused);
    if (paused) stopMusic();
    else playMusic();

    const buttons = config.actions
      .map((a) => `<button type="button" class="act act-${a.kind}" data-result="${a.id}" ${paused ? "disabled" : ""}>${escape(a.label)}<span class="act-points">${a.points > 0 ? "+" : ""}${a.points}</span></button>`)
      .join("");
    const guessed = state.turn.log.filter((l) => actionById[l.result]?.points > 0).length;

    app.innerHTML = `
      <section class="turn-view ${paused ? "is-paused" : ""}" ${teamStyle(team)}>
        <div class="turn-head">
          <p class="turn-team">${escape(state.settings.teams[team])}</p>
          <p class="timer" aria-live="off"><span class="timer-num">0</span><span class="sr"> sekund</span></p>
          <p class="turn-count">Zgadnięte: ${guessed}</p>
        </div>
        <div class="timer-bar" aria-hidden="true"><span></span></div>
        <div class="cardview">${paused ? '<p class="paused-text">Pauza. Hasło jest ukryte.</p>' : config.renderCard(card)}</div>
        <div class="acts">${buttons}</div>
        ${config.tilt ? `<p class="tilt-hint ${tiltSeen ? "is-live" : ""}">Przechyl telefon w dół: ${escape(actionById[config.tilt.down].label.toLowerCase())}. W górę: ${escape(actionById[config.tilt.up].label.toLowerCase())}.<span class="tilt-off"> Ten telefon nie zgłasza ruchu, użyjcie przycisków.</span></p>` : ""}
        <div class="turn-foot">
          <button type="button" class="btn-quiet small" data-action="pause">${paused ? "Wznów" : "Pauza"}</button>
          <button type="button" class="btn-quiet small" data-action="end">Zakończ turę</button>
        </div>
      </section>`;

    app.querySelector(".acts").addEventListener("click", (event) => {
      const button = event.target.closest("[data-result]");
      if (!button || button.disabled) return;
      applyResult(button.dataset.result);
    });

    app.querySelector('[data-action="pause"]').addEventListener("click", () => {
      if (paused) {
        state.turn.endsAt = Date.now() + state.turn.pausedLeft;
        state.turn.pausedLeft = null;
      } else {
        state.turn.pausedLeft = timeLeft();
      }
      save();
      renderTurn();
    });

    app.querySelector('[data-action="end"]').addEventListener("click", () => {
      if (confirm("Zakończyć turę przed czasem?")) finishTurn(false);
    });

    updateTimer();
    stopTicker();
    ticker = setInterval(updateTimer, 200);
  }

  function applyResult(id) {
    const action = actionById[id];
    if (!action || state?.phase !== "turn" || state.turn.pausedLeft != null) return;
    if (action.kind === "good") beep(988, 0.1, 0.15);
    else if (action.kind === "bad") beep(220, 0.25, 0.2);
    else beep(440, 0.1, 0.12);
    navigator.vibrate?.(action.kind === "good" ? 60 : [30, 40, 30]);
    state.turn.log.push({ card: state.turn.card, result: action.id });
    state.turn.card = drawCard();
    save();
    renderTurn();
    // Krótki błysk całego ekranu: widać go nawet kątem oka, z telefonem przy czole.
    const view = app.querySelector(".turn-view");
    view?.classList.add(`flash-${action.kind}`);
    setTimeout(() => view?.classList.remove(`flash-${action.kind}`), 450);
  }

  if (config.tilt) {
    window.addEventListener("deviceorientation", (event) => {
      if (state?.phase !== "turn" || state.turn.pausedLeft != null) return;
      const facing = screenFacing(event);
      if (facing == null) return;
      if (!tiltSeen) {
        tiltSeen = true;
        app.querySelector(".tilt-hint")?.classList.add("is-live");
      }
      if (Math.abs(facing) < 0.35) {
        tiltArmed = true;
        return;
      }
      if (!tiltArmed || Math.abs(facing) < 0.7) return;
      tiltArmed = false;
      applyResult(facing < 0 ? config.tilt.down : config.tilt.up);
    });
  }

  let lastSecond = null;
  function updateTimer() {
    if (state?.phase !== "turn") return stopTicker();
    const left = timeLeft();
    const seconds = Math.ceil(left / 1000);
    const num = app.querySelector(".timer-num");
    if (num) num.textContent = seconds;
    const bar = app.querySelector(".timer-bar span");
    if (bar) bar.style.transform = `scaleX(${left / (state.settings.seconds * 1000)})`;
    app.querySelector(".turn-view")?.classList.toggle("is-hurry", seconds <= 5);
    if (state.turn.pausedLeft == null && seconds !== lastSecond && seconds <= 3 && seconds > 0) beep(520, 0.08, 0.12);
    lastSecond = seconds;
    if (left <= 0) finishTurn(true);
  }

  function finishTurn(timeUp) {
    stopTicker();
    if (timeUp) {
      beep(330, 0.6, 0.3);
      navigator.vibrate?.([200, 100, 200]);
    }
    // Karta, która była na ekranie, trafia do podsumowania jako niedokończona.
    state.turn.log.push({ card: state.turn.card, result: "timeout" });
    state.phase = "summary";
    save();
    render();
  }

  // ---------- Podsumowanie tury ----------

  function renderSummary() {
    keepScreenOn(false);
    const team = teamOf(state);
    const log = state.turn.log;
    const total = log.reduce((sum, l) => sum + (actionById[l.result]?.points ?? 0), 0);
    const cycle = [...config.actions.map((a) => a.id)];

    const rows = log
      .map((l, i) => {
        const action = actionById[l.result] ?? timeoutAction;
        return `<li>
          <button type="button" class="sum-row sum-${action.kind}" data-row="${i}">
            <span class="sum-card">${escape(config.cardLabel(cardById(l.card)))}</span>
            <span class="sum-result">${escape(action.label)}<span class="act-points">${action.points > 0 ? "+" : ""}${action.points}</span></span>
          </button>
        </li>`;
      })
      .join("");

    app.innerHTML = `
      <section class="summary" ${teamStyle(team)}>
        <p class="round-label">Koniec tury</p>
        <h1 class="intro-title">${escape(state.settings.teams[team])}: ${pointsText(total)}</h1>
        <p class="intro-text">Kliknij hasło, żeby poprawić ocenę, jeśli coś zostało źle zaznaczone.</p>
        <ul class="sum-list">${rows}</ul>
        <button type="button" class="btn btn-big" data-action="confirm">Zatwierdź punkty</button>
      </section>`;

    app.querySelector(".sum-list").addEventListener("click", (event) => {
      const row = event.target.closest("[data-row]");
      if (!row) return;
      const entry = log[Number(row.dataset.row)];
      const at = cycle.indexOf(entry.result);
      entry.result = cycle[(at + 1) % cycle.length];
      save();
      renderSummary();
      app.querySelector(`[data-row="${row.dataset.row}"]`)?.focus();
    });

    app.querySelector('[data-action="confirm"]').addEventListener("click", () => {
      state.scores[team] += total;
      state.turnIndex++;
      state.turn = null;
      state.phase = state.turnIndex >= state.settings.rounds * state.settings.teams.length ? "final" : "intro";
      save();
      render();
    });
  }

  // ---------- Koniec gry ----------

  function renderFinal() {
    keepScreenOn(false);
    const ranked = state.settings.teams
      .map((name, i) => ({ name, i, score: state.scores[i] }))
      .sort((a, b) => b.score - a.score);
    const best = ranked[0].score;
    const winners = ranked.filter((t) => t.score === best);
    const headline = winners.length > 1
      ? `Remis: ${winners.map((w) => escape(w.name)).join(" i ")}`
      : `Wygrywają ${escape(winners[0].name)}`;

    app.innerHTML = `
      <section class="final" ${teamStyle(winners[0].i)}>
        <p class="round-label">Koniec gry</p>
        <h1 class="intro-title">${headline}</h1>
        <ol class="ranking">${ranked
          .map((t) => `<li ${teamStyle(t.i)}><span class="sb-name">${escape(t.name)}</span><span class="sb-score">${pointsText(t.score)}</span></li>`)
          .join("")}</ol>
        <div class="final-actions">
          <button type="button" class="btn btn-big" data-action="again">Zagrajcie jeszcze raz</button>
          <button type="button" class="btn-quiet" data-action="setup">Zmień ustawienia</button>
        </div>
      </section>`;

    app.querySelector('[data-action="again"]').addEventListener("click", () => {
      state = { ...state, phase: "intro", scores: state.settings.teams.map(() => 0), turnIndex: 0, turn: null };
      save();
      render();
    });
    app.querySelector('[data-action="setup"]').addEventListener("click", () => {
      state = null;
      save();
      render();
    });
  }

  function quit() {
    if (!confirm("Przerwać grę? Wyniki zostaną skasowane.")) return;
    state = null;
    save();
    render();
  }

  function render() {
    window.scrollTo(0, 0);
    if (state?.phase !== "turn") stopMusic();
    if (!state) return renderSetup();
    if (state.phase === "intro") return renderIntro();
    if (state.phase === "turn") return renderTurn();
    if (state.phase === "summary") return renderSummary();
    return renderFinal();
  }

  document.addEventListener("visibilitychange", () => {
    if (state?.phase !== "turn") return stopMusic();
    const running = state.turn.pausedLeft == null;
    if (document.visibilityState === "visible") {
      keepScreenOn(running);
      if (running) playMusic();
    } else {
      stopMusic();
    }
  });

  render();
}
