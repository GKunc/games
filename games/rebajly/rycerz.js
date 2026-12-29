// Rysowanie rycerza z części: każda kończyna, hełm, tarcza i miecz to osobny kawałek, więc może odpaść.
//
// Rycerz patrzy w prawo, (0, 0) to ziemia między stopami, y rośnie w dół. Kąty są w stopniach:
// 0 w dół, 90 do przodu, 180 w górę. Poza to zestaw liczb (patrz IDLE w ruchy.js).

export const INK = "#120F3D";
export const TEAM = { a: "#FF8A5B", b: "#3DD6A3" };
const TEAM_DARK = { a: "#C9552B", b: "#1E9C74" };
const STEEL = "#B9BDD1";
const STEEL_LIGHT = "#E6E9F7";
const STEEL_DARK = "#7F85A8";
const SKIN = "#F5C6A0";
export const BLOOD = "#D3122E";
export const BLOOD_DARK = "#8E0A20";
const BONE = "#FFF4D6";

const UPPER = 27;  // ramię
const FORE = 27;   // przedramię
const THIGH = 33;
const SHIN = 33;
const TORSO = 60;  // od bioder do szyi
const SEAT = 11;   // tak wysoko są biodra, gdy nóg już nie ma
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;

const along = ([x, y], angle, length) => [x + Math.sin(angle * RAD) * length, y + Math.cos(angle * RAD) * length];
const turn = ([x, y], [px, py], angle) => {
  const c = Math.cos(angle * RAD);
  const s = Math.sin(angle * RAD);
  return [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c];
};

// ---------- Szkielet ----------

const legReach = (thigh, shin) => Math.cos(thigh * RAD) * THIGH + Math.cos(shin * RAD) * SHIN;

// Wysokość bioder w tej pozie: stoi się na tej nodze, która sięga niżej.
export function hipHeight(parts, pose) {
  return Math.max(SEAT, parts.front ? legReach(pose.ft, pose.fs) : 0, parts.back ? legReach(pose.bt, pose.bs) : 0);
}

// Miejsca stawów po uwzględnieniu pochylenia, obrotu w powietrzu (spin) i przewrócenia (topple).
export function skeleton(parts, pose, hip = hipHeight(parts, pose)) {
  const holder = parts.sword ? "sword" : parts.shield ? "shield" : null; // która ręka trzyma miecz
  const points = { hip: [pose.x, -hip + pose.y] };
  const tilt = (point) => turn(point, points.hip, pose.lean);
  points.neck = tilt([points.hip[0], points.hip[1] - TORSO]);
  points.sword = tilt([points.hip[0] - 5, points.hip[1] - TORSO + 9]);
  points.shield = tilt([points.hip[0] + 9, points.hip[1] - TORSO + 9]);
  points.front = [points.hip[0] + 7, points.hip[1] + 2];
  points.back = [points.hip[0] - 8, points.hip[1] + 2];
  const angle = {
    body: pose.lean,
    head: pose.lean + pose.head,
    sword: holder === "sword" ? [pose.su, pose.sf] : [pose.hu, pose.hf],
    shield: holder === "shield" ? [pose.su, pose.sf] : [pose.hu, pose.hf],
    front: [pose.ft, pose.fs],
    back: [pose.bt, pose.bs],
    blade: pose.sw - pose.lean,
  };
  for (const arm of ["sword", "shield"]) angle[arm] = angle[arm].map((a) => a - pose.lean);

  const spinAll = (pivot, by) => {
    if (!by) return;
    for (const key in points) points[key] = turn(points[key], pivot, by);
    angle.body += by;
    angle.head += by;
    angle.blade -= by;
    for (const key of ["sword", "shield", "front", "back"]) angle[key] = angle[key].map((a) => a - by);
  };
  spinAll([points.hip[0], points.hip[1] - 20], pose.spin);
  spinAll([pose.x - 14, 0], pose.topple);

  const hand = (arm) => along(along(points[arm], angle[arm][0], UPPER), angle[arm][1], FORE);
  points.handSword = hand("sword");
  points.handShield = hand("shield");
  points.head = turn([points.neck[0], points.neck[1] - 26], points.neck, angle.head);
  return { points, angle, holder };
}

// ---------- Kreska ----------

function outline(ctx, fill, width = 3) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.stroke();
}

function blob(ctx, x, y, rx, ry, fill, width = 3, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, TAU);
  outline(ctx, fill, width);
}

function shape(ctx, points, fill, width = 3) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  outline(ctx, fill, width);
}

