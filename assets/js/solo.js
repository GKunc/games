// Drobne pomocniki wspólne dla gier jednoosobowych. Zwykły skrypt (nie moduł),
// więc gry działają też otwarte prosto z dysku. Udostępnia window.Solo.

(() => {
  const $ = (id) => document.getElementById(id);

  // Zapis w localStorage odporny na tryb prywatny i brak miejsca.
  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Gra działa dalej bez zapisu.
    }
  }

  // Rekord: zapisuje, gdy wynik lepszy. lower=true dla czasu i ruchów (mniej = lepiej).
  function record(key, value, lower = false) {
    const best = load(key, null);
    const better = best == null || (lower ? value < best : value > best);
    if (better) save(key, value);
    return { best: better ? value : best, isNew: better };
  }

  // Nakładka końca gry / pauzy: elementy o id cover, cover-title, cover-text, cover-main.
  function cover(title, text, label, onMain) {
    const el = $("cover");
    $("cover-title").textContent = title;
    $("cover-text").textContent = text || "";
    const btn = $("cover-main");
    btn.textContent = label;
    btn.onclick = () => {
      el.hidden = true;
      onMain();
    };
    el.hidden = false;
    btn.focus({ preventScroll: true });
  }

  function hideCover() {
    $("cover").hidden = true;
  }

  // Płótno w rozdzielczości ekranu: rysujemy w jednostkach w x h, a ostrość dba o devicePixelRatio.
  function canvas(el, w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    const ctx = el.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // Przesunięcie palcem albo strzałki/WASD: wywołuje onDir("left"|"right"|"up"|"down").
  function swipe(el, onDir, min = 24) {
    let start = null;
    el.addEventListener("pointerdown", (e) => {
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    el.addEventListener("pointerup", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return;
      onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    });
    el.addEventListener("pointercancel", () => {
      start = null;
    });
  }

  const KEYS = {
    ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
    a: "left", d: "right", w: "up", s: "down",
  };

  function keys(onDir) {
    document.addEventListener("keydown", (e) => {
      const dir = KEYS[e.key];
      if (!dir || e.target.closest("input, textarea")) return;
      e.preventDefault();
      onDir(dir);
    });
  }

  // Pętla animacji z krokiem czasu w sekundach (najwyżej 50 ms, żeby nie przeskakiwać po pauzie).
  function loop(step) {
    let last = performance.now();
    let id = 0;
    let running = false;
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (step(dt) === false) {
        running = false;
        return;
      }
      id = requestAnimationFrame(frame);
    }
    return {
      start() {
        if (running) return;
        running = true;
        last = performance.now();
        id = requestAnimationFrame(frame);
      },
      stop() {
        running = false;
        cancelAnimationFrame(id);
      },
      get running() {
        return running;
      },
    };
  }

  // Pauza gier zręcznościowych, gdy karta znika z ekranu.
  function onHide(fn) {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) fn();
    });
  }

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function time(seconds) {
    const s = Math.floor(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  // Odmiana po liczbie: plural(5, "punkt", "punkty", "punktów") -> "5 punktów".
  function plural(n, one, few, many) {
    const t = n % 10;
    const h = n % 100;
    const word = n === 1 ? one : t >= 2 && t <= 4 && (h < 12 || h > 14) ? few : many;
    return `${n} ${word}`;
  }

  function vibrate(ms) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  // Przełącznik poziomu / wariantu: przyciski w kontenerze z data-value.
  function pick(container, value, onPick) {
    const buttons = [...container.querySelectorAll("button")];
    const set = (v) => buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === v)));
    set(value);
    container.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      set(b.dataset.value);
      onPick(b.dataset.value);
    });
    return set;
  }

  // Wspólna paleta strony do rysowania na płótnie.
  const colors = {
    ink: "#120F3D",
    ivory: "#FFF4D6",
    chalk: "#F2F4FF",
    table: "#1E36C8",
    deep: "#14259A",
    yellow: "#FFC93C",
    orange: "#FF9F5A",
    coral: "#FF8A5B",
    pink: "#FF6F91",
    rose: "#FFB3D9",
    violet: "#B79CFF",
    sky: "#7CC7FF",
    mint: "#5EE0C8",
    green: "#9BE15D",
    lime: "#D7F75B",
  };

  window.Solo = { $, load, save, record, cover, hideCover, canvas, swipe, keys, loop, onHide, shuffle, time, vibrate, pick, plural, colors };
})();
