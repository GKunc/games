// Rewolwer: drużyny na zmianę dostają po jednym słowie skojarzenia do tego samego hasła.
// Kto pierwszy zgadnie, bierze punkty. Każda podpowiedź to wystrzelony nabój: im później, tym mniej punktów.

import { WORDS } from "./hasla.js";

const app = document.getElementById("app");
const START_TITLE = document.title; // tytuł z HTML, dłuższy, dla wyszukiwarek
const STATE_KEY = "rewolwer:stan";
const SETTINGS_KEY = "rewolwer:ustawienia";
const TEAM_DEFAULTS = ["Lisy", "Żaby", "Sowy", "Jeże"];
const TEAM_COLORS = ["var(--team-a)", "var(--team-b)", "var(--team-c)", "var(--team-d)"];
const ROUNDS = [5, 8, 10, 15];
const CHAMBERS = 10; // tyle podpowiedzi na hasło, pierwsza warta 10 punktów

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const teamStyle = (i) => `style="--team-color:${TEAM_COLORS[i]}"`;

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

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function plural(n, one, few, many) {
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many;
}

const pointsText = (n) => `${n} ${plural(Math.abs(n), "punkt", "punkty", "punktów")}`;

let audio = null;
function beep(frequency, duration = 0.12, volume = 0.15) {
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
    // Brak dźwięku nie przeszkadza.
  }
}

// ---------- Stan ----------
// state: {
//   settings: { teams, rounds },
//   scores, order, pos, word, number (które hasło, od 0),
//   clue (ile podpowiedzi już padło przy tym haśle), hidden,
//   phase: "ready" | "play" | "result" | "final",
//   result: { team | null, points, word }, undo: poprzedni stan przy wyniku
// }

let settings = readJson(SETTINGS_KEY) ?? { teams: TEAM_DEFAULTS.slice(0, 2), rounds: 8 };
let state = readJson(STATE_KEY);

const save = () => writeJson(STATE_KEY, state);
const teamCount = () => state.settings.teams.length;
const starterOf = (number) => number % teamCount();
const currentTeam = () => (starterOf(state.number) + state.clue) % teamCount();
const pointsNow = () => CHAMBERS - state.clue;

function drawWord() {
  if (state.pos >= state.order.length) {
    state.order = shuffle([...WORDS]);
    state.pos = 0;
  }
  return state.order[state.pos++];
}

// ---------- Ustawienia ----------

