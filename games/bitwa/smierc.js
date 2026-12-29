// Sceny śmierci i brutalne bronie z bliska. Co i kiedy się dzieje, liczy silnik.js, tu jest tylko obraz.

import { R, CUT, SAW, SLUMP, DYING, SINK, activeBug, solid } from "./silnik.js";
import { INK, BLOOD, FLESH, BONE, SHELL, oval, drawBug, drawLegs, drawShell, drawHead } from "./zuk.js";

// ---------- Nóż ----------

// Przekrój szyi: mięso i kość.
function drawStump(ctx, x = 4.2) {
  oval(ctx, x, -2, 2.9, 5, BLOOD[0]);
  oval(ctx, x + 0.3, -2, 1.8, 3.6, FLESH, false);
  ctx.lineWidth = 0.7;
  oval(ctx, x + 0.3, -2.2, 1.1, 1.4, BONE);
  ctx.lineWidth = 1.3;
}

// Ciało po odcięciu głowy: chwieje się, pada na plecy i wierzga nogami.
export function drawCorpse(ctx, bug) {
  const age = SLUMP - (bug.slump ?? 0);
  const fall = Math.min(1, Math.max(0, (age - 60) / 22));
  const down = fall * fall;
  ctx.save();
  ctx.translate(bug.x, bug.y);
  oval(ctx, 0, R, 9, 2.5, "rgb(18 15 61 / 0.25)", false);
  ctx.scale(bug.facing, 1);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  ctx.translate(-2.5 + down * 2, down * 1.4 - Math.sin(fall * Math.PI) * 5);
  ctx.rotate(-Math.PI * 0.93 * down + (fall ? 0 : Math.sin(age / 4) * 0.09));
  ctx.translate(2.5, 0);
  drawLegs(ctx, bug.slump ? Math.sin(age * 0.9) * 2.6 : 1.2);
  drawShell(ctx, bug.team);
  drawStump(ctx);
  for (const [dx, dy, r] of [[1.5, 3, 1.5], [0, -1, 1.2], [-3, 4.4, 1.1]]) oval(ctx, dx, dy, r, r * 1.4, BLOOD[0], false);
  ctx.restore();
}

// Odcięta głowa, z której zwisają strzępy.
export function drawSevered(ctx, bug) {
  const { head } = bug;
  ctx.save();
  ctx.translate(head.x, head.y);
  ctx.rotate(head.a);
  ctx.scale(bug.facing, 1);
  ctx.translate(-5.5, 2.5);
  ctx.lineCap = "round";
  ctx.strokeStyle = BLOOD[1];
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const [dy, len] of [[-4.5, 3], [-1.5, 5], [1, 3.6]]) {
    ctx.moveTo(1.5, dy);
    ctx.quadraticCurveTo(-len * 0.6, dy - 1, -len, dy + 2);
  }
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  drawHead(ctx, bug.team, "dead");
  drawStump(ctx, 0.8);
  ctx.restore();
}

// Nóż leżący wzdłuż osi x, chwyt w (0, 0), ostrze w dół. bloody: jak duża część ostrza jest we krwi (0–1).
export function drawKnife(ctx, bloody) {
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = "#7A3B22";
  ctx.beginPath();
  ctx.roundRect(-5, -1.9, 8, 3.8, 1.6);
  ctx.fill();
  ctx.stroke();
  const blade = new Path2D("M3 -2.8 H15 Q20 -2 22 0.6 Q15 4 3 3.4 Z");
  const steel = ctx.createLinearGradient(0, -3, 0, 4);
  steel.addColorStop(0, "#9AA1BD");
  steel.addColorStop(0.5, "#F4F6FF");
  steel.addColorStop(1, "#C9CEE0");
  ctx.fillStyle = steel;
  ctx.fill(blade);
  if (bloody) {
    ctx.save();
    ctx.clip(blade);
    ctx.fillStyle = BLOOD[0];
    ctx.beginPath();
    ctx.moveTo(23, -4);
    ctx.lineTo(22 - bloody * 13, -4);
    ctx.quadraticCurveTo(20 - bloody * 9, 0, 21 - bloody * 17, 5);
    ctx.lineTo(23, 5);
    ctx.fill();
    ctx.restore();
  }
  ctx.stroke(blade);
}

// Ruch noża w scenie: [krok, x, y chwytu względem szyi, kąt ostrza w stopniach]; x rośnie w stronę ofiary.
const SWING = [
  [0, -12, 0, -20],
  [10, -11, -21, -75],
  [13, -11, -21, -75],
  [16, -7, -14, 66],
  [58, -5, -11, 66],
  [63, -13, -22, -30],
  [67, 3, 2, 35],
  [74, 5, 5, 48],
  [96, -8, -16, -70],
  [CUT.end, -12, -10, -60],
];

