// Zasady Rębajłów i wspólny stan pokoju (dla room-game.js). Czyste funkcje, bez ekranu.
//
// Dwaj rycerze stoją na pomoście z desek nad fosą. Obaj w tajemnicy planują po trzy ruchy, a potem ruchy
// wykonują się parami, jednocześnie. Kto traci kończynę, walczy dalej tym, co mu zostało.
//
// players: { id: { name, seat } }  – seat "a" (z lewej), "b" (z prawej) albo null (ogląda)
// rng                              – z tego losuje się następna partia
// match                            – numer partii w tym pokoju
// bout                             – bieżąca partia (null, póki nie ma dwóch graczy):
//   { rng, no, round, turn, lo, hi, fighters: { a, b }, plans: { a, b }, score, lost, winner }
//   no: numer tury od początku partii, lo i hi: pierwsza i ostatnia cała deska pomostu
// last                             – przebieg ostatniej tury, z którego oba telefony odtwarzają walkę:
//   { no, round, before: { lo, hi, fighters }, beats, crumble, end, score }
// chat: [{ id, seat, text }]
//
// Turę rozstrzyga telefon gospodarza i wysyła gotowy przebieg, więc drugi telefon niczego nie liczy.
// Plan przeciwnika jest we wspólnym stanie, a ekran go nie pokazuje, tak jak kości w Kościach kłamcy.

import { addMessage } from "../../assets/js/chat.js";

export const PLANKS = 9;
export const BEATS = 3;            // ruchów w turze
export const WINS = 3;             // tyle wygranych starć kończy partię
export const CRUMBLE_FROM = 3;     // po tej turze starcia pomost zaczyna się kruszyć
export const SEATS = ["a", "b"];
export const other = (seat) => (seat === "a" ? "b" : "a");
const START = { a: 3, b: 5 };
const FORWARD = { a: 1, b: -1 };

// ---------- Ruchy ----------
// reach: na ile desek sięga, zone: gdzie trafia stojącego

export const MOVES = {
  fwd: { name: "Naprzód" },
  back: { name: "W tył" },
  high: { name: "Cios w głowę", reach: 2, zone: "head" },
  mid: { name: "Cios w ręce", reach: 1, zone: "arms" },
  low: { name: "Cios w nogi", reach: 2, zone: "legs" },
  shield: { name: "Tarcza" },
  jump: { name: "Skok" },
  kick: { name: "Kopniak", reach: 1, zone: "push" },
  butt: { name: "Z główki", reach: 1, zone: "head" },
  bite: { name: "Gryź", reach: 1, zone: "legs" },
  throw: { name: "Rzut kończyną", reach: PLANKS, zone: "face" },
};

export const armsOf = (f) => (f.parts.shield ? 1 : 0) + (f.parts.sword ? 1 : 0);
export const legsOf = (f) => (f.parts.front ? 1 : 0) + (f.parts.back ? 1 : 0);

// Co da się zrobić tym, co zostało.
export function canDo(f, move) {
  const arms = armsOf(f);
  const legs = legsOf(f);
  switch (move) {
    case "fwd":
    case "back":
      return true;
    case "high":
    case "mid":
    case "low":
    case "shield": // bez tarczy zasłania się mieczem
      return arms > 0;
    case "jump":
      return legs > 0;
    case "kick":
      return legs === 2;
    case "throw":
      return arms > 0 && f.ammo > 0;
    case "butt":
      return arms === 0 && legs > 0;
    case "bite":
      return arms === 0 && legs === 0;
    default:
      return false;
  }
}

export const movesOf = (f) => Object.keys(MOVES).filter((move) => canDo(f, move));

// ---------- Losowanie (mulberry32, stan trzymany w partii) ----------

