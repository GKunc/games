// Wspólne dla skryptów tools/check-*.mjs: uruchamianie testów i pokój bez sieci do sprawdzania zasad gier.

// tests: { nazwa: funkcja }. Zatrzymuje proces z kodem 1, gdy coś nie przechodzi.
export function runTests(label, tests) {
  let failed = 0;
  for (const [name, test] of Object.entries(tests)) {
    try {
      test();
    } catch (error) {
      failed++;
      const where = error.stack?.split("\n").find((line) => /check-[\w-]+\.mjs:/.test(line))?.trim() ?? "";
      console.log(`BŁĄD: ${name}\n  ${error.message}\n  ${where}`);
    }
  }
  if (failed) process.exit(1);
  console.log(`${label}: ${Object.keys(tests).length} testów przechodzi.`);
}

// Pokój z graczami o identyfikatorach i imionach z listy ids. do() wykonuje akcję z numerem ruchu z bieżącego stanu,
// wait() przesuwa zegar gospodarza.
export function makeRoom(rules, ids) {
  const room = {
    state: rules.emptyState(),
    now: 1_000_000,
    do(t, by, extra = {}) {
      room.state = rules.reduce(room.state, { move: room.state.game?.move, t, by, ...extra }, room.now);
      return room;
    },
    wait(ms) {
      room.now += ms;
      return room;
    },
  };
  for (const id of ids) room.do("join", id, { name: id });
  return room;
}

// Akcje bez sensu: żadna nie może zmienić stanu ani wywołać błędu.
export const JUNK = [null, undefined, 5, {}, { t: "join" }, { t: "leave", by: "obcy" }, { t: "remove", by: "obcy", id: "a" }, { t: "start", by: "obcy" }, { t: "nieznana", by: "a" }];
