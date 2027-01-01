// Serwer pokojów gry dla assets/js/sync.js (Cloudflare Workers + Durable Objects).
//
// Każdy pokój (np. „wieczor-gier-kryptonim-abcd”) to osobny Durable Object, do którego
// urządzenia łączą się przez WebSocket. Serwer nie zna zasad żadnej gry:
// - pierwsze urządzenie w pokoju zostaje gospodarzem i liczy stan gry (reduce w przeglądarce),
// - ruchy gości serwer przekazuje gospodarzowi, a stan od gospodarza rozsyła gościom,
// - ostatni stan zostaje na serwerze, więc gdy gospodarz zniknie, następne urządzenie
//   przejmuje jego rolę i gra toczy się dalej,
// - urządzenie może samo poprosić o rolę gospodarza (np. telewizor, który wrócił do gry),
// - dane za duże do stanu (np. rysunki) leżą w schowku pokoju, każde pod swoim kluczem.
//
// Wiadomości serwer → urządzenie (JSON):
//   { type: "role", role: "host" | "client", state?, name, items: true }  rola, ostatni znany stan i nazwa pokoju
//                                                      (items: serwer ma schowek, starsze go nie miały)
//   { type: "state", state }                           nowy stan (do gości)
//   { type: "action", action }                         ruch gościa (do gospodarza)
//   { type: "devices", devices }                       ile urządzeń jest w pokoju
//   { type: "stored", key }                            wpis jest w schowku
//   { type: "item", key, value }                       wpis ze schowka (value: null, gdy go nie ma)
// Urządzenie → serwer: { type: "state", state } od gospodarza, { type: "action", action } od gościa,
// { type: "host" } od gościa, który chce zostać gospodarzem.
// Schowek, od każdego: { type: "put", key, value } i { type: "get", key }. Od gospodarza: { type: "clear", keep },
// czyli usuń wpisy, których klucz nie zaczyna się od keep (nowa partia sprząta po poprzedniej).
// Tekst „ping” dostaje odpowiedź „pong” bez budzenia pokoju (nie zużywa limitu zapytań).
//
// Lista pokoi: GET /rooms?gra=kryptonim zwraca otwarte pokoje tej gry (w których ktoś jest).
// Pokój trafia na listę, gdy urządzenie połączy się z parametrem gra. Pierwsze urządzenie
// w pustym pokoju ustala jego nazwę (nazwa) i hasło (klucz: skrót SHA-256 hasła liczony
// w przeglądarce). Do pokoju z hasłem wchodzi tylko urządzenie z tym samym kluczem,
// inne dostaje { type: "locked" } i zamknięcie połączenia z kodem 4001.
//
// Licznik odsłon i panel właściciela są w biuro.js.

import { DurableObject } from "cloudflare:workers";
import { countVisit, panel } from "./biuro.js";
// OFERTA WYŁĄCZONA (README, „Oferta quizu na imprezy”)
// import { takeInquiry } from "./biuro.js";
// export { Inbox } from "./biuro.js";

export { Stats } from "./biuro.js";

const ROOM_ID = /^[a-z0-9_-]{1,100}$/;
const GAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KEY = /^[0-9a-f]{64}$/;
const ROOM_PREFIX = "wieczor-gier-";
const MAX_NAME = 40;
const MAX_MESSAGE = 64 * 1024;
// Schowek pokoju: najwyżej tyle wpisów. Gdy jest pełny, nowy wpis usuwa najstarszy.
const ITEM_KEY = /^[a-z0-9_-]{1,60}$/;
const MAX_ITEMS = 120;
// Urządzenie, które tyle czasu nie wysłało „ping”, uznajemy za rozłączone (uśpiony telefon).
const SILENCE_LIMIT = 15_000;
// Jak często sprawdzać ciszę, gdy w pokoju są co najmniej dwa urządzenia.
const CHECK_EVERY = 10_000;
// Jak często sprawdzać ciszę, gdy w pokoju jest jedno urządzenie (żeby porzucony pokój zniknął z listy).
const LONE_CHECK_EVERY = 30_000;
// Po tylu godzinach bez nikogo pokój zapomina stan gry.
const FORGET_AFTER = 6 * 60 * 60 * 1000;
// Pokój potwierdza listę co tyle czasu, a lista pomija pokoje, które milczą dłużej niż STALE_AFTER
// (np. gdy pokój nie zdążył się wypisać).
const PUBLISH_EVERY = 50_000;
const STALE_AFTER = 150_000;
const LOCKED = 4001;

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

const lobbyOf = (env) => env.LOBBY.get(env.LOBBY.idFromName("lobby"));

// Nazwa gry z parametru, o ile pasuje do nazwy pokoju (wieczor-gier-<gra>-<kod>).
function gameOf(value, room) {
  return value && value.length <= 30 && GAME.test(value) && room.startsWith(`${ROOM_PREFIX}${value}-`) ? value : null;
}

function cleanName(value) {
  return (value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME);
}

