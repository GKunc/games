// Ikonki ruchów (SVG 40×40), narysowane tak, jakby przeciwnik stał z prawej.

const INK = "#120F3D";
const line = `stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`;
const RED = "#E8304F";
const PALE = "#FFFFFF";

// Przeciwnik z zaznaczonym miejscem, w które idzie cios, i ślad miecza.
const victim = (zone, slash) => `
  <path d="M15 24 H27 L26 37 H22.2 L21 29 L19.8 37 H16 Z" fill="${zone === "legs" ? RED : PALE}" ${line}/>
  <path d="M13 13.5 H29 L33 25 L29.5 26 L26.5 19 V26 H15.5 V19 L12.5 26 L9 25 Z" fill="${zone === "arms" ? RED : PALE}" ${line}/>
  ${zone === "arms" ? `<path d="M16.5 14.8 H25.5 V24.8 H16.5 Z" fill="${PALE}"/>` : ""}
  <circle cx="21" cy="8" r="5.6" fill="${zone === "head" ? RED : PALE}" ${line}/>
  <path d="${slash}" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
  <path d="${slash}" fill="none" stroke="#B9BDD1" stroke-width="2.6" stroke-linecap="round"/>`;

const burst = (x, y) =>
  `<path d="M${x} ${y - 8} l2 5 5-2 -2 5 5 2 -5 2 2 5 -5-2 -2 5 -2-5 -5 2 2-5 -5-2 5-2 -2-5 5 2 Z" fill="#FFC93C" ${line}/>`;

const ART = {
  fwd: `<path d="M5 15 H20 V7 L35 20 L20 33 V25 H5 Z" fill="#3DD6A3" ${line}/>`,
  back: `<path d="M35 15 H20 V7 L5 20 L20 33 V25 H35 Z" fill="#FFC93C" ${line}/>`,
  high: victim("head", "M3 13 L37 4"),
  mid: victim("arms", "M3 25 L37 15"),
  low: victim("legs", "M3 27 L37 35"),
  shield: `
    <path d="M7 6 Q20 1 33 6 Q36 25 20 37 Q4 25 7 6 Z" fill="#7CC7FF" ${line}/>
    <path d="M20 5 V34 M8 16 H32" fill="none" stroke="#FFF4D6" stroke-width="4"/>
    <path d="M7 6 Q20 1 33 6 Q36 25 20 37 Q4 25 7 6 Z" fill="none" ${line}/>`,
  jump: `
    <path d="M6 36 H34" fill="none" ${line}/>
    <path d="M11 31 V28 M20 32 V28 M29 31 V28" fill="none" ${line}/>
    <path d="M20 2 L32 14 H25 V24 H15 V14 H8 Z" fill="#B79CFF" ${line}/>`,
  kick: `
    <path d="M4 5 H15 V19 L26 23 Q30 25 29 31 H4 Z" fill="#B5763F" ${line}/>
    <path d="M4 31 H29 V35 H4 Z" fill="#4A4F6E" ${line}/>
    ${burst(31, 13)}`,
  butt: `
    <circle cx="15" cy="21" r="12" fill="#F5C6A0" ${line}/>
    <path d="M9 16 L15 18 M23 16 L18 18" fill="none" ${line}/>
    <circle cx="13" cy="21" r="1.8" fill="${INK}"/><circle cx="20" cy="21" r="1.8" fill="${INK}"/>
    <path d="M12 28 H20" fill="none" ${line}/>
    ${burst(31, 13)}`,
  bite: `
    <path d="M4 18 Q5 4 20 4 Q35 4 36 18 L31 13 L28 19 L24 14 L20 20 L16 14 L12 19 L9 13 Z" fill="#FFFFFF" ${line}/>
    <path d="M4 24 Q6 37 20 37 Q34 37 36 24 L31 29 L28 23 L24 28 L20 22 L16 28 L12 23 L9 29 Z" fill="#FFFFFF" ${line}/>`,
  throw: `
    <path d="M3 13 H11 M2 20 H9 M4 27 H11" fill="none" ${line}/>
    <path d="M14 25 L25 12 L31 17 L20 30 Z" fill="#B9BDD1" ${line}/>
    <circle cx="30" cy="11" r="5.4" fill="#F5C6A0" ${line}/>
    <circle cx="16.5" cy="28" r="4.6" fill="${RED}" ${line}/>
    <circle cx="16.5" cy="28" r="1.5" fill="#FFF4D6"/>`,
  stun: `
    <path d="M13 4 L15.6 10 L22 10.6 L17.2 15 L18.6 21.4 L13 18 L7.4 21.4 L8.8 15 L4 10.6 L10.4 10 Z" fill="#FFC93C" ${line}/>
    <path d="M28 17 L30 21.6 L35 22 L31.2 25.4 L32.4 30.4 L28 27.6 L23.6 30.4 L24.8 25.4 L21 22 L26 21.6 Z" fill="#FFC93C" ${line}/>`,
  flail: `<path d="M13 13 Q13 5 21 5 Q29 5 29 13 Q29 18 21 21 V25" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round"/><circle cx="21" cy="33" r="3.2" fill="${RED}"/>`,
};

// mirror: rycerz z prawej strony patrzy w lewo, więc strzałki i ciosy też.
export const moveIcon = (move, mirror = false) =>
  `<svg class="icon${mirror && move !== "flail" ? " is-mirrored" : ""}" viewBox="0 0 40 40" aria-hidden="true">${ART[move]}</svg>`;

export const SOUND_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9 H7 L13 4 V20 L7 15 H3 Z" fill="currentColor"/><path d="M16 8.5 Q18.5 12 16 15.5 M18.6 6 Q22.6 12 18.6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
export const SOUND_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9 H7 L13 4 V20 L7 15 H3 Z" fill="currentColor"/><path d="M16 9 L22 15 M22 9 L16 15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
