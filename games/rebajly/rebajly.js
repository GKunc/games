import * as Z from "./zasady.js";
import * as T from "./teksty.js";
import { createScene } from "./scena.js";
import { SOUND_OFF, SOUND_ON, moveIcon } from "./ikony.js";
import { isMuted, play, toggleMuted, unlockSound } from "./dzwieki.js";
import { TEAM } from "./rycerz.js";
import { createRoomGame, escape, plural } from "../../assets/js/room-game.js";
import { createOutbox, mountChat } from "../../assets/js/chat.js";

const LOCAL_NAME = { a: "Rębisław", b: "Siekosław" }; // rycerze na jednym urządzeniu
const RESEND_AFTER = 3000;   // po tylu ms bez potwierdzenia plan idzie jeszcze raz
const STALLED_AFTER = 45000; // po tylu ms czekania można ponaglić przeciwnika
const CARD_FOR = 8000;       // po tylu ms wynik starcia znika sam u widzów i na wspólnym ekranie

const table = createRoomGame({
  slug: "rebajly",
  title: "Rębajły",
  emptyState: Z.emptyState,
  reduce: Z.reduce,
  playing: Z.playing,
  capacity: 2,
  joinTitle: "Zakładasz zbroję?",
  removeNote: "Jej zbroję przejmie pierwsza osoba z widowni.",
  renderStart,
  render,
  local: { hash: "razem", open: openLocal },
  onLeave: closeArena,
});

// ---------- Ekran startowy ----------

function openLocal(fresh, saved) {
  if (!fresh && saved?.bout && !saved.bout.winner) return saved;
  const empty = Z.emptyState(crypto.getRandomValues(new Int32Array(1))[0]);
  return Z.SEATS.reduce((state, seat) => Z.reduce(state, { t: "join", by: seat, name: LOCAL_NAME[seat] }), empty);
}

function savedLocal() {
  try {
    const { bout } = JSON.parse(localStorage.getItem("rebajly:razem"));
    return bout.no > 0 && !bout.winner;
  } catch {
    return false;
  }
}

function renderStart(app, { lobbySlots }) {
  document.body.classList.remove("is-fighting");
  const waiting = savedLocal();
  app.innerHTML = `
    <section class="start">
      <h1 class="start-title">Rębajły</h1>
      <p class="start-lede">Dwaj rycerze, jeden pomost i ani odrobiny rozsądku. Planujecie po trzy ruchy w tajemnicy, a potem patrzycie, komu co odpadło. Walka trwa, póki jest czym gryźć.</p>

      <div class="modes">
        <section class="mode" aria-labelledby="mode-room">
          <h2 class="mode-title" id="mode-room">Na dwóch telefonach</h2>
          <p class="mode-text">Jedna osoba zakłada pokój, druga wybiera go z listy. Reszta może oglądać.</p>
          ${lobbySlots}
        </section>

        <section class="mode" aria-labelledby="mode-one">
          <h2 class="mode-title" id="mode-one">Na jednym urządzeniu</h2>
          <p class="mode-text">Podajecie sobie telefon do planowania, a walkę oglądacie razem. Działa bez internetu.</p>
          <div class="mode-actions">
            <a class="btn btn-big" href="#razem">${waiting ? "Wróć do pojedynku" : "Graj we dwoje"}</a>
            ${waiting ? '<a class="btn-quiet" href="#razem-nowa">Nowy pojedynek</a>' : ""}
          </div>
        </section>
      </div>

      <section class="rules" aria-labelledby="rules-title">
        <h2 id="rules-title">Jak grać</h2>
        <ol>
          <li>Oboje w tajemnicy wybieracie trzy ruchy. Potem ruchy wykonują się parami, w tej samej chwili: najpierw kroki, potem ciosy.</li>
          <li>Tarcza zatrzymuje ciosy w głowę i w ręce. Skok omija ciosy w nogi i kopniaki. Kto da się tak wykiwać, widzi gwiazdki i traci następny ruch.</li>
          <li>Jeden cios to jedna ręka albo noga mniej. Hełm i napierśnik wytrzymują po jednym ciosie, a potem spada głowa.</li>
          <li>Walczysz dalej tym, co zostało. Bez ręki nie ma tarczy, bez nogi kopniaka, a bez wszystkiego zostają zęby. Własną odciętą kończyną można rzucić.</li>
          <li>Pod pomostem czekają krokodyle, kolce albo lawa. Od trzeciej tury deski odpadają od brzegów.</li>
          <li>Kto pierwszy wygra ${Z.WINS} starcia, wygrywa pojedynek. Między starciami medyk przyszywa to, co akurat znajdzie.</li>
        </ol>
      </section>
    </section>`;
}