async function listRooms(request, env, url) {
  const origin = request.headers.get("Origin");
  if (!originAllowed(origin, env.ALLOWED_ORIGINS)) return text("Ta strona nie może korzystać z serwera.", 403);
  const game = url.searchParams.get("gra") || "";
  if (game.length > 30 || !GAME.test(game)) return text("Podaj grę w parametrze gra.", 400);
  const rooms = await lobbyOf(env).list(game);
  return new Response(JSON.stringify({ rooms }), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      vary: "Origin",
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") return text("Wieczór Gier: serwer działa.");
    if (url.pathname === "/rooms" && request.method === "GET") return listRooms(request, env, url);
    if (url.pathname === "/panel" || url.pathname === "/panel/usun") return panel(request, env, url);
    if (url.pathname === "/licz" && request.method === "POST") {
      if (!originAllowed(request.headers.get("Origin"), env.ALLOWED_ORIGINS)) return text("Ta strona nie może korzystać z serwera.", 403);
      return countVisit(request, env);
    }
    // OFERTA WYŁĄCZONA (README, „Oferta quizu na imprezy”)
    // if (url.pathname === "/zapytanie" && request.method === "POST") {
    //   const origin = request.headers.get("Origin");
    //   if (!originAllowed(origin, env.ALLOWED_ORIGINS)) return text("Ta strona nie może korzystać z serwera.", 403);
    //   return takeInquiry(request, env, origin);
    // }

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

  async fetch(request) {
    const url = new URL(request.url);
    const key = url.searchParams.get("klucz");
    const given = key && KEY.test(key) ? key : null;

    // Najpierw odcinamy uśpione urządzenia, żeby nowy gracz nie czekał na martwego gospodarza.
    const dropped = this.dropSilent();
    let meta = await this.meta();
    if (!meta) {
      // Pierwsze urządzenie w pokoju ustala jego nazwę i hasło.
      const room = url.pathname.split("/").pop();
      meta = {
        room,
        game: gameOf(url.searchParams.get("gra"), room),
        name: cleanName(url.searchParams.get("nazwa")),
        key: given,
        created: Date.now(),
      };
      await this.saveMeta(meta);
    } else if (meta.key && meta.key !== given) {
      if (dropped.length) await this.left(dropped);
      return locked();
    } else if (!meta.game) {
      // Pokój sprzed listy pokoi: dopisujemy grę, gdy urządzenie ją poda.
      const game = gameOf(url.searchParams.get("gra"), meta.room);
      if (game) await this.saveMeta({ ...meta, game });
    }

    const pair = new WebSocketPair();
    const socket = pair[1];
    this.ctx.acceptWebSocket(socket);
    socket.serializeAttachment({ id: crypto.randomUUID(), joined: Date.now(), host: false });

    const host = await this.ensureHost(dropped);
    if (host !== socket) {
      const state = await this.ctx.storage.get("state");
      send(socket, { type: "role", role: "client", state, name: meta.name, items: true });
    }
    this.announceDevices(dropped);
    await this.publish(dropped);
    await this.scheduleCheck();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // Nazwa, gra i klucz pokoju (null, gdy pokój jest nowy albo zapomniany).
  async meta() {
    if (this.metaCache === undefined) this.metaCache = (await this.ctx.storage.get("meta")) ?? null;
    return this.metaCache;
  }

  async saveMeta(meta) {
    this.metaCache = meta;
    await this.ctx.storage.put("meta", meta);
  }

  // Wpisuje pokój na listę (albo z niej wypisuje, gdy nikogo nie ma). Bez zmian liczby urządzeń
  // potwierdza wpis co PUBLISH_EVERY, żeby lista nie uznała pokoju za porzucony.
  // Wpisy idą po kolei: dwa urządzenia wchodzące naraz nie mogą wysłać liczb w złej kolejności.
  publish(except = []) {
    this.publishing = (this.publishing ?? Promise.resolve()).then(() => this.publishNow(except));
    return this.publishing;
  }

  async publishNow(except) {
    const meta = await this.meta();
    if (!meta?.game) return;
    const devices = this.open(except).length;
    const now = Date.now();
    if (devices === this.publishedDevices && now - (this.publishedAt ?? 0) < PUBLISH_EVERY) return;
    try {
      await lobbyOf(this.env).update(
        meta.room,
        devices ? { game: meta.game, name: meta.name, locked: Boolean(meta.key), devices, since: meta.created } : null,
      );
      this.publishedDevices = devices;
      this.publishedAt = now;
    } catch {
      // Lista pokoi jest dodatkiem: gra działa i bez niej. Spróbujemy przy następnej okazji.
    }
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
    } else if (data?.type === "host" && !me.host) {
      await this.handOver(socket);
    } else if (data?.type === "put") {
      if (await this.putItem(data.key, data.value)) send(socket, { type: "stored", key: data.key });
    } else if (data?.type === "get" && ITEM_KEY.test(data.key)) {
      send(socket, { type: "item", key: data.key, value: (await this.ctx.storage.get(`item:${data.key}`)) ?? null });
    } else if (data?.type === "clear" && me.host) {
      await this.clearItems(data.keep);
    }
  }

  // ---------- Schowek pokoju ----------
  // Wpisy są pod „item:<klucz>”, a pod „items” lista kluczy od najstarszego, żeby nie czytać wszystkich wpisów.

  async putItem(key, value) {
    if (typeof key !== "string" || !ITEM_KEY.test(key) || typeof value !== "string") return false;
    const keys = ((await this.ctx.storage.get("items")) ?? []).filter((k) => k !== key);
    keys.push(key);
    const removed = keys.splice(0, Math.max(0, keys.length - MAX_ITEMS));
    if (removed.length) await this.ctx.storage.delete(removed.map((k) => `item:${k}`));
    await this.ctx.storage.put({ items: keys, [`item:${key}`]: value });
    return true;
  }

  async clearItems(keep) {
    const keys = (await this.ctx.storage.get("items")) ?? [];
    const kept = typeof keep === "string" && keep ? keys.filter((key) => key.startsWith(keep)) : [];
    const removed = keys.filter((key) => !kept.includes(key));
    if (!removed.length) return;
    // MAX_ITEMS mieści się w limicie 128 kluczy na jedno usunięcie.
    await this.ctx.storage.delete(removed.map((key) => `item:${key}`));
    await this.ctx.storage.put("items", kept);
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
      // Pokój od dawna pusty: zapominamy stan gry, nazwę i hasło.
      await this.publish();
      await this.ctx.storage.deleteAll();
      this.metaCache = undefined;
      return;
    }
    const dropped = this.dropSilent();
    if (dropped.length) {
      await this.left(dropped);
    } else {
      await this.publish();
      await this.scheduleCheck();
    }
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
    send(oldest, { type: "role", role: "host", state, name: (await this.meta())?.name ?? "", items: true });
    return oldest;
  }

  // Oddaje rolę gospodarza urządzeniu, które o nią prosi. Dotychczasowy gospodarz zostaje gościem,
  // a oba dostają ostatni zapisany stan gry.
  async handOver(socket) {
    const state = await this.ctx.storage.get("state");
    const name = (await this.meta())?.name ?? "";
    if (socket.readyState !== WebSocket.READY_STATE_OPEN) return;
    for (const other of this.open([idOf(socket)])) {
      const attachment = other.deserializeAttachment();
      if (!attachment.host) continue;
      other.serializeAttachment({ ...attachment, host: false });
      send(other, { type: "role", role: "client", state, name, items: true });
    }
    socket.serializeAttachment({ ...socket.deserializeAttachment(), host: true });
    send(socket, { type: "role", role: "host", state, name, items: true });
  }

  announceDevices(except = []) {
    const sockets = this.open(except);
    const out = JSON.stringify({ type: "devices", devices: sockets.length });
    for (const socket of sockets) socket.send(out);
  }

  async left(ids) {
    await this.ensureHost(ids);
    this.announceDevices(ids);
    await this.publish(ids);
    await this.scheduleCheck(ids);
  }

  // Przy kilku urządzeniach cisza gospodarza wstrzymuje grę, więc sprawdzamy ją często. Samotne
  // urządzenie sprawdzamy rzadziej, żeby porzucony pokój zniknął z listy. Pusty pokój czeka na sprzątanie.
  async scheduleCheck(except = []) {
    const count = this.open(except).length;
    if (count >= 2) await this.ctx.storage.setAlarm(Date.now() + CHECK_EVERY);
    else if (count === 1) await this.ctx.storage.setAlarm(Date.now() + LONE_CHECK_EVERY);
    else await this.ctx.storage.setAlarm(Date.now() + FORGET_AFTER);
  }
}

