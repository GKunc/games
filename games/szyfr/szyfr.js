// Szyfr: odgadnij ukryty układ 4 kolorów w 10 próbach.
// Po każdej próbie: kropka pełna = dobry kolor na dobrym miejscu, pusta = dobry kolor w złym miejscu.

(() => {
  const { $, load, save, record, cover, pick } = Solo;
  const COLORS = ["#FF6F91", "#FFC93C", "#9BE15D", "#7CC7FF", "#B79CFF", "#FF9F5A", "#FFF4D6", "#5EE0C8"];
  const NAMES = ["różowy", "żółty", "zielony", "niebieski", "fioletowy", "pomarańczowy", "kremowy", "miętowy"];
  const SLOTS = 4;
  const TRIES = 10;
  let mode = load("szyfr-mode", "6");
  let secret, rows, current, over;

  function colorsCount() {
    return Number(mode);
  }

  function newGame() {
    const k = colorsCount();
    secret = Array.from({ length: SLOTS }, () => Math.floor(Math.random() * k));
    rows = [];
    current = [];
    over = false;
    renderPalette();
    render();
  }

  function score(guess) {
    let exact = 0;
    const a = [];
    const b = [];
    guess.forEach((g, i) => {
      if (g === secret[i]) exact++;
      else {
        a.push(g);
        b.push(secret[i]);
      }
    });
    let near = 0;
    for (const g of a) {
      const j = b.indexOf(g);
      if (j >= 0) {
        near++;
        b.splice(j, 1);
      }
    }
    return { exact, near };
  }

  const peg = (c, extra = "") => `<span class="sz-peg${extra}" style="--c:${c == null ? "transparent" : COLORS[c]}"></span>`;

  function render() {
    const html = [];
    for (let r = 0; r < TRIES; r++) {
      const row = rows[r];
      const isCurrent = r === rows.length && !over;
      const guess = row ? row.guess : isCurrent ? current : [];
      const pegs = Array.from({ length: SLOTS }, (_, i) => peg(guess[i] ?? null, isCurrent ? " is-slot" : ""));
      const marks = row
        ? Array.from({ length: SLOTS }, (_, i) => `<i class="${i < row.exact ? "ok" : i < row.exact + row.near ? "near" : ""}"></i>`).join("")
        : "";
      html.push(`<div class="sz-row${isCurrent ? " is-current" : ""}"><span class="sz-n">${r + 1}</span><span class="sz-pegs" ${isCurrent ? 'id="slots"' : ""}>${pegs.join("")}</span><span class="sz-marks">${marks}</span></div>`);
    }
    $("rows").innerHTML = html.join("");
    $("secret").innerHTML = secret.map((c) => peg(over ? c : null, over ? "" : " is-hidden")).join("");
    $("check").disabled = current.length < SLOTS || over;
    $("erase").disabled = !current.length || over;
    $("wins").textContent = load(`szyfr-wins-${mode}`, 0);
    const best = load(`szyfr-best-${mode}`, null);
    $("best").textContent = best == null ? "–" : best;
  }

  function renderPalette() {
    $("palette").innerHTML = COLORS.slice(0, colorsCount())
      .map((c, i) => `<button type="button" class="sz-color" data-c="${i}" style="--c:${c}" aria-label="${NAMES[i]}"></button>`)
      .join("");
  }

  function check() {
    if (current.length < SLOTS || over) return;
    const s = score(current);
    rows.push({ guess: current, ...s });
    current = [];
    if (s.exact === SLOTS) {
      over = true;
      const n = rows.length;
      save(`szyfr-wins-${mode}`, load(`szyfr-wins-${mode}`, 0) + 1);
      const r = record(`szyfr-best-${mode}`, n, true);
      render();
      cover("Złamany!", `Szyfr odgadnięty w ${n} ${n === 1 ? "próbie" : "próbach"}.${r.isNew ? " Nowy rekord!" : ""}`, "Nowy szyfr", newGame);
    } else if (rows.length === TRIES) {
      over = true;
      render();
      cover("Nie tym razem", "Ukryty szyfr widać nad planszą.", "Nowy szyfr", newGame);
    } else render();
  }

  $("palette").addEventListener("click", (e) => {
    const b = e.target.closest(".sz-color");
    if (!b || over || current.length >= SLOTS) return;
    current.push(Number(b.dataset.c));
    render();
  });
  $("rows").addEventListener("click", (e) => {
    const p = e.target.closest(".is-slot");
    if (!p) return;
    const i = [...p.parentNode.children].indexOf(p);
    if (i < current.length) {
      current.splice(i, 1);
      render();
    }
  });
  $("erase").addEventListener("click", () => {
    current.pop();
    render();
  });
  $("check").addEventListener("click", check);
  pick($("mode"), mode, (v) => {
    mode = v;
    save("szyfr-mode", v);
    newGame();
  });
  newGame();
})();
