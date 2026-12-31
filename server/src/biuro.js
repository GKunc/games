// Zaplecze strony, niezwiązane z pokojami gry:
//   POST /licz        licznik odsłon i zagrań (assets/js/pwa.js), bez ciasteczek i bez danych o osobie
//   POST /zapytanie   formularz ze strony quiz-na-impreze/
//   GET  /panel       statystyki i zapytania dla właściciela strony (hasło w sekrecie ADMIN_KEY)
//   POST /panel/usun  usuwa jedno zapytanie
//
// Zapytania są teraz wyłączone razem z ofertą (README, „Oferta quizu na imprezy”). Panel pokazuje je
// tylko wtedy, gdy serwer ma skrzynkę INBOX z wrangler.toml.
//
// Licznik zapisuje tylko sumy: dzień, strona, rodzaj zdarzenia, liczba. Nie zapisuje adresu IP,
// przeglądarki ani identyfikatora, więc nie wie, ile było osób, tylko ile odsłon i zagrań.
// Zapytania zawierają dane kontaktowe, dlatego znikają same po KEEP_DAYS dniach.

import { DurableObject } from "cloudflare:workers";

const DAY = 24 * 60 * 60 * 1000;
const PAGE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KINDS = ["wejscie", "gra"];
// Najwyżej tyle różnych stron dziennie, żeby nikt nie zapchał licznika zmyślonymi nazwami.
const MAX_PAGES_PER_DAY = 300;
const MAX_INQUIRY = 6000; // znaków w całym zapytaniu
const MAX_PER_DAY = 50;
// Tę samą liczbę podaje informacja o danych w quiz-na-impreze/zapytanie.js.
const KEEP_DAYS = 90;
const MIN_KEY = 20;

const FIELDS = { okazja: 40, termin: 40, osoby: 40, imie: 60, kontakt: 100, wiadomosc: 2000 };

const statsOf = (env) => env.STATS.get(env.STATS.idFromName("statystyki"));
const inboxOf = (env) => env.INBOX.get(env.INBOX.idFromName("zapytania"));

// Dzień i godzina w Polsce, a nie w UTC, żeby wieczór gier nie dzielił się na dwa dni.
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", dateStyle: "short" });
const timeFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "short" });
const dayOf = (time) => dayFormat.format(time);

async function readJson(request, max) {
  const body = await request.text();
  if (body.length > max) return null;
  try {
    const data = JSON.parse(body);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

// ---------- Licznik ----------

export async function countVisit(request, env) {
  const data = await readJson(request, 200);
  const page = data?.strona;
  if (typeof page !== "string" || page.length > 40 || !PAGE.test(page) || !KINDS.includes(data.co)) {
    return new Response(null, { status: 400 });
  }
  await statsOf(env).add(dayOf(Date.now()), page, data.co);
  return new Response(null, { status: 204 });
}

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS visits (day TEXT, page TEXT, kind TEXT, count INTEGER NOT NULL, PRIMARY KEY (day, page, kind)) WITHOUT ROWID",
    );
  }

  add(day, page, kind) {
    const updated = this.sql
      .exec("UPDATE visits SET count = count + 1 WHERE day = ? AND page = ? AND kind = ? RETURNING count", day, page, kind)
      .toArray();
    if (updated.length) return;
    const { pages } = this.sql.exec("SELECT COUNT(DISTINCT page) AS pages FROM visits WHERE day = ?", day).one();
    if (pages < MAX_PAGES_PER_DAY) this.sql.exec("INSERT INTO visits VALUES (?, ?, ?, 1)", day, page, kind);
  }

  // Sumy od podanego dnia: według dni i według stron.
  report(since) {
    const sums = "SUM(CASE kind WHEN 'wejscie' THEN count ELSE 0 END) AS views, SUM(CASE kind WHEN 'gra' THEN count ELSE 0 END) AS plays";
    return {
      days: this.sql.exec(`SELECT day AS name, ${sums} FROM visits WHERE day >= ? GROUP BY day ORDER BY day DESC`, since).toArray(),
      pages: this.sql.exec(`SELECT page AS name, ${sums} FROM visits WHERE day >= ? GROUP BY page ORDER BY plays DESC, views DESC`, since).toArray(),
    };
  }
}

// ---------- Zapytania ----------

const cleanText = (value, max) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
        .trim()
        .slice(0, max)
    : "";

// Ta sama reguła jest w quiz-na-impreze/zapytanie.js.
const isContact = (text) => /^\S+@\S+\.\S+$/.test(text) || (/^[+\d\s()-]+$/.test(text) && text.replace(/\D/g, "").length >= 9);

export async function takeInquiry(request, env, origin) {
  const reply = (status, body) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": origin, vary: "Origin" },
    });

  const data = await readJson(request, MAX_INQUIRY);
  if (!data) return reply(400, { error: "bad" });
  // Pole, którego człowiek nie widzi. Automat dostaje zwykłą odpowiedź, żeby nie szukał innej drogi.
  if (data.pulapka) return reply(200, { ok: true });
  const inquiry = Object.fromEntries(Object.entries(FIELDS).map(([name, max]) => [name, cleanText(data[name], max)]));
  if (!isContact(inquiry.kontakt)) return reply(400, { error: "kontakt" });
  if (!(await inboxOf(env).add(inquiry))) return reply(429, { error: "limit" });
  return reply(200, { ok: true });
}

