// Magiczne kody Bitwy: lista i rozpoznawanie wpisanego słowa. Co kod robi, liczy silnik.js (castCode).
//
// Kod wpisuje gracz na początku swojej tury, zanim ruszy czas. Działa dla wszystkich drużyn do końca partii,
// a wpisany drugi raz przestaje działać. Kody z once robią coś od razu, najwyżej raz na turę.
// Po dodaniu kodu, który zmienia zasady, podbij RULES w pokoj.js.

export const CODES = [
  { id: "komar", name: "KOMAR", text: "Każdy cios zabiera tylko 1 punkt życia. Nóż i piła i tak zabijają." },
  { id: "guma", name: "GUMA", text: "Żuki odbijają się jak piłki, a upadki nie bolą." },
  { id: "piorko", name: "PIÓRKO", text: "Wszystko jest lekkie jak piórko: skoki są wyższe, a pociski lecą dalej." },
  { id: "bum", name: "BUM", text: "Wybuchy robią dużo większe dziury." },
  { id: "kapelusz", name: "KAPELUSZ", text: "Rakieta, granat, koktajl, kwas, szyszka i wiertło strzelają czymś zupełnie innym." },
  { id: "disco", name: "DISCO", text: "Zaczyna się dyskoteka i żuki tańczą." },
  { id: "hokuspokus", name: "HOKUS POKUS", text: "Wszystkie żuki zamieniają się miejscami.", once: true },
  { id: "mikolaj", name: "MIKOŁAJ", text: "Z nieba spada sześć skrzynek, jedna z czaszką.", once: true },
];

export const CODE = Object.fromEntries(CODES.map((c) => [c.id, c]));

// Wielkość liter, polskie znaki i odstępy nie mają znaczenia: „Hokus pokus!” to hokuspokus.
export function findCode(text) {
  const id = String(text ?? "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[^a-z]/g, "");
  return Object.hasOwn(CODE, id) ? CODE[id] : null;
}