// ---------- Kto jest kim ----------

const mySeat = () => (table.isLocal ? null : Z.seatOf(table.state, table.me?.id));
const watching = () => !table.isLocal && !mySeat();
const nameOf = (seat) => (table.isLocal ? LOCAL_NAME[seat] : Z.playerAt(table.state, seat)?.name) ?? "Pusta zbroja";
const names = () => ({ a: nameOf("a"), b: nameOf("b") });
const arenaOf = (round) => T.ARENAS[(round - 1) % T.ARENAS.length];
const colored = (seat) => `<span style="color:${TEAM[seat]}">${escape(nameOf(seat))}</span>`;

// Rycerz, który teraz planuje na tym urządzeniu (null: nikt, tylko patrzymy albo czekamy).
function planner() {
  const { bout, match } = table.state;
  if (table.isLocal) return Z.SEATS.find((seat) => !bout.plans[seat]) ?? null;
  const seat = mySeat();
  const { sent } = table.ui.view;
  return seat && !bout.plans[seat] && !(sent?.match === match && sent.no === bout.no) ? seat : null;
}

// ---------- Ekrany ----------

function render() {
  const { ui, state } = table;
  if (!state.bout) return renderWaiting();
  if (!ui.view?.root.isConnected) ui.view = createView();
  sync(ui.view);
}

function closeArena() {
  document.body.classList.remove("is-fighting");
}

function renderWaiting() {
  closeArena();
  table.paint(`
    <section class="waiting">
      <h1 class="waiting-title">Czekamy na drugiego rycerza</h1>
      <p>Pojedynek zacznie się sam, gdy ktoś dołączy.</p>
      ${table.shareBox({ waiting: true })}
    </section>`);
  table.bindShare();
}

// ---------- Arena ----------
// view.phase: "plan" (planowanie), "play" (walka na ekranie), "card" (wynik starcia)
// view.no: tura, którą teraz widać. Wspólny stan może już być o turę dalej.

const ARENA = `
  <section class="arena">
    <canvas role="img" aria-label="Pomost z dwoma rycerzami"></canvas>
    <div class="hud">
      <div class="hud-side" data-seat="a"></div>
      <div class="hud-round"></div>
      <div class="hud-side" data-seat="b"></div>
    </div>
    <div class="tools">
      <a class="round" href="#" aria-label="Wyjdź z pojedynku">✕</a>
      <button type="button" class="round" data-tool="sound"></button>
    </div>
    <p class="log" role="status"></p>
    <div class="plan" hidden></div>
    <div class="overlay" hidden></div>
  </section>`;

