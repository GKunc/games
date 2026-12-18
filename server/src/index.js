// Serwer pokojów gry dla assets/js/sync.js (Cloudflare Workers + Durable Objects).
//
// Każdy pokój (np. „wieczor-gier-kryptonim-abcd”) to osobny Durable Object, do którego
// urządzenia łączą się przez WebSocket. Serwer nie zna zasad żadnej gry:
// - pierwsze urządzenie w pokoju zostaje gospodarzem i liczy stan gry (reduce w przeglądarce),
// - ruchy gości serwer przekazuje gospodarzowi, a stan od gospodarza rozsyła gościom,
// - ostatni stan zostaje na serwerze, więc gdy gospodarz zniknie, następne urządzenie
//   przejmuje jego rolę i gra toczy się dalej.
//
// Wiadomości serwer → urządzenie (JSON):
//   { type: "role", role: "host" | "client", state? }  rola urządzenia i ostatni znany stan
//   { type: "state", state }                           nowy stan (do gości)
//   { type: "action", action }                         ruch gościa (do gospodarza)
//   { type: "devices", devices }                       ile urządzeń jest w pokoju
// Urządzenie → serwer: { type: "state", state } od gospodarza, { type: "action", action } od gościa.
// Tekst „ping” dostaje odpowiedź „pong” bez budzenia pokoju (nie zużywa limitu zapytań).

import { DurableObject } from "cloudflare:workers";

const ROOM_ID = /^[a-z0-9_-]{1,100}$/;
const MAX_MESSAGE = 64 * 1024;
// Urządzenie, które tyle czasu nie wysłało „ping”, uznajemy za rozłączone (uśpiony telefon).
const SILENCE_LIMIT = 15_000;
// Jak często sprawdzać ciszę, gdy w pokoju są co najmniej dwa urządzenia.
const CHECK_EVERY = 10_000;
// Po tylu godzinach bez nikogo pokój zapomina stan gry.
const FORGET_AFTER = 6 * 60 * 60 * 1000;

const text = (body, status = 200) =>
  new Response(body + "\n", { status, headers: { "content-type": "text/plain; charset=utf-8" } });

function originAllowed(origin, allowed = "") {
  if (!origin) return false;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return allowed
    .split(",")
    .map((entry) => entry.trim())
    .includes(origin);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") return text("Wieczór Gier: serwer działa.");

    const match = url.pathname.match(/^\/room\/([^/]+)$/);
    if (!match || !ROOM_ID.test(match[1])) return text("Nie ma takiej strony.", 404);
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return text("Tu łączy się przez WebSocket.", 426);
    }
    if (!originAllowed(request.headers.get("Origin"), env.ALLOWED_ORIGINS)) {
      return text("Ta strona nie może korzystać z serwera.", 403);
    }
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  async fetch() {
    const pair = new WebSocketPair();
    const socket = pair[1];
    this.ctx.acceptWebSocket(socket);
    socket.serializeAttachment({ id: crypto.randomUUID(), joined: Date.now(), host: false });

    // Najpierw odcinamy uśpione urządzenia, żeby nowy gracz nie czekał na martwego gospodarza.
    const dropped = this.dropSilent();
    const host = await this.ensureHost(dropped);
    if (host !== socket) {
      const state = await this.ctx.storage.get("state");
      send(socket, { type: "role", role: "client", state });
    }
    this.announceDevices(dropped);
    await this.scheduleCheck();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async webSocketMessage(socket, message) {
    if (typeof message !== "string" || message.length > MAX_MESSAGE) {
      socket.close(1009, "Za duża wiadomość");
      return this.left([idOf(socket)]);
    }
    let data;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    const me = socket.deserializeAttachment();

    if (data?.type === "state" && me.host) {
      await this.ctx.storage.put("state", data.state);
      const out = JSON.stringify({ type: "state", state: data.state });
      for (const other of this.open([me.id])) other.send(out);
    } else if (data?.type === "action" && !me.host) {
      const host = await this.ensureHost();
      if (host && host !== socket) send(host, { type: "action", action: data.action });
    }
  }

  async webSocketClose(socket, code) {
    try {
      socket.close(code === 1005 || code === 1006 ? 1000 : code, "Do zobaczenia");
    } catch {
      // Już zamknięte.
    }
    await this.left([idOf(socket)]);
  }

  async webSocketError(socket) {
    await this.left([idOf(socket)]);
  }

  async alarm() {
    if (this.open().length === 0) {
      // Pokój od dawna pusty: zapominamy stan gry.
      await this.ctx.storage.deleteAll();
      return;
    }
    const dropped = this.dropSilent();
    if (dropped.length) await this.left(dropped);
    else await this.scheduleCheck();
  }

  // Otwarte połączenia, z pominięciem tych o podanych identyfikatorach.
  open(except = []) {
    return this.ctx
      .getWebSockets()
      .filter((socket) => socket.readyState === WebSocket.READY_STATE_OPEN && !except.includes(idOf(socket)));
  }

  dropSilent() {
    const now = Date.now();
    const dropped = [];
    for (const socket of this.open()) {
      const last = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? socket.deserializeAttachment().joined;
      if (now - last > SILENCE_LIMIT) {
        dropped.push(idOf(socket));
        socket.close(4000, "Cisza");
      }
    }
    return dropped;
  }

  // Pilnuje, żeby w pokoju był gospodarz. Nowy dostaje ostatni zapisany stan gry.
  async ensureHost(except = []) {
    const sockets = this.open(except);
    if (!sockets.length) return null;
    const current = sockets.find((socket) => socket.deserializeAttachment().host);
    if (current) return current;

    const oldest = sockets.reduce((a, b) => (b.deserializeAttachment().joined < a.deserializeAttachment().joined ? b : a));
    oldest.serializeAttachment({ ...oldest.deserializeAttachment(), host: true });
    const state = await this.ctx.storage.get("state");
    send(oldest, { type: "role", role: "host", state });
    return oldest;
  }

  announceDevices(except = []) {
    const sockets = this.open(except);
    const out = JSON.stringify({ type: "devices", devices: sockets.length });
    for (const socket of sockets) socket.send(out);
  }

  async left(ids) {
    await this.ensureHost(ids);
    this.announceDevices(ids);
    await this.scheduleCheck(ids);
  }

  // Sprawdzanie ciszy ma sens, gdy jest kogo wybrać na gospodarza. Pusty pokój czeka na sprzątanie.
  async scheduleCheck(except = []) {
    const count = this.open(except).length;
    if (count >= 2) await this.ctx.storage.setAlarm(Date.now() + CHECK_EVERY);
    else if (count === 0) await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
    else await this.ctx.storage.deleteAlarm();
  }
}

function idOf(socket) {
  return socket.deserializeAttachment()?.id;
}

function send(socket, message) {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // Połączenie właśnie się zamyka.
  }
}
