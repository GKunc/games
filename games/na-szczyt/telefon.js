// Widoki telefonu gracza, w tej samej postaci co w ekran.js: { key, html, bind?, update? }.
//
// ctx: { code, id, act(akcja), acted } – act wysyła ruch i ponawia go, aż gospodarz potwierdzi,
// acted to ruch wysłany w tym etapie, a jeszcze niepotwierdzony.

import * as Z from "./zasady.js";
import { escape, fmt, pts, steps, plural, mark, badge, icon, timer } from "./wspolne.js";
import { mountAnswers } from "./zagrywki.js";
import { mountChallenge } from "./zadania.js";

const nameOf = (state, id) => state.players[id]?.name ?? "ktoś";

function frame(state, { id }, body, { withTimer = true, cls = "" } = {}) {
  const me = state.players[id];
  const value = Z.isFinal(state) ? `${me.step}. stopień` : `${fmt(me.score)} pkt`;
  return `
    <section class="phone ${cls}">
      <header class="me-bar">${badge(me)}<span class="me-name">${escape(me.name)}</span><strong>${value}</strong>
        <button type="button" class="btn-quiet btn-small" data-menu>Menu</button></header>
      ${withTimer ? timer() : ""}
      <div class="phone-body">${body}</div>
    </section>`;
}

const message = (title, text = "", cls = "") => `<div class="msg ${cls}"><h1>${title}</h1>${text ? `<p>${text}</p>` : ""}</div>`;
const simple = (state, ctx, name, body, options) => ({ key: `${state.stage}:${name}`, html: frame(state, ctx, body, options) });

// ---------- Poczekalnia ----------

function lobby(state, ctx) {
  const people = Object.entries(state.players);
  const screen = Z.hasScreen(state);
  const missing = !screen
    ? "Brakuje ekranu. Otwórz ten pokój na telewizorze albo laptopie i wybierz „Jestem ekranem”."
    : people.length < Z.MIN_PLAYERS
      ? "Ekran jest gotowy. Czekamy na drugą osobę z telefonem."
      : "Wszystko gotowe. Ruszyć może każdy.";
  return {
    key: `lobby:${JSON.stringify([people, screen])}`,
    html: frame(
      { ...state, game: null },
      ctx,
      `<div class="wait">
        <h1>Baza</h1>
        <p class="wait-note ${Z.canStart(state) ? "is-ok" : ""}">${missing}</p>
        <button type="button" class="btn btn-big" data-start ${Z.canStart(state) ? "" : "disabled"}>Ruszamy</button>
        <h2>Wyprawa, ${people.length} z ${Z.MAX_PLAYERS}</h2>
        <ul class="wait-list">${people.map(([id, p]) => `<li>${badge(p)}<span>${escape(p.name)}</span>${id === ctx.id ? "<small>ty</small>" : ""}</li>`).join("")}</ul>
        <p class="wait-code">Kod pokoju <span class="code">${ctx.code}</span></p>
        <button type="button" class="btn-quiet" data-copy>Kopiuj link do gry</button>
        <p class="share-feedback" role="status" aria-live="polite"></p>
      </div>`,
      { withTimer: false },
    ),
  };
}

function ready(state, ctx) {
  const done = state.game.ready[ctx.id] || ctx.acted;
  const c = state.game.challenge && Z.CHALLENGES[state.game.challenge.kind];
  const text = {
    start: ["Ruszamy!", "Pytania są na ekranie, a odpowiedzi tylko tutaj."],
    brief: [c?.name, `${c?.how} Błąd blokuje telefon na sekundę.`],
    finalBrief: ["Wspinaczka", `Zaczynasz ${state.players[ctx.id].step ? `na ${state.players[ctx.id].step}. stopniu` : "u podnóża góry"}. Liczy się dobra i szybka odpowiedź.`],
  }[state.phase];
  return {
    ...simple(state, ctx, `ready:${Boolean(done)}`, `${message(...text)}
      ${done ? '<p class="done-note">Czekamy na resztę.</p>' : '<button type="button" class="btn btn-big btn-wide" data-ready>Gotowe</button>'}`),
    bind: (root) => void root.querySelector("[data-ready]")?.addEventListener("click", () => ctx.act({ t: "gotowe" })),
  };
}

// ---------- Głosowanie i zagrywki ----------