function createView() {
  table.app.innerHTML = ARENA;
  document.body.classList.add("is-fighting");
  const root = table.app.querySelector(".arena");
  const view = {
    root,
    canvas: root.querySelector("canvas"),
    panel: root.querySelector(".plan"),
    overlay: root.querySelector(".overlay"),
    scene: createScene(),
    match: -1,
    no: -1,
    round: 1,
    phase: "plan",
    moves: [],      // wybrane ruchy, bez pierwszego, jeśli przepada przez ogłuszenie
    hint: null,     // ruch, którego opis widać
    ready: false,   // na jednym urządzeniu: czy telefon jest już u planującego
    sent: null,     // mój plan, którego nie ma jeszcze we wspólnym stanie: { match, no, moves, at }
    waitingSince: 0,
    shown: null,    // ruchy na górnym pasku: { a: [...], b: [...] }
    score: { a: 0, b: 0 },
    card: null,
    chat: null,
    outbox: null,
  };
  if (!table.isLocal) {
    view.outbox = createOutbox((message) => table.dispatch({ t: "chat", ...message }));
    view.chat = mountChat({ root, tools: root.querySelector(".tools"), send: (text) => view.outbox.add(text), onMessage: () => play("message") });
  }
  bindArena(view);
  requestAnimationFrame((now) => frame(view, now, now));
  return view;
}

function sync(view) {
  const { bout, match, last } = table.state;
  if (view.match === -1 || (view.phase === "plan" && view.match !== match)) {
    show(view);
  } else if (view.phase === "plan" && view.no !== bout.no) {
    // Oglądamy ostatnią turę, a jeśli przegapiliśmy więcej, przeskakujemy do bieżącej.
    if (last?.no === view.no && bout.no === view.no + 1) fight(view, last, bout);
    else show(view);
  }
  paint(view);
}

// Ustawia scenę na bieżący stan partii.
function show(view) {
  const { bout, match, last } = table.state;
  view.scene.load(bout, arenaOf(bout.round));
  Object.assign(view, { match, no: bout.no, round: bout.round, score: bout.score, shown: null, card: null });
  if (bout.winner) {
    view.card = { last, lost: bout.lost, winner: bout.winner, at: performance.now() };
    view.phase = "card";
  } else startPlanning(view);
}

// Zamyka kartę z wynikiem. Tura rozegrana, gdy karta była otwarta, też się pokaże.
function closeCard(view) {
  const { bout, match, last } = table.state;
  const same = match === view.match;
  const missed = same ? view.no : 0;
  if (last?.no === missed && bout.no === missed + 1) {
    view.scene.load({ ...last.before, turn: 1 }, arenaOf(last.round));
    Object.assign(view, { match, no: missed, round: last.round, score: same ? view.score : { a: 0, b: 0 }, card: null });
    fight(view, last, bout);
  } else show(view);
  sync(view);
}

function startPlanning(view) {
  Object.assign(view, { phase: "plan", moves: [], hint: null, ready: false, waitingSince: performance.now() });
  view.scene.setWarn(table.state.bout.turn);
  const last = table.state.last;
  if (!last || last.end) setLog(view, `Starcie ${view.round}. Pod pomostem ${{ krokodyle: "pływają krokodyle", kolce: "sterczą kolce", lawa: "bulgocze lawa" }[arenaOf(view.round)]}.`);
}

function fight(view, last, bout) {
  Object.assign(view, { phase: "play", shown: { a: [], b: [] }, sent: null });
  const { lost, winner, fighters } = bout;
  play("ready");
  view.scene.play(last, {
    onBeat(beat) {
      for (const seat of Z.SEATS) view.shown[seat].push(beat.did[seat]);
      setLog(view, "");
      paint(view);
    },
    onLanded(beat) {
      setLog(view, T.describeBeat(beat, names()));
      paint(view);
    },
    onDone() {
      view.no = last.no + 1;
      view.score = last.score;
      if (last.end) {
        view.phase = "card";
        view.card = { last, lost, winner, next: fighters, at: performance.now() };
        play("fanfare");
      } else {
        view.shown = null;
        startPlanning(view);
      }
      if (table.ui.view === view) sync(view);
    },
  });
}

// ---------- Planowanie ----------

const isStunned = (seat) => table.state.bout.fighters[seat].stun;
const slotsOf = (seat) => (isStunned(seat) ? Z.BEATS - 1 : Z.BEATS);
// Ogłuszony i tak nie wykona pierwszego ruchu, więc wpisujemy tam cokolwiek dozwolonego.
const fullPlan = (view, seat) => (isStunned(seat) ? ["fwd", ...view.moves] : view.moves);

