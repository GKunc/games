// Lista otwartych pokoi i zakładanie pokoju (z hasłem albo bez) dla gier na kilku telefonach.
// Wspólne dla gier opartych na sync.js. Użycie na ekranie startowym gry:
//
//   mountLobby(element, {
//     game: "kryptonim",          // ta sama nazwa co w roomId: `${game}-${kod}`
//     newCode: () => "K7Q2",      // kod nowego pokoju
//     capacity: 2,                // opcjonalnie: ile osób mieści gra (np. Statki), żeby oznaczyć komplet
//   });
//
// Wejście do pokoju to zmiana adresu na #gra=KOD, tak jak przy linku do gry.
// Zaproszenie w ramce z kodem gry (.share): qrTile(kod) to widoczny kod QR na czas czekania na graczy,
// a qrButton() to przycisk do ramki w trakcie gry. Oba powiększają kod po dotknięciu, bez podpinania.
//
// Gdy pokój ma hasło, gra pokazuje passwordPrompt(...) i wywołuje room.unlock(hasło).

import { listRooms, prepareRoom } from "./sync.js";
import { qrSvg } from "./qr.js";

const REFRESH_EVERY = 5000;

const escape = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function people(n) {
  const tens = n % 100;
  const units = n % 10;
  if (n === 1) return "1 osoba";
  return units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? `${n} osoby` : `${n} osób`;
}

const LOCK_ICON = `<svg class="room-lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/></svg>`;

function roomItem(room, capacity) {
  const name = room.name || `Pokój ${room.code}`;
  const full = capacity && room.devices >= capacity;
  const meta = [
    room.locked ? `${LOCK_ICON}z hasłem` : "bez hasła",
    people(room.devices),
    full ? "komplet, możesz oglądać" : "",
  ].filter(Boolean);
  return `<li><a class="room${full ? " is-full" : ""}" href="#gra=${escape(room.code)}">
      <span class="room-name">${escape(name)}</span>
      <span class="room-meta">${meta.join('<span aria-hidden="true"> · </span>')}</span>
    </a></li>`;
}

export function mountLobby(el, { game, newCode, capacity = 0 }) {
  el.innerHTML = `
    <section class="lobby" aria-labelledby="lobby-title-${game}">
      <h2 class="lobby-title" id="lobby-title-${game}">Otwarte pokoje</h2>
      <ul class="room-list" aria-live="polite"></ul>
      <p class="lobby-note">Wczytywanie listy pokoi…</p>
    </section>
    <form class="room-create" novalidate>
      <h2 class="lobby-title">Nowy pokój</h2>
      <div class="room-fields">
        <div class="room-field">
          <label class="field-label" for="room-name-${game}">Nazwa pokoju <span class="field-hint">(nieobowiązkowa)</span></label>
          <input class="text-input" id="room-name-${game}" name="name" maxlength="40" autocomplete="off" placeholder="np. Wieczór u Ani">
        </div>
        <div class="room-field">
          <label class="field-label" for="room-password-${game}">Hasło <span class="field-hint">(puste: każdy może wejść)</span></label>
          <input class="text-input" id="room-password-${game}" name="password" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="bez hasła">
        </div>
      </div>
      <button type="submit" class="btn btn-big">Załóż pokój</button>
    </form>`;

  const list = el.querySelector(".room-list");
  const note = el.querySelector(".lobby-note");
  let timer = null;
  let shown = "";

  async function refresh() {
    clearTimeout(timer);
    if (!el.isConnected) return;
    const rooms = await listRooms(game);
    if (!el.isConnected) return;
    const html = rooms ? rooms.map((room) => roomItem(room, capacity)).join("") : "";
    // Bez przerysowania, gdy nic się nie zmieniło: nie gubi fokusu ani przewinięcia.
    if (html !== shown) list.innerHTML = shown = html;
    list.hidden = !html;
    note.textContent = rooms
      ? rooms.length
        ? ""
        : "Nikt teraz nie czeka w pokoju. Załóż własny, a inni zobaczą go na tej liście."
      : "Lista pokoi jest teraz niedostępna. Załóż pokój i podaj innym kod albo link.";
    note.hidden = !note.textContent;
    if (document.visibilityState === "visible") timer = setTimeout(refresh, REFRESH_EVERY);
  }

  const onVisible = () => {
    if (!el.isConnected) return document.removeEventListener("visibilitychange", onVisible);
    if (document.visibilityState === "visible") refresh();
  };
  document.addEventListener("visibilitychange", onVisible);
  refresh();

  el.querySelector(".room-create").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = newCode();
    await prepareRoom(`${game}-${code}`, { name: form.name.value, password: form.password.value });
    location.hash = `gra=${code}`;
  });
}

