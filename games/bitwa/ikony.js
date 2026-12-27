// Własne ikonki broni i sprzętu (SVG 32×32). Te same są w menu, w skrzynkach i w łapkach żuka.
// Ikonki, które da się wycelować, są narysowane w prawo.

const INK = "#120F3D";
const line = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

const ART = {
  rakieta: `
    <path d="M9 12 L3 8 L5 16 L3 24 L9 20 Z" fill="#FF4D6D" ${line}/>
    <path d="M8 11 H20 Q29 13 30 16 Q29 19 20 21 H8 Z" fill="#F2F4FF" ${line}/>
    <path d="M21 11.4 Q29 13 30 16 Q29 19 21 20.6 Z" fill="#FF4D6D" ${line}/>
    <circle cx="15" cy="16" r="2.6" fill="#7FB4FF" ${line}/>`,
  granat: `
    <ellipse cx="15" cy="19" rx="9" ry="10" fill="#5FBF4A" ${line}/>
    <path d="M7 16 H23 M7 22 H23 M15 9 V29" fill="none" stroke="${INK}" stroke-width="1.2" opacity=".5"/>
    <rect x="11" y="5" width="8" height="5" rx="1" fill="#B9BDD1" ${line}/>
    <path d="M19 7 Q27 7 25 17" fill="none" ${line}/>
    <circle cx="10" cy="6" r="3" fill="none" stroke="#FFC93C" stroke-width="2"/>`,
  srutowka: `
    <path d="M2 18 L9 14 L13 16 L11 20 L4 24 Z" fill="#A0663F" ${line}/>
    <rect x="11" y="12" width="19" height="4" rx="1" fill="#8E93B5" ${line}/>
    <rect x="11" y="16" width="19" height="4" rx="1" fill="#6B7095" ${line}/>
    <path d="M13 20 L12 25 L15 25 L17 20" fill="#A0663F" ${line}/>`,
  kopniak: `
    <path d="M7 4 H17 V17 L27 20 Q30 22 29 26 H7 Z" fill="#B5763F" ${line}/>
    <path d="M7 26 H29 V29 H7 Z" fill="#4A4F6E" ${line}/>
    <path d="M7 9 H17" fill="none" ${line}/>
    <path d="M22 9 L29 6 M23 14 H30" fill="none" stroke="#FFC93C" stroke-width="2.4" stroke-linecap="round"/>`,
  szyszka: `
    <path d="M16 6 Q26 12 25 21 Q22 29 16 30 Q10 29 7 21 Q6 12 16 6 Z" fill="#B5763F" ${line}/>
    <path d="M9 14 Q13 18 16 14 Q19 18 23 14 M8 20 Q12 24 16 20 Q20 24 24 20 M11 26 Q14 28 16 25 Q18 28 21 26" fill="none" stroke="${INK}" stroke-width="1.6"/>
    <path d="M16 6 Q15 2 20 2" fill="none" ${line}/>`,
  dynamit: `
    <g fill="#FF4D6D" ${line}><rect x="5" y="10" width="7" height="20" rx="2"/><rect x="12.5" y="10" width="7" height="20" rx="2"/><rect x="20" y="10" width="7" height="20" rx="2"/></g>
    <rect x="4" y="17" width="24" height="5" fill="#FFF4D6" ${line}/>
    <path d="M16 10 Q15 4 23 5" fill="none" ${line}/>
    <path d="M25 1 L26 4 L30 4 L27 6 L28 10 L25 8 L22 10 L23 6 L21 4 L24 4 Z" fill="#FFC93C"/>`,
  nalot: `
    <path d="M3 9 H8 L11 13 H24 Q30 14 30 16 Q29 18 24 18 H8 L3 14 Z" fill="#F2F4FF" ${line}/>
    <path d="M14 13 L11 4 H15 L21 13 M14 18 L12 23 H16 L20 18" fill="#8E93B5" ${line}/>
    <g fill="#4A4F6E" ${line}><ellipse cx="9" cy="24" rx="2.2" ry="3.4"/><ellipse cx="22" cy="27" rx="2.2" ry="3.4"/></g>`,
  palnik: `
    <rect x="3" y="14" width="11" height="14" rx="3" fill="#3D7BE0" ${line}/>
    <path d="M9 14 V10 H18 V16 H14" fill="#B9BDD1" ${line}/>
    <path d="M18 9 Q26 8 31 13 Q25 14 27 18 Q22 18 18 16 Z" fill="#FF8A5B" ${line}/>
    <path d="M19 11.5 Q23 11 26 13 Q23 14.5 19 14 Z" fill="#FFC93C"/>`,
  lina: `
    <path d="M5 29 Q16 31 16 24 Q16 18 9 20 Q3 24 12 25 Q22 22 22 11" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M5 29 Q16 31 16 24 Q16 18 9 20 Q3 24 12 25 Q22 22 22 11" fill="none" stroke="#E5B567" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M22 12 V3 M22 7 Q14 8 15 14 M22 7 Q30 8 29 14" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M22 12 V3 M22 7 Q14 8 15 14 M22 7 Q30 8 29 14" fill="none" stroke="#B9BDD1" stroke-width="2" stroke-linecap="round"/>`,
  plecak: `
    <rect x="6" y="4" width="9" height="19" rx="4.5" fill="#B9BDD1" ${line}/>
    <rect x="17" y="4" width="9" height="19" rx="4.5" fill="#B9BDD1" ${line}/>
    <rect x="12" y="9" width="8" height="10" fill="#FF4D6D" ${line}/>
    <path d="M7 24 Q10 33 14 24 Z M18 24 Q22 33 25 24 Z" fill="#FFC93C" ${line}/>`,
  teleport: `
    <ellipse cx="16" cy="26" rx="12" ry="4" fill="#B79CFF" ${line}/>
    <ellipse cx="16" cy="18" rx="9" ry="3" fill="none" stroke="#7E5BEF" stroke-width="2.4"/>
    <ellipse cx="16" cy="11" rx="6" ry="2.4" fill="none" stroke="#7E5BEF" stroke-width="2.4"/>
    <path d="M16 1 L18 5 L22 6 L18 7.5 L16 11 L14 7.5 L10 6 L14 5 Z" fill="#FFC93C" ${line}/>`,
  pas: `
    <path d="M7 3 V30" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M8 5 Q15 2 19 6 Q23 9 29 6 V18 Q23 21 19 18 Q15 14 8 17 Z" fill="#F2F4FF" ${line}/>`,
  hp: `
    <path d="M12 4 H20 V12 H28 V20 H20 V28 H12 V20 H4 V12 H12 Z" fill="#FF4D6D" ${line}/>`,
};

export const iconSvg = (id) => `<svg class="icon" viewBox="0 0 32 32" aria-hidden="true">${ART[id]}</svg>`;

// Obrazki do rysowania na płótnie, tworzone przy pierwszym użyciu.
const images = {};
export function iconImage(id) {
  if (!images[id]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 32 32">${ART[id]}</svg>`;
    images[id] = new Image();
    images[id].src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }
  return images[id];
}
