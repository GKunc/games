// Wspólny stan gry między urządzeniami.
//
// Pierwsze urządzenie w pokoju zostaje gospodarzem: trzyma stan i rozsyła go pozostałym.
// Inne urządzenia wysyłają gospodarzowi akcje, a on odsyła nowy stan wszystkim. Gdy gospodarz
// zniknie, rolę przejmuje następne urządzenie i gra toczy się dalej od ostatniego znanego stanu.
//
// Urządzenia łączą się przez własny serwer (SERVER_URL, kod w folderze server/), który
// przekazuje ruchy i pamięta ostatni stan. Działa w każdej sieci, w której jest internet.
// Gdy serwera nie ma albo nie odpowiada, używamy zapasowo połączenia bezpośredniego
// (WebRTC przez darmowy publiczny serwer PeerJS).
//
// Użycie:
//   const room = createSharedState({
//     roomId: "nazwa-gry-KOD",
//     initial: stanPoczątkowy,
//     reduce: (stan, akcja) => nowyStan,   // czysta funkcja, ta sama na każdym urządzeniu
//     onChange: (stan) => { ... },        // przerysuj ekran
//     onStatus: ({ role, devices, wrongPassword }) => {}
//       // role: connecting | host | client | failed | offline | locked (pokój ma hasło)
//       // items: true, gdy pokój ma schowek na duże dane (niżej)
//   });
//   room.dispatch({ ... });
//   room.unlock(hasło);   // po role "locked": ponowna próba z hasłem
//   room.takeHost();      // gość prosi o rolę gospodarza; po przejęciu onStatus poda role: "host"
//   room.leave();
//
// takeHost() jest dla gier, w których stan musi liczyć konkretne urządzenie, np. telewizor
// z symulacją na żywo. Woła je tylko to jedno urządzenie, gdy onStatus poda mu role: "client".
// Gdyby robiły to dwa naraz, odbierałyby sobie rolę bez końca. Ruch innego gracza wysłany
// dokładnie w chwili przejęcia może przepaść.
//
// Schowek pokoju (tylko przez serwer) jest na dane za duże do wspólnego stanu, np. rysunki. Telefon wysyła
// wpis raz, pod kluczem, a pozostałe pobierają go, gdy mają go pokazać. We wspólnym stanie jest sam klucz.
//   await room.putItem("klucz", "tekst")  // błąd, gdy schowka nie ma, wpis jest za duży albo nie ma połączenia
//   await room.getItem("klucz")           // tekst albo null, gdy nie ma takiego wpisu
//   room.clearItems("gra2-")              // gospodarz usuwa wszystko, czego klucz nie zaczyna się od gra2-
//
// Lista pokoi (tylko przez serwer):
//   await prepareRoom("nazwa-gry-KOD", { name, password })  // przed wejściem do nowego pokoju
//   await listRooms("nazwa-gry")                            // [{ code, name, locked, devices }] albo null
//   copyRoomAccess("nazwa-gry-STARY", "nazwa-gry-NOWY")     // nowa gra w tym samym gronie

// Adres serwera pokojów (wss://…workers.dev, bez ukośnika na końcu). Pusty: tylko PeerJS.
const SERVER_URL = "wss://wieczor-gier.rozbieganekobiety.workers.dev";
// Po tylu nieudanych próbach z rzędu, zanim serwer choć raz odpowiedział, przechodzimy na PeerJS.
const SERVER_TRIES = 3;

const PEERJS_URL = "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/+esm";
const ROOM_PREFIX = "wieczor-gier-";
const CONNECT_TIMEOUT = 10000;
// Po tylu nieudanych próbach połączenia z gospodarzem pokazujemy błąd zamiast „Łączenie…”.
// Próby trwają dalej w tle, więc gdy sieć zacznie przepuszczać połączenie, gra sama dołączy.
const FAILURES_BEFORE_ERROR = 2;

