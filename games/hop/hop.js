// Hop: skacz po platformach coraz wyżej. Przytrzymaj lewą albo prawą połowę ekranu, żeby skręcić.
// Ludzik odbija się sam, a gdy wypadnie poniżej ekranu, gra się kończy.

(() => {
  const { $, canvas, loop, record, load, cover, onHide, colors: C, vibrate } = Solo;
  const W = 360;
  const H = 560;
  const ctx = canvas($("board"), W, H);
  let me, plats, camY, height, steer, over, maxY;

  const game = loop(step);

  function newGame() {
    me = { x: W / 2, y: H - 80, vx: 0, vy: -620, w: 30, h: 30 };
    plats = [{ x: W / 2 - 40, y: H - 40, w: 80, kind: "normal" }];
    camY = 0;
    maxY = me.y;
    height = 0;
    steer = 0;
    over = false;
    let y = H - 40;
    while (y > -H) {
      y -= 60 + Math.random() * 40;
      plats.push(makePlat(y));
    }
    $("score").textContent = 0;
    $("best").textContent = load("hop-best", 0);
    game.start();
  }

  function makePlat(y) {
    const level = Math.max(0, -y / 1000);
    const r = Math.random();
    const kind = r < Math.min(0.08 + level * 0.03, 0.3) ? "moving" : r < Math.min(0.12 + level * 0.05, 0.45) ? "weak" : r < 0.5 ? "normal" : r < 0.56 ? "spring" : "normal";
    return { x: Math.random() * (W - 70), y, w: 70, kind, dir: Math.random() < 0.5 ? -1 : 1, broken: false };
  }

  function step(dt) {
    if (!over) {
      me.vx += (steer * 1400 - me.vx * 6) * dt;
      me.x += me.vx * dt;
      if (me.x < -me.w / 2) me.x = W + me.w / 2;
      if (me.x > W + me.w / 2) me.x = -me.w / 2;
    }
    me.vy += 1300 * dt;
    const prevBottom = me.y + me.h / 2;
    me.y += me.vy * dt;

    for (const p of plats) {
      if (p.kind === "moving") {
        p.x += p.dir * 80 * dt;
        if (p.x < 0 || p.x + p.w > W) p.dir *= -1;
      }
      if (p.broken) p.y += 400 * dt;
      if (over || p.broken || me.vy <= 0) continue;
      const bottom = me.y + me.h / 2;
      if (prevBottom <= p.y && bottom >= p.y && me.x + me.w / 2 > p.x && me.x - me.w / 2 < p.x + p.w) {
        if (p.kind === "weak") {
          p.broken = true;
          continue;
        }
        me.y = p.y - me.h / 2;
        me.vy = p.kind === "spring" ? -1050 : -620;
        if (p.kind === "spring") vibrate(20);
      }
    }

    // Kamera jedzie tylko w górę.
    const target = me.y - H * 0.4;
    if (target < camY) camY = target;
    if (me.y < maxY) {
      maxY = me.y;
      height = Math.floor((H - 80 - maxY) / 10);
      $("score").textContent = height;
    }
    plats = plats.filter((p) => p.y < camY + H + 60);
    let top = Math.min(...plats.map((p) => p.y));
    while (top > camY - 80) {
      const gap = Math.min(60 + height / 25, 130) + Math.random() * 40;
      top -= gap;
      plats.push(makePlat(top));
    }

    if (!over && me.y - camY > H + 40) {
      over = true;
      vibrate(150);
      const r = record("hop-best", height);
      $("best").textContent = r.best;
      setTimeout(() => {
        game.stop();
        cover("Spadłeś!", `Wysokość: ${height} m.${r.isNew && height ? " Nowy rekord!" : ""}`, "Jeszcze raz", newGame);
      }, 300);
    }
    draw();
    return true;
  }

  function draw() {
    ctx.fillStyle = C.table;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    const off = ((-camY % 30) + 30) % 30;
    for (let y = off; y < H; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    for (const p of plats) {
      const y = p.y - camY;
      ctx.fillStyle = { normal: C.lime, moving: C.sky, weak: C.orange, spring: C.lime }[p.kind];
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(p.x, y, p.w, 12, 6);
      ctx.fill();
      ctx.stroke();
      if (p.kind === "weak") {
        ctx.beginPath();
        ctx.moveTo(p.x + p.w / 2 - 6, y);
        ctx.lineTo(p.x + p.w / 2, y + 6);
        ctx.lineTo(p.x + p.w / 2 - 3, y + 12);
        ctx.stroke();
      }
      if (p.kind === "spring") {
        ctx.fillStyle = C.pink;
        ctx.beginPath();
        ctx.roundRect(p.x + p.w / 2 - 8, y - 10, 16, 10, 3);
        ctx.fill();
        ctx.stroke();
      }
    }
    const x = me.x;
    const y = me.y - camY;
    ctx.fillStyle = C.yellow;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(x - me.w / 2, y - me.h / 2, me.w, me.h, 10);
    ctx.fill();
    ctx.stroke();
    const look = Math.max(-3, Math.min(3, me.vx / 60));
    ctx.fillStyle = C.ink;
    for (const ex of [-6, 6]) {
      ctx.beginPath();
      ctx.arc(x + ex + look, y - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sterowanie: przytrzymanie lewej/prawej połowy planszy albo strzałki.
  const frame = $("frame");
  const pointers = new Map();
  const updateSteer = () => {
    let s = 0;
    pointers.forEach((v) => (s += v));
    steer = Math.max(-1, Math.min(1, s));
  };
  frame.addEventListener("pointerdown", (e) => {
    const r = frame.getBoundingClientRect();
    pointers.set(e.pointerId, e.clientX - r.left < r.width / 2 ? -1 : 1);
    updateSteer();
  });
  frame.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const r = frame.getBoundingClientRect();
    pointers.set(e.pointerId, e.clientX - r.left < r.width / 2 ? -1 : 1);
    updateSteer();
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    updateSteer();
  };
  frame.addEventListener("pointerup", up);
  frame.addEventListener("pointercancel", up);
  frame.addEventListener("pointerleave", up);
  const keysDown = new Set();
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      keysDown.add(e.key);
      steer = (keysDown.has("ArrowRight") ? 1 : 0) - (keysDown.has("ArrowLeft") ? 1 : 0);
    }
  });
  document.addEventListener("keyup", (e) => {
    keysDown.delete(e.key);
    steer = (keysDown.has("ArrowRight") ? 1 : 0) - (keysDown.has("ArrowLeft") ? 1 : 0);
  });
  onHide(() => {
    if (game.running && !over) {
      game.stop();
      cover("Pauza", "", "Graj dalej", () => game.start());
    }
  });
  cover("Hop", "Przytrzymaj palec po lewej albo prawej stronie planszy, żeby skakać w tę stronę.", "Start", newGame);
  me = { x: W / 2, y: H - 80, vx: 0, w: 30, h: 30 };
  plats = [];
  camY = 0;
  draw();
})();
