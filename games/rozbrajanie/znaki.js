// Znaki do modułu Symbole. Własne i celowo nijakie: opisywanie ich przez telefon to połowa zabawy.
// Każdy to wnętrze SVG w polu 48 × 48, rysowane samą kreską (.kropka jest wypełniona).

const dot = (x, y, r = 3) => `<circle class="kropka" cx="${x}" cy="${y}" r="${r}"/>`;
const line = (d) => `<path d="${d}"/>`;

export const ZNAKI = [
  line("M24 42V20M24 20C10 20 8 6 18 6c8 0 8 14 6 14M24 20c14 0 16-14 6-14M14 34h20"),
  line("M10 40C4 20 20 6 30 12s4 20-6 18-6-12 0-12M10 40h28") + dot(38, 32),
  line("M8 12h32L24 28v14M14 42h20") + dot(24, 18, 2.6),
  line("M24 6v36M12 14c0 14 24 14 24 0M12 34c0-10 24-10 24 0") + dot(24, 24, 3.4),
  line("M12 8v24c0 12 24 12 24 0M36 8v10M12 20h16") + dot(36, 25, 2.6),
  line("M24 6a18 18 0 1 0 18 18M24 15a9 9 0 1 0 9 9") + dot(37, 11),
  line("M8 38 18 10l8 20L36 8M30 40h10") + dot(12, 14, 2.6),
  line("M10 10h12v28H10M38 10H28v14h10v14H28"),
  line("M24 42C6 30 8 10 24 14c16-4 18 16 0 28ZM24 14V5M18 27h12"),
  line("M8 24h32M14 12c6 6 14 6 20 0M14 36c6-6 14-6 20 0") + dot(24, 7, 2.6) + dot(24, 41, 2.6),
  line("M12 42V8l24 14-24 8M28 34l10 8"),
  line("M24 24m-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M24 6v10M24 32v10M39 15l-8 5M9 33l8-5"),
  line("M9 36c0-28 30-28 30 0M16 36c0-14 16-14 16 0M6 42h36") + dot(24, 34, 2.6),
  line("M30 6C12 8 12 22 24 24s12 16-6 18M12 24h8M28 24h8"),
  line("M10 8l14 16L10 40M38 8 24 24l14 16M24 24v18"),
  line("M12 40V16a8 8 0 0 1 16 0v16a6 6 0 0 0 12 0v-8M8 26h10") + dot(40, 16),
  line("M24 5 40 24 24 43 8 24ZM16 24h16M24 16v16"),
  line("M24 5 40 24 24 43 8 24Z") + dot(24, 17) + dot(24, 31),
  line("M9 14c10-12 20 10 30 0M9 26c10-12 20 10 30 0M24 30v12M17 42h14"),
  line("M14 6v20a10 10 0 1 0 10-10H14M30 6l6 6-6 6"),
  line("M36 10A17 17 0 1 0 36 38M20 24h20M34 18l6 6-6 6"),
  line("M36 10A17 17 0 1 0 36 38M20 18v12M28 18v12") + dot(39, 24, 2.6),
  line("M10 42V22L24 6l14 16v20M10 28h28M24 28v14"),
  line("M8 10h14v14H8ZM26 24h14v14H26ZM22 24h4") + dot(33, 13),
  line("M24 44V16M24 16 10 6M24 16 38 6M24 30 12 22M24 30l12-8"),
  line("M24 44V16M24 16 10 6M24 16 38 6M16 36h16") + dot(24, 7, 2.6),
  line("M12 8h24M24 8c-20 14 20 18 0 32M12 40h24"),
  line("M8 18c0-14 16-14 16 0s16 14 16 0M8 32c0 14 16 14 16 0s16-14 16 0"),
  line("M10 24a14 14 0 0 1 28 0c0 10-14 8-14 0M10 24v16M18 40h20"),
  line("M24 6v14M24 20 8 40h32ZM18 6h12") + dot(24, 33, 2.8),
];

export const znak = (index) => `<svg class="znak" viewBox="0 0 48 48" aria-hidden="true">${ZNAKI[index]}</svg>`;
