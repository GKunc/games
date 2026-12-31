// Rysunek jako kreski, a nie obrazek: { color, width, points: [[x, y], …] } na siatce 0–SIZE. Bez ekranu.
//
// W schowku pokoju leży jako tekst: kreski rozdzielone kropką, a każda to kolor, grubość i punkty,
// po dwa znaki (system trzydziestkowy szósty) na współrzędną. Rysunek ma zwykle kilka tysięcy znaków.

export const SIZE = 999;
export const COLORS = [
  { name: "czarny", hex: "#17142E" },
  { name: "czerwony", hex: "#E03131" },
  { name: "pomarańczowy", hex: "#F58A07" },
  { name: "żółty", hex: "#FFD43B" },
  { name: "zielony", hex: "#2F9E44" },
  { name: "niebieski", hex: "#1C7ED6" },
  { name: "fioletowy", hex: "#9C36B5" },
  { name: "brązowy", hex: "#8A4B21" },
];
export const PAPER = "#FFFFFF";
export const ERASER = COLORS.length; // gumka to po prostu gruba kreska w kolorze kartki
export const WIDTHS = [8, 28, 70];   // cienka, gruba, gumka

export const MAX_TEXT = 55_000;      // serwer przyjmuje wpisy do 60 tys. znaków
const TOLERANCE = 1.6;               // o tyle uproszczona linia może odbiec od narysowanej

const inside = (n) => Math.min(SIZE, Math.max(0, Math.round(n)));

// Algorytm Douglasa-Peuckera: odrzuca punkty, bez których linia wygląda tak samo.
export function simplify(points, tolerance = TOLERANCE) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const parts = [[0, points.length - 1]];
  while (parts.length) {
    const [from, to] = parts.pop();
    const [ax, ay] = points[from];
    const dx = points[to][0] - ax;
    const dy = points[to][1] - ay;
    const length = dx * dx + dy * dy;
    let worst = tolerance * tolerance;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      const t = length ? Math.min(1, Math.max(0, (px * dx + py * dy) / length)) : 0;
      const off = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (off > worst) [worst, at] = [off, i];
    }
    if (at < 0) continue;
    keep[at] = 1;
    parts.push([from, at], [at, to]);
  }
  return points.filter((_, i) => keep[i]);
}

const pair = (n) => inside(n).toString(36).padStart(2, "0");
const write = (strokes) => strokes.map(({ color, width, points }) => `${color}${width}${points.map(([x, y]) => pair(x) + pair(y)).join("")}`).join(".");

// Ogromny rysunek upraszczamy mocniej, a w ostateczności gubi ostatnie kreski, żeby dało się go wysłać.
export function encode(strokes, max = MAX_TEXT) {
  let text = write(strokes);
  for (let tolerance = 3; text.length > max && tolerance < 40; tolerance *= 1.6) text = write(strokes.map((s) => ({ ...s, points: simplify(s.points, tolerance) })));
  return text.length > max ? text.slice(0, text.lastIndexOf(".", max)) : text;
}

export function decode(text) {
  if (typeof text !== "string" || text.length > MAX_TEXT * 2) return [];
  return text
    .split(".")
    .filter((part) => /^[0-8][0-2](?:[0-9a-z]{4})+$/.test(part))
    .map((part) => {
      const points = [];
      for (let i = 2; i < part.length; i += 4) points.push([inside(parseInt(part.slice(i, i + 2), 36)), inside(parseInt(part.slice(i + 2, i + 4), 36))]);
      return { color: Number(part[0]), width: Number(part[1]), points };
    });
}

export const countPoints = (strokes) => strokes.reduce((sum, { points }) => sum + points.length, 0);
