// Labirynt: doprowadź kulkę do wyjścia. Przesunięcie palcem toczy kulkę aż do najbliższego rozwidlenia.
// Każdy poziom to nowy, większy labirynt.

(() => {
  const { $, canvas, swipe, keys, load, save, cover, colors: C, time } = Solo;
  const S = 360;
  const cv = $("board");
  const ctx = canvas(cv, S, S);
  let level = load("labirynt-level", 1);
  let n, walls, pos, trail, started, timer, anim;

  // walls[i] = bity: 1 góra, 2 prawo, 4 dół, 8 lewo (ustawiony = ściana)
  const D = { up: [0, -1, 1, 4], right: [1, 0, 2, 8], down: [0, 1, 4, 1], left: [-1, 0, 8, 2] };

  function generate() {
    n = Math.min(6 + level * 2, 24);
    walls = Array(n * n).fill(15);
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) {
      const i = stack[stack.length - 1];
      const x = i % n;
      const y = Math.floor(i / n);
      const opts = Object.values(D).filter(([dx, dy]) => {
        const nx = x + dx, ny = y + dy;
        return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen.has(ny * n + nx);
      });
      if (!opts.length) {
        stack.pop();
        continue;
      }
      const [dx, dy, bit, back] = opts[Math.floor(Math.random() * opts.length)];
      const j = (y + dy) * n + x + dx;
      walls[i] &= ~bit;
      walls[j] &= ~back;
      seen.add(j);
      stack.push(j);
    }
  }

  function start() {
    generate();
    pos = 0;
    trail = new Set([0]);
    started = 0;
    clearInterval(timer);
    $("level").textContent = level;
    $("time").textContent = "0:00";
    draw(pos % n, Math.floor(pos / n));
  }

  function openDirs(i) {
    return Object.keys(D).filter((k) => !(walls[i] & D[k][2]));
  }

  function move(dir) {
    if (anim || !$("cover").hidden) return;
    if (walls[pos] & D[dir][2]) return;
    if (!started) {
      started = Date.now();
      timer = setInterval(() => ($("time").textContent = time((Date.now() - started) / 1000)), 500);
    }
    // Toczy się, dopóki korytarz prowadzi prosto i nie ma rozwidlenia ani wyjścia.
    const path = [];
    let i = pos;
    for (;;) {
      const [dx, dy] = D[dir];
      i = i + dy * n + dx;
      path.push(i);
      if (i === n * n - 1) break;
      const open = openDirs(i);
      if (open.length !== 2 || !open.includes(dir)) break;
    }
    animate(path);
  }

  function animate(path) {
    let k = 0;
    let from = pos;
    let t = 0;
    let last = performance.now();
    const step = (now) => {
      t += (now - last) / 55;
      last = now;
      while (t >= 1 && k < path.length) {
        t -= 1;
        from = path[k];
        trail.add(from);
        k++;
      }
      if (k >= path.length) {
        pos = from;
        anim = 0;
        draw(pos % n, Math.floor(pos / n));
        if (pos === n * n - 1) win();
        return;
      }
      const to = path[k];
      const fx = from % n, fy = Math.floor(from / n);
      const tx = to % n, ty = Math.floor(to / n);
      draw(fx + (tx - fx) * t, fy + (ty - fy) * t);
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  function win() {
    clearInterval(timer);
    const secs = (Date.now() - started) / 1000;
    level++;
    save("labirynt-level", level);
    cover("Wyjście!", `Poziom ${level - 1} w ${time(secs)}. Następny labirynt będzie większy.`, "Dalej", start);
  }

  function draw(bx, by) {
    const c = S / n;
    ctx.fillStyle = C.deep;
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = "rgba(215,247,91,0.18)";
    trail.forEach((i) => ctx.fillRect((i % n) * c, Math.floor(i / n) * c, c, c));
    ctx.fillStyle = C.lime;
    ctx.fillRect((n - 1) * c + c * 0.15, (n - 1) * c + c * 0.15, c * 0.7, c * 0.7);
    ctx.strokeStyle = C.ivory;
    ctx.lineWidth = Math.max(2, c * 0.12);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) * c;
      const y = Math.floor(i / n) * c;
      if (walls[i] & 1) { ctx.moveTo(x, y); ctx.lineTo(x + c, y); }
      if (walls[i] & 8) { ctx.moveTo(x, y); ctx.lineTo(x, y + c); }
      if (i % n === n - 1 && walls[i] & 2) { ctx.moveTo(x + c, y); ctx.lineTo(x + c, y + c); }
      if (Math.floor(i / n) === n - 1 && walls[i] & 4) { ctx.moveTo(x, y + c); ctx.lineTo(x + c, y + c); }
    }
    ctx.stroke();
    ctx.fillStyle = C.pink;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx * c + c / 2, by * c + c / 2, c * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  swipe($("frame"), move, 16);
  keys(move);
  $("restart").addEventListener("click", () => {
    level = 1;
    save("labirynt-level", 1);
    start();
  });
  $("other").addEventListener("click", start);
  start();
})();
