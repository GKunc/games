// Dźwięk gier robiony w Web Audio: zgoda przeglądarki na granie, powrót po przerwie i wyciszenie.
//
//   let context = null;
//   export const { isMuted, toggleMuted, unlockSound, listenForTouch } = createSound("gra:cisza", (audio) => {
//     context = audio; // tu także wspólne wyjście, jeśli gra je ma
//   });
//
//   listenForTouch()   raz przy starcie strony: odblokowuje dźwięk pierwszym dotknięciem i pilnuje, żeby wracał
//   unlockSound()      to samo na żądanie, w obsłudze dotknięcia albo klawisza
//   toggleMuted()      przełącza i zapisuje wyciszenie, zwraca nowe ustawienie
//
// Gra, która sama zarządza kontekstem (Na szczyt), bierze stąd tylko setSession i wake.

// "playback" gra na iPhonie także przy włączonym przełączniku wyciszenia, "auto" przywraca zwykłe zachowanie.
export function setSession(type) {
  try {
    if (navigator.audioSession) navigator.audioSession.type = type;
  } catch {
    // Starsza przeglądarka: zostaje ustawienie domyślne.
  }
}

// Nie tylko "suspended": iPhone po blokadzie ekranu, rozmowie albo wyjściu do innej aplikacji daje "interrupted".
export function wake(context) {
  if (context.state !== "running") context.resume().catch(() => {});
}

// key: gdzie zapisać wyciszenie, setup(context): wywoływane raz, zaraz po utworzeniu kontekstu.
export function createSound(key, setup) {
  let context = null;
  let muted = false;
  try {
    muted = ["1", "true"].includes(localStorage.getItem(key)); // "true" zapisywało kiedyś Rozbrajanie
  } catch {
    // Bez zapisu dźwięk jest włączony.
  }

  function unlockSound() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || muted) return;
    setSession("playback");
    if (!context) {
      context = new Audio();
      setup(context);
    }
    wake(context);
  }

  function toggleMuted() {
    muted = !muted;
    try {
      localStorage.setItem(key, muted ? "1" : "0");
    } catch {
      // Ustawienie zostanie do zamknięcia karty.
    }
    if (muted) {
      // Oddajemy głośnik, żeby można było grać przy własnej muzyce.
      context?.suspend().catch(() => {});
      setSession("auto");
    } else {
      unlockSound();
    }
    return muted;
  }

  // Telefon liczy za dotknięcie dopiero podniesienie palca (pointerup, touchend, click), a nie samo przyłożenie.
  // Mysz liczy się już od wciśnięcia (mousedown), dzięki czemu słychać też pierwsze kliknięcie.
  // Słuchamy na całej stronie i przed innymi, więc gra nie musi odblokowywać dźwięku przy każdym przycisku.
  function listenForTouch(then) {
    const unlock = () => {
      unlockSound();
      then?.();
    };
    for (const type of ["mousedown", "pointerup", "touchend", "click", "keydown"]) {
      window.addEventListener(type, unlock, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && context) unlockSound();
    });
  }

  return { isMuted: () => muted, toggleMuted, unlockSound, listenForTouch };
}
