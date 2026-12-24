import test from "node:test";
import assert from "node:assert/strict";
import { createGame, join, host, buzz, view } from "./rules.js";

function setup(rules = {}) {
  const g = createGame(
    {
      id: "b",
      content: {
        columns: ["Food"],
        rows: [100],
        rules,
        cards: [
          {
            question: { text: "question text" },
            answer: { text: "private text" },
          },
        ],
      },
    },
    "host",
    "123456",
  );
  host(g, { type: "invite", open: true, limit: 2 });
  const a = join(g, { name: "A", avatar: 0 });
  const b = join(g, { name: "B", avatar: 1 });
  host(g, { type: "start" });
  host(g, { type: "select", index: 0 });
  return { g, a, b };
}

test("first valid buzz claims the window, old packets and repeat attempts lose", () => {
  const { g, a, b } = setup();
  const old = g.epoch;
  assert.ok(buzz(g, a.id, old));
  assert.ok(!buzz(g, b.id, old));
  host(g, { type: "wrong", epoch: g.epoch });
  assert.equal(a.score, 0);
  assert.ok(!buzz(g, b.id, old));
  assert.ok(!buzz(g, a.id, g.epoch));
  assert.ok(buzz(g, b.id, g.epoch));
  host(g, { type: "correct", epoch: g.epoch });
  assert.equal(b.score, 100);
  assert.equal(view(g, "display").face.text, "private text");
  host(g, { type: "continue" });
  host(g, { type: "undo" });
  assert.equal(b.score, 0);
  assert.equal(g.winner, b.id);
  assert.deepEqual(g.done, []);
});

test("manual lock, penalties, retries, score edits, removal", () => {
  const { g, a } = setup({ manual: true, penalty: true, retry: true });
  assert.ok(!buzz(g, a.id, g.epoch));
  host(g, { type: "gate", open: true });
  buzz(g, a.id, g.epoch);
  host(g, { type: "wrong", epoch: g.epoch });
  assert.equal(a.score, -100);
  assert.ok(buzz(g, a.id, g.epoch));
  host(g, { type: "adjust", id: a.id, delta: 200 });
  assert.equal(a.score, 100);
  host(g, { type: "remove", id: a.id });
  assert.ok(g.open);
  assert.ok(!buzz(g, a.id, g.epoch));
});

test("private projections and invitation rules", () => {
  const { g, a } = setup();
  for (const role of ["player", "display"]) {
    const json = JSON.stringify(view(g, role));
    assert.ok(!json.includes(a.key) && !json.includes("private text"));
    assert.equal(json.includes("question text"), role === "display");
  }
  assert.throws(() => join(g, { name: "C", avatar: 1 }), /closed/);
  host(g, { type: "invite", open: true, limit: 2 });
  assert.throws(() => join(g, { name: "C", avatar: 1 }), /full/);
  host(g, { type: "invite", open: true, limit: 3 });
  assert.throws(() => join(g, { name: "a", avatar: 1 }), /taken/);
  join(g, { name: "C", avatar: 2 });
  host(g, { type: "finish" });
  assert.throws(() => host(g, { type: "start" }));
});

test("late invitations suspend buzzing and invalidate old packets", () => {
  const { g, a } = setup();
  const old = g.epoch;
  host(g, { type: "invite", open: true, limit: 3 });
  assert.equal(view(g, "player").open, false);
  assert.ok(!buzz(g, a.id, g.epoch));
  host(g, { type: "invite", open: false, limit: 3 });
  assert.ok(!buzz(g, a.id, old));
  assert.ok(buzz(g, a.id, g.epoch));
});

test("undoing a manual correction does not take a turn away from a player", () => {
  const { g, a, b } = setup();
  host(g, { type: "adjust", id: a.id, delta: 200 });
  buzz(g, b.id, g.epoch);
  host(g, { type: "undo" });
  assert.equal(a.score, 0);
  assert.equal(g.winner, b.id);
  host(g, { type: "skip" });
  assert.equal(view(g, "display").grid[0].used, true);
  host(g, { type: "select", index: 0 });
  assert.equal(view(g, "display").grid[0].used, false);
  host(g, { type: "reveal" });
  assert.equal(g.phase, "answer");
  assert.equal(b.score, 0);
});