function box(ctx, x, y, w, h, r, fill, width = 3) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  outline(ctx, fill, width);
}

function line(ctx, points, color, width) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// Rysuje w układzie, w którym kość idzie od (0, 0) w dół.
function bone(ctx, from, angle, paint) {
  ctx.save();
  ctx.translate(from[0], from[1]);
  ctx.rotate(-angle * RAD);
  paint();
  ctx.restore();
}

// ---------- Ręce i nogi ----------

const ARM = {
  own: [
    (ctx, seat) => {
      box(ctx, -7, -3, 14, UPPER + 6, 7, TEAM_DARK[seat]);
      blob(ctx, 0, 1, 10, 9, STEEL_LIGHT);
    },
    (ctx) => {
      box(ctx, -6.5, -4, 13, FORE + 2, 6, STEEL);
      blob(ctx, 0, FORE, 8, 8, STEEL_DARK);
    },
  ],
  ryba: [
    (ctx, seat) => {
      box(ctx, -7, -3, 14, UPPER + 4, 7, TEAM_DARK[seat]);
      line(ctx, [[-6, UPPER - 2], [6, UPPER - 2]], BONE, 3);
    },
    (ctx) => {
      ctx.beginPath();
      ctx.moveTo(-9, -8);
      ctx.lineTo(0, 0);
      ctx.lineTo(9, -8);
      ctx.quadraticCurveTo(6, 4, 3, 5);
      ctx.quadraticCurveTo(14, 18, 0, 38);
      ctx.quadraticCurveTo(-14, 18, -3, 5);
      ctx.quadraticCurveTo(-6, 4, -9, -8);
      ctx.closePath();
      outline(ctx, "#7FB4FF");
      blob(ctx, 3, 28, 2.6, 2.6, BONE, 1.5);
      line(ctx, [[-4, 14], [0, 17], [4, 14]], INK, 1.6);
      line(ctx, [[-3, 20], [0, 23], [4, 20]], INK, 1.6);
    },
  ],
  widelec: [
    (ctx, seat) => {
      box(ctx, -7, -3, 14, UPPER - 4, 7, TEAM_DARK[seat]);
      box(ctx, -3, UPPER - 12, 6, 16, 2, STEEL);
    },
    (ctx) => {
      box(ctx, -3, -4, 6, 20, 2, STEEL);
      shape(ctx, [[-9, 14], [9, 14], [9, 38], [5.5, 38], [5, 23], [2, 23], [1.6, 38], [-1.6, 38], [-2, 23], [-5, 23], [-5.5, 38], [-9, 38]], STEEL_LIGHT, 2.4);
    },
  ],
  kielbasa: [
    (ctx) => blob(ctx, 0, UPPER / 2, 8, UPPER / 2 + 2, "#C8553D"),
    (ctx) => {
      blob(ctx, 0, FORE / 2 + 2, 8, FORE / 2 + 3, "#C8553D");
      line(ctx, [[-3, 8], [3, 12]], "#F0A08A", 2.4);
      line(ctx, [[-3, 17], [3, 21]], "#F0A08A", 2.4);
    },
  ],
};