function renderSetup() {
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

  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Rewolwer</h1>
      <p class="start-lede">Wszyscy podpowiadający widzą to samo hasło. Drużyny na zmianę dostają po jednym słowie skojarzenia. Kto pierwszy zgadnie, bierze punkty, a każdy kolejny strzał jest wart mniej.</p>

      <form class="setup" novalidate>
        <fieldset class="setting">
          <legend class="field-label">Drużyny</legend>
          <div class="team-fields">${teamFields}</div>
          ${settings.teams.length < 4 ? '<button type="button" class="btn-quiet small" data-action="add-team">Dodaj drużynę</button>' : ""}
        </fieldset>

        <fieldset class="setting">
          <legend class="field-label">Liczba haseł w grze</legend>
          <div class="segs">${ROUNDS.map((v) => `<label class="seg"><input type="radio" name="rounds" value="${v}" ${v === settings.rounds ? "checked" : ""}><span>${v}</span></label>`).join("")}</div>
        </fieldset>

        <button type="submit" class="btn btn-big">Zaczynamy</button>
      </form>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Każda drużyna wybiera jednego podpowiadającego. Podpowiadający siadają razem przy telefonie, reszta nie patrzy na ekran. Przy każdym haśle podpowiadają inne osoby.</li>
          <li>Podpowiadający drużyny, która zaczyna, mówi jedno słowo kojarzące się z hasłem. Jego drużyna ma jedną próbę odpowiedzi.</li>
          <li>Jeśli zgadnie, naciskacie „Zgadli” i drużyna dostaje tyle punktów, ile naboi zostało w bębenku. Jeśli nie, naciskacie „Nie zgadli” i podpowiedź dostaje następna drużyna, już za punkt mniej.</li>
          <li>Podpowiedź to jedno słowo, bez gestów, bez części hasła i bez słów z tym samym rdzeniem. Złamanie zasady to stracona kolejka.</li>
          <li>Gdy w bębenku skończą się naboje, hasło przepada. Wygrywa drużyna z największą liczbą punktów po ostatnim haśle.</li>
        </ol>
        <p class="rules-note">W grze jest ${WORDS.length} haseł. Przy każdym nowym haśle zaczyna kolejna drużyna.</p>
      </section>
    </section>`;

  const form = app.querySelector(".setup");
  const readForm = () => {
    settings = {
      teams: [...form.querySelectorAll('[name="team"]')].map((input, i) => input.value.trim() || TEAM_DEFAULTS[i]),
      rounds: Number(form.rounds.value),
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
    writeJson(SETTINGS_KEY, settings);
    state = {
      settings: structuredClone(settings),
      scores: settings.teams.map(() => 0),
      order: shuffle([...WORDS]),
      pos: 0,
      word: null,
      number: 0,
      clue: 0,
      hidden: false,
      phase: "ready",
      result: null,
    };
    state.word = drawWord();
    save();
    render();
  });
}

// ---------- Wspólne kawałki ----------

function scoreboard(highlight) {
  return `<ul class="scoreboard">${state.settings.teams
    .map(
      (name, i) => `<li class="${i === highlight ? "is-next" : ""}" ${teamStyle(i)}><span class="sb-name">${escape(name)}</span><span class="sb-score">${state.scores[i]}</span></li>`,
    )
    .join("")}</ul>`;
}

function cylinder() {
  const left = pointsNow();
  const chambers = Array.from({ length: CHAMBERS }, (_, i) => {
    const angle = (360 / CHAMBERS) * i;
    const fired = i < state.clue;
    return `<span class="chamber ${fired ? "is-fired" : ""} ${i === state.clue ? "is-next" : ""}" style="--angle:${angle}deg"></span>`;
  }).join("");
  return `
    <div class="cylinder" role="img" aria-label="W bębenku ${left} z ${CHAMBERS} naboi">
      ${chambers}
      <span class="cylinder-points"><strong>${left}</strong><span>pkt</span></span>
    </div>`;
}

// ---------- Przed hasłem ----------

function renderReady() {
  const starter = starterOf(state.number);
  document.title = "Rewolwer – Wieczór Gier";
  app.innerHTML = `
    <section class="intro" ${teamStyle(starter)}>
      <p class="round-label">Hasło ${state.number + 1} z ${state.settings.rounds}</p>
      <h1 class="intro-title">Zaczynają ${escape(state.settings.teams[starter])}</h1>
      <p class="intro-text">Wybierzcie nowych podpowiadających, po jednym z każdej drużyny. Tylko oni patrzą na ekran, reszta odwraca wzrok.</p>
      <button type="button" class="btn btn-big" data-action="show">Pokaż hasło</button>
      ${scoreboard(starter)}
      <button type="button" class="btn-quiet small" data-action="quit">Przerwij grę</button>
    </section>`;
  app.querySelector('[data-action="show"]').addEventListener("click", () => {
    state.phase = "play";
    state.hidden = false;
    save();
    render();
  });
  app.querySelector('[data-action="quit"]').addEventListener("click", quit);
}

// ---------- Strzelanie podpowiedziami ----------

function renderPlay() {
  const team = currentTeam();
  const name = state.settings.teams[team];
  const points = pointsNow();
  document.title = `${name}: podpowiedź – Rewolwer`;

  app.innerHTML = `
    <section class="revolver" ${teamStyle(team)}>
      <div class="secret ${state.hidden ? "is-hidden" : ""}">
        <p class="secret-label">Hasło</p>
        <p class="secret-word">${state.hidden ? "Hasło zasłonięte" : escape(state.word)}</p>
        <button type="button" class="btn-quiet small" data-action="hide">${state.hidden ? "Odsłoń" : "Zasłoń"}</button>
      </div>

      <div class="shooter">
        ${cylinder()}
        <div class="shooter-text">
          <p class="round-label">Podpowiedź ${state.clue + 1} z ${CHAMBERS}</p>
          <h1 class="shooter-team">Podpowiadają ${escape(name)}</h1>
          <p class="intro-text">Jedno słowo, potem jedna próba odpowiedzi drużyny.</p>
        </div>
      </div>

      <div class="acts">
        <button type="button" class="act act-good" data-action="hit">Zgadli<span class="act-points">+${points}</span></button>
        <button type="button" class="act act-skip" data-action="miss">Nie zgadli<span class="act-points">${points > 1 ? `dalej za ${points - 1}` : "hasło przepada"}</span></button>
      </div>

      <div class="turn-foot">
        <button type="button" class="btn-quiet small" data-action="swap">Wymień hasło</button>
        <button type="button" class="btn-quiet small" data-action="back" ${state.clue === 0 ? "disabled" : ""}>Cofnij strzał</button>
      </div>
      ${scoreboard(team)}
    </section>`;

  app.querySelector('[data-action="hide"]').addEventListener("click", () => {
    state.hidden = !state.hidden;
    save();
    renderPlay();
  });

  app.querySelector('[data-action="hit"]').addEventListener("click", () => {
    beep(988, 0.12, 0.18);
    navigator.vibrate?.(80);
    const undo = { clue: state.clue, hidden: state.hidden };
    state.scores[team] += points;
    state.result = { team, points, word: state.word, undo };
    state.phase = "result";
    save();
    render();
  });

  app.querySelector('[data-action="miss"]').addEventListener("click", () => {
    beep(180, 0.18, 0.2);
    state.clue++;
    if (state.clue >= CHAMBERS) {
      state.result = { team: null, points: 0, word: state.word, undo: { clue: CHAMBERS - 1, hidden: state.hidden } };
      state.phase = "result";
    }
    save();
    render();
  });

  app.querySelector('[data-action="back"]').addEventListener("click", () => {
    if (state.clue === 0) return;
    state.clue--;
    save();
    renderPlay();
  });

  app.querySelector('[data-action="swap"]').addEventListener("click", () => {
    if (!confirm("Wymienić hasło na nowe? Podpowiedzi do tego hasła przepadną, punkty się nie zmienią.")) return;
    state.word = drawWord();
    state.clue = 0;
    state.hidden = false;
    save();
    renderPlay();
  });
}

// ---------- Wynik hasła ----------

function renderResult() {
  const { team, points, word } = state.result;
  const last = state.number + 1 >= state.settings.rounds;
  const title = team == null ? "Nikt nie zgadł" : `${escape(state.settings.teams[team])}: +${pointsText(points)}`;
  app.innerHTML = `
    <section class="summary" ${team == null ? "" : teamStyle(team)}>
      <p class="round-label">Hasło ${state.number + 1} z ${state.settings.rounds}</p>
      <h1 class="intro-title">${title}</h1>
      <p class="reveal-word">${escape(word)}</p>
      ${scoreboard(-1)}
      <button type="button" class="btn btn-big" data-action="next">${last ? "Zobacz wyniki" : "Następne hasło"}</button>
      <button type="button" class="btn-quiet small" data-action="undo">Pomyłka, wróć do hasła</button>
    </section>`;

  app.querySelector('[data-action="next"]').addEventListener("click", () => {
    state.number++;
    state.result = null;
    state.clue = 0;
    state.hidden = false;
    if (state.number >= state.settings.rounds) {
      state.phase = "final";
    } else {
      state.word = drawWord();
      state.phase = "ready";
    }
    save();
    render();
  });

  app.querySelector('[data-action="undo"]').addEventListener("click", () => {
    if (team != null) state.scores[team] -= points;
    state.clue = state.result.undo.clue;
    state.hidden = state.result.undo.hidden;
    state.result = null;
    state.phase = "play";
    save();
    render();
  });
}

// ---------- Koniec gry ----------

function renderFinal() {
  const ranked = state.settings.teams.map((name, i) => ({ name, i, score: state.scores[i] })).sort((a, b) => b.score - a.score);
  const winners = ranked.filter((t) => t.score === ranked[0].score);
  const headline = winners.length > 1 ? `Remis: ${winners.map((w) => escape(w.name)).join(" i ")}` : `Wygrywają ${escape(winners[0].name)}`;
  app.innerHTML = `
    <section class="final" ${teamStyle(winners[0].i)}>
      <p class="round-label">Koniec gry</p>
      <h1 class="intro-title">${headline}</h1>
      <ol class="ranking">${ranked.map((t) => `<li ${teamStyle(t.i)}><span class="sb-name">${escape(t.name)}</span><span class="sb-score">${pointsText(t.score)}</span></li>`).join("")}</ol>
      <div class="final-actions">
        <button type="button" class="btn btn-big" data-action="again">Zagrajcie jeszcze raz</button>
        <button type="button" class="btn-quiet" data-action="setup">Zmień ustawienia</button>
      </div>
    </section>`;
  app.querySelector('[data-action="again"]').addEventListener("click", () => {
    state = { ...state, scores: state.settings.teams.map(() => 0), number: 0, clue: 0, hidden: false, phase: "ready", result: null };
    state.word = drawWord();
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
  document.title = "Rewolwer – Wieczór Gier";
  if (!state) return renderSetup();
  if (state.phase === "ready") return renderReady();
  if (state.phase === "play") return renderPlay();
  if (state.phase === "result") return renderResult();
  return renderFinal();
}

render();
