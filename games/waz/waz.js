// Wąż: zbieraj owoce, rośnij i nie wjedź w ścianę ani w siebie.
// Sterowanie: przesunięcie palcem po planszy, strzałki/WASD albo przyciski pod planszą.

(() => {
  const { $, canvas, swipe, keys, loop, record, load, cover, onHide, colors: C, vibrate, pick } = Solo;
  const N = 18;
  const CELL = 20;
  const SIZE = N * CELL;
  const SPEEDS = { wolno: 7, srednio: 10, szybko: 14 };
  const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

  const ctx = canvas($("board"), SIZE, SIZE);
  let speed = load("waz-speed", "srednio");
  let snake, dir, queue, food, score, acc, alive, bonus;

  const game = loop((dt) => {
    acc += dt;
    const step = 1 / (SPEEDS[speed] + Math.min(score / 5, 6));
    while (acc >= step && alive) {
      acc -= step;
      tick();
    }
    if (bonus) bonus.t -= dt;
    if (bonus && bonus.t <= 0) bonus = null;
    draw();
    return alive;
  });

  function freeCell() {
    for (;;) {
      const x = Math.floor(Math.random() * N);
      const y = Math.floor(Math.random() * N);
      if (!snake.some((s) => s[0] === x && s[1] === y) && !(food && food[0] === x && food[1] === y)) return [x, y];
    }
  }

  function reset() {
    snake = [[5, 9], [4, 9], [3, 9]];
    dir = "right";
    queue = [];
    food = null;
    food = freeCell();
    bonus = null;
    score = 0;
    acc = 0;
    alive = true;
    $("score").textContent = 0;
    $("best").textContent = load("waz-best", 0);
  }

  function turn(d) {
    if (!game.running && alive && $("cover").hidden) {
      game.start();
      $("hint").textContent = "Zbieraj różowe owoce. Żółty bonus daje 5 punktów, ale szybko znika.";
    }
    const last = queue.length ? queue[queue.length - 1] : dir;
    const [lx, ly] = DIRS[last];
    const [nx, ny] = DIRS[d];
    if (lx + nx === 0 && ly + ny === 0) return; // zawracanie w miejscu
    if (d === last || queue.length > 2) return;
    queue.push(d);
  }

  function tick() {
    if (queue.length) dir = queue.shift();
    const [dx, dy] = DIRS[dir];
    const head = [snake[0][0] + dx, snake[0][1] + dy];
    const tailMoves = !(head[0] === food[0] && head[1] === food[1]);
    const body = tailMoves ? snake.slice(0, -1) : snake;
    if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || body.some((s) => s[0] === head[0] && s[1] === head[1])) {
      return die();
    }
    snake.unshift(head);
    if (tailMoves) snake.pop();
    else {
      score += 1;
      food = freeCell();
      if (!bonus && Math.random() < 0.18) bonus = { at: freeCell(), t: 6 };
    }
    if (bonus && head[0] === bonus.at[0] && head[1] === bonus.at[1]) {
      score += 5;
      bonus = null;
      vibrate(30);
    }
    $("score").textContent = score;
  }

  function die() {
    alive = false;
    vibrate(120);
    const r = record("waz-best", score);
    $("best").textContent = r.best;
    draw();
    cover("Koniec!", `Długość węża: ${snake.length}. Punkty: ${score}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", start);
  }

  function rect(x, y, color, pad = 1, r = 5) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x * CELL + pad, y * CELL + pad, CELL - pad * 2, CELL - pad * 2, r);
    ctx.fill();
  }

  function draw() {
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    for (let y = 0; y < N; y++) for (let x = (y % 2); x < N; x += 2) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    rect(food[0], food[1], C.pink, 3, 9);
    if (bonus) {
      ctx.globalAlpha = bonus.t < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(bonus.t * 8)) : 1;
      rect(bonus.at[0], bonus.at[1], C.yellow, 2, 3);
      ctx.globalAlpha = 1;
    }
    snake.forEach((s, i) => rect(s[0], s[1], i === 0 ? C.lime : i % 2 ? C.green : "#8AD34E", 1, i === 0 ? 7 : 4));
    // oczy
    const [hx, hy] = snake[0];
    const [dx, dy] = DIRS[dir];
    ctx.fillStyle = C.ink;
    for (const side of [-1, 1]) {
      const ex = hx * CELL + CELL / 2 + dx * 4 + dy * side * 4;
      const ey = hy * CELL + CELL / 2 + dy * 4 - dx * side * 4;
      ctx.beginPath();
      ctx.arc(ex, ey, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function start() {
    reset();
    draw();
    $("hint").textContent = "Przesuń palcem albo dotknij strzałki, żeby ruszyć.";
  }

  swipe($("frame"), turn, 18);
  keys(turn);
  $("pad").addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (b) {
      e.preventDefault();
      turn(b.dataset.dir);
    }
  });
  pick($("speed"), speed, (v) => {
    speed = v;
    Solo.save("waz-speed", v);
  });
  onHide(() => {
    if (game.running) {
      game.stop();
      cover("Pauza", "", "Graj dalej", () => game.start());
    }
  });
  start();
})();
