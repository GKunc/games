import * as Z from "./zasady.js";
import { GOSCIE, OKRASA, POZIOMY, POZIOM_JEDEN, PRZEPISY, SKLADNIKI } from "./przepisy.js";
import { cardLabel, cardMarkup, guestLabel, guestMarkup, icon, sprite, star, tokensMarkup } from "./rysunki.js";
import { createRoomGame, escape, keepAwake, playerList, plural, readJson, writeJson } from "../../assets/js/room-game.js";

const TOUR_KEY = "pierogarnia-samouczek";
const stars = (n) => `${n} ${plural(n, "gwiazdka", "gwiazdki", "gwiazdek")}`;
const pieces = (n) => `${n} ${plural(n, "składnik", "składniki", "składników")}`;
const recipes = (n) => `${n} ${plural(n, "przepis", "przepisy", "przepisów")}`;

const table = createRoomGame({
  slug: "pierogarnia",
  title: "Pierogarnia",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  capacity: Z.MAX_PLAYERS,
  joinTitle: "Otwierasz lokal?",
  removeNote: "Składniki tej osoby wrócą na stół, a gra toczy się dalej.",
  renderStart,
  render,
});
const { app } = table;
keepAwake(() => table.active && table.state.phase === "play");

// ---------- Ekran startowy ----------

function renderStart(root, { lobbySlots }) {
  root.innerHTML = `
    <section class="start">
      <h1 class="start-title">Pierogarnia</h1>
      <p class="start-lede">Prowadzicie konkurencyjne pierogarnie. Zbierasz składniki, kupujesz za nie przepisy, a każdy przepis sprawia, że następne są tańsze. Kto pierwszy dobije do ${Z.GOAL} gwiazdek, kończy grę.</p>
      ${lobbySlots}
      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>W swojej turze robisz jedną rzecz: bierzesz trzy różne składniki, bierzesz dwa takie same (gdy na stole są co najmniej cztery), odkładasz przepis do zeszytu albo kupujesz przepis.</li>
          <li>Każdy kupiony przepis daje stałego dostawcę jednego składnika. Następne przepisy kosztują o tyle mniej, więc mogą wyjść nawet za darmo.</li>
          <li>Za odłożenie przepisu do zeszytu dostajesz okrasę, która zastępuje dowolny składnik. W zeszycie mieszczą się trzy przepisy.</li>
          <li>Na koniec tury możesz mieć najwyżej ${Z.MAX_TOKENS} składników. Nadmiar oddajesz.</li>
          <li>Goście przychodzą sami do lokalu, który ma odpowiednich dostawców, i dają po 3 gwiazdki.</li>
          <li>Gdy ktoś ma ${Z.GOAL} gwiazdek, dogrywacie rundę. Przy remisie wygrywa ten, kto kupił mniej przepisów.</li>
        </ol>
        <p class="rules-note">Gra jest dla 2–4 osób, każda na swoim telefonie. Laptop albo telewizor może pokazywać wspólny stół.</p>
      </section>
    </section>`;
}

// ---------- Poczekalnia ----------

function renderLobby() {
  const count = Object.keys(table.state.players).length;
  const ready = count >= Z.MIN_PLAYERS;
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Lepimy ciasto</h1>
      ${playerList(table, { max: Z.MAX_PLAYERS })}
      <div class="start-bar">
        ${
          table.isScreen
            ? '<p class="start-note">Grę zaczyna któryś z graczy na swoim telefonie.</p>'
            : `<button type="button" class="btn btn-big" id="start" ${ready && table.online ? "" : "disabled"}>Otwieramy</button>
               <p class="start-note" role="status">${!ready ? "Potrzebne są co najmniej dwie osoby." : count > Z.MAX_PLAYERS ? "Grają cztery pierwsze osoby, a reszta ogląda." : "Kto zaczyna, wylosuje gra."}</p>`
        }
      </div>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
  app.querySelector("#start")?.addEventListener("click", () => table.dispatch({ t: "start" }));
}

// ---------- Stół ----------
// Strona powstaje raz na partię. Potem zmieniają się tylko te jej części, które mają inną treść.