// Formularz hasła dla pokoju, do którego to urządzenie nie ma wstępu.
// Zwraca HTML, a bindPasswordPrompt podpina go do room.unlock.
export function passwordPrompt(code, { wrongPassword = false } = {}) {
  return `
    <section class="join room-locked">
      <p class="share-code">Gra <span class="code">${escape(code)}</span></p>
      <h1 class="join-title">Pokój z hasłem</h1>
      <form class="password-form" novalidate>
        <label class="field-label" for="room-password">Podaj hasło tego pokoju.</label>
        <div class="join-row">
          <input class="text-input" id="room-password" name="password" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="room-password-error">
          <button type="submit" class="btn">Wejdź</button>
        </div>
        <p class="form-error" id="room-password-error" role="alert">${wrongPassword ? "To hasło nie pasuje. Spróbuj jeszcze raz." : ""}</p>
      </form>
      <a class="btn-quiet" href="#">Wróć do listy pokoi</a>
    </section>`;
}

export function bindPasswordPrompt(root, room) {
  const form = root.querySelector(".password-form");
  if (!form) return;
  form.password.focus();
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const password = form.password.value;
    if (!password) {
      root.querySelector("#room-password-error").textContent = "Wpisz hasło.";
      form.password.focus();
      return;
    }
    form.querySelector("button").disabled = true;
    room.unlock(password);
  });
}

// ---------- Kod QR z linkiem do pokoju ----------

const roomLink = (code) => `${location.origin}${location.pathname}#gra=${code}`;

// Gry przerysowują ekran przy każdym ruchu, więc ostatni kod zostaje w pamięci.
let drawn = { link: "", svg: "" };
function roomQr(code) {
  const link = roomLink(code);
  if (drawn.link !== link) drawn = { link, svg: qrSvg(link, "Kod QR z linkiem do pokoju") };
  return drawn.svg;
}

export const qrTile = (code) =>
  `<button type="button" class="qr-tile" data-qr="${escape(code)}" aria-label="Powiększ kod QR z linkiem do pokoju">${roomQr(code)}<span>Zeskanuj, żeby dołączyć</span></button>`;

export const qrButton = (code) => `<button type="button" class="btn-quiet" data-qr="${escape(code)}">Pokaż kod QR</button>`;

// Okno jest poza ekranem gry, więc przerysowanie go nie zamyka.
let qrDialog = null;
function openQr(code) {
  if (!qrDialog) {
    qrDialog = document.createElement("dialog");
    qrDialog.className = "qr-dialog";
    qrDialog.setAttribute("aria-label", "Kod QR z linkiem do pokoju");
    qrDialog.addEventListener("click", () => qrDialog.close());
    window.addEventListener("hashchange", () => qrDialog.close());
    document.body.append(qrDialog);
  }
  qrDialog.innerHTML = `${roomQr(code)}
    <p>Zeskanuj aparatem telefonu, żeby wejść do pokoju <span class="code">${escape(code)}</span></p>
    <button type="button" class="btn">Zamknij</button>`;
  qrDialog.showModal();
}
document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-qr]");
  if (button) openQr(button.dataset.qr);
});