function addMove(view, move) {
  const seat = planner();
  if (!seat) return;
  view.hint = move;
  if (view.moves.length < slotsOf(seat)) {
    view.moves = [...view.moves, move];
    play("pick");
  }
  paint(view);
}

function submit(view) {
  const seat = planner();
  if (!seat || view.moves.length < slotsOf(seat)) return;
  const { match, bout } = table.state;
  const moves = fullPlan(view, seat);
  view.moves = [];
  view.hint = null;
  view.ready = false;
  play("ready");
  if (!table.isLocal) {
    view.sent = { match, no: bout.no, moves, at: performance.now() };
    view.waitingSince = performance.now();
  }
  table.dispatch({ t: "plan", by: table.isLocal ? seat : table.me.id, match, no: bout.no, moves });
  paint(view);
}

const planks = (n) => `${n} ${plural(n, "deskę", "deski", "desek")}`;

function situation(seat) {
  const { bout } = table.state;
  const me = bout.fighters[seat];
  const foe = bout.fighters[Z.other(seat)];
  const lines = [`Przeciwnik stoi o ${planks(Math.abs(me.pos - foe.pos))} od ciebie.`];
  if (me.stun) lines.push("Widzisz gwiazdki: pierwszy ruch przepada.");
  else if (foe.stun) lines.push("Przeciwnik widzi gwiazdki: jego pierwszy ruch przepada.");
  if (Z.crumblesAfter(bout.turn)) {
    lines.push(me.pos === bout.lo || me.pos === bout.hi ? "Twoja deska odpadnie po tej turze!" : "Po tej turze odpadną skrajne deski.");
  }
  return lines.join(" ");
}

const BASE_MOVES = ["fwd", "back", "shield", "jump", "high", "mid", "low", "kick"];
const EXTRA_MOVES = ["throw", "butt", "bite"];

function editor(view, seat) {
  const { bout } = table.state;
  const me = bout.fighters[seat];
  const foe = bout.fighters[Z.other(seat)];
  const mirror = seat === "b";
  const full = view.moves.length >= slotsOf(seat);
  const thrown = view.moves.filter((move) => move === "throw").length;
  const slots = Array.from({ length: Z.BEATS }, (_, i) => {
    const index = isStunned(seat) ? i - 1 : i;
    if (index < 0) return `<li class="slot is-lost">${moveIcon("stun")}<span class="sr">Ruch 1 przepada przez ogłuszenie.</span></li>`;
    const move = view.moves[index];
    return move
      ? `<li><button type="button" class="slot is-full" data-remove="${index}" aria-label="Ruch ${i + 1}: ${Z.MOVES[move].name}. Usuń">${moveIcon(move, mirror)}</button></li>`
      : `<li class="slot${index === view.moves.length ? " is-next" : ""}"><span aria-hidden="true">${i + 1}</span><span class="sr">Ruch ${i + 1}: pusty</span></li>`;
  }).join("");
  const tiles = [...BASE_MOVES, ...EXTRA_MOVES.filter((move) => Z.canDo(me, move))]
    .map((move) => {
      const can = Z.canDo(me, move);
      const spent = move === "throw" && thrown >= me.ammo;
      const note = !can ? T.whyNot(move) : move === "throw" ? `× ${me.ammo - thrown}` : "";
      return `<button type="button" class="move" data-move="${move}" ${can && !spent && !full ? "" : "disabled"}>${moveIcon(move, mirror)}<span>${Z.MOVES[move].name}</span>${note ? `<small>${note}</small>` : ""}</button>`;
    })
    .join("");
  const text = view.hint ? T.hint(view.hint, me, foe, arenaOf(view.round)) : situation(seat);
  return `
    <p class="plan-text" aria-live="polite">${view.hint ? `<b>${Z.MOVES[view.hint].name}.</b> ` : ""}${text}</p>
    <div class="plan-row">
      <ol class="slots">${slots}</ol>
      <button type="button" class="btn-quiet" data-action="random">Losuj</button>
      <button type="button" class="btn" data-action="submit" ${full ? "" : "disabled"}>Do boju!</button>
    </div>
    <div class="moves">${tiles}</div>`;
}

