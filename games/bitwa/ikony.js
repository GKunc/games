// Własne ikonki broni i sprzętu (SVG 32×32). Te same są w menu, w skrzynkach i w łapkach żuka.
// Ikonki, które da się wycelować, są narysowane w prawo.

const INK = "#120F3D";
const line = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

const ART = {
  furia: `
    <path d="M16 1 L20 8 L28 5 L25 13 L31 18 L24 20 L25 29 L17 24 L9 30 L9 21 L1 18 L7 13 L4 5 L12 8 Z" fill="#FF4D6D" ${line}/>
    <ellipse cx="16" cy="17" rx="6.5" ry="5" fill="#FFC93C" ${line}/>
    <path d="M14 12.4 V21.6 M18 12.4 V21.6" stroke="${INK}" stroke-width="2"/>`,
  skrzynka: `
    <path d="M5 13 Q5 2 16 2 Q27 2 27 13 Z" fill="#FF4D6D" ${line}/>
    <path d="M12 13 Q12 5 16 2 Q20 5 20 13 Z" fill="#FFF4D6" ${line}/>
    <path d="M5 13 L11 19 M27 13 L21 19" fill="none" ${line}/>
    <rect x="9" y="18" width="14" height="12" rx="2" fill="#E0A452" ${line}/>
    <path d="M9 24 H23" fill="none" ${line}/>`,
  wicher: `
    <path d="M2 11 H19 Q25 11 25 6.5 Q25 3 21.5 3 Q18.5 3 18.5 6" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M5 17 H26 M2 23 H17 Q22 23 22 27 Q22 30 19 30" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
    <path d="M2 11 H19 Q25 11 25 6.5 Q25 3 21.5 3 Q18.5 3 18.5 6 M5 17 H26 M2 23 H17 Q22 23 22 27 Q22 30 19 30" fill="none" stroke="#9FD8FF" stroke-width="2.8" stroke-linecap="round"/>`,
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
  noz: `
    <path d="M12 17 L25 4 Q30 1 30 6 Q28 15 18 23 Z" fill="#F2F4FF" ${line}/>
    <path d="M22 7 L25 4 Q30 1 30 6 Q28 15 18 23 L15.5 20.5 Q21 17 20 13 Q24 12 22 7 Z" fill="#C1121F"/>
    <path d="M12 17 L25 4 Q30 1 30 6 Q28 15 18 23 Z" fill="none" ${line}/>
    <path d="M11 16 L19 24 L16.5 26 L9 18.5 Z" fill="#B9BDD1" ${line}/>
    <path d="M10 19.5 L15.5 25 L8 30 Q4 31 2.5 28.5 Q1.5 26 4 24 Z" fill="#7A3B22" ${line}/>
    <path d="M25 19 Q28 23.5 25 25 Q22 23.5 25 19 Z" fill="#C1121F" ${line}/>`,
  pila: `
    <rect x="13" y="13" width="18" height="7" rx="3.5" fill="#C9CEE0" ${line}/>
    <path d="M20 13 H27.5 Q31 13 31 16.5 Q31 20 27.5 20 H18 Q22 17 20 13 Z" fill="#C1121F"/>
    <path d="M16 11.5 V9.5 M20 11.5 V9.5 M24 11.5 V9.5 M28 12 V10 M17 21.5 V23.5 M21 21.5 V23.5 M25 21.5 V23.5" fill="none" ${line}/>
    <rect x="13" y="13" width="18" height="7" rx="3.5" fill="none" ${line}/>
    <path d="M4 12 Q9 3 15 11" fill="none" ${line}/>
    <rect x="2" y="11" width="14" height="13" rx="3.5" fill="#FF6B2C" ${line}/>
    <circle cx="8.5" cy="17.5" r="3" fill="#4A4F6E" ${line}/>`,
  harpun: `
    <path d="M2 16 H23" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>
    <path d="M2 16 H23" fill="none" stroke="#B9BDD1" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M31 16 L18 8.5 L22 16 L18 23.5 Z" fill="#F2F4FF" ${line}/>
    <path d="M31 16 L18 8.5 L22 16 Z" fill="#C1121F" ${line}/>
    <path d="M4 16 Q2 25 9 26 Q15 26 13 21" fill="none" stroke="#E5B567" stroke-width="2" stroke-linecap="round"/>`,
  walec: `
    <path d="M5 13 V4 H18 V13" fill="none" ${line}/>
    <path d="M3 4 H20" fill="none" ${line}/>
    <rect x="2" y="12" width="18" height="10" rx="2.5" fill="#FFC93C" ${line}/>
    <circle cx="7" cy="24" r="5" fill="#6B7095" ${line}/>
    <circle cx="22" cy="20" r="9" fill="#B9BDD1" ${line}/>
    <path d="M22 11 A9 9 0 0 1 31 20 L22 20 Z" fill="#C1121F" ${line}/>
    <circle cx="22" cy="20" r="2.6" fill="#4A4F6E" ${line}/>`,
  kwas: `
    <path d="M12 12 V6 H20 V12 L27 25 Q29 30 24 30 H8 Q3 30 5 25 Z" fill="#E9F6FF" ${line}/>
    <path d="M9.5 18 H22.5 L26 25 Q27.6 28.9 24 28.9 H8 Q4.4 28.9 6 25 Z" fill="#B6F23C"/>
    <path d="M12 12 V6 H20 V12 L27 25 Q29 30 24 30 H8 Q3 30 5 25 Z" fill="none" ${line}/>
    <path d="M10.5 5 H21.5" fill="none" ${line}/>
    <circle cx="12" cy="24" r="2" fill="#F2FFD0" ${line}/>
    <circle cx="19" cy="22" r="1.5" fill="#F2FFD0" ${line}/>`,
  czaszka: `
    <path d="M10 22 H22 V28 Q22 30 20 30 H12 Q10 30 10 28 Z" fill="#FFF4D6" ${line}/>
    <path d="M16 3 Q28 3 28 14 Q28 23 20 24 H12 Q4 23 4 14 Q4 3 16 3 Z" fill="#FFF4D6" ${line}/>
    <ellipse cx="10.5" cy="14.5" rx="3.6" ry="4" fill="${INK}"/>
    <ellipse cx="21.5" cy="14.5" rx="3.6" ry="4" fill="${INK}"/>
    <path d="M16 18 L14.4 21 H17.6 Z" fill="${INK}"/>
    <path d="M14 25.5 V29 M18 25.5 V29" fill="none" stroke="${INK}" stroke-width="1.6"/>`,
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
  karabin: `
    <path d="M2 19 L8 14 H12 V20 L5 24 Z" fill="#A0663F" ${line}/>
    <rect x="10" y="12" width="13" height="7" rx="1.5" fill="#6B7095" ${line}/>
    <rect x="22" y="13.5" width="9" height="3.4" rx="1" fill="#8E93B5" ${line}/>
    <path d="M14 19 L12 27 H17 L19 19" fill="#FFC93C" ${line}/>
    <path d="M13 12 V9 H18 V12" fill="none" ${line}/>`,
  packa: `
    <path d="M2 16 H17" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M2 16 H17" fill="none" stroke="#E5B567" stroke-width="2" stroke-linecap="round"/>
    <rect x="16" y="7" width="14" height="18" rx="3" fill="#3DB7E0" ${line}/>
    <path d="M20.5 8 V24 M25.5 8 V24 M17 13 H29 M17 19 H29" fill="none" stroke="${INK}" stroke-width="1.2" opacity=".55"/>`,
  koktajl: `
    <path d="M12 12 V8 H18 V12 Q23 15 23 20 V28 Q23 30 21 30 H9 Q7 30 7 28 V20 Q7 15 12 12 Z" fill="#5FBF8A" ${line}/>
    <path d="M7.8 21 H22.2 V28 Q22.2 29.2 21 29.2 H9 Q7.8 29.2 7.8 28 Z" fill="#FF8A5B"/>
    <path d="M15 8 Q10 5 15 1 Q15 4 18 3 Q21 6 17 8 Z" fill="#FFC93C" ${line}/>`,
  wiertlo: `
    <rect x="2" y="10" width="11" height="12" rx="3" fill="#FFC93C" ${line}/>
    <path d="M13 8 H17 V24 H13 Z" fill="#6B7095" ${line}/>
    <path d="M17 9 L31 16 L17 23 Z" fill="#B9BDD1" ${line}/>
    <path d="M20 10.5 L18.5 21.5 M24.5 12.8 L23 20" fill="none" stroke="${INK}" stroke-width="1.6"/>`,
  mina: `
    <path d="M9 14 L5 9 M23 14 L27 9 M16 12 V5" fill="none" ${line}/>
    <path d="M3 24 Q4 13 16 13 Q28 13 29 24 Z" fill="#6B7095" ${line}/>
    <rect x="2" y="23" width="28" height="5" rx="2" fill="#4A4F6E" ${line}/>
    <circle cx="16" cy="18.5" r="2.8" fill="#FF4D6D" ${line}/>`,
  mrowka: `
    <path d="M9 21 L5 28 M15 21 V28 M21 21 L25 28" fill="none" ${line}/>
    <path d="M26 12 Q27 7 31 7" fill="none" ${line}/>
    <ellipse cx="8" cy="19" rx="6" ry="4.6" fill="#C23B3B" ${line}/>
    <ellipse cx="16" cy="19.5" rx="3.6" ry="3.4" fill="#C23B3B" ${line}/>
    <circle cx="24" cy="16" r="4.8" fill="#C23B3B" ${line}/>
    <circle cx="25.6" cy="15" r="1.3" fill="#fff"/>
    <rect x="5" y="7" width="11" height="7" rx="1.5" fill="#FF4D6D" ${line}/>
    <path d="M16 9 Q19 9 19 5" fill="none" ${line}/>`,
  szerszen: `
    <ellipse cx="11" cy="8" rx="5" ry="6.5" fill="#F2F4FF" ${line} transform="rotate(-24 11 8)"/>
    <ellipse cx="17" cy="8" rx="4.4" ry="6" fill="#F2F4FF" ${line} transform="rotate(14 17 8)"/>
    <path d="M5 18 L1 18" fill="none" ${line}/>
    <ellipse cx="13" cy="18" rx="9" ry="6.5" fill="#FFC93C" ${line}/>
    <path d="M8.5 12.8 V23.2 M13 11.8 V24.2" stroke="${INK}" stroke-width="2.6"/>
    <circle cx="24" cy="17" r="5" fill="#FF8A5B" ${line}/>
    <circle cx="26" cy="16" r="1.5" fill="${INK}"/>`,
  meteor: `
    <path d="M2 2 L13 9 L9 2 L20 9 L22 4 L28 18 L18 28 L4 21 L9 20 L2 11 L9 13 Z" fill="#FFC93C" ${line}/>
    <circle cx="20" cy="20" r="9.5" fill="#7A5566" ${line}/>
    <circle cx="23" cy="17" r="2.6" fill="#5A3C4E"/><circle cx="17" cy="22" r="2.2" fill="#5A3C4E"/><circle cx="23" cy="25" r="1.6" fill="#5A3C4E"/>`,
  kladka: `
    <path d="M4 20 V29 M28 20 V29" fill="none" ${line}/>
    <rect x="1.5" y="12" width="29" height="8" rx="2" fill="#E0A452" ${line}/>
    <path d="M9 12 V20 M16 12 V20 M23 12 V20" fill="none" stroke="${INK}" stroke-width="1.6"/>
    <path d="M12 6 L16 2 L20 6 M16 3 V9" fill="none" stroke="#FFF4D6" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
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
