// Słówko: odgadnij polskie słowo z pięciu liter w sześciu próbach.
// Zielone pole: litera na swoim miejscu. Żółte: litera jest w słowie, ale gdzie indziej.

(() => {
  const { $, load, save, cover } = Solo;
  const LEN = 5;
  const TRIES = 6;
  const WORDS = window.SLOWKO_WORDS;
  const ROWS = ["wertyuiop", "asdfghjkl", "zcbnm", "ąćęłńóśźż"];
  const gridEl = $("grid");
  const keysEl = $("keys");
  let answer, guesses, current, over, stats = load("slowko-stats", { played: 0, won: 0, streak: 0, best: 0 });

  function pickWord() {
    const recent = load("slowko-recent", []);
    const pool = WORDS.filter((w) => !recent.includes(w));
    const w = pool[Math.floor(Math.random() * pool.length)];
    save("slowko-recent", [...recent, w].slice(-Math.floor(WORDS.length * 0.7)));
    return w;
  }

  function newGame(saved) {
    if (saved) ({ answer, guesses } = saved);
    else {
      answer = pickWord();
      guesses = [];
    }
    current = "";
    over = false;
    render();
    persist();
  }

  function persist() {
    save("slowko-game", over ? null : { answer, guesses });
  }

  function grade(guess) {
    const res = Array(LEN).fill("absent");
    const left = {};
    for (let i = 0; i < LEN; i++) {
      if (guess[i] === answer[i]) res[i] = "correct";
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (let i = 0; i < LEN; i++) {
      if (res[i] !== "correct" && left[guess[i]]) {
        res[i] = "present";
        left[guess[i]]--;
      }
    }
    return res;
  }

  function render(shakeRow) {
    let html = "";
    for (let r = 0; r < TRIES; r++) {
      const g = guesses[r];
      const word = g || (r === guesses.length ? current : "");
      const marks = g ? grade(g) : [];
      html += `<div class="sl-row${r === shakeRow ? " is-shake" : ""}">`;
      for (let c = 0; c < LEN; c++) {
        const ch = word[c] || "";
        html += `<span class="sl-cell${ch ? " is-filled" : ""}${g ? ` ${marks[c]}` : ""}" style="--d:${c}">${ch}</span>`;
      }
      html += "</div>";
    }
    gridEl.innerHTML = html;

    const state = {};
    const rank = { absent: 1, present: 2, correct: 3 };
    guesses.forEach((g) => grade(g).forEach((m, i) => {
      if (!state[g[i]] || rank[m] > rank[state[g[i]]]) state[g[i]] = m;
    }));
    keysEl.innerHTML = ROWS.map((row, ri) => {
      const keys = [...row].map((k) => `<button type="button" class="sl-key ${state[k] || ""}" data-k="${k}">${k}</button>`).join("");
      const extra = ri === 2 ? `<button type="button" class="sl-key wide" data-k="enter">OK</button>` : "";
      const back = ri === 2 ? `<button type="button" class="sl-key wide" data-k="back" aria-label="Usuń literę">⌫</button>` : "";
      return `<div class="sl-krow">${extra}${keys}${back}</div>`;
    }).join("");
    $("played").textContent = stats.played;
    $("streak").textContent = stats.streak;
    $("pct").textContent = stats.played ? `${Math.round((stats.won / stats.played) * 100)}%` : "–";
  }

  function submit() {
    if (current.length < LEN) {
      $("msg").textContent = "Za mało liter.";
      return render(guesses.length);
    }
    guesses.push(current);
    const won = current === answer;
    current = "";
    $("msg").textContent = "";
    if (won || guesses.length === TRIES) {
      over = true;
      stats.played++;
      if (won) {
        stats.won++;
        stats.streak++;
        stats.best = Math.max(stats.best, stats.streak);
      } else stats.streak = 0;
      save("slowko-stats", stats);
      render();
      persist();
      const n = guesses.length;
      setTimeout(() => cover(
        won ? ["Genialnie!", "Świetnie!", "Brawo!", "Dobrze!", "Udało się!", "Uff!"][n - 1] : "Nie tym razem",
        won ? `Słowo „${answer}” odgadnięte w ${n}. próbie. Seria: ${stats.streak}.` : `Szukane słowo to „${answer}”.`,
        "Następne słowo",
        () => newGame(),
      ), 5 * 120 + 300);
    } else {
      render();
      persist();
    }
  }

  function press(k) {
    if (over) return;
    if (k === "enter") return submit();
    if (k === "back") current = current.slice(0, -1);
    else if (current.length < LEN) current += k;
    $("msg").textContent = "";
    render();
  }

  keysEl.addEventListener("click", (e) => {
    const b = e.target.closest(".sl-key");
    if (b) press(b.dataset.k);
  });
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey && !/[ąćęłńóśźż]/i.test(e.key)) return;
    if (e.key === "Enter") press("enter");
    else if (e.key === "Backspace") press("back");
    else if (/^[a-ząćęłńóśźż]$/i.test(e.key)) press(e.key.toLowerCase());
  });
  $("giveup").addEventListener("click", () => {
    if (over) return newGame();
    current = "";
    over = true;
    stats.played++;
    stats.streak = 0;
    save("slowko-stats", stats);
    save("slowko-game", null);
    cover("Poddajesz się?", `Szukane słowo to „${answer}”.`, "Następne słowo", () => newGame());
  });

  const saved = load("slowko-game", null);
  newGame(saved && saved.answer ? saved : null);
})();
