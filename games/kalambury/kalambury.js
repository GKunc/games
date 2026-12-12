import { startTeamRounds } from "../../assets/js/team-rounds.js";
import { CATEGORIES } from "./hasla.js";

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const total = CATEGORIES.reduce((sum, c) => sum + c.words.length, 0);

startTeamRounds({
  gameId: "kalambury",
  title: "Kalambury",
  lede: "Pokaż albo narysuj hasło bez słowa, a drużyna zgaduje. Telefon losuje hasła, odmierza czas i liczy punkty.",
  rules: [
    "Podzielcie się na drużyny. W każdej turze jedna osoba z drużyny pokazuje, a reszta jej drużyny zgaduje. Pokazujący zmieniają się co turę.",
    "Pokazujący trzyma telefon tak, żeby nikt inny nie widział hasła. Nie wolno mówić, wydawać dźwięków ani pokazywać liter. Możecie też umówić się, że hasła rysujecie na kartce.",
    "Gdy ktoś z drużyny poda hasło, pokazujący naciska „Zgadnięte” i od razu dostaje kolejne. Trudne hasło można pominąć.",
    "Każde zgadnięte hasło to punkt. Po końcu czasu sprawdzacie listę haseł z tury.",
  ],
  note: `W grze jest ${total} haseł w ${CATEGORIES.length} kategoriach. Nad hasłem widać jego kategorię, możecie ją pokazać na początek.`,
  categories: CATEGORIES.map((c) => ({ id: c.id, name: c.name })),
  buildDeck: (categoryIds) =>
    CATEGORIES.filter((c) => categoryIds.includes(c.id)).flatMap((c) =>
      c.words.map((word) => ({ id: `${c.id}:${word}`, word, category: c.name })),
    ),
  renderCard: (card) => `
    <div class="charade">
      <p class="charade-category">${escape(card.category)}</p>
      <p class="charade-word">${escape(card.word)}</p>
    </div>`,
  cardLabel: (card) => card?.word ?? "?",
  actions: [
    { id: "ok", label: "Zgadnięte", points: 1, kind: "good" },
    { id: "skip", label: "Pomiń", points: 0, kind: "skip" },
  ],
  intro: (team) =>
    `Telefon dostaje osoba z drużyny ${team}, która będzie pokazywać. Pozostali nie patrzą na ekran. Gdy wszyscy są gotowi, naciśnijcie start.`,
});
