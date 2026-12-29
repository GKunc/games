// Odzywki rycerzy, napisy po ciosach i opisy tego, co się stało.
// Imiona wpisują gracze, więc zdania o nich są bez odmiany i bez zgadywania rodzaju.

import { MOVES, SEATS, armsOf, legsOf, other } from "./zasady.js";

// ---------- Dymki ----------

const SAY = {
  arm: ["To tylko draśnięcie!", "Mam drugą!", "I tak była zapasowa.", "Ej! To moja ulubiona!", "Oddawaj! Na niej jest zegarek!", "Kto mi teraz podrapie plecy?", "I tak bolała na zmianę pogody.", "Rękę proszę odłożyć tam, gdzie leżała."],
  lastArm: ["Teraz drzwi otwierasz ty.", "Nie szkodzi. Mam jeszcze czoło.", "Bez rąk! Mamo, jadę bez rąk!", "Brawa sobie daruję.", "To jak ja teraz zjem kolację?"],
  leg: ["Kto potrzebuje dwóch?", "I po maratonie.", "Przynajmniej nic mnie nie ciśnie w but.", "Halo, ta noga była pożyczona!", "Od dziś jestem flamingiem.", "Ubyło mi pięć kilo!"],
  lastLeg: ["Ładny widok z dołu.", "Siadaj, pogadamy.", "Koniec z praniem skarpetek!", "Kto wyłączył podłogę?", "Teraz jesteś w zasięgu moich zębów."],
  helmet: ["Fryzura!", "To był prezent od mamy!", "Dzwoni. Odbierzesz?", "Od razu lepiej słychać.", "Uwaga, wieje!"],
  plate: ["Nie patrz!", "Od jutra dieta.", "Przeciąg!", "Serduszka są modne!"],
  head: ["Widzę stąd swój dom!", "Ma ktoś nitkę?", "Lecę na przerwę!", "Coś mi strzyka w szyi.", "Tylko nie do kosza!", "O, moje plecy!"],
  half: ["Biorę na pół.", "Chyba się rozdwajam.", "Nogi, za mną!", "Od pasa w dół mam wolne."],
  miss: ["To był strzał ostrzegawczy.", "Komar tu był.", "Rozgrzewka!", "Specjalnie."],
  block: ["Puk, puk!", "Nikogo nie ma w domu.", "Nie dziś!", "Proszę dzwonić dzwonkiem."],
  dodge: ["Skakanka!", "Hopla!", "Wyżej, wyżej!", "Podłoga to lawa!"],
  over: ["Tu, na dole!", "Niżej, kochanie!", "Zaleta wzrostu."],
  bonk: ["Czy to była twoja noga?!", "Fuj, jeszcze ciepła!", "Piątka!", "Kto rzuca mięsem?"],
  push: ["Bez butów, proszę!", "Lecęęę!", "Mój kręgosłup!"],
  stun: ["Ładne gwiazdki.", "Mamo, jeszcze pięć minut.", "Który to z was trzech?", "Halo, recepcja?"],
  flail: ["Zaraz, a gdzie to było?", "Kończyna poza zasięgiem.", "Czegoś mi tu brakuje.", "No i czym?"],
  bump: ["Przepraszam!", "Proszę przodem.", "Korek."],
  bite: ["Mniam.", "Twarde jak u babci.", "Dosolić."],
  krokodyle: ["O, krokodylek!", "Dobry piesek?", "Kto to karmi?!"],
  kolce: ["Uwaga, stopieeeń!", "Akupunkturaaa!", "Zaraz zaboli!"],
  lawa: ["Ciepło, cieplej...", "Sauna! Nareszcie!", "Jeszcze tu wrócęęę!"],
};

// Ten sam numer daje na obu telefonach tę samą odzywkę, więc śmieszy oboje naraz.
export function say(key, number) {
  const list = SAY[key];
  return list[Math.abs(Math.imul(number + 7, 2654435761) >> 8) % list.length];
}

export const WORDS = {
  miss: ["Wziuu!", "Pudło!"],
  block: ["Klang!", "Bdęk!"],
  dodge: ["Hop!"],
  over: ["Fiuu!"],
  arm: ["Ciach!", "Chlast!"],
  leg: ["Chlast!", "Ciach!"],
  helmet: ["Brzdęk!", "Łup!"],
  plate: ["Brzdęk!"],
  head: ["Siup!", "Ciach!"],
  half: ["Na pół!"],
  push: ["Buch!", "Kop!"],
  bonk: ["Plask!"],
  bite: ["Chaps!"],
  bump: ["Bęc!"],
  krokodyle: ["Chrup!"],
  kolce: ["Nadziane!"],
  lawa: ["Skwierk!"],
};

// ---------- Areny ----------

export const ARENAS = ["krokodyle", "kolce", "lawa"];
export const PIT = {
  krokodyle: { edge: "są już tylko krokodyle", end: "kończy w paszczy krokodyla" },
  kolce: { edge: "są już tylko kolce", end: "kończy na kolcach" },
  lawa: { edge: "jest już tylko lawa", end: "kończy w lawie" },
};

