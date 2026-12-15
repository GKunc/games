// Ptaszek: stukaj, żeby podfrunąć, i przelatuj przez szczeliny między kominami.

(() => {
  const { $, canvas, loop, record, load, cover, onHide, colors: C, vibrate } = Solo;
  const W = 360;
  const H = 540;
  const GROUND = H - 50;
  const GAP = 150;
  const PIPE_W = 58;
  const ctx = canvas($("board"), W, H);
  let bird, pipes, score, state, scroll, spawnIn;

  const game = loop(step);

  function reset() {
    bird = { x: 100, y: H / 2 - 40, vy: 0, r: 15 };
    pipes = [];
    score = 0;
    scroll = 0;
    spawnIn = 0.6;
    state = "ready";
    $("score").textContent = 0;
    $("best").textContent = load("ptaszek-best", 0);
    game.start();
  }

  function flap() {
    if (state === "dead") return;
    if (state === "ready") state = "fly";
    bird.vy = -330;
  }

  function step(dt) {
    const speed = 140 + Math.min(score * 3, 90);
    if (state !== "dead") scroll += speed * dt;
    if (state === "ready") {
      bird.y = H / 2 - 40 + Math.sin(performance.now() / 250) * 6;
    } else if (state === "fly") {
      bird.vy += 1100 * dt;
      bird.y += bird.vy * dt;
      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawnIn = 1.45;
        const top = 70 + Math.random() * (GROUND - GAP - 140);
        pipes.push({ x: W + 10, top, passed: false });
      }
      for (const p of pipes) {
        p.x -= speed * dt;
        if (!p.passed && p.x + PIPE_W < bird.x) {
          p.passed = true;
          score++;
          $("score").textContent = score;
        }
        const inX = bird.x + bird.r - 4 > p.x && bird.x - bird.r + 4 < p.x + PIPE_W;
        if (inX && (bird.y - bird.r + 4 < p.top || bird.y + bird.r - 4 > p.top + GAP)) die();
      }
      pipes = pipes.filter((p) => p.x > -PIPE_W - 10);
      if (bird.y + bird.r > GROUND) {
        bird.y = GROUND - bird.r;
        die();
      }
      if (bird.y < bird.r) {
        bird.y = bird.r;
        bird.vy = 0;
      }
    } else if (state === "dead" && bird.y + bird.r < GROUND) {
      bird.vy += 1400 * dt;
      bird.y = Math.min(GROUND - bird.r, bird.y + bird.vy * dt);
    }
    draw();
    return true;
  }

  function die() {
    if (state === "dead") return;
    state = "dead";
    vibrate(120);
    const r = record("ptaszek-best", score);
    $("best").textContent = r.best;
    setTimeout(() => {
      game.stop();
      cover("Bum!", `Przeleciane kominy: ${score}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", reset);
    }, 700);
  }

  function draw() {
    // niebo z chmurami
    ctx.fillStyle = C.table;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let i = 0; i < 4; i++) {
      const x = ((i * 140 - scroll * 0.2) % (W + 140) + W + 140) % (W + 140) - 70;
      const y = 60 + i * 70;
      ctx.beginPath();
      ctx.ellipse(x, y, 50, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 30, y - 10, 30, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // kominy
    for (const p of pipes) {
      ctx.fillStyle = C.mint;
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 3;
      for (const [y, h] of [[-10, p.top + 10], [p.top + GAP, GROUND - p.top - GAP]]) {
        ctx.beginPath();
        ctx.roundRect(p.x, y, PIPE_W, h, 6);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = C.ivory;
      ctx.beginPath();
      ctx.roundRect(p.x - 5, p.top - 18, PIPE_W + 10, 18, 5);
      ctx.roundRect(p.x - 5, p.top + GAP, PIPE_W + 10, 18, 5);
      ctx.fill();
      ctx.stroke();
    }
    // ziemia
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = C.green;
    ctx.fillRect(0, GROUND, W, 10);
    ctx.fillStyle = "rgba(18,15,61,0.25)";
    for (let x = -(scroll % 24); x < W; x += 24) ctx.fillRect(x, GROUND + 18, 12, 4);
    // ptaszek
    const tilt = Math.max(-0.5, Math.min(1.2, bird.vy / 500));
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(tilt);
    ctx.fillStyle = C.yellow;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, bird.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.orange;
    ctx.beginPath();
    ctx.moveTo(bird.r - 2, -3);
    ctx.lineTo(bird.r + 10, 2);
    ctx.lineTo(bird.r - 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.ivory;
    ctx.beginPath();
    const wing = state === "fly" && bird.vy < 0 ? -6 : 3;
    ctx.ellipse(-5, wing, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = C.ink;
    ctx.beginPath();
    ctx.arc(6, -5, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (state === "ready") {
      ctx.fillStyle = C.chalk;
      ctx.font = "700 18px Bricolage Grotesque, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Stuknij, żeby lecieć", W / 2, H / 2 + 40);
    }
  }

  $("frame").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    flap();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "ArrowUp") {
      e.preventDefault();
      flap();
    }
  });
  onHide(() => {
    if (game.running && state === "fly") {
      game.stop();
      cover("Pauza", "", "Graj dalej", () => game.start());
    }
  });
  reset();
})();
