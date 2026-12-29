// Animacje strzałów w Statkach: nadlatujący pocisk, plusk, trafienie, zatopienie i zagłada całej floty.
//
//   const layer = createLayer();
//   layer.attach(plansza);        // po każdym przerysowaniu strony: to samo płótno trafia na nową planszę
//   layer.shell(x, y, sekundy, strona);
//   layer.splash(x, y);  layer.hit(x, y);  layer.sink(pola);  layer.finale(pola);
//
// Płótno leży nad planszą i trochę poza nią wystaje, żeby wybuch przy brzegu nie był ucięty.
// Wszystko jest liczone w polach: 1 to bok pola, a (x + 0.5, y + 0.5) to środek pola.

import { SIZE } from "./zasady.js";

const INK = "#120F3D";
const PAPER = "#FFF4D6";
const FIRE = ["#E2432A", "#FF8A5B", "#FFC93C", "#FFF4D6"]; // od brzegu do środka
const WATER = ["#1E36C8", "#5B74EA", "#A9B8FF"];
const SMOKE = ["#4A4675", "#7F7BA3", "#B9B5C4"];
const MARGIN = 2.2;   // ile pól płótno wystaje poza planszę
const SHAKE_LIMIT = 0.3; // o tyle pól najwyżej odskakuje plansza przy wstrząsie
const MAX_STEP = 0.05; // po powrocie do karty animacja rusza stąd, gdzie stanęła