const SHELL = `
  ${sprite}
  <section class="pg">
    <div class="pg-main">
      <div class="pg-rivals" data-part="rivals"></div>
      <button type="button" class="pg-news" data-do="log" data-part="news" aria-live="polite"></button>
      <div class="pg-tour" data-part="tour" hidden></div>
      <div class="pg-guests" data-part="guests" data-tour="guests"></div>
      <div class="pg-table" data-part="table" data-tour="table"></div>
    </div>
    <div class="pg-kitchen" data-part="kitchen" data-tour="kitchen"></div>
    <dialog class="pg-sheet" aria-labelledby="pg-sheet-title"><div data-part="sheet"></div></dialog>
    <div class="pg-share" data-part="share"></div>
  </section>`;

function fill(part, html) {
  const el = app.querySelector(`[data-part="${part}"]`);
  const { drawn } = table.ui;
  if (drawn[part] === html) return;
  drawn[part] = html;
  const focused = el.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
  el.innerHTML = html;
  if (focused) el.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function renderPlay() {
  const { state, ui, me } = table;
  const { game } = state;
  const mounted = table.mount(`play:${game.order.join()}:${table.isScreen}`, SHELL, (root) => {
    root.querySelector(".pg").addEventListener("click", onClick);
    const sheet = root.querySelector(".pg-sheet");
    // Zdarzenie przychodzi z opóźnieniem, więc kartka mogła się już otworzyć na nowo z inną treścią.
    sheet.addEventListener("close", () => {
      if (!sheet.open) ui.sheet = null;
    });
    // Dotknięcie obok kartki zamyka ją.
    sheet.addEventListener("click", (event) => event.target === sheet && sheet.close());
  });
  if (mounted) {
    Object.assign(ui, { drawn: {}, picked: [], sheet: null, seen: new Set(game.table.flat()), move: null });
    ui.tour ??= table.isScreen || readJson(localStorage, TOUR_KEY) ? null : 0;
    window.scrollTo(0, 0);
  }
  const seat = game.seats[me.id] ?? null;
  const mine = Boolean(seat) && game.turn === me.id && table.online;
  if (ui.move !== game.move) {
    // Nowy ruch: wybrane składniki mogły właśnie zniknąć ze stołu.
    if (!mine || game.step !== "move" || ui.picked.some((c, i, all) => all.filter((x) => x === c).length > game.bank[c])) ui.picked = [];
    if (mine && ui.move !== null && ui.turn !== me.id) navigator.vibrate?.(60);
    ui.move = game.move;
    ui.turn = game.turn;
    ui.fresh = new Set(game.table.flat().filter((card) => card !== null && !ui.seen.has(card)));
    game.table.flat().forEach((card) => ui.seen.add(card));
    if (mine && game.step === "discard") openSheet({ kind: "discard", give: [0, 0, 0, 0, 0, 0] });
    else if (mine && game.step === "guest") openSheet({ kind: "guest" });
    else if (["discard", "guest"].includes(ui.sheet?.kind)) closeSheet();
  }

  app.querySelector(".pg").classList.toggle("is-screen", table.isScreen);
  app.querySelector(".pg").classList.toggle("is-mine", mine);
  fill("rivals", rivalsMarkup(game));
  fill("news", newsMarkup(game));
  fill("guests", guestsMarkup(game, seat));
  fill("table", tableMarkup(game, seat));
  fill("kitchen", seat ? kitchenMarkup(game, seat, mine) : bankMarkup(game));
  fill("share", table.shareBox());
  table.bindShare();
  drawTour();
  drawSheet();
}

function rivalsMarkup(game) {
  const { me } = table;
  const others = game.order.filter((id) => id !== me.id);
  return others
    .map((id) => {
      const seat = game.seats[id];
      return `
      <button type="button" class="pg-rival ${game.turn === id ? "is-now" : ""}" data-rival="${escape(id)}" data-focus="rival-${escape(id)}" aria-label="${escape(table.nameOf(id))}: ${stars(Z.starsOf(seat))}, ${recipes(seat.cards.length)}, ${pieces(Z.sum(seat.tokens))}, w zeszycie ${seat.book.length}.${game.turn === id ? " Trwa tura tej osoby." : ""} Szczegóły.">
        <span class="pg-rival-name">${escape(table.nameOf(id))}</span>
        <span class="pg-rival-stars">${star}${Z.starsOf(seat)}</span>
        <span class="pg-rival-more">${seat.cards.length} przep.</span>
      </button>`;
    })
    .join("");
}

// ---------- Co się przed chwilą stało ----------

const lowerFirst = (text) => text.replace(/^./, (ch) => ch.toLowerCase());

function entryText(entry) {
  const mine = entry.id === table.me.id;
  const who = escape(table.nameOf(entry.id));
  const says = (me, other) => (mine ? me : `${who} ${other}`);
  const card = entry.card === undefined ? null : PRZEPISY[entry.card];
  switch (entry.t) {
    case "take": {
      const [first, second] = entry.colors;
      const what = first === second ? `2 × ${SKLADNIKI[first].name}` : entry.colors.map((c) => SKLADNIKI[c].acc).join(", ");
      return `${says("Bierzesz", "bierze")} ${what}.`;
    }
    case "book": {
      const what = card ? `„${escape(card.name)}”` : `w ciemno przepis ${POZIOM_JEDEN[entry.level]}`;
      return `${says("Odkładasz", "odkłada")} do zeszytu ${what}${entry.joker ? ` i ${mine ? "dostajesz" : "dostaje"} okrasę` : ""}.`;
    }
    case "buy": return `${says("Kupujesz", "kupuje")} „${escape(card.name)}”${card.stars ? `: ${stars(card.stars)}` : ""}.`;
    case "discard": return `${says("Oddajesz", "oddaje")} ${pieces(Z.sum(entry.tokens))}.`;
    case "guest": return `${says("Masz", "ma")} gości: ${lowerFirst(GOSCIE[entry.guest].name)}, 3 gwiazdki.`;
    case "pass": return `${says("Nie masz", "nie ma")} ruchu, tura przechodzi dalej.`;
  }
  return "";
}

function newsMarkup(game) {
  const { me } = table;
  const last = game.log.at(-1);
  const turn =
    game.turn === me.id
      ? { move: "Twoja kolej.", discard: "Za dużo składników. Oddaj nadmiar.", guest: "Wybierz gościa." }[game.step]
      : `Teraz ${escape(table.nameOf(game.turn))}.`;
  const final = Object.values(game.seats).some((seat) => Z.starsOf(seat) >= Z.GOAL) ? ' <span class="tag">ostatnia runda</span>' : "";
  return `<span><strong>${turn}</strong>${final}</span><span>${last ? entryText(last) : "Pierwszy ruch w tej grze."}</span>`;
}

// ---------- Goście i przepisy ----------

function guestsMarkup(game, seat) {
  const have = seat && Z.suppliers(seat);
  return `<h2 class="sr">Goście</h2>${game.guests.map((guest) => guestMarkup(guest, { have, attrs: `data-guest="${guest}" data-focus="guest-${guest}"` })).join("")}`;
}

function tableMarkup(game, seat) {
  const { ui } = table;
  return [2, 1, 0]
    .map(
      (level) => `
      <div class="pg-row" role="group" aria-label="Przepisy ${POZIOMY[level]}">
        <button type="button" class="pg-deck" data-deck="${level}" data-focus="deck-${level}" ${game.decks[level].length ? "" : "disabled"} aria-label="Stos: przepisy ${POZIOMY[level]}, zostało ${game.decks[level].length}">
          <span class="pg-dots" aria-hidden="true">${"<i></i>".repeat(level + 1)}</span><b>${game.decks[level].length}</b>
        </button>
        ${game.table[level].map((card) => cardMarkup(card, { affordable: Boolean(seat) && card !== null && Z.canAfford(seat, card), fresh: ui.fresh?.has(card) })).join("")}
      </div>`,
    )
    .join("");
}

// ---------- Własna kuchnia ----------
// Jedna kolumna to jeden składnik: na górze ile leży na stole, niżej ile mam i ilu mam dostawców.

const pickedCount = (c) => table.ui.picked.filter((x) => x === c).length;

function kitchenMarkup(game, seat, mine) {
  const { ui } = table;
  const have = Z.suppliers(seat);
  const total = Z.sum(seat.tokens);
  const choosing = mine && game.step === "move";
  const ready = choosing && Z.validTake(game.bank, ui.picked);
  const action =
    mine && game.step === "discard"
      ? '<button type="button" class="btn pg-act" data-do="discard" data-focus="act">Oddaj nadmiar</button>'
      : mine && game.step === "guest"
        ? '<button type="button" class="btn pg-act" data-do="guest" data-focus="act">Wybierz gościa</button>'
        : `<button type="button" class="btn pg-act" data-do="take" data-focus="act" ${ready ? "" : "disabled"}
            aria-label="Weź składniki${ui.picked.length ? `: ${ui.picked.map((c) => SKLADNIKI[c].acc).join(", ")}` : ""}">Weź ${ui.picked.length ? ui.picked.map(icon).join("") : "składniki"}</button>`;
  return `
    <div class="pg-me">
      <p class="pg-mystars" aria-label="${stars(Z.starsOf(seat))}">${star}<b>${Z.starsOf(seat)}</b></p>
      <button type="button" class="btn-quiet btn-small" data-do="book" data-focus="book">Zeszyt ${seat.book.length}/${Z.MAX_BOOK}${seat.book.some((card) => Z.canAfford(seat, card)) ? ' <span class="pg-ready" title="Stać cię na przepis z zeszytu">stać cię</span>' : ""}</button>
      ${action}
    </div>
    <div class="pg-grid">
      ${SKLADNIKI.map(({ name }, c) => {
        const chosen = pickedCount(c);
        const joker = c === OKRASA;
        return `
        <div class="pg-col is-${c}">
          <button type="button" class="pg-token is-${c} ${chosen ? "is-picked" : ""}" data-token="${c}" data-focus="token-${c}" ${choosing && !joker && game.bank[c] ? "" : "disabled"}
            aria-pressed="${chosen > 0}" aria-label="${name}: na stole ${game.bank[c]}, masz ${seat.tokens[c]}${joker ? "" : `, dostawców ${have[c]}`}">
            ${icon(c)}<b>${game.bank[c] - chosen}</b>${chosen ? `<i>+${chosen}</i>` : ""}
          </button>
          <span class="pg-have" aria-hidden="true">${seat.tokens[c]}</span>
          <span class="pg-supply" aria-hidden="true">${joker ? "" : have[c]}</span>
        </div>`;
      }).join("")}
      <span class="pg-tag is-1" aria-hidden="true">na stole</span>
      <span class="pg-tag is-2" aria-hidden="true">masz ${total}/${Z.MAX_TOKENS}</span>
      <span class="pg-tag is-3" aria-hidden="true">dostawcy</span>
    </div>`;
}

// Dla telewizora i osób, które tylko oglądają.
const bankMarkup = (game) => `
  <div class="pg-grid is-bank">
    ${SKLADNIKI.map(({ name }, c) => `<div class="pg-col"><span class="pg-token is-${c}" aria-label="${name}: na stole ${game.bank[c]}">${icon(c)}<b>${game.bank[c]}</b></span></div>`).join("")}
    <span class="pg-tag is-1" aria-hidden="true">na stole</span>
  </div>`;

function pickToken(c) {
  const { ui, state } = table;
  const { bank } = state.game;
  const count = pickedCount(c);
  const pair = ui.picked.length === 2 && ui.picked[0] === ui.picked[1];
  if (pair) ui.picked = count ? [] : [c];
  else if (count) ui.picked = ui.picked.length === 1 && bank[c] >= 4 ? [c, c] : ui.picked.filter((x) => x !== c);
  else if (ui.picked.length < 3) ui.picked = [...ui.picked, c];
  else ui.picked = [...ui.picked.slice(1), c];
  table.render();
}

// ---------- Kartka na dole ekranu ----------
// ui.sheet: { kind: "card", card, pay } | { kind: "deck", level } | { kind: "book" } | { kind: "rival", id }
//         | { kind: "guestinfo", guest } | { kind: "log" } | { kind: "discard", give } | { kind: "guest" }

function openSheet(sheet) {
  table.ui.sheet = sheet;
  drawSheet();
  const el = app.querySelector(".pg-sheet");
  if (!el.open) el.showModal();
  el.scrollTop = 0;
}

function closeSheet() {
  table.ui.sheet = null;
  app.querySelector(".pg-sheet")?.close();
}

function drawSheet() {
  const { ui, state } = table;
  if (!ui.sheet) return;
  const top = ui.sheet.kind === "card" ? `przepis ${POZIOM_JEDEN[PRZEPISY[ui.sheet.card].level]}` : "";
  fill(
    "sheet",
    `<div class="pg-sheet-top"><span>${top}</span><button type="button" class="btn-quiet btn-small" data-do="close" data-focus="close">Zamknij</button></div>
     ${SHEETS[ui.sheet.kind](ui.sheet, state.game)}`,
  );
}

const stepper = (kind, c, value, min, max) => `
  <span class="pg-stepper">
    <button type="button" data-${kind}="${c}" data-by="-1" data-focus="${kind}-${c}-less" ${value > min ? "" : "disabled"} aria-label="${SKLADNIKI[c].name}: mniej">−</button>
    <output>${value}</output>
    <button type="button" data-${kind}="${c}" data-by="1" data-focus="${kind}-${c}-more" ${value < max ? "" : "disabled"} aria-label="${SKLADNIKI[c].name}: więcej">+</button>
  </span>`;

const SHEETS = {
  card(sheet, game) {
    const { me } = table;
    const { card } = sheet;
    const { name, level, gives, stars: worth, cost } = PRZEPISY[card];
    const seat = game.seats[me.id];
    const own = seat?.book.includes(card);
    const there = own || game.table[level].includes(card);
    const head = `
      <div class="pg-big gives-${gives}">
        <h2 id="pg-sheet-title">${escape(name)}</h2>
        <p>Dostawca: ${icon(gives)} <strong>${SKLADNIKI[gives].name}</strong></p>
        ${worth ? `<p>${stars(worth)} <span class="pg-big-stars">${star.repeat(worth)}</span></p>` : ""}
      </div>`;
    if (!there) return `${head}<p class="pg-note" role="status">Tego przepisu już nie ma na stole.</p>`;
    if (!seat) return `${head}<p class="pg-note">Koszt: ${tokensMarkup(cost)}</p>`;

    const discount = Z.suppliers(seat);
    const price = Z.priceFor(seat, card);
    const missing = Z.missingFor(seat, card);
    const affordable = Z.canAfford(seat, card);
    if (affordable && (!sheet.pay || !Z.validPay(seat, card, sheet.pay))) sheet.pay = Z.suggestPay(seat, card);
    if (!affordable) sheet.pay = null;
    const { pay } = sheet;
    // Ile składnika można dać, zamieniając go z okrasą. Bez takiej możliwości nie ma czego przestawiać.
    const least = (c) => Math.max(0, pay[c] - (seat.tokens[OKRASA] - pay[OKRASA]));
    const most = (c) => Math.min(price[c], seat.tokens[c], pay[c] + pay[OKRASA]);
    const swappable = affordable && price.some((n, c) => n && least(c) < most(c));
    const rows = cost
      .map((n, c) => {
        if (!n) return "";
        const last = pay
          ? swappable && price[c]
            ? stepper("pay", c, pay[c], least(c), most(c))
            : `<b>${pay[c]}</b>`
          : missing[c]
            ? `<b class="is-missing">brakuje ${missing[c]}</b>`
            : "<b>masz</b>";
        return `<tr><th scope="row">${icon(c)} ${SKLADNIKI[c].name}</th><td>${n}</td><td>${discount[c] ? `−${Math.min(n, discount[c])}` : "–"}</td><td>${last}</td></tr>`;
      })
      .join("");
    const myMove = game.turn === me.id && game.step === "move" && table.online;
    const short = Z.sum(missing) - seat.tokens[OKRASA];
    const jokers = pay?.[OKRASA] ? `<tr><th scope="row">${icon(OKRASA)} okrasa</th><td>–</td><td>–</td><td><b>${pay[OKRASA]}</b></td></tr>` : "";
    const why = !affordable
      ? `Brakuje jeszcze: ${pieces(short)}${seat.tokens[OKRASA] ? ", już z okrasą" : ""}.`
      : Z.sum(price) === 0
        ? "Dzięki dostawcom ten przepis jest za darmo."
        : pay[OKRASA]
          ? "Okrasa zastąpi to, czego brakuje."
          : "";
    return `${head}
      <table class="pg-pay"><thead><tr><th scope="col">Składnik</th><th scope="col">Koszt</th><th scope="col">Zniżka</th><th scope="col">${pay ? "Płacisz" : "U ciebie"}</th></tr></thead><tbody>${rows}${jokers}</tbody></table>
      ${why ? `<p class="pg-note" role="status">${why}</p>` : ""}
      <div class="pg-sheet-actions">
        <button type="button" class="btn" data-do="buy" data-focus="buy" ${myMove && affordable ? "" : "disabled"}>Kup</button>
        ${own ? "" : `<button type="button" class="btn-quiet" data-do="keep" data-focus="keep" ${myMove && seat.book.length < Z.MAX_BOOK ? "" : "disabled"}>Do zeszytu${game.bank[OKRASA] ? " (+1 okrasa)" : ""}</button>`}
      </div>
      ${myMove ? (own || seat.book.length < Z.MAX_BOOK ? "" : '<p class="pg-note">Zeszyt jest pełny.</p>') : `<p class="pg-note">${game.turn === me.id ? "" : "Ruch zrobisz w swojej turze."}</p>`}`;
  },

  deck({ level }, game) {
    const seat = game.seats[table.me.id];
    const myMove = seat && game.turn === table.me.id && game.step === "move" && table.online;
    const full = seat?.book.length >= Z.MAX_BOOK;
    return `
      <h2 id="pg-sheet-title">Stos: przepisy ${POZIOMY[level]}</h2>
      <p>Zostało: ${game.decks[level].length}. Możesz wziąć wierzchni przepis do zeszytu w ciemno. Inni zobaczą tylko, z którego stosu pochodzi.</p>
      ${seat ? `<div class="pg-sheet-actions"><button type="button" class="btn" data-do="blind" data-focus="blind" ${myMove && !full && game.decks[level].length ? "" : "disabled"}>Weź w ciemno${game.bank[OKRASA] ? " (+1 okrasa)" : ""}</button></div>` : ""}
      ${full ? '<p class="pg-note">Zeszyt jest pełny.</p>' : ""}`;
  },

  book(_, game) {
    const seat = game.seats[table.me.id];
    return `
      <h2 id="pg-sheet-title">Twój zeszyt</h2>
      <p>${seat.book.length ? "Tych przepisów nikt ci nie zabierze. Dotknij, żeby kupić." : "Pusto. Dotknij przepisu na stole i wybierz „Do zeszytu”, żeby nikt go nie podkupił."}</p>
      <div class="pg-hand">${seat.book.map((card) => cardMarkup(card, { affordable: Z.canAfford(seat, card) })).join("")}</div>`;
  },

  rival({ id }, game) {
    const seat = game.seats[id];
    if (!seat) return '<h2 id="pg-sheet-title">Ta osoba już nie gra</h2>';
    const have = Z.suppliers(seat);
    const books = seat.book.map((card) => (seat.blind.includes(card) ? `${POZIOM_JEDEN[PRZEPISY[card].level]} (w ciemno)` : POZIOM_JEDEN[PRZEPISY[card].level]));
    return `
      <h2 id="pg-sheet-title">${escape(table.nameOf(id))}</h2>
      <p>${stars(Z.starsOf(seat))}, ${recipes(seat.cards.length)}, składników: ${Z.sum(seat.tokens)}.</p>
      <table class="pg-pay"><thead><tr><th scope="col">Składnik</th><th scope="col">Ma</th><th scope="col">Dostawcy</th></tr></thead><tbody>
        ${SKLADNIKI.map(({ name }, c) => `<tr><th scope="row">${icon(c)} ${name}</th><td>${seat.tokens[c]}</td><td>${c === OKRASA ? "–" : have[c]}</td></tr>`).join("")}
      </tbody></table>
      <p class="pg-note">Zeszyt: ${books.length ? books.join(", ") : "pusty"}.${seat.guests.length ? ` Goście: ${seat.guests.map((guest) => GOSCIE[guest].name).join(", ")}.` : ""}</p>`;
  },

  guestinfo({ guest }, game) {
    const seat = game.seats[table.me.id];
    const have = seat && Z.suppliers(seat);
    const { name, needs } = GOSCIE[guest];
    return `
      <h2 id="pg-sheet-title">${escape(name)}</h2>
      <p>Przyjdzie na koniec tury do lokalu, który ma tylu dostawców. Daje 3 gwiazdki.</p>
      <table class="pg-pay"><thead><tr><th scope="col">Dostawcy</th><th scope="col">Chce</th>${have ? '<th scope="col">Masz</th>' : ""}</tr></thead><tbody>
        ${needs.map((n, c) => (n ? `<tr><th scope="row">${icon(c)} ${SKLADNIKI[c].name}</th><td>${n}</td>${have ? `<td><b>${have[c]}</b></td>` : ""}</tr>` : "")).join("")}
      </tbody></table>`;
  },

  log(_, game) {
    return `
      <h2 id="pg-sheet-title">Ostatnie ruchy</h2>
      ${game.log.length ? `<ol class="pg-log" reversed>${[...game.log].reverse().map((entry) => `<li>${entryText(entry)}</li>`).join("")}</ol>` : "<p>Nic się jeszcze nie wydarzyło.</p>"}`;
  },

  discard(sheet, game) {
    const seat = game.seats[table.me.id];
    const extra = Math.max(0, Z.sum(seat.tokens) - Z.MAX_TOKENS);
    const chosen = Z.sum(sheet.give);
    return `
      <h2 id="pg-sheet-title">Oddaj ${pieces(extra)}</h2>
      <p>Na koniec tury możesz mieć najwyżej ${Z.MAX_TOKENS} składników. Wybierz, co wraca na stół.</p>
      <table class="pg-pay"><thead><tr><th scope="col">Składnik</th><th scope="col">Masz</th><th scope="col">Oddajesz</th></tr></thead><tbody>
        ${SKLADNIKI.map(({ name }, c) => (seat.tokens[c] ? `<tr><th scope="row">${icon(c)} ${name}</th><td>${seat.tokens[c]}</td><td>${stepper("give", c, sheet.give[c], 0, chosen < extra ? seat.tokens[c] : sheet.give[c])}</td></tr>` : "")).join("")}
      </tbody></table>
      <div class="pg-sheet-actions"><button type="button" class="btn" data-do="give" data-focus="give" ${chosen === extra && table.online ? "" : "disabled"}>Oddaję (${chosen} z ${extra})</button></div>`;
  },

  guest(_, game) {
    return `
      <h2 id="pg-sheet-title">Kto wchodzi pierwszy?</h2>
      <p>Pasuje kilku gości, a na turę przychodzi jeden.</p>
      <div class="pg-choices">${Z.waitingGuests(game, table.me.id).map((guest) => `<button type="button" class="btn" data-welcome="${guest}" aria-label="${escape(guestLabel(guest))}">${escape(GOSCIE[guest].name)}</button>`).join("")}</div>`;
  },
};

// ---------- Dotknięcia ----------

function onClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const { ui, state } = table;
  const { game } = state;
  const data = button.dataset;
  if (data.token) pickToken(Number(data.token));
  else if (data.card) openSheet({ kind: "card", card: Number(data.card) });
  else if (data.deck) openSheet({ kind: "deck", level: Number(data.deck) });
  else if (data.rival) openSheet({ kind: "rival", id: data.rival });
  else if (data.guest) openSheet({ kind: "guestinfo", guest: Number(data.guest) });
  else if (data.welcome) act({ t: "guest", guest: Number(data.welcome) });
  else if (data.pay) {
    // Każdy składnik mniej to jedna okrasa więcej i na odwrót.
    const c = Number(data.pay);
    const by = Number(data.by);
    ui.sheet.pay = ui.sheet.pay.map((n, i) => (i === c ? n + by : i === OKRASA ? n - by : n));
    drawSheet();
  } else if (data.give) {
    ui.sheet.give = ui.sheet.give.map((n, i) => (i === Number(data.give) ? n + Number(data.by) : n));
    drawSheet();
  } else if (data.tour) stepTour(data.tour === "next");
  else if (data.do) DO[data.do]?.(game);
}

