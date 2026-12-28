// Czat Bitwy: krótkie wiadomości tekstowe. Same wiadomości są we wspólnym stanie pokoju (pokoj.js).
//
//   const chat = mountChat(arena, { send: (text) => { ... } });
//   chat.update({ messages, pending, mine, author });   // co klatkę; ekran zmienia się tylko, gdy trzeba
//   chat.toggle();

import { play } from "./dzwieki.js";
import { TEAM_COLOR } from "./rysowanie.js";
import { MAX_TEXT, cleanText, withoutEmoji } from "./pokoj.js";

const SHOW_FOR = 7000; // jak długo nowa wiadomość widać na mapie, gdy czat jest zamknięty

const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17h-8l-5 4.5V17H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4Z" fill="currentColor"/></svg>`;

export function mountChat(root, { send }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "round chat-button";
  button.innerHTML = `${ICON}<span class="chat-unread" hidden></span>`;
  root.querySelector(".tools").append(button);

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
    <form class="chat-form" novalidate>
      <label class="sr" for="chat-text">Wiadomość</label>
      <input class="text-input" id="chat-text" name="text" maxlength="${MAX_TEXT}" autocomplete="off" enterkeyhint="send" placeholder="Napisz wiadomość">
      <button type="submit" class="btn">Wyślij</button>
    </form>`;
  root.append(feed, panel);

  const log = panel.querySelector(".chat-log");
  const form = panel.querySelector(".chat-form");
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

  const line = (tag, message, author) => {
    const el = document.createElement(tag);
    const name = document.createElement("b");
    name.style.color = TEAM_COLOR[message.seat];
    name.textContent = author(message.seat);
    el.append(name, ` ${message.text}`);
    return el;
  };

  // messages: wiadomości z pokoju, pending: moje jeszcze niedostarczone, mine: moje miejsce (null u widza).
  function update({ messages, pending, mine, author }) {
    const known = new Set(messages.map((m) => m.id));
    const waiting = pending.filter((m) => !known.has(m.id));
    const key = JSON.stringify([messages.map((m) => m.id), waiting.map((m) => m.id), mine, author("a"), author("b")]);
    if (key === shown) return;
    shown = key;
    form.hidden = !mine;

    const fresh = seen ? messages.filter((m) => !seen.has(m.id) && m.seat !== mine) : [];
    seen = known;
    if (fresh.length) play("message");
    if (panel.hidden) {
      unread += fresh.length;
      for (const message of fresh) {
        const el = line("p", message, author);
        feed.append(el);
        while (feed.children.length > 3) feed.firstChild.remove();
        setTimeout(() => el.remove(), SHOW_FOR);
      }
      paintUnread();
    }

    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    log.replaceChildren(
      ...messages.map((m) => line("li", m, author)),
      ...waiting.map((m) => {
        const el = line("li", { ...m, seat: mine }, author);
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

  // Klawiatura telefonu zasłania dół ekranu: czat mieści się w tym, co zostało widoczne.
  const seenArea = window.visualViewport;
  const fit = () => {
    if (!root.isConnected) return seenArea.removeEventListener("resize", fit);
    root.style.setProperty("--seen", `${Math.round(seenArea.height)}px`);
    log.scrollTop = log.scrollHeight;
  };
  seenArea?.addEventListener("resize", fit);

  paintUnread();
  return { update, toggle };
}
