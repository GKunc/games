// Postacie Nokautu: siła, szybkość i lista ciosów. Bez rysowania, wygląd jest w figury.js.
//
// Zapis ciosu (input), taki sam jak na liście ciosów w grze:
//   LP, PP  lewa i prawa pięść       LN, PN  lewa i prawa noga
//   f+, b+, d+, u+  z ruchem do przodu, do tyłu, w dół, w górę
//   ff+  z doskoku    ss+  z kroku w bok    j+P, j+N  pięść i noga w wyskoku
//   „LP PP PN” to seria: cios „LP PP” przechodzi w następny, jeśli wciśniesz PN.
//
// Czasy są w krokach symulacji (60 na sekundę): start to krok, w którym cios trafia, active ile kroków
// może trafić, recover ile trwa powrót do postawy. hit i block mówią, o ile kroków szybciej od przeciwnika
// odzyskuje ruch bijący (ujemne: wolniej).

const DEFAULTS = {
  hit: 5,        // przewaga po trafieniu
  block: -6,     // przewaga po zablokowaniu
  push: 0.35,    // o ile metrów odsuwa
  width: 0.36,   // jak daleko w bok sięga; duże wartości łapią krok w bok
  adv: 0.15,     // o ile metrów cios niesie do przodu
  pop: null,     // [w górę, w tył]: wyrzuca w powietrze
  auto: null,    // cios, który następuje sam po trafieniu
};

// level: "high" przelatuje nad kucającym, "mid" trafia kucającego, "low" trafia stojącego mimo bloku,
// "throw" chwyta mimo bloku na stojąco, "parry" odbija cios przeciwnika.
const m = (input, name, anim, level, [start, active, recover], dmg, reach, extra = {}) =>
  ({ ...DEFAULTS, input, name, anim, level, start, active, recover, dmg, reach, ...extra });

const LAUNCH = [0.094, 0.011];   // podbicie: czas na serię w powietrzu
const DROP = [0.046, 0.034];      // przewrócenie do tyłu
const TRIP = [0.036, 0.012];     // podcięcie
const FAR = [0.054, 0.068];      // odrzut pod ścianę

// Ciosy, które każdy ma podobne. Reszta listy jest własna.
const basics = ({ jab = 10, dmg = 1, reach = 0, jumpName = "Kopniak z wyskoku" }) => [
  m("d+LP", "Niski prosty", "niskiProsty", "low", [11, 2, 15], Math.round(6 * dmg), 1.15 + reach, { hit: 4, block: -5, crouch: true, push: 0.2 }),
  m("j+P", "Pięść z góry", "zGory", "mid", [8, 8, 8], Math.round(13 * dmg), 1.25 + reach, { hit: 6, block: -4, width: 0.45, adv: 0 }),
  m("j+N", jumpName, "wLocie", "mid", [8, 8, 8], Math.round(16 * dmg), 1.45 + reach, { hit: 8, block: -6, width: 0.45, adv: 0, pop: DROP }),
  m("wstanie", "Kopniak przy wstawaniu", "podciecie", "low", [16, 3, 24], Math.round(11 * dmg), 1.4 + reach, { hit: 4, block: -14, crouch: true, width: 0.8, hidden: true }),
  m("LP", "Lewy prosty", "prosty", "high", [jab, 2, 13], Math.round(6 * dmg), 1.2 + reach, { hit: 8, block: 1, push: 0.18 }),
];

