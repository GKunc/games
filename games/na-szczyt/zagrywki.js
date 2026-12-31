// Odpowiedzi na telefonie i przeszkody, które rzucili inni.
//
// Wszystko dzieje się na tym telefonie: przez sieć idzie dopiero wybrana odpowiedź. Przeszkody
// nakładają się na siebie: litery wyjadają korniki, na przyciskach leży lód, nad nimi miny,
// a na wierzchu błoto. Działają też z klawiatury i przy ograniczonych animacjach.

import { LETTERS, escape, mark, seeded, calm } from "./wspolne.js";

const count = (hits, k) => hits.filter((h) => h.k === k).length;

// ---------- Korniki ----------
// Zostaje część liter, ale zawsze tyle, żeby cztery odpowiedzi dało się rozróżnić.

export function gnaw(answers, level, seed) {
  const random = seeded(seed);
  const share = Math.min(0.65, 0.3 + 0.13 * level);
  for (let attempt = 0; attempt < 60; attempt++) {
    const part = share * (1 - attempt / 60);
    const out = answers.map((text) => {
      const chars = [...text];
      const edible = chars.map((c, i) => (/[\p{L}\p{N}]/u.test(c) ? i : -1)).filter((i) => i >= 0);
      const holes = Math.min(edible.length - 1, Math.max(1, Math.round(edible.length * part)));
      for (let n = 0; n < holes; n++) chars[edible.splice(Math.floor(random() * edible.length), 1)[0]] = null;
      return chars;
    });
    if (new Set(out.map((chars) => chars.map((c) => c ?? "·").join(""))).size === answers.length) return out;
  }
  return answers.map((text) => [...text]);
}

// Słowa nie mogą się łamać w środku, więc każde jest osobnym kawałkiem.
const gnawed = (chars) =>
  chars
    .map((c) => (c === null ? "\u0000" : c))
    .join("")
    .split(" ")
    .map((word) => `<span class="word">${escape(word).replaceAll("\u0000", '<i class="hole">\u200b</i>')}</span>`)
    .join(" ");

// ---------- Błoto ----------

function mud(area, level, seed) {
  const canvas = document.createElement("canvas");
  canvas.className = "mud";
  canvas.setAttribute("aria-hidden", "true");
  area.append(canvas);
  const CELL = 12;
  const radius = Math.max(15, 30 - 5 * level);
  const strokes = []; // starte miejsca w ułamkach pola, żeby przetrwały obrót telefonu
  let w = 0, h = 0, cols = 0, clean = new Uint8Array(0), ctx = null;

  function wipe(x, y, r = radius) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
    for (let cy = Math.max(0, Math.floor((y - r) / CELL)); cy <= (y + r) / CELL; cy++) {
      for (let cx = Math.max(0, Math.floor((x - r) / CELL)); cx <= (x + r) / CELL; cx++) {
        if (cx < cols && Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) <= r) clean[cy * cols + cx] = 1;
      }
    }
  }
  function rub(x, y, r) {
    strokes.push([x / w, y / h, r]);
    wipe(x, y, r);
  }

  function paint() {
    const box = area.getBoundingClientRect();
    if (!box.width || (Math.round(box.width) === w && Math.round(box.height) === h)) return;
    w = Math.round(box.width);
    h = Math.round(box.height);
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    cols = Math.ceil(w / CELL);
    clean = new Uint8Array(cols * (Math.ceil(h / CELL) + 1));
    ctx.fillStyle = "#5B3A21";
    ctx.fillRect(0, 0, w, h);
    const random = seeded(seed);
    for (let n = 0; n < 60; n++) {
      ctx.fillStyle = ["#6B4629", "#4A2E19", "#7A5231"][n % 3];
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 8 + random() * 34, 6 + random() * 16, random() * 3, 0, 7);
      ctx.fill();
    }
    for (const [x, y, r] of strokes) wipe(x * w, y * h, r);
  }
  paint();
  const watch = new ResizeObserver(paint);
  watch.observe(area);

  const isClean = (x, y) => Boolean(clean[Math.floor(y / CELL) * cols + Math.floor(x / CELL)]);
  const local = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };

  let last = null;
  let tap = null;
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    last = local(event);
    // Dotknięcie czystego miejsca trafia w to, co jest pod błotem.
    tap = isClean(...last) ? { x: event.clientX, y: event.clientY } : null;
    rub(...last);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!last) return;
    const [x, y] = local(event);
    const far = Math.hypot(x - last[0], y - last[1]);
    if (far < 4) return;
    if (tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 12) tap = null;
    const parts = Math.ceil(far / (radius * 0.6));
    for (let n = 1; n <= parts; n++) rub(last[0] + ((x - last[0]) * n) / parts, last[1] + ((y - last[1]) * n) / parts);
    last = [x, y];
  });
  const up = (event) => {
    last = null;
    if (!tap || event.type === "pointercancel") return;
    canvas.style.pointerEvents = "none";
    const under = document.elementFromPoint(tap.x, tap.y)?.closest(".answer, .mine");
    canvas.style.pointerEvents = "";
    tap = null;
    under?.dispatchEvent(new CustomEvent("tapped"));
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  return {
    // Z klawiatury: każde naciśnięcie ściera część błota z przycisku. true, gdy jest już czysty.
    scrub(button) {
      const a = area.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      const n = Number(button.dataset.scrub ?? 0);
      if (n >= 4) return true;
      button.dataset.scrub = n + 1;
      const y = b.top - a.top + b.height / 2;
      for (let x = (b.width * n) / 4; x <= (b.width * (n + 1)) / 4; x += 10) rub(b.left - a.left + x, y, b.height / 2);
      return false;
    },
    destroy: () => watch.disconnect(),
  };
}

