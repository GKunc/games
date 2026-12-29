// Scena walki: zawodnicy, kamera, iskry, kurz i smugi za ciosami. Bierze stan z silnik.js i tylko go pokazuje.
//
// tick() woła się po każdym kroku symulacji, draw() przy każdej klatce ekranu. Pomiędzy krokami klocki są
// uśredniane, dlatego obraz jest płynny także na ekranach 120 Hz i w zwolnionym tempie po nokaucie.

import { createGraphics, Parts, SPRITE, color, lerp, mixVec } from "./grafika.js";
import { Figure } from "./figury.js";
import { ANIMS, phaseOf } from "./ruchy.js";
import { FIGHTER } from "./postacie.js";
import { arena } from "./areny.js";
import { gap } from "./silnik.js";

const FLOATS = 24;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const ease = (k) => k * k * (3 - 2 * k);
const rnd = (from, to) => from + Math.random() * (to - from);
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

const PAPER = color("#FFF8E0");
const YELLOW = color("#FFC93C");
const ORANGE = color("#FF8A3D");
const RED = color("#FF4B3E");
const BLUE = color("#7CC7FF");
const DUST = { rynek: "#D9A98C", hala: "#A9B878", dach: "#8C88C0", huta: "#9A8FA8", pomost: "#C09A80" };