export const FIGHTERS = [
  {
    id: "halny",
    color: "#7C9BFF",
    name: "Halny",
    style: "Zbójnicki",
    text: "Góral z hal. Kopie z przysiadu, wali z główki i nikomu nie schodzi z drogi.",
    quote: "Hej, komu jeszcze?",
    arena: "hala",
    stats: { sila: 4, szybkosc: 3, zasieg: 3 },
    hp: 156, walk: 1.02, size: 1.04, thrown: "przerzut",
    moves: [
      ...basics({ dmg: 1.05, jumpName: "Hołubiec" }),
      m("LP PP", "Lewy, prawy", "prawyProsty", "high", [10, 2, 18], 9, 1.25, { hit: 6, block: -2 }),
      m("LP PP LP", "Trzy po trzy", "czolo", "mid", [15, 3, 24], 17, 1.25, { block: -11, pop: DROP, adv: 0.3 }),
      m("PP", "Prawy prosty", "prawyProsty", "high", [12, 2, 17], 11, 1.25, { hit: 7, block: -3 }),
      m("PP LN", "Prosty i kolano", "kolano", "mid", [13, 3, 22], 14, 1.2, { block: -8, adv: 0.3 }),
      m("LN", "Kopniak w brzuch", "przedni", "mid", [15, 3, 20], 14, 1.45, { block: -8 }),
      m("PN", "Wysoki kopniak", "okrezny", "high", [14, 3, 23], 21, 1.45, { block: -9, pop: DROP, width: 0.7 }),
      m("f+LP", "Z główki", "czolo", "mid", [17, 3, 22], 21, 1.2, { hit: 9, block: -5, adv: 0.45, push: 0.5 }),
      m("f+PP", "Rąbanie drwa", "mlot", "mid", [20, 3, 24], 24, 1.35, { block: -7, pop: DROP, adv: 0.35, ground: true }),
      m("f+PN", "Kopniak z biodra", "boczny", "mid", [18, 3, 24], 22, 1.6, { block: -9, pop: FAR, adv: 0.3 }),
      m("b+PP", "Halny wiatr", "wiatrak", "high", [19, 6, 24], 23, 1.35, { block: -8, pop: DROP, width: 1.1, adv: 0.3 }),
      m("d+PP", "Hak spod serca", "hakPrawy", "mid", [15, 3, 25], 15, 1.2, { block: -13, pop: LAUNCH, adv: 0.25 }),
      m("d+LN", "Przysiad pierwszy", "zbojnickiL", "low", [16, 3, 17], 8, 1.35, { hit: 4, block: -10, crouch: true }),
      m("d+LN PN", "Przysiad drugi", "zbojnickiP", "low", [14, 3, 18], 9, 1.35, { hit: 4, block: -11, crouch: true, adv: 0.2 }),
      m("d+LN PN LN", "Wyskok zbója", "holubiec", "mid", [16, 4, 26], 18, 1.4, { block: -14, pop: DROP, adv: 0.3, hop: 0.45 }),
      m("d+PN", "Podcięcie", "podciecie", "low", [21, 3, 27], 15, 1.45, { block: -16, pop: TRIP, crouch: true, width: 0.8 }),
      m("ff+PN", "Hołubiec z rozbiegu", "holubiec", "mid", [18, 4, 24], 24, 1.6, { block: -6, pop: FAR, adv: 0.9, hop: 0.45 }),
      m("u+PN", "Kopniak pod niebo", "zWyskoku", "mid", [17, 4, 26], 14, 1.35, { block: -13, pop: LAUNCH, hop: 0.4, adv: 0.25 }),
      m("rzut", "Przez biodro", "chwyt", "throw", [12, 3, 24], 34, 1.05, { adv: 0.25 }),
      m("furia", "Zbójnicki do upadłego", "czolo", "mid", [20, 4, 34], 14, 1.45, { block: -18, armor: true, adv: 0.7, auto: "furia 2", hold: 40 }),
      m("furia 2", "", "zbojnickiL", "mid", [12, 3, 16], 10, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 3", "", "zbojnickiP", "mid", [11, 3, 16], 10, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 4", "", "holubiec", "mid", [18, 4, 30], 26, 2.2, { pop: FAR, hidden: true, width: 2, hop: 0.6, adv: 0.4 }),
    ],
    combo: ["LP PP", "f+LP"],
  },
  {
    id: "iskra",
    color: "#2EC4B6",
    name: "Iskra",
    style: "Kickboxing",
    text: "Dachy miasta to jej ring. Bije szybko, długimi seriami, i rzadko przestaje.",
    quote: "Już? Dopiero się rozgrzałam.",
    arena: "dach",
    stats: { sila: 2, szybkosc: 5, zasieg: 3 },
    hp: 146, walk: 1.18, size: 0.97, thrown: "kolana",
    moves: [
      ...basics({ jab: 9, dmg: 0.95, jumpName: "Latające kolano" }),
      m("LP PP", "Lewy, prawy", "prawyProsty", "high", [9, 2, 16], 8, 1.25, { hit: 6, block: -1 }),
      m("LP PP PN", "Klasyka", "okrezny", "high", [14, 3, 22], 16, 1.5, { block: -9, pop: DROP, width: 0.7 }),
      m("LP PP LN", "Klasyka nisko", "niskiKopniak", "low", [14, 3, 20], 10, 1.4, { hit: 4, block: -12 }),
      m("PP", "Prawy prosty", "prawyProsty", "high", [11, 2, 16], 10, 1.25, { hit: 7, block: -2 }),
      m("PP LP", "Prosty i sierp", "sierpLewy", "high", [12, 3, 18], 10, 1.2, { hit: 6, block: -4, width: 0.6 }),
      m("PP LP PN", "Trzy iskry", "okrezny", "mid", [14, 3, 24], 16, 1.45, { block: -11, pop: DROP, width: 0.7 }),
      m("LN", "Kopniak w brzuch", "przedni", "mid", [13, 3, 18], 12, 1.45, { block: -7 }),
      m("LN PN", "Raz, dwa", "okrezny", "high", [15, 3, 22], 16, 1.5, { block: -8, pop: DROP, width: 0.7 }),
      m("PN", "Wysoki kopniak", "okrezny", "high", [12, 3, 20], 18, 1.5, { block: -7, pop: DROP, width: 0.7 }),
      m("f+LN", "Kolano", "kolano", "mid", [14, 3, 18], 15, 1.2, { hit: 7, block: -4, adv: 0.35 }),
      m("f+PP", "Podwójny hak", "hakPrawy", "mid", [15, 3, 20], 14, 1.2, { hit: 8, block: -7, adv: 0.3 }),
      m("f+PN", "Kopniak boczny", "boczny", "mid", [17, 3, 22], 20, 1.65, { block: -8, pop: FAR, adv: 0.35 }),
      m("b+PP", "Obrotowa pięść", "obrotowaPiesc", "high", [16, 3, 22], 20, 1.3, { block: -7, pop: DROP, width: 1, adv: 0.25 }),
      m("b+PN", "Pięta z obrotu", "obrotowaPieta", "high", [18, 4, 22], 24, 1.55, { block: -6, pop: DROP, width: 1, adv: 0.25 }),
      m("d+PP", "Hak", "hakPrawy", "mid", [14, 3, 25], 13, 1.2, { block: -13, pop: LAUNCH, adv: 0.25 }),
      m("d+LN", "Kopniak w łydkę", "niskiKopniak", "low", [15, 3, 17], 9, 1.4, { hit: 4, block: -11 }),
      m("d+LN PN", "Nisko i wysoko", "okrezny", "high", [15, 3, 23], 17, 1.5, { block: -10, pop: DROP, width: 0.7 }),
      m("d+PN", "Podcięcie", "podciecie", "low", [20, 3, 26], 14, 1.45, { block: -15, pop: TRIP, crouch: true, width: 0.8 }),
      m("ff+LN", "Kolano z rozbiegu", "zWyskoku", "mid", [16, 4, 22], 22, 1.4, { block: -4, pop: FAR, adv: 0.9, hop: 0.35 }),
      m("u+PN", "Kopniak pod niebo", "zWyskoku", "mid", [16, 4, 26], 13, 1.35, { block: -13, pop: LAUNCH, hop: 0.4, adv: 0.25 }),
      m("rzut", "Klincz", "chwyt", "throw", [11, 3, 24], 30, 1.05, { adv: 0.25 }),
      m("furia", "Zwarcie", "kolano", "mid", [18, 4, 34], 12, 1.4, { block: -18, armor: true, adv: 0.7, auto: "furia 2", hold: 40 }),
      m("furia 2", "", "prosty", "mid", [8, 2, 10], 6, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 3", "", "prawyProsty", "mid", [8, 2, 10], 6, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 4", "", "sierpLewy", "mid", [9, 2, 12], 8, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 5", "", "obrotowaPieta", "mid", [20, 4, 30], 25, 2.2, { pop: FAR, hidden: true, width: 2, adv: 0.3 }),
    ],
    combo: ["LP PP", "LN PN"],
  },
  {
    id: "mlot",
    color: "#E4644F",
    name: "Młot",
    style: "Siła kowala",
    text: "Trzydzieści lat przy kowadle. Powolny, ale po jego rzucie długo się wstaje.",
    quote: "Kuj, póki leży.",
    arena: "huta",
    stats: { sila: 5, szybkosc: 1, zasieg: 4 },
    hp: 145, walk: 0.84, size: 1.16, thrown: "mlotem",
    moves: [
      ...basics({ jab: 12, dmg: 1.2, reach: 0.1, jumpName: "Buty z góry" }),
      m("LP PP", "Lewy, prawy", "prawyProsty", "high", [12, 2, 20], 12, 1.35, { hit: 6, block: -3 }),
      m("LP PP LP", "Trzy uderzenia", "mlot", "mid", [18, 3, 25], 20, 1.45, { block: -9, pop: DROP, ground: true }),
      m("PP", "Prawy młot", "sierpPrawy", "high", [15, 3, 20], 17, 1.35, { hit: 8, block: -3, width: 0.6, push: 0.5 }),
      m("PP LP", "Drugi młot", "sierpLewy", "high", [16, 3, 22], 17, 1.35, { hit: 6, block: -6, width: 0.6 }),
      m("LN", "Kopniak w drzwi", "przedni", "mid", [17, 3, 22], 18, 1.5, { block: -8, push: 0.6 }),
      m("PN", "Ciężki but", "boczny", "mid", [20, 3, 25], 24, 1.6, { block: -10, pop: FAR }),
      m("f+LP", "Z bara", "bark", "mid", [18, 4, 22], 22, 1.2, { block: -7, pop: FAR, adv: 0.75 }),
      m("f+PP", "Kowadło", "mlot", "mid", [22, 3, 25], 28, 1.45, { block: -4, pop: DROP, adv: 0.35, ground: true }),
      m("f+LN", "Kolano", "kolano", "mid", [16, 3, 21], 18, 1.25, { hit: 7, block: -6, adv: 0.35 }),
      m("b+PP", "Miech", "wiatrak", "high", [22, 7, 26], 28, 1.45, { block: -8, pop: FAR, width: 1.2, adv: 0.35 }),
      m("b+LP", "Uparty cios", "prawyProsty", "mid", [24, 3, 26], 27, 1.45, { block: -9, pop: DROP, armor: true, adv: 0.45 }),
      m("d+PP", "Podbicie kowala", "hakPrawy", "mid", [17, 3, 27], 18, 1.3, { block: -14, pop: LAUNCH, adv: 0.25 }),
      m("d+LN", "Kopniak w goleń", "niskiKopniak", "low", [18, 3, 19], 12, 1.4, { hit: 4, block: -12 }),
      m("d+PN", "Tąpnięcie", "tupniecie", "low", [24, 4, 26], 17, 1.7, { block: -15, pop: TRIP, width: 1.1, ground: true, quake: true }),
      m("ff+PP", "Rozpędzony młot", "mlot", "mid", [20, 4, 25], 30, 1.5, { block: -5, pop: FAR, adv: 0.9, ground: true }),
      m("u+PN", "But pod brodę", "zWyskoku", "mid", [20, 4, 28], 17, 1.4, { block: -15, pop: LAUNCH, hop: 0.3, adv: 0.25 }),
      m("rzut", "O ziemię", "chwyt", "throw", [11, 4, 24], 42, 1.15, { adv: 0.3 }),
      m("furia", "Gorące żelazo", "bark", "mid", [22, 5, 36], 16, 1.5, { block: -18, armor: true, adv: 0.9, auto: "furia 2", hold: 46 }),
      m("furia 2", "", "sierpPrawy", "mid", [14, 3, 16], 14, 2, { hold: 46, hidden: true, width: 2 }),
      m("furia 3", "", "sierpLewy", "mid", [14, 3, 16], 14, 2, { hold: 46, hidden: true, width: 2 }),
      m("furia 4", "", "mlot", "mid", [24, 4, 34], 28, 2.2, { pop: FAR, hidden: true, width: 2, quake: true }),
    ],
    combo: ["LP PP", "f+LP"],
  },
  {
    id: "rusalka",
    color: "#7FE0C3",
    name: "Rusałka",
    style: "Taniec jeziora",
    text: "Tańczy na brzegu, póki ktoś nie podejdzie. Nogi ma wszędzie, a rąk prawie nie używa.",
    quote: "Zatańczysz jeszcze raz?",
    arena: "pomost",
    stats: { sila: 3, szybkosc: 4, zasieg: 4 },
    hp: 138, walk: 1.1, size: 0.99, thrown: "przerzut",
    moves: [
      ...basics({ jab: 10, dmg: 0.95, jumpName: "Gwiazda" }),
      m("LP PP", "Fala i fala", "sierpPrawy", "high", [12, 3, 18], 10, 1.25, { hit: 6, block: -3, width: 0.6 }),
      m("LP PP PN", "Trzecia fala", "obrotowaPieta", "high", [17, 4, 22], 18, 1.55, { block: -8, pop: DROP, width: 1 }),
      m("PP", "Sierp", "sierpPrawy", "high", [13, 3, 18], 12, 1.25, { hit: 7, block: -3, width: 0.6 }),
      m("LN", "Wachlarz", "okreznyLewy", "mid", [15, 3, 19], 13, 1.5, { block: -7, width: 0.7 }),
      m("LN PN", "Podwójny wachlarz", "obrotowaPieta", "high", [16, 4, 22], 17, 1.55, { block: -8, pop: DROP, width: 1 }),
      m("PN", "Półksiężyc", "topor", "mid", [16, 3, 22], 19, 1.5, { hit: 6, block: -5, ground: true }),
      m("PN PN", "Pełnia", "gwiazda", "mid", [18, 5, 25], 19, 1.5, { block: -12, pop: DROP, adv: 0.45 }),
      m("f+LN", "Kopniak z piruetu", "obrotowaPieta", "mid", [18, 4, 21], 19, 1.55, { hit: 8, block: -6, width: 1, adv: 0.4 }),
      m("f+PN", "Gwiazda", "gwiazda", "mid", [21, 5, 23], 22, 1.55, { block: -4, pop: DROP, adv: 0.75 }),
      m("f+PP", "Odepchnięcie", "dlonie", "mid", [15, 3, 20], 14, 1.25, { hit: 7, block: -7, push: 0.7 }),
      m("b+PN", "Salto w tył", "salto", "mid", [15, 5, 30], 16, 1.3, { block: -20, pop: LAUNCH, hop: 0.75, adv: -0.3 }),
      m("d+PP", "Fontanna", "hakPrawy", "mid", [15, 3, 26], 12, 1.2, { block: -13, pop: LAUNCH, adv: 0.25 }),
      m("d+LN", "Muśnięcie", "niskiKopniak", "low", [15, 3, 17], 9, 1.4, { hit: 4, block: -10, crouch: true }),
      m("d+LN PN", "Wir", "podciecie", "low", [16, 3, 25], 13, 1.5, { block: -15, pop: TRIP, crouch: true, width: 0.8 }),
      m("d+PN", "Wielki wir", "podciecie", "low", [19, 4, 26], 16, 1.55, { block: -16, pop: TRIP, crouch: true, width: 1 }),
      m("ss+PN", "Kopniak z rąk", "stanieNaRekach", "mid", [17, 4, 24], 21, 1.5, { block: -9, pop: DROP, width: 0.8, crouch: true }),
      m("ff+PN", "Skok przez fale", "gwiazda", "mid", [19, 5, 23], 25, 1.6, { block: -3, pop: FAR, adv: 1 }),
      m("u+PN", "Kopniak pod niebo", "zWyskoku", "mid", [17, 4, 26], 13, 1.4, { block: -13, pop: LAUNCH, hop: 0.45, adv: 0.25 }),
      m("rzut", "Wciągnięcie", "chwyt", "throw", [12, 3, 24], 31, 1.05, { adv: 0.25 }),
      m("furia", "Taniec na dnie", "obrotowaPieta", "mid", [20, 5, 34], 12, 1.65, { block: -18, armor: true, adv: 0.7, auto: "furia 2", hold: 42, width: 0.9 }),
      m("furia 2", "", "okreznyLewy", "mid", [12, 3, 14], 9, 2, { hold: 42, hidden: true, width: 2 }),
      m("furia 3", "", "gwiazda", "mid", [15, 5, 15], 11, 2, { hold: 42, hidden: true, width: 2 }),
      m("furia 4", "", "salto", "mid", [15, 5, 32], 26, 2.2, { pop: [0.09, 0.06], hidden: true, width: 2, hop: 0.9 }),
    ],
    combo: ["LN PN", "f+PN"],
  },
  {
    id: "docent",
    color: "#D9B26A",
    name: "Docent",
    style: "Kung-fu katedry",
    text: "Wykłada historię, a po godzinach uczy pokory. Odbija ciosy i liczy błędy.",
    quote: "Proszę przyjść w sesji poprawkowej.",
    arena: "rynek",
    stats: { sila: 3, szybkosc: 4, zasieg: 2 },
    hp: 158, walk: 1.1, size: 0.98, thrown: "kolana",
    moves: [
      ...basics({ jab: 10, dmg: 1.1, jumpName: "Skok żurawia" }),
      m("LP LP", "Druga teza", "dlonPrawa", "high", [8, 2, 14], 6, 1.2, { hit: 6, block: -1, push: 0.15 }),
      m("LP LP LP", "Trzecia teza", "prosty", "high", [8, 2, 14], 6, 1.25, { hit: 6, block: -3, push: 0.15 }),
      m("LP LP LP PP", "Wniosek", "dlonie", "mid", [14, 3, 24], 17, 1.3, { block: -10, pop: FAR }),
      m("LP PP", "Teza i antyteza", "dlonPrawa", "high", [10, 2, 17], 9, 1.25, { hit: 6, block: -2 }),
      m("LP PP PN", "Przypis dolny", "podciecie", "low", [17, 3, 25], 13, 1.45, { block: -15, pop: TRIP, crouch: true }),
      m("PP", "Dłoń", "dlonPrawa", "high", [11, 2, 16], 11, 1.25, { hit: 7, block: -2 }),
      m("PP PP", "Łokieć", "lokiec", "mid", [14, 3, 21], 18, 1.15, { hit: 8, block: -7, adv: 0.4 }),
      m("LN", "Kopniak w brzuch", "przedni", "mid", [14, 3, 19], 13, 1.45, { block: -7 }),
      m("PN", "Żuraw", "zuraw", "high", [14, 3, 21], 21, 1.45, { block: -7, pop: DROP }),
      m("f+PP", "Łokieć z krokiem", "lokiec", "mid", [14, 3, 20], 20, 1.15, { hit: 9, block: -4, adv: 0.5, push: 0.5 }),
      m("f+LP", "Dwie dłonie", "dlonie", "mid", [17, 3, 21], 23, 1.3, { block: -6, pop: FAR, adv: 0.4 }),
      m("f+PN", "Kopniak boczny", "boczny", "mid", [17, 3, 23], 20, 1.6, { block: -9, pop: DROP, adv: 0.3 }),
      m("b+LP", "Zbicie", "zbicie", "parry", [3, 16, 18], 0, 0, { adv: 0, auto: "riposta" }),
      m("riposta", "Riposta", "dlonie", "mid", [9, 4, 24], 26, 2, { pop: FAR, hidden: true, width: 2 }),
      m("b+PP", "Obrotowa pięść", "obrotowaPiesc", "high", [17, 3, 22], 20, 1.3, { block: -8, pop: DROP, width: 1, adv: 0.25 }),
      m("d+PP", "Dłoń pod brodę", "hakPrawy", "mid", [14, 3, 25], 15, 1.2, { block: -13, pop: LAUNCH, adv: 0.25 }),
      m("d+LN", "Kopniak w kostkę", "niskiKopniak", "low", [15, 3, 17], 9, 1.4, { hit: 4, block: -11 }),
      m("d+PN", "Podcięcie", "podciecie", "low", [20, 3, 26], 15, 1.45, { block: -15, pop: TRIP, crouch: true, width: 0.8 }),
      m("ff+PN", "Lot żurawia", "holubiec", "mid", [17, 4, 24], 23, 1.6, { block: -5, pop: FAR, adv: 0.95, hop: 0.5 }),
      m("u+PN", "Kopniak pod niebo", "zWyskoku", "mid", [17, 4, 26], 13, 1.35, { block: -13, pop: LAUNCH, hop: 0.4, adv: 0.25 }),
      m("rzut", "Indeks", "chwyt", "throw", [11, 3, 24], 31, 1.05, { adv: 0.25 }),
      m("furia", "Egzamin ustny", "dlonie", "mid", [18, 4, 34], 11, 1.45, { block: -18, armor: true, adv: 0.7, auto: "furia 2", hold: 40 }),
      m("furia 2", "", "prosty", "mid", [7, 2, 8], 5, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 3", "", "dlonPrawa", "mid", [7, 2, 8], 5, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 4", "", "prosty", "mid", [7, 2, 8], 5, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 5", "", "dlonPrawa", "mid", [7, 2, 8], 5, 2, { hold: 40, hidden: true, width: 2 }),
      m("furia 6", "", "dlonie", "mid", [22, 4, 30], 27, 2.2, { pop: FAR, hidden: true, width: 2 }),
    ],
    combo: ["LP LP LP PP"],
  },
  {
    id: "blacha",
    color: "#FFB52E",
    name: "Blacha",
    style: "Złom bojowy",
    text: "Poskładany z kotła, rynien i jednego traktora. Pięść wystrzeliwuje na drugi koniec areny.",
    quote: "PSSST. KONIEC. ZMIANY.",
    arena: "huta",
    stats: { sila: 4, szybkosc: 2, zasieg: 5 },
    hp: 134, walk: 0.88, size: 1.1, thrown: "mlotem",
    moves: [
      ...basics({ jab: 11, dmg: 1.1, reach: 0.12, jumpName: "Prasa" }),
      m("LP PP", "Tłok, tłok", "prawyProsty", "high", [11, 2, 19], 11, 1.4, { hit: 6, block: -2 }),
      m("LP PP LN", "Trzy tłoki", "przedni", "mid", [16, 3, 23], 16, 1.5, { block: -10, pop: DROP }),
      m("PP", "Prawy tłok", "prawyProsty", "high", [13, 2, 18], 13, 1.45, { hit: 7, block: -3 }),
      m("PP PP", "Podwójny tłok", "sierpPrawy", "mid", [15, 3, 23], 15, 1.35, { block: -8, width: 0.6, pop: DROP }),
      m("LN", "Kopniak w brzuch", "przedni", "mid", [16, 3, 21], 15, 1.5, { block: -8 }),
      m("PN", "Zawias", "okrezny", "high", [16, 3, 23], 21, 1.5, { block: -8, pop: DROP, width: 0.7 }),
      m("f+PP", "Pięść na sprężynie", "rakieta", "mid", [24, 6, 32], 15, 3.2, { block: -10, pop: DROP, adv: 0, width: 0.3, far: true }),
      m("f+LP", "Taran", "bark", "mid", [18, 4, 23], 18, 1.25, { block: -8, pop: FAR, adv: 0.7 }),
      m("f+LN", "Kolano", "kolano", "mid", [16, 3, 20], 17, 1.25, { hit: 7, block: -6, adv: 0.35 }),
      m("b+PP", "Wirówka", "wiatrak", "high", [19, 10, 25], 24, 1.45, { block: -8, pop: DROP, width: 1.3, adv: 0.5 }),
      m("b+LP", "Para", "para", "mid", [17, 6, 24], 17, 1.5, { hit: 9, block: -5, width: 0.6, adv: 0, steam: true }),
      m("d+PP", "Podnośnik", "hakPrawy", "mid", [16, 3, 27], 16, 1.3, { block: -14, pop: LAUNCH, adv: 0.25 }),
      m("d+LP PP", "Winda", "hakPrawy", "mid", [16, 3, 25], 15, 1.3, { block: -13, pop: DROP, adv: 0.2 }),
      m("d+LN", "Kopniak w goleń", "niskiKopniak", "low", [17, 3, 18], 11, 1.45, { hit: 4, block: -12 }),
      m("d+PN", "Zgarniacz", "podciecie", "low", [22, 4, 27], 16, 1.55, { block: -16, pop: TRIP, crouch: true, width: 0.9 }),
      m("ff+PP", "Buldożer", "bark", "mid", [20, 5, 27], 20, 1.3, { block: -6, pop: FAR, adv: 1 }),
      m("u+PN", "Klapa", "zWyskoku", "mid", [19, 4, 28], 15, 1.4, { block: -14, pop: LAUNCH, hop: 0.3, adv: 0.25 }),
      m("rzut", "Na złom", "chwyt", "throw", [12, 3, 24], 38, 1.15, { adv: 0.25 }),
      m("furia", "Ciśnienie krytyczne", "para", "mid", [20, 6, 36], 14, 1.8, { block: -18, armor: true, adv: 0.6, auto: "furia 2", hold: 46, steam: true }),
      m("furia 2", "", "wiatrak", "mid", [12, 8, 14], 14, 2, { hold: 46, hidden: true, width: 2 }),
      m("furia 3", "", "sierpPrawy", "mid", [12, 3, 14], 12, 2, { hold: 46, hidden: true, width: 2 }),
      m("furia 4", "", "rakieta", "mid", [22, 6, 34], 28, 3.4, { pop: [0.06, 0.1], hidden: true, width: 2 }),
    ],
    combo: ["LP PP LN"],
  },
];

export const FIGHTER = {};
for (const fighter of FIGHTERS) {
  FIGHTER[fighter.id] = fighter;
  fighter.list = fighter.moves;
  fighter.moves = Object.fromEntries(fighter.list.map((move) => [move.input, move]));
  for (const move of fighter.list) {
    if (move.input.startsWith("j+")) move.air = true;
    // Dalsze ciosy furii i riposta trafiają zawsze, bo przeciwnik już dał się złapać.
    if (move.hidden && /^(furia|riposta)/.test(move.input)) move.sure = true;
    if (move.hold) move.push = 0.08;
    // Ciąg dalszy serii: „LP PP” to next.PP ciosu „LP”.
    const cut = move.input.lastIndexOf(" ");
    const parent = cut > 0 ? fighter.moves[move.input.slice(0, cut)] : null;
    if (move.input.startsWith("furia")) {
      const following = `furia ${Number(move.input.slice(6) || 1) + 1}`;
      if (fighter.moves[following]) move.auto = following;
    } else if (parent) {
      (parent.next ??= {})[move.input.slice(cut + 1)] = move.input;
    }
  }
}

export const isFighter = (id) => Object.hasOwn(FIGHTER, id);
