// Czat w pokoju gry na kilku urządzeniach: krótkie wiadomości tekstowe (Bitwa, Statki, Rębajły).
//
// Wiadomości są we wspólnym stanie pokoju, a dopisuje je tam reduktor gry:
//   case "chat": return { ...state, chat: addMessage(state.chat, { id: action.id, seat, text: action.text }) };
//
// Na telefonie:
//   const outbox = createOutbox((message) => room.dispatch({ t: "chat", by: me.id, ...message }));
//   const chat = mountChat({ root, tools, send: (text) => outbox.add(text), onMessage: () => play("message") });
//   chat.update({ messages, pending: outbox.waiting, canWrite, author: (message) => ({ name, color, mine }) });
//   chat.toggle();
// update() można wołać co klatkę, bo ekran zmienia się tylko, gdy trzeba.
//
// Wygląd jest w assets/css/chat.css, a miejsce przycisku i dymków ustala gra.

export const MAX_TEXT = 120;
const MAX_CHAT = 40;       // tyle ostatnich wiadomości pamięta pokój
const SHOW_FOR = 7000;     // jak długo nowa wiadomość widać na ekranie, gdy czat jest zamknięty
const RESEND_AFTER = 3000; // po tylu ms bez potwierdzenia wiadomość idzie jeszcze raz

// ---------- Wiadomości (czyste funkcje, bez ekranu) ----------

// Sam tekst w jednej linii, bez emotek (z całymi sekwencjami: odcienie skóry, flagi, złączenia).
const EMOJI = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u20e3\ufe0e\ufe0f\u{e0020}-\u{e007f}]/gu;
const withoutEmoji = (text) => String(text ?? "").replace(EMOJI, "");
const cleanText = (text) => [...withoutEmoji(text).replace(/[\s\p{Cc}]+/gu, " ").trim()].slice(0, MAX_TEXT).join("");

// Lista z dopisaną wiadomością. Gdy nie ma czego dopisać, zwraca tę samą listę: telefon powtarza
// wiadomość do skutku, więc ta sama może przyjść dwa razy.
export function addMessage(chat, message) {
  const id = String(message.id).slice(0, 20);
  const text = cleanText(message.text);
  if (!text || chat.some((m) => m.id === id)) return chat;
  return [...chat, { ...message, id, text }].slice(-MAX_CHAT);
}

// Wiadomości, których nie ma jeszcze w stanie pokoju. Wysłana tuż przed zerwaniem połączenia
// mogłaby przepaść, więc flush(), wołane co chwilę przy działającym połączeniu, powtarza je do skutku.
export function createOutbox(dispatch) {
  const outbox = {
    waiting: [],
    add(text) {
      const id = [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, "0")).join("");
      outbox.waiting.push({ id, text, sentAt: performance.now() });
      dispatch({ id, text });
    },
    flush(messages) {
      const now = performance.now();
      outbox.waiting = outbox.waiting.filter((m) => !messages.some((known) => known.id === m.id));
      for (const message of outbox.waiting) {
        if (now - message.sentAt < RESEND_AFTER) continue;
        message.sentAt = now;
        dispatch({ id: message.id, text: message.text });
      }
    },
  };
  return outbox;
}

// ---------- Ekran ----------

const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17h-8l-5 4.5V17H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4Z" fill="currentColor"/></svg>`;