function swingAt(age) {
  const next = Math.max(1, SWING.findIndex(([at]) => at >= age));
  const [from, to] = [SWING[next - 1], SWING[next]];
  const k = Math.min(1, (age - from[0]) / (to[0] - from[0]));
  return from.slice(1).map((v, i) => v + (to[i + 1] - v) * k);
}

// Napastnik doskakuje, trzyma ofiarę i piłuje. Ofiara jest tu tylko do odcięcia głowy, potem rysuje ją drawCorpse.
export function drawCut(ctx, turn, time) {
  if (turn.cut.saw) return drawSaw(ctx, turn, time);
  const { age } = turn.cut;
  const killer = activeBug(turn);
  const victim = turn.s.bugs[turn.cut.victim];
  const dir = killer.facing;
  const sawing = age > CUT.strokes[0] && age < 60;
  const deep = Math.min(1, Math.max(0, (age - CUT.strokes[0]) / (60 - CUT.strokes[0])));

  if (!victim.beheaded) {
    const held = age > 8;
    drawBug(ctx, victim.x + (held ? Math.sin(age * 2.1) * 0.9 : 0), victim.y, victim.team, victim.facing, {
      time,
      tilt: deep * 0.5,
      bloody: deep > 0,
      face: held ? "scream" : "open",
      kick: held ? Math.sin(age * 0.8) * 3 : 0,
    });
  }

  // Doskok na odległość noża i powrót na miejsce pod koniec sceny.
  const spot = { x: victim.x - dir * (victim.facing === dir ? 18 : 23), y: victim.y };
  if (solid(turn.mask, spot.x, spot.y)) Object.assign(spot, { x: killer.x, y: killer.y });
  const near = Math.min(1, age / 12, Math.max(0, (CUT.end - age) / 22));
  const x = killer.x + (spot.x - killer.x) * near;
  const y = killer.y + (spot.y - killer.y) * near - Math.sin(near * Math.PI) * 7 + (sawing ? Math.sin(age * 0.55) * 0.8 : 0);
  drawBug(ctx, x, y, killer.team, dir, { step: near < 1 ? age * 2 : 0, time, bloody: killer.bloody || deep > 0.4 });

  let [hx, hy, angle] = swingAt(age);
  angle = (angle * Math.PI) / 180;
  if (sawing) {
    // Piłowanie wzdłuż ostrza, coraz głębiej.
    const pull = Math.sin(((age - CUT.strokes[0]) / 11) * Math.PI * 2) * 4.5;
    hx += Math.cos(angle) * pull;
    hy += Math.sin(angle) * pull;
  }
  // Po cięciu ręka wraca razem z napastnikiem.
  const [nx, ny] = [victim.x + victim.facing * 3.5 + (x - spot.x) * (age > CUT.off ? 1 : 0), victim.y - 2 + (y - spot.y) * (age > CUT.off ? 1 : 0)];
  const grip = [nx + dir * hx, ny + hy];
  ctx.lineCap = "round";
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(x + dir * 7, y + 4);
  ctx.quadraticCurveTo(x + dir * 15, y + 3, ...grip);
  ctx.stroke();
  ctx.save();
  ctx.translate(...grip);
  ctx.scale(dir, 1);
  ctx.rotate(angle);
  drawKnife(ctx, deep);
  ctx.restore();
}