// Serwery, przez które urządzenia szukają do siebie drogi (WebRTC ICE).
// STUN podaje urządzeniu jego publiczny adres. TURN przekazuje ruch, gdy bezpośrednie
// połączenie się nie udaje. Zdarza się to często nawet w jednym Wi-Fi: telefony ukrywają
// adresy lokalne pod nazwami .local, a wiele routerów nie przepuszcza ich między urządzeniami.
// Darmowy TURN PeerJS bywa niedostępny, dlatego warto dopisać własny w TURN_SERVERS,
// np. z darmowego konta Metered (dashboard.metered.ca) albo Cloudflare Realtime:
//   { urls: ["turn:standard.relay.metered.ca:80", "turn:standard.relay.metered.ca:443?transport=tcp"],
//     username: "…", credential: "…" }
// Dane logowania będą widoczne w kodzie strony; ustaw w panelu dostawcy limit transferu.
const TURN_SERVERS = [];
const ICE_SERVERS = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
  ...TURN_SERVERS,
  {
    urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478"],
    username: "peerjs",
    credential: "peerjsp",
  },
];
const PEER_OPTIONS = { debug: 0, config: { iceServers: ICE_SERVERS } };
// WebRTC nie zawsze zgłasza, że druga strona zniknęła (zamknięta karta, uśpiony telefon).
// Dlatego urządzenia co chwilę dają znać, że żyją, a milczące uznajemy za rozłączone.
const HEARTBEAT_EVERY = 2000;
const SILENCE_LIMIT = 7000;
// Przekazanie roli gospodarza przez PeerJS: po tylu ms dotychczasowy gospodarz zwalnia adres pokoju
// (żeby zdążyły dojść ostatnie wiadomości), a pozostałe urządzenia tyle czekają, aż zajmie go następca.
const HANDOVER_FLUSH = 300;
const HANDOVER_WAIT = 4000;
// Tyle czekamy na odpowiedź schowka. Zerwane połączenie nie przerywa czekania: prośba idzie wtedy jeszcze raz.
const ITEM_TIMEOUT = 20000;
// Serwer zamyka połączenie po wiadomości dłuższej niż 64 tys. znaków, więc większych wpisów nie wysyłamy.
const MAX_ITEM = 60000;

// Nazwa i klucz hasła pokoi, do których to urządzenie wchodziło (localStorage, żeby po
// zamknięciu karty nie trzeba było znów wpisywać hasła). Samo hasło nie jest zapisywane.
const ACCESS_PREFIX = "wieczor-gier-pokoj:";
const ACCESS_KEEP = 7 * 24 * 60 * 60 * 1000;

let peerLibrary = null;

function loadPeer() {
  peerLibrary ??= import(PEERJS_URL).then((module) => module.Peer ?? module.default);
  return peerLibrary;
}

const roomName = (roomId) => (ROOM_PREFIX + roomId).toLowerCase().replace(/[^a-z0-9_-]/g, "-");
// Gra to część identyfikatora przed kodem: „kryptonim-K7Q2” → „kryptonim”.
const gameOf = (roomId) => roomId.slice(0, roomId.lastIndexOf("-")).toLowerCase();
export const httpBase = () => SERVER_URL.replace(/^ws/, "http");

function readAccess(roomId) {
  try {
    return JSON.parse(localStorage.getItem(ACCESS_PREFIX + roomName(roomId))) ?? {};
  } catch {
    return {};
  }
}

function writeAccess(roomId, access) {
  try {
    const now = Date.now();
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key?.startsWith(ACCESS_PREFIX)) continue;
      const saved = JSON.parse(localStorage.getItem(key) || "{}");
      if (!(now - (saved.at ?? 0) < ACCESS_KEEP)) localStorage.removeItem(key);
    }
    localStorage.setItem(ACCESS_PREFIX + roomName(roomId), JSON.stringify({ ...access, at: now }));
  } catch {
    // Pełna albo zablokowana pamięć: hasło trzeba będzie podać ponownie.
  }
}