export class Inbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS inquiries (id TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL)");
  }

  async add(inquiry) {
    const now = Date.now();
    const { recent } = this.sql.exec("SELECT COUNT(*) AS recent FROM inquiries WHERE at > ?", now - DAY).one();
    if (recent >= MAX_PER_DAY) return false;
    this.sql.exec("INSERT INTO inquiries VALUES (?, ?, ?)", crypto.randomUUID(), now, JSON.stringify(inquiry));
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + DAY);
    return true;
  }

  list() {
    return this.sql
      .exec("SELECT id, at, data FROM inquiries ORDER BY at DESC")
      .toArray()
      .map(({ id, at, data }) => ({ id, at, ...JSON.parse(data) }));
  }

  remove(id) {
    this.sql.exec("DELETE FROM inquiries WHERE id = ?", id);
  }

  // Raz na dobę usuwa stare zapytania, dopóki jakieś są.
  async alarm() {
    this.sql.exec("DELETE FROM inquiries WHERE at < ?", Date.now() - KEEP_DAYS * DAY);
    const { left } = this.sql.exec("SELECT COUNT(*) AS left FROM inquiries").one();
    if (left) await this.ctx.storage.setAlarm(Date.now() + DAY);
  }
}

// ---------- Panel ----------

async function sameText(a, b) {
  const digest = (text) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

async function isOwner(request, key) {
  const [scheme, encoded] = (request.headers.get("Authorization") ?? "").split(" ");
  if (scheme !== "Basic" || !encoded) return false;
  try {
    const decoded = new TextDecoder().decode(Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0)));
    return await sameText(decoded.slice(decoded.indexOf(":") + 1), key);
  } catch {
    return false;
  }
}

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export async function panel(request, env, url) {
  const plain = (status, body, headers = {}) =>
    new Response(body + "\n", { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...headers } });

  if ((env.ADMIN_KEY ?? "").length < MIN_KEY) {
    return plain(503, `Panel jest wyłączony. Ustaw hasło (co najmniej ${MIN_KEY} znaków): npx wrangler secret put ADMIN_KEY`);
  }
  if (!(await isOwner(request, env.ADMIN_KEY))) {
    return plain(401, "Podaj hasło do panelu. Nazwa użytkownika może być dowolna.", {
      "www-authenticate": 'Basic realm="Wieczor Gier", charset="UTF-8"',
    });
  }

  if (env.INBOX && url.pathname === "/panel/usun" && request.method === "POST") {
    // Przeglądarka sama dokłada hasło, więc sprawdzamy, że przycisk naciśnięto w panelu, a nie na obcej stronie.
    if (request.headers.get("Origin") !== url.origin) return plain(403, "Zapytania usuwa się tylko z panelu.");
    await inboxOf(env).remove(String((await request.formData()).get("id") ?? ""));
    return new Response(null, { status: 303, headers: { location: "/panel" } });
  }
  if (url.pathname !== "/panel" || request.method !== "GET") return plain(404, "Nie ma takiej strony.");

  const now = Date.now();
  const [week, month, inquiries] = await Promise.all([
    statsOf(env).report(dayOf(now - 6 * DAY)),
    statsOf(env).report(dayOf(now - 29 * DAY)),
    env.INBOX ? inboxOf(env).list() : null,
  ]);
  return new Response(panelHtml(week, month, inquiries), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "same-origin",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

function table(caption, rows) {
  const body = rows.length
    ? rows.map((row) => `<tr><th scope="row">${escape(row.name)}</th><td>${row.views}</td><td>${row.plays}</td></tr>`).join("")
    : '<tr><td colspan="3">Jeszcze nic.</td></tr>';
  return `<table><caption>${caption}</caption><thead><tr><td></td><th scope="col">Odsłony</th><th scope="col">Zagrania</th></tr></thead><tbody>${body}</tbody></table>`;
}

function panelHtml(week, month, inquiries) {
  const labels = { okazja: "Okazja", termin: "Termin", osoby: "Liczba osób", imie: "Imię", kontakt: "Kontakt", wiadomosc: "Wiadomość" };
  const list = (inquiries ?? [])
    .map(
      (inquiry) => `<article>
        <h3>${escape(timeFormat.format(inquiry.at))}</h3>
        <dl>${Object.entries(labels)
          .filter(([name]) => inquiry[name])
          .map(([name, label]) => `<dt>${label}</dt><dd>${escape(inquiry[name])}</dd>`)
          .join("")}</dl>
        <form method="post" action="/panel/usun"><input type="hidden" name="id" value="${escape(inquiry.id)}"><button>Usuń</button></form>
      </article>`,
    )
    .join("");
  return `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Panel – Wieczór Gier</title>
<style>
  body { max-width: 60rem; margin: 0 auto; padding: 1.5rem; font: 1rem/1.5 system-ui, sans-serif; color: #120F3D; background: #FFF9E8; }
  .tables { display: flex; flex-wrap: wrap; gap: 2rem; align-items: start; }
  table { border-collapse: collapse; } caption { text-align: left; font-weight: 700; padding-bottom: .4rem; }
  th, td { padding: .25rem .75rem .25rem 0; text-align: right; font-variant-numeric: tabular-nums; border-bottom: 1px solid #D9C48F; } tbody th { text-align: left; font-weight: 500; }
  article { margin: 1rem 0; padding: 1rem 1.25rem; border: 2px solid #120F3D; border-radius: 10px; background: #fff; } h3 { margin: 0 0 .5rem; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: .25rem 1rem; margin: 0 0 .75rem; } dt { font-weight: 700; } dd { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
</style></head><body>
<h1>Wieczór Gier</h1>
${inquiries ? `<h2>Zapytania (${inquiries.length})</h2>${list || "<p>Nie ma jeszcze zapytań.</p>"}` : ""}
<h2>Ruch</h2>
<p>Zagranie to pierwsze dotknięcie gry, najwyżej jedno na pół godziny na urządzeniu. Gra bez internetu się nie liczy.</p>
<div class="tables">${table("Strony, 7 dni", week.pages)}${table("Strony, 30 dni", month.pages)}${table("Dni", month.days)}</div>
</body></html>`;
}