const act = (action) => {
  closeSheet();
  table.play(action);
};

const DO = {
  close: closeSheet,
  log: () => openSheet({ kind: "log" }),
  book: () => openSheet({ kind: "book" }),
  guest: () => openSheet({ kind: "guest" }),
  discard: () => openSheet({ kind: "discard", give: [0, 0, 0, 0, 0, 0] }),
  take: () => act({ t: "take", colors: table.ui.picked }),
  buy: () => act({ t: "buy", card: table.ui.sheet.card, pay: table.ui.sheet.pay }),
  keep: () => act({ t: "book", card: table.ui.sheet.card }),
  blind: () => act({ t: "book", level: table.ui.sheet.level }),
  give: () => act({ t: "discard", tokens: table.ui.sheet.give }),
};

// ---------- Samouczek w pierwszej partii ----------

const TOUR = [
  { part: "table", text: "To jest stół z przepisami: na dole tanie, na górze popisowe. Na karcie widzisz gwiazdki, składnik, którego dostawcę daje, i koszt." },
  { part: "kitchen", text: "Tu jest twoja kuchnia. W swojej turze dotknij trzech różnych składników z górnego rzędu i naciśnij „Weź”. Dwa takie same możesz wziąć, gdy leżą co najmniej cztery." },
  { part: "table", text: "Przepis w grubej ramce możesz od razu kupić. Dostawca zostaje na zawsze i obniża cenę następnych przepisów o jeden swój składnik." },
  { part: "guests", text: `Goście przychodzą sami, gdy masz dostawców, których chcą. Każdy daje 3 gwiazdki. Kto ma ${Z.GOAL} gwiazdek, kończy grę.` },
];

