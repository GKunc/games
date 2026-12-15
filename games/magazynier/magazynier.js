// Magazynier: wepchnij wszystkie skrzynie na oznaczone pola. Skrzynie można tylko pchać, nie ciągnąć.
// Poziomy są sprawdzone programem: każdy ma rozwiązanie.

(() => {
  const { $, load, save, swipe, keys, cover, vibrate } = Solo;
  const LEVELS = [
    ["#####", "#@$.#", "#####"],
    ["######", "#    #", "#@$ .#", "#    #", "######"],
    ["######", "#.   #", "#.$$ #", "## @ #", " #   #", " #####"],
    ["#######", "#     #", "# $.$ #", "#@ .  #", "#######"],
    [" #####", "##   #", "#  $ #", "# #.@#", "# $. #", "######"],
    ["  ######", "  #    #", "### $$ #", "#  .@. #", "#  ## ##", "#     #", "#######"],
    ["########", "#   .  #", "# $##$ #", "#  .#  #", "##@    #", " #######"],
    ["#######", "#..   #", "#.$$$ #", "## @  #", " #    #", " ######"],
    ["########", "#      #", "# #$$# #", "# .@ . #", "# #  # #", "#      #", "########"],
    ["#######", "#  .  #", "# $#$ #", "# .#. #", "#  $  #", "#  @  #", "#######"],
    ["######", "#    ##", "# $$  #", "#.#@  #", "#. $  #", "#.  ###", "#####"],
    ["########", "#.     #", "# ## $ #", "#  $ # #", "##.@   #", " #######"],
  ];

  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const boardEl = $("board");
  let level = Math.min(load("magazynier-level", 0), LEVELS.length - 1);
  let walls, goals, boxes, player, w, h, moves, pushes, history, facing;

  function parse() {
    const rows = LEVELS[level];
    h = rows.length;
    w = Math.max(...rows.map((r) => r.length));
    walls = new Set();
    goals = new Set();
    boxes = new Set();
    // Pola poza murami (na zewnątrz planszy) zostają puste.
    rows.forEach((row, y) => [...row.padEnd(w)].forEach((ch, x) => {
      const k = y * w + x;
      if (ch === "#") walls.add(k);
      if (".*+".includes(ch)) goals.add(k);
      if ("$*".includes(ch)) boxes.add(k);
      if ("@+".includes(ch)) player = k;
    }));
    moves = 0;
    pushes = 0;
    history = [];
    facing = "down";
    render();
  }

  function outside(k) {
    // Pole jest wewnątrz, jeśli w jego wierszu leży między murami.
    const y = Math.floor(k / w);
    const row = LEVELS[level][y];
    const x = k % w;
    return x < row.indexOf("#") || x > row.lastIndexOf("#");
  }

  function render() {
    boardEl.style.setProperty("--w", w);
    boardEl.style.setProperty("--h", h);
    let html = "";
    for (let k = 0; k < w * h; k++) {
      let cls = "sb";
      if (walls.has(k)) cls += " wall";
      else if (outside(k)) cls += " out";
      else cls += " floor";
      if (goals.has(k)) cls += " goal";
      let inner = "";
      if (boxes.has(k)) inner = `<i class="box${goals.has(k) ? " is-home" : ""}"></i>`;
      if (k === player) inner = `<i class="me face-${facing}"></i>`;
      html += `<span class="${cls}">${inner}</span>`;
    }
    boardEl.innerHTML = html;
    $("level").textContent = `${level + 1}/${LEVELS.length}`;
    $("moves").textContent = moves;
    $("pushes").textContent = pushes;
    $("undo").disabled = !history.length;
    $("prev").disabled = level === 0;
    $("next").disabled = level >= Math.min(load("magazynier-level", 0), LEVELS.length - 1);
  }

  function step(dir) {
    if (!$("cover").hidden) return;
    const [dx, dy] = DIRS[dir];
    const x = player % w;
    const y = Math.floor(player / w);
    const n = (y + dy) * w + x + dx;
    facing = dir;
    if (walls.has(n)) return render();
    let pushed = false;
    if (boxes.has(n)) {
      const t = (y + 2 * dy) * w + x + 2 * dx;
      if (walls.has(t) || boxes.has(t)) {
        vibrate(30);
        return render();
      }
      history.push({ player, boxes: [...boxes], moves, pushes });
      boxes.delete(n);
      boxes.add(t);
      pushes++;
      pushed = true;
    }
    if (!pushed) history.push({ player, boxes: [...boxes], moves, pushes });
    player = n;
    moves++;
    render();
    if ([...boxes].every((b) => goals.has(b))) win();
  }

  function win() {
    const unlocked = Math.max(load("magazynier-level", 0), level + 1);
    save("magazynier-level", Math.min(unlocked, LEVELS.length - 1));
    const best = load("magazynier-best", {});
    const isNew = !best[level] || moves < best[level];
    if (isNew) best[level] = moves;
    save("magazynier-best", best);
    const last = level === LEVELS.length - 1;
    setTimeout(() => cover(
      last ? "Wszystkie poziomy!" : `Poziom ${level + 1} gotowy`,
      `${Solo.plural(moves, "krok", "kroki", "kroków")}, ${Solo.plural(pushes, "pchnięcie", "pchnięcia", "pchnięć")}.${isNew ? " Twój najlepszy wynik na tym poziomie." : ""}`,
      last ? "Zagraj jeszcze raz" : "Następny poziom",
      () => {
        if (!last) level++;
        parse();
      },
    ), 250);
  }

  swipe($("frame"), step, 18);
  keys(step);
  $("pad").addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.preventDefault();
    step(b.dataset.dir);
  });
  $("undo").addEventListener("click", () => {
    const prev = history.pop();
    if (!prev) return;
    player = prev.player;
    boxes = new Set(prev.boxes);
    moves = prev.moves;
    pushes = prev.pushes;
    render();
  });
  $("restart").addEventListener("click", parse);
  $("prev").addEventListener("click", () => {
    if (level > 0) level--;
    parse();
  });
  $("next").addEventListener("click", () => {
    if (level < Math.min(load("magazynier-level", 0), LEVELS.length - 1)) level++;
    parse();
  });
  parse();
})();
