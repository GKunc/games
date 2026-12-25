// Słownik gier słownych: sprawdza, czy słowo jest dopuszczalne, i pozwala przeszukiwać słowa
// litera po literze (ruchy komputera, wszystkie słowa na planszy). Działa na urządzeniu, bez serwera.
//
//   const slownik = await loadDictionary();
//   slownik.has("kotami")        // dopuszczalne w grach słownych
//   slownik.isCommon("kotami")   // takie, które większość ludzi zna
//   slownik.all, slownik.common  // obiekty Lexicon do przeszukiwania
//
// Pliki buduje tools/slownik.mjs. Po rozpakowaniu (gzip) plik to: liczba krawędzi i numer węzła
// startowego (po 4 bajty), a potem cztery kolumny po jednym bajcie na krawędź: litera ze znacznikami
// i trzy bajty odległości do węzła, na który krawędź wskazuje.
//
// Słowa tworzą automat (DAWG). Węzeł to kolejne krawędzie od podanego numeru do znacznika LAST.
// Krawędź: bity 0–4 litera, 6 koniec słowa, 7 ostatnia w węźle, od 8 numer następnego węzła (0: brak).

export const LETTERS = "aąbcćdeęfghijklłmnńoóprsśtuwyzźż";
export const WORD_END = 64;
export const LAST = 128;

// Data w nazwie: service worker trzyma te pliki osobno i pobiera je znowu tylko po zmianie nazwy.
const VERSION = "20261204";
const FILES = { all: `slowa-${VERSION}.bin`, common: `popularne-${VERSION}.bin` };

export const letterCode = new Map([...LETTERS].map((letter, i) => [letter, i]));

export class Lexicon {
  // bytes: rozpakowana zawartość pliku
  constructor(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = view.getUint32(0, true);
    if (bytes.length !== 8 + n * 4) throw new Error("Uszkodzony plik słownika.");
    const edges = new Uint32Array(n);
    const flags = 8;
    const low = flags + n;
    const mid = low + n;
    const high = mid + n;
    for (let i = 0; i < n; i++) {
      const back = bytes[low + i] | (bytes[mid + i] << 8) | (bytes[high + i] << 16);
      edges[i] = ((back ? i - back : 0) << 8) | bytes[flags + i];
    }
    this.edges = edges;
    this.root = view.getUint32(4, true);
  }

  // Krawędź z węzła dla litery o podanym kodzie albo 0.
  step(node, code) {
    if (!node) return 0;
    for (let i = node; ; i++) {
      const edge = this.edges[i];
      if ((edge & 31) === code) return edge;
      if (edge & LAST) return 0;
    }
  }

  has(word) {
    let node = this.root;
    let edge = 0;
    for (const letter of word) {
      const code = letterCode.get(letter);
      if (code === undefined) return false;
      edge = this.step(node, code);
      if (!edge) return false;
      node = edge >>> 8;
    }
    return (edge & WORD_END) !== 0;
  }

  // Wszystkie słowa ułożone tylko z podanych liter (każdej można użyć wiele razy).
  wordsFrom(letters, { min = 2, must = "" } = {}) {
    const allowed = new Set([...letters].map((letter) => letterCode.get(letter)));
    const found = [];
    const walk = (node, word) => {
      if (!node) return;
      for (let i = node; ; i++) {
        const edge = this.edges[i];
        if (allowed.has(edge & 31)) {
          const next = word + LETTERS[edge & 31];
          if (edge & WORD_END && next.length >= min && (!must || next.includes(must))) found.push(next);
          walk(edge >>> 8, next);
        }
        if (edge & LAST) return;
      }
    };
    walk(this.root, "");
    return found;
  }
}

export function makeDictionary(allBytes, commonBytes) {
  const all = new Lexicon(allBytes);
  const common = new Lexicon(commonBytes);
  return { all, common, has: (word) => all.has(word), isCommon: (word) => common.has(word) };
}

async function fetchBytes(name) {
  const response = await fetch(new URL(`../slownik/${name}`, import.meta.url));
  if (!response.ok) throw new Error(`Słownik: ${response.status}`);
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

let loading = null;

// Pobiera słownik raz na stronę. Po nieudanej próbie następne wywołanie próbuje od nowa.
export function loadDictionary() {
  loading ??= Promise.all([fetchBytes(FILES.all), fetchBytes(FILES.common)])
    .then(([all, common]) => makeDictionary(all, common))
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}