// ---------- Odpowiedzi ----------

const CRACKS = [
  "M50 50L30 20L34 0M50 50L72 24L100 18", "M50 50L20 62L0 58M50 50L60 82L54 100", "M50 50L84 60L100 78M30 20L8 14L0 24", "M20 62L14 84L20 100M72 24L70 0M84 60L88 40L100 44", "M60 82L82 90L86 100M34 0L12 40L0 42",
];

// el: puste pole na odpowiedzi. hits: przeszkody [{ k, by }]. onAnswer(c) dostaje numer odpowiedzi.
export function mountAnswers(el, { answers, hits, seed, onAnswer }) {
  const random = seeded(seed + 1);
  const ice = count(hits, "lod") ? Math.min(14, 2 + 3 * count(hits, "lod")) : 0;
  const bugs = count(hits, "korniki");
  const avalanche = count(hits, "lawina");
  const dirt = count(hits, "bloto");
  const texts = bugs ? gnaw(answers, bugs, seed) : null;

  el.innerHTML = answers
    .map(
      (text, c) => `<button type="button" class="answer" data-c="${c}">
        ${mark(c, LETTERS[c])}<span class="answer-text">${texts ? gnawed(texts[c]) : escape(text)}</span>
        ${ice ? `<span class="ice"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${CRACKS.map((d) => `<path d="${d}"/>`).join("")}</svg></span>` : ""}
      </button>`,
    )
    .join("");

  const buttons = [...el.querySelectorAll(".answer")];
  const left = buttons.map(() => ice);
  let locked = false;
  let done = false;

  function press(button) {
    const c = Number(button.dataset.c);
    if (done || locked) return;
    if (left[c] > 0) {
      left[c]--;
      const sheet = button.querySelector(".ice");
      const broken = Math.ceil(((ice - left[c]) / ice) * CRACKS.length);
      sheet.querySelectorAll("path").forEach((p, n) => p.classList.toggle("is-on", n < broken));
      button.classList.remove("is-hit");
      void button.offsetWidth; // od nowa odtwarza drgnięcie
      button.classList.add("is-hit");
      navigator.vibrate?.(15);
      if (!left[c]) sheet.remove();
      return;
    }
    done = true;
    button.classList.add("is-mine");
    onAnswer(c);
  }

  const cover = dirt ? mud(el, dirt, seed) : null;
  for (const button of buttons) {
    button.addEventListener("tapped", () => press(button));
    // detail 0: klawiatura albo czytnik ekranu, dla nich błoto ściera się naciskaniem.
    button.addEventListener("click", (event) => (cover && event.detail === 0 && !cover.scrub(button) ? null : press(button)));
  }

  // ---------- Lawina ----------
  const mines = [];
  function scatter() {
    // Miny leżą na siatce z lekkim rozrzutem, więc nie zbijają się w jedną kupę.
    const columns = mines.length > 9 ? 4 : 3;
    const rows = Math.ceil(mines.length / columns);
    mines.forEach((mine, n) => {
      mine.style.left = `${((n % columns) + 0.25 + random() * 0.5) * (100 / columns)}%`;
      mine.style.top = `${(Math.floor(n / columns) + 0.2 + random() * 0.6) * (100 / rows)}%`;
      mine.style.setProperty("--dx", `${Math.round(random() * 70 - 35)}px`);
      mine.style.setProperty("--dy", `${Math.round(random() * 50 - 25)}px`);
      mine.style.animationDuration = `${(1.6 + random() * 1.4).toFixed(2)}s`;
    });
  }
  function explode() {
    if (done || locked) return;
    locked = true;
    navigator.vibrate?.([40, 40, 80]);
    const before = buttons.map((b) => b.getBoundingClientRect().top);
    const order = [...el.querySelectorAll(".answer")];
    // Przesunięcie o 1–3 miejsca (i czasem zamiana dwóch) zawsze daje inny układ.
    const shift = 1 + Math.floor(random() * 3);
    const mixed = order.map((_, n) => order[(n + shift) % 4]);
    if (random() < 0.5) [mixed[0], mixed[2]] = [mixed[2], mixed[0]];
    mixed.reverse().forEach((b) => el.prepend(b));
    scatter();
    if (!calm()) {
      buttons.forEach((b, n) => {
        const dy = before[n] - b.getBoundingClientRect().top;
        b.animate([{ transform: `translateY(${dy}px) rotate(3deg)` }, { transform: "none" }], { duration: 450, easing: "ease-out" });
      });
    }
    el.classList.add("is-shaken");
    setTimeout(() => {
      locked = false;
      el.classList.remove("is-shaken");
    }, 600);
  }
  if (avalanche) {
    for (let n = 0; n < Math.min(16, 5 + 4 * avalanche); n++) {
      const mine = document.createElement("button");
      mine.type = "button";
      mine.className = "mine";
      mine.tabIndex = -1;
      mine.setAttribute("aria-label", "Mina");
      mine.addEventListener("click", explode);
      mine.addEventListener("tapped", explode);
      mines.push(mine);
      el.insertBefore(mine, el.querySelector(".mud"));
    }
    scatter();
  }

  return { destroy: () => cover?.destroy() };
}
