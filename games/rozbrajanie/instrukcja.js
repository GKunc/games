// Strony instrukcji dla centrali i opis rozwiązań na koniec partii.

import { COLUMNS, KOLORY, LIGHTS, LIGHT_COLORS, STRIP_COLORS, WORDS_SHOWN } from "./bomba.js";
import { znak } from "./znaki.js";

const ORDINALS = ["pierwszy", "drugi", "trzeci", "czwarty", "piąty", "szósty"];

export const PAGE_NAMES = {
  "kable-1": "Kable: 3 albo 4",
  "kable-2": "Kable: 5 albo 6",
  "przycisk-1": "Przycisk: nacisnąć czy trzymać",
  "przycisk-2": "Przycisk: kiedy puścić",
  "symbole-1": "Symbole: kolumny 1–3",
  "symbole-2": "Symbole: kolumny 4–6",
  swiatla: "Światła",
  "haslo-1": "Hasło: pierwsza połowa listy",
  "haslo-2": "Hasło: druga połowa listy",
};
export const MODULE_NAMES = { kable: "Kable", przycisk: "Przycisk", symbole: "Symbole", swiatla: "Światła", haslo: "Hasło" };

function conditionText(when) {
  const color = KOLORY[when.color];
  switch (when.kind) {
    case "none": return `nie ma żadnego ${color.of} kabla`;
    case "one": return `jest dokładnie jeden ${color.name} kabel`;
    case "many": return `są co najmniej dwa ${color.many} kable`;
    case "first": return `pierwszy kabel jest ${color.name}`;
    case "last": return `ostatni kabel jest ${color.name}`;
    case "odd": return "numer bomby kończy się cyfrą nieparzystą";
    case "even": return "numer bomby kończy się cyfrą parzystą";
    case "vowel": return "numer bomby zaczyna się samogłoską";
    case "batteries": return `baterii jest więcej niż ${when.n}`;
    case "color": return `przycisk jest ${color.name}`;
    case "word": return `na przycisku jest napis „${when.word}”`;
    case "and": return when.all.map(conditionText).join(", a do tego ");
  }
  return "";
}

function cutText({ when, cut }, count) {
  if (cut.kind === "end" || cut.n === count - 1) return "przetnij ostatni kabel";
  if (cut.kind === "nth") return `przetnij ${ORDINALS[cut.n]} kabel`;
  const { name } = KOLORY[cut.color];
  const only = [when, ...(when?.all ?? [])].some((one) => one?.kind === "one");
  if (only) return `przetnij ten ${name} kabel`;
  return `przetnij ${cut.kind === "firstOf" ? "pierwszy" : "ostatni"} ${name} kabel`;
}

const ruleItem = (when, what) => `<li>${when ? `Jeśli ${conditionText(when)}: ` : "W każdym innym razie: "}<strong>${what}</strong>.</li>`;
const ORDER_NOTE = "Czytaj po kolei. Liczy się tylko pierwsza reguła, która pasuje.";

function wiresPage(manual, counts) {
  return `
    <p>Kable liczy się od góry. ${ORDER_NOTE}</p>
    ${counts
      .map((count) => `<h3>Gdy kabli jest ${count}</h3><ol>${manual.kable[count].map((rule) => ruleItem(rule.when, cutText(rule, count))).join("")}</ol>`)
      .join("")}`;
}

function buttonPage({ przycisk }) {
  return `
    <p>${ORDER_NOTE}</p>
    <ol>${przycisk.rules.map(({ when, hold }) => ruleItem(when, hold ? "przytrzymaj" : "naciśnij i od razu puść")).join("")}</ol>
    <p>Przy trzymaniu obok przycisku zapali się pasek. Kiedy puścić, mówi strona „${PAGE_NAMES["przycisk-2"]}”.</p>`;
}