export function createStage(canvas) {
  const graphics = createGraphics(canvas);
  if (!graphics) return null;

  let place = null;
  let figures = [];
  let before = [];       // klocki z poprzedniego kroku
  let shown = [];
  let jolt = [0, 0];     // drżenie trafionego
  let flash = [0, 0];    // błysk trafionego
  let bits = [];         // iskry, obłoki, pierścienie
  let trails = [[], []];
  let shake = 0;
  let closeup = null;    // { who, left }: zbliżenie przy furii
  let cam = null;
  let camBefore = null;
  let shift = [0, 0];
  let clock = 0;
  let ratio = 1;
  let quality = 1;       // spada na wolnych telefonach
  let pace = 16;         // średni czas klatki w ms
  let trial = null;      // { pace, left }: sprawdza, czy mniejszy obraz w ogóle przyspieszył
  let settled = false;
  let sized = "";

  // ---------- Efekty ----------

  const bit = (kind, at, size, rgb, life, extra = {}) =>
    bits.push({ kind, x: at.x, y: at.y ?? 0.05, z: at.z, size, rgb, life, max: life, vx: 0, vy: 0, vz: 0, grow: 0, alpha: 1, turn: 0, stretch: 1, drag: 1, fall: 0, ...extra });

  function puffs(at, count, size, rgb, speed = 0.03, up = 0.01) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.283 + rnd(-0.3, 0.3);
      bit(SPRITE.puff, { x: at.x + Math.cos(a) * 0.12, y: rnd(0.05, 0.16), z: at.z + Math.sin(a) * 0.12 }, size * rnd(0.7, 1.2), rgb, rnd(20, 34),
        { vx: Math.cos(a) * speed * rnd(0.6, 1.2), vz: Math.sin(a) * speed * rnd(0.6, 1.2), vy: up * rnd(0.5, 1.4), grow: size * 0.022, drag: 0.9, turn: rnd(0, 6), alpha: 0.75 });
    }
  }

  function sparks(at, count, rgb, speed) {
    for (let i = 0; i < count; i++) {
      const a = rnd(0, 6.283);
      const up = rnd(-0.3, 1);
      const v = speed * rnd(0.4, 1.2);
      bit(SPRITE.glow, at, rnd(0.03, 0.07), rgb, rnd(12, 26), { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: up * v, fall: 0.003, drag: 0.95 });
    }
  }

  function react(m, event) {
    const at = { x: event.x, y: event.y, z: event.z };
    const dust = color(DUST[place.id]);
    switch (event.type) {
      case "round":
        bits = [];
        trails = [[], []];
        before = [];
        closeup = null;
        cam = null;
        break;
      case "hit": {
        const big = event.heavy ? 1 : 0;
        const size = 0.2 + Math.min(34, event.power) * 0.011;
        bit(SPRITE.star, at, size * (event.counter ? 1.3 : 1), event.counter ? RED : event.power >= 17 ? ORANGE : YELLOW, 9 + big * 5, { turn: rnd(0, 6), grow: size * 0.03 });
        bit(SPRITE.ring, at, size * 0.7, PAPER, 11 + big * 4, { grow: size * 0.13, alpha: 0.9 });
        sparks(at, 5 + big * 9, event.counter ? RED : YELLOW, 0.05 + event.power * 0.0016);
        shake = Math.max(shake, event.power * 0.0016 + big * 0.012);
        jolt[1 - event.who] = 1;
        flash[1 - event.who] = big ? 5 : 3;
        if (event.level === "throw") puffs(at, 9, 0.22, dust, 0.05);
        break;
      }
      case "block":
        bit(SPRITE.ring, at, 0.16 + event.power * 0.006, BLUE, 12, { grow: 0.022 });
        sparks(at, 4, BLUE, 0.05);
        shake = Math.max(shake, event.power * 0.0006);
        break;
      case "armor":
        bit(SPRITE.ring, at, 0.3, RED, 14, { grow: 0.03 });
        sparks(at, 6, RED, 0.05);
        break;
      case "parry":
        bit(SPRITE.ring, at, 0.2, YELLOW, 18, { grow: 0.05 });
        bit(SPRITE.star, at, 0.3, BLUE, 12, { turn: 0.4 });
        sparks(at, 12, YELLOW, 0.07);
        shake = Math.max(shake, 0.02);
        break;
      case "break":
        bit(SPRITE.ring, at, 0.24, PAPER, 14, { grow: 0.035 });
        break;
      case "launch":
        puffs(m.f[1 - event.who], 6, 0.17, dust, 0.03, 0.02);
        break;
      case "land":
        puffs(at, event.soft ? 4 : 9, event.soft ? 0.12 : 0.2, dust, event.soft ? 0.02 : 0.045);
        if (!event.soft) shake = Math.max(shake, 0.018);
        break;
      case "wall":
        bit(SPRITE.star, at, 0.5, PAPER, 12, { turn: rnd(0, 6) });
        bit(SPRITE.ring, at, 0.4, YELLOW, 16, { grow: 0.06 });
        puffs(at, 8, 0.2, dust, 0.05);
        shake = Math.max(shake, 0.05);
        break;
      case "quake":
        bit(SPRITE.wave, { ...at, y: 0.03 }, 0.3, PAPER, 22, { grow: 0.09, alpha: 0.9 });
        bit(SPRITE.wave, { ...at, y: 0.02 }, 0.15, dust, 28, { grow: 0.07, alpha: 0.8 });
        puffs(at, 10, 0.2, dust, 0.06, 0.02);
        shake = Math.max(shake, 0.05);
        break;
      case "steam": {
        const f = m.f[event.who];
        for (let i = 0; i < 16; i++) {
          bit(SPRITE.puff, { x: f.x + f.fx * 0.3, y: 1.2 + rnd(-0.1, 0.1), z: f.z + f.fz * 0.3 }, rnd(0.08, 0.16), PAPER, rnd(22, 40),
            { vx: f.fx * rnd(0.03, 0.09) + rnd(-0.012, 0.012), vz: f.fz * rnd(0.03, 0.09) + rnd(-0.012, 0.012), vy: rnd(-0.004, 0.016), grow: 0.008, drag: 0.93, turn: rnd(0, 6), alpha: 0.85 });
        }
        break;
      }
      case "fury": {
        const f = m.f[event.who];
        const chest = { x: f.x, y: 1.15, z: f.z };
        bit(SPRITE.glow, chest, 1.5, RED, 40, { alpha: 0.7, grow: 0.01 });
        bit(SPRITE.ring, chest, 0.4, YELLOW, 30, { grow: 0.09 });
        bit(SPRITE.wave, { x: f.x, y: 0.03, z: f.z }, 0.3, RED, 34, { grow: 0.08 });
        sparks(chest, 22, ORANGE, 0.08);
        closeup = { who: event.who, left: 34 };
        break;
      }
      case "step":
        puffs(m.f[event.who], 3, 0.09, dust, 0.02);
        break;
      case "jump":
        puffs(m.f[event.who], 4, 0.11, dust, 0.02);
        break;
      default:
    }
  }

  function moveBits() {
    for (const b of bits) {
      b.life -= 1;
      b.x += b.vx;
      b.y = Math.max(0.02, b.y + b.vy);
      b.z += b.vz;
      b.vy -= b.fall;
      b.vx *= b.drag;
      b.vy *= b.drag;
      b.vz *= b.drag;
      b.size += b.grow;
    }
    bits = bits.filter((b) => b.life > 0);
  }

  function moveTrail(f, figure, list) {
    const move = f.state === "attack" ? f.move : null;
    const anim = move && ANIMS[move.anim];
    const phase = move ? phaseOf(move, f.t) : 0;
    if (anim && anim.strike !== "body" && move.level !== "parry" && phase > 0.45 && phase < 2.15) {
      const [end, root] = figure.blade(anim.strike);
      list.push({ end, root: mixVec(end, root, 0.55), rgb: move.pop || move.dmg >= 18 ? ORANGE : PAPER });
    } else if (list.length) {
      list.shift();
      if (list.length) list.shift();
    }
    while (list.length > 9) list.shift();
  }

  function strip(list) {
    const out = [];
    list.forEach(({ end, root, rgb }, i) => {
      const k = i / (list.length - 1);
      out.push(...end, ...rgb, 0.62 * k * k, ...root, ...rgb, 0.05 * k);
    });
    return out;
  }

  // ---------- Kamera ----------

  // Kamera stoi po prawej ręce pierwszego gracza, więc on zawsze jest z lewej strony ekranu.
  function wanted(m) {
    const [a, b] = m.f;
    const aspect = canvas.width / Math.max(1, canvas.height);
    const lens = clamp(0.68 / aspect, 0.36, 0.66); // połowa wysokości kadru w odległości 1 m
    const line = Math.atan2(b.z - a.z, b.x - a.x);
    const d = gap(m);
    const out = {
      angle: line,
      x: (a.x + b.x) / 2,
      z: (a.z + b.z) / 2,
      look: 1.02 + Math.max(a.y, b.y) * 0.32,
      high: 1.28,
      dist: Math.max((d / 2 + (m.f.some((f) => f.state === "down" || f.state === "air") ? 1.45 : 1.1)) / (lens * aspect), (1.36 + Math.max(a.y, b.y) * 0.34) / lens),
      fov: 2 * Math.atan(lens),
      pace: 0.13,
    };
    const near = Math.max(1.05 / lens, 0.95 / (lens * aspect)); // kadr na jednego zawodnika

    if (closeup) {
      const f = m.f[closeup.who];
      out.x = f.x + f.fx * 0.2;
      out.z = f.z + f.fz * 0.2;
      out.dist = near * 0.78;
      out.look = 1.25;
      out.high = 0.95;
      out.angle += closeup.who === 0 ? -0.5 : 0.5;
      out.pace = 0.24;
    } else if (m.phase === "intro" && !calm.matches) {
      const k = ease(clamp(m.t / (m.round === 1 ? 112 : 60), 0, 1));
      out.angle += (1 - k) * (m.round === 1 ? 1.15 : 0.4);
      out.dist *= 1 - 0.22 * (1 - k);
      out.high = lerp(0.6, out.high, k);
      out.pace = 1;
    } else if (m.phase === "ko" || m.phase === "over") {
      const hero = m.f.find((f) => f.state === "win");
      if (hero) {
        // Zwycięzca od przodu, lekko z boku.
        const face = Math.atan2(hero.fz, hero.fx);
        out.angle = face - Math.PI / 2 + (hero.side === 0 ? 0.7 : -0.7);
        out.angle += calm.matches ? 0 : Math.sin(clock * 0.35) * 0.18;
        out.x = hero.x;
        out.z = hero.z;
        out.dist = near * 1.3;
        out.look = 1.08;
        out.high = 1.0;
        out.pace = 0.06;
      } else if (!m.timeUp && m.f.some((f) => f.out)) {
        out.dist *= 0.9;
        out.look = 0.85;
        out.high = 0.8;
        out.angle += calm.matches ? 0 : 0.28;
        out.pace = 0.07;
      }
    }
    return out;
  }

  function moveCamera(m) {
    const goal = wanted(m);
    camBefore = cam ? { ...cam } : null;
    if (!cam) {
      cam = goal;
      camBefore = { ...cam };
      return;
    }
    let turn = (goal.angle - cam.angle) % (Math.PI * 2);
    if (turn > Math.PI) turn -= Math.PI * 2;
    if (turn < -Math.PI) turn += Math.PI * 2;
    cam.angle += clamp(turn * goal.pace, -0.09, 0.09);
    for (const key of ["x", "z", "look", "high", "dist"]) cam[key] += (goal[key] - cam[key]) * goal.pace;
    cam.fov = goal.fov;
    // Wejście liczy kąt samo, bez gonienia.
    if (goal.pace === 1) cam.angle = goal.angle;
  }

  function lensOf(alpha) {
    const c = {};
    let turn = cam.angle - camBefore.angle;
    if (Math.abs(turn) > 1) turn = 0;
    for (const key of ["x", "z", "look", "high", "dist", "fov"]) c[key] = lerp(camBefore[key], cam[key], alpha);
    const angle = cam.angle - turn * (1 - alpha);
    const jitter = calm.matches ? 0 : shake;
    const jx = rnd(-1, 1) * jitter;
    const jy = rnd(-1, 1) * jitter;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    return {
      eye: [c.x - sin * c.dist + cos * jx, c.high + jy, c.z + cos * c.dist + sin * jx],
      target: [c.x + cos * jx, c.look + jy, c.z + sin * jx],
      fov: c.fov,
      shift,
      hide: Math.max(3, c.dist - 1.1),
    };
  }

  // ---------- Na zewnątrz ----------

  function resize(now = 0) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    ratio = Math.min(2, window.devicePixelRatio || 1) * quality;
    const key = `${width}x${height}@${ratio}`;
    if (key === sized) return;
    sized = key;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }

  // Gdy telefon nie nadąża, obraz robi się mniej dokładny, za to płynny. Jeśli to nic nie dało (np. tryb
  // oszczędzania baterii trzyma 30 klatek na sekundę), wraca pełna ostrość.
  function adapt(frameTime) {
    pace += (Math.min(100, frameTime) - pace) * 0.04;
    if (settled) return;
    if (trial) {
      if (--trial.left > 0) return;
      if (pace > trial.pace * 0.88) {
        quality = trial.quality;
        settled = true;
      }
      trial = null;
    } else if (pace > 23) {
      if (quality <= 0.5) settled = true;
      else {
        trial = { pace, left: 90, quality };
        quality = Math.max(0.5, quality - 0.25);
      }
    }
  }

  const stage = {
    canvas,

    // Nowa walka (albo podgląd): m z createMatch, arenaId z areny.js.
    show(m, arenaId) {
      place = arena(arenaId);
      figures = m.ids.map((id, i) => new Figure(id, { flip: i === 1, alt: i === 1 && m.ids[0] === id }));
      before = [];
      shown = [new Parts(260), new Parts(260)];
      bits = [];
      trails = [[], []];
      jolt = [0, 0];
      flash = [0, 0];
      shake = 0;
      closeup = null;
      cam = null;
      figures.forEach((figure, i) => {
        figure.update(m.f[i], m, clock);
        figure.build();
      });
      moveCamera(m);
    },

    // Po każdym kroku silnika. events: zdarzenia z tego kroku.
    tick(m, events) {
      clock += 1 / 60;
      for (const event of events) react(m, event);
      if (closeup && --closeup.left <= 0) closeup = null;
      figures.forEach((figure, i) => {
        before[i] = { data: figure.parts.data.slice(0, figure.parts.count * FLOATS), count: figure.parts.count };
        figure.update(m.f[i], m, clock);
        if (!m.stop) jolt[i] = 0;
        figure.build(jolt[i] ? (m.stop % 2 ? 0.022 : -0.022) : 0);
        moveTrail(m.f[i], figure, trails[i]);
        if (flash[i]) flash[i] -= 1;
      });
      moveBits();
      shake *= 0.86;
      if (shake < 0.001) shake = 0;
      moveCamera(m);
    },

    // alpha: jaka część kroku już minęła (0–1).
    draw(alpha, frameTime) {
      if (!place || !cam) return;
      if (frameTime) adapt(frameTime);
      resize();
      const fighters = figures.map((figure, i) => {
        const now = figure.parts;
        const old = before[i];
        let parts = now;
        if (old && old.count === now.count) {
          parts = shown[i];
          if (parts.data.length < now.data.length) parts.data = new Float32Array(now.data.length);
          parts.count = now.count;
          for (let k = 0; k < now.count * FLOATS; k++) parts.data[k] = old.data[k] + (now.data[k] - old.data[k]) * alpha;
          // Rodzaj materiału to numer, nie wolno go uśredniać.
          for (let k = 17; k < now.count * FLOATS; k += FLOATS) parts.data[k] = now.data[k];
        }
        return { parts, tint: flash[i] ? [1, 0.96, 0.85, 0.16 * flash[i]] : figure.tint };
      });
      graphics.render({
        camera: lensOf(alpha),
        arena: place,
        fighters,
        sprites: bits.map((b) => ({
          x: b.x + b.vx * alpha, y: b.y + b.vy * alpha, z: b.z + b.vz * alpha, size: b.size + b.grow * alpha, rgb: b.rgb, kind: b.kind, turn: b.turn, stretch: b.stretch,
          phase: 1 - b.life / b.max, alpha: b.alpha * Math.min(1, (b.life / b.max) * 2.2),
        })),
        trails: trails.filter((list) => list.length > 2).map(strip),
        time: clock,
        ratio,
      });
    },

    // Przesunięcie kadru w górę, gdy dół ekranu zasłaniają przyciski.
    setShift(x, y) {
      shift = [x, y];
    },

    // Portret zawodnika jako obrazek, na tle jego areny.
    portrait(id, alt = false, size = 200) {
      const figure = new Figure(id, { alt });
      figure.mood = "fight";
      for (let i = 0; i < 40; i++) figure.place(0, 0, 0, 0.82, 0.57);
      const [x, y, z] = figure.bones.headAt;
      const k = FIGHTER[id].size;
      return picture(size, size, FIGHTER[id].arena, [{ parts: figure.build(), tint: [0, 0, 0, 0] }], {
        eye: [x + 0.25, y + 0.02, z + 1.6 * k], target: [x + 0.01, y - 0.05 * k, z], fov: 0.52, hide: 1,
      });
    },

    postcard(id) {
      const [angle, up] = { rynek: [0.9, 2.1], hala: [-2.7, 1.9], dach: [0.35, 2.1], huta: [0.62, 2], pomost: [0.2, 1.7] }[id] ?? [0, 2];
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      return picture(320, 180, id, [], { eye: [-sin * 7, up, cos * 7], target: [sin * 6, up + 0.6, -cos * 6], fov: 0.85, hide: 3 });
    },
  };

  // Rysuje jeden obrazek na tym samym płótnie. Ekran nie zdąży go pokazać, bo zaraz przychodzi zwykła klatka.
  function picture(width, height, arenaId, fighters, camera) {
    const { width: w, height: h } = canvas;
    canvas.width = width;
    canvas.height = height;
    graphics.render({ camera, arena: arena(arenaId), fighters, time: 2, ratio: 1 });
    const url = canvas.toDataURL("image/jpeg", 0.86);
    canvas.width = w;
    canvas.height = h;
    return url;
  }

  return stage;
}
