// Płótno: malowanie zapisanych kresek, odtwarzanie rysunku i samo rysowanie palcem.

import { COLORS, ERASER, PAPER, SIZE, WIDTHS, countPoints, simplify } from "./rysunek.js";

const PIXELS = 1000; // płótno ma stały rozmiar, a do ekranu dopasowuje je CSS
const SCALE = PIXELS / SIZE;
const REPLAY_TIME = 2600;

function strokeLine(ctx, { color, width, points }, count = points.length) {
  const paint = COLORS[color]?.hex ?? PAPER;
  const [first] = points;
  if (count <= 1 || points.length === 1) {
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.arc(first[0], first[1], WIDTHS[width] / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.strokeStyle = paint;
  ctx.lineWidth = WIDTHS[width];
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  // Łuki przez środki odcinków wygładzają kreskę, z której odrzuciliśmy zbędne punkty.
  for (let i = 1; i < count - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  ctx.lineTo(...points[count - 1]);
  ctx.stroke();
}

// Maluje rysunek od nowa, limit: tylko tyle pierwszych punktów (do odtwarzania).
export function paint(canvas, strokes, limit = Infinity) {
  if (canvas.width !== PIXELS) canvas.width = canvas.height = PIXELS;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.fillStyle = PAPER;
  ctx.fillRect(-1, -1, SIZE + 2, SIZE + 2);
  let left = limit;
  for (const stroke of strokes) {
    if (left <= 0) return;
    strokeLine(ctx, stroke, Math.min(left, stroke.points.length));
    left -= stroke.points.length;
  }
}

// Rysunek powstaje na oczach wszystkich, w tej samej kolejności, w jakiej był rysowany.
export function replay(canvas, strokes) {
  const total = countPoints(strokes);
  if (total < 3 || matchMedia("(prefers-reduced-motion: reduce)").matches) return paint(canvas, strokes);
  paint(canvas, []);
  const started = performance.now();
  requestAnimationFrame(function frame(now) {
    if (!canvas.isConnected) return;
    const part = Math.min(1, (now - started) / REPLAY_TIME);
    paint(canvas, strokes, part < 1 ? Math.max(1, Math.floor(total * part)) : Infinity);
    if (part < 1) requestAnimationFrame(frame);
  });
}

// Rysowanie jednym palcem, rysikiem albo myszą. onChange dostaje kreski po każdej skończonej.
export function createPad(canvas, { strokes, onChange }) {
  let list = strokes;
  let current = null; // { color, width, points }
  let pointer = null;
  const tool = { color: 0, width: 0 };
  paint(canvas, list);

  const spot = (event) => {
    const box = canvas.getBoundingClientRect();
    const place = (value, from, length) => Math.min(SIZE, Math.max(0, Math.round(((value - from) / length) * SIZE)));
    return [place(event.clientX, box.left, box.width), place(event.clientY, box.top, box.height)];
  };
  function add(event) {
    const point = spot(event);
    const last = current.points[current.points.length - 1];
    if (last && last[0] === point[0] && last[1] === point[1]) return;
    current.points.push(point);
    // Na żywo wystarczy ostatni odcinek, a wygładzona całość pojawia się po podniesieniu palca.
    const ctx = canvas.getContext("2d");
    strokeLine(ctx, { ...current, points: current.points.slice(-2) });
  }
  function finish() {
    if (!current) return;
    list = [...list, { ...current, points: simplify(current.points) }];
    current = pointer = null;
    paint(canvas, list);
    onChange(list);
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button > 0 || pointer !== null) return;
    event.preventDefault();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    current = { ...tool, points: [] };
    add(event);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== pointer) return;
    const moves = event.getCoalescedEvents?.() ?? [];
    for (const move of moves.length ? moves : [event]) add(move);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, (event) => event.pointerId === pointer && finish());

  return {
    use({ color = tool.color, width = tool.width }) {
      Object.assign(tool, { color, width });
    },
    get tool() {
      return { ...tool, erasing: tool.color === ERASER };
    },
    undo() {
      if (current || !list.length) return;
      list = list.slice(0, -1);
      paint(canvas, list);
      onChange(list);
    },
    // Czas minął w połowie kreski: ona też się liczy.
    finish,
  };
}
