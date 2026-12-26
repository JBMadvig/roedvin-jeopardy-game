import test from "node:test";
import assert from "node:assert/strict";
import { readiness } from "./readiness.js";
import { rehearse, createGame, join, host, buzz, view } from "./rules.js";

function setup(rules = {}, questions = ["question text", "second question"]) {
  const g = createGame(
    {
      id: "b",
      content: {
        columns: ["Food"],
        rows: questions.map((_, i) => (i + 1) * 100),
        rules,
        cards: questions.map((text) => ({
          question: { text },
          answer: { text: "private text" },
        })),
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

test("the last playable card ends live play after its answer or immediately on skip", () => {
  for (const action of ["correct", "wrong", "reveal", "skip"]) {
    const { g, a, b } = setup({}, ["last question", " "]);
    if (action === "correct" || action === "wrong") {
      for (const player of action === "wrong" ? [a, b] : [b]) {
        assert.ok(buzz(g, player.id, g.epoch));
        host(g, { type: action, epoch: g.epoch });
      }
    } else {
      host(g, { type: action });
    }
    if (action !== "skip") {
      assert.equal(g.phase, "answer");
      assert.ok(view(g, "host").returnMs > 0);
      host(g, { type: "continue" });
    }
    assert.equal(g.phase, "finished");
    assert.equal(g.deadline, undefined);
    assert.equal(g.open, false);
    assert.equal(
      view(g, "host").canUndo,
      ["correct", "wrong"].includes(action),
    );
    assert.equal(b.score, action === "correct" ? 100 : 0);
    assert.deepEqual(g.done, [0]);
    assert.throws(() => host(g, { type: "select", index: 0 }));
  }
});

test("final undo survives reload, restores the turn once and allows a different winner", () => {
  const { g, a, b } = setup();
  host(g, { type: "skip" });
  host(g, { type: "select", index: 1 });
  assert.ok(buzz(g, a.id, g.epoch));
  host(g, { type: "correct", epoch: g.epoch });
  host(g, { type: "continue" });
  const saved = JSON.parse(JSON.stringify(g));
  const undo = { type: "undo", epoch: saved.epoch };
  assert.equal(view(saved, "host").canUndo, true);
  for (const role of ["display", "player"])
    assert.equal(view(saved, role).canUndo, undefined);
  assert.throws(() => host(saved, { type: "undo", epoch: saved.epoch - 1 }));
  host(saved, undo);
  assert.equal(saved.phase, "question");
  assert.equal(saved.index, 1);
  assert.deepEqual(saved.done, [0]);
  assert.equal(saved.winner, a.id);
  assert.equal(saved.players[0].score, 0);
  assert.throws(() => host(saved, undo));
  host(saved, { type: "gate", open: true });
  assert.ok(buzz(saved, b.id, saved.epoch));
  host(saved, { type: "correct", epoch: saved.epoch });
  host(saved, { type: "continue" });
  assert.equal(saved.phase, "finished");
  assert.equal(saved.players[1].score, 200);
  assert.throws(() => host(saved, undo));
});

test("a skip, reveal or early finish cannot undo points from a previous card", () => {
  for (const action of ["skip", "reveal", "finish"]) {
    const { g, a } = setup();
    buzz(g, a.id, g.epoch);
    host(g, { type: "correct", epoch: g.epoch });
    host(g, { type: "continue" });
    host(g, { type: "select", index: 1 });
    host(g, { type: action });
    if (action === "reveal") host(g, { type: "continue" });
    assert.equal(view(g, "host").canUndo, false);
    assert.throws(() => host(g, { type: "undo", epoch: g.epoch }));
    assert.equal(a.score, 100);
  }
});

test("the last wrong answer reveals a missed card, with timer, undo and replay", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10000 });
  const { g, a, b } = setup({ penalty: true });
  for (const p of [a, b]) {
    assert.ok(buzz(g, p.id, g.epoch));
    host(g, { type: "wrong", epoch: g.epoch });
  }
  assert.equal(g.phase, "answer");
  assert.equal(g.open, false);
  assert.equal(view(g, "display").face.text, "private text");
  assert.equal(view(g, "host").returnMs, 5000);
  assert.equal(view(g, "display").grid[0].missed, true);
  assert.equal(b.score, -100);
  host(g, { type: "continue" });
  assert.deepEqual(g.blocked, []);
  const saved = JSON.parse(JSON.stringify(g));
  assert.equal(view(saved, "display").grid[0].missed, true);
  host(saved, { type: "select", index: 0 });
  assert.equal(view(saved, "display").grid[0].missed, false);
  host(g, { type: "undo" });
  assert.equal(g.phase, "question");
  assert.equal(g.winner, b.id);
  assert.deepEqual(g.blocked, [a.id]);
  assert.equal(b.score, 0);
  host(g, { type: "correct", epoch: g.epoch });
  host(g, { type: "continue" });
  assert.equal(view(g, "display").grid[0].missed, false);
});

test("retries keep the card open and removal of the last eligible player reveals it", () => {
  const { g, a, b } = setup({ retry: true });
  for (const p of [a, b]) {
    assert.ok(buzz(g, p.id, g.epoch));
    host(g, { type: "wrong", epoch: g.epoch });
  }
  assert.equal(g.phase, "question");
  assert.ok(buzz(g, a.id, g.epoch));
  const room = setup();
  buzz(room.g, room.a.id, room.g.epoch);
  host(room.g, { type: "wrong", epoch: room.g.epoch });
  host(room.g, { type: "remove", id: room.b.id });
  assert.equal(room.g.phase, "answer");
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
  assert.ok(g.preview && g.preview !== g.display);
  assert.equal(view(g, "host").preview, g.preview);
  for (const role of ["player", "display"]) {
    const json = JSON.stringify(view(g, role));
    assert.ok(!json.includes(g.preview));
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
  delete g.missed; // A saved game from before missed cards were tracked.
  host(g, { type: "skip" });
  assert.equal(view(g, "display").grid[0].used, true);
  assert.equal(view(g, "display").grid[0].missed, true);
  host(g, { type: "select", index: 0 });
  assert.equal(view(g, "display").grid[0].used, false);
  assert.equal(view(g, "display").grid[0].missed, false);
  host(g, { type: "reveal" });
  assert.equal(g.phase, "answer");
  assert.equal(b.score, 0);
});

test("readiness counts playable cards, missing media, external links and incomplete answers without exposing clues", () => {
  const blank = { text: "", kind: "" };
  const board = {
    title: "Test",
    owner: "host",
    content: {
      columns: ["A", "B"],
      rows: [50, 200],
      cards: [
        {
          question: { ...blank, text: "secret clue", missing: "private.wav" },
          answer: blank,
        },
        {
          question: { ...blank, kind: "image", url: "https://example.org/a" },
          answer: { ...blank, text: "secret answer" },
        },
        { question: blank, answer: blank },
        { question: blank, answer: { ...blank, text: "orphan" } },
      ],
    },
  };
  const report = readiness(board, "other");
  assert.equal(report.editable, false);
  assert.equal(report.backup, false);
  assert.equal(report.questions, 2);
  assert.equal(report.answers, 1);
  assert.equal(report.empty, 2);
  assert.equal(report.missing, 1);
  assert.equal(report.external, 1);
  assert.deepEqual(
    report.issues.map((i) => [i.index, i.kind]),
    [
      [0, "answer"],
      [0, "missing"],
      [1, "external"],
      [3, "question"],
    ],
  );
  assert.doesNotMatch(JSON.stringify(report), /secret|private.wav|example.org/);
});

test("pause freezes buzz windows, current player, playback and answer clock without automatic scoring", () => {
  const { g, a, b } = setup();
  g.grid[0].notes = "host-only";
  g.grid[0].question.kind = "audio";
  host(g, { type: "timer", seconds: 10 });
  host(g, { type: "media", position: 2, playing: true });
  const epoch = g.epoch;
  host(g, { type: "pause", paused: true });
  assert.equal(g.play.playing, false);
  assert.equal(view(g, "player").open, false);
  assert.ok(!buzz(g, a.id, g.epoch));
  assert.throws(() => host(g, { type: "skip" }));
  host(g, { type: "pause", paused: false });
  assert.ok(g.play.playing);
  assert.ok(!buzz(g, b.id, epoch));
  assert.ok(buzz(g, a.id, g.epoch));
  assert.ok(view(g, "host").remainingMs > 0);
  assert.equal(view(g, "host").notes, "host-only");
  for (const role of ["display", "player"])
    assert.doesNotMatch(JSON.stringify(view(g, role)), /host-only/);
  host(g, { type: "pause", paused: true });
  assert.equal(view(g, "display").remainingMs, g.held);
  assert.throws(() => host(g, { type: "correct", epoch: g.epoch }));
  host(g, { type: "pause", paused: false });
  g.deadline = Date.now() - 1;
  assert.equal(view(g, "host").remainingMs, 0);
  assert.equal(g.winner, a.id);
  assert.equal(a.score, 0);
  host(g, { type: "correct", epoch: g.epoch });
  assert.equal(a.score, 100);
  assert.equal(view(g, "host").remainingMs, undefined);
});

test("rehearsal simulates players, jumps and resets without opening invitations", () => {
  const { g, a } = setup({}, ["only question"]);
  assert.throws(() => host(g, { type: "simulate", id: a.id, epoch: g.epoch }));
  assert.throws(() => host(g, { type: "reset" }));
  rehearse(g);
  assert.throws(() => host(g, { type: "invite", open: true, limit: 10 }));
  assert.equal(g.players.length, 3);
  host(g, { type: "category" });
  assert.equal(g.pick, 0);
  host(g, { type: "random" });
  assert.equal(g.index, 0);
  const player = g.players[0];
  host(g, { type: "simulate", id: player.id, epoch: g.epoch });
  host(g, { type: "correct", epoch: g.epoch });
  assert.equal(player.score, 100);
  host(g, { type: "select", index: 0 });
  assert.equal(g.phase, "question");
  host(g, { type: "skip" });
  assert.equal(g.phase, "board");
  assert.throws(() => host(g, { type: "random" }));
  host(g, { type: "finish" });
  host(g, { type: "reset" });
  assert.equal(g.phase, "board");
  assert.equal(g.players[0].score, 0);
  assert.deepEqual(g.done, []);
  assert.equal(g.undo, undefined);
});

test("upload check uses a single HEAD per local file and ignores remote media", async (t) => {
  const { checkUploads } = await import("./readiness.js");
  const asset = "abcdefghijklmno/song.mp3";
  const question = { asset, kind: "audio", text: "" };
  const answer = {
    text: "Answer",
    url: "https://example.org/photo",
    kind: "image",
  };
  const board = {
    id: "test",
    content: {
      columns: ["Sounds"],
      rows: [100, 200],
      cards: [
        { question, answer },
        { question, answer },
      ],
    },
  };
  const request = t.mock.method(globalThis, "fetch", async () => ({
    ok: false,
  }));
  const failed = await checkUploads(board, "http://pb");
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, "http://pb/api/files/assets/" + asset);
  assert.equal(options.method, "HEAD");
  assert.equal(options.headers.XQuizBoard, "test");
  const report = readiness(board, "host", failed);
  assert.equal(report.unavailable, 1);
  assert.equal(report.issues.filter((i) => i.kind === "unavailable").length, 2);
});

test("return clock defaults to five seconds and is independent of the buzz clock", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10000 });
  const { g, a } = setup();
  assert.equal(view(g, "host").returnSeconds, 5);
  host(g, { type: "timer", seconds: 15 });
  buzz(g, a.id, g.epoch);
  assert.equal(view(g, "host").remainingMs, 15000);
  assert.equal(view(g, "host").returnMs, undefined);
  host(g, { type: "correct", epoch: g.epoch });
  assert.equal(view(g, "host").returnMs, 5000);
  assert.equal(view(g, "display").remainingMs, undefined);
  assert.equal(view(g, "player").returnMs, undefined);
  t.mock.timers.tick(1300);
  host(g, { type: "pause", paused: true });
  t.mock.timers.tick(8000);
  assert.equal(g.deadline, undefined);
  assert.equal(view(g, "host").returnMs, 3700);
  host(g, { type: "pause", paused: false });
  assert.equal(view(g, "host").returnMs, 3700);
  host(g, { type: "undo" });
  assert.equal(g.phase, "question");
  assert.equal(view(g, "host").returnMs, undefined);
  assert.equal(view(g, "host").remainingMs, 15000);
  host(g, { type: "wrong", epoch: g.epoch });
  assert.equal(g.deadline, undefined);
  assert.ok(g.open);
});

