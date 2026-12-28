// Wygląd map Bitwy: niebo, tło, woda i barwy ziemi. Kształt terenu jest w mapy.js.
//
// ground.top   – trzy odcienie wierzchniej warstwy (trawa, śnieg, piasek), od samego brzegu w głąb
// ground.depth – o ile ciemnieje skała przy dnie mapy
// ground.look  – "strata" (warstwy i kamyki), "brick" (cegły) albo "ice" (pęknięcia)
// ridge        – sylwetka na horyzoncie, rysowana dwoma planami w barwach hills

const EARTH = {
  top: [[186, 238, 104], [128, 205, 72], [74, 150, 62]],
  rock: [186, 122, 74],
  depth: [70, 56, 18],
  edge: [66, 36, 44],
  scorch: [118, 72, 62],
  stone: [150, 128, 122],
  look: "strata",
};
const SEA = {
  back: ["#4a7be0", "#1d2f8f"],
  front: ["rgb(86 170 236 / 0.82)", "rgb(30 52 140 / 0.95)"],
  foam: "rgb(226 246 255 / 0.8)",
  splash: ["#9fd8ff", "#e8f6ff"],
};

export const THEMES = {
  wyspa: {
    sky: ["#14195e", "#3a4fc4", "#8b7fe0", "#ffb199"],
    stars: true,
    disc: { x: 1220, y: 190, r: 44, color: "#FFE9A8", glow: "255 236 170" },
    clouds: "255 236 240",
    ridge: "hills",
    hills: ["rgb(72 66 168 / 0.75)", "rgb(46 44 128 / 0.85)"],
    ground: EARTH,
    water: SEA,
  },
  kanion: {
    sky: ["#7a2f6b", "#d9594c", "#f59a4a", "#ffe0a3"],
    disc: { x: 420, y: 250, r: 62, color: "#FFF1C4", glow: "255 214 140" },
    clouds: "255 226 190",
    ridge: "mesas",
    hills: ["rgb(170 66 74 / 0.7)", "rgb(116 40 66 / 0.85)"],
    ground: {
      top: [[255, 224, 146], [240, 186, 98], [206, 134, 70]],
      rock: [212, 104, 62],
      depth: [84, 52, 20],
      edge: [84, 30, 34],
      scorch: [126, 58, 50],
      stone: [186, 120, 92],
      look: "strata",
    },
    water: {
      back: ["#3f9c9a", "#17505f"],
      front: ["rgb(74 186 176 / 0.84)", "rgb(20 84 104 / 0.95)"],
      foam: "rgb(232 255 244 / 0.8)",
      splash: ["#9fe8dc", "#e8fff8"],
    },
  },
  lodowiec: {
    sky: ["#0d2350", "#2f6aa8", "#8cc6e8", "#e9f6ff"],
    stars: true,
    disc: { x: 1130, y: 170, r: 34, color: "#F4FBFF", glow: "210 236 255" },
    clouds: "255 255 255",
    ridge: "peaks",
    hills: ["rgb(120 164 214 / 0.7)", "rgb(62 104 164 / 0.8)"],
    ground: {
      top: [[255, 255, 255], [232, 246, 255], [184, 218, 244]],
      rock: [132, 184, 226],
      depth: [70, 66, 40],
      edge: [40, 74, 122],
      scorch: [92, 124, 166],
      stone: [196, 226, 246],
      look: "ice",
    },
    water: {
      back: ["#2f6f9e", "#0f2c5c"],
      front: ["rgb(70 144 190 / 0.84)", "rgb(16 44 94 / 0.95)"],
      foam: "rgb(255 255 255 / 0.9)",
      splash: ["#c4e8ff", "#ffffff"],
    },
  },
  archipelag: {
    sky: ["#0b6fb8", "#22a7d8", "#8fe0e0", "#fff3c9"],
    disc: { x: 800, y: 130, r: 48, color: "#FFF8D8", glow: "255 248 200" },
    clouds: "255 255 255",
    ridge: "hills",
    hills: ["rgb(70 168 178 / 0.5)", "rgb(40 128 150 / 0.55)"],
    ground: {
      top: [[214, 250, 110], [96, 204, 92], [34, 146, 92]],
      rock: [222, 180, 122],
      depth: [74, 70, 44],
      edge: [92, 62, 48],
      scorch: [140, 100, 74],
      stone: [236, 212, 170],
      look: "strata",
    },
    water: {
      back: ["#1fa6b8", "#0b5f8f"],
      front: ["rgb(58 206 206 / 0.78)", "rgb(10 98 146 / 0.95)"],
      foam: "rgb(255 255 255 / 0.9)",
      splash: ["#a8f4ee", "#ffffff"],
    },
  },
  jaskinia: {
    sky: ["#1a1030", "#2a1a45", "#3b2148", "#6e2c3a"],
    ridge: "cave",
    hills: ["rgb(58 36 86 / 0.8)", "rgb(36 22 60 / 0.9)"],
    ground: {
      top: [[142, 240, 214], [72, 184, 170], [52, 118, 132]],
      rock: [112, 88, 142],
      depth: [44, 40, 52],
      edge: [30, 20, 50],
      scorch: [74, 50, 82],
      stone: [142, 118, 178],
      look: "strata",
    },
    water: {
      back: ["#ff8a3c", "#a3201c"],
      front: ["rgb(255 156 52 / 0.92)", "rgb(176 32 24 / 0.97)"],
      foam: "rgb(255 238 150 / 0.95)",
      splash: ["#FFC93C", "#FF6A3C"],
    },
    embers: true,
  },
  miasto: {
    sky: ["#0c1030", "#232a5e", "#4b3f7c", "#b8627c"],
    stars: true,
    disc: { x: 360, y: 150, r: 38, color: "#F6F0D8", glow: "240 232 200" },
    clouds: "200 196 230",
    ridge: "city",
    hills: ["rgb(48 48 104 / 0.9)", "rgb(30 30 74 / 0.95)"],
    lights: "rgb(255 214 120 / 0.55)",
    ground: {
      top: [[214, 218, 232], [160, 166, 190], [112, 116, 146]],
      rock: [176, 84, 70],
      depth: [40, 24, 10],
      edge: [52, 30, 48],
      scorch: [92, 56, 62],
      stone: [176, 84, 70],
      look: "brick",
      inside: [104, 74, 104], // tylna ściana pokoi
    },
    water: {
      back: ["#3a5a8c", "#141f4a"],
      front: ["rgb(66 104 150 / 0.86)", "rgb(16 26 66 / 0.96)"],
      foam: "rgb(206 222 246 / 0.7)",
      splash: ["#9fbce0", "#e4eefc"],
    },
  },
  ksiezyc: {
    sky: ["#05061a", "#0b0d2c", "#171a45", "#2c2a62"],
    stars: true,
    disc: { x: 1180, y: 200, r: 70, color: "#4FA3F0", glow: "110 170 255", land: "#6FCF7A" },
    ridge: "moon",
    hills: ["rgb(66 68 108 / 0.8)", "rgb(44 46 82 / 0.9)"],
    ground: {
      top: [[244, 244, 250], [206, 208, 222], [164, 166, 186]],
      rock: [142, 144, 166],
      depth: [56, 56, 44],
      edge: [44, 44, 70],
      scorch: [92, 92, 116],
      stone: [186, 188, 206],
      look: "strata",
    },
    water: {
      back: ["#6a4fc0", "#1c1250"],
      front: ["rgb(134 108 230 / 0.7)", "rgb(26 16 78 / 0.96)"],
      foam: "rgb(224 212 255 / 0.7)",
      splash: ["#B79CFF", "#F2F4FF"],
    },
  },
};

export const themeOf = (map) => THEMES[map] ?? THEMES.wyspa;
