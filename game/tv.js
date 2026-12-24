import { randomInt } from "node:crypto";

const lifetime = 120_000;

// A PIN identifies a waiting socket, never a game or an authenticated user.
export function tvPairing(send) {
  const waiting = new Map();
  const attempts = new Map();

  function wait(socket) {
    if (waiting.size >= 200) return false;
    let pin, timer;
    function issue() {
      let next;
      do {
        next = String(randomInt(10000)).padStart(4, "0");
      } while (waiting.has(next));
      waiting.delete(pin);
      pin = next;
      waiting.set(pin, { socket, cancel, expires: Date.now() + lifetime });
      send(socket, { tvPin: pin, expiresIn: lifetime });
      timer = setTimeout(issue, lifetime);
      timer.unref();
    }
    function cancel() {
      clearTimeout(timer);
      waiting.delete(pin);
      socket.off("close", cancel);
    }
    socket.role = "tv";
    socket.once("close", cancel);
    issue();
    return true;
  }

  function pair(host, game, pin) {
    // Limit guesses across all tabs and games of this signed-in account.
    const count = attempts.get(game.owner) || 0;
    if (count >= 6) {
      send(host, { tvResult: "limited" });
      return false;
    }
    if (!count) setTimeout(() => attempts.delete(game.owner), 60_000).unref();
    attempts.set(game.owner, count + 1);
    const entry = waiting.get(pin);
    if (
      !entry ||
      entry.expires <= Date.now() ||
      entry.socket.readyState !== 1
    ) {
      send(host, { tvResult: "invalid" });
      return false;
    }
    const tv = entry.socket;
    entry.cancel();
    tv.role = "display";
    tv.code = game.code;
    send(tv, { paired: { code: game.code, token: game.display } });
    send(host, { tvResult: "paired" });
    return true;
  }

  return { wait, pair };
}