function waitingPanel(view) {
  const { bout } = table.state;
  const seat = mySeat();
  const free = Z.SEATS.find((s) => !Z.playerAt(table.state, s));
  if (free) return `<p class="plan-text"><b>Jedna zbroja jest pusta.</b> Pojedynek potrwa dalej, gdy ktoś dołączy. Kod gry <span class="code">${table.code}</span></p>`;
  if (!seat) {
    const late = Z.SEATS.filter((s) => !bout.plans[s]);
    return `<p class="plan-text">${late.length === 2 ? "Rycerze knują." : `${escape(nameOf(late[0]))} jeszcze knuje.`}</p>`;
  }
  const foe = Z.other(seat);
  const mine = bout.plans[seat] ?? view.sent?.moves ?? [];
  const stalled = performance.now() - view.waitingSince > STALLED_AFTER;
  return `
    <p class="plan-text"><b>Twój plan jest gotowy.</b> ${escape(nameOf(foe))} jeszcze knuje.</p>
    <div class="plan-row">
      <ol class="slots">${mine.map((move, i) => `<li class="slot is-full">${moveIcon(i === 0 && isStunned(seat) ? "stun" : move, seat === "b")}</li>`).join("")}</ol>
    </div>
    ${stalled ? '<div class="plan-row plan-stalled"><button type="button" class="btn-quiet" data-action="hurry">Niech walczy na oślep</button><button type="button" class="btn-quiet" data-action="remove">Zwolnij tę zbroję</button></div>' : ""}`;
}

// ---------- Wynik starcia ----------

const COUNTED = [["arms", "Ręce"], ["legs", "Nogi"], ["head", "Głowy"], ["half", "Korpusy"], ["pit", "Upadki"]];

function resultCard(view) {
  const { last, lost, winner, next } = view.card;
  const { match } = table.state;
  const score = `<p class="score">${colored("a")} <b>${view.score.a} : ${view.score.b}</b> ${colored("b")}</p>`;
  const after = last ? (last.crumble ?? last.beats[last.beats.length - 1]).after : null;
  const ends = after ? Z.SEATS.filter((seat) => after[seat].dead).map((seat) => `${escape(nameOf(seat))} ${T.describeDeath(after[seat].dead, arenaOf(last.round))}.`).join(" ") : "";
  if (winner) {
    const again = match !== view.match;
    return `
      <h2>Wygrywa ${colored(winner)}!</h2>
      <p>${ends}</p>
      ${score}
      <table class="report">
        <caption>Straty według medyka</caption>
        <thead><tr><td></td><th scope="col">${colored("a")}</th><th scope="col">${colored("b")}</th></tr></thead>
        <tbody>${COUNTED.map(([key, label]) => `<tr><th scope="row">${label}</th><td>${lost.a[key]}</td><td>${lost.b[key]}</td></tr>`).join("")}</tbody>
      </table>
      ${again ? "<p>Rewanż już czeka.</p>" : ""}
      <div class="card-actions">
        ${watching() && !again ? "" : `<button type="button" class="btn" data-action="rematch">${again ? "Do boju!" : "Rewanż"}</button>`}
        <a class="btn-quiet" href="#">Menu</a>
      </div>`;
  }
  const patches = Z.SEATS.map((seat) => [seat, T.describePatches(last.before.fighters[seat].parts, next[seat].parts)]).filter(([, text]) => text);
  return `
    <h2>${last.end === "remis" ? "Remis! Nikt nie ustał." : `Starcie dla: ${colored(last.end)}`}</h2>
    <p>${ends}</p>
    ${score}
    ${patches.length ? `<p class="patches"><b>Medyk szył po ciemku.</b> ${patches.map(([seat, text]) => `${escape(nameOf(seat))}: ${text}.`).join(" ")}</p>` : ""}
    <div class="card-actions"><button type="button" class="btn btn-big" data-action="next">Następne starcie</button></div>`;
}