function vote(state, ctx) {
  const mine = state.game.votes[ctx.id] ?? ctx.acted?.c;
  const voted = mine !== undefined;
  return {
    ...simple(state, ctx, `vote:${mine}`, `<h1 class="phone-title">${voted ? "Głos oddany" : "Dokąd idziemy?"}</h1>
      <div class="boards">${state.game.cats
        .map((id, n) => `<button type="button" class="sign-button ${mine === n ? "is-mine" : ""}" data-c="${n}" ${voted ? "disabled" : ""}><span class="sign-board">${mark(n)}<span>${escape(Z.categoryName(id))}</span></span></button>`)
        .join("")}</div>`),
    bind(root) {
      root.querySelector(".boards").addEventListener("click", (event) => {
        const button = event.target.closest(".sign-button");
        if (button && !button.disabled) ctx.act({ t: "glos", c: Number(button.dataset.c) });
      });
    },
  };
}

function tricks(state, ctx) {
  const hand = state.game.hands[ctx.id];
  const play = state.game.plays[ctx.id] ?? ctx.acted;
  if (!hand) return simple(state, ctx, "none", message("Schronisko", "Inni wybierają zagrywki. Trzymaj kciuki, żeby nie w ciebie."));
  if (play) {
    const text = !play.k ? "Tym razem bez zagrywki." : Z.TRICKS[play.k].all ? "Punkty liczą się wszystkim podwójnie." : `Cel: ${escape(nameOf(state, play.target))}.`;
    return simple(state, ctx, "played", message(play.k ? Z.TRICKS[play.k].name : "Pasujesz", text));
  }
  const rivals = Z.inRound(state).filter((id) => id !== ctx.id);
  return {
    ...simple(state, ctx, `pick:${rivals.join()}`, `<h1 class="phone-title">Wybierz zagrywkę</h1>
      <div class="hand">${hand
        .map((k) => `<button type="button" class="trick" data-k="${k}" aria-pressed="false">${icon(k)}<span><strong>${Z.TRICKS[k].name}</strong>${Z.TRICKS[k].text}</span></button>`)
        .join("")}</div>
      <div class="targets" hidden><h2>W kogo?</h2><div class="target-list">${rivals
        .map((id) => `<button type="button" class="target" data-id="${escape(id)}">${badge(state.players[id])}<span>${escape(nameOf(state, id))}</span></button>`)
        .join("")}</div></div>
      <button type="button" class="btn-quiet btn-wide" data-pass>Pasuję</button>`),
    bind(root) {
      let k = null;
      root.querySelector(".hand").addEventListener("click", (event) => {
        const button = event.target.closest(".trick");
        if (!button) return;
        k = button.dataset.k;
        if (Z.TRICKS[k].all) return ctx.act({ t: "zagrywka", k });
        if (rivals.length === 1) return ctx.act({ t: "zagrywka", k, target: rivals[0] });
        root.querySelectorAll(".trick").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
        root.querySelector(".targets").hidden = false;
        root.querySelector(".targets").scrollIntoView({ block: "nearest" });
      });
      root.querySelector(".target-list").addEventListener("click", (event) => {
        const button = event.target.closest(".target");
        if (button && k) ctx.act({ t: "zagrywka", k, target: button.dataset.id });
      });
      root.querySelector("[data-pass]").addEventListener("click", () => ctx.act({ t: "zagrywka", k: null }));
    },
  };
}

// ---------- Pytanie ----------

function question(state, ctx) {
  const { question: q, answers, hits, echo, seed } = state.game;
  const answer = answers[ctx.id] ?? ctx.acted;
  if (answer) {
    return simple(state, ctx, "sent", `${message("Zapisane", "Zaraz się okaże.")}
      <div class="answer is-static">${mark(answer.c)}<span class="answer-text">${escape(q.a[answer.c])}</span></div>`);
  }
  const mine = hits[ctx.id] ?? [];
  const thrown = mine.length
    ? `<ul class="thrown">${mine.map((h) => `<li>${icon(h.k)}<span><strong>${Z.TRICKS[h.k].name}</strong> od: ${escape(nameOf(state, h.by))}</span></li>`).join("")}</ul>`
    : "";
  return {
    ...simple(state, ctx, "ask", `
      <div class="reading">${message("Czytaj pytanie na ekranie", echo.length ? "Echo! Punkty razy dwa." : "")}${thrown}</div>
      <div class="answers" role="group" aria-label="Odpowiedzi" hidden></div>`, { cls: "is-question" }),
    bind(root) {
      let mounted = null;
      return {
        tick(left) {
          if (mounted || left > Z.ANSWER_TIME) return;
          root.querySelector(".reading").hidden = true;
          const area = root.querySelector(".answers");
          area.hidden = false;
          mounted = mountAnswers(area, { answers: q.a, hits: mine, seed, onAnswer: (c) => ctx.act({ t: "odpowiedz", c }) });
        },
        destroy: () => mounted?.destroy(),
      };
    },
  };
}