const LEG = {
  own: [
    (ctx, seat) => {
      box(ctx, -8, -4, 16, THIGH + 8, 8, TEAM_DARK[seat]);
      blob(ctx, 1, THIGH, 8.5, 8, STEEL_LIGHT);
    },
    (ctx) => {
      box(ctx, -7, 1, 14, SHIN - 5, 5, STEEL);
      ctx.beginPath();
      ctx.moveTo(-8, SHIN);
      ctx.lineTo(-8, SHIN - 11);
      ctx.lineTo(6, SHIN - 11);
      ctx.quadraticCurveTo(20, SHIN - 9, 19, SHIN);
      ctx.closePath();
      outline(ctx, STEEL_DARK);
    },
  ],
  stolowa: [
    (ctx) => {
      box(ctx, -10, -5, 20, 14, 3, "#8A5A34");
      box(ctx, -5, 9, 10, THIGH - 6, 3, "#B5763F");
      blob(ctx, 0, THIGH - 4, 9, 6, "#8A5A34");
    },
    (ctx) => {
      box(ctx, -5, 0, 10, SHIN - 7, 3, "#B5763F");
      blob(ctx, 0, 8, 8, 5, "#8A5A34");
      blob(ctx, 0, SHIN - 5, 8, 5, "#8A5A34");
    },
  ],
  kura: [
    (ctx) => blob(ctx, 0, THIGH / 2 - 2, 13, THIGH / 2 + 3, "#FFF4D6"),
    (ctx) => {
      line(ctx, [[0, -4], [0, SHIN - 3]], INK, 9);
      for (const [x, y] of [[17, 0], [11, 1], [-10, 0]]) line(ctx, [[0, SHIN - 5], [x, SHIN + y - 2]], INK, 8);
      line(ctx, [[0, -4], [0, SHIN - 3]], "#FFC93C", 4.5);
      for (const [x, y] of [[17, 0], [11, 1], [-10, 0]]) line(ctx, [[0, SHIN - 5], [x, SHIN + y - 2]], "#FFC93C", 3.6);
    },
  ],
  sprezyna: [
    (ctx) => {
      const zigzag = Array.from({ length: 8 }, (_, i) => [i % 2 ? 9 : -9, (i * THIGH) / 7]);
      line(ctx, zigzag, INK, 7);
      line(ctx, zigzag, STEEL_LIGHT, 3);
    },
    (ctx) => {
      const zigzag = Array.from({ length: 7 }, (_, i) => [i % 2 ? 9 : -9, (i * (SHIN - 8)) / 6]);
      line(ctx, zigzag, INK, 7);
      line(ctx, zigzag, STEEL_LIGHT, 3);
      box(ctx, -12, SHIN - 9, 26, 9, 3, "#FF4D6D");
    },
  ],
};

function limb(ctx, set, kind, seat, from, [upper, lower], length) {
  const [first, second] = set[kind] ?? set.own;
  const joint = along(from, upper, length);
  // Dalszy kawałek najpierw, żeby kolano i łokieć były na wierzchu.
  bone(ctx, joint, lower, () => second(ctx, seat));
  bone(ctx, from, upper, () => first(ctx, seat));
}

function stump(ctx, [x, y], r) {
  blob(ctx, x, y, r, r, BLOOD);
  blob(ctx, x, y, r * 0.42, r * 0.42, BONE, 1.6);
}

// ---------- Miecz, tarcza, hełm, napierśnik ----------

// Rękojeść w (0, 0), ostrze w dół (wzdłuż kąta miecza).
export function drawSword(ctx, bloody = 0) {
  shape(ctx, [[-5, 8], [5, 8], [5, 66], [0, 78], [-5, 66]], STEEL_LIGHT);
  line(ctx, [[0, 14], [0, 62]], STEEL, 2);
  if (bloody > 0) {
    ctx.globalAlpha = Math.min(1, bloody);
    shape(ctx, [[-3.6, 48], [0, 43], [3.6, 50], [3.6, 66], [0, 75], [-3.6, 66]], BLOOD, 0.01);
    ctx.globalAlpha = 1;
  }
  box(ctx, -13, 4, 26, 6, 2, "#FFC93C");
  box(ctx, -3.5, -10, 7, 15, 2, "#8A5A34");
  blob(ctx, 0, -12, 4.5, 4.5, "#FFC93C");
}

export function drawShield(ctx, seat) {
  ctx.beginPath();
  ctx.moveTo(-15, -30);
  ctx.quadraticCurveTo(4, -36, 18, -28);
  ctx.quadraticCurveTo(22, 14, 3, 36);
  ctx.quadraticCurveTo(-17, 14, -15, -30);
  ctx.closePath();
  outline(ctx, TEAM[seat], 3.4);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = BONE;
  ctx.fillRect(-1, -40, 7, 80);
  ctx.fillRect(-20, -9, 44, 7);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(-15, -30);
  ctx.quadraticCurveTo(4, -36, 18, -28);
  ctx.quadraticCurveTo(22, 14, 3, 36);
  ctx.quadraticCurveTo(-17, 14, -15, -30);
  ctx.closePath();
  outline(ctx, null, 3.4);
}

// Szyja w (0, 0), środek głowy w (0, -26).
export function drawHelmet(ctx, seat) {
  // Pióropusz.
  ctx.beginPath();
  ctx.moveTo(-1, -63);
  ctx.bezierCurveTo(-8, -91, -40, -89, -42, -59);
  ctx.bezierCurveTo(-34, -67, -28, -65, -25, -55);
  ctx.bezierCurveTo(-20, -65, -12, -67, -1, -63);
  ctx.closePath();
  outline(ctx, TEAM[seat]);
  ctx.beginPath();
  ctx.moveTo(-28, -38);
  ctx.bezierCurveTo(-30, -73, 30, -73, 28, -40);
  ctx.closePath();
  outline(ctx, STEEL);
  ctx.beginPath();
  ctx.moveTo(-17, -47);
  ctx.quadraticCurveTo(-13, -59, 0, -61);
  ctx.strokeStyle = STEEL_LIGHT;
  ctx.lineWidth = 4;
  ctx.stroke();
  box(ctx, -33, -43, 66, 8, 4, STEEL_DARK);
}

