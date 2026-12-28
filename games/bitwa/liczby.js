// Rozmiar mapy i rachunki, które każda przeglądarka wykonuje identycznie (patrz silnik.js).

export const W = 1600;
export const H = 800;
export const PI = 3.141592653589793;

export function sin(a) {
  a = a - 2 * PI * Math.floor((a + PI) / (2 * PI)); // do przedziału [-π, π)
  if (a > PI / 2) a = PI - a;
  else if (a < -PI / 2) a = -PI - a;
  const x = a * a;
  return a * (1 - (x / 6) * (1 - (x / 20) * (1 - (x / 42) * (1 - (x / 72) * (1 - x / 110)))));
}
export const cos = (a) => sin(a + PI / 2);

export const length = (x, y) => Math.sqrt(x * x + y * y);
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const round2 = (v) => Math.round(v * 100) / 100;

// mulberry32: stan losowania trzymany w obiekcie, żeby trafiał do snapshotu.
export function random(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randomInt = (holder, lo, hi) => lo + Math.floor(random(holder) * (hi - lo + 1));

// ---------- Rysowanie w masce terenu (1 to ziemia, 0 powietrze) ----------

export function fillCircle(mask, cx, cy, r, value) {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r) mask[y * W + x] = value;
    }
  }
}

export function fillRect(mask, x0, y0, x1, y1, value) {
  x0 = Math.max(0, Math.round(x0));
  x1 = Math.min(W, Math.round(x1));
  y0 = Math.max(0, Math.round(y0));
  y1 = Math.min(H, Math.round(y1));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) mask[y * W + x] = value;
  }
}

// Odległość punktu od odcinka (x0, y0)–(x1, y1).
export function toSegment(x, y, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const k = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return length(x - x0 - dx * k, y - y0 - dy * k);
}

// Belka z zaokrąglonymi końcami.
export function fillBeam(mask, x0, y0, x1, y1, r, value) {
  const left = Math.max(0, Math.floor(Math.min(x0, x1) - r));
  const right = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + r));
  const top = Math.max(0, Math.floor(Math.min(y0, y1) - r));
  const bottom = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + r));
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      if (toSegment(x, y, x0, y0, x1, y1) <= r) mask[y * W + x] = value;
    }
  }
}
