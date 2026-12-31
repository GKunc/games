// Rysunki składników i elementy kart. Składniki różnią się kształtem, nie tylko barwą.

import { GOSCIE, GWIAZDKI_GOSCIA, POZIOM_JEDEN, PRZEPISY, SKLADNIKI } from "./przepisy.js";
import { escape } from "../../assets/js/room-game.js";

const SHAPES = [
  // ser: trójkąt z dziurami
  '<path class="f" d="M2.5 15 13 4.5c4.5.5 8 4.5 8.5 10.5v4.5h-19Z"/><path d="M2.5 15h19"/><circle class="o" cx="13.5" cy="10.5" r="1.7"/><circle class="o" cx="8" cy="17.3" r="1"/><circle class="o" cx="16.5" cy="17.3" r="1.2"/>',
  // kapusta: okrągła głowa z liśćmi
  '<circle class="f" cx="12" cy="12" r="9.3"/><path d="M12 21.3V11M12 15c-4 0-6.5-2.5-6.5-6M12 13c3.5 0 6-2.5 6-5.5M12 11c-1.5-2-1.5-4 0-6"/>',
  // grzyb
  '<path class="f" d="M2.5 12.5C2.5 7 6.5 3 12 3s9.5 4 9.5 9.5Z"/><path class="f" d="M8.8 12.5 8 20.5h8l-.8-8"/><path d="M8 7.5h.1M14 6.5h.1M17 10h.1"/>',
  // mięso: udko z kością
  '<path class="f" d="M4 13C2 7.5 7 2.5 12.5 4c5 1.5 6 7 2.5 10.5-3 3-9 3-11-1.5Z"/><path class="f" d="m15.2 14.2 3.3 3.3c1.8-.4 3 .9 2.5 2.2 1 .6-.2 2.3-1.7 2-1 .5-2-.8-1.7-2.3l-3.3-3.3"/><path d="M8 8c1-1.3 2.5-1.5 4-1"/>',
  // jagody: trzy kulki z listkiem
  '<path d="M12 8.5V3M12 5c2-2.5 4.5-2.5 6-2-.5 2-3 3-6 2"/><circle class="f" cx="7" cy="16.5" r="4.7"/><circle class="f" cx="17" cy="16.5" r="4.7"/><circle class="f" cx="12" cy="11" r="4.5"/>',
  // okrasa: patelnia
  '<circle class="f" cx="9.5" cy="13.5" r="7.5"/><path d="m15 8.5 6.5-6"/><path d="M6.5 12.5h2M11 11.5v2M9 16.5h2.5"/>',
];

// Wstawiane raz na stronę, a potem używane przez <use>.
export const sprite = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${SHAPES.map((shape, i) => `<symbol id="pg-${i}" viewBox="0 0 24 24">${shape}</symbol>`).join("")}</svg>`;

export const icon = (c) => `<svg class="pg-i is-${c}" aria-hidden="true"><use href="#pg-${c}"/></svg>`;
export const star = '<svg class="pg-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3 6.7 7.2.7-5.4 4.9 1.6 7.2L12 17.7l-6.4 3.8 1.6-7.2L1.8 9.4 9 8.7Z"/></svg>';

const amounts = (list) => list.map((n, c) => (n ? `${n} × ${SKLADNIKI[c].name}` : "")).filter(Boolean).join(", ");
export const costText = (card) => amounts(PRZEPISY[card].cost);

export function cardLabel(card) {
  const { name, stars, gives, level } = PRZEPISY[card];
  return `${name}. Przepis ${POZIOM_JEDEN[level]}, gwiazdki: ${stars}, daje dostawcę: ${SKLADNIKI[gives].name}, koszt: ${costText(card)}.`;
}

const costMarkup = (cost) => cost.map((n, c) => (n ? `<span class="pg-cost">${icon(c)}<b>${n}</b></span>` : "")).join("");

// Mała karta na stole i w zeszycie.
export function cardMarkup(card, { affordable = false, fresh = false, attrs = "" } = {}) {
  if (card === null) return '<div class="pg-card is-empty" aria-hidden="true"></div>';
  const { stars, gives, cost } = PRZEPISY[card];
  return `
    <button type="button" class="pg-card gives-${gives} ${affordable ? "can-buy" : ""} ${fresh ? "is-fresh" : ""}" data-card="${card}" data-focus="card-${card}" ${attrs}
      aria-label="${escape(cardLabel(card))}${affordable ? " Stać cię." : ""}">
      <span class="pg-card-top">${stars ? `<b class="pg-stars">${stars}</b>` : "<b></b>"}${icon(gives)}</span>
      <span class="pg-card-cost">${costMarkup(cost)}</span>
    </button>`;
}

export const guestLabel = (guest) => `${GOSCIE[guest].name}, ${GWIAZDKI_GOSCIA} gwiazdki, chce dostawców: ${amounts(GOSCIE[guest].needs)}`;

export function guestMarkup(guest, { have = null, tag = "button", attrs = "" } = {}) {
  const { needs } = GOSCIE[guest];
  const wants = needs
    .map((n, c) => (n ? `<span class="pg-want ${have && have[c] >= n ? "is-met" : ""}">${icon(c)}<b>${n}</b></span>` : ""))
    .join("");
  return `<${tag} ${tag === "button" ? 'type="button"' : ""} class="pg-guest" ${attrs} aria-label="${escape(guestLabel(guest))}"><b class="pg-stars">${GWIAZDKI_GOSCIA}</b>${wants}</${tag}>`;
}

export const tokensMarkup = (tokens) => tokens.map((n, c) => (n ? `<span class="pg-cost">${icon(c)}<b>${n}</b></span>` : "")).join("");
