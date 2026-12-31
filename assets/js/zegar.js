// Zegar etapu gry w pokoju: czyste funkcje, bez ekranu. Obsługuje go assets/js/room-game.js (opcja clock).
//
// Zegar w stanie gry: { total, left, since, paused }
//   total   na ile był ustawiony (ms)
//   left    ile zostało w chwili since
//   since   chwila na zegarze gospodarza pokoju
//   paused  czas stoi i zostało dokładnie left

export const startClock = (ms, now) => ({ total: ms, left: ms, since: now, paused: false });

// Ile zostało. Po czasie wynik jest ujemny, żeby było wiadomo, ile temu minął.
export const timeLeft = (clock, now) => (!clock ? 0 : clock.paused ? clock.left : clock.left - (now - clock.since));

// Zatrzymuje czas. extra: tyle ms oddać, np. gdy zniknięcie telefonu wyszło na jaw dopiero po chwili.
export function pauseClock(clock, now, extra = 0) {
  if (!clock || clock.paused) return clock;
  return { ...clock, left: Math.min(clock.total, Math.max(0, timeLeft(clock, now)) + Math.max(0, extra)), paused: true };
}

export const resumeClock = (clock, now) => (clock?.paused ? { ...clock, since: now, paused: false } : clock);

// Skraca czas do najwyżej ms.
export function shortenClock(clock, ms, now) {
  return timeLeft(clock, now) <= ms ? clock : { ...clock, left: ms, since: now };
}

// Nowy gospodarz ma własny zegar, więc liczy od siebie: zostało left ms.
export const rebaseClock = (clock, left, now) => (!clock || clock.paused ? clock : { ...clock, left: Math.min(clock.total, left), since: now });

// „1:05”
export function clockText(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
