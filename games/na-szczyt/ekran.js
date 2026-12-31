// Widoki wspólnego ekranu (telewizor, laptop). Każdy to { key, html, bind?, update? }:
// dopóki key się nie zmienia, strona nie jest rysowana od nowa, tylko poprawiana przez update.
// Odpowiedzi, głosy i cele zagrywek pokazują się dopiero po zakończeniu etapu.

import * as Z from "./zasady.js";
import { LETTERS, escape, fmt, pts, steps, mark, badge, icon, trail, timer } from "./wspolne.js";
import { mountain, place, climb } from "./gora.js";
import { qrSvg } from "../../assets/js/qr.js";

const person = (state, id) => state.players[id] ?? { name: "ktoś", color: 0 };
const tag = (p) => `${badge(p)}<span>${escape(p.name)}</span>`;

// Pasek na dole: kto już skończył bieżący etap.
function crew(state) {
  const waiting = Z.waitingFor(state);
  const who = new Set(Z.inRound(state));
  return Object.entries(state.players)
    .map(([id, p]) => {
      const done = waiting && who.has(id) && !waiting.includes(id);
      const note = !who.has(id) ? "od następnej rundy" : done ? "gotowe" : "";
      return `<li class="${done ? "is-done" : ""}">${tag(p)}${note ? `<small>${done ? '<span aria-hidden="true">✓</span><span class="sr">gotowe</span>' : note}</small>` : ""}</li>`;
    })
    .join("");
}
const updateCrew = (state) => (root) => {
  const el = root.querySelector(".crew");
  const html = crew(state);
  if (el && el.dataset.html !== html) el.innerHTML = el.dataset.html = html;
};

function frame(state, code, body, { withTimer = true, withCrew = true, cls = "" } = {}) {
  return `
    <section class="tv ${cls}">
      <header class="tv-head">
        <p class="tv-title">Na szczyt</p>
        ${state.game ? trail(state.game.round) : ""}
        <p class="tv-code">Kod <strong>${code}</strong></p>
        <button type="button" class="btn-quiet tv-menu" data-music></button>
        <button type="button" class="btn-quiet tv-menu" data-menu>Menu</button>
      </header>
      <div class="tv-body">${body}</div>
      ${withCrew || withTimer ? `<footer class="tv-foot">${withCrew ? '<ul class="crew"></ul>' : "<span></span>"}${withTimer ? timer() : ""}</footer>` : ""}
    </section>`;
}

// ---------- Poczekalnia i plan ----------

function lobby(state, { code, link }) {
  const address = `${location.host}${location.pathname}`.replace(/index\.html$/, "").replace(/\/$/, "");
  return {
    key: "tv-lobby",
    html: frame(
      state,
      code,
      `<div class="tv-lobby">
        <div>
          <h1 class="tv-huge">Na szczyt</h1>
          <div class="tv-join">
            ${qrSvg(link, "Kod QR z linkiem do pokoju")}
            <div>
              <p class="tv-lead">Zeskanujcie kod aparatem telefonu</p>
              <p class="tv-lead">albo otwórzcie</p>
              <p class="tv-address">${escape(address).replaceAll("/", "/<wbr>")}</p>
              <p class="tv-lead">i wpiszcie</p>
              <p class="tv-bigcode">${code}</p>
            </div>
          </div>
        </div>
        <div class="tv-team">
          <h2>Wyprawa <span class="team-count"></span></h2>
          <ul class="team"></ul>
          <button type="button" class="btn btn-big" data-start>Ruszamy</button>
          <p class="team-note"></p>
        </div>
      </div>`,
      { withTimer: false, withCrew: false },
    ),
    update(root) {
      const people = Object.values(state.players);
      root.querySelector(".team-count").textContent = `${people.length} z ${Z.MAX_PLAYERS}`;
      const html = people.map((p) => `<li>${tag(p)}</li>`).join("") || '<li class="is-empty">Czekamy na pierwszą osobę.</li>';
      const list = root.querySelector(".team");
      if (list.dataset.html !== html) list.innerHTML = list.dataset.html = html;
      root.querySelector("[data-start]").disabled = !Z.canStart(state);
      root.querySelector(".team-note").textContent =
        people.length < Z.MIN_PLAYERS ? `Potrzeba co najmniej ${Z.MIN_PLAYERS} osób z telefonami.` : "Zacząć można tutaj albo na dowolnym telefonie.";
    },
  };
}