function drawPlate(ctx, seat) {
  ctx.beginPath();
  ctx.moveTo(-22, -TORSO + 6);
  ctx.quadraticCurveTo(0, -TORSO - 5, 22, -TORSO + 6);
  ctx.quadraticCurveTo(33, -30, 22, -8);
  ctx.quadraticCurveTo(0, -2, -22, -8);
  ctx.quadraticCurveTo(-29, -30, -22, -TORSO + 6);
  ctx.closePath();
  outline(ctx, STEEL);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = TEAM[seat];
  ctx.fillRect(-9, -TORSO - 6, 20, 70);
  ctx.fillStyle = "rgb(255 255 255 / 0.4)";
  ctx.fillRect(-22, -TORSO, 5, 60);
  ctx.restore();
  // Guziki herbowe drużyny: krzyżyk albo kropka.
  if (seat === "a") {
    line(ctx, [[1, -44], [1, -24]], INK, 4);
    line(ctx, [[-6, -36], [8, -36]], INK, 4);
  } else {
    blob(ctx, 1, -34, 6.5, 6.5, BONE, 3);
  }
}

// ---------- Tułów i głowa ----------

function drawBelly(ctx) {
  ctx.beginPath();
  ctx.moveTo(-18, -TORSO + 4);
  ctx.quadraticCurveTo(0, -TORSO - 4, 18, -TORSO + 4);
  ctx.quadraticCurveTo(36, -22, 20, -4);
  ctx.quadraticCurveTo(0, 2, -20, -4);
  ctx.quadraticCurveTo(-24, -30, -18, -TORSO + 4);
  ctx.closePath();
  outline(ctx, SKIN);
  for (const [x, y] of [[4, -44], [10, -40], [6, -36], [13, -34], [1, -38]]) line(ctx, [[x, y], [x + 2, y + 4]], "#8A5A34", 1.8);
  blob(ctx, 20, -19, 1.8, 2.4, INK, 1);
}

// Gacie w serduszka: widać je zawsze trochę, a w całości dopiero bez napierśnika.
function drawPants(ctx) {
  box(ctx, -20, -12, 41, 22, 8, "#FFF4D6");
  ctx.fillStyle = "#FF4D6D";
  for (const [x, y] of [[-10, -2], [3, 2], [13, -4]]) {
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.bezierCurveTo(x - 7, y - 1, x - 3, y - 5, x, y - 1.5);
    ctx.bezierCurveTo(x + 3, y - 5, x + 7, y - 1, x, y + 4);
    ctx.fill();
  }
}

const HEADS = {
  own: (ctx, seat) => {
    blob(ctx, -20, -24, 6, 7, SKIN);
    blob(ctx, 0, -26, 25, 26, SKIN);
    if (seat === "a") {
      // Wąsy.
      ctx.beginPath();
      ctx.moveTo(12, -14);
      ctx.bezierCurveTo(20, -21, 34, -15, 33, -5);
      ctx.bezierCurveTo(26, -9, 20, -7, 13, -9);
      ctx.bezierCurveTo(6, -6, 0, -7, -8, -2);
      ctx.bezierCurveTo(-8, -13, 4, -20, 12, -14);
      outline(ctx, "#8A3A1C", 2.6);
    } else {
      // Broda.
      ctx.beginPath();
      ctx.moveTo(-23, -20);
      ctx.quadraticCurveTo(-16, -8, 6, -13);
      ctx.quadraticCurveTo(20, -15, 25, -22);
      ctx.quadraticCurveTo(28, 4, 8, 14);
      ctx.quadraticCurveTo(-20, 8, -23, -20);
      outline(ctx, "#4A3B6B", 2.6);
    }
  },
  dynia: (ctx) => {
    blob(ctx, 0, -24, 29, 24, "#FF9F2E");
    for (const w of [18, 7]) {
      ctx.beginPath();
      ctx.ellipse(0, -24, w, 23.5, 0, 0, TAU);
      outline(ctx, null, 1.8);
    }
    box(ctx, -4, -56, 9, 11, 3, "#3E7D3A");
  },
  wiadro: (ctx) => {
    shape(ctx, [[-20, -52], [21, -52], [27, -2], [-26, -2]], STEEL);
    line(ctx, [[-22, -43], [23, -43]], STEEL_DARK, 3);
    line(ctx, [[-25, -11], [26, -11]], STEEL_DARK, 3);
    ctx.beginPath();
    ctx.arc(0, -4, 24, 0.15 * Math.PI, 0.85 * Math.PI);
    outline(ctx, null, 2.6);
  },
  kapusta: (ctx) => {
    blob(ctx, 0, -25, 27, 25, "#8FD16A");
    ctx.beginPath();
    ctx.moveTo(-27, -22);
    ctx.quadraticCurveTo(-34, -48, -8, -50);
    ctx.quadraticCurveTo(-20, -36, -27, -22);
    outline(ctx, "#6DB34C", 2.6);
    line(ctx, [[-2, -4], [-8, -22], [-2, -42]], "#D8F2B8", 2.6);
    line(ctx, [[-8, -22], [-18, -30]], "#D8F2B8", 2.2);
  },
};

