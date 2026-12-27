// Obraz Bitwy na płótnie: niebo, teren, żuki, pociski i efekty. Niczego w grze nie zmienia.

import { W, H, R, TPS, activeBug, solid, generateTerrain } from "./silnik.js";
import { iconImage } from "./ikony.js";

export const TEAM_COLOR = { a: "#FF8A5B", b: "#3DD6A3" };
const INK = "#120F3D";

// ---------- Teren ----------

// Obraz terenu trzymamy na osobnym płótnie i po wybuchu przemalowujemy tylko zmieniony prostokąt.
// Porównanie z pierwotną wyspą (z ziarna) pozwala odróżnić trawę od świeżo wyrwanej ziemi.
const REACH = 16; // jak daleko w górę zagląda malowanie

const noise = (x, y) => {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

// Kamyk w kratce 34×34 (nie w każdej).
function pebble(x, y) {
  const cx = Math.floor(x / 34);
  const cy = Math.floor(y / 34);
  if (noise(cx, cy) > 0.45) return 0;
  const dx = x - (cx * 34 + 8 + noise(cx + 7, cy) * 18);
  const dy = (y - (cy * 34 + 8 + noise(cx, cy + 7) * 18)) * 1.35;
  const r = 3 + noise(cx + 3, cy + 5) * 5;
  const d = dx * dx + dy * dy;
  if (d > r * r) return 0;
  return dy + dx < -r * 0.4 ? 2 : d > (r - 1.6) * (r - 1.6) ? -1 : 1;
}

export function createTerrain(mask, seed) {
  const original = generateTerrain(seed);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const air = (m, x, y) => x >= 0 && x < W && y >= 0 && y < H && !m[y * W + x];

  function color(x, y) {
    const grain = noise(x, y) * 14 - 7;
    // Trawa rośnie tylko na pierwotnej powierzchni.
    const blade = 6 + Math.floor(noise(x >> 1, 1) * 5);
    if (air(original, x, y - blade)) {
      if (air(mask, x, y - 2)) return [186, 238, 104];
      if (air(mask, x, y - 5)) return [128, 205, 72];
      return [74, 150, 62];
    }
    const edge = air(mask, x, y - 2) || air(mask, x - 2, y) || air(mask, x + 2, y) || air(mask, x, y + 2);
    if (edge) return [66, 36, 44];
    // Osmalony brzeg krateru.
    if (air(mask, x, y - 6) || air(mask, x - 6, y) || air(mask, x + 6, y) || air(mask, x, y + 6)) return [118 + grain, 72 + grain, 62 + grain];
    const deep = Math.min(1, Math.max(0, (y - 240) / 520));
    const wave = Math.sin(x / 57) * 9 + Math.sin(x / 23 + 2) * 4;
    const band = (((y + wave) % 58) + 58) % 58;
    const stripe = band < 9 ? -18 : band < 13 ? 10 : 0;
    const shadow = air(original, x, y - REACH) ? -22 : 0;
    const stone = pebble(x, y);
    if (stone) {
      const tone = stone === 2 ? 40 : stone === -1 ? -34 : 8;
      return [150 + tone - deep * 40, 128 + tone - deep * 40, 122 + tone - deep * 30];
    }
    const k = stripe + shadow + grain;
    return [186 - deep * 70 + k, 122 - deep * 56 + k, 74 - deep * 18 + k];
  }

  function paint(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(W, Math.ceil(x1));
    y1 = Math.min(H, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return;
    const image = ctx.createImageData(x1 - x0, y1 - y0);
    const data = image.data;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        if (!mask[y * W + x]) continue;
        const i = ((y - y0) * (x1 - x0) + (x - x0)) * 4;
        const [r, g, b] = color(x, y);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, x0, y0);
  }

  paint(0, 0, W, H);
  return {
    canvas,
    mask,
    update([x, y, r]) {
      paint(x - r - REACH, y - r - REACH, x + r + REACH, y + r + REACH);
    },
  };
}

// ---------- Efekty ----------

export function createEffects() {
  return { particles: [], smoke: [], texts: [], rings: [], beams: [], shake: 0 };
}

export function addEffect(effects, fx) {
  const spray = (x, y, n, color, speed) => {
    for (let i = 0; i < n; i++) {
      effects.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * speed,
        vy: (Math.random() - 0.8) * speed,
        life: 30 + Math.random() * 30,
        size: 2 + Math.random() * 3,
        color: Array.isArray(color) ? color[i % color.length] : color,
      });
    }
  };
  if (fx.type === "boom") {
    effects.rings.push({ x: fx.x, y: fx.y, r: fx.r, age: 0 });
    for (let i = 0; i < fx.r / 4; i++) {
      effects.smoke.push({
        x: fx.x + (Math.random() - 0.5) * fx.r,
        y: fx.y + (Math.random() - 0.5) * fx.r,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.3 - Math.random() * 0.7,
        r: fx.r * (0.18 + Math.random() * 0.22),
        age: -Math.floor(Math.random() * 8),
        life: 50 + Math.random() * 40,
      });
    }
    spray(fx.x, fx.y, Math.round(fx.r), ["#96624a", "#FFC93C", "#FF8A5B", "#8BD65A"], 7);
    effects.shake = Math.max(effects.shake, fx.r / 5);
  } else if (fx.type === "splash") {
    spray(fx.x, fx.y, 18, ["#9fd8ff", "#e8f6ff"], 5);
  } else if (fx.type === "poof") {
    spray(fx.x, fx.y, 22, ["#B79CFF", "#F2F4FF"], 4);
  } else if (fx.type === "punch") {
    spray(fx.x, fx.y, 10, "#FFF4D6", 4);
  } else if (fx.type === "text") {
    effects.texts.push({ x: fx.x, y: fx.y, text: fx.text, color: TEAM_COLOR[fx.team], life: 90 });
  } else if (fx.type === "beam") {
    effects.beams.push({ ...fx, life: 10 });
  }
}