// root: tu trafia okno czatu i dymki, tools: tu trafia przycisk.
export function mountChat({ root, tools, send, onMessage = () => {} }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "round chat-button";
  button.innerHTML = `${ICON}<span class="chat-unread" hidden></span>`;
  tools.append(button);

  const feed = document.createElement("div");
  feed.className = "chat-feed";
  feed.setAttribute("role", "log");
  const panel = document.createElement("section");
  panel.className = "chat";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Czat");
  panel.innerHTML = `
    <div class="chat-head"><h2>Czat</h2><button type="button" class="round chat-close" aria-label="Zamknij czat">✕</button></div>
    <ol class="chat-log"></ol>
    <p class="chat-note" hidden></p>
    <form class="chat-form" novalidate>
      <label class="sr" for="chat-text">Wiadomość</label>
      <input class="text-input" id="chat-text" name="text" maxlength="${MAX_TEXT}" autocomplete="off" enterkeyhint="send" placeholder="Napisz wiadomość">
      <button type="submit" class="btn">Wyślij</button>
    </form>`;
  root.append(feed, panel);

  const log = panel.querySelector(".chat-log");
  const form = panel.querySelector(".chat-form");
  const noteLine = panel.querySelector(".chat-note");
  const unreadMark = button.querySelector(".chat-unread");
  let seen = null;   // identyfikatory wiadomości, które już tu były (null: jeszcze nic nie wczytano)
  let shown = "";
  let unread = 0;

  function paintUnread() {
    unreadMark.textContent = unread > 9 ? "9+" : String(unread);
    unreadMark.hidden = !unread;
    button.setAttribute("aria-label", unread ? `Czat, nowe wiadomości: ${unread}` : "Czat");
    button.setAttribute("aria-expanded", String(!panel.hidden));
  }

  function toggle(open = panel.hidden) {
    if (open === !panel.hidden) return;
    panel.hidden = !open;
    if (open) {
      unread = 0;
      feed.replaceChildren();
      log.scrollTop = log.scrollHeight;
      if (!form.hidden) form.text.focus({ preventScroll: true });
    } else if (panel.contains(document.activeElement)) {
      document.activeElement.blur();
    }
    paintUnread();
  }

  const line = (tag, text, { name, color }) => {
    const el = document.createElement(tag);
    const who = document.createElement("b");
    who.style.color = color;
    who.textContent = name;
    el.append(who, ` ${text}`);
    return el;
  };

  // messages: wiadomości z pokoju, pending: moje jeszcze niedostarczone, canWrite: false u widza,
  // author: kto napisał wiadomość ({ name, color, mine }, dla niedostarczonych dostaje null), note: uwaga nad polem.
  function update({ messages, pending, canWrite, author, note = "" }) {
    const known = new Set(messages.map((m) => m.id));
    const waiting = canWrite ? pending.filter((m) => !known.has(m.id)) : [];
    const lines = messages.map((m) => ({ id: m.id, text: m.text, by: author(m) }));
    const key = JSON.stringify([lines, waiting.map((m) => m.id), canWrite, note]);
    if (key === shown) return;
    shown = key;
    form.hidden = !canWrite;
    noteLine.textContent = note;
    noteLine.hidden = !note;

    const fresh = seen ? lines.filter((m) => !seen.has(m.id) && !m.by.mine) : [];
    seen = known;
    if (fresh.length) onMessage();
    if (panel.hidden) {
      unread += fresh.length;
      for (const message of fresh) {
        const el = line("p", message.text, message.by);
        feed.append(el);
        while (feed.children.length > 3) feed.firstChild.remove();
        setTimeout(() => el.remove(), SHOW_FOR);
      }
      paintUnread();
    }

    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.replaceChildren(
      ...lines.map((m) => line("li", m.text, m.by)),
      ...waiting.map((m) => {
        const el = line("li", m.text, author(null));
        el.className = "is-waiting";
        return el;
      }),
    );
    if (!log.children.length) log.innerHTML = '<li class="chat-empty">Jeszcze nikt nic nie napisał.</li>';
    if (atEnd || waiting.length) log.scrollTop = log.scrollHeight;
  }

  button.addEventListener("click", () => toggle());
  panel.querySelector(".chat-close").addEventListener("click", () => toggle(false));
  panel.addEventListener("keydown", (event) => {
    if (event.key === "Escape") toggle(false);
  });
  // Emotki znikają od razu przy pisaniu, żeby było widać, co naprawdę pójdzie.
  form.text.addEventListener("input", (event) => {
    if (event.isComposing) return;
    const plain = withoutEmoji(form.text.value);
    if (plain !== form.text.value) form.text.value = plain;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = cleanText(form.text.value);
    form.text.value = "";
    if (text) send(text);
  });

  // Klawiatura telefonu zasłania dół ekranu, a przy przewijanej stronie przesuwa też widoczną część.
  // Czat mieści się w tym, co zostało widoczne: --seen to wysokość, --seen-top przesunięcie od góry.
  const seenArea = window.visualViewport;
  const fit = () => {
    if (!root.isConnected) {
      seenArea.removeEventListener("resize", fit);
      seenArea.removeEventListener("scroll", fit);
      return;
    }
    const height = `${Math.round(seenArea.height)}px`;
    const resized = root.style.getPropertyValue("--seen") !== height;
    root.style.setProperty("--seen", height);
    root.style.setProperty("--seen-top", `${Math.max(0, Math.round(seenArea.offsetTop))}px`);
    if (resized) log.scrollTop = log.scrollHeight;
  };
  seenArea?.addEventListener("resize", fit);
  seenArea?.addEventListener("scroll", fit);

  paintUnread();
  return { update, toggle };
}
