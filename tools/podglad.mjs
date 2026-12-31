// Rysuje obrazki podglądu linków (1200×630), które pokazują Messenger, WhatsApp i Facebook:
// assets/podglad/<slug>.png dla każdej gry i dla ekranu wyboru.
//
//   node tools/podglad.mjs            tylko brakujące
//   node tools/podglad.mjs quiz ul    wybrane, od nowa
//   node tools/podglad.mjs --all      wszystkie, od nowa
//
// Potrzebuje biblioteki Playwright z Chromium (npm install -g playwright && npx playwright install chromium)
// i internetu, żeby pobrać czcionkę.

import { existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { games, modes } from "../assets/js/catalog.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const FOLDER = "assets/podglad";
const FONT = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800&display=swap";

const note = ({ players, mode }) => (mode === "solo" ? "Dla jednej osoby" : `Gracze: ${players} · ${modes[mode].label}`);

// Na ciemnych kartach (Reversi, Piątka) granatowy tekst ginie, więc jest jasny.
function inkOn(color) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.3 * r + 0.59 * g + 0.11 * b < 105 ? "#FFF4D6" : "#120F3D";
}

const cards = [
  { slug: "wieczor-gier", name: "", color: "#FFC93C", note: "W przeglądarce, bez instalowania" },
  // OFERTA WYŁĄCZONA (README, „Oferta quizu na imprezy”)
  // { slug: "quiz-na-impreze", name: "Quiz o was", color: "#FFB3D9", note: "Na wesele, panieński i integrację" },
  ...games
    .filter((game) => game.status === "ready")
    .map((game) => ({ slug: game.slug, name: game.name, color: game.color, note: note(game) })),
];
cards[0].name = `${Math.floor((cards.length - 1) / 10) * 10} gier na wieczór ze znajomymi`;

const args = process.argv.slice(2);
const wanted = cards.filter(({ slug }) =>
  args.includes("--all") || args.includes(slug) || (!args.length && !existsSync(`${FOLDER}/${slug}.png`)),
);

const tiles = [..."WIECZÓR"].map((ch) => `<i>${ch}</i>`).join("") + "<s></s>" + [..."GIER"].map((ch) => `<i>${ch}</i>`).join("");
const html = ({ name, color, note }) => `<!DOCTYPE html><html lang="pl"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONT}"><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 1200px; height: 630px; padding: 56px 64px 70px 56px; display: flex; flex-direction: column; gap: 40px; background: #1E36C8; color: #120F3D; font-family: "Bricolage Grotesque"; }
  .brand { display: flex; gap: 8px; } .brand i { display: grid; place-items: center; width: 58px; height: 60px; border-radius: 8px; background: #FFF4D6; box-shadow: 0 5px 0 #D9C48F; font: 800 42px/1 "Bricolage Grotesque"; font-variation-settings: "wdth" 82; } .brand s { width: 22px; }
  .card { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 40px 48px; border: 5px solid #120F3D; border-radius: 28px; background: ${color}; color: ${inkOn(color)}; box-shadow: 14px 14px 0 #120F3D; }
  h1 { font-size: 170px; font-weight: 800; line-height: .95; letter-spacing: -.02em; font-variation-settings: "opsz" 96, "wdth" 80; text-wrap: balance; }
  p { font-size: 40px; font-weight: 600; }
</style></head><body><div class="brand">${tiles}</div><div class="card"><h1>${name}</h1><p>${note}</p></div></body></html>`;

mkdirSync(FOLDER, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1200, height: 630 } });

async function draw(page, card) {
  await page.setContent(html(card));
  const ok = await page.evaluate(async () => {
    await document.fonts.load('800 40px "Bricolage Grotesque"');
    await document.fonts.ready;
    // Najdłuższe nazwy zmniejszamy, aż zmieszczą się w karcie.
    const title = document.querySelector("h1");
    const box = document.querySelector(".card");
    const note = document.querySelector("p");
    for (let size = 170; size > 60; size -= 5) {
      title.style.fontSize = `${size}px`;
      if (title.scrollWidth <= title.clientWidth && title.offsetHeight + note.offsetHeight + 110 <= box.offsetHeight) break;
    }
    return [...document.fonts].some((font) => font.status === "loaded");
  });
  if (!ok) throw new Error("Nie udało się pobrać czcionki.");
  await page.screenshot({ path: `${FOLDER}/${card.slug}.png` });
}

// Cztery karty naraz: tyle wystarcza, żeby całość trwała kilkanaście sekund.
const queue = [...wanted];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    const page = await context.newPage();
    while (queue.length) await draw(page, queue.shift());
  }),
);
await browser.close();
console.log(`Narysowane obrazki: ${wanted.length} z ${cards.length}.`);
