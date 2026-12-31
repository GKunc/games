// Tarcza ze skalą w SVG: półkole od 0 (lewy koniec) do 100 (prawy), wskazówka, strefy punktów i zasłona.

import { ZONES } from "./zasady.js";

const W = 400;
const CX = 200;
const CY = 200;
const R = 184;

const round = (n) => Math.round(n * 100) / 100;
function at(value, radius) {
  const angle = Math.PI * (1 - value / 100);
  return `${round(CX + radius * Math.cos(angle))} ${round(CY - radius * Math.sin(angle))}`;
}

function wedge(from, to, kind) {
  const a = Math.max(0, from);
  const b = Math.min(100, to);
  return b > a ? `<path class="ns-zone is-${kind}" d="M${CX} ${CY}L${at(a, R)}A${R} ${R} 0 0 1 ${at(b, R)}Z"/>` : "";
}

// Strefy punktów z liczbami, żeby nie trzeba było rozróżniać kolorów.
export function zonesMarkup(target) {
  const [[four], [three], [two]] = ZONES;
  const parts = [[-two, -three, 2], [-three, -four, 3], [-four, four, 4], [four, three, 3], [three, two, 2]];
  return parts
    .map(([from, to, points]) => {
      const middle = target + (from + to) / 2;
      const label =
        middle > 1 && middle < 99
          ? `<text class="ns-zone-text" transform="translate(${at(middle, R - 20)}) rotate(${round((middle - 50) * 1.8)})" dy="0.35em">${points}</text>`
          : "";
      return wedge(target + from, target + to, points) + label;
    })
    .join("");
}

const ticks = Array.from({ length: 21 }, (_, i) => `M${at(i * 5, R)}L${at(i * 5, R - (i % 5 ? 7 : 14))}`).join("");

export const dialMarkup = () => `
  <svg class="ns-dial" viewBox="0 0 ${W} 232" role="slider" tabindex="-1" aria-label="Wskazówka na skali" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">
    <defs><clipPath id="ns-half"><path d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}Z"/></clipPath></defs>
    <path class="ns-face" d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}Z"/>
    <g clip-path="url(#ns-half)">
      <g class="ns-zones"></g>
      <path class="ns-cover" d="M${CX - R - 4} ${CY}A${R + 4} ${R + 4} 0 0 1 ${CX + R + 4} ${CY}Z"/>
    </g>
    <path class="ns-ticks" d="${ticks}"/>
    <path class="ns-rim" d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}Z"/>
    <g class="ns-needle"><path d="M${CX - 5} ${CY}L${CX - 1.5} ${CY - R + 30}h3L${CX + 5} ${CY}Z"/><circle class="ns-tip" cx="${CX}" cy="${CY - R + 28}" r="11"/></g>
    <path class="ns-base" d="M8 ${CY}h${W - 16}v14a14 14 0 0 1-14 14H22a14 14 0 0 1-14-14Z"/>
    <circle class="ns-knob" cx="${CX}" cy="${CY}" r="24"/>
  </svg>`;

// Wartość na skali pod punktem ekranu.
export function valueAt(svg, x, y) {
  const box = svg.getBoundingClientRect();
  const scale = W / box.width;
  const dx = (x - box.left) * scale - CX;
  const dy = CY - (y - box.top) * scale;
  // Palec poniżej osi oznacza koniec skali po tej stronie.
  if (dy <= 0) return dx < 0 ? 0 : 100;
  return 100 * (1 - Math.atan2(dy, dx) / Math.PI);
}

export function setNeedle(svg, value) {
  svg.querySelector(".ns-needle").style.transform = `rotate(${(value - 50) * 1.8}deg)`;
  svg.setAttribute("aria-valuenow", String(Math.round(value)));
}