function start(state, { code }) {
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-center">
        <h1 class="tv-big">Plan wyprawy</h1>
        <ol class="plan">
          <li><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg><div><strong>9 pytań</strong>Kategorię wybieracie w głosowaniu. Przed pytaniem możecie sobie nawzajem przeszkodzić.</div></li>
          <li><svg viewBox="0 0 24 24"><path d="M12 1l11 11-11 11L1 12z"/></svg><div><strong>2 wyzwania</strong>Zadania na czas, każdy na swoim telefonie.</div></li>
          <li><svg viewBox="0 0 24 24"><path d="M0 22L12 1l12 21z"/></svg><div><strong>Wspinaczka</strong>Im więcej punktów, tym wyżej zaczynacie. Wygrywa pierwsza osoba na szczycie.</div></li>
        </ol>
      </div>`,
    ),
    update: updateCrew(state),
  };
}

// ---------- Runda z pytaniem ----------

const board = (name, n, cls = "", extra = "") =>
  `<li class="sign ${cls}"><div class="sign-board">${mark(n)}<span>${escape(name)}</span></div>${extra}</li>`;

function vote(state, { code }) {
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-center">
        <h1 class="tv-big">Dokąd idziemy?</h1>
        <ul class="signpost">${state.game.cats.map((id, n) => board(Z.categoryName(id), n)).join("")}</ul>
      </div>`,
    ),
    update: updateCrew(state),
  };
}

function voted(state, { code }) {
  const { cats, votes, cat, tie } = state.game;
  const none = !Object.keys(votes).length;
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-center">
        <h1 class="tv-big">${escape(Z.categoryName(cat))}</h1>
        <ul class="signpost">${cats
          .map((id, n) => {
            const voters = Object.keys(votes).filter((v) => votes[v] === n && state.players[v]);
            return board(Z.categoryName(id), n, id === cat ? "is-chosen" : "is-faded", `<span class="voters">${voters.map((v) => badge(person(state, v))).join("")}</span>`);
          })
          .join("")}</ul>
        <p class="tv-note">${none ? "Nikt nie zagłosował, drogę wskazał los." : tie ? "Remis, drogę wskazał los." : ""}</p>
      </div>`,
      { withTimer: false, withCrew: false },
    ),
  };
}

function tricks(state, { code }) {
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-center">
        <p class="tv-kicker">${escape(Z.categoryName(state.game.cat))}</p>
        <h1 class="tv-big">Komu utrudnić drogę?</h1>
        <ul class="trick-list">${Object.entries(Z.TRICKS)
          .map(([k, t]) => `<li>${icon(k)}<strong>${t.name}</strong><span>${t.text}</span></li>`)
          .join("")}</ul>
      </div>`,
    ),
    update: updateCrew(state),
  };
}

// Kto w kogo czym rzucił.
function hitsRow(state) {
  const { hits = {}, echo = [] } = state.game;
  const rows = Object.entries(hits).flatMap(([target, list]) => list.map((h) => ({ ...h, target })));
  if (!rows.length && !echo.length) return "";
  return `<ul class="hits">
    ${echo.length ? `<li class="hit-echo">${icon("echo")}<span>Echo: punkty razy dwa</span></li>` : ""}
    ${rows.map((h) => `<li>${badge(person(state, h.by))}${icon(h.k)}<span aria-hidden="true">→</span>${badge(person(state, h.target))}<span class="sr">${escape(person(state, h.by).name)}: ${Z.TRICKS[h.k].name} dla ${escape(person(state, h.target).name)}</span></li>`).join("")}
  </ul>`;
}

const kicker = (state) =>
  Z.isFinal(state)
    ? `Wspinaczka, pytanie ${state.game.final} z ${Z.FINAL_QUESTIONS}. ${escape(Z.categoryName(state.game.question.cat))}`
    : escape(Z.categoryName(state.game.question.cat));