const TAU = Math.PI * 2;
const random = (from, to) => from + Math.random() * (to - from);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const easeOut = (t) => 1 - (1 - t) ** 3;
// Wyskakuje trochę za daleko i wraca.
const pop = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export function createLayer() {
  const canvas = document.createElement("canvas");
  canvas.className = "sea-fx";
  canvas.setAttribute("aria-hidden", "true");
  canvas.hidden = true;
  const ctx = canvas.getContext("2d");
  let grid = null;
  let place = null;  // położenie planszy na płótnie, w pikselach płótna
  let items = [];    // { z, wait, life, age, draw(t, s) }: t od 0 do 1, s w sekundach
  let frame = 0;
  let before = 0;

  // ---------- Płótno ----------

  function measure() {
    const cells = grid.querySelectorAll(".cell");
    const box = grid.getBoundingClientRect();
    const first = cells[0].getBoundingClientRect();
    const last = cells[cells.length - 1].getBoundingClientRect();
    const unit = (last.right - first.left) / SIZE;
    if (!unit) return;
    // Z boków tylko do krawędzi ekranu, żeby strona nie zaczęła się przewijać na boki (także w czasie wstrząsu).
    const spare = SHAKE_LIMIT * unit;
    const left = Math.max(0, Math.min(MARGIN * unit, box.left - spare));
    const right = Math.max(0, Math.min(MARGIN * unit, document.documentElement.clientWidth - box.right - spare));
    const top = MARGIN * unit;
    const width = box.width + left + right;
    const height = box.height + 2 * top;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.left = `${-left - grid.clientLeft}px`;
    canvas.style.top = `${-top - grid.clientTop}px`;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    place = { unit: unit * density, x: (first.left - box.left + left) * density, y: (first.top - box.top + top) * density, density };
  }

  const resized = new ResizeObserver(() => items.length && measure());

  function attach(next) {
    if (next === grid) return;
    resized.disconnect();
    grid = next;
    if (!grid) return clear();
    grid.append(canvas);
    if (items.length) measure();
    resized.observe(grid);
  }

  function clear() {
    items = [];
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
    if (grid) grid.style.transform = "";
  }

  function step(now) {
    const passed = Math.min(MAX_STEP, (now - before) / 1000);
    before = now;
    for (const item of items) {
      if (item.wait > 0) item.wait -= passed;
      else item.age += passed;
    }
    items = items.filter((item) => item.age < item.life);
    if (!items.length || !grid?.isConnected) return clear();
    frame = requestAnimationFrame(step);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!place) return;
    ctx.lineJoin = ctx.lineCap = "round";
    let shake = 0;
    for (const item of items) {
      if (item.wait > 0) continue;
      const t = item.age / item.life;
      if (item.shake) {
        shake = Math.min(SHAKE_LIMIT, Math.max(shake, item.shake * (1 - t) ** 2));
        continue;
      }
      ctx.setTransform(place.unit, 0, 0, place.unit, place.x, place.y);
      ctx.globalAlpha = 1;
      item.draw(t, item.age);
    }
    const reach = (shake * place.unit) / place.density;
    grid.style.transform = reach ? `translate(${random(-reach, reach)}px, ${random(-reach, reach)}px)` : "";
  }

  function add(z, wait, life, draw) {
    items.push({ z, wait, life, age: 0, draw });
  }

  // Uruchamia animację po dodaniu wszystkich jej części.
  function start() {
    items.sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
    if (frame || !grid) return;
    canvas.hidden = false;
    measure();
    before = performance.now();
    frame = requestAnimationFrame(step);
  }

  // ---------- Części animacji ----------

  function circle(x, y, r, fill, line = 0) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) stroke(line);
  }

  function stroke(width, color = INK) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  function addShake(wait, life, power) {
    items.push({ z: 0, wait, life, age: 0, shake: power });
  }

  function addRing(x, y, wait, life, from, to, color, { flat = 1, width = 0.14 } = {}) {
    add(1, wait, life, (t) => {
      ctx.globalAlpha = (1 - t) ** 1.4;
      ctx.beginPath();
      const r = from + (to - from) * easeOut(t);
      ctx.ellipse(x, y, r, r * flat, 0, 0, TAU);
      stroke(width * (1 - 0.7 * t), color);
    });
  }

  // Komiksowa gwiazda wybuchu: kilka poszarpanych warstw od czerwieni do bieli.
  function addBurst(x, y, wait, size) {
    const spikes = Math.round(9 + size * 2);
    const turn = random(0, TAU);
    const shape = FIRE.map(() => Array.from({ length: spikes * 2 }, (_, i) => (i % 2 ? random(0.5, 0.62) : random(0.82, 1.12))));
    add(5, wait, 0.55, (t) => {
      const grow = t < 0.35 ? pop(t / 0.35) : 1 - 0.35 * ((t - 0.35) / 0.65);
      ctx.globalAlpha = t < 0.6 ? 1 : (1 - t) / 0.4;
      ctx.translate(x, y);
      ctx.rotate(turn + t * 0.25);
      FIRE.forEach((color, layer) => {
        // Środek gaśnie pierwszy, dlatego gwiazda pod koniec robi się czerwona.
        const r = size * grow * (1 - layer * 0.25) * (1 - layer * 0.22 * t);
        ctx.beginPath();
        shape[layer].forEach((k, i) => {
          const a = (i / shape[layer].length) * TAU;
          ctx.lineTo(Math.cos(a) * r * k, Math.sin(a) * r * k);
        });
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        if (!layer) stroke(0.09);
      });
    });
  }

  function addFlash(x, y, wait, size) {
    add(7, wait, 0.14, (t) => {
      ctx.globalAlpha = 1 - t;
      circle(x, y, size * (0.5 + 0.7 * t), "#FFFFFF");
    });
  }

  function addSparks(x, y, wait, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = random(0, TAU);
      const v = speed * random(0.5, 1.15);
      const color = pick(FIRE.slice(0, 3));
      add(6, wait, random(0.35, 0.75), (t, s) => {
        // Iskra szybko hamuje, a jej ogon jest tym krótszy, im wolniej leci.
        const at = (sec) => (v * (1 - Math.exp(-4 * sec))) / 4;
        const [head, tail] = [at(s), at(Math.max(0, s - 0.07))];
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + s * s * 1.2);
        ctx.lineTo(x + Math.cos(a) * head, y + Math.sin(a) * head + s * s * 1.2);
        stroke(0.12 * (1 - t) + 0.02, color);
      });
    }
  }

  // Odłamki burty i masztów: wylatują w górę, obracają się i spadają.
  function addDebris(x, y, wait, count, speed) {
    for (let i = 0; i < count; i++) {
      const vx = random(-1, 1) * speed;
      const vy = -random(0.5, 1.2) * speed;
      const [w, h] = [random(0.14, 0.36), random(0.08, 0.15)];
      const [turn, spin] = [random(0, TAU), random(-12, 12)];
      const color = i % 3 ? INK : FIRE[0];
      add(4, wait, random(0.8, 1.15), (t, s) => {
        ctx.globalAlpha = Math.min(1, (1 - t) * 4);
        ctx.translate(x + vx * s, y + vy * s + 4.6 * s * s);
        ctx.rotate(turn + spin * s);
        ctx.fillStyle = color;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      });
    }
  }

  function addSmoke(x, y, wait, count, size) {
    for (let i = 0; i < count; i++) {
      const [a, far] = [random(0, TAU), Math.sqrt(Math.random()) * 0.75 * size];
      const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far * 0.8];
      const r = random(0.22, 0.4) * Math.sqrt(size);
      const drift = random(-0.35, 0.35);
      const color = pick(SMOKE);
      add(3, wait + random(0.05, 0.4), random(0.9, 1.6), (t, s) => {
        ctx.globalAlpha = 0.75 * Math.min(1, t * 8) * (1 - t);
        circle(px + drift * s, py - (0.9 * s) / (1 + 0.4 * s), r * (0.6 + 0.8 * easeOut(t)), color);
      });
    }
  }

  // Płomienie, które chwilę dopalają się na trafionym polu.
  function addFlames(x, y, wait, life) {
    for (const [dx, size] of [[-0.24, 0.62], [0.24, 0.7], [0, 1]]) {
      const phase = random(0, TAU);
      add(4, wait, life, (t, s) => {
        const h = size * Math.min(1, t * 6) * Math.min(1, (1 - t) * 3) * (0.85 + 0.15 * Math.sin(phase + s * 22));
        const lean = 0.09 * Math.sin(phase + s * 14);
        FIRE.slice(0, 3).forEach((color, layer) => {
          const k = h * (1 - layer * 0.3);
          ctx.beginPath();
          ctx.moveTo(x + dx, y + 0.42);
          ctx.bezierCurveTo(x + dx - 0.34 * k, y + 0.42, x + dx - 0.26 * k, y + 0.42 - 0.5 * k, x + dx + lean, y + 0.42 - k);
          ctx.bezierCurveTo(x + dx + 0.26 * k, y + 0.42 - 0.5 * k, x + dx + 0.34 * k, y + 0.42, x + dx, y + 0.42);
          ctx.fillStyle = color;
          ctx.fill();
          if (!layer) stroke(0.05);
        });
      });
    }
  }

  function addDrops(x, y, wait, count, speed) {
    for (let i = 0; i < count; i++) {
      const vx = random(-1, 1) * speed * 0.5;
      const vy = -random(0.55, 1.1) * speed;
      const r = random(0.06, 0.14);
      const color = pick(WATER);
      const gravity = 9;
      // Kropla znika, gdy wraca na wodę.
      add(4, wait, (-2 * vy) / gravity, (t, s) => {
        circle(x + vx * s, y + vy * s + (gravity / 2) * s * s, r * (1 - 0.3 * t), color, 0.035);
      });
    }
  }

  function addBubbles(x, y, wait, count) {
    for (let i = 0; i < count; i++) {
      const [px, py, r] = [x + random(-0.45, 0.45), y + random(-0.4, 0.4), random(0.08, 0.2)];
      add(2, wait + random(0, 1), random(0.35, 0.7), (t) => {
        ctx.globalAlpha = 1 - t ** 3;
        ctx.beginPath();
        ctx.arc(px, py - 0.3 * t, r * easeOut(t), 0, TAU);
        ctx.fillStyle = PAPER;
        ctx.fill();
        stroke(0.05, WATER[0]);
      });
    }
  }

  function blast(x, y, wait, size) {
    addFlash(x, y, wait, size);
    addBurst(x, y, wait, size);
    addRing(x, y, wait, 0.45, 0.3, size * 1.9, FIRE[0]);
    addSparks(x, y, wait, Math.round(12 * size), 9 * size);
    addDebris(x, y, wait, Math.round(6 * size), 2.6 * size);
    addSmoke(x, y, wait, Math.round(7 * size), size);
  }

  // ---------- Całe animacje ----------

  return {
    attach,
    clear,

    // Pocisk spada z góry na pole (side: -1 z lewej, 1 z prawej), a jego cień na wodzie rośnie.
    shell(x, y, seconds, side) {
      const [tx, ty] = [x + 0.5, y + 0.5];
      const [dx, dy] = [side * 3.2, -5];
      add(1, 0, seconds, (t) => {
        ctx.globalAlpha = 0.35 * t;
        ctx.beginPath();
        ctx.ellipse(tx, ty, 0.12 + 0.3 * t, (0.12 + 0.3 * t) * 0.7, 0, 0, TAU);
        ctx.fillStyle = INK;
        ctx.fill();
      });
      add(6, 0, seconds, (t) => {
        const at = (when) => (1 - Math.max(0, when) ** 1.5);
        for (let i = 7; i > 0; i--) {
          const k = at(t - i * 0.055);
          if (t - i * 0.055 <= 0) continue;
          ctx.globalAlpha = 0.4 * (1 - i / 8);
          circle(tx + dx * k, ty + dy * k, 0.08 + i * 0.03, SMOKE[1]);
        }
        const k = at(t);
        ctx.globalAlpha = Math.min(1, t * 6);
        ctx.translate(tx + dx * k, ty + dy * k);
        ctx.rotate(Math.atan2(-dy, -dx));
        ctx.scale(1.5 - 0.6 * t, 1.5 - 0.6 * t);
        ctx.beginPath();
        ctx.moveTo(-0.3, -0.14);
        ctx.lineTo(0.08, -0.14);
        ctx.quadraticCurveTo(0.3, -0.1, 0.38, 0);
        ctx.quadraticCurveTo(0.3, 0.1, 0.08, 0.14);
        ctx.lineTo(-0.3, 0.14);
        ctx.closePath();
        ctx.fillStyle = INK;
        ctx.fill();
        stroke(0.05, PAPER);
        ctx.fillStyle = FIRE[0];
        ctx.fillRect(-0.2, -0.14, 0.1, 0.28);
      });
      start();
    },

    splash(x, y) {
      const [cx, cy] = [x + 0.5, y + 0.5];
      for (let i = 0; i < 3; i++) addRing(cx, cy, i * 0.13, 0.75, 0.15, 1.5 - i * 0.25, WATER[i % 2], { flat: 0.62, width: 0.11 });
      // Woda bryzga wachlarzem strug zakończonych kroplą: środkowa najwyższa, boczne wygięte na zewnątrz.
      for (const [lean, high, wide] of [[-0.8, 0.75, 0.12], [0.8, 0.75, 0.12], [-0.4, 1.15, 0.15], [0.4, 1.15, 0.15], [0, 1.5, 0.18]]) {
        add(3, 0, 0.55, (t) => {
          const h = high * Math.sin(t ** 0.7 * Math.PI);
          const foot = cx + lean * 0.4;
          const bend = cx + lean * 0.45;
          const tip = cx + lean * (0.5 + 0.9 * t);
          const water = (size, color) => {
            ctx.beginPath();
            ctx.moveTo(foot - size, cy + 0.12);
            ctx.quadraticCurveTo(bend - size * 0.5, cy - h * 0.5, tip - size * 0.7, cy - h);
            ctx.arc(tip, cy - h, size * 0.8, Math.PI, 0);
            ctx.quadraticCurveTo(bend + size * 0.5, cy - h * 0.5, foot + size, cy + 0.12);
            ctx.closePath();
            ctx.fillStyle = color;
            ctx.fill();
          };
          ctx.globalAlpha = Math.min(1, (1 - t) * 5);
          water(wide + 0.05, INK);
          water(wide, WATER[1]);
          water(wide * 0.45, "#E4E9FF");
        });
      }
      addDrops(cx, cy, 0.04, 18, 4.6);
      start();
    },

    hit(x, y) {
      blast(x + 0.5, y + 0.5, 0, 1.15);
      addFlames(x + 0.5, y + 0.5, 0.3, 1.3);
      addShake(0, 0.4, 0.14);
      start();
    },

    // Wybuchy biegną wzdłuż statku, potem jeden duży pośrodku i bąble w miejscu, gdzie poszedł na dno.
    sink(cells) {
      const gap = 0.13;
      cells.forEach(([x, y], i) => {
        blast(x + 0.5, y + 0.5, i * gap, 0.85);
        addShake(i * gap, 0.3, 0.12);
      });
      const cx = cells.reduce((sum, [x]) => sum + x + 0.5, 0) / cells.length;
      const cy = cells.reduce((sum, [, y]) => sum + y + 0.5, 0) / cells.length;
      const end = cells.length * gap + 0.08;
      const size = 1.5 + 0.2 * cells.length;
      blast(cx, cy, end, size);
      addShake(end, 0.6, 0.26);
      for (let i = 0; i < 3; i++) addRing(cx, cy, end + 0.12 + i * 0.16, 0.9, 0.4, size * (1.7 - i * 0.25), WATER[i % 2]);
      addDrops(cx, cy, end, 14, 5);
      for (const [x, y] of cells) {
        addFlames(x + 0.5, y + 0.5, end + 0.2, 1.1);
        addBubbles(x + 0.5, y + 0.5, end + 0.7, 6);
      }
      start();
    },

    // Koniec gry: po zatopieniu ostatniego statku jeszcze raz wybucha cała flota, pole po polu.
    finale(cells) {
      cells.forEach(([x, y], i) => {
        const wait = 1.3 + i * 0.09;
        blast(x + 0.5, y + 0.5, wait, random(0.8, 1.4));
        addShake(wait, 0.3, 0.14);
      });
      start();
    },
  };
}