function drawTour() {
  const { ui } = table;
  const el = app.querySelector('[data-part="tour"]');
  const step = ui.tour === null ? null : TOUR[ui.tour];
  el.hidden = !step;
  app.querySelectorAll("[data-tour]").forEach((part) => part.classList.toggle("is-toured", Boolean(step) && part.dataset.tour === step.part));
  if (step)
    fill(
      "tour",
      `<p><strong>${ui.tour + 1} z ${TOUR.length}.</strong> ${step.text}</p>
       <div><button type="button" class="btn btn-small" data-tour="next" data-focus="tour">${ui.tour + 1 === TOUR.length ? "Gramy" : "Dalej"}</button>
       ${ui.tour + 1 === TOUR.length ? "" : '<button type="button" class="pg-skip" data-tour="skip">Pomiń samouczek</button>'}</div>`,
    );
}

function stepTour(next) {
  const { ui } = table;
  ui.tour = next && ui.tour + 1 < TOUR.length ? ui.tour + 1 : null;
  if (ui.tour === null) writeJson(localStorage, TOUR_KEY, true);
  drawTour();
}

// ---------- Koniec ----------

function renderEnd() {
  const { state, me } = table;
  const { game } = state;
  const rows = Z.standings(game);
  const names = game.winners.map((id) => escape(table.nameOf(id)));
  const mine = game.winners.includes(me.id);
  const title = mine ? (names.length > 1 ? "Remis na szczycie!" : "Wygrywasz!") : names.length > 1 ? `Remis: ${names.join(" i ")}` : `Wygrywa ${names[0]}`;
  const tie = rows.length > 1 && rows[0].stars === rows[1].stars && rows[0].cards !== rows[1].cards;
  table.paint(`
    ${sprite}
    <section class="pg-end">
      <h1 class="end-title">${title}</h1>
      <p class="end-lede">Po ${game.round} ${plural(game.round, "rundzie", "rundach", "rundach")}.${tie ? " Gwiazdek jest tyle samo, więc liczy się mniej kupionych przepisów." : ""}</p>
      <ol class="standings">
        ${rows.map((row) => `<li class="${row.id === me.id ? "is-me" : ""}"><span class="st-place">${row.place}.</span><span class="st-name">${escape(table.nameOf(row.id))} <small>${recipes(row.cards)}</small></span><strong>${stars(row.stars)}</strong></li>`).join("")}
      </ol>
      <div class="start-bar">
        ${table.isScreen ? '<p class="start-note">Nową grę zaczyna któryś z graczy na swoim telefonie.</p>' : `<button type="button" class="btn btn-big" id="lobby" ${table.online ? "" : "disabled"}>Jeszcze raz</button>`}
      </div>
      ${rows
        .map(({ id }) => {
          const seat = game.seats[id];
          const best = [...seat.cards].sort((a, b) => PRZEPISY[b].stars - PRZEPISY[a].stars).slice(0, 4);
          return best.length
            ? `<h2 class="pg-sub">Menu: ${escape(table.nameOf(id))}</h2>
               <ul class="pg-menu">${best.map((card) => `<li>${icon(PRZEPISY[card].gives)} ${escape(PRZEPISY[card].name)}</li>`).join("")}${seat.guests.map((guest) => `<li>${star} ${escape(GOSCIE[guest].name)}</li>`).join("")}</ul>`
            : "";
        })
        .join("")}
      ${table.shareBox()}
    </section>`);
  table.bindShare();
  app.querySelector("#lobby")?.addEventListener("click", () => table.dispatch({ t: "lobby" }));
}

function render() {
  const { phase } = table.state;
  if (phase === "lobby") renderLobby();
  else if (phase === "end") renderEnd();
  else renderPlay();
}

table.run();
