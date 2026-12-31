// Góra z finału: 20 stopni zygzakiem na szczyt, na 5., 10. i 15. stoi schronisko.

import { SUMMIT, HUTS } from "./zasady.js";
import { escape, initials, calm } from "./wspolne.js";

const BENDS = [[330, 800], [1230, 660], [560, 500], [1060, 330], [860, 130]];

export function stepPoint(step) {
  const s = Math.max(0, Math.min(SUMMIT, step));
  const leg = Math.min(3, Math.floor(s / 5));
  const part = (s - leg * 5) / 5;
  const [a, b] = [BENDS[leg], BENDS[leg + 1]];
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

function stepMarkup(n) {
  const [x, y] = stepPoint(n);
  if (n === SUMMIT) return `<path class="flag" d="M${x} ${y + 6}V${y - 92}l58 20-58 20"/>`;
  if (HUTS.includes(n)) {
    return `<g class="hut" transform="translate(${x} ${y})"><path class="hut-wall" d="M-24 20V-8H24V20Z"/><path class="hut-roof" d="M-34 -6L0 -34L34 -6Z"/><text y="15">${n}</text></g>`;
  }
  return `<g class="step" transform="translate(${x} ${y})"><circle r="16"/><text y="7">${n}</text></g>`;
}

export function mountain(players) {
  return `
    <svg class="mountain" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Góra z dwudziestoma stopniami">
      <path class="mt-body" d="M40 900L270 700L470 500L620 350L735 215L860 95L1000 205L1140 320L1335 555L1580 900Z"/>
      <path class="mt-shade" d="M860 95L1000 205L1140 320L1335 555L1580 900H1010L1080 700L930 520L1010 360L880 240Z"/>
      <path class="mt-snow" d="M735 215L860 95L1000 205L1052 247L985 262L940 236L890 282L835 232L790 270L742 246L700 256Z"/>
      <polyline class="mt-path" points="${BENDS.map((p) => p.join(",")).join(" ")}"/>
      ${Array.from({ length: SUMMIT + 1 }, (_, n) => stepMarkup(n)).join("")}
      ${players.map((p) => `<g class="climber c${p.color}" data-id="${escape(p.id)}"><circle r="25"/><text y="8">${escape(initials(p.name))}</text></g>`).join("")}
    </svg>`;
}

// Ustawia osoby na stopniach. Stojące razem rozsuwają się po cztery w rzędzie.
export function place(svg, at) {
  const groups = {};
  for (const [id, step] of Object.entries(at)) (groups[step] ??= []).push(id);
  for (const [step, ids] of Object.entries(groups)) {
    const [x, y] = stepPoint(Number(step));
    ids.forEach((id, n) => {
      const row = Math.floor(n / 4);
      const inRow = Math.min(4, ids.length - row * 4);
      const dx = ((n % 4) - (inRow - 1) / 2) * 52;
      const g = [...svg.querySelectorAll(".climber")].find((el) => el.dataset.id === id);
      if (g) g.style.transform = `translate(${x + dx}px, ${y - 40 - row * 52}px)`;
    });
  }
}

// Wspinaczka stopień po stopniu. Przy ograniczonych animacjach od razu na miejsce.
export function climb(svg, from, to, delay) {
  place(svg, from);
  const longest = Math.max(0, ...Object.keys(to).map((id) => to[id] - (from[id] ?? to[id])));
  const timers = [];
  if (calm()) {
    timers.push(setTimeout(() => place(svg, to), delay));
  } else {
    for (let s = 1; s <= longest; s++) {
      const at = Object.fromEntries(Object.keys(to).map((id) => [id, Math.min(to[id], (from[id] ?? to[id]) + s)]));
      timers.push(setTimeout(() => place(svg, at), delay + (s - 1) * 550));
    }
  }
  return () => timers.forEach(clearTimeout);
}
