// Spiker Bitwy: co woła i jaki dźwięk do tego gra (dzwieki.js). Zawołania zgłasza silnik: call(t, id, drużyna).
//
// say: co czyta głos, jeśli telefon ma polski (bez tego czyta text). {kto} to imię gracza.

export const CALLS = {
  krew: { text: "Pierwsza krew!", sound: "call_blood" },
  podwojnie: { text: "Podwójne trafienie!", sound: "call_good" },
  potrojne: { text: "Potrójne trafienie!", sound: "call_great" },
  bomba: { text: "Ale przyłożył!", sound: "call_good" },
  dwa: { text: "Dwa żuki jednym ruchem!", sound: "call_great" },
  masakra: { text: "Masakra!", sound: "call_massacre" },
  burta: { text: "Za burtę!", sound: "call_horn" },
  lancuch: { text: "Reakcja łańcuchowa!", sound: "call_great" },
  swoi: { text: "Bratobójczy ogień!", sound: "call_shame" },
  sam: { text: "Sam sobie winny!", sound: "call_shame" },
  ladowanie: { text: "Twarde lądowanie!", sound: "call_fall" },
  pudlo: { text: "Pudło!", sound: "call_miss" },
  ostatni: { text: "{kto}: ostatni żuk!", say: "Ostatni żuk!", sound: "call_alarm" },
  odpada: { text: "{kto}: koniec drużyny!", say: "Koniec drużyny!", sound: "call_out" },
  pelna: { text: "{kto}: furia gotowa!", say: "Furia gotowa!", sound: "call_ready" },
  furia: { text: "FURIA!", sound: "call_fury" },
  zemsta: { text: "Zemsta zza grobu!", sound: "call_ghost" },
  wygrana: { text: "Koniec bitwy!", sound: "call_win" },

  trzesienie: { text: "Trzęsienie ziemi!", sound: "call_alarm" },
  tornado: { text: "Tornado!", sound: "call_alarm" },
  miny: { text: "Deszcz min!", sound: "call_alarm" },
  zrzut: { text: "Zrzut skrzynek!", sound: "call_good" },
  sztorm: { text: "Sztorm!", sound: "call_alarm" },
  glazy: { text: "Uwaga, głazy!", sound: "call_alarm" },
  lawina: { text: "Lawina!", sound: "call_alarm" },
  strop: { text: "Strop się wali!", sound: "call_alarm" },
  rozbiorka: { text: "Kamienice się walą!", sound: "call_alarm" },
  meteory: { text: "Deszcz meteorów!", sound: "call_alarm" },
};

// ---------- Głos ----------

let voice = null;

// Lista głosów bywa pusta, dopóki przeglądarka jej nie wczyta.
function findVoice() {
  const polish = speechSynthesis.getVoices().filter((v) => /^pl\b/i.test(v.lang.replace("_", "-")));
  voice = polish.find((v) => v.localService) ?? polish[0] ?? null;
}

// Czyta na głos, gdy telefon ma polski głos. Nowe zawołanie przerywa poprzednie.
export function say(text) {
  if (!("speechSynthesis" in globalThis)) return;
  if (!voice) findVoice();
  if (!voice) return;
  const speech = new SpeechSynthesisUtterance(text);
  speech.voice = voice;
  speech.lang = voice.lang;
  speech.rate = 1.15;
  speech.pitch = 0.75;
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
}

// iPhone pozwala mówić dopiero po tym, jak strona odezwała się raz w odpowiedzi na dotknięcie.
let primed = false;
export function primeVoice() {
  if (primed || !("speechSynthesis" in globalThis)) return;
  primed = true;
  findVoice();
  const silence = new SpeechSynthesisUtterance(" ");
  silence.volume = 0;
  speechSynthesis.speak(silence);
}

export function hush() {
  if ("speechSynthesis" in globalThis) speechSynthesis.cancel();
}