// Lista otwartych pokoi wszystkich gier: jeden obiekt na cały serwer.
export class Lobby extends DurableObject {
  // info: { game, name, locked, devices, since } albo null, gdy pokój jest pusty.
  async update(room, info) {
    if (info) await this.ctx.storage.put(room, { ...info, seen: Date.now() });
    else await this.ctx.storage.delete(room);
  }

  async list(game) {
    const now = Date.now();
    const rooms = [];
    const stale = [];
    for (const [room, info] of await this.ctx.storage.list()) {
      if (now - info.seen > STALE_AFTER) stale.push(room);
      else if (info.game === game) {
        rooms.push({ room, name: info.name, locked: info.locked, devices: info.devices, since: info.since });
      }
    }
    for (let i = 0; i < stale.length; i += 128) await this.ctx.storage.delete(stale.slice(i, i + 128));
    return rooms.sort((a, b) => b.since - a.since).slice(0, 50);
  }
}

// Odmowa wejścia do pokoju z hasłem: przeglądarka dostaje wiadomość i kod zamknięcia, które rozumie.
function locked() {
  const pair = new WebSocketPair();
  pair[1].accept();
  pair[1].send(JSON.stringify({ type: "locked" }));
  pair[1].close(LOCKED, "Haslo");
  return new Response(null, { status: 101, webSocket: pair[0] });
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