export function stepEffects(effects) {
  for (const p of effects.particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.15;
    p.life -= 1;
  }
  effects.particles = effects.particles.filter((p) => p.life > 0);
  for (const t of effects.texts) {
    t.y -= 0.35;
    t.life -= 1;
  }
  effects.texts = effects.texts.filter((t) => t.life > 0);
  for (const puff of effects.smoke) {
    puff.x += puff.vx;
    puff.y += puff.vy;
    puff.r += 0.18;
    puff.age += 1;
  }
  effects.smoke = effects.smoke.filter((p) => p.age < p.life);
  for (const ring of effects.rings) ring.age += 1;
  effects.rings = effects.rings.filter((r) => r.age < 18);
  for (const beam of effects.beams) beam.life -= 1;
  effects.beams = effects.beams.filter((b) => b.life > 0);
  effects.shake *= 0.88;
}

// ---------- Żuk ----------

const SHELL = { a: ["#FFD0B0", "#FF8A5B", "#B8432A"], b: ["#B6FFE0", "#3DD6A3", "#157A62"] };

function oval(ctx, x, y, rx, ry, fill, stroke = true) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) ctx.stroke();
}

export function drawBug(ctx, x, y, team, facing, { dead = false, step = 0, time = 0, hurt = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  oval(ctx, 0, R, 9, 2.5, "rgb(18 15 61 / 0.25)", false);
  ctx.scale(facing, 1);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  if (dead) {
    // Kamyk z listkiem w barwie drużyny.
    const stone = ctx.createLinearGradient(-7, -8, 7, R);
    stone.addColorStop(0, "#e6e8f4");
    stone.addColorStop(1, "#8b90ab");
    ctx.fillStyle = stone;
    ctx.beginPath();
    ctx.moveTo(-7.5, R);
    ctx.lineTo(-7.5, -3);
    ctx.quadraticCurveTo(0, -12, 7.5, -3);
    ctx.lineTo(7.5, R);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    oval(ctx, 0, 0, 3, 3, TEAM_COLOR[team]);
    ctx.restore();
    return;
  }
  // Nóżki ze stopami.
  const wiggle = Math.floor(step / 3) % 2 ? 1.8 : -1.8;
  for (const [i, lx] of [-6, -1, 4].entries()) {
    const foot = lx + (i % 2 ? -wiggle : wiggle);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lx, 3);
    ctx.lineTo(foot, R - 1);
    ctx.lineTo(foot + 2, R - 0.5);
    ctx.stroke();
  }
  ctx.lineWidth = 1.3;
  // Lekkie „oddychanie”.
  ctx.translate(0, Math.sin(time / 320 + x) * 0.4);
  const [light, mid, dark] = SHELL[team];
  const shell = ctx.createRadialGradient(-4, -5, 1, -2, 0, 11);
  shell.addColorStop(0, light);
  shell.addColorStop(0.45, mid);
  shell.addColorStop(1, dark);
  oval(ctx, -2.5, -0.5, 9.5, 8, shell);
  // Szew pancerza i kropki.
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.quadraticCurveTo(-3, -5, 4, -4);
  ctx.stroke();
  oval(ctx, -6, -3.5, 1.5, 1.3, INK, false);
  oval(ctx, -5, 3, 1.8, 1.6, INK, false);
  oval(ctx, -0.5, -5.5, 1.1, 1, INK, false);
  // Głowa.
  const head = ctx.createRadialGradient(4, -5, 1, 5.5, -2.5, 7);
  head.addColorStop(0, "#FFFBEF");
  head.addColorStop(1, "#E8CE93");
  oval(ctx, 5.5, -2.5, 5.8, 5.6, head);
  // Oczy: czasem mrugają, po trafieniu zmieniają się w krzyżyki.
  if (hurt) {
    ctx.beginPath();
    ctx.moveTo(5, -5.5);
    ctx.lineTo(9, -2);
    ctx.moveTo(9, -5.5);
    ctx.lineTo(5, -2);
    ctx.stroke();
  } else if ((time + x * 37) % 3400 < 130) {
    ctx.beginPath();
    ctx.moveTo(5, -3.5);
    ctx.lineTo(10, -3.5);
    ctx.stroke();
  } else {
    ctx.lineWidth = 0.8;
    oval(ctx, 7.6, -3.6, 3, 3.4, "#fff");
    oval(ctx, 8.6, -3.4, 1.6, 1.9, INK, false);
    oval(ctx, 9.1, -4.1, 0.6, 0.6, "#fff", false);
    ctx.lineWidth = 1.3;
  }
  ctx.beginPath();
  ctx.arc(8, 0.3, 2, 0.3, 2.2);
  ctx.stroke();
  // Czułki z kulkami.
  ctx.beginPath();
  ctx.moveTo(3, -7.5);
  ctx.quadraticCurveTo(2, -12, -1, -13);
  ctx.moveTo(6.5, -8);
  ctx.quadraticCurveTo(9, -13, 12, -12);
  ctx.stroke();
  oval(ctx, -1.5, -13, 1.6, 1.6, mid);
  oval(ctx, 12.3, -12, 1.6, 1.6, mid);
  ctx.restore();
}

