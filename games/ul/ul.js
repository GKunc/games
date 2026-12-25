// Ul: układanie słów z siedmiu liter, z obowiązkową literą w środku.

import { HIVES } from "./ule.js";
import { loadDictionary } from "../../assets/js/slownik.js";

const { $, load, save, shuffle, plural, vibrate } = window.Solo;

const MIN_LENGTH = 4;
const FULL_BONUS = 7;
// Próg w procentach punktów za wszystkie popularne słowa w ulu.
const RANKS = [
  [0, "Larwa"],
  [4, "Poczwarka"],
  [10, "Robotnica"],
  [20, "Zbieraczka"],
  [32, "Strażniczka"],
  [45, "Tancerka"],
  [60, "Mistrzyni miodu"],
  [75, "Królowa ula"],
];

let dictionary = null;
let game; // { hive: "środek + sześć liter", found: [słowa], revealed }
let around; // kolejność sześciu liter wokół środka
let common = []; // popularne słowa w tym ulu
let goal = 1; // ile są razem warte
let typed = "";

const isFull = (word) => new Set(word).size === 7;
const pointsFor = (word) => (word.length === MIN_LENGTH ? 1 : word.length) + (isFull(word) ? FULL_BONUS : 0);
const sum = (words) => words.reduce((total, word) => total + pointsFor(word), 0);
const rankAt = (points) => RANKS.findLastIndex(([percent]) => points * 100 >= percent * goal);
const byAlphabet = (a, b) => a.localeCompare(b, "pl");

// ---------- Plansza ----------

function pickHive() {
  const recent = load("ul-ostatnie", []);
  const pool = HIVES.filter((hive) => !recent.includes(hive));
  const hive = pool[Math.floor(Math.random() * pool.length)];
  save("ul-ostatnie", [...recent, hive].slice(-Math.floor(HIVES.length * 0.7)));
  return hive;
}

function open(saved) {
  game = saved ?? { hive: pickHive(), found: [], revealed: false };
  around = shuffle([...game.hive.slice(1)]);
  typed = "";
  prepare();
  drawHive();
  say("");
  update();
  save("ul-gra", game);
}

function prepare() {
  if (!dictionary) return;
  common = dictionary.common.wordsFrom(game.hive, { min: MIN_LENGTH, must: game.hive[0] });
  goal = sum(common);
}

// Sześć pól dookoła środkowego: od góry zgodnie z ruchem wskazówek zegara.
const SPOTS = [[0, -1], [0.866, -0.5], [0.866, 0.5], [0, 1], [-0.866, 0.5], [-0.866, -0.5]];

function drawHive() {
  const cell = (letter, x, y, center) =>
    `<button type="button" class="ul-hex ${center ? "is-center" : ""}" data-letter="${letter}" style="--x:${x};--y:${y}"
      aria-label="${letter.toUpperCase()}${center ? ", litera obowiązkowa" : ""}"><span>${letter.toUpperCase()}</span></button>`;
  $("hive").innerHTML = cell(game.hive[0], 0, 0, true) + around.map((letter, i) => cell(letter, ...SPOTS[i], false)).join("");
}

function showWord() {
  $("word").innerHTML = [...typed]
    .map((letter) => `<span class="${letter === game.hive[0] ? "is-center" : ""}">${letter.toUpperCase()}</span>`)
    .join("");
}

function say(text, kind = "") {
  $("msg").textContent = text;
  $("msg").className = `ul-msg ${kind}`;
}

function update() {
  showWord();
  const points = sum(game.found);
  const at = rankAt(points);
  const next = RANKS[at + 1];
  $("rank").textContent = RANKS[at][1];
  $("next-rank").textContent = !dictionary
    ? ""
    : next
      ? `${points} pkt, do awansu ${Math.ceil((next[0] * goal) / 100) - points}`
      : plural(points, "punkt", "punkty", "punktów");
  const percent = Math.min(100, (points / goal) * (10000 / RANKS.at(-1)[0]));
  $("track").setAttribute("aria-valuenow", Math.round(dictionary ? percent : 0));
  $("track").setAttribute("aria-valuetext", RANKS[at][1]);
  $("track").innerHTML =
    `<div class="ul-fill" style="width:${dictionary ? percent : 0}%"></div>` +
    RANKS.map(([p], i) => `<i class="${i <= at ? "is-done" : ""}" style="left:${(p * 100) / RANKS.at(-1)[0]}%"></i>`).join("");

  const known = game.found.filter((word) => common.includes(word)).length;
  $("found-title").textContent = game.found.length
    ? `${plural(game.found.length, "słowo", "słowa", "słów")}${dictionary ? `, w tym popularnych ${known} z ${common.length}` : ""}`
    : dictionary
      ? `Popularnych słów w tym ulu: ${common.length}`
      : "";
  const item = (word) => `<li class="${isFull(word) ? "is-full" : ""}">${word}</li>`;
  $("found").innerHTML = [...game.found].sort(byAlphabet).map(item).join("");

  const missed = game.revealed ? common.filter((word) => !game.found.includes(word)).sort(byAlphabet) : [];
  $("rest").hidden = !missed.length;
  $("missed").innerHTML = missed.map(item).join("");
  $("reveal").hidden = game.revealed;
  $("reveal").disabled = !dictionary;
  $("enter").disabled = $("back").disabled = game.revealed;
  $("new").className = game.revealed ? "btn btn-big" : "btn-quiet";
}

