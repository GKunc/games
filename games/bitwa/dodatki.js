// Rysunki nowości Bitwy: przedmioty na mapie, głazy i kule, tornado, piorun, duch i mgła. Niczego w grze nie zmienia.

import { H, W } from "./silnik.js";
import { INK, SHELL, TEAM_COLOR, oval } from "./zuk.js";

// ---------- Beczki i trampoliny ----------

const BARREL = {
  paliwo: { body: ["#FF8A7A", "#E8304F", "#8E1330"], sign: "#FFC93C" },
  kwas: { body: ["#D8FF8A", "#7FC62B", "#3D6E12"], sign: "#120F3D" },
};

export function drawProp(ctx, prop, time, squash = 0) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  if (prop.kind === "trampolina") drawSpring(ctx, squash);
  else drawBarrel(ctx, prop, time);
  ctx.restore();
}

function drawBarrel(ctx, prop, time) {
  const { body, sign } = BARREL[prop.kind];
  if (prop.chute) {
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * 16, -25);
      ctx.lineTo(side * 5, -9);
    }
    ctx.stroke();
    ctx.fillStyle = "#FFF4D6";
    ctx.beginPath();
    ctx.arc(0, -24, 18, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Tuż przed wybuchem pęcznieje i miga.
  if (prop.fuse) {
    const swell = 1 + 0.12 * Math.abs(Math.sin(time / 30));
    ctx.scale(swell, swell);
  }
  const shine = ctx.createLinearGradient(-8, 0, 8, 0);
  shine.addColorStop(0, body[0]);
  shine.addColorStop(0.45, body[1]);
  shine.addColorStop(1, body[2]);
  ctx.fillStyle = prop.fuse && time % 90 < 45 ? "#FFF4D6" : shine;
  ctx.beginPath();
  ctx.moveTo(-6.5, -9);
  ctx.quadraticCurveTo(-9, 0, -6.5, 9);
  ctx.lineTo(6.5, 9);
  ctx.quadraticCurveTo(9, 0, 6.5, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-7.5, -5);
  ctx.lineTo(7.5, -5);
  ctx.moveTo(-7.5, 5.5);
  ctx.lineTo(7.5, 5.5);
  ctx.stroke();
  ctx.fillStyle = sign;
  ctx.beginPath();
  if (prop.kind === "paliwo") {
    // Płomyk
    ctx.moveTo(0, -4.2);
    ctx.quadraticCurveTo(4.6, 0, 2.4, 3.2);
    ctx.quadraticCurveTo(0, 5.2, -2.4, 3.2);
    ctx.quadraticCurveTo(-4.2, 0.6, -1.4, -1);
    ctx.quadraticCurveTo(-0.6, -2, 0, -4.2);
  } else {
    // Kropla
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(4.4, 1.4, 2, 3.4);
    ctx.quadraticCurveTo(0, 4.8, -2, 3.4);
    ctx.quadraticCurveTo(-4.4, 1.4, 0, -4);
  }
  ctx.fill();
}