function question(state, { code }) {
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-question">
        <p class="tv-kicker">${kicker(state)}</p>
        <h1 class="tv-q ${state.game.question.q.length > 110 ? "is-long" : ""}">${escape(state.game.question.q)}</h1>
        <p class="tv-note q-note"></p>
        ${hitsRow(state)}
      </div>`,
    ),
    bind: (root) => ({
      tick(left) {
        const reading = left > Z.ANSWER_TIME;
        const note = root.querySelector(".q-note");
        const text = reading ? "Odpowiedzi zaraz pojawią się na telefonach." : "Odpowiadajcie na telefonach.";
        if (note.textContent !== text) note.textContent = text;
      },
    }),
    update: updateCrew(state),
  };
}

function answersList(state) {
  const { question: q, answers, gains } = state.game;
  return `<ul class="tv-answers">${q.a
    .map((text, c) => {
      const who = Object.keys(answers).filter((id) => answers[id].c === c && state.players[id]).sort((a, b) => answers[a].ms - answers[b].ms);
      const right = c === q.ok;
      return `<li class="${right ? "is-right" : "is-wrong"}">
        ${mark(c, LETTERS[c])}<span class="tv-answer-text">${escape(text)}${right ? '<span class="sr"> (dobra odpowiedź)</span>' : ""}</span>
        <span class="voters">${who.map((id) => `<span class="voter">${badge(person(state, id))}${right && gains[id] && !Z.isFinal(state) ? `+${fmt(gains[id])}` : ""}</span>`).join("")}</span>
      </li>`;
    })
    .join("")}</ul>`;
}

function reveal(state, { code }) {
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-question is-reveal">
        <p class="tv-kicker">${kicker(state)}</p>
        <h1 class="tv-q">${escape(state.game.question.q)}</h1>
        ${answersList(state)}
      </div>`,
      { withTimer: false, withCrew: false },
    ),
  };
}

function table(state, unit) {
  const sorted = Z.ranking(state);
  const place = Z.places(sorted);
  const best = Math.max(1, sorted[0]?.score ?? 1);
  return `<ol class="tv-table">${sorted
    .map((p, n) => {
      const gain = state.game.gains[p.id];
      return `<li>
        <span class="tt-place">${place[n]}.</span>${badge(p)}<span class="tt-name">${escape(p.name)}</span>
        <span class="tt-bar"><i class="c${p.color}" style="width:${(100 * p.score) / best}%"></i></span>
        <span class="tt-gain">${gain ? `+${fmt(gain)}` : ""}</span><span class="tt-score">${fmt(p.score)}</span>
      </li>`;
    })
    .join("")}</ol>${unit ? `<p class="tv-note">${unit}</p>` : ""}`;
}

const NEXT = { q: "Za chwilę następne pytanie", w: "Za chwilę wyzwanie", f: "Za chwilę wspinaczka na szczyt" };
const nextNote = (state) => NEXT[Z.SCHEDULE[state.game.round + 1]] ?? "";

function scores(state, { code }) {
  return {
    key: `tv-${state.stage}`,
    html: frame(state, code, `<div class="tv-center"><h1 class="tv-big">Tabela</h1>${table(state, nextNote(state))}</div>`, { withTimer: false, withCrew: false }),
  };
}

// ---------- Wyzwanie ----------

function brief(state, { code }) {
  const { kind, title } = state.game.challenge;
  const c = Z.CHALLENGES[kind];
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-center">
        <p class="tv-kicker">Wyzwanie</p>
        <h1 class="tv-huge">${c.name}</h1>
        ${title ? `<p class="tv-theme">${escape(title)}</p>` : ""}
        <p class="tv-lead">${c.how}</p>
        <p class="tv-lead">${c.time / 1000} sekund, ${pts(c.points)} za każde dobre rozwiązanie. Błąd blokuje telefon na sekundę.</p>
      </div>`,
    ),
    update: updateCrew(state),
  };
}

function challenge(state, { code }) {
  const { kind, title } = state.game.challenge;
  const c = Z.CHALLENGES[kind];
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-center">
        <h1 class="tv-big">${escape(title || c.name)}</h1>
        <ul class="race">${Z.inRound(state)
          .map((id) => `<li data-id="${escape(id)}">${tag(person(state, id))}<span class="race-track"><i class="c${person(state, id).color}"></i></span><strong>0</strong></li>`)
          .join("")}</ul>
      </div>`,
      { withCrew: false },
    ),
    update(root) {
      for (const li of root.querySelectorAll(".race li")) {
        const p = state.game.progress[li.dataset.id];
        li.hidden = !state.players[li.dataset.id];
        li.classList.toggle("is-done", Boolean(p?.end));
        li.querySelector("i").style.width = `${(100 * (p?.good ?? 0)) / c.tasks}%`;
        li.querySelector("strong").textContent = p?.good ?? 0;
      }
    },
  };
}

function result(state, { code }) {
  const c = Z.CHALLENGES[state.game.challenge.kind];
  return {
    key: `tv-${state.stage}`,
    html: frame(state, code, `<div class="tv-center"><h1 class="tv-big">Po wyzwaniu: ${c.name.replace("?", "")}</h1>${table(state, nextNote(state))}</div>`, { withTimer: false, withCrew: false }),
  };
}

// ---------- Finał ----------