// Serwer porównuje tylko skrót hasła, więc samo hasło nie opuszcza urządzenia.
async function passwordKey(password) {
  const bytes = new TextEncoder().encode(`wieczor-gier|${password}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Zapisuje nazwę i hasło nowego pokoju. Ustali je serwer, gdy to urządzenie wejdzie pierwsze.
export async function prepareRoom(roomId, { name = "", password = "" } = {}) {
  writeAccess(roomId, { name: name.trim(), key: password ? await passwordKey(password) : null });
}

// Nowa gra tego samego grona trafia do nowego pokoju: przenosimy do niego nazwę i hasło.
export function copyRoomAccess(fromId, toId) {
  const access = readAccess(fromId);
  if (access.key || access.name) writeAccess(toId, access);
}

// Otwarte pokoje gry, od najnowszego. null, gdy lista jest niedostępna (np. brak serwera).
export async function listRooms(game) {
  if (!SERVER_URL) return null;
  try {
    const response = await fetch(`${httpBase()}/rooms?gra=${encodeURIComponent(game)}`, { cache: "no-store" });
    if (!response.ok) return null;
    const { rooms } = await response.json();
    const prefix = `${ROOM_PREFIX}${game}-`;
    return rooms
      .filter((room) => room.room.startsWith(prefix))
      .map((room) => ({
        code: room.room.slice(prefix.length).toUpperCase(),
        name: room.name || "",
        locked: Boolean(room.locked),
        devices: room.devices,
      }));
  } catch {
    return null;
  }
}

export function createSharedState(options) {
  if (!SERVER_URL) return createPeerState(options);

  // Pokój zaczyna na serwerze. Jeśli serwer nie odpowie, ten sam obiekt przełącza się na PeerJS
  // z bieżącym stanem, więc gra nie zauważa zmiany.
  let closed = false;
  let inner = createServerState(options, (state) => {
    if (!closed) inner = createPeerState({ ...options, initial: state });
  });
  return {
    dispatch: (action) => inner.dispatch(action),
    get state() {
      return inner.state;
    },
    get role() {
      return inner.role;
    },
    unlock: (password) => inner.unlock(password),
    takeHost: () => inner.takeHost(),
    putItem: (key, value) => inner.putItem(key, value),
    getItem: (key) => inner.getItem(key),
    clearItems: (keep) => inner.clearItems(keep),
    leave() {
      closed = true;
      inner.leave();
    },
  };
}

// ---------- Przez serwer (WebSocket) ----------

function createServerState({ roomId, initial, reduce, onChange, onStatus = () => {} }, onUnreachable) {
  // Nazwa i klucz czytane przy każdym połączeniu, bo hasło może dojść po odmowie wejścia.
  const url = () => {
    const { name, key } = readAccess(roomId);
    const params = new URLSearchParams({ gra: gameOf(roomId) });
    if (name) params.set("nazwa", name);
    if (key) params.set("klucz", key);
    return `${SERVER_URL}/room/${roomName(roomId)}?${params}`;
  };

  let state = initial;
  let socket = null;
  let role = "connecting";
  let devices = 1;
  let closed = false;
  let everOpened = false; // serwer choć raz odpowiedział w tej sesji
  let failures = 0;       // nieudane próby połączenia z rzędu
  let lastHeard = 0;
  let retryTimer = null;
  let connectTimer = null;
  let wrongPassword = false; // odmowa mimo podanego hasła
  let items = false;         // czy serwer ma schowek pokoju (starszy, jeszcze niewdrożony, go nie zna)
  const requests = new Map(); // prośby do schowka czekające na odpowiedź: "put klucz" -> { message, promise, … }

  const report = () => onStatus({ role, devices, wrongPassword, items });
  const isOpen = () => socket?.readyState === WebSocket.OPEN;
  const send = (message) => isOpen() && socket.send(JSON.stringify(message));

  function setRole(next) {
    role = next;
    if (next !== "host" && next !== "client") devices = 1;
    report();
  }

  function adopt(next) {
    state = next;
    onChange(state);
  }

  function commit(next) {
    if (next === state) return;
    adopt(next);
    if (role === "host") send({ type: "state", state });
  }

  function dispatch(action) {
    if (role === "client" && isOpen()) send({ type: "action", action });
    // Gospodarz albo brak połączenia: zmieniamy stan na miejscu.
    else commit(reduce(state, action));
  }

  // Serwer odpowie nową rolą. Bez połączenia nie ma o co prosić: po powrocie gra dostanie rolę od nowa.
  function takeHost() {
    if (role === "client") send({ type: "host" });
  }

  function request(message) {
    if (!items) return Promise.reject(new Error("Pokój nie ma schowka."));
    if (message.value?.length > MAX_ITEM) return Promise.reject(new Error("Za duży wpis."));
    const id = `${message.type} ${message.key}`;
    const waiting = requests.get(id);
    // Ten sam rysunek wysłany drugi raz (np. po poprawce) zastępuje poprzednią prośbę.
    if (waiting && waiting.message.value === message.value) return waiting.promise;
    waiting?.resolve(null);
    const entry = { message };
    entry.promise = new Promise((resolve, reject) => {
      entry.resolve = resolve;
      entry.timer = setTimeout(() => settle(id, entry, () => reject(new Error("Schowek nie odpowiada."))), ITEM_TIMEOUT);
    });
    requests.set(id, entry);
    send(message);
    return entry.promise;
  }

  function settle(id, entry, finish) {
    if (requests.get(id) === entry) requests.delete(id);
    clearTimeout(entry?.timer);
    finish();
  }

  function answered(id, value) {
    const entry = requests.get(id);
    if (entry) settle(id, entry, () => entry.resolve(value));
  }

  // Pokój ma hasło, a to urządzenie go nie zna (albo zna złe). Czekamy na unlock().
  function refuse() {
    drop();
    clearTimeout(retryTimer);
    wrongPassword = Boolean(readAccess(roomId).key);
    setRole("locked");
  }

  async function unlock(password) {
    if (closed) return;
    const access = readAccess(roomId);
    writeAccess(roomId, { ...access, key: await passwordKey(password) });
    failures = 0;
    setRole("connecting");
    retry(0);
  }

  function handle(message) {
    if (message?.type === "locked") {
      refuse();
    } else if (message?.type === "role") {
      wrongPassword = false;
      // Nazwa pokoju od serwera: przejdzie razem z hasłem do następnej gry tego grona.
      const access = readAccess(roomId);
      if (message.name && access.name !== message.name) writeAccess(roomId, { ...access, name: message.name });
      // Serwer pamięta stan nowszy niż nasz, chyba że pokój był pusty.
      if (message.state !== undefined) adopt(message.state);
      role = message.role === "host" ? "host" : "client";
      items = message.items === true;
      if (role === "host") send({ type: "state", state });
      // Prośby do schowka wysłane przed zerwaniem połączenia mogły przepaść.
      for (const entry of requests.values()) send(entry.message);
      report();
    } else if (message?.type === "state" && role === "client") {
      adopt(message.state);
    } else if (message?.type === "action" && role === "host") {
      commit(reduce(state, message.action));
    } else if (message?.type === "devices") {
      devices = message.devices ?? devices;
      report();
    } else if (message?.type === "stored") {
      answered(`put ${message.key}`, true);
    } else if (message?.type === "item") {
      answered(`get ${message.key}`, message.value ?? null);
    }
  }

  function drop() {
    clearTimeout(connectTimer);
    const old = socket;
    socket = null;
    if (old) {
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      old.close();
    }
  }

  function retry(delay) {
    if (closed) return;
    drop();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, delay + Math.random() * 500);
  }

  function failed() {
    failures += 1;
    if (!everOpened && failures >= SERVER_TRIES) {
      leave();
      onUnreachable(state);
      return;
    }
    if (failures >= 2) setRole("offline");
    retry(Math.min(1000 * 2 ** failures, 15000));
  }

  function connect() {
    if (closed) return;
    const ws = (socket = new WebSocket(url()));
    let opened = false;
    connectTimer = setTimeout(() => ws === socket && failed(), CONNECT_TIMEOUT);

    ws.onopen = () => {
      opened = everOpened = true;
      clearTimeout(connectTimer);
      failures = 0;
      lastHeard = Date.now();
    };
    ws.onmessage = (event) => {
      lastHeard = Date.now();
      if (event.data === "pong") return;
      try {
        handle(JSON.parse(event.data));
      } catch {
        // Nieczytelna wiadomość: pomijamy.
      }
    };
    ws.onclose = (event) => {
      if (ws !== socket) return;
      if (event.code === 4001) {
        refuse();
      } else if (opened) {
        setRole("connecting");
        retry(300);
      } else {
        failed();
      }
    };
  }

  // Serwer odpowiada „pong” na „ping”. Cisza oznacza zerwane połączenie, np. po uśpieniu telefonu.
  const heartbeat = setInterval(() => {
    if (!isOpen() || role === "locked") return;
    if (Date.now() - lastHeard > SILENCE_LIMIT) {
      setRole("connecting");
      retry(0);
    } else {
      socket.send("ping");
    }
  }, HEARTBEAT_EVERY);

  // Po powrocie do karty nie czekamy na wykrycie ciszy, tylko od razu łączymy się na nowo.
  const onVisible = () => {
    if (document.visibilityState === "visible" && !closed && role !== "locked" && Date.now() - lastHeard > 2 * HEARTBEAT_EVERY) {
      setRole("connecting");
      retry(0);
    }
  };
  document.addEventListener("visibilitychange", onVisible);

  function leave() {
    closed = true;
    clearInterval(heartbeat);
    clearTimeout(retryTimer);
    document.removeEventListener("visibilitychange", onVisible);
    drop();
  }

  connect();
  report();

  return {
    dispatch,
    get state() {
      return state;
    },
    get role() {
      return role;
    },
    unlock,
    takeHost,
    putItem: (key, value) => request({ type: "put", key, value }),
    getItem: (key) => request({ type: "get", key }),
    clearItems(keep) {
      if (role === "host") send({ type: "clear", keep });
    },
    leave,
  };
}

// ---------- Bezpośrednio między urządzeniami (PeerJS, zapas) ----------

function createPeerState({ roomId, initial, reduce, onChange, onStatus = () => {} }) {
  const fullId = roomName(roomId);

  let Peer = null;
  let state = initial;
  let peer = null;
  let hostConn = null;
  const guests = new Set();
  let role = "connecting";
  let devices = 1;
  let closed = false;
  let retryTimer = null;
  let connectTimer = null;
  const lastSeen = new Map(); // gość -> kiedy ostatnio się odezwał (u gospodarza)
  let hostSeen = 0;           // kiedy ostatnio odezwał się gospodarz (u gościa)
  let failures = 0;           // nieudane próby połączenia z gospodarzem z rzędu
  let successor = false;      // gospodarz zapowiedział, że rolę przejmie po nim inne urządzenie

  const report = () => onStatus({ role, devices });

  const heartbeat = setInterval(() => {
    const now = Date.now();
    if (role === "host") {
      let dropped = false;
      for (const conn of guests) {
        if (now - (lastSeen.get(conn) ?? now) > SILENCE_LIMIT) {
          guests.delete(conn);
          lastSeen.delete(conn);
          conn.close();
          dropped = true;
        } else if (conn.open) {
          conn.send({ type: "ping" });
        }
      }
      if (dropped) broadcast();
    } else if (role === "client" && hostConn) {
      if (now - hostSeen > SILENCE_LIMIT) hostGone();
      else if (hostConn.open) hostConn.send({ type: "ping" });
    }
  }, HEARTBEAT_EVERY);

  function setRole(next) {
    role = next;
    if (next !== "host" && next !== "client") devices = 1;
    report();
  }

  function broadcast() {
    devices = guests.size + 1;
    for (const conn of guests) {
      if (conn.open) conn.send({ type: "state", state, devices });
    }
    report();
  }

  function commit(next) {
    if (next === state) return;
    state = next;
    onChange(state);
    if (role === "host") broadcast();
  }

  function dispatch(action) {
    if (role === "client" && hostConn?.open) {
      hostConn.send({ type: "action", action });
    } else {
      // Gospodarz albo brak połączenia: zmieniamy stan na miejscu.
      commit(reduce(state, action));
    }
  }

  function takeHost() {
    if (role === "client" && hostConn?.open) hostConn.send({ type: "host" });
  }

  // Gość prosi o rolę gospodarza. Zapowiadamy zmianę wszystkim i zwalniamy adres pokoju.
  function handOver(next) {
    for (const conn of guests) {
      if (conn.open) conn.send({ type: "handover", mine: conn === next });
    }
    const p = peer;
    setTimeout(() => p === peer && role === "host" && retry(HANDOVER_WAIT), HANDOVER_FLUSH);
  }

  // Gospodarz zniknął. Adres pokoju zajmuje pierwsze urządzenie, chyba że zapowiedział następcę.
  function hostGone() {
    retry(successor ? HANDOVER_WAIT : 300);
  }

  function cleanup() {
    successor = false;
    clearTimeout(retryTimer);
    clearTimeout(connectTimer);
    const old = peer;
    peer = null;
    hostConn = null;
    guests.clear();
    lastSeen.clear();
    old?.destroy();
  }

  function retry(delay, nextRole = "connecting") {
    if (closed) return;
    cleanup();
    setRole(nextRole);
    // Losowe opóźnienie, żeby urządzenia nie próbowały zostać gospodarzem w tej samej chwili.
    retryTimer = setTimeout(becomeHost, delay + Math.random() * 800);
  }

  function becomeHost() {
    if (closed) return;
    const p = (peer = new Peer(fullId, PEER_OPTIONS));

    p.on("open", () => {
      if (p !== peer) return;
      failures = 0;
      setRole("host");
      broadcast();
    });

    p.on("connection", (conn) => {
      conn.on("open", () => {
        if (p !== peer) return conn.close();
        guests.add(conn);
        lastSeen.set(conn, Date.now());
        broadcast();
      });
      conn.on("data", (message) => {
        if (p !== peer) return;
        lastSeen.set(conn, Date.now());
        if (message?.type === "action") commit(reduce(state, message.action));
        else if (message?.type === "host") handOver(conn);
      });
      const drop = () => {
        lastSeen.delete(conn);
        if (guests.delete(conn)) broadcast();
      };
      conn.on("close", drop);
      conn.on("error", drop);
    });

    p.on("error", (error) => {
      if (p !== peer) return;
      if (error.type === "unavailable-id") {
        // Gospodarz już jest: dołączamy jako gość.
        cleanup();
        becomeClient();
      } else if (error.type === "peer-unavailable") {
        // Dotyczy pojedynczego gościa, gospodarz działa dalej.
      } else {
        retry(5000, "offline");
      }
    });

    p.on("disconnected", () => {
      // Utrata połączenia z serwerem PeerJS. Istniejące połączenia z gośćmi działają dalej.
      if (p === peer && !p.destroyed) p.reconnect();
    });
  }

  // Gospodarz istnieje, ale nie udało się z nim połączyć (najczęściej WebRTC nie znalazł
  // drogi między urządzeniami). Próbujemy dalej, a po kilku porażkach mówimy to graczowi.
  function connectFailed() {
    failures += 1;
    retry(1000, failures >= FAILURES_BEFORE_ERROR ? "failed" : "connecting");
  }

  function becomeClient() {
    if (closed) return;
    const p = (peer = new Peer(PEER_OPTIONS));

    p.on("open", () => {
      if (p !== peer) return;
      const conn = p.connect(fullId, { reliable: true });
      let opened = false;
      connectTimer = setTimeout(() => {
        if (p === peer && !opened) connectFailed();
      }, CONNECT_TIMEOUT);

      conn.on("open", () => {
        if (p !== peer) return;
        opened = true;
        clearTimeout(connectTimer);
        failures = 0;
        hostConn = conn;
        hostSeen = Date.now();
        setRole("client");
      });
      conn.on("data", (message) => {
        if (p !== peer) return;
        hostSeen = Date.now();
        if (message?.type === "handover") successor = !message.mine;
        if (message?.type !== "state") return;
        devices = message.devices ?? devices;
        state = message.state;
        onChange(state);
        report();
      });
      conn.on("close", () => {
        if (p !== peer) return;
        if (opened) hostGone();
        else connectFailed();
      });
      conn.on("error", () => {
        if (p === peer && !opened) connectFailed();
      });
    });

    p.on("error", (error) => {
      if (p !== peer) return;
      // peer-unavailable: gospodarz właśnie zniknął, spróbujmy przejąć jego rolę.
      if (error.type === "peer-unavailable") retry(300);
      else retry(5000, "offline");
    });

    p.on("disconnected", () => {
      if (p === peer && !p.destroyed && !hostConn?.open) p.reconnect();
    });
  }

  loadPeer()
    .then((library) => {
      Peer = library;
      becomeHost();
    })
    .catch(() => {
      // Nie udało się wczytać PeerJS (np. brak internetu). Gra działa lokalnie.
      setRole("offline");
    });

  report();

  return {
    dispatch,
    get state() {
      return state;
    },
    get role() {
      return role;
    },
    // Połączenie bezpośrednie nie zna haseł: pokój jest otwarty.
    unlock() {},
    takeHost,
    // Schowek jest tylko na serwerze.
    putItem: () => Promise.reject(new Error("Połączenie bezpośrednie nie ma schowka.")),
    getItem: () => Promise.reject(new Error("Połączenie bezpośrednie nie ma schowka.")),
    clearItems() {},
    leave() {
      closed = true;
      clearInterval(heartbeat);
      cleanup();
    },
  };
}

export function describeStatus({ role, devices }) {
  if (role === "connecting") return "Łączenie z innymi urządzeniami…";
  if (role === "failed") {
    return "Nie udało się połączyć z gospodarzem gry. Próbuję dalej. Jeśli to nie minie, włącz dane komórkowe zamiast Wi-Fi.";
  }
  if (role === "offline") return "Brak połączenia. Ruchy widać tylko na tym urządzeniu.";
  if (role === "locked") return "Ten pokój ma hasło.";
  if (devices <= 1) return "Połączono. Na razie tylko to urządzenie.";
  return `Połączone urządzenia: ${devices}`;
}
