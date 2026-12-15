// Wieża: stuknij, żeby położyć przesuwający się blok na wieży. To, co wystaje, odpada.

(() => {
  const { $, canvas, loop, record, load, cover, colors: C, vibrate } = Solo;
  const W = 360;
  const H = 540;
  const BH = 26;
  const TINTS = [C.pink, C.coral, C.orange, C.yellow, C.lime, C.green, C.mint, C.sky, C.violet, C.rose];
  const ctx = canvas($("board"), W, H);
  let stack, moving, falling, cam, score, perfect, over;

  const game = loop((dt) => {
    if (moving) {
      moving.x += moving.v * dt;
      if (moving.x < -moving.w * 0.5) { moving.x = -moving.w * 0.5; moving.v *= -1; }
      if (moving.x + moving.w > W + moving.w * 0.5) { moving.x = W + moving.w * 0.5 - moving.w; moving.v *= -1; }
    }
    falling.forEach((f) => { f.vy += 900 * dt; f.y += f.vy * dt; });
    falling = falling.filter((f) => f.y < cam + H + 50);
    const target = Math.max(0, stack.length * BH - H * 0.55);
    cam += (target - cam) * Math.min(1, dt * 6);
    draw();
    return true;
  });

  function newBlock() {
    const top = stack[stack.length - 1];
    const fromLeft = stack.length % 2 === 0;
    const speed = Math.min(150 + stack.length * 9, 420);
    moving = { x: fromLeft ? -top.w * 0.5 : W - top.w * 0.5, w: top.w, v: fromLeft ? speed : -speed };
  }

  function newGame() {
    stack = [{ x: W / 2 - 80, w: 160 }];
    falling = [];
    cam = 0;
    score = 0;
    perfect = 0;
    over = false;
    $("score").textContent = 0;
    $("best").textContent = load("wieza-best", 0);
    newBlock();
    game.start();
  }

  function drop() {
    if (over || !moving) return;
    const top = stack[stack.length - 1];
    const left = Math.max(moving.x, top.x);
    const right = Math.min(moving.x + moving.w, top.x + top.w);
    const level = stack.length;
    if (right - left <= 0) {
      falling.push({ x: moving.x, w: moving.w, y: yOf(level), vy: 0, level });
      moving = null;
      return end();
    }
    let x = left;
    let w = right - left;
    if (Math.abs(moving.x - top.x) < 5) {
      // Idealne położenie: blok wskakuje równo, a po serii lekko się poszerza.
      x = top.x;
      w = top.w;
      perfect++;
      if (perfect >= 4) {
        w = Math.min(w + 8, 220);
        x -= 4;
      }
      vibrate(25);
    } else {
      perfect = 0;
      const offX = moving.x < top.x ? moving.x : right;
      const offW = moving.w - w;
      falling.push({ x: offX, w: offW, y: yOf(level), vy: 0, level });
    }
    stack.push({ x, w });
    score++;
    $("score").textContent = score;
    newBlock();
  }

  function yOf(level) {
    return H - 40 - (level + 1) * BH;
  }

  function end() {
    over = true;
    vibrate(150);
    const r = record("wieza-best", score);
    $("best").textContent = r.best;
    setTimeout(() => {
      game.stop();
      cover("Spadło!", `Wieża ma ${Solo.plural(score, "piętro", "piętra", "pięter")}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Buduj od nowa", newGame);
    }, 800);
  }

  function slab(x, level, w, y) {
    const top = (y ?? yOf(level)) + cam;
    ctx.fillStyle = TINTS[level % TINTS.length];
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, top, w, BH - 2, 4);
    ctx.fill();
    ctx.stroke();
  }

  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0E1A6E");
    g.addColorStop(1, C.table);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, H - 40 + cam, W, 40 + Math.max(0, -cam));
    stack.forEach((b, i) => slab(b.x, i, b.w));
    falling.forEach((f) => slab(f.x, f.level, f.w, f.y));
    if (moving) slab(moving.x, stack.length, moving.w);
    if (score === 0 && !over) {
      ctx.fillStyle = C.chalk;
      ctx.font = "700 18px Bricolage Grotesque, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Stuknij, żeby położyć blok", W / 2, 80);
    }
  }

  $("frame").addEventListener("pointerdown", (e) => {
    e.preventDefault();
    drop();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      drop();
    }
  });
  Solo.onHide(() => {
    if (game.running && !over) {
      game.stop();
      cover("Pauza", "", "Graj dalej", () => game.start());
    }
  });
  newGame();
})();