// ---------- Ruchy ----------

function type(letter) {
  if (game.revealed || typed.length >= 20) return;
  typed += letter;
  say("");
  showWord();
}

function back() {
  typed = typed.slice(0, -1);
  showWord();
}

function check() {
  const word = typed;
  if (!word || game.revealed) return;
  typed = "";
  showWord();
  const shown = word.toUpperCase();
  if (word.length < MIN_LENGTH) return say(`${shown}: za krótkie, minimum to cztery litery.`, "is-bad");
  if (!word.includes(game.hive[0])) return say(`${shown}: brakuje litery ${game.hive[0].toUpperCase()} ze środka.`, "is-bad");
  if (!dictionary) return say("Wczytuję słownik…");
  if (game.found.includes(word)) return say(`${shown}: to już masz.`, "is-old");
  if (!dictionary.has(word)) return say(`${shown}: nie ma w słowniku.`, "is-bad");

  const before = rankAt(sum(game.found));
  game.found.push(word);
  save("ul-gra", game);
  const after = rankAt(sum(game.found));
  vibrate(30);
  const gain = `${shown} +${pointsFor(word)}`;
  if (after > before) say(`${gain}. Nowa ranga: ${RANKS[after][1]}!`, "is-good");
  else if (isFull(word)) say(`${gain}. Wszystkie siedem liter!`, "is-good");
  else say(common.includes(word) ? gain : `${gain}. Rzadkie słowo!`, "is-good");
  update();
}

function mix() {
  shuffle(around);
  drawHive();
}

$("hive").addEventListener("click", (event) => {
  const hex = event.target.closest("[data-letter]");
  if (hex) type(hex.dataset.letter);
});
$("back").addEventListener("click", back);
$("enter").addEventListener("click", check);
$("mix").addEventListener("click", mix);
$("reveal").addEventListener("click", () => {
  if (!confirm("Pokazać resztę popularnych słów? Ten ul się wtedy skończy.")) return;
  game.revealed = true;
  typed = "";
  save("ul-gra", game);
  say(`Koniec na poziomie: ${RANKS[rankAt(sum(game.found))][1]}.`);
  update();
});
$("new").addEventListener("click", () => {
  if (game.found.length && !game.revealed && !confirm("Porzucić ten ul i zacząć nowy?")) return;
  open();
  window.scrollTo({ top: 0 });
});

document.addEventListener("keydown", (event) => {
  // Prawy Alt (ą, ć, ę) na Windows zgłasza się jako Ctrl+Alt.
  if ((event.ctrlKey || event.metaKey) && !event.altKey) return;
  const letter = event.key.toLowerCase();
  if (event.key === "Enter" && typed) check();
  else if (event.key === "Backspace") back();
  else if (event.key.length === 1 && game.hive.includes(letter)) type(letter);
  else return;
  event.preventDefault();
});

// ---------- Start ----------

function fetchDictionary() {
  say("Wczytuję słownik…");
  loadDictionary().then(
    (loaded) => {
      dictionary = loaded;
      prepare();
      say(game.revealed ? "Ten ul jest już skończony." : "");
      update();
    },
    () => {
      say("Nie udało się wczytać słownika. Sprawdź internet albo zaktualizuj przeglądarkę.", "is-bad");
      setTimeout(fetchDictionary, 5000);
    },
  );
}

const saved = load("ul-gra", null);
open(saved && /^.{7}$/.test(saved.hive) && Array.isArray(saved.found) ? saved : undefined);
fetchDictionary();