// squash od 0 do 1: sprężyna tuż po odbiciu.
function drawSpring(ctx, squash) {
  const top = -3 - squash * 9;
  ctx.fillStyle = "#4A4F6E";
  ctx.beginPath();
  ctx.roundRect(-9, 6, 18, 3.5, 1.5);
  ctx.fill();
  ctx.stroke();
  for (const [color, width] of [[INK, 3.6], ["#C9CEE6", 1.8]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(i % 2 ? 5 : -5, 6 + ((top + 2 - 6) * i) / 6);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillStyle = "#5B9BFF";
  ctx.beginPath();
  ctx.roundRect(-11, top - 2, 22, 4.5, 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#FFC93C";
  ctx.fillRect(-3.5, top - 1, 7, 2.5);
}

// ---------- Finały ----------

// Rysuje w środku układu pocisku.
export function drawHazard(ctx, p) {
  if (p.kind === "spike") {
    ctx.fillStyle = "#8C6A80";
    ctx.beginPath();
    ctx.moveTo(-7, -14);
    ctx.lineTo(7, -14);
    ctx.lineTo(0, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgb(255 255 255 / 0.25)";
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-1, -12);
    ctx.lineTo(-0.5, 4);
    ctx.fill();
    return;
  }
  ctx.rotate(p.x / 12);
  const snow = p.kind === "snow";
  const r = snow ? 12 : 11;
  const light = ctx.createRadialGradient(-3, -4, 1, 0, 0, r + 2);
  light.addColorStop(0, snow ? "#FFFFFF" : "#C7B7A8");
  light.addColorStop(1, snow ? "#9CCBE6" : "#6B5A5C");
  ctx.fillStyle = light;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const far = r * (snow ? 1 : 0.88 + ((i * 7) % 4) * 0.06);
    ctx.lineTo(Math.cos(a) * far, Math.sin(a) * far);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-5, 2);
  ctx.lineTo(-1, 5);
  ctx.lineTo(3, 3);
  ctx.stroke();
}

// Lej od nieba do ziemi: im wyżej, tym szerszy.
export function drawTornado(ctx, omen, level, time) {
  const rows = 34;
  ctx.save();
  for (let i = 0; i < rows; i++) {
    const k = i / rows;
    const y = level - k * (level + 60);
    const width = 16 + k * k * 130;
    const x = omen.x + Math.sin(time / 130 + i * 0.5) * (5 + k * 16);
    ctx.globalAlpha = 0.34 - k * 0.14;
    oval(ctx, x, y, width, 9 + k * 12, i % 2 ? "#DDE3F5" : "#8F98BD", false);
  }
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 16; i++) {
    const k = ((time / 900 + i * 0.137) % 1 + 1) % 1;
    const a = time / 90 + i * 2.4;
    ctx.fillStyle = ["#96624A", "#5FBF4A", "#E0A452"][i % 3];
    ctx.fillRect(omen.x + Math.cos(a) * (18 + k * k * 120), level - k * (level - 40), 4, 4);
  }
  ctx.restore();
}

// life od 1 do 0.
export function drawBolt(ctx, bolt) {
  const life = bolt.life / 22;
  ctx.save();
  ctx.lineJoin = "round";
  for (const [width, color] of [[11, `rgb(150 190 255 / ${life * 0.4})`], [4, `rgb(255 255 255 / ${life})`]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const k = i / 12;
      const sway = i === 12 ? 0 : Math.sin(bolt.x + i * 2.3) * 26 + Math.sin(i * 5.1 + bolt.y) * 12;
      ctx.lineTo(bolt.x + sway, bolt.y - 900 * (1 - k));
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- Furia i duch ----------

export function drawRage(ctx, bug, time) {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + time / 260;
    const far = 15 + Math.sin(time / 70 + i * 2) * 4;
    oval(ctx, bug.x + Math.cos(a) * far, bug.y - 3 + Math.sin(a) * far, 3.4, 5, i % 2 ? "rgb(255 77 109 / 0.75)" : "rgb(255 201 60 / 0.8)", false);
  }
}

export function drawGhost(ctx, ghost, team, time) {
  const fade = Math.max(0, 1 - ghost.gone / 50);
  if (!fade) return;
  ctx.save();
  ctx.globalAlpha = 0.88 * fade;
  ctx.translate(ghost.x, ghost.y + Math.sin(time / 260) * 3 - ghost.gone);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
  glow.addColorStop(0, "rgb(214 228 255 / 0.55)");
  glow.addColorStop(1, "rgb(214 228 255 / 0)");
  oval(ctx, 0, 0, 34, 34, glow, false);
  ctx.scale(ghost.facing, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillStyle = "#F2F4FF";
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.quadraticCurveTo(-15, -14, 0, -15);
  ctx.quadraticCurveTo(15, -14, 11, 12);
  for (let i = 0; i < 4; i++) {
    const x = 11 - (i + 1) * 5.5;
    ctx.quadraticCurveTo(x + 2.75, 12 + (i % 2 ? -3 : 7) + Math.sin(time / 120 + i) * 2, x, 12);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Krawat w barwie drużyny, żeby było wiadomo, czyj to duch.
  ctx.fillStyle = TEAM_COLOR[team];
  ctx.beginPath();
  ctx.moveTo(1, 2);
  ctx.lineTo(7, 2);
  ctx.lineTo(4, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  oval(ctx, 0, -5, 2.2, 3.2, INK, false);
  oval(ctx, 7, -5, 2.2, 3.2, INK, false);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 3, -15);
    ctx.quadraticCurveTo(side * 4, -21, side * 9, -22);
  }
  ctx.stroke();
  for (const side of [-1, 1]) oval(ctx, side * 9, -22, 1.8, 1.8, SHELL[team][1]);
  ctx.restore();
}

// ---------- Mgła ----------

let fogCanvas = null;

// Zasłania wszystko poza kręgami { x, y, r } w układzie mapy. power od 0 do 1.
export function drawFog(ctx, { camera, width, height, time }, holes, power) {
  if (power < 0.02) return;
  const zoom = 0.5; // mgła i tak jest rozmyta
  fogCanvas ??= document.createElement("canvas");
  const [w, h] = [Math.ceil(width * zoom), Math.ceil(height * zoom)];
  if (fogCanvas.width !== w || fogCanvas.height !== h) Object.assign(fogCanvas, { width: w, height: h });
  const fog = fogCanvas.getContext("2d");
  fog.setTransform(1, 0, 0, 1, 0, 0);
  fog.globalCompositeOperation = "source-over";
  fog.clearRect(0, 0, w, h);
  fog.fillStyle = "#AEB6D6";
  fog.fillRect(0, 0, w, h);
  const scale = camera.scale * zoom;
  fog.setTransform(scale, 0, 0, scale, w / 2 - camera.x * scale, h / 2 - camera.y * scale);
  // Kłęby przesuwają się powoli razem z mapą.
  for (let i = 0; i < 42; i++) {
    const x = ((i * 211 + time * 0.012 * (1 + (i % 3))) % (W + 700)) - 350;
    const y = ((i * 163) % (H + 300)) - 150;
    oval(fog, x, y, 150, 56, i % 2 ? "rgb(214 221 242 / 0.35)" : "rgb(128 138 176 / 0.28)", false);
  }
  fog.globalCompositeOperation = "destination-out";
  for (const { x, y, r } of holes) {
    const light = fog.createRadialGradient(x, y, r * 0.45, x, y, r);
    light.addColorStop(0, "rgb(0 0 0 / 1)");
    light.addColorStop(1, "rgb(0 0 0 / 0)");
    oval(fog, x, y, r, r, light, false);
  }
  ctx.save();
  ctx.globalAlpha = 0.97 * power;
  ctx.drawImage(fogCanvas, 0, 0, width, height);
  ctx.restore();
}
