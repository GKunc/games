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

const params = new URLSearchParams(location.search);
let active = categories.some((c) => c.id === params.get("rodzaj")) ? params.get("rodzaj") : "all";

function escape(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function renderFilters() {
  if (games.length < SHOW_FILTERS_FROM) {
    filtersEl.hidden = true;
    return;
  }
  filtersEl.innerHTML = categories
    .map((c) => {
      const count = c.id === "all" ? games.length : games.filter((g) => g.category === c.id).length;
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

function renderShelf() {
  const list = active === "all" ? games : games.filter((g) => g.category === active);
  // Gotowe gry na początek, reszta w kolejności z katalogu.
  const sorted = [...list].sort((a, b) => (a.status === "ready" ? 0 : 1) - (b.status === "ready" ? 0 : 1));
  shelfEl.innerHTML = sorted.map(card).join("");
  emptyEl.hidden = sorted.length > 0;
}

filtersEl.addEventListener("click", (event) => {
  const button = event.target.closest(".chip");
  if (!button) return;
  active = button.dataset.id;
  const url = new URL(location.href);
  if (active === "all") url.searchParams.delete("rodzaj");
  else url.searchParams.set("rodzaj", active);
  history.replaceState(null, "", url);
  renderFilters();
  renderShelf();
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

renderFilters();
renderShelf();
renderInstall();