test("reveal uses the room delay, including changes, manual mode and invitations", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10000 });
  const { g } = setup();
  for (const seconds of [-1, 121, 2.5, "5", null])
    assert.throws(() => host(g, { type: "returnTimer", seconds }));
  host(g, { type: "returnTimer", seconds: 3 });
  host(g, { type: "reveal" });
  assert.equal(view(g, "host").returnMs, 3000);
  t.mock.timers.tick(1200);
  host(g, { type: "invite", open: true, limit: 4 });
  t.mock.timers.tick(5000);
  assert.equal(g.deadline, undefined);
  assert.equal(view(g, "host").returnMs, 1800);
  host(g, { type: "returnTimer", seconds: 10 });
  assert.equal(g.deadline, undefined);
  host(g, { type: "invite", open: false, limit: 4 });
  assert.equal(view(g, "host").returnMs, 10000);
  host(g, { type: "returnTimer", seconds: 0 });
  assert.equal(g.deadline, undefined);
  host(g, { type: "continue" });
  host(g, { type: "select", index: 0 });
  host(g, { type: "reveal" });
  assert.equal(view(g, "host").returnMs, undefined);
  host(g, { type: "returnTimer", seconds: 5 });
  assert.equal(view(g, "host").returnMs, 5000);
  host(g, { type: "continue" });
  assert.equal(g.deadline, undefined);
  assert.deepEqual(g.done, [0]);
});
