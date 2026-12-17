// Wspólny stan gry między urządzeniami, bez własnego serwera.
//
// Działa przez WebRTC (biblioteka PeerJS). Pierwsze urządzenie w pokoju zostaje
// gospodarzem: trzyma stan i rozsyła go pozostałym. Inne urządzenia wysyłają
// gospodarzowi akcje, a on odsyła nowy stan wszystkim. Gdy gospodarz zniknie,
// pozostali sami wybierają nowego i grają dalej od ostatniego znanego stanu.
//
// Do zestawienia połączenia używany jest darmowy publiczny serwer PeerJS.
// Same ruchy idą już bezpośrednio między urządzeniami.
//
// Użycie:
//   const room = createSharedState({
//     roomId: "nazwa-gry-KOD",
//     initial: stanPoczątkowy,
//     reduce: (stan, akcja) => nowyStan,   // czysta funkcja, ta sama na każdym urządzeniu
//     onChange: (stan) => { ... },        // przerysuj ekran
//     onStatus: ({ role, devices }) => {} // role: connecting | host | client | failed | offline
//   });
//   room.dispatch({ ... });
//   room.leave();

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

let peerLibrary = null;

function loadPeer() {
  peerLibrary ??= import(PEERJS_URL).then((module) => module.Peer ?? module.default);
  return peerLibrary;
}

export function createSharedState({ roomId, initial, reduce, onChange, onStatus = () => {} }) {
  const fullId = (ROOM_PREFIX + roomId).toLowerCase().replace(/[^a-z0-9_-]/g, "-");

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
      if (now - hostSeen > SILENCE_LIMIT) retry(300);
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

  function cleanup() {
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
        if (message?.type !== "state") return;
        devices = message.devices ?? devices;
        state = message.state;
        onChange(state);
        report();
      });
      conn.on("close", () => {
        if (p !== peer) return;
        if (opened) retry(300);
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
  if (devices <= 1) return "Połączono. Na razie tylko to urządzenie.";
  return `Połączone urządzenia: ${devices}`;
}