function handover(seat) {
  return `
    <h2>${colored(seat)} planuje</h2>
    <p>${escape(nameOf(Z.other(seat)))} patrzy w sufit i nie podgląda.</p>
    <div class="card-actions"><button type="button" class="btn btn-big" data-action="ready">Mam telefon</button></div>`;
}

// ---------- Rysowanie interfejsu ----------

// Zmienia HTML tylko wtedy, gdy trzeba, i nie gubi fokusu klawiatury.
function setHtml(el, html) {
  if (el.shownHtml === html) return;
  const active = el.contains(document.activeElement) ? document.activeElement : null;
  const key = active && ["move", "action", "remove"].map((name) => active.dataset[name] && `[data-${name}="${active.dataset[name]}"]`).find(Boolean);
  el.innerHTML = el.shownHtml = html;
  if (key) el.querySelector(key)?.focus();
}

const setLog = (view, text) => {
  view.logText = text;
};

function paintHud(view) {
  for (const el of view.root.querySelectorAll(".hud-side")) {
    const { seat } = el.dataset;
    const pips = Array.from({ length: Z.WINS }, (_, i) => `<i class="${i < view.score[seat] ? "is-won" : ""}"></i>`).join("");
    const shown = view.shown?.[seat];
    const moves = shown
      ? Array.from({ length: Z.BEATS }, (_, i) => `<li class="${i === shown.length - 1 ? "is-now" : ""}">${shown[i] ? moveIcon(shown[i], seat === "b") : "?"}</li>`).join("")
      : "";
    setHtml(el, `
      <span class="hud-name" style="color:${TEAM[seat]}">${escape(nameOf(seat))}</span>
      <span class="pips" role="img" aria-label="Wygrane starcia: ${view.score[seat]} z ${Z.WINS}">${pips}</span>
      ${moves ? `<ol class="hud-moves" aria-hidden="true">${moves}</ol>` : ""}`);
  }
  setHtml(view.root.querySelector(".hud-round"), `Starcie ${view.round}`);
}

function paint(view) {
  paintHud(view);
  const planning = view.phase === "plan";
  const seat = planning ? planner() : null;
  const passing = seat && table.isLocal && !view.ready;

  setHtml(view.panel, !planning || passing ? "" : seat ? editor(view, seat) : waitingPanel(view));
  view.panel.hidden = !planning || Boolean(passing);
  setHtml(view.overlay, view.phase === "card" ? resultCard(view) : passing ? handover(seat) : "");
  view.overlay.hidden = !view.overlay.innerHTML;

  const editing = seat && !passing && view.moves.length;
  view.scene.showPath(editing ? { seat, stops: Z.plannedPath(table.state.bout.fighters[seat], seat, fullPlan(view, seat)) } : null);

  const log = view.root.querySelector(".log");
  const text = table.online ? (view.phase === "card" ? "" : view.logText ?? "") : "Brak połączenia. Próbuję połączyć się ponownie.";
  if (log.textContent !== text) log.textContent = text;
  log.classList.toggle("is-alert", !table.online);
  if (view.chat) paintChat(view);
}

function paintChat(view) {
  const seat = mySeat();
  view.chat.update({
    messages: table.state.chat,
    pending: view.outbox.waiting,
    canWrite: Boolean(seat),
    author: (message) => {
      const from = message ? message.seat : seat;
      return { name: nameOf(from), color: TEAM[from], mine: from === seat };
    },
  });
}