function random(holder) {
  holder.rng = (holder.rng + 0x6d2b79f5) | 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (holder, list) => list[Math.floor(random(holder) * list.length)];

// ---------- Rycerz ----------
// parts: każda część to jej rodzaj ("own" albo proteza), null: odcięta
// ammo: ile własnych kończyn leży w zasięgu rzutu, dead: null | "head" | "half" | "pit"

export const PROSTHETICS = {
  shield: ["ryba", "widelec", "kielbasa"],
  sword: ["ryba", "widelec", "kielbasa"],
  front: ["stolowa", "kura", "sprezyna"],
  back: ["stolowa", "kura", "sprezyna"],
  head: ["dynia", "wiadro", "kapusta"],
};
const OWN = { head: "own", shield: "own", sword: "own", front: "own", back: "own" };

const newFighter = (seat, parts) => ({
  pos: START[seat],
  parts: { ...parts },
  helmet: true,
  plate: true,
  stun: false,
  ammo: 0,
  dead: null,
});

// Medyk przed następnym starciem przyszywa, co znalazł: zamiast straconych części są protezy.
function patchUp(holder, f) {
  const parts = { ...f.parts };
  const gone = Object.keys(parts).filter((part) => !parts[part]);
  if (f.dead === "head") gone.push("head");
  // Z fosy wraca się bez dwóch losowych części.
  if (f.dead === "pit" || f.dead === "half") {
    const rest = Object.keys(parts).filter((part) => !gone.includes(part));
    for (let i = 0; i < 2 && rest.length; i++) gone.push(...rest.splice(Math.floor(random(holder) * rest.length), 1));
  }
  for (const part of gone) parts[part] = pick(holder, PROSTHETICS[part].filter((kind) => kind !== f.parts[part]));
  return parts;
}

// ---------- Jeden ruch obu rycerzy ----------

// Trafienie w daną część ciała: zwraca, co odpada, i zmienia rycerza.
function wound(f, zone, exposed) {
  if (zone === "arms") {
    // Kto właśnie wyciągnął rękę z mieczem, ten ją traci. Inaczej najpierw idzie ta z tarczą.
    const order = exposed === "sword" ? ["sword", "shield"] : ["shield", "sword"];
    const part = order.find((p) => f.parts[p]);
    if (part) {
      f.parts[part] = null;
      f.ammo += 1;
      return part;
    }
    zone = "belly";
  }
  if (zone === "legs") {
    const part = ["front", "back"].find((p) => f.parts[p]);
    f.parts[part] = null;
    f.ammo += 1;
    return part;
  }
  if (zone === "belly") {
    if (f.plate) {
      f.plate = false;
      return "plate";
    }
    f.dead = "half";
    return "half";
  }
  if (f.helmet) {
    f.helmet = false;
    return "helmet";
  }
  f.dead = "head";
  return "head";
}

// Wynik ataku: { by, move, result, part?, stun? }. Obrona i odległość z chwili uderzenia, po krokach.
//   miss: za daleko, block: tarcza, dodge: przeskoczony, over: nad głową siedzącego,
//   hit: coś odpadło (part), push: kopnięty o `far` desek, bonk: dostał kończyną
function strike(seat, moves, fighters) {
  const move = moves[seat];
  const { reach, zone } = MOVES[move] ?? {};
  if (!zone) return null;
  const foe = other(seat);
  const target = fighters[foe];
  const guard = moves[foe];
  const seated = legsOf(target) === 0;
  const out = { by: seat, move };
  if (target.dead || Math.abs(fighters.b.pos - fighters.a.pos) > reach) return { ...out, result: "miss" };
  // Udana obrona cała tarczą albo z obu nóg ogłusza atakującego, a okaleczona tylko ratuje skórę.
  // Kto siedzi na ziemi, chowa się za tarczą cały. Kopniaka tarcza nie zatrzyma.
  if (guard === "shield" && (zone === "head" || zone === "arms" || zone === "face" || (seated && zone === "legs"))) {
    return { ...out, result: "block", stun: zone !== "face" && armsOf(target) === 2 };
  }
  if (guard === "jump" && (zone === "legs" || zone === "push")) return { ...out, result: "dodge", stun: legsOf(target) === 2 };
  if (move === "high" && seated) return { ...out, result: "over" };
  if (zone === "push") return { ...out, result: "push", far: seated ? 3 : 2 };
  if (zone === "face") return { ...out, result: "bonk" };
  // Bez nóg wszystko jest niżej: cios w ręce trafia w głowę, a cios w nogi w ręce.
  const where = seated && move !== "butt" ? { arms: "head", legs: "arms" }[zone] : zone;
  return { ...out, result: "hit", where, exposed: ["high", "mid", "low"].includes(guard) ? "sword" : "shield" };
}

const copyFighter = (f) => ({ ...f, parts: { ...f.parts } });
const copyFighters = ({ a, b }) => ({ a: copyFighter(a), b: copyFighter(b) });

// Zwraca przebieg jednego ruchu:
//   did: co kto zrobił naprawdę ("stun": stał ogłuszony, "flail": nie miał już czym)
//   from, to: pozycje przed krokami i po nich, bump: zderzyli się, wanted: co flail chciał zrobić
//   hits: ataki (strike), after: rycerze po ruchu
export function playBeat(before, plans, i, lo, hi) {
  const f = copyFighters(before);
  const did = {};
  const wanted = {};
  for (const seat of SEATS) {
    const move = plans[seat][i];
    did[seat] = f[seat].stun ? "stun" : canDo(f[seat], move) ? move : "flail";
    if (did[seat] === "flail") wanted[seat] = move;
    f[seat].stun = false;
  }

  // Najpierw nogi.
  const from = { a: f.a.pos, b: f.b.pos };
  const goal = {};
  for (const seat of SEATS) goal[seat] = f[seat].pos + (did[seat] === "fwd" ? FORWARD[seat] : did[seat] === "back" ? -FORWARD[seat] : 0);
  const bump = goal.a >= goal.b;
  for (const seat of SEATS) {
    if (!(bump && did[seat] === "fwd")) f[seat].pos = goal[seat];
    if (f[seat].pos < lo || f[seat].pos > hi) f[seat].dead = "pit";
  }
  const to = { a: f.a.pos, b: f.b.pos };

  // Potem miecze. Obaj uderzają w tej samej chwili, więc oba ciosy liczymy, zanim cokolwiek odpadnie.
  const hits = SEATS.filter((seat) => !f[seat].dead).map((seat) => strike(seat, did, f)).filter(Boolean);
  for (const seat of SEATS) if (did[seat] === "throw" && !f[seat].dead) f[seat].ammo -= 1;
  for (const hit of hits) {
    const target = f[other(hit.by)];
    if (hit.stun) f[hit.by].stun = true;
    if (hit.result === "hit") {
      hit.part = wound(target, hit.where, hit.exposed);
    } else if (hit.result === "bonk") {
      target.stun = true;
      if (target.helmet) {
        target.helmet = false;
        hit.part = "helmet";
      }
    } else if (hit.result === "push") {
      target.pos -= FORWARD[other(hit.by)] * hit.far;
      if (!target.dead && (target.pos < lo || target.pos > hi)) target.dead = "pit";
    }
    delete hit.where;
    delete hit.exposed;
  }
  return { did, wanted, from, to, bump: bump && (did.a === "fwd" || did.b === "fwd"), hits, after: f };
}

// ---------- Tura i starcie ----------

export const crumblesAfter = (turn) => turn >= CRUMBLE_FROM;

const countLost = (lost, before, after) => {
  for (const seat of SEATS) {
    const mine = (lost[seat] = { ...lost[seat] });
    mine.arms += armsOf(before[seat]) - armsOf(after[seat]);
    mine.legs += legsOf(before[seat]) - legsOf(after[seat]);
    if (after[seat].dead) mine[after[seat].dead] += 1;
  }
};

function playTurn(bout) {
  const next = { ...bout, no: bout.no + 1, turn: bout.turn + 1, plans: { a: null, b: null }, lost: { ...bout.lost }, score: { ...bout.score } };
  const before = { lo: bout.lo, hi: bout.hi, fighters: bout.fighters };
  const beats = [];
  let fighters = bout.fighters;
  const over = () => fighters.a.dead || fighters.b.dead;
  for (let i = 0; i < BEATS && !over(); i++) {
    beats.push(playBeat(fighters, bout.plans, i, bout.lo, bout.hi));
    fighters = beats[i].after;
  }

  // Pomost kruszy się od brzegów, a kto stoi na skrajnej desce, leci razem z nią.
  let crumble = null;
  if (!over() && crumblesAfter(bout.turn)) {
    next.lo += 1;
    next.hi -= 1;
    fighters = copyFighters(fighters);
    for (const seat of SEATS) if (fighters[seat].pos < next.lo || fighters[seat].pos > next.hi) fighters[seat].dead = "pit";
    crumble = { lo: next.lo, hi: next.hi, after: fighters };
  }

  countLost(next.lost, bout.fighters, fighters);
  next.fighters = fighters;
  const last = { no: bout.no, round: bout.round, before, beats, crumble, end: null };

  if (over()) {
    const winner = fighters.a.dead && fighters.b.dead ? "remis" : fighters.a.dead ? "b" : "a";
    if (winner !== "remis") next.score[winner] += 1;
    last.end = winner;
    if (next.score[winner] >= WINS) next.winner = winner;
    else Object.assign(next, newRound(next, { a: patchUp(next, fighters.a), b: patchUp(next, fighters.b) }));
  }
  last.score = next.score;
  return { bout: next, last };
}

const newRound = (bout, parts) => ({
  round: bout.round + 1,
  turn: 1,
  lo: 0,
  hi: PLANKS - 1,
  fighters: { a: newFighter("a", parts.a), b: newFighter("b", parts.b) },
});

export function newBout(seed) {
  const none = { arms: 0, legs: 0, head: 0, half: 0, pit: 0 };
  const bout = { rng: seed | 0, no: 0, round: 0, plans: { a: null, b: null }, score: { a: 0, b: 0 }, lost: { a: none, b: none }, winner: null };
  return { ...bout, ...newRound(bout, { a: OWN, b: OWN }) };
}

// Losowy plan z ruchów, które rycerz teraz ma, bez wchodzenia do fosy własną nogą.
export function randomPlan(bout, seat, roll = Math.random) {
  const f = bout.fighters[seat];
  const moves = movesOf(f);
  let pos = f.pos;
  let thrown = 0;
  return Array.from({ length: BEATS }, () => {
    const fits = moves.filter((move) => {
      if (move === "throw") return thrown < f.ammo;
      const step = move === "fwd" ? FORWARD[seat] : move === "back" ? -FORWARD[seat] : 0;
      return pos + step >= bout.lo && pos + step <= bout.hi;
    });
    const move = fits[Math.floor(roll() * fits.length)];
    if (move === "throw") thrown += 1;
    if (move === "fwd") pos += FORWARD[seat];
    if (move === "back") pos -= FORWARD[seat];
    return move;
  });
}

// Gdzie rycerz stanie po kolejnych ruchach planu, jeśli nikt mu nie przeszkodzi.
export function plannedPath(f, seat, moves) {
  let pos = f.pos;
  return moves.map((move, i) => {
    if (i === 0 && f.stun) return pos;
    pos += move === "fwd" ? FORWARD[seat] : move === "back" ? -FORWARD[seat] : 0;
    return pos;
  });
}

// ---------- Pokój ----------

export const emptyState = (rng = 0) => ({ players: {}, rng, match: 0, bout: null, last: null, chat: [] });

export const seatOf = (state, id) => state.players[id]?.seat ?? null;
export const playing = (state, id) => seatOf(state, id) !== null;
export const playerAt = (state, seat) => Object.values(state.players).find((p) => p.seat === seat) ?? null;

// Miesza tekst do ziarna, żeby każda para i każda partia miały inne losowanie.
const mix = (rng, text) => [...text].reduce((sum, ch) => Math.imul(sum ^ ch.charCodeAt(0), 16777619), rng ^ 0x811c9dc5);

function start(state) {
  const match = state.match + 1;
  const rng = mix(state.bout?.rng ?? state.rng, `partia ${match}`);
  return { ...state, rng, match, bout: newBout(rng), last: null };
}

// Wolną zbroję zakłada pierwszy z oglądających, także w środku starcia. Dwie osoby zaczynają partię.
function seatPlayers(state) {
  const players = { ...state.players };
  for (const seat of SEATS) {
    if (Object.values(players).some((p) => p.seat === seat)) continue;
    const id = Object.keys(players).find((key) => !players[key].seat);
    if (id) players[id] = { ...players[id], seat };
  }
  const next = { ...state, players };
  return !state.bout && playerAt(next, "a") && playerAt(next, "b") ? start(next) : next;
}

function withPlan(state, seat, moves) {
  const bout = { ...state.bout, plans: { ...state.bout.plans, [seat]: moves } };
  return { ...state, ...(bout.plans.a && bout.plans.b ? playTurn(bout) : { bout }) };
}

export function reduce(state, action) {
  const { bout } = state;
  const seat = seatOf(state, action?.by);
  const open = bout && !bout.winner && action?.match === state.match && action.no === bout.no;
  switch (action?.t) {
    case "join": {
      const { by, name } = action;
      const known = state.players[by];
      if (known) return known.name === name ? state : { ...state, players: { ...state.players, [by]: { ...known, name } } };
      return seatPlayers({ ...state, rng: mix(state.rng, by), players: { ...state.players, [by]: { name, seat: null } } });
    }
    case "leave":
    case "remove": {
      const id = action.t === "leave" ? action.by : action.id;
      if (!state.players[id] || (action.t === "remove" && !state.players[action.by])) return state;
      const { [id]: gone, ...players } = state.players;
      return seatPlayers({ ...state, players });
    }
    case "plan": {
      if (!open || !seat || bout.plans[seat]) return state;
      const { moves } = action;
      if (!Array.isArray(moves) || moves.length !== BEATS || !moves.every((move) => canDo(bout.fighters[seat], move))) return state;
      return withPlan(state, seat, [...moves]);
    }
    case "hurry": {
      // Przeciwnik zasnął: ten, kto już zaplanował, może kazać mu walczyć na oślep.
      if (!open || !seat || !bout.plans[seat] || bout.plans[other(seat)]) return state;
      const holder = { rng: bout.rng };
      const moves = randomPlan(bout, other(seat), () => random(holder));
      return withPlan({ ...state, bout: { ...bout, rng: holder.rng } }, other(seat), moves);
    }
    case "new":
      return bout?.winner && seat && action.match === state.match ? start(state) : state;
    case "chat": {
      const chat = seat ? addMessage(state.chat, { id: action.id, seat, text: action.text }) : state.chat;
      return chat === state.chat ? state : { ...state, chat };
    }
    default:
      return state;
  }
}