// Broń w łapkach aktywnego żuka, obrócona jak celownik.
function drawHeld(ctx, turn) {
  const bug = activeBug(turn);
  const id = turn.weapon;
  if (turn.phase !== "aim" || turn.rope || turn.jetOn || bug.moving || id === "pas" || id === "plecak") return;
  const image = iconImage(id);
  if (!image.complete) return;
  const aimed = id === "rakieta" || id === "srutowka" || id === "palnik";
  const size = aimed ? 19 : 14;
  ctx.save();
  ctx.translate(bug.x + bug.facing * (aimed ? 8 : 11), bug.y + 3);
  ctx.scale(bug.facing, 1);
  if (aimed) ctx.rotate((-turn.aim * Math.PI) / 180);
  ctx.drawImage(image, aimed ? -size * 0.3 : -size / 2, -size / 2, size, size);
  ctx.restore();
}

// ---------- Scena ----------

function drawSky(ctx, width, height) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#14195e");
  sky.addColorStop(0.45, "#3a4fc4");
  sky.addColorStop(0.75, "#8b7fe0");
  sky.addColorStop(1, "#ffb199");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
}

// Słońce, gwiazdy i dwa pasma wzgórz. Dalsze plany przesuwają się wolniej niż teren.
function drawBackdrop(ctx, camera, time) {
  const far = (depth) => [(camera.x - W / 2) * depth, (camera.y - H / 2) * depth];
  ctx.save();
  ctx.translate(...far(0.85));
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgb(255 244 214 / ${0.25 + 0.25 * Math.sin(time / 700 + i)})`;
    ctx.fillRect((i * 271) % (W + 200) - 100, (i * 131) % 260 - 60, 2, 2);
  }
  const glow = ctx.createRadialGradient(1220, 190, 30, 1220, 190, 190);
  glow.addColorStop(0, "rgb(255 236 170 / 0.55)");
  glow.addColorStop(1, "rgb(255 236 170 / 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(1030, 0, 380, 380);
  oval(ctx, 1220, 190, 44, 44, "#FFE9A8", false);
  ctx.restore();

  for (const [depth, base, amp, color] of [
    [0.6, 520, 90, "rgb(72 66 168 / 0.75)"],
    [0.35, 610, 60, "rgb(46 44 128 / 0.85)"],
  ]) {
    ctx.save();
    ctx.translate(...far(depth));
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-900, H + 900);
    for (let x = -900; x <= W + 900; x += 30) {
      ctx.lineTo(x, base + Math.sin(x / 190 + depth * 9) * amp + Math.sin(x / 67 + depth * 4) * amp * 0.3);
    }
    ctx.lineTo(W + 900, H + 900);
    ctx.fill();
    ctx.restore();
  }
}

function drawClouds(ctx, time, wind) {
  for (let i = 0; i < 9; i++) {
    const x = ((((i * 337 + time * wind * 0.004) % (W + 400)) + W + 400) % (W + 400)) - 200;
    const y = 30 + ((i * 97) % 190);
    const k = 0.7 + (i % 3) * 0.25;
    ctx.fillStyle = `rgb(255 236 240 / ${0.12 + (i % 3) * 0.06})`;
    ctx.beginPath();
    for (const [dx, dy, r] of [[-34, 4, 17], [-10, -8, 25], [20, -3, 21], [42, 6, 14]]) {
      ctx.moveTo(x + dx * k + r * k, y + dy * k);
      ctx.arc(x + dx * k, y + dy * k, r * k, 0, Math.PI * 2);
    }
    ctx.rect(x - 34 * k, y + 2 * k, 76 * k, 18 * k);
    ctx.fill();
  }
}

function drawWater(ctx, level, time, offset, color, foam) {
  const wave = (x) => level + offset + Math.sin(x / 34 + time / 420 + offset) * 4;
  const fill = ctx.createLinearGradient(0, level, 0, level + 90);
  fill.addColorStop(0, color[0]);
  fill.addColorStop(1, color[1]);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(-900, H + 900);
  for (let x = -900; x <= W + 900; x += 12) ctx.lineTo(x, wave(x));
  ctx.lineTo(W + 900, H + 900);
  ctx.fill();
  if (!foam) return;
  ctx.strokeStyle = "rgb(226 246 255 / 0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -900; x <= W + 900; x += 12) ctx.lineTo(x, wave(x));
  ctx.stroke();
}

function drawCrate(ctx, crate, falling) {
  const { x, y } = crate;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  if (falling) {
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 24);
    ctx.lineTo(x - 6, y - 9);
    ctx.moveTo(x + 18, y - 24);
    ctx.lineTo(x + 6, y - 9);
    ctx.moveTo(x, y - 26);
    ctx.lineTo(x, y - 9);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? "#FFF4D6" : "#FF4D6D";
      ctx.beginPath();
      ctx.moveTo(x, y - 24);
      ctx.arc(x, y - 24, 19, Math.PI * (1 + i / 3), Math.PI * (1 + (i + 1) / 3));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.fillStyle = crate.gift === "hp" ? "#FFF4D6" : "#E0A452";
  ctx.beginPath();
  ctx.roundRect(x - 9, y - 9, 18, 18, 3);
  ctx.fill();
  ctx.stroke();
  const image = iconImage(crate.gift);
  if (image.complete) ctx.drawImage(image, x - 7.5, y - 7.5, 15, 15);
}

function drawProjectile(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  if (p.kind === "rocket" || p.kind === "bomb") {
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = p.kind === "bomb" ? "#4a4f6e" : "#FFF4D6";
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (p.kind === "rocket") {
      ctx.fillStyle = "#FFC93C";
      ctx.beginPath();
      ctx.moveTo(-6, -2.5);
      ctx.lineTo(-12 - Math.random() * 4, 0);
      ctx.lineTo(-6, 2.5);
      ctx.fill();
    }
  } else if (p.kind === "dynamite") {
    ctx.fillStyle = "#FF4D6D";
    ctx.fillRect(-3, -8, 6, 16);
    ctx.strokeRect(-3, -8, 6, 16);
    ctx.fillStyle = "#FFC93C";
    ctx.beginPath();
    ctx.arc(0, -11, 2 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.rotate(time / 90);
    ctx.fillStyle = p.kind === "grenade" ? "#8BD65A" : "#b5763f";
    ctx.beginPath();
    ctx.arc(0, 0, p.kind === "shard" ? 3 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(-1, -7, 2, 3);
  }
  ctx.restore();
  if (p.fuse > 0) label(ctx, p.x, p.y - 14, String(Math.ceil(p.fuse / TPS)), "#FFF4D6", 12);
}

function label(ctx, x, y, text, color, size) {
  ctx.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Imię i pasek życia nad żukiem.
function nameTag(ctx, bug) {
  const top = bug.y - R - 29;
  label(ctx, bug.x, top, bug.name, "#F2F4FF", 10);
  ctx.fillStyle = "rgb(18 15 61 / 0.85)";
  ctx.beginPath();
  ctx.roundRect(bug.x - 16, top + 7, 32, 11, 5);
  ctx.fill();
  ctx.fillStyle = TEAM_COLOR[bug.team];
  ctx.beginPath();
  ctx.roundRect(bug.x - 14.5, top + 8.5, Math.max(4, (29 * Math.min(100, bug.hp)) / 100), 8, 4);
  ctx.fill();
  label(ctx, bug.x, top + 13, String(bug.hp), "#fff", 8.5);
}

function drawAim(ctx, turn) {
  const bug = activeBug(turn);
  const a = (turn.aim * Math.PI) / 180;
  const dx = Math.cos(a) * bug.facing;
  const dy = -Math.sin(a);
  const x = bug.x + dx * 48;
  const y = bug.y + dy * 48;
  ctx.strokeStyle = "#FFF4D6";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.moveTo(x - 8, y);
  ctx.lineTo(x + 8, y);
  ctx.moveTo(x, y - 8);
  ctx.lineTo(x, y + 8);
  ctx.stroke();
  if (turn.charging) {
    for (let i = 0; i < turn.power * 10; i++) {
      ctx.fillStyle = i < 4 ? "#FFC93C" : i < 7 ? "#FF8A5B" : "#FF4D6D";
      ctx.beginPath();
      ctx.arc(bug.x + dx * (13 + i * 3.4), bug.y + dy * (13 + i * 3.4), 2 + i * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// view: { turn, terrain, effects, camera: { x, y, scale }, width, height, time, aiming }
export function draw(ctx, view) {
  const { turn, terrain, effects, camera, width, height, time, aiming } = view;
  const s = turn.s;
  const ratio = ctx.canvas.width / width;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawSky(ctx, width, height);
  const shake = effects.shake;
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x + (Math.random() - 0.5) * shake, -camera.y + (Math.random() - 0.5) * shake);

  drawBackdrop(ctx, camera, time);
  drawClouds(ctx, time, s.wind);
  drawWater(ctx, s.water, time, -8, ["#4a7be0", "#1d2f8f"]);
  ctx.drawImage(terrain.canvas, 0, 0);

  for (const crate of s.crates) drawCrate(ctx, crate, !solid(turn.mask, crate.x, crate.y + 8));

  if (turn.rope) {
    const bug = activeBug(turn);
    ctx.strokeStyle = "#FFF4D6";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(turn.rope.x, turn.rope.y);
    ctx.lineTo(bug.x, bug.y);
    ctx.stroke();
  }

  for (const bug of s.bugs) {
    if (bug.drowned) continue;
    const active = bug.id === s.activeId && turn.phase !== "done" && !s.winner;
    drawBug(ctx, bug.x, bug.y, bug.team, bug.facing, { dead: bug.dead, step: active ? bug.x * 2 : 0, time, hurt: bug.moving && !active });
    if (bug.dead) continue;
    nameTag(ctx, bug);
    if (active) {
      drawHeld(ctx, turn);
      const bob = Math.sin(time / 160) * 3;
      ctx.fillStyle = TEAM_COLOR[bug.team];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bug.x - 6, bug.y - R - 45 + bob);
      ctx.lineTo(bug.x + 6, bug.y - R - 45 + bob);
      ctx.lineTo(bug.x, bug.y - R - 37 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (turn.jetOn) {
        ctx.fillStyle = "#4a4f6e";
        ctx.fillRect(bug.x - bug.facing * 11 - 3, bug.y - 6, 6, 12);
        if (turn.keys.jump) {
          ctx.fillStyle = "#FFC93C";
          ctx.beginPath();
          ctx.arc(bug.x - bug.facing * 11, bug.y + 10 + Math.random() * 4, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (turn.torch) {
        ctx.fillStyle = "#FFC93C";
        ctx.beginPath();
        ctx.arc(bug.x + turn.torch.dx * 13, bug.y + turn.torch.dy * 13, 3 + Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (aiming) drawAim(ctx, turn);

  if (turn.target) {
    const [x, y] = turn.target;
    ctx.strokeStyle = "#FF4D6D";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 9);
    ctx.lineTo(x + 9, y + 9);
    ctx.moveTo(x + 9, y - 9);
    ctx.lineTo(x - 9, y + 9);
    ctx.stroke();
  }

  for (const p of turn.projectiles) drawProjectile(ctx, p, time);

  if (turn.plane) {
    ctx.save();
    ctx.translate(turn.plane.x, 18);
    ctx.scale(turn.plane.dir, 1);
    ctx.fillStyle = "#FFF4D6";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-6, -16, 12, 32);
    ctx.strokeRect(-6, -16, 12, 32);
    ctx.restore();
  }

  for (const beam of effects.beams) {
    ctx.strokeStyle = `rgb(255 244 214 / ${beam.life / 10})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(beam.x0, beam.y0);
    ctx.lineTo(beam.x1, beam.y1);
    ctx.stroke();
  }
  for (const p of effects.particles) {
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  }
  for (const puff of effects.smoke) {
    if (puff.age < 0) continue;
    oval(ctx, puff.x, puff.y, puff.r, puff.r, `rgb(70 62 90 / ${0.45 * (1 - puff.age / puff.life)})`, false);
  }
  for (const ring of effects.rings) {
    const t = ring.age / 18;
    const radius = ring.r * (0.55 + t);
    const fire = ctx.createRadialGradient(ring.x, ring.y, 0, ring.x, ring.y, radius);
    fire.addColorStop(0, `rgb(255 255 235 / ${1 - t})`);
    fire.addColorStop(0.45, `rgb(255 201 60 / ${1 - t})`);
    fire.addColorStop(0.8, `rgb(255 90 70 / ${0.8 * (1 - t)})`);
    fire.addColorStop(1, "rgb(255 90 70 / 0)");
    oval(ctx, ring.x, ring.y, radius, radius, fire, false);
  }
  drawWater(ctx, s.water, time, 2, ["rgb(86 170 236 / 0.82)", "rgb(30 52 140 / 0.95)"], true);
  for (const t of effects.texts) label(ctx, t.x, t.y, t.text, t.color, 15);
}
