// Katalog gier. Żeby dodać grę: dopisz wpis tutaj i utwórz folder games/<slug>/index.html.
// status: "ready" – gra działa i da się w nią wejść, "soon" – jeszcze w budowie.
// mode: "screen" – wszyscy patrzą na jeden ekran, "pass" – telefon krąży między graczami,
// "phones" – każdy gra na swoim telefonie (połączone przez assets/js/sync.js).

export const categories = [
  { id: "all", label: "Wszystkie" },
  { id: "words", label: "Słowne" },
  { id: "party", label: "Imprezowe" },
  { id: "board", label: "Planszowe" },
];

export const games = [
  {
    slug: "kryptonim",
    name: "Kryptonim",
    pitch: "Kapitan podaje jedno słowo i liczbę. Drużyna szuka na planszy kart, które do niego pasują, omijając zabójcę.",
    category: "words",
    players: "4–10",
    time: "20 min",
    mode: "phones",
    color: "#FFC93C",
    status: "ready",
  },
  {
    slug: "szubienica",
    name: "Szubienica",
    pitch: "Zgadujcie litery hasła, zanim szubienica narysuje się do końca. Hasło losowe albo wpisane przez kogoś z was.",
    category: "words",
    players: "1–6",
    time: "5 min",
    mode: "screen",
    color: "#7CC7FF",
    status: "ready",
  },
  {
    slug: "zakazane-slowa",
    name: "Zakazane Słowa",
    pitch: "Opisz hasło drużynie, ale bez pięciu słów, które same cisną się na język. Czas leci.",
    category: "words",
    players: "4–12",
    time: "30 min",
    mode: "pass",
    color: "#FF6F91",
    status: "ready",
  },
  {
    slug: "kalambury",
    name: "Kalambury",
    pitch: "Pokaż albo narysuj hasło bez słowa. Telefon losuje hasła, odmierza czas i liczy punkty drużyn.",
    category: "party",
    players: "4+",
    time: "30 min",
    mode: "pass",
    color: "#9BE15D",
    status: "ready",
  },
  {
    slug: "na-czole",
    name: "Na czole",
    pitch: "Telefon przy czole, drużyna podpowiada, a ty zgadujesz. Przechyl w dół, gdy trafisz, w górę, żeby pominąć.",
    category: "party",
    players: "4+",
    time: "20 min",
    mode: "pass",
    color: "#FF9F5A",
    status: "ready",
  },
  {
    slug: "rewolwer",
    name: "Rewolwer",
    pitch: "Jedno hasło, drużyny na zmianę dostają po jednym słowie skojarzenia. Kto pierwszy zgadnie, bierze punkty, a każdy strzał jest wart mniej.",
    category: "party",
    players: "4–12",
    time: "20 min",
    mode: "screen",
    color: "#5EE0C8",
    status: "ready",
  },
  {
    slug: "statki",
    name: "Statki",
    pitch: "Ustaw flotę na kartce w kratkę i zatop statki przeciwnika. Z komputerem albo we dwoje, każdy na swoim telefonie.",
    category: "board",
    players: "1–2",
    time: "15 min",
    mode: "phones",
    color: "#B79CFF",
    status: "ready",
  },
];

// Filtry pokazujemy dopiero przy większej liczbie gier.
export const SHOW_FILTERS_FROM = 7;
