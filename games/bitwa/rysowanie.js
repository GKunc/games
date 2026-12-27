// Obraz Bitwy na płótnie: niebo, teren, żuki, pociski i efekty. Niczego w grze nie zmienia.

import { W, H, R, TPS, activeBug, solid } from "./silnik.js";

export const TEAM_COLOR = { a: "#FF8A5B", b: "#3DD6A3" };
const INK = "#120F3D";

// ---------- Teren ----------

// Obraz terenu trzymamy na osobnym płótnie i po wybuchu przemalowujemy tylko zmieniony prostokąt.
export function createTerrain(mask) {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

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
        const grain = ((x * 7919 + y * 6271) % 23) - 11;
        let color;
        if (y < 3 || !mask[(y - 3) * W + x]) color = [139, 214, 90];        // trawa
        else if (y < 7 || !mask[(y - 7) * W + x]) color = [96, 160, 66];
        else {
          const band = (y + ((x >> 5) % 3) * 4) % 46 < 8 ? -16 : 0;        // warstwy ziemi
          color = [150 + band + grain, 98 + band + grain, 68 + band + grain];
        }
        data[i] = color[0];
        data[i + 1] = color[1];
        data[i + 2] = color[2];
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
      paint(x - r - 8, y - r - 8, x + r + 9, y + r + 9);
    },
  };
}

// ---------- Efekty ----------

export function createEffects() {
  return { particles: [], texts: [], rings: [], beams: [], shake: 0 };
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
  for (const ring of effects.rings) ring.age += 1;
  effects.rings = effects.rings.filter((r) => r.age < 18);
  for (const beam of effects.beams) beam.life -= 1;
  effects.beams = effects.beams.filter((b) => b.life > 0);
  effects.shake *= 0.88;
}

// ---------- Żuk ----------

export function drawBug(ctx, x, y, team, facing, { dead = false, step = 0 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing, 1);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  if (dead) {
    // Kamyk z kreskami w barwie drużyny.
    ctx.fillStyle = "#b9bdd1";
    ctx.beginPath();
    ctx.moveTo(-7, R);
    ctx.lineTo(-7, -3);
    ctx.quadraticCurveTo(0, -11, 7, -3);
    ctx.lineTo(7, R);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = TEAM_COLOR[team];
    ctx.fillRect(-4, -1, 8, 3);
    ctx.restore();
    return;
  }
  // Nóżki.
  const wiggle = Math.floor(step / 3) % 2 ? 1.5 : -1.5;
  ctx.beginPath();
  for (const [i, lx] of [-5, 0, 4].entries()) {
    ctx.moveTo(lx, 4);
    ctx.lineTo(lx + (i % 2 ? -wiggle : wiggle), R);
  }
  ctx.stroke();
  // Pancerz.
  ctx.fillStyle = TEAM_COLOR[team];
  ctx.beginPath();
  ctx.ellipse(-2, 0, 9, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9, -2);
  ctx.quadraticCurveTo(-2, -8, 3, -5);
  ctx.strokeStyle = "rgb(18 15 61 / 0.5)";
  ctx.stroke();
  ctx.strokeStyle = INK;
  // Głowa, oko i czułki.
  ctx.fillStyle = "#FFF4D6";
  ctx.beginPath();
  ctx.arc(5.5, -2, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(7.3, -2.6, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, -6.5);
  ctx.quadraticCurveTo(4, -12, 1, -13);
  ctx.moveTo(7, -6.5);
  ctx.quadraticCurveTo(10, -11, 12, -10);
  ctx.stroke();
  ctx.restore();
}

// ---------- Scena ----------

function drawSky(ctx, width, height) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#14259A");
  sky.addColorStop(1, "#5d7cf0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
}

function drawClouds(ctx, time, wind) {
  ctx.fillStyle = "rgb(242 244 255 / 0.16)";
  for (let i = 0; i < 9; i++) {
    const x = ((((i * 337 + time * wind * 0.004) % (W + 400)) + W + 400) % (W + 400)) - 200;
    const y = 30 + ((i * 97) % 190);
    ctx.beginPath();
    ctx.ellipse(x, y, 60, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 30, y - 9, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWater(ctx, level, time, offset, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-600, H + 600);
  for (let x = -600; x <= W + 600; x += 20) ctx.lineTo(x, level + offset + Math.sin(x / 34 + time / 420 + offset) * 4);
  ctx.lineTo(W + 600, H + 600);
  ctx.fill();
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

  drawClouds(ctx, time, s.wind);
  drawWater(ctx, s.water, time, -6, "#3454d1");
  ctx.drawImage(terrain.canvas, 0, 0);

  for (const crate of s.crates) {
    ctx.fillStyle = crate.gift === "hp" ? "#FFF4D6" : "#FFC93C";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(crate.x - 8, crate.y - 8, 16, 16);
    ctx.strokeRect(crate.x - 8, crate.y - 8, 16, 16);
    label(ctx, crate.x, crate.y + 1, crate.gift === "hp" ? "+" : "?", crate.gift === "hp" ? "#FF4D6D" : "#FFF4D6", 13);
    if (!solid(turn.mask, crate.x, crate.y + 8)) {
      ctx.beginPath();
      ctx.arc(crate.x, crate.y - 22, 14, Math.PI, 0);
      ctx.moveTo(crate.x - 14, crate.y - 22);
      ctx.lineTo(crate.x, crate.y - 8);
      ctx.lineTo(crate.x + 14, crate.y - 22);
      ctx.stroke();
    }
  }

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
    drawBug(ctx, bug.x, bug.y, bug.team, bug.facing, { dead: bug.dead, step: active ? bug.x * 2 : 0 });
    if (bug.dead) continue;
    label(ctx, bug.x, bug.y - R - 15, String(bug.hp), TEAM_COLOR[bug.team], 12);
    label(ctx, bug.x, bug.y - R - 28, bug.name, "#F2F4FF", 10);
    if (active) {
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
  for (const ring of effects.rings) {
    ctx.fillStyle = `rgb(255 ${220 - ring.age * 8} 90 / ${1 - ring.age / 18})`;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r * (0.5 + ring.age / 20), 0, Math.PI * 2);
    ctx.fill();
  }
  drawWater(ctx, s.water, time, 2, "rgb(52 120 220 / 0.82)");
  for (const t of effects.texts) label(ctx, t.x, t.y, t.text, t.color, 15);
}
