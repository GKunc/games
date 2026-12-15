// Rachmistrz: rozwiąż jak najwięcej działań w 60 sekund. Odpowiedź sprawdza się sama.
// Działania robią się trudniejsze z każdą dobrą odpowiedzią.

(() => {
  const { $, record, load, cover, vibrate } = Solo;
  const ROUND = 60;
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  let q, answer, input, score, streak, left, timer, active;

  function question() {
    const lvl = Math.min(score, 30);
    const kinds = ["+", "-"];
    if (lvl >= 4) kinds.push("×");
    if (lvl >= 8) kinds.push("÷");
    const k = kinds[rnd(0, kinds.length - 1)];
    const top = 10 + lvl * 3;
    let a, b, res;
    if (k === "+") { a = rnd(2, top); b = rnd(2, top); res = a + b; }
    else if (k === "-") { a = rnd(5, top + 5); b = rnd(1, a); res = a - b; }
    else if (k === "×") { a = rnd(2, 5 + Math.floor(lvl / 3)); b = rnd(2, 10); res = a * b; }
    else { b = rnd(2, 9); res = rnd(2, 5 + Math.floor(lvl / 3)); a = b * res; }
    q = `${a} ${k} ${b}`;
    answer = String(res);
    input = "";
    show();
  }

  function show() {
    $("q").textContent = q;
    $("a").textContent = input || "?";
    $("a").classList.toggle("is-empty", !input);
  }

  function type(d) {
    if (!active) return;
    if (d === "back") input = input.slice(0, -1);
    else if (input.length < 4) input += d;
    show();
    if (input === answer) {
      score++;
      streak++;
      if (streak % 5 === 0) {
        left += 3;
        flash("+3 s");
      }
      $("score").textContent = score;
      $("card").classList.remove("is-ok");
      void $("card").offsetWidth;
      $("card").classList.add("is-ok");
      setTimeout(question, 120);
    } else if (input.length >= answer.length) {
      streak = 0;
      vibrate(80);
      $("card").classList.remove("is-bad");
      void $("card").offsetWidth;
      $("card").classList.add("is-bad");
      setTimeout(() => {
        input = "";
        show();
      }, 250);
    }
  }

  function flash(t) {
    $("bonus").textContent = t;
    $("bonus").classList.remove("is-on");
    void $("bonus").offsetWidth;
    $("bonus").classList.add("is-on");
  }

  function start() {
    score = 0;
    streak = 0;
    left = ROUND;
    active = true;
    $("score").textContent = 0;
    $("time").textContent = left;
    question();
    clearInterval(timer);
    timer = setInterval(() => {
      left--;
      $("time").textContent = left;
      if (left <= 0) end();
    }, 1000);
  }

  function end() {
    active = false;
    clearInterval(timer);
    const r = record("rachmistrz-best", score);
    $("best").textContent = r.best;
    cover("Czas!", `Poprawne odpowiedzi: ${score}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", start);
  }

  $("keys").addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.preventDefault();
    type(b.dataset.k);
  });
  document.addEventListener("keydown", (e) => {
    if (/^\d$/.test(e.key)) type(e.key);
    else if (e.key === "Backspace") type("back");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) {
      active = false;
      clearInterval(timer);
      cover("Pauza", "", "Graj dalej", () => {
        active = true;
        timer = setInterval(() => {
          left--;
          $("time").textContent = left;
          if (left <= 0) end();
        }, 1000);
      });
    }
  });
  $("best").textContent = load("rachmistrz-best", 0);
  cover("Rachmistrz", "60 sekund na jak najwięcej działań. Co pięć dobrych odpowiedzi z rzędu dostajesz 3 sekundy więcej.", "Start", start);
})();
