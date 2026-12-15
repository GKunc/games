// Kolory: napis podaje nazwę koloru, ale jest wypisany innym (albo tym samym) kolorem.
// Odpowiedz, czy kolor liter zgadza się z napisem. 45 sekund, pomyłka kosztuje czas.

(() => {
  const { $, record, load, cover, vibrate } = Solo;
  const ROUND = 45;
  const SET = [
    ["czerwony", "#FF4D6D"],
    ["zielony", "#7ED957"],
    ["niebieski", "#6BB8FF"],
    ["żółty", "#FFD23F"],
    ["fioletowy", "#B98CFF"],
    ["biały", "#FFFFFF"],
  ];
  let match, score, streak, left, timer, active;

  function next() {
    const w = Math.floor(Math.random() * SET.length);
    match = Math.random() < 0.5;
    let c = w;
    if (!match) while (c === w) c = Math.floor(Math.random() * SET.length);
    const el = $("word");
    el.textContent = SET[w][0];
    el.style.color = SET[c][1];
    el.classList.remove("is-pop");
    void el.offsetWidth;
    el.classList.add("is-pop");
  }

  function answer(yes) {
    if (!active) return;
    if (yes === match) {
      streak++;
      score += streak >= 10 ? 2 : 1;
      $("score").textContent = score;
    } else {
      streak = 0;
      left = Math.max(0, left - 3);
      $("time").textContent = left;
      vibrate(100);
      $("card").classList.remove("is-bad");
      void $("card").offsetWidth;
      $("card").classList.add("is-bad");
      if (left <= 0) return end();
    }
    $("streak").textContent = streak >= 10 ? "Seria! ×2" : "";
    next();
  }

  function tick() {
    left--;
    $("time").textContent = left;
    if (left <= 0) end();
  }

  function start() {
    score = 0;
    streak = 0;
    left = ROUND;
    active = true;
    $("score").textContent = 0;
    $("time").textContent = left;
    $("streak").textContent = "";
    next();
    clearInterval(timer);
    timer = setInterval(tick, 1000);
  }

  function end() {
    active = false;
    clearInterval(timer);
    const r = record("kolory-best", score);
    $("best").textContent = r.best;
    cover("Koniec czasu", `${Solo.plural(score, "punkt", "punkty", "punktów")}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", start);
  }

  $("yes").addEventListener("pointerdown", (e) => { e.preventDefault(); answer(true); });
  $("no").addEventListener("pointerdown", (e) => { e.preventDefault(); answer(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") answer(false);
    if (e.key === "ArrowRight") answer(true);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) {
      active = false;
      clearInterval(timer);
      cover("Pauza", "", "Graj dalej", () => {
        active = true;
        timer = setInterval(tick, 1000);
      });
    }
  });
  $("best").textContent = load("kolory-best", 0);
  cover("Kolory", "Czy kolor liter zgadza się z tym, co mówi napis? Odpowiadaj szybko, ale pomyłka zabiera 3 sekundy.", "Start", start);
})();
