// Przepisy i goście. We wspólnym stanie gry są tylko numery, czyli miejsca na listach PRZEPISY i GOSCIE.

export const SKLADNIKI = [
  { name: "ser", acc: "ser" },
  { name: "kapusta", acc: "kapustę" },
  { name: "grzyby", acc: "grzyby" },
  { name: "mięso", acc: "mięso" },
  { name: "jagody", acc: "jagody" },
  { name: "okrasa", acc: "okrasę" },
];
export const OKRASA = 5;
export const POZIOMY = ["domowe", "regionalne", "popisowe"];
export const POZIOM_JEDEN = ["domowy", "regionalny", "popisowy"];

// Koszty liczone od składnika, który daje przepis: [ten sam, następny, kolejny…]. Te same wzory przesunięte
// w kółko dla każdego składnika sprawiają, że wszystkie są tak samo potrzebne.
const KOSZTY = [
  [
    { stars: 0, cost: [0, 1, 1, 1, 1] },
    { stars: 0, cost: [0, 1, 2, 1, 1] },
    { stars: 0, cost: [0, 2, 0, 1, 2] },
    { stars: 0, cost: [1, 3, 0, 0, 1] },
    { stars: 0, cost: [0, 0, 1, 2, 0] },
    { stars: 0, cost: [0, 2, 0, 2, 0] },
    { stars: 0, cost: [0, 0, 0, 0, 3] },
    { stars: 1, cost: [0, 0, 4, 0, 0] },
  ],
  [
    { stars: 1, cost: [0, 0, 3, 2, 2] },
    { stars: 1, cost: [2, 3, 0, 3, 0] },
    { stars: 2, cost: [0, 4, 1, 0, 2] },
    { stars: 2, cost: [0, 3, 0, 0, 5] },
    { stars: 2, cost: [0, 0, 5, 0, 0] },
    { stars: 3, cost: [6, 0, 0, 0, 0] },
  ],
  [
    { stars: 3, cost: [0, 3, 5, 3, 3] },
    { stars: 4, cost: [0, 0, 0, 7, 0] },
    { stars: 4, cost: [3, 0, 3, 6, 0] },
    { stars: 5, cost: [3, 7, 0, 0, 0] },
  ],
];

// NAZWY[składnik][poziom]
const NAZWY = [
  [
    ["Ruskie od sąsiadki", "Leniwe na poniedziałek", "Twarogowe z miętą", "Serowe krzywo sklejone", "Z bryndzą po babci", "Kopytka udające pierogi", "Ser, ziemniak i nadzieja", "Twarogowe bez pośpiechu"],
    ["Podhalańskie z oscypkiem", "Kaszubskie z twarogiem i koprem", "Lubelskie z serem i kaszą", "Bieszczadzkie z kozim serem", "Mazurskie z serem wędzonym", "Sandomierskie z serem i gruszką"],
    ["Trzy sery i jeden widelec", "Serowe na szczudłach", "Sernik, który chciał być pierogiem", "Ser dojrzały bardziej niż kucharz"],
  ],
  [
    ["Z kapustą prosto z beczki", "Kapuśniaczki na jutro", "Kapusta z grochem i ciszą", "Z kiszoną po wujku", "Młoda kapusta, stary wałek", "Kapuściane na drugi dzień", "Z koperkiem po horyzont", "Z kapustą i pretensją"],
    ["Wigilijne z Mazowsza", "Śląskie z modrą kapustą", "Łowickie w paski", "Poznańskie z kiszoną i pyrą", "Kurpiowskie z kapustą i olejem", "Podlaskie z kapustą i kminkiem"],
    ["Kapusta w smokingu", "Dwanaście warstw kapusty", "Kiszona z roku, którego nikt nie pamięta", "Gołąbek w przebraniu pieroga"],
  ],
  [
    ["Z grzybami spod płotu", "Uszka bez barszczu", "Pieczarkowe z wtorku", "Z kurkami na maśle", "Z grzybem i kaszą", "Suszone ze strychu", "Maślakowe, trochę śliskie", "Grzybowe na oko"],
    ["Tucholskie z borowikiem", "Roztoczańskie z kurką", "Białowieskie prosto z lasu", "Świętokrzyskie z rydzem", "Suwalskie z podgrzybkiem", "Noteckie po deszczu"],
    ["Cała polana w jednym pierogu", "Trufla z niepewnego źródła", "Tajne miejsce grzybiarza", "Pieróg mgłą podszyty"],
  ],
  [
    ["Z mięsem z rosołu", "Z boczkiem i spokojem", "Z kaczką z niedzieli", "Skwarkowe na śniadanie", "Z mielonym po remoncie", "Z wątróbką dla odważnych", "Mięsne odsmażane dwa razy", "Z kiełbasą po ognisku"],
    ["Kresowe kołduny", "Galicyjskie z wołowiną", "Kociewskie z gęsiną", "Podkarpackie z jagnięciną", "Wielkopolskie z kaczką i jabłkiem", "Zagłębiowskie z kaszanką"],
    ["Pieróg wielkości poduszki", "Dziczyzna z przemową kucharza", "Cztery mięsa i zgoda w rodzinie", "Wołowina gotowana od wczoraj"],
  ],
  [
    ["Z jagodami na fioletowy język", "Z truskawką w czerwcu", "Z wiśnią, uwaga na pestkę", "Ze śliwką i cynamonem", "Z jabłkiem od teściowej", "Z malinami prosto z krzaka", "Z rabarbarem na kwaśno", "Z jagodą pod górą śmietany"],
    ["Borowiackie z borówką", "Beskidzkie z jagodą", "Kujawskie z powidłami", "Grójeckie z jabłkiem", "Lubuskie z winogronem", "Nadwiślańskie z wiśnią"],
    ["Płonące jagody, gasić śmietaną", "Kompot zamknięty w cieście", "Pieróg, który je się oczami", "Jagody zbierane z drabiny o świcie"],
  ],
];

// Przepis: { level, gives (numer składnika), stars, cost: [ser, kapusta, grzyby, mięso, jagody], name }
export const PRZEPISY = KOSZTY.flatMap((patterns, level) =>
  NAZWY.flatMap((names, gives) =>
    patterns.map(({ stars, cost }, i) => ({ level, gives, stars, cost: [0, 1, 2, 3, 4].map((c) => cost[(c - gives + 5) % 5]), name: names[level][i] })),
  ),
);

export const GWIAZDKI_GOSCIA = 3;
const NAZWY_GOSCI = [
  "Babcia z kuzynką", "Krytyk z notesem", "Wycieczka szkolna", "Zespół weselny", "Straż po akcji",
  "Para na pierwszej randce", "Autokar seniorów", "Ekipa remontowa", "Chór parafialny", "Listonosz na przerwie",
];

// Pięcioro gości chce po 4 dostawców dwóch składników, a pięcioro po 3 dostawców trzech.
export const GOSCIE = NAZWY_GOSCI.map((name, i) => {
  const first = i % 5;
  const wants = i < 5 ? [first, first + 1] : [first, first + 1, first + 2];
  return { name, needs: [0, 1, 2, 3, 4].map((c) => (wants.some((w) => w % 5 === c) ? (i < 5 ? 4 : 3) : 0)) };
});
