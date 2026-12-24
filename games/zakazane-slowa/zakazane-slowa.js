import { startTeamRounds } from "../../assets/js/team-rounds.js";
import { CARDS } from "./karty.js";

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

startTeamRounds({
  gameId: "zakazane-slowa",
  title: "Zakazane Słowa",
  lede: "Opisz hasło swojej drużynie, ale bez pięciu słów, które same cisną się na język. Im więcej haseł zgadną przed końcem czasu, tym więcej punktów.",
  rules: [
    "Podzielcie się na drużyny. W każdej turze jedna osoba z drużyny opisuje, a reszta jej drużyny zgaduje. Opisujący zmieniają się co turę.",
    "Opisujący trzyma telefon. Widzi hasło i pięć zakazanych słów. Nie może ich użyć, nawet w innej formie, ani pokazywać, ani mówić, na jaką literę zaczyna się hasło.",
    "Druga drużyna patrzy opisującemu przez ramię i pilnuje zakazanych słów.",
    "Zgadnięte hasło daje punkt. Zakazane słowo odbiera punkt. Trudne hasło można pominąć bez kary.",
    "Po końcu czasu sprawdzacie listę haseł z tury i w razie potrzeby poprawiacie oceny.",
  ],
  note: `W talii jest ${CARDS.length} haseł. Telefon pamięta hasła z poprzednich gier i nie pokaże ich znowu, dopóki nie przejdziecie całej talii.`,
  buildDeck: () => CARDS,
  renderCard: (card) => `
    <div class="taboo">
      <p class="taboo-word">${escape(card.word)}</p>
      <p class="taboo-label">Nie mów:</p>
      <ul class="taboo-list">${card.forbidden.map((w) => `<li>${escape(w)}</li>`).join("")}</ul>
    </div>`,
  cardLabel: (card) => card?.word ?? "?",
  actions: [
    { id: "ok", label: "Zgadnięte", points: 1, kind: "good" },
    { id: "skip", label: "Pomiń", points: 0, kind: "skip" },
    { id: "foul", label: "Zakazane słowo", points: -1, kind: "bad" },
  ],
  intro: (team) =>
    `Telefon dostaje osoba z drużyny ${team}, która będzie opisywać. Jej drużyna zgaduje, a pozostali pilnują zakazanych słów. Gdy wszyscy są gotowi, naciśnijcie start.`,
});
