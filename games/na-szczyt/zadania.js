// Wyzwania na telefonie: Pary, Sortowanie, Uzupełnianie luk, Co nie pasuje.
//
// Telefon sam sprawdza rozwiązania i wysyła tylko zbiorczy postęp, najwyżej raz na SEND_EVERY.
// Postęp jest też w sessionStorage, żeby odświeżenie strony nie zaczynało od zera.

import { BLOCK_TIME, CHALLENGES } from "./zasady.js";
import { escape, mark } from "./wspolne.js";

const SEND_EVERY = 3000;

// report({ done, good, end }) wysyła postęp do gospodarza.
export function mountChallenge(el, { challenge, storageKey, report }) {
  const max = CHALLENGES[challenge.kind].tasks;
  let me = { done: 0, good: 0, solved: [] };
  try {
    me = JSON.parse(sessionStorage.getItem(storageKey)) ?? me;
  } catch {
    // Brak pamięci: zaczynamy od zera.
  }
  let sent = `${me.done}:${me.good}`;
  let sentAt = Date.now();
  let blockedUntil = 0;
  let ended = false;
  let timer = null;

  el.innerHTML = `
    <p class="task-count"><strong class="task-good"></strong> <span class="task-done"></span></p>
    <div class="task"></div>`;
  const area = el.querySelector(".task");
  const isBlocked = () => ended || Date.now() < blockedUntil;

  function counts() {
    el.querySelector(".task-good").textContent = `Dobrze: ${me.good}`;
    el.querySelector(".task-done").textContent = `Zadanie ${Math.min(max, me.done + 1)} z ${max}`;
  }

  function score(good) {
    me = { ...me, done: me.done + 1, good: me.good + (good ? 1 : 0) };
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(me));
    } catch {
      // Bez zapisu też się da grać.
    }
    counts();
    if (me.done >= max) finish();
  }

  function finish() {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    area.inert = true;
    report({ done: me.done, good: me.good, end: true });
  }

  // Po błędzie telefon na chwilę nie reaguje, żeby nie opłacało się zgadywać.
  function block(then) {
    blockedUntil = Date.now() + BLOCK_TIME;
    navigator.vibrate?.(120);
    area.classList.add("is-blocked");
    timer = setTimeout(() => {
      area.classList.remove("is-blocked");
      if (!ended) then();
    }, BLOCK_TIME);
  }

  // ---------- Pary ----------
  function pairs() {
    const boardNo = Math.floor(me.done / 5);
    if (boardNo >= challenge.boards.length) return;
    const { pairs: list, order } = challenge.boards[boardNo];
    if (me.board !== boardNo) me = { ...me, board: boardNo, solved: [] };
    const tile = (side, k) =>
      `<button type="button" class="tile" data-side="${side}" data-k="${k}" ${me.solved.includes(k) ? "disabled" : ""}>${escape(list[k][side])}</button>`;
    area.className = "task task-pairs";
    area.innerHTML = `<p class="task-title">${escape(challenge.title)} <span>plansza ${boardNo + 1} z ${challenge.boards.length}</span></p>
      <div class="pairs">${order.map((k, n) => tile(0, n) + tile(1, k)).join("")}</div>`;
    let chosen = null;
    area.querySelector(".pairs").addEventListener("click", (event) => {
      const button = event.target.closest(".tile");
      if (!button || button.disabled || isBlocked()) return;
      if (!chosen || chosen.dataset.side === button.dataset.side) {
        chosen?.classList.remove("is-chosen");
        chosen = chosen === button ? null : button;
        chosen?.classList.add("is-chosen");
        return;
      }
      const both = [chosen, button];
      chosen.classList.remove("is-chosen");
      chosen = null;
      if (both[0].dataset.k === both[1].dataset.k) {
        both.forEach((b) => (b.disabled = true));
        me = { ...me, solved: [...me.solved, Number(button.dataset.k)] };
        score(true);
        if (!ended && me.done % 5 === 0) timer = setTimeout(() => !ended && pairs(), 250);
      } else {
        both.forEach((b) => b.classList.add("is-bad"));
        block(() => both.forEach((b) => b.classList.remove("is-bad")));
      }
    });
  }

  // ---------- Sortowanie ----------
  function sorting() {
    const item = challenge.items[me.done];
    if (!item) return;
    const [text, group] = item;
    const next = challenge.items[me.done + 1];
    area.className = "task task-sort";
    area.innerHTML = `<p class="task-title">${escape(challenge.title)}</p>
      <div class="sort-deck">
        ${next ? `<div class="sort-card is-next" aria-hidden="true"></div>` : ""}
        <div class="sort-card" aria-live="polite">${escape(text).replace("_", '<i class="gap"></i>')}</div>
      </div>
      <div class="sort-groups">
        ${challenge.groups.map((name, g) => `<button type="button" class="sort-group" data-g="${g}">${g ? "" : '<span aria-hidden="true">←</span>'}${escape(name)}${g ? '<span aria-hidden="true">→</span>' : ""}</button>`).join("")}
      </div>`;
    const card = area.querySelector(".sort-card:not(.is-next)");
    let used = false;

    function choose(g) {
      if (isBlocked() || used) return;
      used = true;
      if (g === group) {
        card.classList.add(g ? "goes-right" : "goes-left");
        score(true);
        if (!ended) timer = setTimeout(() => !ended && sorting(), 160);
      } else {
        card.style.transform = "";
        card.classList.add("is-bad");
        area.querySelector(`[data-g="${group}"]`).classList.add("is-good");
        score(false);
        if (!ended) block(sorting);
      }
    }
    area.querySelectorAll(".sort-group").forEach((b) => b.addEventListener("click", () => choose(Number(b.dataset.g))));

    let from = null;
    card.addEventListener("pointerdown", (event) => {
      if (isBlocked() || used) return;
      from = event.clientX;
      card.setPointerCapture(event.pointerId);
    });
    card.addEventListener("pointermove", (event) => {
      if (from === null) return;
      const dx = event.clientX - from;
      card.style.transform = `translateX(${dx}px) rotate(${dx / 25}deg)`;
    });
    const drop = (event) => {
      if (from === null) return;
      const dx = event.clientX - from;
      from = null;
      if (event.type === "pointerup" && Math.abs(dx) > 55) choose(dx > 0 ? 1 : 0);
      else card.style.transform = "";
    };
    card.addEventListener("pointerup", drop);
    card.addEventListener("pointercancel", drop);
    sorting.choose = choose;
  }
  const keys = (event) => {
    if (challenge.kind !== "sortowanie" || el.closest("[inert]")) return;
    if (event.key === "ArrowLeft") sorting.choose?.(0);
    if (event.key === "ArrowRight") sorting.choose?.(1);
  };
  document.addEventListener("keydown", keys);

  // ---------- Luki i „Co nie pasuje” ----------
  function choosing() {
    const item = challenge.items[me.done];
    if (!item) return;
    const gap = challenge.kind === "luki";
    area.className = "task task-choose";
    area.innerHTML = `
      <p class="task-text ${gap ? "" : "is-short"}" aria-live="polite">${gap ? escape(item.label).replace("___", '<i class="gap"></i>') : "Co nie pasuje?"}</p>
      <div class="options">${item.options.map((text, c) => `<button type="button" class="answer" data-c="${c}">${mark(c)}<span class="answer-text">${escape(text)}</span></button>`).join("")}</div>
      <p class="task-why" role="status"></p>`;
    let used = false;
    area.querySelector(".options").addEventListener("click", (event) => {
      const button = event.target.closest(".answer");
      if (!button || isBlocked() || used) return;
      used = true;
      const good = Number(button.dataset.c) === item.ok;
      area.querySelector(`[data-c="${item.ok}"]`).classList.add("is-right");
      if (!good) button.classList.add("is-bad");
      if (!gap) area.querySelector(".task-why").textContent = `Pozostałe łączy: ${item.label}`;
      score(good);
      if (ended) return;
      if (good) timer = setTimeout(() => !ended && choosing(), 250);
      else block(choosing);
    });
  }

  counts();
  if (me.done >= max) finish();
  else ({ pary: pairs, sortowanie: sorting, luki: choosing, odmieniec: choosing })[challenge.kind]();

  return {
    // left: ile zostało czasu. Na koniec telefon wysyła ostateczny wynik.
    tick(left) {
      if (ended) return;
      if (left <= 0) return finish();
      const now = `${me.done}:${me.good}`;
      if (now !== sent && Date.now() - sentAt > SEND_EVERY) {
        sent = now;
        sentAt = Date.now();
        report({ done: me.done, good: me.good, end: false });
      }
    },
    destroy() {
      clearTimeout(timer);
      document.removeEventListener("keydown", keys);
    },
  };
}
