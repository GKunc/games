import { categories, games, SHOW_FILTERS_FROM } from "./catalog.js";

const modeLabels = {
  screen: "Jeden ekran",
  pass: "Telefon w obiegu",
  phones: "Każdy na swoim telefonie",
  solo: "Dla jednej osoby, offline",
};

const icons = {
  players:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 13.6c3.1-.4 5.5 2 5.5 5.4"/></svg>',
  time:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  screen:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M8.5 20h7M12 16.5V20"/></svg>',
  phones:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="8" height="14" rx="1.6"/><rect x="13.5" y="4" width="8" height="14" rx="1.6"/><path d="M6.5 17h0M17.5 15h0"/></svg>',
  solo:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/></svg>',
  pass:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7.5" y="2.5" width="9" height="16" rx="1.8"/><path d="M3 21h18M5 18.5 3 21l2 2.5M19 18.5l2 2.5-2 2.5"/></svg>',
};

const filtersEl = document.getElementById("filters");
const shelfEl = document.getElementById("shelf");
const emptyEl = document.getElementById("empty");
const searchEl = document.getElementById("search");
const searchInput = document.getElementById("search-input");
const searchClear = document.getElementById("search-clear");
const searchStatus = document.getElementById("search-status");
const searchAll = document.getElementById("search-all");

const SHORTCUTS = 6;

const params = new URLSearchParams(location.search);
let active = categories.some((c) => c.id === params.get("rodzaj")) ? params.get("rodzaj") : "all";
searchInput.value = params.get("szukaj") ?? "";