function releasePage({ przycisk }) {
  return `
    <p>Dotyczy przycisku, który trzeba przytrzymać. Pasek zapala się dopiero w czasie trzymania. Puść, gdy <strong>ostatnia cyfra zegara</strong> jest taka:</p>
    <table class="rb-table">
      <thead><tr><th scope="col">Pasek</th><th scope="col">Ostatnia cyfra</th></tr></thead>
      <tbody>${STRIP_COLORS.map((color) => `<tr><th scope="row"><span class="rb-swatch is-${color}"></span> ${KOLORY[color].name}</th><td>${przycisk.release[color]}</td></tr>`).join("")}</tbody>
    </table>`;
}

function symbolsPage({ symbole }, from) {
  return `
    <p>Znajdź kolumnę, w której są <strong>wszystkie cztery</strong> znaki z bomby. Jest tylko jedna. Naciska się je w kolejności z tej kolumny, od góry do dołu.</p>
    <div class="rb-columns">
      ${symbole
        .slice(from, from + COLUMNS / 2)
        .map((column, i) => `<div class="rb-column"><h3>${from + i + 1}</h3>${column.map(znak).join("")}</div>`)
        .join("")}
    </div>`;
}

export const lightShape = (color) => `<span class="rb-lamp is-${color}" aria-hidden="true"></span>`;

function lightsPage({ swiatla }) {
  const errors = ["0 błędów", "1 błąd", "2 błędy"];
  return `
    <p>Lampki błyskają po kolei, a w każdym etapie dochodzi jedno błyśnięcie. Dla każdego trzeba nacisnąć inną lampkę, zależnie od liczby błędów na bombie.</p>
    ${swiatla
      .map(
        (row, i) => `
        <h3>Gdy na bombie: ${errors[i]}</h3>
        <table class="rb-table is-lights">
          <thead><tr><th scope="col">Błyska</th><th scope="col">Naciśnij</th></tr></thead>
          <tbody>${LIGHT_COLORS.map((color) => `<tr><th scope="row">${lightShape(color)} ${LIGHTS[color].name}</th><td>${lightShape(row[color])} ${LIGHTS[row[color]].name}</td></tr>`).join("")}</tbody>
        </table>`,
      )
      .join("")}`;
}

function wordsPage({ haslo }, from) {
  return `
    <p>Z liter na pięciu kołach da się ułożyć dokładnie jedno słowo z całej listy. Tu jest jej połowa. Pytaj o litery na kolejnych kołach i skreślaj.</p>
    <ul class="rb-words">${haslo.slice(from, from + WORDS_SHOWN / 2).map((word) => `<li><button type="button" aria-pressed="false">${word}</button></li>`).join("")}</ul>`;
}

const PAGE_MARKUP = {
  "kable-1": (manual) => wiresPage(manual, [3, 4]),
  "kable-2": (manual) => wiresPage(manual, [5, 6]),
  "przycisk-1": buttonPage,
  "przycisk-2": releasePage,
  "symbole-1": (manual) => symbolsPage(manual, 0),
  "symbole-2": (manual) => symbolsPage(manual, COLUMNS / 2),
  swiatla: lightsPage,
  "haslo-1": (manual) => wordsPage(manual, 0),
  "haslo-2": (manual) => wordsPage(manual, WORDS_SHOWN / 2),
};

export const pageMarkup = (page, bomb) => `
  <section class="rb-page" id="strona-${page}">
    <h2>${PAGE_NAMES[page]}</h2>
    ${PAGE_MARKUP[page](bomb.manual)}
  </section>`;

// Co trzeba było zrobić z modułem. Pokazywane po partii.
export function solutionMarkup(module) {
  switch (module.type) {
    case "kable": return `Do przecięcia był ${ORDINALS[module.solution]} kabel (${KOLORY[module.wires[module.solution]].name}) z ${module.wires.length}.`;
    case "przycisk":
      return module.solution.hold
        ? `Przycisk trzeba było przytrzymać i puścić przy cyfrze ${module.solution.digit}.`
        : "Wystarczyło nacisnąć i od razu puścić.";
    case "symbole": return `Kolejność: <span class="rb-order">${module.solution.map(znak).join("")}</span>`;
    case "swiatla": return `Błyskało: <span class="rb-order">${module.flashes.map(lightShape).join("")}</span>`;
    case "haslo": return `Hasło: <strong>${module.solution}</strong>.`;
  }
  return "";
}
