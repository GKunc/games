// Kalaha (mankala): rozsiewaj kamienie po dołkach i zbierz ich więcej niż komputer.
// Dołki 0–5 to twoje (na dole), 6 to twój magazyn, 7–12 komputera, 13 jego magazyn.

(() => {
  const { $, load, save, cover, pick } = Solo;
  const DEPTH = { latwy: 1, sredni: 4, trudny: 8 };
  let level = load("kalaha-level", "sredni");
  let pits, busy, stats = load("kalaha-stats", { w: 0, l: 0, d: 0 });

  function sow(b, i, me) {
    b = b.slice();
    let stones = b[i];
    b[i] = 0;
    let k = i;
    const skip = me === 0 ? 13 : 6;
    while (stones) {
      k = (k + 1) % 14;
      if (k === skip) continue;
      b[k]++;
      stones--;
    }
    const store = me === 0 ? 6 : 13;
    const mine = me === 0 ? k >= 0 && k <= 5 : k >= 7 && k <= 12;
    // Ostatni kamień w pustym własnym dołku zabiera kamienie z dołka naprzeciwko.
    if (mine && b[k] === 1 && b[12 - k] > 0) {
      b[store] += b[12 - k] + 1;
      b[k] = 0;
      b[12 - k] = 0;
    }
    const again = k === store;
    return { b: finishIfEmpty(b), again };
  }

  function finishIfEmpty(b) {
    const a = b.slice(0, 6).reduce((x, y) => x + y, 0);
    const c = b.slice(7, 13).reduce((x, y) => x + y, 0);
    if (a && c) return b;
    b = b.slice();
    b[6] += a;
    b[13] += c;
    for (let i = 0; i < 13; i++) if (i !== 6) b[i] = 0;
    return b;
  }

  const over = (b) => b.slice(0, 6).every((x) => !x) && b.slice(7, 13).every((x) => !x);
  const legal = (b, me) => (me === 0 ? [0, 1, 2, 3, 4, 5] : [12, 11, 10, 9, 8, 7]).filter((i) => b[i]);

  function search(b, depth, alpha, beta, me) {
    if (depth === 0 || over(b)) return b[13] - b[6];
    let best = me === 1 ? -Infinity : Infinity;
    for (const i of legal(b, me)) {
      const r = sow(b, i, me);
      const next = r.again && !over(r.b) ? me : 1 - me;
      const v = search(r.b, depth - 1, alpha, beta, next);
      if (me === 1) { best = Math.max(best, v); alpha = Math.max(alpha, v); }
      else { best = Math.min(best, v); beta = Math.min(beta, v); }
      if (alpha >= beta) break;
    }
    return best;
  }

  function aiPick() {
    let best = -1;
    let bestV = -Infinity;
    for (const i of legal(pits, 1)) {
      const r = sow(pits, i, 1);
      let v = search(r.b, DEPTH[level] - 1, -Infinity, Infinity, r.again ? 1 : 0);
      if (level === "latwy") v += Math.random() * 6;
      if (v > bestV) { bestV = v; best = i; }
    }
    return best;
  }

  function render(hl = -1) {
    const pit = (i, mine) => `<button type="button" class="kp${mine && pits[i] && !busy ? " is-mine" : ""}${i === hl ? " is-hl" : ""}" data-i="${i}" ${mine ? "" : "disabled"} aria-label="${pits[i]} kamieni">${stones(pits[i])}<b>${pits[i]}</b></button>`;
    $("ai-row").innerHTML = [12, 11, 10, 9, 8, 7].map((i) => pit(i, false)).join("");
    $("me-row").innerHTML = [0, 1, 2, 3, 4, 5].map((i) => pit(i, true)).join("");
    $("ai-store").innerHTML = `${stones(pits[13])}<b>${pits[13]}</b>`;
    $("me-store").innerHTML = `${stones(pits[6])}<b>${pits[6]}</b>`;
    $("w").textContent = stats.w;
    $("l").textContent = stats.l;
  }

  function stones(n) {
    const shown = Math.min(n, 12);
    let s = "";
    for (let k = 0; k < shown; k++) {
      const a = k * 2.4;
      const r = 6 + k * 2.2;
      s += `<i style="left:${50 + Math.cos(a) * r}%;top:${50 + Math.sin(a) * r}%;--h:${(k * 47) % 360}"></i>`;
    }
    return `<span class="ks">${s}</span>`;
  }

  function newGame() {
    pits = [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0];
    busy = false;
    $("status").textContent = "Twój ruch: stuknij dołek na dole.";
    render();
  }

  function end() {
    const a = pits[6];
    const b = pits[13];
    const key = a > b ? "w" : a < b ? "l" : "d";
    stats[key]++;
    save("kalaha-stats", stats);
    render();
    cover({ w: "Wygrana!", l: "Przegrana", d: "Remis" }[key], `Ty ${a} : ${b} komputer.`, "Nowa gra", newGame);
  }

  function aiTurn() {
    busy = true;
    $("status").textContent = "Komputer myśli…";
    render();
    setTimeout(() => {
      const i = aiPick();
      const r = sow(pits, i, 1);
      pits = r.b;
      render(i);
      if (over(pits)) return setTimeout(end, 500);
      if (r.again) {
        $("status").textContent = "Komputer trafił do magazynu i gra jeszcze raz.";
        return setTimeout(aiTurn, 700);
      }
      busy = false;
      $("status").textContent = "Twój ruch.";
      render(i);
    }, 600);
  }

  $("me-row").addEventListener("click", (e) => {
    const b = e.target.closest(".kp");
    if (!b || busy) return;
    const i = Number(b.dataset.i);
    if (!pits[i]) return;
    const r = sow(pits, i, 0);
    pits = r.b;
    render();
    if (over(pits)) return setTimeout(end, 400);
    if (r.again) {
      $("status").textContent = "Ostatni kamień w magazynie: grasz jeszcze raz!";
      return;
    }
    aiTurn();
  });
  pick($("level"), level, (v) => {
    level = v;
    save("kalaha-level", v);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
