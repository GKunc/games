// Wygląd żuka i barwy wspólne dla rysowania planszy (rysowanie.js) i scen śmierci (smierc.js).

import { R } from "./silnik.js";

export const TEAM_COLOR = { a: "#FF8A5B", b: "#3DD6A3", c: "#B79CFF", d: "#FFC93C" };
export const INK = "#120F3D";
export const BLOOD = ["#C1121F", "#8E0B17", "#E0202E"];
export const FLESH = "#7A0612";
export const BONE = "#FFF4D6";
export const SHELL = {
  a: ["#FFD0B0", "#FF8A5B", "#B8432A"],
  b: ["#B6FFE0", "#3DD6A3", "#157A62"],
  c: ["#E6DAFF", "#B79CFF", "#5E3FB8"],
  d: ["#FFF1BD", "#FFC93C", "#A86E0C"],
};

export function oval(ctx, x, y, rx, ry, fill, stroke = true) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  if (stroke) ctx.stroke();
}

// pose: { step, time, hurt } i do sceny z nożem: { bloody, tilt (jak bardzo głowa już odchodzi), face, kick (wierzganie) }
export function drawBug(ctx, x, y, team, facing, { dead = false, step = 0, time = 0, hurt = false, ...gore } = {}) {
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
  drawLegs(ctx, gore.kick ?? (Math.floor(step / 3) % 2 ? 1.8 : -1.8));
  // Lekkie „oddychanie”.
  ctx.translate(0, Math.sin(time / 320 + x) * 0.4);
  drawShell(ctx, team);
  if (gore.bloody) for (const [dx, dy, r] of [[-7, 1, 1.2], [-2, -4.5, 1.7], [1, 2, 1.4], [-1.6, -2.5, 0.9]]) oval(ctx, dx, dy, r, r * 1.2, BLOOD[0], false);
  if (gore.tilt) {
    // Rozcięta szyja: głowa odchyla się do przodu i widać, co jest pod spodem.
    drawStump(ctx);
    ctx.translate(3, 3);
    ctx.rotate(gore.tilt);
    ctx.translate(-3 + gore.tilt * 2, -3);
  }
  // Oczy czasem mrugają, a po trafieniu zmieniają się w krzyżyki.
  drawHead(ctx, team, gore.face ?? (hurt ? "cross" : (time + x * 37) % 3400 < 130 ? "blink" : "open"));
  if (gore.bloody) for (const [dx, dy, r] of [[4, -6.4, 1.2], [6, 0.8, 1.5], [2.4, -1, 1]]) oval(ctx, dx, dy, r, r * 1.3, BLOOD[0], false);
  ctx.restore();
}

export function drawLegs(ctx, wiggle) {
  ctx.lineWidth = 2;
  for (const [i, lx] of [-6, -1, 4].entries()) {
    const foot = lx + (i % 2 ? -wiggle : wiggle);
    ctx.beginPath();
    ctx.moveTo(lx, 3);
    ctx.lineTo(foot, R - 1);
    ctx.lineTo(foot + 2, R - 0.5);
    ctx.stroke();
  }
  ctx.lineWidth = 1.3;
}

export function drawShell(ctx, team) {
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
}

// Głowa ze środkiem w (5.5, -2.5). face: open | blink | cross | scream | dead.
export function drawHead(ctx, team, face) {
  const head = ctx.createRadialGradient(4, -5, 1, 5.5, -2.5, 7);
  head.addColorStop(0, face === "dead" ? "#F4F1E6" : "#FFFBEF");
  head.addColorStop(1, face === "dead" ? "#C9BE9A" : "#E8CE93");
  oval(ctx, 5.5, -2.5, 5.8, 5.6, head);
  if (face === "cross") {
    ctx.beginPath();
    ctx.moveTo(5, -5.5);
    ctx.lineTo(9, -2);
    ctx.moveTo(9, -5.5);
    ctx.lineTo(5, -2);
    ctx.stroke();
  } else if (face === "blink") {
    ctx.beginPath();
    ctx.moveTo(5, -3.5);
    ctx.lineTo(10, -3.5);
    ctx.stroke();
  } else {
    ctx.lineWidth = 0.8;
    if (face === "scream") {
      // Wybałuszone oko z maleńką źrenicą.
      oval(ctx, 7.6, -4.6, 3.7, 4.1, "#fff");
      oval(ctx, 8.3, -4.4, 0.8, 0.9, INK, false);
    } else if (face === "dead") {
      // Źrenica uciekła pod powiekę.
      oval(ctx, 7.6, -3.6, 3, 3.4, "#F2E3E0");
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(7.8, -5.6, 1.6, 1.3, 0, 0, Math.PI);
      ctx.fill();
    } else {
      oval(ctx, 7.6, -3.6, 3, 3.4, "#fff");
      oval(ctx, 8.6, -3.4, 1.6, 1.9, INK, false);
      oval(ctx, 9.1, -4.1, 0.6, 0.6, "#fff", false);
    }
    ctx.lineWidth = 1.3;
  }
  if (face === "scream") {
    oval(ctx, 7.6, 1.2, 2, 2.3, FLESH);
  } else if (face === "dead") {
    // Wywieszony język.
    ctx.lineWidth = 0.9;
    oval(ctx, 9.3, 2.6, 1.3, 2.3, "#FF8FA3");
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(6.6, 1);
    ctx.lineTo(10.2, 0.7);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(8, 0.3, 2, 0.3, 2.2);
    ctx.stroke();
  }
  // Czułki z kulkami.
  const mid = SHELL[team][1];
  ctx.beginPath();
  ctx.moveTo(3, -7.5);
  ctx.quadraticCurveTo(2, -12, -1, -13);
  ctx.moveTo(6.5, -8);
  ctx.quadraticCurveTo(9, -13, 12, -12);
  ctx.stroke();
  oval(ctx, -1.5, -13, 1.6, 1.6, mid);
  oval(ctx, 12.3, -12, 1.6, 1.6, mid);
}
