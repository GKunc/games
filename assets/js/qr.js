// Kod QR z adresem, rysowany na urządzeniu, bez bibliotek i zewnętrznych usług.
//
//   element.innerHTML = qrSvg("https://…", "Kod QR z linkiem do pokoju");
//
// Zakres celowo wąski: tekst bajtowy (UTF-8) do 106 bajtów, korekcja błędów M, wersje 1–6.
// Dłuższy tekst zgłasza błąd. Budowa kodu według normy ISO/IEC 18004.

// Dla każdej wersji: [bajty danych, bajty korekcji w bloku, liczba bloków]. Bloki są równej długości.
const VERSIONS = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [64, 18, 2], [86, 24, 2], [108, 16, 4]];

// Mnożenie w ciele GF(256) z wielomianem 0x11D.
function multiply(a, b) {
  let out = 0;
  for (; b; b >>= 1) {
    if (b & 1) out ^= a;
    a = (a << 1) ^ (a & 128 ? 0x11d : 0);
  }
  return out;
}

// Reszta z dzielenia przez wielomian generujący: bajty korekcji Reeda-Solomona.
function correction(data, count) {
  let generator = [1];
  for (let i = 0, root = 1; i < count; i++, root = multiply(root, 2)) {
    const next = [...generator, 0];
    generator.forEach((g, n) => (next[n + 1] ^= multiply(g, root)));
    generator = next;
  }
  const rest = [...data, ...Array(count).fill(0)];
  data.forEach((_, i) => {
    const factor = rest[i];
    if (factor) generator.forEach((g, n) => (rest[i + n] ^= multiply(g, factor)));
  });
  return rest.slice(data.length);
}

function codewords(bytes, [size, ecc, blocks]) {
  const bits = [];
  const put = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  put(4, 4); // tryb bajtowy
  put(bytes.length, 8);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, size * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  for (let pad = 0xec; data.length < size; pad ^= 0xec ^ 0x11) data.push(pad);

  const length = size / blocks;
  const parts = Array.from({ length: blocks }, (_, n) => data.slice(n * length, (n + 1) * length));
  const checks = parts.map((part) => correction(part, ecc));
  const weave = (lists) => lists[0].flatMap((_, i) => lists.map((list) => list[i]));
  return [...weave(parts), ...weave(checks)];
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// Im mniej punktów karnych, tym łatwiej aparatowi odczytać kod.
function penalty(grid) {
  const n = grid.length;
  let sum = 0;
  let dark = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]))];
  for (const line of lines) {
    const text = line.map(Number).join("");
    for (const run of text.match(/0{5,}|1{5,}/g) ?? []) sum += run.length - 2;
    for (let i = 0; i + 11 <= n; i++) if (/^(10111010000|00001011101)$/.test(text.slice(i, i + 11))) sum += 40;
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      dark += grid[y][x];
      if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) sum += 3;
    }
  }
  return sum + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

// Kwadratowa tablica: true to ciemne pole.
export function qrGrid(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const index = VERSIONS.findIndex(([size]) => bytes.length + 2 <= size);
  if (index < 0) throw new Error("Za długi tekst na kod QR.");
  const n = 21 + 4 * index;
  const grid = Array.from({ length: n }, () => Array(n).fill(false));
  const fixed = Array.from({ length: n }, () => Array(n).fill(false));
  const set = (x, y, on) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return;
    grid[y][x] = Boolean(on);
    fixed[y][x] = true;
  };

  for (let i = 0; i < n; i++) {
    set(i, 6, i % 2 === 0);
    set(6, i, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  if (index > 0) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) set(n - 7 + dx, n - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }

  // Numer maski z własną korekcją, zapisany w dwóch miejscach. Poziom M ma kod 00.
  const format = (mask) => {
    let rest = mask << 10;
    for (let i = 14; i >= 10; i--) if (rest & (1 << i)) rest ^= 0x537 << (i - 10);
    const bits = ((mask << 10) | rest) ^ 0x5412;
    const bit = (i) => (bits >> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0); // rezerwuje miejsce przed wpisaniem danych

  // Dane idą parami kolumn od prawej, na zmianę w górę i w dół.
  const stream = codewords(bytes, VERSIONS[index]).flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1));
  let next = 0;
  let up = true;
  for (let right = n - 1; right > 0; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const y = up ? n - 1 - step : step;
      for (const x of [right, right - 1]) if (!fixed[y][x]) grid[y][x] = Boolean(stream[next++]);
    }
    up = !up;
  }

  const flip = (mask) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y)) grid[y][x] = !grid[y][x];
  };
  const scores = MASKS.map((_, mask) => {
    flip(mask);
    format(mask);
    const score = penalty(grid);
    flip(mask);
    return score;
  });
  const best = scores.indexOf(Math.min(...scores));
  flip(best);
  format(best);
  return grid;
}

// Biały margines na cztery pola jest częścią kodu: bez niego aparat może go nie znaleźć.
export function qrSvg(text, label) {
  const grid = qrGrid(text);
  const size = grid.length + 8;
  const path = grid.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
