// Buduje pliki słownika dla gier Literówka, Plątanina i Ul:
//
//   node tools/slownik.mjs slowa.txt large_pl.msgpack.gz 20261204
//
//   slowa.txt            lista słów do gier z https://sjp.pl/sl/growy/ (CC BY 4.0 albo GPL 2)
//   large_pl.msgpack.gz  częstości słów z paczki PyPI „wordfreq” (dane CC BY-SA 4.0)
//   20261204             data listy słów, trafia do nazw plików
//
// Wynik w assets/slownik/:
//   slowa-DATA.bin       wszystkie dopuszczalne słowa
//   popularne-DATA.bin   słowa, które większość ludzi zna (poziomy komputera, rangi w Ulu)
//
// Po zmianie daty popraw nazwy w assets/js/slownik.js i na liście DICTIONARY w sw.js,
// a potem uruchom node tools/ule.mjs, żeby przeliczyć plansze Ula.
//
// Format opisuje assets/js/slownik.js, który te pliki czyta.

import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { LETTERS } from "../assets/js/slownik.js";

const [wordsPath, freqPath, version] = process.argv.slice(2);
if (!version || !/^\d+$/.test(version)) {
  console.error("Użycie: node tools/slownik.mjs slowa.txt large_pl.msgpack.gz DATA");
  process.exit(1);
}

const MAX_LENGTH = 15; // tyle ma bok planszy Literówki
// Słowo jest popularne, gdy pojawia się częściej niż raz na ok. 5 mln słów tekstu
// (wordfreq podaje częstość w centybelach: -670 to 10^-6,7).
const COMMON_FROM = -670;
// Wulgaryzmów i obraźliwych słów komputer nie układa i nie liczą się do rang. Gracz może je ułożyć.
const RUDE = new RegExp(
  [
    "kurw|jeb|pierd|pizd|kutas|gówn|zdzir|gwałc|murzyn|czarnuch",
    "sra(?:[ćłnjlmc]|$)",
    "^(?:o|nie)?c?huj",
    "^(?:cip|cwel|debil|fiut|sukinsyn|peda[łl]|pedzi)",
    "^dziw(?:k|ek$)",
    "^ciot(?:[aęyąo]|ami|ach|om)?$",
    "^cyc(?:[keauó]|$)",
    "^(?:dup(?!li|leks|er)|zadup|przydup|udup)",
    "^(?:ze|za|o|wy|po)?szcz(?:a[ćłl]|yn)",
    "^(?:wy|za|prze|po)?rucha(?:[ćłj]|ni|m$|sz$)",
  ].join("|"),
);

// ---------- Najmniejszy automat (DAWG) ----------

const CODE = new Map([...LETTERS].map((letter, i) => [letter, i]));

function encode(word) {
  if (word.length < 2 || word.length > MAX_LENGTH) return null;
  const codes = new Uint8Array(word.length);
  for (let i = 0; i < word.length; i++) {
    const code = CODE.get(word[i]);
    if (code === undefined) return null;
    codes[i] = code;
  }
  return codes;
}

// Słowa muszą iść w kolejności kodów liter. Wspólne końcówki są scalane na bieżąco,
// więc miliony odmian mieszczą się w kilkuset tysiącach krawędzi.
function buildEdges(words) {
  const edges = [0]; // pozycja 0 to węzeł bez dzieci
  const register = new Map();
  // Ścieżka ostatniego słowa: dla każdej głębokości lista krawędzi, które mogą się jeszcze zmienić.
  const open = [[]];
  let previous = new Uint8Array(0);

  const freeze = (children) => {
    if (!children.length) return 0;
    children[children.length - 1] |= 128;
    const key = children.join();
    let at = register.get(key);
    if (at === undefined) {
      at = edges.length;
      for (const edge of children) edges.push(edge);
      register.set(key, at);
    }
    return at;
  };
  const close = (depth) => {
    while (open.length > depth + 1) {
      const at = freeze(open.pop());
      const parent = open[open.length - 1];
      parent[parent.length - 1] += at * 256;
    }
  };

  for (const word of words) {
    let same = 0;
    while (same < previous.length && same < word.length && previous[same] === word[same]) same++;
    close(same);
    for (let i = same; i < word.length; i++) {
      open[open.length - 1].push(word[i] | (i === word.length - 1 ? 64 : 0));
      open.push([]);
    }
    previous = word;
  }
  close(0);
  const root = freeze(open[0]);
  return { edges, root };
}

// Kolumny pakują się lepiej niż całe krawędzie: najpierw litery ze znacznikami,
// potem bajty odległości do węzła, na który krawędź wskazuje.
function pack({ edges, root }) {
  const n = edges.length;
  const bytes = new Uint8Array(8 + n * 4);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, n, true);
  view.setUint32(4, root, true);
  for (let i = 0; i < n; i++) {
    const target = Math.floor(edges[i] / 256);
    const back = target ? i - target : 0;
    bytes[8 + i] = edges[i] & 255;
    bytes[8 + n + i] = back & 255;
    bytes[8 + 2 * n + i] = (back >> 8) & 255;
    bytes[8 + 3 * n + i] = back >> 16;
  }
  return gzipSync(bytes, { level: 9, memLevel: 9 });
}

function compare(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

function write(name, words) {
  words.sort(compare);
  const automaton = buildEdges(words);
  const packed = pack(automaton);
  const path = `assets/slownik/${name}-${version}.bin`;
  writeFileSync(path, packed);
  console.log(`${path}: ${words.length} słów, ${automaton.edges.length} krawędzi, ${Math.round(packed.length / 1024)} KB`);
}

// ---------- Częstości słów (msgpack z wordfreq) ----------

// Plik to lista: nagłówek, a potem grupy słów o tej samej częstości: 0, -1, -2… centybeli.
function readFrequencies(path) {
  const data = gunzipSync(readFileSync(path));
  let at = 0;
  const text = (length) => data.toString("utf8", at, (at += length));
  const list = (length) => Array.from({ length }, read);
  function read() {
    const type = data[at++];
    if (type < 0x80) return type;
    if (type < 0x90) return Object.fromEntries(list((type & 15) * 2).reduce((all, x, i, flat) => (i % 2 ? all : [...all, [x, flat[i + 1]]]), []));
    if (type < 0xa0) return list(type & 15);
    if (type < 0xc0) return text(type & 31);
    if (type === 0xd9) return text(data[at++]);
    if (type === 0xda) return text(data.readUInt16BE((at += 2) - 2));
    if (type === 0xdc) return list(data.readUInt16BE((at += 2) - 2));
    if (type === 0xdd) return list(data.readUInt32BE((at += 4) - 4));
    throw new Error(`Nieznany typ msgpack: 0x${type.toString(16)}`);
  }
  const [header, ...groups] = read();
  if (header?.format !== "cB") throw new Error("To nie jest plik wordfreq.");
  return groups;
}

// ---------- Budowanie ----------

const accepted = new Set();
const all = [];
for (const line of readFileSync(wordsPath, "utf8").split("\n")) {
  const word = line.trim();
  const codes = encode(word);
  if (!codes || accepted.has(word)) continue;
  accepted.add(word);
  all.push(codes);
}

const common = [];
readFrequencies(freqPath)
  .slice(0, 1 - COMMON_FROM)
  .forEach((group) => {
    for (const word of group) if (accepted.has(word) && !RUDE.test(word)) common.push(encode(word));
  });

write("popularne", common);
write("slowa", all);