// Przerywana linia na szyi żuka, którego dosięgnie nóż.
export function drawCutHere(ctx, bug, time) {
  ctx.save();
  ctx.translate(bug.x + bug.facing * 1.5, bug.y - 2);
  ctx.lineCap = "butt";
  for (const [color, width] of [[INK, 3.4], ["#FF2D46", 1.8]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash([3.4, 2.2]);
    ctx.lineDashOffset = -time / 60;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(0, 11);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- Kawałki ----------

const PINK = "#E58A8A";
const part = (v) => Math.min(1, Math.max(0, v));

function lines(ctx, color, width, draw) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  draw();
  ctx.stroke();
}

// Gruba kreska z obwódką: kości i jelita.
function tube(ctx, color, width, draw) {
  lines(ctx, INK, width + 1.6, draw);
  lines(ctx, color, width, draw);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
}

// kind: eye | leg | shell | meat | bone | gut. Środek w (0, 0).
export function drawChunk(ctx, kind, team) {
  ctx.lineCap = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.9;
  if (kind === "eye") {
    lines(ctx, BLOOD[0], 1.3, () => {
      ctx.moveTo(-2, 0);
      ctx.quadraticCurveTo(-4, 2.4, -6, 0.4);
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 0.9;
    oval(ctx, 0, 0, 2.7, 2.7, "#fff");
    oval(ctx, 1, 0, 1.2, 1.3, INK, false);
  } else if (kind === "leg") {
    lines(ctx, INK, 2.1, () => {
      ctx.moveTo(-3, -2);
      ctx.lineTo(1, 1.5);
      ctx.lineTo(4, 1);
    });
    oval(ctx, -3.2, -2.2, 1.3, 1.3, BLOOD[2], false);
  } else if (kind === "shell") {
    ctx.fillStyle = SHELL[team][1];
    ctx.beginPath();
    ctx.moveTo(-4.5, 2);
    ctx.quadraticCurveTo(-3, -4.5, 4.5, -2);
    ctx.lineTo(2, 0.4);
    ctx.lineTo(0.5, -0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    oval(ctx, -0.6, -1.2, 0.9, 0.8, INK, false);
  } else if (kind === "bone") {
    tube(ctx, BONE, 1.7, () => {
      ctx.moveTo(-3, 0);
      ctx.lineTo(3, 0);
    });
    for (const [x, y] of [[-3.4, -1], [-3.4, 1], [3.4, -1], [3.4, 1]]) oval(ctx, x, y, 1.1, 1.1, BONE, false);
  } else if (kind === "gut") {
    tube(ctx, PINK, 1.9, () => {
      ctx.moveTo(-4.5, 1);
      ctx.bezierCurveTo(-3, -4, -0.5, 4, 1, 0);
      ctx.bezierCurveTo(2, -3, 4, 0, 4.5, 2);
    });
  } else {
    oval(ctx, 0, 0, 3, 2.2, BLOOD[0]);
    oval(ctx, -0.7, -0.6, 1.1, 0.7, "#F06A6A", false);
  }
}

// ---------- Śmierci ----------

// Żuk w układzie, w którym patrzy w prawo i stoi na y = R.
function whole(ctx, team, face, kick = 0) {
  drawLegs(ctx, kick);
  drawShell(ctx, team);
  drawHead(ctx, team, face);
}

// Zabarwia całego żuka (krew napływa albo zwęglenie).
function tint(ctx, color, alpha) {
  ctx.globalAlpha = alpha;
  oval(ctx, -2.5, -0.5, 9.7, 8.2, color, false);
  oval(ctx, 5.5, -2.5, 6, 5.8, color, false);
  ctx.globalAlpha = 1;
}

// Rozciąganie względem ziemi.
function squash(ctx, sx, sy) {
  ctx.translate(0, R);
  ctx.scale(sx, sy);
  ctx.translate(0, -R);
}

function skull(ctx, x, y, burnt = false) {
  const bone = burnt ? "#3B3036" : BONE;
  oval(ctx, x, y, 5, 4.8, bone);
  ctx.fillStyle = bone;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 2.6, 5, 3.4, 1);
  ctx.fill();
  ctx.stroke();
  lines(ctx, INK, 0.7, () => {
    for (const dx of [1.8, 3.1, 4.4]) {
      ctx.moveTo(x + dx, y + 3.2);
      ctx.lineTo(x + dx, y + 5.8);
    }
  });
  oval(ctx, x + 2.2, y - 0.6, 1.9, 2.1, INK, false);
  if (burnt) oval(ctx, x + 2.4, y - 0.5, 0.8, 0.8, "#FF8A5B", false);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
}

function skeleton(ctx, kick = 0) {
  tube(ctx, BONE, 1.3, () => {
    for (const [i, x] of [-6, -1, 4].entries()) {
      ctx.moveTo(x, 3);
      ctx.lineTo(x + (i % 2 ? -kick : kick), R - 1);
    }
  });
  tube(ctx, BONE, 1.6, () => {
    ctx.moveTo(2, -3);
    ctx.quadraticCurveTo(-5, -7, -11, 0);
  });
  tube(ctx, BONE, 1.3, () => {
    for (const x of [-0.5, -3.5, -6.5, -9]) {
      const h = 7 - Math.abs(x + 4) * 0.55;
      ctx.moveTo(x, -h * 0.7);
      ctx.quadraticCurveTo(x - 3, 0, x, h * 0.75);
    }
  });
  skull(ctx, 5.5, -3.4);
}

// Płomienie rysujemy dwa razy: wysokie za żukiem i niskie przed nim, żeby było go widać.
function flames(ctx, time, power) {
  for (let i = 0; i < 9 && power > 0; i++) {
    const x = -11 + i * 2.8;
    const h = (9 + Math.sin(time / 47 + i * 2.1) * 4 + (4 - Math.abs(i - 4)) * 1.8) * power;
    oval(ctx, x, R - h * 0.8, 3.1 * power, h, "rgb(255 106 60 / 0.75)", false);
    oval(ctx, x + 0.4, R - h * 0.5, 1.7 * power, h * 0.6, "#FFD95C", false);
  }
}

const DRAW = {
  strzepy(ctx, bug, age) {
    if (age < 36) {
      const k = (age / 36) ** 2;
      ctx.translate(Math.sin(age * 2.3) * 1.4 * k, 0);
      squash(ctx, 1 + k * 0.65, 1 + k * 0.6);
      whole(ctx, bug.team, "scream", Math.sin(age) * 2.5);
      return tint(ctx, BLOOD[2], k * 0.6);
    }
    for (const [kind, x, y, a] of [["shell", -8, 7, 0.3], ["bone", -3, 8, 0.2], ["gut", 1, 7, 0], ["leg", 6, 7, 1], ["meat", -5, 8, 0], ["meat", 4, 8, 1], ["eye", 10, 6.6, 0.5], ["shell", 2, 5, -2.4]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      drawChunk(ctx, kind, bug.team);
      ctx.restore();
    }
  },

  glowa(ctx, bug, age) {
    const k = (age / DYING.glowa) ** 2;
    drawLegs(ctx, Math.sin(age * 0.9) * 2.4);
    drawShell(ctx, bug.team);
    ctx.translate(3, 1);
    ctx.scale(1 + k * 1.3 + Math.sin(age * 0.8) * 0.09 * k, 1 + k * 1.25);
    ctx.translate(-3, -1);
    drawHead(ctx, bug.team, "scream");
    ctx.globalAlpha = k * 0.6;
    oval(ctx, 5.5, -2.5, 5.9, 5.7, BLOOD[2], false);
    ctx.globalAlpha = 1;
    if (k < 0.05) return;
    // Żyły na czole.
    lines(ctx, BLOOD[1], 0.7 * k, () => {
      for (const [x, y] of [[1.5, -4], [2.5, -6], [2, -0.5]]) {
        ctx.moveTo(x - 1, y + 1);
        ctx.lineTo(x + 0.6, y);
        ctx.lineTo(x + 1.4, y + 1.4);
      }
    });
  },

  polowy(ctx, bug, age) {
    const k = part((age - 16) / 34);
    if (k > 0.3) {
      ctx.save();
      ctx.translate(0, R - 1.6);
      ctx.scale(1.5, 1);
      drawChunk(ctx, "gut", bug.team);
      ctx.restore();
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = INK;
      ctx.translate(-1 + side * (2 + k * 5), R);
      ctx.rotate(side * 1.3 * k * k);
      ctx.translate(1 - side * 2, -R);
      ctx.save();
      ctx.beginPath();
      if (side < 0) ctx.rect(-40, -40, 39, 80);
      else ctx.rect(-1, -40, 41, 80);
      ctx.clip();
      whole(ctx, bug.team, k > 0 ? "dead" : "scream", bug.dying ? Math.sin(age * 0.8) * 2 : 1);
      ctx.restore();
      if (k > 0) {
        // Przekrój z żebrami.
        oval(ctx, -1, -0.5, 1.9, 8, BLOOD[0]);
        oval(ctx, -1, -0.5, 1, 6.4, FLESH, false);
        for (const y of [-5, -1.6, 1.8]) oval(ctx, -1, y, 1.2, 0.9, BONE, false);
      }
      ctx.restore();
    }
    if (!k) {
      lines(ctx, BLOOD[2], 1.4, () => {
        ctx.moveTo(-1, -9);
        ctx.lineTo(-1, -9 + 17 * part(age / 9));
      });
    }
  },

  szkielet(ctx, bug, age) {
    if (age < 92) {
      const line = -16 + 27 * part((age - 8) / 54); // dotąd już tylko kości
      if (age > 66) ctx.translate(Math.sin(age * 2.6) * 0.8, 0);
      skeleton(ctx, age > 66 ? Math.sin(age * 2) : 1.8);
      if (line >= R + 1) return;
      const wet = age > 8;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-40, 40);
      for (let x = -40; x <= 40; x += 2) ctx.lineTo(x, line + Math.sin(x * 1.1 + age * 0.12) * 2);
      ctx.lineTo(40, 40);
      ctx.clip();
      whole(ctx, bug.team, "scream", Math.sin(age * 0.7) * 2.6);
      ctx.restore();
      // Mokry brzeg tam, gdzie ciało się zsuwa.
      const half = line < -8 ? 4 : 10;
      for (let x = -half; wet && x <= half; x += 3.2) oval(ctx, x, line + Math.sin(x * 1.1 + age * 0.12) * 2 + 0.6, 2.2, 1.9, BLOOD[(x + 40) % 2 > 1 ? 0 : 1], false);
      return;
    }
    // Kupka kości z czaszką na wierzchu.
    const k = part((age - 92) / 14);
    ctx.save();
    squash(ctx, 1 + k * 0.25, 1 - k * 0.7);
    if (k < 1) skeleton(ctx);
    ctx.restore();
    if (k < 1) return;
    for (const [x, y, a] of [[-7, 7.6, 0.2], [0, 8, -0.15], [7, 7.6, 0.5], [-3, 6, -0.6], [4, 6, 0.9]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      drawChunk(ctx, "bone", bug.team);
      ctx.restore();
    }
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = INK;
    ctx.rotate(-0.2);
    skull(ctx, -1.5, 1.2);
  },

  spalony(ctx, bug, age, time) {
    const black = part(age / 66);
    const fall = part((age - 84) / 16);
    const fire = bug.dying ? part(age / 14) * part((118 - age) / 26) : 0;
    flames(ctx, time, fire);
    if (fall < 1) {
      ctx.save();
      squash(ctx, 1 + fall * 0.3, 1 - fall * 0.75);
      ctx.translate(Math.sin(age * 1.7) * (1 - black) * 1.6, 0);
      whole(ctx, bug.team, "scream", Math.sin(age * 1.1) * 3.4 * (1 - fall));
      tint(ctx, "#1A1418", black * 0.93);
      // Oczy świecą do końca.
      ctx.lineWidth = 0.8;
      oval(ctx, 7.6, -4.4, 3.2, 3.6, "#fff");
      oval(ctx, 8.2, -4.2, 0.8, 0.9, INK, false);
      ctx.restore();
    } else {
      oval(ctx, 0, R - 1, 12, 3.4, "#2B2328", false);
      oval(ctx, -2, R - 2, 8, 2.8, "#4A424C", false);
      ctx.save();
      ctx.rotate(0.12);
      skull(ctx, 3, 4, true);
      ctx.restore();
      // Dymi do końca partii.
      for (let i = 0; i < 3; i++) {
        const up = (time / 45 + i * 13) % 39;
        oval(ctx, -4 + i * 3 + Math.sin(time / 300 + i) * 2, R - 5 - up, 1.6 + up / 12, 1.6 + up / 12, `rgb(70 62 90 / ${0.35 * (1 - up / 39)})`, false);
      }
    }
    flames(ctx, time + 400, fire * 0.42);
  },

  krwotok(ctx, bug, age) {
    const fall = part((age - 60) / 22);
    const down = fall * fall;
    ctx.translate(-2.5 + down * 2, down * 0.5 - Math.sin(fall * Math.PI) * 5);
    ctx.rotate(-Math.PI * 0.93 * down + (fall ? 0 : Math.sin(age / 5) * 0.16));
    ctx.translate(2.5, 0);
    whole(ctx, bug.team, fall ? "dead" : age < 34 ? "scream" : "cross", bug.dying ? Math.sin(age * 0.8) * 2.2 : 1.2);
    for (const [x, y] of [[-7, -2.6], [-2, 1.4], [3, -3.6], [-3.4, -5.2]]) {
      oval(ctx, x, y, 2, 2.1, BLOOD[0], false);
      oval(ctx, x, y, 0.9, 1, FLESH, false);
      oval(ctx, x + 0.3, y + 2.6, 0.8, 1.8, BLOOD[0], false);
    }
  },

  placek(ctx, bug, age) {
    const k = part(age / 6);
    const wobble = bug.dying ? Math.exp(-age / 14) * Math.sin(age * 0.7) * 0.2 : 0;
    oval(ctx, 0, R - 0.4, 19 * k, 2.2, BLOOD[1], false);
    ctx.save();
    squash(ctx, 1 + k * 0.8 + wobble, 1 - k * 0.7 - wobble * 0.5);
    whole(ctx, bug.team, "cross", 3);
    ctx.restore();
    if (k < 1) return;
    // Wyciśnięte oczy.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 20, R - 3);
      ctx.scale(side, 1);
      drawChunk(ctx, "eye", bug.team);
      ctx.restore();
    }
  },

  roztopiony(ctx, bug, age, time) {
    const k = part(age / 105);
    const [, mid, dark] = SHELL[bug.team];
    oval(ctx, 0, R - 0.6, 7 + 14 * k, 0.8 + 2.4 * k, dark, false);
    oval(ctx, -1, R - 1.2, 5 + 13 * k, 0.4 + 1.7 * k, mid, false);
    oval(ctx, 5, R - 1, 7 * k, 1.1 * k, BLOOD[0], false);
    if (k < 0.94) {
      ctx.save();
      squash(ctx, 1 + k * 0.8 + Math.sin(age * 0.35) * 0.05, 1 - k * 0.88);
      whole(ctx, bug.team, "scream", 0);
      tint(ctx, "#B6F23C", 0.35 * part(k * 3));
      // Skóra ścieka po bokach.
      for (let i = 0; i < 6; i++) {
        const drip = (age * 0.32 + i * 3.7) % 12;
        oval(ctx, -10 + i * 4, -4 + drip, 1.5, 2.8, i > 3 ? "#E8CE93" : mid, false);
      }
      ctx.restore();
    }
    // Bąble, a na końcu pływające oczy.
    for (let i = 0; i < 5; i++) {
      const life = (time / 260 + i * 0.37) % 1;
      oval(ctx, -12 + i * 6, R - 1.6 - life * 2, 1.6 * life, 1.6 * life, "rgb(182 242 60 / 0.8)", false);
    }
    if (k < 0.8) return;
    ctx.lineWidth = 0.8;
    for (const [x, look] of [[-5, -0.8], [6, 1]]) {
      const y = R - 3 + Math.sin(time / 380 + x) * 0.6;
      oval(ctx, x, y, 2.9, 2.9, "#fff");
      oval(ctx, x + look, y + 0.3, 1.2, 1.3, INK, false);
    }
  },

  przybity(ctx, bug, age) {
    ctx.rotate(0.16);
    whole(ctx, bug.team, "dead", bug.dying ? Math.sin(age * 0.9) * 2.6 : -0.6);
    for (const [x, y, r] of [[-3, -1, 2.6], [-2, 3.6, 1.5], [0.6, 5.4, 1.1]]) oval(ctx, x, y, r, r * 1.3, BLOOD[0], false);
  },
};

export function drawDeath(ctx, bug, time) {
  ctx.save();
  ctx.translate(bug.x, bug.y);
  if (!bug.pin) oval(ctx, 0, R, 9, 2.5, "rgb(18 15 61 / 0.25)", false);
  ctx.scale(bug.facing, 1);
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  DRAW[bug.death]?.(ctx, bug, Math.max(0, DYING[bug.death] - (bug.dying ?? 0)), time);
  ctx.restore();
  if (!bug.pin?.n) return;
  ctx.save();
  ctx.translate(bug.pin.x, bug.pin.y);
  ctx.rotate(Math.atan2(bug.pin.uy, bug.pin.ux));
  drawHarpoon(ctx, bug.pin.n);
  ctx.restore();
}

// ---------- W wodzie i w lawie ----------

function piranha(ctx, x, y, angle, flip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.rotate(angle);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = INK;
  ctx.fillStyle = "#54708A";
  ctx.beginPath();
  ctx.moveTo(-4, 0);
  ctx.lineTo(-8, -3);
  ctx.lineTo(-8, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  oval(ctx, 0, 0, 5.4, 3.8, "#6F8FA8");
  oval(ctx, 0.4, 1.8, 3.6, 1.6, "#E0503C", false);
  // Zęby.
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(2.2, 0.4);
  for (let i = 0; i < 4; i++) {
    ctx.lineTo(2.8 + i * 0.9, 2);
    ctx.lineTo(3.2 + i * 0.9, 0.4);
  }
  ctx.fill();
  oval(ctx, 2.6, -1.4, 1.2, 1.2, "#FFD95C");
  oval(ctx, 2.9, -1.4, 0.5, 0.6, INK, false);
  ctx.restore();
}

export function drawSinking(ctx, bug, water, time, lava) {
  const age = SINK - bug.sinking;
  if (age < 0) return; // jeszcze spada
  const go = part((age - 88) / 42); // na końcu idzie na dno
  ctx.save();
  ctx.translate(bug.x, water - 3 + go * 24 + Math.sin(age * 0.7) * 1.6 * (1 - go));
  ctx.scale(bug.facing, 1);
  ctx.rotate(Math.sin(age * 0.45) * 0.3 * (1 - go));
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  if (lava) {
    flames(ctx, time, 0.9 * (1 - go));
    const black = part(age / 60);
    if (age < 78) {
      whole(ctx, bug.team, "scream", Math.sin(age) * 3);
      tint(ctx, "#1A1418", black * 0.93);
    } else {
      // Ostatnie słowo: kościana łapka z kciukiem w górę.
      tube(ctx, BONE, 2, () => {
        ctx.moveTo(0, 14);
        ctx.lineTo(0, -4);
      });
      ctx.fillStyle = BONE;
      ctx.beginPath();
      ctx.roundRect(-3.4, -9, 7, 5.6, 1.6);
      ctx.fill();
      ctx.stroke();
      tube(ctx, BONE, 1.8, () => {
        ctx.moveTo(-2, -9);
        ctx.lineTo(-2.4, -13.5);
      });
    }
    flames(ctx, time + 400, 0.45 * (1 - go));
  } else if (age < 46) {
    whole(ctx, bug.team, "scream", Math.sin(age) * 3);
    tint(ctx, BLOOD[0], part(age / 46) * 0.7);
  } else {
    skeleton(ctx, Math.sin(age * 0.6) * 2.4);
  }
  ctx.restore();
  if (lava) return;
  oval(ctx, bug.x, water + 2, 12 + 30 * part(age / 60), 3.4, `rgb(193 18 31 / ${0.75 * (1 - go)})`, false);
  for (let i = 0; i < 7 && age < 96; i++) {
    const way = i % 2 ? 1 : -1;
    const k = ((age + i * 9) % 32) / 32;
    if (age + i * 9 < 32) continue; // przypływają po kolei
    piranha(ctx, bug.x + way * (k - 0.5) * (34 + i * 3), water + 5 - Math.sin(k * Math.PI) * (15 + (i % 3) * 5), (k - 0.5) * 1.9, way);
  }
}

// ---------- Piła, harpun, walec, kwas ----------

// Uchwyt w (0, 0), prowadnica w prawo. time: 0, gdy silnik nie pracuje.
export function drawChainsaw(ctx, time, bloody) {
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = "#C9CEE0";
  ctx.beginPath();
  ctx.roundRect(5, -2.6, 19, 5, 2.5);
  ctx.fill();
  if (bloody) {
    ctx.globalAlpha = bloody;
    ctx.fillStyle = BLOOD[0];
    ctx.beginPath();
    ctx.roundRect(9, -2.6, 15, 5, 2.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.stroke();
  // Zęby łańcucha.
  ctx.lineCap = "butt";
  ctx.lineWidth = 1.8;
  ctx.setLineDash([1.5, 1.6]);
  ctx.lineDashOffset = -time / 9;
  ctx.beginPath();
  ctx.roundRect(5.6, -3.4, 19.2, 6.6, 3.3);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineCap = "round";
  ctx.lineWidth = 1.2;
  ctx.fillStyle = "#FF6B2C";
  ctx.beginPath();
  ctx.roundRect(-5, -4, 12, 8, 2.4);
  ctx.fill();
  ctx.stroke();
  oval(ctx, 0.6, 0.2, 2, 2, "#4A4F6E");
  ctx.beginPath();
  ctx.moveTo(-3, -4);
  ctx.quadraticCurveTo(1, -9, 5, -4);
  ctx.stroke();
  if (!time) return;
  for (let i = 0; i < 3; i++) {
    const k = (time / 260 + i / 3) % 1;
    oval(ctx, -6 - k * 9, -3 - k * 7, 1.4 + k * 2.4, 1.4 + k * 2.4, `rgb(70 62 90 / ${0.5 * (1 - k)})`, false);
  }
}

// Przecinanie na pół. Od SAW.off ofiarę rysuje już drawDeath.
function drawSaw(ctx, turn, time) {
  const { age } = turn.cut;
  const killer = activeBug(turn);
  const victim = turn.s.bugs[turn.cut.victim];
  const dir = killer.facing;
  const deep = part((age - 8) / (SAW.off - 8));
  if (!victim.dead) {
    drawBug(ctx, victim.x + Math.sin(age * 2.4) * 1.3, victim.y, victim.team, victim.facing, { time, face: "scream", bloody: deep > 0.1, kick: Math.sin(age * 0.9) * 3.2 });
    ctx.lineCap = "round";
    const gash = () => {
      ctx.moveTo(victim.x - victim.facing, victim.y - 9);
      ctx.lineTo(victim.x - victim.facing, victim.y - 9 + 16 * deep);
    };
    if (deep > 0) {
      lines(ctx, BLOOD[0], 4.5, gash);
      lines(ctx, FLESH, 2, gash);
    }
  }
  const spot = { x: victim.x - dir * 21, y: victim.y };
  if (solid(turn.mask, spot.x, spot.y)) Object.assign(spot, { x: killer.x, y: killer.y });
  const near = Math.min(1, age / 8, Math.max(0, (SAW.end - age) / 22));
  const buzz = age < SAW.off ? Math.sin(age * 3.1) * 0.7 : 0;
  const x = killer.x + (spot.x - killer.x) * near + buzz;
  const y = killer.y + (spot.y - killer.y) * near;
  drawBug(ctx, x, y, killer.team, dir, { time, bloody: killer.bloody || deep > 0.3 });
  // Ostrze schodzi z góry na dół, a na koniec wędruje triumfalnie w górę.
  const lift = part((age - SAW.off - 6) / 18);
  ctx.save();
  ctx.translate(x + dir * (8 - lift * 4), y - 9 + deep * 11 - lift * 12);
  ctx.scale(dir, 1);
  ctx.rotate(-0.35 + deep * 0.5 - lift * 1.4);
  drawChainsaw(ctx, time, deep);
  ctx.restore();
}

// Grot w (0, 0), drzewce w lewo. through: ilu żuków jest nadzianych (tam drzewca nie widać).
export function drawHarpoon(ctx, through) {
  const gap = through * 15;
  ctx.lineCap = "round";
  const shaft = () => {
    ctx.moveTo(-7 - gap - (through ? 4 : 0), 0);
    ctx.lineTo(-34 - gap * 0.8, 0);
  };
  tube(ctx, "#B9BDD1", 1.8, shaft);
  if (!through) {
    tube(ctx, "#B9BDD1", 1.8, () => {
      ctx.moveTo(-9, 0);
      ctx.lineTo(-4, 0);
    });
  }
  ctx.fillStyle = through ? BLOOD[0] : "#F2F4FF";
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(3, 0);
  ctx.lineTo(-6, -4);
  ctx.lineTo(-3.4, 0);
  ctx.lineTo(-6, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!through) return;
  // Rana wlotowa.
  oval(ctx, -8 - gap, 0, 2, 2.8, BLOOD[0], false);
  oval(ctx, -8 - gap, 0, 1, 1.6, FLESH, false);
}

export function drawRoller(ctx, p, time) {
  const turned = p.x * 0.09;
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  for (let i = 0; i < 3; i++) {
    const k = (time / 420 + i / 3) % 1;
    oval(ctx, -13 - k * 8, -18 - k * 12, 1.8 + k * 3, 1.8 + k * 3, `rgb(70 62 90 / ${0.45 * (1 - k)})`, false);
  }
  ctx.fillStyle = "#4A4F6E";
  ctx.fillRect(-15, -17, 3, 7);
  ctx.fillStyle = "#FFC93C";
  ctx.beginPath();
  ctx.roundRect(-17, -10, 24, 12, 3);
  ctx.fill();
  ctx.stroke();
  // Kabina bez kierowcy.
  ctx.beginPath();
  ctx.moveTo(-9, -10);
  ctx.lineTo(-9, -21);
  ctx.moveTo(2, -10);
  ctx.lineTo(2, -21);
  ctx.stroke();
  ctx.fillStyle = "#FF8A5B";
  ctx.beginPath();
  ctx.roundRect(-11.5, -23, 16, 3, 1.5);
  ctx.fill();
  ctx.stroke();
  const wheel = (x, y, r, color) => {
    oval(ctx, x, y, r, r, color);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turned * p.dir * (11 / r));
    if (p.bloody > 0) {
      ctx.globalAlpha = Math.min(1, p.bloody / 40);
      for (const a of [0, 1.9, 3.7]) {
        ctx.fillStyle = BLOOD[0];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r - 0.8, a, a + 1.2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    oval(ctx, 0, 0, r * 0.35, r * 0.35, "#4A4F6E");
    ctx.beginPath();
    ctx.moveTo(r * 0.45, 0);
    ctx.lineTo(r - 1.4, 0);
    ctx.moveTo(-r * 0.45, 0);
    ctx.lineTo(1.4 - r, 0);
    ctx.stroke();
    ctx.restore();
  };
  wheel(-10, 4, 7, "#6B7095");
  wheel(8, 0.5, 10.5, "#B9BDD1");
}

export function drawPuddle(ctx, p, time) {
  const size = Math.min(1, p.age / 12, (p.life - p.age) / 30);
  oval(ctx, 0, 1, 15 * size, 5 * size, "rgb(111 191 31 / 0.75)", false);
  oval(ctx, -1, 0, 11 * size, 3.4 * size, "#B6F23C", false);
  for (let i = 0; i < 6; i++) {
    const k = (time / 380 + i * 0.29) % 1;
    oval(ctx, -11 + i * 4.4, -k * 13, 2.2 * (1 - k) * size, 2.2 * (1 - k) * size, "rgb(214 255 120 / 0.85)", false);
  }
}
