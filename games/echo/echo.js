// Echo: zapamiętaj coraz dłuższą sekwencję błysków i powtórz ją.

(() => {
  const { $, record, load, save, cover, vibrate } = Solo;
  const TONES = [329.6, 392, 523.3, 659.3];
  const pads = [...document.querySelectorAll(".echo-pad")];
  let seq, pos, listening, audio, sound = load("echo-sound", true);

  function beep(i, ms) {
    if (!sound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "triangle";
      o.frequency.value = TONES[i] ?? 140;
      g.gain.setValueAtTime(0.0001, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, audio.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + ms / 1000);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + ms / 1000 + 0.05);
    } catch {
      // Bez dźwięku też się da.
    }
  }

  function flash(i, ms) {
    pads[i].classList.add("is-lit");
    beep(i, ms);
    setTimeout(() => pads[i].classList.remove("is-lit"), ms);
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function play() {
    listening = false;
    $("status").textContent = "Patrz i słuchaj…";
    await wait(600);
    const ms = Math.max(220, 520 - seq.length * 18);
    for (const i of seq) {
      flash(i, ms);
      await wait(ms + 140);
    }
    pos = 0;
    listening = true;
    $("status").textContent = "Twoja kolej";
  }

  function next() {
    seq.push(Math.floor(Math.random() * 4));
    $("score").textContent = seq.length - 1;
    play();
  }

  function newGame() {
    seq = [];
    $("best").textContent = load("echo-best", 0);
    next();
  }

  function press(i) {
    if (!listening) return;
    flash(i, 220);
    if (seq[pos] !== i) {
      listening = false;
      beep(-1, 500);
      vibrate(150);
      const score = seq.length - 1;
      const r = record("echo-best", score);
      $("best").textContent = r.best;
      $("status").textContent = "";
      setTimeout(() => cover("Pomyłka!", `Zapamiętana sekwencja: ${score}.${r.isNew && score ? " Nowy rekord!" : ""}`, "Jeszcze raz", newGame), 400);
      return;
    }
    pos++;
    if (pos === seq.length) {
      listening = false;
      $("score").textContent = seq.length;
      $("status").textContent = "Dobrze!";
      setTimeout(next, 350);
    }
  }

  pads.forEach((p, i) => p.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    press(i);
  }));
  document.addEventListener("keydown", (e) => {
    const i = "1234".indexOf(e.key);
    if (i >= 0) press(i);
  });
  const soundBtn = $("sound");
  const showSound = () => (soundBtn.textContent = sound ? "Dźwięk: wł." : "Dźwięk: wył.");
  soundBtn.addEventListener("click", () => {
    sound = !sound;
    save("echo-sound", sound);
    showSound();
  });
  showSound();
  cover("Echo", "Telefon pokaże sekwencję kolorów. Powtórz ją, a co rundę dojdzie jeden kolor.", "Start", newGame);
})();
