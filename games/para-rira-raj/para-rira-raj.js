import { startTeamRounds } from "../../assets/js/team-rounds.js";
import { CATEGORIES } from "./hasla.js";
import { MUSIC } from "./muzyka.js";

const escape = (text) => String(text).replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const total = CATEGORIES.reduce((sum, c) => sum + c.words.length, 0);

const LONG_WORD = 17; // dłuższe słowo nie mieści się na wąskim telefonie w pełnym rozmiarze

function wordCount(phrase) {
  const n = phrase.split(" ").length;
  return n === 1 ? "1 słowo" : `${n} ${n < 5 ? "słowa" : "słów"}`;
}

startTeamRounds({
  gameId: "para-rira-raj",
  title: "Para Rira Raj",
  lede: "W słuchawkach dudni muzyka, a ty próbujesz wyczytać hasło z ruchu warg. Reszta słyszy wszystko i ma z tego najwięcej zabawy.",
  rules: [
    "Podzielcie się na drużyny. W każdej turze gra dwójka z jednej drużyny: jedna osoba mówi hasła, druga zgaduje. Role zmieniają się co turę.",
    "Zgadujący zakłada słuchawki połączone z tym telefonem, przez Bluetooth albo kablem. Muzyka ma zagłuszać rozmowę, ale nie może być nieprzyjemnie głośna.",
    "Mówiący trzyma telefon, siada twarzą do zgadującego i mówi hasło z ekranu. Może je powtarzać i pokazać na palcach liczbę słów, ale nie może niczego odgrywać ani mówić innymi słowami.",
    "Zgadujący mówi na głos, co odczytał z ust. Gdy powtórzy całe hasło, mówiący naciska „Zgadnięte” i od razu dostaje następne. Trudne hasło można pominąć.",
    "Każde zgadnięte hasło to punkt. Czy drobna pomyłka w końcówce się liczy, decyduje druga drużyna.",
  ],
  note: `W grze jest ${total} haseł w ${CATEGORIES.length} kategoriach. Nie macie słuchawek do tego telefonu? Wybierzcie muzykę „Własna” i puśćcie zgadującemu dowolną piosenkę z innego.`,
  music: MUSIC,
  categories: CATEGORIES.map((c) => ({ id: c.id, name: c.name })),
  buildDeck: (categoryIds) =>
    CATEGORIES.filter((c) => categoryIds.includes(c.id)).flatMap((c) =>
      c.words.map((word) => ({ id: `${c.id}:${word}`, word, category: c.name })),
    ),
  renderCard: (card) => `
    <div class="lips">
      <p class="lips-category">${escape(card.category)}</p>
      <p class="lips-phrase${card.word.split(" ").some((w) => w.length > LONG_WORD) ? " is-long" : ""}">${escape(card.word)}</p>
      <p class="lips-count">${wordCount(card.word)}</p>
    </div>`,
  cardLabel: (card) => card?.word ?? "?",
  actions: [
    { id: "ok", label: "Zgadnięte", points: 1, kind: "good" },
    { id: "skip", label: "Pomiń", points: 0, kind: "skip" },
  ],
  intro: (team, { music }) =>
    `Gra dwójka z drużyny ${team}. Jedna osoba zakłada słuchawki ${music === MUSIC.silent ? "i puszcza muzykę z innego telefonu" : "połączone z tym telefonem"}, druga bierze telefon do ręki i będzie mówić hasła. Usiądźcie twarzą do siebie.`,
});