function escape(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ---------- Wyszukiwarka ----------

// Słowa bez wielkich liter i polskich znaków, żeby „zgas swiatlo” znalazło „Zgaś światło”.
// Litera ł nie rozkłada się w Unicode na l i znak, więc zamieniamy ją osobno.
function toWords(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ł", "l")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const searchIndex = new Map(
  games.map((game) => [
    game,
    {
      name: toWords(game.name),
      labels: toWords(`${categories.find((c) => c.id === game.category).label} ${modeLabels[game.mode]}`),
      pitch: toWords(game.pitch),
    },
  ]),
);

// Im mniej, tym lepsze trafienie: początek nazwy, dalsze słowo nazwy, środek słowa w nazwie, rodzaj gry, opis.
// Poza nazwą liczą się tylko początki słów, inaczej krótkie zapytania łapałyby pół katalogu.
function rank(game, word) {
  const { name, labels, pitch } = searchIndex.get(game);
  const starts = (w) => w.startsWith(word);
  if (starts(name[0])) return 0;
  if (name.some(starts)) return 1;
  if (name.some((w) => w.includes(word))) return 2;
  if (labels.some(starts)) return 3;
  if (pitch.some(starts)) return 4;
  return Infinity;
}

// Gry, w których jest każde wpisane słowo, od najlepiej pasujących. Bez zapytania cały katalog.
function findGames() {
  const words = toWords(searchInput.value);
  return games
    .map((game) => ({ game, score: words.reduce((sum, word) => sum + rank(game, word), 0) }))
    .filter(({ score }) => score < Infinity)
    .sort((a, b) => a.score - b.score)
    .map(({ game }) => game);
}

function renderFilters(found) {
  if (games.length < SHOW_FILTERS_FROM) {
    filtersEl.hidden = true;
    return;
  }
  filtersEl.innerHTML = categories
    .map((c) => {
      const count = c.id === "all" ? found.length : found.filter((g) => g.category === c.id).length;
      return `<button type="button" class="chip" data-id="${c.id}" aria-pressed="${c.id === active}">
        ${escape(c.label)} <span class="chip-count">${count}</span>
      </button>`;
    })
    .join("");
}

function card(game) {
  const ready = game.status === "ready";
  const meta = `
    <ul class="meta">
      <li>${icons.players}<span><span class="sr">Liczba graczy: </span>${escape(game.players)}</span></li>
      <li>${icons.time}<span><span class="sr">Czas: </span>${escape(game.time)}</span></li>
      <li>${icons[game.mode]}<span>${modeLabels[game.mode]}</span></li>
    </ul>`;
  const body = `
    <h2 class="box-name">${escape(game.name)}</h2>
    <p class="box-pitch">${escape(game.pitch)}</p>
    ${meta}
    ${ready ? '<span class="box-play">Graj</span>' : '<span class="sticker">Wkrótce</span>'}`;

  const style = `--box:${game.color}`;
  return ready
    ? `<li><a class="box" href="games/${game.slug}/" style="${style}">${body}</a></li>`
    : `<li><article class="box is-soon" style="${style}" aria-label="${escape(game.name)}, wkrótce">${body}</article></li>`;
}

function renderShelf(found) {
  const list = active === "all" ? found : found.filter((g) => g.category === active);
  // Gotowe gry na początek, reszta w kolejności z katalogu albo trafności wyszukiwania.
  const sorted = [...list].sort((a, b) => (a.status === "ready" ? 0 : 1) - (b.status === "ready" ? 0 : 1));
  shelfEl.innerHTML = sorted.map(card).join("");

  const query = searchInput.value.trim();
  const elsewhere = found.length > 0; // pasujące gry są, tylko w innej kategorii
  emptyEl.hidden = sorted.length > 0;
  if (!query) emptyEl.textContent = "Nie ma jeszcze gier w tej kategorii.";
  else if (elsewhere) emptyEl.textContent = `W tej kategorii nic nie pasuje do „${query}”.`;
  else emptyEl.textContent = `Nic nie pasuje do „${query}”.`;
  searchAll.hidden = !(query && elsewhere && sorted.length === 0);
  searchClear.hidden = !searchInput.value;
  searchStatus.textContent = query ? (sorted.length ? `Znalezione gry: ${sorted.length}` : emptyEl.textContent) : "";
}

// Skróty na górze: do sześciu gier w sekcji. Nie zależą od filtra ani wyszukiwania,
// więc zawsze są w tym samym miejscu.
function renderShortcuts(id, list) {
  const section = document.getElementById(id);
  if (!section) return; // stary index.html z pamięci przeglądarki
  section.querySelector("ul").innerHTML = list
    .slice(0, SHORTCUTS)
    .map((g) => `<li><a class="quick" href="games/${g.slug}/" style="--box:${g.color}">${escape(g.name)}</a></li>`)
    .join("");
  section.hidden = list.length === 0;
}

const readyGames = games.filter((g) => g.status === "ready");

// Gry, w które najczęściej gra się na tym urządzeniu (liczy je pwa.js).
function renderMostPlayed() {
  renderShortcuts("frequent", window.mostPlayed().map((slug) => readyGames.find((g) => g.slug === slug)).filter(Boolean));
}

// Gra bez daty to taka, przy której ktoś zapomniał ją wpisać, więc uznajemy ją za najnowszą.
function renderNewest() {
  const added = (game) => game.added ?? "9999";
  renderShortcuts("newest", [...readyGames].sort((a, b) => added(b).localeCompare(added(a))));
}

function render() {
  const found = findGames();
  renderFilters(found);
  renderShelf(found);
}

// Wybór zostaje w adresie, więc powrót z gry pokazuje tę samą listę.
function saveToUrl() {
  const url = new URL(location.href);
  const query = searchInput.value.trim();
  if (active === "all") url.searchParams.delete("rodzaj");
  else url.searchParams.set("rodzaj", active);
  if (query) url.searchParams.set("szukaj", query);
  else url.searchParams.delete("szukaj");
  history.replaceState(null, "", url);
}

filtersEl.addEventListener("click", (event) => {
  const button = event.target.closest(".chip");
  if (!button) return;
  active = button.dataset.id;
  render();
  saveToUrl();
});

searchInput.addEventListener("input", () => {
  render();
  saveToUrl();
});

searchClear.addEventListener("click", () => {
  searchInput.value = "";
  render();
  saveToUrl();
  searchInput.focus();
});

searchAll.addEventListener("click", () => {
  active = "all";
  render();
  saveToUrl();
  // Przycisk właśnie zniknął, więc fokus przechodzi na wybrany filtr.
  filtersEl.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
});

// Lista zmienia się już przy pisaniu, więc Enter tylko chowa klawiaturę telefonu.
searchEl.addEventListener("submit", (event) => {
  event.preventDefault();
  searchInput.blur();
});

// ---------- Instalacja jako aplikacja ----------

const installEl = document.getElementById("install");
const installText = document.getElementById("install-text");
const installButton = document.getElementById("install-button");

function renderInstall() {
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const prompt = window.pwaInstallPrompt;
  installButton.hidden = !prompt;
  if (ios && !prompt) {
    installText.textContent =
      "Na iPhonie i iPadzie: w Safari dotknij Udostępnij, potem „Do ekranu początkowego”. Gry dostaną własną ikonę i będą działać także bez internetu.";
  }
  installEl.hidden = standalone || !(prompt || ios) || location.protocol === "file:";
}

installButton.addEventListener("click", async () => {
  const prompt = window.pwaInstallPrompt;
  if (!prompt) return;
  prompt.prompt();
  await prompt.userChoice.catch(() => null);
  window.pwaInstallPrompt = null;
  renderInstall();
});

window.addEventListener("pwa-installable", renderInstall);

// Gest „wstecz” przywraca stronę z pamięci bez uruchamiania skryptu, a w międzyczasie ktoś w coś zagrał.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) renderMostPlayed();
});

searchEl.hidden = false;
renderMostPlayed();
renderNewest();
render();
renderInstall();