function verdict(state, ctx, good) {
  const { question: q, answers } = state.game;
  const answer = answers[ctx.id];
  if (answer?.c === q.ok) return message("Dobrze!", good, "is-good");
  return message(answer ? "Źle" : "Brak odpowiedzi", `Dobra odpowiedź: <strong>${escape(q.a[q.ok])}</strong>`, "is-bad");
}

const reveal = (state, ctx) =>
  simple(state, ctx, "reveal", verdict(state, ctx, `+${pts(state.game.gains[ctx.id] ?? 0)} po ${((state.game.answers[ctx.id]?.ms ?? 0) / 1000).toFixed(1).replace(".", ",")} s`), { withTimer: false });

function scores(state, ctx) {
  const sorted = Z.ranking(state);
  const n = sorted.findIndex((p) => p.id === ctx.id);
  const place = Z.places(sorted)[n];
  const ahead = [...sorted].reverse().find((p) => p.score > sorted[n].score);
  const gain = state.phase === "result" ? `+${pts(state.game.gains[ctx.id] ?? 0)}. ` : "";
  return simple(state, ctx, `scores:${place}`, message(`${place}. miejsce`, gain + (ahead ? `Do osoby wyżej (${escape(ahead.name)}) brakuje ${fmt(ahead.score - sorted[n].score)}.` : "Prowadzisz!")), { withTimer: false });
}

// ---------- Wyzwanie ----------

function challenge(state, ctx) {
  const max = Z.CHALLENGES[state.game.challenge.kind].tasks;
  const mine = state.game.progress[ctx.id];
  const end = mine?.end ? mine : ctx.acted;
  if (end) return simple(state, ctx, "end", message(end.done >= max ? "Skończone!" : "Koniec czasu", `Dobrze: ${end.good} z ${max}.`));
  return {
    ...simple(state, ctx, "play", '<div class="challenge"></div>', { cls: "is-challenge" }),
    bind: (root) =>
      mountChallenge(root.querySelector(".challenge"), {
        challenge: state.game.challenge,
        storageKey: `na-szczyt-zadanie:${ctx.code}:${state.stage}:${JSON.stringify(state.game.challenge).slice(0, 120)}`,
        report: ({ end: last, ...progress }) => (last ? ctx.act({ t: "postep", ...progress, end: true }) : ctx.send({ t: "postep", ...progress })),
      }),
  };
}

// ---------- Finał ----------

function climbing(state, ctx) {
  const { gains, found, winner } = state.game;
  if (winner === ctx.id) return simple(state, ctx, "climb", message("Szczyt zdobyty!", "Wygrywasz wyprawę.", "is-good"), { withTimer: false });
  const got = found[ctx.id];
  const text = `${steps(gains[ctx.id] ?? 0)} w górę.${got ? ` W schronisku czeka zagrywka: ${got.map((k) => Z.TRICKS[k].name).join(", ")}.` : ""}`;
  return simple(state, ctx, "climb", verdict(state, ctx, text), { withTimer: false });
}

function end(state, ctx) {
  const mine = state.game.result.find((p) => p.id === ctx.id);
  const total = state.game.result.length;
  return simple(state, ctx, `end:${Z.canStart(state)}`, `${
    mine
      ? message(mine.place === 1 ? "Wygrana!" : `${mine.place}. miejsce`, `${mine.step}. stopień z ${Z.SUMMIT}, ${total} ${plural(total, "osoba", "osoby", "osób")} na wyprawie.`, mine.place === 1 ? "is-good" : "")
      : message("Koniec wyprawy", "Następną zaczynasz razem ze wszystkimi.")
  }<button type="button" class="btn btn-big btn-wide" data-start ${Z.canStart(state) ? "" : "disabled"}>Jeszcze raz</button>`, { withTimer: false });
}

const VIEWS = {
  start: ready, brief: ready, finalBrief: ready, vote, tricks, finalTricks: tricks, question, reveal, scores, result: scores, challenge, climb: climbing, end, lobby,
  voted: (state, ctx) => simple(state, ctx, "voted", message(escape(Z.categoryName(state.game.cat)), "Tę kategorię wybrała wyprawa."), { withTimer: false }),
};

export function phoneView(state, ctx) {
  const late = Z.isRunning(state) && !Z.inRound(state).includes(ctx.id);
  if (late) return simple(state, ctx, "late", message("Doganiasz wyprawę", "Grasz od następnej rundy."), { withTimer: false });
  return VIEWS[state.phase](state, ctx);
}
