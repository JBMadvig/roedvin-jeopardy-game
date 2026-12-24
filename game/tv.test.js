import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { tvPairing } from "./tv.js";

const game = { owner: "owner", code: "123456", display: "screen-secret" };
function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const manager = tvPairing((socket, data) => {
    socket.last = data;
  });
  const screen = Object.assign(new EventEmitter(), { readyState: 1 });
  const host = {};
  manager.wait(screen);
  return { manager, screen, host, pin: screen.last.tvPin };
}

test("TV pins expire and are consumed once by the correct waiting socket", (t) => {
  const { manager, screen, host, pin } = setup(t);
  assert.match(pin, /^\d{4}$/);
  assert.equal(screen.last.expiresIn, 120000);
  t.mock.timers.tick(120000);
  const next = screen.last.tvPin;
  assert.notEqual(next, pin);
  manager.pair(host, game, pin);
  assert.equal(host.last.tvResult, "invalid");
  assert.equal(screen.role, "tv");
  assert.equal(manager.pair(host, game, next), true);
  assert.equal(screen.role, "display");
  assert.deepEqual(screen.last.paired, {
    code: game.code,
    token: game.display,
  });
  assert.deepEqual(host.last, { tvResult: "paired" });
  manager.pair(host, game, next);
  assert.equal(host.last.tvResult, "invalid");
  t.mock.timers.tick(120000);
  assert.equal(screen.last.paired.code, game.code);
});

test("Closing a TV invalidates its pin without affecting other screens", (t) => {
  const { manager, screen, host, pin } = setup(t);
  const other = Object.assign(new EventEmitter(), { readyState: 1 });
  manager.wait(other);
  assert.notEqual(other.last.tvPin, pin);
  screen.emit("close");
  manager.pair(host, game, pin);
  assert.equal(host.last.tvResult, "invalid");
  assert.equal(manager.pair(host, game, other.last.tvPin), true);
  t.mock.timers.tick(120000);
  assert.equal(screen.last.tvPin, pin);
});

test("TV guesses are limited per account across connections and rooms", (t) => {
  const { manager, screen, host, pin } = setup(t);
  for (let i = 0; i < 6; i++)
    manager.pair({}, { ...game, code: "654321" }, "x");
  manager.pair(host, game, pin);
  assert.equal(host.last.tvResult, "limited");
  assert.equal(screen.role, "tv");
  t.mock.timers.tick(60000);
  assert.equal(manager.pair(host, game, pin), true);
});
