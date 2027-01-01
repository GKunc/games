// Losowanie wspólne dla gier: z przeglądarki (nie do odtworzenia) albo z ziarna (to samo na każdym urządzeniu).

export const randomInt = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

export const pick = (list, int = randomInt) => list[int(list.length)];

export function shuffled(list, int = randomInt) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Zwraca funkcję int(n): kolejne liczby całkowite od 0 do n - 1, zawsze takie same dla tego samego ziarna.
export function seeded(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % n;
  };
}