// mood: normal | angry | shock | dizzy | dead | smug
function drawFace(ctx, seat, kind, mood, mouth, time) {
  const eyes = [[7, -27], [20, -27]];
  if (mood === "dead") {
    for (const [x, y] of eyes) {
      line(ctx, [[x - 4, y - 4], [x + 4, y + 4]], INK, 3);
      line(ctx, [[x + 4, y - 4], [x - 4, y + 4]], INK, 3);
    }
  } else {
    for (const [x, y] of eyes) {
      const big = mood === "shock" ? 8 : 6.5;
      blob(ctx, x, y, big * 0.86, big, "#FFFFFF", 2.4);
      const spin = mood === "dizzy" ? time * 9 + x : 0;
      const px = mood === "dizzy" ? Math.cos(spin) * 3 : 1.8;
      const py = mood === "dizzy" ? Math.sin(spin) * 3 : 0;
      const r = mood === "shock" ? 1.7 : 2.7;
      blob(ctx, x + px, y + py, r, r, INK, 0.5);
    }
    if (mood === "angry") {
      line(ctx, [[0, -37], [11, -32]], INK, 4);
      line(ctx, [[27, -37], [17, -32]], INK, 4);
    } else if (mood === "smug") {
      line(ctx, [[1, -34], [12, -33]], INK, 3.4);
      line(ctx, [[15, -35], [26, -37]], INK, 3.4);
    }
  }
  if (kind === "own") blob(ctx, 16, -18.5, 6.5, 4.6, "#EFA184", 2.4);
  const my = kind === "own" ? (seat === "a" ? -4 : -6) : -11;
  if (mouth > 0.1) blob(ctx, 13, my, 6.5, 3 + mouth * 6, "#6B0F1A", 2.6);
  else if (mood === "smug") {
    ctx.beginPath();
    ctx.arc(12, my - 4, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    outline(ctx, null, 3);
  } else line(ctx, [[7, my], [18, my - 1]], INK, 3);
}

// Szyja w (0, 0).
export function drawHead(ctx, seat, kind, { helmet = false, mood = "normal", mouth = 0, time = 0 } = {}) {
  (HEADS[kind] ?? HEADS.own)(ctx, seat);
  drawFace(ctx, seat, kind, mood, mouth, time);
  if (helmet) drawHelmet(ctx, seat);
}

const SPLATS = [[-12, -46, 5], [14, -40, 6], [2, -22, 4.5], [-15, -16, 6], [18, -14, 4], [6, -52, 4], [-4, -34, 7], [12, -28, 5]];

// ---------- Cały rycerz ----------
// knight: { seat, parts, helmet, plate, cut } – cut: "upper" (zostały nogi) albo "lower" (sam tułów)
// look: { mood, mouth, soak, bloody, guard, time, headless, hold }
//   soak: ile krwi na zbroi (0–8), guard: tarcza przed wszystkim, hold: kończyna w ręce przed rzutem

export function drawKnight(ctx, knight, pose, look, hip) {
  const { seat, parts } = knight;
  const { points, angle, holder } = skeleton(parts, pose, hip);
  const upper = knight.cut !== "upper";
  const lower = knight.cut !== "lower";
  ctx.lineCap = ctx.lineJoin = "round";

  if (upper) {
    if (parts.shield) limb(ctx, ARM, parts.shield, seat, points.shield, angle.shield, UPPER);
    else stump(ctx, points.shield, 7);
  }
  if (lower) {
    if (parts.back) limb(ctx, LEG, parts.back, seat, points.back, angle.back, THIGH);
    else stump(ctx, [points.back[0], points.back[1] + 6], 8);
    if (parts.front) limb(ctx, LEG, parts.front, seat, points.front, angle.front, THIGH);
    else stump(ctx, [points.front[0], points.front[1] + 6], 8);
  }

  ctx.save();
  ctx.translate(points.hip[0], points.hip[1]);
  ctx.rotate(angle.body * RAD);
  if (lower) drawPants(ctx);
  if (upper) {
    if (knight.plate) drawPlate(ctx, seat);
    else drawBelly(ctx);
    ctx.fillStyle = BLOOD;
    ctx.globalAlpha = 0.85;
    for (const [x, y, r] of SPLATS.slice(0, Math.floor(look.soak))) {
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.8, x, 0, TAU);
      ctx.ellipse(x + 1, y + r, r * 0.35, r, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if (!upper || !lower) blob(ctx, 0, -5, 21, 7, BLOOD);
  if (!upper || !lower) blob(ctx, 0, -5, 5, 3, BONE, 2);
  ctx.restore();
  if (!upper) return;

  ctx.save();
  ctx.translate(points.neck[0], points.neck[1]);
  ctx.rotate(angle.head * RAD);
  if (look.headless) {
    blob(ctx, 0, 0, 13, 6, BLOOD);
    blob(ctx, 0, 0, 4.5, 2.4, BONE, 1.6);
  } else {
    box(ctx, -8, -8, 16, 12, 4, SKIN);
    drawHead(ctx, seat, parts.head, { helmet: knight.helmet, mood: look.mood, mouth: look.mouth, time: look.time });
  }
  ctx.restore();

  const paintShield = () => {
    if (!parts.shield || !parts.sword) return; // tarczę trzyma się tylko w dwóch rękach
    ctx.save();
    ctx.translate(points.handShield[0] + 3, points.handShield[1]);
    ctx.rotate((angle.body - pose.lean * 0.6) * RAD);
    drawShield(ctx, seat);
    ctx.restore();
  };
  const paintSword = () => {
    if (!holder) return;
    const at = holder === "sword" ? points.handSword : points.handShield;
    bone(ctx, at, angle.blade, () => (look.hold ? look.hold(ctx) : drawSword(ctx, look.bloody)));
  };

  if (!look.guard) paintShield();
  paintSword();
  if (parts.sword) limb(ctx, ARM, parts.sword, seat, points.sword, angle.sword, UPPER);
  else stump(ctx, points.sword, 7);
  // Jedyna ręka to ta dalsza: rysujemy dłoń jeszcze raz, żeby trzymała miecz, a nie wisiała za nim.
  if (holder === "shield") blob(ctx, points.handShield[0], points.handShield[1], 8, 8, parts.shield === "own" ? STEEL_DARK : SKIN);
  if (look.guard) paintShield();
}

// Odcięty kawałek w swoim środku, do lotu i leżenia na pomoście.
export function drawPiece(ctx, piece) {
  ctx.lineCap = ctx.lineJoin = "round";
  switch (piece.type) {
    case "arm":
      ctx.translate(0, -UPPER);
      limb(ctx, ARM, piece.kind, piece.seat, [0, 0], [0, 14], UPPER);
      stump(ctx, [0, -2], 7);
      break;
    case "leg":
      ctx.translate(0, -THIGH);
      limb(ctx, LEG, piece.kind, piece.seat, [0, 0], [0, -10], THIGH);
      stump(ctx, [0, -3], 8);
      break;
    case "head":
      ctx.translate(0, 26);
      blob(ctx, 0, 1, 10, 5, BLOOD);
      drawHead(ctx, piece.seat, piece.kind, { mood: piece.mood ?? "shock", mouth: piece.mouth ?? 0.6, helmet: piece.helmet });
      break;
    case "helmet":
      ctx.translate(0, 50);
      drawHelmet(ctx, piece.seat);
      break;
    case "plate":
      ctx.translate(0, 32);
      drawPlate(ctx, piece.seat);
      break;
    case "shield":
      drawShield(ctx, piece.seat);
      break;
    case "sword":
      ctx.translate(0, -34);
      drawSword(ctx, 1);
      break;
    case "plank":
      piece.paint(ctx);
      break;
  }
}

export const PIECE_RADIUS = { arm: 11, leg: 12, head: 25, helmet: 20, plate: 14, shield: 10, sword: 7, plank: 8 };
