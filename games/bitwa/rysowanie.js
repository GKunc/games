// Obraz Bitwy na płótnie: niebo, teren, żuki, pociski i efekty. Niczego w grze nie zmienia.

import { W, H, R, TPS, PLANK, START_WATER, CUT, SLUMP, activeBug, knifeTarget, solid } from "./silnik.js";
import { generateTerrain } from "./mapy.js";
import { themeOf } from "./motywy.js";
import { iconImage } from "./ikony.js";

export const TEAM_COLOR = { a: "#FF8A5B", b: "#3DD6A3" };
const INK = "#120F3D";
const BLOOD = ["#C1121F", "#8E0B17", "#E0202E"];
const FLESH = "#7A0612";
const BONE = "#FFF4D6";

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

export function createTerrain(mask, seed, map) {
  const { ground } = themeOf(map);
  const { top, rock, depth, edge, scorch, stone, look } = ground;
  const rooms = ground.inside ? new Uint8Array(W * H) : null; // wnętrza domów z tylną ścianą
  const original = generateTerrain(seed, map, rooms);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const air = (m, x, y) => x >= 0 && x < W && y >= 0 && y < H && !m[y * W + x];
  const shade = ([r, g, b], k) => [r + k, g + k, b + k];

  function color(x, y) {
    const grain = noise(x, y) * 14 - 7;
    // Postawiona kładka: deski.
    if (!original[y * W + x]) {
      if (air(mask, x, y - 2) || air(mask, x, y + 2) || air(mask, x - 2, y) || air(mask, x + 2, y)) return [70, 40, 34];
      return shade([206, 148, 84], (x % 15 < 2 ? -46 : 0) + grain);
    }
    // Trawa (śnieg, piasek) jest tylko na pierwotnej powierzchni.
    const blade = look === "brick" ? 5 : 6 + Math.floor(noise(x >> 1, 1) * 5);
    if (air(original, x, y - blade)) {
      if (air(mask, x, y - 2)) return top[0];
      if (air(mask, x, y - 5)) return top[1];
      return top[2];
    }
    if (air(mask, x, y - 2) || air(mask, x - 2, y) || air(mask, x + 2, y) || air(mask, x, y + 2)) return edge;
    // Osmalony brzeg krateru.
    if (look !== "brick" && (air(mask, x, y - 6) || air(mask, x - 6, y) || air(mask, x + 6, y) || air(mask, x, y + 6))) return shade(scorch, grain);
    const deep = Math.min(1, Math.max(0, (y - 240) / 520));
    const shadow = air(original, x, y - REACH) ? -22 : 0;
    const body = [rock[0] - deep * depth[0], rock[1] - deep * depth[1], rock[2] - deep * depth[2]];
    if (look === "brick") {
      // Mur w kamienicach, a pod ulicą bruk na ziemi.
      if (y > 640) return shade([112, 92, 104], (noise(x >> 3, y >> 3) * 26 - 13) + grain - deep * 20);
      const row = Math.floor(y / 7);
      const joint = y % 7 === 0 || (x + (row % 2) * 7) % 14 === 0;
      return shade(body, joint ? 34 : noise(Math.floor((x + (row % 2) * 7) / 14), row) * 30 - 15 + grain / 2);
    }
    if (look === "ice") {
      const crack = Math.abs(((x + y * 0.6 + Math.sin(y / 31) * 16) % 92) - 46) < 1.2 || Math.abs(((x * 0.7 - y + Math.sin(x / 27) * 12 + 9000) % 118) - 59) < 1;
      return shade(body, (crack ? 44 : 0) + shadow / 2 + grain / 2);
    }
    const wave = Math.sin(x / 57) * 9 + Math.sin(x / 23 + 2) * 4;
    const band = (((y + wave) % 58) + 58) % 58;
    const stripe = band < 9 ? -18 : band < 13 ? 10 : 0;
    const spot = pebble(x, y);
    if (spot) {
      const tone = spot === 2 ? 40 : spot === -1 ? -34 : 8;
      return [stone[0] + tone - deep * 40, stone[1] + tone - deep * 40, stone[2] + tone - deep * 30];
    }
    return shade(body, stripe + shadow + grain);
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
        const i = ((y - y0) * (x1 - x0) + (x - x0)) * 4;
        if (!mask[y * W + x]) {
          if (rooms?.[y * W + x]) data.set([...shade(ground.inside, x % 12 < 6 ? 5 : -3), 255], i);
          continue;
        }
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
    // Kropla krwi: zostawia ślad i zwraca true, jeśli trafiła w ziemię.
    splat(x, y, r) {
      if (!solid(mask, x, y)) return false;
      stain(x, y, r, r);
      return true;
    },
    // Kałuża z zaciekami w miejscu, w którym (x, y) leży na powierzchni.
    pool([x, y, r]) {
      stain(x, y, r * 1.5, r * 0.45);
      for (let i = 0; i < 5; i++) {
        const side = (noise(Math.round(x) + i, 11) * 2 - 1) * r * 1.2;
        stain(x + side, y + r * 0.3, 1.3, r * (0.4 + noise(Math.round(x) + i, 23) * 0.8));
      }
    },
  };

  // Barwi tylko to, co już jest na płótnie, więc krew nie zawisa w powietrzu.
  function stain(x, y, rx, ry) {
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    oval(ctx, x, y, rx, ry, "rgb(142 11 23 / 0.8)", false);
    ctx.restore();
  }
}

