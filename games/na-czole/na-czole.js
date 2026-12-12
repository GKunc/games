import { startTeamRounds } from "../../assets/js/team-rounds.js";
import { CATEGORIES } from "./hasla.js";

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const total = CATEGORIES.reduce((sum, c) => sum + c.words.length, 0);

startTeamRounds({
  gameId: "na-czole",
  title: "Na czole",
  lede: "Przykładasz telefon do czoła, drużyna podpowiada, a ty zgadujesz, co masz na głowie. Przechyl w dół, gdy zgadniesz, w górę, żeby pominąć.",
  rules: [
    "Podzielcie się na drużyny. W każdej turze jedna osoba z drużyny zgaduje, a reszta jej drużyny podpowiada. Zgadujący zmieniają się co turę.",
    "Zgadujący naciska start i od razu przykłada telefon do czoła, ekranem do drużyny, najlepiej poziomo. Sam nie patrzy na ekran.",
    "Drużyna podpowiada, jak chce: opisuje, pokazuje, nuci. Nie wolno tylko mówić samego hasła.",
    "Gdy zgadniesz, przechyl telefon w dół, ekranem do podłogi. Żeby pominąć hasło, przechyl go w górę, ekranem do sufitu. Potem wróć do czoła po następne.",
    "Jeśli telefon nie reaguje na przechylanie, ktoś z drużyny może naciskać przyciski pod hasłem. Każde zgadnięte hasło to punkt.",
  ],
  note: `W grze jest ${total} haseł w ${CATEGORIES.length} kategoriach. Na iPhonie przy pierwszym starcie zezwól stronie na dostęp do ruchu telefonu, inaczej przechylanie nie zadziała.`,
  categories: CATEGORIES.map((c) => ({ id: c.id, name: c.name })),
  buildDeck: (categoryIds) =>
    CATEGORIES.filter((c) => categoryIds.includes(c.id)).flatMap((c) =>
      c.words.map((word) => ({ id: `${c.id}:${word}`, word, category: c.name })),
    ),
  renderCard: (card) => `
    <div class="forehead">
      <p class="forehead-category">${escape(card.category)}</p>
      <p class="forehead-word">${escape(card.word)}</p>
    </div>`,
  cardLabel: (card) => card?.word ?? "?",
  actions: [
    { id: "ok", label: "Zgadnięte", points: 1, kind: "good" },
    { id: "skip", label: "Pomiń", points: 0, kind: "skip" },
  ],
  tilt: { down: "ok", up: "skip" },
  intro: (team) =>
    `Telefon dostaje osoba z drużyny ${team}, która będzie zgadywać. Po starcie od razu przyłóż go do czoła, ekranem do drużyny.`,
});