const legend = (state, note = {}) => `<ol class="legend">${Z.ranking(state)
  .map((p) => `<li>${tag(p)}<strong>${p.step}</strong><small class="${note[p.id] === "źle" ? "is-off" : ""}">${note[p.id] ?? ""}</small></li>`)
  .join("")}</ol>`;

const standing = (state) => Object.fromEntries(Object.entries(state.players).map(([id, p]) => [id, p.step]));
const people = (state) => Object.entries(state.players).map(([id, p]) => ({ id, ...p }));

function finalBrief(state, { code }) {
  return {
    key: `tv-${state.stage}:${Object.keys(state.players).join()}`,
    html: frame(
      state,
      code,
      `<div class="tv-mountain">${mountain(people(state))}${legend(state)}
        <div class="mt-info"><h1>Wspinaczka</h1><p>Najszybsza dobra odpowiedź to ${steps(4)} w górę, druga 3, trzecia 2, każda następna 1.</p><p>W schronisku czeka zagrywka.</p></div>
      </div>`,
    ),
    bind: (root) => void place(root.querySelector(".mountain"), standing(state)),
    update: updateCrew(state),
  };
}

function finalTricks(state, { code }) {
  const holders = Object.keys(state.game.hands).filter((id) => state.players[id]);
  return {
    key: `tv-${state.stage}:${Object.keys(state.players).join()}`,
    html: frame(
      state,
      code,
      `<div class="tv-mountain">${mountain(people(state))}${legend(state)}
        <div class="mt-info"><h1>Schronisko</h1><p>${holders.length === 1 ? "Zagrywkę ma" : "Zagrywki mają"}: ${escape(holders.map((id) => person(state, id).name).join(", "))}.</p></div>
      </div>`,
      { withCrew: false },
    ),
    bind: (root) => void place(root.querySelector(".mountain"), standing(state)),
  };
}

function climbing(state, { code }) {
  const { question: q, from, found, gains, winner, order, answers } = state.game;
  const note = Object.fromEntries(
    Object.keys(state.players).map((id) => [id, `${gains[id] ? `+${gains[id]}` : answers[id] ? "źle" : ""}${found[id] ? " i zagrywka" : ""}`]),
  );
  return {
    key: `tv-${state.stage}:${Object.keys(state.players).join()}`,
    html: frame(
      state,
      code,
      `<div class="tv-mountain">${mountain(people(state))}${legend(state, note)}
        <div class="mt-info"><p class="mt-q">${escape(q.q)}</p><p class="mt-right">${mark(q.ok, LETTERS[q.ok])}<strong>${escape(q.a[q.ok])}</strong></p>
        <p>${winner && state.players[winner] ? `${escape(person(state, winner).name)} zdobywa szczyt!` : order.length ? "" : "Nikt nie trafił, wszyscy stoją w miejscu."}</p></div>
      </div>`,
      { withTimer: false, withCrew: false },
    ),
    bind(root) {
      const to = standing(state);
      return { destroy: climb(root.querySelector(".mountain"), { ...to, ...from }, to, 1200) };
    },
  };
}

function end(state, { code }) {
  const { result: list, summit } = state.game;
  const winners = list.filter((p) => p.place === 1);
  return {
    key: `tv-${state.stage}`,
    html: frame(
      state,
      code,
      `<div class="tv-mountain is-end">${mountain(list)}
        <ol class="legend">${list.map((p) => `<li><b>${p.place}.</b>${tag(p)}<strong>${p.step}</strong></li>`).join("")}</ol>
        <div class="mt-info"><p class="tv-kicker">${summit ? "Szczyt zdobyty" : "Najwyżej na górze"}</p>
          <h1 class="mt-winner">${escape(winners.map((p) => p.name).join(" i "))}</h1>
          <p>${winners.length > 1 ? "Remis, wygrywacie razem." : `Zwycięski stopień: ${winners[0]?.step ?? 0} z ${Z.SUMMIT}.`}</p>
          <button type="button" class="btn btn-big" data-start>Jeszcze raz</button></div>
      </div>`,
      { withTimer: false, withCrew: false },
    ),
    bind: (root) => void place(root.querySelector(".mountain"), Object.fromEntries(list.map((p) => [p.id, p.step]))),
    update: (root) => void (root.querySelector("[data-start]").disabled = !Z.canStart(state)),
  };
}

const VIEWS = { lobby, start, vote, voted, tricks, question, reveal, scores, brief, challenge, result, finalBrief, finalTricks, climb: climbing, end };
export const screenView = (state, ctx) => VIEWS[state.phase](state, ctx);