// Miniatura mapy do wyboru (adres obrazka).
const previews = {};
export function mapPreview(map) {
  if (previews[map]) return previews[map];
  const theme = themeOf(map);
  const rooms = new Uint8Array(W * H);
  const mask = generateTerrain(7, map, rooms);
  const [width, height] = [240, 120];
  const zoom = W / width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  drawSky(ctx, width, height, theme);
  if (theme.disc) oval(ctx, theme.disc.x / zoom, theme.disc.y / zoom, theme.disc.r / zoom + 1, theme.disc.r / zoom + 1, theme.disc.color, false);
  const cover = (x, y) => y >= 0 && mask[Math.min(H - 1, y) * W + x];
  for (let py = 0; py < height; py++) {
    for (let px = 0; px < width; px++) {
      const x = Math.floor((px + 0.5) * zoom);
      const y = Math.floor((py + 0.6) * zoom);
      const { top, rock, depth, inside } = theme.ground;
      if (!cover(x, y)) {
        if (!rooms[y * W + x]) continue;
        ctx.fillStyle = `rgb(${inside.join(" ")})`;
        ctx.fillRect(px, py, 1, 1);
        continue;
      }
      const deep = Math.min(1, Math.max(0, (y - 240) / 520));
      const [r, g, b] = !cover(x, y - 7) && y > 7 ? top[0] : !cover(x, y - 14) && y > 14 ? top[1] : rock.map((v, i) => v - deep * depth[i]);
      ctx.fillStyle = `rgb(${r} ${g} ${b})`;
      ctx.fillRect(px, py, 1, 1);
    }
  }
  ctx.fillStyle = theme.water.back[0];
  ctx.fillRect(0, START_WATER / zoom - 2, width, height);
  return (previews[map] = canvas.toDataURL());
}

// ---------- Efekty ----------

export function createEffects() {
  return { particles: [], smoke: [], texts: [], rings: [], beams: [], blood: [], lens: [], flash: 0, shake: 0 };
}

