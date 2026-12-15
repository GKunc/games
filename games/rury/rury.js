// Rury: obracaj kafelki, żeby woda ze źródła dotarła do wszystkich kranów bez przecieków.
// Sieć to losowe drzewo rozpięte na planszy, więc zawsze istnieje rozwiązanie.

(() => {
  const { $, load, save, record, cover, pick, canvas, colors: C, time } = Solo;
  const S = 360;
  const cv = $("board");
  const ctx = canvas(cv, S, S);
  const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
  const DIRS = [[UP, 0, -1, DOWN], [RIGHT, 1, 0, LEFT], [DOWN, 0, 1, UP], [LEFT, -1, 0, RIGHT]];
  let n = Number(load("rury-size", 6));
  let tiles, src, moves, started, timer, done;

  const rot = (m) => ((m << 1) | (m >> 3)) & 15;

  function generate() {
    const conn = Array(n * n).fill(0);
    src = Math.floor(n / 2) * n + Math.floor(n / 2);
    const inTree = new Set([src]);
    const frontier = [src];
    while (frontier.length) {
      const k = Math.floor(Math.random() * frontier.length);
      const i = frontier[k];
      const x = i % n;
      const y = Math.floor(i / n);
      const opts = DIRS.filter(([bit, dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        // Kafelki z czterema wyjściami są nudne: najwyżej trzy połączenia.
        return nx >= 0 && ny >= 0 && nx < n && ny < n && !inTree.has(ny * n + nx) && countBits(conn[i]) < 3;
      });
      if (!opts.length) {
        frontier.splice(k, 1);
        continue;
      }
      const [bit, dx, dy, back] = opts[Math.floor(Math.random() * opts.length)];
      const j = (y + dy) * n + x + dx;
      conn[i] |= bit;
      conn[j] |= back;
      inTree.add(j);
      frontier.push(j);
    }
    return conn;
  }

  const countBits = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

  function newGame() {
    const conn = generate();
    tiles = conn.map((m) => {
      let r = m;
      const turns = Math.floor(Math.random() * 4);
      for (let k = 0; k < turns; k++) r = rot(r);
      return r;
    });
    if (solved()) return newGame();
    moves = 0;
    started = 0;
    done = false;
    clearInterval(timer);
    $("time").textContent = "0:00";
    draw();
    hud();
  }

  function flow() {
    const lit = new Set([src]);
    const stack = [src];
    let leaks = 0;
    while (stack.length) {
      const i = stack.pop();
      const x = i % n;
      const y = Math.floor(i / n);
      for (const [bit, dx, dy, back] of DIRS) {
        if (!(tiles[i] & bit)) continue;
        const nx = x + dx, ny = y + dy;
        const j = ny * n + nx;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || !(tiles[j] & back)) {
          leaks++;
          continue;
        }
        if (!lit.has(j)) {
          lit.add(j);
          stack.push(j);
        }
      }
    }
    return { lit, leaks };
  }

  function solved() {
    const { lit, leaks } = flow();
    return lit.size === n * n && leaks === 0;
  }

  function hud() {
    $("moves").textContent = moves;
    const best = load(`rury-best-${n}`, null);
    $("best").textContent = best == null ? "–" : time(best);
  }

  function draw() {
    const c = S / n;
    const { lit } = flow();
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) * c;
      const y = Math.floor(i / n) * c;
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.beginPath();
      ctx.roundRect(x + 1.5, y + 1.5, c - 3, c - 3, 6);
      ctx.fill();
      const cx = x + c / 2;
      const cy = y + c / 2;
      const on = lit.has(i);
      ctx.strokeStyle = on ? C.sky : "#8E99D9";
      ctx.lineWidth = c * 0.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (const [bit, dx, dy] of DIRS) {
        if (!(tiles[i] & bit)) continue;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + (dx * c) / 2, cy + (dy * c) / 2);
      }
      ctx.stroke();
      const ends = countBits(tiles[i]);
      if (i === src) {
        ctx.fillStyle = C.yellow;
        ctx.beginPath();
        ctx.roundRect(cx - c * 0.24, cy - c * 0.24, c * 0.48, c * 0.48, 5);
        ctx.fill();
      } else if (ends === 1) {
        ctx.fillStyle = on ? C.sky : C.ivory;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, c * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  cv.addEventListener("click", (e) => {
    if (done) return;
    const rect = cv.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * n);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * n);
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    const i = y * n + x;
    tiles[i] = rot(tiles[i]);
    moves++;
    if (!started) {
      started = Date.now();
      timer = setInterval(() => ($("time").textContent = time((Date.now() - started) / 1000)), 500);
    }
    draw();
    hud();
    if (solved()) {
      done = true;
      clearInterval(timer);
      const secs = Math.round((Date.now() - started) / 1000);
      const r = record(`rury-best-${n}`, secs, true);
      hud();
      setTimeout(() => cover("Woda płynie!", `Sieć ${n}×${n} w ${time(secs)}, ${Solo.plural(moves, "obrót", "obroty", "obrotów")}.${r.isNew ? " Nowy rekord!" : ""}`, "Następna sieć", newGame), 500);
    }
  });
  pick($("size"), String(n), (v) => {
    n = Number(v);
    save("rury-size", n);
    newGame();
  });
  $("new-game").addEventListener("click", newGame);
  newGame();
})();