// ---------- Dotknięcia ----------

function bindArena(view) {
  const { root } = view;
  const sound = root.querySelector('[data-tool="sound"]');
  const paintSound = () => {
    sound.innerHTML = isMuted() ? SOUND_OFF : SOUND_ON;
    sound.setAttribute("aria-label", isMuted() ? "Włącz dźwięk" : "Wycisz");
  };
  sound.addEventListener("click", () => {
    toggleMuted();
    paintSound();
  });
  paintSound();
  root.addEventListener("pointerdown", unlockSound);
  root.addEventListener("keydown", unlockSound);

  view.panel.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { move, remove, action } = button.dataset;
    if (move) return addMove(view, move);
    if (remove) {
      view.moves = view.moves.filter((_, i) => i !== Number(remove));
      play("undo");
      return paint(view);
    }
    const seat = planner();
    const { bout, match } = table.state;
    if (action === "submit") submit(view);
    if (action === "random" && seat) {
      view.moves = Z.randomPlan(bout, seat).slice(0, slotsOf(seat));
      view.hint = null;
      play("pick");
      paint(view);
    }
    if (action === "hurry") table.dispatch({ t: "hurry", match, no: bout.no });
    if (action === "remove") {
      const [id] = Object.entries(table.state.players).find(([, p]) => p.seat === Z.other(mySeat())) ?? [];
      if (id && confirm(`Zwolnić zbroję, w której walczy ${nameOf(Z.other(mySeat()))}?`)) table.dispatch({ t: "remove", id });
    }
  });

  view.overlay.addEventListener("click", (event) => {
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "ready") {
      view.ready = true;
      paint(view);
    } else if (action === "next") {
      closeCard(view);
    } else if (action === "rematch") {
      if (table.state.match === view.match) table.dispatch({ t: "new", by: table.isLocal ? "a" : table.me.id, match: view.match });
      // U gospodarza i na jednym urządzeniu nowa partia już jest, a gość zaczeka na odpowiedź.
      if (table.state.match !== view.match) closeCard(view);
      else view.eager = true;
    }
  });
}

// ---------- Pętla ----------

function frame(view, now, before) {
  if (!view.root.isConnected || table.ui?.view !== view) return;
  requestAnimationFrame((next) => frame(view, next, now));
  tick(view, now);
  // Po uśpieniu karty animacja rusza stąd, gdzie stanęła.
  view.scene.update(Math.min(0.05, Math.max(0, (now - before) / 1000)));

  const { canvas } = view;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  view.scene.draw(canvas.getContext("2d"), width, height, covered(view));
}

// Ile dołu ekranu zasłania panel albo karta. Na telefonie poziomo karta leży na środku i zasłania co innego.
function covered({ root, panel, overlay }) {
  if (!panel.hidden) return panel.offsetHeight;
  return overlay.hidden || overlay.offsetTop < root.clientHeight / 4 ? 0 : root.clientHeight - overlay.offsetTop;
}

// Co pół sekundy: powtórki niedostarczonych wiadomości i planu oraz ponaglenie.
function tick(view, now) {
  if (now - (view.tickedAt ?? 0) < 500) return;
  view.tickedAt = now;
  const { bout, match } = table.state;
  if (view.phase === "card" && (view.eager || watching())) {
    const gone = match !== view.match || bout.no !== view.no;
    if (gone || (!view.card.winner && now - view.card.at > CARD_FOR)) {
      view.eager = false;
      return closeCard(view);
    }
  }
  if (table.isLocal) return;
  if (table.online) {
    view.outbox.flush(table.state.chat);
    const { sent } = view;
    if (sent && sent.match === match && sent.no === bout.no && !bout.plans[mySeat()] && now - sent.at > RESEND_AFTER) {
      sent.at = now;
      table.dispatch({ t: "plan", match, no: bout.no, moves: sent.moves });
    }
  }
  if (view.phase === "plan") paint(view);
}

table.run();