export function addEffect(effects, fx, map) {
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
    spray(fx.x, fx.y, 18, themeOf(map).water.splash, 5);
  } else if (fx.type === "poof") {
    spray(fx.x, fx.y, 22, fx.color ?? ["#B79CFF", "#F2F4FF"], 4);
  } else if (fx.type === "dig") {
    spray(fx.x, fx.y, 4, ["#96624a", "#C79A78"], 4);
  } else if (fx.type === "build") {
    spray(fx.x, fx.y, 12, ["#E0A452", "#FFF4D6"], 4);
  } else if (fx.type === "punch") {
    spray(fx.x, fx.y, 10, "#FFF4D6", 4);
  } else if (fx.type === "text") {
    effects.texts.push({ x: fx.x, y: fx.y, text: fx.text, color: TEAM_COLOR[fx.team], life: 90 });
  } else if (fx.type === "beam") {
    effects.beams.push({ ...fx, life: 10 });
  } else if (fx.type === "blood") {
    // Im więcej kropel, tym szerszy rozprysk.
    const spread = 1 + fx.n / 22;
    for (let i = 0; i < fx.n; i++) {
      effects.blood.push({
        x: fx.x,
        y: fx.y,
        vx: fx.vx + (Math.random() - 0.5) * spread,
        vy: fx.vy * (0.6 + Math.random() * 0.5) + (Math.random() - 0.5) * spread,
        size: 0.7 + Math.random() * 1.5,
        color: BLOOD[i % BLOOD.length],
        life: 200,
      });
    }
  } else if (fx.type === "gore") {
    effects.flash = 1;
    effects.shake = Math.max(effects.shake, 7);
    // Krew na „obiektywie”: położenie w ułamkach ekranu, dalej od środka, żeby nie zasłonić sceny.
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 + Math.random() * 0.4;
      const far = 0.3 + Math.random() * 0.2;
      effects.lens.push({ x: 0.5 + Math.cos(a) * far, y: 0.46 + Math.sin(a) * far, r: 0.012 + Math.random() * 0.032, drip: 0.03 + Math.random() * 0.16, turn: Math.random() * 6, age: -Math.floor(Math.random() * 6) });
    }
  }
}

const LENS_LIFE = 170;

