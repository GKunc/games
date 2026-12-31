// Wpisuje do stron HTML to, czego potrzebują wyszukiwarki i komunikatory: adres kanoniczny,
// podgląd linku (Open Graph), opis gry i, na ekranie wyboru, listę gier widoczną bez JavaScriptu.
// Tworzy też sitemap.xml. Dane bierze z assets/js/catalog.js i tools/opisy.mjs, a domenę z CNAME.
//
//   node tools/strony.mjs           zapisuje zmiany
//   node tools/strony.mjs --check   tylko sprawdza, czy strony są aktualne (kod wyjścia 1, gdy nie)
//
// Uruchamiaj z katalogu głównego po dodaniu gry, zmianie katalogu albo opisów.
// Skrypt zmienia tylko tytuł strony i to, co jest między jego znacznikami, więc reszta HTML jest ręczna.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { games } from "../assets/js/catalog.js";
import { DESCRIPTIONS } from "./opisy.mjs";

const SITE = `https://${readFileSync("CNAME", "utf8").trim()}/`;
const SITE_NAME = "Wieczór Gier";
const check = process.argv.includes("--check");
const ready = games.filter((game) => game.status === "ready");
const problems = [];

const escape = (text) => text.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const bySlug = (slug) => ready.find((game) => game.slug === slug);

function find(html, pattern, what, file) {
  const match = html.match(pattern);
  if (!match) throw new Error(`${file}: brakuje ${what}`);
  return match;
}

// Zamienia treść między znacznikami <!-- name --> i <!-- /name -->, a gdy ich nie ma, wstawia blok za anchor.
function putBlock(html, name, body, anchor, file) {
  const block = `<!-- ${name}: tools/strony.mjs -->\n${body}\n  <!-- /${name} -->`;
  const existing = new RegExp(`<!-- ${name}: tools/strony\\.mjs -->[\\s\\S]*?<!-- /${name} -->`);
  if (existing.test(html)) return html.replace(existing, () => block);
  const [found] = find(html, anchor, `miejsca na blok „${name}”`, file);
  return html.replace(found, () => `${found}\n  ${block}`);
}

function putHead(html, { file, url, image, title }) {
  if (title) html = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escape(`${title} – ${SITE_NAME}`)}</title>`);
  const pageTitle = title ? escape(title) : find(html, /<title>([^<]*)<\/title>/, "tytułu", file)[1].replace(` – ${SITE_NAME}`, "");
  const description = find(html, /<meta name="description" content="([^"]*)">/, "opisu w meta description", file)[1];
  if (!existsSync(image)) problems.push(`brakuje obrazka ${image} (node tools/podglad.mjs)`);
  const body = `  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${SITE_NAME}">
  <meta property="og:locale" content="pl_PL">
  <meta property="og:title" content="${pageTitle}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}${image}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">`;
  return putBlock(html, "podgląd linku", body, /<meta name="description" content="[^"]*">/, file);
}

function about(game, { text, faq, related }) {
  const links = related.map((slug) => {
    if (!bySlug(slug)) throw new Error(`tools/opisy.mjs: ${game.slug} odsyła do nieistniejącej gry ${slug}`);
    return `<a href="../${slug}/">${escape(bySlug(slug).name)}</a>`;
  });
  return `  <section class="about" aria-labelledby="about-title">
    <h2 id="about-title">O grze ${escape(game.name)}</h2>
${text.map((paragraph) => `    <p>${escape(paragraph)}</p>`).join("\n")}
${faq.map(([question, answer]) => `    <h3>${escape(question)}</h3>\n    <p>${escape(answer)}</p>`).join("\n")}
    <p class="about-more">Zobacz też: ${links.join(", ")}.</p>
  </section>`;
}

// Ta sama klasa kart co w home.js, tylko bez ikon. Skrypt strony podmienia tę listę na pełną.
const card = (game) =>
  `      <li><a class="box" href="games/${game.slug}/" style="--box:${game.color}"><h2 class="box-name">${escape(game.name)}</h2><p class="box-pitch">${escape(game.pitch)}</p></a></li>`;

function save(file, content) {
  const before = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (before === content) return;
  if (check) problems.push(`nieaktualny plik: ${file}`);
  else writeFileSync(file, content);
}

function page(file, options, change = (html) => html) {
  const html = readFileSync(file, "utf8");
  save(file, change(putHead(html, { file, ...options })));
}

page("index.html", { url: SITE, image: "assets/podglad/wieczor-gier.png" }, (html) =>
  html.replace(/(<ul class="shelf" id="shelf">)[\s\S]*?(<\/ul>)/, (_, open, close) => `${open}\n${ready.map(card).join("\n")}\n    ${close}`),
);

// OFERTA WYŁĄCZONA (README, „Oferta quizu na imprezy”)
// page("quiz-na-impreze/index.html", { url: `${SITE}quiz-na-impreze/`, image: "assets/podglad/quiz-na-impreze.png" });

for (const game of ready) {
  const file = `games/${game.slug}/index.html`;
  const description = DESCRIPTIONS[game.slug];
  page(file, { url: `${SITE}games/${game.slug}/`, image: `assets/podglad/${game.slug}.png`, title: description?.title }, (html) => {
    if (description) return putBlock(html, "opis gry", about(game, description), /<main id="app" class="app"><\/main>/, file);
    // Bez opisu strona musi mieć własną treść w HTML, inaczej wyszukiwarka widzi samą nazwę.
    if (/<main id="app" class="app"><\/main>/.test(html)) problems.push(`${game.slug}: pusta strona bez opisu w tools/opisy.mjs`);
    return html;
  });
}

// OFERTA WYŁĄCZONA: po włączeniu dopisz tu `${SITE}quiz-na-impreze/`.
const urls = [SITE, ...ready.map((game) => `${SITE}games/${game.slug}/`)];
save(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${url}</loc></url>`).join("\n")}
</urlset>
`,
);

for (const problem of problems) console.log(problem);
if (problems.length) process.exit(1);
console.log(`Strony i sitemap.xml są aktualne (${urls.length} adresów).`);
