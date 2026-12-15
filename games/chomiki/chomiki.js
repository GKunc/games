// Chomiki: w 45 sekund stuknij jak najwięcej chomików, zanim schowają się z powrotem.
// Jeży nie ruszaj: kosztują punkty. Gwiazdka jest warta 5 punktów.

(() => {
  const { $, record, load, cover, vibrate } = Solo;
  const ROUND = 45;
  const holes = [...document.querySelectorAll(".mole-hole")];
  let score, left, timer, spawner, combo, active;

  function show(hole) {
    const r = Math.random();
    const kind = r < 0.12 ? "hedgehog" : r < 0.2 ? "gold" : "mole";
    const progress = 1 - left / ROUND;
    const stay = Math.max(450, 1100 - progress * 600) * (kind === "gold" ? 0.7 : 1);
    hole.dataset.kind = kind;
    hole.classList.add("is-up");
    hole._hide = setTimeout(() => {
      if (hole.classList.contains("is-up") && kind !== "hedgehog") combo = 0;
      hide(hole);
    }, stay);
  }

  function hide(hole) {
    clearTimeout(hole._hide);
    hole.classList.remove("is-up", "is-hit");
  }

  function spawn() {
    const free = holes.filter((h) => !h.classList.contains("is-up"));
    if (free.length) show(free[Math.floor(Math.random() * free.length)]);
    const progress = 1 - left / ROUND;
    spawner = setTimeout(spawn, Math.max(320, 800 - progress * 480) * (0.7 + Math.random() * 0.6));
  }

  function hit(hole) {
    if (!active || !hole.classList.contains("is-up") || hole.classList.contains("is-hit")) return;
    const kind = hole.dataset.kind;
    hole.classList.add("is-hit");
    if (kind === "hedgehog") {
      score = Math.max(0, score - 5);
      combo = 0;
      vibrate(150);
      float(hole, "−5");
    } else {
      combo++;
      const pts = (kind === "gold" ? 5 : 1) + (combo >= 5 ? 1 : 0);
      score += pts;
      vibrate(15);
      float(hole, `+${pts}`);
    }
    $("score").textContent = score;
    clearTimeout(hole._hide);
    hole._hide = setTimeout(() => hide(hole), 180);
  }

  function float(hole, text) {
    const el = document.createElement("span");
    el.className = "mole-float";
    el.textContent = text;
    hole.appendChild(el);
    setTimeout(() => el.remove(), 600);
  }

  function start() {
    score = 0;
    left = ROUND;
    combo = 0;
    active = true;
    $("score").textContent = 0;
    $("time").textContent = left;
    holes.forEach(hide);
    spawn();
    timer = setInterval(() => {
      left--;
      $("time").textContent = left;
      if (left <= 0) end();
    }, 1000);
  }

  function end() {
    active = false;
    clearInterval(timer);
    clearTimeout(spawner);
    holes.forEach(hide);
    const r = record("chomiki-best", score);
    $("best").textContent = r.best;
    cover("Czas minął!", `${Solo.plural(score, "punkt", "punkty", "punktów")}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", start);
  }

  holes.forEach((h) => h.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    hit(h);
  }));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && active) {
      active = false;
      clearInterval(timer);
      clearTimeout(spawner);
      holes.forEach(hide);
      cover("Pauza", "", "Graj dalej", () => {
        active = true;
        spawn();
        timer = setInterval(() => {
          left--;
          $("time").textContent = left;
          if (left <= 0) end();
        }, 1000);
      });
    }
  });
  $("best").textContent = load("chomiki-best", 0);
  cover("Chomiki", "Stukaj chomiki, zanim się schowają. Gwiazdka: 5 punktów. Jeż: minus 5!", "Start", start);
})();