// terrain: krople krwi zostawiają na nim plamy.
export function stepEffects(effects, terrain) {
  for (const drop of effects.blood) {
    drop.x += drop.vx;
    drop.y += drop.vy;
    drop.vy += 0.15;
    drop.life -= 1;
    if (terrain.splat(drop.x, drop.y, drop.size * 1.1)) drop.life = 0;
  }
  effects.blood = effects.blood.filter((d) => d.life > 0);
  for (const spot of effects.lens) spot.age += 1;
  effects.lens = effects.lens.filter((l) => l.age < LENS_LIFE);
  effects.flash = effects.flash > 0.02 ? effects.flash * 0.8 : 0;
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

function drawLegs(ctx, wiggle) {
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

function drawShell(ctx, team) {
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
function drawHead(ctx, team, face) {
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
function drawCorpse(ctx, bug) {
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
function drawSevered(ctx, bug) {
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
function drawKnife(ctx, bloody) {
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
function drawCut(ctx, turn, time) {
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
function drawCutHere(ctx, bug, time) {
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

// Krew spływająca po ekranie, w układzie ekranu.
function drawLens(ctx, effects, width, height) {
  if (effects.flash) {
    ctx.fillStyle = `rgb(193 18 31 / ${effects.flash * 0.35})`;
    ctx.fillRect(0, 0, width, height);
  }
  const size = Math.min(width, height);
  for (const spot of effects.lens) {
    if (spot.age < 0) continue;
    const r = spot.r * size * Math.min(1, 0.4 + spot.age / 5);
    const x = spot.x * width;
    const y = spot.y * height;
    const run = spot.drip * size * (1 - Math.exp(-spot.age / 70));
    ctx.globalAlpha = 0.86 * Math.min(1, (LENS_LIFE - spot.age) / 35);
    ctx.fillStyle = BLOOD[1];
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const wave = r * (1 + 0.24 * Math.sin(a * 3 + spot.turn) + 0.16 * Math.sin(a * 7 + spot.turn * 2));
      ctx.lineTo(x + Math.cos(a) * wave, y + Math.sin(a) * wave);
    }
    for (let i = 0; i < 4; i++) {
      const a = spot.turn + i * 1.7;
      const far = r * (1.5 + (i % 3) * 0.35);
      ctx.moveTo(x + Math.cos(a) * far + r * 0.2, y + Math.sin(a) * far);
      ctx.arc(x + Math.cos(a) * far, y + Math.sin(a) * far, r * (0.1 + (i % 2) * 0.1), 0, Math.PI * 2);
    }
    ctx.roundRect(x - r * 0.16, y, r * 0.32, run + r * 0.6, r * 0.16);
    ctx.moveTo(x + r * 0.24, y + run + r * 0.6);
    ctx.arc(x, y + run + r * 0.6, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Broń w łapkach aktywnego żuka, obrócona jak celownik.
function drawHeld(ctx, turn) {
  const bug = activeBug(turn);
  const id = turn.weapon;
  if (turn.phase !== "aim" || turn.rope || turn.jetOn || bug.moving || id === "pas" || id === "plecak") return;
  if (id === "noz") {
    ctx.save();
    ctx.translate(bug.x + bug.facing * 11, bug.y + 2);
    ctx.scale(bug.facing * 0.85, 0.85);
    ctx.rotate(-1);
    drawKnife(ctx, 0);
    ctx.restore();
    return;
  }
  const image = iconImage(id);
  if (!image.complete) return;
  const aimed = ["rakieta", "srutowka", "palnik", "karabin", "packa", "wiertlo", "szerszen"].includes(id);
  const size = aimed ? 19 : 14;
  ctx.save();
  ctx.translate(bug.x + bug.facing * (aimed ? 8 : 11), bug.y + 3);
  ctx.scale(bug.facing, 1);
  if (aimed) ctx.rotate((-turn.aim * Math.PI) / 180);
  ctx.drawImage(image, aimed ? -size * 0.3 : -size / 2, -size / 2, size, size);
  ctx.restore();
}

// ---------- Scena ----------

function drawSky(ctx, width, height, theme) {
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  for (const [i, stop] of [0, 0.45, 0.75, 1].entries()) sky.addColorStop(stop, theme.sky[i]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
}

// Sylwetka horyzontu: wysokość w punkcie x (ujemna w górę), osobna dla każdego rodzaju krajobrazu.
const RIDGES = {
  hills: (x, k) => Math.sin(x / 190 + k * 9) + Math.sin(x / 67 + k * 4) * 0.3,
  moon: (x, k) => Math.sin(x / 240 + k * 9) * 0.6 + Math.abs(Math.sin(x / 90 + k * 5)) * 0.35,
  peaks: (x, k) => Math.abs((((x + k * 700) / 170) % 2 + 2) % 2 - 1) * 1.7 - 1 + Math.abs((((x + k * 300) / 53) % 2 + 2) % 2 - 1) * 0.35,
  mesas: (x, k) => Math.max(-0.75, Math.min(0.8, Math.sin(x / 130 + k * 9) * 3 + Math.sin(x / 47) * 0.6)),
  city: (x, k) => noise(Math.floor(x / 60), Math.round(k * 100)) * 1.9 - 1.2,
  cave: (x, k) => Math.sin(x / 150 + k * 9) * 0.5 - Math.max(0, Math.sin(x / 37 + k * 20)) ** 6 * 1.2,
};

// Słońce, gwiazdy i dwa pasma na horyzoncie. Dalsze plany przesuwają się wolniej niż teren.
function drawBackdrop(ctx, camera, time, theme) {
  const far = (depth) => [(camera.x - W / 2) * depth, (camera.y - H / 2) * depth];
  ctx.save();
  ctx.translate(...far(0.85));
  if (theme.stars) {
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgb(255 244 214 / ${0.25 + 0.25 * Math.sin(time / 700 + i)})`;
      ctx.fillRect((i * 271) % (W + 200) - 100, (i * 131) % 260 - 60, 2, 2);
    }
  }
  if (theme.disc) {
    const { x, y, r, color, glow, land } = theme.disc;
    const light = ctx.createRadialGradient(x, y, r * 0.7, x, y, r * 4.3);
    light.addColorStop(0, `rgb(${glow} / 0.55)`);
    light.addColorStop(1, `rgb(${glow} / 0)`);
    ctx.fillStyle = light;
    ctx.fillRect(x - r * 4.3, y - r * 4.3, r * 8.6, r * 8.6);
    oval(ctx, x, y, r, r, color, false);
    if (land) {
      // Ziemia widziana z Księżyca.
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      oval(ctx, x - r * 0.35, y - r * 0.3, r * 0.45, r * 0.32, land, false);
      oval(ctx, x + r * 0.4, y + r * 0.35, r * 0.38, r * 0.5, land, false);
      oval(ctx, x - r * 0.15, y - r * 0.95, r * 0.6, r * 0.2, "#F2F4FF", false);
      ctx.restore();
    }
  }
  ctx.restore();

  const ridge = RIDGES[theme.ridge];
  const block = theme.ridge === "city";
  for (const [i, [depth, base, amp]] of [[0.6, 520, 90], [0.35, 610, 60]].entries()) {
    const step = block ? 60 : theme.ridge === "peaks" || theme.ridge === "cave" ? 10 : 30;
    ctx.save();
    ctx.translate(...far(depth));
    ctx.fillStyle = theme.hills[i];
    ctx.beginPath();
    ctx.moveTo(-900, H + 900);
    for (let x = -900; x <= W + 900; x += step) {
      const y = base + ridge(x, depth) * amp * (block ? 1.7 : 1);
      ctx.lineTo(x, y);
      if (block) ctx.lineTo(x + step, y);
    }
    ctx.lineTo(W + 900, H + 900);
    ctx.fill();
    if (theme.ridge === "cave") {
      ctx.beginPath();
      ctx.moveTo(-900, -900);
      for (let x = -900; x <= W + 900; x += step) ctx.lineTo(x, 250 - i * 90 - ridge(x + 500, depth) * amp);
      ctx.lineTo(W + 900, -900);
      ctx.fill();
    }
    if (theme.lights) {
      ctx.fillStyle = theme.lights;
      ctx.beginPath();
      for (let x = -900; x <= W + 900; x += step) {
        const y = base + ridge(x, depth) * amp * 1.7;
        for (let n = 0; n < 24; n++) {
          if (noise(x + n * 13, i * 7 + 3) < 0.3) ctx.rect(x + 10 + (n % 3) * 16, y + 14 + Math.floor(n / 3) * 20, 7, 9);
        }
      }
      ctx.fill();
    }
    ctx.restore();
  }
}

// Iskry unoszące się nad lawą.
function drawEmbers(ctx, level, time) {
  for (let i = 0; i < 46; i++) {
    const age = (time / (26 + (i % 7) * 5) + i * 137) % 420;
    ctx.fillStyle = `rgb(255 ${150 + (i % 4) * 26} 70 / ${0.75 * (1 - age / 420)})`;
    ctx.fillRect(((i * 379) % W) + Math.sin(time / 600 + i) * 14, level - age, 3, 3);
  }
}

function drawClouds(ctx, time, wind, tint) {
  for (let i = 0; i < 9; i++) {
    const x = ((((i * 337 + time * wind * 0.004) % (W + 400)) + W + 400) % (W + 400)) - 200;
    const y = 30 + ((i * 97) % 190);
    const k = 0.7 + (i % 3) * 0.25;
    ctx.fillStyle = `rgb(${tint} / ${0.12 + (i % 3) * 0.06})`;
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
  ctx.strokeStyle = foam;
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
  } else if (p.kind === "drill") {
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = "#FFC93C";
    ctx.fillRect(-9, -4, 8, 8);
    ctx.strokeRect(-9, -4, 8, 8);
    ctx.fillStyle = "#B9BDD1";
    ctx.beginPath();
    ctx.moveTo(-1, -5);
    ctx.lineTo(10, 0);
    ctx.lineTo(-1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const twist = (time / 30) % 4;
    ctx.beginPath();
    ctx.moveTo(1 + twist, -3.5);
    ctx.lineTo(-1 + twist, 3.5);
    ctx.stroke();
  } else if (p.kind === "hornet") {
    ctx.scale(p.vx < 0 ? -1 : 1, 1);
    ctx.rotate(Math.atan2(p.vy, Math.abs(p.vx)));
    const flap = Math.sin(time / 12) * 4;
    ctx.lineWidth = 1;
    oval(ctx, -1, -7 - flap / 2, 4, 5, "rgb(242 244 255 / 0.75)");
    ctx.lineWidth = 1.5;
    oval(ctx, -2, 0, 9, 5, "#FFC93C");
    ctx.fillStyle = INK;
    ctx.fillRect(-6, -4, 2.5, 8);
    ctx.fillRect(-1, -5, 2.5, 10);
    oval(ctx, 7, -1, 4, 4, "#FF8A5B");
    oval(ctx, 8.4, -1.8, 1.2, 1.4, INK, false);
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.lineTo(-15, 0);
    ctx.stroke();
  } else if (p.kind === "ant") {
    ctx.scale(p.dir, 1);
    const run = Math.sin(time / 28) * 2.5;
    ctx.beginPath();
    for (const x of [-4, 0, 4]) {
      ctx.moveTo(x, 1);
      ctx.lineTo(x + (x ? run : -run), 5);
    }
    ctx.stroke();
    ctx.lineWidth = 1;
    oval(ctx, -5, -1, 4, 3.2, "#C23B3B");
    oval(ctx, 0, -0.5, 2.6, 2.4, "#C23B3B");
    oval(ctx, 5, -2, 3, 2.8, "#C23B3B");
    oval(ctx, 6, -2.6, 0.9, 1, "#fff", false);
    ctx.fillStyle = "#FF4D6D";
    ctx.fillRect(-7, -9, 8, 5);
    ctx.strokeRect(-7, -9, 8, 5);
    oval(ctx, 2.5, -9 - Math.random(), 1.6, 1.6, "#FFC93C", false);
  } else if (p.kind === "meteor") {
    ctx.rotate(Math.atan2(p.vy, p.vx));
    for (let i = 5; i > 0; i--) oval(ctx, -i * 13, Math.sin(time / 40 + i) * 4, 19 - i * 2.4, 15 - i * 2, `rgb(255 ${220 - i * 32} 60 / ${0.7 - i * 0.1})`, false);
    oval(ctx, 0, 0, 20, 19, "#7A5566");
    oval(ctx, 6, -6, 5, 4, "#5A3C4E", false);
    oval(ctx, -5, 5, 4, 3.4, "#5A3C4E", false);
    oval(ctx, 8, 7, 3, 2.6, "#5A3C4E", false);
  } else if (p.kind === "flame") {
    const flicker = 0.75 + Math.sin(time / 55 + p.x) * 0.25;
    const size = Math.min(1, (p.life - p.age) / 40) * flicker;
    oval(ctx, 0, -4 * size, 4.5 * size, 8 * size, "rgb(255 106 60 / 0.85)", false);
    oval(ctx, 0, -2.5 * size, 2.6 * size, 5 * size, "#FFD95C", false);
  } else if (p.kind === "bottle") {
    ctx.rotate(time / 110);
    ctx.fillStyle = "#5FBF8A";
    ctx.beginPath();
    ctx.roundRect(-3.5, -2, 7, 10, 2);
    ctx.rect(-1.5, -7, 3, 5);
    ctx.fill();
    ctx.stroke();
    oval(ctx, 0, -9, 2.5 + Math.random(), 3.5, "#FFC93C", false);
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

function drawMine(ctx, mine, time) {
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = INK;
  oval(ctx, mine.x, mine.y + 2, 7, 4, "#5B6183");
  oval(ctx, mine.x, mine.y - 0.5, 4, 2.6, "#8E93B5");
  // Lampka: rzadko mruga, gdy mina czeka, i szybko, gdy zaraz wybuchnie.
  const lit = mine.fuse ? time % 160 < 80 : !mine.fresh && time % 1500 < 180;
  oval(ctx, mine.x, mine.y - 3, 1.8, 1.8, lit ? "#FF4D6D" : "#4A2335");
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

// Kod DISCO: kolorowe snopy światła i lustrzana kula, w układzie ekranu.
const DISCO = ["#FF4D6D", "#FFC93C", "#3DD6A3", "#5B9BFF", "#B79CFF"];

function drawDisco(ctx, width, height, time) {
  const [x, y] = [width / 2, 78];
  // Przygaszona sala, żeby światła było widać także na jasnym niebie.
  ctx.fillStyle = "rgb(18 15 61 / 0.38)";
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  DISCO.forEach((color, i) => {
    const a = Math.PI / 2 + Math.sin(time / 900 + i * 1.3) * 1.15;
    const far = height * 1.6;
    ctx.globalAlpha = 0.38 + 0.16 * Math.sin(time / 180 + i * 2);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - 0.11) * far, y + Math.sin(a - 0.11) * far);
    ctx.lineTo(x + Math.cos(a + 0.11) * far, y + Math.sin(a + 0.11) * far);
    ctx.fill();
  });
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, y - 16);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 16, 0, Math.PI * 2);
  ctx.fillStyle = "#B9BDD1";
  ctx.fill();
  ctx.stroke();
  ctx.clip();
  for (let row = -2; row < 2; row++) {
    for (let col = -3; col < 4; col++) {
      const glint = Math.sin(time / 130 + row * 2.1 + col * 3.7);
      ctx.fillStyle = glint > 0.75 ? "#FFFFFF" : DISCO[(row + col * 2 + 20 + Math.floor(time / 400)) % DISCO.length];
      ctx.globalAlpha = glint > 0.75 ? 1 : 0.45;
      ctx.fillRect(x + col * 8 - ((time / 45) % 8) + 0.5, y + row * 8 + 0.5, 7, 7);
    }
  }
  ctx.restore();
}

// view: { turn, terrain, effects, camera: { x, y, scale }, width, height, time, aiming }
export function draw(ctx, view) {
  const { turn, terrain, effects, camera, width, height, time, aiming } = view;
  const s = turn.s;
  const theme = themeOf(s.map);
  const disco = s.codes.includes("disco");
  const ratio = ctx.canvas.width / width;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawSky(ctx, width, height, theme);
  const shake = effects.shake;
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x + (Math.random() - 0.5) * shake, -camera.y + (Math.random() - 0.5) * shake);

  drawBackdrop(ctx, camera, time, theme);
  if (theme.clouds) drawClouds(ctx, time, s.wind, theme.clouds);
  drawWater(ctx, s.water, time, -8, theme.water.back);
  ctx.drawImage(terrain.canvas, 0, 0);

  for (const mine of s.mines) drawMine(ctx, mine, time);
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

  // Podczas cięcia obu żuki rysuje drawCut.
  const killer = turn.cut && activeBug(turn);
  const prey = turn.cut && s.bugs[turn.cut.victim];
  for (const bug of s.bugs) {
    if (bug.drowned || bug === killer || (bug === prey && !bug.beheaded)) continue;
    if (bug.beheaded) {
      drawCorpse(ctx, bug);
      continue;
    }
    const active = bug.id === s.activeId && turn.phase !== "done" && !s.winner;
    // W rytm dyskoteki podskakują i obracają się wszyscy poza tym, kto celuje.
    const dancing = disco && !active && !bug.dead && !bug.moving;
    const hop = dancing ? Math.abs(Math.sin(time / 170 + bug.id)) * 6 : 0;
    const facing = dancing ? (Math.sin(time / 340 + bug.id) > 0 ? 1 : -1) : bug.facing;
    drawBug(ctx, bug.x, bug.y - hop, bug.team, facing, { dead: bug.dead, step: active ? bug.x * 2 : 0, time, hurt: bug.moving && !active, bloody: bug.bloody });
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

  if (turn.cut) drawCut(ctx, turn, time);
  for (const bug of s.bugs) if (bug.head) drawSevered(ctx, bug);
  if (turn.weapon === "noz" && turn.phase === "aim" && !turn.cut) {
    const near = knifeTarget(turn);
    if (near) drawCutHere(ctx, near, time);
  }

  if (aiming) drawAim(ctx, turn);

  if (turn.target && turn.weapon === "kladka") {
    // Podgląd kładki: tak stanie po „Ognia”.
    const [x, y] = turn.target;
    const a = (turn.aim * Math.PI) / 180;
    const dx = Math.cos(a) * activeBug(turn).facing * PLANK;
    const dy = -Math.sin(a) * PLANK;
    ctx.lineCap = "round";
    for (const [color, thick] of [[INK, 14], ["#E0A452", 10]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thick;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    }
    ctx.lineCap = "butt";
    ctx.globalAlpha = 1;
  } else if (turn.target) {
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
  // Krople ciągną się za ruchem.
  ctx.lineCap = "round";
  for (const drop of effects.blood) {
    ctx.strokeStyle = drop.color;
    ctx.lineWidth = drop.size * 1.5;
    ctx.beginPath();
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - drop.vx * 1.3, drop.y - drop.vy * 1.3);
    ctx.stroke();
  }
  ctx.lineCap = "butt";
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
  drawWater(ctx, s.water, time, 2, theme.water.front, theme.water.foam);
  if (theme.embers) drawEmbers(ctx, s.water, time);
  for (const t of effects.texts) label(ctx, t.x, t.y, t.text, t.color, 15);
  if (disco) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawDisco(ctx, width, height, time);
  }
  if (effects.lens.length || effects.flash) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawLens(ctx, effects, width, height);
  }
}