// ---------- Opis ruchu ----------

const DOING = {
  fwd: "krok naprzód",
  back: "krok w tył",
  high: "cios w głowę",
  mid: "cios w ręce",
  low: "cios w nogi",
  shield: "zasłona",
  jump: "skok",
  kick: "kopniak",
  butt: "z główki",
  bite: "zęby w ruch",
  throw: "rzut kończyną",
  stun: "gwiazdki przed oczami",
};
const LOST = { shield: "bez ręki", sword: "bez ręki", front: "bez nogi", back: "bez nogi", helmet: "bez hełmu", plate: "bez napierśnika", head: "bez głowy", half: "w dwóch częściach" };

// Jedno zdanie na rycerza: co robi i co z tego wyszło.
export function describeBeat(beat, names) {
  return SEATS.map((seat) => {
    const did = beat.did[seat] === "flail" ? `${MOVES[beat.wanted[seat]].name.toLowerCase()}, ale nie ma czym` : DOING[beat.did[seat]];
    const taken = beat.hits.find((hit) => hit.by === other(seat));
    const now = taken?.part ? `, zostaje ${LOST[taken.part]}` : beat.after[seat].dead === "pit" ? ", spada z pomostu" : "";
    return `${names[seat]}: ${did}${now}.`;
  }).join(" ");
}

export function describeDeath(dead, arena) {
  return { head: "kończy bez głowy", half: "kończy w dwóch częściach", pit: PIT[arena].end }[dead];
}

// ---------- Protezy ----------

export const PROSTHETIC = {
  ryba: "ryba",
  widelec: "widelec",
  kielbasa: "kiełbasa",
  stolowa: "noga od stołu",
  kura: "kurza noga",
  sprezyna: "sprężyna",
  dynia: "dynia",
  wiadro: "wiadro",
  kapusta: "kapusta",
};
const INSTEAD = { shield: "ręki", sword: "ręki", front: "nogi", back: "nogi", head: "głowy" };

// Co medyk przyszył przed nowym starciem, a czego nie było w poprzednim.
export function describePatches(before, after) {
  return Object.keys(INSTEAD)
    .filter((part) => after[part] !== before[part])
    .map((part) => `${PROSTHETIC[after[part]]} zamiast ${INSTEAD[part]}`)
    .join(", ");
}

// ---------- Podpowiedzi przy planowaniu ----------

export function hint(move, me, foe, arena) {
  const seated = legsOf(foe) === 0;
  const low = legsOf(me) === 0;
  switch (move) {
    case "fwd":
      return "Krok w stronę przeciwnika. Przez niego nie przejdziesz.";
    case "back":
      return `Krok w tył. Za ostatnią deską ${PIT[arena].edge}.`;
    case "high":
      return seated ? "Przeciwnik siedzi na ziemi, więc ten cios przeleci mu nad głową." : "Sięga na 2 deski. Najpierw spada hełm, potem głowa. Zatrzyma go tarcza.";
    case "mid":
      if (seated) return "Sięga na 1 deskę. Przeciwnik siedzi, więc trafisz w głowę. Zatrzyma go tarcza.";
      return armsOf(foe) ? "Sięga na 1 deskę i odcina rękę. Zatrzyma go tarcza." : "Sięga na 1 deskę. Rąk już nie ma, więc najpierw napierśnik, potem przeciwnik na pół.";
    case "low":
      if (seated) return "Sięga na 2 deski. Nóg już nie ma, więc trafisz w ręce, a potem w brzuch.";
      return "Sięga na 2 deski i odcina nogę. Da się przeskoczyć.";
    case "shield":
      if (low) return "Kto siedzi na ziemi, chowa się cały. Zatrzymuje wszystko oprócz kopniaka.";
      return armsOf(me) === 2
        ? "Zatrzymuje ciosy w głowę i ręce, a atakujący traci następny ruch."
        : "Zasłona samym mieczem. Zatrzymuje ciosy w głowę i ręce.";
    case "jump":
      return legsOf(me) === 2 ? "Omija cios w nogi i kopniaka, a atakujący traci następny ruch." : "Skok na jednej nodze. Omija cios w nogi i kopniaka.";
    case "kick":
      return seated ? "Z bliska, na 1 deskę. Siedzący poleci o 3 deski, nawet z tarczą." : "Z bliska, na 1 deskę. Odrzuca o 2 deski, nawet z tarczą.";
    case "butt":
      return "Z bliska, na 1 deskę. Działa jak cios w głowę.";
    case "bite":
      return seated ? "Z bliska, na 1 deskę. Odgryza rękę." : "Z bliska, na 1 deskę. Odgryza nogę.";
    case "throw":
      return "Z każdej odległości, własną kończyną z ziemi. Ogłusza i strąca hełm. Zatrzyma ją tarcza.";
    default:
      return "";
  }
}

// Dlaczego ruch jest niedostępny.
export function whyNot(move) {
  return ["high", "mid", "low", "shield"].includes(move) ? "brak rąk" : move === "kick" ? "brak nogi" : "brak nóg";
}
