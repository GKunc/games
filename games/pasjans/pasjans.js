// Pasjans (Klondike) na dotyk: stuknięcie karty przenosi ją tam, gdzie pasuje najlepiej.
// Najpierw na stos bazowy, potem na kolumnę. Karta w kolumnie przenosi się razem z kartami nad nią.

(() => {
  const { $, load, save, record, cover, time } = Solo;
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "W", "D", "K"];
  const red = (c) => c.s === 1 || c.s === 2;
  let st, history, started, timer, moves;

  function deal() {
    const deck = [];
    for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) deck.push({ s, r, up: false });
    Solo.shuffle(deck);
    const tab = [];
    for (let i = 0; i < 7; i++) {
      tab.push(deck.splice(0, i + 1));
      tab[i][i].up = true;
    }
    st = { stock: deck, waste: [], found: [[], [], [], []], tab };
    history = [];
    moves = 0;
    started = 0;
    clearInterval(timer);
    render();
    persist();
  }

  const snapshot = () => JSON.stringify(st);

  function persist() {
    save("pasjans-game", { st, moves, elapsed: started ? (Date.now() - started) / 1000 : 0 });
  }

  function begin() {
    if (!started) {
      started = Date.now();
      timer = setInterval(clock, 1000);
    }
  }

  function clock() {
    $("time").textContent = time(started ? (Date.now() - started) / 1000 : 0);
  }

  function canFound(card, f) {
    const top = st.found[f][st.found[f].length - 1];
    return top ? top.s === card.s && card.r === top.r + 1 : card.r === 1;
  }

  function canTab(card, t) {
    const top = st.tab[t][st.tab[t].length - 1];
    return top ? top.up && red(top) !== red(card) && card.r === top.r - 1 : card.r === 13;
  }

  function commit(before) {
    history.push(before);
    if (history.length > 200) history.shift();
    moves++;
    begin();
    render();
    persist();
    checkWin();
  }

  // Źródło: { from: "waste" } | { from: "tab", t, k } | { from: "found", f }
  function tryMove(src) {
    const before = snapshot();
    let cards;
    if (src.from === "waste") cards = st.waste.slice(-1);
    else if (src.from === "found") cards = st.found[src.f].slice(-1);
    else cards = st.tab[src.t].slice(src.k);
    if (!cards.length) return false;
    const first = cards[0];
    const take = () => {
      if (src.from === "waste") st.waste.pop();
      else if (src.from === "found") st.found[src.f].pop();
      else {
        st.tab[src.t].splice(src.k);
        const top = st.tab[src.t][st.tab[src.t].length - 1];
        if (top) top.up = true;
      }
    };
    if (cards.length === 1 && src.from !== "found") {
      for (let f = 0; f < 4; f++) {
        if (canFound(first, f)) {
          take();
          st.found[f].push(first);
          commit(before);
          return true;
        }
      }
    }
    // Kolumny: najpierw niepuste, żeby król nie skakał bez potrzeby na puste miejsce.
    const order = [...Array(7).keys()].filter((t) => !(src.from === "tab" && t === src.t));
    order.sort((a, b) => (st.tab[a].length ? 0 : 1) - (st.tab[b].length ? 0 : 1));
    for (const t of order) {
      if (canTab(first, t)) {
        if (first.r === 13 && src.from === "tab" && src.k === 0) continue; // król już stoi na pustym miejscu
        take();
        st.tab[t].push(...cards);
        commit(before);
        return true;
      }
    }
    return false;
  }

  function drawStock() {
    const before = snapshot();
    if (st.stock.length) {
      const c = st.stock.pop();
      c.up = true;
      st.waste.push(c);
    } else if (st.waste.length) {
      st.stock = st.waste.reverse().map((c) => ({ ...c, up: false }));
      st.waste = [];
    } else return;
    commit(before);
  }

  function checkWin() {
    if (st.found.every((f) => f.length === 13)) {
      clearInterval(timer);
      const secs = (Date.now() - started) / 1000;
      save("pasjans-game", null);
      save("pasjans-wins", load("pasjans-wins", 0) + 1);
      const r = record("pasjans-best", Math.round(secs), true);
      $("wins").textContent = load("pasjans-wins", 0);
      setTimeout(() => cover("Ułożony!", `${moves} ruchów w ${time(secs)}.${r.isNew ? " Nowy rekord czasu!" : ""}`, "Nowe rozdanie", deal), 400);
    }
  }

  function canAutoFinish() {
    return !st.stock.length && !st.waste.length && st.tab.every((col) => col.every((c) => c.up)) && st.found.some((f) => f.length < 13);
  }

  async function autoFinish() {
    while (st.found.some((f) => f.length < 13)) {
      let moved = false;
      for (let t = 0; t < 7 && !moved; t++) {
        if (st.tab[t].length) moved = tryMove({ from: "tab", t, k: st.tab[t].length - 1 }) && true;
      }
      if (!moved) break;
      await new Promise((r) => setTimeout(r, 70));
    }
  }

  function cardHtml(c, attrs = "") {
    if (!c.up) return `<span class="pc is-down" ${attrs}></span>`;
    return `<span class="pc${red(c) ? " is-red" : ""}" ${attrs}><b>${RANKS[c.r - 1]}</b><i>${SUITS[c.s]}</i><em>${SUITS[c.s]}</em></span>`;
  }

  function shake(el) {
    el?.classList.add("is-nope");
    setTimeout(() => el?.classList.remove("is-nope"), 250);
  }

  function render() {
    $("stock").innerHTML = st.stock.length ? `<span class="pc is-down"></span><span class="pc-count">${st.stock.length}</span>` : '<span class="pc-empty">↻</span>';
    const w = st.waste.slice(-3);
    $("waste").innerHTML = w.map((c, i) => cardHtml(c, `style="--fan:${i}" ${i === w.length - 1 ? 'data-src="waste"' : ""}`)).join("");
    $("found").innerHTML = st.found
      .map((f, i) => `<div class="pslot" data-f="${i}">${f.length ? cardHtml(f[f.length - 1], `data-src="found" data-f="${i}"`) : `<span class="pc-empty">${SUITS[i]}</span>`}</div>`)
      .join("");
    $("tab").innerHTML = st.tab
      .map((col, t) => `<div class="pcol" data-t="${t}" style="--len:${Math.max(col.length, 1)}">${col.map((c, k) => cardHtml(c, `style="--k:${k}" ${c.up ? `data-src="tab" data-t="${t}" data-k="${k}"` : ""}`)).join("")}</div>`)
      .join("");
    $("moves").textContent = moves;
    clock();
    $("undo").disabled = !history.length;
    $("auto").hidden = !canAutoFinish();
  }

  document.querySelector(".pasjans").addEventListener("click", (e) => {
    if (e.target.closest("#stock")) return drawStock();
    const el = e.target.closest("[data-src]");
    if (!el) return;
    const d = el.dataset;
    const ok = tryMove({ from: d.src, t: Number(d.t), k: Number(d.k), f: Number(d.f) });
    if (!ok) shake(el);
  });
  $("undo").addEventListener("click", () => {
    const prev = history.pop();
    if (!prev) return;
    st = JSON.parse(prev);
    moves++;
    render();
    persist();
  });
  $("auto").addEventListener("click", autoFinish);
  $("new-game").addEventListener("click", deal);
  $("wins").textContent = load("pasjans-wins", 0);

  const saved = load("pasjans-game", null);
  if (saved) {
    st = saved.st;
    moves = saved.moves;
    history = [];
    started = saved.elapsed ? Date.now() - saved.elapsed * 1000 : 0;
    if (started) timer = setInterval(clock, 1000);
    render();
  } else deal();
})();
