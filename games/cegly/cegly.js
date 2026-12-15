// Cegły: odbijaj piłkę paletką i rozbij wszystkie cegły. Paletkę prowadzisz palcem.

(() => {
  const { $, canvas, loop, record, load, cover, onHide, colors: C, vibrate } = Solo;
  const W = 360;
  const H = 480;
  const ROWS_COLORS = [C.pink, C.coral, C.orange, C.yellow, C.lime, C.mint, C.sky, C.violet];
  const cv = $("board");
  const ctx = canvas(cv, W, H);
  let paddle, ball, bricks, lives, score, level, stuck;

  const game = loop(step);

  function buildLevel() {
    bricks = [];
    const rows = Math.min(4 + level, 8);
    const cols = 8;
    const bw = (W - 20) / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Od 3. poziomu część cegieł jest twardsza, a niektóre miejsca zostają puste.
        if (level >= 2 && (r + c + level) % 7 === 0) continue;
        const hp = level >= 3 && r < 2 ? 2 : 1;
        bricks.push({ x: 10 + c * bw, y: 50 + r * 20, w: bw - 4, h: 16, hp, color: ROWS_COLORS[r % ROWS_COLORS.length] });
      }
    }
  }

  function resetBall() {
    stuck = true;
    ball = { x: paddle.x, y: H - 46, vx: 0, vy: 0, r: 7 };
  }

  function launch() {
    if (!stuck) return;
    stuck = false;
    const speed = 300 + level * 25;
    const a = (-Math.PI / 2) + (Math.random() - 0.5) * 0.7;
    ball.vx = Math.cos(a) * speed;
    ball.vy = Math.sin(a) * speed;
  }

  function newGame() {
    lives = 3;
    score = 0;
    level = 1;
    paddle = { x: W / 2, w: 74, y: H - 30 };
    buildLevel();
    resetBall();
    hud();
    draw();
    game.start();
  }

  function hud() {
    $("score").textContent = score;
    $("lives").textContent = "●".repeat(lives) || "–";
    $("level").textContent = level;
    $("best").textContent = load("cegly-best", 0);
  }

  function step(dt) {
    if (stuck) {
      ball.x = paddle.x;
    } else {
      // Kilka mniejszych kroków, żeby szybka piłka nie przelatywała przez cegły.
      const parts = 4;
      for (let i = 0; i < parts; i++) if (move(dt / parts) === "lost") break;
    }
    draw();
    return true;
  }

  function move(dt) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }

    // Paletka: kąt odbicia zależy od miejsca trafienia.
    if (ball.vy > 0 && ball.y + ball.r >= paddle.y && ball.y + ball.r <= paddle.y + 14 && Math.abs(ball.x - paddle.x) <= paddle.w / 2 + ball.r) {
      const hit = (ball.x - paddle.x) / (paddle.w / 2);
      const speed = Math.min(Math.hypot(ball.vx, ball.vy) * 1.01, 560);
      const a = -Math.PI / 2 + Math.max(-1, Math.min(1, hit)) * 1.1;
      ball.vx = Math.cos(a) * speed;
      ball.vy = Math.sin(a) * speed;
      ball.y = paddle.y - ball.r;
    }

    for (const b of bricks) {
      if (b.hp <= 0) continue;
      const nx = Math.max(b.x, Math.min(ball.x, b.x + b.w));
      const ny = Math.max(b.y, Math.min(ball.y, b.y + b.h));
      const dx = ball.x - nx;
      const dy = ball.y - ny;
      if (dx * dx + dy * dy > ball.r * ball.r) continue;
      if (Math.abs(dx) > Math.abs(dy)) ball.vx = Math.sign(dx || -ball.vx) * Math.abs(ball.vx);
      else ball.vy = Math.sign(dy || -ball.vy) * Math.abs(ball.vy);
      b.hp--;
      score += b.hp ? 5 : 10;
      hud();
      if (bricks.every((x) => x.hp <= 0)) {
        level++;
        score += 50;
        buildLevel();
        resetBall();
        hud();
        vibrate(40);
      }
      break;
    }

    if (ball.y > H + 20) {
      lives--;
      vibrate(120);
      hud();
      if (lives <= 0) {
        gameOver();
        return "lost";
      }
      resetBall();
      return "lost";
    }
  }

  function gameOver() {
    game.stop();
    const r = record("cegly-best", score);
    hud();
    cover("Koniec gry", `Poziom ${level}, ${Solo.plural(score, "punkt", "punkty", "punktów")}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", newGame);
  }

  function draw() {
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, 0, W, H);
    for (const b of bricks) {
      if (b.hp <= 0) continue;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = b.hp > 1 ? 3 : 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = C.ivory;
    ctx.beginPath();
    ctx.roundRect(paddle.x - paddle.w / 2, paddle.y, paddle.w, 12, 6);
    ctx.fill();
    ctx.fillStyle = C.yellow;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    if (stuck) {
      ctx.fillStyle = "rgba(242,244,255,0.85)";
      ctx.font = "600 16px Bricolage Grotesque, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Dotknij, żeby wystrzelić piłkę", W / 2, H / 2 + 60);
    }
  }

  // Paletka idzie za palcem w całej ramce, nie trzeba trafiać w nią samą.
  function follow(e) {
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, x));
  }
  const frame = $("frame");
  frame.addEventListener("pointerdown", (e) => { follow(e); });
  frame.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" || e.buttons) follow(e); });
  frame.addEventListener("pointerup", launch);
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") paddle.x = Math.max(paddle.w / 2, paddle.x - 24);
    else if (e.key === "ArrowRight") paddle.x = Math.min(W - paddle.w / 2, paddle.x + 24);
    else if (e.key === " " || e.key === "ArrowUp") launch();
    else return;
    e.preventDefault();
  });
  onHide(() => {
    if (game.running) {
      game.stop();
      cover("Pauza", "", "Graj dalej", () => game.start());
    }
  });
  newGame();
})();
