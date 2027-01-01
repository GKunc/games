// Rysowanie areny i pętla rundy. Ruch liczy symulacja.js, a tutaj jest tylko obraz i czas.

import { HEIGHT, RADIUS, STEP, WIDTH } from "./symulacja.js";

export const COUNTDOWN = 3000;
const RESUME = 1500;       // odliczanie po przerwie w połączeniu
const NAMES_FOR = 1400;    // tyle po starcie widać jeszcze imiona
const MARK_FOR = 2600;     // a tyle znak po zderzeniu
const MAX_FRAME = 0.1;     // uśpiona karta nie nadrabia całej przerwy naraz

// options: { sim, looks: { id: { name, color } }, onOut(ids) }
export function createArena(canvas, { sim, looks, onOut }) {
  const ctx = canvas.getContext("2d");
  const trails = document.createElement("canvas");
  const trailCtx = trails.getContext("2d");
  const marks = []; // { x, y, id, at }
  const before = new Map(sim.snakes.map((snake) => [snake, { x: snake.x, y: snake.y }]));
  let startAt = performance.now() + COUNTDOWN;
  let last = performance.now();
  let rest = 0;
  let paused = false;
  let request = 0;
  let scale = 0;

  // Kreski trzymamy na osobnym płótnie i tylko dorysowujemy kolejne kawałki.
  function fit() {
    const box = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.round(box.width * Math.min(2, devicePixelRatio || 1)));
    if (scale && canvas.width === width) return; // płótno zostaje z poprzedniej rundy, a skala jest nowa
    canvas.width = width;
    canvas.height = Math.round((width * HEIGHT) / WIDTH);
    const next = canvas.width / WIDTH;
    if (scale) {
      const copy = document.createElement("canvas");
      copy.width = trails.width;
      copy.height = trails.height;
      copy.getContext("2d").drawImage(trails, 0, 0);
      Object.assign(trails, { width: canvas.width, height: canvas.height });
      trailCtx.drawImage(copy, 0, 0, trails.width, trails.height);
    } else Object.assign(trails, { width: canvas.width, height: canvas.height });
    scale = next;
  }

  function drawTrails() {
    trailCtx.setTransform(scale, 0, 0, scale, 0, 0);
    trailCtx.lineWidth = RADIUS * 2;
    trailCtx.lineCap = "round";
    for (const snake of sim.snakes) {
      const from = before.get(snake);
      if (snake.gap <= 0 && (from.x !== snake.x || from.y !== snake.y)) {
        trailCtx.strokeStyle = looks[snake.id].color;
        trailCtx.beginPath();
        trailCtx.moveTo(from.x, from.y);
        trailCtx.lineTo(snake.x, snake.y);
        trailCtx.stroke();
      }
      from.x = snake.x;
      from.y = snake.y;
    }
  }

  // Podpis nad punktem, a pod nim, gdy u góry brakuje miejsca albo tam pokazuje strzałka.
  function label(text, x, y, color, below = false) {
    ctx.font = '800 26px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.textAlign = "center";
    const half = ctx.measureText(text).width / 2;
    const px = Math.min(WIDTH - half - 8, Math.max(half + 8, x));
    const py = below || y < 60 ? y + 48 : y - 24;
    ctx.lineWidth = 7;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0D0A2C";
    ctx.strokeText(text, px, py);
    ctx.fillStyle = color;
    ctx.fillText(text, px, py);
  }

  function draw(now) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(trails, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const waiting = now < startAt;
    for (const snake of sim.snakes) {
      if (!snake.alive) continue;
      const { name, color } = looks[snake.id];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(snake.x, snake.y, RADIUS + 3, 0, Math.PI * 2);
      ctx.fill();
      if (waiting) {
        // Strzałka: w którą stronę zaraz ruszy.
        ctx.strokeStyle = color;
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.save();
        ctx.translate(snake.x, snake.y);
        ctx.rotate(snake.dir);
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(52, 0);
        ctx.moveTo(40, -11);
        ctx.lineTo(53, 0);
        ctx.lineTo(40, 11);
        ctx.stroke();
        ctx.restore();
      }
      if (now < startAt + NAMES_FOR) label(name, snake.x, snake.y, color, waiting && Math.sin(snake.dir) < -0.2);
    }
    for (const { x, y, id, at } of marks) {
      if (now - at > MARK_FOR) continue;
      const { name, color } = looks[id];
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 13);
      ctx.lineTo(x + 13, y + 13);
      ctx.moveTo(x + 13, y - 13);
      ctx.lineTo(x - 13, y + 13);
      ctx.stroke();
      label(name, x, y, color);
    }
    if (waiting && !paused) {
      ctx.font = '800 300px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillStyle = "rgb(255 255 255 / 0.3)";
      ctx.fillText(String(Math.ceil((startAt - now) / 1000)), WIDTH / 2, HEIGHT / 2 + 100);
    }
  }

  function frame(now) {
    request = requestAnimationFrame(frame);
    fit();
    const passed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (!paused && now >= startAt && sim.alive > 1) {
      rest += passed;
      while (rest >= STEP && sim.alive > 1) {
        rest -= STEP;
        const out = sim.step();
        drawTrails();
        if (!out.length) continue;
        for (const id of out) {
          const { x, y } = sim.snakes.find((snake) => snake.id === id);
          marks.push({ x, y, id, at: now });
        }
        onOut(out);
      }
    }
    draw(now);
  }
  request = requestAnimationFrame(frame);

  return {
    pause(wanted) {
      if (wanted === paused) return;
      paused = wanted;
      if (!paused) startAt = Math.max(startAt, performance.now() + RESUME);
    },
    destroy() {
      cancelAnimationFrame(request);
    },
  };
}
